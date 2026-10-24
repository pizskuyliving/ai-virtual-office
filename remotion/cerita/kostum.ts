import type { Kostum } from './Boneka'
import type { NaskahCerita } from './tipe'

// Dari pilihan naskah (nama warna, jenis pakaian) ke warna gambar yang serasi dengan palet set.

const WARNA: Record<string, string> = {
  merah: '#B04A2E', biru: '#3F6E9E', hijau: '#6F7B3C', kuning: '#D9A441', coklat: '#8A5A34',
  abu: '#7C7A76', putih: '#E8E1D2', hitam: '#3A3533', ungu: '#6E4C7E', krem: '#D8C49B',
}
const KULIT = { terang: '#F2D7BC', sedang: '#DDB48C', gelap: '#9C6B48' }
const RAMBUT_GELAP = ['#2B2522', '#4A3022', '#1F1B1A', '#6B4428']

/** Kostum tokoh "you": pakaian sesuai era plus syal merah khas Brain Bites. */
export function kostumKamu(n: NaskahCerita): Kostum {
  const k = n.kostum_kamu
  return {
    kulit: '#EFD3B5',
    baju: WARNA[k.warna] ?? WARNA.hijau,
    pakaian: k.pakaian,
    celana: celanaUntuk(k.pakaian, n.era),
    sabuk: '#5A3A22',
    rambut: '#2B2522',
    gaya: 'pendek',
    penutup: '#3A3533',
    sandal: n.era === 'kuno',
    syal: true,
  }
}

export function kostumTokoh(n: NaskahCerita, id: 'a' | 'b'): Kostum {
  const t = n.tokoh.find((x) => x.id === id)
  if (!t) return kostumKamu(n)
  const k = t.kostum
  const rambut = k.uban ? '#CFC8BC' : RAMBUT_GELAP[id === 'a' ? 1 : 2]
  return {
    kulit: KULIT[k.kulit],
    baju: WARNA[k.warna] ?? WARNA.merah,
    pakaian: k.pakaian,
    celana: celanaUntuk(k.pakaian, n.era),
    sabuk: '#3E2A1C',
    rambut,
    gaya: k.rambut,
    penutup: k.rambut === 'kerudung' ? '#C9B48A' : k.rambut === 'helm' ? '#8A8F96' : '#3A3533',
    jenggot: k.jenggot ? (k.uban ? '#DCD5C9' : rambut) : undefined,
    sandal: n.era === 'kuno',
  }
}

function celanaUntuk(pakaian: Kostum['pakaian'], era: NaskahCerita['era']) {
  if (pakaian === 'tunik' || pakaian === 'gaun') return null
  if (era === 'modern') return '#3E5470'
  return pakaian === 'seragam' ? '#2F3A4A' : '#4A403A'
}
