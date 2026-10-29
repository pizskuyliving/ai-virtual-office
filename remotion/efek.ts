// Volume efek suara yang seragam untuk semua format. Narasi diolah ke -18 dBFS (RMS); efek diletakkan
// di bawahnya menurut perannya, dihitung dari kekerasan asli tiap file, supaya pop yang keras dan ketikan
// yang pelan terdengar sama pas: tidak menenggelamkan narasi, tidak hilang.

/** RMS bagian berbunyi tiap file efek bawaan (dB), diukur dari remotion/public/sfx. */
const RMS: Record<string, number> = {
  boom: -14.6, dentum: -19.1, ding: -17.8, dun: -17.2, gemuruh: -15.2, guntur: -21.8, ketik: -19.9, kilau: -15.2, klik: -14.9,
  langkah: -25.4, naik: -18.1, pop: -9.8, swipe: -14.4, tik: -15.3, tutup: -19.3, whoosh: -15.4,
  'tr-alam': -13.8, 'tr-angkasa': -19.9, 'tr-bencana': -10.1, 'tr-laut': -13.5, 'tr-sains': -13.9, 'tr-sejarah': -18.0, 'tr-tubuh': -21.0,
}

/** Sasaran kekerasan (dBFS RMS) per peran: dampak 6 dB di bawah narasi, transisi 8 dB, aksen kecil 10 dB. */
const SASARAN = { dampak: -24, transisi: -26, aksen: -28 } as const
const DAMPAK = ['boom', 'dentum', 'dun', 'gemuruh', 'guntur']
const AKSEN = ['pop', 'klik', 'ketik', 'tik', 'ding', 'langkah', 'swipe']

/**
 * Volume (0-1) untuk efek `nama`. File dari pustaka (Freesound/ElevenLabs) sudah dinormalkan ke -18 dBFS.
 * `kali` untuk efek yang sengaja lebih pelan dari perannya (mis. kaki melangkah berulang).
 */
export function volumeEfek(nama: string, dariPustaka = false, kali = 1) {
  const peran = DAMPAK.includes(nama) ? 'dampak' : AKSEN.includes(nama) ? 'aksen' : 'transisi'
  const rms = dariPustaka ? -18 : (RMS[nama] ?? -16)
  return Math.min(1, 10 ** ((SASARAN[peran] - rms) / 20) * kali)
}

/**
 * Musik latar, relatif terhadap file musik (~-17 dBFS RMS): saat narasi bicara sekitar 22 dB di bawah narasi,
 * di jeda antarkalimat sekitar 16 dB di bawah. Keputusan Bos (29 Okt 2026): backsound kecil saja.
 */
export const MUSIK = { bicara: 0.07, jeda: 0.13, penutup: 0.1 }
