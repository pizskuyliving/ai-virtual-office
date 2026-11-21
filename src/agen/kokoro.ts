import { writeFileSync } from 'node:fs'
import type { Kata } from '../../remotion/tipe.ts'

// Kokoro (TTS open-weight, lisensi Apache) yang berjalan sendiri di VPS sebagai container Docker "kokoro"
// (Kokoro-FastAPI versi CPU, hanya listen di 127.0.0.1). Gratis dan tanpa kuota, dipakai sejak kredit
// ElevenLabs habis (21 Nov 2026). Uji nyata di VPS: sekitar 45 kata dibuat dalam 9 detik.
// Uji cepat di server: sudo -u studio npx tsx src/agen/kokoro.ts "kalimat uji"

export const urlKokoro = () => process.env.KOKORO_URL || 'http://127.0.0.1:8880'
/** Narator utama. Dipilih pemilik dari uji dengar: am_fenrir. */
export const naratorKokoro = () => process.env.SUARA_KOKORO_NARATOR || 'am_fenrir'

type Bacaan = { mp3: Buffer; token: Kata[] }

/**
 * Satu permintaan ke /dev/captioned_speech: audio mp3 + waktu per token (detik).
 * Token Kokoro mirip kata, tapi tanda baca keluar sebagai token sendiri; cocokkan ke naskah dengan cocokkanKata.
 */
export async function bacakanKokoro(suara: string, teks: string): Promise<Bacaan> {
  let r: Response
  try {
    r = await fetch(`${urlKokoro()}/dev/captioned_speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'kokoro',
        input: teks,
        voice: suara,
        response_format: 'mp3',
        speed: Number(process.env.KOKORO_KECEPATAN || 1),
        stream: false,
        return_timestamps: true,
      }),
      // CPU 2 core: narasi 90 detik butuh sekitar 1 menit. Beri ruang longgar.
      signal: AbortSignal.timeout(300_000),
    })
  } catch (e) {
    throw new Error(`Kokoro tidak bisa dihubungi di ${urlKokoro()} (cek: sudo docker ps; sudo docker logs kokoro): ${e instanceof Error ? e.message : e}`)
  }
  if (!r.ok) throw new Error(`Kokoro ${r.status}: ${(await r.text()).slice(0, 300)}`)
  if ((r.headers.get('content-type') || '').startsWith('audio/')) throw new Error('Kokoro mengirim audio tanpa timestamp kata, subtitle tidak bisa disinkronkan')
  return bacaRespons(await r.text())
}

/** Respons bisa satu JSON atau beberapa baris JSON (mode stream). Potongan audio disambung, token digabung. */
export function bacaRespons(isi: string): Bacaan {
  let bagian: Record<string, unknown>[]
  try {
    bagian = [JSON.parse(isi)]
  } catch {
    bagian = isi
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean)
      .map((b) => JSON.parse(b))
  }
  const audio: Buffer[] = []
  const token: Kata[] = []
  for (const b of bagian) {
    const isiAudio = b.audio
    const a = typeof isiAudio === 'string' ? isiAudio : Object.values(b).find((x): x is string => typeof x === 'string' && x.length > 500)
    if (a) audio.push(Buffer.from(a, 'base64'))
    const daftar = (b.timestamps ?? b.words) as unknown
    if (!Array.isArray(daftar)) continue
    for (const w of daftar as Record<string, unknown>[]) {
      const kata = String(w.word ?? w.text ?? '').trim()
      const mulai = Number(w.start_time ?? w.start)
      const selesai = Number(w.end_time ?? w.end)
      if (kata && Number.isFinite(mulai) && Number.isFinite(selesai)) token.push({ kata, mulai: Math.max(0, mulai), selesai: Math.max(0, selesai) })
    }
  }
  if (!audio.length) throw new Error('Kokoro tidak mengirim audio')
  if (!token.length) throw new Error('Kokoro tidak mengirim timestamp kata, subtitle tidak bisa disinkronkan')
  return { mp3: Buffer.concat(audio), token }
}

const huruf = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '')

/**
 * Cocokkan token Kokoro ke kata naskah (jumlah hasil = jumlah kata naskah, wajib untuk subtitle dan pembagian shot).
 * Token tanda baca dibuang, token yang menyusun satu kata naskah digabung ("ice" "-" "cream").
 * Null kalau susunan hurufnya berbeda (mis. angka dibaca sebagai kata).
 */
export function cocokkanKata(token: Kata[], asli: string[]): Kata[] | null {
  const t = token.filter((k) => huruf(k.kata))
  const hasil: Kata[] = []
  let j = 0
  for (const w of asli) {
    const target = huruf(w)
    const sebelum = hasil.at(-1)?.selesai ?? t[0]?.mulai ?? 0
    // Kata tanpa huruf/angka (mis. tanda pisah sendirian) tidak diucapkan: durasi nol.
    if (!target) {
      hasil.push({ kata: w, mulai: sebelum, selesai: sebelum })
      continue
    }
    const awal = j
    let gabung = ''
    while (j < t.length && gabung.length < target.length) gabung += huruf(t[j++].kata)
    if (gabung !== target) return null
    hasil.push({ kata: w, mulai: t[awal].mulai, selesai: t[j - 1].selesai })
  }
  return j === t.length ? hasil : null
}

/** Cadangan kalau cocokkanKata gagal: kata naskah disebar di rentang ucapan menurut panjang hurufnya. */
export function sebarKata(token: Kata[], asli: string[]): Kata[] {
  const mulai = token[0]?.mulai ?? 0
  const selesai = token.at(-1)?.selesai ?? mulai + asli.length * 0.35
  const bobot = asli.map((w) => huruf(w).length + 1)
  const total = bobot.reduce((a, b) => a + b, 0) || 1
  let t = mulai
  return asli.map((w, i) => {
    const d = ((selesai - mulai) * bobot[i]) / total
    const k = { kata: w, mulai: t, selesai: t + d }
    t += d
    return k
  })
}

/** Waktu kata untuk teks naskah: dicocokkan dulu, kalau gagal disebar. `rata` = true kalau memakai cadangan. */
export function kataNaskah(token: Kata[], teks: string): { kata: Kata[]; rata: boolean } {
  const asli = teks.split(/\s+/).filter(Boolean)
  const cocok = cocokkanKata(token, asli)
  return cocok ? { kata: cocok, rata: false } : { kata: sebarKata(token, asli), rata: true }
}

if (process.argv[1]?.endsWith('kokoro.ts')) {
  const teks = process.argv.slice(2).join(' ') || "You're a cat, and you just slipped off a high balcony. Ten floors down. What happens next?"
  bacakanKokoro(naratorKokoro(), teks)
    .then(({ mp3, token }) => {
      writeFileSync('/tmp/kokoro-uji.mp3', mp3)
      const { kata, rata } = kataNaskah(token, teks)
      console.log(`audio: /tmp/kokoro-uji.mp3 (${mp3.length} byte), ${token.length} token, ${kata.length} kata naskah, ${rata ? 'DISEBAR RATA (tidak cocok)' : 'cocok'}`)
      for (const k of kata.slice(0, 8)) console.log(`  ${k.kata}  ${k.mulai.toFixed(2)}-${k.selesai.toFixed(2)}`)
    })
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e)
      process.exit(1)
    })
}
