import type { ReactNode } from 'react'

// Set (panggung) untuk format cerita pilihan. Digambar dengan perspektif satu titik yang benar:
// titik dunia (X kanan, Y bawah, Z menjauh, dalam meter) diproyeksikan ke layar 1080x1920.
// Tiap set punya tiga lapisan (belakang, tengah, depan) supaya kamera terasa bergerak 3D (paralaks).

export const GARIS_SET = '#2A2320'

export type Lensa = { f: number; hx: number; hy: number }
export const LENSA_RUMAH: Lensa = { f: 900, hx: 540, hy: 900 }
export const LENSA_JALAN: Lensa = { f: 900, hx: 540, hy: 980 }

export const proyeksi = (l: Lensa, X: number, Y: number, Z: number) => ({ x: l.hx + (l.f * X) / Z, y: l.hy + (l.f * Y) / Z })
const titik = (l: Lensa, pts: [number, number, number][]) => pts.map(([X, Y, Z]) => { const p = proyeksi(l, X, Y, Z); return `${p.x.toFixed(1)},${p.y.toFixed(1)}` }).join(' ')

/** Tinggi boneka (telapak sampai ubun-ubun) pada skala 1, lihat Boneka.tsx. */
export const TINGGI_BONEKA = 578
/** Posisi layar dan skala boneka yang berdiri di (X, lantai Y, Z), tinggi tokoh 1,6 m. */
export const posisiTokoh = (l: Lensa, X: number, Ylantai: number, Z: number, tinggi = 1.6) => {
  const p = proyeksi(l, X, Ylantai, Z)
  return { x: p.x, y: p.y, skala: (l.f * tinggi) / Z / TINGGI_BONEKA }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const campur = (c1: string, c2: string, t: number) => {
  const h = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
  const [a, b] = [h(c1), h(c2)]
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`
}

/** Angka acak tetap dari bilangan bulat (sama di setiap render). */
export const acak = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

export type Lapisan = { belakang: ReactNode; tengah: ReactNode; depan: ReactNode }

// ───────────────────────── Rumah Romawi (interior) ─────────────────────────

const R = { lebar: 3, lantai: 1.7, langit: -1.6, dalam: 6, dekat: 1.1 }

export function setRumah({ getar, frame }: { getar: number; frame: number }): Omit<Lapisan, 'tengah'> & { tengahBawah: ReactNode } {
  const l = LENSA_RUMAH
  const { lebar: W, lantai: F, langit: C, dalam: D, dekat: N } = R
  const dinding = '#E2C08A'
  const merah = '#962C1F'
  // Meja dan cangkir di depan kanan: cangkir bergetar saat gempa.
  const gx = getar ? Math.sin(frame * 2.7) * 3 * getar : 0
  const meja = { x1: 0.7, x2: 2.6, z1: 1.9, z2: 2.7, atas: 0.95 }
  const cangkir = proyeksi(l, 1.35, meja.atas, 2.1)
  const lampu = proyeksi(l, 2.05, meja.atas, 2.25)
  const belakang = (
    <g>
      {/* Langit-langit, dinding samping, lantai. */}
      <rect x={-300} y={-300} width={1680} height={2520} fill="#3B2A20" />
      <polygon points={titik(l, [[-W, C, N], [W, C, N], [W, C, D], [-W, C, D]])} fill="#4A3426" />
      {[1.6, 2.4, 3.4, 4.6].map((z) => (
        <polygon key={z} points={titik(l, [[-W, C, z], [W, C, z], [W, C + 0.12, z + 0.05], [-W, C + 0.12, z + 0.05]])} fill="#2E2018" />
      ))}
      <polygon points={titik(l, [[-W, C, N], [-W, C, D], [-W, F, D], [-W, F, N]])} fill="#C9A673" />
      <polygon points={titik(l, [[W, C, N], [W, C, D], [W, F, D], [W, F, N]])} fill="#D4B27E" />
      <polygon points={titik(l, [[-W, 0.6, N], [-W, 0.6, D], [-W, F, D], [-W, F, N]])} fill="#7E2418" />
      <polygon points={titik(l, [[W, 0.6, N], [W, 0.6, D], [W, F, D], [W, F, N]])} fill="#8A2A1C" />
      {/* Dinding belakang: plester krem, pita merah Pompeii di bawah, garis hias hitam. */}
      <polygon points={titik(l, [[-W, C, D], [W, C, D], [W, F, D], [-W, F, D]])} fill={dinding} />
      <polygon points={titik(l, [[-W, 0.6, D], [W, 0.6, D], [W, F, D], [-W, F, D]])} fill={merah} />
      <polygon points={titik(l, [[-W, 0.55, D], [W, 0.55, D], [W, 0.62, D], [-W, 0.62, D]])} fill="#1F1712" />
      {[-1.8, -0.6, 0.6, 1.8].map((x) => (
        <polygon key={x} points={titik(l, [[x - 0.45, 0.8, D], [x + 0.45, 0.8, D], [x + 0.45, 1.5, D], [x - 0.45, 1.5, D]])} fill="none" stroke="#1F1712" strokeWidth={3} opacity={0.6} />
      ))}
      {/* Lukisan dinding (fresko) pemandangan. */}
      <polygon points={titik(l, [[0.5, -1.15, D], [2.4, -1.15, D], [2.4, 0.15, D], [0.5, 0.15, D]])} fill="#1F1712" />
      <polygon points={titik(l, [[0.58, -1.07, D], [2.32, -1.07, D], [2.32, 0.07, D], [0.58, 0.07, D]])} fill="#7FA39A" />
      <polygon points={titik(l, [[0.58, -0.3, D], [1.2, -0.75, D], [1.6, -0.45, D], [2.0, -0.85, D], [2.32, -0.5, D], [2.32, 0.07, D], [0.58, 0.07, D]])} fill="#4F7466" />
      <polygon points={titik(l, [[0.58, -0.1, D], [2.32, -0.1, D], [2.32, 0.07, D], [0.58, 0.07, D]])} fill="#C9A673" />
      {/* Rak dengan amfora dan kendi. */}
      <polygon points={titik(l, [[-2.4, -0.25, D], [-0.5, -0.25, D], [-0.5, -0.17, D], [-2.4, -0.17, D]])} fill="#5A3A22" stroke={GARIS_SET} strokeWidth={3} />
      {[[-2.15, 0.34, '#B5652F'], [-1.65, 0.26, '#C77B3E'], [-1.2, 0.4, '#A9572A'], [-0.8, 0.22, '#D9B98C']].map(([x, t, w]) => {
        const p = proyeksi(l, x as number, -0.25, D)
        const s = (l.f / D) * (t as number)
        return (
          <g key={x as number} transform={`translate(${p.x} ${p.y})`}>
            <path d={`M ${-s * 0.18} 0 C ${-s * 0.5} ${-s * 0.3}, ${-s * 0.45} ${-s * 0.8}, ${-s * 0.12} ${-s * 0.9} L ${-s * 0.1} ${-s} L ${s * 0.1} ${-s} L ${s * 0.12} ${-s * 0.9} C ${s * 0.45} ${-s * 0.8}, ${s * 0.5} ${-s * 0.3}, ${s * 0.18} 0 Z`} fill={w as string} stroke={GARIS_SET} strokeWidth={3} />
          </g>
        )
      })}
      {/* Pintu di dinding kiri (terang: jalan di luar) dan jendela di kanan dengan berkas cahaya. */}
      <polygon points={titik(l, [[-W, -0.5, 3.4], [-W, -0.5, 4.8], [-W, F, 4.8], [-W, F, 3.4]])} fill="#F3E2BE" stroke={GARIS_SET} strokeWidth={4} />
      <polygon points={titik(l, [[-W, 0.9, 3.4], [-W, 0.9, 4.8], [-W, F, 4.8], [-W, F, 3.4]])} fill="#BFAE8E" />
      <polygon points={titik(l, [[W, -1.0, 2.6], [W, -1.0, 3.9], [W, 0.15, 3.9], [W, 0.15, 2.6]])} fill="#FFF4D6" stroke={GARIS_SET} strokeWidth={4} />
      <polygon points={titik(l, [[W, -0.42, 2.6], [W, -0.42, 3.9], [W, -0.36, 3.9], [W, -0.36, 2.6]])} fill={GARIS_SET} />
      {/* Lantai tegel terakota dengan garis perspektif. */}
      <polygon points={titik(l, [[-W, F, N], [W, F, N], [W, F, D], [-W, F, D]])} fill="#A9643A" />
      {[-2.25, -1.5, -0.75, 0, 0.75, 1.5, 2.25].map((x) => (
        <polyline key={x} points={titik(l, [[x, F, N], [x, F, D]])} stroke="#8A4E2C" strokeWidth={3} />
      ))}
      {[1.4, 1.8, 2.3, 2.9, 3.6, 4.5, 5.4].map((z) => (
        <polyline key={z} points={titik(l, [[-W, F, z], [W, F, z]])} stroke="#8A4E2C" strokeWidth={3} />
      ))}
      {/* Berkas cahaya matahari dari jendela ke lantai. */}
      <polygon points={titik(l, [[W, -1.0, 2.6], [W, -1.0, 3.9], [0.4, F, 3.3], [0.9, F, 2.0]])} fill="#FFE6A8" opacity={0.14} />
    </g>
  )
  const tengahBawah = null
  const depan = (
    <g>
      {/* Meja kayu dekat kamera, cangkir dan lampu minyak di atasnya. */}
      <polygon points={titik(l, [[meja.x1, meja.atas, meja.z1], [meja.x2, meja.atas, meja.z1], [meja.x2, meja.atas, meja.z2], [meja.x1, meja.atas, meja.z2]])} fill="#B9773F" stroke={GARIS_SET} strokeWidth={6} strokeLinejoin="round" />
      <polygon points={titik(l, [[meja.x1, meja.atas, meja.z1], [meja.x2, meja.atas, meja.z1], [meja.x2, meja.atas + 0.1, meja.z1], [meja.x1, meja.atas + 0.1, meja.z1]])} fill="#8C5328" stroke={GARIS_SET} strokeWidth={6} strokeLinejoin="round" />
      {[[meja.x1 + 0.1, meja.z1], [meja.x2 - 0.1, meja.z1], [meja.x1 + 0.1, meja.z2]].map(([x, z]) => (
        <polygon key={`${x}${z}`} points={titik(l, [[x - 0.05, meja.atas + 0.1, z], [x + 0.05, meja.atas + 0.1, z], [x + 0.05, F, z], [x - 0.05, F, z]])} fill="#7A4622" stroke={GARIS_SET} strokeWidth={5} />
      ))}
      <g transform={`translate(${cangkir.x + gx} ${cangkir.y}) rotate(${gx * 0.8})`}>
        <path d="M -34 0 L -40 -76 L 40 -76 L 34 0 Z" fill="#D9C6A2" stroke={GARIS_SET} strokeWidth={6} strokeLinejoin="round" />
        <ellipse cx={0} cy={-76} rx={40} ry={9} fill="#7A3E2A" stroke={GARIS_SET} strokeWidth={5} />
      </g>
      <g transform={`translate(${lampu.x} ${lampu.y})`}>
        <path d="M -60 0 C -60 -40, 50 -40, 70 -22 L 96 -30 L 80 -6 C 50 6, -40 8, -60 0 Z" fill="#B5652F" stroke={GARIS_SET} strokeWidth={6} strokeLinejoin="round" />
        <path d={`M 92 -34 C ${86 + Math.sin(frame * 0.5) * 3} -60, 104 -70, ${98 + Math.sin(frame * 0.7) * 3} -88 C 112 -64, 108 -44, 96 -34 Z`} fill="#FFC85A" />
        <circle cx={96} cy={-50} r={120} fill="url(#cahayaLampu)" />
      </g>
    </g>
  )
  return { belakang, tengahBawah, depan }
}

// ───────────────────────── Jalan Pompeii + Vesuvius ─────────────────────────

const J = { lantai: 1.6, trotoar: 1.25, tepi: 2.6, dinding: 4.3, atap: -3.6, jauh: 70, dekat: 1.4 }

/** Pohon pinus payung (untuk perbandingan bentuk awan letusan). */
function PinusPayung({ x, y, s, opacity }: { x: number; y: number; s: number; opacity: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={opacity} fill="none" stroke="#FFFFFF" strokeWidth={6 / s} strokeDasharray={`${18 / s} ${12 / s}`} strokeLinecap="round">
      <path d="M -8 0 L -6 -150 C -20 -170, -60 -180, -70 -200 M 6 0 L 6 -150 C 20 -175, 50 -185, 60 -205" />
      <path d="M -160 -210 C -170 -260, -90 -300, -20 -290 C 40 -310, 150 -290, 165 -235 C 175 -205, 120 -190, 60 -198 C 10 -185, -60 -186, -110 -192 C -150 -190, -165 -200, -160 -210 Z" />
    </g>
  )
}

/** Awan letusan berbentuk pinus: batang naik dari kawah lalu melebar seperti payung. g = 0..1 pertumbuhan. */
function AwanLetusan({ g, frame }: { g: number; frame: number }) {
  if (g <= 0) return null
  const kx = 545
  const ky = 760
  const tinggi = 120 + 640 * g
  const lebar = 90 + 520 * Math.max(0, g - 0.25)
  const puncak = ky - tinggi
  const goyang = Math.sin(frame * 0.05) * 6
  const gumpal = Array.from({ length: 11 }, (_, i) => {
    const u = i / 10
    return { x: kx - lebar / 2 + lebar * u + goyang, y: puncak + Math.sin(u * Math.PI * 3 + frame * 0.04) * 16, r: 50 + 60 * g * (1 - Math.abs(u - 0.5)) }
  })
  return (
    <g>
      <path d={`M ${kx - 26} ${ky} C ${kx - 40} ${ky - tinggi * 0.5}, ${kx - 60 + goyang} ${puncak + 80}, ${kx - 70 + goyang} ${puncak + 30} L ${kx + 70 + goyang} ${puncak + 30} C ${kx + 60 + goyang} ${puncak + 80}, ${kx + 40} ${ky - tinggi * 0.5}, ${kx + 26} ${ky} Z`} fill="#6F625A" stroke={GARIS_SET} strokeWidth={6} />
      {gumpal.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={c.r} fill={i % 2 ? '#7D7068' : '#8E8077'} stroke={GARIS_SET} strokeWidth={6} />)}
      {gumpal.map((c, i) => <circle key={`d${i}`} cx={c.x} cy={c.y + 6} r={c.r - 6} fill={i % 2 ? '#7D7068' : '#8E8077'} />)}
      {gumpal.map((c, i) => <circle key={`s${i}`} cx={c.x - c.r * 0.3} cy={c.y - c.r * 0.35} r={c.r * 0.35} fill="#A89A8F" opacity={0.7} />)}
    </g>
  )
}

export function setJalan({ letusan, abu, frame, pinus = 0 }: { letusan: number; abu: number; frame: number; pinus?: number }): Omit<Lapisan, 'tengah'> & { tengahBawah: ReactNode } {
  const l = LENSA_JALAN
  const { lantai: F, trotoar: T, tepi: E, dinding: W, atap: A, jauh: Zj, dekat: Zd } = J
  const langitAtas = campur('#7FB2CC', '#4A3F3A', abu)
  const langitBawah = campur('#F4E3BF', '#8A7766', abu)
  // Tiap bangunan: rentang Z, warna plester, ada pintu toko atau tidak.
  const warna = ['#C8452F', '#E2C08A', '#B9573A', '#EAD7AE', '#A23A28', '#D9A866', '#E8CFA0', '#B44A30']
  const deret = [2, 6.5, 11, 15, 19.5, 24, 29, 34, 40, 47, 55, Zj]
  const bangunan = (sisi: -1 | 1) =>
    deret.slice(0, -1).map((z1, i) => {
      const z2 = deret[i + 1]
      const X = sisi * W
      const w = warna[(i * 3 + (sisi > 0 ? 1 : 0)) % warna.length]
      const atap = A + (acak(i * 7 + sisi) - 0.5) * 1.2
      const pz1 = z1 + (z2 - z1) * 0.25
      const pz2 = z1 + (z2 - z1) * 0.62
      return (
        <g key={`${sisi}${i}`}>
          <polygon points={titik(l, [[X, atap, z1], [X, atap, z2], [X, T, z2], [X, T, z1]])} fill={w} stroke={GARIS_SET} strokeWidth={z1 < 10 ? 5 : 2.5} strokeLinejoin="round" />
          <polygon points={titik(l, [[X, 0.3, z1], [X, 0.3, z2], [X, T, z2], [X, T, z1]])} fill="#000000" opacity={0.12} />
          <polygon points={titik(l, [[X, atap - 0.25, z1], [X, atap - 0.25, z2], [X - sisi * 0.6, atap - 0.05, z2], [X - sisi * 0.6, atap - 0.05, z1]])} fill="#9C4A2C" stroke={GARIS_SET} strokeWidth={z1 < 10 ? 4 : 2} />
          {/* Pintu atau bukaan toko. */}
          <polygon points={titik(l, [[X, -0.7, pz1], [X, -0.7, pz2], [X, T, pz2], [X, T, pz1]])} fill={i % 3 === 1 ? '#3A2A20' : '#2A1E17'} stroke={GARIS_SET} strokeWidth={z1 < 10 ? 5 : 2} />
          {i % 2 === 0 ? <polygon points={titik(l, [[X, -2.2, pz1], [X, -2.2, pz1 + (pz2 - pz1) * 0.5], [X, -1.6, pz1 + (pz2 - pz1) * 0.5], [X, -1.6, pz1]])} fill="#2A1E17" /> : null}
        </g>
      )
    })
  const batu = [-1.3, 0, 1.3]
  const belakang = (
    <g>
      <defs>
        <linearGradient id="langitJalan" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={langitAtas} />
          <stop offset="1" stopColor={langitBawah} />
        </linearGradient>
      </defs>
      <rect x={-400} y={-400} width={1880} height={1400} fill="url(#langitJalan)" />
      {/* Vesuvius: dua punuk (Somma dan kerucut utama) di ujung jalan. */}
      <path d="M -100 990 L 120 900 C 220 840, 300 800, 380 790 C 430 785, 470 772, 515 760 L 575 760 C 640 780, 720 820, 820 860 C 900 890, 1000 930, 1180 990 Z" fill={campur('#6C7A70', '#3F3A36', abu)} stroke={GARIS_SET} strokeWidth={5} strokeLinejoin="round" />
      <path d="M 300 830 C 360 812, 420 806, 470 800 M 640 800 C 700 820, 760 850, 820 880" stroke="#000000" strokeOpacity={0.18} strokeWidth={6} fill="none" />
      <AwanLetusan g={letusan} frame={frame} />
      {pinus > 0 ? <PinusPayung x={860} y={560} s={0.9} opacity={pinus} /> : null}
      {/* Jalan batu dengan trotoar tinggi dan batu penyeberangan khas Pompeii. */}
      <polygon points={titik(l, [[-E, F, Zd], [E, F, Zd], [E, F, Zj], [-E, F, Zj]])} fill="#6E6A66" />
      {Array.from({ length: 26 }, (_, i) => {
        const z = Zd + i ** 1.55 * 0.5
        return <polyline key={i} points={titik(l, [[-E, F, z], [E, F, z]])} stroke="#55514E" strokeWidth={Math.max(1.5, 8 / z)} />
      })}
      {[-1.9, -1.1, -0.35, 0.35, 1.1, 1.9].map((x) => <polyline key={x} points={titik(l, [[x, F, Zd], [x, F, Zj]])} stroke="#55514E" strokeWidth={3} />)}
      {[-0.75, 0.75].map((x) => <polyline key={`r${x}`} points={titik(l, [[x, F, Zd], [x, F, Zj]])} stroke="#46423F" strokeWidth={9} opacity={0.6} />)}
      {[-1, 1].map((s) => (
        <g key={s}>
          <polygon points={titik(l, [[s * E, T, Zd], [s * W, T, Zd], [s * W, T, Zj], [s * E, T, Zj]])} fill="#B9AC97" />
          <polygon points={titik(l, [[s * E, T, Zd], [s * E, T, Zj], [s * E, F, Zj], [s * E, F, Zd]])} fill="#8D8273" stroke={GARIS_SET} strokeWidth={4} />
        </g>
      ))}
      {bangunan(-1)}
      {bangunan(1)}
      {batu.map((x) => {
        const p = proyeksi(l, x, F - 0.35, 8)
        const b = proyeksi(l, x, F, 8)
        const rx = (l.f * 0.42) / 8
        return (
          <g key={x}>
            <rect x={p.x - rx} y={p.y} width={rx * 2} height={b.y - p.y} fill="#7D776F" stroke={GARIS_SET} strokeWidth={4} />
            <ellipse cx={p.x} cy={p.y} rx={rx} ry={rx * 0.32} fill="#A39C91" stroke={GARIS_SET} strokeWidth={4} />
          </g>
        )
      })}
    </g>
  )
  return { belakang, tengahBawah: null, depan: null }
}

/** Batu apung (pumice) jatuh dari langit, di layar penuh. kekuatan 0..1. */
export function BatuJatuh({ frame, kekuatan }: { frame: number; kekuatan: number }) {
  if (kekuatan <= 0) return null
  const n = Math.round(46 * kekuatan)
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const cepat = 14 + acak(i) * 18
        const ukuran = 6 + acak(i + 50) * 16
        const x = -100 + acak(i + 100) * 1280 + Math.sin((frame + i * 9) * 0.05) * 10
        const y = ((frame * cepat + acak(i + 200) * 2400) % 2300) - 200
        return <ellipse key={i} cx={x} cy={y} rx={ukuran} ry={ukuran * 0.8} transform={`rotate(${(frame * 4 + i * 37) % 360} ${x} ${y})`} fill={i % 3 ? '#D8CEBE' : '#BDB2A2'} stroke={GARIS_SET} strokeWidth={3} opacity={0.95} />
      })}
      {/* Kabut abu tipis. */}
      <rect x={-400} y={-400} width={1880} height={2720} fill="#6B5B4E" opacity={0.18 * kekuatan} />
    </g>
  )
}
