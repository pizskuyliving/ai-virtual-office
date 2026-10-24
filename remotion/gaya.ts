import { random } from 'remotion'
import type { Adegan, POSE, SUASANA } from './tipe'
import type { z } from 'zod'

// Variasi otomatis: setiap video mendapat kombinasi warna, transisi, kamera, dan gerak
// yang berbeda, ditentukan dari judulnya. Judul sama = hasil sama (render bisa diulang).

export type Transisi = 'geser-kiri' | 'geser-kanan' | 'zoom' | 'lingkaran' | 'naik' | 'putar'
export type Kamera = 'tinju' | 'zoom-masuk' | 'zoom-keluar' | 'geser' | 'goyang'
export type Masuk = 'jalan' | 'lompat' | 'pop' | 'diam'
export type GayaTeks = 'pop' | 'naik' | 'ketik'

export type GayaAdegan = {
  transisi: Transisi
  kamera: Kamera
  masuk: Masuk
  kanan: boolean
  suasana: (typeof SUASANA)[number]
}

export type GayaVideo = {
  aksen: string
  jas: string
  rambut: string
  dasi: string
  teks: GayaTeks
  partikel: string
  adegan: GayaAdegan[]
}

const AKSEN = ['#ffd43b', '#4dd4ff', '#7cff6b', '#ff7ac6', '#ffa94d']
const JAS = ['#ffffff', '#f4f1ea', '#e8f1ff', '#fff0f0']
const RAMBUT = ['#5a3b28', '#2b2b2b', '#8a5a2b', '#c9c9c9', '#b5562d']
const DASI = ['#6a9fd4', '#e05a5a', '#47b26b', '#9b6ad4', '#f0a020']
const TRANSISI: Transisi[] = ['geser-kiri', 'geser-kanan', 'zoom', 'lingkaran', 'naik', 'putar']
const TEKS: GayaTeks[] = ['pop', 'naik', 'ketik']

/** Suasana bawaan untuk naskah lama yang belum punya kolom suasana. */
const DARI_POSE: Record<(typeof POSE)[number], (typeof SUASANA)[number]> = {
  kaget: 'kejutan',
  berpikir: 'misteri',
  menunjuk: 'serius',
  senang: 'senang',
  berdiri: 'tenang',
}

const KAMERA: Record<(typeof SUASANA)[number], Kamera[]> = {
  kejutan: ['tinju'],
  misteri: ['zoom-masuk', 'geser'],
  serius: ['zoom-masuk', 'zoom-keluar'],
  lucu: ['goyang', 'tinju'],
  tenang: ['geser', 'zoom-keluar'],
  senang: ['goyang', 'zoom-keluar'],
}

const pilih = <T,>(daftar: readonly T[], kunci: string) => daftar[Math.floor(random(kunci) * daftar.length)]

export function buatGaya(judul: string, adegan: z.infer<typeof Adegan>[]): GayaVideo {
  const k = (s: string) => `${judul}|${s}`
  let sebelumnya: Transisi | null = null
  let kanan = random(k('sisi')) > 0.5
  return {
    aksen: pilih(AKSEN, k('aksen')),
    jas: pilih(JAS, k('jas')),
    rambut: pilih(RAMBUT, k('rambut')),
    dasi: pilih(DASI, k('dasi')),
    teks: pilih(TEKS, k('teks')),
    partikel: pilih(['#ffffff', '#ffe8a3', '#bde4ff'], k('partikel')),
    adegan: adegan.map((a, n) => {
      const suasana = a.suasana ?? DARI_POSE[a.pose] ?? 'tenang'
      // Transisi tidak boleh sama dua kali berturut-turut.
      const calon = TRANSISI.filter((t) => t !== sebelumnya)
      const transisi = pilih(calon, k(`transisi${n}`))
      sebelumnya = transisi
      // Tokoh pindah sisi sekitar separuh waktu, supaya komposisi tidak monoton.
      if (n > 0 && random(k(`pindah${n}`)) > 0.5) kanan = !kanan
      return {
        transisi,
        kamera: n === 0 ? 'tinju' : pilih(KAMERA[suasana], k(`kamera${n}`)),
        masuk: n === 0 ? 'jalan' : pilih(['jalan', 'lompat', 'pop'] as Masuk[], k(`masuk${n}`)),
        kanan,
        suasana,
      }
    }),
  }
}

// ---------- gaya tipografi ----------
// Satu warna latar polos per video + satu warna aksen untuk kata terpenting.
// panel = warna kartu/jendela UI, tinta = warna teks di atas latar, gelap = garis dan teks di atas panel.

export type Palet = { nama: string; latar: string; tinta: string; aksen: string; panel: string; gelap: string; tintaAksen: string }

const PALET: Palet[] = [
  { nama: 'merah', latar: '#D42A2F', tinta: '#FFFFFF', aksen: '#FFD43B', panel: '#F3EBDD', gelap: '#151515', tintaAksen: '#151515' },
  { nama: 'hitam', latar: '#121212', tinta: '#F2F2F2', aksen: '#FF7A1A', panel: '#202020', gelap: '#F2F2F2', tintaAksen: '#121212' },
  { nama: 'biru', latar: '#1E3FD0', tinta: '#FFFFFF', aksen: '#FF5A36', panel: '#F3EBDD', gelap: '#151515', tintaAksen: '#FFFFFF' },
  { nama: 'krem', latar: '#EEE5D3', tinta: '#151515', aksen: '#E63946', panel: '#FFFFFF', gelap: '#151515', tintaAksen: '#FFFFFF' },
  { nama: 'hijau', latar: '#0E5A48', tinta: '#F6F1E7', aksen: '#FFC23A', panel: '#F6F1E7', gelap: '#151515', tintaAksen: '#151515' },
]

/** Palet dipilih dari judul: judul sama = warna sama, judul beda = warna bergilir. */
export const buatPalet = (judul: string) => pilih(PALET, `${judul}|palet`)
