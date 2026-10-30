import { z } from 'zod'
import { tanyaClaude } from '../claude.ts'
import type { Video } from '../db.ts'
import { aturanTema, aturanBahasa, CHANNEL_HANDLE, CHANNEL_NAMA } from '../bahasa.ts'
import { keteranganSuara } from '../pustaka-suara.ts'

// Standar paket Shorts: judul pendek dengan kata kunci di depan (feed Shorts memotong judul di ~40 karakter),
// kalimat pertama deskripsi = kalimat yang tampil di pencarian, 2-3 hashtag topik, tag dari spesifik ke umum.
const Paket = z.strictObject({
  judul: z.string().max(100).describe('Judul 40-65 karakter. Kata kunci utama (benda/tokoh/tempat) di 40 karakter pertama. Memancing rasa penasaran, tapi harus benar sesuai naskah (tanpa clickbait palsu). Title Case, tanpa HURUF KAPITAL SEMUA, tanpa hashtag, maksimal 1 emoji di akhir.'),
  pembuka: z.string().max(150).describe('Kalimat pertama deskripsi (maksimal 120 karakter): ringkasan fakta paling mengejutkan yang memuat kata kunci utama. Ini yang tampil di hasil pencarian.'),
  deskripsi: z.string().describe('2-3 kalimat lanjutan: konteks singkat dan kenapa fakta ini menarik. Tanpa hashtag, tanpa ajakan subscribe, tanpa link.'),
  sumber: z.array(z.string()).max(4).describe('1-4 sumber dari riset, format "Nama situs: URL" kalau URL ada di riset. Jangan mengarang URL.'),
  hashtag: z.array(z.string()).min(2).max(3).describe('2-3 hashtag topik dalam bahasa Inggris tanpa tanda #, huruf kecil tanpa spasi, mis. history, inventions, science. Jangan isi shorts atau nama channel.'),
  tag: z.array(z.string()).max(15).describe('10-15 tag pencarian: mulai dari yang spesifik (nama benda/tokoh/kejadian, frasa yang mungkin diketik orang) lalu ke umum (topik, "fun facts", "did you know"). Tanpa tanda #.'),
})

export async function agenPaket(v: Video) {
  const p = await tanyaClaude({
    sistem: `Kamu pengemas konten YouTube Shorts profesional yang paham SEO dan cara kerja feed Shorts. Tujuannya: orang yang melihat judul ingin menonton, dan video mudah ditemukan lewat pencarian. Kalau naskah berformat cerita (ada kolom shot, penonton jadi tokoh "you"), judul memakai sudut orang kedua yang memancing tanpa membocorkan jawaban tebakannya, mis. "What Happens If You Fall Into a Black Hole?" atau "You Have 18 Hours to Escape Pompeii". ${aturanBahasa()} ${aturanTema()}`,
    pesan: `Naskah:\n${v.naskah}\n\nRiset (untuk sumber):\n${v.riset}`,
    skema: Paket,
    ringan: true,
  })
  const hashtag = [...new Set(p.hashtag.map((h) => h.replace(/[^a-z0-9]/gi, '').toLowerCase()).filter((h) => h && h !== 'shorts'))].slice(0, 3)
  // Kredit foto CC BY / CC BY-SA wajib dicantumkan. Ditempel di kode, bukan diserahkan ke AI.
  const kredit: string[] = v.kredit ? JSON.parse(v.kredit) : []
  const bagian = [
    p.pembuka.trim(),
    p.deskripsi.trim(),
    `🔔 Subscribe to ${CHANNEL_NAMA} for a new fact every day: https://www.youtube.com/${CHANNEL_HANDLE}?sub_confirmation=1`,
    p.sumber.length ? `Sources:\n${p.sumber.map((s) => `- ${s}`).join('\n')}` : '',
    kredit.length ? `Photos:\n${kredit.map((k) => `- ${k}`).join('\n')}` : '',
    // Asal musik dan efek suara dicatat (sintetis sendiri, Freesound CC0, atau YouTube Audio Library) supaya mudah dibuktikan saat ada klaim.
    keteranganSuara(v.id, JSON.parse(v.naskah ?? '{}')),
  ].filter(Boolean)
  const akhir = `\n\n${[...hashtag, 'shorts'].map((h) => `#${h}`).join(' ')}`
  const paket = {
    judul: p.judul.trim().slice(0, 100),
    deskripsi: bagian.join('\n\n').slice(0, 4900 - akhir.length) + akhir,
    tag: [...new Set([...p.tag.map((t) => t.replace(/#/g, '').trim()), CHANNEL_NAMA.toLowerCase()])].filter(Boolean),
  }
  // Berhenti di tahap Bos: tidak ada pekerja otomatis, menunggu tombol di dashboard.
  return { paket: JSON.stringify(paket), tahap: 'bos' }
}
