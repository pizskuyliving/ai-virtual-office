import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MUSIK } from '../remotion/tipe.ts'
import { temaDari, type Tema } from '../remotion/cerita/tipe.ts'
import { aturRms, batasLembut, biquad, type Stereo } from './dsp.ts'
import { bacaStereo, tulisWav } from './olah-suara.ts'
import { catat } from './db.ts'

// Pustaka suara rekaman asli, pelengkap suara sintetis (src/audio-sintetis.ts tetap jadi cadangan).
// - Efek dan suasana: ditarik dari Freesound API, HANYA lisensi CC0 (bebas dipakai komersial tanpa kredit).
// - Musik: lagu dari YouTube Audio Library yang diunggah Bos lewat dashboard, per emosi.
// Semua diolah sekali (kekerasan disamakan, hening di awal dibuang, loop dipudar silang) lalu disimpan
// di remotion/public/pustaka. Tiap video memilih variasi berbeda secara acak-tetap dari nomor videonya.

const RATE = 44100
const FOLDER = 'remotion/public/pustaka'
const ASLI_MUSIK = 'data/musik-asli'
const DAFTAR = 'data/pustaka.json'
/** Variasi per slot. 4 cukup supaya video berurutan jarang terdengar sama. */
const PER_SLOT = 4
/** Naikkan kalau cara olah atau kata kunci berubah: isi lama dibuang dan diunduh ulang. */
const VERSI_OLAH = 2

type Slot = { cari: string; jenis: 'suasana' | 'efek'; durasi: [number, number]; maks: number }

/** Nama slot = nama file suara sintetis yang digantikannya. */
export const SLOT: Record<string, Slot> = {
  'amb-dalam': { cari: 'room tone interior quiet', jenis: 'suasana', durasi: [15, 120], maks: 30 },
  'amb-kota': { cari: 'city street ambience people', jenis: 'suasana', durasi: [15, 180], maks: 30 },
  'amb-alam': { cari: 'forest birds ambience', jenis: 'suasana', durasi: [15, 180], maks: 30 },
  'amb-laut': { cari: 'ocean waves beach', jenis: 'suasana', durasi: [15, 180], maks: 30 },
  'amb-air': { cari: 'underwater ambience', jenis: 'suasana', durasi: [10, 120], maks: 30 },
  'amb-hujan': { cari: 'rain ambience', jenis: 'suasana', durasi: [15, 180], maks: 30 },
  'amb-api': { cari: 'campfire ambience', jenis: 'suasana', durasi: [10, 120], maks: 30 },
  boom: { cari: 'explosion', jenis: 'efek', durasi: [0.5, 6], maks: 3 },
  gemuruh: { cari: 'earthquake rumble', jenis: 'efek', durasi: [1, 10], maks: 3 },
  guntur: { cari: 'thunder', jenis: 'efek', durasi: [1, 10], maks: 4 },
  langkah: { cari: 'footsteps walking soft', jenis: 'efek', durasi: [2, 20], maks: 6 },
  whoosh: { cari: 'whoosh transition', jenis: 'efek', durasi: [0.3, 3], maks: 1.5 },
  swipe: { cari: 'swoosh short', jenis: 'efek', durasi: [0.1, 1.5], maks: 0.8 },
  ketik: { cari: 'ui computer beeps', jenis: 'efek', durasi: [0.3, 4], maks: 0.8 },
  dentum: { cari: 'impact hit cinematic', jenis: 'efek', durasi: [0.3, 4], maks: 2 },
  'tr-angkasa': { cari: 'sci-fi whoosh', jenis: 'efek', durasi: [0.3, 3], maks: 1.5 },
  'tr-tubuh': { cari: 'heartbeat', jenis: 'efek', durasi: [0.5, 10], maks: 1.2 },
  'tr-laut': { cari: 'water splash', jenis: 'efek', durasi: [0.3, 3], maks: 1.5 },
  'tr-alam': { cari: 'wind gust', jenis: 'efek', durasi: [0.5, 6], maks: 1.5 },
  'tr-sejarah': { cari: 'drum hit', jenis: 'efek', durasi: [0.2, 3], maks: 1.5 },
  'tr-sains': { cari: 'sci-fi swoosh', jenis: 'efek', durasi: [0.3, 3], maks: 1.2 },
  'tr-bencana': { cari: 'deep boom impact', jenis: 'efek', durasi: [0.5, 5], maks: 2 },
}

type Item = { id: number; nama: string; oleh: string; url: string; file: string; v?: number; asal?: 'freesound' | 'elevenlabs' }
type Daftar = Record<string, Item[]>

const bacaDaftar = (): Daftar => (existsSync(DAFTAR) ? JSON.parse(readFileSync(DAFTAR, 'utf8')) : {})
const simpanDaftar = (d: Daftar) => writeFileSync(DAFTAR, JSON.stringify(d, null, 1))

/** Acak tetap: video yang sama selalu dapat suara yang sama (render ulang tidak berubah bunyinya). */
const pilihIndeks = (kunci: string, n: number) => parseInt(createHash('sha1').update(kunci).digest('hex').slice(0, 8), 16) % n

// ---------- Freesound ----------

let sedangIsi = false

/** Lengkapi slot yang variasinya kurang dari PER_SLOT. Butuh FREESOUND_API_KEY. */
export async function isiPustaka() {
  const kunci = process.env.FREESOUND_API_KEY
  if (!kunci) throw new Error('FREESOUND_API_KEY belum diisi di .env')
  if (sedangIsi) return { pesan: 'sedang berjalan' }
  sedangIsi = true
  let tambah = 0
  const gagal: string[] = []
  try {
    const daftar = bacaDaftar()
    for (const [nama, slot] of Object.entries(SLOT)) {
      const el = (daftar[nama] ?? []).filter((x) => x.asal === 'elevenlabs')
      for (const x of daftar[nama] ?? []) if (x.asal !== 'elevenlabs' && x.v !== VERSI_OLAH) rmSync(join(FOLDER, x.file), { force: true })
      const ada = (daftar[nama] ?? []).filter((x) => x.asal !== 'elevenlabs' && x.v === VERSI_OLAH && existsSync(join(FOLDER, x.file)))
      daftar[nama] = [...el, ...ada]
      // Slot yang sudah punya efek ElevenLabs tidak perlu Freesound (suasana tetap dari Freesound).
      if (ada.length >= PER_SLOT || (el.length && slot.jenis === 'efek')) continue
      try {
        const hasil = await cariFreesound(slot, kunci)
        for (const h of hasil) {
          if (daftar[nama].filter((x) => x.asal !== 'elevenlabs').length >= PER_SLOT) break
          if (daftar[nama].some((x) => x.id === h.id)) continue
          const file = `efek/${nama}/${h.id}.wav`
          await unduhDanOlah(h.previews['preview-hq-mp3'], join(FOLDER, file), slot)
          daftar[nama].push({ id: h.id, nama: h.name, oleh: h.username, url: h.url, file, v: VERSI_OLAH, asal: 'freesound' })
          tambah++
          simpanDaftar(daftar)
        }
      } catch (e) {
        gagal.push(`${nama}: ${e instanceof Error ? e.message.slice(0, 120) : e}`)
      }
    }
    simpanDaftar(daftar)
  } finally {
    sedangIsi = false
  }
  catat(null, 'Bayu', `pustaka suara: +${tambah} efek dari Freesound${gagal.length ? `, gagal: ${gagal.join('; ')}` : ''}`)
  return { tambah, gagal }
}

type HasilFreesound = { id: number; name: string; username: string; url: string; previews: Record<string, string> }

async function cariFreesound(slot: Slot, kunci: string): Promise<HasilFreesound[]> {
  const q = new URLSearchParams({
    query: slot.cari,
    // Hanya CC0: tidak perlu kredit dan aman untuk channel yang dimonetisasi.
    filter: `license:"Creative Commons 0" duration:[${slot.durasi[0]} TO ${slot.durasi[1]}]`,
    sort: 'downloads_desc',
    fields: 'id,name,username,url,previews,license,avg_rating,num_ratings,samplerate,tags',
    page_size: '15',
    token: kunci,
  })
  const r = await fetch(`https://freesound.org/apiv2/search/text/?${q}`)
  if (!r.ok) throw new Error(`Freesound ${r.status}: ${(await r.text()).slice(0, 200)}`)
  const j = (await r.json()) as { results: (HasilFreesound & { license: string; avg_rating: number; num_ratings: number; samplerate: number; tags?: string[] })[] }
  // Periksa ulang lisensinya di hasil, jangan hanya percaya filter. Buang rekaman bermutu rendah
  // (sample rate kecil, nilai jelek) dan bunyi yang memang sengaja kasar (glitch, distorsi, vinyl).
  const kasar = /glitch|distort|noise|static|crackl|vinyl|lo-?fi|bitcrush|corrupt/i
  return j.results.filter(
    (x) =>
      /publicdomain\/zero|Creative Commons 0/i.test(x.license) &&
      (x.samplerate ?? 44100) >= 44100 &&
      !(x.num_ratings >= 3 && x.avg_rating < 3.5) &&
      !kasar.test(`${x.name} ${(x.tags ?? []).join(' ')}`)
  )
}

async function unduhDanOlah(url: string, tujuan: string, slot: Slot) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`unduh ${r.status}`)
  const sementara = `${tujuan}.mp3`
  mkdirSync(join(tujuan, '..'), { recursive: true })
  writeFileSync(sementara, Buffer.from(await r.arrayBuffer()))
  try {
    tulisWav(tujuan, olah(bacaStereo(sementara), slot))
  } finally {
    unlinkSync(sementara)
  }
}

/**
 * Efek: buang hening di awal, potong, pudar akhir, puncak disamakan. Suasana: ambil bagian tengah, jadikan loop mulus.
 * Keduanya dibersihkan dulu: preview mp3 Freesound membawa desis dan artefak "kresek" di atas ~12 kHz,
 * dan desis rekaman ikut naik saat puncak efek disamakan, jadi bagian di bawah ambang dibungkam (gerbang derau).
 */
export function olah([L, R]: Stereo, slot: Pick<Slot, 'jenis' | 'maks'>, bersih = false): Stereo {
  const maks = Math.round(slot.maks * RATE)
  if (!bersih) for (const c of [L, R]) {
    biquad(c, RATE, 'tinggi', 45, 0.7)
    biquad(c, RATE, 'rendah', slot.jenis === 'suasana' ? 9000 : 12000, 0.7)
    biquad(c, RATE, 'rendah', slot.jenis === 'suasana' ? 9000 : 12000, 0.7)
  }
  if (slot.jenis === 'efek' && !bersih) gerbang(L, R)
  if (slot.jenis === 'efek') {
    let puncak = 0
    for (let i = 0; i < L.length; i++) puncak = Math.max(puncak, Math.abs(L[i]), Math.abs(R[i]))
    let mulai = 0
    while (mulai < L.length && Math.max(Math.abs(L[mulai]), Math.abs(R[mulai])) < puncak * 0.05) mulai++
    mulai = Math.max(0, mulai - Math.round(0.005 * RATE))
    const n = Math.min(maks, L.length - mulai)
    const l = L.slice(mulai, mulai + n), r = R.slice(mulai, mulai + n)
    const pudar = Math.min(n, Math.round(0.12 * RATE))
    for (let i = 0; i < pudar; i++) {
      l[n - 1 - i] *= i / pudar
      r[n - 1 - i] *= i / pudar
    }
    const k = puncak > 0 ? 0.89 / puncak : 1
    for (let i = 0; i < n; i++) {
      l[i] *= k
      r[i] *= k
    }
    return [l, r]
  }
  // Suasana: lewati 1 detik pertama (sering ada bunyi pegangan rekaman), ambil sampai maks + 0,5 detik.
  const sil = Math.round(0.5 * RATE)
  const awal = L.length > maks + sil + RATE ? RATE : 0
  const n = Math.min(maks + sil, L.length - awal)
  const keluar: Stereo = [new Float32Array(n - sil), new Float32Array(n - sil)]
  for (const [c, src] of [[0, L], [1, R]] as const) {
    const x = src.subarray(awal, awal + n)
    const o = keluar[c]
    for (let i = 0; i < n - sil; i++) o[i] = x[i]
    for (let i = 0; i < sil; i++) o[i] = x[i] * (i / sil) + x[n - sil + i] * (1 - i / sil)
  }
  aturRms(keluar, -24)
  for (const c of keluar) batasLembut(c, 0.9)
  return keluar
}

/** Gerbang derau: bagian yang lebih pelan dari 40 dB di bawah puncak diredam pelan-pelan (tanpa klik). */
function gerbang(L: Float32Array, R: Float32Array) {
  let puncak = 0
  for (let i = 0; i < L.length; i++) puncak = Math.max(puncak, Math.abs(L[i]), Math.abs(R[i]))
  const ambang = puncak * 0.01
  const a = Math.exp(-1 / (0.002 * RATE)), r = Math.exp(-1 / (0.08 * RATE))
  let env = 0, g = 1
  for (let i = 0; i < L.length; i++) {
    const v = Math.max(Math.abs(L[i]), Math.abs(R[i]))
    env = v > env ? a * env + (1 - a) * v : r * env + (1 - r) * v
    const target = env > ambang ? 1 : 0
    g += (target - g) * (target > g ? 0.05 : 0.0008)
    L[i] *= g
    R[i] *= g
  }
}

// ---------- ElevenLabs Sound Effects ----------

type SlotEl = { prompt: string; detik: number; loop?: boolean }

/**
 * Efek yang dibuat ElevenLabs dari teks, sekali saja lalu dipakai berulang (hemat kredit).
 * Tiap slot dibuat VARIASI_EL kali dengan prompt yang sedikit berbeda supaya video berurutan tidak terdengar sama.
 * Suasana panjang (hutan, kota, hujan) tetap dari Freesound karena kreditnya dihitung per detik.
 */
export const SLOT_EL: Record<string, SlotEl> = {
  whoosh: { prompt: 'smooth soft whoosh transition, clean, cinematic', detik: 1 },
  swipe: { prompt: 'quick light swoosh of a paper card sliding in, clean UI sound', detik: 0.6 },
  pop: { prompt: 'playful cartoon pop, bubbly, clean', detik: 0.5 },
  ketik: { prompt: 'short futuristic HUD data blips, soft digital beeps, clean', detik: 0.8 },
  dentum: { prompt: 'cinematic deep impact hit, punchy, short tail', detik: 1.5 },
  ding: { prompt: 'bright correct answer ding chime, game show, clean', detik: 1 },
  dun: { prompt: 'dramatic suspense sting, low orchestral hit', detik: 1.5 },
  tik: { prompt: 'single clean clock tick', detik: 0.5 },
  naik: { prompt: 'short rising tension riser, building suspense', detik: 1.5 },
  langkah: { prompt: 'steady footsteps walking on a hard floor, clean, no background noise', detik: 4, loop: true },
  boom: { prompt: 'distant volcanic eruption explosion boom, deep rumble tail', detik: 3 },
  gemuruh: { prompt: 'deep earthquake rumble, ground shaking, low frequency', detik: 3 },
  guntur: { prompt: 'loud thunder clap with rolling rumble', detik: 3 },
  'tr-angkasa': { prompt: 'sci-fi space whoosh transition with soft shimmer', detik: 1.2 },
  'tr-tubuh': { prompt: 'single deep heartbeat thump, close, clean', detik: 1 },
  'tr-laut': { prompt: 'water splash whoosh transition, short', detik: 1.2 },
  'tr-alam': { prompt: 'gentle wind gust whoosh transition, nature', detik: 1.2 },
  'tr-sejarah': { prompt: 'ancient taiko drum hit with a short whoosh', detik: 1.2 },
  'tr-sains': { prompt: 'clean futuristic technology swoosh transition, smooth', detik: 1.2 },
  'tr-bencana': { prompt: 'deep ominous boom transition, cinematic', detik: 1.8 },
}
const VARIASI_EL = 3
const GAYA_EL = ['', ', slightly brighter', ', slightly deeper and softer']

let sedangBuatEl = false
/** Pesan gagal terakhir, ditampilkan di kartu Pustaka suara supaya Bos tahu kenapa tidak terjadi apa-apa. */
let galatEl = ''

/** Buat efek ElevenLabs untuk slot yang belum lengkap. Pakai ELEVENLABS_API_KEY yang sama dengan narator. */
export async function buatEfekElevenLabs() {
  const kunci = process.env.ELEVENLABS_API_KEY
  if (!kunci) throw new Error('ELEVENLABS_API_KEY belum diisi di .env')
  if (sedangBuatEl) return { pesan: 'sedang berjalan' }
  sedangBuatEl = true
  galatEl = ''
  let tambah = 0
  let detikTotal = 0
  const gagal: string[] = []
  try {
    for (const [nama, el] of Object.entries(SLOT_EL)) {
      const daftar = bacaDaftar()
      const ada = (daftar[nama] ?? []).filter((x) => x.asal === 'elevenlabs' && existsSync(join(FOLDER, x.file)))
      for (let n = 0; n < VARIASI_EL; n++) {
        if (ada.some((x) => x.id === n + 1)) continue
        try {
          const prompt = el.prompt + GAYA_EL[n % GAYA_EL.length]
          const r = await fetch(`${process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io'}/v1/sound-generation?output_format=mp3_44100_128`, {
            method: 'POST',
            headers: { 'xi-api-key': kunci, 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: prompt, duration_seconds: el.detik, prompt_influence: 0.6, model_id: 'eleven_text_to_sound_v2', ...(el.loop ? { loop: true } : {}) }),
          })
          if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 160)}`)
          const file = `efek/${nama}/el-${n + 1}.wav`
          const tujuan = join(FOLDER, file)
          mkdirSync(join(tujuan, '..'), { recursive: true })
          const sementara = `${tujuan}.mp3`
          writeFileSync(sementara, Buffer.from(await r.arrayBuffer()))
          try {
            // Langkah dipakai berulang (loop), jadi jangan dipotong/dipudar seperti efek sekali bunyi.
            const st = bacaStereo(sementara)
            tulisWav(tujuan, el.loop ? (aturRms(st, -20), st) : olah(st, { jenis: 'efek', maks: el.detik + 0.5 }, true))
          } finally {
            unlinkSync(sementara)
          }
          const d = bacaDaftar()
          d[nama] = [...(d[nama] ?? []).filter((x) => !(x.asal === 'elevenlabs' && x.id === n + 1)), { id: n + 1, nama: prompt, oleh: 'ElevenLabs', url: '', file, asal: 'elevenlabs' }]
          simpanDaftar(d)
          tambah++
          detikTotal += el.detik
        } catch (e) {
          gagal.push(`${nama}: ${e instanceof Error ? e.message : e}`)
          // Kredit habis atau kunci salah: berhenti, jangan ulangi untuk tiap slot.
          if (/40[12]|quota|credit/i.test(String(e))) throw e
        }
      }
    }
  } catch (e) {
    if (!gagal.length) gagal.push(e instanceof Error ? e.message : String(e))
  } finally {
    sedangBuatEl = false
  }
  galatEl = gagal.length ? jelaskanGalatEl(gagal[0]) : ''
  catat(null, 'Bayu', `efek ElevenLabs: +${tambah} (${detikTotal.toFixed(1)} detik audio)${gagal.length ? `, gagal: ${gagal.slice(0, 3).join('; ')}` : ''}`)
  return { tambah, gagal }
}

function jelaskanGalatEl(pesan: string) {
  if (/missing_permissions|permission/i.test(pesan)) return `Kunci API ElevenLabs belum diberi izin Sound Effects. Buka elevenlabs.io → Developers → API Keys, edit kuncinya, nyalakan akses "Sound Effects", lalu klik lagi. (${pesan.slice(0, 120)})`
  if (/401|invalid_api_key/i.test(pesan)) return `Kunci API ElevenLabs ditolak (401). Cek ELEVENLABS_API_KEY di .env. (${pesan.slice(0, 120)})`
  if (/quota|credit|402/i.test(pesan)) return `Kredit ElevenLabs tidak cukup. (${pesan.slice(0, 120)})`
  return pesan.slice(0, 240)
}

// ---------- musik ElevenLabs ----------

/** Dua lagu per emosi, warna berbeda, supaya video berurutan tidak selalu memakai lagu yang sama. */
const MUSIK_EL: Record<string, [string, string]> = {
  tegang: ['tense cinematic underscore, pulsing low strings, ticking percussion, suspenseful', 'tense electronic underscore, dark synth pulse, deep hits, suspenseful'],
  misteri: ['mysterious ambient underscore, soft plucked harp, airy pads, curious', 'mysterious cinematic underscore, celesta, low strings, curious and wondering'],
  epik: ['epic cinematic orchestral underscore, big drums, heroic brass, building', 'epic hybrid trailer underscore, taiko drums, soaring strings, powerful'],
  ceria: ['upbeat playful underscore, marimba, claps, ukulele, cheerful', 'bright happy pop underscore, plucky synths, light drums, optimistic'],
  santai: ['calm lofi chill underscore, soft electric piano, warm vinyl-free beat', 'relaxed acoustic underscore, soft guitar, light percussion, warm'],
  lucu: ['quirky comedic underscore, pizzicato strings, bassoon, bouncy', 'funny cartoon underscore, xylophone, tuba, playful and silly'],
  haru: ['emotional gentle piano and strings underscore, warm, hopeful', 'touching cinematic underscore, soft piano, cello, heartfelt and uplifting'],
}
const AKHIRAN_MUSIK = ', instrumental only, no vocals, steady energy throughout, background music for a short educational video, mixes well under narration'
const DETIK_MUSIK = 45

let sedangMusikEl = false

/** Buat pustaka musik ElevenLabs (lagu yang sudah ada dilewati). Lagu disimpan sebagai el-1/el-2 per emosi dan diputar berulang. */
export async function buatMusikElevenLabs() {
  const kunci = process.env.ELEVENLABS_API_KEY
  if (!kunci) throw new Error('ELEVENLABS_API_KEY belum diisi di .env')
  if (sedangMusikEl) return { pesan: 'sedang berjalan' }
  sedangMusikEl = true
  galatEl = ''
  let tambah = 0
  const gagal: string[] = []
  try {
    for (const [emosi, gaya] of Object.entries(MUSIK_EL)) {
      for (let n = 0; n < gaya.length; n++) {
        const tujuan = join(FOLDER, 'musik', emosi, `el-${n + 1}.wav`)
        if (existsSync(tujuan)) continue
        try {
          const kirim = (instrumental: boolean) =>
            fetch(`${process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io'}/v1/music?output_format=mp3_44100_128`, {
              method: 'POST',
              headers: { 'xi-api-key': kunci, 'Content-Type': 'application/json' },
              body: JSON.stringify({ prompt: gaya[n] + AKHIRAN_MUSIK, music_length_ms: DETIK_MUSIK * 1000, ...(instrumental ? { force_instrumental: true } : {}) }),
            })
          let r = await kirim(true)
          // Kalau parameter instrumental tidak dikenal, coba lagi tanpa (prompt sudah meminta tanpa vokal).
          if (r.status === 422) r = await kirim(false)
          if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 160)}`)
          mkdirSync(join(tujuan, '..'), { recursive: true })
          const sementara = `${tujuan}.mp3`
          writeFileSync(sementara, Buffer.from(await r.arrayBuffer()))
          try {
            tulisWav(tujuan, loopMulus(bacaStereo(sementara)))
          } finally {
            unlinkSync(sementara)
          }
          tambah++
        } catch (e) {
          gagal.push(`${emosi}: ${e instanceof Error ? e.message : e}`)
          if (/40[12]|quota|credit|permission/i.test(String(e))) throw e
        }
      }
    }
  } catch (e) {
    if (!gagal.length) gagal.push(e instanceof Error ? e.message : String(e))
  } finally {
    sedangMusikEl = false
  }
  galatEl = gagal.length ? jelaskanGalatEl(gagal[0]).replace('Sound Effects', 'Music Generation') : ''
  catat(null, 'Bayu', `musik ElevenLabs: +${tambah} lagu${gagal.length ? `, gagal: ${gagal.slice(0, 3).join('; ')}` : ''}`)
  return { tambah, gagal }
}

/** Ujung lagu dipudar silang ke awalnya (2 detik) supaya saat diputar berulang tidak terdengar sambungan. */
function loopMulus(st: Stereo): Stereo {
  const sil = Math.min(Math.round(2 * RATE), Math.floor(st[0].length / 4))
  const n = st[0].length - sil
  const keluar: Stereo = [new Float32Array(n), new Float32Array(n)]
  for (const c of [0, 1] as const) {
    const x = st[c], o = keluar[c]
    o.set(x.subarray(0, n))
    for (let i = 0; i < sil; i++) {
      const t = i / sil
      o[i] = x[i] * Math.sqrt(t) + x[n + i] * Math.sqrt(1 - t)
    }
  }
  aturRms(keluar, -18)
  for (const c of keluar) batasLembut(c, 0.9)
  return keluar
}

/** Hapus satu efek dari pustaka (dari tombol ✕ di dashboard). */
export function hapusEfek(slot: string, file: string) {
  const d = bacaDaftar()
  const item = (d[slot] ?? []).find((x) => x.file === file)
  if (!item) throw new Error('efek tidak ditemukan')
  rmSync(join(FOLDER, item.file), { force: true })
  d[slot] = d[slot].filter((x) => x !== item && x.file !== file)
  simpanDaftar(d)
  catat(null, 'Bos', `efek dihapus: ${slot} (${item.nama.slice(0, 40)})`)
  return statusPustaka()
}

/** Path file efek untuk diputar di dashboard (hanya file yang tercatat di daftar). */
export function fileEfek(slot: string, file: string) {
  const item = (bacaDaftar()[slot] ?? []).find((x) => x.file === file)
  return item ? join(FOLDER, item.file) : null
}

// ---------- musik dari YouTube Audio Library ----------

const amanNama = (s: string) => s.replace(/\.[a-z0-9]+$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'lagu'

/** Simpan lagu unggahan Bos (aslinya disimpan juga di data/, supaya bisa diolah ulang). */
export function simpanMusik(emosi: string, namaFile: string, isi: Buffer) {
  if (!(MUSIK as readonly string[]).includes(emosi)) throw new Error('emosi tidak dikenal')
  if (isi.length < 10_000) throw new Error('file terlalu kecil')
  const nama = amanNama(namaFile)
  mkdirSync(join(ASLI_MUSIK, emosi), { recursive: true })
  const asli = join(ASLI_MUSIK, emosi, `${nama}.mp3`)
  writeFileSync(asli, isi)
  const tujuan = join(FOLDER, 'musik', emosi, `${nama}.wav`)
  mkdirSync(join(tujuan, '..'), { recursive: true })
  try {
    const st = bacaStereo(asli)
    if (st[0].length < RATE * 10) throw new Error('lagu terlalu pendek (minimal 10 detik)')
    aturRms(st, -18)
    for (const c of st) batasLembut(c, 0.9)
    tulisWav(tujuan, st)
  } catch (e) {
    rmSync(asli, { force: true })
    throw e
  }
  catat(null, 'Bos', `musik baru (${emosi}): ${nama}`)
  return statusPustaka()
}

export function fileMusik(emosi: string, nama: string) {
  const f = join(FOLDER, 'musik', emosi, `${amanNama(nama)}.wav`)
  return (MUSIK as readonly string[]).includes(emosi) && existsSync(f) ? f : null
}

export function hapusMusik(emosi: string, nama: string) {
  if (!(MUSIK as readonly string[]).includes(emosi)) throw new Error('emosi tidak dikenal')
  const n = amanNama(nama)
  rmSync(join(FOLDER, 'musik', emosi, `${n}.wav`), { force: true })
  rmSync(join(ASLI_MUSIK, emosi, `${n}.mp3`), { force: true })
  return statusPustaka()
}

const daftarMusik = (emosi: string) => {
  const d = join(FOLDER, 'musik', emosi)
  return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.wav')).sort() : []
}

// ---------- pemilihan per video ----------

export type PilihanSuara = { suara: Record<string, string>; musik: string | null; kredit: string[] }

/**
 * Suara untuk satu video: tiap slot yang punya rekaman memakai salah satunya (acak-tetap per video),
 * sisanya tetap sintetis. Musik dari unggahan Bos kalau emosi itu punya lagu; nama file yang memuat
 * nama tema (mis. "angkasa-...") diutamakan untuk video bertema sama.
 */
export function pilihSuara(videoId: number, emosi: string, tema: Tema): PilihanSuara {
  const daftar = bacaDaftar()
  const suara: Record<string, string> = {}
  for (const [slot, isi] of Object.entries(daftar)) {
    const semua = isi.filter((x) => existsSync(join(FOLDER, x.file)))
    // Efek buatan ElevenLabs diutamakan; Freesound hanya dipakai kalau slot itu belum punya.
    const el = semua.filter((x) => x.asal === 'elevenlabs')
    const ada = el.length ? el : semua
    if (ada.length) suara[slot] = `pustaka/${ada[pilihIndeks(`${videoId}-${slot}`, ada.length)].file}`
  }
  const lagu = daftarMusik(emosi)
  const cocok = lagu.filter((f) => f.toLowerCase().includes(tema))
  const kolam = cocok.length ? cocok : lagu
  const musik = kolam.length ? `pustaka/musik/${emosi}/${kolam[pilihIndeks(`${videoId}-musik`, kolam.length)]}` : null
  return { suara, musik, kredit: [] }
}

/** Baris keterangan suara untuk deskripsi YouTube, sesuai yang benar-benar dipakai video ini. */
export function keteranganSuara(videoId: number, naskah: { musik?: string; tema?: Tema; shot?: { set: string }[] }): string {
  if (!Array.isArray(naskah.shot) || !naskah.musik) return 'Music & sound effects: original, composed in-house.'
  const p = pilihSuara(videoId, naskah.musik, temaDari(naskah as Parameters<typeof temaDari>[0]))
  const musik = p.musik && /\/el-\d+\.wav$/.test(p.musik) ? 'Music: original, composed for this channel.' : p.musik ? `Music: "${p.musik.split('/').pop()!.replace(/\.wav$/, '').replace(/-/g, ' ')}" (YouTube Audio Library)` : 'Music: original, composed in-house.'
  const daftar = bacaDaftar()
  const pakaiFreesound = Object.values(p.suara).some((f) => Object.values(daftar).flat().some((x) => `pustaka/${x.file}` === f && x.asal !== 'elevenlabs'))
  const efek = pakaiFreesound ? 'Sound effects: original + Freesound.org (CC0).' : 'Sound effects: original.'
  return `${musik}\n${efek}`
}

export function statusPustaka() {
  const daftar = bacaDaftar()
  return {
    kunci: Boolean(process.env.FREESOUND_API_KEY),
    kunciEl: Boolean(process.env.ELEVENLABS_API_KEY),
    sedangIsi,
    sedangBuatEl,
    sedangMusikEl,
    galatEl,
    laguElTotal: Object.values(MUSIK_EL).flat().length,
    slotEl: Object.keys(SLOT_EL).length * VARIASI_EL,
    item: Object.fromEntries(Object.entries(daftar).map(([s, l]) => [s, l.filter((x) => existsSync(join(FOLDER, x.file))).map((x) => ({ file: x.file, nama: x.nama, asal: x.asal ?? 'freesound' }))])),
    efek: Object.fromEntries([...new Set([...Object.keys(SLOT), ...Object.keys(SLOT_EL)])].map((s) => [s, (daftar[s] ?? []).filter((x) => existsSync(join(FOLDER, x.file))).length])),
    perSlot: PER_SLOT,
    musik: Object.fromEntries(MUSIK.map((m) => [m, daftarMusik(m).map((f) => f.replace(/\.wav$/, ''))])),
  }
}

if (process.argv[1]?.endsWith('pustaka-suara.ts')) {
  isiPustaka().then((h) => console.log(h))
}
