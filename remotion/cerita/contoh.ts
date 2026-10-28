import type { NaskahCerita } from './tipe'

// Contoh naskah untuk pratinjau di Remotion Studio (bukan untuk diunggah).
// Fakta: NASA Science "Black Holes" (cahaya tidak bisa lolos, spaghettification pada lubang hitam kecil,
// pengamat luar melihat benda melambat dan memerah di tepi horizon peristiwa).

const angkasa = { set: 'angkasa', varian: 'lubang_hitam', waktu: 'malam', cuaca: 'cerah', peristiwa: 'tidak', benda: '', ruang: 0, visual: '', angka: null } as const

export const contohCerita: NaskahCerita = {
  judul: 'What happens if you fall into a black hole?',
  hook_layar: "YOU'RE FALLING INTO A BLACK HOLE",
  era: 'modern',
  musik: 'tegang',
  panjang: 'pendek',
  tema: 'angkasa',
  properti: ['🚀', '🔭', '🕳️', '⭐'],
  ruang: [],
  kostum_kamu: { pakaian: 'seragam', warna: 'putih' },
  tokoh: [{ id: 'a', peran: 'friend', kostum: { pakaian: 'seragam', warna: 'biru', rambut: 'panjang', kulit: 'sedang', uban: false, jenggot: false } }],
  shot: [
    { ...angkasa, peran: 'hook', narasi: "You're falling into a black hole.", kamera: 'lebar', fokus: 'kamu', tokoh: [{ id: 'kamu', posisi: 'tengah', menghadap: 'kamera', gerak: 'takut', ekspresi: 'kaget', bicara: false }], hud: { label: 'MISSION LOG', jam: 'T-00:42', tempat: 'DEEP SPACE' }, fakta: null, bahaya: 3 },
    { ...angkasa, peran: 'cerita', narasi: 'Nothing escapes it. Not even light.', kamera: 'langit', fokus: 'peristiwa', tokoh: [], hud: null, fakta: { teks: 'Not even light escapes a black hole', sumber: 'NASA Science' }, bahaya: 3 },
    { ...angkasa, peran: 'cerita', narasi: 'Your friend on the ship sees you slow down and freeze.', kamera: 'sedang', fokus: 'a', tokoh: [{ id: 'a', posisi: 'kiri', menghadap: 'kanan', gerak: 'tunjuk', ekspresi: 'kaget', bicara: false }, { id: 'kamu', posisi: 'kanan', menghadap: 'membelakangi', gerak: 'diam', ekspresi: 'netral', bicara: false }], hud: null, fakta: { teks: 'Outsiders see you slow and redden', sumber: 'NASA Science' }, bahaya: 3 },
    { ...angkasa, peran: 'cerita', narasi: 'But for you, time feels normal.', kamera: 'dekat', fokus: 'kamu', tokoh: [{ id: 'kamu', posisi: 'tengah', menghadap: 'kamera', gerak: 'lihatAtas', ekspresi: 'cemas', bicara: false }], hud: null, fakta: null, bahaya: 4, benda: '⏱️' },
    { ...angkasa, peran: 'keputusan', narasi: 'Quick: small black hole, or giant one?', kamera: 'sedang', fokus: 'kamu', tokoh: [{ id: 'kamu', posisi: 'tengah', menghadap: 'kamera', gerak: 'berpikir', ekspresi: 'cemas', bicara: false }], hud: null, fakta: null, bahaya: 4 },
    { ...angkasa, peran: 'jawaban', narasi: 'Giant. A small one stretches you like spaghetti first.', kamera: 'sedang', fokus: 'kamu', tokoh: [{ id: 'kamu', posisi: 'tengah', menghadap: 'kamera', gerak: 'takut', ekspresi: 'kaget', bicara: false }], hud: null, fakta: { teks: 'Small black holes cause spaghettification', sumber: 'NASA Science' }, bahaya: 5, benda: '🍝' },
    { ...angkasa, peran: 'cerita', narasi: 'A giant one lets you cross the edge without feeling it.', kamera: 'lebar', fokus: 'kamu', tokoh: [{ id: 'kamu', posisi: 'tengah', menghadap: 'kamera', gerak: 'diam', ekspresi: 'santai', bicara: false }], hud: null, fakta: null, bahaya: 2 },
    { ...angkasa, peran: 'twist', narasi: "And your friend? They'd see you frozen there forever.", kamera: 'dekat', fokus: 'a', tokoh: [{ id: 'a', posisi: 'tengah', menghadap: 'kamera', gerak: 'diam', ekspresi: 'sedih', bicara: false }], hud: null, fakta: null, bahaya: 2 },
  ],
  keputusan: { tanya: 'Which black hole?', a: 'A small one', b: 'A giant one', benar: 'b' },
  pertanyaan: 'Which black hole would you pick?',
}
