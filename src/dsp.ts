// Alat olah sinyal kecil untuk musik, efek suara, dan narasi. Semua dalam Float32Array, tanpa pustaka.
// Dipakai karena ffmpeg bawaan Remotion hanya punya filter loudnorm.

export type Stereo = [Float32Array, Float32Array]

/** Derau yang selalu sama (bukan Math.random), supaya hasilnya bisa diulang. Nilai -1..1. */
export function derau(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 31 - 1
  }
}

type JenisBiquad = 'rendah' | 'tinggi' | 'pita' | 'puncak' | 'rakTinggi' | 'rakRendah'

/** Filter biquad (resep RBJ), 12 dB/oktaf. gain dalam dB untuk puncak/rak. Mengubah x di tempat. */
export function biquad(x: Float32Array, rate: number, jenis: JenisBiquad, f: number, q = 0.707, gain = 0) {
  const w = (2 * Math.PI * Math.min(f, rate * 0.45)) / rate
  const cos = Math.cos(w)
  const alfa = Math.sin(w) / (2 * q)
  const A = 10 ** (gain / 40)
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number
  if (jenis === 'rendah') [b0, b1, b2, a0, a1, a2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2, 1 + alfa, -2 * cos, 1 - alfa]
  else if (jenis === 'tinggi') [b0, b1, b2, a0, a1, a2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + alfa, -2 * cos, 1 - alfa]
  else if (jenis === 'pita') [b0, b1, b2, a0, a1, a2] = [alfa, 0, -alfa, 1 + alfa, -2 * cos, 1 - alfa]
  else if (jenis === 'puncak') [b0, b1, b2, a0, a1, a2] = [1 + alfa * A, -2 * cos, 1 - alfa * A, 1 + alfa / A, -2 * cos, 1 - alfa / A]
  else {
    const akar = 2 * Math.sqrt(A) * alfa
    if (jenis === 'rakTinggi')
      [b0, b1, b2, a0, a1, a2] = [A * (A + 1 + (A - 1) * cos + akar), -2 * A * (A - 1 + (A + 1) * cos), A * (A + 1 + (A - 1) * cos - akar), A + 1 - (A - 1) * cos + akar, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - akar]
    else [b0, b1, b2, a0, a1, a2] = [A * (A + 1 - (A - 1) * cos + akar), 2 * A * (A - 1 - (A + 1) * cos), A * (A + 1 - (A - 1) * cos - akar), A + 1 + (A - 1) * cos + akar, -2 * (A - 1 + (A + 1) * cos), A + 1 + (A - 1) * cos - akar]
  }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) {
    const y = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
    x2 = x1
    x1 = x[i]
    y2 = y1
    y1 = y
    x[i] = y
  }
  return x
}

/** Filter dengan frekuensi yang berubah tiap sampel (untuk sapuan angin/ombak). fc(i) dalam Hz. */
export function rendahBergerak(x: Float32Array, rate: number, fc: (i: number) => number) {
  // State-variable filter: stabil walau frekuensinya bergeser terus.
  let lp = 0, bp = 0
  for (let i = 0; i < x.length; i++) {
    const g = 2 * Math.sin((Math.PI * Math.min(fc(i), rate / 6)) / rate)
    lp += g * bp
    const hp = x[i] - lp - 0.9 * bp
    bp += g * hp
    x[i] = lp
  }
  return x
}

/** Derau berwarna yang sudah disaring: dasar untuk angin, ombak, gumam, dengung ruangan. */
export function derauSaring(n: number, rate: number, seed: number, rendah: number, tinggi = 20) {
  const acak = derau(seed)
  const x = new Float32Array(n)
  for (let i = 0; i < n; i++) x[i] = acak()
  biquad(x, rate, 'rendah', rendah)
  biquad(x, rate, 'rendah', rendah)
  if (tinggi > 20) biquad(x, rate, 'tinggi', tinggi)
  return x
}

export function rms(x: Float32Array) {
  let s = 0
  for (const v of x) s += v * v
  return Math.sqrt(s / Math.max(1, x.length))
}

/** Samakan kekerasan rata-rata (RMS, dBFS) supaya volume di komposisi berarti sama untuk tiap file. */
export function aturRms(x: Float32Array | Stereo, dbfs: number) {
  const ch = Array.isArray(x) ? x : [x]
  const r = Math.sqrt(ch.reduce((a, c) => a + rms(c) ** 2, 0) / ch.length)
  const k = r > 0 ? 10 ** (dbfs / 20) / r : 1
  for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= k
  return x
}

/** Pembatas lembut: puncak dijinakkan tanpa terpotong kasar. */
export function batasLembut(x: Float32Array, ambang = 0.85) {
  for (let i = 0; i < x.length; i++) {
    const v = x[i]
    const a = Math.abs(v)
    if (a > ambang) x[i] = Math.sign(v) * (ambang + (1 - ambang) * Math.tanh((a - ambang) / (1 - ambang)))
  }
  return x
}

/**
 * Gema ruang stereo (Freeverb sederhana: 8 comb + 4 allpass per kanal, jarak sedikit beda kiri-kanan
 * supaya terasa lebar). Mengembalikan sinyal basah saja.
 */
export function gema(masuk: Float32Array, rate: number, ruang = 0.82, redam = 0.3): Stereo {
  const skala = rate / 44100
  const comb = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]
  const allpass = [556, 441, 341, 225]
  const kanal = (geser: number) => {
    const out = new Float32Array(masuk.length)
    for (const d0 of comb) {
      const d = Math.round((d0 + geser) * skala)
      const buf = new Float32Array(d)
      let p = 0, simpan = 0
      for (let i = 0; i < masuk.length; i++) {
        const y = buf[p]
        simpan = y * (1 - redam) + simpan * redam
        buf[p] = masuk[i] * 0.015 + simpan * ruang
        out[i] += y
        p = (p + 1) % d
      }
    }
    for (const d0 of allpass) {
      const d = Math.round((d0 + geser) * skala)
      const buf = new Float32Array(d)
      let p = 0
      for (let i = 0; i < out.length; i++) {
        const b = buf[p]
        const y = -out[i] + b
        buf[p] = out[i] + b * 0.5
        out[i] = y
        p = (p + 1) % d
      }
    }
    return out
  }
  return [kanal(0), kanal(23)]
}

/**
 * Gema untuk loop yang mulus: sinyal diproses dua kali berturut-turut dan putaran kedua yang diambil,
 * jadi ekor gema di akhir loop sudah ikut terdengar di awal.
 */
export function gemaLoop(x: Float32Array, rate: number, ruang?: number, redam?: number): Stereo {
  const dua = new Float32Array(x.length * 2)
  dua.set(x)
  dua.set(x, x.length)
  const [l, r] = gema(dua, rate, ruang, redam)
  return [l.slice(x.length), r.slice(x.length)]
}

/** Petikan senar Karplus-Strong: terdengar seperti gitar/harpa asli, jauh dari bunyi "nada dering". */
export function petikSenar(rate: number, f: number, lama: number, seed: number, terang = 0.5, peluruhan = 0.996) {
  const n = Math.round(lama * rate)
  const out = new Float32Array(n)
  const d = Math.max(2, Math.round(rate / f))
  const buf = new Float32Array(d)
  const acak = derau(seed)
  // Isi awal: derau yang dihaluskan; makin halus makin lembut petikannya.
  let lp = 0
  for (let i = 0; i < d; i++) {
    lp += (0.25 + terang * 0.7) * (acak() - lp)
    buf[i] = lp
  }
  let p = 0
  for (let i = 0; i < n; i++) {
    const a = buf[p]
    const b = buf[(p + 1) % d]
    buf[p] = (a * 0.5 + b * 0.5) * peluruhan
    out[i] = a
    p = (p + 1) % d
  }
  return out
}

/** Gelombang gergaji dengan polyBLEP (tanpa dengung aliasing). */
export function gergaji(fase: number, dt: number) {
  let v = 2 * fase - 1
  if (fase < dt) {
    const t = fase / dt
    v -= t + t - t * t - 1
  } else if (fase > 1 - dt) {
    const t = (fase - 1) / dt
    v -= t * t + t + t + 1
  }
  return v
}

/**
 * Kompresor sederhana (detektor RMS). ambang dB, rasio, serang/lepas dalam detik.
 * Membuat narasi rata kerasnya, jadi kata yang pelan tidak tenggelam di bawah musik.
 */
export function kompresor(x: Float32Array, rate: number, ambang = -20, rasio = 3, serang = 0.005, lepas = 0.12) {
  const aS = Math.exp(-1 / (serang * rate))
  const aL = Math.exp(-1 / (lepas * rate))
  let env = 0
  for (let i = 0; i < x.length; i++) {
    const p = x[i] * x[i]
    env = p > env ? aS * env + (1 - aS) * p : aL * env + (1 - aL) * p
    const db = 10 * Math.log10(env + 1e-12)
    const lebih = db - ambang
    const turun = lebih > 0 ? lebih * (1 - 1 / rasio) : 0
    x[i] *= 10 ** (-turun / 20)
  }
  return x
}

/**
 * Pembatas puncak dengan lihat-depan untuk stereo: penguatan sudah turun sebelum puncak tiba (tidak memotong
 * kasar) lalu naik lagi pelan. Kedua kanal memakai penguatan yang sama supaya posisi stereo tidak bergeser.
 * Penguatan = minimum dalam jendela ±d, dilepas pelan, lalu dirata-rata ±d; hasilnya tidak pernah melewati plafon.
 */
export function batasPuncak([L, R]: Stereo, rate: number, plafon = 0.84, lihat = 0.004, lepas = 0.08) {
  const n = L.length
  const d = Math.max(1, Math.round(lihat * rate))
  const butuh = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const a = Math.max(Math.abs(L[i]), Math.abs(R[i]))
    butuh[i] = a > plafon ? plafon / a : 1
  }
  // Minimum bergerak (deque) selebar 2d+1 yang berpusat di i.
  const tahan = new Float32Array(n)
  const dq = new Int32Array(n)
  let kepala = 0, ekor = 0, masuk = 0
  for (let i = 0; i < n; i++) {
    for (; masuk <= Math.min(n - 1, i + d); masuk++) {
      while (ekor > kepala && butuh[dq[ekor - 1]] >= butuh[masuk]) ekor--
      dq[ekor++] = masuk
    }
    while (dq[kepala] < i - d) kepala++
    tahan[i] = butuh[dq[kepala]]
  }
  const aL = Math.exp(-1 / (lepas * rate))
  let g = 1
  for (let i = 0; i < n; i++) {
    g = tahan[i] < g ? tahan[i] : aL * g + (1 - aL) * tahan[i]
    tahan[i] = g
  }
  // Rata-rata ±d (jumlah berjalan) supaya penurunan tidak berupa tangga.
  const jumlah = new Float64Array(n + 1)
  for (let i = 0; i < n; i++) jumlah[i + 1] = jumlah[i] + tahan[i]
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - d), b = Math.min(n, i + d + 1)
    const k = (jumlah[b] - jumlah[a]) / (b - a)
    L[i] *= k
    R[i] *= k
  }
  return [L, R] as Stereo
}
