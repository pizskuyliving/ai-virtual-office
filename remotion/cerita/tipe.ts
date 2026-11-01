import { z } from 'zod'
import { MUSIK } from '../tipe'

// Naskah format "cerita pilihan": satu cerita utuh per video. Penonton jadi tokoh ("you"),
// diajak sampai titik keputusan atau tebakan, lalu fakta bersumber (sains, sejarah, alam, tubuh) menjawab, ditutup twist.
// Penulis naskah hanya memilih dari daftar di bawah; semua gambar dibuat kode di Set.tsx dan Boneka.tsx.

export const ERA = ['kuno', 'abad_pertengahan', '1800an', '1900an', 'modern'] as const
export const SET = ['rumah', 'jalan', 'alam', 'kapal', 'laut', 'lab', 'angkasa', 'bawah_laut', 'ruang', 'gua'] as const
export const VARIAN = ['pantai', 'hutan', 'gunung', 'gurun', 'salju', 'padang', 'bumi', 'bulan', 'mars', 'matahari', 'lubang_hitam'] as const
export const WAKTU = ['siang', 'sore', 'malam'] as const
export const CUACA = ['cerah', 'mendung', 'hujan', 'salju', 'badai', 'abu', 'kabut'] as const
export const PERISTIWA = ['tidak', 'letusan', 'kebakaran', 'banjir', 'gempa', 'gunung_es', 'petir', 'ledakan'] as const
export const KAMERA = ['lebar', 'sedang', 'dekat', 'langit'] as const
export const GERAK = ['diam', 'jalan', 'lari', 'tunjuk', 'angkatBahu', 'lihatAtas', 'takut', 'tunjukMasuk', 'melambai', 'berpikir', 'jelaskan', 'kagum', 'lompat', 'angkat'] as const
export const EKSPRESI = ['netral', 'cemas', 'kaget', 'santai', 'tegas', 'sedih', 'senang'] as const
export const PAKAIAN = ['tunik', 'gaun', 'kemeja', 'mantel', 'kaos', 'seragam'] as const
export const RAMBUT = ['pendek', 'panjang', 'botak', 'kerudung', 'topi', 'helm'] as const
export const WARNA = ['merah', 'biru', 'hijau', 'kuning', 'coklat', 'abu', 'putih', 'hitam', 'ungu', 'krem'] as const

const Kostum = z.strictObject({
  pakaian: z.enum(PAKAIAN).describe('tunik (zaman kuno), gaun (perempuan, panjang), kemeja (1800an-modern, dengan celana), mantel (jas panjang/mantel musim dingin), kaos (modern), seragam (pelaut, tentara, pekerja)'),
  warna: z.enum(WARNA),
  rambut: z.enum(RAMBUT),
  kulit: z.enum(['terang', 'sedang', 'gelap']),
  uban: z.boolean().describe('rambut/jenggot abu-abu untuk orang tua'),
  jenggot: z.boolean(),
})

const TokohDiShot = z.strictObject({
  id: z.enum(['kamu', 'a', 'b']),
  posisi: z.enum(['kiri', 'tengah', 'kanan']),
  menghadap: z.enum(['kamera', 'kiri', 'kanan', 'membelakangi']).describe('membelakangi = tampak dari belakang, mis. sedang menatap peristiwa di kejauhan'),
  gerak: z.enum(GERAK),
  ekspresi: z.enum(EKSPRESI),
  bicara: z.boolean().describe('true kalau narasi shot ini mengutip ucapan tokoh ini (mulutnya bergerak)'),
})

export const Shot = z.strictObject({
  peran: z.enum(['hook', 'cerita', 'keputusan', 'jawaban', 'twist']),
  narasi: z.string().describe('Kalimat yang dibaca narator, 1-2 kalimat pendek'),
  visual: z
    .string()
    .default('')
    .describe('Arahan gambar untuk Pelukis (Bahasa Indonesia, 2-4 kalimat): apa yang digambar khusus untuk shot ini, di mana, dan apa yang BERGERAK pada kata apa. Gambarkan isi topik secara konkret seperti simulasi atau diagram hidup: perbandingan ukuran, potongan melintang, benda jatuh/mengisi/meledak, grafik, peta, timbangan, mesin bekerja. Contoh: "Akuarium kaca raksasa berisi air biru di tengah. Saturnus jatuh dari atas pada kata \'drop\', air bercipratan, lalu Saturnus mengapung. Label SATURN dengan garis penunjuk." Setiap shot harus berbeda latar dan komposisinya.'),
  angka: z
    .strictObject({ label: z.string().max(22), dari: z.number(), ke: z.number(), satuan: z.string().max(10), desimal: z.number().int().min(0).max(2) })
    .nullable()
    .default(null)
    .describe('Penghitung angka besar yang bergerak dari dari ke ke selama shot (mis. suhu 48.7→100 °C, 0→95 x EARTH). Hanya angka dari riset/narasi. null kalau tidak perlu'),
  set: z.enum(SET).describe('rumah (dalam ruangan), jalan (kota/desa), alam (lihat varian), kapal (dek kapal), laut (di sekoci di tengah laut), lab (laboratorium kimia), ruang (ruangan dalam yang KAMU rancang sendiri di kolom ruang: dapur, kelas, rumah sakit, museum, kantor, pabrik, ruang kendali, toko, istana, dll; pilih nomornya di kolom ruang shot), gua (gua/tambang/zaman purba), angkasa (luar angkasa, tokoh memakai helm kaca), bawah_laut (menyelam, tokoh memakai helm kaca)'),
  varian: z.enum(VARIAN).describe('set alam: pantai/hutan/gunung/gurun/salju/padang. set angkasa: bumi/bulan/mars/matahari/lubang_hitam (benda besar di latar; bulan/mars = berdiri di permukaannya). Set lain: isi padang'),
  ruang: z.number().int().min(0).max(2).default(0).describe('Hanya untuk set ruang: nomor rancangan (0, 1, 2) di kolom ruang naskah. Set lain: 0'),
  benda: z.string().describe('1 emoji benda penting yang melayang besar di adegan (mis. 🥤, 🧠, 💊, 🦠, ⏰), atau kosong. Pakai untuk topik sains/benda sehari-hari'),
  waktu: z.enum(WAKTU),
  cuaca: z.enum(CUACA),
  peristiwa: z.enum(PERISTIWA).describe('Kejadian besar yang terlihat di layar; letusan memunculkan gunung api di kejauhan, gunung_es butuh set kapal/laut, ledakan = kilatan dan gelombang kejut'),
  kamera: z.enum(KAMERA).describe('lebar (seluruh tempat), sedang (tokoh dari lutut ke atas), dekat (wajah satu tokoh, untuk emosi), langit (menatap peristiwa di langit/kejauhan)'),
  fokus: z.enum(['kamu', 'a', 'b', 'peristiwa']),
  tokoh: z.array(TokohDiShot).describe('Maks 3. ' + 'Tokoh yang terlihat. Shot langit boleh kosong.'),
  hud: z
    .strictObject({ label: z.string().max(14), jam: z.string().max(8), tempat: z.string().max(24) })
    .nullable()
    .describe('Penanda waktu dan tempat di pojok, mis. {label:"AUG 24, 79 AD", jam:"13:00", tempat:"POMPEII"}. Isi di shot pertama dan saat waktu/tempat berganti, selain itu null'),
  fakta: z
    .strictObject({ teks: z.string().max(48), sumber: z.string().max(40) })
    .nullable()
    .describe('Kartu REAL FACT: fakta asli dari riset yang sedang diceritakan (maks 7 kata) dan sumber singkatnya (mis. "Pliny the Younger, 79 AD"). Isi di 2-3 shot yang memuat fakta terpenting, selain itu null'),
  bahaya: z.number().int().min(0).max(5).describe('Meter bahaya 0-5, naik seiring ketegangan'),
})
export type Shot = z.infer<typeof Shot>

/**
 * Tema suara: menentukan alat musik, pola drum, dan efek transisi supaya bunyi video cocok dengan topiknya
 * (emosi tetap dari kolom musik). umum = bunyi standar.
 */
export const TEMA = ['angkasa', 'tubuh', 'laut', 'alam', 'sejarah', 'sains', 'bencana', 'umum'] as const
export type Tema = (typeof TEMA)[number]

/** Nama file musik (tanpa .wav) di public/sfx untuk emosi + tema. */
export const fileMusik = (musik: string, tema: Tema) => (tema === 'umum' ? `musik-${musik}` : `musik-${musik}-${tema}`)

/** Ruangan rancangan agen: renderer hanya menggambar potongan dasar sesuai rancangan ini. */
export const HIASAN = ['papan', 'kapur', 'rak', 'poster', 'jendela', 'layar', 'lemari', 'peta', 'bingkai'] as const
export const PERABOT = ['meja', 'kompor', 'ranjang', 'bangku', 'vitrin', 'konsol', 'mesin', 'meja_buku', 'kosong'] as const
export const POLA = ['ubin', 'kayu', 'karpet', 'beton', 'catur'] as const
export const LAMPU = ['neon', 'sorot', 'gantung', 'tidak_ada'] as const
const Dinding = z.strictObject({
  jenis: z.enum(HIASAN).describe('papan (papan tulis putih), kapur (papan kapur hijau), rak (rak berisi benda + buku), poster, jendela, layar (monitor dengan grafik), lemari, peta, bingkai (lukisan berbingkai emas)'),
  isi: z.array(z.string()).max(4).describe('1-4 emoji yang dipajang di hiasan ini, sesuai topik'),
  tulisan: z.string().describe('Maks 14 huruf, tulisan di papan/poster/layar (mis. "E=mc²", "MENU", "DANGER"), tanpa angka; kosongkan kalau tidak perlu'),
})
export const Ruang = z.strictObject({
  nama: z.string().describe('mis. "galley kapal 1912", "ruang operasi", "dapur Romawi"'),
  dinding: z.string().describe('Warna dinding #RRGGBB yang cocok dengan tempat dan suasana'),
  lantai: z.string().describe('Warna lantai #RRGGBB'),
  aksen: z.string().describe('Warna perabot #RRGGBB'),
  pola: z.enum(POLA),
  lampu: z.enum(LAMPU),
  kiri: Dinding,
  kanan: Dinding,
  perabot: z.enum(PERABOT).describe('Perabot depan: meja, kompor (panci beruap), ranjang (dengan monitor jantung), bangku (bangku sekolah), vitrin (kotak kaca pameran), konsol (panel tombol), mesin (roda gigi berputar), meja_buku, kosong'),
  di_meja: z.array(z.string()).max(3).describe('Emoji benda di atas perabot'),
  tanaman: z.boolean(),
  jam: z.boolean(),
})
export type Ruang = z.infer<typeof Ruang>

/** Naskah lama belum punya kolom tema: tebak dari set yang paling sering dipakai. */
export function temaDari(n: { tema?: Tema; shot: { set: string }[] }): Tema {
  if (n.tema) return n.tema
  const set = n.shot.map((s) => s.set)
  if (set.includes('angkasa')) return 'angkasa'
  if (set.some((s) => s === 'laut' || s === 'bawah_laut' || s === 'kapal')) return 'laut'
  if (set.some((s) => s === 'lab' || s === 'pabrik' || s === 'ruang_kontrol')) return 'sains'
  if (set.includes('rumah_sakit')) return 'tubuh'
  if (set.some((s) => s === 'museum' || s === 'gua')) return 'sejarah'
  return 'umum'
}

/** Panjang video dipilih penulis naskah sesuai banyaknya fakta kuat, bukan dipaksa sama. */
export const PANJANG = ['pendek', 'sedang', 'panjang'] as const
export type Panjang = (typeof PANJANG)[number]
/** Batas kata narasi dan jumlah shot per panjang (kira-kira 2,3 kata per detik suara). */
export const UKURAN: Record<Panjang, { kata: [number, number]; shot: [number, number] }> = {
  // Video minimal 60 detik dan maksimal 90 (termasuk jeda tebakan dan penutup), jadi narasi minimal ~125 kata.
  pendek: { kata: [125, 140], shot: [9, 12] },
  sedang: { kata: [140, 160], shot: [10, 14] },
  panjang: { kata: [155, 175], shot: [12, 16] },
}

export const NaskahCerita = z.strictObject({
  judul: z.string(),
  hook_layar: z.string().describe('Maks 40 huruf. ' + '2-6 kata KAPITAL yang tampil besar di frame pertama, dibaca tanpa suara, mis. "YOU HAVE 18 HOURS LEFT"'),
  era: z.enum(ERA),
  musik: z.enum(MUSIK),
  tema: z.enum(TEMA).describe('Tema suara sesuai topik: angkasa (luar angkasa, planet, bintang), tubuh (tubuh manusia, kesehatan, otak, tidur), laut (laut, kapal, makhluk laut), alam (hewan, hutan, cuaca, tumbuhan), sejarah (masa lalu, kerajaan, penemuan lama), sains (fisika, kimia, teknologi, eksperimen), bencana (letusan, gempa, kecelakaan besar), umum (lainnya)'),
  kostum_kamu: z.strictObject({ pakaian: z.enum(PAKAIAN), warna: z.enum(WARNA) }).describe('Pakaian tokoh "you" sesuai era (syal merah khas channel ditambah otomatis)'),
  tokoh: z
    .array(z.strictObject({ id: z.enum(['a', 'b']), peran: z.string().describe('mis. neighbor, captain, sister'), kostum: Kostum }))
    .max(2)
    .describe('Maks 2 tokoh pendamping'),
  panjang: z.enum(PANJANG).describe('Panjang video menurut kekayaan fakta riset: pendek ~60-68 detik, sedang ~66-76 detik, panjang ~74-88 detik. Total video minimal 60 dan maksimal 90 detik'),
  shot: z.array(Shot).min(5).max(16),
  properti: z.array(z.string()).max(6).default([]).describe('4-6 emoji benda yang khas untuk topik ini (mis. topik Titanic: 🚢⚓🧊📜🎻💍; topik kopi: ☕🫘⚗️📈🔥🥛). Dipajang di set lab, gua, dan rumah'),
  ruang: z.array(Ruang).max(3).default([]).describe('0-3 ruangan dalam yang kamu rancang khusus untuk video ini (warna, hiasan dinding, perabot, benda). Buat berbeda dari video lain; dipakai shot dengan set ruang'),
  keputusan: z.strictObject({ tanya: z.string().describe('maks 5 kata / 34 huruf'), a: z.string().describe('maks 3 kata / 20 huruf'), b: z.string().describe('maks 3 kata / 20 huruf'), benar: z.enum(['a', 'b', 'tidak_ada']).describe('Jawaban yang benar menurut fakta riset (pilihan yang menyelamatkan, atau tebakan yang tepat); tidak_ada kalau keduanya salah') }),
  pertanyaan: z.string().describe('Maks 60 huruf. ' + 'Pertanyaan penutup untuk komentar, mis. "Would you have survived?"'),
})
export type NaskahCerita = z.infer<typeof NaskahCerita>

/** Satu kata narasi dengan waktu (detik) dan nomor shot. */
/** Adegan gambar buatan agen Pelukis (SVG 1080x1920 dengan lapisan beranimasi, lihat src/agen/pelukis.ts). */
export type Lukisan = { svg: string; lantai: number; kamera: { x: number; y: number; zoom: number } }

export type KataCerita = { kata: string; mulai: number; selesai: number; shot: number }

/** Jeda (detik) setelah shot keputusan: layar pilihan dengan hitung mundur, penonton menebak. */
export const JEDA_KEPUTUSAN = 2.6
