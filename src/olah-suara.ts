import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { aturRms, batasLembut, batasPuncak, biquad, kompresor, type Stereo } from './dsp.ts'

// Olah suara narator dan kekerasan akhir video. ffmpeg bawaan Remotion dipakai untuk membaca/menulis
// file dan mengukur kekerasan (loudnorm), pengolahan suaranya dikerjakan di src/dsp.ts.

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
 * Samakan kekerasan video dengan standar Shorts (-14 LUFS): ukur dengan loudnorm, lalu terapkan SATU penguatan
 * tetap untuk seluruh video dan pembatas puncak. Dulu filter loudnorm linear dipakai untuk menerapkannya, tapi
 * ffmpeg diam-diam beralih ke mode dinamis kalau rentang kekerasan > 11 LU atau puncak melewati batas (hampir
 * selalu terjadi di video kita). Mode dinamis menaikkan bagian pelan: kartu penutup, layar tebakan, dan musik
 * di jeda jadi hampir sekeras narasi (catatan QC "kartu penutup -3 dB/+1 dB dibanding narasi").
 */
export function normalkanVideo(video: string) {
  const masuk = ukurLufs(video)
  if (!Number.isFinite(masuk) || masuk < -70) return
  const [L, R] = bacaStereo(video)
  const wav = video.replace(/\.mp4$/, '.norm.wav')
  const sementara = video.replace(/\.mp4$/, '.norm.mp4')
  try {
    // Pembatas memangkas sedikit kekerasan; putaran kedua menambal sisanya (maks 3 dB) supaya tetap dekat -14.
    let kurang = SASARAN_LUFS - masuk
    for (let putaran = 0; putaran < 2 && kurang > 0.5; putaran++) {
      const k = 10 ** (kurang / 20)
      for (let i = 0; i < L.length; i++) {
        L[i] *= k
        R[i] *= k
      }
      batasPuncak([L, R], RATE, 10 ** (-2 / 20))
      tulisWav(wav, [L, R])
      kurang = Math.min(3, SASARAN_LUFS - ukurLufs(wav))
    }
    if (!existsSync(wav)) {
      // Sudah lebih keras dari sasaran: cukup diturunkan, tanpa pembatas.
      const k = 10 ** ((SASARAN_LUFS - masuk) / 20)
      for (let i = 0; i < L.length; i++) {
        L[i] *= k
        R[i] *= k
      }
      tulisWav(wav, [L, R])
    }
    ffmpegRemotion()(['-y', '-i', video, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', sementara])
  } finally {
    if (existsSync(wav)) unlinkSync(wav)
  }
  renameSync(sementara, video)
}

const SASARAN_LUFS = -14

/** Kekerasan terpadu (LUFS) sebuah file, diukur filter loudnorm (hasilnya ditulis ke stderr). */
function ukurLufs(file: string) {
  const { ffmpeg, env } = lokasiFfmpeg()
  const ukur = spawnSync(ffmpeg, ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { env, timeout: 180_000, encoding: 'utf8' })
  const log = ukur.stderr ?? ''
  try {
    return Number((JSON.parse(log.slice(log.lastIndexOf('{'), log.lastIndexOf('}') + 1)) as Record<string, string>).input_i)
  } catch {
    return Number.NaN
  }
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
