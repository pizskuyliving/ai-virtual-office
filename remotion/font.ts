import { continueRender, delayRender, staticFile } from 'remotion'

// Semua font dimuat sekali sebelum frame pertama dirender, supaya tidak ada frame dengan font cadangan.
// Lisensi: lihat public/font/LISENSI.txt (semuanya SIL OFL, bebas untuk komersial).
const FONT = [
  ['Poppins', 'poppins-latin-600-normal.woff2', '600'],
  ['Anton', 'anton-latin-400-normal.woff2', '400'],
  ['Instrument Serif', 'instrument-serif-latin-400-normal.woff2', '400'],
  ['JetBrains Mono', 'jetbrains-mono-latin-700-normal.woff2', '700'],
  ['Montserrat', 'montserrat-latin-900-normal.woff2', '900'],
] as const

const tunggu = delayRender('Memuat font')
Promise.all(
  FONT.map(([nama, file, tebal]) =>
    new FontFace(nama, `url(${staticFile(`font/${file}`)})`, { weight: tebal }).load().then((f) => document.fonts.add(f)),
  ),
).then(() => continueRender(tunggu))
