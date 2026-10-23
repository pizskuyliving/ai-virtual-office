import { AbsoluteFill, Audio, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Tokoh } from './Tokoh'
import { PENUTUP_DETIK } from './tipe'

// Kartu penutup setelah narasi selesai: maskot, nama channel, handle, dan tombol Subscribe yang diklik kursor.
// Semua posisi ditulis pasti (bukan flex), supaya kursor jatuh tepat di tengah tombol di setiap video.
// Isi berada di tengah atas layar, di luar area yang tertutup judul dan tombol UI Shorts.

const jepit = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const halus = (t: number) => 1 - (1 - t) ** 3

const TENGAH = 540
const MASKOT_ATAS = 360
const MASKOT = 230
const SUB_ATAS = 640
const NAMA_ATAS = 712
const BARIS_NAMA = 172
const TOMBOL_ATAS = 1330
const TOMBOL_LEBAR = 600
const TOMBOL_TINGGI = 128
/** Frame (dihitung dari awal kartu) saat kursor menekan tombol. */
const KLIK = 36

type Warna = { latar: string; tinta: string; aksen: string; tintaAksen: string }
type Maskot = { jas: string; rambut: string; dasi: string }

export const Penutup = ({ total, nama, handle, w, maskot, kunci }: { total: number; nama: string; handle: string; w: Warna; maskot: Maskot; kunci: string }) => {
  const { fps } = useVideoConfig()
  const lama = Math.round(PENUTUP_DETIK * fps)
  return (
    <Sequence from={total - lama} durationInFrames={lama}>
      <Kartu nama={nama} handle={handle} w={w} maskot={maskot} kunci={kunci} />
      <Audio src={staticFile('sfx/tutup.wav')} volume={0.35} />
      <Sequence from={KLIK} layout="none">
        <Audio src={staticFile('sfx/klik.wav')} volume={0.55} />
      </Sequence>
      <Sequence from={KLIK + 3} layout="none">
        <Audio src={staticFile('sfx/ding.wav')} volume={0.35} />
      </Sequence>
    </Sequence>
  )
}

const Kartu = ({ nama, handle, w, maskot, kunci }: { nama: string; handle: string; w: Warna; maskot: Maskot; kunci: string }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const kata = nama.toUpperCase().split(/\s+/).filter(Boolean)
  // Nama panjang tetap muat: ukuran huruf mengikuti kata terpanjang (Anton ~0.47 em per huruf).
  const terpanjang = Math.max(...kata.map((k) => k.length))
  const ukuran = Math.min(190, Math.floor(900 / (terpanjang * 0.47)))
  const tinggiBaris = Math.round(ukuran * 0.93)

  // Lingkaran warna aksen membuka kartu dari tengah, lalu isi muncul berurutan.
  const buka = interpolate(frame, [0, 10], [0, 1], { ...jepit, easing: halus })
  const muncul = (mulai: number) => spring({ frame: frame - mulai, fps, config: { damping: 13, mass: 0.7 } })
  const sudah = frame >= KLIK
  const tekan = sudah ? 1 - 0.07 * Math.exp(-(frame - KLIK) / 2.5) : 1
  const gerak = interpolate(frame, [16, KLIK - 1], [0, 1], { ...jepit, easing: halus })
  const kx = interpolate(gerak, [0, 1], [930, TENGAH + 40])
  const ky = interpolate(gerak, [0, 1], [1700, TOMBOL_ATAS + TOMBOL_TINGGI / 2 + 4])
  const riak = sudah ? interpolate(frame - KLIK, [0, 14], [0, 1], jepit) : 0
  const lonceng = sudah ? Math.sin((frame - KLIK) * 1.5) * 20 * Math.exp(-(frame - KLIK) / 9) : 0
  const pTombol = muncul(14)

  return (
    <AbsoluteFill style={{ backgroundColor: 'transparent' }}>
      <div style={{ position: 'absolute', left: TENGAH, top: 960, width: 2400, height: 2400, marginLeft: -1200, marginTop: -1200, borderRadius: 9999, background: w.latar, transform: `scale(${buka})` }} />
      <AbsoluteFill style={{ opacity: buka }}>
        <div style={{ position: 'absolute', left: TENGAH - MASKOT / 2, top: MASKOT_ATAS, width: MASKOT, height: MASKOT, borderRadius: 999, background: w.aksen, border: `7px solid ${w.tinta}`, overflow: 'hidden', transform: `scale(${muncul(2)})` }}>
          <svg viewBox="340 560 400 400" width={MASKOT - 14} height={MASKOT - 14} style={{ position: 'absolute', left: 0, top: 4 }}>
            <Tokoh pose="senang" x={540} y={1380} bicara={0} masuk="pop" cermin={false} warna={maskot} kunci={kunci} />
          </svg>
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, top: SUB_ATAS, textAlign: 'center', fontFamily: 'Instrument Serif', fontSize: 62, color: w.tinta, opacity: muncul(5), transform: `translateY(${(1 - muncul(5)) * 20}px)` }}>
          a new fact every day on
        </div>
        {kata.map((k, i) => {
          const m = muncul(7 + i * 3)
          return (
            <div key={i} style={{ position: 'absolute', left: 0, right: 0, top: NAMA_ATAS + i * Math.min(BARIS_NAMA, tinggiBaris), height: tinggiBaris, lineHeight: `${tinggiBaris}px`, textAlign: 'center', fontFamily: 'Anton', fontSize: ukuran, color: i === kata.length - 1 ? w.aksen : w.tinta, transform: `translateY(${(1 - m) * 60}px) scale(${0.85 + 0.15 * m})`, opacity: Math.min(1, m * 1.4) }}>
              {k}
            </div>
          )
        })}
        <div style={{ position: 'absolute', left: 0, right: 0, top: NAMA_ATAS + kata.length * Math.min(BARIS_NAMA, tinggiBaris) + 18, textAlign: 'center', fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 44, color: w.tinta, opacity: 0.85 * muncul(12) }}>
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
      <svg width={84} height={104} viewBox="0 0 18 22" style={{ position: 'absolute', left: kx - 4, top: ky - 4, opacity: interpolate(frame, [14, 18, 50, 56], [0, 1, 1, 0], jepit), transform: `scale(${sudah ? 1 - 0.12 * Math.exp(-(frame - KLIK) / 2.5) : 1})`, transformOrigin: '4px 4px' }}>
        <path d="M1 1 L1 17 L5 13 L8 20 L11 19 L8 12 L14 12 Z" fill="#FFFFFF" stroke="#151515" strokeWidth={1.3} strokeLinejoin="round" />
      </svg>
    </AbsoluteFill>
  )
}
