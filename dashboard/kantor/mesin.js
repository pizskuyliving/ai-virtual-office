// Mesin gambar kantor pixel: proyeksi isometrik, bentuk dasar (kotak, silinder, dinding), dan karakter.
// Semua aset digambar dengan kode, tanpa file gambar. Dipakai oleh gedung.js dan kantor.html.

// ---------- Kanvas dunia ----------
// Dunia digambar di kanvas "kecil" (resolusi pixel art), lalu diperbesar ke layar tanpa penghalusan.
const K = 4 // kerapatan pixel (pixel dunia per satuan tinggi)
const S = K / 2 // satu pixel seni lama (dibuat untuk K = 2) dalam pixel dunia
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
  g.lineWidth = S
  g.beginPath()
  g.moveTo(Math.round(a[0]), Math.round(a[1]))
  g.lineTo(Math.round(b[0]), Math.round(b[1]))
  g.stroke()
}
function titik(p, warna, ukuran = 1) {
  g.fillStyle = warna
  g.fillRect(Math.round(p[0]), Math.round(p[1]), ukuran * S, ukuran * S)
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
