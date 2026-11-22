import { tanyaClaude } from '../claude.ts'
import { catat, type Video } from '../db.ts'
import { MUSIK } from '../../remotion/tipe.ts'
import { CUACA, EKSPRESI, GERAK, KAMERA, NaskahCerita, PERISTIWA, SET, TEMA, UKURAN, VARIAN } from '../../remotion/cerita/tipe.ts'
import { bacaGaya } from '../gaya.ts'
import { pelajaranData } from './retensi.ts'
import { aturanBahasa, aturanNarasi, aturanTema } from '../bahasa.ts'
import { ringkasanUntukNaskah, videoSebelumnya } from '../kemiripan.ts'
import { angkaDi } from '../konsisten.ts'
import { arahanRevisi, jumlahKata } from '../format.ts'

// Penulis naskah format "cerita pilihan": satu cerita utuh per video dengan penonton sebagai tokoh ("you").
// Struktur: hook -> cerita yang memanas -> keputusan/tebakan A atau B -> jawaban dari fakta -> twist.
// Panjang video 60-90 detik mengikuti kekayaan fakta (pendek/sedang/panjang, lihat UKURAN), ditambah jeda tebakan
// 2,6 detik dan kartu penutup 3 detik.

export const SISTEM_CERITA = () =>
  [
    'Kamu penulis cerita YouTube Shorts kelas atas: storytelling yang membuat orang berhenti scroll, menonton sampai habis, lalu berkomentar.',
    aturanBahasa(),
    aturanNarasi(),
    aturanTema(),
    'FORMAT: penonton adalah tokoh utama ("you"), kalimat masa kini, sudut orang kedua. Topik apa pun bisa: sains, tubuh manusia, luar angkasa, hewan, alam, teknologi, sejarah, benda sehari-hari. Ubah fakta menjadi situasi yang dialami penonton, mis. "You stop sleeping. Day 3...", "You\'re on the Titanic. It\'s 11:40 PM.", "You fall into a black hole.", "You swallow a piece of gum."',
    'PANJANG (kolom panjang): pilih menurut riset, bukan selera. Setiap kalimat harus membawa fakta atau ketegangan baru; tambah fakta riset, bukan pengulangan.',
    `- pendek: ${UKURAN.pendek.kata.join('-')} kata, ${UKURAN.pendek.shot.join('-')} shot (~60-68 detik). Pilihan bawaan.`,
    `- sedang: ${UKURAN.sedang.kata.join('-')} kata, ${UKURAN.sedang.shot.join('-')} shot (~66-76 detik). Kalau riset punya minimal 7 fakta kuat yang membentuk alur.`,
    `- panjang: ${UKURAN.panjang.kata.join('-')} kata, ${UKURAN.panjang.shot.join('-')} shot (~74-88 detik; total video termasuk jeda dan penutup maksimal 90 detik). Hanya kalau riset punya minimal 8 fakta kuat dan kronologi yang jelas (mis. hari demi hari, tahap demi tahap). Di video panjang, taruh "mini hook" (pertanyaan atau angka baru) kira-kira tiap 15 detik supaya penonton tidak swipe.`,
    'Hitung kata! Tiap narasi 1-2 kalimat pendek (maks 12 kata per kalimat). Video minimal 60 detik: jangan di bawah batas minimal kata.',
    'STRUKTUR WAJIB (kolom peran):',
    '1. hook (shot 1): langsung di tengah situasi, maksimal 9 kata, ada taruhan atau keanehan yang membuat penasaran. Jangan buka dengan "Did you know", "Imagine", tahun, atau pengantar. hook_layar = 3-6 kata KAPITAL yang tampil besar di frame pertama dan bisa dipahami TANPA suara (sering berupa versi pendek hook, mis. "YOU HAVE 18 HOURS LEFT"). Diam-diam tulis 3 hook, pilih yang paling kuat.',
    '2. cerita (2-3 shot): naikkan ketegangan bertahap. Tiap shot menambah satu fakta nyata yang konkret (angka, waktu, rasa, akibat) dan membuka pertanyaan baru. Pakai detail indrawi dan tekanan waktu. Hindari kalimat umum yang tidak membawa fakta.',
    '3. keputusan (tepat 1 shot): ajukan pilihan atau tebakan A atau B yang benar-benar menggoda, sebaiknya jawaban yang benar berlawanan dengan intuisi supaya penonton salah tebak dan ingin berkomentar. Narasinya diakhiri pertanyaan singkat. Setelah shot ini video berhenti 2,6 detik menampilkan layar pilihan dengan hitung mundur.',
    '4. jawaban (shot tepat setelah keputusan): jawab langsung ("Run." / "The giant one.") lalu alasan dari fakta riset.',
    '5. twist (shot terakhir): fakta paling mengejutkan yang belum disebut, sebaiknya menyambung kembali ke hook (loop) supaya orang ingin menonton ulang. Boleh ada 0-1 shot cerita di antara jawaban dan twist.',
    'Jangan menutup dengan ajakan follow/subscribe; kartu penutup channel dan pertanyaan komentar sudah otomatis.',
    'SIMULASI (pola yang paling disukai penonton, dipakai di sebagian besar topik; VID-78 "You eat a bag of carrots daily for a month" 1.000+ views, video lain puluhan): kalau topiknya keadaan yang berubah seiring waktu ("you stop eating for 100 days", "you stay awake for 11 days", "you float in space for a year"), buat video terasa seperti simulasi yang berjalan. Shot cerita adalah tonggak waktu berurutan (mis. DAY 1, DAY 3, DAY 10, DAY 30) dengan hud.label hari/waktunya di setiap shot dan hud.jam status singkat yang berubah (mis. "HUNGRY", "-8 KG", "72 HRS"). Tiap shot menunjukkan perubahan yang TERLIHAT pada tokoh "kamu" atau keadaannya (warna kulit, badan makin kurus, mata merah, rambut, ruangan makin gelap): tulis di kolom visual "lanjutan dari shot sebelumnya: ..." supaya Pelukis menggambar keadaan yang makin parah atau makin berubah, dan pakai penghitung angka untuk besaran yang berubah kalau ada di riset (hari, berat, jam). Keputusan menebak hasil akhirnya (mis. "Do you survive day 100?"), jawaban dari kasus nyata atau penelitian, twist dari rekor atau orang nyata yang mengalaminya. Tahap dan angka per hari tetap harus dari riset; kalau riset hanya punya tahap kasar, pakai label tahap ("WEEK 1", "MONTH 2") daripada hari karangan.',
    'FAKTA: hanya pakai fakta dari riset. Semua angka, waktu, nama, tempat, dan jawaban keputusan harus didukung riset. Detail cerita yang dibayangkan (apa yang "you" lihat atau rasakan) boleh, asalkan tidak menambah klaim fakta baru. Jangan memakai mitos dari riset kecuali untuk membantahnya.',
    'VISUAL: setiap shot digambar baru oleh Pelukis dari kolom visual, jadi tidak ada latar jadi yang dipakai ulang. Tulis visual yang konkret dan khas topik, seperti video explainer simulasi: benda nyata dari cerita digambar besar, perbandingan ukuran, potongan melintang, cairan mengisi, grafik naik, peta dengan rute, mesin bekerja, sebelum/sesudah. Sebutkan apa yang muncul atau berubah pada kata tertentu (mis. "pada kata \'drop\' Saturnus jatuh ke air"). Setiap shot harus berbeda tempat, sudut, atau komposisi; jangan pernah dua shot berturut-turut dengan latar yang sama.',
    '- angka: penghitung besar untuk besaran yang BENAR-BENAR berubah di cerita (suhu naik, jarak menyusut, jumlah orang bertambah), 0-4 shot per video. Angka akhir (ke) wajib DIUCAPKAN di narasi shot itu dan ada di riset; angka awal (dari) 0 atau angka yang juga ada di riset. Jangan pakai penghitung untuk rentang atau perkiraan ("12-21", "about 3"), perbandingan, atau angka yang tidak diucapkan: tulis di kartu fakta. Kalau ragu, null.',
    '- Kolom set/varian/ruang tetap diisi sebagai cadangan kalau gambar gagal.',
    `- set: ${SET.join(', ')}. varian: ${VARIAN.join(', ')}. era menentukan gaya rumah, jalan, kapal, dan pakaian: kuno = sebelum 500 M, abad_pertengahan = 500-1500, 1800an = 1700-1899, 1900an = 1900-1969, modern = 1970 sampai sekarang (juga topik sains/tubuh tanpa waktu jelas).`,
    `- waktu, cuaca (${CUACA.join(', ')}), peristiwa (${PERISTIWA.join(', ')}): peristiwa hanya kalau benar-benar terjadi di cerita.`,
    '- VARIASI LATAR: video sedang/panjang wajib memakai minimal 3 kombinasi set/varian berbeda, video pendek minimal 2. Kalau cerita terjadi di satu tempat, potong ke tempat lain yang masih nyambung: penonton di rumah (rumah), ruang kendali atau lab (lab), kota saat itu (jalan), atau tampak dari angkasa (angkasa varian bumi). Jangan 8 shot di latar yang sama.',
    '- RANCANG LATAR SENDIRI: untuk tempat dalam ruangan selain rumah, pakai set ruang dan rancang ruangannya di kolom ruang (maks 3 ruangan per video): warna dinding/lantai/perabot yang cocok dengan tempat, era, dan suasana (mis. ruang operasi = hijau mint pucat, dapur kapal 1912 = kayu tua, museum = merah marun gelap), hiasan dinding kiri dan kanan, perabot depan, dan emoji benda yang khas untuk topik di dinding dan meja. Tulisan papan/poster hanya kata kunci atau simbol TANPA angka, tahun, atau satuan (penonton membacanya sebagai fakta); kosongkan kalau ragu. Setiap video harus punya ruangan dengan warna dan isi yang berbeda dari video lain; jangan memakai lab untuk semua topik sains, lab hanya untuk eksperimen kimia.',
    '- properti: 4-6 emoji benda khas topik ini; dipajang di set lab, gua, dan rumah supaya isi latar ikut topik.',
    `- kamera: ${KAMERA.join(', ')}. Variasikan: lebar untuk tempat baru, dekat untuk emosi atau keputusan, langit untuk peristiwa di kejauhan. Jangan pakai jenis kamera yang sama di 3 shot berturut-turut.`,
    `- tokoh: "kamu" muncul di sekitar separuh shot (shot penjelasan/diagram boleh tanpa tokoh, kosongkan tokoh dan fokus peristiwa). Tokoh pendamping a/b (maks 2) hanya kalau membantu cerita (tetangga, dokter, kapten). Gerak: ${GERAK.join(', ')} (jelaskan = bicara dengan tangan, kagum = tangan di kepala, lompat = girang, angkat = mengangkat benda; padukan dengan emoji benda). Variasikan gerak antar shot, jangan diam atau tunjuk terus. Ekspresi: ${EKSPRESI.join(', ')}. menghadap membelakangi saat tokoh menatap peristiwa di kejauhan. bicara=true hanya jika narasi mengutip ucapan tokoh itu dalam tanda kutip. Kutipan tokoh pendamping (a/b) dibaca dengan suara tokoh itu sendiri (gaun = suara perempuan, uban = suara tua), jadi beri 1-3 kutipan langsung yang pendek dan hidup di cerita, mis. Your neighbor shouts: "Get to the boats!" Kutipan selalu diapit tanda kutip.`,
    '- benda: 1 emoji untuk benda penting yang tidak bisa digambar set (mis. 🥤 untuk soda, 🧠 untuk otak, 💊), kosongkan kalau tidak perlu. Maksimal di 3 shot.',
    '- hud: isi di shot 1 (label hari/tanggal singkat, jam atau hitungan, tempat) dan setiap kali waktu/tempat berganti; selain itu null. HUD juga klaim fakta: tahun, tanggal, jam, dan tempat hanya boleh ditulis kalau riset menyebutnya untuk kejadian shot itu. Tahun yang ada di riset tapi untuk kejadian lain = salah. Kalau riset tidak menyebut waktunya, pakai label netral (mis. "WARTIME", "DAY 1", "NIGHT", "TODAY") atau hitungan dari cerita (mis. jam "72 HRS", tempat "YOUR BODY"). Kolom jam tidak bergerak di layar: jangan menulis pengukur waktu yang seharusnya berjalan (mis. "0.0 SEC" di shot lift jatuh); isi nilai keadaan saat itu atau null.',
    'CEK SEBELUM MENGIRIM: baca ulang setiap hud, angka, fakta, hook_layar, dan jawaban keputusan. Untuk tiap angka, tahun, nama, dan tempat, tanyakan "kalimat riset mana yang mendukung ini untuk kejadian ini?". Kalau tidak ada, ganti dengan yang netral atau hapus. QC memeriksa semua kolom ini dan video dihentikan kalau ada yang tidak didukung riset.',
    '- fakta: kartu REAL FACT di 2-3 shot berisi fakta terpenting (maks 7 kata) dan sumber singkat (nama lembaga/tokoh, mis. "NASA", "Pliny the Younger"). Angka di kartu harus sama dengan narasi atau riset.',
    '- bahaya: 0-5, naik menjelang keputusan; pakai 0 di semua shot kalau cerita tidak berbahaya.',
    `- musik (${MUSIK.join(', ')}): pilih dari emosi utama cerita. Kalau dua video sebelumnya memakai musik yang sama, pilih yang lain.`,
    `- tema (${TEMA.join(', ')}): pilih dari TOPIK cerita, bukan emosinya. Tema menentukan alat musik dan efek suara (mis. angkasa = lonceng dan kilau, tubuh = detak jantung, laut = harpa dan percikan air, sejarah = kecapi dan gendang, sains = synth digital). Pakai umum hanya kalau tidak ada yang cocok.`,
    '- keputusan.tanya maks 5 kata, a dan b maks 3 kata. pertanyaan = pertanyaan komentar penutup yang mudah dijawab (mis. "Would you have survived?").',
    'Setiap video harus punya situasi dan sudut sendiri, jangan meniru struktur kalimat video sebelumnya.',
  ].join('\n')

/** Angka penghitung ada di daftar, juga kalau ditulis ringkas di teks (4300000 = "4.3 million", 79500 = "79,500"). */
function adaAngka(n: number, daftar: Set<string>) {
  return [1, 1e3, 1e6, 1e9].some((b) => angkaDi(String(Math.round((n / b) * 100) / 100)).every((x) => daftar.has(x)))
}

/** Pemeriksaan mesin untuk naskah cerita. Kosong = aman. */
export function cekCerita(n: NaskahCerita, riset: string): string[] {
  const masalah: string[] = []
  const peran = n.shot.map((s) => s.peran)
  if (peran[0] !== 'hook') masalah.push('shot 1 harus berperan hook')
  const iK = peran.indexOf('keputusan')
  if (iK < 0 || peran.lastIndexOf('keputusan') !== iK) masalah.push('harus ada tepat 1 shot keputusan')
  else if (peran[iK + 1] !== 'jawaban') masalah.push('shot setelah keputusan harus berperan jawaban')
  if (peran.at(-1) !== 'twist') masalah.push('shot terakhir harus berperan twist')
  const ukuran = UKURAN[n.panjang] ?? UKURAN.pendek
  const kata = jumlahKata(n)
  const [minKata, maksKata] = ukuran.kata
  if (kata > maksKata) masalah.push(`narasi ${kata} kata, maksimal ${maksKata} untuk panjang "${n.panjang}"`)
  if (kata < minKata) masalah.push(`narasi ${kata} kata, minimal ${minKata} untuk panjang "${n.panjang}" (atau pilih panjang yang lebih pendek)`)
  const [minShot, maksShot] = ukuran.shot
  if (n.shot.length < minShot - 1 || n.shot.length > maksShot + 1) masalah.push(`${n.shot.length} shot, seharusnya ${minShot}-${maksShot} untuk panjang "${n.panjang}"`)
  const panjang = (nama: string, teks: string | undefined, maks: number) => {
    if (teks && teks.length > maks) masalah.push(`${nama} "${teks}" ${teks.length} huruf, maksimal ${maks}`)
  }
  panjang('hook_layar', n.hook_layar, 40)
  panjang('keputusan.tanya', n.keputusan.tanya, 34)
  panjang('keputusan.a', n.keputusan.a, 20)
  panjang('keputusan.b', n.keputusan.b, 20)
  panjang('pertanyaan', n.pertanyaan, 60)
  if (n.tokoh.length > 2) masalah.push('maksimal 2 tokoh pendamping')
  // Latar yang terlalu seragam membuat video panjang terasa monoton.
  const latar = new Set(n.shot.map((s) => (s.set === 'alam' || s.set === 'angkasa' ? `${s.set}|${s.varian}` : s.set === 'ruang' ? `ruang|${s.ruang}` : s.set))).size
  n.shot.forEach((s, i) => {
    if (s.set === 'ruang' && !n.ruang[s.ruang]) masalah.push(`shot ${i + 1} memakai set ruang nomor ${s.ruang}, tapi kolom ruang hanya berisi ${n.ruang.length} rancangan`)
  })
  if (n.ruang.length > 3) masalah.push('kolom ruang maksimal 3 rancangan')
  if (n.properti.length > 6) masalah.push('properti maksimal 6 emoji')
  const minLatar = n.panjang === 'pendek' ? 2 : 3
  if (latar < minLatar) masalah.push(`hanya ${latar} latar berbeda, minimal ${minLatar}: selipkan shot di tempat lain yang masih nyambung`)
  const ids = new Set(n.tokoh.map((t) => t.id))
  const dariRiset = new Set(angkaDi(riset))
  n.shot.forEach((s, i) => {
    panjang(`shot ${i + 1} fakta`, s.fakta?.teks, 48)
    panjang(`shot ${i + 1} fakta.sumber`, s.fakta?.sumber, 40)
    panjang(`shot ${i + 1} hud.tempat`, s.hud?.tempat, 22)
    panjang(`shot ${i + 1} hud.label`, s.hud?.label, 14)
    panjang(`shot ${i + 1} hud.jam`, s.hud?.jam, 8)
    if (s.tokoh.length > 3) masalah.push(`shot ${i + 1}: maksimal 3 tokoh`)
    for (const t of s.tokoh) if (t.id !== 'kamu' && !ids.has(t.id)) masalah.push(`shot ${i + 1}: tokoh "${t.id}" tidak ada di daftar tokoh`)
    if (new Set(s.tokoh.map((t) => t.posisi)).size !== s.tokoh.length) masalah.push(`shot ${i + 1}: dua tokoh di posisi yang sama`)
    const sah = new Set([...angkaDi(s.narasi), ...dariRiset])
    for (const x of angkaDi(s.fakta?.teks ?? '')) if (!sah.has(x)) masalah.push(`shot ${i + 1}: angka "${x}" di kartu fakta tidak ada di narasi shot itu maupun riset`)
    // HUD dan penghitung juga dibaca penonton sebagai fakta (QC sering menolak tahun HUD dan penghitung karangan).
    // Jam cerita (mis. "T-00:42") boleh dikarang, tahun tidak.
    for (const x of `${s.hud?.label ?? ''} ${s.hud?.jam ?? ''} ${s.hud?.tempat ?? ''}`.match(/\b(1[0-9]{3}|20[0-9]{2})\b/g) ?? []) if (!sah.has(x)) masalah.push(`shot ${i + 1}: tahun ${x} di hud tidak ada di narasi shot itu maupun riset; pakai label netral`)
    if (s.angka) {
      const diucap = new Set(angkaDi(s.narasi))
      if (!adaAngka(s.angka.ke, diucap) || !adaAngka(s.angka.ke, dariRiset)) masalah.push(`shot ${i + 1}: angka akhir penghitung (${s.angka.ke}) harus diucapkan di narasi shot itu dan ada di riset, kalau tidak isi angka null`)
      if (s.angka.dari !== 0 && !adaAngka(s.angka.dari, sah)) masalah.push(`shot ${i + 1}: angka awal penghitung (${s.angka.dari}) tidak ada di riset; pakai 0 atau null`)
    }
  })
  return masalah
}

export async function agenNaskahCerita(v: Video) {
  const sebelumnya = ringkasanUntukNaskah(videoSebelumnya(v.id))
  const sistem = [SISTEM_CERITA(), sebelumnya && `\nVideo sebelumnya. Jangan memakai situasi pembuka, struktur, atau set pembuka yang mirip:\n${sebelumnya}`, bacaGaya() && `\nAturan gaya dari Bos (wajib diikuti):\n${bacaGaya()}`, pelajaranData() && `\n${pelajaranData()}\nPakai data ini untuk hook dan panjang naskah, tapi fakta tetap harus sesuai riset.`].filter(Boolean).join('\n')
  const pesan = `Topik: ${v.topik}\n\nRiset:\n${v.riset}\n\nCatatan revisi dari QC/Bos (jika ada): ${v.catatan ?? '-'}${arahanRevisi(v)}`
  const effort = (process.env.EFFORT_NASKAH || 'high') as 'medium' | 'high'
  let naskah = await tanyaClaude({ sistem, pesan, skema: NaskahCerita, effort })
  let masalah = cekCerita(naskah, v.riset ?? '')
  if (masalah.length) {
    catat(v.id, 'Sekar', `perbaiki naskah cerita: ${masalah.join('; ')}`)
    naskah = await tanyaClaude({ sistem, pesan: `${pesan}\n\nNaskah sebelumnya:\n${JSON.stringify(naskah)}\n\nPerbaiki masalah ini dan kembalikan naskah lengkap:\n- ${masalah.join('\n- ')}`, skema: NaskahCerita, effort })
    masalah = cekCerita(naskah, v.riset ?? '')
    if (masalah.length) throw new Error(`Naskah cerita belum sesuai: ${masalah.join('; ')}`)
  }
  // Tokoh pendamping yang tidak muncul di shot mana pun dibuang supaya data rapi.
  naskah.tokoh = naskah.tokoh.filter((t) => naskah.shot.some((s) => s.tokoh.some((x) => x.id === t.id)))
  // Angka di poster ruang dibaca penonton sebagai fakta dan sering bertabrakan dengan penghitung (QC VID-44).
  // Dibersihkan di kode, tanpa memakai kuota Claude.
  for (const r of naskah.ruang) for (const sisi of ['kiri', 'kanan'] as const) if (/\d/.test(r[sisi].tulisan)) r[sisi].tulisan = ''
  return { naskah: JSON.stringify(naskah), catatan: null, tahap: 'suara' }
}
