import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MUSIK } from '../remotion/tipe.ts'

// Musik latar dan efek suara dibuat sendiri dari rumus (sintesis), jadi bebas hak cipta
// dan tidak perlu diunduh. File dibuat sekali di remotion/public/sfx saat render pertama.
const RATE = 32000
const FOLDER = 'remotion/public/sfx'
// Naikkan angka ini kalau rumus suara diubah, supaya file lama dibuat ulang.
const VERSI = 4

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

// ---------- suasana (loop 8 detik) dan efek untuk format cerita ----------

/** Derau yang disaring lolos-bawah: makin kecil a, makin berat/gelap suaranya. */
function saring(n: number, seed: number, a: number) {
  const acak = derau(seed)
  const out = new Float32Array(n)
  let lp = 0
  for (let i = 0; i < n; i++) {
    lp += a * (acak() - lp)
    out[i] = lp
  }
  return out
}

/** Sambungan loop mulus: ujung dipudar silang dengan awal. */
function loopMulus(x: Float32Array) {
  const sil = Math.round(RATE * 0.5)
  const n = x.length - sil
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = x[i]
  for (let i = 0; i < sil; i++) out[i] = x[i] * (i / sil) + x[n + i] * (1 - i / sil)
  return out
}

const PANJANG_SUASANA = RATE * 8.5

/** Dengung ruangan: derau rendah + dengung 60 Hz samar. */
function ambDalam() {
  const b = saring(PANJANG_SUASANA, 61, 0.02)
  for (let i = 0; i < b.length; i++) b[i] = b[i] * 2 + 0.05 * Math.sin((2 * Math.PI * 60 * i) / RATE)
  return loopMulus(b)
}

/** Kota: gumam keramaian (derau pita tengah yang berdenyut) + langkah dan ketukan jauh. */
function ambKota() {
  const b = saring(PANJANG_SUASANA, 62, 0.12)
  const r = saring(PANJANG_SUASANA, 63, 0.01)
  const acak = derau(64)
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE
    b[i] = (b[i] - r[i]) * (0.6 + 0.4 * Math.sin(t * 1.3) * Math.sin(t * 0.7))
  }
  for (let k = 0; k < 14; k++) {
    const a = Math.floor(((acak() + 1) / 2) * (b.length - RATE))
    for (let i = 0; i < 1200; i++) b[a + i] += Math.sin(i * 0.25) * Math.exp(-i / 200) * 0.25
  }
  return loopMulus(b)
}

/** Alam: angin naik-turun + kicau burung sesekali. */
function ambAlam() {
  const b = saring(PANJANG_SUASANA, 65, 0.03)
  const acak = derau(66)
  for (let i = 0; i < b.length; i++) b[i] *= 1.5 * (0.5 + 0.5 * Math.sin((i / RATE) * 0.6))
  for (let k = 0; k < 7; k++) {
    const a = Math.floor(((acak() + 1) / 2) * (b.length - RATE))
    const f0 = 2600 + ((acak() + 1) / 2) * 1500
    for (let c = 0; c < 3; c++) {
      const m = a + c * 2600
      for (let i = 0; i < 2000; i++) b[m + i] += Math.sin((2 * Math.PI * (f0 + 900 * Math.sin(i / 120)) * i) / RATE) * Math.sin((Math.PI * i) / 2000) * 0.12
    }
  }
  return loopMulus(b)
}

/** Laut: ombak datang dan pergi tiap ~4 detik. */
function ambLaut() {
  const b = saring(PANJANG_SUASANA, 67, 0.08)
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE
    b[i] *= 0.25 + 0.75 * Math.max(0, Math.sin((t / 4.25) * Math.PI * 2)) ** 2
  }
  return loopMulus(b)
}

/** Luar angkasa: dengung sangat rendah dengan nada yang bergeser pelan. */
function ambAngkasa() {
  const n = PANJANG_SUASANA
  const out = new Float32Array(n)
  const r = saring(n, 68, 0.004)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    out[i] = 0.4 * Math.sin(2 * Math.PI * 55 * t + Math.sin(t * 0.5) * 2) + 0.25 * Math.sin(2 * Math.PI * 82.4 * t) * (0.5 + 0.5 * Math.sin(t * 0.37)) + r[i] * 3
  }
  return loopMulus(out)
}

/** Bawah air: dengung teredam + gelembung. */
function ambAir() {
  const b = saring(PANJANG_SUASANA, 69, 0.008)
  const acak = derau(70)
  for (let i = 0; i < b.length; i++) b[i] *= 3
  for (let k = 0; k < 30; k++) {
    const a = Math.floor(((acak() + 1) / 2) * (b.length - RATE))
    const f = 500 + ((acak() + 1) / 2) * 900
    for (let i = 0; i < 1600; i++) b[a + i] += Math.sin((2 * Math.PI * f * (1 + i / 3000) * i) / RATE) * Math.exp(-i / 400) * 0.15
  }
  return loopMulus(b)
}

/** Hujan: desis lebat dengan tetesan. */
function ambHujan() {
  const b = saring(PANJANG_SUASANA, 71, 0.5)
  const r = saring(PANJANG_SUASANA, 72, 0.05)
  for (let i = 0; i < b.length; i++) b[i] = (b[i] - r[i]) * 0.8 + r[i] * 0.6
  return loopMulus(b)
}

/** Api: gemeretak acak di atas gemuruh rendah. */
function ambApi() {
  const b = saring(PANJANG_SUASANA, 73, 0.015)
  const acak = derau(74)
  for (let i = 0; i < b.length; i++) b[i] *= 2.2
  for (let k = 0; k < 160; k++) {
    const a = Math.floor(((acak() + 1) / 2) * (b.length - 400))
    const v = 0.2 + ((acak() + 1) / 2) * 0.5
    for (let i = 0; i < 300; i++) b[a + i] += acak() * Math.exp(-i / 40) * v
  }
  return loopMulus(b)
}

/** Gemuruh panjang (gempa, letusan, banjir). */
function gemuruh() {
  const n = Math.round(RATE * 2.6)
  const b = saring(n, 75, 0.01)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    b[i] = b[i] * 5 * Math.min(1, t / 0.3) * Math.exp(-Math.max(0, t - 0.8) * 1.6) + 0.3 * Math.sin(2 * Math.PI * 38 * t) * Math.exp(-t * 1.2)
  }
  return b
}

/** Guntur: retakan tajam lalu gemuruh. */
function guntur() {
  const n = Math.round(RATE * 2.4)
  const tajam = saring(n, 76, 0.6)
  const berat = saring(n, 77, 0.02)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    out[i] = tajam[i] * Math.exp(-t * 18) * 1.4 + berat[i] * 5 * Math.exp(-t * 1.5) * Math.min(1, t / 0.05)
  }
  return out
}

/** Langkah kaki (loop 1 detik, dua langkah). */
function langkah() {
  const n = RATE
  const out = new Float32Array(n)
  const acak = derau(78)
  for (const a of [0, 0.5]) {
    const m = Math.round(a * RATE)
    let lp = 0
    for (let i = 0; i < 2400; i++) {
      lp += 0.2 * (acak() - lp)
      out[m + i] += (lp * 1.5 + Math.sin(i * 0.03) * 0.5) * Math.exp(-i / 420)
    }
  }
  return out
}

/** Riser: desis naik menjelang layar tebakan. */
function naik() {
  const n = Math.round(RATE * 1.2)
  const out = new Float32Array(n)
  const acak = derau(79)
  let lp = 0
  let fase = 0
  for (let i = 0; i < n; i++) {
    const t = i / n
    lp += (0.02 + 0.4 * t * t) * (acak() - lp)
    fase += (2 * Math.PI * (200 + 1200 * t * t)) / RATE
    out[i] = (lp * 0.9 + Math.sin(fase) * 0.15) * t ** 1.5
  }
  return out
}

/** Hentakan rendah dramatis saat pertanyaan muncul. */
function dun() {
  const n = Math.round(RATE * 1.6)
  const out = new Float32Array(n)
  const acak = derau(80)
  let lp = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    lp += 0.05 * (acak() - lp)
    out[i] = (Math.sin(2 * Math.PI * 49 * t) + 0.5 * Math.sin(2 * Math.PI * 98 * t)) * Math.exp(-t * 2.4) + lp * 2 * Math.exp(-t * 6)
  }
  return out
}

/** Detak jam untuk hitung mundur. */
function tik() {
  const n = Math.round(RATE * 0.12)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    out[i] = (Math.sin(2 * Math.PI * 1800 * t) * 0.6 + Math.sin(2 * Math.PI * 3100 * t) * 0.3) * Math.exp(-t * 90)
  }
  return out
}

const SUASANA_CERITA = { 'amb-dalam': ambDalam, 'amb-kota': ambKota, 'amb-alam': ambAlam, 'amb-laut': ambLaut, 'amb-angkasa': ambAngkasa, 'amb-air': ambAir, 'amb-hujan': ambHujan, 'amb-api': ambApi, gemuruh, guntur, langkah, naik, dun, tik } as const

export const FILE_SFX = ['whoosh', 'pop', 'ding', 'boom', 'klik', 'kilau', 'ketik', 'dentum', 'swipe', 'tutup', ...(Object.keys(SUASANA_CERITA) as (keyof typeof SUASANA_CERITA)[]), ...MUSIK.map((m) => `musik-${m}` as const)] as const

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
  for (const [nama, buat] of Object.entries(SUASANA_CERITA)) simpanWav(`${nama}.wav`, buat())
  for (const m of MUSIK) simpanWav(`musik-${m}.wav`, musik(m))
  writeFileSync(tanda, '')
}

if (process.argv[1]?.endsWith('audio-sintetis.ts')) {
  siapkanAudio()
  console.log(`Suara siap di ${FOLDER}`)
}
