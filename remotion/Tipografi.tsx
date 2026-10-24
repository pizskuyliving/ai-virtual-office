import { AbsoluteFill, Audio, Img, interpolate, random, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import './font'
import { bukaMulut, waktuAdegan } from './Kartun'
import { buatGaya, buatPalet, type Palet } from './gaya'
import { volumeMusik } from './musik'
import { Penutup, Watermark } from './Penutup'
import { jadwalPeraga, Peraga, type EfekPeraga } from './Peraga'
import { Tokoh } from './Tokoh'
import type { Adegan, Kata, PropsShort } from './tipe'
import type { z } from 'zod'

// Gaya tipografi: teks besar adalah visual utamanya. Kata-kata muncul baris demi baris tepat saat
// diucapkan, alat peraga UI di tengah, latar satu warna, tokoh kita kecil di pojok sebagai narator,
// caption mini di bawah, dan efek suara kecil sekitar satu per detik.

type A = z.infer<typeof Adegan>
const jepit = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const halus = (t: number) => 1 - (1 - t) ** 3
const bersih = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

const KIRI = 70
const ATAS_TEKS = 230
const MAKS_TINGGI_TEKS = 520
/** Peraga menempel di bawah blok teks, tapi tetap di antara dua batas ini supaya tidak menabrak avatar. */
/** Avatar + caption mini di bawah, masih di atas area judul/tombol Shorts (sekitar 1660 ke bawah). */
const AVATAR_ATAS = 1410
const PERAGA_MIN = 560
const PERAGA_MAKS = 740
const KELUAR = 7
const LAMA_REAKSI = 24
/** Frame mulai animasi untuk elemen yang harus sudah utuh di frame 0 (animasi selesai sebelum video mulai). */
const SUDAH_TAMPIL = -30
const REAKSI = ['WAIT, WHAT?!', 'NO WAY.', 'SERIOUSLY?!', 'WILD.', 'HOLD ON.']

type Token = { teks: string; tekan: boolean; besar: boolean }
/** ukuran = tinggi huruf besar di baris ini, kecil = ukuran kata-kata huruf kecil (serif). */
type Baris = { token: Token[]; besar: boolean; ukuran: number; kecil: number }

/**
 * "the STRONGEST glue", "*FAILED*" -> token per kata. Kata KAPITAL tampil besar (Anton), kata huruf kecil
 * tampil kecil (serif), boleh campur dalam satu baris seperti gaya referensi.
 */
/** Tinggi satu baris termasuk jarak ke baris berikutnya (ruang untuk denyut kata yang ditekankan). */
const tinggiBaris = (b: { besar: boolean; ukuran: number; kecil: number }) => (b.besar ? Math.max(b.ukuran * 1.1, b.kecil * 1.2) : b.kecil * 1.25)

function susunBaris(layar: string[]): Baris[] {
  const baris = layar.map((l) => {
    const token = l
      .split(/\s+/)
      .filter(Boolean)
      .map((k) => {
        const teks = k.replace(/\*/g, '')
        const huruf = teks.replace(/[^A-Za-z]/g, '')
        const besar = (huruf.length >= 2 && huruf === huruf.toUpperCase()) || (/^\d/.test(teks) && /[A-Z]{2}/.test(l))
        return { teks, tekan: /\*/.test(k), besar }
      })
    const hurufBesar = token.filter((t) => t.besar).reduce((n, t) => n + t.teks.length + 1, 0)
    const hurufKecil = token.filter((t) => !t.besar).reduce((n, t) => n + t.teks.length + 1, 0)
    // Lebar huruf Anton kira-kira 0,46 kali ukurannya, serif kira-kira 0,4. Satu baris harus muat di lebar 940.
    const kecil = Math.max(56, Math.min(78, hurufKecil ? 940 / (hurufKecil * 0.4) : 78))
    const sisa = 940 - hurufKecil * 0.4 * kecil
    const ukuran = hurufBesar ? Math.max(70, Math.min(176, sisa / (Math.max(4, hurufBesar) * 0.46))) : kecil
    return { token, besar: hurufBesar > 0, ukuran, kecil }
  })
  const tinggi = baris.reduce((n, b) => n + tinggiBaris(b), 0)
  const skala = tinggi > MAKS_TINGGI_TEKS ? MAKS_TINGGI_TEKS / tinggi : 1
  return baris.map((b) => ({ ...b, ukuran: Math.round(b.ukuran * skala), kecil: Math.round(b.kecil * Math.max(0.85, skala)) }))
}

/** Frame (relatif adegan) saat kata pertama tiap baris diucapkan. Kalau tidak ketemu, dibagi rata. */
function waktuBaris(baris: Baris[], kata: Kata[], dari: number, fps: number, lama: number, palingAwal: number) {
  let j = 0
  let lalu = -99
  return baris.map((b, i) => {
    const cari = bersih(b.token[0]?.teks ?? '')
    let f: number | null = null
    for (let k = j; k < kata.length && cari; k++) {
      const w = bersih(kata[k].kata)
      if (w === cari || (cari.length > 3 && w.startsWith(cari.slice(0, 4)))) {
        f = Math.round(kata[k].mulai * fps) - dari
        j = k + 1
        break
      }
    }
    if (f === null) f = Math.round((i / baris.length) * lama * 0.55) + 4
    // baris pertama langsung tampil di awal adegan supaya layar tidak pernah kosong
    if (i === 0) f = Math.min(f, 3)
    f = Math.max(f, lalu + 5, palingAwal)
    lalu = f
    return f
  })
}

/** Frame saat kata yang ditekankan diucapkan, untuk denyut kecil di kata itu. */
function waktuKata(teks: string, kata: Kata[], dari: number, fps: number) {
  const k = kata.find((w) => bersih(w.kata) === bersih(teks))
  return k ? Math.round(k.mulai * fps) - dari : null
}

type Rencana = { a: A; n: number; foto: string | null; dari: number; lama: number; kata: Kata[]; baris: Baris[]; mulaiBaris: number[]; mulaiPeraga: number; reaksi: string | null; sapu: boolean; kunci: string }

function rencanakan(naskah: PropsShort['naskah'], kata: Kata[], fps: number, total: number, gambar: PropsShort['gambar']): Rencana[] {
  const mulai = waktuAdegan(naskah.adegan, kata)
  // Kartu reaksi layar penuh hanya sekali: adegan "kejutan" pertama setelah pembuka.
  const reaksiKe = naskah.adegan.findIndex((a, n) => n > 0 && a.suasana === 'kejutan')
  let i = 0
  return naskah.adegan.map((a, n) => {
    const dari = Math.round(mulai[n] * fps)
    const sampai = n + 1 < mulai.length ? Math.round(mulai[n + 1] * fps) : total
    const lama = Math.max(1, sampai - dari)
    const jumlah = a.narasi.trim().split(/\s+/).length
    const kataIni = kata.slice(i, i + jumlah)
    i += jumlah
    const kunci = `${naskah.judul}|${n}`
    const reaksi = n === reaksiKe ? REAKSI[Math.floor(random(`${kunci}r`) * REAKSI.length)] : null
    const baris = susunBaris(a.layar?.length ? a.layar : [a.teks_layar ?? ''])
    // Adegan pertama (hook): semua tulisan, peraga, dan foto sudah utuh di frame 0. Di feed Shorts orang
    // memutuskan menggeser dalam 1 detik pertama, jadi frame awal harus langsung terbaca tanpa suara.
    // Animasi dimulai "sebelum" video (frame negatif) supaya di frame 0 semuanya sudah di tempatnya.
    const mulaiBaris = n === 0 ? baris.map(() => SUDAH_TAMPIL) : waktuBaris(baris, kataIni, dari, fps, lama, reaksi ? LAMA_REAKSI - 2 : 0)
    // Adegan lain: peraga dan foto muncul bersama baris kedua, tapi paling lambat 1 detik setelah adegan mulai
    // supaya bagian tengah layar tidak kosong lama saat narasi adegan panjang.
    const mulaiPeraga = n === 0 ? SUDAH_TAMPIL - 10 : Math.min(Math.max(mulaiBaris[1] ?? 12, 10), 30, Math.max(10, lama - 40))
    return { a, n, foto: gambar?.[n] ?? null, dari, lama, kata: kataIni, baris, mulaiBaris, mulaiPeraga, reaksi, sapu: n > 0 && !reaksi && n % 3 === 0, kunci }
  })
}

export const Tipografi = ({ naskah, audio, kata, durasi, gambar, channel }: PropsShort) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const total = Math.ceil(durasi * fps)
  const p = buatPalet(naskah.judul)
  const rencana = rencanakan(naskah, kata, fps, total, gambar)
  const musik = naskah.musik ?? 'santai'

  return (
    <AbsoluteFill style={{ backgroundColor: p.latar, overflow: 'hidden' }}>
      <Kisi p={p} />
      {rencana.map((r) => (
        <Sequence key={r.n} from={r.dari} durationInFrames={r.lama}>
          <Layar r={r} p={p} terakhir={r.n === rencana.length - 1} />
          <SuaraLayar r={r} />
        </Sequence>
      ))}
      <Narator naskah={naskah} rencana={rencana} kata={kata} p={p} />
      <CaptionMini kata={kata} p={p} />
      <Watermark total={total} />
      <Penutup total={total} pertanyaan={naskah.pertanyaan} handle={channel?.handle ?? '@brainbites60s'} w={p} />
      <div style={{ position: 'absolute', left: 0, top: 0, height: 12, width: `${(frame / Math.max(1, total)) * 100}%`, background: p.aksen }} />
      {audio ? <Audio src={staticFile(audio)} /> : null}
      {/* Musik pelan di bawah narasi, sedikit naik di jeda: suasana tetap dibangun terutama oleh efek suara. */}
      <Audio src={staticFile(`sfx/musik-${musik}.wav`)} loop volume={volumeMusik(kata, fps, total, 0.05, 0.09)} />
    </AbsoluteFill>
  )
}

/** Kisi halus di latar supaya warna polos tidak terasa datar. */
const Kisi = ({ p }: { p: Palet }) => (
  <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0, opacity: 0.07 }}>
    <defs>
      <pattern id="kisi" width={90} height={90} patternUnits="userSpaceOnUse">
        <path d="M90 0 L0 0 0 90" fill="none" stroke={p.tinta} strokeWidth={2} />
      </pattern>
    </defs>
    <rect width={1080} height={1920} fill="url(#kisi)" />
  </svg>
)

const Layar = ({ r, p, terakhir }: { r: Rencana; p: Palet; terakhir: boolean }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const keluar = terakhir ? 0 : halus(interpolate(frame, [r.lama - KELUAR, r.lama], [0, 1], jepit))
  const raksasa = (r.a.teks_layar || r.baris.flatMap((b) => b.token.map((t) => t.teks)).join(' '))
    .split(/\s+/)
    .reduce((a, k) => (k.length > a.length ? k : a), '')
    .replace(/[^A-Za-z0-9']/g, '')
    .toUpperCase()

  let y = ATAS_TEKS
  const posisi = r.baris.map((b) => {
    const atas = y
    y += tinggiBaris(b)
    return atas
  })
  const atasPeraga = Math.min(PERAGA_MAKS, Math.max(PERAGA_MIN, y + 50))

  return (
    <AbsoluteFill>
      {/* kata raksasa samar di latar, bergeser pelan */}
      <div style={{ position: 'absolute', left: 40 - frame * 0.6, top: 820, fontFamily: 'Anton', fontSize: 430, lineHeight: 1, color: p.tinta, opacity: 0.07 * (1 - keluar), whiteSpace: 'nowrap', letterSpacing: 6 }}>{raksasa}</div>

      {/* Kamera tidak pernah diam: zoom pelan ke arah yang bergantian tiap adegan. */}
      <AbsoluteFill style={{ transform: `translateY(${-70 * keluar}px) scale(${1 + 0.045 * Math.min(1, frame / Math.max(1, r.lama))})`, transformOrigin: r.n % 2 ? '30% 40%' : '70% 45%', opacity: 1 - keluar }}>
        {r.baris.map((b, i) => (
          <BarisTeks key={i} b={b} atas={posisi[i]} mulai={r.mulaiBaris[i]} p={p} r={r} fps={fps} />
        ))}
        {/* Ada foto: peraga mengecil ke kiri atas, foto di kanan bawah, saling menumpuk seperti kolase. */}
        <div style={{ position: 'absolute', left: r.foto ? 30 : 90, top: atasPeraga, transform: r.foto ? 'scale(0.68)' : undefined, transformOrigin: 'left top' }}>
          <Sequence from={r.mulaiPeraga} layout="none">
            <Peraga jenis={r.a.peraga ?? 'ikon'} isi={r.a.peraga_isi ?? ''} emoji={r.a.properti} p={p} kunci={r.kunci} />
          </Sequence>
        </div>
        {r.foto ? (
          <Sequence from={r.mulaiPeraga + 8} layout="none">
            <KartuFoto src={r.foto} atas={atasPeraga + 150} miring={r.n % 2 ? -3.5 : 3.5} p={p} />
          </Sequence>
        ) : null}
        <IkonMelayang ikon={r.a.ikon ?? []} atas={atasPeraga} adaFoto={Boolean(r.foto)} mulai={r.mulaiPeraga + 4} kunci={r.kunci} />
        {labelTahun(r.a) ? <Tahun teks={labelTahun(r.a)} p={p} mulai={r.n === 0 ? SUDAH_TAMPIL : Math.max(4, (r.reaksi ? LAMA_REAKSI : 0) + 4)} /> : null}
      </AbsoluteFill>

      {r.sapu ? <Sapuan p={p} /> : null}
      {r.reaksi ? <KartuReaksi teks={r.reaksi} p={p} /> : null}
    </AbsoluteFill>
  )
}

const BarisTeks = ({ b, atas, mulai, p, r, fps }: { b: Baris; atas: number; mulai: number; p: Palet; r: Rencana; fps: number }) => {
  const frame = useCurrentFrame()
  let huruf = 0
  return (
    <div style={{ position: 'absolute', left: KIRI, right: 70, top: atas, display: 'flex', flexWrap: 'wrap', gap: `0 ${b.besar ? b.ukuran * 0.18 : b.kecil * 0.25}px`, alignItems: 'baseline' }}>
      {b.token.map((t, i) => {
        const warna = t.tekan ? p.aksen : p.tinta
        const saat = t.tekan ? waktuKata(t.teks, r.kata, r.dari, fps) : null
        const denyut = saat !== null && frame >= saat ? Math.exp(-(frame - saat) / 5) : 0
        if (!t.besar) {
          // kata kecil: geser masuk dari kiri, satu per satu
          const m = spring({ frame: frame - mulai - i * 2, fps, config: { damping: 14, stiffness: 180 } })
          return (
            <span key={i} style={{ fontFamily: 'Instrument Serif', fontSize: b.kecil, lineHeight: 1.2, color: warna, opacity: m, transform: `translateX(${(1 - m) * -30}px)`, display: 'inline-block' }}>
              {t.teks}
            </span>
          )
        }
        // kata besar: huruf demi huruf naik dari bawah sambil miring, lalu memantul ke tempatnya
        return (
          <span key={i} style={{ display: 'inline-block', whiteSpace: 'nowrap', transform: `scale(${1 + denyut * 0.1}) rotate(${denyut * -2}deg)`, transformOrigin: 'left center', position: 'relative' }}>
            {t.tekan ? <span style={{ position: 'absolute', left: -8, right: -8, bottom: b.ukuran * 0.06, height: b.ukuran * 0.16, background: p.aksen, opacity: 0.35, transform: `scaleX(${interpolate(frame - mulai, [6, 16], [0, 1], jepit)})`, transformOrigin: 'left' }} /> : null}
            {[...t.teks].map((c, j) => {
              const m = spring({ frame: frame - mulai - (huruf + j) * 1.1, fps, config: { damping: 11, stiffness: 210 } })
              if (j === t.teks.length - 1) huruf += t.teks.length + 1
              return (
                <span key={j} style={{ display: 'inline-block', fontFamily: 'Anton', fontSize: b.ukuran, lineHeight: 1.02, color: warna, opacity: Math.min(1, m * 2), transform: `translateY(${(1 - m) * b.ukuran * 0.55}px) rotate(${(1 - m) * 14}deg)`, textShadow: p.nama === 'krem' ? 'none' : '0 6px 0 rgba(0,0,0,0.18)' }}>
                  {c}
                </span>
              )
            })}
          </span>
        )
      })}
    </div>
  )
}

/** Label tahun ikut tahun yang tertulis di layar adegan ini, supaya tidak pernah bertentangan (lapis pengaman kedua). */
function labelTahun(a: A) {
  const diLayar: string[] = (a.layar ?? []).join(' ').match(/\b(1[0-9]{3}|20[0-9]{2})\b/g) ?? []
  const t = (a.tahun ?? '').trim()
  return diLayar.length && !diLayar.includes(t) ? (diLayar[0] ?? t) : t
}

/** Foto asli topik (Wikimedia) dalam bingkai putih, meluncur dari kanan lalu zoom pelan di dalam bingkai. */
const KartuFoto = ({ src, atas, miring, p }: { src: string; atas: number; miring: number; p: Palet }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const m = spring({ frame, fps, config: { damping: 13, stiffness: 120 } })
  const zoom = 1.04 + frame * 0.0012
  return (
    <div style={{ position: 'absolute', right: 46, top: atas, width: 480, padding: '18px 18px 0', background: '#FFFFFF', borderRadius: 10, boxShadow: '0 18px 0 rgba(0,0,0,0.22)', border: `5px solid ${p.nama === 'hitam' ? '#F2F2F2' : '#151515'}`, transform: `translateX(${(1 - m) * 620}px) rotate(${miring * m + (1 - m) * 14}deg)` }}>
      <div style={{ width: '100%', height: 340, overflow: 'hidden', borderRadius: 4, background: '#DDD' }}>
        <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})` }} />
      </div>
      <div style={{ height: 50, display: 'flex', alignItems: 'center', fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 20, color: '#555', letterSpacing: 1 }}>{/foto|\/wm\d/.test(src) ? 'REAL PHOTO' : 'AI ILLUSTRATION'}</div>
    </div>
  )
}

/** 1-3 emoji kecil yang muncul bergantian lalu melayang naik-turun di ruang kosong. */
const IkonMelayang = ({ ikon, atas, adaFoto, mulai, kunci }: { ikon: string[]; atas: number; adaFoto: boolean; mulai: number; kunci: string }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  // Tempat kosong berbeda tergantung ada foto atau tidak (lihat susunan di Layar).
  const tempat = adaFoto
    ? [{ x: 90, y: atas + 380 }, { x: 300, y: atas + 500 }, { x: 900, y: atas - 80 }]
    : [{ x: 120, y: atas + 530 }, { x: 860, y: atas + 560 }, { x: 900, y: atas - 80 }]
  return (
    <>
      {ikon.slice(0, 3).map((e, i) => {
        const m = spring({ frame: frame - mulai - i * 7, fps, config: { damping: 9, stiffness: 170 } })
        const ayun = Math.sin((frame + i * 20) / 14) * 12
        const putar = (random(`${kunci}i${i}`) - 0.5) * 30
        return (
          <div key={i} style={{ position: 'absolute', left: tempat[i].x, top: tempat[i].y + ayun, fontSize: i === 2 ? 80 : 110, lineHeight: 1, transform: `scale(${m}) rotate(${putar + Math.sin(frame / 20 + i) * 6}deg)`, filter: 'drop-shadow(0 8px 0 rgba(0,0,0,0.18))' }}>
            {e}
          </div>
        )
      })}
    </>
  )
}

/** Tahun sebagai label kotak kecil di kanan atas teks. */
const Tahun = ({ teks, p, mulai }: { teks: string; p: Palet; mulai: number }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const m = spring({ frame: frame - mulai, fps, config: { damping: 10 } })
  return (
    <div style={{ position: 'absolute', right: 150, top: 100, padding: '6px 18px', background: p.tinta, color: p.latar, fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 40, borderRadius: 8, transform: `scale(${m}) rotate(${-4 * m}deg)` }}>{teks}</div>
  )
}

/** Panel warna aksen menyapu layar sebagai tanda babak baru. */
const Sapuan = ({ p }: { p: Palet }) => {
  const frame = useCurrentFrame()
  // Panel warna lewat dari kiri ke kanan lalu hilang: masuk menutup layar (0-8), keluar ke kanan (8-16).
  if (frame > 16) return null
  const x = interpolate(frame, [0, 16], [-1300, 1300], { ...jepit, easing: (t) => t * t * (3 - 2 * t) })
  return <div style={{ position: 'absolute', top: -100, bottom: -100, left: x, width: 1180, background: p.aksen, transform: 'skewX(-8deg)' }} />
}

/** Kartu reaksi layar penuh untuk fakta paling mengejutkan, sekali per video. */
const KartuReaksi = ({ teks, p }: { teks: string; p: Palet }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  if (frame >= LAMA_REAKSI) return null
  const keluar = interpolate(frame, [LAMA_REAKSI - 5, LAMA_REAKSI], [0, 1], jepit)
  const getar = frame < 8 ? (random(`reaksi${frame}`) - 0.5) * 24 : 0
  return (
    <AbsoluteFill style={{ background: p.aksen, transform: `translateY(${-1920 * halus(keluar)}px)`, justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', width: 960, transform: `translateX(${getar}px) rotate(-4deg)` }}>
        {[...teks].map((c, i) => {
          const m = spring({ frame: frame - i * 0.8, fps, config: { damping: 9, stiffness: 240 } })
          return (
            <span key={i} style={{ display: 'inline-block', whiteSpace: 'pre', fontFamily: 'Anton', fontSize: teks.length > 9 ? 170 : 220, color: p.tintaAksen, transform: `translateY(${(1 - m) * 160}px) scale(${0.6 + 0.4 * m})` }}>
              {c}
            </span>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}

/** Tokoh kita sebagai narator kecil di pojok kiri bawah. Ekspresinya ikut pose adegan. */
const Narator = ({ naskah, rencana, kata, p }: { naskah: PropsShort['naskah']; rencana: Rencana[]; kata: Kata[]; p: Palet }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const gaya = buatGaya(naskah.judul, naskah.adegan)
  const ke = Math.max(0, rencana.findLastIndex((r) => frame >= r.dari))
  const r = rencana[ke]
  const sebelum = rencana[Math.max(0, ke - 1)]
  const m = spring({ frame: frame - SUDAH_TAMPIL, fps, config: { damping: 11 } })
  const lonjak = Math.exp(-Math.max(0, frame - r.dari) / 5) * (ke > 0 ? 14 : 0)
  return (
    <div style={{ position: 'absolute', left: 48, top: AVATAR_ATAS - lonjak, width: 230, height: 230, borderRadius: 999, background: p.aksen, border: `7px solid ${p.nama === 'hitam' ? '#F2F2F2' : '#151515'}`, overflow: 'hidden', transform: `scale(${m})` }}>
      <svg viewBox="340 560 400 400" width={216} height={216} style={{ position: 'absolute', left: 0, top: 4 }}>
        <Tokoh pose={r.a.pose} poseSebelum={sebelum.a.pose} gantiPada={r.dari + 1} x={540} y={1380} bicara={bukaMulut(kata, frame / fps)} masuk="diam" cermin={false} warna={gaya} kunci={naskah.judul} />
      </svg>
    </div>
  )
}

/** Subtitle: 3 kata sekaligus, huruf tebal besar, kata yang sedang diucapkan disorot. Potongan baru memantul masuk. */
const PER_POTONG = 3
const CaptionMini = ({ kata, p }: { kata: Kata[]; p: Palet }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  const aktif = kata.findIndex((k) => t >= k.mulai && t < k.selesai + 0.05)
  const terakhir = aktif >= 0 ? aktif : kata.findLastIndex((k) => k.mulai <= t)
  if (terakhir < 0) return null
  const awal = Math.floor(terakhir / PER_POTONG) * PER_POTONG
  const masuk = spring({ frame: frame - Math.round(kata[awal].mulai * fps), fps, config: { damping: 12, stiffness: 220 } })
  const gelap = p.nama === 'krem'
  return (
    <div style={{ position: 'absolute', left: 300, width: 640, top: AVATAR_ATAS + 46, display: 'flex', flexWrap: 'wrap', gap: '6px 10px', alignItems: 'center', transform: `scale(${0.85 + 0.15 * masuk})`, transformOrigin: 'left center' }}>
      {kata.slice(awal, awal + PER_POTONG).map((k, i) => {
        const sedang = awal + i === aktif
        return (
          <span key={i} style={{ padding: '4px 14px', borderRadius: 12, fontFamily: 'Poppins', fontWeight: 600, fontSize: 58, lineHeight: 1.15, background: sedang ? p.aksen : gelap ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.3)', color: sedang ? p.tintaAksen : p.tinta, opacity: awal + i > terakhir ? 0.5 : 1, transform: sedang ? 'translateY(-4px)' : undefined }}>
            {k.kata.replace(/[.,!?;:]+$/, '')}
          </span>
        )
      })}
    </div>
  )
}

/** Efek suara adegan: tiap baris muncul, kejadian di alat peraga, sapuan, dan kartu reaksi. */
const SuaraLayar = ({ r }: { r: Rencana }) => {
  const efek: EfekPeraga[] = [
    ...r.baris.map((b, i) => ({ frame: r.mulaiBaris[i], sfx: b.besar ? 'pop' : 'swipe', volume: b.besar ? 0.24 : 0.16 })),
    ...jadwalPeraga(r.a.peraga ?? 'ikon', r.a.peraga_isi ?? '').map((e) => ({ ...e, frame: e.frame + r.mulaiPeraga })),
    ...(r.foto ? [{ frame: r.mulaiPeraga + 8, sfx: 'swipe', volume: 0.22 }] : []),
    ...(r.sapu ? [{ frame: 0, sfx: 'whoosh', volume: 0.4 }] : []),
    // Hook: satu hentakan di frame 0 (efek baris dan peraga adegan ini terjadi sebelum video mulai).
    ...(r.n === 0 ? [{ frame: 0, sfx: 'pop', volume: 0.3 }] : []),
    ...(r.reaksi ? [{ frame: 0, sfx: 'boom', volume: 0.5 }, { frame: LAMA_REAKSI - 5, sfx: 'whoosh', volume: 0.35 }] : []),
  ].filter((e) => e.frame >= 0 && e.frame < r.lama)
  return (
    <>
      {efek.map((e, i) => (
        <Sequence key={i} from={e.frame} layout="none">
          <Audio src={staticFile(`sfx/${e.sfx}.wav`)} volume={e.volume} />
        </Sequence>
      ))}
    </>
  )
}
