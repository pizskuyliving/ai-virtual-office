import { z } from 'zod'
import { db, catat, ideHariIni, MAKS_IDE_PER_HARI, type Video } from './db.ts'
import { tanyaClaude } from './claude.ts'
import { Naskah } from '../remotion/tipe.ts'
import { NaskahCerita } from '../remotion/cerita/tipe.ts'
import { adalahCerita, narasiDari, type NaskahApaPun } from './format.ts'
import { cekCerita } from './agen/naskah-cerita.ts'
import { cekAngkaLayar, rapikanTahun } from './konsisten.ts'
import { aturanBahasa, aturanTema, CHANNEL_NAMA } from './bahasa.ts'
import { miripTeks } from './kemiripan.ts'

// Tim kantor: nama tampil + rupa yang bisa diganti Bos, dan pekerja rekrutan berbasis instruksi.
// ID pekerja tetap (Raka, Sekar, ...) tidak pernah berubah: dipakai di log, tabel agen, dan kursi kantor.
// Yang berubah hanya nama yang tampil, jadi riwayat lama ikut memakai nama baru.
db.exec(`
  CREATE TABLE IF NOT EXISTS profil (
    id      TEXT PRIMARY KEY,
    nama    TEXT NOT NULL,
    gender  TEXT,
    rupa    TEXT,
    jenis   TEXT NOT NULL DEFAULT 'tetap',
    peran   TEXT,
    tugas   TEXT,
    ubah    TEXT,
    status  TEXT NOT NULL DEFAULT 'aktif',
    uji     TEXT,
    dibuat  TEXT DEFAULT CURRENT_TIMESTAMP
  );
`)

export const TETAP: { id: string; peran: string; gender: 'L' | 'P' }[] = [
  { id: 'Raka', peran: 'Riset', gender: 'L' },
  { id: 'Sekar', peran: 'Naskah + judul', gender: 'P' },
  { id: 'Bayu', peran: 'Suara', gender: 'L' },
  { id: 'Laras', peran: 'Foto', gender: 'P' },
  { id: 'Dewi', peran: 'Animasi', gender: 'P' },
  { id: 'Tari', peran: 'QC & analis', gender: 'P' },
  { id: 'Yoga', peran: 'YouTube', gender: 'L' },
  { id: 'Nadia', peran: 'Sosmed', gender: 'P' },
  { id: 'Bos', peran: 'Kamu', gender: 'L' },
]
export const MAKS_REKRUTAN = 4

/** Apa yang boleh diubah rekrutan, dan di mana dia bekerja dalam alur. */
export const UBAH = {
  naskah: { label: 'Naskah', sebelum: 'suara' },
  paket: { label: 'Judul & deskripsi', sebelum: 'bos' },
  catatan: { label: 'Catatan untuk Bos', sebelum: 'bos' },
  topik: { label: 'Usul topik baru', sebelum: null },
} as const
type Ubah = keyof typeof UBAH

const HEX = z.string().regex(/^#[0-9a-fA-F]{6}$/)
export const Rupa = z.strictObject({
  gaya: z.strictObject({
    rambut: z.enum(['pendek', 'acak', 'tebal', 'samping', 'panjang', 'cepol', 'cepol1']),
    kacamata: z.union([z.boolean(), HEX]).optional(),
    jenggot: z.boolean().optional(),
    topi: HEX.optional(),
    topiBentuk: z.enum(['pet', 'bucket']).optional(),
    jaket: HEX.optional(),
    kerah: HEX.optional(),
    tali: HEX.optional(),
    kancing: HEX.optional(),
    rok: HEX.optional(),
    jepit: HEX.optional(),
  }),
  warna: z.strictObject({ h: HEX, s: HEX, t: HEX, p: HEX, o: HEX, mata: HEX.optional() }),
})
const Nama = z.string().trim().regex(/^[\p{L}][\p{L} .'-]{0,15}$/u, 'Nama 1-16 huruf (boleh spasi, titik, tanda hubung)')
export const UbahProfil = z.strictObject({ nama: Nama, gender: z.enum(['L', 'P']), rupa: Rupa.nullable() })
export const Rekrut = z.strictObject({
  nama: Nama,
  gender: z.enum(['L', 'P']),
  rupa: Rupa,
  peran: z.string().trim().min(2).max(30),
  tugas: z.string().trim().min(10).max(1500),
  ubah: z.enum(['naskah', 'paket', 'catatan', 'topik']),
})

type Baris = { id: string; nama: string; gender: string | null; rupa: string | null; jenis: string; peran: string | null; tugas: string | null; ubah: Ubah | null; status: string; uji: string | null; dibuat: string }
export type Pekerja = { id: string; nama: string; peran: string; gender: string; rupa: unknown; jenis: 'tetap' | 'rekrutan'; tugas?: string; ubah?: Ubah; status: string; uji?: unknown }

export function daftarTim(): Pekerja[] {
  const baris = new Map((db.prepare('SELECT * FROM profil').all() as Baris[]).map((b) => [b.id, b]))
  const tetap = TETAP.map((t): Pekerja => {
    const b = baris.get(t.id)
    return { id: t.id, nama: b?.nama ?? t.id, peran: t.peran, gender: b?.gender ?? t.gender, rupa: b?.rupa ? JSON.parse(b.rupa) : null, jenis: 'tetap', status: 'aktif' }
  })
  const rekrutan = [...baris.values()].filter((b) => b.jenis === 'rekrutan').sort((a, b) => a.dibuat.localeCompare(b.dibuat) || a.id.localeCompare(b.id))
    .map((b): Pekerja => ({ id: b.id, nama: b.nama, peran: b.peran ?? '', gender: b.gender ?? 'L', rupa: b.rupa ? JSON.parse(b.rupa) : null, jenis: 'rekrutan', tugas: b.tugas ?? '', ubah: b.ubah ?? 'catatan', status: b.status, uji: b.uji ? JSON.parse(b.uji) : null }))
  return [...tetap, ...rekrutan]
}

export const rekrutan = (status?: string) => daftarTim().filter((p) => p.jenis === 'rekrutan' && (!status || p.status === status))

/** Nama tampil untuk ID pekerja (log lama pun ikut nama baru). */
export function nm(id: string) {
  const b = db.prepare('SELECT nama FROM profil WHERE id = ?').get(id) as { nama: string } | undefined
  return b?.nama ?? id
}

function namaDipakai(nama: string, kecuali: string) {
  const kecil = nama.toLowerCase()
  return daftarTim().some((p) => p.id !== kecuali && (p.nama.toLowerCase() === kecil || p.id.toLowerCase() === kecil)) || ['sistem', 'manajer'].includes(kecil)
}

export function ubahProfil(id: string, data: z.infer<typeof UbahProfil>) {
  const p = daftarTim().find((x) => x.id === id)
  if (!p) throw new Error('Pekerja tidak ada')
  if (namaDipakai(data.nama, id)) throw new Error(`Nama "${data.nama}" sudah dipakai pekerja lain`)
  if (p.jenis === 'rekrutan' && !data.rupa) throw new Error('Rekrutan wajib punya rupa')
  const rupa = data.rupa ? JSON.stringify(data.rupa) : null
  db.prepare(`INSERT INTO profil (id, nama, gender, rupa) VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET nama = excluded.nama, gender = excluded.gender, rupa = excluded.rupa`).run(id, data.nama, data.gender, rupa)
  if (p.nama !== data.nama) catat(null, 'Bos', `${p.nama} sekarang bernama ${data.nama}`)
}

export function rekrut(data: z.infer<typeof Rekrut>) {
  if (rekrutan().length >= MAKS_REKRUTAN) throw new Error(`Maksimal ${MAKS_REKRUTAN} rekrutan`)
  if (namaDipakai(data.nama, '')) throw new Error(`Nama "${data.nama}" sudah dipakai pekerja lain`)
  // ID = rekrut1, rekrut2, ... (huruf+angka saja supaya aman dipakai sebagai nama tahap di log).
  const ada = new Set((db.prepare("SELECT id FROM profil WHERE jenis = 'rekrutan'").all() as { id: string }[]).map((r) => r.id))
  let n = 1
  while (ada.has(`rekrut${n}`)) n++
  const id = `rekrut${n}`
  db.prepare("INSERT INTO profil (id, nama, gender, rupa, jenis, peran, tugas, ubah, status) VALUES (?, ?, ?, ?, 'rekrutan', ?, ?, ?, 'uji')")
    .run(id, data.nama, data.gender, JSON.stringify(data.rupa), data.peran, data.tugas, data.ubah)
  return id
}

export function ubahTugas(id: string, data: Pick<z.infer<typeof Rekrut>, 'peran' | 'tugas' | 'ubah'>) {
  const p = rekrutan().find((x) => x.id === id)
  if (!p) throw new Error('Rekrutan tidak ada')
  // Lepas dulu, selagi jenis tugas lama masih tersimpan: tujuan video ditentukan dari situ.
  lepasVideo(id)
  // Tugas berubah = harus uji coba lagi sebelum bekerja di video sungguhan.
  db.prepare("UPDATE profil SET peran = ?, tugas = ?, ubah = ?, status = 'uji', uji = NULL WHERE id = ?").run(data.peran, data.tugas, data.ubah, id)
}

export function aturStatus(id: string, status: 'aktif' | 'istirahat') {
  const p = rekrutan().find((x) => x.id === id)
  if (!p) throw new Error('Rekrutan tidak ada')
  if (status === 'aktif' && p.status === 'uji' && !(p.uji as Uji | null)?.sesudah) throw new Error('Uji coba dulu sebelum diterima')
  db.prepare('UPDATE profil SET status = ? WHERE id = ?').run(status, id)
  catat(null, 'Bos', status === 'aktif' ? `${p.nama} mulai bekerja sebagai ${p.peran}` : `${p.nama} diistirahatkan`)
  if (status !== 'aktif') lepasVideo(id)
}

export function pecat(id: string) {
  const p = rekrutan().find((x) => x.id === id)
  if (!p) throw new Error('Rekrutan tidak ada')
  lepasVideo(id)
  db.prepare('DELETE FROM profil WHERE id = ?').run(id)
  db.prepare('DELETE FROM agen WHERE nama = ?').run(id)
  catat(null, 'Bos', `${p.nama} tidak lagi di tim`)
}

// ---------- Alur kerja ----------

/** Rekrutan aktif yang bekerja sebelum tahap `target`, urut sesuai waktu direkrut. */
const kelompok = (target: string) => rekrutan('aktif').filter((r) => r.ubah && UBAH[r.ubah].sebelum === target)

/**
 * Dipanggil orchestrator setiap ada video pindah tahap: kalau ada rekrutan aktif sebelum tahap tujuan,
 * video mampir dulu ke rekrutan itu. `dari` = tahap asal (pekerja tetap atau rekrutan).
 */
export function tahapBerikut(dari: string, ke: string) {
  const r = rekrutan().find((x) => x.id === dari)
  if (r) {
    // Dari rekrutan: lanjut ke rekrutan berikutnya di kelompok yang sama, atau ke tujuan aslinya.
    const target = r.ubah ? UBAH[r.ubah].sebelum : null
    if (!target) return ke
    const daftar = kelompok(target)
    const i = daftar.findIndex((x) => x.id === dari)
    return daftar[i + 1]?.id ?? target
  }
  if ((ke === 'suara' && dari === 'naskah') || (ke === 'bos' && dari === 'paket')) return kelompok(ke)[0]?.id ?? ke
  return ke
}

/**
 * Video yang menunggu rekrutan yang tidak aktif lagi langsung lanjut ke tujuan rekrutan itu (pengedit naskah = Suara).
 * Bukan dari ada/tidaknya paket: video yang ditolak atau ditarik masih menyimpan paket lama.
 */
export function lepasVideo(id?: string) {
  const semua = rekrutan()
  const aktif = new Set(semua.filter((r) => r.status === 'aktif').map((r) => r.id))
  const rows = db.prepare("SELECT id, tahap, paket FROM video WHERE tahap LIKE 'rekrut%' AND status != 'jalan'").all() as { id: number; tahap: string; paket: string | null }[]
  for (const v of rows) {
    if (id ? v.tahap !== id : aktif.has(v.tahap)) continue
    const r = semua.find((x) => x.id === v.tahap)
    const ke = (r?.ubah && UBAH[r.ubah].sebelum) || (v.paket ? 'bos' : 'suara')
    db.prepare("UPDATE video SET tahap = ?, status = 'antri' WHERE id = ?").run(ke, v.id)
  }
}

// ---------- Pekerjaan rekrutan ----------

export type Uji = { video_id: number | null; judul: string; sebelum: string; sesudah: string; alasan: string; waktu: string; galat?: string }
type HasilKerja = { sebelum: string; sesudah: string; alasan: string; ubahan: Partial<Video>; ide?: string[] }

const teksNaskah = (n: NaskahApaPun) => narasiDari(n).join('\n')
const PISAH_KREDIT = '\n\nPhotos:\n'
const teksPaket = (p: { judul: string; deskripsi: string; tag: string[] }) => `Judul: ${p.judul}\n\n${p.deskripsi}\n\nTag: ${p.tag.join(', ')}`

function sistemRekrutan(r: Pekerja, tambahan: string) {
  return [
    `Kamu ${r.nama}, ${r.peran} di studio YouTube Shorts "${CHANNEL_NAMA}".`,
    `Tugas dari Bos (ikuti):\n${r.tugas}`,
    'Aturan tetap (lebih penting dari tugas di atas): jangan mengarang fakta, angka, tahun, nama, atau sumber baru; pertahankan yang sudah ada persis sama. Kerjakan hanya bagian yang diminta tugasmu. Kalau sudah bagus, kembalikan apa adanya dan bilang begitu di alasan.',
    aturanBahasa(),
    aturanTema(),
    tambahan,
    'Isi "alasan" dalam bahasa Indonesia, 1-2 kalimat santai untuk Bos: apa yang kamu ubah dan kenapa.',
  ].join('\n')
}

const Alasan = z.string().max(400)

export async function kerjakan(r: Pekerja, v: Video | null): Promise<HasilKerja> {
  if (r.ubah === 'topik') {
    const lama = (db.prepare('SELECT topik FROM video ORDER BY id DESC LIMIT 200').all() as { topik: string }[]).map((x) => x.topik)
    const hasil = await tanyaClaude({
      sistem: sistemRekrutan(r, 'Cari ide topik video lewat web search. Hanya fakta yang bisa dibuktikan dari 2 sumber atau lebih. Tulis topik dalam bahasa Inggris, satu kalimat spesifik.'),
      pesan: `Topik yang sudah pernah dibuat (jangan diulang atau mirip):\n${lama.map((t) => `- ${t}`).join('\n') || '-'}\n\nBeri maksimal 3 ide.`,
      skema: z.strictObject({ ide: z.array(z.strictObject({ topik: z.string().max(200), sumber: z.string().max(300) })).max(3), alasan: Alasan }),
      webSearch: true,
    })
    const ide = hasil.ide.map((i) => i.topik.trim()).filter((t) => t && lama.every((l) => miripTeks(t, l, false) < 0.6))
    return { sebelum: '', sesudah: ide.map((t, i) => `${i + 1}. ${t}`).join('\n') || '(tidak ada ide baru yang cukup beda)', alasan: hasil.alasan, ubahan: {}, ide }
  }
  if (!v) throw new Error('Belum ada video untuk dikerjakan')
  if (r.ubah === 'naskah') {
    if (!v.naskah) throw new Error('Video ini belum punya naskah')
    const mentah = JSON.parse(v.naskah)
    if (adalahCerita(mentah)) {
      // Format cerita: struktur hook-keputusan-jawaban-twist dan isi visual harus tetap utuh.
      const lama = NaskahCerita.parse(mentah)
      const hasil = await tanyaClaude({
        sistem: sistemRekrutan(r, 'Kamu menerima naskah format cerita (JSON). Kembalikan naskah lengkap dengan format sama persis: jumlah dan peran shot tetap, kolom visual boleh disesuaikan kalau narasinya berubah. Kolom panjang dan batas katanya tetap (pendek maks 85, sedang maks 130, panjang maks 175 kata).'),
        pesan: `Topik: ${v.topik}\n\nRiset:\n${v.riset ?? '-'}\n\nNaskah:\n${v.naskah}`,
        skema: z.strictObject({ naskah: NaskahCerita, alasan: Alasan }),
      })
      const masalah = cekCerita(hasil.naskah, v.riset ?? '')
      if (masalah.length) throw new Error(`Naskah cerita belum sesuai: ${masalah.join('; ')}`)
      return { sebelum: teksNaskah(lama), sesudah: teksNaskah(hasil.naskah), alasan: hasil.alasan, ubahan: { naskah: JSON.stringify(hasil.naskah) } }
    }
    const lama = Naskah.parse(mentah)
    const hasil = await tanyaClaude({
      sistem: sistemRekrutan(r, 'Kamu menerima naskah JSON. Kembalikan naskah lengkap dengan format sama persis. Kalau narasi berubah, sesuaikan juga "layar" adegan itu (kata-kata dari narasi, urutan sama). Total narasi maksimal 95 kata, jumlah adegan tetap.'),
      pesan: `Topik: ${v.topik}\n\nRiset:\n${v.riset ?? '-'}\n\nNaskah:\n${v.naskah}`,
      skema: z.strictObject({ naskah: Naskah, alasan: Alasan }),
    })
    const baru = hasil.naskah
    // Tanda format milik kode, bukan rekrutan: naskah Bedah Topik tetap Bedah Topik.
    if (lama.format) baru.format = lama.format
    else delete baru.format
    const masalah = cekAngkaLayar(baru, v.riset ?? '')
    if (masalah.length) throw new Error(`Angka di layar tidak cocok: ${masalah.join('; ')}`)
    rapikanTahun(baru)
    const kata = baru.adegan.map((a) => a.narasi).join(' ').split(/\s+/).length
    if (kata > 95) throw new Error(`Naskah jadi ${kata} kata, maksimal 95`)
    return { sebelum: teksNaskah(lama), sesudah: teksNaskah(baru), alasan: hasil.alasan, ubahan: { naskah: JSON.stringify(baru) } }
  }
  if (r.ubah === 'paket') {
    if (!v.paket) throw new Error('Video ini belum punya judul & deskripsi')
    const lama = JSON.parse(v.paket) as { judul: string; deskripsi: string; tag: string[] }
    // Kredit foto ditempel di kode; rekrutan tidak boleh mengubah atau menghapusnya.
    const [isi, ...kredit] = lama.deskripsi.split(PISAH_KREDIT)
    const hasil = await tanyaClaude({
      sistem: sistemRekrutan(r, 'Kamu menerima judul, deskripsi, dan tag YouTube. Judul maksimal 90 karakter.'),
      pesan: `Naskah:\n${v.naskah ?? '-'}\n\nJudul: ${lama.judul}\nDeskripsi:\n${isi}\nTag: ${lama.tag.join(', ')}`,
      skema: z.strictObject({ judul: z.string().max(100), deskripsi: z.string().max(3000), tag: z.array(z.string()).max(12), alasan: Alasan }),
      ringan: true,
    })
    const baru = { judul: hasil.judul, deskripsi: [hasil.deskripsi.trim(), ...kredit].join(PISAH_KREDIT).slice(0, 4900), tag: hasil.tag }
    return { sebelum: teksPaket({ ...lama, deskripsi: isi }), sesudah: teksPaket({ ...baru, deskripsi: hasil.deskripsi.trim() }), alasan: hasil.alasan, ubahan: { paket: JSON.stringify(baru) } }
  }
  // catatan: tidak mengubah video, hanya memberi saran yang tampil di kartu Meja Bos.
  const hasil = await tanyaClaude({
    sistem: sistemRekrutan(r, 'Jangan mengubah apa pun. Beri satu catatan singkat (maksimal 3 kalimat) untuk Bos tentang video ini.'),
    pesan: `Topik: ${v.topik}\n\nNaskah:\n${v.naskah ?? '-'}\n\nJudul & deskripsi:\n${v.paket ?? '-'}`,
    skema: z.strictObject({ catatan: z.string().max(500), alasan: Alasan }),
    ringan: true,
  })
  const catatan = `${r.nama}: ${hasil.catatan.trim()}`
  return { sebelum: v.catatan ?? '', sesudah: catatan, alasan: hasil.alasan, ubahan: { catatan: [v.catatan, catatan].filter(Boolean).join('\n') } }
}

/** Video contoh untuk uji coba: yang terbaru dan sudah punya bahan yang dibutuhkan. */
function videoUji(ubah: Ubah) {
  if (ubah === 'topik') return null
  const kolom = ubah === 'naskah' ? 'naskah' : 'paket'
  return db.prepare(`SELECT * FROM video WHERE ${kolom} IS NOT NULL AND tahap != 'dibuang' ORDER BY id DESC LIMIT 1`).get() as Video | undefined ?? null
}

const ujiJalan = new Set<string>()
/** Uji coba: dikerjakan pada salinan, video asli tidak berubah. Hasil disimpan di kolom uji. */
export function mulaiUji(id: string) {
  const r = rekrutan().find((x) => x.id === id)
  if (!r) throw new Error('Rekrutan tidak ada')
  if (ujiJalan.has(id)) throw new Error('Uji coba sedang berjalan')
  const v = videoUji(r.ubah!)
  if (r.ubah !== 'topik' && !v) throw new Error('Belum ada video yang cocok untuk uji coba')
  ujiJalan.add(id)
  const simpanUji = (u: Partial<Uji>) => db.prepare('UPDATE profil SET uji = ? WHERE id = ?').run(JSON.stringify({ video_id: v?.id ?? null, judul: v?.topik ?? 'Ide topik baru', sebelum: '', sesudah: '', alasan: '', waktu: new Date().toISOString(), ...u }), id)
  simpanUji({ alasan: 'jalan' })
  catat(v?.id ?? null, id, 'mulai uji coba')
  kerjakan(r, v)
    .then((h) => simpanUji({ sebelum: h.sebelum, sesudah: h.sesudah, alasan: h.alasan }))
    .catch((e) => simpanUji({ galat: e instanceof Error ? e.message.slice(0, 400) : String(e) }))
    .finally(() => ujiJalan.delete(id))
}
export const sedangUji = (id: string) => ujiJalan.has(id)

/** Pengusul topik bekerja sekali sehari (maksimal 3 ide, tetap tunduk pada jatah ide harian). */
export async function usulTopikHarian() {
  for (const r of rekrutan('aktif').filter((x) => x.ubah === 'topik')) {
    const sudah = (db.prepare("SELECT COUNT(*) AS n FROM log WHERE agen = ? AND pesan = 'usul topik' AND date(waktu, '+7 hours') = date('now', '+7 hours')").get(r.id) as { n: number }).n
    if (sudah) continue
    catat(null, r.id, 'usul topik')
    try {
      const h = await kerjakan(r, null)
      for (const t of h.ide ?? []) {
        if (ideHariIni() >= MAKS_IDE_PER_HARI) break
        const baru = db.prepare('INSERT INTO video (topik) VALUES (?)').run(t)
        catat(Number(baru.lastInsertRowid), r.id, `ide baru: ${t}`)
      }
    } catch (e) {
      catat(null, r.id, `gagal usul topik: ${e instanceof Error ? e.message : e}`)
    }
  }
}

