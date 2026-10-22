// Gedung kantor: diorama isometrik bertingkat satu (dinding depan dipotong supaya isinya kelihatan).
// Denah: Server & Arsip (kiri belakang), Ruang Media dengan TV besar (belakang), Kafe (kiri depan),
// Ruang Kerja kubikel (tengah), Ruang Bos dengan peta (kanan), Taman (depan kanan).
// Tiap ruangan menggambar dengan koordinat lokal (petak dari sudut belakangnya). Ruangan menyediakan:
//   lantai()          lantai (digambar sekali ke latar); hiasan() hiasan dinding luar
//   dinding           warna dinding luar { kanan, kiri, bawah, garis }; dinding luar dicari otomatis
//   perabot(t, st)    benda yang diurutkan kedalamannya bersama karakter: [{ dalam, gambar }]
//   halang            kotak [x0, y0, x1, y1] yang tidak bisa dilewati
//   tempat            kursi / titik berdiri: { dekat: titik datang, di, z, arah, sikap, santai, ucap, dalam }
// Lebar x kedalaman gedung ada di mesin.js (GX x GY).

const TINGGI_DINDING = 64 // dinding luar (belakang dan kiri)
const KURSI = ['#454c68', '#2c3148', '#383e59']

// ---------- Bagian yang dipakai beberapa ruangan ----------
function layarMonitor(a, w, gy, z0, z1, t, kerja, geserWarna = 0) {
  poli([P(a + 0.08, gy, z0), P(a + w - 0.06, gy, z0), P(a + w - 0.06, gy, z1), P(a + 0.08, gy, z1)], kerja ? '#13284d' : '#0f1d38')
  const geser = kerja ? Math.floor(t / 220) : 0
  const warna = ['#5fd3ff', '#ffd166', '#8bea7b', '#f78fb3', '#5fd3ff']
  const baris = Math.floor((z1 - z0 - 2) / 2.2)
  g.globalAlpha = kerja ? 1 : 0.5
  for (let r = 0; r < baris; r++) {
    const k = r + geser + geserWarna
    const indent = ((k * 7) % 3) * 0.06, panjang = (0.2 + ((k * 13) % 5) * 0.1) * (w / 1.2)
    garis(P(a + 0.14 + indent, gy, z1 - 1.5 - r * 2.2), P(Math.min(a + w - 0.1, a + 0.14 + indent + panjang), gy, z1 - 1.5 - r * 2.2), warna[k % warna.length])
  }
  g.globalAlpha = 1
  if (kerja && Math.floor(t / 400) % 2) titik(P(a + 0.2 + ((geser * 0.13) % (w - 0.4)), gy, z0 + 1), '#ffffff', 2)
}
function monitor(cx, t, kerja, lebar = 1.2, geserWarna = 0) {
  const a = cx - lebar / 2 + 0.2
  kotak(a + lebar / 2 - 0.08, 0.88, 0.16, 0.08, 4, ['#1f2430', '#151922', '#1a1e28'], 14)
  kotak(a, 0.8, lebar, 0.12, 15, ['#2a2f3a', '#1d212a', '#262b35'], 17)
  layarMonitor(a, lebar, 0.92, 18.5, 30.5, t, kerja, geserWarna)
}
/** Meja kerja menghadap dinding belakang; orangnya duduk di (cx, 2.2) membelakangi kita. */
function mejaKerja(x0, lebar, cx, t, kerja, isi) {
  return [
    { dalam: cx + 1.1, gambar() {
      kotak(x0, 0.6, lebar, 1.1, 14, KAYU)
      kotak(x0 + 0.05, 1.6, 0.1, 0.1, 13, ['#5e3b22', '#4a2e1a', '#5e3b22'])
      kotak(x0 + lebar - 0.15, 1.6, 0.1, 0.1, 13, ['#5e3b22', '#4a2e1a', '#5e3b22'])
    } },
    { dalam: cx + 1.2, gambar() {
      isi?.belakang?.()
      kotak(cx - 0.35, 1.25, 0.75, 0.22, 1, ['#e5e7eb', '#9ca3af', '#b6bcc6'], 14)
      isi?.depan?.()
    } },
    { dalam: cx + 2.15, gambar() { kotak(cx - 0.27, 1.93, 0.55, 0.55, 8, KURSI); kotak(cx - 0.05, 2.15, 0.1, 0.1, 6, ['#222', '#111', '#1a1a1a']) } },
    { dalam: cx + 2.85, gambar() { kotak(cx, 2.45, 0.62, 0.12, 6, KURSI, 8) } },
  ]
}
const kursiMeja = (cx, ucap) => ({ dekat: [cx, 2.95], di: [cx, 2.2], z: 8, arah: 'belakang', sikap: 'duduk', ucap })
const halangMeja = (x0, lebar, cx) => [[x0, 0.6, x0 + lebar, 1.7], [cx - 0.3, 1.9, cx + 0.3, 2.5]]
function lantaiKayu(w, d, a = '#8c5c3d', b = '#86573a', garisWarna = 'rgba(40,20,10,.25)') {
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) poli([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], (i * 3 + j) % 4 === 0 ? b : a)
  for (let j = 0.5; j < d; j += 0.5) garis(P(0, j), P(w, j), garisWarna)
  for (let i = 0; i < w; i++) for (let j = 0; j < d * 2; j++) if ((i + j) % 3 === 0) garis(P(i + 0.5 + (j % 2) * 0.3, j / 2), P(i + 0.5 + (j % 2) * 0.3, j / 2 + 0.5), garisWarna)
}
function lantaiUbin(w, d, a, b, garisWarna) {
  for (let i = 0; i < w * 2; i++) for (let j = 0; j < d * 2; j++) poli([P(i / 2, j / 2), P(i / 2 + 0.5, j / 2), P(i / 2 + 0.5, j / 2 + 0.5), P(i / 2, j / 2 + 0.5)], (i + j) % 2 ? a : b)
  if (garisWarna) { for (let i = 0; i <= w * 2; i++) garis(P(i / 2, 0), P(i / 2, d), garisWarna); for (let j = 0; j <= d * 2; j++) garis(P(0, j / 2), P(w, j / 2), garisWarna) }
}

function rakBuku(v0) {
  kotak(0, v0, 0.5, 1.9, 48, ['#7a4c2c', '#5c3a22', '#6b4429'])
  const buku = ['#ef4444', '#3b82f6', '#f59e0b', '#22a06b', '#a855f7', '#f8fafc', '#0ea5e9', '#e11d48']
  let n = 3
  for (const z of [6, 18, 30, 42]) {
    poli([P(0.5, v0 + 0.05, z), P(0.5, v0 + 1.85, z), P(0.5, v0 + 1.85, z + 10), P(0.5, v0 + 0.05, z + 10)], '#3d2716')
    for (let v = v0 + 0.1; v < v0 + 1.75; ) {
      const tebal = 0.09 + ((n * 7) % 3) * 0.03, tinggi = 7 + ((n * 5) % 3)
      poli([P(0.5, v, z), P(0.5, v + tebal, z), P(0.5, v + tebal, z + tinggi), P(0.5, v, z + tinggi)], buku[n % buku.length])
      v += tebal + 0.015
      n++
    }
    poli([P(0, v0, z), P(0.5, v0, z), P(0.5, v0 + 1.9, z), P(0, v0 + 1.9, z)], '#8a5a34')
  }
}


const KUCING = [
  '......kk...kk.................',
  '.....kgdk.kgdk................',
  '.....kgpkkkgpk..kkkkkkkkk.....',
  '....kgggggggggkkwwwwwwwwwkk...',
  '....kgwwgggwwgkwwwwwgggwwwwk..',
  '...kwwwwwwwwwwwwwwwgggggwwwwk.',
  '...kwkkwwwkkwwwwwwwwgggwwwwwk.',
  '...kwwwwwpwwwwwwwwwwwwwwwwwwk.',
  '....kwwwwwwwwwwwwwwwwwwwwwwwk.',
  '....kwwwwwwwwwwwwwwwwwwwggggk.',
  '.....kwwwwwwwwwwwwwwwwwgddddgk',
  '......kkwwwwwwwwwwwwwwggddgkk.',
  '........kkkkkkkkkkkkkkkkkkk...',
]
const WARNA_KUCING = { k: '#15111c', w: '#f4f4f2', g: '#8a8a90', d: '#5a5a60', p: '#f0a3b0' }
function kucing(t) {
  kotak(0.4, 4.85, 1.0, 1.0, 2.5, ['#2f3e5c', '#1f2a40', '#27344e'])
  kotak(0.4, 4.85, 1.0, 0.12, 4, ['#3a4b6e', '#1f2a40', '#27344e'], 2.5)
  kotak(0.4, 4.85, 0.12, 1.0, 4, ['#3a4b6e', '#1f2a40', '#27344e'], 2.5)
  for (let k = 0; k < 12; k++) titik(P(0.5 + (k * 0.37) % 0.85, 4.95 + ((k * 0.53) % 0.85), 2.6), '#8aa0c8')
  const [kx, ky] = P(0.92, 5.4, 2.5)
  // Gambar pixel kucing dibuat untuk kerapatan 2; diperbesar sesuai K.
  g.save(); g.translate(Math.round(kx), Math.round(ky)); g.scale(S, S)
  const cx = 0, cy = 0
  const napas = Math.sin(t / 700) > 0 ? 1 : 0
  KUCING.forEach((b, y) => [...b].forEach((c, x) => {
    if (c === '.') return
    g.fillStyle = WARNA_KUCING[c]
    g.fillRect(Math.round(cx - 15 + x), Math.round(cy - 12 + y - (x >= 14 && y < 6 ? napas : 0)), 1, 1)
  }))
  const fase = (t / 2200) % 1
  g.globalAlpha = 1 - fase
  g.fillStyle = '#5a6a8a'
  const zx = Math.round(cx - 12 + fase * 6), zy = Math.round(cy - 18 - fase * 14)
  g.fillRect(zx, zy, 4, 1); g.fillRect(zx + 2, zy + 1, 1, 1); g.fillRect(zx + 1, zy + 2, 1, 1); g.fillRect(zx, zy + 3, 4, 1)
  g.globalAlpha = 1
  g.restore()
}


// ---------- Pembantu tambahan ----------
/** Geser sekelompok perabot (mis. satu bilik kubikel) sejauh (ox, oy) di dalam ruangan. */
function geser(daftar, ox, oy) {
  return daftar.map((b) => ({ dalam: b.dalam + ox + oy, gambar() { ROX += ox; ROY += oy; b.gambar(); ROX -= ox; ROY -= oy } }))
}
const geserKotak = (daftar, ox, oy) => daftar.map(([a, b, c, d]) => [a + ox, b + oy, c + ox, d + oy])
/** Tulisan pixel di dinding kiri (bidang gx tetap) atau kanan (bidang gy tetap). */
function tulisDinding(teks, bidang, v, z, ukuran, warna) {
  const [sx, sy] = bidang === 'kiri' ? P(0.02, v, z) : P(v, 0.02, z)
  g.save()
  g.setTransform(1, bidang === 'kiri' ? -0.5 : 0.5, 0, 1, sx, sy)
  g.font = `bold ${ukuran * S}px ui-monospace, Menlo, Consolas, monospace`
  g.fillStyle = warna
  g.fillText(teks, 0, 0)
  g.restore()
}
function lampuBerdiri(gx, gy, t) {
  kotak(gx - 0.12, gy - 0.12, 0.24, 0.24, 1, ['#333', '#111', '#222'])
  kotak(gx - 0.03, gy - 0.03, 0.06, 0.06, 34, BESI)
  silinder(gx, gy, 0.2, 7, 34, ['#fff3b0', '#f2c94c'])
}
function tanamanBesar(gx, gy, besar = 1.3) {
  kotak(gx - 0.25 * besar, gy - 0.25 * besar, 0.5 * besar, 0.5 * besar, 9 * besar, ['#3f3f46', '#27272a', '#323238'])
  daun(gx, gy, 9 * besar, besar, ['#2f7d47', '#3e9b5a', '#57b86f'])
}
const TOSKA = ['#6fa3b5', '#4f7f90', '#5d91a3']
const PUTIH = ['#f4f6f8', '#c9d0d8', '#dde3ea']
const ABU = ['#9aa3ad', '#6b7480', '#808a96']

// ---------- Kafe (kiri depan): tempat santai utama ----------
const KAFE = {
  nama: 'Kafe', x: 0, y: 8, w: 7, d: 8,
  dinding: { kiri: 'bata' },
  lantai() {
    for (let i = 0; i < 7; i++) for (let j = 0; j < 8; j++) poli([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], (i + j) % 2 ? '#a8693a' : '#b0723f')
    for (let i = 0.5; i < 7; i += 0.5) garis(P(i, 0), P(i, 8), 'rgba(60,30,10,.28)')
    for (let i = 0; i < 14; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) garis(P(i / 2, j + 0.5), P(i / 2 + 0.5, j + 0.5), 'rgba(60,30,10,.22)')
  },
  hiasan() {
    // Papan menu kapur "COFFEE" di atas meja bar dan jendela di dinding bata.
    dindingKiri(0.6, 3.8, 36, 56, '#5b3a22', 0.03)
    dindingKiri(0.7, 3.7, 37.5, 54.5, '#1f3b2d', 0.04)
    tulisDinding('COFFEE', 'kiri', 3.4, 51, 12, '#f8fafc')
    for (let i = 0; i < 4; i++) { garis(P(0.05, 3.3, 46 - i * 3), P(0.05, 1.9 + (i % 2) * 0.3, 46 - i * 3), '#cbd5c0'); garis(P(0.05, 1.6, 46 - i * 3), P(0.05, 1.0, 46 - i * 3), '#fde68a') }
    dindingKiri(5.0, 6.8, 22, 50, '#f2f4f6', 0.03)
    const langit = g.createLinearGradient(...P(0.04, 5.1, 49), ...P(0.04, 5.1, 23))
    langit.addColorStop(0, '#7cc3f0'); langit.addColorStop(1, '#d6eefb')
    dindingKiri(5.1, 6.7, 23.5, 48.5, langit, 0.04)
    dindingKiri(5.88, 5.92, 23.5, 48.5, '#f2f4f6', 0.05)
    dindingKiri(5.1, 6.7, 35.5, 36.5, '#f2f4f6', 0.05)
    dindingKiri(7.1, 7.8, 30, 40, '#3a2a1c', 0.03); dindingKiri(7.18, 7.72, 31.5, 38.5, '#e8955a', 0.04)
  },
  perabot(t) {
    return [
      { dalam: 3.3, gambar() {
        // Meja bar berbentuk L dengan etalase kue, kasir, dan mesin kopi.
        kotak(0.3, 0.6, 1.1, 4.2, 15, ['#c58a52', '#8a5a32', '#a06a3d'])
        kotak(0.25, 0.55, 1.2, 4.3, 1.2, ['#f3efe8', '#cfc8bb', '#e2dccf'], 15)
        for (let v = 1.0; v < 4.6; v += 0.6) garis(P(1.4, v, 2), P(1.4, v, 13), '#7a4c2c')
        kotak(0.95, 1.4, 0.4, 1.8, 7, ['rgba(220,240,255,.55)', 'rgba(180,210,230,.6)', 'rgba(200,225,240,.6)'], 16.2)
        const kue = ['#f59e0b', '#fde68a', '#f472b6', '#a16207', '#fbbf24', '#ef4444']
        for (let i = 0; i < 10; i++) titik(P(1.15 + (i % 2) * 0.1, 1.55 + i * 0.16, 18 + (i % 3) * 2), kue[i % kue.length], 3)
        kotak(0.45, 0.75, 0.4, 0.35, 5, ['#374151', '#111827', '#1f2937'], 16.2)
        titik(P(0.85, 0.9, 20), '#22c55e', 2)
        kotak(0.4, 3.5, 0.55, 0.7, 12, ['#d1d5db', '#6b7280', '#9ca3af'], 16.2)
        kotak(0.5, 3.6, 0.3, 0.2, 2, ['#111', '#000', '#111'], 28.2)
        for (let k = 0; k < 4; k++) {
          const fase = ((t / 1000) * 0.5 + k / 4) % 1
          g.globalAlpha = 0.5 * (1 - fase)
          const p = P(0.75, 4.1, 27 + fase * 20)
          titik([p[0] + Math.sin(fase * 6 + k) * 4, p[1]], '#e5e7eb', 3)
          g.globalAlpha = 1
        }
        for (let i = 0; i < 4; i++) silinder(0.65, 4.35 + i * 0.12, 0.06, 2, 16.2, ['#f8fafc', '#cbd5e1'])
      } },
      { dalam: 5.7, gambar() {
        // Kulkas minuman berpintu kaca.
        kotak(0.05, 5.2, 0.7, 1.0, 34, ['#e5e7eb', '#9ca3af', '#cbd5e1'])
        poli([P(0.75, 5.28, 3), P(0.75, 6.12, 3), P(0.75, 6.12, 31), P(0.75, 5.28, 31)], '#1e293b')
        const botol = ['#ef4444', '#22c55e', '#f59e0b', '#3b82f6', '#a855f7']
        for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) titik(P(0.76, 5.36 + k * 0.13, 6 + r * 6.5), botol[(r + k) % 5], 2)
      } },
      ...[1.3, 2.6, 3.9].map((v) => ({ dalam: 1.85 + v, gambar() { silinder(1.85, v, 0.05, 7, 0, ['#111', '#333']); silinder(1.85, v, 0.2, 1.5, 7, ['#374151', '#1f2937']) } })),
      { dalam: 6.5, gambar() {
        silinder(4.6, 2.0, 0.06, 11, 0, ['#111', '#333'])
        silinder(4.6, 2.0, 0.45, 1, 11, ['#f8fafc', '#cbd5e1'])
        silinder(4.5, 1.95, 0.08, 2, 12, ['#fde68a', '#d4b75a'])
      } },
      // Kursi berlengan kiri (menghadap kanan) dan kanan (menghadap kiri), meja kopi, sofa panjang.
      { dalam: 7.42, gambar() { kotak(2.0, 4.8, 0.25, 1.0, 18, ['#3c7077', '#24494e', '#2f5d62']) } },
      { dalam: 7.7, gambar() { kotak(2.0, 4.8, 0.8, 1.0, 8, ['#3c7077', '#24494e', '#2f5d62']); kotak(2.0, 4.75, 0.8, 0.12, 12, ['#3c7077', '#24494e', '#2f5d62']); kotak(2.0, 5.73, 0.8, 0.12, 12, ['#3c7077', '#24494e', '#2f5d62']) } },
      { dalam: 9.55, gambar() {
        kotak(3.0, 5.2, 1.8, 0.9, 6, ['#8a5a34', '#5e3b22', '#6e4529'])
        silinder(3.4, 5.5, 0.1, 2, 6, ['#f8fafc', '#cbd5e1']); silinder(4.3, 5.8, 0.1, 2, 6, ['#f8fafc', '#cbd5e1'])
        kotak(3.6, 5.4, 0.45, 0.3, 0.5, ['#3b82f6', '#1d4ed8', '#2563eb'], 6)
      } },
      { dalam: 11.1, gambar() { kotak(5.4, 4.8, 0.8, 1.0, 8, ['#3c7077', '#24494e', '#2f5d62']); kotak(5.4, 4.75, 0.8, 0.12, 12, ['#3c7077', '#24494e', '#2f5d62']); kotak(5.4, 5.73, 0.8, 0.12, 12, ['#3c7077', '#24494e', '#2f5d62']) } },
      { dalam: 11.37, gambar() { kotak(5.95, 4.8, 0.25, 1.0, 18, ['#3c7077', '#24494e', '#2f5d62']) } },
      { dalam: 10.9, gambar() { kotak(2.6, 6.6, 2.6, 0.8, 8, ['#3c7077', '#24494e', '#2f5d62']) } },
      { dalam: 11.25, gambar() { kotak(2.6, 7.2, 2.6, 0.25, 17, ['#3c7077', '#24494e', '#2f5d62']); kotak(2.5, 6.6, 0.12, 0.85, 12, ['#3c7077', '#24494e', '#2f5d62']); kotak(5.2, 6.6, 0.12, 0.85, 12, ['#3c7077', '#24494e', '#2f5d62']) } },
      ...geser([{ dalam: 5.6, gambar() { kucing(t) } }], 5.2, 1.35),
      { dalam: 7.1, gambar() { tanamanBesar(6.5, 0.6) } },
      { dalam: 8.0, gambar() { tanamanBesar(0.6, 7.4, 1.1) } },
    ]
  },
  halang: [[0.3, 0.6, 1.4, 4.8], [0, 5.2, 0.75, 6.2], [1.6, 1.05, 2.1, 1.55], [1.6, 2.35, 2.1, 2.85], [1.6, 3.65, 2.1, 4.15], [2.6, 6.6, 5.3, 7.45],
    [3.0, 5.2, 4.8, 6.1], [2.0, 4.8, 2.8, 5.8], [5.4, 4.8, 6.2, 5.8], [4.15, 1.55, 5.05, 2.45], [5.6, 6.2, 6.6, 7.2], [6.2, 0.3, 6.8, 0.9], [0.3, 7.1, 0.9, 7.7]],
  tempat: {
    'kasir': { dekat: [2.4, 0.95], arah: 'kiri', sikap: 'diri', santai: true, ucap: ['Satu latte ya!', 'Pakai gula aren, ya', 'Kuenya masih ada?'] },
    'bar-1': { dekat: [2.5, 1.3], di: [1.85, 1.3], z: 8.5, arah: 'kiri', sikap: 'duduk', santai: true, ucap: ['Kopinya mantap', 'Ngopi dulu biar melek'] },
    'bar-2': { dekat: [2.5, 3.9], di: [1.85, 3.9], z: 8.5, arah: 'kiri', sikap: 'duduk', santai: true, ucap: ['Croissant-nya enak banget'] },
    'meja-kafe': { dekat: [4.6, 2.85], arah: 'belakang', sikap: 'diri', santai: true, ucap: ['Cari ide sambil ngopi'] },
    'kursi-kiri': { dekat: [2.4, 6.2], di: [2.45, 5.3], z: 8, arah: 'kanan', sikap: 'duduk', santai: true, ucap: ['Empuk banget kursinya', 'Lima menit lagi kerja...'] },
    'kursi-kanan': { dekat: [5.0, 4.45], di: [5.75, 5.3], z: 8, arah: 'kiri', sikap: 'duduk', santai: true, ucap: ['Rehat sebentar ah'] },
    'sofa-1': { dekat: [3.3, 6.25], di: [3.3, 6.85], z: 8, arah: 'belakang', sikap: 'duduk', santai: true, dalam: 11.0, ucap: ['Sofanya enak buat rebahan'] },
    'sofa-2': { dekat: [4.5, 6.25], di: [4.5, 6.85], z: 8, arah: 'belakang', sikap: 'duduk', santai: true, dalam: 11.0, ucap: ['Habis ini lanjut lagi'] },
    'kucing': { dekat: [5.3, 6.0], arah: 'depan', sikap: 'diri', santai: true, ucap: ['Halo, Mochi!', 'Mochi, jangan tidur terus'] },
  },
}

// Kursi pekerja rekrutan (dari halaman Tim): 3 kubikel kosong di Ruang Kerja, lalu 1 meja di Server & Arsip.
// Dibagi urut waktu rekrut; rekrutan yang diistirahatkan tidak datang ke kantor.
const REKRUT_DI_KANTOR = (typeof DAFTAR_TIM === 'undefined' ? [] : DAFTAR_TIM).filter((p) => p.jenis === 'rekrutan' && p.status !== 'istirahat').map((p) => p.id).slice(0, 4)
const kursiGeser = (cx, oy) => ({ ...kursiMeja(cx), dekat: [cx, 2.95 + oy], di: [cx, 2.2 + oy] })

// ---------- Ruang Server & Arsip (kiri belakang): Dewi (render) dan Bayu (suara) ----------
const SERVER = {
  nama: 'Server & Arsip', x: 0, y: 1, w: 7, d: 7,
  dinding: { kanan: '#e9edf1', kiri: '#dde3e8', garis: '#7aa7d6' },
  lantai() { lantaiUbin(7, 7, '#d8dde2', '#cdd3d9', 'rgba(0,0,0,.06)') },
  hiasan() {
    dindingKanan(2.3, 4.6, 30, 52, '#9ca3af', 0.02); dindingKanan(2.38, 4.52, 31.5, 50.5, '#f8fafc', 0.03)
    const warna = ['#fde68a', '#fbcfe8', '#bbf7d0', '#bfdbfe']
    for (let i = 0; i < 10; i++) { const u = 2.5 + (i % 5) * 0.4, z = 34 + Math.floor(i / 5) * 8 + (i % 2); dindingKanan(u, u + 0.3, z, z + 5.5, warna[i % 4], 0.04) }
    dindingKanan(4.9, 6.8, 40, 41.5, '#8a5a34', 0.03)
    const buku = ['#ef4444', '#3b82f6', '#f59e0b', '#22a06b', '#a855f7', '#0ea5e9']
    for (let i = 0; i < 14; i++) dindingKanan(5.0 + i * 0.12, 5.1 + i * 0.12, 41.5, 47 + (i % 3), buku[i % 6], 0.04)
  },
  perabot(t, st) {
    const dewi = st.kerja.has('Dewi'), bayu = st.kerja.has('Bayu'), rk = REKRUT_DI_KANTOR[3], rkKerja = !!rk && st.kerja.has(rk)
    return [
      ...geser(mejaKerja(4.4, 1.8, 5.3, t, rkKerja, { belakang() { monitor(5.5, t, rkKerja, 0.8, 9) } }), 0, 3.4),
      ...[0.5, 1.3, 2.1].map((v, i) => ({ dalam: 0.4 + v + 0.35, gambar() {
        kotak(0.05, v, 0.75, 0.75, 52, ['#3b4252', '#232833', '#2e3440'])
        for (let r = 0; r < 9; r++) {
          poli([P(0.8, v + 0.08, 4 + r * 5.3), P(0.8, v + 0.67, 4 + r * 5.3), P(0.8, v + 0.67, 7.5 + r * 5.3), P(0.8, v + 0.08, 7.5 + r * 5.3)], '#1f2430')
          const nyala = (Math.floor(t / (300 + i * 70 + r * 40)) + r + i) % 3
          titik(P(0.81, v + 0.15, 6 + r * 5.3), nyala ? '#22c55e' : '#14532d', 2)
          titik(P(0.81, v + 0.25, 6 + r * 5.3), nyala === 1 ? '#f59e0b' : '#5b3a0a', 2)
        }
      } })),
      { dalam: 4.4, gambar() { rakBuku(3.2) } },
      { dalam: 6.4, gambar() {
        kotak(0.05, 5.5, 0.6, 1.2, 26, ['#a3acb6', '#6b7480', '#858f9b'])
        for (const z of [8, 16, 24]) garis(P(0.65, 5.55, z), P(0.65, 6.65, z), '#5a626d')
        for (const z of [5, 13, 21]) titik(P(0.66, 6.05, z), '#e5e7eb', 2)
      } },
      ...mejaKerja(2.4, 2.0, 3.4, t, dewi, {
        belakang() { monitor(3.0, t, dewi, 0.8, 1); monitor(3.8, t, dewi, 0.8, 4) },
        depan() { kotak(2.55, 1.2, 0.5, 0.35, 0.6, ['#1f2937', '#111827', '#18202e'], 14.6); titik(P(2.8, 1.4, 15.6), dewi ? '#5fd3ff' : '#334155', 2) },
      }),
      ...mejaKerja(4.7, 2.0, 5.7, t, bayu, {
        belakang() {
          monitor(5.9, t, bayu, 0.9, 2)
          kotak(4.9, 0.75, 0.06, 0.06, 18, BESI, 14)
          kotak(4.83, 0.7, 0.2, 0.2, 7, ['#4b5563', '#1f2937', '#374151'], 30)
          if (bayu) { const n = Math.abs(Math.sin(t / 110)) * 5; titik(P(5.1, 1.0, 32 + n), '#ef4444', 2) }
        },
        depan() { kotak(6.25, 1.05, 0.3, 0.25, 2, ['#111827', '#030712', '#0b1220'], 14) },
      }),
      { dalam: 8.8, gambar() {
        kotak(2.2, 5.8, 0.7, 0.7, 6, ['#d4a373', '#a47148', '#b98657'])
        kotak(2.3, 5.9, 0.5, 0.5, 5, ['#e0b083', '#a47148', '#b98657'], 6)
        kotak(2.25, 6.5, 0.6, 0.4, 5, ['#d4a373', '#a47148', '#b98657'])
      } },
      { dalam: 7.1, gambar() { tanaman(6.6, 0.5, 1) } },
    ]
  },
  halang: [...geserKotak(halangMeja(4.4, 1.8, 5.3), 0, 3.4), [0, 0.5, 0.8, 2.85], [0, 3.2, 0.5, 5.1], [0, 5.5, 0.65, 6.7], ...halangMeja(2.4, 2.0, 3.4), ...halangMeja(4.7, 2.0, 5.7), [2.15, 5.75, 2.95, 6.95], [6.3, 0.2, 6.9, 0.8]],
  tempat: {
    'meja-Dewi': kursiMeja(3.4),
    'meja-Bayu': kursiMeja(5.7),
    ...(REKRUT_DI_KANTOR[3] ? { ['meja-' + REKRUT_DI_KANTOR[3]]: kursiGeser(5.3, 3.4) } : {}),
    'server': { dekat: [1.35, 1.6], arah: 'kiri', sikap: 'diri', santai: true, ucap: ['Server render aman', 'Lampunya hijau semua'] },
    'rak-arsip': { dekat: [1.0, 4.2], arah: 'kiri', sikap: 'diri', santai: true, ucap: ['Cari referensi lama...', 'Arsip foto lengkap di sini'] },
  },
}

// ---------- Ruang Media (belakang): TV besar, sofa; meja Yoga (YouTube) dan Nadia (sosmed) ----------
const MEDIA = {
  nama: 'Ruang Media', x: 7, y: 0, w: 9, d: 6,
  dinding: { kanan: '#9cc3ea', kiri: '#86b0d9', garis: '#6f9fd0' },
  lantai() { lantaiKayu(9, 6, '#b98458', '#b07c50', 'rgba(70,40,15,.22)') },
  hiasan() {
    // Jendela di atas meja Yoga dan Nadia.
    dindingKanan(5.9, 8.8, 26, 54, '#f2f4f6', 0.02)
    const langit = g.createLinearGradient(...P(6, 0.03, 53), ...P(6, 0.03, 27))
    langit.addColorStop(0, '#7cc3f0'); langit.addColorStop(1, '#d6eefb')
    dindingKanan(6.0, 8.7, 27.5, 52.5, langit, 0.03)
    for (const u of [6.95, 7.85]) dindingKanan(u - 0.03, u + 0.03, 27.5, 52.5, '#f2f4f6', 0.04)
    dindingKanan(6.0, 8.7, 39.5, 40.5, '#f2f4f6', 0.04)
  },
  perabot(t, st) {
    const yoga = st.kerja.has('Yoga'), nadia = st.kerja.has('Nadia')
    return [
      { dalam: 0.3, gambar() {
        // TV dinding besar: siaran berita kantor dengan teks berjalan.
        const u0 = 0.9, u1 = 4.6, z0 = 22, z1 = 50
        dindingKanan(u0, u1, z0, z1, '#111827', 0.03)
        dindingKanan(u0 + 0.08, u1 - 0.08, z0 + 2, z1 - 2, '#1e3a5f', 0.04)
        dindingKanan(u0 + 0.2, u0 + 1.6, z0 + 7, z1 - 4, '#e0a878', 0.05)
        dindingKanan(u0 + 0.2, u0 + 1.6, z1 - 9, z1 - 4, '#2b1d14', 0.06)
        dindingKanan(u0 + 0.5, u0 + 0.62, z1 - 13, z1 - 11, '#111', 0.06); dindingKanan(u0 + 1.1, u0 + 1.22, z1 - 13, z1 - 11, '#111', 0.06)
        dindingKanan(u0 + 0.2, u0 + 1.6, z0 + 4, z0 + 9, '#3b82f6', 0.05)
        for (let i = 0; i < 4; i++) dindingKanan(u0 + 1.9, u0 + 1.9 + 1.2 - (i % 2) * 0.4, z1 - 8 - i * 4, z1 - 6.5 - i * 4, '#e5e7eb', 0.05)
        dindingKanan(u0 + 0.08, u1 - 0.08, z0 + 2, z0 + 5, '#b91c1c', 0.05)
        const geserTeks = (t / 1800) % 1
        for (let i = 0; i < 4; i++) { const a = u0 + 0.2 + ((i * 0.9 + geserTeks * 3.6) % 3.4); dindingKanan(a, Math.min(u1 - 0.1, a + 0.6), z0 + 3, z0 + 4, '#fef2f2', 0.06) }
      } },
      ...[[0.45, 0.35], [4.75, 0.35]].map(([a, b]) => ({ dalam: a + b + 0.5, gambar() { kotak(a, b, 0.35, 0.3, 30, ['#27272a', '#09090b', '#18181b']); silinder(a + 0.17, b + 0.3, 0.09, 0.4, 20, ['#52525b', '#27272a']); silinder(a + 0.17, b + 0.3, 0.06, 0.4, 10, ['#52525b', '#27272a']) } })),
      { dalam: 3.3, gambar() {
        kotak(1.4, 0.3, 2.6, 0.6, 8, PUTIH)
        kotak(1.6, 0.45, 0.6, 0.3, 2, ['#111827', '#030712', '#0b1220'], 8)
        kotak(2.6, 0.4, 0.5, 0.4, 3, ['#e5e7eb', '#9ca3af', '#cbd5e1'], 8)
        titik(P(2.7, 0.8, 10), '#22c55e', 2)
      } },
      { dalam: 4.1, gambar() { kotak(1.4, 2.2, 2.0, 0.8, 6, PUTIH); kotak(1.7, 2.4, 0.4, 0.25, 0.5, ['#111', '#000', '#111'], 6); kotak(2.6, 2.4, 0.5, 0.35, 0.5, ['#f8fafc', '#cbd5e1', '#e2e8f0'], 6) } },
      { dalam: 6.5, gambar() { kotak(1.0, 3.6, 3.0, 0.8, 8, ['#6b7280', '#4b5563', '#585f6b']) } },
      { dalam: 6.85, gambar() { kotak(1.0, 4.2, 3.0, 0.25, 17, ['#6b7280', '#4b5563', '#585f6b']); kotak(0.9, 3.6, 0.12, 0.85, 12, ['#6b7280', '#4b5563', '#585f6b']); kotak(4.0, 3.6, 0.12, 0.85, 12, ['#6b7280', '#4b5563', '#585f6b']) } },
      { dalam: 3.4, gambar() { lampuBerdiri(0.35, 3.0, t) } },
      { dalam: 8.9, gambar() { lampuBerdiri(8.6, 0.35, t) } },
      ...mejaKerja(5.9, 1.4, 6.6, t, yoga, {
        belakang() { monitor(6.5, t, yoga, 0.9, 0) },
        depan() { kotak(7.0, 1.0, 0.22, 0.22, 1, ['#ef4444', '#991b1b', '#b91c1c'], 14); poli([P(7.06, 1.06, 15.1), P(7.06, 1.16, 15.1), P(7.16, 1.11, 15.1)], '#ffffff') },
      }),
      ...mejaKerja(7.5, 1.4, 8.2, t, nadia, {
        belakang() {
          monitor(8.0, t, nadia, 0.8, 3)
          kotak(8.75, 0.8, 0.05, 0.05, 16, BESI, 14)
          const [cx, cy] = P(8.77, 0.82, 34)
          g.strokeStyle = nadia ? '#fff7d6' : '#cbd5e1'; g.lineWidth = 3 * S
          g.beginPath(); g.ellipse(cx, cy, 9 * S, 10 * S, 0, 0, Math.PI * 2); g.stroke()
        },
        depan() { kotak(7.6, 1.0, 0.15, 0.25, 0.6, ['#0ea5e9', '#0369a1', '#0284c7'], 14) },
      }),
    ]
  },
  halang: [[0.4, 0.3, 0.85, 0.7], [4.7, 0.3, 5.15, 0.7], [1.4, 0.3, 4.0, 0.9], [1.4, 2.2, 3.4, 3.0], [0.9, 3.6, 4.1, 4.45], [0.15, 2.8, 0.55, 3.2], [8.4, 0.15, 8.8, 0.55], ...halangMeja(5.9, 1.4, 6.6), ...halangMeja(7.5, 1.4, 8.2)],
  tempat: {
    'meja-Yoga': kursiMeja(6.6),
    'meja-Nadia': kursiMeja(8.2),
    'sofa-tv-1': { dekat: [1.8, 3.3], di: [1.8, 3.85], z: 8, arah: 'belakang', sikap: 'duduk', santai: true, dalam: 6.6, ucap: ['Beritanya seru', 'Nonton video kompetitor dulu'] },
    'sofa-tv-2': { dekat: [3.1, 3.3], di: [3.1, 3.85], z: 8, arah: 'belakang', sikap: 'duduk', santai: true, dalam: 6.6, ucap: ['Thumbnail itu bagus juga'] },
    'presentasi': { dekat: [4.6, 1.5], arah: 'depan', sikap: 'diri', santai: true, ucap: ['Ini performa video minggu ini', 'Retensi naik lho!'] },
  },
}

// ---------- Ruang Kerja (tengah): kubikel Raka, Sekar, Laras ----------
function bilik(x0, cx, oy, t, kerja, isi) {
  const lebar = 1.8
  return [
    ...geser(mejaKerja(x0, lebar, cx, t, kerja, isi), 0, oy),
    { dalam: x0 + lebar / 2 + 0.5 + oy, gambar() { kotak(x0 - 0.1, 0.45 + oy, lebar + 0.2, 0.1, 22, TOSKA) } },
    { dalam: x0 - 0.05 + 1.65 + oy, gambar() { kotak(x0 - 0.12, 0.55 + oy, 0.1, 2.3, 22, TOSKA); kotak(x0 + 0.05, 0.65 + oy, 0.3, 0.6, 9, ['#8a5a34', '#5e3b22', '#6e4529'], 14) } },
  ]
}
const halangBilik = (x0, cx, oy) => [...geserKotak(halangMeja(x0, 1.8, cx), 0, oy), [x0 - 0.15, 0.4 + oy, x0 + 1.9, 0.6 + oy], [x0 - 0.15, 0.5 + oy, x0, 2.9 + oy]]
const KUBIKEL = [
  { x0: 0.6, cx: 1.5, oy: 0.3, siapa: 'Raka' }, { x0: 3.0, cx: 3.9, oy: 0.3, siapa: 'Sekar' }, { x0: 5.4, cx: 6.3, oy: 0.3 },
  { x0: 0.6, cx: 1.5, oy: 3.9, siapa: 'Laras' }, { x0: 3.0, cx: 3.9, oy: 3.9 }, { x0: 5.4, cx: 6.3, oy: 3.9 },
]
KUBIKEL.filter((b) => !b.siapa).forEach((b, i) => { b.siapa = REKRUT_DI_KANTOR[i] })
const KANTOR = {
  nama: 'Ruang Kerja', x: 7, y: 6, w: 9, d: 8,
  lantai() {
    for (let i = 0; i < 9; i++) for (let j = 0; j < 8; j++) poli([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], (i + j) % 2 ? '#8f98a6' : '#949daa')
    for (let i = 0; i < 9 * 4; i++) for (let j = 0; j < 8 * 4; j++) if ((i + j) % 2 === 0) titik(P(i / 4 + 0.12, j / 4 + 0.12), '#848d9b')
  },
  perabot(t, st) {
    const hasil = []
    for (const b of KUBIKEL) hasil.push(...bilik(b.x0, b.cx, b.oy, t, b.siapa ? st.kerja.has(b.siapa) : false, {
      belakang() { monitor(b.cx + 0.2, t, b.siapa ? st.kerja.has(b.siapa) : false, 0.8, b.x0 * 3) },
      depan() { if (b.siapa === 'Sekar') kotak(b.cx + 0.6, 1.0, 0.3, 0.4, 1.5, ['#f4f1e8', '#cfcac0', '#e2ddd2'], 14); if (b.siapa === 'Laras') for (let i = 0; i < 3; i++) kotak(b.cx + 0.45 + i * 0.1, 0.95 + i * 0.05, 0.35, 0.28, 0.4, ['#f8fafc', '#cbd5e1', '#e2e8f0'], 14 + i * 0.4) },
    }))
    hasil.push(
      { dalam: 9.1, gambar() {
        // Dispenser air galon.
        kotak(8.2, 0.4, 0.45, 0.45, 18, PUTIH)
        silinder(8.42, 0.62, 0.2, 10, 18, ['#bfe3ff', '#7cc0f5'])
        titik(P(8.65, 0.7, 12), '#3b82f6', 2); titik(P(8.65, 0.55, 12), '#ef4444', 2)
      } },
      { dalam: 10.85, gambar() {
        // Mesin fotokopi.
        kotak(8.0, 2.0, 0.9, 0.7, 14, ['#e5e7eb', '#9ca3af', '#c4c9cf'])
        kotak(8.1, 2.1, 0.7, 0.5, 1.5, ['#374151', '#1f2937', '#2b3441'], 14)
        kotak(8.05, 2.05, 0.4, 0.3, 0.6, ['#ffffff', '#e5e7eb', '#f3f4f6'], 14)
        titik(P(8.9, 2.3, 10), Math.floor(t / 500) % 2 ? '#22c55e' : '#14532d', 2)
      } },
      ...[3.7, 4.8].map((v) => ({ dalam: 8.6 + v + 0.5, gambar() { kotak(8.3, v, 0.6, 1.0, 24, ABU); for (const z of [8, 16]) garis(P(8.9, v + 0.05, z), P(8.9, v + 0.95, z), '#5a626d'); for (const z of [5, 13, 21]) titik(P(8.91, v + 0.5, z), '#e5e7eb', 2) } })),
      { dalam: 7.7, gambar() {
        // Papan gabus merah dengan catatan tempel.
        for (const a of [7.25, 8.05]) kotak(a, 0.3, 0.06, 0.06, 8, BESI)
        kotak(7.15, 0.27, 1.05, 0.08, 20, ['#b91c1c', '#7f1d1d', '#991b1b'], 8)
        const warna = ['#fde68a', '#fbcfe8', '#bbf7d0', '#bfdbfe', '#ffffff']
        for (let i = 0; i < 7; i++) poli([P(7.25 + (i % 4) * 0.23, 0.36, 12 + Math.floor(i / 4) * 7), P(7.43 + (i % 4) * 0.23, 0.36, 12 + Math.floor(i / 4) * 7), P(7.43 + (i % 4) * 0.23, 0.36, 17 + Math.floor(i / 4) * 7), P(7.25 + (i % 4) * 0.23, 0.36, 17 + Math.floor(i / 4) * 7)], warna[i % 5])
      } },
      { dalam: 8.0, gambar() { tanamanBesar(0.45, 7.5, 1.1) } },
      { dalam: 16.1, gambar() { tanamanBesar(8.5, 7.55, 1.1) } },
    )
    return hasil
  },
  halang: [...KUBIKEL.flatMap((b) => halangBilik(b.x0, b.cx, b.oy)), [8.15, 0.35, 8.7, 0.9], [7.95, 1.95, 8.95, 2.75], [8.25, 3.65, 8.95, 5.85], [7.1, 0.2, 8.25, 0.45], [0.15, 7.2, 0.75, 7.8], [8.2, 7.25, 8.8, 7.85]],
  tempat: {
    'meja-Raka': { ...kursiMeja(1.5), dekat: [1.5, 3.25], di: [1.5, 2.5] },
    'meja-Sekar': { ...kursiMeja(3.9), dekat: [3.9, 3.25], di: [3.9, 2.5] },
    'meja-Laras': { ...kursiMeja(1.5), dekat: [1.5, 6.85], di: [1.5, 6.1] },
    ...Object.fromEntries(KUBIKEL.filter((b) => b.siapa?.startsWith('rekrut')).map((b) => ['meja-' + b.siapa, kursiGeser(b.cx, b.oy)])),
    'galon': { dekat: [8.4, 1.4], arah: 'belakang', sikap: 'diri', santai: true, ucap: ['Minum dulu biar fokus', 'Galonnya hampir habis'] },
    'fotokopi': { dekat: [7.5, 2.35], arah: 'kanan', sikap: 'diri', santai: true, ucap: ['Print naskah dulu', 'Kertasnya habis lagi?'] },
    'papan': { dekat: [7.6, 1.1], arah: 'belakang', sikap: 'diri', santai: true, ucap: ['Jadwal upload minggu ini padat', 'Siapa yang tempel catatan ini?'] },
  },
}

// ---------- Ruang Bos (kanan): peta, TV, meja Bos menghadap depan, meja Tari (QC) ----------
const RUANG_BOS = {
  nama: 'Ruang Bos', x: 16, y: 3, w: 7, d: 7,
  dinding: { kanan: '#f1f4ef', kiri: '#e4e9e2', bawah: '#a7d3a1' },
  lantai() { lantaiUbin(7, 7, '#e6ebe2', '#dce2d7', 'rgba(0,0,0,.05)') },
  hiasan() {
    // Peta kepulauan dengan pin merah lokasi topik video.
    dindingKanan(0.5, 3.4, 22, 56, '#6b4a2b', 0.02)
    dindingKanan(0.6, 3.3, 23.5, 54.5, '#5fb0e0', 0.03)
    const pulau = [[0.8, 1.6, 42, 50], [1.2, 2.3, 36, 42], [2.2, 3.1, 44, 52], [1.7, 2.6, 28, 33], [0.75, 1.3, 26, 32]]
    for (const [a, b, c, d] of pulau) { dindingKanan(a, b, c, d, '#7cc06a', 0.04); dindingKanan(a + 0.08, b - 0.12, c + 1.5, d - 2, '#5fa64e', 0.05) }
    for (const [u, z] of [[1.2, 47], [1.8, 39], [2.6, 48], [2.1, 30]]) { titik(P(u, 0.06, z), '#dc2626', 3) }
    tulisDinding('PETA TOPIK', 'kanan', 0.75, 53, 7, '#ffffff')
    // TV dinding: grafik penonton.
    dindingKanan(4.4, 6.6, 30, 48, '#111827', 0.02)
    dindingKanan(4.48, 6.52, 31.5, 46.5, '#0b1a33', 0.03)
  },
  perabot(t, st) {
    const tari = st.kerja.has('Tari')
    return [
      { dalam: 0.2, gambar() { for (let i = 0; i < 8; i++) { const h = 3 + (Math.sin(t / 900 + i * 0.9) + 1) * 3 + i * 0.9; dindingKanan(4.6 + i * 0.23, 4.76 + i * 0.23, 33, 33 + h, i === 7 ? '#ef4444' : '#38bdf8', 0.04) } } },
      { dalam: 4.4, gambar() {
        kotak(3.6, 0.1, 0.7, 0.6, 32, ABU)
        for (const z of [8, 16, 24]) garis(P(3.6, 0.7, z), P(4.3, 0.7, z), '#5a626d')
        for (const z of [5, 13, 21, 29]) titik(P(3.95, 0.71, z), '#e5e7eb', 2)
        tanaman(3.95, 0.4, 0.7)
      } },
      ...mejaKerja(4.4, 2.2, 5.5, t, tari, {
        belakang() { monitor(5.4, t, tari, 0.9, 2) },
        depan() { kotak(6.05, 1.0, 0.3, 0.4, 0.6, ['#f8fafc', '#cbd5e1', '#e2e8f0'], 14); kotak(4.55, 0.95, 0.15, 0.15, 3, ['#ef4444', '#991b1b', '#b91c1c'], 14) },
      }),
      // Meja Bos menghadap ke depan: kursi tinggi di belakangnya.
      { dalam: 6.0, gambar() { kotak(2.15, 3.15, 0.7, 0.15, 28, ['#1f2937', '#111827', '#18202e']); kotak(2.15, 3.3, 0.7, 0.6, 9, ['#273244', '#111827', '#18202e']) } },
      { dalam: 7.3, gambar() {
        kotak(1.2, 4.2, 2.6, 1.0, 15, ['#4a2c1c', '#2e1a10', '#3b2316'])
        kotak(1.2, 4.2, 2.6, 1.0, 1, ['#6b4029', '#2e1a10', '#3b2316'], 15)
        // Laptop di samping supaya wajah Bos tetap kelihatan.
        kotak(3.2, 4.45, 0.45, 0.35, 0.6, ['#9ca3af', '#4b5563', '#6b7280'], 16)
        kotak(3.6, 4.45, 0.05, 0.35, 5, ['#1f2937', '#0b1220', '#38bdf8'], 16.6)
        kotak(2.2, 4.95, 0.6, 0.15, 3, ['#d4a017', '#8a6a1a', '#b8860b'], 16)
        silinder(1.5, 4.5, 0.1, 5, 16, ['#fcd34d', '#d4a017']); silinder(1.5, 4.5, 0.16, 3, 21, ['#fde68a', '#eab308'])
        if (st.nunggu) titik(P(3.6, 4.9, 16.5), Math.floor(t / 500) % 2 ? '#f59e0b' : '#7c4a03', 3)
      } },
      { dalam: 10.5, gambar() {
        // Printer besar.
        kotak(6.0, 3.6, 0.9, 0.8, 12, ['#e5e7eb', '#9ca3af', '#c4c9cf'])
        kotak(6.1, 3.7, 0.5, 0.4, 0.6, ['#ffffff', '#e5e7eb', '#f3f4f6'], 12)
      } },
      { dalam: 3.45, gambar() { tanamanBesar(0.45, 3.0, 1.1) } },
      { dalam: 13.0, gambar() { tanamanBesar(6.5, 6.5, 1.0) } },
    ]
  },
  halang: [[3.55, 0.05, 4.35, 0.75], ...halangMeja(4.4, 2.2, 5.5), [1.2, 4.2, 3.8, 5.2], [5.95, 3.55, 6.95, 4.45], [0.15, 2.7, 0.75, 3.3], [6.2, 6.2, 6.8, 6.8]],
  tempat: {
    'meja-Tari': kursiMeja(5.5),
    'meja-Bos': { dekat: [2.5, 3.7], di: [2.5, 3.7], z: 9, arah: 'depan', sikap: 'duduk' },
  },
}
// Titik menghadap Bos (di depan mejanya) dan posisi Bos, dalam koordinat gedung.
const DEPAN_BOS = [16 + 2.5, 3 + 5.9], POSISI_BOS = [16 + 2.5, 3 + 3.7]

// ---------- Taman depan ----------
const TAMAN = {
  nama: 'Taman', x: 16, y: 10, w: 6, d: 5, luar: true,
  lantai() {
    for (let i = 0; i < 12; i++) for (let j = 0; j < 10; j++) poli([P(i / 2, j / 2), P(i / 2 + 0.5, j / 2), P(i / 2 + 0.5, j / 2 + 0.5), P(i / 2, j / 2 + 0.5)], (i * 7 + j * 3) % 5 ? '#6fbf4a' : '#66b544')
    for (let i = 0; i < 400; i++) titik(P(acak() * 6, acak() * 5), acak() < 0.6 ? '#5aa83c' : '#86d35f')
    // Jalan bata dari depan ke pintu kantor.
    for (let j = 0; j < 10; j++) for (let i = 0; i < 2; i++) poli([P(2.5 + i * 0.5 + (j % 2) * 0.25, j / 2), P(2.95 + i * 0.5 + (j % 2) * 0.25, j / 2), P(2.95 + i * 0.5 + (j % 2) * 0.25, j / 2 + 0.45), P(2.5 + i * 0.5 + (j % 2) * 0.25, j / 2 + 0.45)], (i + j) % 2 ? '#b07a62' : '#a26c55')
    for (const [a, b, w] of [[0.6, 3.4, '#f472b6'], [1.2, 4.2, '#facc15'], [4.6, 1.4, '#f472b6'], [5.2, 3.6, '#facc15'], [4.2, 4.4, '#a78bfa'], [1.6, 0.6, '#f87171']]) for (let k = 0; k < 5; k++) titik(P(a + (k % 3) * 0.12, b + Math.floor(k / 2) * 0.1, 1), w, 2)
  },
  perabot() {
    return [
      { dalam: 2.6, gambar() { kotak(0.6, 1.0, 0.5, 1.4, 7, ['#b7794a', '#7c4f2e', '#8f5c35']); kotak(0.6, 1.0, 0.12, 1.4, 15, ['#b7794a', '#7c4f2e', '#8f5c35']) } },
      { dalam: 6.4, gambar() { silinder(4.9, 1.5, 0.12, 22, 0, ['#7c4a2a', '#6b3f22']); daun(4.9, 1.5, 22, 1.4) } },
      { dalam: 5.6, gambar() { silinder(0.9, 4.4, 0.12, 20, 0, ['#7c4a2a', '#6b3f22']); daun(0.9, 4.4, 20, 1.3, ['#3f8f3a', '#4fae4a', '#6bc75e']) } },
    ]
  },
  halang: [[0.55, 0.95, 1.15, 2.45], [4.7, 1.3, 5.1, 1.7], [0.7, 4.2, 1.1, 4.6]],
  tempat: {
    'bangku-taman': { dekat: [1.6, 1.7], di: [0.85, 1.7], z: 7, arah: 'kanan', sikap: 'duduk', santai: true, ucap: ['Udara segar dulu', 'Cari ide sambil lihat bunga'] },
    'jalan-taman': { dekat: [3.1, 3.9], arah: 'depan', sikap: 'diri', santai: true, ucap: ['Jalan sebentar biar nggak pegal', 'Cuacanya cerah banget'] },
  },
}

const RUANGAN = [SERVER, MEDIA, KAFE, KANTOR, RUANG_BOS, TAMAN]

// ---------- Sekat (dinding dalam setengah tinggi) dan pintunya, koordinat gedung ----------
const TINGGI_SEKAT = 22
const SEKAT = [
  { x: 7, y0: 1, y1: 8, pintu: [[4.5, 5.5], [6.6, 7.6]] },
  { y: 8, x0: 0, x1: 7, pintu: [[4.6, 5.6]] },
  { x: 7, y0: 8, y1: 14, pintu: [[10.0, 11.5]] },
  { y: 6, x0: 7, x1: 16, pintu: [[12.0, 12.8]] },
  { x: 16, y0: 3, y1: 10, pintu: [[4.0, 5.0], [8.8, 9.8]] },
  { x: 16, y0: 10, y1: 14, pintu: [[11.0, 12.0]] },
  { y: 10, x0: 16, x1: 23, pintu: [[18.5, 19.5]] },
]
function bagianSekat() {
  const WARNA = ['#f4f1ea', '#d6cfc2', '#c4bcae']
  const hasil = []
  for (const s of SEKAT) {
    const tegak = s.x !== undefined
    const a0 = tegak ? s.y0 : s.x0, a1 = tegak ? s.y1 : s.x1
    for (let a = a0; a < a1 - 0.01; a += 0.5) {
      const b = Math.min(a1, a + 0.5), tengah = (a + b) / 2
      if (s.pintu.some(([p, q]) => tengah > p && tengah < q)) continue
      const gx = tegak ? s.x - 0.06 : a, gy = tegak ? a : s.y - 0.06
      const w = tegak ? 0.12 : b - a, d = tegak ? b - a : 0.12
      hasil.push({ dalam: gx + gy + (w + d) / 2 + 0.05, gambar() { kotak(gx, gy, w, d, TINGGI_SEKAT, WARNA); kotak(gx, gy, w, d, 2, ['#7aa7d6', '#5b86b3', '#6b96c3'], 12) } })
    }
    // Kusen dan daun pintu biru yang terbuka.
    for (const [p, q] of s.pintu) {
      for (const v of [p, q]) {
        const gx = tegak ? s.x - 0.08 : v - 0.04, gy = tegak ? v - 0.04 : s.y - 0.08
        hasil.push({ dalam: gx + gy + 0.1, gambar() { kotak(gx, gy, 0.16, 0.16, TINGGI_SEKAT + 6, ['#ffffff', '#cbd5e1', '#e2e8f0']) } })
      }
      const gx = tegak ? s.x + 0.02 : p + 0.06, gy = tegak ? p + 0.06 : s.y + 0.02
      hasil.push({ dalam: gx + gy + 0.3, gambar() { kotak(gx, gy, tegak ? 0.6 : 0.08, tegak ? 0.08 : 0.6, TINGGI_SEKAT + 4, ['#7fb3e6', '#3d7cc0', '#5a95d3']) } })
    }
  }
  return hasil
}

// ---------- Dinding luar otomatis: sisi belakang/kiri ruangan yang tidak berbatasan dengan ruangan lain ----------
const ruangDalam = () => RUANGAN.filter((r) => !r.luar)
function tepiLuar(r, sisi) {
  // Kembalikan potongan [a, b] di sepanjang sisi yang menghadap ke luar gedung.
  const hasil = []
  const panjang = sisi === 'kanan' ? r.w : r.d
  for (let a = 0; a < panjang - 0.01; a += 0.5) {
    const m = a + 0.25
    const ada = ruangDalam().some((q) => q !== r && (sisi === 'kanan'
      ? q.y + q.d === r.y && r.x + m > q.x && r.x + m < q.x + q.w
      : q.x + q.w === r.x && r.y + m > q.y && r.y + m < q.y + q.d))
    if (!ada) { const akhir = hasil.at(-1); if (akhir && akhir[1] === a) akhir[1] = a + 0.5; else hasil.push([a, a + 0.5]) }
  }
  return hasil
}
function dindingBata(v0, v1) {
  dindingKiri(v0, v1, 0, TINGGI_DINDING, '#d9c3a5')
  for (let z = 0, baris = 0; z < TINGGI_DINDING; z += 4, baris++) for (let v = v0 + (baris % 2) * 0.25; v < v1; v += 0.5) {
    dindingKiri(Math.max(v0, v), Math.min(v1, v + 0.45), z + 0.6, z + 3.6, (Math.floor(v * 7) + baris) % 3 ? '#b5653f' : '#a35a37', 0.01)
  }
}
function dindingLuarRuang(r) {
  const D = r.dinding ?? {}
  ROX = r.x; ROY = r.y
  for (const [a, b] of tepiLuar(r, 'kanan')) {
    dindingKanan(a, b, 0, TINGGI_DINDING, D.kanan ?? '#e9dfcc')
    if (D.bawah) dindingKanan(a, b, 0, 18, D.bawah, 0.01)
    if (D.garis) dindingKanan(a, b, 18, 21, D.garis, 0.01)
    dindingKanan(a, b, 0, 2, '#6b7280', 0.01)
    poli([P(a, -0.25, TINGGI_DINDING), P(b, -0.25, TINGGI_DINDING), P(b, 0, TINGGI_DINDING), P(a, 0, TINGGI_DINDING)], '#f8fafc')
    poli([P(b, -0.25, TINGGI_DINDING), P(b, 0, TINGGI_DINDING), P(b, 0, 0), P(b, -0.25, 0)], '#cbd5e1')
  }
  for (const [a, b] of tepiLuar(r, 'kiri')) {
    if (D.kiri === 'bata') dindingBata(a, b)
    else {
      dindingKiri(a, b, 0, TINGGI_DINDING, D.kiri ?? '#d6c9b0')
      if (D.bawah) dindingKiri(a, b, 0, 18, campur(D.bawah, '#000000', 0.08), 0.01)
      if (D.garis) dindingKiri(a, b, 18, 21, D.garis, 0.01)
    }
    dindingKiri(a, b, 0, 2, '#4b5563', 0.01)
    poli([P(-0.25, a, TINGGI_DINDING), P(-0.25, b, TINGGI_DINDING), P(0, b, TINGGI_DINDING), P(0, a, TINGGI_DINDING)], '#eef2f6')
    poli([P(-0.25, b, TINGGI_DINDING), P(0, b, TINGGI_DINDING), P(0, b, 0), P(-0.25, b, 0)], '#cbd5e1')
  }
  ROX = ROY = 0
}
// Tebal lantai gedung di sisi depan, supaya gedung tampak seperti diorama.
function alasGedung() {
  for (const r of RUANGAN) {
    const tanah = r.luar ? ['#7a5230', '#8b5e38'] : ['#4a3f35', '#5e5145']
    for (let a = 0; a < r.w - 0.01; a += 0.5) {
      const m = r.x + a + 0.25
      if (!RUANGAN.some((q) => q !== r && q.y === r.y + r.d && m > q.x && m < q.x + q.w)) poli([P(r.x + a, r.y + r.d), P(r.x + a + 0.5, r.y + r.d), P(r.x + a + 0.5, r.y + r.d, -10), P(r.x + a, r.y + r.d, -10)], tanah[0])
    }
    for (let a = 0; a < r.d - 0.01; a += 0.5) {
      const m = r.y + a + 0.25
      if (!RUANGAN.some((q) => q !== r && q.x === r.x + r.w && m > q.y && m < q.y + q.d)) poli([P(r.x + r.w, r.y + a), P(r.x + r.w, r.y + a + 0.5), P(r.x + r.w, r.y + a + 0.5, -10), P(r.x + r.w, r.y + a, -10)], tanah[1])
    }
  }
}
function gambarLatarGedung() {
  g.clearRect(0, 0, W, H)
  alasGedung()
  for (const r of RUANGAN) { ROX = r.x; ROY = r.y; r.lantai(); ROX = ROY = 0 }
  for (const r of ruangDalam()) { dindingLuarRuang(r); if (r.hiasan) { ROX = r.x; ROY = r.y; r.hiasan(); ROX = ROY = 0 } }
  latar.getContext('2d').drawImage(kecil, 0, 0)
}
