import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { tanyaClaude } from './claude.ts'
import { bacaStereo, ffmpegRemotion } from './olah-suara.ts'
import { adalahCerita, narasiDari, type NaskahApaPun } from './format.ts'
import type { Video } from './db.ts'
import { garisWaktu } from '../remotion/cerita/Cerita.tsx'

// QC hasil jadi: suara diukur dengan kode (tanpa AI), visual dilihat Claude dari frame video dan foto tiap adegan.

type Waktu = { mulai: number; selesai: number }
export type NilaiSuara = { bicara: number; jeda: number; penutup: number }
export type MasalahSuara = { ke: 'suara' | null; pesan: string }

const median = (a: number[]) => {
  if (!a.length) return NaN
  const s = [...a].sort((x, y) => x - y)
  return s[Math.floor(s.length / 2)]
}

/**
 * Kekerasan (median RMS per 100 ms, dBFS) saat narator bicara, di jeda antar kalimat (musik saja),
 * dan di kartu penutup (setelah kata terakhir). Waktu kata dari ElevenLabs memisahkan ketiganya.
 */
export function nilaiSuara(x: Float32Array, rate: number, kata: Waktu[]): NilaiSuara {
  const n = Math.round(rate * 0.1)
  const jumlah = Math.floor(x.length / n)
  const db = new Float64Array(jumlah)
  for (let w = 0; w < jumlah; w++) {
    let s = 0
    for (let j = w * n; j < (w + 1) * n; j++) s += x[j] * x[j]
    db[w] = 10 * Math.log10(s / n + 1e-12)
  }
  // 2 = di dalam kata, 1 = dekat kata (napas, ekor suara), 0 = jeda
  const status = new Uint8Array(jumlah)
  const ke = (t: number) => Math.max(0, Math.min(jumlah - 1, Math.floor(t / 0.1)))
  for (const k of kata) {
    for (let w = ke(k.mulai - 0.3); w <= ke(k.selesai + 0.3); w++) status[w] = Math.max(status[w], 1)
    for (let w = ke(k.mulai); w <= ke(k.selesai); w++) status[w] = 2
  }
  const akhir = kata.at(-1)?.selesai ?? 0
  const bicara: number[] = [], jeda: number[] = [], penutup: number[] = []
  for (let w = 0; w < jumlah; w++) {
    const t = (w + 0.5) * 0.1
    if (t > akhir + 1.5 && t < x.length / rate - 0.8) penutup.push(db[w])
    else if (status[w] === 2) bicara.push(db[w])
    else if (status[w] === 0 && t > 0.5 && t < akhir) jeda.push(db[w])
  }
  return { bicara: median(bicara), jeda: median(jeda), penutup: median(penutup) }
}

/**
 * Batas: narasi harus terdengar; musik di jeda minimal 10 dB di bawah narasi (gaya tipografi, format cerita
 * sengaja memakai suasana di jeda tebakan); kartu penutup tidak boleh hampir sekeras narasi.
 */
export function masalahSuara(s: NilaiSuara, cerita: boolean): MasalahSuara[] {
  const m: MasalahSuara[] = []
  if (!(s.bicara > -40)) return [{ ke: 'suara', pesan: `narasi hampir tidak terdengar (${s.bicara.toFixed(0)} dBFS)` }]
  if (!cerita && s.jeda > s.bicara - 10) m.push({ ke: null, pesan: `musik di jeda hanya ${(s.bicara - s.jeda).toFixed(0)} dB di bawah narasi (minimal 10 dB), terasa memompa` })
  if (s.penutup > s.bicara - 3) m.push({ ke: null, pesan: `kartu penutup ${(s.penutup - s.bicara).toFixed(0)} dB dibanding narasi (harus lebih pelan dari narasi)` })
  return m
}

export function periksaSuara(v: Video): MasalahSuara[] {
  if (!v.audio_path || !v.video_path || !v.kata) return []
  const [L, R] = bacaStereo(v.video_path)
  const mono = new Float32Array(L.length)
  for (let i = 0; i < L.length; i++) mono[i] = (L[i] + R[i]) / 2
  const naskah: NaskahApaPun = JSON.parse(v.naskah!)
  // Format cerita berhenti 2,6 detik di layar tebakan: kata sesudahnya bergeser di video. Tanpa geseran ini,
  // ekor narasi terhitung sebagai kartu penutup dan QC salah melapor "penutup hampir sekeras narasi".
  const kata = adalahCerita(naskah) ? garisWaktu(naskah, JSON.parse(v.kata)).kata : JSON.parse(v.kata)
  return masalahSuara(nilaiSuara(mono, 44100, kata), adalahCerita(naskah))
}

const Visual = z.strictObject({
  foto_tidak_nyambung: z.array(z.number().int()).describe('Nomor adegan (mulai 1) yang fotonya tidak menggambarkan narasi adegan itu. Kosong kalau semua nyambung'),
  masalah: z
    .array(
      z.strictObject({
        jenis: z.enum(['teks_kepanjangan', 'tata_letak', 'frame_rusak']).describe('teks_kepanjangan = tulisan judul/layar terpotong atau terlalu panjang sehingga harus ditulis ulang; tata_letak = elemen saling menimpa atau keluar layar; frame_rusak = frame kosong, hitam, atau elemen hilang'),
        detik: z.number().describe('Detik di video tempat masalah terlihat'),
        catatan: z.string().describe('Apa yang salah, singkat'),
      }),
    )
    .describe('Hanya masalah nyata yang terlihat jelas. Kosong kalau tidak ada'),
})
export type HasilVisual = z.infer<typeof Visual>

// 3 detik cukup untuk menangkap tiap adegan (adegan 4-8 detik) dan memangkas sepertiga gambar yang dikirim ke Claude.
const SELANG_DETIK = 3

/** Frame tiap 2 detik + foto tiap adegan, dinilai Claude. Foto hanya untuk gaya tipografi (cerita memakai lukisan). */
export async function periksaVisual(v: Video): Promise<HasilVisual> {
  const naskah: NaskahApaPun = JSON.parse(v.naskah!)
  const folder = mkdtempSync(join(tmpdir(), 'qc-'))
  try {
    ffmpegRemotion()(['-i', v.video_path!, '-r', String(1 / SELANG_DETIK), '-s', '360x640', '-q:v', '5', join(folder, 'f%02d.jpg')])
    const frame = readdirSync(folder).filter((f) => f.endsWith('.jpg')).sort().map((f) => join(folder, f))
    const foto: { adegan: number; path: string }[] = adalahCerita(naskah)
      ? []
      : ((v.gambar ? JSON.parse(v.gambar) : []) as unknown[]).flatMap((g, i) => (typeof g === 'string' && existsSync(`remotion/public/${g}`) ? [{ adegan: i + 1, path: `remotion/public/${g}` }] : []))
    const narasi = narasiDari(naskah)
    const daftarFoto = foto.map((f, i) => `g${frame.length + i + 1} = foto adegan ${f.adegan}. Narasi adegan itu: "${narasi[f.adegan - 1] ?? ''}"`).join('\n')
    return await tanyaClaude({
      sistem: [
        'Kamu QC visual video YouTube Shorts vertikal (1080x1920) yang dibuat otomatis. Laporkan hanya masalah nyata yang terlihat jelas, jangan menilai selera gaya.',
        'Periksa: (1) tulisan terpotong di tepi layar atau terlalu panjang sampai tidak muat; (2) elemen yang saling menimpa sehingga tulisan atau gambar tidak terbaca; (3) frame kosong, hitam, atau rusak di tengah video (frame transisi singkat saat adegan berganti, atau kartu/peraga yang sedang muncul dan memudar, itu wajar); (4) setiap foto adegan: apakah foto itu benar-benar menggambarkan tempat, benda, atau orang yang disebut di narasi adegannya. Foto yang salah konteks (mis. peta negara lain, benda yang tidak disebut, gedung acak) = tidak nyambung. Ilustrasi atau logo yang tidak berhubungan juga tidak nyambung; (5) kesalahan gambar ilustrasi: bentuk yang keluar dari wadahnya (daratan menonjol keluar dari bola bumi, air keluar dari gelas), benda terkenal yang salah bentuk atau letak (benua, peta negara, organ tubuh, hewan), atau potongan gambar yang jelas tidak sengaja.',
        'Abaikan area sekitar 250 px paling bawah (tertutup tulisan aplikasi Shorts) dan kartu penutup channel di akhir video.',
      ].join('\n'),
      pesan: `g1 sampai g${frame.length} = frame video tiap ${SELANG_DETIK} detik (g1 = detik 0).\n${daftarFoto || 'Video ini tidak memakai foto.'}`,
      skema: Visual,
      ringan: true,
      gambar: [...frame, ...foto.map((f) => f.path)],
    })
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}
