import { db, simpan, catat, setAgen, type Video } from './db.ts'
import { agenRiset } from './agen/riset.ts'
import { agenNaskah } from './agen/naskah.ts'
import { agenSuara } from './agen/suara.ts'
import { agenAnimasi } from './agen/animasi.ts'
import { agenQC } from './agen/qc.ts'
import { agenPaket } from './agen/paket.ts'
import { agenPublisher } from './agen/publisher.ts'
import { agenIlustrator } from './agen/ilustrator.ts'
import { agenSosmed } from './agen/sosmed.ts'
import { agenAnalis } from './agen/analis.ts'

export const URUTAN = ['riset', 'naskah', 'suara', 'ilustrasi', 'animasi', 'qc', 'paket', 'bos', 'youtube', 'sosmed'] as const

type Hasil = Partial<Video>
// Tahap 'bos' sengaja tidak punya pekerja: video menunggu tombol Setujui/Tolak di dashboard.
const PEKERJA: Record<string, { nama: string; kerja: (v: Video) => Promise<Hasil> }> = {
  riset: { nama: 'Raka', kerja: agenRiset },
  naskah: { nama: 'Sekar', kerja: agenNaskah },
  suara: { nama: 'Bayu', kerja: agenSuara },
  ilustrasi: { nama: 'Laras', kerja: agenIlustrator },
  animasi: { nama: 'Dewi', kerja: agenAnimasi },
  qc: { nama: 'Tari', kerja: agenQC },
  paket: { nama: 'Sekar', kerja: agenPaket },
  youtube: { nama: 'Yoga', kerja: agenPublisher },
  sosmed: { nama: 'Nadia', kerja: agenSosmed },
}

const MAKS_PERCOBAAN = 3
const jeda = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Satu loop per tahap, jadi video berbeda bisa dikerjakan di tahap berbeda bersamaan. */
async function jalankanPekerja(tahap: string) {
  const p = PEKERJA[tahap]
  setAgen(p.nama, tahap, 'istirahat', null)
  for (;;) {
    const v = db.prepare("SELECT * FROM video WHERE tahap = ? AND status = 'antri' ORDER BY id LIMIT 1").get(tahap) as Video | undefined
    if (!v) {
      await jeda(5000)
      continue
    }
    setAgen(p.nama, tahap, 'bekerja', v.id)
    simpan(v.id, { status: 'jalan' })
    catat(v.id, p.nama, `mulai ${tahap}`)
    try {
      const hasil = await p.kerja(v)
      simpan(v.id, { ...hasil, status: 'antri', percobaan: 0 })
      catat(v.id, p.nama, `selesai ${tahap} → ${hasil.tahap}`)
    } catch (e) {
      const coba = v.percobaan + 1
      const pesan = e instanceof Error ? e.message : String(e)
      simpan(v.id, { percobaan: coba, status: coba >= MAKS_PERCOBAAN ? 'gagal' : 'antri', catatan: `${tahap}: ${pesan}`.slice(0, 1000) })
      catat(v.id, p.nama, `gagal ${tahap} (percobaan ${coba}): ${pesan}`)
      await jeda(15000)
    } finally {
      setAgen(p.nama, tahap, 'istirahat', null)
    }
  }
}

export function mulaiOrchestrator() {
  // Kalau server mati di tengah pekerjaan, video yang tertinggal 'jalan' diantrikan ulang.
  db.prepare("UPDATE video SET status = 'antri' WHERE status = 'jalan'").run()
  for (const tahap of Object.keys(PEKERJA)) jalankanPekerja(tahap)
  agenAnalis()
  setInterval(agenAnalis, 3 * 60 * 60 * 1000)
  catat(null, 'sistem', `orchestrator jalan (mode Claude: ${process.env.CLAUDE_MODE || 'cli'})`)
}
