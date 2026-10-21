import { useCurrentFrame } from 'remotion'
import type { LATAR } from './tipe'

// Panggung tiap adegan, digambar sebagai SVG 1080x1920. Lantai mulai di y=1380,
// tokoh berdiri di atasnya dan subtitle duduk di area lantai.
// Tiap latar punya gerak kecil (gelembung, ombak, burung, uap...) supaya tidak terasa seperti foto diam.
export const LANTAI = 1380

const Lantai = ({ warna, garis }: { warna: string; garis: string }) => (
  <>
    <rect x="0" y={LANTAI} width="1080" height={1920 - LANTAI} fill={warna} />
    {[0, 1, 2, 3, 4].map((i) => (
      <line key={i} x1="0" x2="1080" y1={LANTAI + 40 + i * 110} y2={LANTAI + 40 + i * 110} stroke={garis} strokeWidth="6" />
    ))}
  </>
)

const Lab = () => {
  const f = useCurrentFrame()
  return (
  <>
    <rect width="1080" height={LANTAI} fill="#2f5d5a" />
    <rect x="80" y="520" width="920" height="22" fill="#d8c3a0" />
    <rect x="80" y="860" width="920" height="22" fill="#d8c3a0" />
    {['#f25f5c', '#ffe066', '#70c1b3', '#247ba0', '#f7a072', '#c3a2f2'].map((c, i) => (
      <g key={i}>
        <rect x={130 + i * 145} y={430 - (i % 2) * 30} width="60" height={90 + (i % 2) * 30} rx="10" fill={c} />
        <rect x={150 + i * 145} y={770} width="44" height="90" rx="8" fill={c} opacity="0.85" />
      </g>
    ))}
    {/* gelembung naik dari botol di rak bawah */}
    {[0, 1, 2, 3, 4, 5].map((i) => {
      const t = ((f + i * 23) % 70) / 70
      return <circle key={`g${i}`} cx={172 + (i % 6) * 145 + Math.sin(f / 6 + i) * 8} cy={770 - t * 170} r={8 + (i % 3) * 3} fill="#ffffff" opacity={0.6 * (1 - t)} />
    })}
    <rect x="760" y="1060" width="260" height="320" fill="#5b4636" />
    <Lantai warna="#8a6a4a" garis="#7a5b3d" />
  </>
  )
}

const Pantai = () => {
  const f = useCurrentFrame()
  const ombak = (y: number, geser: number) => `M${-270 + ((f * 3 + geser) % 270)} ${y} q 67 -25 135 0 t 135 0 t 135 0 t 135 0 t 135 0 t 135 0 t 135 0 t 135 0 t 135 0 t 135 0`
  return (
  <>
    <defs>
      <linearGradient id="langit-pantai" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#7ec8f0" />
        <stop offset="1" stopColor="#f6e3b4" />
      </linearGradient>
    </defs>
    <rect width="1080" height={LANTAI} fill="url(#langit-pantai)" />
    <circle cx="860" cy="360" r={130 + Math.sin(f / 10) * 8} fill="#ffd166" opacity="0.3" />
    <circle cx="860" cy="360" r="90" fill="#ffd166" />
    <rect y="980" width="1080" height="400" fill="#3a86c8" />
    <path d={ombak(1000, 0)} stroke="#a9d6f5" strokeWidth="10" fill="none" />
    <path d={ombak(1120, 140)} stroke="#a9d6f5" strokeWidth="8" fill="none" opacity="0.6" />
    <path d={ombak(1250, 60)} stroke="#a9d6f5" strokeWidth="6" fill="none" opacity="0.4" />
    <Lantai warna="#e9c98b" garis="#dcb877" />
  </>
  )
}

const Gunung = () => {
  const f = useCurrentFrame()
  return (
  <>
    <rect width="1080" height={LANTAI} fill="#a7d8f0" />
    <circle cx="880" cy="300" r="80" fill="#ffd166" />
    <path d="M-60 1180 L260 560 L560 1180 Z" fill="#7d8ea3" />
    <path d="M260 560 L330 700 L190 700 Z" fill="#ffffff" />
    <path d="M380 1180 L720 470 L1140 1180 Z" fill="#6b7d93" />
    <path d="M720 470 L800 630 L640 630 Z" fill="#ffffff" />
    {/* burung terbang melintas, sayap mengepak */}
    {[0, 1, 2].map((i) => {
      const x = ((f * 4 + i * 90) % 1400) - 160
      const y = 420 + i * 50 + Math.sin(f / 9 + i) * 15
      const k = Math.sin(f / 3 + i) * 14
      return <path key={i} d={`M${x - 26} ${y + k} Q${x - 12} ${y - 6} ${x} ${y} Q${x + 12} ${y - 6} ${x + 26} ${y + k}`} stroke="#2b2b2b" strokeWidth="5" fill="none" strokeLinecap="round" />
    })}
    <rect y="1150" width="1080" height="230" fill="#7cc36b" />
    <Lantai warna="#6fb35e" garis="#62a252" />
  </>
  )
}

const Dapur = () => {
  const f = useCurrentFrame()
  return (
  <>
    <rect width="1080" height={LANTAI} fill="#f3e3c3" />
    <rect x="300" y="300" width="480" height="420" rx="16" fill="#9fd3f2" stroke="#ffffff" strokeWidth="24" />
    <line x1="540" x2="540" y1="300" y2="720" stroke="#ffffff" strokeWidth="16" />
    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
      <rect key={i} x={300 + i * 70} y="270" width="35" height="70" fill="#e05a5a" />
    ))}
    <rect x="0" y="1060" width="1080" height="60" fill="#c8a27a" />
    <rect x="0" y="1120" width="1080" height="260" fill="#a37c55" />
    {/* panci di meja dengan uap mengepul */}
    <rect x="130" y="980" width="180" height="90" rx="14" fill="#5b6b7a" />
    <rect x="110" y="970" width="220" height="20" rx="10" fill="#47545f" />
    {[0, 1, 2, 3].map((i) => {
      const t = ((f + i * 18) % 72) / 72
      return <circle key={i} cx={220 + Math.sin(f / 7 + i * 2) * 25} cy={950 - t * 260} r={22 + t * 30} fill="#ffffff" opacity={0.5 * (1 - t)} />
    })}
    <Lantai warna="#7a5a3c" garis="#6b4e33" />
  </>
  )
}

const Kantor = () => {
  const f = useCurrentFrame()
  return (
  <>
    <rect width="1080" height={LANTAI} fill="#dfe6ee" />
    <rect x="140" y="320" width="800" height="520" rx="12" fill="#8fb8de" stroke="#ffffff" strokeWidth="18" />
    {[0, 1, 2, 3, 4].map((i) => (
      <rect key={i} x={190 + i * 150} y={560 - (i % 3) * 80} width="100" height={280 + (i % 3) * 80} fill="#6d93b8" />
    ))}
    {/* jam dinding, jarum detik berputar */}
    <circle cx="540" cy="200" r="70" fill="#ffffff" stroke="#2b2b2b" strokeWidth="8" />
    <line x1="540" y1="200" x2="540" y2="155" stroke="#2b2b2b" strokeWidth="8" strokeLinecap="round" />
    <line x1="540" y1="200" x2="575" y2="200" stroke="#2b2b2b" strokeWidth="8" strokeLinecap="round" />
    <line x1="540" y1="200" x2="540" y2="140" stroke="#e05a5a" strokeWidth="4" strokeLinecap="round" transform={`rotate(${Math.floor(f / 5) * 6} 540 200)`} />
    <Lantai warna="#b9a389" garis="#a99378" />
  </>
  )
}

const Kota = () => {
  const f = useCurrentFrame()
  return (
  <>
    <rect width="1080" height={LANTAI} fill="#ffcf9e" />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <g key={i}>
        <rect x={i * 185 - 20} y={700 - (i % 3) * 140} width="160" height={700 + (i % 3) * 140} fill={i % 2 ? '#5d6b8a' : '#4a5672'} />
        {[0, 1, 2, 3].map((j) => (
          <rect key={j} x={i * 185 + 15} y={760 - (i % 3) * 140 + j * 120} width="90" height="50" fill="#ffe8a3" opacity={Math.floor(f / 20 + i * 3 + j * 7) % 9 === 0 ? 0.25 : 0.8} />
        ))}
      </g>
    ))}
    <Lantai warna="#9aa0a8" garis="#8a9098" />
  </>
  )
}

const PETA: Record<(typeof LATAR)[number], () => React.ReactElement> = {
  lab: Lab,
  pantai: Pantai,
  gunung: Gunung,
  dapur: Dapur,
  kantor: Kantor,
  kota: Kota,
}

export const Latar = ({ nama }: { nama: (typeof LATAR)[number] }) => {
  const Gambar = PETA[nama] ?? Lab
  return (
    <svg viewBox="0 0 1080 1920" width="1080" height="1920" style={{ position: 'absolute', inset: 0 }}>
      <Gambar />
    </svg>
  )
}
