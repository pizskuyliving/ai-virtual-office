import { db } from './db.ts'
import type { Naskah } from '../remotion/tipe.ts'
import type { NaskahCerita } from '../remotion/cerita/tipe.ts'

// Tiga format video hidup berdampingan: 'cerita' (cerita pilihan, penonton jadi tokoh), 'tipografi'
// (teks kinetik + peraga + foto), dan 'bedah' (Bedah Topik: naskah tipografi bertanda format 'bedah', objek
// topik digambar baru oleh Pelukis per video). Format dipilih Bos di dashboard dan berlaku untuk naskah
// yang ditulis setelahnya. Naskah lama tetap dirender dengan formatnya sendiri, dikenali dari bentuk JSON-nya.

export type Format = 'cerita' | 'tipografi' | 'bedah'
export const FORMAT: Format[] = ['cerita', 'tipografi', 'bedah']
export const NAMA_FORMAT: Record<Format, string> = { cerita: 'cerita pilihan', tipografi: 'tipografi', bedah: 'Bedah Topik' }

db.exec('CREATE TABLE IF NOT EXISTS setelan (kunci TEXT PRIMARY KEY, nilai TEXT NOT NULL)')

export function formatAktif(): Format {
  const r = db.prepare("SELECT nilai FROM setelan WHERE kunci = 'format'").get() as { nilai: string } | undefined
  return FORMAT.find((f) => f === r?.nilai) ?? 'cerita'
}

/** Format satu video: yang ditetapkan saat topiknya masuk (jadwal per format), atau format bawaan dashboard. */
export function formatVideo(v: { format?: string | null }): Format {
  return FORMAT.find((f) => f === v.format) ?? formatAktif()
}

export const adalahFormat = (x: unknown): x is Format => FORMAT.includes(x as Format)

export function aturFormat(f: Format) {
  db.prepare("INSERT INTO setelan (kunci, nilai) VALUES ('format', ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai").run(f)
}

export type NaskahApaPun = Naskah | NaskahCerita
export const adalahCerita = (n: NaskahApaPun): n is NaskahCerita => Array.isArray((n as NaskahCerita).shot)

/** Narasi per bagian (adegan atau shot), dalam urutan dibaca. */
export const narasiDari = (n: NaskahApaPun): string[] => (adalahCerita(n) ? n.shot.map((s) => s.narasi) : n.adegan.map((a) => a.narasi))

export const jumlahKata = (n: NaskahApaPun) => narasiDari(n).join(' ').split(/\s+/).filter(Boolean).length

/** Kalimat pembuka (untuk cek kemiripan). Format cerita: hook layar + narasi pertama. */
export const hookDari = (n: NaskahApaPun) => (adalahCerita(n) ? `${n.hook_layar} ${n.shot[0]?.narasi ?? ''}` : n.adegan[0]?.narasi ?? '')

/** Ciri visual per bagian, untuk cek susunan visual yang berulang. */
export const ciriVisual = (n: NaskahApaPun): string[] =>
  adalahCerita(n) ? n.shot.map((s) => `c:${s.set}|${s.set === 'alam' || s.set === 'angkasa' ? s.varian : n.era}`) : n.adegan.map((a) => (a.layar?.length ? `p:${a.peraga}` : `k:${a.latar}|${a.pose}`))

/** Latar pembuka (untuk pola beruntun). */
export const latarPembuka = (n: NaskahApaPun) => (adalahCerita(n) ? `${n.shot[0]?.set}` : n.adegan[0]?.latar)

/**
 * Revisi naskah yang sudah ada: kirim naskah lama dan minta perubahan sekecil mungkin. Dulu naskah ditulis ulang
 * dari nol, jadi kesalahan yang diminta QC hilang tapi detail karangan baru muncul di tempat lain dan QC menolak lagi.
 * Durasi kurang/lebih dan kemiripan tetap boleh mengubah banyak, karena memang itu yang diminta.
 */
export function arahanRevisi(v: { naskah: string | null; catatan: string | null }) {
  if (!v.naskah || !v.catatan) return ''
  return `\n\nNaskah sebelumnya:\n${v.naskah}\n\nREVISI: kembalikan naskah lengkap dengan perubahan sekecil mungkin. Perbaiki tepat bagian yang disebut catatan, dengan cara yang disarankan kalau ada. Bagian lain (narasi, shot, visual, hud, angka, kartu fakta) tetap sama persis kecuali catatan meminta menambah/memendekkan narasi atau mengganti struktur. Jangan menambah angka, tahun, nama, atau tempat baru.`
}
