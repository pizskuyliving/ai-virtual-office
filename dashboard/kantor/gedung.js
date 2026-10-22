// Gedung kantor: enam ruangan dalam satu denah isometrik (dinding depan dipotong supaya isinya kelihatan).
// Tiap ruangan menggambar dengan koordinat lokal (petak dari sudut belakangnya). Ruangan menyediakan:
//   lantai()          lantai + hiasan dinding luar (digambar sekali ke latar)
//   perabot(t, st)    benda yang diurutkan kedalamannya bersama karakter: [{ dalam, gambar }]
//   halang            kotak [x0, y0, x1, y1] yang tidak bisa dilewati
//   tempat            kursi / titik berdiri: { dekat: titik datang, di, z, arah, sikap, santai, ucap }
// Lebar x kedalaman gedung ada di mesin.js (GX x GY).

const TINGGI_DINDING = 64 // dinding luar (belakang dan kiri)
const TINGGI_SEKAT = 16 // dinding dalam antar ruangan, rendah supaya isi ruangan di belakangnya tetap kelihatan
const KURSI = ['#454c68', '#2c3148', '#383e59']
const SOFA = ['#a3a4a6', '#7d7e81', '#909194']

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
function jendelaSiang(j0, j1, z0, z1) {
  dindingKanan(j0, j1, z0, z1, '#f2f4f6')
  const langit = g.createLinearGradient(...P(j0, 0, z1), ...P(j0, 0, z0))
  langit.addColorStop(0, '#7cc3f0'); langit.addColorStop(1, '#cfe9f7')
  dindingKanan(j0 + 0.08, j1 - 0.08, z0 + 2, z1 - 2, langit)
  // Gedung-gedung kota di kejauhan dan awan.
  for (let u = j0 + 0.1; u < j1 - 0.12; ) {
    const lebar = 0.18 + acak() * 0.28, tinggi = 5 + acak() * 13, akhir = Math.min(j1 - 0.08, u + lebar)
    dindingKanan(u, akhir, z0 + 2, z0 + 2 + tinggi, acak() < 0.5 ? '#9fb4c8' : '#8aa2b8')
    u = akhir + 0.03
  }
  dindingKanan(j0 + 0.3, j0 + 0.9, z1 - 9, z1 - 7, 'rgba(255,255,255,.9)')
  dindingKanan(j0 + 0.45, j0 + 0.75, z1 - 7, z1 - 5.5, 'rgba(255,255,255,.9)')
  for (const u of [j0, (j0 + j1) / 2, j1]) dindingKanan(u - 0.04, u + 0.04, z0, z1, '#f2f4f6')
  poli([P(j0 - 0.1, 0, z0), P(j1 + 0.1, 0, z0), P(j1 + 0.1, 0.25, z0), P(j0 - 0.1, 0.25, z0)], '#f2f4f6')
}
function lantaiKayu(w, d, a = '#8c5c3d', b = '#86573a', garisWarna = 'rgba(40,20,10,.25)') {
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) poli([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], (i * 3 + j) % 4 === 0 ? b : a)
  for (let j = 0.5; j < d; j += 0.5) garis(P(0, j), P(w, j), garisWarna)
  for (let i = 0; i < w; i++) for (let j = 0; j < d * 2; j++) if ((i + j) % 3 === 0) garis(P(i + 0.5 + (j % 2) * 0.3, j / 2), P(i + 0.5 + (j % 2) * 0.3, j / 2 + 0.5), garisWarna)
}
function lantaiUbin(w, d, a, b, garisWarna) {
  for (let i = 0; i < w * 2; i++) for (let j = 0; j < d * 2; j++) poli([P(i / 2, j / 2), P(i / 2 + 0.5, j / 2), P(i / 2 + 0.5, j / 2 + 0.5), P(i / 2, j / 2 + 0.5)], (i + j) % 2 ? a : b)
  if (garisWarna) { for (let i = 0; i <= w * 2; i++) garis(P(i / 2, 0), P(i / 2, d), garisWarna); for (let j = 0; j <= d * 2; j++) garis(P(0, j / 2), P(w, j / 2), garisWarna) }
}
function dindingLuar(w, d, kiri, kanan, warna = ['#e9dfcc', '#d6c9b0']) {
  if (kanan) {
    dindingKanan(0, w, 0, TINGGI_DINDING, warna[0])
    dindingKanan(0, w, 0, 3, '#8d7a5a')
    poli([P(-0.25, -0.25, TINGGI_DINDING), P(w, -0.25, TINGGI_DINDING), P(w, 0, TINGGI_DINDING), P(0, 0, TINGGI_DINDING)], '#5d4d38')
  }
  if (kiri) {
    dindingKiri(0, d, 0, TINGGI_DINDING, warna[1])
    dindingKiri(0, d, 0, 3, '#7a6a4e')
    poli([P(-0.25, -0.25, TINGGI_DINDING), P(-0.25, d, TINGGI_DINDING), P(0, d, TINGGI_DINDING), P(0, 0, TINGGI_DINDING)], '#4e4030')
  }
}

// ---------- Ruang Riset & Naskah (Raka, Sekar) ----------
const RISET = {
  nama: 'Riset & Naskah', x: 0, y: 0, w: 7, d: 6,
  lantai() {
    dindingLuar(7, 6, true, true)
    jendelaSiang(3.9, 6.6, 24, 56)
    // Lukisan, papan tulis di dinding kiri.
    dindingKanan(1.0, 2.0, 34, 52, '#3a2a1c'); dindingKanan(1.08, 1.92, 36, 50, '#e8955a')
    poli([P(1.08, 0, 36), P(1.92, 0, 36), P(1.92, 0, 42), P(1.5, 0, 46), P(1.08, 0, 41)], '#3c6e71')
    dindingKiri(0.5, 2.1, 28, 50, '#6d6d78'); dindingKiri(0.58, 2.02, 29, 49, '#f3f4f6')
    garis(P(0, 0.75, 45), P(0, 1.4, 45), '#3b82f6'); garis(P(0, 0.75, 41), P(0, 1.7, 41), '#ef4444')
    garis(P(0, 0.75, 37), P(0, 1.2, 37), '#3b82f6'); garis(P(0, 1.3, 33), P(0, 1.85, 35), '#22a06b')
    lantaiKayu(7, 6)
    poli([P(1.6, 3.4), P(4.4, 3.4), P(4.4, 5.4), P(1.6, 5.4)], '#a8475a'); poli([P(1.8, 3.6), P(4.2, 3.6), P(4.2, 5.2), P(1.8, 5.2)], '#c25a6c')
  },
  perabot(t, st) {
    return [
      ...mejaKerja(1.0, 2.3, 2.1, t, st.kerja.has('Raka'), {
        belakang() { monitor(2.1, t, st.kerja.has('Raka')) },
        depan() { kotak(2.95, 0.95, 0.15, 0.15, 4, ['#f8fafc', '#dc2626', '#ef4444'], 14); kotak(1.15, 0.8, 0.35, 0.25, 2, ['#fde68a', '#d4b75a', '#e0c56a'], 14) },
      }),
      ...mejaKerja(3.8, 2.3, 4.9, t, st.kerja.has('Sekar'), {
        belakang() { monitor(4.9, t, st.kerja.has('Sekar'), 1.2, 2) },
        depan() { kotak(5.75, 0.9, 0.3, 0.4, 1.5, ['#f4f1e8', '#cfcac0', '#e2ddd2'], 14); kotak(3.95, 0.95, 0.12, 0.12, 5, ['#fbbf24', '#b45309', '#d97706'], 14) },
      }),
      { dalam: 3.6, gambar() { rakBuku(2.6) } },
      { dalam: 6.9, gambar() { tanaman(6.5, 0.45, 1) } },
      { dalam: 5.9, gambar() { tanaman(0.5, 5.4, 1.1) } },
    ]
  },
  halang: [...halangMeja(1.0, 2.3, 2.1), ...halangMeja(3.8, 2.3, 4.9), [0, 2.6, 0.5, 4.5], [6.2, 0.1, 6.8, 0.8], [0.2, 5.1, 0.8, 5.7]],
  tempat: {
    'meja-Raka': kursiMeja(2.1),
    'meja-Sekar': kursiMeja(4.9),
    'rak-buku': { dekat: [0.95, 3.5], arah: 'kiri', sikap: 'diri', santai: true, ucap: ['Cari referensi dulu...', 'Buku ini bagus buat ide topik'] },
  },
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

// ---------- Studio Produksi (Bayu suara, Laras foto, Dewi animasi) ----------
const STUDIO = {
  nama: 'Studio Produksi', x: 7, y: 0, w: 8, d: 6,
  lantai() {
    dindingLuar(8, 6, false, true, ['#d9d4e6', '#c9c3d9'])
    // Panel peredam suara di atas meja Bayu.
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
      const u = 0.55 + i * 0.32, z = 26 + j * 7
      dindingKanan(u, u + 0.28, z, z + 6, (i + j) % 2 ? '#3a3550' : '#4a4466')
      dindingKanan(u, u + 0.28, z + 5, z + 6, '#2a2640')
    }
    // Dinding foto Laras: foto-foto berwarna yang dijepit.
    const warna = ['#f59e0b', '#3b82f6', '#22a06b', '#ef4444', '#a855f7', '#0ea5e9', '#f97316', '#84cc16']
    for (let i = 0; i < 8; i++) {
      const u = 3.2 + (i % 4) * 0.42, z = 32 + Math.floor(i / 4) * 11 + (i % 2) * 1.5
      dindingKanan(u, u + 0.34, z, z + 8, '#f8fafc'); dindingKanan(u + 0.03, u + 0.31, z + 2, z + 7.5, warna[i])
      titik(P(u + 0.17, 0, z + 8.5), '#ef4444', 2)
    }
    garis(P(3.15, 0, 41.5), P(4.9, 0, 41.5), '#6b6b6b'); garis(P(3.15, 0, 52.5), P(4.9, 0, 52.5), '#6b6b6b')
    // Papan cerita (storyboard) Dewi.
    dindingKanan(5.6, 7.6, 30, 52, '#1f2937'); dindingKanan(5.68, 7.52, 31.5, 50.5, '#f3f4f6')
    for (let i = 0; i < 6; i++) { const u = 5.78 + (i % 3) * 0.6, z = 33 + Math.floor(i / 3) * 9; dindingKanan(u, u + 0.5, z, z + 7, ['#bfdbfe', '#fde68a', '#fecaca'][i % 3]); garis(P(u + 0.05, 0, z + 2), P(u + 0.4, 0, z + 5), '#374151') }
    lantaiUbin(8, 6, '#2e3446', '#323a4e')
    for (let i = 0; i < 700; i++) titik(P(acak() * 8, acak() * 6), acak() < 0.5 ? '#3a4258' : '#272c3b')
  },
  perabot(t, st) {
    const bayu = st.kerja.has('Bayu'), laras = st.kerja.has('Laras'), dewi = st.kerja.has('Dewi')
    return [
      ...mejaKerja(0.6, 1.9, 1.5, t, bayu, {
        belakang() {
          // Laptop, mikrofon di lengan, headphone.
          kotak(1.25, 0.8, 0.6, 0.4, 1, ['#d1d5db', '#9ca3af', '#b6bcc6'], 14)
          poli([P(1.25, 0.8, 15), P(1.85, 0.8, 15), P(1.85, 0.8, 23), P(1.25, 0.8, 23)], '#9ca3af')
          layarMonitor(1.25, 0.6, 0.79, 16, 22.5, t, bayu, 1)
          kotak(0.75, 0.75, 0.06, 0.06, 18, BESI, 14)
          kotak(0.68, 0.7, 0.2, 0.2, 7, ['#4b5563', '#1f2937', '#374151'], 30)
          if (bayu) { const n = Math.abs(Math.sin(t / 110)) * 4; dindingKanan(2.05, 2.2, 34, 34 + n, '#ef4444', 0.62) }
        },
        depan() { kotak(2.05, 1.05, 0.3, 0.25, 2, ['#111827', '#030712', '#0b1220'], 14) },
      }),
      ...mejaKerja(3.2, 1.9, 4.1, t, laras, {
        belakang() { monitor(4.1, t, laras, 1.0, 3) },
        depan() { for (let i = 0; i < 3; i++) kotak(3.35 + i * 0.12, 1.0 + i * 0.05, 0.4, 0.3, 0.4, ['#f8fafc', '#cbd5e1', '#e2e8f0'], 14 + i * 0.4); kotak(4.75, 0.95, 0.25, 0.2, 3, ['#111', '#000', '#1a1a1a'], 14) },
      }),
      ...mejaKerja(5.6, 2.2, 6.6, t, dewi, {
        belakang() { monitor(6.2, t, dewi, 0.8, 1); monitor(7.0, t, dewi, 0.8, 4) },
        depan() { kotak(6.2, 1.2, 0.6, 0.35, 0.6, ['#1f2937', '#111827', '#18202e'], 14.8); titik(P(6.6, 1.4, 15.8), dewi ? '#5fd3ff' : '#334155', 2) },
      }),
      // Lampu softbox dan kamera di tripod.
      { dalam: 11.5, gambar() {
        kotak(7.3, 4.7, 0.06, 0.06, 34, BESI)
        kotak(7.05, 4.55, 0.55, 0.35, 12, ['#ffffff', '#e5e7eb', '#f3f4f6'], 34)
        for (const [a, b] of [[7.1, 4.95], [7.5, 4.95], [7.3, 4.5]]) garis(P(7.33, 4.73, 3), P(a, b, 0), '#111')
      } },
      { dalam: 10.5, gambar() {
        for (const [a, b] of [[5.6, 5.1], [6.0, 5.1], [5.8, 4.7]]) garis(P(5.8, 4.9, 20), P(a, b, 0), '#111')
        kotak(5.65, 4.75, 0.35, 0.3, 6, ['#374151', '#111827', '#1f2937'], 20)
        silinder(5.82, 5.05, 0.08, 1, 23, ['#0ea5e9', '#111'])
        if (Math.floor(t / 700) % 2) titik(P(5.7, 4.8, 27), '#ef4444', 2)
      } },
      { dalam: 7.9, gambar() { tanaman(7.6, 0.4, 0.9) } },
    ]
  },
  halang: [...halangMeja(0.6, 1.9, 1.5), ...halangMeja(3.2, 1.9, 4.1), ...halangMeja(5.6, 2.2, 6.6), [7.0, 4.5, 7.7, 5.0], [5.5, 4.6, 6.1, 5.2], [7.3, 0.1, 7.9, 0.7]],
  tempat: {
    'meja-Bayu': kursiMeja(1.5),
    'meja-Laras': kursiMeja(4.1),
    'meja-Dewi': kursiMeja(6.6),
  },
}

// ---------- QC & Publikasi (Tari, Yoga, Nadia) ----------
const PUBLIKASI = {
  nama: 'QC & Publikasi', x: 15, y: 0, w: 6, d: 6,
  lantai() {
    dindingLuar(6, 6, false, true, ['#dfe7e2', '#cfd8d2'])
    // Layar dinding besar (grafik penonton) digambar sebagai perabot supaya bisa bergerak.
    // Papan centang QC Tari.
    dindingKanan(0.35, 1.75, 28, 50, '#7c5a3a'); dindingKanan(0.45, 1.65, 29.5, 48.5, '#f5ead6')
    for (let i = 0; i < 5; i++) { dindingKanan(0.55, 0.68, 45 - i * 3.6, 46.5 - i * 3.6, i < 4 ? '#22a06b' : '#ef4444'); garis(P(0.75, 0, 45.7 - i * 3.6), P(1.4 - (i % 2) * 0.2, 0, 45.7 - i * 3.6), '#4b5563') }
    lantaiUbin(6, 6, '#cfd4d8', '#c4c9ce', 'rgba(0,0,0,.08)')
  },
  perabot(t, st) {
    const tari = st.kerja.has('Tari'), yoga = st.kerja.has('Yoga'), nadia = st.kerja.has('Nadia')
    return [
      { dalam: 0.5, gambar() {
        // Layar dinding: grafik batang penonton yang naik turun.
        const u0 = 2.2, u1 = 4.6, z0 = 30, z1 = 54
        dindingKanan(u0, u1, z0, z1, '#111827', 0.02)
        dindingKanan(u0 + 0.06, u1 - 0.06, z0 + 1.5, z1 - 1.5, '#0b1a33', 0.03)
        for (let i = 0; i < 9; i++) {
          const h = 4 + (Math.sin(t / 900 + i * 0.9) + 1) * 4 + i * 1.1
          dindingKanan(u0 + 0.15 + i * 0.24, u0 + 0.32 + i * 0.24, z0 + 3, z0 + 3 + h, i === 8 ? '#ef4444' : '#38bdf8', 0.04)
        }
        dindingKanan(u0 + 0.15, u0 + 0.9, z1 - 5, z1 - 3.5, '#e5e7eb', 0.04)
        // Tanda ON AIR, menyala kalau Yoga atau Nadia sedang kerja.
        dindingKanan(4.9, 5.8, 46, 52, yoga || nadia ? '#ef4444' : '#5b1d1d', 0.02)
        dindingKanan(5.0, 5.7, 48.5, 49.5, yoga || nadia ? '#fee2e2' : '#7f2a2a', 0.03)
      } },
      ...mejaKerja(0.3, 1.6, 1.1, t, tari, {
        belakang() { monitor(1.0, t, tari, 0.9, 2) },
        depan() { kotak(1.55, 1.0, 0.3, 0.4, 0.6, ['#f8fafc', '#cbd5e1', '#e2e8f0'], 14); kotak(0.45, 0.95, 0.15, 0.15, 3, ['#ef4444', '#991b1b', '#b91c1c'], 14) },
      }),
      ...mejaKerja(2.3, 1.6, 3.1, t, yoga, {
        belakang() { monitor(3.0, t, yoga, 0.9, 0) },
        depan() { kotak(3.5, 1.0, 0.25, 0.25, 1, ['#ef4444', '#991b1b', '#b91c1c'], 14); poli([P(3.58, 1.07, 15.1), P(3.58, 1.18, 15.1), P(3.68, 1.12, 15.1)], '#ffffff') },
      }),
      ...mejaKerja(4.2, 1.6, 5.0, t, nadia, {
        belakang() {
          monitor(4.9, t, nadia, 0.8, 3)
          // Lampu cincin dan HP di tripod mini.
          kotak(5.55, 0.8, 0.05, 0.05, 16, BESI, 14)
          const [cx, cy] = P(5.57, 0.82, 34)
          g.strokeStyle = nadia ? '#fff7d6' : '#cbd5e1'; g.lineWidth = 3
          g.beginPath(); g.ellipse(cx, cy, 9, 10, 0, 0, Math.PI * 2); g.stroke()
          kotak(5.5, 0.82, 0.14, 0.04, 8, ['#111', '#000', '#0b0b0b'], 29)
        },
        depan() { kotak(4.35, 1.0, 0.15, 0.25, 0.6, ['#0ea5e9', '#0369a1', '#0284c7'], 14) },
      }),
      { dalam: 10.9, gambar() { tanaman(5.5, 5.4, 1.1) } },
      { dalam: 5.6, gambar() {
        // Dispenser air.
        kotak(0.3, 4.9, 0.45, 0.45, 18, ['#e5e7eb', '#9ca3af', '#c4c9cf'])
        silinder(0.52, 5.12, 0.2, 10, 18, ['#bfe3ff', '#93c5fd'])
      } },
    ]
  },
  halang: [...halangMeja(0.3, 1.6, 1.1), ...halangMeja(2.3, 1.6, 3.1), ...halangMeja(4.2, 1.6, 5.0), [5.1, 5.0, 5.9, 5.8], [0.2, 4.8, 0.85, 5.45]],
  tempat: {
    'meja-Tari': kursiMeja(1.1),
    'meja-Yoga': kursiMeja(3.1),
    'meja-Nadia': kursiMeja(5.0),
    'air': { dekat: [1.2, 5.1], arah: 'kiri', sikap: 'diri', santai: true, ucap: ['Minum dulu biar fokus', 'Panas banget hari ini'] },
  },
}

// ---------- Lounge ----------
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
function fotoBW(v0, v1, z0, z1, jenis) {
  dindingKiri(v0, v1, z0, z1, '#111114', 0.02)
  const m = 0.07, mz = 2.2
  dindingKiri(v0 + m, v1 - m, z0 + mz, z1 - mz, '#f4f4f2', 0.03)
  const a = v0 + m * 2, b = v1 - m * 2, c = z0 + mz * 2, d = z1 - mz * 2, tengah = (c + d) / 2
  dindingKiri(a, b, c, d, jenis % 2 ? '#c9c9c9' : '#a9a9a9', 0.04)
  if (jenis === 0) { dindingKiri(a, b, c, tengah, '#6d6d6d', 0.05); poli([P(0.05, (a + b) / 2 - 0.05, tengah), P(0.05, (a + b) / 2 + 0.05, tengah), P(0.05, (a + b) / 2, d - 1)], '#2a2a2a') }
  else if (jenis === 1) { dindingKiri(a, b, c, c + (d - c) * 0.35, '#7a7a7a', 0.05); dindingKiri((a + b) / 2 - 0.08, (a + b) / 2 - 0.02, c + 2, tengah + 2, '#222', 0.06); dindingKiri((a + b) / 2 + 0.03, (a + b) / 2 + 0.09, c + 2, tengah + 1, '#222', 0.06) }
  else if (jenis === 2) { dindingKiri(a, b, c, tengah - 1, '#585858', 0.05); dindingKiri(a + (b - a) * 0.3, a + (b - a) * 0.5, tengah - 1, d - 2, '#3a3a3a', 0.06) }
  else dindingKiri(a, b, c, c + (d - c) * 0.5, '#8a8a8a', 0.05)
}
const LOUNGE = {
  nama: 'Lounge', x: 0, y: 6, w: 7, d: 7,
  lantai() {
    // Dinding kiri semen dengan bintik tekstur, galeri foto hitam-putih.
    dindingKiri(0, 7, 0, TINGGI_DINDING, '#8f8f8d')
    for (let i = 0; i < 500; i++) titik(P(0, acak() * 7, acak() * TINGGI_DINDING), acak() < 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.06)', 1 + Math.floor(acak() * 2))
    dindingKiri(0, 7, 0, 2, '#2c2c2c')
    poli([P(-0.25, 0, TINGGI_DINDING), P(-0.25, 7, TINGGI_DINDING), P(0, 7, TINGGI_DINDING), P(0, 0, TINGGI_DINDING)], '#dededc')
    const galeri = [[4.95, 5.95, 40, 56, 0], [6.05, 6.75, 42, 56, 1], [4.95, 5.45, 30, 38, 3], [5.55, 5.95, 30, 38, 2], [6.05, 6.75, 26, 40, 2], [4.95, 5.45, 20, 28, 1], [5.55, 5.95, 16, 28, 0], [6.05, 6.75, 14, 24, 3]]
    galeri.forEach(([a, b, c, d, j]) => fotoBW(a, b, c, d, j))
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) poli([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], (i * 5 + j * 3) % 7 === 0 ? '#b5875a' : '#bb8e60')
    for (let j = 0.35; j < 7; j += 0.35) garis(P(0, j), P(7, j), 'rgba(90,55,25,.22)')
    poli([P(1.3, 1.8), P(5.7, 1.8), P(5.7, 6.6), P(1.3, 6.6)], '#3d3e43')
    for (let i = 0; i < 1400; i++) titik(P(1.35 + acak() * 4.3, 1.85 + acak() * 4.7), acak() < 0.5 ? '#4a4b51' : '#33343a')
  },
  perabot(t) {
    return [
      { dalam: 0.9, gambar() { rakTinggi(t) } },
      { dalam: 2.6, gambar() { tvLounge(t) } },
      { dalam: 3.0, gambar() { konsol(t) } },
      { dalam: 5.6, gambar() { kucing(t) } },
      { dalam: 6.4, gambar() { mejaBulat(t) } },
      { dalam: 7.9, gambar() { silinder(3.0, 5.15, 0.42, 8, 0, ['#b9b8b3', '#8d8c88']); for (let k = 0; k < 6; k++) titik(P(3.0 + Math.cos(k) * 0.3, 5.15 + Math.sin(k) * 0.3, 4), '#6f6e6a', 2) } },
      { dalam: 6.2, gambar() { kotak(3.5, 1.35, 2.4, 1.25, 9, SOFA); kotak(3.55, 1.35, 0.35, 1.25, 13, SOFA); bantal(4.0, 1.4, '#6b6b70'); bantal(4.5, 1.45, '#8b8a90') } },
      { dalam: 9.0, gambar() { kotak(4.6, 2.6, 1.3, 4.0, 9, SOFA) } },
      { dalam: 10.4, gambar() { sandaran() } },
    ]
  },
  halang: [[0, 0.25, 0.7, 1.3], [0, 1.85, 0.65, 4.2], [0.4, 4.85, 1.4, 5.85], [2.15, 3.05, 3.85, 4.75], [2.6, 4.75, 3.4, 5.55], [3.5, 1.35, 5.9, 2.6], [4.6, 2.6, 5.9, 6.65]],
  tempat: {
    'sofa-1': { dekat: [4.2, 3.3], di: [5.0, 3.3], z: 9, arah: 'belakang', sikap: 'duduk', santai: true, ucap: ['Rehat sebentar ah', 'Nonton apa nih?'] },
    'sofa-2': { dekat: [4.2, 4.3], di: [5.0, 4.3], z: 9, arah: 'belakang', sikap: 'duduk', santai: true, ucap: ['Sofanya empuk banget', 'Mochi tidurnya pulas'] },
    'sofa-3': { dekat: [4.2, 5.4], di: [5.0, 5.4], z: 9, arah: 'belakang', sikap: 'duduk', santai: true, ucap: ['Lima menit lagi kerja...'] },
    'pouf': { dekat: [2.3, 5.15], di: [3.0, 5.15], z: 8, arah: 'depan', sikap: 'duduk', santai: true, ucap: ['Lagu ini enak banget', 'Ide video baru nih!'] },
    'kucing': { dekat: [1.8, 5.3], arah: 'kiri', sikap: 'diri', santai: true, ucap: ['Halo, Mochi!', 'Mochi, jangan tidur terus'] },
    'piringan': { dekat: [1.05, 3.4], arah: 'kiri', sikap: 'diri', santai: true, ucap: ['Putar piringan hitam dulu', 'Lagu santai biar fokus'] },
  },
}
function bantal(gx, gy, w) { kotak(gx, gy, 0.35, 0.18, 9, [campur(w, '#ffffff', 0.15), campur(w, '#000000', 0.2), w], 9) }
function sandaran() {
  kotak(5.5, 1.35, 0.4, 5.25, 20, SOFA)
  kotak(4.6, 6.4, 1.3, 0.25, 14, SOFA)
  for (const v of [2.6, 4.0, 5.3]) garis(P(5.9, v, 2), P(5.9, v, 19), '#717275')
  bantal(5.15, 2.9, '#5f5f64'); bantal(5.15, 5.85, '#7b7a80')
  kotak(5.45, 3.2, 0.5, 0.95, 1.5, ['#cfc7bd', '#a39b91', '#b9b1a7'], 20)
  poli([P(5.95, 3.2, 21.5), P(5.95, 4.15, 21.5), P(5.95, 4.0, 8), P(5.95, 3.35, 8)], '#b9b1a7')
  for (let k = 0; k < 4; k++) garis(P(5.96, 3.3 + k * 0.22, 21), P(5.96, 3.4 + k * 0.17, 9), '#8a7f74')
  for (let k = 0; k < 3; k++) garis(P(5.96, 3.25, 18 - k * 4), P(5.96, 4.1, 18 - k * 4), '#8a7f74')
}
function rakTinggi(t) {
  for (const z of [10, 24, 38, 52]) kotak(0.05, 0.25, 0.6, 1.0, 1.5, PAPAN, z)
  rangka(0.05, 0.25, 0.6, 1.0, 64)
  kotak(0.15, 0.4, 0.35, 0.3, 6, ['#e7e7e7', '#bcbcbc', '#cfcfcf'], 11.5)
  kotak(0.15, 0.85, 0.35, 0.15, 7, ['#2f6f8f', '#1f4f66', '#27607c'], 11.5)
  kotak(0.15, 0.4, 0.35, 0.4, 3, ['#efefef', '#bdbdbd', '#d5d5d5'], 25.5)
  silinder(0.35, 1.0, 0.1, 9, 25.5, ['#222', '#3a3a3a'])
  kotak(0.15, 0.4, 0.35, 0.5, 4, ['#f2f2f2', '#c4c4c4', '#dadada'], 39.5)
  silinder(0.32, 1.05, 0.12, 6, 53.5, ['#c96f4a', '#a0522d'])
  const [cx, cy] = P(0.35, 1.05, 60)
  const ayun = Math.sin(t / 900) * 1.5
  g.fillStyle = '#3e9b5a'
  for (let k = 0; k < 12; k++) { g.beginPath(); g.arc(cx + Math.sin(k * 1.7) * 9 + (k / 12) * ayun, cy + k * 5, 4, 0, Math.PI * 2); g.fill() }
  g.fillStyle = '#5bbf74'
  for (let k = 0; k < 10; k++) { g.beginPath(); g.arc(cx + 6 + Math.cos(k * 1.3) * 6 + (k / 10) * ayun, cy + 4 + k * 5.5, 3, 0, Math.PI * 2); g.fill() }
}
function tvLounge(t) {
  kotak(0.02, 1.8, 0.55, 2.2, 1.5, PAPAN, 50)
  for (const [a, b] of [[0.02, 1.8], [0.02, 3.95], [0.52, 3.95], [0.52, 1.8]]) kotak(a, b, 0.05, 0.05, 12, BESI, 50)
  kotak(0.1, 2.0, 0.35, 0.45, 5, ['#3a3a3d', '#1f1f22', '#2c2c2f'], 51.5)
  kotak(0.1, 2.6, 0.35, 0.3, 2, ['#f4f4f4', '#c9c9c9', '#dddddd'], 51.5)
  silinder(0.28, 3.55, 0.14, 5, 51.5, ['#e9e6df', '#c7c2b8'])
  const [cx, cy] = P(0.28, 3.55, 58)
  for (const [dx, dy, r, w] of [[0, -4, 4, '#2f7d47'], [-4, -7, 3, '#3e9b5a'], [4, -8, 3, '#4fb36b'], [0, -11, 3, '#3e9b5a']]) { g.fillStyle = w; g.beginPath(); g.arc(cx + dx * K, cy + dy * K, r * K, 0, Math.PI * 2); g.fill() }
  kotak(0, 1.95, 0.08, 1.95, 20, ['#111', '#0c0c0c', '#1a1a1a'], 24)
  const v0 = 2.02, v1 = 3.83, z0 = 25.2, z1 = 43
  const fase = (t / 4000) % 1
  const langit = g.createLinearGradient(...P(0.09, v0, z1), ...P(0.09, v0, z0))
  const warna = [['#ff9a5a', '#5b3a8c'], ['#7cc6ff', '#2d6a4f'], ['#ffd166', '#ef476f']][Math.floor(t / 4000) % 3]
  langit.addColorStop(0, warna[0]); langit.addColorStop(1, warna[1])
  poli([P(0.09, v0, z0), P(0.09, v1, z0), P(0.09, v1, z1), P(0.09, v0, z1)], langit)
  const bx = v0 + 0.2 + fase * (v1 - v0 - 0.6)
  poli([P(0.1, bx, z0 + 4), P(0.1, bx + 0.3, z0 + 4), P(0.1, bx + 0.3, z0 + 10), P(0.1, bx, z0 + 10)], 'rgba(255,255,255,.85)')
}
function konsol(t) {
  kotak(0.02, 1.85, 0.6, 2.3, 1.5, PAPAN, 3)
  kotak(0.02, 1.85, 0.6, 2.3, 1.5, PAPAN, 15)
  rangka(0.02, 1.85, 0.6, 2.3, 16.5)
  const warna = ['#e9e9e9', '#2b2b2b', '#c9b38b', '#7a7a7a', '#f4f4f4', '#3b3b3b']
  for (let v = 2.6, k = 0; v < 4.0; v += 0.1, k++) kotak(0.15, v, 0.35, 0.08, 7 + (k % 3), [warna[k % 6], warna[k % 6], warna[(k + 1) % 6]], 4.5)
  for (const v of [1.95, 3.85]) { kotak(0.15, v, 0.3, 0.25, 9, ['#2a2a2a', '#151515', '#1f1f1f'], 16.5); silinder(0.3, v + 0.25, 0.07, 0.5, 19, ['#555', '#333']) }
  kotak(0.15, 2.4, 0.35, 0.5, 2.5, ['#2d2d30', '#141416', '#1f1f22'], 16.5)
  kotak(0.1, 3.25, 0.45, 0.5, 2.5, ['#d8d8d8', '#9c9c9c', '#b7b7b7'], 16.5)
  const [cx, cy] = P(0.33, 3.5, 19.2)
  g.fillStyle = '#111'; g.beginPath(); g.ellipse(cx, cy, 11, 5.5, 0, 0, Math.PI * 2); g.fill()
  g.fillStyle = '#c0392b'; g.beginPath(); g.ellipse(cx, cy, 3, 1.5, 0, 0, Math.PI * 2); g.fill()
  titik([cx + Math.cos(t / 300) * 7, cy + Math.sin(t / 300) * 3.5], '#555', 2)
}
function mejaBulat(t) {
  silinder(3.0, 3.9, 0.12, 9, 0, ['#111', '#1d1d1d'])
  silinder(3.0, 3.9, 0.85, 1.2, 9, ['#1b1b1d', '#0d0d0e'])
  silinder(3.0, 3.55, 0.35, 0.8, 10.2, ['#2e2e31', '#1a1a1c'])
  silinder(3.05, 3.5, 0.08, 4, 11, ['#f1e3c6', '#d7c39b'])
  g.globalAlpha = 0.7 + 0.3 * Math.sin(t / 120); titik(P(3.05, 3.5, 16.5), '#ffb347', 2); g.globalAlpha = 1
  for (const [a, b, w] of [[2.85, 3.5, '#d64545'], [2.9, 3.62, '#e05a3a'], [3.2, 3.55, '#b33939']]) silinder(a, b, 0.06, 1.5, 11, [w, campur(w, '#000000', 0.3)])
  kotak(3.25, 4.05, 0.45, 0.32, 0.6, ['#f4f1e8', '#cfcac0', '#e2ddd2'], 10.2)
  kotak(2.55, 4.15, 0.3, 0.18, 0.4, ['#2c2c2c', '#111', '#1c1c1c'], 10.2)
}
function kucing(t) {
  kotak(0.4, 4.85, 1.0, 1.0, 2.5, ['#2f3e5c', '#1f2a40', '#27344e'])
  kotak(0.4, 4.85, 1.0, 0.12, 4, ['#3a4b6e', '#1f2a40', '#27344e'], 2.5)
  kotak(0.4, 4.85, 0.12, 1.0, 4, ['#3a4b6e', '#1f2a40', '#27344e'], 2.5)
  for (let k = 0; k < 12; k++) titik(P(0.5 + (k * 0.37) % 0.85, 4.95 + ((k * 0.53) % 0.85), 2.6), '#8aa0c8')
  const [cx, cy] = P(0.92, 5.4, 2.5)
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
}

// ---------- Pantry ----------
const PANTRY = {
  nama: 'Pantry', x: 7, y: 6, w: 5, d: 7,
  lantai() { lantaiUbin(5, 7, '#f1efe9', '#2f3440') },
  perabot(t) {
    return [
      { dalam: 2.3, gambar() {
        kotak(0.3, 0.1, 3.0, 0.7, 16, ['#efe8dc', '#c9c0b0', '#dad1c1'])
        for (const u of [1.0, 1.75, 2.5]) garis(P(u, 0.8, 2), P(u, 0.8, 13), '#b3aa9a')
        kotak(0.6, 0.15, 0.45, 0.38, 13, ['#3a3a3f', '#232327', '#2f2f34'], 16)
        kotak(0.72, 0.45, 0.18, 0.12, 3, ['#111', '#0b0b0b', '#141414'], 22)
        titik(P(1.04, 0.5, 26), Math.floor(t / 600) % 2 ? '#22c55e' : '#14532d', 2)
        kotak(0.75, 0.43, 0.14, 0.14, 4, ['#f8fafc', '#cbd5e1', '#e2e8f0'], 16)
        for (let k = 0; k < 5; k++) {
          const fase = ((t / 1000) * 0.5 + k / 5) % 1
          g.globalAlpha = 0.55 * (1 - fase)
          const p = P(0.82, 0.5, 21 + fase * 22)
          titik([p[0] + Math.sin(fase * 6 + k) * 4, p[1]], '#e5e7eb', 3)
          g.globalAlpha = 1
        }
        kotak(1.5, 0.15, 0.55, 0.3, 7, ['#cbd5e1', '#94a3b8', '#a8b4c6'], 16)
        for (let i = 0; i < 4; i++) silinder(2.3 + i * 0.22, 0.45, 0.08, 3, 16, [['#f8fafc', '#fde68a', '#bfdbfe', '#fecaca'][i], '#94a3b8'])
        tanaman(3.0, 0.4, 0.6)
      } },
      { dalam: 4.4, gambar() {
        // Kulkas.
        kotak(3.6, 0.1, 0.9, 0.8, 40, ['#e5e7eb', '#b8bec7', '#cfd4db'])
        garis(P(4.5, 0.5, 2), P(4.5, 0.5, 38), '#9aa1ab'); garis(P(4.5, 0.12, 26), P(4.5, 0.88, 26), '#9aa1ab')
        kotak(4.5, 0.7, 0.04, 0.06, 8, ['#6b7280', '#4b5563', '#6b7280'], 28)
      } },
      { dalam: 6.3, gambar() {
        silinder(2.5, 3.8, 0.1, 12, 0, ['#111', '#222'])
        silinder(2.5, 3.8, 0.6, 1.2, 12, ['#d6b48a', '#9d7b54'])
        silinder(2.4, 3.7, 0.1, 2, 13.2, ['#f8fafc', '#cbd5e1'])
        silinder(2.7, 3.9, 0.12, 0.6, 13.2, ['#fde68a', '#d4b75a'])
      } },
      { dalam: 5.5, gambar() { silinder(1.7, 3.8, 0.25, 7, 0, ['#ef4444', '#b91c1c']) } },
      { dalam: 7.1, gambar() { silinder(3.3, 3.8, 0.25, 7, 0, ['#ef4444', '#b91c1c']) } },
      { dalam: 10.6, gambar() { tanaman(4.6, 6.6, 1) } },
    ]
  },
  halang: [[0.3, 0.1, 3.3, 0.8], [3.6, 0.1, 4.5, 0.9], [1.95, 3.25, 3.05, 4.35], [4.3, 6.3, 4.9, 6.9]],
  tempat: {
    'kopi': { dekat: [0.85, 1.25], arah: 'belakang', sikap: 'diri', santai: true, ucap: ['Kopi dulu ah', 'Siapa yang habisin gulanya?'] },
    'kulkas': { dekat: [4.05, 1.4], arah: 'belakang', sikap: 'diri', santai: true, ucap: ['Ada camilan nggak ya...'] },
    'bangku-1': { dekat: [1.0, 3.8], di: [1.7, 3.8], z: 7, arah: 'kanan', sikap: 'duduk', santai: true, ucap: ['Makan siang dulu', 'Enak juga kuenya'] },
    'bangku-2': { dekat: [4.0, 3.8], di: [3.3, 3.8], z: 7, arah: 'kiri', sikap: 'duduk', santai: true, ucap: ['Gimana videomu tadi?', 'Habis ini lanjut lagi'] },
  },
}

// ---------- Ruang Bos ----------
const BOS = {
  nama: 'Ruang Bos', x: 12, y: 6, w: 5, d: 7,
  lantai() {
    lantaiKayu(5, 7, '#5a3a26', '#543622', 'rgba(0,0,0,.25)')
    poli([P(0.6, 2.8), P(4.4, 2.8), P(4.4, 5.6), P(0.6, 5.6)], '#7a1f2b')
    poli([P(0.8, 3.0), P(4.2, 3.0), P(4.2, 5.4), P(0.8, 5.4)], '#93303d')
    poli([P(1.1, 3.3), P(3.9, 3.3), P(3.9, 5.1), P(1.1, 5.1)], '#7a1f2b')
  },
  perabot(t, st) {
    return [
      { dalam: 2.9, gambar() { kotak(1.95, 0.55, 0.7, 0.15, 28, ['#1f2937', '#111827', '#18202e']); kotak(1.95, 0.7, 0.7, 0.6, 9, ['#273244', '#111827', '#18202e']) } },
      { dalam: 4.4, gambar() {
        kotak(0.9, 1.6, 2.8, 1.0, 15, ['#4a2c1c', '#2e1a10', '#3b2316'])
        kotak(0.9, 1.6, 2.8, 1.0, 1, ['#6b4029', '#2e1a10', '#3b2316'], 15)
        // Monitor membelakangi kita, papan nama, piala.
        kotak(2.75, 1.7, 0.6, 0.08, 9, ['#111827', '#0b1220', '#1f2937'], 19)
        kotak(2.98, 1.74, 0.14, 0.06, 3, ['#111827', '#0b1220', '#1f2937'], 16)
        kotak(2.1, 2.35, 0.6, 0.15, 3, ['#d4a017', '#8a6a1a', '#b8860b'], 16)
        silinder(1.25, 2.0, 0.1, 5, 16, ['#fcd34d', '#d4a017']); silinder(1.25, 2.0, 0.16, 3, 21, ['#fde68a', '#eab308'])
        if (st.nunggu) { const n = Math.floor(t / 500) % 2; titik(P(3.5, 2.3, 16.5), n ? '#f59e0b' : '#7c4a03', 3) }
      } },
      { dalam: 6.4, gambar() { kotak(1.3, 3.1, 0.6, 0.6, 8, ['#a16207', '#713f12', '#854d0e']); kotak(1.3, 3.6, 0.6, 0.12, 16, ['#a16207', '#713f12', '#854d0e']) } },
      { dalam: 7.8, gambar() { kotak(2.7, 3.1, 0.6, 0.6, 8, ['#a16207', '#713f12', '#854d0e']); kotak(2.7, 3.6, 0.6, 0.12, 16, ['#a16207', '#713f12', '#854d0e']) } },
      { dalam: 0.8, gambar() { tanaman(0.4, 0.4, 1.1) } },
      { dalam: 4.9, gambar() { tanaman(4.5, 0.4, 1.1) } },
      { dalam: 10.0, gambar() { tanaman(4.5, 5.5, 0.9) } },
    ]
  },
  halang: [[0.9, 1.6, 3.7, 2.6], [1.9, 0.5, 2.7, 1.4], [1.3, 3.1, 1.9, 3.75], [2.7, 3.1, 3.3, 3.75], [0.1, 0.1, 0.7, 0.7], [4.2, 0.1, 4.8, 0.7], [4.2, 5.2, 4.8, 5.8]],
  tempat: {
    'meja-Bos': { dekat: [2.3, 1.1], di: [2.3, 1.1], z: 9, arah: 'depan', sikap: 'duduk' },
  },
}

// ---------- Taman ----------
const TAMAN = {
  nama: 'Taman', x: 17, y: 6, w: 4, d: 7,
  lantai() {
    for (let i = 0; i < 8; i++) for (let j = 0; j < 14; j++) poli([P(i / 2, j / 2), P(i / 2 + 0.5, j / 2), P(i / 2 + 0.5, j / 2 + 0.5), P(i / 2, j / 2 + 0.5)], (i * 7 + j * 3) % 5 ? '#6fbf4a' : '#66b544')
    for (let i = 0; i < 500; i++) titik(P(acak() * 4, acak() * 7), acak() < 0.6 ? '#5aa83c' : '#86d35f')
    // Jalan batu dari pintu Bos dan dari QC.
    for (let j = 0; j < 9; j++) { const y = 0.3 + j * 0.62; poli([P(1.3, y), P(1.9, y), P(1.9, y + 0.45), P(1.3, y + 0.45)], '#c9c2b4') }
    // Kolam kecil.
    poli([P(2.3, 4.4), P(3.7, 4.4), P(3.7, 6.6), P(2.3, 6.6)], '#9ca3af')
    poli([P(2.45, 4.55), P(3.55, 4.55), P(3.55, 6.45), P(2.45, 6.45)], '#38a3d6')
    for (const [a, b, w] of [[0.4, 1.0, '#f472b6'], [0.7, 1.4, '#facc15'], [3.3, 1.2, '#f472b6'], [0.5, 5.9, '#facc15'], [3.6, 2.6, '#a78bfa'], [0.3, 3.2, '#f87171']]) for (let k = 0; k < 5; k++) titik(P(a + (k % 3) * 0.12, b + Math.floor(k / 2) * 0.1, 1), w, 2)
  },
  perabot(t) {
    return [
      { dalam: 7.5, gambar() {
        const p = (t / 1500) % 1
        g.globalAlpha = 0.6
        for (let k = 0; k < 4; k++) { const v = 4.6 + ((p + k / 4) % 1) * 1.8; garis(P(2.6 + (k % 2) * 0.4, v), P(2.9 + (k % 2) * 0.4, v), '#e0f2fe') }
        g.globalAlpha = 1
      } },
      { dalam: 4.1, gambar() { silinder(3.3, 0.8, 0.12, 24, 0, ['#7c4a2a', '#6b3f22']); daun(3.3, 0.8, 24, 1.5) } },
      { dalam: 6.8, gambar() { silinder(3.4, 3.4, 0.12, 22, 0, ['#7c4a2a', '#6b3f22']); daun(3.4, 3.4, 22, 1.4, ['#3f8f3a', '#4fae4a', '#6bc75e']) } },
      { dalam: 4.4, gambar() {
        // Bangku taman.
        kotak(0.4, 2.6, 0.5, 1.3, 7, ['#b7794a', '#7c4f2e', '#8f5c35'])
        kotak(0.4, 2.6, 0.12, 1.3, 15, ['#b7794a', '#7c4f2e', '#8f5c35'], 0)
      } },
    ]
  },
  halang: [[2.3, 4.4, 3.7, 6.6], [0.4, 2.6, 0.9, 3.9], [3.1, 0.6, 3.5, 1.0], [3.2, 3.2, 3.6, 3.6]],
  tempat: {
    'bangku-taman': { dekat: [1.35, 3.25], di: [0.65, 3.25], z: 7, arah: 'kanan', sikap: 'duduk', santai: true, ucap: ['Udara segar dulu', 'Cari ide sambil lihat kolam'] },
    'kolam': { dekat: [1.9, 5.5], arah: 'kanan', sikap: 'diri', santai: true, ucap: ['Ikannya lucu-lucu', 'Tenang banget di sini'] },
  },
}

const RUANGAN = [RISET, STUDIO, PUBLIKASI, LOUNGE, PANTRY, BOS, TAMAN]

// ---------- Sekat (dinding dalam) dan pintunya, koordinat gedung ----------
// tegak: dinding sepanjang sumbu y di x tertentu; datar: sepanjang sumbu x di y tertentu.
const SEKAT = [
  { x: 7, y0: 0, y1: 6, pintu: [[4.0, 5.0]] },
  { x: 15, y0: 0, y1: 6, pintu: [[4.0, 5.0]] },
  { y: 6, x0: 0, x1: 17, pintu: [[5.6, 6.6], [9.0, 10.0], [13.4, 14.4], [15.6, 16.6]] },
  { x: 7, y0: 6, y1: 13, pintu: [[9.4, 10.4]] },
  { x: 12, y0: 6, y1: 13, pintu: [[9.4, 10.4]] },
  { x: 17, y0: 6, y1: 13, pintu: [[7.6, 8.6]] },
]
function bagianSekat() {
  const SEKAT_WARNA = ['#efe9df', '#cfc6b6', '#bdb3a2']
  const hasil = []
  for (const s of SEKAT) {
    const tegak = s.x !== undefined
    const a0 = tegak ? s.y0 : s.x0, a1 = tegak ? s.y1 : s.x1
    for (let a = a0; a < a1 - 0.01; a += 0.5) {
      const b = Math.min(a1, a + 0.5), tengah = (a + b) / 2
      if (s.pintu.some(([p, q]) => tengah > p && tengah < q)) continue
      const gx = tegak ? s.x - 0.06 : a, gy = tegak ? a : s.y - 0.06
      const w = tegak ? 0.12 : b - a, d = tegak ? b - a : 0.12
      hasil.push({ dalam: gx + gy + (w + d) / 2 + 0.05, gambar() { kotak(gx, gy, w, d, TINGGI_SEKAT, SEKAT_WARNA) } })
    }
    // Kusen pintu: dua tiang tipis dan ambang atas.
    for (const [p, q] of s.pintu) for (const v of [p, q]) {
      const gx = tegak ? s.x - 0.08 : v - 0.04, gy = tegak ? v - 0.04 : s.y - 0.08
      hasil.push({ dalam: gx + gy + 0.1, gambar() { kotak(gx, gy, 0.16, 0.16, TINGGI_SEKAT + 2, ['#8b5e3c', '#5e3b22', '#6e4529']) } })
    }
  }
  return hasil
}
// Tebal lantai gedung di sisi depan, supaya gedung tampak seperti diorama.
function alasGedung() {
  poli([P(0, GY), P(GX, GY), P(GX, GY, -10), P(0, GY, -10)], '#4a3f35')
  poli([P(GX, 0), P(GX, GY), P(GX, GY, -10), P(GX, 0, -10)], '#5e5145')
}
function gambarLatarGedung() {
  g.clearRect(0, 0, W, H)
  alasGedung()
  for (const r of RUANGAN) { ROX = r.x; ROY = r.y; r.lantai(); ROX = ROY = 0 }
  latar.getContext('2d').drawImage(kecil, 0, 0)
}
