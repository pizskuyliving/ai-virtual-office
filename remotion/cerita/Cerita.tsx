import { AbsoluteFill, Audio, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Boneka, berkedip, poseGerak } from './Boneka'
import type { Episode, Shot } from './episode'
import { acak, BatuJatuh, LENSA_JALAN, LENSA_RUMAH, posisiTokoh, setJalan, setRumah } from './Set'

// Format "cerita pilihan": penonton jadi tokoh ("you"), penanda waktu dan tempat di pojok,
// potongan kamera per kalimat, subtitle 1-2 kata dengan kata yang diucapkan berwarna kuning,
// dan ditutup layar "WHAT WOULD YOU DO?" dengan dua pilihan untuk dijawab di komentar.

const jepit = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const halus = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const KUNING = '#E9F24B'

export type KataWaktu = { kata: string; mulai: number; selesai: number; shot: number }
export type PropsCerita = { episode: Episode; kata: KataWaktu[]; durasi: number; audio: string | null; handle: string }

/** Lama layar pilihan setelah narasi terakhir selesai. */
export const TAHAN_PILIHAN = 3.2

/** Perkiraan waktu kata tanpa rekaman suara (pilot). Dengan ElevenLabs, waktu datang dari alignment. */
export function perkiraanKata(ep: Episode) {
  const kata: KataWaktu[] = []
  let t = 0.25
  ep.shot.forEach((s, i) => {
    for (const k of s.narasi.split(/\s+/)) {
      const lama = 0.13 + 0.042 * k.replace(/[^a-z]/gi, '').length
      kata.push({ kata: k, mulai: t, selesai: t + lama, shot: i })
      t += lama + (/[,:]$/.test(k) ? 0.22 : 0.03)
    }
    t += 0.45
  })
  return { kata, durasi: t + TAHAN_PILIHAN }
}

/** Batas waktu tiap shot: mulai di kata pertamanya (shot pertama di 0), selesai saat shot berikutnya mulai. */
function batasShot(kata: KataWaktu[], n: number, durasi: number) {
  return Array.from({ length: n }, (_, i) => {
    const pertama = kata.find((k) => k.shot === i)!
    const berikut = kata.find((k) => k.shot === i + 1)
    return { mulai: i === 0 ? 0 : pertama.mulai - 0.12, selesai: berikut ? berikut.mulai - 0.12 : durasi }
  })
}

function Panggung({ shot, ep, t, lama, frame, kataShot, detik }: { shot: Shot; ep: Episode; t: number; lama: number; frame: number; kataShot: KataWaktu[]; detik: number }) {
  const u = halus(Math.min(1, t / lama))
  const [s0, x0, y0] = shot.kamera.dari
  const [s1, x1, y1] = shot.kamera.ke
  const s = s0 + (s1 - s0) * u
  const fx = x0 + (x1 - x0) * u
  const fy = y0 + (y1 - y0) * u
  const gempa = shot.gempa ?? 0
  const guncang = gempa ? { x: (acak(frame) - 0.5) * 14 * gempa * (0.6 + 0.4 * Math.sin(frame * 0.3)), y: (acak(frame + 999) - 0.5) * 10 * gempa } : { x: 0, y: 0 }
  const kamera = (d: number) => {
    const S = 1 + (s - 1) * d
    const cx = 540 + (fx - 540) * d
    const cy = 960 + (fy - 960) * d
    return `translate(${540 + guncang.x * d} ${960 + guncang.y * d}) scale(${S}) translate(${-cx} ${-cy})`
  }
  const letusan = shot.letusan ? shot.letusan[0] + (shot.letusan[1] - shot.letusan[0]) * u : 0
  const set = shot.set === 'rumah' ? setRumah({ getar: gempa, frame }) : setJalan({ letusan, abu: Math.min(1, letusan * 1.05), frame, pinus: shot.pinus ? interpolate(t, [0.3, 0.9], [0, 1], jepit) : 0 })
  const lensa = shot.set === 'rumah' ? LENSA_RUMAH : LENSA_JALAN

  // Tokoh diurutkan dari yang jauh ke dekat.
  const tokoh = [...shot.tokoh].sort((a, b) => b.Z - a.Z).map((tk, i) => {
    const lantai = shot.set === 'rumah' ? 1.7 : Math.abs(tk.X) > 2.6 ? 1.25 : 1.6
    const pos = posisiTokoh(lensa, tk.X, lantai, tk.Z)
    let mulut = 0
    if (tk.bicara) {
      const k = kataShot.slice(tk.bicara[0], tk.bicara[1] + 1)
      const sedang = k.find((w) => detik >= w.mulai && detik <= w.selesai)
      if (sedang) mulut = Math.abs(Math.sin((detik - sedang.mulai) * 19)) * 0.9 + 0.1
    }
    return (
      <Boneka
        key={tk.id}
        x={pos.x}
        y={pos.y}
        skala={pos.skala}
        hadap={tk.hadap}
        kostum={ep.kostum[tk.id]}
        pose={poseGerak(tk.gerak, t, i * 1.7)}
        ekspresi={tk.ekspresi}
        kedip={berkedip(frame, i + (tk.id === 'kamu' ? 0 : 5))}
        mulut={mulut}
        belakang={tk.belakang}
      />
    )
  })

  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
      <defs>
        <radialGradient id="cahayaLampu">
          <stop offset="0" stopColor="#FFD98A" stopOpacity={0.55} />
          <stop offset="1" stopColor="#FFD98A" stopOpacity={0} />
        </radialGradient>
        <radialGradient id="vignette" cx="0.5" cy="0.48" r="0.75">
          <stop offset="0.55" stopColor="#000" stopOpacity={0} />
          <stop offset="1" stopColor="#000" stopOpacity={0.62} />
        </radialGradient>
        <linearGradient id="hangat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFB45A" stopOpacity={0.14} />
          <stop offset="1" stopColor="#3A1E10" stopOpacity={0.22} />
        </linearGradient>
      </defs>
      <g transform={kamera(0.88)}>{set.belakang}</g>
      <g transform={kamera(1)}>
        {set.tengahBawah}
        {tokoh}
      </g>
      <g transform={kamera(1.12)}>{set.depan}</g>
      <BatuJatuh frame={frame} kekuatan={shot.batu ?? 0} />
      <rect width={1080} height={1920} fill="url(#hangat)" />
      <rect width={1080} height={1920} fill="url(#vignette)" />
    </svg>
  )
}

/** Penanda waktu dan tempat, diketik saat muncul. */
function Hud({ hud, t }: { hud: NonNullable<Shot['hud']>; t: number }) {
  const ketik = (teks: string, mulai: number) => teks.slice(0, Math.max(0, Math.floor((t - mulai) * 28)))
  const kedip = Math.floor(t * 2) % 2 === 0
  const pudar = interpolate(t, [3.2, 3.8], [1, 0.75], jepit)
  return (
    <div style={{ position: 'absolute', left: 60, top: 175, opacity: pudar, textShadow: '0 3px 0 rgba(0,0,0,0.5)' }}>
      <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 26, color: '#FF5A4A', letterSpacing: 2 }}>
        <span style={{ opacity: kedip ? 1 : 0.25 }}>●</span> {ketik(hud.hari, 0)}
      </div>
      <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 84, color: '#FFFFFF', lineHeight: 1.05 }}>{ketik(hud.jam, 0.15)}</div>
      <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 24, color: '#FFFFFF', opacity: 0.85, letterSpacing: 2 }}>{ketik(hud.tempat, 0.4)}</div>
    </div>
  )
}

function Kabar({ kabar, t }: { kabar: NonNullable<Shot['kabar']>; t: number }) {
  const { fps } = useVideoConfig()
  const p = spring({ frame: t * fps - 4, fps, config: { damping: 14 } })
  return (
    <div style={{ position: 'absolute', left: 90, right: 90, top: 380, textAlign: 'center', opacity: p, transform: `translateY(${(1 - p) * -30}px)` }}>
      <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 24, color: '#FFFFFF', opacity: 0.8, letterSpacing: 3 }}>✱ {kabar.judul}</div>
      <div style={{ fontFamily: 'Montserrat', fontWeight: 900, fontSize: 60, color: '#FFFFFF', marginTop: 10, textShadow: '0 4px 0 rgba(0,0,0,0.55)' }}>{kabar.isi}</div>
    </div>
  )
}

/** Subtitle 1-2 kata di tengah, kata yang sedang diucapkan kuning, garis tepi gelap tebal. */
function Subtitle({ kata, detik }: { kata: KataWaktu[]; detik: number }) {
  const { fps } = useVideoConfig()
  // Potong jadi kelompok maks 2 kata, putus di tanda baca.
  const kelompok: KataWaktu[][] = []
  let kini: KataWaktu[] = []
  for (const k of kata) {
    if (kini.length && (kini.length >= 2 || k.shot !== kini[0].shot)) {
      kelompok.push(kini)
      kini = []
    }
    kini.push(k)
    if (/[.,:?!]$/.test(k.kata)) {
      kelompok.push(kini)
      kini = []
    }
  }
  if (kini.length) kelompok.push(kini)
  const aktif = kelompok.find((g, i) => detik >= g[0].mulai - 0.05 && detik < (kelompok[i + 1]?.[0].mulai ?? g[g.length - 1].selesai + 0.4) - 0.05)
  if (!aktif) return null
  const p = spring({ frame: (detik - aktif[0].mulai) * fps + 1, fps, config: { damping: 12, mass: 0.5 } })
  // Kata panjang dikecilkan supaya tidak terpotong di tepi layar.
  const huruf = aktif.reduce((n, k) => n + k.kata.length, 0) + aktif.length - 1
  const ukuran = Math.min(96, Math.floor(1240 / Math.max(1, huruf)))
  return (
    <div style={{ position: 'absolute', left: 40, right: 40, top: 1160, textAlign: 'center', transform: `scale(${0.85 + 0.15 * p})` }}>
      {aktif.map((k, i) => {
        const bicara = detik >= k.mulai - 0.03
        return (
          <span
            key={i}
            style={{
              fontFamily: 'Montserrat',
              fontWeight: 900,
              fontSize: ukuran,
              textTransform: 'uppercase',
              color: bicara && detik < k.selesai + 0.15 ? KUNING : '#FFFFFF',
              WebkitTextStroke: '14px #1A1512',
              paintOrder: 'stroke fill',
              textShadow: '0 7px 0 rgba(0,0,0,0.45)',
              margin: '0 12px',
              letterSpacing: -1,
            }}
          >
            {k.kata.replace(/[.,:?!]$/, '')}
          </span>
        )
      })}
    </div>
  )
}

/** Layar akhir: pertanyaan dan dua pilihan, lalu ajakan komentar dan episode berikutnya. */
function Pilihan({ ep, t, handle }: { ep: Episode; t: number; handle: string }) {
  const { fps } = useVideoConfig()
  const m = (mulai: number) => spring({ frame: (t - mulai) * fps, fps, config: { damping: 13, mass: 0.6 } })
  const tombol = (teks: string, warna: string, p: number) => (
    <div style={{ margin: '0 auto 22px', padding: '16px 40px', border: `5px solid ${warna}`, borderRadius: 18, background: 'rgba(20,14,10,0.72)', color: '#FFFFFF', fontFamily: 'Anton', fontSize: 58, letterSpacing: 1, display: 'inline-block', transform: `scale(${p})`, boxShadow: `0 0 28px ${warna}66` }}>{teks}</div>
  )
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(10,8,6,0.75) 0%, rgba(10,8,6,0.55) 45%, rgba(10,8,6,0) 70%)', opacity: m(0) }} />
      <div style={{ position: 'absolute', left: 60, right: 60, top: 230, textAlign: 'center' }}>
        <div style={{ fontFamily: 'Anton', fontSize: 120, color: '#FFFFFF', lineHeight: 1, transform: `scale(${m(0)})`, textShadow: '0 6px 0 rgba(0,0,0,0.5)', marginBottom: 46 }}>{ep.pilihan.tanya}</div>
        <div>{tombol(`A · ${ep.pilihan.a}`, '#FF4D3D', m(0.35))}</div>
        <div>{tombol(`B · ${ep.pilihan.b}`, '#3EC6D6', m(0.6))}</div>
        <div style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 30, color: '#FFFFFF', letterSpacing: 3, marginTop: 10, opacity: m(1.0), transform: `translateY(${Math.sin(t * 6) * 5}px)` }}>COMMENT A OR B ⌄</div>
        <div style={{ display: 'inline-block', marginTop: 26, padding: '10px 26px', background: '#E5322B', color: '#FFFFFF', fontFamily: 'Anton', fontSize: 48, borderRadius: 10, transform: `scale(${m(1.4)}) rotate(-2deg)` }}>EPISODE {ep.nomor + 1} → FOLLOW {handle}</div>
      </div>
    </AbsoluteFill>
  )
}

export const Cerita = ({ episode: ep, kata, durasi, audio, handle }: PropsCerita) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const detik = frame / fps
  const batas = batasShot(kata, ep.shot.length, durasi)
  const iShot = Math.max(0, batas.findIndex((b) => detik >= b.mulai && detik < b.selesai))
  const shot = ep.shot[iShot]
  const t = detik - batas[iShot].mulai
  const lama = batas[iShot].selesai - batas[iShot].mulai
  const kataShot = kata.filter((k) => k.shot === iShot)
  // HUD tetap tampil sejak shot yang memasangnya sampai ada HUD baru.
  let iHud = iShot
  while (iHud > 0 && !ep.shot[iHud].hud) iHud--
  const hud = ep.shot[iHud].hud
  const tHud = detik - batas[iHud].mulai
  const terakhir = iShot === ep.shot.length - 1
  const awalPilihan = batas[ep.shot.length - 1].mulai

  return (
    <AbsoluteFill style={{ backgroundColor: '#1A1512' }}>
      <Panggung shot={shot} ep={ep} t={t} lama={lama} frame={frame} kataShot={kataShot.map((k) => ({ ...k, mulai: k.mulai - batas[iShot].mulai, selesai: k.selesai - batas[iShot].mulai }))} detik={t} />
      {hud && !terakhir ? <Hud hud={hud} t={tHud} /> : null}
      {shot.kabar ? <Kabar kabar={shot.kabar} t={t} /> : null}
      {terakhir ? <Pilihan ep={ep} t={detik - awalPilihan} handle={handle} /> : null}
      <Subtitle kata={kata} detik={detik} />
      <Img src={staticFile('merek/ikon.png')} style={{ position: 'absolute', left: 44, top: 44, width: 104, height: Math.round((104 * 214) / 260), imageRendering: 'pixelated', opacity: 0.9 }} />
      {/* Suara: narasi (kalau ada), musik tegang pelan, efek per shot. */}
      {audio ? <Audio src={staticFile(audio)} /> : null}
      <Audio src={staticFile('sfx/musik-tegang.wav')} volume={(f) => interpolate(f, [0, 20, durasi * fps - 30, durasi * fps], [0, audio ? 0.08 : 0.2, audio ? 0.08 : 0.2, 0], jepit)} loop />
      {batas.map((b, i) => {
        const s = ep.shot[i]
        const file = s.sfx === 'dentum' ? 'dentum' : s.sfx === 'boom' ? 'boom' : i > 0 && s.set !== ep.shot[i - 1].set ? 'whoosh' : null
        return file ? (
          <Sequence key={i} from={Math.round(b.mulai * fps)} layout="none">
            <Audio src={staticFile(`sfx/${file}.wav`)} volume={0.5} />
          </Sequence>
        ) : null
      })}
      <Sequence from={Math.round((awalPilihan + 0.35) * fps)} layout="none">
        <Audio src={staticFile('sfx/pop.wav')} volume={0.4} />
      </Sequence>
      <Sequence from={Math.round((awalPilihan + 0.6) * fps)} layout="none">
        <Audio src={staticFile('sfx/pop.wav')} volume={0.4} />
      </Sequence>
      <Sequence from={Math.round((awalPilihan + 1.4) * fps)} layout="none">
        <Audio src={staticFile('sfx/ding.wav')} volume={0.35} />
      </Sequence>
    </AbsoluteFill>
  )
}
