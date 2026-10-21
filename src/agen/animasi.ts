import { bundle } from '@remotion/bundler'
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Video } from '../db.ts'
import type { Kata, PropsShort } from '../../remotion/tipe.ts'
import { siapkanAudio } from '../audio-sintetis.ts'

// Bundling (webpack) berat di RAM dan waktu, jadi cukup sekali per proses.
// Ubah file di remotion/? Restart server supaya bundle dibuat ulang.
let bundleSiap: Promise<string> | undefined
const ambilBundle = () =>
  // Musik dan efek suara harus sudah ada sebelum bundle, karena isi public disalin saat bundling.
  (bundleSiap ??= (siapkanAudio(), bundle({ entryPoint: resolve('remotion/index.ts'), publicDir: resolve('remotion/public') })))

export async function agenAnimasi(v: Video) {
  const kata: Kata[] = JSON.parse(v.kata!)
  const inputProps: PropsShort = {
    naskah: JSON.parse(v.naskah!),
    audio: v.audio_path,
    kata,
    durasi: (kata.at(-1)?.selesai ?? 30) + 1.2,
    gambar: v.gambar ? JSON.parse(v.gambar) : undefined,
  }

  const serveUrl = await ambilBundle()
  // Bundle dibuat sekali; audio baru disalin ke folder public di dalam bundle itu.
  if (v.audio_path) {
    const tujuan = join(serveUrl, 'public', v.audio_path)
    mkdirSync(dirname(tujuan), { recursive: true })
    copyFileSync(join('remotion/public', v.audio_path), tujuan)
  }
  // Gambar dari Ilustrator juga disalin ke bundle, sama seperti audio.
  for (const g of inputProps.gambar ?? []) {
    if (!g) continue
    const tujuan = join(serveUrl, 'public', g)
    mkdirSync(dirname(tujuan), { recursive: true })
    copyFileSync(join('remotion/public', g), tujuan)
  }
  const opsiBrowser = {
    browserExecutable: process.env.REMOTION_BROWSER || null,
    chromiumOptions: { gl: 'swangle' as const },
  }
  const composition = await selectComposition({ serveUrl, id: 'Short', inputProps, ...opsiBrowser })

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
