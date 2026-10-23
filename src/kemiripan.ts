import { db, type Video } from './db.ts'
import type { Naskah } from '../remotion/tipe.ts'

// Cek kemiripan dengan video sebelumnya, tanpa AI. Tujuannya menghindari kesan "diproduksi massal
// dari satu cetakan" (kebijakan inauthentic content YouTube): pembuka, topik, dan susunan visual.
const BATAS_HOOK = 0.5
const BATAS_TOPIK = 0.6
const BATAS_VISUAL = 0.7
const JUMLAH_PEMBANDING = 30

const kata = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((k) => k.length > 2)

/** Jaccard dari pasangan kata berurutan (bigram), 0 = beda total, 1 = sama persis. */
export function miripTeks(a: string, b: string, bigram = true) {
  const pecah = (s: string) => {
    const k = kata(s)
    return new Set(bigram && k.length > 1 ? k.slice(1).map((w, i) => `${k[i]} ${w}`) : k)
  }
  const A = pecah(a)
  const B = pecah(b)
  if (!A.size || !B.size) return 0
  let sama = 0
  for (const x of A) if (B.has(x)) sama++
  return sama / (A.size + B.size - sama)
}

/** Porsi adegan yang susunan visualnya sama di urutan yang sama: peraga (gaya tipografi) atau latar+pose (gaya kartun). */
export function miripVisual(a: Naskah, b: Naskah) {
  const n = Math.max(a.adegan.length, b.adegan.length)
  const ciri = (x: Naskah['adegan'][number]) => (x.layar?.length ? `p:${x.peraga}` : `k:${x.latar}|${x.pose}`)
  let sama = 0
  for (let i = 0; i < Math.min(a.adegan.length, b.adegan.length); i++) {
    if (ciri(a.adegan[i]) === ciri(b.adegan[i])) sama++
  }
  return sama / n
}

export const hook = (n: Naskah) => n.adegan[0]?.narasi ?? ''

type Pembanding = { id: number; topik: string; naskah: Naskah }

export function videoSebelumnya(kecuali: number): Pembanding[] {
  const rows = db.prepare('SELECT id, topik, naskah FROM video WHERE naskah IS NOT NULL AND id != ? ORDER BY id DESC LIMIT ?')
    .all(kecuali, JUMLAH_PEMBANDING) as Pick<Video, 'id' | 'topik' | 'naskah'>[]
  return rows.map((r) => ({ id: r.id, topik: r.topik, naskah: JSON.parse(r.naskah!) }))
}

export type Temuan = { jenis: 'hook' | 'visual' | 'topik'; id: number; skor: number; pesan: string }

export function cekKemiripan(topik: string, n: Naskah, lain: Pembanding[]): Temuan[] {
  const temuan: Temuan[] = []
  for (const v of lain) {
    const h = miripTeks(hook(n), hook(v.naskah))
    if (h >= BATAS_HOOK) temuan.push({ jenis: 'hook', id: v.id, skor: h, pesan: `Kalimat pembuka mirip video #${v.id} ("${hook(v.naskah)}"). Buat hook dengan sudut berbeda.` })
    const t = Math.max(miripTeks(topik, v.topik, false), miripTeks(n.judul, v.naskah.judul, false))
    if (t >= BATAS_TOPIK) temuan.push({ jenis: 'topik', id: v.id, skor: t, pesan: `Topik/judul mirip video #${v.id} ("${v.naskah.judul}").` })
    const s = miripVisual(n, v.naskah)
    if (s >= BATAS_VISUAL) temuan.push({ jenis: 'visual', id: v.id, skor: s, pesan: `Susunan visual (peraga atau latar+pose) ${Math.round(s * 100)}% sama dengan video #${v.id}. Variasikan peraga, latar, dan pose.` })
  }
  // Pola cetakan: 2 kata pembuka yang sama (mis. "Tahukah kamu, ...") sudah dipakai 2 video lain atau lebih.
  const awal = (s: string) => kata(s).slice(0, 2).join(' ')
  const samaAwal = lain.filter((v) => awal(hook(v.naskah)) === awal(hook(n)))
  if (awal(hook(n)) && samaAwal.length >= 2) {
    temuan.push({ jenis: 'hook', id: samaAwal[0].id, skor: 1, pesan: `Pembuka "${awal(hook(n))} ..." sudah dipakai ${samaAwal.length} video (#${samaAwal.map((v) => v.id).join(', #')}). Buka dengan kalimat lain.` })
  }
  // Pola beruntun: 5 video terakhir dibuka dengan latar yang sama.
  const terakhir = lain.slice(0, 4).map((v) => v.naskah.adegan[0]?.latar)
  if (terakhir.length === 4 && terakhir.every((l) => l === n.adegan[0]?.latar)) {
    temuan.push({ jenis: 'visual', id: lain[0].id, skor: 1, pesan: `5 video berturut-turut dibuka di latar "${n.adegan[0].latar}". Pilih latar pembuka lain.` })
  }
  return temuan
}

/** Ringkasan untuk prompt penulis naskah: hindari pola ini. */
export function ringkasanUntukNaskah(lain: Pembanding[], jumlah = 8) {
  return lain.slice(0, jumlah).map((v) => `- #${v.id} "${v.naskah.judul}" | pembuka: "${hook(v.naskah)}" | latar: ${v.naskah.adegan.map((a) => a.latar).join('>')} | musik: ${v.naskah.musik ?? '-'}`).join('\n')
}
