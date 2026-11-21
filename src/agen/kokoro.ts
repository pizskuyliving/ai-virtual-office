import { unlinkSync, writeFileSync } from 'node:fs'
import type { Kata } from '../../remotion/tipe.ts'
import { adalahCerita, narasiDari, type NaskahApaPun } from '../format.ts'
import { bacaStereo, ffmpegRemotion } from '../olah-suara.ts'

// Kokoro (TTS open-weight, lisensi Apache) yang berjalan sendiri di VPS sebagai container Docker "kokoro"
// (Kokoro-FastAPI versi CPU, hanya listen di 127.0.0.1). Gratis dan tanpa kuota, dipakai sejak kredit
// ElevenLabs habis (21 Nov 2026).
//
// Narasi dibuat per potongan (kalimat atau frasa), bukan sekali jalan. Perbandingan VID-76 (Kokoro sekali jalan)
// dengan video ElevenLabs lama: Kokoro bicara sekitar 12% lebih cepat dan jedanya pendek (16 jeda >= 0,35 detik
// dibanding 29), sehingga terdengar terburu-buru. Dengan potongan, jeda titik, tanda tanya, titik-titik, dan
// pergantian shot diatur sendiri, tempo bisa berbeda per bagian cerita, dan waktu kata yang meleset (mis. angka
// "1965" diucapkan "nineteen sixty-five") hanya memengaruhi potongan itu, bukan seluruh subtitle.
//
// Uji cepat di server: sudo -u studio npx tsx src/agen/kokoro.ts "kalimat uji"

export const urlKokoro = () => process.env.KOKORO_URL || 'http://127.0.0.1:8880'
/** Narator utama. Dipilih pemilik dari uji dengar: am_fenrir. */
export const naratorKokoro = () => process.env.SUARA_KOKORO_NARATOR || 'am_fenrir'

const RATE = 44100

/**
 * Jeda (detik) yang disisipkan sesudah potongan, menurut tanda baca terakhirnya. Jeda yang terdengar sekitar 0,2 detik
 * lebih panjang (sisa napas di ujung kata + margin potong). Target: jeda kalimat terdengar 0,4-0,55 detik seperti
 * narasi ElevenLabs lama. Setelan pertama (titik 0,38) terdengar 0,55-0,75 detik di VID-77: 22 jeda di atas 0,6 detik
 * dibanding 5 di video ElevenLabs.
 */
export const JEDA = { titik: 0.24, tanya: 0.32, seru: 0.28, elipsis: 0.42, titikDua: 0.18, gantiSuara: 0.1, polos: 0.06, tambahShot: 0.08, dramatis: 0.22 }

/** Tempo per bagian cerita, dikalikan KOKORO_KECEPATAN. Keputusan dan twist sengaja lebih pelan supaya terasa tegang. */
export const TEMPO: Record<string, number> = { hook: 1, cerita: 0.97, keputusan: 0.92, jawaban: 0.97, twist: 0.94 }

type Bacaan = { mp3: Buffer; token: Kata[] }

/**
 * Satu permintaan ke /dev/captioned_speech: audio mp3 + waktu per token (detik).
 * Token Kokoro mirip kata, tapi tanda baca keluar sebagai token sendiri dan angka diucapkan sebagai kata;
 * cocokkan ke naskah dengan cocokkanKata.
 */
export async function bacakanKokoro(suara: string, teks: string, kecepatan = Number(process.env.KOKORO_KECEPATAN || 1)): Promise<Bacaan> {
  let r: Response
  try {
    r = await fetch(`${urlKokoro()}/dev/captioned_speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'kokoro', input: teks, voice: suara, response_format: 'mp3', speed: kecepatan, stream: false, return_timestamps: true }),
      // CPU 2 core: satu kalimat beberapa detik. Beri ruang longgar kalau server sedang merender.
      signal: AbortSignal.timeout(180_000),
    })
  } catch (e) {
    throw new Error(`Kokoro tidak bisa dihubungi di ${urlKokoro()} (cek: sudo docker ps; sudo docker logs kokoro): ${e instanceof Error ? e.message : e}`)
  }
  if (!r.ok) throw new Error(`Kokoro ${r.status}: ${(await r.text()).slice(0, 300)}`)
  if ((r.headers.get('content-type') || '').startsWith('audio/')) throw new Error('Kokoro mengirim audio tanpa timestamp kata, subtitle tidak bisa disinkronkan')
  return bacaRespons(await r.text())
}

/** Respons bisa satu JSON atau beberapa baris JSON (mode stream). Potongan audio disambung, token digabung. */
export function bacaRespons(isi: string): Bacaan {
  let bagian: Record<string, unknown>[]
  try {
    bagian = [JSON.parse(isi)]
  } catch {
    bagian = isi
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean)
      .map((b) => JSON.parse(b))
  }
  const audio: Buffer[] = []
  const token: Kata[] = []
  for (const b of bagian) {
    const isiAudio = b.audio
    const a = typeof isiAudio === 'string' ? isiAudio : Object.values(b).find((x): x is string => typeof x === 'string' && x.length > 500)
    if (a) audio.push(Buffer.from(a, 'base64'))
    const daftar = (b.timestamps ?? b.words) as unknown
    if (!Array.isArray(daftar)) continue
    for (const w of daftar as Record<string, unknown>[]) {
      const kata = String(w.word ?? w.text ?? '').trim()
      const mulai = Number(w.start_time ?? w.start)
      const selesai = Number(w.end_time ?? w.end)
      if (kata && Number.isFinite(mulai) && Number.isFinite(selesai)) token.push({ kata, mulai: Math.max(0, mulai), selesai: Math.max(0, selesai) })
    }
  }
  if (!audio.length) throw new Error('Kokoro tidak mengirim audio')
  if (!token.length) throw new Error('Kokoro tidak mengirim timestamp kata, subtitle tidak bisa disinkronkan')
  return { mp3: Buffer.concat(audio), token }
}

const huruf = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '')

/** Sebar kata di rentang waktu [a, b] menurut panjang hurufnya. */
function sebar(kata: string[], a: number, b: number): Kata[] {
  const bobot = kata.map((w) => huruf(w).length + 1)
  const total = bobot.reduce((x, y) => x + y, 0) || 1
  let t = a
  return kata.map((w, i) => {
    const d = ((b - a) * bobot[i]) / total
    const k = { kata: w, mulai: t, selesai: t + d }
    t += d
    return k
  })
}

/**
 * Cocokkan token Kokoro ke kata naskah. Hasil selalu sejumlah kata naskah (wajib untuk subtitle dan pembagian shot).
 * Token tanda baca dibuang, token yang menyusun satu kata digabung ("do" "n't"). Kata yang ucapannya berbeda dari
 * tulisannya (angka, singkatan) tidak merusak sisanya: pencocokan menyambung lagi di kata berikutnya yang cocok,
 * dan hanya kata di antaranya yang waktunya disebar. `kira` = jumlah kata yang waktunya diperkirakan.
 */
export function cocokkanKata(token: Kata[], asli: string[]): { kata: Kata[]; kira: number } {
  const t = token.filter((k) => huruf(k.kata))
  const n = asli.length
  if (!t.length) return { kata: sebar(asli, 0, n * 0.35), kira: n }
  // Indeks token sesudah kata i kalau kata i bisa disusun tepat dari token mulai j, atau -1.
  const cocokDi = (i: number, j: number) => {
    const target = huruf(asli[i])
    let gabung = ''
    let e = j
    while (e < t.length && gabung.length < target.length) gabung += huruf(t[e++].kata)
    return gabung === target ? e : -1
  }
  const hasil: (Kata | null)[] = new Array(n).fill(null)
  let kira = 0
  let i = 0
  let j = 0
  while (i < n) {
    if (!huruf(asli[i])) {
      i++
      continue
    }
    const e = j < t.length ? cocokDi(i, j) : -1
    if (e > 0) {
      hasil[i] = { kata: asli[i], mulai: t[j].mulai, selesai: t[e - 1].selesai }
      i++
      j = e
      continue
    }
    // Cari titik sambung terdekat: kata naskah ke-(i+dk) cocok di token ke-(j+dj), dan kata sesudahnya juga cocok
    // (supaya kata pendek seperti "a" tidak menyambung di tempat yang salah).
    let sambung: [number, number] | null = null
    for (let dk = 1; dk <= 5 && !sambung && i + dk < n; dk++) {
      if (!huruf(asli[i + dk])) continue
      for (let dj = 1; dj <= 15 && j + dj < t.length; dj++) {
        const e2 = cocokDi(i + dk, j + dj)
        if (e2 < 0) continue
        const lanjut = i + dk + 1
        if (lanjut < n && huruf(asli[lanjut]) && e2 < t.length && cocokDi(lanjut, e2) < 0) continue
        sambung = [dk, dj]
        break
      }
    }
    if (!sambung) {
      // Tidak ada titik sambung: sisa kata disebar di sisa token.
      const a = j < t.length ? t[j].mulai : (t.at(-1)?.selesai ?? 0)
      const b = Math.max(a, t.at(-1)?.selesai ?? a)
      const sisa = asli.slice(i)
      sebar(sisa, a, b).forEach((k, x) => (hasil[i + x] = k))
      kira += sisa.length
      break
    }
    const [dk, dj] = sambung
    sebar(asli.slice(i, i + dk), t[j].mulai, t[j + dj - 1].selesai).forEach((k, x) => (hasil[i + x] = k))
    kira += dk
    i += dk
    j += dj
  }
  // Kata tanpa huruf (tanda pisah sendirian) tidak diucapkan: durasi nol di posisi kata sebelumnya.
  let akhir = t[0].mulai
  const kata = hasil.map((k, x) => {
    if (k) {
      akhir = k.selesai
      return k
    }
    return { kata: asli[x], mulai: akhir, selesai: akhir }
  })
  return { kata, kira }
}

/** Waktu kata untuk teks naskah satu potongan. */
export function kataNaskah(token: Kata[], teks: string) {
  return cocokkanKata(token, teks.split(/\s+/).filter(Boolean))
}

/** Satu potongan narasi yang dibacakan Kokoro sekali minta. */
export type Segmen = {
  /** Teks yang dikirim ke Kokoro (boleh memakai tanda baca dari arahan suara). */
  teks: string
  /** Kata naskah asli untuk subtitle; jumlahnya sama dengan kata di `teks`. */
  kata: string[]
  suara: string
  kecepatan: number
  /** Jeda sesudah potongan ini (detik). */
  jeda: number
}

const DRAMATIS = /\[(short pause|pause|long pause|dramatic|suspenseful|dramatic pause)\]/i

/** Jeda sesudah kata yang mengakhiri potongan, menurut tanda bacanya. Null = kata ini tidak mengakhiri potongan. */
function jedaTandaBaca(w: string): number | null {
  const ujung = w.replace(/["”'’)\]]+$/, '')
  if (/(\.\.\.|…)$/.test(ujung)) return JEDA.elipsis
  if (/\?$/.test(ujung)) return JEDA.tanya
  if (/!$/.test(ujung)) return JEDA.seru
  if (/\.$/.test(ujung)) return JEDA.titik
  if (/[:;]$/.test(ujung)) return JEDA.titikDua
  return null
}

/**
 * Pecah narasi menjadi potongan per kalimat atau frasa. `arahan` (opsional) = satu potongan per kata dari sutradara
 * suara (arahan-suara.ts): Kokoro tidak membaca audio tag, jadi tag dibuang, tapi tanda bacanya dipakai untuk intonasi
 * dan tag jeda dramatis menjadi jeda sebelum kata itu. `suaraPerKata` (opsional) = suara tokoh untuk kutipan.
 */
export function susunSegmen(naskah: NaskahApaPun, arahan: string[] | null, narator: string, suaraPerKata: string[] | null = null): Segmen[] {
  const dasar = Number(process.env.KOKORO_KECEPATAN || 1)
  const peran = adalahCerita(naskah) ? naskah.shot.map((s) => s.peran) : []
  const kata: { asli: string; baca: string; shot: number; suara: string; jedaSebelum: number }[] = []
  narasiDari(naskah).forEach((narasi, s) => {
    for (const w of narasi.split(/\s+/).filter(Boolean)) {
      const g = kata.length
      const arah = arahan?.[g] ?? w
      kata.push({ asli: w, baca: arah.replace(/\[[^\]]*\]\s*/g, '').trim() || w, shot: s, suara: suaraPerKata?.[g] ?? narator, jedaSebelum: DRAMATIS.test(arah) ? JEDA.dramatis : 0 })
    }
  })
  const segmen: Segmen[] = []
  let kini: typeof kata = []
  kata.forEach((k, x) => {
    kini.push(k)
    const berikut = kata[x + 1]
    const tb = jedaTandaBaca(k.baca)
    const gantiShot = !berikut || berikut.shot !== k.shot
    const gantiSuara = !!berikut && berikut.suara !== k.suara
    const dramatis = berikut?.jedaSebelum ?? 0
    if (!berikut || tb !== null || gantiShot || gantiSuara || dramatis) {
      const jeda = !berikut ? 0 : Math.max(tb ?? JEDA.polos, gantiSuara ? JEDA.gantiSuara : 0, dramatis) + (gantiShot ? JEDA.tambahShot : 0)
      segmen.push({ teks: kini.map((w) => w.baca).join(' '), kata: kini.map((w) => w.asli), suara: k.suara, kecepatan: dasar * (TEMPO[peran[k.shot]] ?? 0.97), jeda })
      kini = []
    }
  })
  return segmen
}

/** Batas suara di awal dan akhir potongan (sampel), supaya jeda yang dipasang tidak ditambah senyap bawaan Kokoro. */
export function batasSuara(pcm: Float32Array): [number, number] {
  const w = Math.round(RATE * 0.01)
  const n = Math.floor(pcm.length / w)
  if (!n) return [0, pcm.length]
  const db = new Float64Array(n)
  let puncak = -120
  for (let k = 0; k < n; k++) {
    let s = 0
    for (let x = k * w; x < (k + 1) * w; x++) s += pcm[x] * pcm[x]
    db[k] = 10 * Math.log10(s / w + 1e-12)
    puncak = Math.max(puncak, db[k])
  }
  const ambang = Math.max(-55, puncak - 40)
  let a = 0
  while (a < n && db[a] < ambang) a++
  let b = n - 1
  while (b > a && db[b] < ambang) b--
  if (a >= n) return [0, pcm.length]
  // Sisakan 20 ms sebelum suara dan 60 ms ekor sesudahnya.
  return [Math.max(0, (a - 2) * w), Math.min(pcm.length, (b + 7) * w)]
}

export type IoSuara = { dekode: (mp3: Buffer, sementara: string) => Float32Array; tulis: (pcm: Float32Array, file: string) => void }

const ioBawaan: IoSuara = {
  dekode: (mp3, sementara) => {
    writeFileSync(sementara, mp3)
    try {
      return bacaStereo(sementara)[0]
    } finally {
      unlinkSync(sementara)
    }
  },
  tulis: (pcm, file) => {
    const buf = Buffer.alloc(pcm.length * 2)
    for (let i = 0; i < pcm.length; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), i * 2)
    ffmpegRemotion()(['-y', '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '192k', file], { input: buf })
  },
}

/** Bacakan semua potongan, sambung dengan jedanya, tulis mp3, dan kembalikan waktu kata gabungan. */
export async function buatNarasiKokoro(segmen: Segmen[], file: string, io: IoSuara = ioBawaan): Promise<{ kata: Kata[]; kira: number }> {
  const potongan: Float32Array[] = []
  const kata: Kata[] = []
  let posisi = 0
  let kira = 0
  for (const [i, s] of segmen.entries()) {
    const { mp3, token } = await bacakanKokoro(s.suara, s.teks, s.kecepatan)
    const pcmPenuh = io.dekode(mp3, `${file}.potongan${i}.mp3`)
    const [a, b] = batasSuara(pcmPenuh)
    const pcm = pcmPenuh.subarray(a, b)
    const geserAwal = a / RATE
    const panjang = pcm.length / RATE
    const cocok = cocokkanKata(
      token.map((k) => ({ ...k, mulai: k.mulai - geserAwal, selesai: k.selesai - geserAwal })),
      s.kata,
    )
    kira += cocok.kira
    const offset = posisi / RATE
    for (const k of cocok.kata) {
      const mulai = Math.min(panjang, Math.max(0, k.mulai))
      kata.push({ kata: k.kata, mulai: offset + mulai, selesai: offset + Math.min(panjang, Math.max(mulai, k.selesai)) })
    }
    potongan.push(pcm)
    posisi += pcm.length
    const jeda = Math.round(s.jeda * RATE)
    if (jeda) {
      potongan.push(new Float32Array(jeda))
      posisi += jeda
    }
  }
  const semua = new Float32Array(posisi)
  let o = 0
  for (const p of potongan) {
    semua.set(p, o)
    o += p.length
  }
  io.tulis(semua, file)
  return { kata, kira }
}

if (process.argv[1]?.endsWith('kokoro.ts')) {
  const teks = process.argv.slice(2).join(' ') || "You're a cat, and you just slipped off a high balcony. Ten floors down. What happens next? In 1965, nobody knew."
  const naskah = { adegan: [{ narasi: teks }] } as unknown as NaskahApaPun
  const segmen = susunSegmen(naskah, null, naratorKokoro())
  buatNarasiKokoro(segmen, '/tmp/kokoro-uji.mp3')
    .then(({ kata, kira }) => {
      console.log(`audio: /tmp/kokoro-uji.mp3, ${segmen.length} potongan, ${kata.length} kata, ${kira} kata waktunya diperkirakan`)
      for (const k of kata) console.log(`  ${k.kata}  ${k.mulai.toFixed(2)}-${k.selesai.toFixed(2)}`)
    })
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e)
      process.exit(1)
    })
}
