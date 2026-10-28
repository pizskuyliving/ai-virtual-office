import { mkdirSync, writeFileSync } from 'node:fs'
import { db, catat, type Video } from '../db.ts'
import type { Naskah } from '../../remotion/tipe.ts'
import { miripTeks } from '../kemiripan.ts'
import { adalahCerita } from '../format.ts'
import { buatLukisan, buatLukisanBedah } from './pelukis.ts'
import type { Lukisan } from '../../remotion/cerita/tipe.ts'
import { cariFoto, cloudflareAktif, gambarCloudflare, unduh } from '../foto.ts'

// Agen Ilustrator: satu gambar per adegan. Bedah Topik: digambar Pelukis (SVG baru per video, lihat pelukis.ts).
// Tipografi, dan cadangan Bedah Topik untuk adegan yang gagal digambar:
// - Tanpa FAL_KEY (default): foto asli gratis, dicari berurutan (lihat src/foto.ts): Wikimedia, NASA atau
//   The Met sesuai jenis foto, lalu Pexels. Kalau semua kosong: gambar AI gratis Cloudflare (kalau key-nya ada).
//   Kredit foto disimpan dan ditempel di deskripsi YouTube.
// - Dengan FAL_KEY: gambar latar buatan fal.ai (FLUX schnell, ± $0,003 per gambar).
const MODEL = process.env.FAL_MODEL || 'fal-ai/flux/schnell'
const DASAR = process.env.FAL_BASE_URL || 'https://fal.run'
// Gaya yang sama di semua gambar = ciri khas channel. Bisa diubah di .env.
const GAYA = process.env.FAL_GAYA || 'flat vector illustration background, soft cinematic lighting, rich colors, simple shapes, no people, no text, no letters, vertical composition'
// Gambar lama dipakai ulang kalau deskripsinya mirip, tapi tidak untuk 5 video berturut-turut
// (supaya tiap video tetap terlihat berbeda).
const BATAS_MIRIP = 0.6
const JEDA_PAKAI_ULANG = 5

type Baris = { id: number; prompt: string; path: string; terakhir_video: number | null; kredit: string | null }

function cariGambarLama(prompt: string, videoId: number, sudahDipakai: Set<number>) {
  const semua = db.prepare('SELECT id, prompt, path, terakhir_video, kredit FROM gambar WHERE ditolak IS NULL ORDER BY id DESC LIMIT 500').all() as Baris[]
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
  const naskah: Naskah = JSON.parse(v.naskah!)
  // Format cerita: setiap shot digambar baru oleh Pelukis (SVG beranimasi), bukan foto.
  if (adalahCerita(naskah)) {
    const lukisan = await buatLukisan(v, naskah)
    const jadi = lukisan.filter(Boolean).length
    // Dua kali gagal total: percobaan terakhir tetap jalan dengan set bawaan supaya video tidak macet.
    if (!jadi && v.percobaan < 2) throw new Error('Pelukis belum berhasil menggambar satu shot pun')
    catat(v.id, 'Laras', `menggambar ${jadi} dari ${lukisan.length} adegan baru`)
    return { gambar: JSON.stringify(lukisan), tahap: 'animasi' }
  }
  // Bedah Topik: Pelukis menggambar ilustrasi baru per adegan, jadi tiap video punya aset sendiri.
  // Foto hanya cadangan untuk adegan yang gagal digambar. Tipografi biasa: foto untuk semua adegan.
  const bedah = naskah.format === 'bedah'
  const lukisan = bedah ? await buatLukisanBedah(v, naskah) : naskah.adegan.map(() => null)
  if (bedah) catat(v.id, 'Laras', `menggambar ${lukisan.filter(Boolean).length} dari ${lukisan.length} adegan baru`)
  const pakaiFal = Boolean(process.env.FAL_KEY)
  mkdirSync('remotion/public/gambar', { recursive: true })
  const dipakai = new Set<number>()
  const fotoDipakai = new Set<string>()
  const hasil: (string | Lukisan | null)[] = []
  const kredit = new Set<string>()
  let baru = 0
  let ulang = 0

  for (const [i, a] of naskah.adegan.entries()) {
    const gambarPelukis = lukisan[i]
    if (gambarPelukis) {
      hasil.push(gambarPelukis)
      continue
    }
    // Kunci pustaka dibedakan supaya foto Wikimedia tidak tertukar dengan gambar fal.ai.
    const kueri = (pakaiFal ? a.ilustrasi : a.foto)?.trim() ?? ''
    if (!kueri) {
      hasil.push(null)
      continue
    }
    const prompt = pakaiFal ? kueri : `foto:${kueri}`
    const lama = cariGambarLama(prompt, v.id, dipakai)
    if (lama) {
      dipakai.add(lama.id)
      db.prepare('UPDATE gambar SET terakhir_video = ?, dipakai = dipakai + 1 WHERE id = ?').run(v.id, lama.id)
      hasil.push(lama.path)
      if (lama.kredit) kredit.add(lama.kredit)
      ulang++
      continue
    }
    try {
      let isi: Buffer
      let ket: string | null = null
      let asal = ''
      if (pakaiFal) isi = await buatGambar(kueri)
      else {
        const foto = await cariFoto(kueri, a.foto_jenis ?? 'umum', fotoDipakai, (p) => catat(v.id, 'Laras', p))
        if (foto) {
          fotoDipakai.add(foto.url)
          isi = await unduh(foto.url)
          ket = foto.kredit
          asal = 'foto-'
        } else if (cloudflareAktif() && a.ilustrasi?.trim()) {
          isi = await gambarCloudflare(a.ilustrasi, GAYA)
          asal = 'ai-'
          catat(v.id, 'Laras', `adegan ${i + 1}: tidak ada foto untuk "${kueri}", pakai gambar AI Cloudflare`)
        } else {
          catat(v.id, 'Laras', `adegan ${i + 1}: tidak ada foto bebas pakai untuk "${kueri}"`)
          hasil.push(null)
          continue
        }
      }
      const r = db.prepare('INSERT INTO gambar (prompt, path, terakhir_video, kredit) VALUES (?, ?, ?, ?)').run(prompt, '', v.id, ket)
      const id = Number(r.lastInsertRowid)
      const path = `gambar/${asal}${id}.jpg`
      writeFileSync(`remotion/public/${path}`, isi)
      db.prepare('UPDATE gambar SET path = ? WHERE id = ?').run(path, id)
      dipakai.add(id)
      hasil.push(path)
      if (ket) kredit.add(ket)
      baru++
    } catch (e) {
      // Satu gambar gagal (mis. jaringan atau saldo habis) tidak menggagalkan video: adegan itu tanpa gambar.
      catat(v.id, 'Laras', `adegan ${i + 1} tanpa gambar: ${e instanceof Error ? e.message : e}`)
      hasil.push(null)
    }
  }
  if (baru + ulang) catat(v.id, 'Laras', `cadangan: ${baru} gambar baru, ${ulang} dipakai ulang dari pustaka (${pakaiFal ? 'fal.ai' : 'foto gratis'})`)
  return { gambar: JSON.stringify(hasil), kredit: kredit.size ? JSON.stringify([...kredit]) : null, tahap: 'animasi' }
}
