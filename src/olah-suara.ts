import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, renameSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { aturRms, batasLembut, biquad, kompresor, type Stereo } from './dsp.ts'

// Olah suara narator dan kekerasan akhir video. ffmpeg bawaan Remotion dipakai untuk membaca/menulis
// file saja (filternya hanya loudnorm), pengolahan suaranya dikerjakan di src/dsp.ts.

const RATE = 44100

/** ffmpeg yang ikut terpasang bersama Remotion, jadi tidak perlu dipasang terpisah di server (Linux) maupun laptop (Windows). */
function lokasiFfmpeg() {
  const windows = process.platform === 'win32'
  const folder = dirname(createRequire(import.meta.url).resolve(`@remotion/compositor-${windows ? 'win32-x64-msvc' : 'linux-x64-gnu'}/package.json`))
  const ffmpeg = join(folder, windows ? 'ffmpeg.exe' : 'ffmpeg')
  if (!existsSync(ffmpeg)) throw new Error('ffmpeg Remotion tidak ditemukan')
  return { ffmpeg, env: { ...process.env, LD_LIBRARY_PATH: folder } }
}

export function ffmpegRemotion() {
  const { ffmpeg, env } = lokasiFfmpeg()
  return (args: string[], opsi: { input?: Buffer } = {}) =>
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', ...args], { env, timeout: 180_000, maxBuffer: 512 * 1024 * 1024, input: opsi.input })
}

/**
 * Rantai suara narator ala studio: buang dengung rendah, kurangi "boxy", tambah kejernihan,
 * jinakkan desis "s", kompres supaya kata pelan tidak tenggelam, lalu samakan kekerasannya.
 * File mp3 ditimpa di tempat; waktu kata dari ElevenLabs tidak bergeser.
 */
export function olahNarasi(file: string) {
  // Tanda supaya file yang sama tidak diolah dua kali (mis. saat Render ulang video lama).
  const tanda = `${file}.olah`
  if (existsSync(tanda)) return
  const ff = ffmpegRemotion()
  // ffmpeg Remotion versi ramping: keluaran WAV 16-bit lewat pipa, masukan PCM mentah s16le.
  const wav = ff(['-i', file, '-f', 'wav', '-c:a', 'pcm_s16le', '-ac', '1', '-ar', String(RATE), 'pipe:1'])
  const awal = wav.indexOf('data') + 8
  const n = Math.floor((wav.length - awal) / 2)
  const x = new Float32Array(n)
  for (let i = 0; i < n; i++) x[i] = wav.readInt16LE(awal + i * 2) / 32768
  biquad(x, RATE, 'tinggi', 85, 0.7)
  biquad(x, RATE, 'puncak', 280, 1.0, -2.5)
  biquad(x, RATE, 'puncak', 3200, 0.9, 2.5)
  biquad(x, RATE, 'rakTinggi', 9000, 0.7, 1.5)
  deEsser(x)
  kompresor(x, RATE, -22, 3, 0.004, 0.12)
  kompresor(x, RATE, -10, 8, 0.001, 0.05)
  aturRms(x, -18)
  batasLembut(x, 0.9)
  const sementara = file.replace(/\.mp3$/, '.olah.mp3')
  const pcm = Buffer.alloc(x.length * 2)
  for (let i = 0; i < x.length; i++) pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), i * 2)
  ff(['-y', '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '192k', sementara], { input: pcm })
  renameSync(sementara, file)
  writeFileSync(tanda, '')
}

/** Peredam desis: kalau energi 5-9 kHz melonjak dibanding seluruh suara, turunkan sesaat. */
function deEsser(x: Float32Array) {
  const sis = Float32Array.from(x)
  biquad(sis, RATE, 'pita', 6500, 1.2)
  const a = Math.exp(-1 / (0.003 * RATE))
  const r = Math.exp(-1 / (0.06 * RATE))
  let eS = 0, eA = 0
  for (let i = 0; i < x.length; i++) {
    const ps = sis[i] * sis[i]
    const pa = x[i] * x[i]
    eS = ps > eS ? a * eS + (1 - a) * ps : r * eS + (1 - r) * ps
    eA = pa > eA ? a * eA + (1 - a) * pa : r * eA + (1 - r) * pa
    const rasio = eS / (eA + 1e-9)
    // Desis kuat: bagian pita dikurangi sampai ~6 dB.
    if (rasio > 0.35) x[i] -= sis[i] * Math.min(0.5, (rasio - 0.35) * 1.5)
  }
}

/**
 * Samakan kekerasan video dengan standar Shorts (-14 LUFS) dalam dua tahap: ukur dulu, lalu terapkan
 * penguatan linear. Satu tahap (mode dinamis) membuat musik "memompa" naik-turun mengikuti narasi.
 */
export function normalkanVideo(video: string) {
  const { ffmpeg, env } = lokasiFfmpeg()
  const target = 'I=-14:TP=-1.5:LRA=11'
  // loudnorm menulis hasil ukurnya ke stderr; spawnSync mengembalikan stderr walau perintahnya sukses.
  const ukur = spawnSync(ffmpeg, ['-hide_banner', '-nostats', '-i', video, '-vn', '-af', `loudnorm=${target}:print_format=json`, '-c:a', 'pcm_s16le', '-f', 'null', '-'], { env, timeout: 180_000, encoding: 'utf8' })
  const log = ukur.stderr ?? ''
  const m = JSON.parse(log.slice(log.lastIndexOf('{'), log.lastIndexOf('}') + 1)) as Record<string, string>
  const filter = `loudnorm=${target}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`
  const sementara = video.replace(/\.mp4$/, '.norm.mp4')
  ffmpegRemotion()(['-y', '-i', video, '-c:v', 'copy', '-af', filter, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', sementara])
  renameSync(sementara, video)
}

/** Baca file audio apa pun (mp3, wav, ...) menjadi stereo 44,1 kHz. */
export function bacaStereo(file: string): Stereo {
  const wav = ffmpegRemotion()(['-i', file, '-vn', '-f', 'wav', '-c:a', 'pcm_s16le', '-ac', '2', '-ar', String(RATE), 'pipe:1'])
  const awal = wav.indexOf('data') + 8
  const n = Math.floor((wav.length - awal) / 4)
  const L = new Float32Array(n), R = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    L[i] = wav.readInt16LE(awal + i * 4) / 32768
    R[i] = wav.readInt16LE(awal + i * 4 + 2) / 32768
  }
  return [L, R]
}

/** Tulis stereo 44,1 kHz ke WAV 16-bit. */
export function tulisWav(file: string, [L, R]: Stereo) {
  const n = L.length
  const buf = Buffer.alloc(44 + n * 4)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + n * 4, 4)
  buf.write('WAVEfmt ', 8)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(2, 22)
  buf.writeUInt32LE(RATE, 24)
  buf.writeUInt32LE(RATE * 4, 28)
  buf.writeUInt16LE(4, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(n * 4, 40)
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4)
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4)
  }
  writeFileSync(file, buf)
}
