import { createHmac, timingSafeEqual } from 'node:crypto'

// Repliz: satu pintu untuk posting ke TikTok, Instagram, Facebook, Threads, LinkedIn.
// Endpoint diambil dari dokumentasi API Repliz (repliz.com/user/setting/api), cek ulang kalau ada perubahan.
const DASAR = process.env.REPLIZ_BASE_URL || 'https://api.repliz.com'
const AKSES = process.env.REPLIZ_ACCESS_KEY || ''
const RAHASIA = process.env.REPLIZ_SECRET_KEY || ''

export const daftarAkunTujuan = () =>
  (process.env.REPLIZ_AKUN || '').split(',').map((s) => s.trim()).filter(Boolean)

/** Repliz dipakai hanya kalau kunci, akun tujuan, dan alamat publik server sudah diisi. */
export const replizSiap = () => Boolean(AKSES && RAHASIA && daftarAkunTujuan().length && process.env.PUBLIC_URL)

async function panggil(metode: string, jalur: string, body?: unknown) {
  const res = await fetch(DASAR + jalur, {
    method: metode,
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${AKSES}:${RAHASIA}`).toString('base64'),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
  })
  const teks = await res.text()
  if (!res.ok) throw new Error(`Repliz ${metode} ${jalur}: HTTP ${res.status} ${teks.slice(0, 300)}`)
  return teks ? JSON.parse(teks) : {}
}

export type AkunRepliz = { _id: string; name?: string; username?: string; type?: string; isConnected?: boolean }

export async function ambilAkun(): Promise<AkunRepliz[]> {
  const semua: AkunRepliz[] = []
  for (let page = 1; page <= 10; page++) {
    const r = await panggil('GET', `/public/account?page=${page}&limit=50`)
    const isi: AkunRepliz[] = Array.isArray(r) ? r : (r.docs ?? r.data ?? r.items ?? [])
    semua.push(...isi)
    if (isi.length < 50) break
  }
  return semua
}

export async function buatJadwal(isi: {
  accountId: string
  title: string
  description: string
  scheduleAt: string
  url: string
  thumbnail: string
}): Promise<string> {
  const r = await panggil('POST', '/public/schedule', {
    title: isi.title,
    description: isi.description,
    type: 'video',
    medias: [{ type: 'video', url: isi.url, thumbnail: isi.thumbnail }],
    scheduleAt: isi.scheduleAt,
    accountId: isi.accountId,
  })
  return String(r._id ?? r.data?._id ?? r.id ?? 'ok')
}

/** Hapus satu jadwal posting (dipakai saat Bos menarik video terjadwal). */
export async function hapusJadwal(id: string) {
  await panggil('DELETE', `/public/schedule/${encodeURIComponent(id)}`)
}

// Repliz mengambil video dari URL, jadi server membuka tautan publik khusus per video.
// Tautan memakai tanda tangan HMAC dari REPLIZ_SECRET_KEY, jadi tidak bisa ditebak dari nomor video.
export function tandaMedia(id: number) {
  return createHmac('sha256', RAHASIA).update(`media:${id}`).digest('hex').slice(0, 32)
}

export function cekTandaMedia(id: number, tanda: string) {
  if (!RAHASIA) return false
  const a = Buffer.from(tandaMedia(id))
  const b = Buffer.from(tanda)
  return a.length === b.length && timingSafeEqual(a, b)
}

export const urlMedia = (id: number, berkas: 'video.mp4' | 'thumb.jpg') =>
  `${process.env.PUBLIC_URL!.replace(/\/$/, '')}/publik/${id}/${tandaMedia(id)}/${berkas}`
