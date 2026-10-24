import { z } from 'zod'
import { MUSIK } from '../tipe'

// Naskah format "cerita pilihan": satu cerita utuh per video. Penonton jadi tokoh ("you"),
// diajak sampai titik keputusan atau tebakan, lalu fakta bersumber (sains, sejarah, alam, tubuh) menjawab, ditutup twist.
// Penulis naskah hanya memilih dari daftar di bawah; semua gambar dibuat kode di Set.tsx dan Boneka.tsx.

export const ERA = ['kuno', 'abad_pertengahan', '1800an', '1900an', 'modern'] as const
export const SET = ['rumah', 'jalan', 'alam', 'kapal', 'laut', 'lab', 'angkasa', 'bawah_laut'] as const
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
  set: z.enum(SET).describe('rumah (dalam ruangan), jalan (kota/desa), alam (lihat varian), kapal (dek kapal), laut (di sekoci di tengah laut), lab (laboratorium/rumah sakit/ruang sains), angkasa (luar angkasa, tokoh memakai helm kaca), bawah_laut (menyelam, tokoh memakai helm kaca)'),
  varian: z.enum(VARIAN).describe('set alam: pantai/hutan/gunung/gurun/salju/padang. set angkasa: bumi/bulan/mars/matahari/lubang_hitam (benda besar di latar; bulan/mars = berdiri di permukaannya). Set lain: isi padang'),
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

/** Naskah lama belum punya kolom tema: tebak dari set yang paling sering dipakai. */
export function temaDari(n: { tema?: Tema; shot: { set: string }[] }): Tema {
  if (n.tema) return n.tema
  const set = n.shot.map((s) => s.set)
  if (set.includes('angkasa')) return 'angkasa'
  if (set.some((s) => s === 'laut' || s === 'bawah_laut' || s === 'kapal')) return 'laut'
  if (set.includes('lab')) return 'sains'
  return 'umum'
}

/** Panjang video dipilih penulis naskah sesuai banyaknya fakta kuat, bukan dipaksa sama. */
export const PANJANG = ['pendek', 'sedang', 'panjang'] as const
export type Panjang = (typeof PANJANG)[number]
/** Batas kata narasi dan jumlah shot per panjang (kira-kira 2,3 kata per detik suara). */
export const UKURAN: Record<Panjang, { kata: [number, number]; shot: [number, number] }> = {
  pendek: { kata: [50, 85], shot: [6, 9] },
  sedang: { kata: [90, 130], shot: [8, 12] },
  panjang: { kata: [135, 195], shot: [11, 16] },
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
  panjang: z.enum(PANJANG).describe('Panjang video menurut kekayaan fakta riset: pendek ~30-40 detik, sedang ~45-60 detik, panjang ~65-90 detik'),
  shot: z.array(Shot).min(5).max(16),
  keputusan: z.strictObject({ tanya: z.string().describe('maks 5 kata / 34 huruf'), a: z.string().describe('maks 3 kata / 20 huruf'), b: z.string().describe('maks 3 kata / 20 huruf'), benar: z.enum(['a', 'b', 'tidak_ada']).describe('Jawaban yang benar menurut fakta riset (pilihan yang menyelamatkan, atau tebakan yang tepat); tidak_ada kalau keduanya salah') }),
  pertanyaan: z.string().describe('Maks 60 huruf. ' + 'Pertanyaan penutup untuk komentar, mis. "Would you have survived?"'),
})
export type NaskahCerita = z.infer<typeof NaskahCerita>

/** Satu kata narasi dengan waktu (detik) dan nomor shot. */
export type KataCerita = { kata: string; mulai: number; selesai: number; shot: number }

/** Jeda (detik) setelah shot keputusan: layar pilihan dengan hitung mundur, penonton menebak. */
export const JEDA_KEPUTUSAN = 2.6
