import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'

// Aturan gaya = pelajaran dari revisi Bos. Tiap catatan "Tolak" ditambahkan ke sini,
// dan agen Naskah membacanya setiap kali menulis, jadi kesalahan yang sama tidak terulang.
export const FILE_GAYA = 'data/aturan-gaya.md'

export function bacaGaya() {
  return existsSync(FILE_GAYA) ? readFileSync(FILE_GAYA, 'utf8').trim() : ''
}

export function tambahGaya(aturan: string, sumber: string) {
  const bersih = aturan.replace(/\s+/g, ' ').trim()
  if (!bersih) return
  mkdirSync('data', { recursive: true })
  if (!existsSync(FILE_GAYA)) appendFileSync(FILE_GAYA, '# Aturan gaya\n\n')
  appendFileSync(FILE_GAYA, `- ${bersih} _(${sumber}, ${new Date().toISOString().slice(0, 10)})_\n`)
}
