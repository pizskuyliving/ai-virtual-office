import { z } from 'zod'
import { tanyaClaude } from '../claude.ts'
import type { Video } from '../db.ts'
import { BAHASA, aturanTema } from '../bahasa.ts'
import { formatVideo } from '../format.ts'

const Fakta = z.strictObject({
  klaim: z.string().describe('Satu fakta spesifik: siapa, apa, kapan, di mana, berapa'),
  sumber: z.array(z.string()).describe('URL halaman yang memuat fakta ini (dibuka, atau 2 hasil pencarian tepercaya)'),
})

const Riset = z.strictObject({
  ringkasan: z.string(),
  fakta: z.array(Fakta).describe('Hanya fakta yang sudah dicek di sumber'),
  kejutan: z.string().describe('Detail paling mengejutkan untuk hook, harus salah satu dari fakta di atas'),
  mitos: z.array(z.string()).describe('Versi cerita populer yang ternyata salah atau belum terbukti, supaya tidak dipakai'),
  sumber: z.array(z.string()).describe('Semua URL sumber'),
})

const MIN_FAKTA = 4
const MIN_DOMAIN = 2

const domain = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

export async function agenRiset(v: Video) {
  const hasil = await tanyaClaude({
    sistem: [
      'Kamu periset konten edukasi untuk YouTube Shorts. Semua isi video harus fakta yang sebenarnya.',
      aturanTema(),
      'Cari di web dan buka halamannya bila bisa. Kalau sebuah halaman gagal dibuka, fakta tetap boleh dipakai asalkan muncul sama persis di minimal 2 hasil pencarian dari situs tepercaya yang berbeda; cantumkan URL keduanya. Utamakan sumber primer dan tepercaya: situs resmi, museum, universitas, jurnal, ensiklopedia (Britannica), media besar. Wikipedia boleh sebagai titik awal, tapi cek ke sumber yang dikutipnya.',
      'Setiap fakta wajib punya minimal satu URL yang memuat fakta itu. Angka, tahun, nama, dan kutipan harus persis seperti di sumber. Kalau dua sumber berbeda, pakai yang lebih primer dan sebutkan bedanya di ringkasan.',
      'Jangan mengarang, jangan membulatkan angka secara berlebihan, dan jangan memasukkan fakta yang tidak bisa kamu temukan sumbernya. Cerita populer yang ternyata mitos masukkan ke kolom mitos, bukan ke fakta.',
      'Kalau topiknya sendiri ternyata mitos, tulis itu di ringkasan dan jadikan kebenarannya sebagai cerita.',
      BAHASA === 'en' ? 'Penonton dari AS dan global: utamakan sumber berbahasa Inggris dan tulis hasil riset dalam bahasa Inggris.' : '',
      formatVideo(v) === 'cerita' ? 'Video dibuat sebagai cerita dengan penonton sebagai tokoh ("you"). Kumpulkan juga: urutan kejadian atau akibat yang bisa dialami langsung (apa yang terjadi detik/jam/hari demi hari), angka dan waktu yang konkret, serta satu titik keputusan atau tebakan A/B yang jawabannya mengejutkan dan didukung sumber. Tulis titik keputusan itu di ringkasan. Kalau topiknya kaya (kronologi panjang, banyak tahap), kumpulkan sampai 10-12 fakta kuat supaya videonya bisa lebih panjang.' : '',
      'SESUAI JUDUL: semua fakta harus menjawab topik/judul persis seperti yang dicari penonton. Untuk setiap klaim yang dijanjikan judul (siapa, apa, berapa, kapan), harus ada fakta bersumber yang membuktikannya; kalau judulnya ternyata tidak didukung sumber, katakan di ringkasan dan usulkan sudut yang benar. Jangan mengisi dengan fakta dari topik lain yang hanya mirip.',
      'Tulis setiap fakta lengkap dengan konteksnya supaya penulis tidak perlu mengarang: tahun/tanggal dan tempat kejadian itu sendiri (bukan tahun peristiwa lain di sekitarnya), satuan, dan kalau sumber memberi rentang atau perkiraan, tulis sebagai rentang/perkiraan ("12-21", "about"). Kalau waktu suatu kejadian tidak diketahui pasti, tulis "date unclear".',
      'Video berdurasi 60-90 detik, jadi kumpulkan minimal 7-8 fakta kuat yang saling menyambung (sebab, proses, angka, akibat, perbandingan), bukan hanya satu kejutan. Pilih topik yang cukup kaya untuk itu.',
    ].filter(Boolean).join(' '),
    pesan: `Riset topik untuk Short 60-90 detik: ${v.topik}${v.seri ? ` (seri: ${v.seri})` : ''}${v.catatan ? `\n\nRiset sebelumnya ditolak QC dengan catatan ini, perbaiki tepat di situ (cek ulang faktanya, ganti atau buang yang salah):\n${v.catatan}` : ''}`,
    skema: Riset,
    webSearch: true,
  })

  // Dicek di kode: fakta tanpa sumber dibuang, dan riset harus bersandar pada lebih dari satu situs.
  const fakta = hasil.fakta.filter((f) => f.sumber.some((u) => domain(u)))
  const domainUnik = new Set([...fakta.flatMap((f) => f.sumber), ...hasil.sumber].map(domain).filter(Boolean))
  if (fakta.length < MIN_FAKTA) throw new Error(`Riset hanya punya ${fakta.length} fakta bersumber, minimal ${MIN_FAKTA}. Cari ulang.`)
  if (domainUnik.size < MIN_DOMAIN) throw new Error(`Riset hanya dari ${domainUnik.size} situs, minimal ${MIN_DOMAIN}. Cari sumber lain.`)

  return { riset: JSON.stringify({ ...hasil, fakta }), tahap: 'naskah' }
}
