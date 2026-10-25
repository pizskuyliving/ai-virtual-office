import { google } from 'googleapis'
import { db, catat } from '../db.ts'
import { authYoutube, youtubeSiap } from '../youtube.ts'

// Data penonton per video dari YouTube Analytics: berapa persen video ditonton, berapa lama, dan di
// mana penonton pergi. Dipakai agen riset dan naskah supaya video berikutnya meniru pola yang berhasil.

type Analitik = {
  diambil: string
  views: number
  rataDetik: number
  rataPersen: number
  durasi: number
  suka: number
  subscriber: number
  /** Penayangan yang benar-benar ditonton (bukan langsung di-swipe), kalau API menyediakan. */
  engaged?: number
  /** Detik saat penonton yang tersisa turun di bawah setengah. */
  setengahPergi?: number
  /** Persen penonton yang masih ada di detik ke-3 (ukuran kekuatan hook). */
  bertahan3?: number
}

/** Kosong kalau semua beres; berisi pesan kalau YouTube perlu disambung ulang untuk izin Analytics. */
export let galatAnalitik = ''
let terakhir = 0

export async function ambilAnalitik(paksa = false) {
  if (!youtubeSiap()) return
  // Analytics baru stabil 1-2 hari setelah tayang; cukup diperbarui tiap 6 jam.
  if (!paksa && Date.now() - terakhir < 6 * 3600_000) return
  terakhir = Date.now()
  const rows = db
    .prepare("SELECT id, youtube_id FROM video WHERE youtube_id IS NOT NULL AND tahap IN ('tayang', 'sosmed', 'cekyt') AND dibuat <= datetime('now', '-1 day') ORDER BY id DESC LIMIT 60")
    .all() as { id: number; youtube_id: string }[]
  if (!rows.length) return
  const ya = google.youtubeAnalytics({ version: 'v2', auth: authYoutube() })
  const hariIni = new Date().toISOString().slice(0, 10)
  let berhasil = 0
  try {
    for (const r of rows) {
      const tanya = (metrics: string, extra: Record<string, string> = {}) =>
        ya.reports.query({ ids: 'channel==MINE', startDate: '2026-01-01', endDate: hariIni, metrics, filters: `video==${r.youtube_id}`, ...extra })
      let ringkas
      try {
        ringkas = await tanya('views,averageViewDuration,averageViewPercentage,likes,subscribersGained,engagedViews')
      } catch {
        // engagedViews belum tersedia di semua akun: ulangi tanpa.
        ringkas = await tanya('views,averageViewDuration,averageViewPercentage,likes,subscribersGained')
      }
      const kolom = (ringkas.data.columnHeaders ?? []).map((k) => k.name)
      const baris = ringkas.data.rows?.[0] ?? []
      const ambil = (n: string) => Number(baris[kolom.indexOf(n)] ?? 0)
      if (!baris.length || ambil('views') < 20) continue
      const a: Analitik = {
        diambil: new Date().toISOString(),
        views: ambil('views'),
        rataDetik: ambil('averageViewDuration'),
        rataPersen: ambil('averageViewPercentage'),
        durasi: ambil('averageViewPercentage') > 0 ? Math.round((ambil('averageViewDuration') / ambil('averageViewPercentage')) * 100) : 0,
        suka: ambil('likes'),
        subscriber: ambil('subscribersGained'),
        ...(kolom.includes('engagedViews') ? { engaged: ambil('engagedViews') } : {}),
      }
      try {
        const kurva = await tanya('audienceWatchRatio', { dimensions: 'elapsedVideoTimeRatio' })
        const titik = (kurva.data.rows ?? []).map((x) => [Number(x[0]), Number(x[1])] as const).sort((p, q) => p[0] - q[0])
        const pergi = titik.find(([, w]) => w < 0.5)
        if (pergi && a.durasi) a.setengahPergi = Math.round(pergi[0] * a.durasi)
        const d3 = a.durasi ? 3 / a.durasi : 0
        const dekat = titik.reduce<readonly [number, number] | null>((b, t) => (!b || Math.abs(t[0] - d3) < Math.abs(b[0] - d3) ? t : b), null)
        if (dekat) a.bertahan3 = Math.round(Math.min(1.5, dekat[1]) * 100)
      } catch {
        // Kurva retensi butuh cukup penonton; lewati saja.
      }
      db.prepare('UPDATE video SET analitik = ? WHERE id = ?').run(JSON.stringify(a), r.id)
      berhasil++
    }
    galatAnalitik = ''
    if (berhasil) catat(null, 'Tari', `analitik diperbarui untuk ${berhasil} video`)
  } catch (e) {
    const pesan = e instanceof Error ? e.message : String(e)
    galatAnalitik = /insufficient|scope|permission|403/i.test(pesan)
      ? 'YouTube perlu disambung ulang supaya izin Analytics ikut (tombol Putuskan lalu Sambungkan). Pastikan "YouTube Analytics API" sudah diaktifkan di Google Cloud.'
      : pesan.slice(0, 200)
    catat(null, 'Tari', `gagal ambil analitik: ${galatAnalitik}`)
    // Coba lagi di putaran berikutnya (30 menit), jangan tunggu 6 jam.
    terakhir = 0
  }
}

type BarisVideo = { id: number; topik: string; naskah: string | null; paket: string | null; analitik: string }

/**
 * Ringkasan untuk prompt agen: video terbaik dan terburuk menurut persen ditonton, plus pola umumnya.
 * Kosong kalau datanya belum cukup (kurang dari 3 video), supaya agen tidak menarik kesimpulan dari 1 video.
 */
export function pelajaranData(): string {
  const rows = db.prepare('SELECT id, topik, naskah, paket, analitik FROM video WHERE analitik IS NOT NULL').all() as BarisVideo[]
  const data = rows
    .map((r) => {
      const a = JSON.parse(r.analitik) as Analitik
      let hook = ''
      let kata = 0
      try {
        const n = JSON.parse(r.naskah ?? '{}')
        hook = n.hook_layar ?? n.hook ?? ''
        kata = Array.isArray(n.shot) ? n.shot.reduce((s: number, x: { narasi?: string }) => s + (x.narasi ?? '').split(/\s+/).filter(Boolean).length, 0) : 0
      } catch {}
      let judul = r.topik
      try { judul = JSON.parse(r.paket ?? '{}').judul ?? r.topik } catch {}
      return { ...a, id: r.id, judul, hook, kata }
    })
    .filter((x) => x.views >= 20)
  if (data.length < 3) return ''
  data.sort((p, q) => q.rataPersen - p.rataPersen)
  const rata = (f: (x: (typeof data)[number]) => number) => Math.round(data.reduce((s, x) => s + f(x), 0) / data.length)
  const baris = (x: (typeof data)[number]) =>
    `- "${x.judul}" | hook: "${x.hook}" | ${x.durasi} dtk, ${x.kata} kata | ditonton ${Math.round(x.rataPersen)}% (rata ${Math.round(x.rataDetik)} dtk)` +
    `${x.bertahan3 !== undefined ? ` | bertahan di detik 3: ${x.bertahan3}%` : ''}${x.setengahPergi !== undefined ? ` | separuh penonton pergi di detik ${x.setengahPergi}` : ''}` +
    `${x.engaged !== undefined ? ` | ${Math.round((x.engaged / x.views) * 100)}% memilih menonton` : ''} | ${x.views} views`
  const n = Math.min(3, Math.floor(data.length / 2))
  return [
    `Data penonton channel (${data.length} video, rata-rata ditonton ${rata((x) => x.rataPersen)}%, durasi rata-rata ${rata((x) => x.durasi)} dtk):`,
    'Paling banyak ditonton sampai habis (tiru pola hook, panjang, dan topiknya):',
    ...data.slice(0, n).map(baris),
    'Paling cepat ditinggalkan (hindari polanya):',
    ...data.slice(-n).map(baris),
  ].join('\n')
}
