import { z } from 'zod'
import type { Lukisan } from './cerita/tipe'

// Daftar ini adalah "kostum dan panggung" yang sudah digambar di remotion/Adegan.tsx.
// Penulis naskah hanya boleh memilih dari sini, supaya animasi bisa dibuat otomatis.
// Mau latar baru? Tambah namanya di sini lalu gambar di LATAR (Adegan.tsx).
export const LATAR = ['lab', 'pantai', 'gunung', 'dapur', 'kantor', 'kota'] as const
export const POSE = ['berdiri', 'kaget', 'menunjuk', 'berpikir', 'senang'] as const
// Suasana adegan menentukan gerak kamera dan efek suara. Musik dipilih sekali per video.
export const SUASANA = ['kejutan', 'misteri', 'serius', 'lucu', 'tenang', 'senang'] as const
export const MUSIK = ['ceria', 'misteri', 'santai', 'epik', 'lucu', 'haru', 'tegang'] as const
// Alat peraga grafis di tengah layar (gaya tipografi). Lihat remotion/Peraga.tsx.
export const PERAGA = ['browser', 'form', 'folder', 'angka', 'timeline', 'checklist', 'stempel', 'grafik', 'ikon'] as const

export const Adegan = z.strictObject({
  narasi: z.string().describe('Kalimat yang dibaca pengisi suara'),
  teks_layar: z.string().describe('2-5 kata inti adegan; kata terpanjangnya jadi tulisan raksasa samar di latar'),
  layar: z
    .array(z.string())
    .min(1)
    .max(4)
    .describe('Teks yang muncul baris demi baris saat diucapkan, total 3-9 kata, diambil dari kata-kata narasi. Baris KAPITAL SEMUA tampil besar dan tebal, baris huruf kecil tampil kecil (kata penghubung). Kata yang paling penting diapit bintang, mis. ["the glue", "*FAILED*"]'),
  peraga: z.enum(PERAGA).describe('Grafik di tengah layar: browser (situs/internet), form (login/daftar), folder (dokumen/rahasia), angka (angka besar yang menghitung), timeline (urutan tahun), checklist (daftar poin), stempel (vonis tegas), grafik (naik/turun), ikon (emoji properti besar)'),
  peraga_isi: z
    .string()
    .describe('Isi peraga, singkat dalam bahasa video: browser=alamat situs, form=judul form, folder=label folder, angka=angka + satuan (mis. "150 countries"), timeline=2-4 tahun dipisah | (mis. "1968|1974|1980"), checklist=2-3 poin dipisah |, stempel=1-2 kata vonis, grafik=label, ikon=kosong'),
  foto: z
    .string()
    .describe('2-4 kata bahasa Inggris untuk mencari foto asli di Wikimedia Commons: benda, tempat, atau penemuan nyata dari fakta adegan ini, mis. "Post-it note", "3M headquarters". Utamakan benda dan tempat, bukan wajah orang. Kosong kalau tidak ada yang cocok'),
  foto_jenis: z.enum(['umum', 'antariksa', 'museum']).describe('Sumber foto yang paling cocok: antariksa (planet, roket, astronot: arsip NASA), museum (benda kuno, lukisan, artefak sejarah: koleksi The Met), umum (selain itu)'),
  // Opsional: naskah lama belum punya.
  penanda: z
    .array(z.string().max(18))
    .max(2)
    .optional()
    .describe('0-2 label KAPITAL pendek yang menamai bagian penting di gambar adegan ini, mis. "MAGNET". Dipakai Pelukis sebagai label bergaris penunjuk (atau stiker di foto cadangan)'),
  // Tidak ditampilkan lagi (emoji melayang dibuang dari gaya tipografi); tetap diterima supaya naskah lama lolos validasi.
  ikon: z.array(z.string()).max(3).optional().describe('Kosongkan'),
  latar: z.enum(LATAR),
  pose: z.enum(POSE),
  suasana: z.enum(SUASANA).describe('Rasa adegan ini: kejutan (fakta mengejutkan), misteri, serius, lucu, tenang, atau senang'),
  properti: z.string().describe('Satu benda penting di adegan, ditulis sebagai 1 emoji, mis. 🧲'),
  tahun: z.string().describe('Tahun kejadian, mis. 1941, atau kosong'),
  ilustrasi: z.string().describe('Arahan gambar untuk Pelukis (bahasa Inggris): objek utama video ini di adegan ini (utuh, dibelah, diperbesar, dibandingkan, atau berubah keadaan), dan apa yang bergerak saat narasi diucapkan. Contoh: cutaway of the rice cooker, inner pot with boiling water, magnet thermostat under the pot glowing'),
})

/** Satu besaran yang berubah sepanjang video (suhu, tahun, jumlah), tampil sebagai angka berjalan di bawah judul. */
export const Meter = z.strictObject({
  label: z.string().max(22).describe('Nama besaran, KAPITAL, mis. "PAN TEMPERATURE", "YEAR"'),
  satuan: z.string().max(10).describe('Satuan pendek di samping angka, mis. "°C", "years", atau kosong'),
  nilai: z.array(z.number()).describe('Tepat satu angka per adegan, urut sesuai adegan. Setiap angka harus disebut di narasi adegan itu atau ada di riset'),
  status: z.array(z.string().max(12)).describe('Tepat satu status per adegan, 1-2 kata KAPITAL, mis. "COOKING", "BOILING", "RISING!"'),
})

export const Naskah = z.strictObject({
  judul: z.string(),
  // Diisi kode, bukan AI: 'bedah' = format Bedah Topik (ilustrasi Pelukis), kosong = tipografi.
  format: z.literal('bedah').optional().describe('Diisi sistem, jangan diisi'),
  // Opsional: naskah lama belum punya.
  label: z.string().max(24).optional().describe('Label bab 2-3 kata KAPITAL yang tampil kecil di kiri atas sepanjang video, seperti nama segmen, mis. "POST-IT ORIGIN" atau "INSIDE A RICE COOKER". Bukan judul, tanpa angka.'),
  musik: z.enum(MUSIK).describe('Musik latar, pilih yang paling cocok dengan emosi utama cerita: ceria (penemuan, kabar baik), misteri (rahasia, kejadian aneh), santai (cerita sehari-hari, kebiasaan), epik (sejarah besar, kerajaan, angka raksasa, luar angkasa), lucu (kejadian konyol, kebetulan kocak), haru (kisah manusia, pengorbanan, inspiratif), tegang (bahaya, bencana, nyaris celaka)'),
  adegan: z.array(Adegan).min(4).max(8),
  // Opsional: hanya untuk cerita yang memang punya satu besaran yang berubah.
  meter: Meter.optional().describe('Isi HANYA kalau cerita punya satu besaran yang berubah dari adegan ke adegan dan semua nilainya dari riset. Kalau tidak ada, jangan diisi'),
  pertanyaan: z.string().max(60).describe('Pertanyaan pendek (maks 8 kata) di kartu penutup untuk memancing komentar, terkait cerita, mudah dijawab, mis. "Would you have kept the glue?" atau "What should we explain next?"'),
})
export type Naskah = z.infer<typeof Naskah>

/** Satu kata narasi dengan waktu mulai/selesai dalam detik (dari ElevenLabs). */
export type Kata = { kata: string; mulai: number; selesai: number }

/** Lama kartu penutup (nama channel + Subscribe) setelah narasi selesai. */
export const PENUTUP_DETIK = 3

export type PropsShort = {
  naskah: Naskah
  audio: string | null
  kata: Kata[]
  durasi: number
  /**
   * Gambar per adegan dari agen Ilustrator: ilustrasi Pelukis (objek), foto cadangan (path di remotion/public), atau null.
   * Gaya tipografi: ilustrasi penuh atau kartu foto; gaya kartun (naskah lama): foto sebagai latar.
   */
  gambar?: (string | Lukisan | null)[]
  /** Nama dan handle channel untuk kartu penutup. */
  channel?: { nama: string; handle: string }
}
