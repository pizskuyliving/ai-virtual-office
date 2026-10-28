import { db, setAgen, catat } from '../db.ts'
import { klienYoutube, youtubeSiap } from '../youtube.ts'

/** Ambil jumlah views semua video yang sudah diunggah. Murah: 1 unit kuota per 50 video. */
export async function agenAnalis() {
  if (!youtubeSiap()) return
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
