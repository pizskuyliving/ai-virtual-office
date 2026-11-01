import type { Lukisan, NaskahCerita } from './tipe'

// Posisi tulisan di SVG Pelukis. Dipakai renderer (subtitle menghindari label) dan agen Pelukis
// (label yang jatuh di zona teks video digambar ulang). Tanpa import Node supaya aman di bundel Remotion.

export type Teks = { x: number; y: number; teks: string }

/**
 * Posisi mutlak tiap <text>/<tspan> yang bisa dihitung. Hanya translate() yang diikuti; grup dengan
 * scale/rotate/matrix dilewati supaya tidak ada laporan palsu.
 */
export function posisiTeks(svg: string): Teks[] {
  const hasil: Teks[] = []
  const tumpuk: ({ x: number; y: number } | null)[] = [{ x: 0, y: 0 }]
  const re = /<(\/?)([a-zA-Z]+)\b([^>]*?)(\/?)>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(svg))) {
    const [, tutup, tag, atr, sendiri] = m
    if (tutup) {
      if (tumpuk.length > 1) tumpuk.pop()
      continue
    }
    const induk = tumpuk.at(-1) ?? null
    let geser: { x: number; y: number } | null = { x: 0, y: 0 }
    const tr = atr.match(/\stransform\s*=\s*["']([^"']*)["']/)
    if (tr) {
      const t = tr[1].trim().match(/^translate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?\s*\)$/)
      geser = t ? { x: Number(t[1]), y: Number(t[2] ?? 0) } : null
    }
    const sini = induk && geser ? { x: induk.x + geser.x, y: induk.y + geser.y } : null
    if ((tag === 'text' || tag === 'tspan') && sini) {
      const y = atr.match(/\sy\s*=\s*["'](-?[\d.]+)/)
      const x = atr.match(/\sx\s*=\s*["'](-?[\d.]+)/)
      const isi = svg.slice(re.lastIndex, svg.indexOf('<', re.lastIndex)).trim()
      if (y && isi) hasil.push({ x: sini.x + Number(x?.[1] ?? 0), y: sini.y + Number(y[1]), teks: isi.slice(0, 30) })
    }
    if (!sendiri) tumpuk.push(sini)
  }
  return hasil
}

/** Posisi bawaan subtitle dan calon penggantinya (px dari atas). Di bawah 1670 tertutup tulisan aplikasi Shorts. */
export const SUBTITLE_BAWAAN = 1460
const SUBTITLE_TINGGI = 120
const CALON_SUBTITLE = [SUBTITLE_BAWAAN, 1320, 1180]

/**
 * Posisi atas subtitle per shot. Label Pelukis yang jatuh di zona subtitle (QC VID-44: "208 MPH" tertutup)
 * membuat subtitle naik ke calon berikutnya yang kosong. Shot tanpa lukisan memakai posisi bawaan.
 */
export function posisiSubtitle(naskah: NaskahCerita, lukisan?: (Lukisan | null)[] | null): number[] {
  return naskah.shot.map((s, i) => {
    const l = lukisan?.[i]
    if (!l) return SUBTITLE_BAWAAN
    // Kamera Pelukis mendorong pelan (zoom 1,00-1,08) ke titik fokus, jadi posisi di layar sedikit bergeser.
    const fy = l.kamera?.y ?? 960
    const zoom = Math.min(1.08, Math.max(1, l.kamera?.zoom ?? 1.05))
    // y teks = garis dasar huruf; kapsul label menjulur kira-kira 90 px di atas dan 45 px di bawahnya.
    const halang: [number, number][] = posisiTeks(l.svg).map((t) => {
      const y = fy + (t.y - fy) * zoom
      return [y - 90, y + 45]
    })
    if (s.angka) {
      const atas = i === 0 || s.fakta ? 560 : 330
      halang.push([atas, atas + 300])
    }
    const tabrak = (top: number) => halang.filter(([a, b]) => a < top + SUBTITLE_TINGGI && b > top - 10).length
    let terbaik = CALON_SUBTITLE[0]
    let skor = Infinity
    for (const c of CALON_SUBTITLE) {
      const n = tabrak(c)
      if (n < skor) [terbaik, skor] = [c, n]
      if (n === 0) break
    }
    return terbaik
  })
}
