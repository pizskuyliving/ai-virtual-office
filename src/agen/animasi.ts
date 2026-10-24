import { bundle } from '@remotion/bundler'
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { copyFileSync, existsSync, mkdirSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import type { Video } from '../db.ts'
import { PENUTUP_DETIK, type Kata, type PropsShort } from '../../remotion/tipe.ts'
import { CHANNEL_HANDLE, CHANNEL_NAMA } from '../bahasa.ts'
import { siapkanAudio } from '../audio-sintetis.ts'
import { catat } from '../db.ts'
import { adalahCerita } from '../format.ts'
import type { PropsCerita } from '../../remotion/cerita/Cerita.tsx'

// Bundling (webpack) berat di RAM dan waktu, jadi cukup sekali per proses.
// Ubah file di remotion/? Restart server supaya bundle dibuat ulang.
let bundleSiap: Promise<string> | undefined
const ambilBundle = () =>
  // Musik dan efek suara harus sudah ada sebelum bundle, karena isi public disalin saat bundling.
  (bundleSiap ??= (siapkanAudio(), bundle({ entryPoint: resolve('remotion/index.ts'), publicDir: resolve('remotion/public') })))

export async function agenAnimasi(v: Video) {
  const kata: Kata[] = JSON.parse(v.kata!)
  const naskah = JSON.parse(v.naskah!)
  // Dua komposisi: Cerita (cerita pilihan) dan Short (tipografi/kartun), dikenali dari bentuk naskahnya.
  const cerita = adalahCerita(naskah)
  const inputProps: PropsShort | PropsCerita = cerita
    ? { naskah, audio: v.audio_path, kata: kata as PropsCerita['kata'], handle: CHANNEL_HANDLE }
    : {
        naskah,
        audio: v.audio_path,
        kata,
        durasi: (kata.at(-1)?.selesai ?? 30) + 1.2 + PENUTUP_DETIK,
        gambar: v.gambar ? JSON.parse(v.gambar) : undefined,
        channel: { nama: CHANNEL_NAMA, handle: CHANNEL_HANDLE },
      }
  const gambar = cerita ? [] : ((inputProps as PropsShort).gambar ?? [])

  const serveUrl = await ambilBundle()
  // Bundle dibuat sekali; audio baru disalin ke folder public di dalam bundle itu.
  if (v.audio_path) {
    const tujuan = join(serveUrl, 'public', v.audio_path)
    mkdirSync(dirname(tujuan), { recursive: true })
    copyFileSync(join('remotion/public', v.audio_path), tujuan)
  }
  // Gambar dari Ilustrator juga disalin ke bundle, sama seperti audio.
  for (const g of gambar) {
    if (!g) continue
    const tujuan = join(serveUrl, 'public', g)
    mkdirSync(dirname(tujuan), { recursive: true })
    copyFileSync(join('remotion/public', g), tujuan)
  }
  // Mode grafis 'angle' merender gambar vektor ~20x lebih cepat daripada 'swangle' di CPU tanpa GPU.
  // Kalau gagal di server tertentu, ulangi sekali dengan 'swangle' (atau atur RENDER_GL di .env).
  const gl = (process.env.RENDER_GL || 'angle') as 'angle' | 'swangle'
  try {
    return await render(v, serveUrl, cerita ? 'Cerita' : 'Short', inputProps, gl)
  } catch (e) {
    if (gl === 'swangle') throw e
    catat(v.id, 'Dewi', `render mode ${gl} gagal (${e instanceof Error ? e.message.slice(0, 200) : e}), ulangi dengan swangle`)
    return render(v, serveUrl, cerita ? 'Cerita' : 'Short', inputProps, 'swangle')
  }
}

async function render(v: Video, serveUrl: string, id: string, inputProps: PropsShort | PropsCerita, gl: 'angle' | 'swangle') {
  const opsiBrowser = {
    browserExecutable: process.env.REMOTION_BROWSER || null,
    chromiumOptions: { gl },
  }
  const composition = await selectComposition({ serveUrl, id, inputProps, ...opsiBrowser })

  mkdirSync('out', { recursive: true })
  const video_path = `out/${v.id}.mp4`
  const thumb_path = `out/${v.id}.jpg`
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    outputLocation: video_path,
    inputProps,
    // VPS kecil: batasi tab Chromium yang jalan bersamaan supaya RAM tidak habis.
    concurrency: Number(process.env.RENDER_CONCURRENCY || 1),
    ...opsiBrowser,
  })
  normalkanSuara(video_path, v.id)
  await renderStill({
    composition,
    serveUrl,
    output: thumb_path,
    inputProps,
    frame: Math.min(75, composition.durationInFrames - 1),
    imageFormat: 'jpeg',
    scale: 0.25,
    ...opsiBrowser,
  })
  return { video_path, thumb_path, tahap: 'qc' }
}

/**
 * Samakan kekerasan suara dengan standar Shorts (-14 LUFS). Render Remotion keluar sekitar -23 LUFS,
 * jauh lebih pelan dari video lain di feed. Memakai ffmpeg bawaan Remotion, jadi tidak perlu dipasang.
 */
export function normalkanSuara(video: string, id: number) {
  try {
    const folder = dirname(createRequire(import.meta.url).resolve('@remotion/compositor-linux-x64-gnu/package.json'))
    const ffmpeg = join(folder, 'ffmpeg')
    if (!existsSync(ffmpeg)) throw new Error('ffmpeg Remotion tidak ditemukan')
    const sementara = video.replace(/\.mp4$/, '.norm.mp4')
    execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', video, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', sementara], {
      env: { ...process.env, LD_LIBRARY_PATH: folder },
      timeout: 120_000,
    })
    renameSync(sementara, video)
  } catch (e) {
    // Suara pelan lebih baik daripada video gagal.
    catat(id, 'Dewi', `normalisasi suara dilewati: ${e instanceof Error ? e.message : e}`)
  }
}
