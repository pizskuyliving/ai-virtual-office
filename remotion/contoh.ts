import type { Kata, Naskah, PropsShort } from './tipe'

// Data contoh untuk Remotion Studio (npm run studio), supaya bisa melihat
// tampilan tanpa menjalankan pipeline.
const naskah: Naskah = {
  judul: 'Biji yang Menempel di Anjing, Lahirlah Velcro',
  musik: 'ceria',
  adegan: [
    { narasi: 'Tahun 1941, seorang insinyur pulang berburu dengan anjing yang penuh biji berduri.', teks_layar: 'Penuh biji berduri', latar: 'gunung', pose: 'kaget', suasana: 'kejutan', properti: '🐕', tahun: '1941', ilustrasi: 'Swiss alpine meadow, 1940s, burdock burrs on bushes, morning light' },
    { narasi: 'Namanya George de Mestral. Bukannya kesal, ia malah penasaran.', teks_layar: 'George de Mestral', latar: 'gunung', pose: 'berpikir', suasana: 'misteri', properti: '🌰', tahun: '1941', ilustrasi: 'close-up of spiky burdock burrs on a wool coat, alpine cabin' },
    { narasi: 'Di bawah mikroskop, ia melihat ribuan kait kecil yang mencengkeram bulu dan kain.', teks_layar: 'Ribuan kait kecil', latar: 'lab', pose: 'menunjuk', suasana: 'serius', properti: '🔬', tahun: '', ilustrasi: '1940s home workshop with a brass microscope on a wooden desk' },
    { narasi: 'Ia butuh sepuluh tahun lebih untuk meniru kait itu dari nilon.', teks_layar: 'Sepuluh tahun', latar: 'lab', pose: 'berdiri', suasana: 'tenang', properti: '🧵', tahun: '1955', ilustrasi: '1950s textile workshop, spools of nylon thread, looms' },
    { narasi: 'Hasilnya Velcro, yang sekarang ada di sepatu, tas, sampai baju astronot.', teks_layar: 'Velcro', latar: 'kota', pose: 'senang', suasana: 'senang', properti: '👟', tahun: '', ilustrasi: 'modern city street with sneakers, backpacks and a space shuttle poster' },
  ],
}

function perkiraan(teks: string): Kata[] {
  let t = 0.3
  return teks.split(/\s+/).map((k) => {
    const d = 0.18 + k.length * 0.045
    const w = { kata: k, mulai: t, selesai: t + d }
    t += d + 0.06
    return w
  })
}

const kata = perkiraan(naskah.adegan.map((a) => a.narasi).join(' '))

export const contoh: PropsShort = { naskah, audio: null, kata, durasi: kata.at(-1)!.selesai + 1.2 }
