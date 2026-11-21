import { bundle } from '@remotion/bundler'
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Video } from '../db.ts'
import { PENUTUP_DETIK, type Kata, type PropsShort } from '../../remotion/tipe.ts'
import { CHANNEL_HANDLE, CHANNEL_NAMA } from '../bahasa.ts'
import { siapkanAudio, siapkanMusik } from '../audio-sintetis.ts'
import { temaDari } from '../../remotion/cerita/tipe.ts'
import { pilihSuara } from '../pustaka-suara.ts'
import { catat } from '../db.ts'
import { adalahCerita } from '../format.ts'
import { normalkanVideo, olahNarasi } from '../olah-suara.ts'
import type { PropsCerita } from '../../remotion/cerita/Cerita.tsx'

// Bundling (webpack) berat di RAM dan waktu, jadi cukup sekali per proses.
// Ubah file di remotion/? Restart server supaya bundle dibuat ulang.
let bundleSiap: Promise<string> | undefined
async function ambilBundle() {
  // Bundle ada di /tmp dan bisa hilang saat proses masih jalan (pembersihan /tmp 21 Nov 2026 membuat VID-74 dan
  // VID-75 gagal render). Bundle yang hilang atau gagal dibuat dibuang, lalu dibuat ulang.
  if (bundleSiap) {
    const lama = await bundleSiap.catch(() => null)
    if (lama && existsSync(join(lama, 'index.html'))) return lama
    bundleSiap = undefined
    if (lama) rmSync(lama, { recursive: true, force: true })
  }
  // Musik dan efek suara harus sudah ada sebelum bundle, karena isi public disalin saat bundling.
  return (bundleSiap ??= (siapkanAudio(), bundle({ entryPoint: resolve('remotion/index.ts'), publicDir: resolve('remotion/public') })))
}

export async function agenAnimasi(v: Video) {
  const kata: Kata[] = JSON.parse(v.kata!)
  const naskah = JSON.parse(v.naskah!)
  // Dua komposisi: Cerita (cerita pilihan) dan Short (tipografi/kartun), dikenali dari bentuk naskahnya.
  const cerita = adalahCerita(naskah)
  const inputProps: PropsShort | PropsCerita = cerita
    ? { naskah, audio: v.audio_path, kata: kata as PropsCerita['kata'], handle: CHANNEL_HANDLE, lukisan: v.gambar ? JSON.parse(v.gambar) : null }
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
  // Bundle dibuat sekali; file baru (audio, musik, gambar) disalin ke folder public di dalam bundle itu.
  const salin = (f: string) => {
    const tujuan = join(serveUrl, 'public', f)
    mkdirSync(dirname(tujuan), { recursive: true })
    copyFileSync(join('remotion/public', f), tujuan)
  }
  if (v.audio_path) {
    // Narasi dari sebelum olah suara ada (Render ulang video lama): olah sekarang, tanpa membuat suara baru.
    try {
      olahNarasi(join('remotion/public', v.audio_path))
    } catch (e) {
      catat(v.id, 'Bayu', `olah suara dilewati: ${e instanceof Error ? e.message.slice(0, 200) : e}`)
    }
    salin(v.audio_path)
  }
  // Musik bertema dibuat saat dibutuhkan, jadi belum ada di bundle: salin juga.
  // Rekaman pustaka (Freesound, musik unggahan Bos) juga disalin, hanya yang dipakai video ini.
  if (cerita) {
    const p = inputProps as PropsCerita
    const pilihan = pilihSuara(v.id, naskah.musik, temaDari(naskah))
    p.suara = pilihan.suara
    p.musik = pilihan.musik
    for (const f of [...Object.values(pilihan.suara), pilihan.musik ?? siapkanMusik(naskah.musik, temaDari(naskah))]) salin(f)
  }
  // Foto dari Ilustrator juga disalin ke bundle, sama seperti audio (ilustrasi Pelukis sudah berupa SVG di props).
  for (const g of gambar) if (typeof g === 'string') salin(g)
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

/** Samakan kekerasan suara dengan standar Shorts (-14 LUFS), lihat src/olah-suara.ts. */
export function normalkanSuara(video: string, id: number) {
  try {
    normalkanVideo(video)
  } catch (e) {
    // Suara pelan lebih baik daripada video gagal.
    catat(id, 'Dewi', `normalisasi suara dilewati: ${e instanceof Error ? e.message : e}`)
  }
}
