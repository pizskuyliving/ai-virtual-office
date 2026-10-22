// Sumber foto asli gratis untuk agen Ilustrator. Semua hanya mengembalikan gambar yang boleh dipakai
// komersial; kredit disimpan supaya bisa ditempel di deskripsi YouTube.
// - Wikimedia Commons: tanpa key, domain publik / CC0 / CC BY / CC BY-SA.
// - NASA Image Library: tanpa key, domain publik (untuk topik antariksa).
// - The Met Open Access: tanpa key, CC0 (untuk benda sejarah, seni, museum).
// - Pexels: key gratis (PEXELS_API_KEY), lisensi Pexels, bebas pakai tanpa wajib kredit.

export type Foto = { url: string; kredit: string | null }
export type JenisFoto = 'umum' | 'antariksa' | 'museum'
type Sumber = { nama: string; cari: (kueri: string) => Promise<Foto[]>; aktif: () => boolean }

// Wikimedia meminta User-Agent yang jelas untuk bot.
const UA = 'AIVirtualOffice/1.0 (https://github.com/pizskuyliving/ai-virtual-office)'
const tanpaHtml = (s: string) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()

async function ambilJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const r = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(30_000) })
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`)
  return (await r.json()) as T
}

// Hanya lisensi yang boleh dipakai komersial dan diubah. NC (non-komersial) dan ND (tanpa ubahan) ditolak.
const LISENSI_OK = /^(public domain|pd\b|cc0|cc by(-sa)? \d|cc-by(-sa)?-\d)/i
const LISENSI_TOLAK = /\bnc\b|\bnd\b|-nc|-nd|fair use|non-free/i

const wikimedia: Sumber = {
  nama: 'Wikimedia Commons',
  aktif: () => true,
  async cari(kueri) {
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
    type Info = { thumburl?: string; width: number; height: number; mime: string; extmetadata?: Record<string, { value?: string }> }
    const data = await ambilJson<{ query?: { pages?: Record<string, { index: number; title: string; imageinfo?: Info[] }> } }>(`https://commons.wikimedia.org/w/api.php?${q}`)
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
        return [{ url: ii.thumburl, kredit: `"${judul}" by ${pembuat}, ${lisensi}, via Wikimedia Commons` }]
      })
  },
}

const nasa: Sumber = {
  nama: 'NASA',
  aktif: () => true,
  async cari(kueri) {
    type Item = { data?: { title?: string; center?: string }[]; links?: { href?: string; render?: string }[] }
    const data = await ambilJson<{ collection?: { items?: Item[] } }>(`https://images-api.nasa.gov/search?${new URLSearchParams({ q: kueri, media_type: 'image' })}`)
    return (data.collection?.items ?? []).slice(0, 10).flatMap((it) => {
      const thumb = it.links?.find((l) => l.render === 'image')?.href ?? it.links?.[0]?.href
      if (!thumb) return []
      // Pratinjau "~thumb" terlalu kecil; versi "~medium" (± 640 px) cukup untuk kartu foto.
      return [{ url: thumb.replace('~thumb.', '~medium.'), kredit: `"${it.data?.[0]?.title ?? kueri}", NASA${it.data?.[0]?.center ? `/${it.data[0].center}` : ''} (public domain)` }]
    })
  },
}

const met: Sumber = {
  nama: 'The Met',
  aktif: () => true,
  async cari(kueri) {
    const API = 'https://collectionapi.metmuseum.org/public/collection/v1'
    const cari = await ambilJson<{ objectIDs?: number[] | null }>(`${API}/search?${new URLSearchParams({ hasImages: 'true', q: kueri })}`)
    const hasil: Foto[] = []
    // Detail per objek harus diambil satu per satu; cukup cek beberapa teratas.
    for (const id of (cari.objectIDs ?? []).slice(0, 6)) {
      const o = await ambilJson<{ isPublicDomain?: boolean; primaryImageSmall?: string; primaryImage?: string; title?: string }>(`${API}/objects/${id}`).catch(() => null)
      const url = o?.primaryImageSmall || o?.primaryImage
      if (o?.isPublicDomain && url) hasil.push({ url, kredit: `"${o.title ?? kueri}", The Metropolitan Museum of Art (CC0)` })
    }
    return hasil
  },
}

const pexels: Sumber = {
  nama: 'Pexels',
  aktif: () => Boolean(process.env.PEXELS_API_KEY),
  async cari(kueri) {
    type Photo = { src?: { large?: string }; photographer?: string; width: number; height: number }
    const data = await ambilJson<{ photos?: Photo[] }>(`https://api.pexels.com/v1/search?${new URLSearchParams({ query: kueri, per_page: '10' })}`, { Authorization: process.env.PEXELS_API_KEY! })
    return (data.photos ?? []).flatMap((f) => (f.src?.large ? [{ url: f.src.large, kredit: `Photo by ${f.photographer ?? 'unknown'} on Pexels` }] : []))
  },
}

/** Urutan sumber sesuai jenis foto yang dipilih penulis naskah. Wikimedia selalu ikut karena paling lengkap. */
const URUTAN: Record<JenisFoto, Sumber[]> = {
  umum: [wikimedia, pexels],
  antariksa: [nasa, wikimedia, pexels],
  museum: [met, wikimedia, pexels],
}

/**
 * Cari satu foto untuk kueri ini, mencoba tiap sumber berurutan. Foto yang sudah dipakai di video yang
 * sama dilewati. Kesalahan satu sumber (jaringan, kuota) tidak menghentikan sumber berikutnya.
 */
export async function cariFoto(kueri: string, jenis: JenisFoto, lewati: Set<string>, lapor: (pesan: string) => void): Promise<(Foto & { sumber: string }) | null> {
  for (const s of URUTAN[jenis] ?? URUTAN.umum) {
    if (!s.aktif()) continue
    try {
      const f = (await s.cari(kueri)).find((x) => !lewati.has(x.url))
      if (f) return { ...f, sumber: s.nama }
    } catch (e) {
      lapor(`${s.nama} gagal untuk "${kueri}": ${e instanceof Error ? e.message : e}`)
    }
  }
  return null
}

export async function unduh(url: string): Promise<Buffer> {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60_000) })
  if (!r.ok) throw new Error(`unduh gambar gagal: ${r.status}`)
  return Buffer.from(await r.arrayBuffer())
}

/**
 * Cadangan terakhir: gambar AI FLUX schnell di Cloudflare Workers AI (jatah gratis harian).
 * Perlu CLOUDFLARE_ACCOUNT_ID dan CLOUDFLARE_API_TOKEN (izin Workers AI).
 */
export const cloudflareAktif = () => Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN)

export async function gambarCloudflare(prompt: string, gaya: string): Promise<Buffer> {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: `${prompt}. ${gaya}`, steps: 4 }),
    signal: AbortSignal.timeout(120_000),
  })
  if (!r.ok) throw new Error(`Cloudflare ${r.status}: ${(await r.text()).slice(0, 300)}`)
  const data = (await r.json()) as { result?: { image?: string } }
  if (!data.result?.image) throw new Error('Cloudflare tidak mengirim gambar')
  return Buffer.from(data.result.image, 'base64')
}
