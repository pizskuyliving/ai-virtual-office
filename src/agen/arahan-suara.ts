import { z } from 'zod'
import { tanyaClaude } from '../claude.ts'
import { narasiDari, type NaskahApaPun } from '../format.ts'

// Arahan suara untuk model ElevenLabs yang mengerti audio tag (v3, v4): sutradara suara menyisipkan tag emosi
// seperti [curious], [excited], [whispers], [sighs] di depan frasa, sesuai isi naskah. Kata narasi tidak boleh berubah,
// jadi jumlah kata, subtitle, dan pembagian shot tetap sama. Tag tidak diucapkan dan dibuang dari waktu kata.

/** Model ElevenLabs yang membaca audio tag. Model lama mengucapkan tag-nya, jadi tag hanya dikirim ke model ini. */
export const pakaiTag = (model: string) => /v3|v4/.test(model)

const SISTEM = `Kamu sutradara suara untuk narator YouTube Shorts berbahasa Inggris (channel fakta "Brain Bites Facts").
Narasi yang dibaca datar membuat penonton menggeser video. Tugasmu: sisipkan audio tag ElevenLabs dalam kurung siku supaya pembacaan terdengar seperti orang sungguhan yang sedang bercerita ke teman, mengikuti emosi tiap kalimat.

ATURAN:
- Salin teks PERSIS: setiap kata dan urutannya sama. Jangan menambah, menghapus, atau mengganti kata. Tanda baca boleh diubah sedikit (koma, titik, "...", "?" atau "!") untuk jeda dan nada, tapi jangan menaruh tanda baca berdiri sendiri di antara spasi.
- Tag ditulis di depan frasa yang diarahkan, contoh: "[curious] Ever wondered why" atau "[whispers] nobody noticed.". Tag bahasa Inggris, huruf kecil, 1-3 kata.
- Pilih dari arah yang sesuai isi: [curious], [excited], [amazed], [intrigued], [mischievously], [dramatic], [serious], [whispers], [softly], [sarcastic], [laughs], [chuckles], [sighs], [gasps], [impressed], [warmly], [confident], [suspenseful], [short pause].
- Kalimat pembuka (hook) harus langsung bertenaga dan penasaran. Fakta mengejutkan: [amazed] atau [gasps]. Bagian sedih atau gelap: [softly] atau [serious]. Twist atau jawaban: [dramatic] lalu [excited].
- PENUTUP jangan melemah atau datar: 1-2 kalimat terakhir tetap bertenaga, seperti orang yang baru menceritakan hal keren dan menantang temannya berpikir, mis. [excited], [mischievously], [confident], atau [amazed]. Nada naik di akhir, bukan menurun lesu.
- Variasikan: kira-kira satu tag tiap 1-2 kalimat, jangan tag yang sama berturut-turut, jangan menumpuk lebih dari 1 tag di satu tempat. Tag tawa hanya kalau isinya memang lucu.`

const Hasil = z.object({ teks: z.string().describe('Teks narasi yang sama persis dengan audio tag di dalamnya') })

const inti = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/**
 * Pecah teks bertag menjadi potongan per kata: tag menempel pada kata sesudahnya. Null kalau kata-katanya
 * tidak sama dengan narasi asli (Claude mengubah kata), supaya pemanggil kembali ke teks polos.
 */
export function potongBertag(bertag: string, asli: string[]): string[] | null {
  const hasil: string[] = []
  let tag = ''
  // Tag bisa berisi spasi ("[short pause]"), jadi dipisah dulu sebelum memecah per spasi.
  for (const bagian of bertag.split(/(\[[^\]]{1,40}\])/)) {
    if (/^\[[^\]]+\]$/.test(bagian)) {
      tag += `${bagian} `
      continue
    }
    for (const w of bagian.split(/\s+/).filter(Boolean)) {
      if (!inti(w)) {
        // Tanda baca berdiri sendiri: tempelkan ke kata sebelumnya, jangan jadi kata baru.
        if (hasil.length && !tag) hasil[hasil.length - 1] += w
        continue
      }
      hasil.push(tag + w)
      tag = ''
    }
  }
  if (hasil.length !== asli.length) return null
  for (let i = 0; i < asli.length; i++) if (inti(hasil[i].replace(/\[[^\]]*\]\s*/g, '')) !== inti(asli[i])) return null
  return hasil
}

/** Potongan per kata berisi arahan suara (satu potongan per kata narasi), atau null kalau gagal. */
export async function arahkanSuara(naskah: NaskahApaPun): Promise<string[] | null> {
  const bagian = narasiDari(naskah).map((n) => n.trim())
  const asli = bagian.join(' ').split(/\s+/).filter(Boolean)
  // Kata asli yang hanya tanda baca tidak bisa dicocokkan dengan aman: lewati arahan.
  if (asli.some((w) => !inti(w))) return null
  const judul = (naskah as { judul?: string }).judul ?? ''
  const pesan = `Judul video: ${judul}\n\nNarasi per bagian (untuk memahami alur emosinya):\n${bagian.map((b, i) => `${i + 1}. ${b}`).join('\n')}\n\nTulis ulang seluruh narasi ini sebagai SATU teks bersambung dengan audio tag:\n${bagian.join(' ')}`
  const r = await tanyaClaude({ sistem: SISTEM, pesan, skema: Hasil, effort: 'low', ringan: true })
  return potongBertag(r.teks, asli)
}
