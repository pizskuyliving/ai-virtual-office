import type { Express, Request, Response, NextFunction } from 'express'
import express from 'express'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

// Login dashboard: halaman /masuk + cookie sesi yang ditandatangani (tanpa tabel sesi).
// Ganti DASHBOARD_PASSWORD = semua sesi lama otomatis tidak berlaku.
const SANDI = process.env.DASHBOARD_PASSWORD || ''
const KUNCI = createHash('sha256').update(`ai-virtual-office/sesi\0${SANDI}`).digest()
const COOKIE = 'sesi'
const LAMA_SESI = 30 * 24 * 3600 * 1000
const MAKS_SALAH = 5
const JEDA_KUNCI = 15 * 60 * 1000

// Yang boleh dibuka tanpa login: halaman masuk dan gambarnya, plus kebijakan privasi/ketentuan untuk Google OAuth. Tidak ada data.
const TERBUKA = ['/masuk', '/privacy', '/terms', '/gaya-pixel.css', '/kantor/karakter.js', '/gambar/kantor-pratinjau.png']

const sama = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
const tanda = (sampai: number) => createHmac('sha256', KUNCI).update(String(sampai)).digest('base64url')

function sesiSah(req: Request) {
  const isi = (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? ''
  const [sampai, t] = isi.split('.')
  return Number(sampai) > Date.now() && !!t && sama(t, tanda(Number(sampai)))
}

function aturCookie(req: Request, res: Response, nilai: string, umur: number) {
  res.cookie(COOKIE, nilai, { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/', maxAge: umur })
}

// Percobaan salah per IP. Lewat batas = dikunci sementara, juga kalau sandinya benar.
const salah = new Map<string, { kali: number; sampai: number }>()
function terkunci(ip: string) {
  const s = salah.get(ip)
  if (s && s.sampai > Date.now()) return Math.ceil((s.sampai - Date.now()) / 60000)
  return 0
}
function catatSalah(ip: string) {
  const s = salah.get(ip) ?? { kali: 0, sampai: 0 }
  if (s.sampai && s.sampai <= Date.now()) s.kali = 0
  s.kali++
  s.sampai = s.kali >= MAKS_SALAH ? Date.now() + JEDA_KUNCI : 0
  salah.set(ip, s)
  if (salah.size > 5000) for (const [k, v] of salah) if (!v.sampai || v.sampai < Date.now()) salah.delete(k)
  return MAKS_SALAH - s.kali
}

/** Hanya alamat di dalam dashboard sendiri, supaya ?ke= tidak bisa dipakai melempar ke situs lain. */
const tujuanAman = (ke: unknown) => (typeof ke === 'string' && /^\/(?![/\\])/.test(ke) && !ke.startsWith('/masuk') ? ke : '/')

export function pasangLogin(app: Express) {
  if (!SANDI) return
  // Caddy di depan: alamat IP pengunjung dan https diambil dari header yang dikirim Caddy.
  app.set('trust proxy', 'loopback')

  app.get('/masuk', (req, res) => {
    if (sesiSah(req)) return res.redirect(tujuanAman(req.query.ke))
    res.set('Cache-Control', 'no-store').sendFile('masuk.html', { root: 'dashboard' })
  })

  app.post('/masuk', express.urlencoded({ extended: false, limit: '4kb' }), (req, res) => {
    const ip = req.ip ?? '?'
    const ke = tujuanAman(req.body?.ke)
    const balik = (pesan: string) => res.redirect(303, `/masuk?${new URLSearchParams({ ke, pesan })}`)
    const menit = terkunci(ip)
    if (menit) return balik(`terkunci:${menit}`)
    if (!sama(String(req.body?.sandi ?? ''), SANDI)) {
      const sisa = catatSalah(ip)
      console.warn(`[masuk] sandi salah dari ${ip}`)
      return balik(sisa > 0 ? `salah:${sisa}` : `terkunci:${JEDA_KUNCI / 60000}`)
    }
    salah.delete(ip)
    const sampai = Date.now() + LAMA_SESI
    aturCookie(req, res, `${sampai}.${tanda(sampai)}`, LAMA_SESI)
    res.redirect(303, ke)
  })

  app.post('/keluar', (req, res) => {
    aturCookie(req, res, '', 0)
    res.redirect(303, '/masuk')
  })

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (TERBUKA.includes(req.path) || sesiSah(req)) return next()
    if (req.path.startsWith('/api/') || req.method !== 'GET') return res.status(401).json({ error: 'Perlu login lagi', masuk: true })
    res.redirect(`/masuk?${new URLSearchParams({ ke: req.originalUrl })}`)
  })
}
