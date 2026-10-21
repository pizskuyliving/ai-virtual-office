import express from 'express'
import { timingSafeEqual } from 'node:crypto'
import { db, simpan, ambil, catat } from './db.ts'
import { mulaiOrchestrator } from './orchestrator.ts'
import { tambahGaya } from './gaya.ts'
import { cekTandaMedia } from './repliz.ts'

const app = express()
app.use(express.json())

// Tautan publik untuk Repliz (dipasang SEBELUM password): hanya video yang sudah disetujui Bos,
// dan hanya dengan tanda tangan yang benar. Selain itu jawabannya 404.
app.get('/publik/:id/:tanda/:berkas', (req, res) => {
  const v = ambil(Number(req.params.id))
  const berkas = { 'video.mp4': v?.video_path, 'thumb.jpg': v?.thumb_path }[req.params.berkas]
  if (!v || !berkas || !['sosmed', 'tayang'].includes(v.tahap) || !cekTandaMedia(v.id, req.params.tanda)) return res.sendStatus(404)
  res.sendFile(berkas, { root: process.cwd() })
})

// Password dashboard (wajib di VPS). Browser akan menampilkan kotak login.
const SANDI = process.env.DASHBOARD_PASSWORD || ''
app.use((req, res, next) => {
  if (!SANDI) return next()
  const [, b64] = (req.headers.authorization ?? '').split(' ')
  const sandi = Buffer.from(b64 ?? '', 'base64').toString().split(':').slice(1).join(':')
  const a = Buffer.from(sandi)
  const b = Buffer.from(SANDI)
  if (a.length === b.length && timingSafeEqual(a, b)) return next()
  res.set('WWW-Authenticate', 'Basic realm="studio"').status(401).send('Perlu login')
})

app.use(express.static('dashboard'))
app.use('/out', express.static('out'))

app.get('/api/video', (_req, res) => {
  res.json(db.prepare('SELECT id, topik, seri, tahap, status, paket, naskah, catatan, youtube_id, sosmed, publish_at, views, thumb_path, video_path, dibuat FROM video ORDER BY id DESC').all())
})

app.get('/api/agen', (_req, res) => {
  res.json(db.prepare('SELECT * FROM agen ORDER BY nama').all())
})

app.get('/api/log', (_req, res) => {
  res.json(db.prepare('SELECT * FROM log ORDER BY id DESC LIMIT 50').all())
})

app.post('/api/video', (req, res) => {
  const topik = String(req.body.topik ?? '').trim()
  if (!topik) return res.status(400).json({ error: 'topik kosong' })
  const r = db.prepare('INSERT INTO video (topik, seri) VALUES (?, ?)').run(topik, String(req.body.seri ?? '').trim() || null)
  catat(Number(r.lastInsertRowid), 'Bos', `ide baru: ${topik}`)
  res.json({ id: Number(r.lastInsertRowid) })
})

app.post('/api/video/:id/setujui', (req, res) => {
  const v = ambil(Number(req.params.id))
  if (!v || v.tahap !== 'bos') return res.status(400).json({ error: 'video tidak sedang menunggu Bos' })
  simpan(v.id, { tahap: 'youtube', status: 'antri', publish_at: req.body.publish_at || null })
  catat(v.id, 'Bos', 'disetujui')
  res.json({ ok: true })
})

app.post('/api/video/:id/tolak', (req, res) => {
  const v = ambil(Number(req.params.id))
  if (!v || v.tahap !== 'bos') return res.status(400).json({ error: 'video tidak sedang menunggu Bos' })
  simpan(v.id, { tahap: 'naskah', status: 'antri', catatan: `Bos: ${req.body.catatan ?? ''}` })
  // Bos menjawab OK di dialog "Jadikan aturan gaya" = catatan ini berlaku untuk semua naskah berikutnya.
  if (req.body.jadikanAturan) tambahGaya(String(req.body.catatan ?? ''), `ditolak di video #${v.id}`)
  catat(v.id, 'Bos', `ditolak: ${req.body.catatan ?? ''}`)
  res.json({ ok: true })
})

app.post('/api/video/:id/ulang', (req, res) => {
  const v = ambil(Number(req.params.id))
  if (!v || v.status !== 'gagal') return res.status(400).json({ error: 'video tidak gagal' })
  simpan(v.id, { status: 'antri', percobaan: 0 })
  res.json({ ok: true })
})

const PORT = Number(process.env.PORT || 3000)
const HOST = process.env.HOST || '127.0.0.1'
app.listen(PORT, HOST, () => {
  console.log(`Dashboard: http://${HOST}:${PORT}`)
  if (!SANDI && HOST !== '127.0.0.1') console.warn('PERINGATAN: DASHBOARD_PASSWORD kosong, dashboard terbuka untuk siapa saja!')
  mulaiOrchestrator()
})
