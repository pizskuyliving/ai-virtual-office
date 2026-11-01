import { useMemo } from 'react'
import { AbsoluteFill, Audio, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Penutup, Watermark } from '../Penutup'
import { PENUTUP_DETIK } from '../tipe'
import { Boneka, berkedip, MERAH_MEREK, poseGerak, type Kostum } from './Boneka'
import { kostumKamu, kostumTokoh } from './kostum'
import { AdeganLukisan, setLukisan } from './Lukisan'
import { MUSIK, volumeEfek } from '../efek'
import { PROPERTI_TEMA, seedDari } from './Ruang'
import { buatSet, Cuaca, TINGGI_BONEKA, posisiTokoh, type HasilSet, type Suasana } from './Set'
import { fileMusik, JEDA_KEPUTUSAN, temaDari, type KataCerita, type Lukisan, type NaskahCerita, type Shot, type Tema } from './tipe'
import { posisiSubtitle, SUBTITLE_BAWAAN } from './teks-svg'

// Format "cerita pilihan" bergaya Brain Bites: penonton jadi tokoh ("you", syal merah khas channel),
// penanda waktu dan tempat, meter bahaya, kartu REAL FACT bersumber, subtitle dengan kata aktif di pita merah,
// lalu jeda tebakan dengan hitung mundur, jawaban dari fakta, twist, dan kartu penutup channel.

const jepit = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const halus = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const KRIM = '#FFF4DC'
const TINTA = '#2A2320'
const TOSKA = '#2BB3C0'

export type PropsCerita = {
  naskah: NaskahCerita
  /** Waktu kata dari rekaman suara (belum digeser jeda). */
  kata: KataCerita[]
  audio: string | null
  handle: string
  /** Slot suara -> file di public dari pustaka rekaman (src/pustaka-suara.ts). Slot yang tidak ada memakai sintetis. */
  suara?: Record<string, string>
  /** File musik dari pustaka (unggahan Bos). Kosong = musik sintetis sesuai emosi + tema. */
  musik?: string | null
  /** Adegan SVG per shot dari agen Pelukis (null = shot itu memakai set bawaan). */
  lukisan?: (Lukisan | null)[] | null
}

/** Garis waktu: kata setelah shot keputusan digeser sejauh jeda tebakan. */
export function garisWaktu(naskah: NaskahCerita, kataAsli: KataCerita[]) {
  const iKeputusan = naskah.shot.findIndex((s) => s.peran === 'keputusan')
  const akhirKeputusan = iKeputusan >= 0 ? Math.max(0, ...kataAsli.filter((k) => k.shot === iKeputusan).map((k) => k.selesai)) : -1
  // Potong narasi di antara kata terakhir keputusan dan kata pertama jawaban. Dulu selalu +0,15 detik:
  // kalau narator langsung menyambung ("...for the Queen? False."), kata jawaban terpotong, tidak ikut
  // digeser, dan shot jawaban muncul di tengah layar tebakan.
  const pertamaJawaban = iKeputusan >= 0 ? kataAsli.find((k) => k.shot > iKeputusan) : undefined
  const potong = iKeputusan >= 0 ? Math.min(akhirKeputusan + 0.15, pertamaJawaban ? Math.max(akhirKeputusan, pertamaJawaban.mulai - 0.02) : Infinity) : Infinity
  const jeda = iKeputusan >= 0 ? JEDA_KEPUTUSAN : 0
  const kata = kataAsli.map((k) => (iKeputusan >= 0 && k.shot > iKeputusan ? { ...k, mulai: k.mulai + jeda, selesai: k.selesai + jeda } : k))
  const akhirBicara = kata.at(-1)?.selesai ?? 10
  const durasi = akhirBicara + 0.7 + PENUTUP_DETIK
  // Batas shot: mulai di kata pertamanya, selesai saat shot berikutnya mulai. Shot keputusan ikut menampung jeda.
  const batas = naskah.shot.map((_, i) => {
    const pertama = kata.find((k) => k.shot === i)
    const berikut = kata.find((k) => k.shot > i)
    const akhirJeda = potong + jeda
    const mulai = i === 0 ? 0 : i === iKeputusan + 1 && iKeputusan >= 0 ? Math.max(akhirJeda, (pertama?.mulai ?? 0) - 0.1) : (pertama?.mulai ?? 0) - 0.1
    const selesai = berikut ? (berikut.shot === iKeputusan + 1 && iKeputusan >= 0 ? Math.max(akhirJeda, berikut.mulai - 0.1) : berikut.mulai - 0.1) : durasi
    return { mulai, selesai }
  })
  return { kata, durasi, batas, iKeputusan, potong, jeda, akhirBicara }
}

/** Perkiraan waktu kata tanpa rekaman suara (pratinjau). */
export function perkiraanKata(n: NaskahCerita): KataCerita[] {
  const kata: KataCerita[] = []
  let t = 0.2
  n.shot.forEach((s, i) => {
    for (const k of s.narasi.split(/\s+/).filter(Boolean)) {
      const lama = 0.13 + 0.042 * k.replace(/[^a-z]/gi, '').length
      kata.push({ kata: k, mulai: t, selesai: t + lama, shot: i })
      t += lama + (/[,:]$/.test(k) ? 0.22 : /[.?!]$/.test(k) ? 0.35 : 0.03)
    }
    t += 0.25
  })
  return kata
}

/** Durasi video (detik) dari naskah dan waktu kata asli. */
export const durasiCerita = (n: NaskahCerita, kata: KataCerita[]) => garisWaktu(n, kata).durasi

/** Kekuatan peristiwa: naik sepanjang deretan shot berurutan dengan peristiwa yang sama. */
function kekuatan(naskah: NaskahCerita, i: number, u: number) {
  const p = naskah.shot[i].peristiwa
  if (p === 'tidak') return 0
  let a = i
  while (a > 0 && naskah.shot[a - 1].peristiwa === p) a--
  let b = i
  while (b < naskah.shot.length - 1 && naskah.shot[b + 1].peristiwa === p) b++
  return 0.15 + 0.85 * ((i - a + u) / (b - a + 1))
}

const INDEKS_POSISI = { kiri: 0, tengah: 1, kanan: 2 } as const

function susunTokoh(naskah: NaskahCerita, shot: Shot, set: HasilSet, t: number, lama: number) {
  const u = Math.min(1, t / Math.max(0.1, lama))
  return shot.tokoh.map((tk, i) => {
    const tempat = set.tempat[INDEKS_POSISI[tk.posisi]]
    const hadap: 1 | -1 = tk.menghadap === 'kiri' ? -1 : tk.menghadap === 'kanan' ? 1 : tk.posisi === 'kanan' ? -1 : 1
    const bergerak = tk.gerak === 'jalan' ? 0.9 : tk.gerak === 'lari' ? 2.2 : 0
    const X = tempat.X + hadap * bergerak * (u - 0.5)
    const Z = tempat.Z + (tk.menghadap === 'membelakangi' ? 0.3 : 0)
    const pos = posisiTokoh(set.lensa, X, set.lantai(X), Z)
    let kostum: Kostum = tk.id === 'kamu' ? kostumKamu(naskah) : kostumTokoh(naskah, tk.id)
    if (shot.set === 'angkasa' || shot.set === 'bawah_laut') kostum = { ...kostum, kaca: true }
    return { tk, i, pos, hadap, kostum, kepala: { x: pos.x, y: pos.y - TINGGI_BONEKA * pos.skala * 0.82 }, dada: { x: pos.x, y: pos.y - TINGGI_BONEKA * pos.skala * 0.55 } }
  })
}

function Panggung({ naskah, i, t, lama, frame, kataShot, tMasuk, lukisan }: { naskah: NaskahCerita; i: number; t: number; lama: number; frame: number; kataShot: KataCerita[]; tMasuk: number; lukisan?: Lukisan | null }) {
  const { fps } = useVideoConfig()
  const shot = naskah.shot[i]
  const u = halus(Math.min(1, t / lama))
  const s: Suasana = { era: naskah.era, waktu: shot.waktu, cuaca: shot.cuaca, peristiwa: shot.peristiwa, kuat: kekuatan(naskah, i, Math.min(1, t / lama)), varian: shot.varian, frame, seed: seedDari(`${naskah.judul}|${shot.set}|${shot.varian}`), properti: naskah.properti?.length ? naskah.properti : PROPERTI_TEMA[temaDari(naskah)], ruang: naskah.ruang?.[shot.ruang ?? 0] ?? naskah.ruang?.[0] }
  // Shot yang sudah digambar Pelukis memakai gambarnya sendiri; set bawaan hanya cadangan.
  const waktuKata = kataShot.map((k) => k.mulai)
  // Ada tokoh: tulisan Pelukis digambar di lapisan terpisah di atas tokoh supaya tidak tertutup badannya.
  const pisahTulisan = !!lukisan && shot.tokoh.length > 0
  const set = lukisan ? setLukisan(lukisan, <AdeganLukisan lukisan={lukisan} t={t} waktuKata={waktuKata} nomor={i} lapis={pisahTulisan ? 'belakang' : 'semua'} />) : buatSet(shot.set, s)
  const tokoh = susunTokoh(naskah, shot, set, t, lama)

  // Kamera dari jenis shot dan fokus. Zoom dijaga sedang supaya tokoh tidak terpotong dan masih ada ruang untuk teks. Tiap shot ketiga menarik mundur supaya gerak tidak monoton.
  const fokusTokoh = tokoh.find((x) => x.tk.id === shot.fokus) ?? tokoh[0]
  const rata = tokoh.length ? { x: tokoh.reduce((a, b) => a + b.dada.x, 0) / tokoh.length, y: tokoh.reduce((a, b) => a + b.dada.y, 0) / tokoh.length } : { x: 540, y: 960 }
  // Komposisi: kaki tokoh diletakkan di sepertiga bawah layar supaya bagian bawah tidak kosong.
  // fy dipilih agar titik "kaki" jatuh di layar pada y = target, untuk skala tengah shot.
  const kaki = tokoh.length ? tokoh.reduce((a, b) => a + b.pos.y, 0) / tokoh.length : 1430
  const fokusKaki = (skala: number, target: number) => kaki - (target - 960) / skala
  let [s0, s1, fx, fy] = [1.16, 1.24, 540 + (rata.x - 540) * 0.3, fokusKaki(1.2, 1610)]
  if (shot.kamera === 'sedang') [s0, s1, fx, fy] = [1.36, 1.46, rata.x, fokusKaki(1.41, 1760)]
  if (shot.kamera === 'dekat' && fokusTokoh) [s0, s1, fx, fy] = [1.62, 1.72, fokusTokoh.kepala.x, fokusTokoh.kepala.y + (960 - 760) / 1.67]
  if (shot.kamera === 'langit' || (shot.fokus === 'peristiwa' && shot.kamera !== 'lebar')) [s0, s1, fx, fy] = [1.18, 1.32, set.langit[0], set.langit[1]]
  if (i % 3 === 2) [s0, s1] = [s1, s0]
  // Adegan Pelukis: kamera mendorong pelan ke titik fokus pilihan Pelukis.
  // Adegan Pelukis disusun untuk layar penuh, jadi zoom dijaga kecil supaya label dan benda tidak terpotong.
  // Lebih dari ~1,08 mendorong label di tepi kiri/kanan keluar layar (QC VID-34: "ONE LAB STUDY" terpotong).
  if (lukisan) [s0, s1, fx, fy] = [1.0, Math.max(1.02, Math.min(1.08, lukisan.kamera?.zoom ?? 1.05)), lukisan.kamera?.x ?? 540, lukisan.kamera?.y ?? 960]
  const sk = s0 + (s1 - s0) * u
  // Fokus dijaga supaya tepi gambar tidak terlihat.
  const batasX = 540 * (1 - 1 / sk)
  const batasY = 960 * (1 - 1 / sk)
  fx = Math.max(540 - batasX, Math.min(540 + batasX, fx))
  fy = Math.max(960 - batasY, Math.min(960 + batasY, fy))
  const gempa = shot.peristiwa === 'gempa' || shot.peristiwa === 'ledakan' ? s.kuat : shot.peristiwa === 'letusan' && s.kuat > 0.7 ? 0.3 : 0
  const guncang = gempa ? { x: (Math.sin(frame * 1.7) + Math.sin(frame * 2.9)) * 6 * gempa, y: Math.sin(frame * 2.3) * 5 * gempa } : { x: 0, y: 0 }
  const kamera = (d: number) => {
    const S = 1 + (sk - 1) * d
    const cx = 540 + (fx - 540) * d
    const cy = 960 + (fy - 960) * d
    return `translate(${540 + guncang.x * d} ${960 + guncang.y * d}) scale(${S}) translate(${-cx} ${-cy})`
  }

  // Mulut bergerak hanya pada kata yang dikutip (setelah titik dua atau di dalam tanda kutip).
  const awalKutip = Math.max(0, shot.narasi.split(/\s+/).filter(Boolean).findIndex((w) => /[:"“]/.test(w)) + 1)
  const mulutDari = (bicara: boolean) => {
    if (!bicara) return 0
    const sedang = kataShot.slice(awalKutip).find((w) => t >= w.mulai && t <= w.selesai)
    return sedang ? Math.abs(Math.sin((t - sedang.mulai) * 19)) * 0.9 + 0.1 : 0
  }
  const pBenda = spring({ frame: t * fps - 6, fps, config: { damping: 11, mass: 0.6 } })
  const urut = [...tokoh].sort((a, b) => a.pos.skala - b.pos.skala)

  // Transisi masuk shot: hentakan zoom kecil + geser dari samping (arah bergantian), bukan potongan mati.
  const masuk = i === 0 ? 1 : 1 - (1 - Math.min(1, Math.max(0, tMasuk) / 0.32)) ** 3
  const arah = i % 2 === 0 ? 1 : -1
  const transisi = `translate(${540 + arah * 90 * (1 - masuk)} 960) scale(${1 + 0.08 * (1 - masuk)}) translate(-540 -960)`

  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
      <defs>
        <radialGradient id="cahayaLampu">
          <stop offset="0" stopColor="#FFD98A" stopOpacity={0.55} />
          <stop offset="1" stopColor="#FFD98A" stopOpacity={0} />
        </radialGradient>
        <radialGradient id="vignette" cx="0.5" cy="0.48" r="0.75">
          <stop offset="0.55" stopColor="#000" stopOpacity={0} />
          <stop offset="1" stopColor="#000" stopOpacity={0.6} />
        </radialGradient>
      </defs>
      <g transform={transisi}>
      <g transform={kamera(0.88)}>{set.belakang}</g>
      <g transform={kamera(1)}>
        {urut.map(({ tk, i: n, pos, hadap, kostum }) => (
          <Boneka key={tk.id} x={pos.x} y={pos.y} skala={pos.skala} hadap={hadap} kostum={kostum} pose={poseGerak(tk.gerak, t, n * 1.7)} ekspresi={tk.ekspresi} kedip={berkedip(frame, n + (tk.id === 'kamu' ? 0 : 5))} mulut={mulutDari(tk.bicara)} belakang={tk.menghadap === 'membelakangi'} frame={frame} />
        ))}
        {shot.benda ? (
          <g transform={`translate(${fokusTokoh ? fokusTokoh.kepala.x + (fokusTokoh.kepala.x > 640 ? -1 : fokusTokoh.kepala.x < 440 ? 1 : fokusTokoh.hadap) * 150 * fokusTokoh.pos.skala : 540} ${(fokusTokoh ? fokusTokoh.kepala.y - 60 * fokusTokoh.pos.skala : 760) + Math.sin(frame * 0.12) * 10}) scale(${pBenda * (fokusTokoh ? Math.max(0.5, fokusTokoh.pos.skala / 0.75) : 1)})`}>
            <circle r={64} fill={KRIM} stroke={TINTA} strokeWidth={6} />
            <text textAnchor="middle" dominantBaseline="central" fontSize={74} y={4}>{shot.benda}</text>
          </g>
        ) : null}
      </g>
      {pisahTulisan ? <g transform={kamera(0.88)}><AdeganLukisan lukisan={lukisan!} t={t} waktuKata={waktuKata} nomor={i} lapis="atas" /></g> : null}
      <g transform={kamera(1.12)}>{set.depan}</g>
      </g>
      {lukisan ? null : <Cuaca s={s} />}
      {lukisan ? null : shot.waktu === 'malam' ? <rect width={1080} height={1920} fill="#0A1430" opacity={0.28} /> : shot.waktu === 'sore' ? <rect width={1080} height={1920} fill="#FF8A3A" opacity={0.08} /> : null}
      <rect width={1080} height={1920} fill="url(#vignette)" />
    </svg>
  )
}

/** Hook di frame pertama: pita krem dan merah miring berisi 2-6 kata, terbaca tanpa suara. */
function Hook({ teks, t, lama }: { teks: string; t: number; lama: number }) {
  const keluar = interpolate(t, [lama - 0.3, lama], [1, 0], jepit)
  const kata = teks.toUpperCase().split(/\s+/).filter(Boolean)
  const tengah = Math.ceil(kata.length / 2)
  const baris = kata.length > 3 ? [kata.slice(0, tengah).join(' '), kata.slice(tengah).join(' ')] : [kata.join(' ')]
  return (
    <div style={{ position: 'absolute', left: 40, right: 40, top: 330, textAlign: 'center', opacity: keluar, transform: `rotate(-2.5deg) scale(${1 + 0.015 * Math.sin(t * 4)})` }}>
      {baris.map((b, i) => (
        <div key={i}>
          <div style={{ display: 'inline-block', margin: '6px 0', padding: '2px 22px 8px', background: i === baris.length - 1 ? MERAH_MEREK : KRIM, color: i === baris.length - 1 ? '#FFFFFF' : TINTA, fontFamily: 'Anton', fontSize: Math.min(90, Math.floor(1380 / Math.max(8, b.length))), lineHeight: 1.05, boxShadow: '0 8px 0 rgba(0,0,0,0.35)', border: `5px solid ${TINTA}` }}>{b}</div>
        </div>
      ))}
    </div>
  )
}

/** Penanda waktu dan tempat, diketik saat muncul. Gaya Brain Bites: krem dengan aksen merah. */
function Hud({ hud, t }: { hud: NonNullable<Shot['hud']>; t: number }) {
  const ketik = (teks: string, mulai: number) => teks.slice(0, Math.max(0, Math.floor((t - mulai) * 30)))
  return (
    <div style={{ position: 'absolute', left: 48, top: 160, padding: '8px 14px 10px', background: 'rgba(20,15,12,0.42)', borderRadius: 14, textShadow: '0 3px 0 rgba(0,0,0,0.55)' }}>
      <div style={{ display: 'inline-block', fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 20, color: '#FFFFFF', background: MERAH_MEREK, padding: '2px 8px', letterSpacing: 2, textShadow: 'none', minHeight: 26 }}>{ketik(hud.label, 0)}</div>
      <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 58, color: KRIM, lineHeight: 1.1 }}>{ketik(hud.jam, 0.12)}</div>
      <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 20, color: KRIM, opacity: 0.9, letterSpacing: 2 }}>{ketik(hud.tempat, 0.35)}</div>
    </div>
  )
}

/** Meter bahaya 5 segmen di kanan atas. */
function MeterBahaya({ nilai, frame }: { nilai: number; frame: number }) {
  const denyut = nilai >= 5 ? 0.6 + 0.4 * Math.abs(Math.sin(frame * 0.25)) : 1
  return (
    <div style={{ position: 'absolute', right: 48, top: 166, textAlign: 'right' }}>
      <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 18, color: KRIM, letterSpacing: 3, textShadow: '0 2px 0 rgba(0,0,0,0.6)' }}>DANGER</div>
      <div style={{ display: 'flex', gap: 6, marginTop: 6, justifyContent: 'flex-end', alignItems: 'flex-end' }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} style={{ width: 22, height: 28 + n * 5, background: nilai >= n ? MERAH_MEREK : 'rgba(255,244,220,0.25)', border: `3px solid ${TINTA}`, opacity: nilai >= n ? denyut : 1 }} />
        ))}
      </div>
    </div>
  )
}

/** Kartu REAL FACT bersumber: ciri khas Brain Bites. */
function KartuFakta({ fakta, t }: { fakta: NonNullable<Shot['fakta']>; t: number }) {
  const { fps } = useVideoConfig()
  const p = spring({ frame: t * fps - 8, fps, config: { damping: 13, mass: 0.7 } })
  return (
    <div style={{ position: 'absolute', left: 70, right: 70, top: 330, display: 'flex', justifyContent: 'center', transform: `translateX(${(1 - p) * -900}px) rotate(${-1.5 * p}deg)` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, background: KRIM, border: `5px solid ${TINTA}`, borderRadius: 18, padding: '14px 22px', boxShadow: '0 8px 0 rgba(0,0,0,0.35)', maxWidth: 860 }}>
        <img src={staticFile('merek/ikon.png')} style={{ width: 68, height: 56, imageRendering: 'pixelated', flexShrink: 0 }} />
        <div>
          <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 19, color: MERAH_MEREK, letterSpacing: 3 }}>✓ REAL FACT</div>
          <div style={{ fontFamily: 'Montserrat', fontWeight: 900, fontSize: 39, color: TINTA, lineHeight: 1.12 }}>{fakta.teks}</div>
          <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 17, color: TINTA, opacity: 0.65, marginTop: 4 }}>Source: {fakta.sumber}</div>
        </div>
      </div>
    </div>
  )
}

/** Penghitung angka besar (suhu, jarak, jumlah) yang berjalan selama shot, seperti layar simulasi. */
function Penghitung({ angka, t, lama, atas }: { angka: NonNullable<Shot['angka']>; t: number; lama: number; atas: number }) {
  const { fps } = useVideoConfig()
  const p = spring({ frame: t * fps - 4, fps, config: { damping: 14, mass: 0.6 } })
  const u = 1 - (1 - Math.min(1, Math.max(0, t - 0.2) / Math.max(0.6, lama * 0.7))) ** 3
  const nilai = angka.dari + (angka.ke - angka.dari) * u
  const teks = nilai.toLocaleString('en-US', { minimumFractionDigits: angka.desimal, maximumFractionDigits: angka.desimal })
  const lebar = Math.min(980, 120 + teks.length * 70 + angka.satuan.length * 30)
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: atas, display: 'flex', justifyContent: 'center', transform: `scale(${p})`, opacity: Math.min(1, p * 2) }}>
      <div style={{ width: lebar, textAlign: 'center', background: 'rgba(20,15,12,0.55)', border: `4px solid ${TINTA}`, borderRadius: 20, padding: '10px 20px 14px' }}>
        <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 22, color: KRIM, letterSpacing: 3, opacity: 0.9 }}>{angka.label.toUpperCase()}</div>
        <div style={{ fontFamily: 'Anton', fontSize: 110, lineHeight: 1.05, color: '#FFD45A', textShadow: `0 6px 0 ${TINTA}` }}>
          {teks}
          <span style={{ fontSize: 48, color: KRIM, marginLeft: 12 }}>{angka.satuan}</span>
        </div>
        <div style={{ height: 12, background: 'rgba(255,244,220,0.2)', borderRadius: 6, marginTop: 6, overflow: 'hidden' }}>
          <div style={{ width: `${u * 100}%`, height: '100%', background: MERAH_MEREK }} />
        </div>
      </div>
    </div>
  )
}

/** Shot sisipan: close-up benda memenuhi layar sesaat di awal shot, seperti potongan detail di film. */
function SisipanBenda({ benda, t, frame }: { benda: string; t: number; frame: number }) {
  const { fps } = useVideoConfig()
  const p = spring({ frame: t * fps, fps, config: { damping: 9, mass: 0.5 } })
  const keluar = interpolate(t, [SISIPAN - 0.14, SISIPAN], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const goyang = Math.sin(frame * 0.5) * 3 * (1 - Math.min(1, t / 0.5))
  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: 'absolute', inset: 0, opacity: keluar }}>
      <rect width={1080} height={1920} fill="#F3E7CF" />
      <g transform={`translate(540 860) rotate(${t * 18})`}>
        {Array.from({ length: 16 }, (_, n) => (
          <path key={n} d="M0 0 L-90 -1400 L90 -1400 Z" fill={n % 2 ? '#F7D9A8' : '#F3E7CF'} transform={`rotate(${n * 22.5})`} />
        ))}
      </g>
      <g transform={`translate(540 860) scale(${0.6 + 0.4 * p + t * 0.06}) rotate(${goyang})`}>
        <circle r={330} fill={KRIM} stroke={TINTA} strokeWidth={14} />
        <text textAnchor="middle" dominantBaseline="central" fontSize={400} y={20}>{benda}</text>
      </g>
    </svg>
  )
}

/** Subtitle 1-2 kata; kata yang sedang diucapkan berada di pita merah. */
function Subtitle({ kata, detik, atas }: { kata: KataCerita[]; detik: number; atas: number[] }) {
  const { fps } = useVideoConfig()
  const kelompok = useMemo(() => {
    const hasil: KataCerita[][] = []
    let kini: KataCerita[] = []
    // Kelompok 1-3 kata yang muat satu baris (maks 14 huruf), jadi ukuran huruf tetap sama sepanjang video.
    // Kata yang diucapkan sangat cepat digabung supaya subtitle tidak berkedip terlalu cepat untuk dibaca.
    const panjang = (g: KataCerita[]) => g.reduce((n, k) => n + k.kata.length, 0) + g.length - 1
    for (const k of kata) {
      const terlaluPanjang = panjang([...kini, k]) > 14
      const cukupLama = kini.length >= 2 && k.mulai - kini[0].mulai >= 0.45
      if (kini.length && (terlaluPanjang || cukupLama || kini.length >= 3 || k.shot !== kini[0].shot)) {
        hasil.push(kini)
        kini = []
      }
      kini.push(k)
      if (/[.,:?!]["”]?$/.test(k.kata)) {
        hasil.push(kini)
        kini = []
      }
    }
    if (kini.length) hasil.push(kini)
    return hasil
  }, [kata])
  const aktif = kelompok.find((g, i) => detik >= g[0].mulai - 0.05 && detik < Math.min(kelompok[i + 1]?.[0].mulai ?? Infinity, g[g.length - 1].selesai + 0.5) - 0.05)
  if (!aktif) return null
  const p = spring({ frame: (detik - aktif[0].mulai) * fps + 1, fps, config: { damping: 14, mass: 0.5 } })
  const huruf = aktif.reduce((n, k) => n + k.kata.length, 0) + aktif.length - 1
  // Ukuran tetap 70; hanya satu kata yang sangat panjang yang dikecilkan supaya muat.
  const ukuran = Math.min(70, Math.floor(1000 / Math.max(1, huruf * 0.72)))
  return (
    <div style={{ position: 'absolute', left: 40, right: 40, top: atas[aktif[0].shot] ?? SUBTITLE_BAWAAN, textAlign: 'center', transform: `scale(${0.93 + 0.07 * p})` }}>
      {aktif.map((k, i) => {
        const bicara = detik >= k.mulai - 0.03 && detik < k.selesai + 0.12
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              fontFamily: 'Montserrat',
              fontWeight: 900,
              fontSize: ukuran,
              textTransform: 'uppercase',
              color: bicara ? '#FFFFFF' : KRIM,
              background: bicara ? MERAH_MEREK : 'transparent',
              padding: '0 12px',
              margin: '0 3px',
              borderRadius: 12,
              transform: bicara ? 'rotate(-2deg)' : 'none',
              WebkitTextStroke: bicara ? '0px' : `10px ${TINTA}`,
              paintOrder: 'stroke fill',
              textShadow: '0 5px 0 rgba(0,0,0,0.45)',
              boxShadow: bicara ? `0 0 0 5px ${TINTA}, 0 7px 0 5px rgba(0,0,0,0.35)` : 'none',
            }}
          >
            {/* Hanya tanda baca di ujung yang dibuang: titik desimal (1.32, 1.2) harus tetap ada. */}
            {k.kata.replace(/^["“]+|[.,:;?!"“”]+$/g, '')}
          </span>
        )
      })}
    </div>
  )
}

/** Layar tebakan saat jeda: pertanyaan, dua pilihan, hitung mundur 3-2-1. */
function LayarTebakan({ naskah, t }: { naskah: NaskahCerita; t: number }) {
  const { fps } = useVideoConfig()
  const m = (mulai: number) => spring({ frame: (t - mulai) * fps, fps, config: { damping: 13, mass: 0.6 } })
  const sisa = Math.max(1, 3 - Math.floor((t / JEDA_KEPUTUSAN) * 3))
  const busur = ((t / JEDA_KEPUTUSAN) * 3) % 1
  const kartu = (huruf: string, teks: string, warna: string, p: number) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, margin: '0 auto 20px', width: 740, padding: '12px 22px', background: KRIM, border: `5px solid ${TINTA}`, borderRadius: 18, boxShadow: '0 10px 0 rgba(0,0,0,0.35)', transform: `scale(${p})` }}>
      <div style={{ width: 62, height: 62, flexShrink: 0, borderRadius: 999, background: warna, border: `4px solid ${TINTA}`, color: '#FFFFFF', fontFamily: 'Anton', fontSize: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{huruf}</div>
      <div style={{ fontFamily: 'Anton', fontSize: 44, color: TINTA, letterSpacing: 0.5, textAlign: 'left' }}>{teks.toUpperCase()}</div>
    </div>
  )
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(16,12,10,0.62)', opacity: m(0) }} />
      <div style={{ position: 'absolute', left: 60, right: 60, top: 300, textAlign: 'center' }}>
        <div style={{ display: 'inline-block', fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 24, color: '#FFFFFF', background: MERAH_MEREK, padding: '3px 14px', letterSpacing: 4, transform: `scale(${m(0)})` }}>YOUR CALL</div>
        <div style={{ fontFamily: 'Anton', fontSize: 80, color: KRIM, lineHeight: 1.04, margin: '18px 0 34px', transform: `scale(${m(0.05)})`, textShadow: '0 6px 0 rgba(0,0,0,0.5)' }}>{naskah.keputusan.tanya.toUpperCase()}</div>
        {kartu('A', naskah.keputusan.a, MERAH_MEREK, m(0.25))}
        {kartu('B', naskah.keputusan.b, TOSKA, m(0.45))}
        <svg width={140} height={140} viewBox="0 0 180 180" style={{ marginTop: 20, transform: `scale(${m(0.6)})` }}>
          <circle cx={90} cy={90} r={70} fill={TINTA} stroke={KRIM} strokeWidth={8} />
          <circle cx={90} cy={90} r={70} fill="none" stroke={MERAH_MEREK} strokeWidth={12} strokeDasharray={`${440 * (1 - busur)} 440`} transform="rotate(-90 90 90)" strokeLinecap="round" />
          <text x={90} y={92} textAnchor="middle" dominantBaseline="central" fontFamily="Anton" fontSize={84} fill={KRIM}>{sisa}</text>
        </svg>
      </div>
    </AbsoluteFill>
  )
}

/** Stempel jawaban di awal shot jawaban. */
function StempelJawaban({ naskah, t }: { naskah: NaskahCerita; t: number }) {
  const { fps } = useVideoConfig()
  const p = spring({ frame: t * fps, fps, config: { damping: 9, mass: 0.8 } })
  const keluar = interpolate(t, [1.8, 2.2], [1, 0], jepit)
  const b = naskah.keputusan.benar
  const teks = b === 'tidak_ada' ? 'NEITHER ✗' : `${b.toUpperCase()} · ${(b === 'a' ? naskah.keputusan.a : naskah.keputusan.b).toUpperCase()} ✓`
  const warna = b === 'tidak_ada' ? MERAH_MEREK : TOSKA
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 520, textAlign: 'center', opacity: keluar }}>
      <div style={{ display: 'inline-block', padding: '12px 28px', border: `6px solid ${warna}`, borderRadius: 16, color: warna, background: 'rgba(255,244,220,0.95)', fontFamily: 'Anton', fontSize: 56, transform: `rotate(-6deg) scale(${2 - p})`, opacity: Math.min(1, p * 1.5) }}>
        <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 26, color: TINTA, letterSpacing: 4 }}>THE ANSWER</div>
        {teks}
      </div>
    </div>
  )
}

/** File suasana per set dan cuaca (dibuat di src/audio-sintetis.ts). */
const SISIPAN = 0.85

/**
 * Shot ini dibuka dengan close-up benda? Hanya saat bendanya baru muncul dan shotnya cukup panjang.
 * Shot yang digambar Pelukis tidak memakai sisipan emoji: gaya gambarnya bertabrakan dengan ilustrasi Pelukis.
 */
function adaSisipan(naskah: NaskahCerita, n: number, lama: number, iJawaban: number, lukisan?: (Lukisan | null)[] | null) {
  const s = naskah.shot[n]
  return !lukisan?.[n] && !!s.benda && n !== 0 && n !== iJawaban && lama >= 2.4 && s.benda !== naskah.shot[n - 1]?.benda
}

function suasanaSuara(shot: Shot) {
  if (shot.cuaca === 'hujan' || shot.cuaca === 'badai') return 'amb-hujan'
  if (shot.peristiwa === 'kebakaran') return 'amb-api'
  if (shot.set === 'angkasa') return 'amb-angkasa'
  if (shot.set === 'bawah_laut') return 'amb-air'
  if (shot.set === 'laut' || shot.set === 'kapal' || (shot.set === 'alam' && shot.varian === 'pantai')) return 'amb-laut'
  if (shot.set === 'jalan') return 'amb-kota'
  if (shot.set === 'alam') return 'amb-alam'
  return 'amb-dalam'
}

/** Efek suara satu kali di awal shot, dari peristiwa yang terlihat. */
function efekShot(shot: Shot, sebelum: Shot | undefined, tema: Tema) {
  if (shot.peristiwa !== 'tidak' && shot.peristiwa !== sebelum?.peristiwa) {
    return { letusan: 'boom', kebakaran: 'gemuruh', banjir: 'gemuruh', gempa: 'gemuruh', gunung_es: 'dun', petir: 'guntur', ledakan: 'boom' }[shot.peristiwa]
  }
  if (shot.cuaca === 'badai' && sebelum?.cuaca !== 'badai') return 'guntur'
  // Pindah tempat (dan hook di awal): transisi khas tema, mis. kilau di angkasa, detak di tema tubuh.
  if (!sebelum || shot.set !== sebelum.set) return tema === 'umum' ? 'whoosh' : `tr-${tema}`
  return null
}

export const Cerita = ({ naskah, kata: kataAsli, audio, handle, suara, musik, lukisan }: PropsCerita) => {
  // Rekaman dari pustaka (Freesound) kalau ada, kalau tidak suara sintetis bawaan.
  const sf = (nama: string) => staticFile(suara?.[nama] ?? `sfx/${nama}.wav`)
  const ve = (nama: string, kali = 1) => volumeEfek(nama, Boolean(suara?.[nama]), kali)
  const frame = useCurrentFrame()
  const { fps, durationInFrames } = useVideoConfig()
  const detik = frame / fps
  const w = useMemo(() => garisWaktu(naskah, kataAsli), [naskah, kataAsli])
  // Subtitle naik dari zona bawah di shot yang label Pelukisnya jatuh di sana (QC VID-44).
  const atasSubtitle = useMemo(() => posisiSubtitle(naskah, lukisan), [naskah, lukisan])
  const cari = w.batas.findIndex((b) => detik >= b.mulai && detik < b.selesai)
  const ditampilkan = cari === -1 ? naskah.shot.length - 1 : cari
  const shot = naskah.shot[ditampilkan]
  const b = w.batas[ditampilkan]
  const t = detik - b.mulai
  const lama = b.selesai - b.mulai
  const kataShot = w.kata.filter((k) => k.shot === ditampilkan).map((k) => ({ ...k, mulai: k.mulai - b.mulai, selesai: k.selesai - b.mulai }))
  let iHud = ditampilkan
  while (iHud > 0 && !naskah.shot[iHud].hud) iHud--
  const hud = naskah.shot[iHud].hud
  const tHud = detik - w.batas[iHud].mulai
  const dalamJeda = w.iKeputusan >= 0 && detik >= w.potong && detik < w.potong + w.jeda
  const iJawaban = naskah.shot.findIndex((s, n) => n > w.iKeputusan && s.peran === 'jawaban')
  const sisipan = adaSisipan(naskah, ditampilkan, lama, iJawaban, lukisan)
  // Pergantian shot: gambar shot sebelumnya memudar di atas shot baru (silang), bukan potong keras.
  const SILANG = 0.3
  const iLalu = ditampilkan - 1
  const silangLalu = iLalu >= 0 && !sisipan && t < SILANG && !dalamJeda ? 1 - halus(t / SILANG) : 0
  const tutupSisipan = sisipan && t < SISIPAN
  // Kilat krem singkat saat pindah tempat, menutupi potongan antar-latar.
  const sebelumnya = naskah.shot[ditampilkan - 1]
  const gantiSet = ditampilkan > 0 && !!sebelumnya && (sebelumnya.set !== shot.set || sebelumnya.varian !== shot.varian)
  const kilat = interpolate(sisipan ? t - SISIPAN : t, [0, 0.18], [0.45, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) * (sisipan && t < SISIPAN ? 0 : 1)
  const adaBahaya = naskah.shot.some((s) => s.bahaya > 0)
  const awalPenutup = durationInFrames - Math.round(PENUTUP_DETIK * fps)

  // Campuran suara (file musik ~-17 dBFS, suasana ~-25 dBFS, narasi sudah diolah ke -18 dBFS):
  // musik kecil saja, sekitar 22 dB di bawah narasi saat bicara dan 16 dB di jeda (lihat MUSIK di efek.ts);
  // suasana tipis di bawah semuanya; efek mengikuti perannya (volumeEfek).
  // "bicara" = 0..1 per frame, dihaluskan (turun cepat, naik pelan) supaya ducking tidak terdengar memompa.
  const campur = useMemo(() => {
    const bicara = new Float32Array(durationInFrames)
    for (const k of w.kata) for (let f = Math.max(0, Math.floor((k.mulai - 0.1) * fps)); f < Math.min(durationInFrames, Math.ceil((k.selesai + 0.3) * fps)); f++) bicara[f] = 1
    const halus = new Float32Array(durationInFrames)
    let b = 0
    for (let f = 0; f < durationInFrames; f++) {
      b += (bicara[f] - b) * (bicara[f] > b ? 0.4 : 0.07)
      halus[f] = b
    }
    const puncak = Number.isFinite(w.potong) ? w.potong : w.akhirBicara
    const musik = new Float32Array(durationInFrames)
    const suasana = new Float32Array(durationInFrames)
    let v = 0
    for (let f = 0; f < durationInFrames; f++) {
      // Musik makin penuh menjelang keputusan.
      const bangun = 0.85 + 0.3 * Math.min(1, f / Math.max(1, puncak * fps))
      let target = (audio ? MUSIK.jeda - (MUSIK.jeda - MUSIK.bicara) * halus[f] : MUSIK.jeda) * bangun
      const jeda = w.iKeputusan >= 0 && f >= w.potong * fps && f < (w.potong + w.jeda) * fps
      if (jeda) target = 0.05
      // Kartu penutup harus jelas lebih pelan dari narasi (QC: minimal 3 dB di bawah).
      if (f >= awalPenutup) target = MUSIK.penutup
      v += (target - v) * (target < v ? 0.3 : 0.08)
      musik[f] = v * Math.min(1, f / 8) * Math.min(1, (durationInFrames - f) / 20)
      suasana[f] = f >= awalPenutup ? 0 : jeda ? 0.16 : 0.24 - 0.12 * halus[f]
    }
    return { musik, suasana }
  }, [w, durationInFrames, fps, audio, awalPenutup])
  const ambil = (arr: Float32Array, f: number) => arr[Math.max(0, Math.min(durationInFrames - 1, Math.round(f)))]

  // Suasana bersambung: shot berurutan dengan suasana sama memakai satu loop yang tidak putus,
  // dan pergantian suasana dipudar silang 0,4 detik (dulu tiap shot mulai ulang dan terdengar patah-patah).
  const suasanaRun = useMemo(() => {
    const run: { file: string; dari: number; sampai: number }[] = []
    w.batas.forEach((bt, n) => {
      const file = suasanaSuara(naskah.shot[n])
      const dari = Math.round(bt.mulai * fps)
      const sampai = Math.min(awalPenutup, Math.round(bt.selesai * fps))
      const akhir = run.at(-1)
      if (akhir && akhir.file === file) akhir.sampai = sampai
      else run.push({ file, dari, sampai })
    })
    return run
  }, [w, naskah, fps, awalPenutup])
  const silang = Math.round(0.4 * fps)

  return (
    <AbsoluteFill style={{ backgroundColor: '#1A1512' }}>
      <Panggung naskah={naskah} i={ditampilkan} t={t} lama={lama} frame={frame} kataShot={kataShot} tMasuk={sisipan ? t - SISIPAN : t} lukisan={lukisan?.[ditampilkan]} />
      {silangLalu > 0 ? (
        <AbsoluteFill style={{ opacity: silangLalu }}>
          <Panggung naskah={naskah} i={iLalu} t={detik - w.batas[iLalu].mulai} lama={w.batas[iLalu].selesai - w.batas[iLalu].mulai} frame={frame} kataShot={w.kata.filter((k) => k.shot === iLalu).map((k) => ({ ...k, mulai: k.mulai - w.batas[iLalu].mulai, selesai: k.selesai - w.batas[iLalu].mulai }))} tMasuk={detik - w.batas[iLalu].mulai} lukisan={lukisan?.[iLalu]} />
        </AbsoluteFill>
      ) : null}
      {sisipan && t < SISIPAN ? <SisipanBenda benda={shot.benda!} t={t} frame={frame} /> : null}
      {gantiSet && kilat > 0 && sisipan ? <AbsoluteFill style={{ backgroundColor: '#FFF6E0', opacity: kilat }} /> : null}
      {ditampilkan === 0 && naskah.hook_layar ? <Hook teks={naskah.hook_layar} t={t} lama={lama} /> : null}
      {hud && !dalamJeda && ditampilkan !== 0 && !tutupSisipan ? <Hud hud={hud} t={tHud} /> : null}
      {hud && ditampilkan === 0 && t > lama * 0.4 ? <Hud hud={hud} t={t - lama * 0.4} /> : null}
      {adaBahaya && !dalamJeda && !tutupSisipan ? <MeterBahaya nilai={shot.bahaya} frame={frame} /> : null}
      {shot.fakta && ditampilkan !== 0 && !dalamJeda && !tutupSisipan && !(ditampilkan === iJawaban && t < 2.2) ? <KartuFakta fakta={shot.fakta} t={ditampilkan === iJawaban ? t - 2.0 : t} /> : null}
      {shot.angka && !dalamJeda && !tutupSisipan ? <Penghitung angka={shot.angka} t={t} lama={lama} atas={ditampilkan === 0 || shot.fakta ? 560 : 330} /> : null}
      {ditampilkan === iJawaban && iJawaban >= 0 ? <StempelJawaban naskah={naskah} t={t} /> : null}
      {dalamJeda ? <LayarTebakan naskah={naskah} t={detik - w.potong} /> : <Subtitle kata={w.kata} detik={detik} atas={atasSubtitle} />}
      <Watermark total={durationInFrames} />
      <Penutup total={durationInFrames} handle={handle} w={{ latar: '#F3E7CF', tinta: TINTA, aksen: MERAH_MEREK, tintaAksen: '#FFFFFF' }} pertanyaan={naskah.pertanyaan} />

      {/* Narasi: dipotong di akhir shot keputusan, dilanjutkan setelah jeda tebakan. */}
      {audio ? (
        w.iKeputusan >= 0 ? (
          <>
            <Sequence from={0} durationInFrames={Math.ceil(w.potong * fps)} layout="none">
              <Audio src={staticFile(audio)} />
            </Sequence>
            <Sequence from={Math.round((w.potong + w.jeda) * fps)} layout="none">
              <Audio src={staticFile(audio)} trimBefore={Math.round(w.potong * fps)} />
            </Sequence>
          </>
        ) : (
          <Audio src={staticFile(audio)} />
        )
      ) : null}
      <Audio src={staticFile(musik ?? `sfx/${fileMusik(naskah.musik, temaDari(naskah))}.wav`)} volume={(f) => ambil(campur.musik, f)} loop />
      {suasanaRun.map((r, n) => {
        const dari = Math.max(0, r.dari - (n > 0 ? silang : 0))
        const lama = r.sampai - dari + (n < suasanaRun.length - 1 ? silang : 0)
        if (lama < 2) return null
        return (
          <Sequence key={`s${n}`} from={dari} durationInFrames={lama} layout="none">
            <Audio src={sf(r.file)} loop volume={(f) => ambil(campur.suasana, dari + f) * Math.min(1, f / silang) * Math.min(1, (lama - f) / silang)} />
          </Sequence>
        )
      })}
      {/* Efek di awal shot. */}
      {w.batas.map((bt, n) => {
        const s = naskah.shot[n]
        const efek = efekShot(s, naskah.shot[n - 1], temaDari(naskah))
        const dari = Math.round(bt.mulai * fps)
        const sampai = Math.min(awalPenutup, Math.round(bt.selesai * fps))
        if (sampai - dari < 2) return null
        return (
          <Sequence key={n} from={dari} durationInFrames={sampai - dari} layout="none">
            {efek ? <Audio src={sf(efek)} volume={ve(efek)} /> : null}
            {s.hud && (n === 0 || JSON.stringify(s.hud) !== JSON.stringify(naskah.shot[n - 1]?.hud)) ? <Audio src={sf('ketik')} volume={ve('ketik', 0.7)} /> : null}
            {adaSisipan(naskah, n, bt.selesai - bt.mulai, iJawaban, lukisan) ? (
              <>
                <Audio src={sf('pop')} volume={ve('pop')} />
                <Sequence from={Math.round(SISIPAN * fps) - 3} layout="none"><Audio src={sf('swipe')} volume={ve('swipe')} /></Sequence>
              </>
            ) : null}
            {s.fakta && n !== 0 ? <Sequence from={8} layout="none"><Audio src={sf('swipe')} volume={ve('swipe')} /></Sequence> : null}
            {s.tokoh.some((x) => x.gerak === 'lari' || x.gerak === 'jalan') ? <Audio src={sf('langkah')} volume={ve('langkah', 0.6)} loop /> : null}
          </Sequence>
        )
      })}
      {/* Hitung mundur: naik sebelum jeda, dentum, detak tiap detik, lalu jawaban. */}
      {w.iKeputusan >= 0 ? (
        <>
          <Sequence from={Math.max(0, Math.round((w.potong - 1.2) * fps))} layout="none"><Audio src={sf('naik')} volume={ve('naik')} /></Sequence>
          <Sequence from={Math.round(w.potong * fps)} layout="none"><Audio src={sf('dun')} volume={ve('dun')} /></Sequence>
          {[0, 1, 2].map((n) => (
            <Sequence key={n} from={Math.round((w.potong + (n * w.jeda) / 3 + 0.05) * fps)} layout="none"><Audio src={sf('tik')} volume={ve('tik')} /></Sequence>
          ))}
          {iJawaban >= 0 ? (
            <Sequence from={Math.round(w.batas[iJawaban].mulai * fps)} layout="none">
              <Audio src={sf('dentum')} volume={ve('dentum')} />
              <Audio src={sf('ding')} volume={ve('ding')} />
            </Sequence>
          ) : null}
        </>
      ) : null}
    </AbsoluteFill>
  )
}
