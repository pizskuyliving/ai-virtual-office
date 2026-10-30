import { tanyaClaude } from '../claude.ts'
import { catat, type Video } from '../db.ts'
import { LATAR, Naskah, PERAGA, POSE } from '../../remotion/tipe.ts'
import { bacaGaya } from '../gaya.ts'
import { aturanBahasa, aturanNarasi, aturanTema } from '../bahasa.ts'
import { cekKemiripan, ringkasanUntukNaskah, videoSebelumnya } from '../kemiripan.ts'
import { cekAngkaLayar, rapikanTahun } from '../konsisten.ts'
import { adalahCerita, arahanRevisi, formatVideo } from '../format.ts'
import { agenNaskahCerita } from './naskah-cerita.ts'
import { bisaUlang, faktaGagal, periksaIsi, ulang } from './qc.ts'

// Durasi video 60-90 detik (keputusan Bos 28 Okt 2026): sekitar 140-175 kata narasi ditambah kartu penutup.
// Durasi sebenarnya dicek lagi di tahap Suara setelah narasi dibacakan.
const MIN_KATA = 130
const MAKS_KATA = 185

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

async function tulisNaskah(v: Video) {
  // Revisi naskah lama tetap di formatnya sendiri; naskah baru mengikuti format pilihan Bos di dashboard.
  const lama = v.naskah ? JSON.parse(v.naskah) : null
  const format = lama ? (adalahCerita(lama) ? 'cerita' : lama.format === 'bedah' ? 'bedah' : 'tipografi') : formatVideo(v)
  if (format === 'cerita') return agenNaskahCerita(v)
  const bedah = format === 'bedah'
  const sebelumnya = ringkasanUntukNaskah(videoSebelumnya(v.id))
  const sistem = [
      'Kamu penulis naskah YouTube Shorts yang santai, jelas, dan bikin penasaran.',
      aturanBahasa(),
      aturanNarasi(),
      aturanTema(),
      'Panjang: total narasi 140-175 kata (hitung!), 8-11 adegan, tiap narasi 1-2 kalimat pendek. Video jadi 60-90 detik, jadi isi dengan fakta riset yang membangun cerita, bukan pengulangan atau basa-basi. Taruh "mini hook" (pertanyaan atau angka baru) kira-kira tiap 15 detik supaya penonton tidak swipe. Buang detail yang tidak membuat penasaran (tanggal lengkap, nama kota, nama orang sampingan) kecuali itu inti kejutannya.',
      'Hook (adegan 1, maksimal 10 kata, selesai dalam 2-3 detik): langsung berisi kontras atau klaim paling mengejutkan dari riset, bukan pengantar. Contoh pola: "X wanted A. We got B because of Y." atau "Z was never meant to exist." Diam-diam tulis 3 hook, pilih yang paling bikin orang berhenti scroll. Baris layar pertama adegan 1 harus kata kunci KAPITAL besar, bukan kata penghubung. Seluruh tulisan layar adegan 1 tampil utuh sejak frame pertama dan dibaca orang TANPA suara sebelum memutuskan menggeser: susun barisnya sebagai satu klaim lengkap yang bikin penasaran (mis. "you say HELLO / because of *EDISON*"), bukan potongan kalimat. Jangan buka dengan tahun, nama orang yang tidak dikenal, atau kata pengantar seperti In/So/Did you know.',
      'Sudut pandang: ajak penonton masuk ke cerita dengan "you" kalau cocok ("You pick up the phone and say hello. That word was a fight."), seolah dia yang mengalami atau membangunnya. Bangun ceritanya bertahap seperti menyusun sesuatu: masalah kecil -> solusi -> masalah yang lebih besar -> solusi yang lebih cerdik -> hasil akhir yang mengejutkan. Tiap adegan harus memberi alasan untuk menonton adegan berikutnya.',
      'Alur: hook -> konteks singkat -> konflik/kenapa aneh -> twist atau fakta paling mengejutkan -> penutup. Kalimat penutup harus menyambung kembali ke kalimat pembuka (loop), supaya video terasa ingin diulang. Jangan menutup dengan ajakan follow/subscribe (itu sudah ada di layar).',
      'Hanya pakai fakta dari daftar fakta riset. Setiap angka, tahun, nama, dan tempat di narasi harus persis sama dengan riset. Jangan menambah detail, dialog, atau angka yang tidak ada di riset, dan jangan memakai apa pun dari kolom mitos kecuali untuk membantahnya.',
      `Latar yang tersedia: ${LATAR.join(', ')}. Pose tokoh: ${POSE.join(', ')}.`,
      'Pilih suasana tiap adegan sesuai isinya (kamera dan efek suara mengikutinya): kejutan hanya untuk fakta yang benar-benar mengejutkan, sisanya variasikan. Pilih satu musik untuk seluruh video berdasarkan emosi utama ceritanya (lihat keterangan tiap musik), bukan asal ceria. Kalau dua video sebelumnya memakai musik yang sama, pilih musik lain yang juga cocok.',
      'Setiap video harus punya sudut atau insight sendiri, bukan sekadar membacakan fakta. Variasikan latar dan pose antar adegan (latar dan pose tetap diisi untuk gaya kartun cadangan).',
      'Tulisan di layar (layar) bergaya kinetic typography: 1-4 baris pendek per adegan, 3-9 kata, diambil dari kata-kata narasi adegan itu dengan urutan yang sama. Baris pertama memakai kata pertama yang diucapkan di adegan itu. Kata KAPITAL tampil besar (kata kunci), huruf kecil tampil kecil (kata penghubung), boleh campur dalam satu baris. Tandai 1 kata terpenting dengan *bintang*. Maksimal 2 kata kapital per baris.',
      'Konsistensi visual (diperiksa mesin): setiap angka dan tahun di layar, peraga_isi, dan tahun harus persis sama dengan yang diucapkan di narasi adegan itu. Label tahun = tahun yang ditulis di layar adegan itu; kalau adegan menyebut dua tahun, pecah jadi dua adegan atau tulis hanya satu tahun di layar.',
      `Peraga tiap adegan (ikon/benda animasi di bawah tulisan): ${PERAGA.join(', ')}. Isi peraga_isi sesuai jenisnya: browser = "alamat/teks halaman", form = judul formulir, folder = nama folder, angka = angka dari riset (mis. "150 countries"), timeline = tahun dipisah | dari riset, checklist = 2-4 poin dipisah |, stempel = 1-2 kata (mis. FAILED), grafik = label batang dipisah | (hanya kalau ada angka nyata yang dibandingkan; kalau tidak, pilih peraga lain), ikon = kata singkat. Peraga harus membantu penonton paham isi adegan, bukan hiasan. Variasikan peraga, jangan pakai jenis yang sama di dua adegan berurutan. Angka dan tahun di peraga juga harus persis dari riset.`,
      'Isi foto tiap adegan dengan kata kunci pencarian foto asli di Wikimedia Commons (bahasa Inggris, 2-4 kata, benda/tempat/penemuan nyata yang disebut di adegan itu, bukan konsep abstrak). Untuk kejadian sejarah, tambahkan era agar fotonya sezaman, mis. "1870s telephone", "Pittsburgh 1880s", bukan foto modern. Pilih foto_jenis sesuai isinya. Kolom ikon tidak dipakai, kosongkan.',
      'Isi label dengan nama segmen 2-3 kata KAPITAL (maks 24 huruf) yang tampil sepanjang video di kiri atas, mis. "POST-IT ORIGIN". Judul tiap adegan (layar) harus bisa dibaca utuh sendiri dalam 1 detik, karena ditampilkan sekaligus di awal adegan, sedangkan narasi kata per kata sudah tampil sebagai subtitle.',
      'Meter (opsional, seperti suhu panci yang terus naik di video explainer): isi hanya kalau ceritanya punya SATU besaran yang berubah sepanjang video, mis. suhu, tahun, jumlah orang. nilai = tepat satu angka per adegan dan setiap angka harus disebut di narasi adegan itu atau ada di riset; status = tepat satu keadaan per adegan, 1-2 kata KAPITAL. Kalau tidak ada besaran seperti itu, jangan isi meter sama sekali.',
      ...(bedah ? BEDAH : TIPOGRAFI),
      sebelumnya && `\nVideo sebelumnya. Jangan memakai pembuka, struktur, atau urutan latar yang mirip:\n${sebelumnya}`,
      bacaGaya() && `\nAturan gaya dari Bos (wajib diikuti):\n${bacaGaya()}`,
    ].filter(Boolean).join('\n')
  const pesan = `Topik: ${v.topik}\n\nRiset:\n${v.riset}\n\nCatatan revisi dari QC/Bos (jika ada): ${v.catatan ?? '-'}${arahanRevisi(v)}`
  let naskah = await tanyaClaude({ sistem, pesan, skema: Naskah })
  // Cek konsistensi di kode: angka di layar/peraga harus dari narasi atau riset. Kalau ada yang salah,
  // penulis diminta memperbaiki sekali dengan daftar masalahnya.
  let masalah = cekAngkaLayar(naskah, v.riset ?? '')
  if (masalah.length) {
    catat(v.id, 'Sekar', `perbaiki angka di layar: ${masalah.join('; ')}`)
    naskah = await tanyaClaude({ sistem, pesan: `${pesan}\n\nNaskah sebelumnya:\n${JSON.stringify(naskah)}\n\nPerbaiki masalah ini dan kembalikan naskah lengkap:\n- ${masalah.join('\n- ')}`, skema: Naskah })
    masalah = cekAngkaLayar(naskah, v.riset ?? '')
    if (masalah.length) throw new Error(`Angka di layar tidak cocok dengan narasi/riset: ${masalah.join('; ')}`)
  }
  // Tanda format diisi kode: Ilustrator memanggil Pelukis hanya untuk naskah Bedah Topik.
  if (bedah) naskah.format = 'bedah'
  else delete naskah.format
  const tahun = rapikanTahun(naskah)
  if (tahun.length) catat(v.id, 'Sekar', `label tahun dirapikan: ${tahun.join('; ')}`)
  // Dicek di kode, bukan dipercaya begitu saja: di luar rentang ini video lewat 90 detik atau kurang dari 60.
  const jumlah = naskah.adegan.map((a) => a.narasi).join(' ').split(/\s+/).length
  if (jumlah > MAKS_KATA) throw new Error(`Naskah ${jumlah} kata, maksimal ${MAKS_KATA}. Tulis ulang lebih ringkas.`)
  if (jumlah < MIN_KATA) throw new Error(`Naskah ${jumlah} kata, minimal ${MIN_KATA} (video minimal 60 detik). Tambah fakta dari riset.`)
  return { naskah: JSON.stringify(naskah), catatan: null, tahap: 'suara' }
}

// Arahan khusus format. Tipografi: foto asli di kartu, penanda sebagai stiker foto.
const TIPOGRAFI = [
  'Penanda (opsional, pakai seperlunya): biarkan kosong di sebagian besar adegan. Isi paling banyak di 2 adegan yang tidak berurutan, dengan 1 label KAPITAL pendek yang menamai apa yang terlihat di foto adegan itu (tempat, benda, atau orang), mis. "SCARASSON CAVE", "SPENCER SILVER". Label tampil sebagai stiker di sudut foto. Angka di penanda juga harus dari narasi atau riset.',
  'Isi ilustrasi tiap adegan dengan deskripsi gambar latar yang spesifik untuk cerita ini (tempat, era, benda), dalam bahasa Inggris, tanpa orang dan tanpa tulisan.',
]

// Bedah Topik: Pelukis menggambar objek topik per adegan; peraga dan foto hanya cadangan kalau gambar gagal.
const BEDAH = [
  'FORMAT BEDAH TOPIK: video membedah satu objek atau fenomena dari topik seperti simulasi hidup, mis. rice cooker dibelah sampai terlihat cara kerjanya. Pilih topik yang punya mekanisme, proses, atau perbandingan yang bisa digambar. Peraga dan foto tetap diisi sebagai cadangan.',
  'Penanda (opsional, pakai seperlunya): 0-2 label KAPITAL pendek yang menamai bagian penting di gambar adegan itu, mis. "MAGNET", "INNER POT", "100°C LIMIT". Pelukis menaruhnya sebagai label dengan garis penunjuk ke bagiannya. Kosongkan kalau gambarnya sudah jelas. Angka di penanda juga harus dari narasi atau riset.',
  'Isi ilustrasi tiap adegan dengan arahan gambar untuk Pelukis (bahasa Inggris), yang menggambar ilustrasi explainer baru khusus video ini. Pilih SATU objek utama dari topik yang berlanjut di semua adegan seperti simulasi: adegan 1 objek utuh, lalu dibelah (cutaway) supaya mekanismenya terlihat, diperbesar ke bagian penting, dibandingkan ukurannya, atau berubah keadaan (mendidih, retak, penuh). Tulis apa yang tampil dan apa yang berubah atau bergerak saat narasi diucapkan, mis. "cutaway of the rice cooker: inner pot with boiling water, heating plate below, small magnet thermostat under the pot glowing as it heats". Tempatnya khas topik ini, bukan ruangan polos.',
]
