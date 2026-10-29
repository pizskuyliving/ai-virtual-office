import { db, simpan, catat, setAgen, type Video } from './db.ts'
import { agenRiset } from './agen/riset.ts'
import { agenNaskah } from './agen/naskah.ts'
import { agenSuara } from './agen/suara.ts'
import { agenAnimasi } from './agen/animasi.ts'
import { agenQC } from './agen/qc.ts'
import { agenPaket } from './agen/paket.ts'
import { agenPublisher, agenCekYoutube } from './agen/publisher.ts'
import { agenIlustrator } from './agen/ilustrator.ts'
import { agenSosmed } from './agen/sosmed.ts'
import { agenAnalis } from './agen/analis.ts'
import { ambilAnalitik } from './agen/retensi.ts'
import { tahapBerikut, rekrutan, lepasVideo, kerjakan, usulTopikHarian, UBAH } from './tim.ts'

export const URUTAN = ['riset', 'naskah', 'suara', 'ilustrasi', 'animasi', 'qc', 'paket', 'bos', 'youtube', 'cekyt', 'sosmed'] as const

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
  cekyt: { nama: 'Yoga', kerja: agenCekYoutube },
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
      // Rekrutan aktif bisa menyisip sebelum tahap tujuan (mis. Editor Hook sebelum Suara).
      if (hasil.tahap) hasil.tahap = tahapBerikut(tahap, hasil.tahap)
      // Agen boleh menghentikan video (status 'gagal'), mis. fakta tetap tidak valid setelah ditulis ulang.
      simpan(v.id, { ...hasil, status: hasil.status ?? 'antri', percobaan: 0 })
      catat(v.id, p.nama, hasil.status === 'gagal' ? `dihentikan di ${tahap}` : `selesai ${tahap} → ${hasil.tahap}`)
    } catch (e) {
      const coba = v.percobaan + 1
      const pesan = e instanceof Error ? e.message : String(e)
      simpan(v.id, { percobaan: coba, status: coba >= MAKS_PERCOBAAN ? 'gagal' : 'antri', catatan: `${tahap}: ${pesan}`.slice(0, 1000) })
      catat(v.id, p.nama, `gagal ${tahap} (percobaan ${coba}): ${pesan}`)
      await jeda(15000)
    } finally {
      // Satu nama bisa memegang dua tahap (Sekar: naskah + paket, Yoga: youtube + cekyt): istirahat hanya kalau tahap lainnya juga diam.
      const milik = Object.keys(PEKERJA).filter((t) => PEKERJA[t].nama === p.nama)
      const lain = db.prepare(`SELECT id FROM video WHERE status = 'jalan' AND tahap IN (${milik.map(() => '?').join(', ')}) LIMIT 1`).get(...milik) as { id: number } | undefined
      setAgen(p.nama, tahap, lain ? 'bekerja' : 'istirahat', lain?.id ?? null)
    }
  }
}

/** Loop rekrutan: berjalan selama rekrutan itu aktif. Gagal 3 kali = rekrutan dilewati, video tetap jalan. */
const loopRekrutan = new Set<string>()
async function jalankanRekrutan(id: string) {
  loopRekrutan.add(id)
  setAgen(id, 'rekrutan', 'istirahat', null)
  for (;;) {
    const r = rekrutan('aktif').find((x) => x.id === id)
    if (!r) break
    const v = db.prepare("SELECT * FROM video WHERE tahap = ? AND status = 'antri' ORDER BY id LIMIT 1").get(id) as Video | undefined
    if (!v) {
      await jeda(5000)
      continue
    }
    const target = (r.ubah && UBAH[r.ubah].sebelum) || 'bos'
    setAgen(id, 'rekrutan', 'bekerja', v.id)
    simpan(v.id, { status: 'jalan' })
    catat(v.id, id, `mulai ${id}`)
    try {
      const h = await kerjakan(r, v)
      const ke = tahapBerikut(id, target)
      simpan(v.id, { ...h.ubahan, tahap: ke, status: 'antri', percobaan: 0 })
      catat(v.id, id, `selesai ${id} → ${ke}`)
      if (h.alasan) catat(v.id, id, h.alasan)
    } catch (e) {
      const coba = v.percobaan + 1
      const pesan = e instanceof Error ? e.message : String(e)
      const ke = coba >= MAKS_PERCOBAAN ? tahapBerikut(id, target) : id
      simpan(v.id, { percobaan: coba >= MAKS_PERCOBAAN ? 0 : coba, status: 'antri', tahap: ke })
      catat(v.id, id, `gagal ${id} (percobaan ${coba}): ${pesan}${ke !== id ? ' (dilewati)' : ''}`)
      await jeda(15000)
    } finally {
      setAgen(id, 'rekrutan', 'istirahat', null)
    }
  }
  loopRekrutan.delete(id)
  lepasVideo()
}

function cekRekrutan() {
  for (const r of rekrutan('aktif')) if (r.ubah !== 'topik' && !loopRekrutan.has(r.id)) jalankanRekrutan(r.id)
  lepasVideo()
}

export function mulaiOrchestrator() {
  // Kalau server mati di tengah pekerjaan, video yang tertinggal 'jalan' diantrikan ulang.
  db.prepare("UPDATE video SET status = 'antri' WHERE status = 'jalan'").run()
  for (const tahap of Object.keys(PEKERJA)) jalankanPekerja(tahap)
  agenAnalis()
  // Tiap 20 menit: murah (1 unit kuota per 50 video dari 10.000 sehari), angka di dashboard tetap segar.
  setInterval(agenAnalis, 20 * 60 * 1000)
  // Retensi penonton dari YouTube Analytics (dibatasi sendiri ke tiap 6 jam).
  setTimeout(ambilAnalitik, 90 * 1000)
  setInterval(ambilAnalitik, 30 * 60 * 1000)
  cekRekrutan()
  setInterval(cekRekrutan, 30 * 1000)
  setTimeout(usulTopikHarian, 60 * 1000)
  setInterval(usulTopikHarian, 60 * 60 * 1000)
  catat(null, 'sistem', `orchestrator jalan (mode Claude: ${process.env.CLAUDE_MODE || 'cli'})`)
}
