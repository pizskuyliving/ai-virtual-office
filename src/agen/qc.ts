import { createHash } from 'node:crypto'
import { statSync } from 'node:fs'
import { z } from 'zod'
import { tanyaClaude } from '../claude.ts'
import { catat, db, type Video } from '../db.ts'
import { aturanBahasa } from '../bahasa.ts'
import { adalahCerita, type NaskahApaPun } from '../format.ts'
import { cekKemiripan, ringkasanUntukNaskah, videoSebelumnya } from '../kemiripan.ts'
import { periksaSuara, periksaVisual } from '../periksa-hasil.ts'
import { garisWaktu } from '../../remotion/cerita/Cerita.tsx'

const Penilaian = z.strictObject({
  lolos: z.boolean(),
  kembali_ke: z.enum(['riset', 'naskah']).describe('Tahap yang harus diulang jika tidak lolos'),
  fakta_salah: z.boolean().describe('true jika ada klaim, angka, tahun, atau nama yang salah, dilebih-lebihkan, atau tidak didukung riset/sumber. false jika masalahnya hanya mutu (hook, sudut, kemiripan, bahasa)'),
  catatan: z.string().describe('Apa yang salah dan cara memperbaikinya, singkat'),
})

/**
 * Jatah kirim-balik otomatis per jenis masalah. Dulu satu angka revisi dipakai bersama (termasuk ulang durasi
 * di tahap Suara), jadi masalah visual yang sebenarnya bisa diperbaiki sendiri sering langsung jatuh ke Bos.
 */
const BATAS_ULANG = { kemiripan: 2, suara: 1, isi: 1, visual: 2 } as const
type JenisUlang = keyof typeof BATAS_ULANG

/** Berapa kali QC sudah mengirim balik video ini untuk jenis masalah itu (sejak Bos terakhir menolak, menarik, atau mencoba lagi video ini). */
export function sudahUlang(id: number, jenis: JenisUlang) {
  const r = db
    .prepare("SELECT COUNT(*) AS n FROM log WHERE video_id = ? AND agen = 'Tari' AND pesan = ? AND id > COALESCE((SELECT MAX(id) FROM log WHERE video_id = ? AND agen = 'Bos' AND (pesan LIKE 'ditolak%' OR pesan LIKE 'ditarik%' OR pesan LIKE 'coba lagi%')), 0)")
    .get(id, `ulang ${jenis}`, id) as { n: number }
  return r.n
}
export const bisaUlang = (v: Video, jenis: JenisUlang) => sudahUlang(v.id, jenis) < BATAS_ULANG[jenis]
/** Catat kirim-balik lalu kembalikan hasil tahapnya. */
export function ulang<T>(v: Video, jenis: JenisUlang, hasil: T): T {
  catat(v.id, 'Tari', `ulang ${jenis}`)
  return hasil
}

/** Jumlah tulis ulang karena cek isi: oleh Sekar sebelum Suara dan oleh QC akhir. */
function jumlahTulisUlang(id: number) {
  const r = db
    .prepare("SELECT COUNT(*) AS n FROM log WHERE video_id = ? AND agen = 'Sekar' AND pesan LIKE 'tulis ulang sebelum suara%' AND id > COALESCE((SELECT MAX(id) FROM log WHERE video_id = ? AND agen = 'Bos' AND (pesan LIKE 'ditolak%' OR pesan LIKE 'ditarik%' OR pesan LIKE 'coba lagi%')), 0)")
    .get(id, id) as { n: number }
  return r.n + sudahUlang(id, 'isi')
}

type HasilPenilaian = z.infer<typeof Penilaian>
const SISTEM_ISI = 'Kamu editor QC YouTube Shorts sekaligus pemeriksa fakta. Cek setiap angka, tahun, nama, dan klaim di narasi dan teks layar terhadap riset; kalau ragu, buka URL sumbernya atau cari di web. Tolak (kembali_ke riset) jika fakta ternyata salah atau sumbernya lemah, dan tolak (kembali_ke naskah) jika naskah menambah detail yang tidak ada di riset, melebih-lebihkan, atau memakai mitos. Periksa juga konsistensi visual per adegan: tulisan layar, peraga_isi, dan label tahun harus cocok dengan narasi adegan yang sama (mis. label 1908 tapi layar menulis 1903 = tolak ke naskah). Tolak juga jika ada kalimat menyesatkan, hook-nya lemah, atau naskah tidak punya sudut/insight sendiri dan terasa seperti cetakan dari video sebelumnya. Tolak juga jika bahasanya tidak sesuai aturan ini: ' + aturanBahasa() + ' Untuk naskah format cerita (punya kolom shot, penonton jadi tokoh "you"): detail yang dibayangkan (apa yang dilihat atau dirasakan "you") boleh, tapi setiap klaim fakta, angka, kartu fakta, dan jawaban keputusan (keputusan.benar) harus didukung riset; tolak juga jika hook tidak langsung masuk ke situasi, keputusan tidak menggoda, atau twist bukan fakta baru. Jangan menolak karena selera gaya. HUD (label/jam/tempat), penghitung angka, kartu fakta, dan hook_layar dibaca penonton sebagai fakta: tahun, tanggal, angka, dan tempat di sana harus didukung riset untuk kejadian shot itu. Kalau menolak, tulis catatan yang bisa langsung dikerjakan: sebut shot dan kolomnya, apa yang salah, dan teks penggantinya. Catatan HANYA berisi yang harus diperbaiki (maks 5 poin, ringkas); jangan menuliskan bagian yang sudah benar. Kalau lolos, catatan cukup satu kalimat. Saran yang sifatnya opsional jangan dijadikan alasan tidak lolos; fakta_salah hanya untuk klaim yang salah atau tidak didukung riset.'

const sidikNaskah = (naskah: string) => createHash('sha1').update(naskah).digest('hex').slice(0, 12)

/**
 * Cek fakta dan mutu naskah (Claude dengan pencarian web). Dijalankan Sekar sebelum Suara: kalau naskah ditolak
 * setelah suara dan semua gambar Pelukis jadi, semuanya harus dibuat ulang dan kuota Claude serta ElevenLabs habis dua kali.
 * Hasilnya dicatat di log dengan sidik naskah supaya QC akhir tidak menilai naskah yang sama lagi.
 */
export async function periksaIsi(v: Video, naskah: string): Promise<HasilPenilaian> {
  const p = await tanyaClaude({
    sistem: SISTEM_ISI,
    pesan: `Riset:\n${v.riset}\n\nNaskah:\n${naskah}\n\nVideo sebelumnya (jangan sampai terasa sama):\n${ringkasanUntukNaskah(videoSebelumnya(v.id)) || '-'}`,
    skema: Penilaian,
    webSearch: true,
  })
  catat(v.id, 'Tari', `cek isi ${sidikNaskah(naskah)} ${p.lolos ? 'lolos' : `tidak lolos (${p.fakta_salah ? 'fakta salah' : 'mutu'}, ke ${p.kembali_ke})`}: ${p.catatan}`)
  return p
}

/** Hasil cek isi yang sudah tercatat untuk naskah persis ini, atau null kalau belum pernah dicek. */
function hasilCekIsi(id: number, naskah: string): HasilPenilaian | null {
  const r = db.prepare("SELECT pesan FROM log WHERE video_id = ? AND agen = 'Tari' AND pesan LIKE ? ORDER BY id DESC LIMIT 1").get(id, `cek isi ${sidikNaskah(naskah)} %`) as { pesan: string } | undefined
  if (!r) return null
  // Baris log dibaca orang di obrolan kantor, jadi ditulis biasa: "cek isi <sidik> lolos: ..." atau
  // "cek isi <sidik> tidak lolos (fakta salah|mutu, ke riset|naskah): ...".
  const m = r.pesan.match(/^cek isi \S+ (lolos|tidak lolos \((fakta salah|mutu), ke (riset|naskah)\)): ([\s\S]*)$/)
  if (!m) return null
  return { lolos: m[1] === 'lolos', fakta_salah: m[2] === 'fakta salah', kembali_ke: (m[3] ?? 'naskah') as 'riset' | 'naskah', catatan: m[4] }
}

/** Hentikan video karena faktanya tetap tidak valid. Bos bisa membuang atau menarik ulang dari dashboard. */
export function faktaGagal(v: Video, catatan: string) {
  catat(v.id, 'Tari', `dihentikan: fakta tidak valid setelah tulis ulang. ${catatan}`.slice(0, 600))
  return { status: 'gagal' as const, catatan: `Fakta tidak valid, video dihentikan: ${catatan}` }
}

/**
 * QC menilai hasil jadi, dari yang murah ke yang mahal: file video, kemiripan, suara (diukur kode),
 * naskah (Claude, cek fakta), lalu visual (Claude melihat frame dan foto). Masalah yang bisa diperbaiki
 * ulang otomatis dikirim ke tahap penyebabnya; masalah yang butuh perbaikan kode dicatat untuk Bos.
 */
export async function agenQC(v: Video) {
  // 1. Pemeriksaan mesin: tidak butuh AI.
  if (!v.video_path || statSync(v.video_path).size < 50_000) throw new Error('File video kosong atau rusak')
  const untukBos: string[] = []

  // 2. Cek kemiripan dengan video sebelumnya (tanpa AI).
  const naskah: NaskahApaPun = JSON.parse(v.naskah!)
  const lain = videoSebelumnya(v.id)
  const temuan = cekKemiripan(v.topik, naskah, lain)
  const perluTulisUlang = temuan.filter((t) => t.jenis !== 'topik')
  if (perluTulisUlang.length && bisaUlang(v, 'kemiripan')) {
    return ulang(v, 'kemiripan', { tahap: 'naskah', revisi: v.revisi + 1, catatan: `QC kemiripan: ${perluTulisUlang.map((t) => t.pesan).join(' ')}` })
  }
  // Topik yang mirip tidak bisa diperbaiki dengan menulis ulang, jadi diteruskan dan Bos yang memutuskan.
  untukBos.push(...temuan.map((t) => t.pesan))

  // 3. Suara: diukur dari video jadi. Narasi hilang = buat ulang suara; musik terlalu keras = urusan kode, catat untuk Bos.
  try {
    const suara = periksaSuara(v)
    const ulangSuara = suara.find((m) => m.ke === 'suara')
    if (ulangSuara && bisaUlang(v, 'suara')) return ulang(v, 'suara', { tahap: 'suara', revisi: v.revisi + 1, catatan: `QC suara: ${ulangSuara.pesan}` })
    untukBos.push(...suara.map((m) => `Suara: ${m.pesan}.`))
  } catch (e) {
    catat(v.id, 'Tari', `cek suara dilewati: ${e instanceof Error ? e.message.slice(0, 160) : e}`)
  }

  // 4. Pemeriksaan isi: biasanya sudah dikerjakan Sekar sebelum Suara (lihat periksaIsi). Hasilnya dipakai ulang
  // selama naskahnya sama, jadi kuota Claude tidak terpakai dua kali untuk naskah yang sama.
  const cek = hasilCekIsi(v.id, v.naskah!)
  const p = cek ?? (await periksaIsi(v, v.naskah!))
  if (!p.lolos) {
    // Naskah yang sudah gagal di cek awal tidak dikirim balik lagi: Sekar sudah menulis ulang sesuai jatahnya.
    if (!cek && bisaUlang(v, 'isi')) return ulang(v, 'isi', { tahap: p.kembali_ke, revisi: v.revisi + 1, catatan: `QC: ${p.catatan}` })
    // Fakta yang tetap salah setelah jatah tulis ulang habis tidak boleh sampai ke Bos: video dihentikan.
    if (p.fakta_salah) return faktaGagal(v, p.catatan)
    // Masalah mutu: jangan berputar selamanya, serahkan ke Bos dengan catatan QC.
    untukBos.unshift(`QC belum puas setelah ${jumlahTulisUlang(v.id)} kali tulis ulang: ${p.catatan}`)
  }

  // 5. Visual: Claude melihat frame video dan foto tiap adegan.
  try {
    const vis = await periksaVisual(v)
    // Slot gambar: path foto (teks), ilustrasi Pelukis (objek), atau null. Yang dinilai "foto" hanya path foto.
    const gambar: unknown[] = v.gambar ? JSON.parse(v.gambar) : []
    const salahFoto = [...new Set(vis.foto_tidak_nyambung)].filter((n) => typeof gambar[n - 1] === 'string')
    const kepanjangan = vis.masalah.filter((m) => m.jenis === 'teks_kepanjangan')
    if (salahFoto.length && bisaUlang(v, 'visual')) {
      // Cari ulang dengan kata kunci sama hampir pasti mengembalikan foto yang sama: foto dibuang, adegan memakai peraga saja.
      for (const n of salahFoto) db.prepare('UPDATE gambar SET ditolak = 1 WHERE path = ?').run(gambar[n - 1] as string)
      for (const n of salahFoto) gambar[n - 1] = null
      const sisa = gambar.filter((g): g is string => typeof g === 'string')
      const kredit = sisa.length ? (db.prepare(`SELECT DISTINCT kredit FROM gambar WHERE kredit IS NOT NULL AND path IN (${sisa.map(() => '?').join(', ')})`).all(...sisa) as { kredit: string }[]).map((k) => k.kredit) : []
      return ulang(v, 'visual', { tahap: 'animasi', revisi: v.revisi + 1, gambar: JSON.stringify(gambar), kredit: kredit.length ? JSON.stringify(kredit) : null, catatan: `QC visual: foto adegan ${salahFoto.join(', ')} tidak nyambung dengan narasinya, dibuang dan dirender ulang tanpa foto itu.` })
    }
    if (kepanjangan.length && bisaUlang(v, 'visual')) {
      return ulang(v, 'visual', { tahap: 'naskah', revisi: v.revisi + 1, catatan: `QC visual: tulisan layar terlalu panjang atau terpotong (${kepanjangan.map((m) => `detik ${m.detik}: ${m.catatan}`).join('; ')}). Pendekkan baris layar.` })
    }
    // Format cerita: label yang menimpa atau frame rusak diperbaiki dengan menggambar ulang shot itu saja.
    // Pelukis membaca baris "QC visual shot N: ..." dari catatan; shot lain tetap memakai gambar simpanan.
    const tata = vis.masalah.filter((m) => m.jenis === 'tata_letak' || m.jenis === 'frame_rusak')
    if (adalahCerita(naskah) && tata.length && v.kata && bisaUlang(v, 'visual')) {
      const { batas } = garisWaktu(naskah, JSON.parse(v.kata))
      const perShot = new Map<number, string[]>()
      for (const m of tata) {
        const i = batas.findIndex((b) => m.detik >= b.mulai && m.detik < b.selesai)
        if (i >= 0) perShot.set(i, [...(perShot.get(i) ?? []), m.catatan])
      }
      if (perShot.size) {
        const catatan = [...perShot].map(([i, c]) => `QC visual shot ${i + 1}: ${c.join('; ')}`).join('\n')
        return ulang(v, 'visual', { tahap: 'ilustrasi', revisi: v.revisi + 1, catatan })
      }
    }
    if (salahFoto.length) untukBos.push(`Visual: foto adegan ${salahFoto.join(', ')} tidak nyambung.`)
    untukBos.push(...vis.masalah.map((m) => `Visual detik ${m.detik}: ${m.catatan}.`))
  } catch (e) {
    catat(v.id, 'Tari', `cek visual dilewati: ${e instanceof Error ? e.message.slice(0, 160) : e}`)
  }

  return { tahap: 'paket', catatan: untukBos.length ? `Perhatian Bos: ${untukBos.join(' ')}` : null }
}
