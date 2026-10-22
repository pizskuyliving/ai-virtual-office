import { tanyaClaude } from '../claude.ts'
import type { Video } from '../db.ts'
import { LATAR, Naskah, PERAGA, POSE } from '../../remotion/tipe.ts'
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
      'Setiap video harus punya sudut atau insight sendiri, bukan sekadar membacakan fakta. Variasikan latar dan pose antar adegan (latar dan pose tetap diisi untuk gaya kartun cadangan).',
      'Tulisan di layar (layar) bergaya kinetic typography: 1-4 baris pendek per adegan, 3-9 kata, diambil dari kata-kata narasi adegan itu dengan urutan yang sama. Baris pertama memakai kata pertama yang diucapkan di adegan itu. Kata KAPITAL tampil besar (kata kunci), huruf kecil tampil kecil (kata penghubung), boleh campur dalam satu baris. Tandai 1 kata terpenting dengan *bintang*. Maksimal 2 kata kapital per baris.',
      `Peraga tiap adegan (ikon/benda animasi di bawah tulisan): ${PERAGA.join(', ')}. Isi peraga_isi sesuai jenisnya: browser = "alamat/teks halaman", form = judul formulir, folder = nama folder, angka = angka dari riset (mis. "150 countries"), timeline = tahun dipisah | dari riset, checklist = 2-4 poin dipisah |, stempel = 1-2 kata (mis. FAILED), grafik = label batang dipisah |, ikon = kata singkat. Variasikan peraga, jangan pakai jenis yang sama di dua adegan berurutan. Angka dan tahun di peraga juga harus persis dari riset.`,
      'Isi foto tiap adegan dengan kata kunci pencarian foto asli di Wikimedia Commons (bahasa Inggris, 2-4 kata, benda/tempat/penemuan nyata yang disebut di adegan itu, bukan konsep abstrak), dan pilih foto_jenis sesuai isinya. Isi ikon dengan 1-3 emoji yang cocok dan berbeda dari properti.',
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
