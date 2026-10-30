import { useLayoutEffect, useMemo, useRef } from 'react'
import { spring, useVideoConfig } from 'remotion'
import type { HasilSet, Lensa } from './Set'
import type { Lukisan } from './tipe'

// Adegan yang digambar agen Pelukis (SVG) untuk satu shot. Pelukis menandai lapisan dengan atribut:
//   data-masuk = pop | jatuh | naik | geser-kiri | geser-kanan | tumbuh | isi | gambar | pudar
//   data-kata  = nomor kata narasi shot saat lapisan muncul (sinkron dengan suara)
//   data-hilang = nomor kata saat lapisan menghilang
//   data-gerak = melayang | putar | putar-lambat | goyang | denyut | getar | ayun | kedip | arus | naik-turun
//   data-pusat = "x,y" titik putar/skala (koordinat 1080x1920), bawaan: tengah lapisan
// Kode ini tidak punya gambar sendiri: hanya menggerakkan lapisan sesuai tanda dari Pelukis.

type Tanda = { el: SVGGraphicsElement; masuk?: string; kata?: number; hilang?: number; gerak?: string; urut: number; panjang?: number[] }

const jepit = (x: number) => Math.max(0, Math.min(1, x))

function siapkan(akar: SVGGElement): Tanda[] {
  const hasil: Tanda[] = []
  let urut = 0
  for (const asli of Array.from(akar.querySelectorAll<SVGGraphicsElement>('[data-masuk],[data-gerak],[data-hilang]'))) {
    let el = asli
    // Transform CSS menimpa atribut transform milik Pelukis, jadi lapisan yang punya transform dibungkus dulu.
    if (asli.hasAttribute('transform')) {
      const bungkus = document.createElementNS('http://www.w3.org/2000/svg', 'g')
      for (const a of ['data-masuk', 'data-kata', 'data-hilang', 'data-gerak', 'data-pusat']) {
        const v = asli.getAttribute(a)
        if (v !== null) {
          bungkus.setAttribute(a, v)
          asli.removeAttribute(a)
        }
      }
      asli.parentNode?.insertBefore(bungkus, asli)
      bungkus.appendChild(asli)
      el = bungkus
    }
    const d = el.dataset
    const pusat = d.pusat?.split(',').map(Number)
    if (pusat?.length === 2 && pusat.every(Number.isFinite)) {
      el.style.transformBox = 'view-box'
      el.style.transformOrigin = `${pusat[0]}px ${pusat[1]}px`
    } else {
      el.style.transformBox = 'fill-box'
      el.style.transformOrigin = d.masuk === 'tumbuh' || d.masuk === 'isi' ? 'center bottom' : d.gerak === 'ayun' ? 'center top' : 'center'
    }
    const t: Tanda = { el, masuk: d.masuk, kata: d.kata ? Number(d.kata) : undefined, hilang: d.hilang ? Number(d.hilang) : undefined, gerak: d.gerak, urut: d.masuk && d.kata === undefined ? urut++ : 0 }
    if (d.masuk === 'gambar') {
      t.panjang = Array.from(el.querySelectorAll<SVGGeometryElement>('path,line,polyline,circle,rect,ellipse,polygon')).map((g) => {
        try {
          return g.getTotalLength()
        } catch {
          return 0
        }
      })
    }
    hasil.push(t)
  }
  return hasil
}

/** Batas aman kiri/kanan (koordinat 1080x1920): kamera memperbesar sampai ~1,08 kali dan memotong tepi layar. */
const TEPI_KIRI = 80
const TEPI_KANAN = 1000

const NS = 'http://www.w3.org/2000/svg'
type Kotak = { x1: number; x2: number; y1: number; y2: number }
const lebar = (k: Kotak) => k.x2 - k.x1
const luas = (k: Kotak) => (k.x2 - k.x1) * (k.y2 - k.y1)

/** Matriks dari koordinat lokal `el` ke koordinat akar (1080x1920), termasuk transform semua induknya. */
function keAkar(el: SVGGraphicsElement, akar: SVGGElement) {
  const a = akar.getScreenCTM()
  const m = el.getScreenCTM()
  return a && m ? a.inverse().multiply(m) : null
}

/** Kotak pembatas `el` di koordinat akar, atau null kalau tidak bisa diukur. */
function kotak(el: SVGGraphicsElement, akar: SVGGElement): Kotak | null {
  try {
    const b = el.getBBox()
    const m = keAkar(el, akar)
    if (!m || (!b.width && !b.height)) return null
    const xs: number[] = []
    const ys: number[] = []
    for (const [x, y] of [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]) {
      xs.push(m.a * x + m.c * y + m.e)
      ys.push(m.b * x + m.d * y + m.f)
    }
    return { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) }
  } catch {
    return null
  }
}

const BENTUK = 'rect,path,circle,ellipse,polygon,polyline,line'
const grafis = (el: Element | null): el is SVGGraphicsElement => !!el && el instanceof SVGGraphicsElement && el.tagName.toLowerCase() !== 'svg' && el.tagName.toLowerCase() !== 'defs'

/**
 * Jaring pengaman untuk gambar Pelukis. Setiap tulisan (label, kartu, angka) dicari "unitnya": grup terbesar
 * di sekitarnya yang masih lebih sempit dari batas aman, ditambah bentuk pendamping yang menempel (pil latar,
 * garis penunjuk) walaupun Pelukis menaruhnya sebagai saudara, bukan di grup yang sama. Unit yang keluar dari
 * batas aman digeser masuk utuh. QC VID-34/35: label di grup selebar layar atau pil yang terpisah dari
 * tulisannya dulu tidak ikut digeser.
 * Mengembalikan tulisan dan latar kecilnya, supaya bisa ditaruh di lapisan atas tokoh.
 */
function rapikanTepi(akar: SVGGElement): SVGGraphicsElement[] {
  const unit: SVGGraphicsElement[] = []
  for (const teks of Array.from(akar.querySelectorAll<SVGGraphicsElement>('text'))) {
    if (unit.some((u) => u.contains(teks))) continue
    let el: SVGGraphicsElement = teks
    for (let induk = el.parentElement; grafis(induk) && induk !== akar; induk = induk.parentElement) {
      const k = kotak(induk, akar)
      if (!k || lebar(k) > TEPI_KANAN - TEPI_KIRI) break
      el = induk
    }
    // Unit yang lebih kecil di dalam unit ini sudah tercakup.
    for (let i = unit.length - 1; i >= 0; i--) if (el.contains(unit[i])) unit.splice(i, 1)
    unit.push(el)
  }
  const depan: SVGGraphicsElement[] = []
  const catatan: Unit[] = []
  for (const el of unit) {
    const k = kotak(el, akar)
    if (!k) continue
    // Pendamping: saudara tanpa tulisan yang menempel pada unit dan tidak jauh lebih besar darinya.
    const anggota: SVGGraphicsElement[] = [el]
    for (const sdr of Array.from(el.parentElement?.children ?? [])) {
      if (sdr === el || !grafis(sdr) || sdr.querySelector('text') || unit.includes(sdr)) continue
      const ks = kotak(sdr, akar)
      if (!ks || lebar(ks) > TEPI_KANAN - TEPI_KIRI || luas(ks) > Math.max(3 * luas(k), 40_000)) continue
      if (ks.x2 < k.x1 - 24 || ks.x1 > k.x2 + 24 || ks.y2 < k.y1 - 24 || ks.y1 > k.y2 + 24) continue
      anggota.push(sdr)
    }
    const semua = anggota.map((a) => kotak(a, akar)).filter((x): x is Kotak => !!x)
    const x1 = Math.min(...semua.map((x) => x.x1))
    const x2 = Math.max(...semua.map((x) => x.x2))
    const dx = x2 - x1 > TEPI_KANAN - TEPI_KIRI ? 0 : x1 < TEPI_KIRI ? TEPI_KIRI - x1 : x2 > TEPI_KANAN ? TEPI_KANAN - x2 : 0
    // Geseran dalam koordinat induk (induk bisa berskala).
    const induk = el.parentElement as SVGGraphicsElement | null
    const m = induk && grafis(induk) ? keAkar(induk, akar) : null
    const sx = m && Math.abs(m.a) > 0.01 ? m.a : 1
    const sy = m && Math.abs(m.d) > 0.01 ? m.d : 1
    const pembungkus = anggota.map((a) => {
      const g = document.createElementNS(NS, 'g')
      a.parentNode?.insertBefore(g, a)
      g.appendChild(a)
      if (dx) g.setAttribute('transform', `translate(${(dx / sx).toFixed(1)} 0)`)
      return g
    })
    const y1 = Math.min(...semua.map((x) => x.y1))
    const y2 = Math.max(...semua.map((x) => x.y2))
    catatan.push({ anggota, pembungkus, dx, sx, sy, kotak: { x1: x1 + dx, x2: x2 + dx, y1, y2 } })
    // Lapisan atas: tulisan unit ini plus bentuk kecil yang menjadi latarnya (pil, kotak label). Benda besar seperti
    // jam atau papan tetap di belakang tokoh, hanya tulisannya yang naik.
    const teks = anggota.flatMap((a) => (a.tagName.toLowerCase() === 'text' ? [a] : Array.from(a.querySelectorAll<SVGGraphicsElement>('text'))))
    const kt = teks.map((x) => kotak(x, akar)).filter((x): x is Kotak => !!x)
    if (!kt.length) continue
    const kb = { x1: Math.min(...kt.map((x) => x.x1)), x2: Math.max(...kt.map((x) => x.x2)), y1: Math.min(...kt.map((x) => x.y1)), y2: Math.max(...kt.map((x) => x.y2)) }
    depan.push(...teks)
    for (const a of anggota) {
      const bentuk = a.matches(BENTUK) ? [a] : Array.from(a.querySelectorAll<SVGGraphicsElement>(BENTUK))
      for (const b of bentuk) {
        const kk = kotak(b, akar)
        if (!kk || luas(kk) > 2.5 * luas(kb) + 4000) continue
        if (kk.x2 < kb.x1 - 12 || kk.x1 > kb.x2 + 12 || kk.y2 < kb.y1 - 12 || kk.y1 > kb.y2 + 12) continue
        depan.push(b)
      }
    }
  }
  jauhkan(akar, catatan)
  return depan
}

type Unit = { anggota: SVGGraphicsElement[]; pembungkus: SVGGElement[]; dx: number; sx: number; sy: number; kotak: Kotak }
const tumpang = (a: Kotak, b: Kotak, sela = 8) => a.x1 < b.x2 + sela && b.x1 < a.x2 + sela && a.y1 < b.y2 + sela && b.y1 < a.y2 + sela
const memuat = (luar: Kotak, dalam: Kotak) => luar.x1 <= dalam.x1 && luar.x2 >= dalam.x2 && luar.y1 <= dalam.y1 && luar.y2 >= dalam.y2

/**
 * Label yang tertimpa ikon atau label lain digeser naik/turun secukupnya (maks 180 px). QC VID-38: ikon kalender
 * muncul di atas ujung caption "DAYS". Tulisan yang sengaja ditaruh DI ATAS sebuah benda (angka di muka jam,
 * label di papan) tidak dihitung, begitu juga lapisan yang memakai data-hilang (bergantian, tidak tampil bersamaan).
 */
function jauhkan(akar: SVGGElement, unit: Unit[]) {
  const milikUnit = (el: Element) => unit.some((u) => u.anggota.some((a) => a.contains(el) || el.contains(a)))
  const rintangan: { kotak: Kotak; el: Element }[] = []
  for (const el of Array.from(akar.querySelectorAll<SVGGraphicsElement>('[data-masuk],[data-gerak]'))) {
    if (!grafis(el) || el.querySelector('text') || milikUnit(el) || el.closest('[data-hilang]')) continue
    const k = kotak(el, akar)
    if (!k || luas(k) < 1500 || luas(k) > 0.12 * 1080 * 1920 || lebar(k) > 600) continue
    rintangan.push({ kotak: k, el })
  }
  const sudah: Kotak[] = []
  for (const u of unit) {
    const b = u.kotak
    const hilang = u.anggota.some((a) => a.closest('[data-hilang]'))
    const hindari = [...(hilang ? [] : rintangan.filter((r) => !memuat(r.kotak, b)).map((r) => r.kotak)), ...sudah]
    const geser = (dy: number) => ({ ...b, y1: b.y1 + dy, y2: b.y2 + dy })
    const bebas = (dy: number) => {
      const k = geser(dy)
      return k.y1 >= 120 && k.y2 <= 1800 && !hindari.some((h) => tumpang(h, k))
    }
    let dy = 0
    if (!bebas(0)) {
      const calon = hindari.filter((h) => tumpang(h, b)).flatMap((h) => [h.y2 - b.y1 + 14, h.y1 - b.y2 - 14])
      dy = calon.filter((d) => Math.abs(d) <= 180 && bebas(d)).sort((a, c) => Math.abs(a) - Math.abs(c))[0] ?? 0
    }
    if (dy) for (const g of u.pembungkus) g.setAttribute('transform', `translate(${(u.dx / u.sx).toFixed(1)} ${(dy / u.sy).toFixed(1)})`)
    if (!hilang) sudah.push(geser(dy))
  }
}

/**
 * Gambar lama (sebelum perbaikan pembersih SVG): id berkutip tunggal tidak diberi awalan, padahal url(#...)
 * sudah, sehingga gradien dan clipPath tidak ketemu dan latar jadi hitam. Diperbaiki saat render, supaya
 * Render ulang cukup untuk video yang sudah jadi.
 */
function perbaikiId(svg: string) {
  const awalan = svg.match(/url\(#(v\d+s\d+)-/)?.[1]
  if (!awalan) return svg
  return svg.replace(/\sid\s*=\s*'([^']+)'/g, (asli, id: string) => (id.startsWith(`${awalan}-`) ? asli : ` id='${awalan}-${id}'`))
}

function gerakan(jenis: string | undefined, t: number) {
  switch (jenis) {
    case 'melayang': return `translateY(${Math.sin(t * 2) * 12}px)`
    case 'putar': return `rotate(${t * 90}deg)`
    case 'putar-lambat': return `rotate(${t * 18}deg)`
    case 'goyang': return `rotate(${Math.sin(t * 3) * 6}deg)`
    case 'denyut': return `scale(${1 + 0.06 * Math.sin(t * 5)})`
    case 'getar': return `translate(${Math.sin(t * 41) * 5}px, ${Math.cos(t * 33) * 4}px)`
    case 'ayun': return `rotate(${Math.sin(t * 2.2) * 14}deg)`
    case 'arus': return `translateX(${Math.sin(t * 0.7) * 45}px)`
    case 'naik-turun': return `translateY(${Math.sin(t * 1.6) * 34}px)`
    default: return ''
  }
}

/**
 * lapis: 'semua' = gambar utuh; 'belakang' = tanpa tulisan (di belakang tokoh); 'atas' = hanya tulisan dan
 * pendampingnya, digambar di atas tokoh supaya label tidak tertutup badan atau lengan (QC VID-35).
 */
export function AdeganLukisan({ lukisan, t, waktuKata, nomor, lapis = 'semua' }: { lukisan: Lukisan; t: number; waktuKata: number[]; nomor: number; lapis?: 'semua' | 'belakang' | 'atas' }) {
  const { fps } = useVideoConfig()
  const akar = useRef<SVGGElement>(null)
  const tanda = useRef<{ svg: string; daftar: Tanda[] } | null>(null)
  const html = useMemo(() => ({ __html: perbaikiId(lukisan.svg) }), [lukisan.svg])

  useLayoutEffect(() => {
    if (!akar.current) return
    if (tanda.current?.svg !== lukisan.svg) {
      const tulisan = rapikanTepi(akar.current)
      if (lapis === 'atas') {
        akar.current.style.visibility = 'hidden'
        for (const g of tulisan) g.style.visibility = 'visible'
      } else if (lapis === 'belakang') for (const g of tulisan) g.style.visibility = 'hidden'
      tanda.current = { svg: lukisan.svg, daftar: siapkan(akar.current) }
    }
    const kapan = (n: number | undefined) => (n === undefined ? undefined : waktuKata[Math.max(0, Math.min(waktuKata.length - 1, n))] ?? 0)
    for (const x of tanda.current.daftar) {
      // Lapisan tanpa nomor kata muncul bergiliran di awal shot, tidak serentak.
      // Shot pertama = frame pertama video: lapisan tanpa nomor kata langsung tampil (hook harus terbaca di frame 0).
      const mulai = kapan(x.kata) ?? (nomor === 0 ? -5 : Math.min(0.9, 0.1 + x.urut * 0.14))
      const dt = t - mulai
      let tr = ''
      let op = 1
      if (x.masuk) {
        if (dt < 0) op = 0
        else {
          const lentur = x.masuk === 'jatuh' ? { damping: 8, mass: 0.7 } : { damping: 12, mass: 0.55 }
          const p = spring({ frame: dt * fps, fps, config: lentur })
          const halus = jepit(dt / 1.4)
          if (x.masuk === 'pop') tr = `scale(${p})`
          else if (x.masuk === 'jatuh') tr = `translateY(${(1 - p) * -900}px)`
          else if (x.masuk === 'naik') tr = `translateY(${(1 - p) * 600}px)`
          else if (x.masuk === 'geser-kiri') tr = `translateX(${(1 - p) * -1000}px)`
          else if (x.masuk === 'geser-kanan') tr = `translateX(${(1 - p) * 1000}px)`
          else if (x.masuk === 'tumbuh') tr = `scaleY(${p})`
          else if (x.masuk === 'isi') tr = `scaleY(${1 - (1 - halus) ** 3})`
          if (x.masuk === 'pudar' || x.masuk === 'pop') op = jepit(dt / 0.25)
          if (x.masuk === 'gambar' && x.panjang) {
            const q = jepit(dt / 1.1)
            Array.from(x.el.querySelectorAll<SVGGeometryElement>('path,line,polyline,circle,rect,ellipse,polygon')).forEach((g, i) => {
              const L = x.panjang![i] || 0
              if (!L) return
              g.style.strokeDasharray = `${L}`
              g.style.strokeDashoffset = `${L * (1 - q)}`
            })
          }
        }
      }
      const hilang = kapan(x.hilang)
      if (hilang !== undefined && t >= hilang) {
        const q = jepit((t - hilang) / 0.3)
        op *= 1 - q
        tr += ` scale(${1 - 0.3 * q})`
      }
      // Gerak terus-menerus mulai setelah lapisan selesai masuk.
      if (x.gerak) tr += ` ${gerakan(x.gerak, Math.max(0, t - mulai))}`
      x.el.style.transform = tr.trim()
      x.el.style.opacity = String(op)
    }
  })
  return <g ref={akar} key={nomor} dangerouslySetInnerHTML={html} />
}

/** Bungkus adegan Pelukis sebagai set panggung: tokoh berdiri di garis lantai yang ditentukan Pelukis. */
export function setLukisan(lukisan: Lukisan, isi: React.ReactNode): HasilSet {
  const lensa: Lensa = { f: 900, hx: 540, hy: 900 }
  const Z = 3.3
  const lantaiY = ((Math.max(1100, Math.min(1800, lukisan.lantai || 1560)) - lensa.hy) * Z) / lensa.f
  return { lensa, belakang: isi, depan: null, lantai: () => lantaiY, tempat: [{ X: -0.95, Z: 3.4 }, { X: 0, Z }, { X: 0.95, Z: 3.45 }], langit: [lukisan.kamera?.x ?? 540, lukisan.kamera?.y ?? 960] }
}
