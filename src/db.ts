import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'

// SQLite bawaan Node 22 (tanpa paket native). Satu file: data/studio.db
mkdirSync('data', { recursive: true })
export const db = new DatabaseSync('data/studio.db')

db.exec(`
  CREATE TABLE IF NOT EXISTS video (
    id          INTEGER PRIMARY KEY,
    topik       TEXT NOT NULL,
    seri        TEXT,
    tahap       TEXT NOT NULL DEFAULT 'riset',
    status      TEXT NOT NULL DEFAULT 'antri',
    riset       TEXT,
    naskah      TEXT,
    audio_path  TEXT,
    kata        TEXT,
    video_path  TEXT,
    thumb_path  TEXT,
    paket       TEXT,
    catatan     TEXT,
    youtube_id  TEXT,
    sosmed      TEXT,
    publish_at  TEXT,
    views       INTEGER DEFAULT 0,
    percobaan   INTEGER DEFAULT 0,
    revisi      INTEGER DEFAULT 0,
    dibuat      TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS agen (
    nama     TEXT PRIMARY KEY,
    peran    TEXT NOT NULL,
    keadaan  TEXT NOT NULL DEFAULT 'istirahat',
    video_id INTEGER,
    sejak    TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS log (
    id       INTEGER PRIMARY KEY,
    video_id INTEGER,
    agen     TEXT,
    pesan    TEXT,
    waktu    TEXT DEFAULT CURRENT_TIMESTAMP
  );
`)
// Database lama belum punya kolom yang ditambahkan belakangan.
const kolomAda = (db.prepare('PRAGMA table_info(video)').all() as { name: string }[]).map((k) => k.name)
for (const k of ['sosmed', 'gambar', 'kredit', 'analitik', 'format']) if (!kolomAda.includes(k)) db.exec(`ALTER TABLE video ADD COLUMN ${k} TEXT`)

// Pustaka gambar dari agen Ilustrator, supaya gambar bisa dipakai ulang (hemat biaya fal.ai).
db.exec(`
  CREATE TABLE IF NOT EXISTS gambar (
    id            INTEGER PRIMARY KEY,
    prompt        TEXT NOT NULL,
    path          TEXT NOT NULL,
    terakhir_video INTEGER,
    dipakai       INTEGER DEFAULT 1,
    dibuat        TEXT DEFAULT CURRENT_TIMESTAMP
  );
`)
// Kredit foto (lisensi CC) per gambar, ditempel ke deskripsi video.
const kolomGambar = (db.prepare('PRAGMA table_info(gambar)').all() as { name: string }[]).map((k) => k.name)
if (!kolomGambar.includes('kredit')) db.exec('ALTER TABLE gambar ADD COLUMN kredit TEXT')
// Foto yang dinilai QC tidak nyambung dengan narasinya: tidak dipakai ulang dari pustaka.
if (!kolomGambar.includes('ditolak')) db.exec('ALTER TABLE gambar ADD COLUMN ditolak INTEGER')

// Statistik channel per hari (WIB): angka terakhir hari itu. Dipakai kartu Subscriber di dashboard.
db.exec(`
  CREATE TABLE IF NOT EXISTS channel_harian (
    tanggal    TEXT PRIMARY KEY,
    subscriber INTEGER NOT NULL,
    views      INTEGER NOT NULL,
    video      INTEGER NOT NULL,
    diubah     TEXT DEFAULT CURRENT_TIMESTAMP
  );
`)

export type Video = {
  id: number
  topik: string
  seri: string | null
  tahap: string
  status: string
  riset: string | null
  naskah: string | null
  audio_path: string | null
  kata: string | null
  video_path: string | null
  thumb_path: string | null
  paket: string | null
  catatan: string | null
  youtube_id: string | null
  sosmed: string | null
  gambar: string | null
  /** JSON string[]: kredit foto berlisensi CC yang wajib dicantumkan. */
  kredit: string | null
  /** Format yang ditetapkan saat topik masuk (jadwal per format). Null = format bawaan dashboard saat naskah ditulis. */
  format: string | null
  publish_at: string | null
  views: number
  percobaan: number
  revisi: number
  dibuat: string
}

/** Tulis sebagian kolom video. Nama kolom hanya dari kode kita sendiri, bukan dari input pengguna. */
export function simpan(id: number, kolom: Partial<Video>) {
  const kunci = Object.keys(kolom)
  if (!kunci.length) return
  const set = kunci.map((k) => `${k} = ?`).join(', ')
  db.prepare(`UPDATE video SET ${set} WHERE id = ?`).run(...kunci.map((k) => (kolom as any)[k] ?? null), id)
}

export function ambil(id: number) {
  return db.prepare('SELECT * FROM video WHERE id = ?').get(id) as Video | undefined
}

/** Jatah ide dihitung per hari WIB (00:00-24:00 WIB), bukan hari UTC yang baru berganti jam 07:00 WIB. */
export const MAKS_IDE_PER_HARI = Number(process.env.MAKS_IDE_PER_HARI || 5)
export function ideHariIni() {
  return (db.prepare("SELECT COUNT(*) AS n FROM video WHERE date(dibuat, '+7 hours') = date('now', '+7 hours')").get() as { n: number }).n
}

export function catat(videoId: number | null, agen: string, pesan: string) {
  db.prepare('INSERT INTO log (video_id, agen, pesan) VALUES (?, ?, ?)').run(videoId, agen, pesan)
  console.log(`[${agen}] ${videoId ? `#${videoId} ` : ''}${pesan}`)
}

export function setAgen(nama: string, peran: string, keadaan: 'bekerja' | 'istirahat', videoId: number | null) {
  db.prepare(`
    INSERT INTO agen (nama, peran, keadaan, video_id, sejak) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(nama) DO UPDATE SET
      keadaan = excluded.keadaan,
      video_id = excluded.video_id,
      sejak = CASE WHEN agen.keadaan = excluded.keadaan THEN agen.sejak ELSE CURRENT_TIMESTAMP END
  `).run(nama, peran, keadaan, videoId)
}
