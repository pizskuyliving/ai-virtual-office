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
  // Berhenti di tahap Bos: tidak ada pekerja otomatis, menunggu tombol di dashboard.
  return { paket: JSON.stringify(paket), tahap: 'bos' }
}
