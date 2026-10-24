import { statSync } from 'node:fs'
import { z } from 'zod'
import { tanyaClaude } from '../claude.ts'
import type { Video } from '../db.ts'
import { aturanBahasa } from '../bahasa.ts'
import type { NaskahApaPun } from '../format.ts'
import { cekKemiripan, ringkasanUntukNaskah, videoSebelumnya } from '../kemiripan.ts'

const Penilaian = z.strictObject({
  lolos: z.boolean(),
  kembali_ke: z.enum(['riset', 'naskah']).describe('Tahap yang harus diulang jika tidak lolos'),
  catatan: z.string().describe('Apa yang salah dan cara memperbaikinya, singkat'),
})

const MAKS_REVISI = 2

export async function agenQC(v: Video) {
  // 1. Pemeriksaan mesin: tidak butuh AI.
  if (!v.video_path || statSync(v.video_path).size < 50_000) throw new Error('File video kosong atau rusak')

  // 2. Cek kemiripan dengan video sebelumnya (tanpa AI).
  const naskah: NaskahApaPun = JSON.parse(v.naskah!)
  const lain = videoSebelumnya(v.id)
  const temuan = cekKemiripan(v.topik, naskah, lain)
  const perluTulisUlang = temuan.filter((t) => t.jenis !== 'topik')
  const topikDobel = temuan.filter((t) => t.jenis === 'topik')
  if (perluTulisUlang.length && v.revisi < MAKS_REVISI) {
    return { tahap: 'naskah', revisi: v.revisi + 1, catatan: `QC kemiripan: ${perluTulisUlang.map((t) => t.pesan).join(' ')}` }
  }
  // Topik yang mirip tidak bisa diperbaiki dengan menulis ulang, jadi diteruskan dan Bos yang memutuskan.
  const catatanMirip = [...topikDobel, ...perluTulisUlang].map((t) => t.pesan).join(' ')

  // 3. Pemeriksaan isi: fakta di naskah harus didukung riset.
  // QC juga boleh membuka sumber untuk mengecek ulang angka, tahun, dan nama di naskah.
  const p = await tanyaClaude({
    sistem: 'Kamu editor QC YouTube Shorts sekaligus pemeriksa fakta. Cek setiap angka, tahun, nama, dan klaim di narasi dan teks layar terhadap riset; kalau ragu, buka URL sumbernya atau cari di web. Tolak (kembali_ke riset) jika fakta ternyata salah atau sumbernya lemah, dan tolak (kembali_ke naskah) jika naskah menambah detail yang tidak ada di riset, melebih-lebihkan, atau memakai mitos. Periksa juga konsistensi visual per adegan: tulisan layar, peraga_isi, dan label tahun harus cocok dengan narasi adegan yang sama (mis. label 1908 tapi layar menulis 1903 = tolak ke naskah). Tolak juga jika ada kalimat menyesatkan, hook-nya lemah, atau naskah tidak punya sudut/insight sendiri dan terasa seperti cetakan dari video sebelumnya. Tolak juga jika bahasanya tidak sesuai aturan ini: ' + aturanBahasa() + ' Untuk naskah format cerita (punya kolom shot, penonton jadi tokoh "you"): detail yang dibayangkan (apa yang dilihat atau dirasakan "you") boleh, tapi setiap klaim fakta, angka, kartu fakta, dan jawaban keputusan (keputusan.benar) harus didukung riset; tolak juga jika hook tidak langsung masuk ke situasi, keputusan tidak menggoda, atau twist bukan fakta baru. Jangan menolak karena selera gaya.',
    pesan: `Riset:\n${v.riset}\n\nNaskah:\n${v.naskah}\n\nVideo sebelumnya (jangan sampai terasa sama):\n${ringkasanUntukNaskah(lain) || '-'}`,
    skema: Penilaian,
    webSearch: true,
  })
  if (p.lolos) return { tahap: 'paket', catatan: catatanMirip ? `Perhatian Bos: ${catatanMirip}` : null }
  // Jangan berputar selamanya: setelah 2 revisi, serahkan ke Bos dengan catatan QC.
  if (v.revisi >= MAKS_REVISI) return { tahap: 'paket', catatan: `QC belum puas setelah ${v.revisi} revisi: ${p.catatan}${catatanMirip ? ` ${catatanMirip}` : ''}` }
  return { tahap: p.kembali_ke, revisi: v.revisi + 1, catatan: `QC: ${p.catatan}` }
}
