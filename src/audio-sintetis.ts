import { existsSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MUSIK } from '../remotion/tipe.ts'
import { fileMusik, type Tema } from '../remotion/cerita/tipe.ts'
import { aturRms, batasLembut, biquad, derau, derauSaring, gema, gemaLoop, gergaji, petikSenar, rendahBergerak, type Stereo } from './dsp.ts'

// Musik latar dan efek suara dibuat sendiri dari rumus (sintesis), jadi bebas hak cipta
// dan tidak perlu diunduh. File dibuat sekali di remotion/public/sfx saat render pertama.
// Versi 5: stereo 44,1 kHz, gema ruang, senar petik Karplus-Strong, pad gergaji tersaring,
// suasana tanpa desis (derau disaring rapat), dan kekerasan tiap file disamakan:
// suasana -24 dBFS RMS, musik -18 dBFS RMS, efek dinormalkan ke puncak. Volume di komposisi jadi bisa diandalkan.
const RATE = 44100
const FOLDER = 'remotion/public/sfx'
// Naikkan angka ini kalau rumus suara diubah, supaya file lama dibuat ulang.
const VERSI = 7

export const RMS_SUASANA = -24
export const RMS_MUSIK = -18

function simpanWav(nama: string, data: Float32Array | Stereo, rmsDb?: number) {
  const ch: Float32Array[] = Array.isArray(data) ? data : [data]
  if (rmsDb !== undefined) {
    aturRms(Array.isArray(data) ? data : ch[0], rmsDb)
    for (const c of ch) batasLembut(c, 0.9)
  } else {
    let puncak = 0
    for (const c of ch) for (const x of c) puncak = Math.max(puncak, Math.abs(x))
    const k = puncak > 0 ? 0.89 / puncak : 1
    for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= k
  }
  const n = ch[0].length
  const jk = ch.length
  const buf = Buffer.alloc(44 + n * 2 * jk)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + n * 2 * jk, 4)
  buf.write('WAVEfmt ', 8)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(jk, 22)
  buf.writeUInt32LE(RATE, 24)
  buf.writeUInt32LE(RATE * 2 * jk, 28)
  buf.writeUInt16LE(2 * jk, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(n * 2 * jk, 40)
  for (let i = 0; i < n; i++) for (let c = 0; c < jk; c++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, ch[c][i])) * 32767), 44 + (i * jk + c) * 2)
  writeFileSync(join(FOLDER, nama), buf)
}

const nada = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const detik = (s: number) => Math.round(s * RATE)

/** Tambahkan gema ke efek mono, hasilnya stereo (kering + basah). */
function denganGema(x: Float32Array, basah: number, ruang = 0.8, ekor = 0.6): Stereo {
  const panjang = new Float32Array(x.length + detik(ekor))
  panjang.set(x)
  const [l, r] = gema(panjang, RATE, ruang, 0.35)
  const L = new Float32Array(panjang.length)
  const R = new Float32Array(panjang.length)
  for (let i = 0; i < panjang.length; i++) {
    L[i] = panjang[i] + l[i] * basah
    R[i] = panjang[i] + r[i] * basah
  }
  // Pudar di ujung supaya ekor gema tidak terpotong mendadak.
  const f = detik(0.15)
  for (let i = 0; i < f; i++) {
    L[L.length - 1 - i] *= i / f
    R[R.length - 1 - i] *= i / f
  }
  return [L, R]
}

/** Geser mono ke kiri/kanan (-1..1) dengan hukum daya tetap. */
function geser(x: Float32Array, pan: (i: number) => number): Stereo {
  const L = new Float32Array(x.length)
  const R = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) {
    const s = ((pan(i) + 1) * Math.PI) / 4
    L[i] = x[i] * Math.cos(s)
    R[i] = x[i] * Math.sin(s)
  }
  return [L, R]
}

// ---------- efek suara ----------

/** Sapuan udara lembut untuk pergantian tempat: derau pita tengah yang bergerak kiri ke kanan. */
function whoosh(): Stereo {
  const n = detik(0.55)
  const x = derauSaring(n, RATE, 7, 9000, 150)
  rendahBergerak(x, RATE, (i) => 300 + 2600 * Math.sin((Math.PI * i) / n) ** 2)
  for (let i = 0; i < n; i++) x[i] *= Math.sin((Math.PI * i) / n) ** 2
  return geser(x, (i) => -0.6 + (1.2 * i) / n)
}

function pop() {
  const n = detik(0.12)
  const out = new Float32Array(n)
  let fase = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    fase += (2 * Math.PI * (500 + 900 * (t / 0.12))) / RATE
    out[i] = Math.sin(fase) * Math.exp(-t * 38) * Math.min(1, t * 2000)
  }
  return out
}

function ding(): Stereo {
  const n = detik(1.1)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    out[i] = (Math.sin(2 * Math.PI * 1318.5 * t) + 0.4 * Math.sin(2 * Math.PI * 2637 * t) * Math.exp(-t * 3) + 0.15 * Math.sin(2 * Math.PI * 3955.5 * t) * Math.exp(-t * 6)) * Math.exp(-t * 4) * Math.min(1, t * 400)
  }
  return denganGema(out, 0.5)
}

function boom(): Stereo {
  const n = detik(1.2)
  const out = new Float32Array(n)
  const acak = derau(3)
  let fase = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    fase += (2 * Math.PI * (32 + 80 * Math.exp(-t * 12))) / RATE
    out[i] = Math.sin(fase) * Math.exp(-t * 3) + acak() * Math.exp(-t * 7) * 0.6
  }
  biquad(out, RATE, 'rendah', 1200)
  biquad(out, RATE, 'rendah', 1200)
  return denganGema(out, 0.6, 0.85, 1)
}

function klik() {
  const n = detik(0.05)
  const out = new Float32Array(n)
  const acak = derau(11)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    out[i] = (acak() * 0.4 + Math.sin(2 * Math.PI * 2200 * t)) * Math.exp(-t * 120)
  }
  return biquad(out, RATE, 'rendah', 6000)
}

function kilau(): Stereo {
  const n = detik(0.8)
  const out = new Float32Array(n)
  ;[88, 91, 95, 100].forEach((m, k) => {
    const mulai = detik(k * 0.07)
    for (let i = mulai; i < n; i++) {
      const t = (i - mulai) / RATE
      out[i] += Math.sin(2 * Math.PI * nada(m) * t) * Math.exp(-t * 8) * 0.5 * Math.min(1, t * 1000)
    }
  })
  return denganGema(out, 0.5)
}

/** Rentetan ketikan keyboard, sekitar 0,5 detik. */
function ketik() {
  const n = detik(0.55)
  const out = new Float32Array(n)
  const acak = derau(23)
  ;[0, 0.07, 0.13, 0.21, 0.27, 0.36, 0.42, 0.5].forEach((j, k) => {
    const a = detik(j)
    const f = 1400 + (k % 3) * 300
    for (let i = a; i < Math.min(n, a + detik(0.03)); i++) {
      const t = (i - a) / RATE
      out[i] += (acak() * 0.5 + Math.sin(2 * Math.PI * f * t) * 0.5) * Math.exp(-t * 160) * (0.7 + (k % 2) * 0.3)
    }
  })
  biquad(out, RATE, 'rendah', 5000)
  return out
}

/** Dentum pendek untuk stempel: hentakan rendah + derau tebal. */
function dentum(): Stereo {
  const n = detik(0.5)
  const out = new Float32Array(n)
  const acak = derau(31)
  let fase = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    fase += (2 * Math.PI * (55 + 140 * Math.exp(-t * 30))) / RATE
    out[i] = Math.sin(fase) * Math.exp(-t * 10) + acak() * Math.exp(-t * 35) * 0.5
  }
  biquad(out, RATE, 'rendah', 2500)
  return denganGema(out, 0.35)
}

/** Desir pendek untuk kartu yang masuk dari samping. */
function swipe(): Stereo {
  const n = detik(0.25)
  const x = derauSaring(n, RATE, 41, 7000, 400)
  rendahBergerak(x, RATE, (i) => 800 + 4000 * (i / n))
  for (let i = 0; i < n; i++) x[i] *= Math.sin((Math.PI * i) / n) ** 2
  return geser(x, (i) => 0.5 - i / n)
}

/** Penutup video: sapuan naik lalu akor terang yang berdenting, mengiringi kartu Subscribe. */
function tutup(): Stereo {
  const n = detik(2.4)
  const out = new Float32Array(n)
  const sapu = derauSaring(detik(0.5), RATE, 53, 8000, 300)
  rendahBergerak(sapu, RATE, (i) => 400 + 5000 * (i / sapu.length) ** 2)
  for (let i = 0; i < sapu.length; i++) out[i] += sapu[i] * (i / sapu.length) ** 2 * 0.8
  for (const [k, m] of [72, 76, 79, 84, 88].entries()) {
    const s = petikSenar(RATE, nada(m), 1.9, 300 + k, 0.7, 0.998)
    const a = detik(0.5 + k * 0.03)
    for (let i = 0; i < s.length && a + i < n; i++) out[a + i] += s[i] * 0.4
  }
  return denganGema(out, 0.5)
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
  /** Kecerahan pad (0 = lembut gelap, makin besar makin terang). */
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

type Alat = 'asli' | 'harpa' | 'lonceng' | 'marimba' | 'kecapi' | 'synth' | 'senarRendah'
type Kit = 'gaya' | 'lembut' | 'detak' | 'shaker' | 'gendang' | 'elektronik' | 'taiko'

/**
 * Warna bunyi per tema topik. Emosi (tempo, akor, pola) tetap dari GAYA; tema mengganti alat melodi,
 * set drum, kecerahan pad, dan banyaknya gema. 'asli'/'gaya' = bunyi standar dari GAYA.
 */
const WARNA_TEMA: Record<Tema, { alat: Alat; kit: Kit; terang: number; serangPad: number; gema: number; kilau?: boolean; dengung?: boolean }> = {
  angkasa: { alat: 'lonceng', kit: 'lembut', terang: 0.5, serangPad: 1.2, gema: 0.55, kilau: true },
  tubuh: { alat: 'marimba', kit: 'detak', terang: 0.15, serangPad: 0.6, gema: 0.3 },
  laut: { alat: 'harpa', kit: 'shaker', terang: 0.3, serangPad: 0.9, gema: 0.45 },
  alam: { alat: 'marimba', kit: 'shaker', terang: 0.3, serangPad: 0.5, gema: 0.3 },
  sejarah: { alat: 'kecapi', kit: 'gendang', terang: 0.2, serangPad: 0.9, gema: 0.38 },
  sains: { alat: 'synth', kit: 'elektronik', terang: 0.4, serangPad: 0.3, gema: 0.25 },
  bencana: { alat: 'senarRendah', kit: 'taiko', terang: 0.1, serangPad: 0.8, gema: 0.4, dengung: true },
  umum: { alat: 'asli', kit: 'gaya', terang: -1, serangPad: 0.5, gema: -1 },
}


function musik(nama: (typeof MUSIK)[number], tema: Tema = 'umum'): Stereo {
  const dasar = GAYA[nama]
  const wt = WARNA_TEMA[tema]
  const g = { ...dasar, terang: wt.terang >= 0 ? (dasar.terang + wt.terang) / 2 : dasar.terang }
  const ketuk = 60 / g.bpm
  const bar = ketuk * 4
  const n = detik(bar * 16)
  const acak = derau(nama.length * 97 + g.bpm + tema.length * 13)

  // Jalur terpisah supaya tiap kelompok bisa disaring dan diberi gema sendiri.
  const padL = new Float32Array(n), padR = new Float32Array(n)
  const melL = new Float32Array(n), melR = new Float32Array(n)
  const bass = new Float32Array(n)
  const drum = new Float32Array(n)

  const tulis = (ke: Float32Array, mulai: number, isi: Float32Array, keras: number) => {
    const a = detik(mulai)
    for (let i = 0; i < isi.length; i++) ke[(a + i) % n] += isi[i] * keras // dibungkus: ekor not terakhir jatuh ke awal loop
  }
  const tambah = (ke: Float32Array, mulai: number, lama: number, f: (t: number) => number) => {
    const a = detik(mulai)
    const b = detik(lama)
    for (let i = 0; i < b; i++) ke[(a + i) % n] += f(i / RATE)
  }
  let benih = 1
  /** Satu not dengan alat tema (lonceng, marimba, synth, ...). lama = panjang bunyi dalam detik. */
  const notTema = (mulai: number, m: number, lama: number, keras: number, pan: number) => {
    const f = nada(m)
    const panjang = Math.max(0.25, lama)
    let isi: Float32Array
    if (wt.alat === 'harpa') isi = petikSenar(RATE, f, panjang * 1.4, g.bpm * 31 + benih++, 0.85, 0.998)
    else if (wt.alat === 'kecapi') isi = petikSenar(RATE, f, Math.min(panjang, 0.9), g.bpm * 31 + benih++, 0.3, 0.99)
    else if (wt.alat === 'senarRendah') isi = petikSenar(RATE, f / 2, Math.min(panjang, 0.5), g.bpm * 31 + benih++, 0.25, 0.988)
    else {
      isi = new Float32Array(detik(wt.alat === 'lonceng' ? Math.max(1.8, panjang) : wt.alat === 'marimba' ? 0.9 : Math.min(panjang, 0.6)))
      let fase = 0, lp = 0
      for (let i = 0; i < isi.length; i++) {
        const t = i / RATE
        if (wt.alat === 'lonceng') {
          // FM: harmonik tidak selaras yang meluruh, bunyi lonceng kaca.
          isi[i] = Math.sin(2 * Math.PI * f * t + 2.2 * Math.exp(-t * 3) * Math.sin(2 * Math.PI * f * 3.5 * t)) * Math.exp(-t * 1.6) * Math.min(1, t * 800) * 0.8
        } else if (wt.alat === 'marimba') {
          isi[i] = (Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 6) + 0.3 * Math.sin(2 * Math.PI * f * 3.9 * t) * Math.exp(-t * 28) + 0.1 * Math.sin(2 * Math.PI * f * 9.2 * t) * Math.exp(-t * 60)) * Math.min(1, t * 1500)
        } else {
          // synth: gergaji dengan filter yang menutup cepat (pluck elektronik).
          fase = (fase + f / RATE) % 1
          const potong = 300 + 4500 * Math.exp(-t * 14)
          lp += (1 - Math.exp((-2 * Math.PI * potong) / RATE)) * (gergaji(fase, f / RATE) - lp)
          isi[i] = lp * Math.exp(-t * 4) * Math.min(1, t * 1000) * 0.7
        }
      }
    }
    const fd = Math.min(isi.length, detik(0.05))
    for (let i = 0; i < fd; i++) isi[isi.length - 1 - i] *= i / fd
    const sl = Math.cos(((pan + 1) * Math.PI) / 4), sr = Math.sin(((pan + 1) * Math.PI) / 4)
    tulis(melL, mulai, isi, keras * sl)
    tulis(melR, mulai, isi, keras * sr)
  }
  const senar = (mulai: number, m: number, lama: number, keras: number, pan: number, redam: number, terang = 0.5) => {
    if (wt.alat !== 'asli') return notTema(mulai, m, lama, keras * 1.1, pan)
    const s = petikSenar(RATE, nada(m), lama, g.bpm * 31 + benih++, terang, redam)
    // Pudar di ujung supaya tidak terpotong.
    const f = Math.min(s.length, detik(0.05))
    for (let i = 0; i < f; i++) s[s.length - 1 - i] *= i / f
    const sl = Math.cos(((pan + 1) * Math.PI) / 4), sr = Math.sin(((pan + 1) * Math.PI) / 4)
    tulis(melL, mulai, s, keras * sl)
    tulis(melR, mulai, s, keras * sr)
  }
  const piano = (mulai: number, m: number, keras: number, pan: number) => {
    if (wt.alat !== 'asli') return notTema(mulai, m, 2.5, keras * 1.6, pan)
    const f = nada(m)
    const sl = Math.cos(((pan + 1) * Math.PI) / 4), sr = Math.sin(((pan + 1) * Math.PI) / 4)
    const isi = new Float32Array(detik(3.2))
    for (let i = 0; i < isi.length; i++) {
      const t = i / RATE
      const e = Math.min(1, t * 300)
      isi[i] = (Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 1.4) + 0.4 * Math.sin(2 * Math.PI * f * 2.002 * t) * Math.exp(-t * 3) + 0.18 * Math.sin(2 * Math.PI * f * 3.006 * t) * Math.exp(-t * 5) + 0.08 * Math.sin(2 * Math.PI * f * 4.01 * t) * Math.exp(-t * 8)) * e
    }
    const p = Math.round(isi.length * 0.9)
    for (let i = p; i < isi.length; i++) isi[i] *= (isi.length - i) / (isi.length - p)
    tulis(melL, mulai, isi, keras * sl)
    tulis(melR, mulai, isi, keras * sr)
  }
  const kick = (mulai: number, keras: number, berat = 1) => {
    let fase = 0
    tambah(drum, mulai, 0.4, (t) => {
      fase += (2 * Math.PI * (48 + 110 * Math.exp(-t * 35))) / RATE
      return (Math.sin(fase) * Math.exp(-t * 8 * berat) + Math.exp(-t * 400) * 0.12) * keras
    })
  }
  const snare = (mulai: number, keras: number, lembut = false) => {
    const isi = new Float32Array(detik(0.25))
    for (let i = 0; i < isi.length; i++) {
      const t = i / RATE
      isi[i] = acak() * Math.exp(-t * (lembut ? 24 : 18)) * 0.8 + Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 30) * 0.5
    }
    biquad(isi, RATE, 'pita', lembut ? 1400 : 1900, 0.8)
    tulis(drum, mulai, isi, keras * 2.2)
  }
  const hihat = (mulai: number, keras: number) => {
    const isi = new Float32Array(detik(0.05))
    for (let i = 0; i < isi.length; i++) isi[i] = acak() * Math.exp(-(i / RATE) * 80)
    biquad(isi, RATE, 'tinggi', 7000)
    tulis(drum, mulai, isi, keras)
  }
  const shaker = (mulai: number, keras: number) => {
    const isi = new Float32Array(detik(0.09))
    for (let i = 0; i < isi.length; i++) {
      const t = i / isi.length
      isi[i] = acak() * Math.sin(Math.PI * t) ** 2
    }
    biquad(isi, RATE, 'pita', 5500, 1.2)
    tulis(drum, mulai, isi, keras * 3)
  }
  /** Tepukan: gendang bingkai (tangan) atau clap elektronik (tiga semburan derau rapat). */
  const tepuk = (mulai: number, keras: number, clap = false) => {
    const isi = new Float32Array(detik(0.2))
    for (const geserMs of clap ? [0, 0.011, 0.022] : [0]) {
      const a = detik(geserMs)
      for (let i = a; i < isi.length; i++) isi[i] += acak() * Math.exp(-((i - a) / RATE) * (clap ? 30 : 45))
    }
    biquad(isi, RATE, 'pita', clap ? 1300 : 900, 1)
    tulis(drum, mulai, isi, keras * 2.5)
  }
  const tom = (mulai: number, dasar: number, keras: number) => {
    let fase = 0
    tambah(drum, mulai, 0.9, (t) => {
      fase += (2 * Math.PI * (dasar + 50 * Math.exp(-t * 14))) / RATE
      return (Math.sin(fase) + acak() * 0.2 * Math.exp(-t * 40)) * Math.exp(-t * 4.5) * keras
    })
  }

  for (let b = 0; b < 16; b++) {
    const akor = g.akor[b % 4]
    const t0 = b * bar
    // Bagian kedua loop sedikit lebih ramai, supaya musik terasa bergerak.
    const naik = b >= 8 ? 1.15 : 1
    // Pad: dua gergaji sedikit fals kiri dan kanan (lebar dan hangat), nanti disaring lolos-bawah.
    for (const m of akor) {
      const f = nada(m)
      for (const [ke, sel] of [[padL, -0.07], [padR, 0.07]] as const) {
        let fase = acak() * 0.5 + 0.5
        const fd = f * 2 ** (sel / 12)
        tambah(ke, t0, bar + 0.4, (t) => {
          fase = (fase + fd / RATE) % 1
          const env = Math.min(1, t / wt.serangPad) * Math.min(1, Math.max(0, bar + 0.4 - t) / 0.6)
          return gergaji(fase, fd / RATE) * env * 0.05
        })
      }
    }
    // Bass: sinus + harmonik kedua, sedikit dijenuhkan supaya terdengar di speaker HP.
    const ketukBass = g.petik === 'staccato' ? [0, 1, 2, 3] : g.petik === 'piano' ? [0] : [0, 2]
    for (const k of ketukBass) {
      const m = akor[0] - 24 + (g.petik === 'staccato' && k % 2 ? 12 : 0)
      const f = nada(m)
      const lama = g.petik === 'piano' ? bar : ketuk * (g.petik === 'staccato' ? 0.5 : 1.8)
      tambah(bass, t0 + k * ketuk, lama, (t) => {
        const env = Math.exp(-t * (g.petik === 'piano' ? 0.8 : 1.8)) * Math.min(1, t * 150) * Math.min(1, (lama - t) * 40)
        return Math.tanh((Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(4 * Math.PI * f * t)) * 1.4) * env * 0.4
      })
    }
    // Melodi/iringan: senar petik asli (Karplus-Strong) atau piano.
    if (g.petik === 'arp') {
      const pola = [0, 1, 2, 1, 2, 3, 2, 1]
      for (let s = 0; s < 8; s++) senar(t0 + s * (ketuk / 2), akor[pola[(s + Math.floor(b / 4)) % 8] % akor.length] + 12, 1.6, 0.32 * naik * (s % 2 ? 0.8 : 1), s % 2 ? 0.35 : -0.35, 0.996, 0.45 + g.terang)
    } else if (g.petik === 'staccato') {
      for (let s = 0; s < 4; s++) akor.forEach((m, k) => senar(t0 + (s + 0.5) * ketuk, m + 12, 0.35, 0.2 * naik, (k - 1) * 0.4, 0.97, 0.7))
    } else if (g.petik === 'piano') {
      const pola = [0, 2, 1, 3, 2, 1]
      for (let s = 0; s < 6; s++) piano(t0 + s * (bar / 6), akor[pola[s] % akor.length] + 12, s === 0 ? 0.2 : 0.13, (s % 3) * 0.3 - 0.3)
    } else {
      for (let s = 0; s < 16; s++) senar(t0 + s * (ketuk / 4), akor[s % 4 === 3 ? 1 : 0] - 12 + (s % 8 === 6 ? 12 : 0), 0.3, (s % 4 === 0 ? 0.42 : 0.26) * naik, s % 2 ? 0.25 : -0.25, 0.985, 0.35)
    }
    // Kilau (angkasa): denting tinggi acak dari nada akor, seperti bintang.
    if (wt.kilau) for (let s = 0; s < 3; s++) if (acak() > -0.2) notTema(t0 + ((acak() + 1) / 2) * bar, akor[Math.floor(((acak() + 1) / 2) * akor.length) % akor.length] + 24, 1.5, 0.08, acak() * 0.8)
    // Dengung (bencana): nada dasar sangat rendah yang menahan sepanjang bar.
    if (wt.dengung) {
      const f = nada(akor[0] - 24)
      let fase = 0
      tambah(bass, t0, bar, (t) => {
        fase = (fase + f / RATE) % 1
        return gergaji(fase, f / RATE) * 0.12 * Math.min(1, t / 0.3) * Math.min(1, (bar - t) / 0.3)
      })
    }
    // Drum: set dari tema (kecuali gaya tanpa drum), kerapatan ikut gaya.
    const kit: Kit = g.drum === 'tanpa' ? 'gaya' : wt.kit
    const ringan = g.drum === 'ringan' || g.drum === 'tanpa'
    if (kit !== 'gaya') {
      for (let k = 0; k < 4; k++) {
        const tk = t0 + k * ketuk
        if (kit === 'lembut') {
          if (k === 0) kick(tk, 0.35, 0.6)
          if (!ringan || k === 2) hihat(tk + ketuk / 2, 0.035)
        } else if (kit === 'detak') {
          if (k === 0 || k === 2) {
            kick(tk, 0.5, 1.4)
            kick(tk + ketuk * 0.28, 0.32, 1.4)
          }
        } else if (kit === 'shaker') {
          if (k === 0 || (!ringan && k === 2)) kick(tk, 0.35)
          for (const h of [0, 0.5]) shaker(tk + h * ketuk, h ? 0.05 : 0.035)
        } else if (kit === 'gendang') {
          if (k === 0 || k === 2) tom(tk, 85, 0.45)
          if (k === 1 || k === 3) tepuk(tk, ringan ? 0.1 : 0.16)
          if (!ringan) shaker(tk + ketuk / 2, 0.03)
        } else if (kit === 'elektronik') {
          if (k === 0 || k === 2 || (!ringan && k === 3 && b % 2)) kick(tk, 0.6, 0.55)
          if ((k === 1 || k === 3) && !ringan) tepuk(tk, 0.14, true)
          for (const h of [0, 0.25, 0.5, 0.75]) hihat(tk + h * ketuk, h === 0.5 ? 0.06 : 0.03)
        } else if (kit === 'taiko') {
          if (k === 0 || k === 2) tom(tk, 52, 0.6)
          if (k === 3 && b % 2 === 1) tom(tk + ketuk / 2, 68, 0.4)
        }
      }
    } else for (let k = 0; k < 4; k++) {
      const tk = t0 + k * ketuk
      if (g.drum === 'tanpa') continue
      if (g.drum === 'taiko') {
        if (k === 0 || k === 2) tom(tk, 52, 0.6)
        if (k === 3 && b % 2 === 1) tom(tk + ketuk / 2, 68, 0.4)
        continue
      }
      if (g.drum === 'detak') {
        if (k === 0 || k === 2) {
          kick(tk, 0.5, 1.4)
          kick(tk + ketuk * 0.28, 0.32, 1.4)
        }
        continue
      }
      if (k === 0 || (g.drum !== 'ringan' && k === 2)) kick(tk, 0.55)
      if ((k === 1 || k === 3) && g.drum !== 'ringan') snare(tk, g.drum === 'lofi' ? 0.12 : 0.16, g.drum === 'lofi')
      for (const h of [0, 0.5]) hihat(tk + h * ketuk, (g.drum === 'ringan' ? 0.05 : 0.08) * (h ? 0.7 : 1))
    }
  }

  // Saring: pad gelap/terang sesuai gaya, bass hanya bagian rendah, drum tanpa dengung rendah berlebih.
  const potongPad = 900 + g.terang * 4500
  for (const p of [padL, padR]) {
    biquad(p, RATE, 'rendah', potongPad, 0.6)
    biquad(p, RATE, 'tinggi', 120)
  }
  biquad(bass, RATE, 'rendah', 420)
  biquad(drum, RATE, 'tinggi', 35)
  biquad(drum, RATE, 'rendah', 10000)
  for (const m of [melL, melR]) biquad(m, RATE, 'tinggi', 90)

  // Gema bersama untuk pad dan melodi (drum dan bass dibiarkan kering supaya tetap rapat).
  const kirim = new Float32Array(n)
  for (let i = 0; i < n; i++) kirim[i] = (padL[i] + padR[i]) * 0.5 + (melL[i] + melR[i]) * 0.7
  const [gL, gR] = gemaLoop(kirim, RATE, g.petik === 'piano' || g.drum === 'tanpa' ? 0.88 : 0.82, 0.3)
  const basah = wt.gema >= 0 ? wt.gema : g.petik === 'piano' ? 0.5 : 0.32
  const L = new Float32Array(n), R = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const tengah = bass[i] + drum[i]
    L[i] = padL[i] + melL[i] + tengah + gL[i] * basah
    R[i] = padR[i] + melR[i] + tengah + gR[i] * basah
  }
  // Sedikit redam di atas 11 kHz: musik latar tidak boleh berdesis di bawah narasi.
  for (const c of [L, R]) biquad(c, RATE, 'rendah', 11000)
  return [L, R]
}

// ---------- suasana (loop ~9 detik, stereo) dan efek untuk format cerita ----------

const PANJANG_SUASANA = detik(9.5)

/** Sambungan loop mulus: ujung dipudar silang dengan awal. */
function loopMulus(x: Float32Array) {
  const sil = detik(0.5)
  const n = x.length - sil
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = x[i]
  for (let i = 0; i < sil; i++) out[i] = x[i] * (i / sil) + x[n + i] * (1 - i / sil)
  return out
}
const loopStereo = ([l, r]: Stereo): Stereo => [loopMulus(l), loopMulus(r)]

/** Dua kanal derau tersaring dengan benih berbeda: terasa lebar, bukan dari satu titik. */
const derauLebar = (seed: number, rendah: number, tinggi = 20): Stereo => [derauSaring(PANJANG_SUASANA, RATE, seed, rendah, tinggi), derauSaring(PANJANG_SUASANA, RATE, seed + 1000, rendah, tinggi)]

/** Ruangan: nada ruang yang hangat dan sangat gelap (tanpa desis), plus detak jam samar. */
function ambDalam(): Stereo {
  const [l, r] = derauLebar(61, 280, 45)
  const jam = new Float32Array(PANJANG_SUASANA)
  for (let k = 0; k * RATE < PANJANG_SUASANA - detik(0.1); k++) {
    const a = k * RATE
    for (let i = 0; i < detik(0.03); i++) jam[a + i] += Math.sin(2 * Math.PI * (k % 2 ? 2100 : 1800) * (i / RATE)) * Math.exp(-(i / RATE) * 180) * 0.06
  }
  for (let i = 0; i < PANJANG_SUASANA; i++) {
    l[i] = l[i] * 3 + jam[i] * 0.8
    r[i] = r[i] * 3 + jam[i]
  }
  return loopStereo([l, r])
}

/** Kota: gumam orang yang naik-turun, kendaraan lewat dari kiri ke kanan, tanpa desis tinggi. */
function ambKota(): Stereo {
  const [l, r] = derauLebar(62, 900, 180)
  for (let i = 0; i < PANJANG_SUASANA; i++) {
    const t = i / RATE
    const denyut = 0.65 + 0.35 * Math.sin(t * 1.3) * Math.sin(t * 0.7 + 1)
    l[i] *= denyut
    r[i] *= 0.65 + 0.35 * Math.sin(t * 1.1 + 2) * Math.sin(t * 0.6)
  }
  // Dua kendaraan lewat: dengung rendah yang membesar lalu mengecil sambil bergeser.
  for (const [mulai, lama, arah] of [[1.0, 3.2, 1], [5.2, 3.6, -1]] as const) {
    const a = detik(mulai), m = detik(lama)
    const x = derauSaring(m, RATE, 600 + a, 500, 60)
    for (let i = 0; i < m; i++) {
      const p = i / m
      const kuat = Math.sin(Math.PI * p) ** 3 * 1.6
      const pan = arah * (-0.8 + 1.6 * p)
      const s = ((pan + 1) * Math.PI) / 4
      l[a + i] += x[i] * kuat * Math.cos(s)
      r[a + i] += x[i] * kuat * Math.sin(s)
    }
  }
  return loopStereo([l, r])
}

/** Alam: angin yang menghembus pelan + kicau burung di kiri-kanan dengan gema. */
function ambAlam(): Stereo {
  const [l, r] = derauLebar(65, 2000, 80)
  rendahBergerak(l, RATE, (i) => 350 + 450 * (0.5 + 0.5 * Math.sin((i / RATE) * 0.55)))
  rendahBergerak(r, RATE, (i) => 350 + 450 * (0.5 + 0.5 * Math.sin((i / RATE) * 0.47 + 1.5)))
  for (const c of [l, r]) for (let i = 0; i < c.length; i++) c[i] *= 2.2
  const burung = new Float32Array(PANJANG_SUASANA)
  const acak = derau(66)
  for (let k = 0; k < 6; k++) {
    const a = Math.floor(((acak() + 1) / 2) * (PANJANG_SUASANA - detik(1.5)))
    const f0 = 2800 + ((acak() + 1) / 2) * 1400
    for (let c = 0; c < 3; c++) {
      const m = a + c * detik(0.11)
      const lama = detik(0.07)
      let fase = 0
      for (let i = 0; i < lama; i++) {
        const p = i / lama
        fase += (2 * Math.PI * (f0 + 1100 * Math.sin(p * Math.PI))) / RATE
        burung[m + i] += Math.sin(fase) * Math.sin(Math.PI * p) ** 2 * 0.06
      }
    }
  }
  const [bl, br] = gema(burung, RATE, 0.75, 0.4)
  for (let i = 0; i < PANJANG_SUASANA; i++) {
    l[i] += burung[i] * 0.7 + bl[i] * 0.6
    r[i] += burung[i] * 0.4 + br[i] * 0.6
  }
  return loopStereo([l, r])
}

/** Laut: ombak yang datang (makin terang) dan surut (makin gelap), kiri-kanan tidak bersamaan. */
function ambLaut(): Stereo {
  const [l, r] = derauLebar(67, 6000, 60)
  const ombak = (t: number, geserFase: number) => Math.max(0, Math.sin(((t + geserFase) / 4.75) * Math.PI * 2)) ** 2
  rendahBergerak(l, RATE, (i) => 300 + 1600 * ombak(i / RATE, 0))
  rendahBergerak(r, RATE, (i) => 300 + 1600 * ombak(i / RATE, 0.6))
  for (let i = 0; i < PANJANG_SUASANA; i++) {
    const t = i / RATE
    l[i] *= 0.3 + 1.2 * ombak(t, 0)
    r[i] *= 0.3 + 1.2 * ombak(t, 0.6)
  }
  return loopStereo([l, r])
}

/** Luar angkasa: dengung rendah yang bergeser pelan dengan gema luas. */
function ambAngkasa(): Stereo {
  const n = PANJANG_SUASANA
  const x = new Float32Array(n)
  const r = derauSaring(n, RATE, 68, 180, 40)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    x[i] = 0.35 * Math.sin(2 * Math.PI * 55 * t + Math.sin(t * 0.5) * 2) + 0.2 * Math.sin(2 * Math.PI * 82.4 * t) * (0.5 + 0.5 * Math.sin(t * 0.37)) + 0.08 * Math.sin(2 * Math.PI * 220.5 * t) * (0.5 + 0.5 * Math.sin(t * 0.23 + 1)) + r[i] * 2
  }
  const [gl, gr] = gemaLoop(x, RATE, 0.9, 0.5)
  return loopStereo([x.map((v, i) => v * 0.7 + gl[i] * 0.8), x.map((v, i) => v * 0.7 + gr[i] * 0.8)])
}

/** Bawah air: dengung teredam + gelembung yang naik. */
function ambAir(): Stereo {
  const [l, r] = derauLebar(69, 380, 30)
  for (const c of [l, r]) for (let i = 0; i < c.length; i++) c[i] *= 3
  const gel = new Float32Array(PANJANG_SUASANA)
  const acak = derau(70)
  for (let k = 0; k < 26; k++) {
    const a = Math.floor(((acak() + 1) / 2) * (PANJANG_SUASANA - RATE))
    const f = 400 + ((acak() + 1) / 2) * 700
    let fase = 0
    for (let i = 0; i < detik(0.06); i++) {
      fase += (2 * Math.PI * f * (1 + i / detik(0.08))) / RATE
      gel[a + i] += Math.sin(fase) * Math.exp(-i / detik(0.015)) * 0.12
    }
  }
  const [gl, gr] = gema(gel, RATE, 0.7, 0.5)
  for (let i = 0; i < PANJANG_SUASANA; i++) {
    l[i] += gel[i] * 0.6 + gl[i] * 0.5
    r[i] += gel[i] * 0.4 + gr[i] * 0.5
  }
  return loopStereo([l, r])
}

/** Hujan: rinai lebat (tetesan kecil acak) di atas desau yang sudah dijinakkan. */
function ambHujan(): Stereo {
  const [l, r] = derauLebar(71, 4500, 300)
  const acak = derau(72)
  for (const c of [l, r]) {
    for (let k = 0; k < 2200; k++) {
      const a = Math.floor(((acak() + 1) / 2) * (PANJANG_SUASANA - 200))
      const v = 0.3 + ((acak() + 1) / 2) * 0.7
      for (let i = 0; i < 120; i++) c[a + i] += acak() * Math.exp(-i / 18) * v * 0.5
    }
    biquad(c, RATE, 'rendah', 6000)
  }
  return loopStereo([l, r])
}

/** Api: gemeretak acak di atas deru rendah. */
function ambApi(): Stereo {
  const [l, r] = derauLebar(73, 320, 30)
  const acak = derau(74)
  for (const c of [l, r]) {
    for (let i = 0; i < c.length; i++) c[i] *= 2.5
    const kre = new Float32Array(c.length)
    for (let k = 0; k < 150; k++) {
      const a = Math.floor(((acak() + 1) / 2) * (c.length - 600))
      const v = 0.2 + ((acak() + 1) / 2) * 0.6
      for (let i = 0; i < 400; i++) kre[a + i] += acak() * Math.exp(-i / 50) * v
    }
    biquad(kre, RATE, 'pita', 2500, 0.7)
    for (let i = 0; i < c.length; i++) c[i] += kre[i] * 1.5
  }
  return loopStereo([l, r])
}

/** Gemuruh panjang (gempa, letusan, banjir). */
function gemuruh(): Stereo {
  const n = detik(2.8)
  const b = derauSaring(n, RATE, 75, 160, 25)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    b[i] = b[i] * 6 * Math.min(1, t / 0.3) * Math.exp(-Math.max(0, t - 0.8) * 1.5) + 0.3 * Math.sin(2 * Math.PI * 38 * t) * Math.exp(-t * 1.2) * Math.min(1, t * 50)
  }
  return denganGema(b, 0.3, 0.8, 0.5)
}

/** Guntur: retakan tajam lalu gemuruh yang bergulung. */
function guntur(): Stereo {
  const n = detik(2.6)
  const tajam = derauSaring(n, RATE, 76, 5000, 300)
  const berat = derauSaring(n, RATE, 77, 200, 25)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    out[i] = tajam[i] * Math.exp(-t * 16) * 1.3 + berat[i] * 6 * Math.exp(-t * 1.4) * Math.min(1, t / 0.06) * (0.7 + 0.3 * Math.sin(t * 9))
  }
  return denganGema(out, 0.6, 0.86, 1)
}

/** Langkah kaki (loop 1 detik, dua langkah): hentakan tumit rendah + gesekan sol pendek. */
function langkah() {
  const n = RATE
  const out = new Float32Array(n)
  const acak = derau(78)
  for (const [a, keras] of [[0, 1], [0.5, 0.85]] as const) {
    const m = detik(a)
    for (let i = 0; i < detik(0.09); i++) {
      const t = i / RATE
      out[m + i] += (Math.sin(2 * Math.PI * 90 * t) * Math.exp(-t * 60) + acak() * Math.exp(-t * 90) * 0.5) * keras
    }
  }
  biquad(out, RATE, 'rendah', 1800)
  return out
}

/** Riser: sapuan naik menjelang layar tebakan. */
function naik(): Stereo {
  const n = detik(1.2)
  const x = derauSaring(n, RATE, 79, 9000, 200)
  rendahBergerak(x, RATE, (i) => 300 + 4500 * (i / n) ** 2)
  let fase = 0
  for (let i = 0; i < n; i++) {
    const t = i / n
    fase += (2 * Math.PI * (180 + 900 * t * t)) / RATE
    x[i] = (x[i] * 0.9 + Math.sin(fase) * 0.12) * t ** 1.5
  }
  return denganGema(x, 0.4, 0.8, 0.4)
}

/** Hentakan rendah dramatis saat pertanyaan muncul. */
function dun(): Stereo {
  const n = detik(1.8)
  const out = new Float32Array(n)
  const acak = derau(80)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    out[i] = (Math.sin(2 * Math.PI * 49 * t) + 0.5 * Math.sin(2 * Math.PI * 98 * t)) * Math.exp(-t * 2.2) * Math.min(1, t * 300) + acak() * Math.exp(-t * 14) * 0.4
  }
  biquad(out, RATE, 'rendah', 1500)
  return denganGema(out, 0.5, 0.85, 0.8)
}

/** Detak jam untuk hitung mundur. */
function tik() {
  const n = detik(0.12)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    out[i] = (Math.sin(2 * Math.PI * 1800 * t) * 0.6 + Math.sin(2 * Math.PI * 3100 * t) * 0.3) * Math.exp(-t * 90)
  }
  return out
}

// ---------- transisi per tema (dipakai saat pindah tempat dan di hook) ----------

/** Angkasa: sapuan kilau naik + gugus lonceng kecil. */
function trAngkasa(): Stereo {
  const n = detik(0.9)
  const x = derauSaring(n, RATE, 81, 12000, 1500)
  rendahBergerak(x, RATE, (i) => 1500 + 7000 * (i / n))
  for (let i = 0; i < n; i++) x[i] *= Math.sin((Math.PI * i) / n) ** 2 * 0.5
  ;[96, 100, 103, 108].forEach((m, k) => {
    const a = detik(0.25 + k * 0.06)
    for (let i = a; i < n; i++) {
      const t = (i - a) / RATE
      x[i] += Math.sin(2 * Math.PI * nada(m) * t) * Math.exp(-t * 7) * 0.25 * Math.min(1, t * 800)
    }
  })
  return denganGema(x, 0.6, 0.86, 1)
}

/** Tubuh: detak jantung "lub-dub" yang teredam. */
function trTubuh(): Stereo {
  const n = detik(0.7)
  const x = new Float32Array(n)
  for (const [a, k] of [[0, 1], [0.22, 0.7]] as const) {
    const m = detik(a)
    for (let i = 0; i < detik(0.18); i++) {
      const t = i / RATE
      x[m + i] += Math.sin(2 * Math.PI * (55 + 30 * Math.exp(-t * 30)) * t) * Math.exp(-t * 22) * k
    }
  }
  biquad(x, RATE, 'rendah', 400)
  return denganGema(x, 0.2)
}

/** Laut: desir air yang menyapu + beberapa gelembung. */
function trLaut(): Stereo {
  const n = detik(0.8)
  const x = derauSaring(n, RATE, 82, 6000, 200)
  rendahBergerak(x, RATE, (i) => 400 + 2200 * Math.sin((Math.PI * i) / n))
  for (let i = 0; i < n; i++) x[i] *= Math.sin((Math.PI * i) / n) ** 1.5
  const acak = derau(83)
  for (let k = 0; k < 6; k++) {
    const a = detik(0.3 + ((acak() + 1) / 2) * 0.4)
    const f = 500 + ((acak() + 1) / 2) * 600
    let fase = 0
    for (let i = 0; i < detik(0.05) && a + i < n; i++) {
      fase += (2 * Math.PI * f * (1 + i / detik(0.06))) / RATE
      x[a + i] += Math.sin(fase) * Math.exp(-i / detik(0.012)) * 0.3
    }
  }
  return geser(x, (i) => 0.6 - (1.2 * i) / n)
}

/** Alam: hembusan angin lembut. */
function trAlam(): Stereo {
  const n = detik(0.8)
  const x = derauSaring(n, RATE, 84, 4000, 150)
  rendahBergerak(x, RATE, (i) => 300 + 1200 * Math.sin((Math.PI * i) / n) ** 2)
  for (let i = 0; i < n; i++) x[i] *= Math.sin((Math.PI * i) / n) ** 2
  return geser(x, (i) => -0.5 + i / n)
}

/** Sejarah: pukulan gendang bingkai + desir kertas. */
function trSejarah(): Stereo {
  const n = detik(0.8)
  const x = new Float32Array(n)
  const acak = derau(85)
  for (let i = 0; i < detik(0.5); i++) {
    const t = i / RATE
    x[i] = Math.sin(2 * Math.PI * (90 + 40 * Math.exp(-t * 25)) * t) * Math.exp(-t * 7) + acak() * Math.exp(-t * 60) * 0.4
  }
  const kertas = derauSaring(detik(0.3), RATE, 86, 6000, 1500)
  for (let i = 0; i < kertas.length; i++) x[detik(0.1) + i] += kertas[i] * Math.sin((Math.PI * i) / kertas.length) * 0.6
  biquad(x, RATE, 'rendah', 6000)
  return denganGema(x, 0.4)
}

/** Sains: bip digital naik + sapuan tersaring. */
function trSains(): Stereo {
  const n = detik(0.6)
  const x = new Float32Array(n)
  ;[76, 81, 88, 93].forEach((m, k) => {
    const a = detik(k * 0.05)
    for (let i = 0; i < detik(0.045); i++) x[a + i] += (Math.sin(2 * Math.PI * nada(m) * (i / RATE)) > 0 ? 0.25 : -0.25) * Math.exp(-(i / RATE) * 40)
  })
  const sapu = derauSaring(n, RATE, 87, 8000, 800)
  rendahBergerak(sapu, RATE, (i) => 800 + 5000 * (i / n))
  for (let i = 0; i < n; i++) x[i] += sapu[i] * Math.sin((Math.PI * i) / n) ** 2 * 0.5
  biquad(x, RATE, 'rendah', 8000)
  return denganGema(x, 0.3)
}

/** Bencana: dentum rendah yang menyapu. */
function trBencana(): Stereo {
  const n = detik(1.1)
  const x = derauSaring(n, RATE, 88, 900, 30)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    x[i] = x[i] * 3 * Math.sin((Math.PI * i) / n) + Math.sin(2 * Math.PI * (40 + 30 * Math.exp(-t * 8)) * t) * Math.exp(-t * 3.5) * Math.min(1, t * 200)
  }
  return denganGema(x, 0.4, 0.85, 0.6)
}

const SUASANA = { 'amb-dalam': ambDalam, 'amb-kota': ambKota, 'amb-alam': ambAlam, 'amb-laut': ambLaut, 'amb-angkasa': ambAngkasa, 'amb-air': ambAir, 'amb-hujan': ambHujan, 'amb-api': ambApi } as const
const EFEK = { 'tr-angkasa': trAngkasa, 'tr-tubuh': trTubuh, 'tr-laut': trLaut, 'tr-alam': trAlam, 'tr-sejarah': trSejarah, 'tr-sains': trSains, 'tr-bencana': trBencana, whoosh, pop, ding, boom, klik, kilau, ketik, dentum, swipe, tutup, gemuruh, guntur, langkah, naik, dun, tik } as const

export const FILE_SFX = [...(Object.keys(EFEK) as (keyof typeof EFEK)[]), ...(Object.keys(SUASANA) as (keyof typeof SUASANA)[]), ...MUSIK.map((m) => `musik-${m}` as const)] as const

/** Buat semua file suara kalau belum ada. Aman dipanggil berkali-kali. */
export function siapkanAudio() {
  mkdirSync(FOLDER, { recursive: true })
  const tanda = join(FOLDER, `.versi-${VERSI}`)
  if (existsSync(tanda) && FILE_SFX.every((f) => existsSync(join(FOLDER, `${f}.wav`)))) return
  // Rumus berubah: buang musik bertema dari versi lama (dibuat ulang saat dibutuhkan).
  for (const f of readdirSync(FOLDER)) if (/^musik-.+-.+\.wav$/.test(f) || f.startsWith('.versi-')) unlinkSync(join(FOLDER, f))
  for (const [nama, buat] of Object.entries(EFEK)) simpanWav(`${nama}.wav`, buat())
  for (const [nama, buat] of Object.entries(SUASANA)) simpanWav(`${nama}.wav`, buat(), RMS_SUASANA)
  for (const m of MUSIK) simpanWav(`musik-${m}.wav`, musik(m), RMS_MUSIK)
  writeFileSync(tanda, '')
}

/**
 * Musik untuk emosi + tema tertentu. Versi umum sudah dibuat siapkanAudio; versi bertema dibuat
 * saat pertama dibutuhkan (sekitar 2 detik) lalu disimpan, supaya tidak membuat 49 file sekaligus.
 */
export function siapkanMusik(nama: (typeof MUSIK)[number], tema: Tema) {
  siapkanAudio()
  const file = `${fileMusik(nama, tema)}.wav`
  if (!existsSync(join(FOLDER, file))) simpanWav(file, musik(nama, tema), RMS_MUSIK)
  return `sfx/${file}`
}

if (process.argv[1]?.endsWith('audio-sintetis.ts')) {
  const t = Date.now()
  siapkanAudio()
  console.log(`Suara siap di ${FOLDER} (${((Date.now() - t) / 1000).toFixed(1)} detik)`)
}
