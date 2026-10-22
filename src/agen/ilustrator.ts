import { mkdirSync, writeFileSync } from 'node:fs'
import { db, catat, type Video } from '../db.ts'
import type { Naskah } from '../../remotion/tipe.ts'
import { miripTeks } from '../kemiripan.ts'

// Agen Ilustrator: satu gambar per adegan.
// - Tanpa FAL_KEY (default): foto asli dari Wikimedia Commons, gratis, hanya lisensi bebas pakai
//   (domain publik, CC0, CC BY, CC BY-SA). Kreditnya disimpan dan ditempel di deskripsi YouTube.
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

// Wikimedia meminta User-Agent yang jelas untuk bot.
const UA = 'AIVirtualOffice/1.0 (https://github.com/pizskuyliving/ai-virtual-office)'
const API_WIKI = 'https://commons.wikimedia.org/w/api.php'
// Hanya lisensi yang boleh dipakai komersial dan diubah. NC (non-komersial) dan ND (tanpa ubahan) ditolak.
const LISENSI_OK = /^(public domain|pd\b|cc0|cc by(-sa)? \d|cc-by(-sa)?-\d)/i
const LISENSI_TOLAK = /\bnc\b|\bnd\b|-nc|-nd|fair use|non-free/i

const tanpaHtml = (s: string) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()

type FotoWiki = { id: number; url: string; kredit: string }

/** Cari foto berlisensi bebas di Wikimedia Commons, urut sesuai relevansi pencarian. */
async function cariFotoWiki(kueri: string): Promise<FotoWiki[]> {
  const q = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${kueri} filetype:bitmap`,
    gsrlimit: '12',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|size|mime',
    iiurlwidth: '900',
  })
  const r = await fetch(`${API_WIKI}?${q}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) })
  if (!r.ok) throw new Error(`Wikimedia ${r.status}`)
  type Info = { thumburl?: string; width: number; height: number; mime: string; extmetadata?: Record<string, { value?: string }> }
  const data = (await r.json()) as { query?: { pages?: Record<string, { pageid: number; index: number; title: string; imageinfo?: Info[] }> } }
  return Object.values(data.query?.pages ?? {})
    .sort((a, b) => a.index - b.index)
    .flatMap((p) => {
      const ii = p.imageinfo?.[0]
      const m = ii?.extmetadata ?? {}
      const lisensi = tanpaHtml(m.LicenseShortName?.value ?? '')
      if (!ii?.thumburl || !/jpeg|png/.test(ii.mime) || ii.width < 500 || ii.height < 350) return []
      if (!LISENSI_OK.test(lisensi) || LISENSI_TOLAK.test(lisensi)) return []
      const pembuat = tanpaHtml(m.Artist?.value ?? '').slice(0, 80) || 'unknown'
      const judul = p.title.replace(/^File:/, '').replace(/\.[a-z]+$/i, '')
      return [{ id: p.pageid, url: ii.thumburl, kredit: `"${judul}" by ${pembuat}, ${lisensi}, via Wikimedia Commons` }]
    })
}

async function unduh(url: string): Promise<Buffer> {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60_000) })
  if (!r.ok) throw new Error(`unduh gambar gagal: ${r.status}`)
  return Buffer.from(await r.arrayBuffer())
}

function cariGambarLama(prompt: string, videoId: number, sudahDipakai: Set<number>) {
  const semua = db.prepare('SELECT id, prompt, path, terakhir_video, kredit FROM gambar ORDER BY id DESC LIMIT 500').all() as Baris[]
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
  const pakaiFal = Boolean(process.env.FAL_KEY)
  mkdirSync('remotion/public/gambar', { recursive: true })
  const dipakai = new Set<number>()
  const fotoDipakai = new Set<string>()
  const hasil: (string | null)[] = []
  const kredit = new Set<string>()
  let baru = 0
  let ulang = 0

  for (const [i, a] of naskah.adegan.entries()) {
    // Kunci pustaka dibedakan supaya foto Wikimedia tidak tertukar dengan gambar fal.ai.
    const kueri = (pakaiFal ? a.ilustrasi : a.foto)?.trim() ?? ''
    if (!kueri) {
      hasil.push(null)
      continue
    }
    const prompt = pakaiFal ? kueri : `wiki:${kueri}`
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
        const pilihan = (await cariFotoWiki(kueri)).find((f) => !fotoDipakai.has(f.url))
        if (!pilihan) {
          catat(v.id, 'Laras', `adegan ${i + 1}: tidak ada foto bebas pakai untuk "${kueri}"`)
          hasil.push(null)
          continue
        }
        fotoDipakai.add(pilihan.url)
        isi = await unduh(pilihan.url)
        ket = pilihan.kredit
        asal = `wm${pilihan.id}-`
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
  catat(v.id, 'Laras', `${baru} gambar baru, ${ulang} dipakai ulang dari pustaka (${pakaiFal ? 'fal.ai' : 'Wikimedia Commons'})`)
  return { gambar: JSON.stringify(hasil), kredit: kredit.size ? JSON.stringify([...kredit]) : null, tahap: 'animasi' }
}
