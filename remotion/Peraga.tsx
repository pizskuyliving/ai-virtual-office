import { interpolate, random, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import type { Palet } from './gaya'
import type { PERAGA } from './tipe'

// Alat peraga grafis di tengah layar untuk gaya tipografi: jendela browser, form, folder,
// angka yang menghitung, timeline, checklist, stempel, grafik, atau ikon besar.
// Semuanya digambar di kotak 900x480 dan digerakkan oleh frame, plus kursor mouse sebagai pemandu mata.

export type JenisPeraga = (typeof PERAGA)[number]
export type EfekPeraga = { frame: number; sfx: string; volume: number }

const jepit = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const halus = (t: number) => 1 - (1 - t) ** 3
const L = 900
const T = 480

/** Bagian isi peraga yang dipisah tanda |, mis. "1968|1974|1980". */
const bagian = (isi: string, maks: number) =>
  isi
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, maks)

/** Angka pertama di isi, mis. "150 countries" -> 150 dan sisanya " countries". */
function pecahAngka(isi: string) {
  const m = isi.match(/([\d][\d,.]*)/)
  if (!m) return null
  const nilai = Number(m[1].replace(/,/g, ''))
  if (!Number.isFinite(nilai)) return null
  return { nilai, depan: isi.slice(0, m.index).trim(), belakang: isi.slice((m.index ?? 0) + m[1].length).trim(), koma: m[1].includes(',') || nilai >= 10000 }
}

/**
 * Kapan kejadian di dalam peraga terjadi (frame relatif terhadap munculnya peraga).
 * Dipakai bersama oleh gambar dan oleh efek suara, supaya bunyi klik jatuh tepat saat kursor mengklik.
 */
export function jadwalPeraga(jenis: JenisPeraga, isi: string): EfekPeraga[] {
  const e: EfekPeraga[] = [{ frame: 0, sfx: 'pop', volume: 0.3 }]
  if (jenis === 'browser') e.push({ frame: 26, sfx: 'klik', volume: 0.55 })
  if (jenis === 'form') e.push({ frame: 14, sfx: 'ketik', volume: 0.35 }, { frame: 30, sfx: 'ketik', volume: 0.35 }, { frame: 50, sfx: 'klik', volume: 0.55 })
  if (jenis === 'folder') e.push({ frame: 22, sfx: 'klik', volume: 0.5 })
  if (jenis === 'angka') e.push({ frame: 4, sfx: 'ketik', volume: 0.3 })
  if (jenis === 'timeline') bagian(isi, 4).forEach((_, i) => e.push({ frame: 8 + i * 14, sfx: 'klik', volume: 0.4 }))
  if (jenis === 'checklist') bagian(isi, 3).forEach((_, i) => e.push({ frame: 16 + i * 18, sfx: 'klik', volume: 0.5 }))
  if (jenis === 'stempel') e.splice(0, 1, { frame: 7, sfx: 'dentum', volume: 0.7 })
  if (jenis === 'grafik') e.push({ frame: 6, sfx: 'swipe', volume: 0.25 })
  return e
}

/** Kursor mouse: bergerak antar titik [frame, x, y] lalu "mengklik" di frame klik. */
const Kursor = ({ jalur, klik, warna }: { jalur: [number, number, number][]; klik: number[]; warna: string }) => {
  const frame = useCurrentFrame()
  const f = jalur.map((j) => j[0])
  const x = interpolate(frame, f, jalur.map((j) => j[1]), { ...jepit, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) })
  const y = interpolate(frame, f, jalur.map((j) => j[2]), { ...jepit, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) })
  const tekan = klik.reduce((m, k) => Math.max(m, frame >= k && frame < k + 6 ? 1 - (frame - k) / 6 : 0), 0)
  const riak = klik.map((k) => frame - k).find((d) => d >= 0 && d < 14)
  return (
    <g>
      {riak !== undefined ? <circle cx={x} cy={y} r={10 + riak * 3.5} fill="none" stroke={warna} strokeWidth={5} opacity={1 - riak / 14} /> : null}
      <g transform={`translate(${x} ${y}) scale(${1 - tekan * 0.18})`}>
        <path d="M0 0 L0 58 L15 45 L26 70 L37 65 L26 41 L45 41 Z" fill="#FFFFFF" stroke="#111" strokeWidth={5} strokeLinejoin="round" />
      </g>
    </g>
  )
}

export const Peraga = ({ jenis, isi, emoji, p, kunci }: { jenis: JenisPeraga; isi: string; emoji: string; p: Palet; kunci: string }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const muncul = spring({ frame, fps, config: { damping: 11, stiffness: 160 } })
  const goyang = Math.sin(frame / 22) * 1.2
  const garis = p.panel === '#202020' ? '#F2F2F2' : '#151515'
  const teksPanel = garis
  const bayang = { filter: 'drop-shadow(0 14px 0 rgba(0,0,0,0.25))' }

  const isiGambar = (() => {
    switch (jenis) {
      case 'browser': {
        const baris = [0, 1, 2, 3, 4]
        return (
          <g style={bayang}>
            <rect x={40} y={20} width={820} height={440} rx={22} fill={p.panel} stroke={garis} strokeWidth={6} />
            <rect x={40} y={20} width={820} height={64} rx={22} fill={garis} />
            <rect x={40} y={60} width={820} height={24} fill={garis} />
            {[0, 1, 2].map((i) => (
              <circle key={i} cx={80 + i * 32} cy={52} r={10} fill={['#FF5F57', '#FEBC2E', '#28C840'][i]} />
            ))}
            <rect x={200} y={32} width={560} height={40} rx={20} fill={p.panel} opacity={0.95} />
            <text x={225} y={60} fontFamily="JetBrains Mono" fontWeight={700} fontSize={24} fill={teksPanel}>
              {(isi || 'example.com').slice(0, 34)}
            </text>
            {baris.map((i) => {
              const t = interpolate(frame, [6 + i * 3, 14 + i * 3], [0, 1], jepit)
              return <rect key={i} x={90} y={120 + i * 58} width={(i === 2 ? 380 : 640 - i * 40) * t} height={26} rx={13} fill={i === 2 ? p.aksen : garis} opacity={i === 2 ? 1 : 0.18} />
            })}
            <text x={700} y={400} fontSize={110} textAnchor="middle" style={{ transform: `scale(${spring({ frame: frame - 12, fps, config: { damping: 9 } })})`, transformOrigin: '700px 360px' }}>
              {emoji}
            </text>
            <Kursor jalur={[[0, 820, 470], [24, 300, 190], [60, 330, 210]]} klik={[26]} warna={p.aksen} />
          </g>
        )
      }
      case 'form': {
        const ketik1 = Math.floor(interpolate(frame, [14, 28], [0, 8], jepit))
        const ketik2 = Math.floor(interpolate(frame, [30, 46], [0, 10], jepit))
        const tombol = frame >= 50 && frame < 62
        return (
          <g style={bayang}>
            <rect x={130} y={10} width={640} height={460} rx={22} fill={p.panel} stroke={garis} strokeWidth={6} />
            <text x={170} y={78} fontFamily="Anton" fontSize={44} fill={teksPanel}>
              {(isi || 'SIGN IN').toUpperCase().slice(0, 22)}
            </text>
            {[0, 1].map((i) => (
              <g key={i}>
                <text x={170} y={140 + i * 110} fontFamily="JetBrains Mono" fontWeight={700} fontSize={22} fill={teksPanel} opacity={0.6}>
                  {i === 0 ? 'username' : 'password'}
                </text>
                <rect x={170} y={152 + i * 110} width={560} height={58} rx={10} fill="none" stroke={garis} strokeWidth={5} />
                <text x={190} y={192 + i * 110} fontFamily="JetBrains Mono" fontWeight={700} fontSize={30} fill={teksPanel}>
                  {'•'.repeat(i === 0 ? ketik1 : ketik2)}
                  {(i === 0 ? frame >= 14 && frame < 30 : frame >= 30 && frame < 48) && Math.floor(frame / 8) % 2 === 0 ? '|' : ''}
                </text>
              </g>
            ))}
            <rect x={170} y={380} width={560} height={64} rx={12} fill={tombol ? p.aksen : garis} />
            <text x={450} y={424} textAnchor="middle" fontFamily="Anton" fontSize={34} fill={tombol ? p.tintaAksen : p.panel}>
              CONTINUE
            </text>
            <Kursor jalur={[[0, 860, 470], [10, 500, 195], [46, 520, 300], [50, 450, 412], [70, 470, 420]]} klik={[12, 50]} warna={p.aksen} />
          </g>
        )
      }
      case 'folder': {
        const getar = frame >= 22 && frame < 34 ? Math.sin(frame * 2.4) * 9 : 0
        return (
          <g style={bayang}>
            <path d="M150 90 L380 90 L420 130 L750 130 L750 440 L150 440 Z" fill={p.aksen} stroke={garis} strokeWidth={6} strokeLinejoin="round" />
            <rect x={150} y={170} width={600} height={270} fill={p.panel} stroke={garis} strokeWidth={6} />
            <text x={450} y={260} textAnchor="middle" fontFamily="Anton" fontSize={52} fill={teksPanel}>
              {(isi || 'TOP SECRET').toUpperCase().slice(0, 20)}
            </text>
            <g transform={`translate(${450 + getar} 330)`}>
              <path d="M-28 0 L-28 -26 A28 28 0 0 1 28 -26 L28 0" fill="none" stroke={garis} strokeWidth={9} />
              <rect x={-44} y={-4} width={88} height={70} rx={10} fill={garis} />
              <circle cx={0} cy={26} r={9} fill={p.aksen} />
            </g>
            <Kursor jalur={[[0, 870, 470], [20, 470, 360], [50, 500, 380]]} klik={[22]} warna={p.aksen} />
          </g>
        )
      }
      case 'angka': {
        const a = pecahAngka(isi)
        const t = halus(interpolate(frame, [4, 34], [0, 1], jepit))
        const sekarang = a ? Math.round(a.nilai * t) : 0
        const tulis = a ? (a.koma ? sekarang.toLocaleString('en-US') : String(sekarang)) : isi
        return (
          <g>
            {a?.depan ? (
              <text x={450} y={90} textAnchor="middle" fontFamily="Instrument Serif" fontSize={64} fill={p.tinta}>
                {a.depan}
              </text>
            ) : null}
            <text x={450} y={330} textAnchor="middle" fontFamily="Anton" fontSize={250} fill={p.aksen} style={{ filter: 'drop-shadow(0 10px 0 rgba(0,0,0,0.25))' }}>
              {tulis}
            </text>
            <rect x={450 - 300 * t} y={360} width={600 * t} height={14} rx={7} fill={p.tinta} />
            {a?.belakang ? (
              <text x={450} y={445} textAnchor="middle" fontFamily="Instrument Serif" fontSize={68} fill={p.tinta}>
                {a.belakang}
              </text>
            ) : null}
          </g>
        )
      }
      case 'timeline': {
        const titik = bagian(isi, 4)
        const n = Math.max(1, titik.length)
        const xs = titik.map((_, i) => (n === 1 ? 450 : 110 + (680 * i) / (n - 1)))
        const jalan = interpolate(frame, [8, 8 + (n - 1) * 14 + 1], [xs[0] ?? 450, xs[n - 1] ?? 450], jepit)
        return (
          <g>
            <line x1={70} x2={830} y1={260} y2={260} stroke={p.tinta} strokeWidth={8} strokeLinecap="round" opacity={0.35} />
            <line x1={xs[0]} x2={jalan} y1={260} y2={260} stroke={p.aksen} strokeWidth={10} strokeLinecap="round" />
            {titik.map((th, i) => {
              const pop = spring({ frame: frame - (8 + i * 14), fps, config: { damping: 9 } })
              return (
                <g key={i}>
                  <circle cx={xs[i]} cy={260} r={18 * pop} fill={p.aksen} stroke={p.tinta} strokeWidth={5} />
                  <text x={xs[i]} y={i % 2 ? 360 : 200} textAnchor="middle" fontFamily="Anton" fontSize={64} fill={p.tinta} style={{ transform: `scale(${pop})`, transformOrigin: `${xs[i]}px 260px` }}>
                    {th}
                  </text>
                </g>
              )
            })}
            <circle cx={jalan} cy={260} r={26} fill={p.tinta} />
          </g>
        )
      }
      case 'checklist': {
        const poin = bagian(isi, 3)
        return (
          <g style={bayang}>
            <rect x={60} y={20} width={780} height={150 + poin.length * 100} rx={22} fill={p.panel} stroke={garis} strokeWidth={6} />
            {poin.map((teks, i) => {
              const muncul = spring({ frame: frame - (4 + i * 5), fps, config: { damping: 12 } })
              const centang = interpolate(frame, [16 + i * 18, 24 + i * 18], [0, 1], jepit)
              const y = 80 + i * 110
              return (
                <g key={i} opacity={muncul} transform={`translate(${(1 - muncul) * -40} 0)`}>
                  <rect x={110} y={y} width={70} height={70} rx={10} fill="none" stroke={garis} strokeWidth={6} />
                  <path d={`M122 ${y + 36} L142 ${y + 56} L192 ${y - 4}`} fill="none" stroke={p.aksen === '#FFD43B' ? '#D42A2F' : p.aksen} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={110} strokeDashoffset={110 * (1 - centang)} />
                  <text x={215} y={y + 54} fontFamily="Anton" fontSize={54} fill={teksPanel}>
                    {teks.toUpperCase().slice(0, 22)}
                  </text>
                </g>
              )
            })}
            <Kursor jalur={[[0, 870, 470], ...poin.map((_, i) => [14 + i * 18, 160, 120 + i * 110] as [number, number, number]), [16 + poin.length * 18 + 20, 260, 160 + poin.length * 100]]} klik={poin.map((_, i) => 16 + i * 18)} warna={p.aksen} />
          </g>
        )
      }
      case 'stempel': {
        const jatuh = interpolate(frame, [0, 7], [2.6, 1], { ...jepit, easing: (t) => t * t })
        const getar = frame >= 7 && frame < 15 ? (random(`${kunci}${frame}`) - 0.5) * 22 : 0
        const teks = (isi || 'CONFIRMED').toUpperCase().slice(0, 14)
        const lebar = Math.min(820, 120 + teks.length * 62)
        return (
          <g transform={`translate(${450 + getar} 240) rotate(-8) scale(${jatuh})`} opacity={interpolate(frame, [0, 3], [0, 1], jepit)}>
            <rect x={-lebar / 2} y={-95} width={lebar} height={190} rx={18} fill={p.aksen} stroke={garis === '#F2F2F2' ? '#121212' : '#151515'} strokeWidth={10} />
            <text x={0} y={42} textAnchor="middle" fontFamily="Anton" fontSize={120} fill={p.tintaAksen}>
              {teks}
            </text>
          </g>
        )
      }
      case 'grafik': {
        const tinggi = [0.32, 0.46, 0.41, 0.66, 0.94]
        return (
          <g>
            <line x1={110} x2={800} y1={420} y2={420} stroke={p.tinta} strokeWidth={6} />
            {tinggi.map((h, i) => {
              const t = spring({ frame: frame - (6 + i * 4), fps, config: { damping: 12 } })
              const hh = h * 330 * t
              return <rect key={i} x={140 + i * 130} y={420 - hh} width={92} height={hh} rx={8} fill={i === 4 ? p.aksen : p.tinta} opacity={i === 4 ? 1 : 0.4} />
            })}
            <text x={110} y={70} fontFamily="Anton" fontSize={56} fill={p.tinta}>
              {(isi || '').toUpperCase().slice(0, 24)}
            </text>
          </g>
        )
      }
      default: {
        const putar = frame * 0.8
        return (
          <g>
            <circle cx={450} cy={240} r={190} fill="none" stroke={p.aksen} strokeWidth={8} strokeDasharray="22 18" transform={`rotate(${putar} 450 240)`} />
            <text x={450} y={240 + Math.sin(frame / 12) * 10} dominantBaseline="central" textAnchor="middle" fontSize={240}>
              {emoji}
            </text>
          </g>
        )
      }
    }
  })()

  return (
    <svg viewBox={`0 0 ${L} ${T}`} width={L} height={T} style={{ overflow: 'visible', transform: `scale(${jenis === 'stempel' ? 1 : muncul}) rotate(${goyang}deg)`, transformOrigin: '50% 50%' }}>
      {isiGambar}
    </svg>
  )
}
