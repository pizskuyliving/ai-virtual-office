import { spawn } from 'node:child_process'
import { z } from 'zod'
import { db, catat, ideHariIni, MAKS_IDE_PER_HARI } from './db.ts'
import { formatAktif, type Format } from './format.ts'

// Jadwal otomatis para manajer, diatur dari dashboard (dulu lewat cron + JADWAL_OTOMATIS di .env).
// Jam selalu WIB, apa pun zona waktu server. Tiap tugas menjalankan deploy/jadwal.sh <nama>
// (Claude Code tanpa ditunggui, satpam tetap berjaga), paling banyak sekali sehari.
// Cari topik punya jadwal sendiri per format: topiknya masuk antrean bertanda format itu.

type Tugas = { label: string; ket: string; jam: string; mingguan: boolean; manajer?: string; format?: Format }
export const TUGAS: Record<string, Tugas> = {
  'riset-cerita': { label: 'Cerita pilihan', ket: 'Topik yang bisa diceritakan dengan penonton sebagai tokoh dan tebakan A/B.', jam: '07:00', mingguan: false, manajer: 'riset', format: 'cerita' },
  'riset-tipografi': { label: 'Tipografi', ket: 'Topik sejarah atau penemuan dengan foto asli yang kuat.', jam: '11:00', mingguan: false, manajer: 'riset', format: 'tipografi' },
  'riset-bedah': { label: 'Bedah Topik', ket: 'Benda atau fenomena yang punya mekanisme untuk dibelah dan diperbesar.', jam: '15:00', mingguan: false, manajer: 'riset', format: 'bedah' },
  produksi: { label: 'Ringkasan harian', ket: 'Rangkuman video hari ini, yang gagal, dan satu usulan perbaikan.', jam: '20:00', mingguan: false },
  analis: { label: 'Laporan mingguan', ket: 'Analis membuat laporan performa mingguan.', jam: '09:00', mingguan: true },
}
export type NamaTugas = string

db.exec(`
  CREATE TABLE IF NOT EXISTS jadwal (
    nama     TEXT PRIMARY KEY,
    aktif    INTEGER NOT NULL DEFAULT 0,
    jam      TEXT NOT NULL,
    hari     INTEGER NOT NULL DEFAULT 1,
    jumlah   INTEGER NOT NULL DEFAULT 2,
    terakhir TEXT,
    hasil    TEXT
  );
`)
// Baris awal: ikut JADWAL_OTOMATIS lama di .env (kalau dulu menyala, tetap menyala).
const awalAktif = /^(1|true|ya)$/i.test(process.env.JADWAL_OTOMATIS ?? '') ? 1 : 0
// Jadwal "Cari topik baru" lama (satu untuk semua format) pindah ke format yang sedang aktif di dashboard.
const lama = db.prepare("SELECT * FROM jadwal WHERE nama = 'riset'").get() as Baris | undefined
if (lama) {
  db.prepare('INSERT OR IGNORE INTO jadwal (nama, aktif, jam, jumlah, terakhir, hasil) VALUES (?, ?, ?, ?, ?, ?)').run(`riset-${formatAktif()}`, lama.aktif, lama.jam, lama.jumlah, lama.terakhir, lama.hasil)
  db.prepare("DELETE FROM jadwal WHERE nama = 'riset'").run()
}
for (const [nama, t] of Object.entries(TUGAS)) {
  db.prepare('INSERT OR IGNORE INTO jadwal (nama, aktif, jam) VALUES (?, ?, ?)').run(nama, awalAktif, t.jam)
}

type Baris = { nama: NamaTugas; aktif: number; jam: string; hari: number; jumlah: number; terakhir: string | null; hasil: string | null }

export const UbahJadwal = z.strictObject({
  aktif: z.boolean().optional(),
  jam: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  hari: z.number().int().min(0).max(6).optional(),
  jumlah: z.number().int().min(1).max(5).optional(),
})

const berjalan = new Set<NamaTugas>()

/** Waktu sekarang di WIB: tanggal YYYY-MM-DD, jam HH:MM, hari 0 = Minggu. */
function sekarangWib() {
  const b = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  )
  return { tanggal: `${b.year}-${b.month}-${b.day}`, jam: `${b.hour}:${b.minute}`, hari: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(b.weekday) }
}

const namaLog = (t: Tugas) => (t.format ? `Cari topik ${t.label}` : t.label)

const keMenit = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))

export function daftarJadwal() {
  const baris = db.prepare('SELECT * FROM jadwal').all() as Baris[]
  return Object.entries(TUGAS).map(([nama, t]) => {
    const b = baris.find((x) => x.nama === nama)!
    return { nama, label: t.label, ket: t.ket, mingguan: t.mingguan, format: t.format ?? null, aktif: !!b.aktif, jam: b.jam, hari: b.hari, jumlah: b.jumlah, ide: t.format ? { hariIni: ideHariIni(), maks: MAKS_IDE_PER_HARI } : null, terakhir: b.terakhir, hasil: b.hasil, berjalan: berjalan.has(nama) }
  })
}

export function ubahJadwal(nama: string, ubah: z.infer<typeof UbahJadwal>) {
  if (!(nama in TUGAS)) throw new Error('jadwal tidak dikenal')
  for (const [k, v] of Object.entries(ubah)) {
    if (v !== undefined) db.prepare(`UPDATE jadwal SET ${k} = ? WHERE nama = ?`).run(typeof v === 'boolean' ? Number(v) : v, nama)
  }
  const t = TUGAS[nama]
  if (ubah.aktif !== undefined) catat(null, 'Bos', `jadwal "${namaLog(t)}" ${ubah.aktif ? 'dinyalakan' : 'dimatikan'}`)
  return daftarJadwal()
}

export function jalankanJadwal(nama: string, oleh: 'jadwal' | 'manual') {
  if (!(nama in TUGAS)) throw new Error('jadwal tidak dikenal')
  const n = nama
  const t = TUGAS[n]
  if (berjalan.has(n)) throw new Error('masih berjalan')
  // Satu sesi riset sekaligus: dua format yang jadwalnya berdekatan bergantian, tidak berebut jatah ide.
  if (t.manajer && [...berjalan].some((x) => TUGAS[x]?.manajer === t.manajer)) {
    if (oleh === 'manual') throw new Error('Riset format lain masih berjalan, tunggu selesai.')
    return
  }
  // Jangan habiskan kuota Claude kalau topiknya pasti ditolak karena jatah ide hari ini sudah penuh.
  if (t.format && ideHariIni() >= MAKS_IDE_PER_HARI) {
    const ket = `jatah ide hari ini penuh (${ideHariIni()}/${MAKS_IDE_PER_HARI}), dibuka lagi 00:00 WIB`
    if (oleh === 'jadwal') {
      const { tanggal, jam } = sekarangWib()
      db.prepare('UPDATE jadwal SET terakhir = ?, hasil = ? WHERE nama = ?').run(`${tanggal} ${jam}`, `dilewati: ${ket}`, n)
      catat(null, 'manajer', `${namaLog(t)} dilewati: ${ket}`)
      return
    }
    throw new Error(`Tidak dijalankan: ${ket}.`)
  }
  const b = db.prepare('SELECT jumlah FROM jadwal WHERE nama = ?').get(n) as { jumlah: number }
  const { tanggal, jam } = sekarangWib()
  berjalan.add(n)
  db.prepare('UPDATE jadwal SET terakhir = ?, hasil = ? WHERE nama = ?').run(`${tanggal} ${jam}`, 'berjalan', n)
  catat(null, 'manajer', `${namaLog(t)} mulai (${oleh === 'jadwal' ? 'terjadwal' : 'dijalankan Bos'})`)
  const p = spawn('bash', ['deploy/jadwal.sh', t.manajer ?? n], { env: { ...process.env, JUMLAH_TOPIK: String(b.jumlah), FORMAT_VIDEO: t.format ?? '' }, stdio: 'ignore' })
  const selesai = (ok: boolean, ket: string) => {
    berjalan.delete(n)
    db.prepare('UPDATE jadwal SET hasil = ? WHERE nama = ?').run(ok ? 'selesai' : `gagal: ${ket}`, n)
    catat(null, 'manajer', `${namaLog(t)} ${ok ? 'selesai' : `gagal (${ket}), lihat kantor/laporan/log-${t.manajer ?? n}.txt`}`)
  }
  p.on('error', (e) => selesai(false, e.message))
  p.on('exit', (kode) => selesai(kode === 0, `kode ${kode}`))
}

/** Cek tiap 30 detik. Tugas jalan kalau jamnya sudah lewat (paling lama 10 menit, supaya restart siang hari tidak memicu tugas pagi). */
export function mulaiJadwal() {
  const cek = () => {
    const kini = sekarangWib()
    for (const j of daftarJadwal()) {
      if (!j.aktif || j.berjalan) continue
      if (j.mingguan && j.hari !== kini.hari) continue
      const lewat = keMenit(kini.jam) - keMenit(j.jam)
      if (lewat < 0 || lewat > 10) continue
      // Sudah jalan hari ini sejak jam jadwalnya (terjadwal atau manual) = lewati. Jalan manual lebih pagi tidak menghalangi.
      if (j.terakhir?.startsWith(kini.tanggal) && keMenit(j.terakhir.slice(11)) >= keMenit(j.jam)) continue
      try {
        jalankanJadwal(j.nama, 'jadwal')
      } catch (e) {
        catat(null, 'manajer', `jadwal ${j.nama} gagal mulai: ${e instanceof Error ? e.message : e}`)
      }
    }
  }
  setInterval(cek, 30_000)
  cek()
}
