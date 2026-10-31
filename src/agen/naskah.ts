import { catat, type Video } from '../db.ts'
import { cekKemiripan, videoSebelumnya } from '../kemiripan.ts'
import { adalahCerita } from '../format.ts'
import { agenNaskahCerita } from './naskah-cerita.ts'
import { bisaUlang, faktaGagal, periksaIsi, ulang } from './qc.ts'

// Tulis ulang di tahap ini kalau cek isi menolak. Lebih murah daripada ditolak QC akhir setelah suara dan gambar jadi.
const MAKS_TULIS_ULANG = 1

/**
 * Sekar menulis naskah, lalu Tari langsung memeriksanya (kemiripan di kode, fakta dan mutu oleh Claude) sebelum
 * Suara dan Pelukis bekerja. Naskah yang ditolak ditulis ulang di sini, jadi suara dan gambar hanya dibuat sekali.
 */
export async function agenNaskah(v: Video) {
  let hasil = await tulisNaskah(v)
  for (let i = 0; ; i++) {
    const temuan = cekKemiripan(v.topik, JSON.parse(hasil.naskah), videoSebelumnya(v.id)).filter((t) => t.jenis !== 'topik')
    const p = temuan.length
      ? { lolos: false, kembali_ke: 'naskah' as const, fakta_salah: false, catatan: `kemiripan: ${temuan.map((t) => t.pesan).join(' ')}` }
      : await periksaIsi(v, hasil.naskah)
    if (p.lolos) return hasil
    // Fakta riset yang salah tidak bisa diperbaiki penulis: kembali ke Raka selama jatahnya ada.
    if (p.kembali_ke === 'riset') {
      if (bisaUlang(v, 'isi')) return ulang(v, 'isi', { tahap: 'riset', revisi: v.revisi + 1, catatan: `QC: ${p.catatan}` })
      return faktaGagal(v, p.catatan)
    }
    // Jatah habis: fakta yang masih salah menghentikan video sebelum suara dibuat; masalah mutu diteruskan
    // dan QC akhir memakai hasil cek ini untuk catatan Bos.
    if (i >= MAKS_TULIS_ULANG) return p.fakta_salah ? faktaGagal(v, p.catatan) : hasil
    catat(v.id, 'Sekar', `tulis ulang sebelum suara (${i + 1}/${MAKS_TULIS_ULANG}): ${p.catatan}`.slice(0, 600))
    hasil = await tulisNaskah({ ...v, naskah: hasil.naskah, catatan: [v.catatan, `QC: ${p.catatan}`].filter(Boolean).join(' ') })
  }
}

/** Semua naskah baru memakai format cerita. Naskah lama berformat lain ditulis ulang dari nol sebagai cerita. */
function tulisNaskah(v: Video) {
  const lama = v.naskah ? JSON.parse(v.naskah) : null
  return agenNaskahCerita(lama && !adalahCerita(lama) ? { ...v, naskah: null } : v)
}
