import { PENUTUP_DETIK, type Kata, type Naskah, type PropsShort } from './tipe'

// Data contoh untuk Remotion Studio (npm run studio), supaya bisa melihat
// tampilan tanpa menjalankan pipeline.
const naskah: Naskah = {
  judul: 'The Post-it Note Started as a Failed Glue Nobody Wanted',
  label: 'POST-IT ORIGIN',
  musik: 'ceria',
  pertanyaan: 'Would you have kept the useless glue?',
  meter: { label: 'YEAR', satuan: '', nilai: [1968, 1968, 1973, 1974, 1974, 1980], status: ['INVENTED', 'USELESS', 'SHELVED', 'LOST', 'SOLVED', 'SOLD!'] },
  adegan: [
    { narasi: 'In 1968, a scientist tried to make the strongest glue ever. He failed completely.', teks_layar: 'The glue failed', penanda: ["TOO WEAK!"], layar: ['a scientist tried to make', 'the STRONGEST GLUE', '*FAILED*'], peraga: 'stempel', peraga_isi: 'FAILED', latar: 'lab', pose: 'kaget', suasana: 'kejutan', properti: '🧪', tahun: '1968', foto: 'Spencer Silver 3M laboratory', foto_jenis: 'umum', ikon: ["🧪","💥"], ilustrasi: '' },
    { narasi: 'His name was Spencer Silver, and his glue barely stuck to anything.', teks_layar: 'Barely sticky', penanda: ["LAB NOTEBOOK"], layar: ['Spencer Silver', 'his glue', '*BARELY* STUCK'], peraga: 'form', peraga_isi: 'Lab notebook', latar: 'lab', pose: 'berpikir', suasana: 'misteri', properti: '🤔', tahun: '', foto: 'Post-it adhesive', foto_jenis: 'umum', ikon: ["🤔"], ilustrasi: '' },
    { narasi: 'For five years, nobody at his company knew what to do with it.', teks_layar: 'Five years of nothing', penanda: ["3M SHELF"], layar: ['for', '*5 YEARS*', 'nobody knew what to do'], peraga: 'folder', peraga_isi: 'Useless ideas', latar: 'kantor', pose: 'berdiri', suasana: 'tenang', properti: '🗂️', tahun: '1973', foto: '3M company', foto_jenis: 'umum', ikon: ["📁","⏳"], ilustrasi: '' },
    { narasi: 'Then a coworker kept losing the bookmarks in his church hymn book.', teks_layar: 'Lost bookmarks', penanda: ["HYMN BOOK","PAGE 214"], layar: ['then a coworker kept', 'LOSING HIS', '*BOOKMARKS*'], peraga: 'browser', peraga_isi: 'hymnbook / page 214', latar: 'kota', pose: 'menunjuk', suasana: 'kejutan', properti: '📖', tahun: '1974', foto: 'hymnal book', foto_jenis: 'umum', ikon: ["🎵","📖"], ilustrasi: '' },
    { narasi: 'He used the weak glue to make a bookmark that stuck, but peeled off clean.', teks_layar: 'Sticks and peels', penanda: ["BOOKMARK"], layar: ['the weak glue', '*STICKS*', 'and PEELS OFF CLEAN'], peraga: 'checklist', peraga_isi: 'sticks|peels off|no mess', latar: 'dapur', pose: 'senang', suasana: 'lucu', properti: '📝', tahun: '', foto: 'Post-it bookmark', foto_jenis: 'umum', ikon: ["📌","✨"], ilustrasi: '' },
    { narasi: 'That failure became the Post-it Note, now sold in more than 150 countries.', teks_layar: 'Sold everywhere', penanda: ["150 COUNTRIES"], layar: ['that failure became', 'the *POST-IT NOTE*'], peraga: 'angka', peraga_isi: '150 countries', latar: 'kota', pose: 'senang', suasana: 'senang', properti: '🌍', tahun: '1980', foto: 'Post-it notes', foto_jenis: 'umum', ikon: ["🌍","🟨"], ilustrasi: '' },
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

export const contoh: PropsShort = { naskah, audio: null, kata, durasi: kata.at(-1)!.selesai + 1.2 + PENUTUP_DETIK }
