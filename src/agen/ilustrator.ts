import { mkdirSync, writeFileSync } from 'node:fs'
import { db, catat, type Video } from '../db.ts'
import type { Naskah } from '../../remotion/tipe.ts'
import { miripTeks } from '../kemiripan.ts'

// Agen Ilustrator: satu gambar latar per adegan lewat fal.ai (FLUX schnell, ± $0,003 per gambar).
// Tanpa FAL_KEY: langsung lanjut, video memakai latar kartun bawaan (gratis).
const MODEL = process.env.FAL_MODEL || 'fal-ai/flux/schnell'
const DASAR = process.env.FAL_BASE_URL || 'https://fal.run'
// Gaya yang sama di semua gambar = ciri khas channel. Bisa diubah di .env.
const GAYA = process.env.FAL_GAYA || 'flat vector illustration background, soft cinematic lighting, rich colors, simple shapes, no people, no text, no letters, vertical composition'
// Gambar lama dipakai ulang kalau deskripsinya mirip, tapi tidak untuk 5 video berturut-turut
// (supaya tiap video tetap terlihat berbeda).
const BATAS_MIRIP = 0.6
const JEDA_PAKAI_ULANG = 5

type Baris = { id: number; prompt: string; path: string; terakhir_video: number | null }

function cariGambarLama(prompt: string, videoId: number, sudahDipakai: Set<number>) {
  const semua = db.prepare('SELECT id, prompt, path, terakhir_video FROM gambar ORDER BY id DESC LIMIT 500').all() as Baris[]
  let terbaik: Baris | undefined
  let skor = 0
  for (const g of semua) {
    if (sudahDipakai.has(g.id)) continue
    if (g.terakhir_video !== null && g.terakhir_video !== videoId && videoId - g.terakhir_video < JEDA_PAKAI_ULANG) continue
    const s = miripTeks(prompt, g.prompt, false)
    if (s >= BATAS_MIRIP && s > skor) [terbaik, skor] = [g, s]
  }
  return terbaik
}

async function buatGambar(prompt: string): Promise<Buffer> {
  const r = await fetch(`${DASAR}/${MODEL}`, {
    method: 'POST',
    headers: { Authorization: `Key ${process.env.FAL_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: `${prompt}. ${GAYA}`, image_size: 'portrait_16_9', num_images: 1, output_format: 'jpeg', enable_safety_checker: true }),
    signal: AbortSignal.timeout(120_000),
  })
  if (!r.ok) throw new Error(`fal.ai ${r.status}: ${(await r.text()).slice(0, 300)}`)
  const hasil = (await r.json()) as { images?: { url: string }[]; has_nsfw_concepts?: boolean[] }
  if (hasil.has_nsfw_concepts?.[0]) throw new Error('gambar ditandai tidak aman oleh fal.ai')
  const url = hasil.images?.[0]?.url
  if (!url) throw new Error('fal.ai tidak mengirim gambar')
  // URL bisa berupa data URI (sync_mode) atau tautan CDN fal.
  if (url.startsWith('data:')) return Buffer.from(url.split(',')[1], 'base64')
  const unduh = await fetch(url, { signal: AbortSignal.timeout(60_000) })
  if (!unduh.ok) throw new Error(`unduh gambar fal.ai gagal: ${unduh.status}`)
  return Buffer.from(await unduh.arrayBuffer())
}

export async function agenIlustrator(v: Video) {
  if (!process.env.FAL_KEY) return { gambar: null, tahap: 'animasi' }
  const naskah: Naskah = JSON.parse(v.naskah!)
  mkdirSync('remotion/public/gambar', { recursive: true })
  const dipakai = new Set<number>()
  const hasil: (string | null)[] = []
  let baru = 0
  let ulang = 0

  for (const [i, a] of naskah.adegan.entries()) {
    const prompt = (a.ilustrasi ?? '').trim()
    if (!prompt) {
      hasil.push(null)
      continue
    }
    const lama = cariGambarLama(prompt, v.id, dipakai)
    if (lama) {
      dipakai.add(lama.id)
      db.prepare('UPDATE gambar SET terakhir_video = ?, dipakai = dipakai + 1 WHERE id = ?').run(v.id, lama.id)
      hasil.push(lama.path)
      ulang++
      continue
    }
    try {
      const isi = await buatGambar(prompt)
      const r = db.prepare('INSERT INTO gambar (prompt, path, terakhir_video) VALUES (?, ?, ?)').run(prompt, '', v.id)
      const id = Number(r.lastInsertRowid)
      const path = `gambar/${id}.jpg`
      writeFileSync(`remotion/public/${path}`, isi)
      db.prepare('UPDATE gambar SET path = ? WHERE id = ?').run(path, id)
      dipakai.add(id)
      hasil.push(path)
      baru++
    } catch (e) {
      // Satu gambar gagal (mis. saldo habis) tidak menggagalkan video: adegan itu memakai latar kartun.
      catat(v.id, 'Laras', `adegan ${i + 1} pakai latar kartun: ${e instanceof Error ? e.message : e}`)
      hasil.push(null)
    }
  }
  catat(v.id, 'Laras', `${baru} gambar baru, ${ulang} dipakai ulang dari pustaka`)
  return { gambar: JSON.stringify(hasil), tahap: 'animasi' }
}
