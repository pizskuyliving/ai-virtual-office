// Karakter pixel para agen, dipakai halaman kantor (berjalan di gedung) dan dashboard (potret wajah).
// Hanya butuh kanvas sendiri; gambarOrang() menempel ke kanvas dunia `g` dari mesin.js.

// ---------- Karakter pixel ----------
// Gaya chibi HD: kepala besar, mata toska berkilau, alis, pipi merona. Digambar per bagian di kanvas sprite
// 96 x 132 (satu satuan = satu pixel dunia), lalu diberi garis tepi otomatis. Per agen bisa diatur:
//   warna  { h rambut, s kulit, t baju, p celana, o sepatu, mata }
//   gaya   { rambut: pendek | acak | tebal | samping | panjang | cepol | cepol1, kacamata: true | warna,
//            jenggot, topi: warna, topiBentuk: 'pet' | 'bucket', jaket: warna, kerah: warna, tali: warna,
//            kancing: warna, rok: warna, jepit: warna }
const LEBAR_SPRITE = 96, TINGGI_SPRITE = 132, DASAR_X = 48, DASAR_Y = 124
const sprite = document.createElement('canvas')
sprite.width = LEBAR_SPRITE
sprite.height = TINGGI_SPRITE
const sp = sprite.getContext('2d', { willReadFrequently: true })
function campur(hex, ke, n) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(ke.slice(1), 16)
  const c = (s) => Math.round(((a >> s) & 255) * (1 - n) + ((b >> s) & 255) * n)
  return '#' + [c(16), c(8), c(0)].map((v) => v.toString(16).padStart(2, '0')).join('')
}
const HITAM = '#1b1b24'
const gelap = (c, n = 0.28) => campur(c, '#000000', n), terang = (c, n = 0.28) => campur(c, '#ffffff', n)

/** Rambut tampak depan (sesudah wajah). */
function rambutDepan(r, gy, h) {
  const m = gy.rambut ?? 'pendek', tg = terang(h), gl = gelap(h)
  if (m === 'tebal') {
    r(-18, -84, 36, 16, h); r(-16, -86, 32, 2, h); r(-19, -68, 6, 16, h); r(13, -68, 6, 16, h)
    r(-15, -68, 30, 4, h); r(-12, -64, 8, 3, h); r(2, -64, 10, 3, h)
    r(-12, -83, 14, 3, tg); r(-16, -78, 4, 6, tg); r(8, -80, 6, 2, tg); r(13, -66, 6, 14, gl)
    return
  }
  // Dasar: tutup kepala dan cambang.
  r(-16, -80, 32, 12, h); r(-14, -82, 28, 2, h); r(-16, -68, 4, 12, h); r(12, -68, 4, 12, h)
  r(12, -78, 4, 22, gl); r(-10, -79, 14, 2, tg)
  if (m === 'pendek') { r(-13, -68, 26, 3, h); r(-11, -65, 7, 2, h); r(2, -65, 9, 2, h); r(-6, -67, 4, 1, gl) }
  else if (m === 'acak') {
    r(-15, -85, 7, 5, h); r(-7, -88, 7, 8, h); r(2, -86, 7, 6, h); r(9, -84, 6, 4, h); r(-5, -87, 3, 2, tg)
    r(-13, -68, 26, 2, h); r(-13, -66, 6, 4, h); r(-5, -66, 5, 3, h); r(3, -66, 6, 5, h); r(10, -66, 3, 3, h)
  } else if (m === 'samping') {
    r(-14, -68, 22, 4, h); r(-14, -64, 14, 3, h); r(-14, -61, 7, 3, h); r(-17, -68, 5, 22, h); r(12, -68, 5, 16, h)
    r(-17, -50, 3, 4, gl); r(-12, -66, 10, 1, tg)
  } else {
    // panjang, cepol, cepol1: poni rapi dengan belahan tengah.
    r(-13, -68, 11, 4, h); r(2, -68, 11, 4, h); r(-13, -64, 5, 2, h); r(8, -64, 5, 2, h); r(-1, -70, 2, 3, gl)
    if (m === 'panjang') { r(-19, -70, 6, 34, h); r(13, -70, 6, 34, h); r(15, -70, 4, 34, gl); r(-18, -40, 4, 3, gl) }
  }
  if (m === 'cepol') for (const a of [-23, 13]) { r(a, -90, 10, 10, h); r(a + 1, -91, 8, 12, h); r(a + 2, -88, 4, 2, tg); r(a + 6, -84, 3, 3, gl) }
  if (m === 'cepol1') { r(-7, -94, 14, 12, h); r(-5, -95, 10, 14, h); r(-4, -92, 5, 2, tg); r(4, -88, 3, 4, gl) }
  if (gy.jepit) { r(6, -82, 5, 3, gy.jepit); r(7, -81, 2, 1, '#ffffff') }
}
/** Rambut tampak belakang. */
function rambutBelakang(r, gy, h) {
  const m = gy.rambut ?? 'pendek', tg = terang(h), gl = gelap(h)
  const lebar = m === 'tebal' ? 19 : 16
  r(-lebar, -82, lebar * 2, 34, h); r(-lebar + 2, -84, lebar * 2 - 4, 2, h); r(6, -80, lebar - 6, 32, gl); r(-10, -80, 12, 2, tg)
  if (m === 'acak') { r(-15, -86, 7, 5, h); r(-7, -89, 7, 8, h); r(2, -87, 7, 6, h); r(9, -85, 6, 4, h) }
  if (m === 'panjang' || m === 'samping') { r(-18, -50, 36, m === 'panjang' ? 14 : 6, h); r(6, -50, 12, m === 'panjang' ? 14 : 6, gl) }
  if (m === 'cepol') for (const a of [-23, 13]) { r(a, -90, 10, 10, h); r(a + 1, -91, 8, 12, h) }
  if (m === 'cepol1') { r(-7, -94, 14, 12, h); r(-5, -95, 10, 14, h) }
  if (gy.jepit) r(6, -84, 5, 3, gy.jepit)
  if (m === 'pendek' || m === 'acak') r(-10, -48, 20, 2, gl)
}
function topiDepan(r, gy, samping) {
  const c = gy.topi
  if (gy.topiBentuk === 'bucket') {
    if (samping) { r(-15, -90, 28, 11, c); r(-20, -80, 38, 4, gelap(c)); r(14, -77, 6, 3, gelap(c)); r(-10, -89, 12, 2, terang(c)); r(-15, -82, 28, 2, gelap(c, 0.45)) }
    else { r(-15, -91, 30, 12, c); r(-23, -80, 46, 4, gelap(c)); r(-24, -77, 6, 3, gelap(c)); r(18, -77, 6, 3, gelap(c)); r(-10, -90, 12, 2, terang(c)); r(-15, -82, 30, 2, gelap(c, 0.45)) }
    return
  }
  if (samping) { r(-15, -88, 28, 10, c); r(-16, -80, 30, 2, c); r(12, -80, 12, 4, gelap(c)); r(-8, -87, 10, 2, terang(c)) }
  else { r(-17, -88, 34, 10, c); r(-18, -80, 36, 3, c); r(-20, -77, 40, 4, gelap(c)); r(-10, -87, 12, 2, terang(c)); r(-2, -89, 4, 2, gelap(c)) }
}
function kacamataDepan(r, gy) {
  const c = gy.kacamata === true ? HITAM : gy.kacamata
  for (const a of [-13, 3]) {
    sp.globalAlpha = 0.35; r(a + 1, -61, 8, 6, gy.kacamata === true ? '#cfe8f5' : terang(c, 0.6)); sp.globalAlpha = 1
    r(a, -62, 10, 2, c); r(a, -55, 10, 2, c); r(a, -62, 2, 9, c); r(a + 8, -62, 2, 9, c)
    r(a + 2, -60, 2, 1, '#ffffff')
  }
  r(-3, -60, 6, 2, c); r(-16, -60, 3, 2, c); r(13, -60, 3, 2, c)
}

// Sprite yang sudah jadi disimpan per pose, supaya tiap bingkai cukup menempel gambar.
const SIMPANAN_SPRITE = new Map()
function gambarOrang(o, kx, ky) {
  const jalan = o.sikap === 'jalan', f = o.langkah % 4
  const duduk = o.sikap === 'ketik' || o.sikap === 'duduk'
  const kunci = [o.nama, o.arah === 'kiri' ? 'kanan' : o.arah, o.sikap, jalan || o.sikap === 'ketik' ? f : 0, o.kedip ? 1 : 0].join()
  let jadi = SIMPANAN_SPRITE.get(kunci)
  if (!jadi) {
    lukisSprite(o)
    jadi = document.createElement('canvas')
    jadi.width = LEBAR_SPRITE; jadi.height = TINGGI_SPRITE
    jadi.getContext('2d').drawImage(sprite, 0, 0)
    SIMPANAN_SPRITE.set(kunci, jadi)
  }
  const px = Math.round(kx), py = Math.round(ky)
  if (!duduk) {
    g.fillStyle = 'rgba(0,0,0,.25)'
    g.beginPath(); g.ellipse(px, py, 18, 6, 0, 0, Math.PI * 2); g.fill()
  }
  if (o.arah === 'kiri') { g.save(); g.translate(px, 0); g.scale(-1, 1); g.drawImage(jadi, -DASAR_X, py - DASAR_Y); g.restore() }
  else g.drawImage(jadi, px - DASAR_X, py - DASAR_Y)
  o.kaki = py - (duduk ? 4 : 8)
  return [px, py - 92 + (duduk ? 20 : 0)]
}
function lukisSprite(o) {
  const w = o.warna, gy = o.gaya ?? {}
  const MATA = w.mata ?? '#22a99a'
  const luar = gy.jaket ?? w.t
  sp.clearRect(0, 0, LEBAR_SPRITE, TINGGI_SPRITE)
  const jalan = o.sikap === 'jalan', f = o.langkah % 4
  const ayun = jalan ? [0, 4, 0, -4][f] : 0
  const duduk = o.sikap === 'ketik' || o.sikap === 'duduk'
  const dy = (duduk ? 20 : 0) + (jalan && f % 2 ? -2 : 0)
  const r = (x, y, lb, tg, c) => { sp.fillStyle = c; sp.fillRect(DASAR_X + x, DASAR_Y + y + dy, lb, tg) }
  const k = (x, y, lb, tg, c) => { sp.fillStyle = c; sp.fillRect(DASAR_X + x, DASAR_Y + y, lb, tg) }
  const samping = o.arah === 'kiri' || o.arah === 'kanan', belakang = o.arah === 'belakang'
  const kaki = gy.rok ? w.s : w.p

  // Kaki dan sepatu.
  if (!duduk) {
    if (samping) {
      k(-4 - ayun, -20, 8, 16, gelap(kaki)); k(-4 - ayun, -6, 11, 6, gelap(w.o))
      k(-4 + ayun, -20, 8, 16, kaki); k(-4 + ayun, -6, 12, 6, w.o); k(-2 + ayun, -6, 6, 1, terang(w.o))
    } else {
      const a = jalan && f === 1 ? 4 : 0, b = jalan && f === 3 ? 4 : 0
      k(-10, -20, 8, 16 - a, kaki); k(-12, -6 - a, 10, 6, w.o); k(-11, -6 - a, 5, 1, terang(w.o))
      k(2, -20, 8, 16 - b, kaki); k(2, -6 - b, 10, 6, w.o); k(3, -6 - b, 5, 1, terang(w.o))
      k(-4, -20, 2, 14, gelap(kaki)); k(2, -20, 2, 14, gelap(kaki))
    }
  }

  if (samping) {
    // Menghadap kanan; arah kiri dicerminkan saat ditempel.
    if (gy.rambut === 'panjang' || gy.rambut === 'samping') r(-16, -70, 8, gy.rambut === 'panjang' ? 32 : 22, gelap(w.h))
    if (gy.rambut === 'cepol' || gy.rambut === 'cepol1') { r(-20, -90, 11, 11, w.h); r(-18, -88, 4, 2, terang(w.h)) }
    r(-8, -42, 18, 22, luar); r(-8, -42, 4, 22, gelap(luar))
    if (gy.rok) r(-10, -24, 22, 8, gy.rok)
    if (gy.jaket) r(6, -42, 4, 16, w.t)
    if (gy.tali) r(-1, -42, 3, 22, gy.tali)
    r(-2 - ayun, -40, 6, 18, gelap(luar)); r(-2 - ayun, -22, 6, 6, w.s)
    r(-2, -46, 8, 5, gelap(w.s))
    // Kepala.
    r(-12, -72, 26, 28, w.s); r(-12, -72, 6, 28, gelap(w.s)); r(14, -56, 2, 4, w.s)
    r(-4, -62, 4, 6, gelap(w.s)); r(-3, -61, 2, 4, campur(w.s, '#ef8f86', 0.5))
    r(-15, -80, 28, 12, w.h); r(-14, -82, 24, 2, w.h); r(-15, -68, 11, 12, w.h); r(10, -68, 4, 3, w.h)
    r(-8, -79, 14, 2, terang(w.h)); r(-15, -66, 4, 10, gelap(w.h))
    if (gy.rambut === 'tebal') { r(-17, -86, 30, 8, w.h); r(-18, -78, 6, 22, w.h) }
    if (gy.rambut === 'acak') { r(-12, -87, 6, 6, w.h); r(-4, -89, 7, 8, w.h); r(4, -86, 6, 5, w.h); r(10, -70, 4, 4, w.h) }
    if (gy.rambut === 'samping') { r(4, -70, 10, 5, w.h); r(10, -66, 4, 4, w.h) }
    r(6, -66, 6, 2, gelap(w.h))
    if (o.kedip) r(6, -58, 6, 2, HITAM)
    else { r(6, -62, 6, 2, HITAM); r(6, -60, 6, 4, MATA); r(9, -58, 3, 2, gelap(MATA)); r(6, -60, 2, 2, '#ffffff') }
    r(14, -55, 2, 3, w.s); r(14, -52, 1, 1, gelap(w.s))
    sp.globalAlpha = 0.55; r(4, -53, 5, 2, '#ef8f86'); sp.globalAlpha = 1
    if (gy.jenggot) { r(-2, -56, 16, 10, w.h); r(0, -46, 12, 4, w.h); r(6, -51, 8, 2, gelap(w.h)); r(2, -54, 4, 6, gelap(w.h)) }
    r(8, -48, 5, 2, gy.jenggot ? '#9a4a3a' : '#a0524a')
    if (gy.kacamata) {
      const c = gy.kacamata === true ? HITAM : gy.kacamata
      r(4, -62, 10, 2, c); r(4, -55, 10, 2, c); r(12, -62, 2, 9, c); r(4, -62, 2, 9, c); r(-4, -60, 8, 2, c)
    }
    if (gy.topi) topiDepan(r, gy, true)
  } else {
    // Lengan dulu supaya badan menutup pangkalnya.
    const siku = o.sikap === 'ketik' && f % 2 ? 2 : 0
    if (duduk) { r(-21 - siku, -40, 7, 14, gelap(luar)); r(14 + siku, -40, 7, 14, gelap(luar)) }
    else {
      r(-20, -40 + ayun / 2, 6, 18, luar); r(-20, -22 + ayun / 2, 6, 6, w.s); r(-20, -40 + ayun / 2, 2, 18, terang(luar, 0.15))
      r(14, -40 - ayun / 2, 6, 18, gelap(luar)); r(14, -22 - ayun / 2, 6, 6, gelap(w.s))
    }
    if (belakang && (gy.rambut === 'panjang')) r(-18, -50, 36, 14, w.h)
    // Badan.
    r(-14, -42, 28, 22, luar); r(8, -42, 6, 22, gelap(luar)); r(-12, -40, 4, 18, terang(luar))
    if (gy.rok) { r(-16, -24, 32, 8, gy.rok); r(8, -24, 8, 8, gelap(gy.rok)); r(-16, -18, 32, 2, gelap(gy.rok)) }
    else r(-14, -22, 28, 2, gelap(w.p))
    if (!belakang) {
      if (gy.jaket) { r(-5, -42, 10, 20, w.t); r(-1, -40, 2, 18, gelap(w.t)); r(-8, -42, 3, 7, terang(luar)); r(5, -42, 3, 7, terang(luar)) }
      if (gy.tali) { r(-10, -42, 3, 20, gy.tali); r(7, -42, 3, 20, gy.tali); r(-10, -30, 3, 2, '#d4a017'); r(7, -30, 3, 2, '#d4a017') }
      if (gy.kerah) { r(-8, -42, 6, 4, gy.kerah); r(2, -42, 6, 4, gy.kerah); r(-6, -38, 3, 2, gy.kerah); r(3, -38, 3, 2, gy.kerah) }
      if (gy.kancing) for (const [a, b] of [[-12, -38], [-12, -32], [-12, -26], [9, -38], [9, -32], [9, -26]]) r(a, b, 2, 2, gy.kancing)
    } else if (gy.tali) { r(-8, -42, 3, 20, gy.tali); r(5, -42, 3, 20, gy.tali) }
    r(-4, -45, 8, 3, gelap(w.s))
    if (belakang) {
      r(-16, -62, 2, 6, w.s); r(14, -62, 2, 6, gelap(w.s))
      r(-14, -72, 28, 26, w.s)
      rambutBelakang(r, gy, w.h)
    } else {
      if (gy.rambut === 'panjang' || gy.rambut === 'samping') r(-17, -66, 34, 16, gelap(w.h, 0.4))
      r(-17, -62, 3, 6, w.s); r(14, -62, 3, 6, gelap(w.s))
      // Wajah.
      r(-15, -72, 30, 28, w.s); r(-14, -44, 28, 1, w.s); r(9, -72, 6, 28, gelap(w.s, 0.12)); r(-13, -45, 26, 1, gelap(w.s))
      r(-11, -66, 7, 2, gelap(w.h)); r(4, -66, 7, 2, gelap(w.h))
      if (o.kedip) { r(-11, -58, 7, 2, HITAM); r(4, -58, 7, 2, HITAM) }
      else for (const a of [-11, 4]) {
        r(a, -62, 7, 2, HITAM); r(a, -60, 7, 5, MATA); r(a, -57, 7, 2, gelap(MATA)); r(a + 2, -58, 3, 2, gelap(MATA, 0.5))
        r(a + 1, -60, 2, 2, '#ffffff'); r(a + 5, -57, 1, 1, terang(MATA, 0.6))
      }
      r(-1, -53, 2, 2, gelap(w.s))
      sp.globalAlpha = 0.55; r(-14, -52, 5, 2, '#ef8f86'); r(9, -52, 5, 2, '#ef8f86'); sp.globalAlpha = 1
      if (gy.jenggot) { r(-15, -56, 30, 10, w.h); r(-12, -46, 24, 4, w.h); r(-7, -42, 14, 2, w.h); r(-6, -51, 12, 3, gelap(w.h)); r(-10, -48, 4, 4, terang(w.h, 0.15)) }
      r(-3, -48, 6, 2, gy.jenggot ? '#9a4a3a' : '#a0524a'); r(-2, -46, 4, 1, gelap(w.s, 0.15))
      rambutDepan(r, gy, w.h)
      if (gy.kacamata) kacamataDepan(r, gy)
    }
    if (gy.topi) topiDepan(r, gy, false)
  }
  // Garis tepi gelap otomatis.
  const data = sp.getImageData(0, 0, LEBAR_SPRITE, TINGGI_SPRITE).data
  const a = (x, y) => (x < 0 || y < 0 || x >= LEBAR_SPRITE || y >= TINGGI_SPRITE ? 0 : data[(y * LEBAR_SPRITE + x) * 4 + 3])
  sp.fillStyle = '#15111c'
  for (let y = 0; y < TINGGI_SPRITE; y++) for (let x = 0; x < LEBAR_SPRITE; x++) if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) sp.fillRect(x, y, 1, 1)
}

// Penampilan tetap tiap agen (gaya karakter dari acuan Bos).
const RUPA = {
  Raka:  { gaya:{ rambut:'pendek', kacamata:true, jaket:'#7a4a2a', kerah:'#e8dcc4' }, warna:{ h:'#5a3a22', s:'#f0c09a', t:'#3f8f8a', p:'#3a3226', o:'#2a1d14' } },
  Sekar: { gaya:{ rambut:'cepol', tali:'#2a2230' }, warna:{ h:'#e0672e', s:'#f6cba6', t:'#f4efe6', p:'#2a2230', o:'#1f2937' } },
  Bayu:  { gaya:{ rambut:'pendek', jenggot:true, topi:'#c4482a', kerah:'#8c8a52' }, warna:{ h:'#b5502a', s:'#e8b48a', t:'#6f6d3c', p:'#3a3226', o:'#1f1a14' } },
  Laras: { gaya:{ rambut:'panjang', topi:'#b89a5e', topiBentuk:'bucket', kerah:'#ffffff' }, warna:{ h:'#a8442a', s:'#f6cba6', t:'#f4efe6', p:'#4a5568', o:'#5a3a22' } },
  Dewi:  { gaya:{ rambut:'samping', kerah:'#ffffff', tali:'#7a4a2a' }, warna:{ h:'#c9542a', s:'#f6cba6', t:'#e9eef2', p:'#3b3550', o:'#2a1d14' } },
  Tari:  { gaya:{ rambut:'cepol1', jepit:'#7dd3fc', rok:'#e8952a', kerah:'#fde68a' }, warna:{ h:'#e0723a', s:'#f6cba6', t:'#f2a52c', p:'#f2a52c', o:'#7a4a2a' } },
  Yoga:  { gaya:{ rambut:'acak', jaket:'#3d5a80', tali:'#7a4a2a' }, warna:{ h:'#2b1d14', s:'#f0c09a', t:'#e8e1d0', p:'#2d3550', o:'#2a1d14' } },
  Nadia: { gaya:{ rambut:'panjang', jaket:'#24212b', kancing:'#e3b341' }, warna:{ h:'#2a1f1a', s:'#e8b48a', t:'#5a4a3a', p:'#1e293b', o:'#111827' } },
  Bos:   { gaya:{ rambut:'tebal', kacamata:'#1fb5c9', jaket:'#3f7a4a', kerah:'#f4f4f0' }, warna:{ h:'#e8e4d0', s:'#f0c8a0', t:'#f4f4f0', p:'#2d3550', o:'#111827' } },
}

/** Potret dada ke atas untuk dashboard: data URL PNG, disimpan supaya cukup dilukis sekali per agen. */
const SIMPANAN_POTRET = {}
function potret(nama) {
  if (!RUPA[nama]) return null
  if (SIMPANAN_POTRET[nama]) return SIMPANAN_POTRET[nama]
  lukisSprite({ nama, ...RUPA[nama], arah: 'depan', sikap: 'diri', langkah: 0, kedip: false })
  const c = document.createElement('canvas')
  c.width = 68; c.height = 72
  c.getContext('2d').drawImage(sprite, 14, 30, 68, 72, 0, 0, 68, 72)
  return (SIMPANAN_POTRET[nama] = c.toDataURL())
}

// ---------- Tim: nama tampil + rupa pilihan Bos ----------
// ID pekerja (Raka, Sekar, rekrut1, ...) tetap; yang tampil adalah nama dari halaman Tim.
const NAMA_TIM = {}
const RUPA_BAWAAN = JSON.parse(JSON.stringify(RUPA))
let DAFTAR_TIM = []
const nm = (id) => NAMA_TIM[id] ?? id
/** Dipanggil oleh /api/tim.js sebelum skrip halaman jalan. */
function pakaiTim(daftar) {
  DAFTAR_TIM = daftar
  for (const p of daftar) {
    NAMA_TIM[p.id] = p.nama
    if (p.rupa) RUPA[p.id] = p.rupa
    else if (RUPA_BAWAAN[p.id]) RUPA[p.id] = RUPA_BAWAAN[p.id]
  }
  for (const k of Object.keys(SIMPANAN_POTRET)) delete SIMPANAN_POTRET[k]
  SIMPANAN_SPRITE.clear()
}
/** Info tampilan agen (ikon, peran, warna) untuk ID mana pun, termasuk rekrutan. */
function infoTim(id, AGEN) {
  if (AGEN[id]) return AGEN[id]
  const p = DAFTAR_TIM.find((x) => x.id === id)
  return p ? { ikon:'🧩', peran:p.peran, warna:'#5a4a7a' } : { ikon:'💬', peran:'', warna:'#3a3f4a' }
}
/** Sprite badan penuh (data URL) untuk pratinjau di halaman Tim. Tidak disimpan, karena rupanya bisa berubah. */
function tubuh(rupa) {
  lukisSprite({ nama: '_pratinjau', ...rupa, arah: 'depan', sikap: 'diri', langkah: 0, kedip: false })
  return sprite.toDataURL()
}
function potretRupa(rupa) {
  lukisSprite({ nama: '_pratinjau', ...rupa, arah: 'depan', sikap: 'diri', langkah: 0, kedip: false })
  const c = document.createElement('canvas')
  c.width = 68; c.height = 72
  c.getContext('2d').drawImage(sprite, 14, 30, 68, 72, 0, 0, 68, 72)
  return c.toDataURL()
}
