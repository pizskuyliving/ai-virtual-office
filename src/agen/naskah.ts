import { tanyaClaude } from '../claude.ts'
import type { Video } from '../db.ts'
import { LATAR, Naskah, POSE } from '../../remotion/tipe.ts'
import { bacaGaya } from '../gaya.ts'
import { aturanBahasa, aturanTema } from '../bahasa.ts'
import { ringkasanUntukNaskah, videoSebelumnya } from '../kemiripan.ts'

const MAKS_KATA = 130

export async function agenNaskah(v: Video) {
  const sebelumnya = ringkasanUntukNaskah(videoSebelumnya(v.id))
  const naskah = await tanyaClaude({
    sistem: [
      'Kamu penulis naskah YouTube Shorts yang santai, jelas, dan bikin penasaran.',
      aturanBahasa(),
      aturanTema(),
      'Hook di kalimat pertama (maksimal 2 detik). Total narasi 90-120 kata (hitung!). 5-7 adegan, tiap narasi 1-2 kalimat pendek.',
      'Hanya pakai fakta dari daftar fakta riset. Setiap angka, tahun, nama, dan tempat di narasi harus persis sama dengan riset. Jangan menambah detail, dialog, atau angka yang tidak ada di riset, dan jangan memakai apa pun dari kolom mitos kecuali untuk membantahnya. Akhiri dengan kalimat penutup yang membuat orang ingin menonton lagi.',
      `Latar yang tersedia: ${LATAR.join(', ')}. Pose tokoh: ${POSE.join(', ')}.`,
      'Pilih suasana tiap adegan sesuai isinya (kamera dan efek suara mengikutinya): kejutan hanya untuk fakta yang benar-benar mengejutkan, sisanya variasikan. Pilih satu musik yang cocok untuk seluruh video.',
      'Setiap video harus punya sudut atau insight sendiri, bukan sekadar membacakan fakta. Variasikan latar dan pose antar adegan.',
      'Isi ilustrasi tiap adegan dengan deskripsi gambar latar yang spesifik untuk cerita ini (tempat, era, benda), dalam bahasa Inggris, tanpa orang dan tanpa tulisan.',
      sebelumnya && `\nVideo sebelumnya. Jangan memakai pembuka, struktur, atau urutan latar yang mirip:\n${sebelumnya}`,
      bacaGaya() && `\nAturan gaya dari Bos (wajib diikuti):\n${bacaGaya()}`,
    ].filter(Boolean).join('\n'),
    pesan: `Topik: ${v.topik}\n\nRiset:\n${v.riset}\n\nCatatan revisi dari QC/Bos (jika ada): ${v.catatan ?? '-'}`,
    skema: Naskah,
  })
  // Dicek di kode, bukan dipercaya begitu saja: naskah terlalu panjang = video lewat 60 detik.
  const jumlah = naskah.adegan.map((a) => a.narasi).join(' ').split(/\s+/).length
  if (jumlah > MAKS_KATA) throw new Error(`Naskah ${jumlah} kata, maksimal ${MAKS_KATA}. Tulis ulang lebih ringkas.`)
  return { naskah: JSON.stringify(naskah), catatan: null, tahap: 'suara' }
}
