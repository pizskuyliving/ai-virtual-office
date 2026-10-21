import { interpolate, random, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import type { Masuk } from './gaya'
import type { POSE } from './tipe'

// Tokoh ilmuwan kartun. Posisi lengan per pose: [sudut lengan kiri, sudut lengan kanan] (derajat).
const LENGAN: Record<(typeof POSE)[number], [number, number]> = {
  berdiri: [8, -8],
  kaget: [150, -150],
  menunjuk: [10, -100],
  berpikir: [10, -145],
  senang: [135, -135],
}

const jepit = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

type Props = {
  pose: (typeof POSE)[number]
  x: number
  y: number
  /** 0 = diam, 1 = mulut terbuka lebar (dari waktu kata ElevenLabs). */
  bicara: number
  masuk: Masuk
  /** true = tokoh menghadap kiri (dicerminkan). */
  cermin: boolean
  warna: { jas: string; rambut: string; dasi: string }
  kunci: string
  /** Pose sebelumnya dan frame saat pose berganti (pergantian di tengah adegan). */
  poseSebelum?: (typeof POSE)[number]
  gantiPada?: number
  /** true = sedang berjalan pindah tempat di tengah adegan. */
  berjalan?: boolean
  /** 0..1, denyut saat kata kunci diucapkan: tokoh melonjak kecil dan alis naik. */
  tekan?: number
}

export const Tokoh = ({ pose, x, y, bicara, masuk, cermin, warna, kunci, poseSebelum = 'berdiri', gantiPada = 3, berjalan = false, tekan = 0 }: Props) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()

  // --- masuk ke panggung ---
  const jalanT = interpolate(frame, [0, 16], [1, 0], { ...jepit, easing: (t) => 1 - (1 - t) ** 3 })
  // Selalu dari arah belakang punggung; kalau dicerminkan, -760 menjadi masuk dari kanan.
  const geserMasuk = masuk === 'jalan' ? jalanT * -760 : 0
  const jatuh = masuk === 'lompat' ? spring({ frame, fps, config: { damping: 11, mass: 0.7 } }) : 1
  const turun = masuk === 'lompat' ? (1 - jatuh) * -1100 : 0
  // Gepeng sebentar saat mendarat, lalu kembali.
  const mendarat = masuk === 'lompat' ? interpolate(frame, [7, 10, 16], [1, 0.84, 1], jepit) : 1
  const besar = masuk === 'pop' ? spring({ frame, fps, config: { damping: 9 } }) : 1
  const melangkah = (masuk === 'jalan' && jalanT > 0.02) || berjalan

  // --- gerak hidup ---
  const napas = Math.sin(frame / 9) * 4
  const ayunBadan = Math.sin(frame / 17) * 1.6
  const tengok = Math.sin(frame / 23) * 3 + (pose === 'berpikir' ? 7 : 0)
  const periode = 70 + Math.floor(random(`${kunci}kedip`) * 50)
  const kedip = (frame + Math.floor(random(kunci) * 60)) % periode < 3 ? 0.12 : 1
  const lompatSenang = (pose === 'senang' ? -Math.abs(Math.sin(frame / 6)) * 18 : 0) - tekan * 34
  const langkah = melangkah ? Math.sin(frame / 2.2) * 22 : 0
  const bob = melangkah ? -Math.abs(Math.sin(frame / 2.2)) * 14 : 0

  // Lengan bergerak dari pose sebelumnya ke pose sekarang, lalu ikut "berbicara".
  const ke = spring({ frame: frame - gantiPada, fps, config: { damping: 13 } })
  const [kiri0, kanan0] = LENGAN[poseSebelum] ?? LENGAN.berdiri
  const [kiri1, kanan1] = LENGAN[pose] ?? LENGAN.berdiri
  const gestur = Math.sin(frame / 3.5) * 9 * bicara
  const kiri = kiri0 + (kiri1 - kiri0) * ke + (pose === 'berdiri' || pose === 'menunjuk' ? gestur * 0.6 : gestur * 0.3)
  const kanan = kanan0 + (kanan1 - kanan0) * ke - (pose === 'berdiri' ? gestur : gestur * 0.4) - tekan * 25

  const lengan = (sudut: number, bahuX: number) => (
    <g transform={`rotate(${sudut} ${bahuX} 300)`}>
      <rect x={bahuX - 22} y="300" width="44" height="200" rx="22" fill={warna.jas} stroke="#2b2b2b" strokeWidth="6" />
      <circle cx={bahuX} cy="505" r="26" fill="#f2c7a5" stroke="#2b2b2b" strokeWidth="6" />
    </g>
  )

  const buka = pose === 'kaget' ? Math.max(0.8, bicara) : bicara
  const alis = (pose === 'kaget' ? -14 : pose === 'berpikir' ? -6 : -bicara * 4) - tekan * 10

  const tubuh = (
    <g transform={`translate(${x - 160 + geserMasuk} ${y - 820 + lompatSenang + turun + bob}) rotate(${ayunBadan} 160 810)`}>
      <g transform={`translate(160 810) scale(${(2 - mendarat) * besar} ${mendarat * besar}) translate(-160 -810)`}>
        {/* kaki */}
        <g transform={`rotate(${langkah} 122 600)`}>
          <rect x="95" y="600" width="55" height="210" rx="18" fill="#3b3f4a" />
          <ellipse cx="115" cy="812" rx="50" ry="20" fill="#2b2b2b" />
        </g>
        <g transform={`rotate(${-langkah} 197 600)`}>
          <rect x="170" y="600" width="55" height="210" rx="18" fill="#3b3f4a" />
          <ellipse cx="205" cy="812" rx="50" ry="20" fill="#2b2b2b" />
        </g>
        <g transform={`translate(0 ${napas})`}>
          {lengan(kiri, 70)}
          {lengan(kanan, 250)}
          {/* jas lab */}
          <path d="M60 290 Q160 250 260 290 L285 680 L35 680 Z" fill={warna.jas} stroke="#2b2b2b" strokeWidth="6" />
          <path d="M160 290 L160 680" stroke="#d0d0d0" strokeWidth="6" />
          <path d="M125 290 L160 380 L195 290 Z" fill={warna.dasi} />
          <rect x="200" y="420" width="50" height="10" rx="5" fill="#d0d0d0" />
          {/* kepala, sedikit menengok */}
          <g transform={`rotate(${tengok} 160 260)`}>
            <rect x="140" y="230" width="40" height="50" fill="#f2c7a5" />
            <circle cx="160" cy="170" r="95" fill="#f2c7a5" stroke="#2b2b2b" strokeWidth="6" />
            <path d="M70 150 Q90 70 160 72 Q235 70 252 150 Q240 110 160 108 Q85 110 70 150 Z" fill={warna.rambut} />
            {/* alis */}
            <path d={`M100 ${132 + alis} Q125 ${122 + alis} 148 ${132 + alis}`} stroke="#2b2b2b" strokeWidth="7" fill="none" strokeLinecap="round" />
            <path d={`M174 ${132 + alis + (pose === 'berpikir' ? 8 : 0)} Q197 ${122 + alis} 222 ${132 + alis}`} stroke="#2b2b2b" strokeWidth="7" fill="none" strokeLinecap="round" />
            <circle cx="125" cy="175" r="30" fill="none" stroke="#2b2b2b" strokeWidth="6" />
            <circle cx="197" cy="175" r="30" fill="none" stroke="#2b2b2b" strokeWidth="6" />
            <line x1="155" y1="175" x2="167" y2="175" stroke="#2b2b2b" strokeWidth="6" />
            <ellipse cx="125" cy="175" rx="8" ry={9 * kedip} fill="#2b2b2b" />
            <ellipse cx="197" cy="175" rx="8" ry={9 * kedip} fill="#2b2b2b" />
            {/* pipi merah saat senang */}
            {pose === 'senang' ? (
              <>
                <ellipse cx="98" cy="212" rx="16" ry="9" fill="#f29a8a" opacity="0.7" />
                <ellipse cx="222" cy="212" rx="16" ry="9" fill="#f29a8a" opacity="0.7" />
              </>
            ) : null}
            {/* mulut: terbuka mengikuti suara */}
            {buka > 0.08 ? (
              <ellipse cx="160" cy="230" rx={14 + buka * 6} ry={4 + buka * 17} fill="#5a1e1e" stroke="#2b2b2b" strokeWidth="5" />
            ) : (
              <path d={pose === 'senang' ? 'M125 220 Q160 255 195 220' : 'M135 228 Q160 240 185 228'} stroke="#2b2b2b" strokeWidth="6" fill="none" strokeLinecap="round" />
            )}
          </g>
        </g>
      </g>
    </g>
  )

  return (
    <g>
      {cermin ? <g transform={`translate(${2 * x} 0) scale(-1 1)`}>{tubuh}</g> : tubuh}
      {pose === 'berpikir' ? (
        <text x={x + (cermin ? -230 : 120)} y={y - 750 + turun} fontSize="110" fontFamily="Poppins" fontWeight="600" fill="#2b2b2b" opacity={interpolate(Math.sin(frame / 8), [-1, 1], [0.5, 1]) * ke}>
          ?
        </text>
      ) : null}
      {pose === 'kaget' ? (
        <g opacity={interpolate(frame - gantiPada, [-1, 3], [0, 1], jepit)} transform={`translate(${x + (cermin ? -260 : 150)} ${y - 760 + turun})`}>
          {[-30, 0, 30].map((r, i) => (
            <rect key={i} x="-8" y="-60" width="16" height="50" rx="8" fill="#2b2b2b" transform={`rotate(${r}) translate(0 ${-Math.abs(Math.sin(frame / 4)) * 8})`} />
          ))}
        </g>
      ) : null}
    </g>
  )
}
