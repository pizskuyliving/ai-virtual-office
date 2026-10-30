import { db } from './db.ts'
import { nm, rekrutan } from './tim.ts'

// Data untuk halaman "kantor": ringkasan kerjaan dan feed obrolan para agen.
// Semuanya dirangkai dari tabel video dan log yang sudah ada, tanpa AI (tidak memakai kuota Claude).

export const kodeKartu = (id: number) => `VID-${id}`

/** Siapa mengerjakan tahap apa, dan masuk divisi mana di dashboard. */
export const PEMEGANG: Record<string, { agen: string; divisi: string }> = {
  riset: { agen: 'Raka', divisi: 'Riset' },
  naskah: { agen: 'Sekar', divisi: 'Naskah' },
  suara: { agen: 'Bayu', divisi: 'Produksi' },
  ilustrasi: { agen: 'Laras', divisi: 'Produksi' },
  animasi: { agen: 'Dewi', divisi: 'Produksi' },
  qc: { agen: 'Tari', divisi: 'QC' },
  paket: { agen: 'Sekar', divisi: 'Naskah' },
  bos: { agen: 'Bos', divisi: 'Meja Bos' },
  youtube: { agen: 'Yoga', divisi: 'Publikasi' },
  cekyt: { agen: 'Yoga', divisi: 'Publikasi' },
  sosmed: { agen: 'Nadia', divisi: 'Publikasi' },
}

const PEKERJAAN: Record<string, string> = {
  riset: 'riset',
  naskah: 'naskah',
  suara: 'rekaman suara',
  ilustrasi: 'cari foto',
  animasi: 'animasi',
  qc: 'cek kualitas',
  paket: 'judul & deskripsi',
  youtube: 'upload YouTube',
  cekyt: 'cek hak cipta YouTube',
  sosmed: 'jadwal sosmed',
}

/** Pemegang tahap, termasuk rekrutan (tahap rekrutan = ID-nya, mis. rekrut1). */
export function pemegang(tahap: string) {
  if (PEMEGANG[tahap]) return PEMEGANG[tahap]
  const r = rekrutan().find((x) => x.id === tahap)
  return r ? { agen: r.id, divisi: r.ubah === 'naskah' ? 'Naskah' : 'Meja Bos' } : undefined
}
function kerjaan(tahap: string) {
  return PEKERJAAN[tahap] ?? rekrutan().find((x) => x.id === tahap)?.peran.toLowerCase() ?? tahap
}

// Diam = video aktif yang tidak ada kabar selama ini (mis. macet menunggu kuota).
const JAM_DIAM = 24
// Waktu di database UTC; "hari ini" dihitung dalam WIB.
const WIB = "'+7 hours'"

export function ringkasanKantor() {
  const terakhir = db.prepare('SELECT video_id, MAX(waktu) AS waktu FROM log WHERE video_id IS NOT NULL GROUP BY video_id').all() as { video_id: number; waktu: string }[]
  const kabar = new Map(terakhir.map((t) => [t.video_id, t.waktu]))
  const video = db.prepare("SELECT id, topik, tahap, status FROM video WHERE tahap NOT IN ('dibuang', 'tayang')").all() as { id: number; topik: string; tahap: string; status: string }[]
  const batasDiam = Date.now() - JAM_DIAM * 3600_000
  let nunggu = 0
  let jalan = 0
  let diam = 0
  const gagal: { id: number; tahap: string; agen: string }[] = []
  for (const v of video) {
    if (v.status === 'gagal') gagal.push({ id: v.id, tahap: v.tahap, agen: pemegang(v.tahap)?.agen ?? '' })
    if (v.tahap === 'bos' || v.status === 'gagal') nunggu++
    else {
      jalan++
      const t = kabar.get(v.id)
      if (t && Date.parse(`${t.replace(' ', 'T')}Z`) < batasDiam) diam++
    }
  }
  const beres = (db.prepare(`SELECT COUNT(*) AS n FROM log WHERE pesan LIKE 'selesai %' AND date(waktu, ${WIB}) = date('now', ${WIB})`).get() as { n: number }).n
  const topik = Object.fromEntries(video.map((v) => [v.id, v.topik]))
  // 15 hari terakhir: cukup untuk "+N hari ini", "+N 7 hari", dan grafik kecil 14 hari.
  const channel = (db.prepare('SELECT tanggal, subscriber, views, video FROM channel_harian ORDER BY tanggal DESC LIMIT 15').all() as { tanggal: string; subscriber: number; views: number; video: number }[]).reverse()
  return { nunggu, jalan, diam, beres, gagal, topik, kabar: Object.fromEntries(kabar), channel }
}

type Log = { id: number; video_id: number | null; agen: string; pesan: string; waktu: string; topik: string | null }

/** Ubah satu baris log jadi kalimat obrolan santai. */
export function jadiObrolan(l: Log): string {
  const kartu = l.video_id ? kodeKartu(l.video_id) : ''
  const judul = l.topik ? ` "${l.topik.length > 48 ? `${l.topik.slice(0, 46)}…` : l.topik}"` : ''
  let m: RegExpMatchArray | null
  if ((m = l.pesan.match(/^mulai (\w+)$/))) return `Aku mulai ${kerjaan(m[1])} ${kartu}${judul}.`
  if ((m = l.pesan.match(/^selesai (\w+) → (\w+)$/))) {
    const lanjut = pemegang(m[2])
    if (m[2] === 'bos') return `${kerjaan(m[1])} ${kartu} beres. Bos, videonya siap kamu cek ya.`
    if (m[2] === m[1]) return `${kerjaan(m[1])} ${kartu} aku ulang lagi.`
    if (['riset', 'naskah'].includes(m[2]) && ['qc'].includes(m[1])) return `${kartu} belum lolos, aku kembalikan ke ${lanjut ? nm(lanjut.agen) : m[2]} untuk diperbaiki.`
    return `${kerjaan(m[1])} ${kartu} beres, lanjut ke ${lanjut ? nm(lanjut.agen) : m[2]} (${kerjaan(m[2])}).`
  }
  if ((m = l.pesan.match(/^gagal (\w+) \(percobaan (\d+)\): ([\s\S]*)$/))) {
    const alasan = m[3].length > 140 ? `${m[3].slice(0, 138)}…` : m[3]
    return `Waduh, ${kerjaan(m[1])} ${kartu} gagal (percobaan ${m[2]}). ${alasan}`
  }
  if ((m = l.pesan.match(/^ide baru: ([\s\S]*)$/))) return `Ide baru masuk: ${m[1]}. ${kartu ? `Kartunya ${kartu}.` : ''}`
  if (l.pesan === 'disetujui') return `${kartu} aku setujui, gas tayang! 🎉`
  if ((m = l.pesan.match(/^ditolak: ([\s\S]*)$/))) return `${kartu} aku tolak${m[1] ? `: ${m[1]}` : '.'}`
  if (l.pesan === 'dibuang') return `${kartu} dibuang, tidak dipakai.`
  if (l.pesan === 'render ulang animasi') return `${nm('Dewi')}, tolong render ulang ${kartu} pakai tampilan terbaru.`
  if ((m = l.pesan.match(/^(\d+) gambar baru, (\d+) dipakai ulang/))) return `Foto buat ${kartu} siap: ${m[1]} baru${Number(m[2]) ? `, ${m[2]} dari pustaka` : ''}.`
  if (l.pesan === 'usul topik') return 'Aku cari ide topik baru dulu ya.'
  if (l.pesan === 'mulai uji coba') return `Aku lagi uji coba tugas baruku${kartu ? ` di ${kartu}` : ''}.`
  if (l.pesan.startsWith('orchestrator jalan')) return 'Kantor buka, semua agen siap kerja.'
  return kartu ? `${kartu}: ${l.pesan}` : l.pesan
}

export function obrolan(batas = 60) {
  const rows = db
    .prepare('SELECT log.id, log.video_id, log.agen, log.pesan, log.waktu, video.topik FROM log LEFT JOIN video ON video.id = log.video_id ORDER BY log.id DESC LIMIT ?')
    .all(batas) as Log[]
  const kapital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
  // pesan asli ikut dikirim supaya halaman kantor bisa memerankan kejadiannya (mis. serah terima antar agen).
  return rows.map((l) => ({ id: l.id, agen: l.agen, waktu: l.waktu, video_id: l.video_id, pesan: l.pesan, teks: kapital(jadiObrolan(l)) }))
}
