// Mesin gambar kantor pixel: proyeksi isometrik, bentuk dasar (kotak, silinder, dinding), dan karakter.
// Semua aset digambar dengan kode, tanpa file gambar. Dipakai oleh gedung.js dan kantor.html.

// ---------- Kanvas dunia ----------
// Dunia digambar di kanvas "kecil" (resolusi pixel art), lalu diperbesar ke layar tanpa penghalusan.
const K = 2 // kerapatan pixel
const GX = 23, GY = 16 // ukuran gedung dalam petak
const TEPI = 24
const W = (GX + GY) * 16 * K + TEPI * 2
const H = (GX + GY) * 8 * K + 72 * K + TEPI * 2
const OX = GY * 16 * K + TEPI, OY = 66 * K + TEPI
const kecil = document.createElement('canvas')
kecil.width = W
kecil.height = H
const g = kecil.getContext('2d')
const latar = document.createElement('canvas')
latar.width = W
latar.height = H

// ---------- Proyeksi isometrik ----------
// Ruangan menggambar dengan koordinat lokal; ROX/ROY menggeser ke posisi ruangan di gedung.
let ROX = 0, ROY = 0
const P = (gx, gy, z = 0) => [OX + (gx + ROX - gy - ROY) * 16 * K, OY + (gx + ROX + gy + ROY) * 8 * K - z * K]
function poli(titik, warna) {
  g.beginPath()
  titik.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)))
  g.closePath()
  g.fillStyle = warna
  g.fill()
}
function kotak(gx, gy, w, d, h, [atas, kiri, kanan], z = 0) {
  poli([P(gx, gy + d, z), P(gx + w, gy + d, z), P(gx + w, gy + d, z + h), P(gx, gy + d, z + h)], kiri)
  poli([P(gx + w, gy, z), P(gx + w, gy + d, z), P(gx + w, gy + d, z + h), P(gx + w, gy, z + h)], kanan)
  poli([P(gx, gy, z + h), P(gx + w, gy, z + h), P(gx + w, gy + d, z + h), P(gx, gy + d, z + h)], atas)
}
function garis(a, b, warna) {
  g.strokeStyle = warna
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(Math.round(a[0]) + 0.5, Math.round(a[1]) + 0.5)
  g.lineTo(Math.round(b[0]) + 0.5, Math.round(b[1]) + 0.5)
  g.stroke()
}
function titik(p, warna, ukuran = 1) {
  g.fillStyle = warna
  g.fillRect(Math.round(p[0]), Math.round(p[1]), ukuran, ukuran)
}
// Angka acak yang selalu sama, supaya tekstur dan jendela kota tidak berubah tiap kali digambar.
let benih = 7
const acak = () => ((benih = (benih * 16807) % 2147483647) / 2147483647)
const dindingKiri = (v0, v1, z0, z1, w, gx = 0) => poli([P(gx, v0, z0), P(gx, v1, z0), P(gx, v1, z1), P(gx, v0, z1)], w)
const dindingKanan = (u0, u1, z0, z1, w, gy = 0) => poli([P(u0, gy, z0), P(u1, gy, z0), P(u1, gy, z1), P(u0, gy, z1)], w)
const BESI = ['#2b2b2e', '#141416', '#1e1e21']
const PAPAN = ['#c4935e', '#946a3e', '#a87a4a']
const KAYU = ['#a8703f', '#7c4f2e', '#8f5c35']
function silinder(gx, gy, r, h, z, [atas, sisi]) {
  const [cx, cyB] = P(gx, gy, z), cyA = cyB - h * K
  const rx = r * 16 * K * Math.SQRT2, ry = r * 8 * K * Math.SQRT2
  g.fillStyle = sisi
  g.beginPath(); g.ellipse(cx, cyB, rx, ry, 0, 0, Math.PI); g.lineTo(cx - rx, cyA); g.ellipse(cx, cyA, rx, ry, 0, Math.PI, 0, true); g.closePath(); g.fill()
  g.fillStyle = atas
  g.beginPath(); g.ellipse(cx, cyA, rx, ry, 0, 0, Math.PI * 2); g.fill()
}
function rangka(gx, gy, w, d, h, z = 0) {
  // Empat tiang besi tipis di sudut rak.
  for (const [a, b] of [[gx, gy], [gx + w - 0.06, gy], [gx, gy + d - 0.06], [gx + w - 0.06, gy + d - 0.06]]) kotak(a, b, 0.06, 0.06, h, BESI, z)
}
function daun(gx, gy, z, besar, warna = ['#2f7d47', '#3e9b5a', '#4fb36b']) {
  const [cx, cy] = P(gx, gy, z)
  for (const [dx, dy, r, w] of [[0, -6, 6, 0], [-5, -10, 5, 1], [5, -11, 5, 1], [0, -15, 5, 2], [-3, -19, 4, 1], [3, -21, 3, 2]]) {
    g.fillStyle = warna[w]
    g.beginPath(); g.arc(cx + dx * besar * K, cy + dy * besar * K, r * besar * K, 0, Math.PI * 2); g.fill()
  }
}
function tanaman(gx, gy, besar = 1) {
  kotak(gx - 0.2 * besar, gy - 0.2 * besar, 0.4 * besar, 0.4 * besar, 7 * besar, ['#5b2f1d', '#a0522d', '#b8623f'])
  daun(gx, gy, 7 * besar, besar)
}

// ---------- Karakter pixel ----------
// Gaya chibi: kepala besar, mata toska berkilau. Digambar per bagian dengan bayangan dan sorotan, lalu diberi
// garis tepi otomatis. Per agen bisa diatur: warna, rambut (pendek/poni/panjang/cepol), kacamata, jenggot, topi, jaket.
const sprite = document.createElement('canvas')
sprite.width = 48
sprite.height = 66
const sp = sprite.getContext('2d', { willReadFrequently: true })
function campur(hex, ke, n) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(ke.slice(1), 16)
  const c = (s) => Math.round(((a >> s) & 255) * (1 - n) + ((b >> s) & 255) * n)
  return '#' + [c(16), c(8), c(0)].map((v) => v.toString(16).padStart(2, '0')).join('')
}
function gambarOrang(o, kx, ky) {
  const w = o.warna, gy = o.gaya ?? {}
  const gelap = (c) => campur(c, '#000000', 0.28), terang = (c) => campur(c, '#ffffff', 0.28)
  const HITAM = '#1b1b24', MATA = w.mata ?? '#22a99a'
  const luar = gy.jaket ?? w.t
  sp.clearRect(0, 0, 48, 66)
  const jalan = o.sikap === 'jalan', f = o.langkah % 4
  const ayun = jalan ? [0, 2, 0, -2][f] : 0
  const duduk = o.sikap === 'ketik' || o.sikap === 'duduk'
  const dy = (duduk ? 10 : 0) + (jalan && f % 2 ? -1 : 0)
  const r = (x, y, lb, tg, c) => { sp.fillStyle = c; sp.fillRect(24 + x, 62 + y + dy, lb, tg) }
  const samping = o.arah === 'kiri' || o.arah === 'kanan', belakang = o.arah === 'belakang'
  const rambut = gy.rambut ?? 'pendek'

  // Kaki.
  if (!duduk) {
    const k = (x, y, lb, tg, c) => { sp.fillStyle = c; sp.fillRect(24 + x, 62 + y, lb, tg) }
    if (samping) {
      k(-2 - ayun, -10, 4, 8, gelap(w.p)); k(-2 - ayun, -3, 5, 3, gelap(w.o))
      k(-2 + ayun, -10, 4, 8, w.p); k(-2 + ayun, -3, 6, 3, w.o)
    } else {
      const a = jalan && f === 1 ? 2 : 0, b = jalan && f === 3 ? 2 : 0
      k(-5, -10, 4, 8 - a, w.p); k(-6, -3 - a, 5, 3, w.o)
      k(1, -10, 4, 8 - b, w.p); k(1, -3 - b, 5, 3, w.o)
      k(-2, -10, 1, 7, gelap(w.p)); k(1, -10, 1, 7, gelap(w.p))
    }
  }

  if (samping) {
    if (rambut === 'panjang') r(-8, -34, 4, 15, gelap(w.h))
    r(-4, -21, 9, 11, luar); r(-4, -21, 2, 11, gelap(luar))
    if (gy.jaket) r(3, -21, 2, 8, w.t)
    r(-1 - ayun, -20, 3, 9, gelap(luar)); r(-1 - ayun, -11, 3, 3, w.s)
    r(-6, -36, 13, 14, w.s); r(-6, -36, 3, 14, gelap(w.s))
    r(-1, -31, 2, 3, gelap(w.s))
    r(-7, -40, 14, 5, w.h); r(-7, -35, 6, 8, w.h); r(5, -35, 2, 2, w.h)
    r(-4, -39, 7, 1, terang(w.h))
    if (rambut === 'cepol') { r(-10, -43, 5, 5, w.h); r(-9, -42, 2, 1, terang(w.h)) }
    if (o.kedip) r(3, -29, 3, 1, HITAM)
    else { r(3, -31, 3, 1, HITAM); r(3, -30, 3, 2, MATA); r(3, -30, 1, 1, '#ffffff') }
    r(4, -33, 3, 1, gelap(w.h))
    r(7, -28, 1, 2, w.s)
    if (gy.jenggot) { r(-1, -27, 8, 5, w.h); r(3, -26, 4, 1, gelap(w.h)) }
    r(4, -24, 2, 1, '#8a4a3a')
    if (gy.kacamata) { r(2, -32, 5, 1, HITAM); r(2, -28, 5, 1, HITAM); r(6, -32, 1, 5, HITAM); r(-1, -31, 3, 1, HITAM) }
    if (gy.topi) { r(-8, -42, 15, 5, gy.topi); r(-8, -37, 17, 2, gelap(gy.topi)); r(-5, -41, 6, 1, terang(gy.topi)) }
  } else {
    // Lengan dulu supaya badan menutup pangkalnya.
    const siku = o.sikap === 'ketik' && o.langkah % 2 ? 1 : 0
    if (duduk) { r(-10 - siku, -20, 3, 7, gelap(luar)); r(7 + siku, -20, 3, 7, gelap(luar)) }
    else {
      r(-10, -20 + ayun / 2, 3, 9, luar); r(-10, -11 + ayun / 2, 3, 3, w.s)
      r(7, -20 - ayun / 2, 3, 9, gelap(luar)); r(7, -11 - ayun / 2, 3, 3, gelap(w.s))
    }
    if (rambut === 'panjang' && belakang) { r(-8, -24, 16, 6, w.h); r(4, -24, 4, 6, gelap(w.h)) }
    r(-7, -21, 14, 11, luar); r(4, -21, 3, 11, gelap(luar)); r(-6, -20, 2, 9, terang(luar))
    if (gy.jaket && !belakang) { r(-2, -21, 4, 10, w.t); r(-4, -21, 2, 3, terang(luar)); r(2, -21, 2, 3, terang(luar)) }
    r(-2, -22, 4, 1, gelap(w.s))
    if (belakang) {
      r(-8, -31, 1, 3, w.s); r(7, -31, 1, 3, w.s)
      r(-7, -40, 14, 18, w.h); r(3, -39, 4, 17, gelap(w.h)); r(-5, -39, 6, 1, terang(w.h))
      if (rambut === 'pendek' || rambut === 'poni') r(-5, -23, 10, 1, w.s)
    } else {
      if (rambut === 'panjang') { r(-9, -35, 3, 14, gelap(w.h)); r(6, -35, 3, 14, gelap(w.h)) }
      r(-8, -31, 1, 3, w.s); r(7, -31, 1, 3, gelap(w.s))
      r(-7, -36, 14, 14, w.s); r(4, -36, 3, 14, gelap(w.s)); r(-6, -23, 12, 1, gelap(w.s))
      if (o.kedip) { r(-5, -29, 3, 1, HITAM); r(2, -29, 3, 1, HITAM) }
      else {
        r(-5, -31, 3, 1, HITAM); r(2, -31, 3, 1, HITAM)
        r(-5, -30, 3, 2, MATA); r(2, -30, 3, 2, MATA)
        r(-4, -29, 1, 1, gelap(MATA)); r(3, -29, 1, 1, gelap(MATA))
        r(-5, -30, 1, 1, '#ffffff'); r(2, -30, 1, 1, '#ffffff')
      }
      r(-1, -27, 1, 1, gelap(w.s))
      r(-6, -26, 2, 1, '#ef8f86'); r(4, -26, 2, 1, '#ef8f86')
      if (gy.jenggot) { r(-7, -27, 14, 5, w.h); r(-6, -22, 12, 1, w.h); r(-3, -26, 6, 1, gelap(w.h)) }
      r(-2, -24, 4, 1, gy.jenggot ? '#9a4a3a' : '#8a4a3a')
      // Rambut depan.
      r(-8, -40, 16, 5, w.h); r(-8, -35, 2, 6, w.h); r(6, -35, 2, 6, w.h)
      r(-6, -35, 12, 1, w.h)
      if (rambut === 'poni') { r(-6, -34, 7, 1, w.h); r(-6, -33, 4, 1, w.h); r(-6, -32, 2, 1, w.h) }
      else r(-4, -34, 3, 1, w.h)
      r(-4, -39, 6, 1, terang(w.h))
      r(-5, -33, 3, 1, gelap(w.h)); r(2, -33, 3, 1, gelap(w.h))
      if (gy.kacamata) {
        for (const a of [-6, 1]) { r(a, -32, 5, 1, HITAM); r(a, -28, 5, 1, HITAM); r(a, -32, 1, 5, HITAM); r(a + 4, -32, 1, 5, HITAM) }
        r(-1, -31, 2, 1, HITAM)
      }
    }
    if (rambut === 'cepol') {
      for (const a of [-11, 6]) { r(a, -44, 5, 6, w.h); r(a + 1, -43, 2, 1, terang(w.h)) }
    }
    if (gy.topi) { r(-9, -43, 18, 5, gy.topi); r(-10, -38, 20, 2, gelap(gy.topi)); r(-6, -42, 8, 1, terang(gy.topi)) }
  }
  // Garis tepi gelap otomatis.
  const data = sp.getImageData(0, 0, 48, 66)
  const a = (x, y) => (x < 0 || y < 0 || x >= 48 || y >= 66 ? 0 : data.data[(y * 48 + x) * 4 + 3])
  sp.fillStyle = '#15111c'
  for (let y = 0; y < 66; y++) for (let x = 0; x < 48; x++) if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) sp.fillRect(x, y, 1, 1)

  const px = Math.round(kx), py = Math.round(ky)
  if (!duduk) {
    g.fillStyle = 'rgba(0,0,0,.25)'
    g.beginPath(); g.ellipse(px, py, 9, 3, 0, 0, Math.PI * 2); g.fill()
  }
  if (o.arah === 'kiri') { g.save(); g.translate(px, 0); g.scale(-1, 1); g.drawImage(sprite, -24, py - 62); g.restore() }
  else g.drawImage(sprite, px - 24, py - 62)
  o.kaki = py - (duduk ? 2 : 4)
  return [px, py - 46 + (duduk ? 10 : 0)]
}
