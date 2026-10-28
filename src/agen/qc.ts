import { statSync } from 'node:fs'
import { z } from 'zod'
import { tanyaClaude } from '../claude.ts'
import { catat, db, type Video } from '../db.ts'
import { aturanBahasa } from '../bahasa.ts'
import type { NaskahApaPun } from '../format.ts'
import { cekKemiripan, ringkasanUntukNaskah, videoSebelumnya } from '../kemiripan.ts'
import { periksaSuara, periksaVisual } from '../periksa-hasil.ts'

const Penilaian = z.strictObject({
  lolos: z.boolean(),
  kembali_ke: z.enum(['riset', 'naskah']).describe('Tahap yang harus diulang jika tidak lolos'),
  catatan: z.string().describe('Apa yang salah dan cara memperbaikinya, singkat'),
})

const MAKS_REVISI = 2

/**
 * QC menilai hasil jadi, dari yang murah ke yang mahal: file video, kemiripan, suara (diukur kode),
 * naskah (Claude, cek fakta), lalu visual (Claude melihat frame dan foto). Masalah yang bisa diperbaiki
 * ulang otomatis dikirim ke tahap penyebabnya; masalah yang butuh perbaikan kode dicatat untuk Bos.
 */
export async function agenQC(v: Video) {
  // 1. Pemeriksaan mesin: tidak butuh AI.
  if (!v.video_path || statSync(v.video_path).size < 50_000) throw new Error('File video kosong atau rusak')
  const bisaUlang = v.revisi < MAKS_REVISI
  const untukBos: string[] = []

  // 2. Cek kemiripan dengan video sebelumnya (tanpa AI).
  const naskah: NaskahApaPun = JSON.parse(v.naskah!)
  const lain = videoSebelumnya(v.id)
  const temuan = cekKemiripan(v.topik, naskah, lain)
  const perluTulisUlang = temuan.filter((t) => t.jenis !== 'topik')
  if (perluTulisUlang.length && bisaUlang) {
    return { tahap: 'naskah', revisi: v.revisi + 1, catatan: `QC kemiripan: ${perluTulisUlang.map((t) => t.pesan).join(' ')}` }
  }
  // Topik yang mirip tidak bisa diperbaiki dengan menulis ulang, jadi diteruskan dan Bos yang memutuskan.
  untukBos.push(...temuan.map((t) => t.pesan))

  // 3. Suara: diukur dari video jadi. Narasi hilang = buat ulang suara; musik terlalu keras = urusan kode, catat untuk Bos.
  try {
    const suara = periksaSuara(v)
    const ulangSuara = suara.find((m) => m.ke === 'suara')
    if (ulangSuara && bisaUlang) return { tahap: 'suara', revisi: v.revisi + 1, catatan: `QC suara: ${ulangSuara.pesan}` }
    untukBos.push(...suara.map((m) => `Suara: ${m.pesan}.`))
  } catch (e) {
    catat(v.id, 'Tari', `cek suara dilewati: ${e instanceof Error ? e.message.slice(0, 160) : e}`)
  }

  // 4. Pemeriksaan isi: fakta di naskah harus didukung riset.
  // QC juga boleh membuka sumber untuk mengecek ulang angka, tahun, dan nama di naskah.
  const p = await tanyaClaude({
    sistem: 'Kamu editor QC YouTube Shorts sekaligus pemeriksa fakta. Cek setiap angka, tahun, nama, dan klaim di narasi dan teks layar terhadap riset; kalau ragu, buka URL sumbernya atau cari di web. Tolak (kembali_ke riset) jika fakta ternyata salah atau sumbernya lemah, dan tolak (kembali_ke naskah) jika naskah menambah detail yang tidak ada di riset, melebih-lebihkan, atau memakai mitos. Periksa juga konsistensi visual per adegan: tulisan layar, peraga_isi, dan label tahun harus cocok dengan narasi adegan yang sama (mis. label 1908 tapi layar menulis 1903 = tolak ke naskah). Tolak juga jika ada kalimat menyesatkan, hook-nya lemah, atau naskah tidak punya sudut/insight sendiri dan terasa seperti cetakan dari video sebelumnya. Tolak juga jika bahasanya tidak sesuai aturan ini: ' + aturanBahasa() + ' Untuk naskah format cerita (punya kolom shot, penonton jadi tokoh "you"): detail yang dibayangkan (apa yang dilihat atau dirasakan "you") boleh, tapi setiap klaim fakta, angka, kartu fakta, dan jawaban keputusan (keputusan.benar) harus didukung riset; tolak juga jika hook tidak langsung masuk ke situasi, keputusan tidak menggoda, atau twist bukan fakta baru. Jangan menolak karena selera gaya.',
    pesan: `Riset:\n${v.riset}\n\nNaskah:\n${v.naskah}\n\nVideo sebelumnya (jangan sampai terasa sama):\n${ringkasanUntukNaskah(lain) || '-'}`,
    skema: Penilaian,
    webSearch: true,
  })
  if (!p.lolos) {
    if (bisaUlang) return { tahap: p.kembali_ke, revisi: v.revisi + 1, catatan: `QC: ${p.catatan}` }
    // Jangan berputar selamanya: setelah 2 revisi, serahkan ke Bos dengan catatan QC.
    untukBos.unshift(`QC belum puas setelah ${v.revisi} revisi: ${p.catatan}`)
  }

  // 5. Visual: Claude melihat frame video dan foto tiap adegan.
  try {
    const vis = await periksaVisual(v)
    // Slot gambar: path foto (teks), ilustrasi Pelukis (objek), atau null. Yang dinilai "foto" hanya path foto.
    const gambar: unknown[] = v.gambar ? JSON.parse(v.gambar) : []
    const salahFoto = [...new Set(vis.foto_tidak_nyambung)].filter((n) => typeof gambar[n - 1] === 'string')
    const kepanjangan = vis.masalah.filter((m) => m.jenis === 'teks_kepanjangan')
    if (salahFoto.length && bisaUlang) {
      // Cari ulang dengan kata kunci sama hampir pasti mengembalikan foto yang sama: foto dibuang, adegan memakai peraga saja.
      for (const n of salahFoto) db.prepare('UPDATE gambar SET ditolak = 1 WHERE path = ?').run(gambar[n - 1] as string)
      for (const n of salahFoto) gambar[n - 1] = null
      const sisa = gambar.filter((g): g is string => typeof g === 'string')
      const kredit = sisa.length ? (db.prepare(`SELECT DISTINCT kredit FROM gambar WHERE kredit IS NOT NULL AND path IN (${sisa.map(() => '?').join(', ')})`).all(...sisa) as { kredit: string }[]).map((k) => k.kredit) : []
      return { tahap: 'animasi', revisi: v.revisi + 1, gambar: JSON.stringify(gambar), kredit: kredit.length ? JSON.stringify(kredit) : null, catatan: `QC visual: foto adegan ${salahFoto.join(', ')} tidak nyambung dengan narasinya, dibuang dan dirender ulang tanpa foto itu.` }
    }
    if (kepanjangan.length && bisaUlang) {
      return { tahap: 'naskah', revisi: v.revisi + 1, catatan: `QC visual: tulisan layar terlalu panjang atau terpotong (${kepanjangan.map((m) => `detik ${m.detik}: ${m.catatan}`).join('; ')}). Pendekkan baris layar.` }
    }
    if (salahFoto.length) untukBos.push(`Visual: foto adegan ${salahFoto.join(', ')} tidak nyambung.`)
    untukBos.push(...vis.masalah.map((m) => `Visual detik ${m.detik}: ${m.catatan}.`))
  } catch (e) {
    catat(v.id, 'Tari', `cek visual dilewati: ${e instanceof Error ? e.message.slice(0, 160) : e}`)
  }

  return { tahap: 'paket', catatan: untukBos.length ? `Perhatian Bos: ${untukBos.join(' ')}` : null }
}
