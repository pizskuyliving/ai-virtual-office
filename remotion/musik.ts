import { MUSIK } from './efek'
import { PENUTUP_DETIK, type Kata } from './tipe'

// Volume musik latar per frame: turun saat narasi bicara (ducking), naik di jeda, sedikit lebih pelan di kartu penutup,
// lalu memudar di akhir. Dihaluskan supaya tidak terdengar naik-turun mendadak.
export function volumeMusik(kata: Kata[], fps: number, total: number, saatBicara: number, saatJeda: number) {
  const akhirBicara = total - Math.round(PENUTUP_DETIK * fps)
  const target = new Float32Array(total)
  for (let f = 0; f < total; f++) target[f] = f < akhirBicara ? saatJeda : MUSIK.penutup
  for (const k of kata) {
    const a = Math.max(0, Math.floor((k.mulai - 0.12) * fps))
    const b = Math.min(akhirBicara, Math.ceil((k.selesai + 0.25) * fps))
    for (let f = a; f < b; f++) target[f] = saatBicara
  }
  const hasil = new Float32Array(total)
  let v = 0
  for (let f = 0; f < total; f++) {
    // Turun cepat (attack ~3 frame), naik pelan (release ~10 frame).
    v += (target[f] - v) * (target[f] < v ? 0.35 : 0.1)
    const masuk = Math.min(1, f / 15)
    const keluar = Math.min(1, (total - f) / 20)
    hasil[f] = v * masuk * keluar
  }
  return (f: number) => hasil[Math.max(0, Math.min(total - 1, Math.round(f)))]
}
