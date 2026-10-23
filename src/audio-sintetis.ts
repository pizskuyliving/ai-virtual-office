import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MUSIK } from '../remotion/tipe.ts'

// Musik latar dan efek suara dibuat sendiri dari rumus (sintesis), jadi bebas hak cipta
// dan tidak perlu diunduh. File dibuat sekali di remotion/public/sfx saat render pertama.
const RATE = 32000
const FOLDER = 'remotion/public/sfx'
// Naikkan angka ini kalau rumus suara diubah, supaya file lama dibuat ulang.
const VERSI = 3

function simpanWav(nama: string, data: Float32Array) {
  let puncak = 0
  for (const x of data) puncak = Math.max(puncak, Math.abs(x))
  const skala = puncak > 0 ? 0.89 / puncak : 1
  const buf = Buffer.alloc(44 + data.length * 2)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + data.length * 2, 4)
  buf.write('WAVEfmt ', 8)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(RATE, 24)
  buf.writeUInt32LE(RATE * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(data.length * 2, 40)
  data.forEach((x, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x * skala)) * 32767), 44 + i * 2))
  writeFileSync(join(FOLDER, nama), buf)
}

// Derau yang selalu sama (bukan Math.random), supaya hasilnya bisa diulang.
function derau(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 31 - 1
  }
}

const nada = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// ---------- efek suara ----------

function whoosh() {
  const n = Math.round(RATE * 0.45)
  const out = new Float32Array(n)
  const acak = derau(7)
  let lp = 0
  let lp2 = 0
  for (let i = 0; i < n; i++) {
    const t = i / n
    const cutoff = 0.02 + 0.25 * Math.sin(Math.PI * t) ** 2
    lp += cutoff * (acak() - lp)
    lp2 += cutoff * (lp - lp2)
    out[i] = (lp - lp2 * 0.6) * Math.sin(Math.PI * t) ** 1.5
  }
  return out
}

function pop() {
  const n = Math.round(RATE * 0.12)
  const out = new Float32Array(n)
  let fase = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    fase += (2 * Math.PI * (500 + 900 * (t / 0.12))) / RATE
    out[i] = Math.sin(fase) * Math.exp(-t * 38)
  }
  return out
}

function ding() {
  const n = Math.round(RATE * 0.9)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    out[i] = (Math.sin(2 * Math.PI * 1318.5 * t) + 0.5 * Math.sin(2 * Math.PI * 2637 * t) + 0.25 * Math.sin(2 * Math.PI * 3955.5 * t)) * Math.exp(-t * 5) * Math.min(1, t * 400)
  }
  return out
}

function boom() {
  const n = Math.round(RATE * 0.7)
  const out = new Float32Array(n)
  const acak = derau(3)
  let fase = 0
  let lp = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    fase += (2 * Math.PI * (35 + 90 * Math.exp(-t * 14))) / RATE
    lp += 0.08 * (acak() - lp)
    out[i] = Math.sin(fase) * Math.exp(-t * 4.5) + lp * Math.exp(-t * 9) * 0.8
  }
  return out
}

function klik() {
  const n = Math.round(RATE * 0.05)
  const out = new Float32Array(n)
  const acak = derau(11)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    out[i] = (acak() * 0.6 + Math.sin(2 * Math.PI * 2200 * t)) * Math.exp(-t * 120)
  }
  return out
}

function kilau() {
  const n = Math.round(RATE * 0.7)
  const out = new Float32Array(n)
  const not = [88, 91, 95, 100]
  not.forEach((m, k) => {
    const mulai = Math.round(k * 0.07 * RATE)
    for (let i = mulai; i < n; i++) {
      const t = (i - mulai) / RATE
      out[i] += Math.sin(2 * Math.PI * nada(m) * t) * Math.exp(-t * 9) * 0.5
    }
  })
  return out
}

/** Rentetan ketikan keyboard, sekitar 0,5 detik. */
function ketik() {
  const n = Math.round(RATE * 0.55)
  const out = new Float32Array(n)
  const acak = derau(23)
  const jeda = [0, 0.07, 0.13, 0.21, 0.27, 0.36, 0.42, 0.5]
  jeda.forEach((j, k) => {
    const a = Math.round(j * RATE)
    const nada = 1600 + (k % 3) * 400
    for (let i = a; i < Math.min(n, a + RATE * 0.03); i++) {
      const t = (i - a) / RATE
      out[i] += (acak() * 0.7 + Math.sin(2 * Math.PI * nada * t) * 0.5) * Math.exp(-t * 160) * (0.7 + (k % 2) * 0.3)
    }
  })
  return out
}

/** Dentum pendek untuk stempel: hentakan rendah + derau tebal. */
function dentum() {
  const n = Math.round(RATE * 0.4)
  const out = new Float32Array(n)
  const acak = derau(31)
  let fase = 0
  let lp = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    fase += (2 * Math.PI * (55 + 140 * Math.exp(-t * 30))) / RATE
    lp += 0.25 * (acak() - lp)
    out[i] = Math.sin(fase) * Math.exp(-t * 11) + lp * Math.exp(-t * 35) * 1.2
  }
  return out
}

/** Desir pendek untuk teks kecil yang masuk dari samping. */
function swipe() {
  const n = Math.round(RATE * 0.22)
  const out = new Float32Array(n)
  const acak = derau(41)
  let lp = 0
  for (let i = 0; i < n; i++) {
    const t = i / n
    lp += (0.1 + 0.5 * t) * (acak() - lp)
    out[i] = lp * Math.sin(Math.PI * t) ** 2
  }
  return out
}

// ---------- musik latar (loop 16 bar) ----------
// Semua musik disusun dari rumus di bawah (bukan sampel/rekaman orang lain), jadi aman dari klaim Content ID.

type Gaya = {
  bpm: number
  akor: number[][]
  /** Pola drum: penuh (pop), ringan (hi-hat tipis), lofi, taiko (tom besar), detak (degup jantung), tanpa. */
  drum: 'penuh' | 'ringan' | 'lofi' | 'taiko' | 'detak' | 'tanpa'
  /** Instrumen melodi: arp (petik 8 not), staccato (stab pendek di ketukan lemah), piano (lambat, gema panjang), ostinato (denyut 16 not rendah). */
  petik: 'arp' | 'staccato' | 'piano' | 'ostinato'
  /** Kecerahan pad (0 = sinus lembut, makin besar makin terang). */
  terang: number
}

const GAYA: Record<(typeof MUSIK)[number], Gaya> = {
  // I - V - vi - IV di C mayor
  ceria: { bpm: 112, akor: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], drum: 'penuh', petik: 'arp', terang: 0.35 },
  // i - VI - III - VII di A minor
  misteri: { bpm: 88, akor: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], drum: 'ringan', petik: 'arp', terang: 0.15 },
  // ii7 - V7 - Imaj7 - vi7 lofi
  santai: { bpm: 80, akor: [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]], drum: 'lofi', petik: 'arp', terang: 0.2 },
  // i - VI - III - VII di D minor, tom besar: sejarah, kerajaan, skala raksasa
  epik: { bpm: 96, akor: [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]], drum: 'taiko', petik: 'ostinato', terang: 0.4 },
  // I - vi - IV - V di F mayor, stab pendek memantul: kejadian konyol, kebetulan lucu
  lucu: { bpm: 124, akor: [[65, 69, 72], [62, 65, 69], [58, 62, 65], [60, 64, 67]], drum: 'ringan', petik: 'staccato', terang: 0.25 },
  // I - V - vi - IV di G mayor tanpa drum: kisah manusia, pengorbanan, inspiratif
  haru: { bpm: 70, akor: [[55, 59, 62, 66], [50, 54, 57, 62], [52, 55, 59, 62], [48, 52, 55, 59]], drum: 'tanpa', petik: 'piano', terang: 0.1 },
  // i - i - VI - VII di E minor dengan degup: bahaya, bencana, misteri yang menegangkan
  tegang: { bpm: 100, akor: [[52, 55, 59], [52, 55, 59], [48, 52, 55], [50, 54, 57]], drum: 'detak', petik: 'ostinato', terang: 0.2 },
}

function musik(nama: (typeof MUSIK)[number]) {
  const g = GAYA[nama]
  const ketuk = 60 / g.bpm
  const bar = ketuk * 4
  const total = bar * 16
  const n = Math.round(total * RATE)
  const out = new Float32Array(n)
  const acak = derau(nama.length * 97 + g.bpm)

  const tambah = (mulai: number, panjang: number, f: (t: number) => number) => {
    const a = Math.round(mulai * RATE)
    const b = Math.min(n, a + Math.round(panjang * RATE))
    for (let i = a; i < b; i++) out[i] += f((i - a) / RATE)
  }
  const petik = (mulai: number, m: number, peluruhan: number, keras: number) => {
    const f = nada(m)
    tambah(mulai, Math.min(4, 5 / peluruhan), (t) => (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-t * peluruhan) * Math.min(1, t * 300) * keras)
  }
  const piano = (mulai: number, m: number, keras: number) => {
    const f = nada(m)
    // Nada dasar + harmonik yang meluruh lebih cepat, sedikit fals supaya terdengar seperti senar.
    tambah(mulai, 3.2, (t) => {
      const e = Math.min(1, t * 400)
      return (Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 1.6) + 0.45 * Math.sin(2 * Math.PI * f * 2.003 * t) * Math.exp(-t * 3.5) + 0.2 * Math.sin(2 * Math.PI * f * 3.01 * t) * Math.exp(-t * 6)) * e * keras
    })
  }
  const tom = (mulai: number, dasar: number, keras: number) => {
    let fase = 0
    tambah(mulai, 0.6, (t) => {
      fase += (2 * Math.PI * (dasar + 60 * Math.exp(-t * 18))) / RATE
      return (Math.sin(fase) + acak() * 0.15 * Math.exp(-t * 40)) * Math.exp(-t * 6) * keras
    })
  }
  const kick = (mulai: number, keras: number) => {
    let fase = 0
    tambah(mulai, 0.35, (t) => {
      fase += (2 * Math.PI * (45 + 80 * Math.exp(-t * 30))) / RATE
      return Math.sin(fase) * Math.exp(-t * 9) * keras
    })
  }

  for (let b = 0; b < 16; b++) {
    const akor = g.akor[b % 4]
    const t0 = b * bar
    // Bagian kedua loop sedikit lebih ramai, supaya musik terasa bergerak.
    const naik = b >= 8 ? 1.15 : 1
    // pad lembut: sinus + segitiga sedikit fals supaya hangat
    for (const m of akor) {
      const f = nada(m)
      tambah(t0, bar, (t) => {
        const env = Math.min(1, t / 0.25) * Math.min(1, (bar - t) / 0.3)
        const segitiga = (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * f * 1.003 * t))
        return (Math.sin(2 * Math.PI * f * t) * 0.6 + segitiga * g.terang) * env * (g.petik === 'piano' ? 0.05 : 0.09)
      })
    }
    // bass: nada dasar dua oktaf di bawah
    const ketukBass = g.petik === 'staccato' ? [0, 1, 2, 3] : g.petik === 'piano' ? [0] : [0, 2]
    for (const k of ketukBass) {
      // Gaya lucu: bass melompat oktaf tiap ketukan.
      const m = akor[0] - 24 + (g.petik === 'staccato' && k % 2 ? 12 : 0)
      const f = nada(m)
      const lama = g.petik === 'piano' ? bar : ketuk * (g.petik === 'staccato' ? 0.5 : 1.8)
      tambah(t0 + k * ketuk, lama, (t) => Math.sin(2 * Math.PI * f * t) * Math.exp(-t * (g.petik === 'piano' ? 0.8 : 2.2)) * Math.min(1, t * 200) * 0.35)
    }
    // melodi/iringan
    if (g.petik === 'arp') {
      const pola = [0, 1, 2, 1, 2, 3, 2, 1]
      for (let s = 0; s < 8; s++) petik(t0 + s * (ketuk / 2), akor[pola[(s + Math.floor(b / 4)) % 8] % akor.length] + 12, 7, 0.12 * naik)
    } else if (g.petik === 'staccato') {
      for (let s = 0; s < 4; s++) for (const m of akor) petik(t0 + (s + 0.5) * ketuk, m + 12, 22, 0.07 * naik)
    } else if (g.petik === 'piano') {
      const pola = [0, 2, 1, 3, 2, 1]
      for (let s = 0; s < 6; s++) piano(t0 + s * (bar / 6), akor[pola[s] % akor.length] + 12, s === 0 ? 0.16 : 0.1)
    } else {
      for (let s = 0; s < 16; s++) petik(t0 + s * (ketuk / 4), akor[s % 4 === 3 ? 1 : 0] - 12 + (s % 8 === 6 ? 12 : 0), 14, (s % 4 === 0 ? 0.14 : 0.08) * naik)
    }
    // drum
    for (let k = 0; k < 4; k++) {
      const tk = t0 + k * ketuk
      if (g.drum === 'tanpa') continue
      if (g.drum === 'taiko') {
        if (k === 0 || k === 2) tom(tk, 55, 0.55)
        if (k === 3 && b % 2 === 1) tom(tk + ketuk / 2, 70, 0.35)
        continue
      }
      if (g.drum === 'detak') {
        if (k === 0 || k === 2) {
          kick(tk, 0.45)
          kick(tk + ketuk * 0.28, 0.28)
        }
        continue
      }
      if (k === 0 || (g.drum !== 'ringan' && k === 2)) kick(tk, 0.5)
      if ((k === 1 || k === 3) && g.drum !== 'ringan') {
        tambah(tk, 0.2, (t) => acak() * Math.exp(-t * (g.drum === 'lofi' ? 22 : 16)) * 0.16)
      }
      // hi-hat tiap setengah ketukan
      for (const h of [0, 0.5]) {
        let prev = 0
        tambah(tk + h * ketuk, 0.06, (t) => {
          const x = acak()
          const hp = x - prev
          prev = x
          return hp * Math.exp(-t * 70) * (g.drum === 'ringan' ? 0.04 : 0.07)
        })
      }
    }
  }
  // sambungan loop halus
  const fade = Math.round(0.02 * RATE)
  for (let i = 0; i < fade; i++) {
    out[i] *= i / fade
    out[n - 1 - i] *= i / fade
  }
  return out
}

/** Penutup video: sapuan naik lalu akor terang yang berdenting, mengiringi kartu Subscribe. */
function tutup() {
  const n = Math.round(RATE * 2.4)
  const out = new Float32Array(n)
  const acak = derau(53)
  let lp = 0
  for (let i = 0; i < Math.round(RATE * 0.5); i++) {
    const t = i / RATE
    lp += (0.02 + 0.3 * (t / 0.5)) * (acak() - lp)
    out[i] += lp * (t / 0.5) ** 2 * 0.5
  }
  const mulai = 0.5
  for (const [k, m] of [72, 76, 79, 84, 88].entries()) {
    const f = nada(m)
    const a = Math.round((mulai + k * 0.03) * RATE)
    for (let i = a; i < n; i++) {
      const t = (i - a) / RATE
      out[i] += (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 3 * t) * Math.exp(-t * 4)) * Math.exp(-t * 1.8) * Math.min(1, t * 500) * 0.12
    }
  }
  return out
}

export const FILE_SFX = ['whoosh', 'pop', 'ding', 'boom', 'klik', 'kilau', 'ketik', 'dentum', 'swipe', 'tutup', ...MUSIK.map((m) => `musik-${m}` as const)] as const

/** Buat semua file suara kalau belum ada. Aman dipanggil berkali-kali. */
export function siapkanAudio() {
  mkdirSync(FOLDER, { recursive: true })
  const tanda = join(FOLDER, `.versi-${VERSI}`)
  if (existsSync(tanda) && FILE_SFX.every((f) => existsSync(join(FOLDER, `${f}.wav`)))) return
  simpanWav('whoosh.wav', whoosh())
  simpanWav('pop.wav', pop())
  simpanWav('ding.wav', ding())
  simpanWav('boom.wav', boom())
  simpanWav('klik.wav', klik())
  simpanWav('kilau.wav', kilau())
  simpanWav('ketik.wav', ketik())
  simpanWav('dentum.wav', dentum())
  simpanWav('swipe.wav', swipe())
  simpanWav('tutup.wav', tutup())
  for (const m of MUSIK) simpanWav(`musik-${m}.wav`, musik(m))
  writeFileSync(tanda, '')
}

if (process.argv[1]?.endsWith('audio-sintetis.ts')) {
  siapkanAudio()
  console.log(`Suara siap di ${FOLDER}`)
}
