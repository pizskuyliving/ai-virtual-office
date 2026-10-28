// Bahasa konten video (bukan bahasa dashboard). en = penonton AS/global, id = penonton Indonesia.
export const BAHASA = (process.env.BAHASA || 'en') === 'id' ? 'id' : 'en'

/** Kalimat yang ditempel di prompt setiap agen supaya semua isi video memakai bahasa yang sama. */
export const aturanBahasa = () =>
  BAHASA === 'en'
    ? 'BAHASA KONTEN: tulis semua narasi, teks layar, judul, deskripsi, dan tag dalam American English yang natural dan santai, untuk penonton AS dan global. Jangan pakai kata atau rujukan yang hanya dimengerti orang Indonesia. Tahun dan angka pakai format internasional.'
    : 'BAHASA KONTEN: tulis semua narasi, teks layar, judul, deskripsi, dan tag dalam bahasa Indonesia yang santai dan jelas.'

/** Narasi dibaca ElevenLabs: intonasinya mengikuti tanda baca dan susunan kalimat, jadi naskah ditulis untuk diucapkan. */
export const aturanNarasi = () =>
  'NARASI UNTUK DIUCAPKAN (supaya suara narator hidup, tidak datar): tulis seperti orang bercerita langsung ke teman, bukan membacakan artikel. Variasikan panjang kalimat: kalimat sangat pendek untuk hentakan ("He failed."), kalimat lebih panjang untuk membangun rasa penasaran. Tanda baca adalah arahan suara: koma untuk jeda napas, tanda tanya untuk nada bertanya yang naik, titik-titik yang menempel di kata (mis. "and then...") untuk jeda tegang sebelum twist, tanda seru paling banyak sekali untuk momen paling mengejutkan. Jangan menulis kata HURUF KAPITAL, tanda pisah, simbol, atau singkatan di narasi (tulis "percent", bukan "%"), karena dibaca aneh oleh pengisi suara.'

// Tema channel. "Taukah Kamu": fakta nyata yang mengejutkan dari sains, sejarah, penemuan, alam, tubuh manusia, dan benda sehari-hari.
export const CHANNEL_NAMA = process.env.CHANNEL_NAMA || 'Brain Bites Facts'
// Nama yang diucapkan di narasi (lebih pendek, enak didengar).
/** Handle channel, tampil di kartu penutup video. */
export const CHANNEL_HANDLE = process.env.CHANNEL_HANDLE || '@brainbites60s'
export const CHANNEL_SEBUTAN = process.env.CHANNEL_SEBUTAN || 'Brain Bites'
export const CHANNEL_TEMA =
  process.env.CHANNEL_TEMA ||
  'Taukah Kamu / Did You Know: true, surprising facts and real stories from science, history, inventions, nature, space, the human body, and everyday things, for a global audience'

/** Kalimat tema yang ditempel di prompt riset, naskah, dan paket. */
export const aturanTema = () =>
  `TEMA CHANNEL "${CHANNEL_NAMA}": ${CHANNEL_TEMA}. Setiap video membuat penonton berpikir "wah, aku baru tahu" dari fakta yang benar. Jangan membuka setiap video dengan kalimat yang sama (misalnya selalu "Did you know"); variasikan hook-nya. Kalau narasi menyebut nama channel, ucapkan "${CHANNEL_SEBUTAN}" (bukan "${CHANNEL_NAMA}").`
