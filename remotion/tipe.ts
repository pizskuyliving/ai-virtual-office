import { z } from 'zod'

// Daftar ini adalah "kostum dan panggung" yang sudah digambar di remotion/Adegan.tsx.
// Penulis naskah hanya boleh memilih dari sini, supaya animasi bisa dibuat otomatis.
// Mau latar baru? Tambah namanya di sini lalu gambar di LATAR (Adegan.tsx).
export const LATAR = ['lab', 'pantai', 'gunung', 'dapur', 'kantor', 'kota'] as const
export const POSE = ['berdiri', 'kaget', 'menunjuk', 'berpikir', 'senang'] as const
// Suasana adegan menentukan gerak kamera dan efek suara. Musik dipilih sekali per video.
export const SUASANA = ['kejutan', 'misteri', 'serius', 'lucu', 'tenang', 'senang'] as const
export const MUSIK = ['ceria', 'misteri', 'santai'] as const

export const Adegan = z.strictObject({
  narasi: z.string().describe('Kalimat yang dibaca pengisi suara'),
  teks_layar: z.string().describe('2-5 kata kunci yang muncul besar di layar'),
  latar: z.enum(LATAR),
  pose: z.enum(POSE),
  suasana: z.enum(SUASANA).describe('Rasa adegan ini: kejutan (fakta mengejutkan), misteri, serius, lucu, tenang, atau senang'),
  properti: z.string().describe('Satu benda penting di adegan, ditulis sebagai 1 emoji, mis. 🧲'),
  tahun: z.string().describe('Tahun kejadian, mis. 1941, atau kosong'),
  ilustrasi: z.string().describe('Dalam bahasa Inggris: tempat, era, benda, dan suasana untuk gambar latar adegan ini. Tanpa orang, tanpa tulisan. Contoh: 1940s radar laboratory, glowing vacuum tubes, warm evening light'),
})

export const Naskah = z.strictObject({
  judul: z.string(),
  musik: z.enum(MUSIK).describe('Musik latar: ceria (penemuan, kabar baik), misteri (rahasia, kejadian aneh), santai (cerita sehari-hari)'),
  adegan: z.array(Adegan).min(4).max(8),
})
export type Naskah = z.infer<typeof Naskah>

/** Satu kata narasi dengan waktu mulai/selesai dalam detik (dari ElevenLabs). */
export type Kata = { kata: string; mulai: number; selesai: number }

export type PropsShort = {
  naskah: Naskah
  audio: string | null
  kata: Kata[]
  durasi: number
  /** Gambar latar per adegan dari agen Ilustrator (path di remotion/public), null = latar kartun. */
  gambar?: (string | null)[]
}
