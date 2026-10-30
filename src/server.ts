import express from 'express'
import { rmSync } from 'node:fs'
import { db, simpan, ambil, catat } from './db.ts'
import { mulaiOrchestrator } from './orchestrator.ts'
import { tambahGaya } from './gaya.ts'
import { cekTandaMedia, hapusJadwal } from './repliz.ts'
import { obrolan, ringkasanKantor } from './kantor.ts'
import { pasangLogin } from './masuk.ts'
import { daftarJadwal, ubahJadwal, UbahJadwal, jalankanJadwal, mulaiJadwal } from './jadwal.ts'
import { aturFormat, FORMAT, formatAktif, NAMA_FORMAT, type Format } from './format.ts'
import { buatEfekElevenLabs, buatMusikElevenLabs, fileEfek, fileMusik, hapusEfek, hapusMusik, isiPustaka, simpanMusik, statusPustaka } from './pustaka-suara.ts'
import { ambilAnalitik, galatAnalitik } from './agen/retensi.ts'
import { klienAda, klienYoutube, youtubeSiap, urlSambung, terimaKode, putuskan, infoChannel, alamatKembali } from './youtube.ts'
import { daftarTim, ubahProfil, UbahProfil, rekrut, Rekrut, ubahTugas, aturStatus, pecat, mulaiUji, sedangUji, MAKS_REKRUTAN, UBAH } from './tim.ts'

const app = express()
app.disable('x-powered-by')
// Header keamanan dasar (Caddy menambah HSTS dan nosniff di depan).
app.use((_req, res, next) => {
  res.set({
    'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  })
  next()
})
app.use(express.json({ limit: '100kb' }))

// Tautan publik untuk Repliz (dipasang SEBELUM password): hanya video yang sudah disetujui Bos,
// dan hanya dengan tanda tangan yang benar. Selain itu jawabannya 404.
app.get('/publik/:id/:tanda/:berkas', (req, res) => {
  const v = ambil(Number(req.params.id))
  const berkas = { 'video.mp4': v?.video_path, 'thumb.jpg': v?.thumb_path }[req.params.berkas]
  if (!v || !berkas || !['sosmed', 'tayang'].includes(v.tahap) || !cekTandaMedia(v.id, req.params.tanda)) return res.sendStatus(404)
  res.sendFile(berkas, { root: process.cwd() })
})

// Password dashboard (wajib di VPS): halaman /masuk, lalu cookie sesi.
const SANDI = process.env.DASHBOARD_PASSWORD || ''
pasangLogin(app)

// Sebelum static: folder dashboard/kantor/ akan membuat /kantor dialihkan ke /kantor/.
app.get(['/kantor', '/kantor/'], (_req, res) => res.sendFile('kantor.html', { root: 'dashboard' }))
app.get('/privacy', (_req, res) => res.sendFile('privacy.html', { root: 'dashboard' }))
app.get('/terms', (_req, res) => res.sendFile('terms.html', { root: 'dashboard' }))
app.use(express.static('dashboard'))
app.use('/out', express.static('out'))

app.get('/api/video', (_req, res) => {
  res.json(db.prepare('SELECT id, topik, seri, tahap, status, paket, naskah, catatan, youtube_id, sosmed, publish_at, views, thumb_path, video_path, dibuat, format FROM video WHERE tahap != ? ORDER BY id DESC').all('dibuang'))
})

app.get('/api/agen', (_req, res) => {
  res.json(db.prepare('SELECT * FROM agen ORDER BY nama').all())
})

// Ringkasan kerjaan + obrolan agen untuk beranda kantor.
app.get('/api/kantor', (_req, res) => {
  res.json({ ...ringkasanKantor(), obrolan: obrolan() })
})

// ---------- YouTube ----------
// Disambungkan dari dashboard: Google mengembalikan browser ke /api/youtube/kembali (masih memakai cookie login).
app.get('/api/youtube', async (_req, res) => {
  const hasil: Record<string, unknown> = { klien: klienAda(), tersambung: youtubeSiap(), alamatKembali: alamatKembali() }
  if (youtubeSiap()) {
    try { hasil.channel = await infoChannel() } catch (e) { hasil.galat = e instanceof Error ? e.message.slice(0, 200) : String(e) }
    if (galatAnalitik) hasil.galatAnalitik = galatAnalitik
  }
  res.json(hasil)
})
const keBeranda = (res: express.Response, pesan: string) => res.redirect(`/?${new URLSearchParams({ youtube: pesan })}#youtube`)
app.get('/api/youtube/sambung', (_req, res) => {
  try { res.redirect(urlSambung()) } catch (e) { keBeranda(res, e instanceof Error ? e.message : String(e)) }
})
app.get('/api/youtube/kembali', async (req, res) => {
  if (req.query.error) return keBeranda(res, `Dibatalkan di Google (${String(req.query.error).slice(0, 40)})`)
  try {
    await terimaKode(String(req.query.code ?? ''), String(req.query.state ?? ''))
    catat(null, 'Yoga', 'YouTube tersambung')
    // Langsung ambil analitik dengan izin yang baru.
    setTimeout(() => ambilAnalitik(true), 5000)
    keBeranda(res, 'ok')
  } catch (e) { keBeranda(res, e instanceof Error ? e.message : String(e)) }
})
app.post('/api/youtube/putus', (_req, res) => { putuskan(); catat(null, 'Yoga', 'YouTube diputus'); res.json({ ok: true }) })

// ---------- Tim ----------
// Nama + rupa tim, dimuat sebagai skrip biasa supaya potret dan label langsung memakai nama baru.
app.get('/api/tim.js', (_req, res) => {
  const tim = daftarTim().map(({ id, nama, rupa, peran, jenis, status }) => ({ id, nama, rupa, peran, jenis, status }))
  res.type('application/javascript').set('Cache-Control', 'no-store').send(`pakaiTim(${JSON.stringify(tim).replace(/</g, '\\u003c')})`)
})
app.get('/api/tim', (_req, res) => {
  res.json({ tim: daftarTim().map((p) => ({ ...p, sedangUji: sedangUji(p.id) })), maks: MAKS_REKRUTAN, ubah: UBAH })
})
const coba = (res: express.Response, kerja: () => unknown) => {
  try {
    res.json({ ok: true, hasil: kerja() ?? null })
  } catch (e) {
    const pesan = e instanceof Error ? e.message : String(e)
    // Galat zod: ambil pesan pertama yang mudah dibaca.
    const zod = (e as { issues?: { message: string }[] }).issues?.[0]?.message
    res.status(400).json({ error: zod ?? pesan })
  }
}
app.post('/api/tim/rekrut', (req, res) => coba(res, () => rekrut(Rekrut.parse(req.body))))
app.post('/api/tim/:id', (req, res) => coba(res, () => ubahProfil(req.params.id, UbahProfil.parse(req.body))))
app.post('/api/tim/:id/tugas', (req, res) => coba(res, () => ubahTugas(req.params.id, Rekrut.pick({ peran: true, tugas: true, ubah: true }).parse(req.body))))
app.post('/api/tim/:id/uji', (req, res) => coba(res, () => mulaiUji(req.params.id)))
app.post('/api/tim/:id/terima', (req, res) => coba(res, () => aturStatus(req.params.id, 'aktif')))
app.post('/api/tim/:id/istirahat', (req, res) => coba(res, () => aturStatus(req.params.id, 'istirahat')))
app.post('/api/tim/:id/pecat', (req, res) => coba(res, () => pecat(req.params.id)))
app.get('/api/jadwal', (_req, res) => res.json(daftarJadwal()))
app.post('/api/jadwal/:nama', (req, res) => coba(res, () => ubahJadwal(req.params.nama, UbahJadwal.parse(req.body))))
app.post('/api/jadwal/:nama/jalan', (req, res) => coba(res, () => (jalankanJadwal(req.params.nama, 'manual'), daftarJadwal())))
app.get('/api/format', (_req, res) => res.json({ format: formatAktif() }))
app.post('/api/format', (req, res) =>
  coba(res, () => {
    const f = String(req.body.format) as Format
    if (!FORMAT.includes(f)) throw new Error('format tidak dikenal')
    aturFormat(f)
    catat(null, 'Bos', `format video baru: ${NAMA_FORMAT[f]}`)
    return { format: formatAktif() }
  }),
)
// Pustaka suara: efek Freesound (CC0) dan musik unggahan Bos (YouTube Audio Library).
app.get('/api/pustaka', (_req, res) => res.json(statusPustaka()))
app.post('/api/pustaka/isi', (_req, res) =>
  coba(res, () => {
    isiPustaka().catch((e) => catat(null, 'Bayu', `pustaka suara gagal: ${e instanceof Error ? e.message : e}`))
    return { ...statusPustaka(), sedangIsi: true }
  }),
)
app.post('/api/pustaka/elevenlabs', (_req, res) =>
  coba(res, () => {
    if (!process.env.ELEVENLABS_API_KEY) throw new Error('ELEVENLABS_API_KEY belum diisi di .env')
    buatEfekElevenLabs().catch((e) => catat(null, 'Bayu', `efek ElevenLabs gagal: ${e instanceof Error ? e.message : e}`))
    return { ...statusPustaka(), sedangBuatEl: true }
  }),
)
app.post('/api/pustaka/elevenlabs-musik', (_req, res) =>
  coba(res, () => {
    if (!process.env.ELEVENLABS_API_KEY) throw new Error('ELEVENLABS_API_KEY belum diisi di .env')
    buatMusikElevenLabs().catch((e) => catat(null, 'Bayu', `musik ElevenLabs gagal: ${e instanceof Error ? e.message : e}`))
    return { ...statusPustaka(), sedangMusikEl: true }
  }),
)
app.get('/api/pustaka/musik-dengar', (req, res) => {
  const f = fileMusik(String(req.query.emosi ?? ''), String(req.query.nama ?? ''))
  if (!f) return res.status(404).end()
  res.sendFile(f, { root: process.cwd() })
})
app.get('/api/pustaka/efek', (req, res) => {
  const f = fileEfek(String(req.query.slot ?? ''), String(req.query.file ?? ''))
  if (!f) return res.status(404).end()
  res.sendFile(f, { root: process.cwd() })
})
app.post('/api/pustaka/efek/hapus', (req, res) => coba(res, () => hapusEfek(String(req.body?.slot ?? ''), String(req.body?.file ?? ''))))
app.post('/api/pustaka/musik/:emosi', express.raw({ type: () => true, limit: '40mb' }), (req, res) =>
  coba(res, () => simpanMusik(req.params.emosi, decodeURIComponent(String(req.headers['x-nama'] ?? 'lagu')), req.body as Buffer)),
)
app.post('/api/pustaka/musik/:emosi/:nama/hapus', (req, res) => coba(res, () => hapusMusik(req.params.emosi, req.params.nama)))
app.get(['/tim', '/tim/'], (_req, res) => res.sendFile('tim.html', { root: 'dashboard' }))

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
  // Bos menolak bisa karena gambarnya: simpanan gambar Pelukis dibuang supaya semua shot digambar baru.
  rmSync(`data/lukisan/${v.id}.json`, { force: true })
  // Bos menjawab OK di dialog "Jadikan aturan gaya" = catatan ini berlaku untuk semua naskah berikutnya.
  if (req.body.jadikanAturan) tambahGaya(String(req.body.catatan ?? ''), `ditolak di video #${v.id}`)
  catat(v.id, 'Bos', `ditolak: ${req.body.catatan ?? ''}`)
  res.json({ ok: true })
})

// Buang = video tidak dipakai sama sekali. Datanya tetap di database (supaya topiknya tidak diulang),
// hanya file video dan thumbnail yang dihapus. Video yang sedang dikerjakan agen harus ditunggu dulu.
app.post('/api/video/:id/buang', (req, res) => {
  const v = ambil(Number(req.params.id))
  if (!v || v.status === 'jalan' || ['tayang', 'youtube', 'cekyt', 'sosmed', 'dibuang'].includes(v.tahap)) return res.status(400).json({ error: 'video ini tidak bisa dibuang sekarang (sedang dikerjakan atau sudah diunggah)' })
  for (const f of [v.video_path, v.thumb_path]) if (f) rmSync(f, { force: true })
  simpan(v.id, { tahap: 'dibuang', status: 'selesai' })
  catat(v.id, 'Bos', 'dibuang')
  res.json({ ok: true })
})

// Render ulang animasi saja (mis. setelah perbaikan tampilan), tanpa menulis naskah atau membuat suara lagi.
app.post('/api/video/:id/render-ulang', (req, res) => {
  const v = ambil(Number(req.params.id))
  if (!v || v.tahap !== 'bos') return res.status(400).json({ error: 'video tidak sedang menunggu Bos' })
  simpan(v.id, { tahap: 'animasi', status: 'antri', percobaan: 0 })
  catat(v.id, 'Bos', 'render ulang animasi')
  res.json({ ok: true })
})

// Tarik video yang sudah terjadwal tapi belum tayang: hapus dari YouTube (dan jadwal Repliz), lalu naskah,
// suara, dan animasi dibuat ulang dengan versi terbaru. Tidak memakai jatah ide karena videonya tetap sama.
app.post('/api/video/:id/tarik', async (req, res) => {
  const v = ambil(Number(req.params.id))
  const terjadwal = v && v.tahap === 'tayang' && v.publish_at && Date.parse(v.publish_at) > Date.now()
  if (!v || !terjadwal || v.status === 'jalan') return res.status(400).json({ error: 'hanya video yang masih terjadwal (belum tayang) yang bisa ditarik' })
  if (v.youtube_id) {
    if (!youtubeSiap()) return res.status(400).json({ error: 'YouTube belum tersambung, video tidak bisa dihapus dari channel' })
    try {
      await klienYoutube().videos.delete({ id: v.youtube_id })
    } catch (e: any) {
      // Sudah dihapus manual di YouTube Studio = lanjut saja.
      if (e?.code !== 404 && e?.response?.status !== 404) return res.status(500).json({ error: `gagal menghapus dari YouTube: ${e?.message ?? e}` })
    }
  }
  const gagalSosmed: string[] = []
  for (const id of Object.values(v.sosmed ? (JSON.parse(v.sosmed) as Record<string, string>) : {})) {
    await hapusJadwal(String(id)).catch(() => gagalSosmed.push(String(id)))
  }
  for (const f of [v.video_path, v.thumb_path]) if (f) rmSync(f, { force: true })
  simpan(v.id, {
    tahap: 'naskah', status: 'antri', youtube_id: null, publish_at: null, sosmed: null, video_path: null, thumb_path: null,
    views: 0, percobaan: 0, revisi: 0, catatan: `Bos: video ditarik dari jadwal. Tulis ulang naskah dengan latar dan properti yang dirancang khusus untuk topik ini.${req.body.catatan ? ` ${req.body.catatan}` : ''}`,
  })
  db.prepare('UPDATE video SET analitik = NULL WHERE id = ?').run(v.id)
  catat(v.id, 'Bos', `ditarik dari jadwal YouTube untuk dibuat ulang${gagalSosmed.length ? ` (hapus manual ${gagalSosmed.length} jadwal Repliz)` : ''}`)
  res.json({ ok: true, gagalSosmed: gagalSosmed.length })
})

app.post('/api/video/:id/ulang', (req, res) => {
  const v = ambil(Number(req.params.id))
  if (!v || v.status !== 'gagal') return res.status(400).json({ error: 'video tidak gagal' })
  // Dihentikan QC karena fakta: mengulang tahap yang sama hanya memberi hasil cek yang sama. Naskah ditulis ulang
  // dengan catatan QC, dan jatah tulis ulang dihitung baru sejak tombol ini ditekan.
  if (v.catatan?.startsWith('Fakta tidak valid')) {
    catat(v.id, 'Bos', 'coba lagi: tulis ulang naskah sesuai catatan QC')
    simpan(v.id, { status: 'antri', percobaan: 0, tahap: 'naskah', revisi: v.revisi + 1, catatan: `QC: ${v.catatan.replace(/^Fakta tidak valid, video dihentikan: /, '')}` })
    return res.json({ ok: true })
  }
  simpan(v.id, { status: 'antri', percobaan: 0 })
  res.json({ ok: true })
})

const PORT = Number(process.env.PORT || 3000)
const HOST = process.env.HOST || '127.0.0.1'
app.listen(PORT, HOST, () => {
  console.log(`Dashboard: http://${HOST}:${PORT}`)
  if (!SANDI && HOST !== '127.0.0.1') console.warn('PERINGATAN: DASHBOARD_PASSWORD kosong, dashboard terbuka untuk siapa saja!')
  mulaiOrchestrator()
  mulaiJadwal()
  // Lengkapi pustaka efek suara di latar belakang (hanya slot yang kurang, jadi cepat kalau sudah lengkap).
  if (process.env.FREESOUND_API_KEY) isiPustaka().catch((e) => catat(null, 'Bayu', `pustaka suara gagal: ${e instanceof Error ? e.message : e}`))
})
