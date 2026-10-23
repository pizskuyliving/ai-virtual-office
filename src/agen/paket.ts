import { z } from 'zod'
import { tanyaClaude } from '../claude.ts'
import type { Video } from '../db.ts'
import { aturanTema, aturanBahasa } from '../bahasa.ts'

const Paket = z.strictObject({
  judul: z.string().max(100).describe('Judul YouTube maksimal 90 karakter, boleh 1 emoji di akhir'),
  deskripsi: z.string().describe('2-3 kalimat + sumber singkat'),
  tag: z.array(z.string()).max(12),
})

export async function agenPaket(v: Video) {
  const paket = await tanyaClaude({
    sistem: `Kamu pengemas konten YouTube Shorts. Judul memancing rasa penasaran tanpa clickbait palsu. ${aturanBahasa()} ${aturanTema()}`,
    pesan: `Naskah:\n${v.naskah}\n\nRiset (untuk sumber):\n${v.riset}`,
    skema: Paket,
  })
  // Kredit foto CC BY / CC BY-SA wajib dicantumkan. Ditempel di kode, bukan diserahkan ke AI.
  const kredit: string[] = v.kredit ? JSON.parse(v.kredit) : []
  const foto = kredit.length ? `\n\nPhotos:\n${kredit.map((k) => `- ${k}`).join('\n')}` : ''
  // Musik dan efek suara disintesis sendiri (src/audio-sintetis.ts), dicatat supaya mudah dibuktikan saat ada klaim.
  const asli = '\n\nMusic & sound effects: original, composed in-house. Narration: AI voice.'
  paket.deskripsi = `${paket.deskripsi.trim()}${foto}`.slice(0, 4900 - asli.length) + asli
  // Berhenti di tahap Bos: tidak ada pekerja otomatis, menunggu tombol di dashboard.
  return { paket: JSON.stringify(paket), tahap: 'bos' }
}
