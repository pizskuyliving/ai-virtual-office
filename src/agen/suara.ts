import { mkdirSync, writeFileSync } from 'node:fs'
import type { Video } from '../db.ts'
import { PENUTUP_DETIK, type Kata } from '../../remotion/tipe.ts'
import { durasiCerita } from '../../remotion/cerita/Cerita.tsx'
import type { KataCerita } from '../../remotion/cerita/tipe.ts'
import { adalahCerita, narasiDari, type NaskahApaPun } from '../format.ts'
import { BAHASA } from '../bahasa.ts'
import { olahNarasi } from '../olah-suara.ts'
import { catat } from '../db.ts'
import { bagiSuara, buatDuaSuara, gayaSuara, MODEL_SUARA } from './dua-suara.ts'

type Alignment = {
  characters: string[]
  character_start_times_seconds: number[]
  character_end_times_seconds: number[]
}

export async function agenSuara(v: Video) {
  const naskah: NaskahApaPun = JSON.parse(v.naskah!)
  const teks = narasiDari(naskah).map((n) => n.trim()).join(' ')

  // Jalur suara: langganan ElevenLabs sendiri, atau ElevenLabs lewat fal.ai (bayar per pemakaian).
  const lewat = process.env.SUARA_LEWAT || (process.env.ELEVENLABS_API_KEY ? 'elevenlabs' : process.env.FAL_KEY ? 'fal' : 'tanpa')
  if (lewat === 'fal') return suaraFal(v, teks)

  // Tanpa kunci apa pun: video tetap dibuat tanpa suara, dengan waktu kata perkiraan.
  // Berguna untuk mencoba alur dari awal sampai akhir sebelum membayar.
  if (lewat !== 'elevenlabs') {
    let t = 0.3
    const kata = teks.split(/\s+/).map((k) => {
      const d = 0.18 + k.length * 0.045
      const w = { kata: k, mulai: t, selesai: t + d }
      t += d + 0.06
      return w
    })
    return lanjut(v, null, kata)
  }

  // Cerita dengan kutipan tokoh pendamping: tokoh bicara dengan suaranya sendiri. Kalau gagal, kembali ke satu suara.
  const bagian = adalahCerita(naskah) && process.env.DUA_SUARA !== '0' ? bagiSuara(naskah, process.env.ELEVENLABS_VOICE_ID || '') : null
  if (bagian) {
    try {
      mkdirSync('remotion/public/audio', { recursive: true })
      const nama = `audio/${v.id}.mp3`
      const kata = await buatDuaSuara(bagian, `remotion/public/${nama}`)
      catat(v.id, 'Bayu', `narasi ${new Set(bagian.map((b) => b.suara)).size} suara (${bagian.length} bagian)`)
      olahSuara(v, nama)
      return lanjut(v, nama, kata)
    } catch (e) {
      catat(v.id, 'Bayu', `dua suara gagal, pakai satu suara: ${e instanceof Error ? e.message.slice(0, 160) : e}`)
    }
  }

  const r = await fetch(`${process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io'}/v1/text-to-speech/${process.env.ELEVENLABS_VOICE_ID}/with-timestamps`, {
    method: 'POST',
    headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY || '', 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: teks, model_id: MODEL_SUARA, voice_settings: gayaSuara(MODEL_SUARA) }),
  })
  if (!r.ok) {
    const isi = await r.text()
    // Kredit ElevenLabs habis di tengah bulan: lanjut lewat fal.ai kalau FAL_KEY ada, supaya produksi tidak berhenti.
    if (/quota|credits?/i.test(isi) && process.env.FAL_KEY) return suaraFal(v, teks)
    throw new Error(`ElevenLabs ${r.status}: ${isi.slice(0, 300)}`)
  }
  const { audio_base64, alignment } = (await r.json()) as { audio_base64: string; alignment: Alignment }

  mkdirSync('remotion/public/audio', { recursive: true })
  const nama = `audio/${v.id}.mp3`
  writeFileSync(`remotion/public/${nama}`, Buffer.from(audio_base64, 'base64'))
  olahSuara(v, nama)
  return lanjut(v, nama, hurufKeKata(alignment))
}

// Shorts boleh sampai 3 menit; format cerita versi panjang sekitar 90 detik, jadi beri ruang sampai 100.
/** EQ, de-esser, dan kompresor untuk narasi. Kalau gagal, suara mentah tetap dipakai. */
function olahSuara(v: Video, nama: string) {
  try {
    olahNarasi(`remotion/public/${nama}`)
  } catch (e) {
    catat(v.id, 'Bayu', `olah suara dilewati: ${e instanceof Error ? e.message.slice(0, 200) : e}`)
  }
}

// Durasi maksimal video (termasuk jeda tebakan dan kartu penutup), bukan target: video boleh lebih pendek.
const BATAS_DETIK = 90

/** Format cerita: tiap kata diberi nomor shot, dihitung dari jumlah kata narasi tiap shot. */
export function kataPerShot(naskah: NaskahApaPun, kata: Kata[]): KataCerita[] {
  const batas: number[] = []
  let total = 0
  for (const n of narasiDari(naskah)) batas.push((total += n.split(/\s+/).filter(Boolean).length))
  return kata.map((k, i) => {
    const shot = batas.findIndex((b) => i < b)
    return { ...k, shot: shot === -1 ? batas.length - 1 : shot }
  })
}

/** Cek durasi di sini (murah), sebelum render video yang mahal. */
function lanjut(v: Video, audio_path: string | null, kataMentah: Kata[]) {
  const naskah: NaskahApaPun = JSON.parse(v.naskah!)
  const cerita = adalahCerita(naskah)
  const kata = cerita ? kataPerShot(naskah, kataMentah) : kataMentah
  const durasi = cerita ? durasiCerita(naskah, kata as KataCerita[]) : (kata.at(-1)?.selesai ?? 0) + 1.2 + PENUTUP_DETIK
  if (durasi > BATAS_DETIK) {
    return { tahap: 'naskah', revisi: v.revisi + 1, catatan: `Suara: durasi ${durasi.toFixed(0)} detik, maksimal ${BATAS_DETIK} (batas, bukan target). Pendekkan narasi.` }
  }
  // Format cerita juga lewat Ilustrasi: Pelukis menggambar adegan setiap shot.
  return { audio_path, kata: JSON.stringify(kata), tahap: 'ilustrasi' }
}

/** Gabungkan waktu per huruf dari ElevenLabs menjadi waktu per kata. */
export function hurufKeKata(a: Alignment): Kata[] {
  const hasil: Kata[] = []
  let kini: Kata | null = null
  a.characters.forEach((c, i) => {
    if (/\s/.test(c)) {
      if (kini) hasil.push(kini)
      kini = null
      return
    }
    if (!kini) kini = { kata: '', mulai: a.character_start_times_seconds[i], selesai: 0 }
    kini.kata += c
    kini.selesai = a.character_end_times_seconds[i]
  })
  if (kini) hasil.push(kini)
  return hasil
}

/**
 * ElevenLabs lewat fal.ai: $0,10 per 1.000 karakter, tanpa langganan. Satu FAL_KEY untuk gambar dan suara.
 * fal mengembalikan URL mp3 + timestamp per kata (bentuknya belum terdokumentasi rapi, jadi dibaca longgar).
 */
async function suaraFal(v: Video, teks: string) {
  const model = process.env.FAL_SUARA_MODEL || 'fal-ai/elevenlabs/tts/multilingual-v2'
  const r = await fetch(`${process.env.FAL_BASE_URL || 'https://fal.run'}/${model}`, {
    method: 'POST',
    headers: { Authorization: `Key ${process.env.FAL_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: teks, voice: process.env.FAL_SUARA || 'Rachel', timestamps: true, language_code: BAHASA, ...gayaSuara(model) }),
    signal: AbortSignal.timeout(180_000),
  })
  if (!r.ok) throw new Error(`fal.ai suara ${r.status}: ${(await r.text()).slice(0, 300)}`)
  const hasil = (await r.json()) as { audio?: { url: string }; timestamps?: unknown }
  if (!hasil.audio?.url) throw new Error('fal.ai tidak mengirim audio')
  const kata = bacaTimestamp(hasil.timestamps)
  if (!kata.length) throw new Error('fal.ai tidak mengirim timestamp kata, subtitle tidak bisa disinkronkan')

  const unduh = await fetch(hasil.audio.url, { signal: AbortSignal.timeout(60_000) })
  if (!unduh.ok) throw new Error(`unduh audio fal.ai gagal: ${unduh.status}`)
  mkdirSync('remotion/public/audio', { recursive: true })
  const nama = `audio/${v.id}.mp3`
  writeFileSync(`remotion/public/${nama}`, Buffer.from(await unduh.arrayBuffer()))
  olahSuara(v, nama)
  return lanjut(v, nama, kata)
}

/** Terima beberapa bentuk timestamp: daftar kata {text/word, start, end}, atau alignment per huruf ala ElevenLabs. */
export function bacaTimestamp(t: unknown): Kata[] {
  const angka = (x: unknown) => (typeof x === 'number' ? x : Number(x))
  const daftar = Array.isArray(t) ? t : (t as any)?.words ?? (t as any)?.chunks
  if (Array.isArray(daftar)) {
    // Bisa juga satu objek alignment di dalam array.
    if (daftar.length === 1 && daftar[0]?.characters) return hurufKeKata(daftar[0])
    return daftar
      .map((w: any) => ({
        kata: String(w.text ?? w.word ?? '').trim(),
        mulai: angka(w.start ?? w.start_time ?? w.timestamp?.[0]),
        selesai: angka(w.end ?? w.end_time ?? w.timestamp?.[1]),
      }))
      .filter((w) => w.kata && !/^\s*$/.test(w.kata) && Number.isFinite(w.mulai) && Number.isFinite(w.selesai))
  }
  const a = (t as any)?.alignment ?? (t as any)?.normalized_alignment ?? t
  if (a?.characters) return hurufKeKata(a)
  return []
}
