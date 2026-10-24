import type { Ekspresi, Gerak, Kostum } from './Boneka'

// Data satu episode format cerita pilihan. Nanti ditulis agen naskah; untuk pilot ditulis tangan.

export type TokohShot = {
  id: string
  X: number
  Z: number
  hadap: 1 | -1
  gerak: Gerak
  ekspresi: Ekspresi
  belakang?: boolean
  /** Kata ke berapa (dalam narasi shot) tokoh mulai bicara dan selesai, untuk gerak mulut. */
  bicara?: [number, number]
}

export type Shot = {
  set: 'rumah' | 'jalan'
  narasi: string
  /** Kamera: zoom s dan titik fokus layar, dari awal ke akhir shot. */
  kamera: { dari: [number, number, number]; ke: [number, number, number] }
  tokoh: TokohShot[]
  gempa?: number
  batu?: number
  letusan?: [number, number]
  pinus?: boolean
  /** Penanda waktu dan tempat di pojok kiri atas. */
  hud?: { hari: string; jam: string; tempat: string }
  kabar?: { judul: string; isi: string }
  /** Kata yang disorot kuning (selain kata yang sedang diucapkan). */
  sfx?: 'dentum' | 'boom' | 'whoosh'
}

export type Episode = {
  seri: string
  nomor: number
  kostum: Record<string, Kostum>
  shot: Shot[]
  pilihan: { tanya: string; a: string; b: string }
  sumber: string[]
}

export const POMPEII_1: Episode = {
  seri: 'SURVIVE POMPEII',
  nomor: 1,
  kostum: {
    kamu: { kulit: '#EFD3B5', tunik: '#6F7B3C', sabuk: '#5A3A22', rambut: '#2B2522', gaya: 'pendek' },
    tetangga: { kulit: '#E6C4A0', tunik: '#B04A2E', sabuk: '#3E2A1C', rambut: '#CFC8BC', gaya: 'botak', jenggot: '#DCD5C9' },
  },
  shot: [
    {
      set: 'rumah',
      narasi: 'You live in Pompeii, and for days, the ground has been shaking.',
      kamera: { dari: [1.18, 500, 1060], ke: [1.34, 460, 1090] },
      tokoh: [{ id: 'kamu', X: -0.55, Z: 2.8, hadap: 1, gerak: 'diam', ekspresi: 'cemas' }],
      gempa: 0.7,
      hud: { hari: 'DAY 1', jam: '12:58', tempat: 'POMPEII, 79 AD' },
      sfx: 'dentum',
    },
    {
      set: 'rumah',
      narasi: 'Nobody panics. Here, small earthquakes happen all the time.',
      kamera: { dari: [1.9, 680, 960], ke: [2.02, 690, 950] },
      tokoh: [
        { id: 'kamu', X: -0.7, Z: 3.4, hadap: 1, gerak: 'diam', ekspresi: 'cemas' },
        { id: 'tetangga', X: 0.75, Z: 3.6, hadap: -1, gerak: 'angkatBahu', ekspresi: 'santai' },
      ],
      kabar: { judul: 'TOWN TALK', isi: '“Just another tremor.”' },
    },
    {
      set: 'jalan',
      narasi: 'Then, around one in the afternoon, a huge cloud rises from the mountain.',
      kamera: { dari: [1.06, 540, 1000], ke: [1.16, 540, 860] },
      tokoh: [
        { id: 'kamu', X: 0.5, Z: 3.9, hadap: 1, gerak: 'lihatAtas', ekspresi: 'kaget', belakang: true },
        { id: 'tetangga', X: -0.8, Z: 4.4, hadap: -1, gerak: 'diam', ekspresi: 'netral', belakang: true },
      ],
      letusan: [0.05, 0.7],
      hud: { hari: 'DAY 1', jam: '13:04', tempat: 'MAIN STREET' },
      sfx: 'boom',
    },
    {
      set: 'jalan',
      narasi: 'It looks like a giant pine tree.',
      kamera: { dari: [1.25, 640, 640], ke: [1.36, 650, 620] },
      tokoh: [],
      letusan: [0.72, 0.8],
      pinus: true,
    },
    {
      set: 'jalan',
      narasi: "Most people don't even know the mountain is a volcano.",
      kamera: { dari: [1.42, 540, 1000], ke: [1.52, 540, 990] },
      tokoh: [
        { id: 'kamu', X: 0.55, Z: 3.3, hadap: -1, gerak: 'diam', ekspresi: 'cemas' },
        { id: 'tetangga', X: -0.7, Z: 3.5, hadap: 1, gerak: 'angkatBahu', ekspresi: 'santai' },
      ],
      letusan: [0.82, 0.86],
    },
    {
      set: 'jalan',
      narasi: 'Now, light stones start falling from the sky.',
      kamera: { dari: [1.18, 540, 1000], ke: [1.3, 540, 1040] },
      tokoh: [
        { id: 'kamu', X: 0.55, Z: 3.3, hadap: -1, gerak: 'takut', ekspresi: 'kaget' },
        { id: 'tetangga', X: -0.7, Z: 3.5, hadap: 1, gerak: 'lihatAtas', ekspresi: 'kaget' },
      ],
      letusan: [0.88, 0.95],
      batu: 1,
      gempa: 0.4,
      sfx: 'dentum',
    },
    {
      set: 'jalan',
      narasi: 'Your neighbor says: stay inside, the roof will protect us.',
      kamera: { dari: [1.7, 250, 1000], ke: [1.82, 260, 990] },
      tokoh: [
        { id: 'tetangga', X: -2.0, Z: 5, hadap: -1, gerak: 'tunjuk', ekspresi: 'tegas', bicara: [3, 10] },
        { id: 'kamu', X: -0.9, Z: 3.6, hadap: -1, gerak: 'diam', ekspresi: 'cemas', belakang: true },
      ],
      letusan: [0.95, 1],
      batu: 0.8,
    },
    {
      set: 'jalan',
      narasi: 'Do you stay inside, or run for the sea?',
      kamera: { dari: [1.12, 540, 1060], ke: [1.2, 540, 1080] },
      tokoh: [
        { id: 'kamu', X: 0.3, Z: 3.6, hadap: 1, gerak: 'diam', ekspresi: 'cemas' },
        { id: 'tetangga', X: -1.5, Z: 4.6, hadap: 1, gerak: 'tunjukMasuk', ekspresi: 'tegas' },
      ],
      letusan: [1, 1],
      batu: 0.7,
    },
  ],
  pilihan: { tanya: 'WHAT WOULD YOU DO?', a: 'STAY INSIDE', b: 'RUN FOR THE SEA' },
  sumber: [
    'Pliny the Younger, Letters 6.16 and 6.20 (tremors, pine-shaped cloud at about the seventh hour)',
    'Pompeii Archaeological Park, 2018 charcoal inscription (eruption date likely late October 79 AD)',
  ],
}
