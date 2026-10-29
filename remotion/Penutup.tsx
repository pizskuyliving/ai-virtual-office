import { AbsoluteFill, Audio, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { volumeEfek } from './efek'
import { PENUTUP_DETIK } from './tipe'

// Kartu penutup setelah narasi selesai: logo channel, handle, dan tombol Subscribe yang diklik kursor.
// Semua posisi ditulis pasti (bukan flex), supaya kursor jatuh tepat di tengah tombol di setiap video.
// Isi berada di tengah atas layar, di luar area yang tertutup judul dan tombol UI Shorts.

const jepit = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const halus = (t: number) => 1 - (1 - t) ** 3

const TENGAH = 540
/** Gelembung pertanyaan (maks 2 baris) di atas tagline. */
const TANYA_ATAS = 300
const SUB_ATAS = 560
const LOGO_LEBAR = 920
/** Logo asli 800x214 (remotion/public/merek/logo.png). */
const LOGO_TINGGI = Math.round((LOGO_LEBAR * 214) / 800)
const LOGO_ATAS = 650
const HANDLE_ATAS = LOGO_ATAS + LOGO_TINGGI + 40
const TOMBOL_ATAS = HANDLE_ATAS + 120
const TOMBOL_LEBAR = 600
const TOMBOL_TINGGI = 128
/** Frame (dihitung dari awal kartu) saat kursor menekan tombol. */
const KLIK = 44

type Warna = { latar: string; tinta: string; aksen: string; tintaAksen: string }

export const Penutup = ({ total, handle, w, pertanyaan }: { total: number; handle: string; w: Warna; pertanyaan?: string }) => {
  const { fps } = useVideoConfig()
  const lama = Math.round(PENUTUP_DETIK * fps)
  return (
    <Sequence from={total - lama} durationInFrames={lama}>
      <Kartu handle={handle} w={w} pertanyaan={pertanyaan} />
      <Audio src={staticFile('sfx/tutup.wav')} volume={volumeEfek('tutup', false, 0.7)} />
      <Sequence from={KLIK} layout="none">
        <Audio src={staticFile('sfx/klik.wav')} volume={volumeEfek('klik')} />
      </Sequence>
      <Sequence from={KLIK + 3} layout="none">
        <Audio src={staticFile('sfx/ding.wav')} volume={volumeEfek('ding', false, 0.8)} />
      </Sequence>
    </Sequence>
  )
}

const Kartu = ({ handle, w, pertanyaan }: { handle: string; w: Warna; pertanyaan?: string }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  // Lingkaran warna aksen membuka kartu dari tengah, lalu isi muncul berurutan.
  const buka = interpolate(frame, [0, 10], [0, 1], { ...jepit, easing: halus })
  const muncul = (mulai: number) => spring({ frame: frame - mulai, fps, config: { damping: 13, mass: 0.7 } })
  const sudah = frame >= KLIK
  const tekan = sudah ? 1 - 0.07 * Math.exp(-(frame - KLIK) / 2.5) : 1
  const gerak = interpolate(frame, [22, KLIK - 1], [0, 1], { ...jepit, easing: halus })
  const kx = interpolate(gerak, [0, 1], [930, TENGAH + 40])
  const ky = interpolate(gerak, [0, 1], [1700, TOMBOL_ATAS + TOMBOL_TINGGI / 2 + 4])
  const riak = sudah ? interpolate(frame - KLIK, [0, 14], [0, 1], jepit) : 0
  const lonceng = sudah ? Math.sin((frame - KLIK) * 1.5) * 20 * Math.exp(-(frame - KLIK) / 9) : 0
  const pLogo = muncul(6)
  const pTombol = muncul(14)

  return (
    <AbsoluteFill style={{ backgroundColor: 'transparent' }}>
      <div style={{ position: 'absolute', left: TENGAH, top: 960, width: 2400, height: 2400, marginLeft: -1200, marginTop: -1200, borderRadius: 9999, background: w.latar, transform: `scale(${buka})` }} />
      <AbsoluteFill style={{ opacity: buka }}>
        {/* Pertanyaan pemancing komentar, seperti gelembung chat. */}
        {pertanyaan ? (
          <div style={{ position: 'absolute', left: 90, right: 90, top: TANYA_ATAS, display: 'flex', justifyContent: 'center', transform: `scale(${muncul(1)}) rotate(${-1.5 * muncul(1)}deg)` }}>
            <div style={{ position: 'relative', padding: '22px 34px', borderRadius: 28, background: w.tinta, color: w.latar, fontFamily: 'Poppins', fontWeight: 600, fontSize: 52, lineHeight: 1.18, textAlign: 'center', boxShadow: '0 10px 0 rgba(0,0,0,0.22)' }}>
              {pertanyaan} 👇
              <div style={{ position: 'absolute', left: '50%', bottom: -22, marginLeft: -22, width: 0, height: 0, borderLeft: '22px solid transparent', borderRight: '22px solid transparent', borderTop: `24px solid ${w.tinta}` }} />
            </div>
          </div>
        ) : null}
        <div style={{ position: 'absolute', left: 0, right: 0, top: SUB_ATAS, textAlign: 'center', fontFamily: 'Instrument Serif', fontSize: 62, color: w.tinta, opacity: muncul(3), transform: `translateY(${(1 - muncul(3)) * 20}px)` }}>
          a new fact every day on
        </div>
        <Img src={staticFile('merek/logo.png')} style={{ position: 'absolute', left: TENGAH - LOGO_LEBAR / 2, top: LOGO_ATAS, width: LOGO_LEBAR, height: LOGO_TINGGI, imageRendering: 'pixelated', filter: 'drop-shadow(0 10px 0 rgba(0,0,0,0.22))', transform: `translateY(${(1 - pLogo) * 70}px) scale(${0.8 + 0.2 * pLogo})`, opacity: Math.min(1, pLogo * 1.5) }} />
        <div style={{ position: 'absolute', left: 0, right: 0, top: HANDLE_ATAS, textAlign: 'center', fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 46, color: w.tinta, opacity: 0.85 * muncul(11) }}>
          {handle}
        </div>
        <div style={{ position: 'absolute', left: TENGAH - TOMBOL_LEBAR / 2, top: TOMBOL_ATAS, width: TOMBOL_LEBAR, height: TOMBOL_TINGGI, transform: `scale(${pTombol * tekan})` }}>
          {riak > 0 && riak < 1 ? (
            <div style={{ position: 'absolute', inset: -24 * riak, borderRadius: 999, border: `6px solid ${sudah ? '#FF0033' : w.tinta}`, opacity: 1 - riak }} />
          ) : null}
          <div style={{ position: 'absolute', inset: 0, borderRadius: 999, background: sudah ? '#272727' : '#FF0033', boxShadow: '0 10px 0 rgba(0,0,0,0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 18, color: '#FFFFFF', fontFamily: 'Poppins', fontWeight: 600, fontSize: 58, letterSpacing: 1 }}>
            <span style={{ fontSize: 50, display: 'inline-block', transform: `rotate(${lonceng}deg)`, transformOrigin: '50% 15%' }}>🔔</span>
            {sudah ? 'SUBSCRIBED' : 'SUBSCRIBE'}
          </div>
        </div>
      </AbsoluteFill>
      <svg width={84} height={104} viewBox="0 0 18 22" style={{ position: 'absolute', left: kx - 4, top: ky - 4, opacity: interpolate(frame, [20, 24, KLIK + 16, KLIK + 22], [0, 1, 1, 0], jepit), transform: `scale(${sudah ? 1 - 0.12 * Math.exp(-(frame - KLIK) / 2.5) : 1})`, transformOrigin: '4px 4px' }}>
        <path d="M1 1 L1 17 L5 13 L8 20 L11 19 L8 12 L14 12 Z" fill="#FFFFFF" stroke="#151515" strokeWidth={1.3} strokeLinejoin="round" />
      </svg>
    </AbsoluteFill>
  )
}

/** Watermark ikon otak di pojok kiri atas sepanjang video, hilang saat kartu penutup tampil. */
export const Watermark = ({ total }: { total: number }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const habis = total - Math.round(PENUTUP_DETIK * fps)
  const opasitas = interpolate(frame, [habis - 4, habis], [0.9, 0], jepit)
  return <Img src={staticFile('merek/ikon.png')} style={{ position: 'absolute', left: 44, top: 44, width: 116, height: Math.round((116 * 214) / 260), imageRendering: 'pixelated', opacity: opasitas, filter: 'drop-shadow(0 4px 0 rgba(0,0,0,0.25))' }} />
}
