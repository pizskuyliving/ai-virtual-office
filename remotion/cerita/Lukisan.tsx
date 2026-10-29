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

/**
 * Jaring pengaman untuk gambar Pelukis: lapisan berisi tulisan (label, kartu, angka) yang keluar dari batas aman
 * digeser masuk utuh, termasuk garis penunjuknya. Lapisan selebar layar (latar) dibiarkan.
 */
function rapikanTepi(akar: SVGGElement) {
  const lapisan = new Set<SVGGraphicsElement>()
  for (const teks of Array.from(akar.querySelectorAll('text'))) {
    let el: Element | null = teks
    while (el && el.parentElement && el.parentElement.tagName.toLowerCase() !== 'svg') el = el.parentElement
    if (el && el !== akar && el.tagName.toLowerCase() !== 'svg') lapisan.add(el as SVGGraphicsElement)
  }
  for (const el of lapisan) {
    // Dibungkus dulu supaya ukuran yang terbaca sudah termasuk atribut transform milik lapisan itu sendiri.
    const geser = document.createElementNS('http://www.w3.org/2000/svg', 'g')
    el.parentNode?.insertBefore(geser, el)
    geser.appendChild(el)
    let k: DOMRect
    try {
      k = geser.getBBox()
    } catch {
      continue
    }
    if (!k.width || k.width > TEPI_KANAN - TEPI_KIRI) continue
    const dx = k.x < TEPI_KIRI ? TEPI_KIRI - k.x : k.x + k.width > TEPI_KANAN ? TEPI_KANAN - (k.x + k.width) : 0
    if (dx) geser.setAttribute('transform', `translate(${dx.toFixed(1)} 0)`)
  }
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

export function AdeganLukisan({ lukisan, t, waktuKata, nomor }: { lukisan: Lukisan; t: number; waktuKata: number[]; nomor: number }) {
  const { fps } = useVideoConfig()
  const akar = useRef<SVGGElement>(null)
  const tanda = useRef<{ svg: string; daftar: Tanda[] } | null>(null)
  const html = useMemo(() => ({ __html: lukisan.svg }), [lukisan.svg])

  useLayoutEffect(() => {
    if (!akar.current) return
    if (tanda.current?.svg !== lukisan.svg) {
      rapikanTepi(akar.current)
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
