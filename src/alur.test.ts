import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'

// db.ts membuka data/studio.db relatif ke folder kerja: pindah ke folder sementara dulu, baru impor.
process.chdir(mkdtempSync(join(tmpdir(), 'studio-tes-')))
process.env.DASHBOARD_PASSWORD = 'sandi-tes'
const { db, ambil } = await import('./db.ts')
const { rekrut, aturStatus, ubahTugas } = await import('./tim.ts')
const { pasangLogin } = await import('./masuk.ts')
const { cekAngkaLayar } = await import('./konsisten.ts')
const { contoh } = await import('../remotion/contoh.ts')
const { nilaiSuara, masalahSuara } = await import('./periksa-hasil.ts')
const { potongBertag } = await import('./agen/arahan-suara.ts')
const { hurufKeKata } = await import('./agen/suara.ts')
const express = (await import('express')).default

const rupa = { gaya: { rambut: 'pendek' }, warna: { h: '#000000', s: '#000000', t: '#000000', p: '#000000', o: '#000000' } } as const
function rekrutanAktif(nama: string, ubah: 'naskah' | 'paket') {
  const id = rekrut({ nama, gender: 'P', rupa, peran: 'Editor', tugas: 'Rapikan bagian yang diminta.', ubah })
  db.prepare("UPDATE profil SET status = 'aktif' WHERE id = ?").run(id)
  return id
}
const videoDi = (tahap: string, paket: string | null) =>
  Number(db.prepare("INSERT INTO video (topik, tahap, status, paket) VALUES ('tes', ?, 'antri', ?)").run(tahap, paket).lastInsertRowid)

test('video yang ditolak (paket lama masih ada) dilepas pengedit naskah ke Suara, bukan ke Meja Bos', () => {
  const id = rekrutanAktif('Edi', 'naskah')
  const v = videoDi(id, '{"judul":"lama"}')
  aturStatus(id, 'istirahat')
  assert.equal(ambil(v)?.tahap, 'suara')
})

test('ubah tugas melepas video ke tujuan tugas lama', () => {
  const id = rekrutanAktif('Pia', 'naskah')
  const v = videoDi(id, '{"judul":"lama"}')
  ubahTugas(id, { peran: 'Editor judul', tugas: 'Rapikan judul dan deskripsi.', ubah: 'paket' })
  assert.equal(ambil(v)?.tahap, 'suara')
})

test('pengedit paket melepas video ke Meja Bos', () => {
  const id = rekrutanAktif('Rina', 'paket')
  const v = videoDi(id, '{"judul":"x"}')
  aturStatus(id, 'istirahat')
  assert.equal(ambil(v)?.tahap, 'bos')
})

test('meter dan penanda: angka harus dari narasi/riset, jumlah nilai = jumlah adegan', () => {
  const riset = 'Spencer Silver at 3M, 1968 1973 1974 1980, 150 countries, page 214'
  const naskah = structuredClone(contoh.naskah)
  assert.deepEqual(cekAngkaLayar(naskah, riset), [])
  naskah.meter!.nilai[2] = 1975
  naskah.adegan[0].penanda = ['99 TRIES!']
  const masalah = cekAngkaLayar(naskah, riset)
  assert.ok(masalah.some((m) => m.includes('"1975" di meter.nilai')))
  assert.ok(masalah.some((m) => m.includes('"99" di penanda')))
  naskah.meter!.status.pop()
  assert.ok(cekAngkaLayar(naskah, riset).some((m) => m.startsWith('meter: nilai dan status')))
})

test('QC suara: musik terlalu keras dan narasi hilang ketahuan, campuran yang pas lolos', () => {
  // 8 detik, kata di 1-2 s dan 3-4 s, kartu penutup sesudahnya. Nada 440 Hz dengan amplitudo berbeda per bagian.
  const rate = 8000
  const kata = [{ mulai: 1, selesai: 2 }, { mulai: 3, selesai: 4 }]
  const buat = (bicara: number, jeda: number, penutup: number) =>
    Float32Array.from({ length: rate * 8 }, (_, i) => {
      const t = i / rate
      const a = t > 4.3 ? penutup : kata.some((k) => t >= k.mulai && t <= k.selesai) ? bicara : jeda
      return a * Math.sin(2 * Math.PI * 440 * t)
    })
  const keras = masalahSuara(nilaiSuara(buat(0.1, 0.05, 0.12), rate, kata), false)
  assert.ok(keras.some((m) => m.pesan.startsWith('musik di jeda')))
  assert.ok(keras.some((m) => m.pesan.startsWith('kartu penutup')))
  assert.deepEqual(masalahSuara(nilaiSuara(buat(0.1, 0.01, 0.02), rate, kata), false), [])
  // Format cerita sengaja memakai suasana di jeda: hanya penutup yang dinilai.
  assert.deepEqual(masalahSuara(nilaiSuara(buat(0.1, 0.05, 0.02), rate, kata), true), [])
  assert.equal(masalahSuara(nilaiSuara(buat(0.001, 0.01, 0.02), rate, kata), false)[0].ke, 'suara')
})

test('login: cookie sah lolos, cookie diubah dan sandi salah ditolak', async () => {
  const app = express()
  pasangLogin(app)
  app.get('/api/rahasia', (_req, res) => res.json({ ok: true }))
  const server = app.listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  const dasar = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const masuk = (sandi: string) =>
    fetch(`${dasar}/masuk`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ sandi }) })
  const buka = (cookie: string) => fetch(`${dasar}/api/rahasia`, { headers: { cookie } }).then((r) => r.status)
  try {
    assert.equal((await masuk('salah')).headers.get('set-cookie'), null)
    const cookie = (await masuk('sandi-tes')).headers.get('set-cookie')!.split(';')[0]
    assert.equal(await buka(cookie), 200)
    assert.equal(await buka(`${cookie.slice(0, -2)}xx`), 401)
    // Masa berlaku diperpanjang sendiri tanpa tanda tangan baru = ditolak.
    assert.equal(await buka(cookie.replace(/sesi=\d+/, `sesi=${Date.now() + 9e10}`)), 401)
    assert.equal(await buka(''), 401)
  } finally {
    server.close()
  }
})

test('arahan suara: tag menempel ke kata berikutnya, kata yang diubah ditolak, waktu kata melewati tag', () => {
  const asli = 'Ever wondered why rice never burns?'.split(' ')
  assert.deepEqual(potongBertag('[curious] Ever wondered why... [whispers] rice never burns?', asli), ['[curious] Ever', 'wondered', 'why...', '[whispers] rice', 'never', 'burns?'])
  assert.deepEqual(potongBertag('[short pause] Ever wondered why rice never burns ?', asli)?.at(-1), 'burns?')
  assert.equal(potongBertag('[curious] Have you wondered why rice never burns?', asli), null)
  const teks = '[excited] Hi [short pause] you'
  const kata = hurufKeKata({ characters: [...teks], character_start_times_seconds: [...teks].map((_, i) => i / 10), character_end_times_seconds: [...teks].map((_, i) => i / 10 + 0.1) })
  assert.deepEqual(kata.map((k) => k.kata), ['Hi', 'you'])
})
