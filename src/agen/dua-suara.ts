import type { NaskahCerita } from '../../remotion/cerita/tipe.ts'
import type { Kata } from '../../remotion/tipe.ts'
import { bacaStereo, ffmpegRemotion } from '../olah-suara.ts'
import { hurufKeKata } from './suara.ts'
import { bacakanKokoro, kataNaskah } from './kokoro.ts'
import { writeFileSync, unlinkSync } from 'node:fs'

// Format cerita dengan lebih dari satu suara: narator membaca cerita, dan kalimat yang dikutip dari
// tokoh pendamping (dalam tanda kutip) dibaca dengan suara tokoh itu. Tiap bagian dibuat terpisah lalu
// disambung, waktu katanya digeser sesuai posisi bagian, jadi subtitle tetap pas.

/** Suara bawaan ElevenLabs (tersedia di semua akun). Bisa diganti lewat .env. */
const SUARA_EL = {
  pria: () => process.env.ELEVENLABS_VOICE_PRIA || 'JBFqnCBsd6RMkjVDRZzb',
  wanita: () => process.env.ELEVENLABS_VOICE_WANITA || 'EXAVITQu4vr4xnSDxMaL',
  tua: () => process.env.ELEVENLABS_VOICE_TUA || 'pqHfZKP75CvOlQylNhV4',
}
/** Suara Kokoro untuk tokoh pendamping (narator am_fenrir, lihat kokoro.ts). Bisa diganti lewat .env. */
const SUARA_KOKORO = {
  pria: () => process.env.SUARA_KOKORO_PRIA || 'am_michael',
  wanita: () => process.env.SUARA_KOKORO_WANITA || 'af_heart',
  tua: () => process.env.SUARA_KOKORO_TUA || 'bm_george',
}

export type Penyedia = 'elevenlabs' | 'kokoro'

type Bagian = { teks: string; suara: string; kata: number }

/** Suara untuk tokoh pendamping, dari kostumnya (gaun = perempuan, uban = orang tua). */
function suaraTokoh(n: NaskahCerita, id: string, penyedia: Penyedia) {
  const t = n.tokoh.find((x) => x.id === id)
  if (!t) return null
  const SUARA = penyedia === 'kokoro' ? SUARA_KOKORO : SUARA_EL
  if (t.kostum.pakaian === 'gaun') return SUARA.wanita()
  if (t.kostum.uban) return SUARA.tua()
  return SUARA.pria()
}

/** Pecah narasi menjadi bagian per suara, per kata (jumlah kata tidak berubah). Null kalau tidak ada kutipan tokoh. */
export function bagiSuara(n: NaskahCerita, narator: string, penyedia: Penyedia = 'elevenlabs'): Bagian[] | null {
  const hasil: Bagian[] = []
  let adaTokoh = false
  for (const shot of n.shot) {
    const pembicara = shot.tokoh.find((t) => t.bicara && t.id !== 'kamu')
    const suaraKutip = pembicara ? suaraTokoh(n, pembicara.id, penyedia) : null
    let dalamKutip = false
    for (const w of shot.narasi.split(/\s+/).filter(Boolean)) {
      const buka = /^["“]/.test(w)
      if (buka) dalamKutip = true
      const suara = dalamKutip && suaraKutip ? suaraKutip : narator
      if (suara !== narator) adaTokoh = true
      const akhir = hasil.at(-1)
      if (akhir && akhir.suara === suara) {
        akhir.teks += ` ${w}`
        akhir.kata++
      } else hasil.push({ teks: w, suara, kata: 1 })
      if (/["”][.,!?;:]*$/.test(w) && !(buka && w.length === 1)) dalamKutip = false
    }
  }
  return adaTokoh ? hasil : null
}

type Alignment = Parameters<typeof hurufKeKata>[0]

/**
 * Setelan suara ekspresif: stability lebih rendah = intonasi lebih bervariasi (bawaan ElevenLabs 0,5 terdengar datar
 * untuk Shorts), style menambah penekanan. v3 hanya menerima stability 0/0,5/1; v4 mengatur emosi lewat audio tag.
 */
export const gayaSuara = (model: string) =>
  model.includes('v3') ? { stability: 0.5 } : model.includes('v4') ? { stability: 0.4, similarity_boost: 0.8, use_speaker_boost: true } : { stability: 0.35, similarity_boost: 0.8, style: 0.3, use_speaker_boost: true }
/** Model utama: v4 membaca audio tag dari arahan suara (lihat arahan-suara.ts). */
export const MODEL_SUARA = process.env.ELEVENLABS_MODEL || 'eleven_v4'
/** Model cadangan kalau model utama ditolak API (mis. belum tersedia di akun). Dibaca tanpa tag. */
const MODEL_CADANGAN = 'eleven_multilingual_v2'

type Bacaan = { audio_base64: string; alignment: Alignment; model: string }

/**
 * Satu permintaan text-to-speech dengan waktu per huruf. `teks` boleh berisi audio tag; kalau model utama ditolak
 * (bukan karena kuota), dibaca ulang dengan model cadangan memakai `polos` (tanpa tag).
 */
export async function bacakan(suara: string, teks: string, polos: string, konteks: { previous_text?: string; next_text?: string } = {}): Promise<Bacaan> {
  const minta = (model: string, isi: string) =>
    fetch(`${process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io'}/v1/text-to-speech/${suara}/with-timestamps`, {
      method: 'POST',
      headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY || '', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: isi, model_id: model, voice_settings: gayaSuara(model), ...konteks }),
    })
  let model = MODEL_SUARA
  let r = await minta(model, teks)
  if (!r.ok && model !== MODEL_CADANGAN && [400, 404, 422].includes(r.status)) {
    const isi = await r.text()
    if (/quota|credits?/i.test(isi)) throw new Error(`ElevenLabs ${r.status}: ${isi.slice(0, 300)}`)
    model = MODEL_CADANGAN
    r = await minta(model, polos)
  }
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 300)}`)
  const j = (await r.json()) as { audio_base64: string; alignment: Alignment }
  return { ...j, model }
}

/** Satu bagian dibacakan: mp3 + waktu kata yang jumlahnya sama dengan kata bagian itu. */
async function bacaBagian(penyedia: Penyedia, bagian: Bagian[], i: number, teksArah: string): Promise<{ mp3: Buffer; kata: Kata[] }> {
  const b = bagian[i]
  if (penyedia === 'kokoro') {
    const { mp3, token } = await bacakanKokoro(b.suara, b.teks)
    return { mp3, kata: kataNaskah(token, b.teks).kata }
  }
  // Konteks kalimat sebelum/sesudah supaya intonasi tiap bagian tetap menyambung.
  const { audio_base64, alignment } = await bacakan(b.suara, teksArah, b.teks, { previous_text: bagian[i - 1]?.teks, next_text: bagian[i + 1]?.teks })
  return { mp3: Buffer.from(audio_base64, 'base64'), kata: hurufKeKata(alignment) }
}

/** Buat semua bagian, sambung jadi satu mp3, dan kembalikan waktu kata gabungan. */
export async function buatDuaSuara(bagian: Bagian[], file: string, arahan: string[] | null = null, penyedia: Penyedia = 'elevenlabs'): Promise<Kata[]> {
  const RATE = 44100
  const jeda = Math.round(0.12 * RATE)
  const potongan: Float32Array[] = []
  const kata: Kata[] = []
  let posisi = 0
  // Arahan suara (satu potongan bertag per kata) dibagi ke tiap bagian menurut jumlah katanya.
  let k0 = 0
  const teksArah = bagian.map((b) => {
    const isi = arahan ? arahan.slice(k0, k0 + b.kata).join(' ') : b.teks
    k0 += b.kata
    return isi
  })
  for (let i = 0; i < bagian.length; i++) {
    const b = bagian[i]
    const { mp3, kata: kataBagian } = await bacaBagian(penyedia, bagian, i, teksArah[i])
    const sementara = `${file}.bagian${i}.mp3`
    writeFileSync(sementara, mp3)
    let pcm: Float32Array
    try {
      pcm = bacaStereo(sementara)[0]
    } finally {
      unlinkSync(sementara)
    }
    if (kataBagian.length !== b.kata) throw new Error(`jumlah kata bagian ${i} tidak cocok (${kataBagian.length} vs ${b.kata})`)
    const geser = posisi / RATE
    for (const k of kataBagian) kata.push({ kata: k.kata, mulai: k.mulai + geser, selesai: k.selesai + geser })
    potongan.push(pcm)
    posisi += pcm.length
    if (i < bagian.length - 1) {
      potongan.push(new Float32Array(jeda))
      posisi += jeda
    }
  }
  const pcm = Buffer.alloc(posisi * 2)
  let o = 0
  for (const p of potongan) for (const v of p) pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), (o++) * 2)
  ffmpegRemotion()(['-y', '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '192k', file], { input: pcm })
  return kata
}
