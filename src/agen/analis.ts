import { db, setAgen, catat } from '../db.ts'
import { infoChannel, klienYoutube, youtubeSiap } from '../youtube.ts'

/** Subscriber, views, dan jumlah video channel (1 unit kuota), disimpan sebagai angka terakhir hari ini (WIB). */
async function catatChannel() {
  const c = await infoChannel()
  if (!c) return
  const lama = db.prepare('SELECT subscriber FROM channel_harian ORDER BY tanggal DESC LIMIT 1').get() as { subscriber: number } | undefined
  db.prepare(`INSERT INTO channel_harian (tanggal, subscriber, views, video) VALUES (date('now', '+7 hours'), ?, ?, ?)
    ON CONFLICT(tanggal) DO UPDATE SET subscriber = excluded.subscriber, views = excluded.views, video = excluded.video, diubah = CURRENT_TIMESTAMP`).run(c.subscriber, c.views, c.video)
  if (lama && lama.subscriber !== c.subscriber) {
    const beda = c.subscriber - lama.subscriber
    catat(null, 'Tari', `subscriber ${beda > 0 ? 'naik' : 'turun'}: ${c.subscriber.toLocaleString('id-ID')} (${beda > 0 ? '+' : ''}${beda})`)
  }
}

/** Ambil jumlah views semua video yang sudah diunggah. Murah: 1 unit kuota per 50 video. */
export async function agenAnalis() {
  if (!youtubeSiap()) return
  try {
    await catatChannel()
  } catch (e) {
    catat(null, 'Tari', `gagal ambil subscriber: ${e}`)
  }
  const rows = db.prepare('SELECT id, youtube_id FROM video WHERE youtube_id IS NOT NULL').all() as { id: number; youtube_id: string }[]
  if (!rows.length) return
  const total = () => (db.prepare('SELECT COALESCE(SUM(views), 0) AS n FROM video').get() as { n: number }).n
  const sebelum = total()
  // Tari juga memegang QC: jangan timpa keadaannya selagi QC jalan.
  const qcJalan = () => !!db.prepare("SELECT 1 FROM video WHERE tahap = 'qc' AND status = 'jalan'").get()
  if (!qcJalan()) setAgen('Tari', 'analis', 'bekerja', null)
  try {
    for (let i = 0; i < rows.length; i += 50) {
      const potong = rows.slice(i, i + 50)
      const res = await klienYoutube().videos.list({ part: ['statistics'], id: potong.map((r) => r.youtube_id) })
      for (const item of res.data.items ?? []) {
        db.prepare('UPDATE video SET views = ? WHERE youtube_id = ?').run(Number(item.statistics?.viewCount ?? 0), item.id!)
      }
    }
    // Hanya dikabarkan kalau angkanya berubah, supaya obrolan kantor tidak penuh tiap 20 menit.
    const sesudah = total()
    if (sesudah !== sebelum) catat(null, 'Tari', `views diperbarui: ${sesudah.toLocaleString('id-ID')} total (+${(sesudah - sebelum).toLocaleString('id-ID')}) dari ${rows.length} video`)
  } catch (e) {
    catat(null, 'Tari', `gagal ambil views: ${e}`)
  } finally {
    if (!qcJalan()) setAgen('Tari', 'analis', 'istirahat', null)
  }
}
