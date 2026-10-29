import { AbsoluteFill, Audio, Img, interpolate, random, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Latar, LANTAI } from './Latar'
import { Tokoh } from './Tokoh'
import { MUSIK, volumeEfek } from './efek'
import { volumeMusik } from './musik'
import { Penutup, Watermark } from './Penutup'
import { buatGaya, type GayaAdegan, type GayaVideo, type Kamera, type Transisi } from './gaya'
import type { Adegan, Kata, POSE, PropsShort, SUASANA } from './tipe'
import type { z } from 'zod'

import './font'

const jepit = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const halus = (t: number) => 1 - (1 - t) ** 3
/** Lama transisi antar adegan (frame). Adegan baru menimpa adegan lama selama waktu ini. */
const TRANSISI = 10
const LUAR = new Set(['pantai', 'gunung', 'kota'])

/** Waktu mulai tiap adegan = waktu kata pertama narasinya. */
export function waktuAdegan(adegan: z.infer<typeof Adegan>[], kata: Kata[]) {
  let i = 0
  return adegan.map((a, n) => {
    const mulai = n === 0 ? 0 : (kata[i]?.mulai ?? 0)
    i += a.narasi.trim().split(/\s+/).length
    return mulai
  })
}

/** Seberapa lebar mulut terbuka pada detik t: mengikuti kata yang sedang diucapkan. */
export function bukaMulut(kata: Kata[], t: number) {
  const k = kata.find((w) => t >= w.mulai && t < w.selesai)
  if (!k) return 0
  const suku = Math.max(1, Math.round(k.kata.replace(/[^a-z]/gi, '').length / 3))
  const p = (t - k.mulai) / Math.max(0.05, k.selesai - k.mulai)
  return 0.25 + 0.75 * Math.abs(Math.sin(p * Math.PI * suku))
}

// Gaya lama: tokoh kartun di latar SVG. Dipakai untuk naskah lama yang belum punya kolom `layar`.
export const Kartun = ({ naskah, audio, kata, durasi, gambar, channel }: PropsShort) => {
  const { fps } = useVideoConfig()
  const mulai = waktuAdegan(naskah.adegan, kata)
  const total = Math.ceil(durasi * fps)
  const gaya = buatGaya(naskah.judul, naskah.adegan)
  const musik = naskah.musik ?? (gaya.adegan[0]?.suasana === 'misteri' ? 'misteri' : 'ceria')

  return (
    <AbsoluteFill style={{ backgroundColor: '#111' }}>
      {naskah.adegan.map((a, n) => {
        const dari = Math.round(mulai[n] * fps)
        const sampai = n + 1 < mulai.length ? Math.round(mulai[n + 1] * fps) + TRANSISI : total
        const lama = Math.max(1, sampai - dari)
        const potongan = buatPotongan(lama, `${naskah.judul}|${n}`, a.pose, n)
        return (
          <Sequence key={n} from={dari} durationInFrames={lama}>
            <Panggung adegan={a} gambar={typeof gambar?.[n] === 'string' ? (gambar[n] as string) : null} gaya={gaya} g={gaya.adegan[n]} n={n} kata={kata} dari={dari} potongan={potongan} />
            <EfekSuara adegan={a} g={gaya.adegan[n]} n={n} potongan={potongan} />
          </Sequence>
        )
      })}
      <Subtitle kata={kata} aksen={gaya.aksen} />
      <Kemajuan total={total} aksen={gaya.aksen} />
      <Watermark total={total} />
      <Penutup total={total} pertanyaan={naskah.pertanyaan} handle={channel?.handle ?? '@brainbites60s'} w={{ latar: '#151515', tinta: '#FFFFFF', aksen: gaya.aksen, tintaAksen: '#151515' }} />
      {audio ? <Audio src={staticFile(audio)} /> : null}
      <Audio src={staticFile(`sfx/musik-${musik}.wav`)} loop volume={volumeMusik(kata, fps, total, MUSIK.bicara, MUSIK.jeda)} />
    </AbsoluteFill>
  )
}

/** Efek suara yang menempel pada adegan: transisi, properti muncul, tahun, dan suasana. */
const EfekSuara = ({ adegan, g, n, potongan }: { adegan: z.infer<typeof Adegan>; g: GayaAdegan; n: number; potongan: Potongan[] }) => (
  <>
    {/* desir halus di tiap potongan kamera */}
    {potongan.slice(1).map((p, i) => (
      <Sequence key={i} from={p.mulai} layout="none">
        <Audio src={staticFile('sfx/whoosh.wav')} volume={volumeEfek('whoosh')} />
      </Sequence>
    ))}
    {n > 0 ? <Audio src={staticFile(g.transisi === 'lingkaran' ? 'sfx/pop.wav' : 'sfx/whoosh.wav')} volume={volumeEfek(g.transisi === 'lingkaran' ? 'pop' : 'whoosh')} /> : null}
    <Sequence from={6} layout="none">
      <Audio src={staticFile('sfx/pop.wav')} volume={volumeEfek('pop')} />
    </Sequence>
    {adegan.tahun ? (
      <Sequence from={11} layout="none">
        <Audio src={staticFile('sfx/klik.wav')} volume={volumeEfek('klik')} />
      </Sequence>
    ) : null}
    {g.suasana === 'kejutan' ? (
      <Sequence from={2} layout="none">
        <Audio src={staticFile('sfx/boom.wav')} volume={volumeEfek('boom')} />
      </Sequence>
    ) : null}
    {g.suasana === 'senang' || g.suasana === 'lucu' ? (
      <Sequence from={8} layout="none">
        <Audio src={staticFile('sfx/kilau.wav')} volume={volumeEfek('kilau')} />
      </Sequence>
    ) : null}
  </>
)

// ---------- potongan kamera di dalam adegan ----------
// Adegan 4-6 detik dipecah jadi beberapa "shot" 1,5-2,2 detik dengan bingkai berbeda,
// seperti video yang diedit: lebar, sedang, dekat wajah, fokus properti, miring.

type Bingkai = 'lebar' | 'sedang' | 'dekat' | 'properti' | 'miring'
export type Potongan = { mulai: number; bingkai: Bingkai; pose: (typeof POSE)[number]; geser: number }

// Pose pengganti yang masih sesuai makna pose dari naskah.
const POSE_LAIN: Record<(typeof POSE)[number], (typeof POSE)[number][]> = {
  kaget: ['kaget', 'menunjuk', 'berdiri'],
  berpikir: ['berpikir', 'berdiri', 'menunjuk'],
  menunjuk: ['menunjuk', 'berdiri', 'senang'],
  senang: ['senang', 'menunjuk', 'berdiri'],
  berdiri: ['berdiri', 'menunjuk', 'berpikir'],
}

function buatPotongan(lama: number, kunci: string, pose: (typeof POSE)[number], n: number): Potongan[] {
  const hasil: Potongan[] = [{ mulai: 0, bingkai: 'lebar', pose, geser: 0 }]
  // Shot pertama sedikit lebih lama supaya transisi dan tokoh masuk terlihat utuh.
  let t = (n === 0 ? 40 : 46) + Math.floor(random(`${kunci}a`) * 12)
  let geser = 0
  let i = 1
  while (lama - t > 34) {
    const r = (s: string) => random(`${kunci}${s}${i}`)
    const sebelum = hasil[hasil.length - 1]
    const calon: Bingkai[] = (['sedang', 'dekat', 'properti', 'lebar', 'miring'] as Bingkai[]).filter((b) => b !== sebelum.bingkai)
    const bingkai = calon[Math.floor(r('b') * calon.length)]
    // Kadang tokoh berjalan beberapa langkah ke arah tengah lalu kembali, jadi tidak pernah keluar layar.
    if (r('g') < 0.35) geser = geser === 0 ? 90 + Math.floor(r('a') * 50) : 0
    const daftar = POSE_LAIN[pose]
    hasil.push({ mulai: t, bingkai, pose: daftar[Math.floor(r('p') * daftar.length)], geser })
    t += 44 + Math.floor(r('l') * 22)
    i++
  }
  return hasil
}

/** Indeks shot yang sedang aktif pada frame ini. */
const shotKe = (potongan: Potongan[], frame: number) => potongan.findLastIndex((p) => frame >= p.mulai)

/** Kapan kata-kata dari teks layar diucapkan (frame relatif adegan), untuk penekanan. */
function waktuTekanan(teks: string, kata: Kata[], dari: number, lama: number, fps: number) {
  const bersih = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, '')
  const kunci = new Set(teks.split(/\s+/).map(bersih).filter((k) => k.length >= 3 || /\d/.test(k)))
  return kata
    .filter((k) => kunci.has(bersih(k.kata)))
    .map((k) => ({ frame: Math.round(k.mulai * fps) - dari, kata: bersih(k.kata) }))
    .filter((k) => k.frame >= 0 && k.frame < lama)
}

const denyut = (frame: number, saat: number[]) =>
  saat.reduce((m, e) => (frame >= e ? Math.max(m, Math.exp(-(frame - e) / 4.5)) : m), 0)

const REAKSI: Record<(typeof SUASANA)[number], string> = {
  kejutan: '❗',
  misteri: '❓',
  serius: '💡',
  lucu: '😂',
  tenang: '✨',
  senang: '🎉',
}

function nilaiKamera(jenis: Kamera, frame: number, fps: number, durasi: number, kunci: string, kejutan: boolean) {
  const t = interpolate(frame, [0, Math.max(durasi, 45)], [0, 1], jepit)
  const arah = random(kunci) > 0.5 ? 1 : -1
  let s = 1
  let x = 0
  let rot = 0
  if (jenis === 'tinju') s = 1.04 + 0.2 * (1 - spring({ frame, fps, config: { damping: 14 } })) + t * 0.05
  if (jenis === 'zoom-masuk') s = 1.0 + t * 0.13
  if (jenis === 'zoom-keluar') s = 1.15 - t * 0.12
  if (jenis === 'geser') {
    s = 1.1
    x = arah * (t * 90 - 45)
  }
  if (jenis === 'goyang') {
    s = 1.06 + Math.sin(frame / 12) * 0.015
    rot = Math.sin(frame / 20) * 1.2
  }
  // Guncangan singkat untuk fakta mengejutkan.
  const guncang = kejutan ? interpolate(frame, [0, 10], [1, 0], jepit) : 0
  const gx = guncang * (random(`${kunci}gx${frame}`) - 0.5) * 34
  const gy = guncang * (random(`${kunci}gy${frame}`) - 0.5) * 34
  return { s, x: x + gx, y: gy, rot }
}

function gayaTransisi(jenis: Transisi, frame: number, n: number, pusatX: number): React.CSSProperties {
  if (n === 0) return {}
  const p = halus(interpolate(frame, [0, TRANSISI], [0, 1], jepit))
  if (p >= 1) return {}
  switch (jenis) {
    case 'geser-kiri':
      return { transform: `translateX(${(1 - p) * 1080}px)` }
    case 'geser-kanan':
      return { transform: `translateX(${(p - 1) * 1080}px)` }
    case 'naik':
      return { transform: `translateY(${(1 - p) * 1920}px)` }
    case 'zoom':
      return { transform: `scale(${1.6 - 0.6 * p})`, opacity: p }
    case 'putar':
      return { transform: `rotate(${(1 - p) * 14}deg) scale(${1.3 - 0.3 * p})`, opacity: p }
    case 'lingkaran':
      return { clipPath: `circle(${p * 125}% at ${pusatX}px 1000px)` }
  }
}

const Panggung = (props: { adegan: z.infer<typeof Adegan>; gambar: string | null; gaya: GayaVideo; g: GayaAdegan; n: number; kata: Kata[]; dari: number; potongan: Potongan[] }) => {
  const { adegan, gambar, gaya, g, n, kata, dari, potongan } = props
  const frame = useCurrentFrame()
  const { fps, durationInFrames } = useVideoConfig()
  const kunci = `${adegan.narasi.slice(0, 20)}${n}`
  const kam = nilaiKamera(g.kamera, frame, fps, durationInFrames, kunci, g.suasana === 'kejutan')
  const bicara = bukaMulut(kata, (dari + frame) / fps)

  // Shot aktif: bingkai, pose, dan posisi tokoh.
  const ke = Math.max(0, shotKe(potongan, frame))
  const shot = potongan[ke]
  const shotLalu = potongan[Math.max(0, ke - 1)]
  const sejakCut = frame - shot.mulai
  const jalan = interpolate(sejakCut, [0, 14], [0, 1], jepit)
  const geserNow = ke === 0 ? 0 : shotLalu.geser + (shot.geser - shotLalu.geser) * halus(jalan)
  const berjalan = ke > 0 && shot.geser !== shotLalu.geser && jalan < 1
  const tokohX = (g.kanan ? 720 : 360) + (g.kanan ? -geserNow : geserNow)
  const propX = g.kanan ? 300 : 780

  // Penekanan: saat kata kunci diucapkan, semuanya berdenyut sebentar.
  const tekanan = waktuTekanan(adegan.teks_layar, kata, dari, durationInFrames, fps)
  const tekan = denyut(frame, tekanan.map((t) => t.frame))
  const denyutKata: Record<string, number> = {}
  for (const t of tekanan) denyutKata[t.kata] = Math.max(denyutKata[t.kata] ?? 0, denyut(frame, [t.frame]))

  // Bingkai shot (seperti potongan editor) + hentakan kecil tepat setelah potongan.
  const hentak = ke > 0 ? 0.06 * Math.exp(-sejakCut / 3) : 0
  const BINGKAI: Record<Bingkai, { s: number; ox: number; oy: number; rot: number }> = {
    lebar: { s: 1, ox: 540, oy: 1000, rot: 0 },
    sedang: { s: 1.32, ox: tokohX, oy: 1050, rot: 0 },
    dekat: { s: 1.75, ox: tokohX, oy: LANTAI - 640, rot: 0 },
    // Titik tengahnya digeser sedikit ke arah tokoh supaya tokoh tetap terlihat utuh di tepi layar.
    properti: { s: 1.35, ox: (propX * 2 + 540) / 3, oy: LANTAI - 430, rot: 0 },
    miring: { s: 1.18, ox: 540, oy: 1000, rot: random(`${kunci}m${ke}`) > 0.5 ? 3.5 : -3.5 },
  }
  const b = BINGKAI[shot.bingkai]
  const skalaShot = b.s * (1 + hentak + tekan * 0.035)

  // Latar bergerak lebih sedikit dari tokoh (paralaks), supaya terasa ada kedalaman.
  const latarS = 1 + (kam.s - 1) * 0.55
  const kameraLatar = `translate(${kam.x * 0.5}px, ${kam.y * 0.5}px) scale(${latarS}) rotate(${kam.rot * 0.5}deg)`
  const kameraDepan = `translate(${kam.x}px, ${kam.y}px) scale(${kam.s}) rotate(${kam.rot}deg)`
  const kilat = g.suasana === 'kejutan' ? interpolate(frame, n === 0 ? [0, 6] : [TRANSISI - 2, TRANSISI + 5], [0.75, 0], jepit) : 0
  const reaksiP = spring({ frame: frame - (tekanan[0]?.frame ?? 9999), fps, config: { damping: 9 } })

  return (
    <AbsoluteFill style={{ ...gayaTransisi(g.transisi, frame, n, tokohX), overflow: 'hidden', backgroundColor: '#111' }}>
      <AbsoluteFill style={{ transform: `scale(${skalaShot}) rotate(${b.rot}deg)`, transformOrigin: `${b.ox}px ${b.oy}px` }}>
        <AbsoluteFill style={{ transform: kameraLatar, transformOrigin: '50% 62%' }}>
          {gambar ? <LatarGambar src={gambar} /> : <Latar nama={adegan.latar} />}
          {!gambar && LUAR.has(adegan.latar) ? <Awan kunci={kunci} /> : null}
          <Partikel warna={gaya.partikel} kunci={kunci} />
        </AbsoluteFill>
        <AbsoluteFill style={{ transform: kameraDepan, transformOrigin: `${tokohX}px 1300px` }}>
          <svg viewBox="0 0 1080 1920" width="1080" height="1920" style={{ position: 'absolute', inset: 0 }}>
            <ellipse cx={tokohX} cy={LANTAI + 12} rx="170" ry="28" fill="rgba(0,0,0,0.18)" />
            <Tokoh
              pose={shot.pose}
              poseSebelum={ke === 0 ? 'berdiri' : shotLalu.pose}
              gantiPada={ke === 0 ? 3 : shot.mulai + 1}
              berjalan={berjalan}
              tekan={tekan}
              x={tokohX}
              y={LANTAI}
              bicara={bicara}
              masuk={g.masuk}
              cermin={g.kanan}
              warna={gaya}
              kunci={kunci}
            />
          </svg>
          <Properti emoji={adegan.properti} x={propX} kunci={kunci} tekan={tekan} />
          {/* emoji reaksi muncul di atas kepala saat kata kunci pertama diucapkan */}
          {tekanan.length > 0 && frame >= tekanan[0].frame ? (
            <div style={{ position: 'absolute', left: tokohX + (g.kanan ? -250 : 110), top: LANTAI - 1010, fontSize: 130, transform: `scale(${reaksiP}) rotate(${Math.sin(frame / 5) * 10}deg)`, opacity: interpolate(frame - tekanan[0].frame, [40, 55], [1, 0], jepit) }}>
              {REAKSI[g.suasana]}
            </div>
          ) : null}
        </AbsoluteFill>
      </AbsoluteFill>
      {/* sudut gelap tipis supaya mata fokus ke tengah */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.35) 100%)' }} />
      {adegan.tahun ? <Tahun teks={adegan.tahun} kanan={g.kanan} /> : null}
      <TeksKinetik teks={adegan.teks_layar} gaya={gaya.teks} aksen={gaya.aksen} kunci={kunci} denyut={denyutKata} />
      {kilat > 0 ? <AbsoluteFill style={{ backgroundColor: '#ffffff', opacity: kilat }} /> : null}
    </AbsoluteFill>
  )
}

/** Properti adegan: muncul memantul, berputar sedikit, melayang, dengan percikan bintang. */
const Properti = ({ emoji, x, kunci, tekan }: { emoji: string; x: number; kunci: string; tekan: number }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const muncul = spring({ frame: frame - 6, fps, config: { damping: 8, mass: 0.8 } })
  const goyang = Math.sin(frame / 9) * 7
  const ayun = Math.sin(frame / 11) * 14
  const percik = interpolate(frame, [7, 22], [0, 1], jepit)
  const y = LANTAI - 560
  return (
    <>
      <svg viewBox="0 0 1080 1920" width="1080" height="1920" style={{ position: 'absolute', inset: 0 }}>
        {percik > 0 && percik < 1
          ? Array.from({ length: 8 }, (_, i) => {
              const sudut = (i / 8) * Math.PI * 2 + random(`${kunci}p`) * 2
              const jarak = 90 + percik * 170
              return (
                <path
                  key={i}
                  d="M0 -18 L5 -5 L18 0 L5 5 L0 18 L-5 5 L-18 0 L-5 -5 Z"
                  fill="#fff3a0"
                  opacity={1 - percik}
                  transform={`translate(${x + Math.cos(sudut) * jarak} ${y + 130 + Math.sin(sudut) * jarak}) scale(${1.4 - percik})`}
                />
              )
            })
          : null}
      </svg>
      <div style={{ position: 'absolute', left: x - 140, top: y + ayun, width: 280, textAlign: 'center', fontSize: 250, lineHeight: 1, transform: `scale(${muncul * (1 + tekan * 0.22)}) rotate(${goyang + tekan * 12}deg)`, filter: 'drop-shadow(0 18px 0 rgba(0,0,0,0.18))' }}>
        {emoji}
      </div>
    </>
  )
}

/** Tahun seperti cap: jatuh besar lalu menempel miring. */
const Tahun = ({ teks, kanan }: { teks: string; kanan: boolean }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const cap = spring({ frame: frame - 9, fps, config: { damping: 12, stiffness: 180 } })
  return (
    <div
      style={{
        position: 'absolute',
        ...(kanan ? { left: 60 } : { right: 60 }),
        top: 70,
        padding: '6px 22px',
        borderRadius: 14,
        background: '#fff8e1',
        border: '5px solid #3b2f1e',
        color: '#3b2f1e',
        fontFamily: 'Poppins',
        fontWeight: 600,
        fontSize: 46,
        opacity: cap,
        transform: `scale(${2.2 - 1.2 * cap}) rotate(${-12 + 7 * cap}deg)`,
      }}
    >
      {teks}
    </div>
  )
}

/** Kata kunci muncul satu per satu. Angka dan kata terpanjang diberi warna aksen. */
const TeksKinetik = ({ teks, gaya, aksen, kunci, denyut }: { teks: string; gaya: GayaVideo['teks']; aksen: string; kunci: string; denyut: Record<string, number> }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const kata = teks.split(/\s+/).filter(Boolean)
  const adaAngka = kata.some((k) => /\d/.test(k))
  const terpanjang = kata.reduce((a, k, i) => (k.length > kata[a].length ? i : a), 0)
  const melayang = Math.sin(frame / 14) * 6
  let huruf = 0
  return (
    <div style={{ position: 'absolute', left: 60, right: 60, top: 180 + melayang, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0 26px', fontFamily: 'Poppins', fontWeight: 600, fontSize: ukuranHuruf(kata, 960, 2, 76, 124), lineHeight: 1.12 }}>
      {kata.map((k, i) => {
        const sorot = adaAngka ? /\d/.test(k) : i === terpanjang
        const tunda = 4 + i * 4
        const p = spring({ frame: frame - tunda, fps, config: { damping: 10 } })
        const miring = (random(`${kunci}t${i}`) - 0.5) * 10
        let style: React.CSSProperties = {}
        let isi = hitungNaik(k, frame - tunda)
        const d = denyut[k.toLowerCase().replace(/[^a-z0-9]/g, '')] ?? 0
        if (gaya === 'pop') style = { transform: `scale(${p}) rotate(${miring * (1 - p) + miring * 0.25}deg)` }
        if (gaya === 'naik') style = { transform: `translateY(${(1 - p) * 70}px)`, opacity: Math.min(1, p * 1.4) }
        if (gaya === 'ketik') {
          const tampil = Math.max(0, Math.floor((frame - 4) * 1.6) - huruf)
          isi = isi.slice(0, tampil)
          huruf += k.length
        }
        return (
          <span key={i} style={{ display: 'inline-block', color: sorot || d > 0.3 ? aksen : '#ffffff', WebkitTextStroke: '14px #1b1b1b', paintOrder: 'stroke fill', fontSize: sorot ? '1.12em' : '1em', ...style }}>
            <span style={{ display: 'inline-block', transform: `scale(${1 + d * 0.22}) rotate(${d * -4}deg)` }}>{isi}</span>
          </span>
        )
      })}
    </div>
  )
}

/** Angka (bukan tahun) menghitung naik dari 0 saat muncul, mis. 150 -> 0, 12, 47 ... 150. */
function hitungNaik(k: string, sejak: number) {
  const m = k.match(/^(\d[\d,]*)(.*)$/)
  if (!m) return k
  const nilai = Number(m[1].replace(/,/g, ''))
  if (nilai >= 1000 && nilai <= 2100 && !m[1].includes(',')) return k
  const p = halus(interpolate(sejak, [0, 22], [0, 1], jepit))
  const sekarang = Math.round(nilai * p)
  return (m[1].includes(',') ? sekarang.toLocaleString('en-US') : String(sekarang)) + m[2]
}

/** Debu cahaya melayang pelan, memberi hidup pada latar yang diam. */
const Partikel = ({ warna, kunci }: { warna: string; kunci: string }) => {
  const frame = useCurrentFrame()
  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920" style={{ position: 'absolute', inset: 0 }}>
      {Array.from({ length: 14 }, (_, i) => {
        const r = (s: string) => random(`${kunci}${s}${i}`)
        const kecepatan = 0.6 + r('v') * 1.4
        const y = 1500 - ((r('y') * 1500 + frame * kecepatan) % 1500)
        const x = r('x') * 1080 + Math.sin(frame / (20 + r('s') * 20) + i) * 20
        return <circle key={i} cx={x} cy={y} r={3 + r('r') * 7} fill={warna} opacity={0.18 + r('o') * 0.22} />
      })}
    </svg>
  )
}

/** Awan bergerak untuk latar luar ruangan. */
const Awan = ({ kunci }: { kunci: string }) => {
  const frame = useCurrentFrame()
  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920" style={{ position: 'absolute', inset: 0 }}>
      {[0, 1, 2].map((i) => {
        const y = 160 + i * 150 + random(`${kunci}ay${i}`) * 60
        const x = ((random(`${kunci}ax${i}`) * 1400 + frame * (0.5 + i * 0.35)) % 1500) - 260
        const s = 0.7 + random(`${kunci}as${i}`) * 0.6
        return (
          <g key={i} transform={`translate(${x} ${y}) scale(${s})`} opacity="0.92">
            <ellipse cx="0" cy="0" rx="110" ry="46" fill="#ffffff" />
            <ellipse cx="-70" cy="12" rx="70" ry="36" fill="#ffffff" />
            <ellipse cx="75" cy="10" rx="80" ry="38" fill="#ffffff" />
            <ellipse cx="10" cy="-30" rx="70" ry="44" fill="#ffffff" />
          </g>
        )
      })}
    </svg>
  )
}

/** Latar dari agen Ilustrator: zoom pelan (Ken Burns) + gelap di bawah supaya subtitle tetap terbaca. */
const LatarGambar = ({ src }: { src: string }) => {
  const frame = useCurrentFrame()
  const { durationInFrames } = useVideoConfig()
  const zoom = interpolate(frame, [0, Math.max(durationInFrames, 90)], [1.04, 1.14], jepit)
  return (
    <AbsoluteFill>
      <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})` }} />
      <AbsoluteFill style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 62%, rgba(0,0,0,0.55) 100%)' }} />
    </AbsoluteFill>
  )
}

/** Garis kemajuan tipis di atas: penonton tahu videonya pendek, jadi bertahan sampai habis. */
const Kemajuan = ({ total, aksen }: { total: number; aksen: string }) => {
  const frame = useCurrentFrame()
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, height: 12, width: `${(frame / Math.max(1, total)) * 100}%`, background: aksen, boxShadow: '0 2px 0 rgba(0,0,0,0.35)' }} />
  )
}

/**
 * Ukuran huruf yang menyesuaikan panjang teks: teks pendek tampil besar, teks panjang
 * mengecil supaya tetap muat di lebar layar dalam jumlah baris yang diminta.
 * Lebar huruf kecil Poppins tebal kira-kira 0,62 kali ukurannya.
 */
function ukuranHuruf(kata: string[], lebar: number, baris: number, min: number, maks: number) {
  // Huruf kapital lebih lebar (kira-kira 0,74), jadi teks KAPITAL SEMUA dihitung lebih lebar.
  const teks = kata.join('')
  const kapital = teks.replace(/[^A-Z]/g, '').length / Math.max(1, teks.replace(/[^A-Za-z]/g, '').length)
  const LEBAR_HURUF = 0.62 + 0.12 * kapital
  const terpanjang = Math.max(...kata.map((k) => k.length), 1)
  const total = kata.join(' ').length + 1
  // Kata terpanjang harus muat satu baris (dengan ruang untuk sorotan 1,12x),
  // dan seluruh teks muat dalam `baris` baris.
  const dariKata = lebar / (terpanjang * LEBAR_HURUF * 1.12)
  const dariTotal = (lebar * baris * 0.92) / (total * LEBAR_HURUF)
  return Math.round(Math.max(min, Math.min(maks, dariKata, dariTotal)))
}

/** Subtitle kata per kata: 3 kata sekaligus, kata yang sedang diucapkan berwarna aksen dan memantul. */
const Subtitle = ({ kata, aksen }: { kata: Kata[]; aksen: string }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  const aktif = kata.findIndex((k) => t >= k.mulai && t < k.selesai + 0.06)
  const terakhir = aktif >= 0 ? aktif : kata.findLastIndex((k) => k.mulai <= t)
  if (terakhir < 0) return null
  const awal = Math.floor(terakhir / 3) * 3
  const potong = kata.slice(awal, awal + 3)

  return (
    <div style={{ position: 'absolute', left: 50, right: 50, top: LANTAI + 70, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px 44px', fontFamily: 'Poppins', fontWeight: 600, fontSize: ukuranHuruf(potong.map((k) => k.kata), 940, 1, 68, 84), lineHeight: 1.15 }}>
      {potong.map((k, i) => {
        const iniAktif = awal + i === aktif
        const sejak = iniAktif ? Math.max(0, t - k.mulai) * fps : 99
        const pantul = iniAktif ? 1 + 0.14 * Math.exp(-sejak / 3) + 0.04 : 1
        return (
          <span key={awal + i} style={{ color: iniAktif ? aksen : '#ffffff', WebkitTextStroke: '16px #1b1b1b', paintOrder: 'stroke fill', display: 'inline-block', transform: `scale(${pantul})` }}>
            {k.kata.replace(/[.,!?;:]+$/, '')}
          </span>
        )
      })}
    </div>
  )
}
