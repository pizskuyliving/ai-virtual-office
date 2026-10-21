import { simpan, catat, type Video } from '../db.ts'
import { buatJadwal, daftarAkunTujuan, urlMedia } from '../repliz.ts'

// Agen Sosmed: setelah YouTube, jadwalkan video yang sama ke akun-akun Repliz (REPLIZ_AKUN).
// Hasil per akun disimpan di kolom sosmed, jadi kalau satu akun gagal, akun yang sudah berhasil tidak diposting dua kali.
export async function agenSosmed(v: Video) {
  const p = JSON.parse(v.paket!)
  const hasil: Record<string, string> = v.sosmed ? JSON.parse(v.sosmed) : {}
  // Jadwal sama dengan YouTube; kalau sudah lewat, tayang 5 menit lagi supaya Repliz sempat mengunduh video.
  const nanti = v.publish_at && Date.parse(v.publish_at) > Date.now() + 5 * 60_000
  const scheduleAt = nanti ? v.publish_at! : new Date(Date.now() + 5 * 60_000).toISOString()
  const tagar = (p.tag as string[]).slice(0, 5).map((t) => '#' + t.replace(/[^\p{L}\p{N}]/gu, '')).join(' ')
  const gagal: string[] = []

  for (const akun of daftarAkunTujuan()) {
    if (hasil[akun]) continue
    try {
      hasil[akun] = await buatJadwal({
        accountId: akun,
        title: p.judul,
        description: `${p.judul}\n\n${p.deskripsi}\n\n${tagar}`,
        scheduleAt,
        url: urlMedia(v.id, 'video.mp4'),
        thumbnail: urlMedia(v.id, 'thumb.jpg'),
      })
      simpan(v.id, { sosmed: JSON.stringify(hasil) })
      catat(v.id, 'Nadia', `dijadwalkan di Repliz (akun ${akun}) untuk ${scheduleAt}`)
    } catch (e) {
      gagal.push(`${akun}: ${e instanceof Error ? e.message : e}`)
    }
  }
  if (gagal.length) throw new Error(`gagal di ${gagal.length} akun. ${gagal.join(' | ')}`)
  return { sosmed: JSON.stringify(hasil), tahap: 'tayang', catatan: null }
}
