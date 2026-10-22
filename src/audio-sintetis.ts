import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Musik latar dan efek suara dibuat sendiri dari rumus (sintesis), jadi bebas hak cipta
// dan tidak perlu diunduh. File dibuat sekali di remotion/public/sfx saat render pertama.
const RATE = 32000
const FOLDER = 'remotion/public/sfx'
// Naikkan angka ini kalau rumus suara diubah, supaya file lama dibuat ulang.
const VERSI = 2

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

type Gaya = { bpm: number; akor: number[][]; skala: number[]; drum: 'penuh' | 'ringan' | 'lofi'; terang: number }

const GAYA: Record<'ceria' | 'misteri' | 'santai', Gaya> = {
  // I - V - vi - IV di C mayor
  ceria: { bpm: 112, akor: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], skala: [0, 2, 4, 7, 9], drum: 'penuh', terang: 0.35 },
  // i - VI - III - VII di A minor
  misteri: { bpm: 88, akor: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], skala: [0, 3, 5, 7, 10], drum: 'ringan', terang: 0.15 },
  // ii7 - V7 - Imaj7 - vi7 lofi
  santai: { bpm: 80, akor: [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]], skala: [0, 2, 4, 7, 9], drum: 'lofi', terang: 0.2 },
}

function musik(nama: keyof typeof GAYA) {
  const g = GAYA[nama]
  const ketuk = 60 / g.bpm
  const bar = ketuk * 4
  const total = bar * 16
  const n = Math.round(total * RATE)
  const out = new Float32Array(n)
  const acak = derau(nama.length * 97)

  const tambah = (mulai: number, panjang: number, f: (t: number) => number) => {
    const a = Math.round(mulai * RATE)
    const b = Math.min(n, a + Math.round(panjang * RATE))
    for (let i = a; i < b; i++) out[i] += f((i - a) / RATE)
  }

  for (let b = 0; b < 16; b++) {
    const akor = g.akor[b % 4]
    const t0 = b * bar
    // pad lembut: sinus + segitiga sedikit fals supaya hangat
    for (const m of akor) {
      const f = nada(m)
      tambah(t0, bar, (t) => {
        const env = Math.min(1, t / 0.25) * Math.min(1, (bar - t) / 0.3)
        const segitiga = (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * f * 1.003 * t))
        return (Math.sin(2 * Math.PI * f * t) * 0.6 + segitiga * g.terang) * env * 0.09
      })
    }
    // bass: nada dasar dua oktaf di bawah, tiap ketukan 1 dan 3
    for (const k of [0, 2]) {
      const f = nada(akor[0] - 24)
      tambah(t0 + k * ketuk, ketuk * 1.8, (t) => Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 2.2) * Math.min(1, t * 200) * 0.35)
    }
    // arpeggio petik, 8 not per bar, pola berubah tiap 4 bar
    for (let s = 0; s < 8; s++) {
      const pola = [0, 1, 2, 1, 2, 3, 2, 1]
      const m = akor[pola[(s + Math.floor(b / 4)) % 8] % akor.length] + 12
      const f = nada(m)
      tambah(t0 + s * (ketuk / 2), ketuk, (t) => (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-t * 7) * Math.min(1, t * 300) * 0.12)
    }
    // drum
    for (let k = 0; k < 4; k++) {
      const tk = t0 + k * ketuk
      const kick = k === 0 || (g.drum === 'penuh' && k === 2) || (g.drum === 'lofi' && k === 2)
      if (kick) {
        let fase = 0
        tambah(tk, 0.35, (t) => {
          fase += (2 * Math.PI * (45 + 80 * Math.exp(-t * 30))) / RATE
          return Math.sin(fase) * Math.exp(-t * 9) * 0.5
        })
      }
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

export const FILE_SFX = ['whoosh', 'pop', 'ding', 'boom', 'klik', 'kilau', 'ketik', 'dentum', 'swipe', 'musik-ceria', 'musik-misteri', 'musik-santai'] as const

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
  for (const m of ['ceria', 'misteri', 'santai'] as const) simpanWav(`musik-${m}.wav`, musik(m))
  writeFileSync(tanda, '')
}

if (process.argv[1]?.endsWith('audio-sintetis.ts')) {
  siapkanAudio()
  console.log(`Suara siap di ${FOLDER}`)
}
