import { mkdirSync, writeFileSync } from 'node:fs'
import type { Video } from '../db.ts'
import { PENUTUP_DETIK, type Kata } from '../../remotion/tipe.ts'
import { durasiCerita } from '../../remotion/cerita/Cerita.tsx'
import type { KataCerita } from '../../remotion/cerita/tipe.ts'
import { adalahCerita, narasiDari, type NaskahApaPun } from '../format.ts'
import { BAHASA } from '../bahasa.ts'
import { olahNarasi } from '../olah-suara.ts'
import { catat, db } from '../db.ts'
import { bacakan, bagiSuara, buatDuaSuara, gayaSuara, MODEL_SUARA } from './dua-suara.ts'
import { arahkanSuara, pakaiTag } from './arahan-suara.ts'
import { buatNarasiKokoro, naratorKokoro, susunSegmen } from './kokoro.ts'

type Alignment = {
  characters: string[]
  character_start_times_seconds: number[]
  character_end_times_seconds: number[]
}

export async function agenSuara(v: Video) {
  const naskah: NaskahApaPun = JSON.parse(v.naskah!)
  const teks = narasiDari(naskah).map((n) => n.trim()).join(' ')

  // Jalur suara: Kokoro di VPS sendiri (gratis), langganan ElevenLabs, atau ElevenLabs lewat fal.ai (bayar per pemakaian).
  const lewat = process.env.SUARA_LEWAT || (process.env.ELEVENLABS_API_KEY ? 'elevenlabs' : process.env.FAL_KEY ? 'fal' : 'tanpa')
  if (lewat === 'kokoro') return suaraKokoro(v, naskah, teks)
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

  // Arahan suara: emosi per frasa (audio tag) supaya narasi tidak datar. Gagal = dibaca tanpa tag.
  let arahan: string[] | null = null
  if (pakaiTag(MODEL_SUARA) && process.env.ARAHAN_SUARA !== '0') {
    try {
      arahan = await arahkanSuara(naskah)
      catat(v.id, 'Bayu', arahan ? `arahan suara: ${arahan.join(' ').match(/\[[^\]]+\]/g)?.length ?? 0} tag emosi` : 'arahan suara tidak cocok dengan naskah, dibaca tanpa tag')
    } catch (e) {
      catat(v.id, 'Bayu', `arahan suara dilewati: ${e instanceof Error ? e.message.slice(0, 160) : e}`)
    }
  }

  // Cerita dengan kutipan tokoh pendamping: tokoh bicara dengan suaranya sendiri. Kalau gagal, kembali ke satu suara.
  const bagian = adalahCerita(naskah) && process.env.DUA_SUARA !== '0' ? bagiSuara(naskah, process.env.ELEVENLABS_VOICE_ID || '') : null
  if (bagian) {
    try {
      mkdirSync('remotion/public/audio', { recursive: true })
      const nama = `audio/${v.id}.mp3`
      const kata = await buatDuaSuara(bagian, `remotion/public/${nama}`, arahan)
      catat(v.id, 'Bayu', `narasi ${new Set(bagian.map((b) => b.suara)).size} suara (${bagian.length} bagian)`)
      olahSuara(v, nama)
      return lanjut(v, nama, kata)
    } catch (e) {
      catat(v.id, 'Bayu', `dua suara gagal, pakai satu suara: ${e instanceof Error ? e.message.slice(0, 160) : e}`)
    }
  }

  const suara = process.env.ELEVENLABS_VOICE_ID || ''
  let hasil: Awaited<ReturnType<typeof bacakan>>
  try {
    hasil = await bacakan(suara, arahan?.join(' ') ?? teks, teks)
  } catch (e) {
    // Kredit ElevenLabs habis di tengah bulan: lanjut dengan Kokoro supaya produksi tidak berhenti
    // (KOKORO_CADANGAN=0 untuk mematikan), atau lewat fal.ai kalau FAL_KEY ada.
    if (e instanceof Error && /quota|credits?/i.test(e.message)) {
      if (process.env.KOKORO_CADANGAN !== '0') {
        catat(v.id, 'Bayu', 'kredit ElevenLabs habis, narasi dibuat dengan Kokoro')
        return suaraKokoro(v, naskah, teks)
      }
      if (process.env.FAL_KEY) return suaraFal(v, teks)
    }
    throw e
  }
  if (hasil.model !== MODEL_SUARA) catat(v.id, 'Bayu', `model ${MODEL_SUARA} ditolak, dibaca dengan ${hasil.model} tanpa arahan`)
  const asli = teks.split(/\s+/).filter(Boolean)
  let kata = hurufKeKata(hasil.alignment)
  // Jumlah kata harus sama dengan naskah (subtitle dan pembagian shot). Tag yang terbaca aneh: baca ulang tanpa tag.
  if (kata.length !== asli.length && arahan) {
    catat(v.id, 'Bayu', `waktu kata tidak cocok (${kata.length} vs ${asli.length}), dibaca ulang tanpa arahan`)
    hasil = await bacakan(suara, teks, teks)
    kata = hurufKeKata(hasil.alignment)
  }
  // Teks subtitle tetap kata asli naskah (arahan boleh mengubah tanda baca).
  if (kata.length === asli.length) kata = kata.map((k, i) => ({ ...k, kata: asli[i] }))
  const { audio_base64 } = hasil

  mkdirSync('remotion/public/audio', { recursive: true })
  const nama = `audio/${v.id}.mp3`
  writeFileSync(`remotion/public/${nama}`, Buffer.from(audio_base64, 'base64'))
  olahSuara(v, nama)
  return lanjut(v, nama, kata)
}

/**
 * Kokoro di VPS sendiri (kokoro.ts), dibacakan per kalimat/frasa dengan jeda dan tempo per bagian cerita.
 * Kokoro tidak membaca audio tag: dari arahan suara hanya tanda baca dan jeda dramatisnya yang dipakai.
 * Kutipan tokoh pendamping tetap dibaca suara tokohnya sendiri.
 */
async function suaraKokoro(v: Video, naskah: NaskahApaPun, teks: string) {
  const narator = naratorKokoro()
  let arahan: string[] | null = null
  if (process.env.ARAHAN_SUARA !== '0') {
    try {
      arahan = await arahkanSuara(naskah)
      if (!arahan) catat(v.id, 'Bayu', 'arahan suara tidak cocok dengan naskah, dibaca dengan tanda baca naskah')
    } catch (e) {
      catat(v.id, 'Bayu', `arahan suara dilewati: ${e instanceof Error ? e.message.slice(0, 160) : e}`)
    }
  }
  const jumlah = teks.split(/\s+/).filter(Boolean).length
  const bagian = adalahCerita(naskah) && process.env.DUA_SUARA !== '0' ? bagiSuara(naskah, narator, 'kokoro') : null
  let suaraPerKata = bagian ? bagian.flatMap((b) => Array<string>(b.kata).fill(b.suara)) : null
  if (suaraPerKata && suaraPerKata.length !== jumlah) suaraPerKata = null
  const segmen = susunSegmen(naskah, arahan, narator, suaraPerKata)
  mkdirSync('remotion/public/audio', { recursive: true })
  const nama = `audio/${v.id}.mp3`
  const { kata, kira } = await buatNarasiKokoro(segmen, `remotion/public/${nama}`)
  const jumlahSuara = new Set(segmen.map((s) => s.suara)).size
  catat(v.id, 'Bayu', `narasi Kokoro (${narator}${jumlahSuara > 1 ? ` + ${jumlahSuara - 1} suara tokoh` : ''}), ${segmen.length} potongan${arahan ? ', dengan arahan suara' : ''}${kira ? `, ${kira} kata waktunya diperkirakan` : ''}`)
  olahSuara(v, nama)
  return lanjut(v, nama, kata)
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

// Rentang durasi video termasuk jeda tebakan dan kartu penutup (keputusan Bos: 60-90 detik).
const BATAS_DETIK = 90
const MINIMAL_DETIK = 60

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
    return { tahap: 'naskah', revisi: v.revisi + 1, catatan: `Suara: durasi ${durasi.toFixed(0)} detik, maksimal ${BATAS_DETIK}. Pendekkan narasi.` }
  }
  // Batas minimal tidak boleh membuat naskah berputar selamanya: setelah 3 kali ditambah, video pendek diteruskan.
  const ulangPendek = (db.prepare("SELECT COUNT(*) AS n FROM log WHERE video_id = ? AND agen = 'Bayu' AND pesan LIKE 'durasi kurang%'").get(v.id) as { n: number }).n
  if (durasi < MINIMAL_DETIK && ulangPendek < 3) {
    catat(v.id, 'Bayu', `durasi kurang dari ${MINIMAL_DETIK} detik (${durasi.toFixed(0)}), naskah ditambah`)
    return { tahap: 'naskah', revisi: v.revisi + 1, catatan: `Suara: durasi ${durasi.toFixed(0)} detik, minimal ${MINIMAL_DETIK}. Tambah 1-3 kalimat fakta dari riset (sekitar ${Math.ceil((MINIMAL_DETIK - durasi) * 2.5)} kata).` }
  }
  // Format cerita juga lewat Ilustrasi: Pelukis menggambar adegan setiap shot.
  return { audio_path, kata: JSON.stringify(kata), tahap: 'ilustrasi' }
}

/** Gabungkan waktu per huruf dari ElevenLabs menjadi waktu per kata. Audio tag [..] tidak diucapkan, jadi dilewati. */
export function hurufKeKata(a: Alignment): Kata[] {
  const hasil: Kata[] = []
  let kini: Kata | null = null
  let dalamTag = false
  a.characters.forEach((c, i) => {
    if (c === '[') dalamTag = true
    if (dalamTag) {
      if (c === ']') dalamTag = false
      return
    }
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
