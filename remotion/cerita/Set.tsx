import type { ReactNode } from 'react'
import type { NaskahCerita, Ruang, Shot } from './tipe'
import { setGua, setRuang } from './Ruang'

// Perpustakaan set (panggung) format cerita. Digambar dengan perspektif satu titik yang benar:
// titik dunia (X kanan, Y bawah, Z menjauh, dalam meter) diproyeksikan ke layar 1080x1920.
// Tiap set punya lapisan belakang dan depan (paralaks); tokoh berada di antaranya.
// Era, waktu, cuaca, dan peristiwa mengubah palet dan isi set, jadi satu set bisa dipakai banyak cerita.

export const GARIS_SET = '#2A2320'

export type Lensa = { f: number; hx: number; hy: number }
export const proyeksi = (l: Lensa, X: number, Y: number, Z: number) => ({ x: l.hx + (l.f * X) / Z, y: l.hy + (l.f * Y) / Z })
export const titik = (l: Lensa, pts: [number, number, number][]) =>
  pts.map(([X, Y, Z]) => { const p = proyeksi(l, X, Y, Z); return `${p.x.toFixed(1)},${p.y.toFixed(1)}` }).join(' ')

/** Tinggi boneka (telapak sampai ubun-ubun) pada skala 1, lihat Boneka.tsx. */
export const TINGGI_BONEKA = 578
export const posisiTokoh = (l: Lensa, X: number, Ylantai: number, Z: number, tinggi = 1.6) => {
  const p = proyeksi(l, X, Ylantai, Z)
  return { x: p.x, y: p.y, skala: (l.f * tinggi) / Z / TINGGI_BONEKA }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const campur = (c1: string, c2: string, t: number) => {
  const h = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
  const [a, b] = [h(c1), h(c2)]
  const k = Math.max(0, Math.min(1, t))
  return `#${a.map((v, i) => Math.round(lerp(v, b[i], k)).toString(16).padStart(2, '0')).join('')}`
}
/** Angka acak tetap dari bilangan bulat (sama di setiap render). */
export const acak = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

export type Suasana = {
  era: NaskahCerita['era']
  waktu: Shot['waktu']
  cuaca: Shot['cuaca']
  peristiwa: Shot['peristiwa']
  /** Kekuatan peristiwa 0..1 (naik dari shot ke shot). */
  kuat: number
  varian: Shot['varian']
  frame: number
  /** 0..1 per video (dari judul + set): memilih palet, susunan, dan hiasan supaya latar tidak selalu sama. */
  seed?: number
  /** Emoji benda topik yang dipajang di rak, poster, dan meja. */
  properti?: string[]
  /** Rancangan ruangan dari agen naskah untuk set ruang. */
  ruang?: Ruang
}

export type HasilSet = {
  lensa: Lensa
  belakang: ReactNode
  depan: ReactNode
  /** Tinggi lantai (Y) di posisi X, untuk menapakkan kaki tokoh. */
  lantai: (X: number) => number
  /** Z tokoh untuk posisi kiri/tengah/kanan. */
  tempat: { X: number; Z: number }[]
  /** Titik fokus kamera "langit" (layar). */
  langit: [number, number]
}

// ───────────────────────── Langit dan benda jauh ─────────────────────────

export function warnaLangit(s: Suasana): [string, string] {
  let [atas, bawah] = s.waktu === 'malam' ? ['#0E1A33', '#2F3D63'] : s.waktu === 'sore' ? ['#5B6FA8', '#F6B26B'] : ['#7FB2CC', '#F4E3BF']
  if (s.cuaca === 'mendung' || s.cuaca === 'kabut' || s.cuaca === 'salju') [atas, bawah] = [campur(atas, '#8E949A', 0.6), campur(bawah, '#C9CCCF', 0.6)]
  if (s.cuaca === 'hujan' || s.cuaca === 'badai') [atas, bawah] = [campur(atas, '#3E4650', 0.7), campur(bawah, '#7A828A', 0.7)]
  if (s.cuaca === 'abu' || s.peristiwa === 'letusan') {
    const a = s.cuaca === 'abu' ? 1 : s.kuat
    ;[atas, bawah] = [campur(atas, '#4A3F3A', a), campur(bawah, '#8A7766', a)]
  }
  if (s.peristiwa === 'kebakaran') [atas, bawah] = [campur(atas, '#4A2A22', 0.5 * s.kuat), campur(bawah, '#E8763A', 0.6 * s.kuat)]
  return [atas, bawah]
}

function Langit({ s, id }: { s: Suasana; id: string }) {
  const [atas, bawah] = warnaLangit(s)
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={atas} />
          <stop offset="1" stopColor={bawah} />
        </linearGradient>
      </defs>
      <rect x={-400} y={-400} width={1880} height={1500} fill={`url(#${id})`} />
      {s.waktu === 'malam' && s.cuaca === 'cerah'
        ? Array.from({ length: 40 }, (_, i) => <circle key={i} cx={acak(i) * 1080} cy={acak(i + 9) * 700} r={1.5 + acak(i + 3) * 2.5} fill="#FFFFFF" opacity={0.4 + 0.5 * Math.abs(Math.sin(s.frame * 0.05 + i))} />)
        : null}
      {s.waktu === 'malam' && s.cuaca !== 'hujan' && s.cuaca !== 'badai' ? <circle cx={820} cy={440} r={46} fill="#F4EBD0" stroke={GARIS_SET} strokeWidth={4} /> : null}
      {s.waktu !== 'malam' && (s.cuaca === 'cerah') ? <circle cx={820} cy={s.waktu === 'sore' ? 760 : 470} r={s.waktu === 'sore' ? 80 : 56} fill={s.waktu === 'sore' ? '#FFB45A' : '#FFF1C2'} opacity={0.9} /> : null}
      {s.cuaca === 'mendung' || s.cuaca === 'hujan' || s.cuaca === 'badai'
        ? Array.from({ length: 7 }, (_, i) => {
            const x = ((acak(i) * 1400 + s.frame * (0.4 + acak(i + 1) * 0.6)) % 1600) - 300
            const y = 120 + acak(i + 5) * 420
            const w = 160 + acak(i + 2) * 200
            return <ellipse key={i} cx={x} cy={y} rx={w} ry={w * 0.28} fill={campur(atas, '#FFFFFF', 0.25)} opacity={0.75} />
          })
        : null}
    </g>
  )
}

/** Awan letusan berbentuk pinus: batang naik dari kawah lalu melebar seperti payung. g = 0..1 pertumbuhan. */
export function AwanLetusan({ g, frame, kx = 545, ky = 760 }: { g: number; frame: number; kx?: number; ky?: number }) {
  if (g <= 0) return null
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
      {/* Cahaya lava di kawah. */}
      <ellipse cx={kx} cy={ky + 4} rx={34} ry={10} fill="#FF7A2A" opacity={0.6 + 0.3 * Math.sin(frame * 0.3)} />
    </g>
  )
}

/** Gunung di kaki langit: 'api' (gunung berapi dua punuk), 'tinggi' (pegunungan bersalju), 'bukit' (bukit landai). */
function GunungJauh({ jenis, hy, warna, s }: { jenis: 'api' | 'tinggi' | 'bukit' | 'pasir'; hy: number; warna: string; s: Suasana }) {
  const g = { stroke: GARIS_SET, strokeWidth: 5, strokeLinejoin: 'round' as const }
  if (jenis === 'api') {
    const pertumbuhan = s.peristiwa === 'letusan' ? s.kuat : 0
    return (
      <g>
        <path d={`M -100 ${hy + 10} L 120 ${hy - 80} C 220 ${hy - 140}, 300 ${hy - 180}, 380 ${hy - 190} C 430 ${hy - 195}, 470 ${hy - 208}, 515 ${hy - 220} L 575 ${hy - 220} C 640 ${hy - 200}, 720 ${hy - 160}, 820 ${hy - 120} C 900 ${hy - 90}, 1000 ${hy - 50}, 1180 ${hy + 10} Z`} fill={warna} {...g} />
        <AwanLetusan g={pertumbuhan} frame={s.frame} ky={hy - 220} />
      </g>
    )
  }
  if (jenis === 'tinggi') {
    return (
      <g>
        <path d={`M -100 ${hy + 10} L 80 ${hy - 260} L 200 ${hy - 120} L 380 ${hy - 380} L 560 ${hy - 140} L 700 ${hy - 300} L 900 ${hy - 90} L 1000 ${hy - 200} L 1180 ${hy + 10} Z`} fill={warna} {...g} />
        <path d={`M 80 ${hy - 260} L 120 ${hy - 200} L 60 ${hy - 214} Z M 380 ${hy - 380} L 440 ${hy - 290} L 400 ${hy - 300} L 350 ${hy - 280} L 330 ${hy - 300} Z M 700 ${hy - 300} L 740 ${hy - 240} L 690 ${hy - 250} L 660 ${hy - 236} Z`} fill="#F2F4F6" stroke={GARIS_SET} strokeWidth={3} />
      </g>
    )
  }
  if (jenis === 'pasir') return <path d={`M -100 ${hy + 10} C 100 ${hy - 90}, 300 ${hy - 120}, 520 ${hy - 40} C 700 ${hy - 110}, 900 ${hy - 130}, 1180 ${hy - 20} L 1180 ${hy + 10} Z`} fill={warna} {...g} />
  return <path d={`M -100 ${hy + 10} C 120 ${hy - 110}, 300 ${hy - 90}, 460 ${hy - 50} C 640 ${hy - 120}, 860 ${hy - 140}, 1180 ${hy - 30} L 1180 ${hy + 10} Z`} fill={warna} {...g} />
}

// ───────────────────────── Benda kecil ─────────────────────────

export function Api({ x, y, s, frame, n = 0 }: { x: number; y: number; s: number; frame: number; n?: number }) {
  const g = (k: number) => Math.sin(frame * 0.45 + n * 2 + k) * 10
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={`M -60 0 C -80 -60, -40 -100, ${-20 + g(1)} -170 C 0 -110, 20 -140, ${30 + g(2)} -210 C 50 -130, 90 -90, 60 0 Z`} fill="#E8572A" stroke={GARIS_SET} strokeWidth={5} strokeLinejoin="round" />
      <path d={`M -36 0 C -46 -40, -20 -70, ${-6 + g(3)} -110 C 10 -70, 30 -80, ${30 + g(4)} -130 C 44 -70, 60 -40, 40 0 Z`} fill="#FFB13B" />
      <path d={`M -16 0 C -20 -26, 0 -40, ${4 + g(5)} -64 C 14 -40, 26 -30, 20 0 Z`} fill="#FFE9A0" />
    </g>
  )
}

function Asap({ x, y, s, frame, n = 0, warna = '#5A524E' }: { x: number; y: number; s: number; frame: number; n?: number; warna?: string }) {
  return (
    <g>
      {Array.from({ length: 6 }, (_, i) => {
        const u = ((frame * 0.012 + i / 6 + n * 0.13) % 1)
        return <circle key={i} cx={x + Math.sin(u * 6 + n) * 40 * s + u * 60 * s} cy={y - u * 600 * s} r={(40 + u * 110) * s} fill={warna} opacity={0.75 * (1 - u)} />
      })}
    </g>
  )
}

function Pohon({ x, y, s, jenis, salju }: { x: number; y: number; s: number; jenis: 'pinus' | 'bulat' | 'palem'; salju?: boolean }) {
  const g = { stroke: GARIS_SET, strokeWidth: 6 / Math.max(0.3, s) * s, strokeLinejoin: 'round' as const }
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {jenis === 'palem' ? (
        <g>
          <path d="M -10 0 C -4 -120, 20 -240, 40 -330 L 56 -326 C 40 -240, 18 -120, 12 0 Z" fill="#8A6038" {...g} />
          {[-150, -100, -30, 30, 90].map((a, i) => <path key={i} d={`M 48 -330 Q ${48 + Math.cos(((a - 90) * Math.PI) / 180) * 120} ${-330 + Math.sin(((a - 90) * Math.PI) / 180) * 60 - 40} ${48 + Math.cos(((a - 90) * Math.PI) / 180) * 190} ${-330 + Math.sin(((a - 90) * Math.PI) / 180) * 120 + 40}`} stroke="#4E7A3A" strokeWidth={26} fill="none" strokeLinecap="round" />)}
        </g>
      ) : jenis === 'pinus' ? (
        <g>
          <rect x={-12} y={-60} width={24} height={60} fill="#6B4428" {...g} />
          {[0, 1, 2].map((i) => <path key={i} d={`M ${-110 + i * 22} ${-50 - i * 90} L 0 ${-200 - i * 90} L ${110 - i * 22} ${-50 - i * 90} Z`} fill={salju ? '#E9EEF0' : '#3F6B45'} {...g} />)}
          {salju ? [0, 1, 2].map((i) => <path key={`h${i}`} d={`M ${-70 + i * 16} ${-90 - i * 90} L 0 ${-170 - i * 90} L ${70 - i * 16} ${-90 - i * 90} Z`} fill="#3F6B45" />) : null}
        </g>
      ) : (
        <g>
          <rect x={-16} y={-110} width={32} height={110} fill="#6B4428" {...g} />
          <circle cx={0} cy={-190} r={110} fill="#4F7F45" {...g} />
          <circle cx={-50} cy={-230} r={50} fill="#5E9152" />
        </g>
      )}
    </g>
  )
}

// ───────────────────────── Rumah (interior) ─────────────────────────

const PALET_RUMAH = {
  kuno: { dinding: '#E2C08A', sisi: '#D4B27E', bawah: '#962C1F', lantai: '#A9643A', garisLantai: '#8A4E2C', langit: '#4A3426' },
  abad_pertengahan: { dinding: '#8D8579', sisi: '#7D766B', bawah: '#6B6358', lantai: '#5E4632', garisLantai: '#47331F', langit: '#3A2C22' },
  '1800an': { dinding: '#5E7A5A', sisi: '#52704E', bawah: '#5A3A22', lantai: '#8A5A34', garisLantai: '#6E4426', langit: '#E7DCC4' },
  '1900an': { dinding: '#C9A98A', sisi: '#BB9B7C', bawah: '#6E4426', lantai: '#9A6A3E', garisLantai: '#7A4E2A', langit: '#EFE6D2' },
  modern: { dinding: '#E9E6E0', sisi: '#DCD8D0', bawah: '#CFC9BE', lantai: '#C9A77E', garisLantai: '#AE8C64', langit: '#F4F2EE' },
} as const

export function setRumah(s: Suasana): HasilSet {
  const l: Lensa = { f: 900, hx: 540, hy: 900 }
  const W = 3, F = 1.7, C = -1.6, D = 6, N = 1.1
  const p = PALET_RUMAH[s.era]
  const malam = s.waktu === 'malam'
  const [langitAtas, langitBawah] = warnaLangit(s)
  const getar = s.peristiwa === 'gempa' ? s.kuat : 0
  const gx = getar ? Math.sin(s.frame * 2.7) * 3 * getar : 0
  const meja = { x1: 0.7, x2: 2.6, z1: 1.9, z2: 2.7, atas: 0.95 }
  const cangkir = proyeksi(l, 1.35, meja.atas, 2.1)
  const lampu = proyeksi(l, 2.05, meja.atas, 2.25)
  const kilat = s.peristiwa === 'petir' || s.cuaca === 'badai' ? (s.frame % 70 < 3 ? 1 : 0) : 0
  const jendela = kilat ? '#FFFFFF' : malam ? '#1B2A4A' : s.peristiwa === 'kebakaran' ? '#F08A3A' : campur(langitBawah, '#FFF4D6', 0.4)
  const pintu = s.peristiwa === 'kebakaran' ? '#F2A050' : malam ? '#22304E' : '#F3E2BE'
  const air = s.peristiwa === 'banjir' ? 0.25 + 0.6 * s.kuat : 0
  const quad = (pts: [number, number, number][], fill: string, extra: object = {}) => <polygon points={titik(l, pts)} fill={fill} {...extra} />
  const belakang = (
    <g>
      <rect x={-300} y={-300} width={1680} height={2520} fill="#3B2A20" />
      {quad([[-W, C, N], [W, C, N], [W, C, D], [-W, C, D]], p.langit)}
      {s.era === 'kuno' || s.era === 'abad_pertengahan' ? [1.6, 2.4, 3.4, 4.6].map((z) => <g key={z}>{quad([[-W, C, z], [W, C, z], [W, C + 0.12, z + 0.05], [-W, C + 0.12, z + 0.05]], '#2E2018')}</g>) : null}
      {quad([[-W, C, N], [-W, C, D], [-W, F, D], [-W, F, N]], campur(p.sisi, '#000000', 0.08))}
      {quad([[W, C, N], [W, C, D], [W, F, D], [W, F, N]], p.sisi)}
      {quad([[-W, 0.6, N], [-W, 0.6, D], [-W, F, D], [-W, F, N]], campur(p.bawah, '#000000', 0.12))}
      {quad([[W, 0.6, N], [W, 0.6, D], [W, F, D], [W, F, N]], campur(p.bawah, '#000000', 0.06))}
      {quad([[-W, C, D], [W, C, D], [W, F, D], [-W, F, D]], p.dinding)}
      {/* Tekstur dinding per era. */}
      {s.era === 'abad_pertengahan'
        ? Array.from({ length: 6 }, (_, r) => Array.from({ length: 6 }, (_, c) => <g key={`${r}-${c}`}>{quad([[-W + c + (r % 2) * 0.5, C + r * 0.38, D], [-W + c + (r % 2) * 0.5 + 0.95, C + r * 0.38, D], [-W + c + (r % 2) * 0.5 + 0.95, C + r * 0.38 + 0.34, D], [-W + c + (r % 2) * 0.5, C + r * 0.38 + 0.34, D]], 'none', { stroke: '#5E574D', strokeWidth: 3 })}</g>))
        : s.era === '1800an' || s.era === '1900an'
          ? Array.from({ length: 13 }, (_, i) => <g key={i}>{quad([[-W + i * 0.48, C, D], [-W + i * 0.48 + 0.12, C, D], [-W + i * 0.48 + 0.12, 0.6, D], [-W + i * 0.48, 0.6, D]], '#000000', { opacity: 0.07 })}</g>)
          : null}
      {quad([[-W, 0.6, D], [W, 0.6, D], [W, F, D], [-W, F, D]], p.bawah)}
      {quad([[-W, 0.55, D], [W, 0.55, D], [W, 0.62, D], [-W, 0.62, D]], '#1F1712')}
      {s.era === 'kuno' ? [-1.8, -0.6, 0.6, 1.8].map((x) => <g key={x}>{quad([[x - 0.45, 0.8, D], [x + 0.45, 0.8, D], [x + 0.45, 1.5, D], [x - 0.45, 1.5, D]], 'none', { stroke: '#1F1712', strokeWidth: 3, opacity: 0.6 })}</g>) : null}
      {/* Gambar di dinding: fresko (kuno), lukisan berbingkai (lainnya). */}
      {s.era !== 'abad_pertengahan' ? (
        <g>
          {quad([[0.5, -1.15, D], [2.4, -1.15, D], [2.4, 0.15, D], [0.5, 0.15, D]], s.era === 'kuno' ? '#1F1712' : '#6B4428', { stroke: GARIS_SET, strokeWidth: 4 })}
          {quad([[0.62, -1.03, D], [2.28, -1.03, D], [2.28, 0.03, D], [0.62, 0.03, D]], '#7FA39A')}
          {quad([[0.62, -0.3, D], [1.2, -0.75, D], [1.6, -0.45, D], [2.0, -0.85, D], [2.28, -0.5, D], [2.28, 0.03, D], [0.62, 0.03, D]], '#4F7466')}
        </g>
      ) : (
        // Perapian dengan api menyala (abad pertengahan).
        <g>
          {quad([[0.4, -0.4, D], [2.4, -0.4, D], [2.4, F, D], [0.4, F, D]], '#6B6358', { stroke: GARIS_SET, strokeWidth: 5 })}
          {quad([[0.75, 0.3, D], [2.05, 0.3, D], [2.05, F, D], [0.75, F, D]], '#1A1210')}
          <Api x={proyeksi(l, 1.4, F, D).x} y={proyeksi(l, 1.4, F, D).y} s={0.55} frame={s.frame} />
        </g>
      )}
      {/* Rak dengan guci/kendi/buku. */}
      {quad([[-2.4, -0.25, D], [-0.5, -0.25, D], [-0.5, -0.17, D], [-2.4, -0.17, D]], '#5A3A22', { stroke: GARIS_SET, strokeWidth: 3 })}
      {[[-2.15, 0.34, '#B5652F'], [-1.65, 0.26, '#C77B3E'], [-1.2, 0.4, '#A9572A'], [-0.8, 0.22, '#D9B98C']].map(([x, t, w], i) => {
        const q = proyeksi(l, x as number, -0.25, D)
        const k = (l.f / D) * (t as number)
        return s.era === 'modern' || s.era === '1900an' ? (
          <rect key={i} x={q.x - k * 0.18} y={q.y - k} width={k * 0.32} height={k} fill={['#8A3B2E', '#3F5E7E', '#6F7B3C', '#C9A24A'][i]} stroke={GARIS_SET} strokeWidth={3} />
        ) : (
          <path key={i} transform={`translate(${q.x} ${q.y})`} d={`M ${-k * 0.18} 0 C ${-k * 0.5} ${-k * 0.3}, ${-k * 0.45} ${-k * 0.8}, ${-k * 0.12} ${-k * 0.9} L ${-k * 0.1} ${-k} L ${k * 0.1} ${-k} L ${k * 0.12} ${-k * 0.9} C ${k * 0.45} ${-k * 0.8}, ${k * 0.5} ${-k * 0.3}, ${k * 0.18} 0 Z`} fill={w as string} stroke={GARIS_SET} strokeWidth={3} />
        )
      })}
      {/* Pintu kiri dan jendela kanan memperlihatkan luar (siang/malam/api). */}
      {quad([[-W, -0.5, 3.4], [-W, -0.5, 4.8], [-W, F, 4.8], [-W, F, 3.4]], pintu, { stroke: GARIS_SET, strokeWidth: 4 })}
      {quad([[W, -1.0, 2.6], [W, -1.0, 3.9], [W, 0.15, 3.9], [W, 0.15, 2.6]], jendela, { stroke: GARIS_SET, strokeWidth: 4 })}
      {quad([[W, -0.42, 2.6], [W, -0.42, 3.9], [W, -0.36, 3.9], [W, -0.36, 2.6]], GARIS_SET)}
      {s.era !== 'kuno' ? quad([[W, -1.0, 3.22], [W, -1.0, 3.28], [W, 0.15, 3.28], [W, 0.15, 3.22]], GARIS_SET) : null}
      {/* Lantai. */}
      {quad([[-W, F, N], [W, F, N], [W, F, D], [-W, F, D]], p.lantai)}
      {[-2.25, -1.5, -0.75, 0, 0.75, 1.5, 2.25].map((x) => <polyline key={x} points={titik(l, [[x, F, N], [x, F, D]])} stroke={p.garisLantai} strokeWidth={3} />)}
      {s.era === 'kuno' || s.era === 'modern' ? [1.4, 1.8, 2.3, 2.9, 3.6, 4.5, 5.4].map((z) => <polyline key={z} points={titik(l, [[-W, F, z], [W, F, z]])} stroke={p.garisLantai} strokeWidth={3} />) : null}
      {!malam && s.cuaca === 'cerah' ? quad([[W, -1.0, 2.6], [W, -1.0, 3.9], [0.4, F, 3.3], [0.9, F, 2.0]], '#FFE6A8', { opacity: 0.14 }) : null}
      {/* Asap api masuk di bawah langit-langit. */}
      {s.peristiwa === 'kebakaran' ? <rect x={-300} y={-300} width={1680} height={900} fill="#3A2E2A" opacity={0.5 * s.kuat} /> : null}
    </g>
  )
  const depan = (
    <g>
      {quad([[meja.x1, meja.atas, meja.z1], [meja.x2, meja.atas, meja.z1], [meja.x2, meja.atas, meja.z2], [meja.x1, meja.atas, meja.z2]], '#B9773F', { stroke: GARIS_SET, strokeWidth: 6, strokeLinejoin: 'round' })}
      {quad([[meja.x1, meja.atas, meja.z1], [meja.x2, meja.atas, meja.z1], [meja.x2, meja.atas + 0.1, meja.z1], [meja.x1, meja.atas + 0.1, meja.z1]], '#8C5328', { stroke: GARIS_SET, strokeWidth: 6, strokeLinejoin: 'round' })}
      {[[meja.x1 + 0.1, meja.z1], [meja.x2 - 0.1, meja.z1], [meja.x1 + 0.1, meja.z2]].map(([x, z]) => (
        <g key={`${x}${z}`}>{quad([[x - 0.05, meja.atas + 0.1, z], [x + 0.05, meja.atas + 0.1, z], [x + 0.05, F, z], [x - 0.05, F, z]], '#7A4622', { stroke: GARIS_SET, strokeWidth: 5 })}</g>
      ))}
      <g transform={`translate(${cangkir.x + gx} ${cangkir.y}) rotate(${gx * 0.8})`}>
        <path d="M -34 0 L -40 -76 L 40 -76 L 34 0 Z" fill="#D9C6A2" stroke={GARIS_SET} strokeWidth={6} strokeLinejoin="round" />
        <ellipse cx={0} cy={-76} rx={40} ry={9} fill="#7A3E2A" stroke={GARIS_SET} strokeWidth={5} />
      </g>
      <g transform={`translate(${lampu.x} ${lampu.y})`}>
        {s.era === 'modern' || s.era === '1900an' ? (
          <g>
            <rect x={-10} y={-150} width={20} height={150} fill="#3A3533" stroke={GARIS_SET} strokeWidth={5} />
            <path d="M -70 -150 L 70 -150 L 40 -230 L -40 -230 Z" fill="#E9D9B0" stroke={GARIS_SET} strokeWidth={6} strokeLinejoin="round" />
            <circle cx={0} cy={-170} r={160} fill="url(#cahayaLampu)" />
          </g>
        ) : (
          <g>
            <path d="M -60 0 C -60 -40, 50 -40, 70 -22 L 96 -30 L 80 -6 C 50 6, -40 8, -60 0 Z" fill="#B5652F" stroke={GARIS_SET} strokeWidth={6} strokeLinejoin="round" />
            <path d={`M 92 -34 C ${86 + Math.sin(s.frame * 0.5) * 3} -60, 104 -70, ${98 + Math.sin(s.frame * 0.7) * 3} -88 C 112 -64, 108 -44, 96 -34 Z`} fill="#FFC85A" />
            <circle cx={96} cy={-50} r={120} fill="url(#cahayaLampu)" />
          </g>
        )}
      </g>
      {air > 0 ? <AirNaik l={l} Y={F - air} lebar={W} frame={s.frame} zDekat={N} zJauh={D} /> : null}
    </g>
  )
  return { lensa: l, belakang, depan, lantai: () => F, tempat: [{ X: -1.0, Z: 3.3 }, { X: 0, Z: 3.1 }, { X: 1.0, Z: 3.4 }], langit: [880, 500] }
}

/** Permukaan air yang naik (banjir) dengan riak. */
function AirNaik({ l, Y, lebar, frame, zDekat, zJauh }: { l: Lensa; Y: number; lebar: number; frame: number; zDekat: number; zJauh: number }) {
  return (
    <g opacity={0.85}>
      <polygon points={titik(l, [[-lebar * 3, Y, zDekat], [lebar * 3, Y, zDekat], [lebar * 3, Y, zJauh], [-lebar * 3, Y, zJauh]])} fill="#5C7F8F" />
      {Array.from({ length: 8 }, (_, i) => {
        const z = zDekat + (i + ((frame * 0.01) % 1)) * ((zJauh - zDekat) / 8)
        const a = proyeksi(l, -lebar * 3, Y, z)
        const b = proyeksi(l, lebar * 3, Y, z)
        return <path key={i} d={`M ${a.x} ${a.y} Q ${(a.x + b.x) / 2} ${a.y - 8 + Math.sin(frame * 0.2 + i) * 6} ${b.x} ${b.y}`} stroke="#9FC2CF" strokeWidth={4} fill="none" />
      })}
    </g>
  )
}

// ───────────────────────── Jalan (kota per era) ─────────────────────────

export function setJalan(s: Suasana): HasilSet {
  const l: Lensa = { f: 900, hx: 540, hy: 980 }
  const F = 1.6, T = 1.25, E = 2.6, W = 4.3, A = -3.6, Zj = 70, Zd = 1.4
  const malam = s.waktu === 'malam'
  const kuno = s.era === 'kuno'
  const tengah = s.era === 'abad_pertengahan'
  const modern = s.era === 'modern'
  const bata = s.era === '1800an' || s.era === '1900an'
  const warna = kuno ? ['#C8452F', '#E2C08A', '#B9573A', '#EAD7AE', '#A23A28', '#D9A866', '#E8CFA0', '#B44A30']
    : tengah ? ['#E8DCC0', '#DCCDA8', '#EDE3CC', '#D6C49E']
    : bata ? ['#9A4B34', '#7E3D2C', '#A8583C', '#8C4430', '#6E5A4A']
    : ['#B9BEC4', '#8E99A6', '#D3D6DA', '#7C8794', '#A9B4BE']
  const deret = [2, 6.5, 11, 15, 19.5, 24, 29, 34, 40, 47, 55, Zj]
  const lampuNyala = malam ? '#FFD36A' : modern ? '#9FC3DA' : '#2A1E17'
  const api = s.peristiwa === 'kebakaran'
  const bangunan = (sisi: -1 | 1) =>
    deret.slice(0, -1).map((z1, i) => {
      const z2 = deret[i + 1]
      const X = sisi * W
      const w = warna[(i * 3 + (sisi > 0 ? 1 : 0)) % warna.length]
      const atap = (modern ? A - 2.5 : A) + (acak(i * 7 + sisi) - 0.5) * (modern ? 3 : 1.2)
      const tebal = z1 < 10 ? 5 : 2.5
      const pz1 = z1 + (z2 - z1) * 0.25
      const pz2 = z1 + (z2 - z1) * 0.62
      const jendela = (y1: number, y2: number, a: number, b: number) => (
        <polygon points={titik(l, [[X, y1, z1 + (z2 - z1) * a], [X, y1, z1 + (z2 - z1) * b], [X, y2, z1 + (z2 - z1) * b], [X, y2, z1 + (z2 - z1) * a]])} fill={malam && acak(i + y1 * 10) > 0.35 ? '#FFD36A' : lampuNyala === '#9FC3DA' ? '#9FC3DA' : '#2A1E17'} stroke={GARIS_SET} strokeWidth={tebal * 0.6} />
      )
      return (
        <g key={`${sisi}${i}`}>
          <polygon points={titik(l, [[X, atap, z1], [X, atap, z2], [X, T, z2], [X, T, z1]])} fill={w} stroke={GARIS_SET} strokeWidth={tebal} strokeLinejoin="round" />
          {/* Rangka kayu silang (abad pertengahan). */}
          {tengah ? <polyline points={titik(l, [[X, atap + 0.3, z1], [X, -0.6, z2], [X, atap + 0.3, z2], [X, -0.6, z1], [X, atap + 0.3, z1]])} fill="none" stroke="#5A3A22" strokeWidth={tebal * 1.6} /> : null}
          {tengah ? <polyline points={titik(l, [[X, -0.6, z1], [X, -0.6, z2]])} stroke="#5A3A22" strokeWidth={tebal * 1.6} /> : null}
          {/* Garis bata. */}
          {bata ? [-2.6, -1.8, -1.0, -0.2, 0.6].map((y) => <polyline key={y} points={titik(l, [[X, y, z1], [X, y, z2]])} stroke="#00000030" strokeWidth={tebal * 0.5} />) : null}
          <polygon points={titik(l, [[X, 0.3, z1], [X, 0.3, z2], [X, T, z2], [X, T, z1]])} fill="#000000" opacity={0.12} />
          {!modern ? <polygon points={titik(l, [[X, atap - 0.25, z1], [X, atap - 0.25, z2], [X - sisi * 0.6, atap - 0.05, z2], [X - sisi * 0.6, atap - 0.05, z1]])} fill={tengah ? '#6B4A32' : bata ? '#4A3A32' : '#9C4A2C'} stroke={GARIS_SET} strokeWidth={tebal * 0.8} /> : null}
          <polygon points={titik(l, [[X, -0.7, pz1], [X, -0.7, pz2], [X, T, pz2], [X, T, pz1]])} fill={modern ? '#5E7A90' : i % 3 === 1 ? '#3A2A20' : '#2A1E17'} stroke={GARIS_SET} strokeWidth={tebal} />
          {modern || bata ? [-2.4, -1.5].map((y) => <g key={y}>{jendela(y, y + 0.6, 0.12, 0.42)}{jendela(y, y + 0.6, 0.55, 0.85)}</g>) : i % 2 === 0 ? jendela(-2.2, -1.6, 0.25, 0.5) : null}
          {modern ? [-5.0, -4.1, -3.2].map((y) => y > atap ? <g key={y}>{jendela(y, y + 0.6, 0.12, 0.42)}{jendela(y, y + 0.6, 0.55, 0.85)}</g> : null) : null}
          {api && (i + (sisi > 0 ? 1 : 0)) % 3 === 0 && z1 < 30 ? (() => { const q = proyeksi(l, X - sisi * 0.3, atap, (z1 + z2) / 2); return <g><Asap x={q.x} y={q.y} s={9 / z1} frame={s.frame} n={i} /><Api x={q.x} y={q.y + 20} s={(6 / z1) * (0.6 + 0.6 * s.kuat)} frame={s.frame} n={i} /></g> })() : null}
        </g>
      )
    })
  const jauh = s.peristiwa === 'letusan' ? 'api' : s.varian === 'gunung' || s.varian === 'salju' ? 'tinggi' : 'bukit'
  const warnaGunung = campur(jauh === 'api' ? '#6C7A70' : '#7D8F86', '#3F3A36', s.peristiwa === 'letusan' ? s.kuat : malam ? 0.6 : 0)
  const jalanWarna = modern ? '#4A4C50' : tengah ? '#8A7258' : '#6E6A66'
  const air = s.peristiwa === 'banjir' ? 0.15 + 0.85 * s.kuat : 0
  const belakang = (
    <g>
      <Langit s={s} id="langitJalan" />
      <GunungJauh jenis={jauh} hy={l.hy} warna={warnaGunung} s={s} />
      <polygon points={titik(l, [[-E, F, Zd], [E, F, Zd], [E, F, Zj], [-E, F, Zj]])} fill={jalanWarna} />
      {!modern ? Array.from({ length: 26 }, (_, i) => { const z = Zd + i ** 1.55 * 0.5; return <polyline key={i} points={titik(l, [[-E, F, z], [E, F, z]])} stroke="#00000028" strokeWidth={Math.max(1.5, 8 / z)} /> }) : null}
      {!modern ? [-1.9, -1.1, -0.35, 0.35, 1.1, 1.9].map((x) => <polyline key={x} points={titik(l, [[x, F, Zd], [x, F, Zj]])} stroke="#00000028" strokeWidth={3} />) : null}
      {modern ? Array.from({ length: 14 }, (_, i) => { const z = 2 + i * 4.5; return <polygon key={i} points={titik(l, [[-0.08, F, z], [0.08, F, z], [0.08, F, z + 2], [-0.08, F, z + 2]])} fill="#E8E1C8" /> }) : null}
      {kuno ? [-0.75, 0.75].map((x) => <polyline key={`r${x}`} points={titik(l, [[x, F, Zd], [x, F, Zj]])} stroke="#46423F" strokeWidth={9} opacity={0.6} />) : null}
      {!tengah ? [-1, 1].map((k) => (
        <g key={k}>
          <polygon points={titik(l, [[k * E, T, Zd], [k * W, T, Zd], [k * W, T, Zj], [k * E, T, Zj]])} fill={modern ? '#A9A9A4' : '#B9AC97'} />
          <polygon points={titik(l, [[k * E, T, Zd], [k * E, T, Zj], [k * E, F, Zj], [k * E, F, Zd]])} fill={modern ? '#8E8E8A' : '#8D8273'} stroke={GARIS_SET} strokeWidth={4} />
        </g>
      )) : null}
      {bangunan(-1)}
      {bangunan(1)}
      {kuno ? [-1.3, 0, 1.3].map((x) => {
        const q = proyeksi(l, x, F - 0.35, 8)
        const b = proyeksi(l, x, F, 8)
        const rx = (l.f * 0.42) / 8
        return (
          <g key={x}>
            <rect x={q.x - rx} y={q.y} width={rx * 2} height={b.y - q.y} fill="#7D776F" stroke={GARIS_SET} strokeWidth={4} />
            <ellipse cx={q.x} cy={q.y} rx={rx} ry={rx * 0.32} fill="#A39C91" stroke={GARIS_SET} strokeWidth={4} />
          </g>
        )
      }) : null}
      {/* Tiang lampu jalan (1800an gas, 1900an/modern listrik). */}
      {bata || modern ? [5, 13, 24].map((z, i) => {
        const bawah = proyeksi(l, E + 0.3, T, z)
        const atas = proyeksi(l, E + 0.3, modern ? -2.6 : -1.6, z)
        const r = 900 / z
        return (
          <g key={i}>
            <line x1={bawah.x} y1={bawah.y} x2={atas.x} y2={atas.y} stroke="#2A2624" strokeWidth={Math.max(3, r * 0.12)} />
            <rect x={atas.x - r * 0.18} y={atas.y - r * 0.3} width={r * 0.36} height={r * 0.32} fill={malam ? '#FFD36A' : '#E8E1C8'} stroke={GARIS_SET} strokeWidth={Math.max(2, r * 0.04)} />
            {malam ? <circle cx={atas.x} cy={atas.y - r * 0.1} r={r * 1.4} fill="url(#cahayaLampu)" /> : null}
          </g>
        )
      }) : null}
      {air > 0 ? <AirNaik l={l} Y={F - air} lebar={W} frame={s.frame} zDekat={Zd} zJauh={Zj} /> : null}
    </g>
  )
  return {
    lensa: l,
    belakang,
    depan: null,
    lantai: (X) => (Math.abs(X) > E && !tengah ? T : F),
    tempat: [{ X: -0.85, Z: 3.5 }, { X: 0.2, Z: 3.3 }, { X: 1.0, Z: 3.6 }],
    langit: [545, 640],
  }
}

// ───────────────────────── Alam (pantai, hutan, gunung, gurun, salju, padang) ─────────────────────────

const PALET_ALAM = {
  pantai: { tanah: '#E6D2A2', garis: '#CDB680', jauh: 'bukit' as const, gunung: '#7E9C8A' },
  hutan: { tanah: '#5E7F44', garis: '#4E6C38', jauh: 'bukit' as const, gunung: '#56735A' },
  gunung: { tanah: '#8A8273', garis: '#6F6858', jauh: 'tinggi' as const, gunung: '#7C8792' },
  gurun: { tanah: '#E3B877', garis: '#C99E5E', jauh: 'pasir' as const, gunung: '#D9A866' },
  salju: { tanah: '#EEF2F4', garis: '#CFD8DE', jauh: 'tinggi' as const, gunung: '#8C9AA8' },
  padang: { tanah: '#8DAA55', garis: '#76924A', jauh: 'bukit' as const, gunung: '#6E8F6A' },
}

export function setAlam(s: Suasana): HasilSet {
  const l: Lensa = { f: 900, hx: 540, hy: 940 }
  const F = 1.6
  const v = s.varian
  const p = PALET_ALAM[v as keyof typeof PALET_ALAM] ?? PALET_ALAM.padang
  const malam = s.waktu === 'malam'
  const gelap = (c: string) => campur(c, '#1A2238', malam ? 0.5 : s.waktu === 'sore' ? 0.15 : 0)
  const jauh = s.peristiwa === 'letusan' ? 'api' : p.jauh
  const laut = v === 'pantai'
  // Gelombang tsunami/banjir di pantai: dinding air naik di kaki langit.
  const gelombang = laut && s.peristiwa === 'banjir' ? s.kuat : 0
  const benda = Array.from({ length: v === 'hutan' || v === 'salju' ? 34 : 14 }, (_, i) => ({ X: (acak(i * 3) - 0.5) * 18, Z: 4 + acak(i * 5 + 1) * 40, i })).filter((b) => Math.abs(b.X) > 1.6 || b.Z > 12).sort((a, b) => b.Z - a.Z)
  const belakang = (
    <g>
      <Langit s={s} id="langitAlam" />
      {laut ? null : <GunungJauh jenis={jauh} hy={l.hy} warna={gelap(campur(p.gunung, '#3F3A36', s.peristiwa === 'letusan' ? s.kuat : 0))} s={s} />}
      {laut ? (
        <g>
          <rect x={-400} y={l.hy - 2} width={1880} height={260} fill={gelap('#3F86A8')} />
          {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M -400 ${l.hy + 20 + i * 26} Q 540 ${l.hy + 12 + i * 26 + Math.sin(s.frame * 0.08 + i) * 6} 1480 ${l.hy + 20 + i * 26}`} stroke="#9CD0E4" strokeWidth={3 + i * 0.6} fill="none" opacity={0.6} />)}
          {gelombang > 0 ? (
            <path d={`M -400 ${l.hy + 10} L -400 ${l.hy - 520 * gelombang} C 0 ${l.hy - 600 * gelombang}, 500 ${l.hy - 560 * gelombang}, 900 ${l.hy - 470 * gelombang} C 1100 ${l.hy - 420 * gelombang}, 1250 ${l.hy - 520 * gelombang}, 1480 ${l.hy - 480 * gelombang} L 1480 ${l.hy + 10} Z`} fill="#2F6E8C" stroke={GARIS_SET} strokeWidth={6} />
          ) : null}
          {gelombang > 0 ? <path d={`M -400 ${l.hy - 520 * gelombang} C 0 ${l.hy - 600 * gelombang}, 500 ${l.hy - 560 * gelombang}, 900 ${l.hy - 470 * gelombang} C 1100 ${l.hy - 420 * gelombang}, 1250 ${l.hy - 520 * gelombang}, 1480 ${l.hy - 480 * gelombang}`} stroke="#E8F4F8" strokeWidth={22} fill="none" strokeLinecap="round" /> : null}
        </g>
      ) : null}
      <polygon points={titik(l, [[-60, F, 1.2], [60, F, 1.2], [60, F, laut ? 9 : 200], [-60, F, laut ? 9 : 200]])} fill={gelap(p.tanah)} />
      {laut ? <polygon points={titik(l, [[-60, F, 9], [60, F, 9], [60, F, 200], [-60, F, 200]])} fill={gelap('#4B97B8')} /> : null}
      {laut ? Array.from({ length: 3 }, (_, i) => { const z = 9 + i * 0.6 + ((s.frame * 0.01) % 0.6); const a = proyeksi(l, -60, F, z); const b = proyeksi(l, 60, F, z); return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#F4FAFC" strokeWidth={6 - i * 1.5} opacity={0.8} /> }) : null}
      {Array.from({ length: 12 }, (_, i) => { const z = 1.6 + i ** 1.6 * 0.6; const a = proyeksi(l, -60, F, z); const b = proyeksi(l, 60, F, z); return z < (laut ? 9 : 200) ? <line key={`g${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={p.garis} strokeWidth={Math.max(1, 6 / z)} opacity={0.6} /> : null })}
      {/* Tekstur tanah: bercak terang/gelap (dan salju tipis di gunung) supaya tanah tidak polos. */}
      {laut || v === 'hutan' || v === 'salju'
        ? null
        : Array.from({ length: 46 }, (_, i) => {
            const z = 1.8 + acak(i * 7 + 3) ** 1.7 * 34
            const q = proyeksi(l, (acak(i * 11 + 5) - 0.5) * (6 + z * 1.4), F, z)
            const sk = 2.6 / z
            const salju = v === 'gunung' && i % 3 === 0
            const warna = salju ? '#EEF2F4' : i % 2 ? campur(p.tanah, '#FFFFFF', 0.12) : campur(p.tanah, '#000000', 0.1)
            return <ellipse key={`t${i}`} cx={q.x} cy={q.y} rx={(salju ? 150 : 110) * sk} ry={(salju ? 30 : 20) * sk} fill={gelap(warna)} opacity={salju ? 0.85 : 0.7} />
          })}
      {/* Punggung bukit di tengah jarak untuk gunung/gurun/padang, memberi kedalaman antara tanah dan kaki langit. */}
      {v === 'gunung' || v === 'gurun' || v === 'padang' ? (
        <g>
          <path d={`M -400 ${l.hy + 6} C -100 ${l.hy - 70}, 120 ${l.hy - 60}, 330 ${l.hy + 4} L -400 ${l.hy + 30} Z`} fill={gelap(campur(p.tanah, '#000000', 0.18))} stroke={GARIS_SET} strokeWidth={4} strokeLinejoin="round" />
          <path d={`M 700 ${l.hy + 4} C 880 ${l.hy - 80}, 1150 ${l.hy - 70}, 1480 ${l.hy + 6} L 1480 ${l.hy + 30} Z`} fill={gelap(campur(p.tanah, '#000000', 0.14))} stroke={GARIS_SET} strokeWidth={4} strokeLinejoin="round" />
          {v === 'gunung' ? <path d={`M -160 ${l.hy - 52} C -60 ${l.hy - 66}, 60 ${l.hy - 62}, 140 ${l.hy - 40} C 60 ${l.hy - 46}, -60 ${l.hy - 44}, -160 ${l.hy - 52} Z M 860 ${l.hy - 58} C 960 ${l.hy - 76}, 1060 ${l.hy - 72}, 1150 ${l.hy - 52} C 1060 ${l.hy - 58}, 960 ${l.hy - 56}, 860 ${l.hy - 58} Z`} fill="#F2F5F7" /> : null}
        </g>
      ) : null}
      {/* Batu besar di depan, di tepi kiri/kanan (bingkai alami), untuk gunung dan gurun. */}
      {v === 'gunung' || v === 'gurun'
        ? [[-2.6, 2.6], [2.9, 3.1]].map(([X, Z], i) => {
            const q = proyeksi(l, X, F, Z)
            const sk = 2.6 / Z
            return (
              <g key={`bb${i}`} transform={`translate(${q.x} ${q.y}) scale(${sk * (i ? -1.1 : 1.3)} ${sk * 1.2})`}>
                <path d="M -90 0 L -70 -70 L -10 -110 L 60 -80 L 95 0 Z" fill={gelap(v === 'gurun' ? '#B98A52' : '#7A746A')} stroke={GARIS_SET} strokeWidth={6} strokeLinejoin="round" />
                <path d="M -10 -110 L 0 -40 L -70 -70 Z" fill="#FFFFFF" opacity={0.15} />
                {v === 'gunung' ? <path d="M -40 -95 L -10 -110 L 40 -92 C 10 -86, -20 -84, -40 -95 Z" fill="#F2F5F7" /> : null}
              </g>
            )
          })
        : null}
      {/* Pohon, batu, kaktus, dll. tersebar di kedalaman. */}
      {benda.map((b) => {
        if (laut && b.Z > 8.5) return null
        const q = proyeksi(l, b.X, F, b.Z)
        const sk = 2.6 / b.Z
        if (v === 'hutan' || v === 'salju') return <Pohon key={b.i} x={q.x} y={q.y} s={sk * 1.3} jenis={v === 'salju' || b.i % 2 ? 'pinus' : 'bulat'} salju={v === 'salju'} />
        if (v === 'pantai') return b.i % 3 === 0 ? <Pohon key={b.i} x={q.x} y={q.y} s={sk} jenis="palem" /> : null
        if (v === 'padang') return b.i % 4 === 0 ? <Pohon key={b.i} x={q.x} y={q.y} s={sk} jenis="bulat" /> : <ellipse key={b.i} cx={q.x} cy={q.y} rx={60 * sk} ry={18 * sk} fill="#6E8B42" />
        return <path key={b.i} transform={`translate(${q.x} ${q.y}) scale(${sk})`} d="M -70 0 L -50 -60 L 0 -90 L 55 -55 L 75 0 Z" fill={v === 'gurun' ? '#B98A52' : '#7A746A'} stroke={GARIS_SET} strokeWidth={6} strokeLinejoin="round" />
      })}
      {s.peristiwa === 'kebakaran' ? [-5, -2, 3, 6].map((x, i) => { const q = proyeksi(l, x, F, 14 + i * 3); return <g key={i}><Asap x={q.x} y={q.y} s={0.8} frame={s.frame} n={i} /><Api x={q.x} y={q.y} s={0.5 + 0.4 * s.kuat} frame={s.frame} n={i} /></g> }) : null}
    </g>
  )
  return { lensa: l, belakang, depan: null, lantai: () => F, tempat: [{ X: -0.85, Z: 3.4 }, { X: 0.15, Z: 3.2 }, { X: 1.0, Z: 3.5 }], langit: [545, 620] }
}

// ───────────────────────── Kapal (dek) dan laut (sekoci) ─────────────────────────

function Laut({ s, hy, warna }: { s: Suasana; hy: number; warna: string }) {
  return (
    <g>
      <rect x={-400} y={hy - 2} width={1880} height={1400} fill={warna} />
      {Array.from({ length: 16 }, (_, i) => {
        const y = hy + 8 + i ** 1.5 * 9
        return <path key={i} d={`M ${-400 + ((s.frame * 2 + i * 80) % 200)} ${y} q 60 -10 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0 t 120 0`} stroke="#FFFFFF" strokeOpacity={0.25} strokeWidth={2 + i * 0.4} fill="none" />
      })}
    </g>
  )
}

function GunungEs({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={GARIS_SET} strokeWidth={6} strokeLinejoin="round">
      <path d="M -260 0 L -200 -120 L -120 -150 L -60 -300 L 20 -220 L 90 -260 L 170 -110 L 260 0 Z" fill="#EAF4F8" />
      <path d="M -60 -300 L -20 -120 L -120 -150 Z M 90 -260 L 60 -100 L 170 -110 Z" fill="#B8D6E2" stroke="none" />
      <path d="M -300 0 L 300 0 L 200 70 L -220 70 Z" fill="#9CC4D4" opacity={0.6} stroke="none" />
    </g>
  )
}

export function setKapal(s: Suasana): HasilSet {
  const l: Lensa = { f: 900, hx: 540, hy: 900 }
  const F = 1.6, Wd = 3.2, Zd = 1.3, Zj = 22
  const malam = s.waktu === 'malam'
  const tenggelam = s.peristiwa === 'banjir' ? s.kuat : 0
  const kayu = campur('#B98A5A', '#1A2238', malam ? 0.45 : 0)
  const belakang = (
    <g transform={`rotate(${-4 * tenggelam} 540 1200)`}>
      <Langit s={s} id="langitKapal" />
      <Laut s={s} hy={l.hy} warna={campur('#3B7EA0', '#0E1A33', malam ? 0.6 : 0)} />
      {s.peristiwa === 'gunung_es' ? <GunungEs x={860} y={l.hy + 10} s={0.5 + 0.5 * s.kuat} /> : null}
      {/* Dek kayu dari dekat ke haluan. */}
      <polygon points={titik(l, [[-Wd, F, Zd], [Wd, F, Zd], [0.6, F, Zj], [-0.6, F, Zj]])} fill={kayu} stroke={GARIS_SET} strokeWidth={6} />
      {[-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4].map((x) => <polyline key={x} points={titik(l, [[x, F, Zd], [x * 0.2, F, Zj]])} stroke="#00000030" strokeWidth={3} />)}
      {/* Pagar di kedua sisi. */}
      {[-1, 1].map((k) => (
        <g key={k}>
          <polyline points={titik(l, [[k * Wd, F - 1.0, Zd], [k * 0.6, F - 1.0, Zj]])} stroke="#E8E1D2" strokeWidth={10} fill="none" />
          {Array.from({ length: 10 }, (_, i) => { const u = i / 9; const z = Zd + (Zj - Zd) * u ** 1.6; const x = k * lerp(Wd, 0.6, (z - Zd) / (Zj - Zd)); return <polyline key={i} points={titik(l, [[x, F - 1.0, z], [x, F, z]])} stroke="#E8E1D2" strokeWidth={Math.max(2, 30 / z)} /> })}
        </g>
      ))}
      {/* Bangunan kapal per era: tiang layar (kuno-1800an), cerobong (1900an), anjungan (modern). */}
      {s.era === '1900an' ? [8, 12, 16].map((z, i) => {
        const a = proyeksi(l, -0.4, F - 1.5, z)
        const b = proyeksi(l, 0.4, F - 6, z)
        return <g key={i}><rect x={a.x} y={b.y} width={b.x - a.x} height={a.y - b.y} fill="#D9A441" stroke={GARIS_SET} strokeWidth={5} /><rect x={a.x} y={b.y} width={b.x - a.x} height={(a.y - b.y) * 0.2} fill="#2A2320" /><Asap x={(a.x + b.x) / 2} y={b.y} s={0.5} frame={s.frame} n={i} warna="#4A4442" /></g>
      }) : s.era === 'modern' ? (
        <polygon points={titik(l, [[-1.2, F, 10], [1.2, F, 10], [1.2, F - 3, 10], [-1.2, F - 3, 10]])} fill="#E8E8E4" stroke={GARIS_SET} strokeWidth={5} />
      ) : (
        <g>
          <polyline points={titik(l, [[0, F, 9], [0, F - 11, 9]])} stroke="#6B4428" strokeWidth={16} />
          <polygon points={titik(l, [[-2.4, F - 10, 9], [2.4, F - 10, 9], [2.8, F - 3, 9], [-2.8, F - 3, 9]])} fill="#EFE4CC" stroke={GARIS_SET} strokeWidth={5} />
        </g>
      )}
      {s.peristiwa === 'kebakaran' ? <g><Asap x={540} y={700} s={1.2} frame={s.frame} /><Api x={540} y={780} s={0.8 + 0.5 * s.kuat} frame={s.frame} /></g> : null}
    </g>
  )
  const depan = tenggelam > 0 ? <AirNaik l={l} Y={F + 0.3 - tenggelam * 0.6} lebar={6} frame={s.frame} zDekat={Zd} zJauh={6} /> : null
  return { lensa: l, belakang, depan, lantai: () => F, tempat: [{ X: -1.0, Z: 3.4 }, { X: 0.1, Z: 3.2 }, { X: 1.0, Z: 3.5 }], langit: [700, 620] }
}

export function setLaut(s: Suasana): HasilSet {
  const l: Lensa = { f: 900, hx: 540, hy: 860 }
  const F = 1.6
  const malam = s.waktu === 'malam'
  const goyang = Math.sin(s.frame * 0.06) * 2.5
  const belakang = (
    <g transform={`rotate(${goyang} 540 1500)`}>
      <Langit s={s} id="langitLaut" />
      <Laut s={s} hy={l.hy} warna={campur('#2F7398', '#0B1630', malam ? 0.65 : 0)} />
      {s.peristiwa === 'gunung_es' ? <GunungEs x={300} y={l.hy + 6} s={0.6} /> : null}
      {/* Kapal besar tenggelam di kejauhan (peristiwa banjir). */}
      {s.peristiwa === 'banjir' ? (
        <g transform={`translate(760 ${l.hy + 4}) rotate(${-8 - 18 * s.kuat})`} stroke={GARIS_SET} strokeWidth={4}>
          <path d="M -200 0 L 200 0 L 170 40 L -170 40 Z" fill="#1F1B1A" />
          {[-90, -20, 50, 120].map((x) => <rect key={x} x={x} y={-70} width={28} height={70} fill="#D9A441" />)}
          {malam ? Array.from({ length: 10 }, (_, i) => <circle key={i} cx={-170 + i * 36} cy={18} r={4} fill="#FFD36A" stroke="none" />) : null}
        </g>
      ) : null}
    </g>
  )
  // Sekoci di depan: badan perahu menutup kaki tokoh.
  const a = proyeksi(l, -2.6, F - 0.75, 2.4)
  const b = proyeksi(l, 2.6, F - 0.75, 2.4)
  const depan = (
    <g transform={`rotate(${goyang} 540 1500)`}>
      <path d={`M ${a.x - 120} ${a.y} L ${b.x + 120} ${b.y} C ${b.x + 60} ${b.y + 360}, ${a.x - 60} ${a.y + 360}, ${a.x - 120} ${a.y} Z`} fill="#E8E1D2" stroke={GARIS_SET} strokeWidth={8} strokeLinejoin="round" />
      <path d={`M ${a.x - 120} ${a.y} L ${b.x + 120} ${b.y}`} stroke="#8A5A34" strokeWidth={26} strokeLinecap="round" />
      <path d={`M ${a.x - 40} ${a.y + 150} L ${b.x + 40} ${b.y + 150}`} stroke="#B04A2E" strokeWidth={18} />
      <rect x={-400} y={a.y + 300} width={1880} height={800} fill={campur('#2F7398', '#0B1630', malam ? 0.65 : 0)} />
      {Array.from({ length: 5 }, (_, i) => <path key={i} d={`M -400 ${a.y + 300 + i * 50} q 90 -18 180 0 t 180 0 t 180 0 t 180 0 t 180 0 t 180 0 t 180 0 t 180 0 t 180 0`} transform={`translate(${(s.frame * 3 + i * 60) % 180 - 180} 0)`} stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={5} fill="none" />)}
    </g>
  )
  return { lensa: l, belakang, depan, lantai: () => F, tempat: [{ X: -0.9, Z: 3.0 }, { X: 0.05, Z: 2.9 }, { X: 0.95, Z: 3.1 }], langit: [540, 600] }
}

// ───────────────────────── Lab, luar angkasa, bawah laut (topik sains) ─────────────────────────

export function setLab(s: Suasana): HasilSet {
  const l: Lensa = { f: 900, hx: 540, hy: 900 }
  const W = 3.2, F = 1.7, C = -1.6, D = 6.5, N = 1.1
  const quad = (pts: [number, number, number][], fill: string, extra: object = {}) => <polygon points={titik(l, pts)} fill={fill} {...extra} />
  const cairan = ['#4FC3B4', '#E5322B', '#7C6CD9', '#E9B949', '#5BB04A']
  const kilat = s.peristiwa === 'ledakan' ? s.kuat : 0
  // Palet dinding dan isi lemari berganti per video supaya lab tidak selalu identik.
  const PALET_LAB = [['#D6DEE2', '#BFCBD2', '#C9D4DA', '#AEB9BF'], ['#E3DCCB', '#CFC6B2', '#D8D0BD', '#B5AC98'], ['#CFE3DA', '#B7D0C5', '#C2DAD0', '#9FB8AC'], ['#DCD6E8', '#C4BCD6', '#CFC8E0', '#A9A2BC']]
  const seed = s.seed ?? 0
  const [dinding, kiri, kanan, lantai] = PALET_LAB[Math.floor(seed * PALET_LAB.length) % PALET_LAB.length]
  const prop = s.properti ?? []
  const kk = l.f / D
  const belakang = (
    <g>
      <rect x={-300} y={-300} width={1680} height={2520} fill="#2E3A44" />
      {quad([[-W, C, N], [W, C, N], [W, C, D], [-W, C, D]], '#DDE3E6')}
      {[2, 3.2, 4.6].map((z) => <g key={z}>{quad([[-1.2, C + 0.02, z], [1.2, C + 0.02, z], [1.2, C + 0.02, z + 0.5], [-1.2, C + 0.02, z + 0.5]], '#FFFFFF', { stroke: '#B9C2C8', strokeWidth: 3 })}</g>)}
      {quad([[-W, C, N], [-W, C, D], [-W, F, D], [-W, F, N]], kiri)}
      {quad([[W, C, N], [W, C, D], [W, F, D], [W, F, N]], kanan)}
      {quad([[-W, C, D], [W, C, D], [W, F, D], [-W, F, D]], dinding)}
      {/* Papan tulis berisi coretan rumus. */}
      {quad([[-2.4, -1.2, D], [0.2, -1.2, D], [0.2, 0.2, D], [-2.4, 0.2, D]], '#F7F8F6', { stroke: GARIS_SET, strokeWidth: 5 })}
      {[-0.95, -0.65, -0.35, -0.05].map((y, i) => { const a = proyeksi(l, -2.2, y, D); const b = proyeksi(l, -0.6 + (i % 2) * 0.5, y, D); return <path key={y} d={`M ${a.x} ${a.y} q 20 -14 40 0 t 40 0 t 40 0 L ${b.x} ${b.y}`} stroke={i === 1 ? '#C0392B' : '#2F5D8A'} strokeWidth={4} fill="none" /> })}
      {/* Lemari kaca dengan botol berwarna. */}
      {quad([[0.8, -1.2, D], [2.8, -1.2, D], [2.8, 0.9, D], [0.8, 0.9, D]], '#9FB4BF', { stroke: GARIS_SET, strokeWidth: 5 })}
      {[-0.7, 0.1].map((y) => <g key={y}>{quad([[0.8, y, D], [2.8, y, D], [2.8, y + 0.05, D], [0.8, y + 0.05, D]], GARIS_SET)}</g>)}
      {prop[0] ? (() => { const q = proyeksi(l, -0.25, -0.85, D); return <text x={q.x} y={q.y} fontSize={kk * 0.45} textAnchor="middle" dominantBaseline="central">{prop[0]}</text> })() : null}
      {[0.95, 1.35, 1.75, 2.15, 2.55].flatMap((x, i) => [-0.7, 0.1].map((y, j) => { const q = proyeksi(l, x, y, D); const k = l.f / D; const isi = (i + j) % 3 === 1 ? prop[1 + ((i + j * 5) % Math.max(1, prop.length - 1))] : undefined; if (isi) return <text key={`${i}${j}`} x={q.x} y={q.y - 2} fontSize={k * 0.36} textAnchor="middle" dominantBaseline="text-after-edge">{isi}</text>; return <rect key={`${i}${j}`} x={q.x - k * 0.1} y={q.y - k * 0.4} width={k * 0.2} height={k * 0.4} rx={4} fill={cairan[(i + j * 2) % 5]} stroke={GARIS_SET} strokeWidth={3} /> }))}
      {quad([[-W, F, N], [W, F, N], [W, F, D], [-W, F, D]], lantai)}
      {[1.4, 1.9, 2.5, 3.2, 4.1, 5.2].map((z) => <polyline key={z} points={titik(l, [[-W, F, z], [W, F, z]])} stroke="#98A4AB" strokeWidth={3} />)}
      {[-2.4, -1.2, 0, 1.2, 2.4].map((x) => <polyline key={x} points={titik(l, [[x, F, N], [x, F, D]])} stroke="#98A4AB" strokeWidth={3} />)}
    </g>
  )
  // Meja lab di depan dengan labu kimia bergelembung.
  const m = { x1: 0.6, x2: 2.8, z1: 1.9, z2: 2.6, atas: 0.9 }
  const labu = proyeksi(l, 1.4, m.atas, 2.1)
  const tabung = proyeksi(l, 2.1, m.atas, 2.2)
  const depan = (
    <g>
      {quad([[m.x1, m.atas, m.z1], [m.x2, m.atas, m.z1], [m.x2, m.atas, m.z2], [m.x1, m.atas, m.z2]], '#3E4A54', { stroke: GARIS_SET, strokeWidth: 6 })}
      {quad([[m.x1, m.atas, m.z1], [m.x2, m.atas, m.z1], [m.x2, F, m.z1], [m.x1, F, m.z1]], '#E8EDF0', { stroke: GARIS_SET, strokeWidth: 6 })}
      <g transform={`translate(${labu.x} ${labu.y})`} stroke={GARIS_SET} strokeWidth={6} strokeLinejoin="round">
        <path d="M -24 -170 L 24 -170 L 24 -110 L 80 -10 Q 86 0 74 0 L -74 0 Q -86 0 -80 -10 L -24 -110 Z" fill="#E9F4F7" />
        <path d="M -60 -36 L 60 -36 L 80 -10 Q 86 0 74 0 L -74 0 Q -86 0 -80 -10 Z" fill="#4FC3B4" stroke="none" />
        {[0, 1, 2].map((i) => { const u = ((s.frame * 0.03 + i / 3) % 1); return <circle key={i} cx={-20 + i * 20} cy={-30 - u * 150} r={6 + i * 2} fill="#BFF3EA" opacity={1 - u} stroke="none" /> })}
      </g>
      <g transform={`translate(${tabung.x} ${tabung.y})`} stroke={GARIS_SET} strokeWidth={5}>
        {[-30, 0, 30].map((x, i) => <rect key={x} x={x - 9} y={-120} width={18} height={110} rx={9} fill={cairan[i + 1]} />)}
        <rect x={-50} y={-30} width={100} height={30} fill="#8A5A34" />
      </g>
      {prop.length > 2 ? (() => { const q = proyeksi(l, 2.55, m.atas, 2.3); return <text x={q.x} y={q.y - 4} fontSize={0.3 * (l.f / 2.3)} textAnchor="middle" dominantBaseline="text-after-edge">{prop[prop.length - 1]}</text> })() : null}
      {kilat > 0 ? <circle cx={labu.x} cy={labu.y - 80} r={160 + 500 * kilat} fill="#FFF3B0" opacity={0.7 * (1 - kilat * 0.5)} /> : null}
    </g>
  )
  return { lensa: l, belakang, depan, lantai: () => F, tempat: [{ X: -1.1, Z: 3.4 }, { X: -0.1, Z: 3.2 }, { X: 0.9, Z: 3.5 }], langit: [540, 760] }
}

function BendaLangit({ v, frame }: { v: Shot['varian']; frame: number }) {
  const g = { stroke: GARIS_SET, strokeWidth: 6 }
  if (v === 'lubang_hitam') {
    const putar = frame * 0.4
    return (
      <g transform="translate(540 660) scale(1.15)">
        <circle r={330} fill="url(#cahayaPiringan)" />
        <ellipse rx={380} ry={92} fill="none" stroke="#FFB45A" strokeWidth={46} transform={`rotate(${-12})`} opacity={0.9} />
        <ellipse rx={380} ry={92} fill="none" stroke="#FFE3A0" strokeWidth={14} strokeDasharray="60 40" strokeDashoffset={putar * 8} transform={`rotate(${-12})`} />
        <circle r={170} fill="#000000" {...g} />
        <path d={`M -360 ${-60} A 380 92 0 0 1 360 ${-100}`} transform="rotate(-12)" fill="none" stroke="#FFB45A" strokeWidth={46} opacity={0.0} />
      </g>
    )
  }
  if (v === 'matahari') return <g><circle cx={560} cy={520} r={420} fill="#FFB13B" opacity={0.35} /><circle cx={560} cy={520} r={330} fill="#FF8A2A" {...g} />{Array.from({ length: 6 }, (_, i) => <circle key={i} cx={560 + Math.cos(i * 1.7) * 180} cy={520 + Math.sin(i * 2.3) * 160} r={30 + (i % 3) * 14} fill="#FFB13B" opacity={0.6 + 0.3 * Math.sin(frame * 0.1 + i)} />)}</g>
  if (v === 'mars') return <g><circle cx={760} cy={560} r={90} fill="#3F86A8" {...g} /></g>
  // Diletakkan di bawah meter bahaya supaya tidak bertumpuk.
  if (v === 'bulan') return <g transform="translate(-20 200)"><circle cx={780} cy={360} r={110} fill="#3F86A8" {...g} /><path d="M 700 330 C 740 300, 790 320, 800 360 C 770 380, 730 370, 700 330 Z M 800 420 C 830 400, 860 410, 870 430 C 840 450, 815 445, 800 420 Z" fill="#5E9152" /></g>
  // Bumi besar di bawah layar (dilihat dari orbit).
  return (
    <g>
      <circle cx={540} cy={1900} r={1000} fill="#3F86A8" {...g} />
      <path d="M 120 1100 C 260 980, 420 1000, 520 1080 C 600 1150, 760 1120, 840 1040 C 940 960, 1080 1000, 1150 1100 L 1150 1300 L 120 1300 Z" fill="#5E9152" />
      <circle cx={540} cy={1900} r={1012} fill="none" stroke="#9FD8F0" strokeWidth={22} opacity={0.6} />
    </g>
  )
}

export function setAngkasa(s: Suasana): HasilSet {
  const l: Lensa = { f: 900, hx: 540, hy: 980 }
  const F = 1.6
  const berpijak = s.varian === 'bulan' || s.varian === 'mars'
  const tanah = s.varian === 'mars' ? '#B8573A' : '#A8A6A0'
  const belakang = (
    <g>
      <defs>
        <radialGradient id="cahayaPiringan">
          <stop offset="0.4" stopColor="#FFB45A" stopOpacity={0.5} />
          <stop offset="1" stopColor="#FFB45A" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={-400} y={-400} width={1880} height={2720} fill={s.varian === 'mars' ? '#2A1A22' : '#070B1A'} />
      {Array.from({ length: 90 }, (_, i) => <circle key={i} cx={acak(i) * 1280 - 100} cy={acak(i + 11) * 2100 - 100} r={1 + acak(i + 5) * 3} fill="#FFFFFF" opacity={0.3 + 0.6 * Math.abs(Math.sin(s.frame * 0.03 + i))} />)}
      <BendaLangit v={s.varian} frame={s.frame} />
      {berpijak ? (
        <g>
          <polygon points={titik(l, [[-60, F, 1.2], [60, F, 1.2], [60, F, 200], [-60, F, 200]])} fill={tanah} />
          {Array.from({ length: 9 }, (_, i) => { const q = proyeksi(l, (acak(i) - 0.5) * 14, F, 3 + acak(i + 3) * 30); const r = 1100 / (3 + acak(i + 3) * 30); return <ellipse key={i} cx={q.x} cy={q.y} rx={r} ry={r * 0.28} fill={campur(tanah, '#000000', 0.25)} stroke={GARIS_SET} strokeWidth={3} /> })}
        </g>
      ) : null}
    </g>
  )
  // Tanpa pijakan: tokoh melayang naik-turun pelan (lantai ikut bergeser).
  const apung = berpijak ? 0 : Math.sin(s.frame * 0.05) * 0.08
  // Melayang: lengkung planet di bawah sebagai latar depan, supaya bagian bawah layar tidak kosong.
  const warnaPlanet = s.varian === 'bumi' ? ['#2F7FB8', '#5FB36A'] : s.varian === 'matahari' ? ['#6B3A2A', '#8A4A30'] : ['#4A4560', '#5E5878']
  const depan = berpijak ? null : (
    <g>
      <defs>
        <radialGradient id="atmosfer" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.93" stopColor={s.varian === 'bumi' ? '#8FD3FF' : '#B9A8FF'} stopOpacity={0.5} />
          <stop offset="1" stopColor={s.varian === 'bumi' ? '#8FD3FF' : '#B9A8FF'} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx={540} cy={1430 + 1500} r={1560} fill="url(#atmosfer)" />
      <circle cx={540} cy={1430 + 1500} r={1500} fill={warnaPlanet[0]} stroke={GARIS_SET} strokeWidth={6} />
      {s.varian === 'bumi'
        ? [[-260, 1510, 220, 50], [180, 1490, 160, 40], [420, 1570, 260, 60], [-60, 1640, 300, 70], [250, 1760, 280, 80]].map(([x, y, rx, ry], i) => <ellipse key={i} cx={540 + x} cy={y} rx={rx} ry={ry} fill={warnaPlanet[1]} stroke={GARIS_SET} strokeWidth={4} />)
        : [[-330, 1520, 70], [120, 1490, 46], [380, 1580, 90], [-80, 1640, 60], [-460, 1660, 50], [200, 1760, 110], [-250, 1820, 80]].map(([x, y, r], i) => <ellipse key={i} cx={540 + x} cy={y} rx={r} ry={r * 0.32} fill={warnaPlanet[1]} stroke={GARIS_SET} strokeWidth={4} />)}
    </g>
  )
  return { lensa: l, belakang, depan, lantai: () => F + apung - (berpijak ? 0 : 0.3), tempat: [{ X: -0.9, Z: 3.4 }, { X: 0.1, Z: 3.2 }, { X: 1.0, Z: 3.5 }], langit: [560, 560] }
}

export function setBawahLaut(s: Suasana): HasilSet {
  const l: Lensa = { f: 900, hx: 540, hy: 900 }
  const F = 1.6
  const belakang = (
    <g>
      <defs>
        <linearGradient id="airLaut" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3FA7C9" />
          <stop offset="1" stopColor="#0B3550" />
        </linearGradient>
      </defs>
      <rect x={-400} y={-400} width={1880} height={2720} fill="url(#airLaut)" />
      {[0, 1, 2, 3].map((i) => <polygon key={i} points={`${150 + i * 260 + Math.sin(s.frame * 0.02 + i) * 30},-100 ${250 + i * 260 + Math.sin(s.frame * 0.02 + i) * 30},-100 ${420 + i * 220},1300 ${300 + i * 220},1300`} fill="#BFF0FF" opacity={0.1} />)}
      <polygon points={titik(l, [[-60, F, 1.2], [60, F, 1.2], [60, F, 120], [-60, F, 120]])} fill="#C9B07A" />
      {Array.from({ length: 10 }, (_, i) => {
        const q = proyeksi(l, (acak(i * 2) - 0.5) * 16, F, 4 + acak(i * 2 + 1) * 26)
        const k = 2.4 / (4 + acak(i * 2 + 1) * 26)
        return Math.abs((acak(i * 2) - 0.5) * 16) < 1.5 ? null : (
          <g key={i} transform={`translate(${q.x} ${q.y}) scale(${k})`} stroke={GARIS_SET} strokeWidth={6} strokeLinecap="round" fill="none">
            {[-30, 0, 30].map((a, j) => <path key={j} d={`M 0 0 Q ${a} -60 ${a * 1.6 + Math.sin(s.frame * 0.06 + i + j) * 10} -140`} stroke={['#E5735A', '#E9B949', '#D9577E'][i % 3]} strokeWidth={22} />)}
          </g>
        )
      })}
      {/* Ikan berenang. */}
      {Array.from({ length: 6 }, (_, i) => {
        const x = ((s.frame * (2 + i * 0.6) + acak(i) * 1400) % 1600) - 260
        const y = 300 + acak(i + 3) * 700
        const k = 0.5 + acak(i + 6) * 0.6
        return <g key={i} transform={`translate(${x} ${y}) scale(${k})`} stroke={GARIS_SET} strokeWidth={5}><ellipse rx={50} ry={24} fill={['#F2A541', '#E5735A', '#9FD8F0'][i % 3]} /><path d="M -48 0 L -84 -24 L -84 24 Z" fill={['#F2A541', '#E5735A', '#9FD8F0'][i % 3]} /><circle cx={26} cy={-6} r={5} fill={GARIS_SET} /></g>
      })}
    </g>
  )
  const depan = (
    <g>
      {Array.from({ length: 12 }, (_, i) => { const u = ((s.frame * 0.008 + acak(i)) % 1); return <circle key={i} cx={acak(i + 20) * 1080 + Math.sin(s.frame * 0.1 + i) * 10} cy={1900 - u * 2000} r={6 + acak(i + 2) * 10} fill="none" stroke="#E8FAFF" strokeWidth={3} opacity={0.7} /> })}
    </g>
  )
  return { lensa: l, belakang, depan, lantai: () => F, tempat: [{ X: -0.9, Z: 3.4 }, { X: 0.1, Z: 3.2 }, { X: 1.0, Z: 3.5 }], langit: [540, 500] }
}

export function buatSet(set: Shot['set'], s: Suasana): HasilSet {
  if (set === 'rumah') return setRumah(s)
  if (set === 'jalan') return setJalan(s)
  if (set === 'kapal') return setKapal(s)
  if (set === 'laut') return setLaut(s)
  if (set === 'lab') return setLab(s)
  if (set === 'angkasa') return setAngkasa(s)
  if (set === 'bawah_laut') return setBawahLaut(s)
  if (set === 'gua') return setGua(s)
  if (set === 'ruang') return setRuang(s.ruang, s)
  return setAlam(s)
}

// ───────────────────────── Cuaca dan partikel layar penuh ─────────────────────────

export function Cuaca({ s }: { s: Suasana }) {
  const { frame } = s
  const hujan = s.cuaca === 'hujan' || s.cuaca === 'badai'
  const abu = s.cuaca === 'abu' || (s.peristiwa === 'letusan' && s.kuat > 0.85)
  const gempa = s.peristiwa === 'gempa'
  const kilat = (s.cuaca === 'badai' || s.peristiwa === 'petir') && frame % 70 < 3
  return (
    <g>
      {hujan
        ? Array.from({ length: s.cuaca === 'badai' ? 90 : 55 }, (_, i) => {
            const x = ((acak(i) * 1500 + frame * 6) % 1500) - 200
            const y = ((frame * (40 + acak(i + 3) * 20) + acak(i + 7) * 2000) % 2100) - 100
            return <line key={i} x1={x} y1={y} x2={x - 14} y2={y + 60} stroke="#C9D6E0" strokeWidth={3} opacity={0.55} />
          })
        : null}
      {s.cuaca === 'salju'
        ? Array.from({ length: 60 }, (_, i) => {
            const x = acak(i) * 1080 + Math.sin(frame * 0.04 + i) * 30
            const y = ((frame * (2 + acak(i + 1) * 3) + acak(i + 2) * 2000) % 2000) - 40
            return <circle key={i} cx={x} cy={y} r={4 + acak(i + 4) * 6} fill="#FFFFFF" opacity={0.9} />
          })
        : null}
      {abu
        ? Array.from({ length: 46 }, (_, i) => {
            const cepat = 14 + acak(i) * 18
            const u = 6 + acak(i + 50) * 16
            const x = -100 + acak(i + 100) * 1280 + Math.sin((frame + i * 9) * 0.05) * 10
            const y = ((frame * cepat + acak(i + 200) * 2400) % 2300) - 200
            return <ellipse key={i} cx={x} cy={y} rx={u} ry={u * 0.8} transform={`rotate(${(frame * 4 + i * 37) % 360} ${x} ${y})`} fill={i % 3 ? '#D8CEBE' : '#BDB2A2'} stroke={GARIS_SET} strokeWidth={3} />
          })
        : null}
      {abu ? <rect x={-400} y={-400} width={1880} height={2720} fill="#6B5B4E" opacity={0.18} /> : null}
      {gempa
        ? Array.from({ length: Math.round(14 * s.kuat) }, (_, i) => {
            const x = acak(i + 300) * 1080
            const y = ((frame * (18 + acak(i) * 10) + acak(i + 400) * 2000) % 2100) - 100
            return <rect key={i} x={x} y={y} width={10 + acak(i + 1) * 18} height={8 + acak(i + 2) * 12} fill="#9C8C78" stroke={GARIS_SET} strokeWidth={2} transform={`rotate(${frame * 5 + i * 40} ${x} ${y})`} />
          })
        : null}
      {s.cuaca === 'kabut' ? [0, 1, 2].map((i) => <rect key={i} x={-400} y={700 + i * 300} width={1880} height={260} fill="#E4E8EA" opacity={0.28} />) : null}
      {kilat ? <rect x={-400} y={-400} width={1880} height={2720} fill="#FFFFFF" opacity={0.55} /> : null}
      {s.peristiwa === 'ledakan' ? <rect x={-400} y={-400} width={1880} height={2720} fill="#FFE9B0" opacity={Math.max(0, 0.7 - (frame % 90) / 40)} /> : null}
      {kilat ? <path d="M 700 0 L 640 220 L 700 230 L 610 480 L 690 470 L 580 760" stroke="#FFF8D0" strokeWidth={10} fill="none" strokeLinejoin="round" /> : null}
    </g>
  )
}
