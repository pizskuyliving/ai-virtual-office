import { readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Folder sementara yang tertinggal dari proses sebelumnya: bundle Remotion (sekitar 450 MB per restart karena isi
// remotion/public ikut disalin), folder kerja claude -p (studio-*), dan frame QC (qc-*). Proses yang mati di tengah
// kerja (restart saat office-update) tidak sempat menghapusnya; pernah menumpuk 12 GB di /tmp (21 Nov 2026).

const POLA = /^(remotion-webpack-bundle-|studio-(?!tes-)|qc-)/
/** Folder yang baru diubah dilewati: mungkin sedang dipakai proses lain (render uji manual). */
const UMUR_MINIMAL_MS = 30 * 60_000

/**
 * Dipanggil sekali saat server mulai, sebelum orchestrator membuat bundle baru, jadi tidak ada yang sedang dipakai
 * proses ini. Mengembalikan jumlah folder yang dihapus.
 */
export function bersihkanSementara(): number {
  let n = 0
  let daftar: string[]
  try {
    daftar = readdirSync(tmpdir())
  } catch {
    return 0
  }
  for (const nama of daftar) {
    if (!POLA.test(nama)) continue
    const p = join(tmpdir(), nama)
    try {
      if (Date.now() - statSync(p).mtimeMs < UMUR_MINIMAL_MS) continue
      rmSync(p, { recursive: true, force: true })
      n++
    } catch {
      // Milik user lain atau sudah terhapus: lewati.
    }
  }
  return n
}
