import type { ReactNode } from 'react'
import { acak, Api, campur, GARIS_SET, proyeksi, titik, warnaLangit, type HasilSet, type Lensa, type Suasana } from './Set'
import { HIASAN, PERABOT, POLA, type Ruang, type Tema } from './tipe'

// Ruangan dalam yang dirancang agen naskah per video (kolom ruang): warna, hiasan dinding, perabot, dan
// emoji benda. File ini hanya menggambar potongan dasarnya, tanpa latar jadi yang dipakai ulang.

/** Properti cadangan per tema kalau naskah tidak menyebutkan properti sendiri. */
export const PROPERTI_TEMA: Record<Tema, string[]> = {
  angkasa: ['🚀', '🔭', '🪐', '🛰️', '🌙', '⭐'],
  tubuh: ['🫀', '🧠', '💊', '🩺', '🦴', '🧬'],
  laut: ['🐚', '⚓', '🐠', '🦀', '🐙', '🌊'],
  alam: ['🌿', '🦋', '🍄', '🐝', '🌻', '🪨'],
  sejarah: ['🏺', '📜', '⚔️', '👑', '🗿', '🕯️'],
  sains: ['⚗️', '🧪', '🔬', '🧲', '💡', '🔋'],
  bencana: ['🧯', '⚠️', '🔦', '🚨', '⛑️', '📻'],
  umum: ['📦', '⏰', '📚', '💡', '🎒', '🧭'],
}

/** Seed 0..1 yang stabil per video dan per set (dari judul). */
export const seedDari = (teks: string) => {
  let h = 2166136261
  for (let i = 0; i < teks.length; i++) h = Math.imul(h ^ teks.charCodeAt(i), 16777619)
  return (h >>> 0) / 2 ** 32
}

const hex = (c: string | undefined, cadangan: string) => (c && /^#[0-9a-fA-F]{6}$/.test(c.trim()) ? c.trim() : cadangan)

/** Rancangan dari seed untuk naskah lama yang belum punya kolom ruang: tetap beda tiap video. */
function rancanganAcak(seed: number, prop: string[]): Ruang {
  const pilih = <T,>(arr: readonly T[], k: number) => arr[Math.floor(acak(seed * 1000 + k) * arr.length) % arr.length]
  const hue = Math.floor(seed * 360)
  const hsl = (h: number, s: number, l: number) => {
    const f = (n: number) => { const k = (n + h / 30) % 12; const a = (s / 100) * Math.min(l / 100, 1 - l / 100); return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0') }
    return `#${f(0)}${f(8)}${f(4)}`
  }
  return {
    nama: '', dinding: hsl(hue, 30, 82), lantai: hsl((hue + 30) % 360, 25, 55), aksen: hsl((hue + 180) % 360, 35, 45),
    pola: pilih(POLA, 1), lampu: pilih(['neon', 'gantung'] as const, 2),
    kiri: { jenis: pilih(HIASAN, 3), isi: prop.slice(0, 3), tulisan: '' },
    kanan: { jenis: pilih(HIASAN, 4), isi: prop.slice(3), tulisan: '' },
    perabot: pilih(PERABOT.filter((x) => x !== 'kosong'), 5), di_meja: prop.slice(1, 3), tanaman: acak(seed * 1000 + 6) > 0.5, jam: acak(seed * 1000 + 7) > 0.5,
  }
}

export function setRuang(rancangan: Ruang | undefined, s: Suasana): HasilSet {
  const l: Lensa = { f: 900, hx: 540, hy: 900 }
  const W = 3.2, F = 1.7, C = -1.6, D = 6.5, N = 1.1
  const seed = s.seed ?? 0
  const prop = s.properti?.length ? s.properti : PROPERTI_TEMA.umum
  const r = rancangan ?? rancanganAcak(seed, prop)
  const dinding = hex(r.dinding, '#DCD6C8')
  const lantaiW = hex(r.lantai, '#9A8A74')
  const p = { dinding, sisi: campur(dinding, '#000000', 0.08), lantai: lantaiW, garis: campur(lantaiW, '#000000', 0.18), plafon: campur(dinding, '#FFFFFF', 0.5), pola: r.pola }
  const aksen = hex(r.aksen, '#9A6C3A')
  const kiri = r.kiri, kanan = r.kanan
  const depanJenis = r.perabot
  const malam = s.waktu === 'malam'
  const gelap = (c: string) => campur(c, '#141A2A', malam ? 0.35 : 0)
  const ambilProp = (n: number) => prop[n % prop.length]
  const diMeja = (n: number) => (r.di_meja.length ? r.di_meja[n % r.di_meja.length] : ambilProp(n))
  const quad = (pts: [number, number, number][], fill: string, extra: object = {}) => <polygon points={titik(l, pts)} fill={fill} {...extra} />
  const k = l.f / D
  const emoji = (x: number, y: number, ukuran: number, isi: string, key: string | number) => {
    const q = proyeksi(l, x, y, D)
    return <text key={key} x={q.x} y={q.y} fontSize={ukuran * k} textAnchor="middle" dominantBaseline="central">{isi}</text>
  }
  const [langitAtas, langitBawah] = warnaLangit(s)

  const hiasan = (d: Ruang['kiri'], x1: number, x2: number, n: number): ReactNode => {
    const { jenis, tulisan } = d
    const isi = d.isi.length ? d.isi : prop
    const ambil = (i: number) => isi[i % isi.length]
    const tulis = (x: number, y: number, ukuran: number, warna: string, lebar = 1.6) => {
      if (!tulisan) return null
      const q = proyeksi(l, x, y, D)
      // Ukuran huruf mengecil untuk tulisan panjang supaya tetap di dalam papan.
      const pas = Math.min(ukuran, lebar / (Math.min(14, tulisan.length) * 0.62))
      return <text x={q.x} y={q.y} fontSize={pas * k} fill={warna} textAnchor="middle" dominantBaseline="central" fontFamily="Arial Black, Arial, sans-serif" fontWeight={900}>{tulisan.slice(0, 14)}</text>
    }
    const tengah = (x1 + x2) / 2
    switch (jenis) {
      case 'papan':
      case 'kapur': {
        const kapur = jenis === 'kapur'
        return (
          <g key={`h${n}`}>
            {quad([[x1, -1.2, D], [x2, -1.2, D], [x2, 0.2, D], [x1, 0.2, D]], kapur ? '#2F4F3E' : '#F7F8F6', { stroke: kapur ? '#7A5230' : GARIS_SET, strokeWidth: kapur ? 9 : 5 })}
            {emoji(x1 + 0.45, -0.75, 0.42, ambil(0), 'e')}
            {tulis((x1 + 0.9 + x2) / 2, -0.95, 0.3, kapur ? '#F2F2E8' : '#C0392B', x2 - x1 - 1.0)}
            {(tulisan ? [-0.6, -0.3, -0.02] : [-0.95, -0.6, -0.3, -0.02]).map((y, i) => {
              const a = proyeksi(l, x1 + 0.9, y, D)
              const b = proyeksi(l, x2 - 0.2 - (i % 2) * 0.4, y, D)
              return <path key={y} d={`M ${a.x} ${a.y} q 16 -12 32 0 t 32 0 L ${b.x} ${b.y}`} stroke={kapur ? '#F2F2E8' : i === 1 ? '#C0392B' : '#2F5D8A'} strokeWidth={4} fill="none" opacity={kapur ? 0.85 : 1} />
            })}
          </g>
        )
      }
      case 'rak':
        return (
          <g key={`h${n}`}>
            {quad([[x1, -1.25, D], [x2, -1.25, D], [x2, 1.0, D], [x1, 1.0, D]], gelap(campur(p.sisi, '#5A3A22', 0.6)), { stroke: GARIS_SET, strokeWidth: 5 })}
            {[-0.6, 0.2, 0.95].map((y) => <g key={y}>{quad([[x1, y, D], [x2, y, D], [x2, y + 0.06, D], [x1, y + 0.06, D]], GARIS_SET)}</g>)}
            {[-0.6, 0.2].flatMap((y, j) =>
              Array.from({ length: 4 }, (_, i) => {
                const x = x1 + 0.3 + (i * (x2 - x1 - 0.6)) / 3
                // Selang-seling properti topik dan deretan buku supaya rak terasa penuh.
                if ((i + j) % 2 === 0) return emoji(x, y - 0.2, 0.36, ambil(Math.floor(i / 2) + j * 2), `${j}${i}`)
                const q = proyeksi(l, x, y, D)
                return (
                  <g key={`${j}${i}`}>
                    {[0, 1, 2].map((b) => <rect key={b} x={q.x - k * 0.18 + b * k * 0.12} y={q.y - k * (0.34 + (b % 2) * 0.06)} width={k * 0.11} height={k * (0.34 + (b % 2) * 0.06)} fill={['#8A3B2E', '#3F5E7E', '#C9A24A', '#6F7B3C'][(b + i + j) % 4]} stroke={GARIS_SET} strokeWidth={2} />)}
                  </g>
                )
              }),
            )}
          </g>
        )
      case 'poster':
      case 'bingkai': {
        const emas = jenis === 'bingkai'
        const dua = x2 - x1 > 2
        const pos = dua ? [x1 + (x2 - x1) * 0.27, x1 + (x2 - x1) * 0.73] : [tengah]
        return (
          <g key={`h${n}`}>
            {pos.map((x, i) => (
              <g key={i}>
                {quad([[x - 0.5, -1.15, D], [x + 0.5, -1.15, D], [x + 0.5, 0.05, D], [x - 0.5, 0.05, D]], emas ? '#C9A24A' : '#FFFFFF', { stroke: GARIS_SET, strokeWidth: 5 })}
                {quad([[x - 0.4, -1.05, D], [x + 0.4, -1.05, D], [x + 0.4, -0.05, D], [x - 0.4, -0.05, D]], emas ? gelap('#F1E6CC') : ['#FCE7D6', '#DDEBF7', '#E6F4E0'][(i + n) % 3])}
                {emoji(x, tulisan && i === 0 ? -0.65 : -0.55, 0.55, ambil(i), 'e')}
                {i === 0 ? tulis(x, -0.2, 0.18, '#2A2320', 0.75) : null}
                {emas && r.lampu === 'sorot' ? <ellipse cx={proyeksi(l, x, -0.55, D).x} cy={proyeksi(l, x, -0.55, D).y} rx={k * 0.75} ry={k * 0.9} fill="#FFE9A8" opacity={0.18} /> : null}
              </g>
            ))}
          </g>
        )
      }
      case 'jendela':
        return (
          <g key={`h${n}`}>
            {quad([[x1 + 0.2, -1.1, D], [x2 - 0.2, -1.1, D], [x2 - 0.2, 0.25, D], [x1 + 0.2, 0.25, D]], malam ? '#1B2A4A' : campur(langitBawah, langitAtas, 0.4), { stroke: GARIS_SET, strokeWidth: 6 })}
            {!malam ? quad([[x1 + 0.2, -0.1, D], [tengah, -0.45, D], [x2 - 0.2, -0.15, D], [x2 - 0.2, 0.25, D], [x1 + 0.2, 0.25, D]], '#9CC08A', { opacity: 0.8 }) : null}
            {quad([[tengah - 0.03, -1.1, D], [tengah + 0.03, -1.1, D], [tengah + 0.03, 0.25, D], [tengah - 0.03, 0.25, D]], GARIS_SET)}
            {quad([[x1 + 0.2, -0.45, D], [x2 - 0.2, -0.45, D], [x2 - 0.2, -0.4, D], [x1 + 0.2, -0.4, D]], GARIS_SET)}
            {quad([[x1 + 0.1, 0.25, D], [x2 - 0.1, 0.25, D], [x2 - 0.1, 0.35, D], [x1 + 0.1, 0.35, D]], gelap('#FFFFFF'), { stroke: GARIS_SET, strokeWidth: 3 })}
          </g>
        )
      case 'layar': {
        const nyala = Math.sin(s.frame * 0.15 + n) * 0.5 + 0.5
        return (
          <g key={`h${n}`}>
            {quad([[x1 + 0.05, -1.2, D], [x2 - 0.05, -1.2, D], [x2 - 0.05, 0.15, D], [x1 + 0.05, 0.15, D]], '#1A2230', { stroke: GARIS_SET, strokeWidth: 6 })}
            {quad([[x1 + 0.15, -1.1, D], [x2 - 0.15, -1.1, D], [x2 - 0.15, 0.05, D], [x1 + 0.15, 0.05, D]], '#173A4E')}
            {emoji(x1 + 0.6, -0.6, 0.5, ambil(0), 'e')}
            {tulis((x1 + x2) / 2 + 0.3, -0.95, 0.2, '#4FE3C1', x2 - x1 - 1.2)}
            {(() => {
              const pts = Array.from({ length: 8 }, (_, i) => { const q = proyeksi(l, x1 + 1.1 + i * ((x2 - x1 - 1.4) / 7), -0.3 - acak(i + n * 9 + Math.floor(s.frame / 20)) * 0.6, D); return `${q.x},${q.y}` }).join(' ')
              return <polyline points={pts} stroke="#4FE3C1" strokeWidth={4} fill="none" opacity={0.6 + 0.4 * nyala} />
            })()}
          </g>
        )
      }
      case 'lemari':
        return (
          <g key={`h${n}`}>
            {quad([[x1 + 0.1, -0.9, D], [x2 - 0.1, -0.9, D], [x2 - 0.1, 1.7, D], [x1 + 0.1, 1.7, D]], gelap(campur(p.sisi, '#7A8A96', 0.5)), { stroke: GARIS_SET, strokeWidth: 5 })}
            {[-0.2, 0.5, 1.1].map((y) => <g key={y}>{quad([[x1 + 0.1, y, D], [x2 - 0.1, y, D], [x2 - 0.1, y + 0.04, D], [x1 + 0.1, y + 0.04, D]], GARIS_SET)}</g>)}
            {[-0.55, 0.15, 0.8, 1.4].map((y, i) => { const q = proyeksi(l, tengah, y, D); return <rect key={i} x={q.x - k * 0.2} y={q.y - 3} width={k * 0.4} height={7} rx={3} fill="#D9DDE0" stroke={GARIS_SET} strokeWidth={2} /> })}
            {emoji(tengah, -1.15, 0.4, ambil(0), 'e')}
          </g>
        )
      case 'peta':
        return (
          <g key={`h${n}`}>
            {quad([[x1 + 0.1, -1.15, D], [x2 - 0.1, -1.15, D], [x2 - 0.1, 0.1, D], [x1 + 0.1, 0.1, D]], '#EBDDB8', { stroke: '#7A5230', strokeWidth: 6 })}
            {[[0.3, -0.8, 0.5], [0.9, -0.45, 0.35], [1.5, -0.75, 0.4]].map(([dx, y, rr], i) => { const q = proyeksi(l, x1 + dx, y, D); return <ellipse key={i} cx={q.x} cy={q.y} rx={k * rr} ry={k * rr * 0.6} fill="#9DB57A" stroke="#6E8452" strokeWidth={3} /> })}
            {emoji(x2 - 0.45, -0.3, 0.35, ambil(0), 'e')}
          </g>
        )
    }
  }

  const lantaiPola = () => {
    const garis: ReactNode[] = []
    const pola = p.pola ?? 'ubin'
    if (pola === 'catur') {
      for (let iz = 0; iz < 9; iz++) for (let ix = 0; ix < 8; ix++) {
        if ((ix + iz) % 2) continue
        const z1 = N + 0.3 + iz ** 1.25 * 0.42, z2 = N + 0.3 + (iz + 1) ** 1.25 * 0.42
        if (z1 > D) continue
        const x1 = -W + ix * 0.8
        garis.push(<g key={`c${ix}-${iz}`}>{quad([[x1, F, z1], [x1 + 0.8, F, z1], [x1 + 0.8, F, Math.min(D, z2)], [x1, F, Math.min(D, z2)]], gelap(p.garis), { opacity: 0.55 })}</g>)
      }
      return garis
    }
    const lebar = pola === 'kayu' ? 0.4 : pola === 'karpet' ? 0 : 0.8
    if (lebar) for (let x = -W + lebar; x < W; x += lebar) garis.push(<polyline key={`x${x}`} points={titik(l, [[x, F, N], [x, F, D]])} stroke={gelap(p.garis)} strokeWidth={pola === 'beton' ? 2 : 3} opacity={pola === 'beton' ? 0.5 : 1} />)
    if (pola !== 'kayu' && pola !== 'karpet') [1.4, 1.9, 2.5, 3.2, 4.1, 5.2].forEach((z) => garis.push(<polyline key={`z${z}`} points={titik(l, [[-W, F, z], [W, F, z]])} stroke={gelap(p.garis)} strokeWidth={3} opacity={pola === 'beton' ? 0.5 : 1} />))
    if (pola === 'karpet') garis.push(<g key="kp">{quad([[-2.2, F, 1.6], [2.2, F, 1.6], [2.2, F, 5.2], [-2.2, F, 5.2]], gelap(campur(p.lantai, '#000000', 0.15)), { stroke: gelap(p.garis), strokeWidth: 4 })}</g>)
    return garis
  }

  const tukar = acak(seed * 1000 + 7) > 0.5
  const [hKiri, hKanan] = [kiri, kanan]
  const belakang = (
    <g>
      <rect x={-300} y={-300} width={1680} height={2520} fill={gelap(campur(p.plafon, '#000000', 0.5))} />
      {quad([[-W, C, N], [W, C, N], [W, C, D], [-W, C, D]], gelap(p.plafon))}
      {r.lampu === 'neon' ? [2, 3.2, 4.6].map((z) => <g key={z}>{quad([[-1.2, C + 0.02, z], [1.2, C + 0.02, z], [1.2, C + 0.02, z + 0.4], [-1.2, C + 0.02, z + 0.4]], '#FFFFFF', { stroke: '#B9C2C8', strokeWidth: 3 })}</g>) : null}
      {quad([[-W, C, N], [-W, C, D], [-W, F, D], [-W, F, N]], gelap(campur(p.sisi, '#000000', 0.06)))}
      {quad([[W, C, N], [W, C, D], [W, F, D], [W, F, N]], gelap(p.sisi))}
      {quad([[-W, C, D], [W, C, D], [W, F, D], [-W, F, D]], gelap(p.dinding))}
      {quad([[-W, 1.45, D], [W, 1.45, D], [W, F, D], [-W, F, D]], gelap(campur(p.dinding, '#000000', 0.2)))}
      {hiasan(hKiri, -2.8, -0.2, 0)}
      {hiasan(hKanan, 0.6, 2.9, 1)}
      {r.jam ? (() => { const q = proyeksi(l, 0.2, -1.25, D); const a = (s.frame / 30) * 6 * (Math.PI / 180); return <g transform={`translate(${q.x} ${q.y})`}><circle r={k * 0.22} fill="#FFFFFF" stroke={GARIS_SET} strokeWidth={4} /><line x1={0} y1={0} x2={Math.sin(a) * k * 0.17} y2={-Math.cos(a) * k * 0.17} stroke="#C0392B" strokeWidth={2} /><line x1={0} y1={0} x2={0} y2={-k * 0.12} stroke={GARIS_SET} strokeWidth={4} /></g> })() : null}
      {quad([[-W, F, N], [W, F, N], [W, F, D], [-W, F, D]], gelap(p.lantai))}
      {lantaiPola()}
      {r.tanaman ? (() => { const q = proyeksi(l, tukar ? 2.7 : -2.7, F, 5.6); const sk = (l.f / 5.6) / 160; return <g transform={`translate(${q.x} ${q.y}) scale(${sk})`}><path d="M -40 0 L -50 -70 L 50 -70 L 40 0 Z" fill="#B5652F" stroke={GARIS_SET} strokeWidth={6} />{[-50, -15, 20, 55].map((dx, i) => <ellipse key={i} cx={dx * 0.6} cy={-120 - (i % 2) * 30} rx={26} ry={58} fill={i % 2 ? '#4E8A3E' : '#5FA04A'} stroke={GARIS_SET} strokeWidth={5} transform={`rotate(${dx * 0.5} ${dx * 0.6} -90)`} />)}</g> })() : null}
      {r.lampu === 'gantung' ? [-1.2, 1.2].map((x, i) => { const a = proyeksi(l, x, C, 3.4); const b = proyeksi(l, x, -0.9, 3.4); return <g key={i}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={GARIS_SET} strokeWidth={4} /><path d={`M ${b.x - 50} ${b.y + 40} L ${b.x + 50} ${b.y + 40} L ${b.x + 24} ${b.y} L ${b.x - 24} ${b.y} Z`} fill={campur(aksen, '#FFD25A', 0.5)} stroke={GARIS_SET} strokeWidth={5} /><circle cx={b.x} cy={b.y + 60} r={150} fill="url(#cahayaLampu)" /></g> }) : null}
      {r.lampu === 'sorot' || r.lampu === 'tidak_ada' ? <rect x={-300} y={-300} width={1680} height={2520} fill="#000000" opacity={0.12} /> : null}
    </g>
  )

  const m = { x1: 0.6, x2: 2.8, z1: 1.9, z2: 2.6, atas: 0.9 }
  const depan = (() => {
    const atasMeja = (warnaAtas: string, warnaSisi: string) => (
      <g>
        {quad([[m.x1, m.atas, m.z1], [m.x2, m.atas, m.z1], [m.x2, m.atas, m.z2], [m.x1, m.atas, m.z2]], gelap(warnaAtas), { stroke: GARIS_SET, strokeWidth: 6 })}
        {quad([[m.x1, m.atas, m.z1], [m.x2, m.atas, m.z1], [m.x2, F, m.z1], [m.x1, F, m.z1]], gelap(warnaSisi), { stroke: GARIS_SET, strokeWidth: 6 })}
      </g>
    )
    const emojiMeja = (x: number, z: number, ukuran: number, isi: string, key: string | number) => {
      const q = proyeksi(l, x, m.atas, z)
      return <text key={key} x={q.x} y={q.y - 4} fontSize={ukuran * (l.f / z)} textAnchor="middle" dominantBaseline="text-after-edge">{isi}</text>
    }
    if (depanJenis === 'kosong') return null
    switch (depanJenis) {
      case 'kompor': {
        const pan = proyeksi(l, 1.5, m.atas, 2.2)
        return (
          <g>
            {atasMeja('#3A3533', campur(aksen, '#FFFFFF', 0.5))}
            <g transform={`translate(${pan.x} ${pan.y})`} stroke={GARIS_SET} strokeWidth={6}>
              <path d="M -90 0 L -80 -90 L 80 -90 L 90 0 Z" fill="#9AA3AA" />
              <rect x={-110} y={-100} width={220} height={18} rx={9} fill="#7A8288" />
              {[0, 1, 2].map((i) => { const u = (s.frame * 0.02 + i / 3) % 1; return <path key={i} d={`M ${-30 + i * 30} ${-110 - u * 160} q 14 -20 0 -40 q -14 -20 0 -40`} stroke="#FFFFFF" strokeOpacity={0.5 * (1 - u)} strokeWidth={8} fill="none" strokeLinecap="round" /> })}
            </g>
            {emojiMeja(2.45, 2.2, 0.32, diMeja(0), 'p')}
          </g>
        )
      }
      case 'ranjang':
        return (
          <g>
            {quad([[0.3, 1.1, 1.8], [2.9, 1.1, 1.8], [2.9, 1.1, 3.0], [0.3, 1.1, 3.0]], gelap('#F4F7F8'), { stroke: GARIS_SET, strokeWidth: 6 })}
            {quad([[0.3, 1.1, 1.8], [2.9, 1.1, 1.8], [2.9, 1.3, 1.8], [0.3, 1.3, 1.8]], gelap('#8FB8C9'), { stroke: GARIS_SET, strokeWidth: 6 })}
            {quad([[0.3, 0.7, 1.8], [0.45, 0.7, 1.8], [0.45, F, 1.8], [0.3, F, 1.8]], '#B9C2C8', { stroke: GARIS_SET, strokeWidth: 4 })}
            {(() => { const q = proyeksi(l, 2.6, 0.3, 2.0); const kk = l.f / 2.0; const t = s.frame * 4; const d = Array.from({ length: 12 }, (_, i) => { const x = -kk * 0.25 + (i * kk * 0.5) / 11; const y = (i + Math.floor(t / 10)) % 6 === 3 ? -kk * 0.12 : 0; return `${i ? 'L' : 'M'} ${x} ${y}` }).join(' '); return <g transform={`translate(${q.x} ${q.y})`}><rect x={-kk * 0.3} y={-kk * 0.2} width={kk * 0.6} height={kk * 0.36} rx={8} fill="#1A2230" stroke={GARIS_SET} strokeWidth={5} /><path d={d} stroke="#4FE3C1" strokeWidth={4} fill="none" /></g> })()}
          </g>
        )
      case 'bangku':
        return (
          <g>
            {[[-2.6, 2.0], [1.1, 2.0], [1.4, 2.9]].map(([x, z], i) => (
              <g key={i}>
                {quad([[x, 1.0, z], [x + 1.3, 1.0, z], [x + 1.3, 1.0, z + 0.5], [x, 1.0, z + 0.5]], gelap(campur(aksen, '#FFFFFF', 0.2)), { stroke: GARIS_SET, strokeWidth: 5 })}
                {quad([[x, 1.0, z], [x + 1.3, 1.0, z], [x + 1.3, 1.08, z], [x, 1.08, z]], gelap(aksen), { stroke: GARIS_SET, strokeWidth: 4 })}
                {quad([[x + 0.1, 1.08, z], [x + 0.18, 1.08, z], [x + 0.18, F, z], [x + 0.1, F, z]], '#4A4E52')}
                {quad([[x + 1.12, 1.08, z], [x + 1.2, 1.08, z], [x + 1.2, F, z], [x + 1.12, F, z]], '#4A4E52')}
                {(() => { const q = proyeksi(l, x + 0.65, 1.0, z + 0.2); return <text x={q.x} y={q.y - 2} fontSize={0.3 * (l.f / z)} textAnchor="middle" dominantBaseline="text-after-edge">{diMeja(i)}</text> })()}
              </g>
            ))}
          </g>
        )
      case 'vitrin': {
        const q = proyeksi(l, 1.8, 0.95, 2.4)
        const kk = l.f / 2.4
        return (
          <g>
            {quad([[1.3, 0.95, 2.2], [2.3, 0.95, 2.2], [2.3, F, 2.2], [1.3, F, 2.2]], gelap('#E9E2D2'), { stroke: GARIS_SET, strokeWidth: 6 })}
            {quad([[1.25, 0.9, 2.2], [2.35, 0.9, 2.2], [2.35, 0.97, 2.2], [1.25, 0.97, 2.2]], gelap('#C9A24A'), { stroke: GARIS_SET, strokeWidth: 4 })}
            <text x={q.x} y={q.y - kk * 0.05} fontSize={kk * 0.5} textAnchor="middle" dominantBaseline="text-after-edge">{diMeja(0)}</text>
            <rect x={q.x - kk * 0.5} y={q.y - kk * 0.85} width={kk} height={kk * 0.8} fill="#CDEBF5" fillOpacity={0.22} stroke={GARIS_SET} strokeWidth={5} />
            <path d={`M ${q.x - kk * 0.38} ${q.y - kk * 0.75} L ${q.x - kk * 0.2} ${q.y - kk * 0.2}`} stroke="#FFFFFF" strokeWidth={6} opacity={0.6} />
            <ellipse cx={q.x} cy={q.y - kk * 0.4} rx={kk * 0.9} ry={kk * 0.9} fill="#FFE9A8" opacity={0.12} />
          </g>
        )
      }
      case 'konsol':
        return (
          <g>
            {quad([[-2.9, 1.0, 1.9], [2.9, 1.0, 1.9], [2.9, 1.0, 2.5], [-2.9, 1.0, 2.5]], '#2E3A4E', { stroke: GARIS_SET, strokeWidth: 6 })}
            {quad([[-2.9, 1.0, 1.9], [2.9, 1.0, 1.9], [2.9, F, 1.9], [-2.9, F, 1.9]], '#3A4660', { stroke: GARIS_SET, strokeWidth: 6 })}
            {Array.from({ length: 14 }, (_, i) => { const q = proyeksi(l, -2.6 + i * 0.4, 1.0, 2.2); const nyala = (Math.floor(s.frame / 8) + i * 3) % 5 === 0; return <circle key={i} cx={q.x} cy={q.y} r={9} fill={nyala ? '#FFDD55' : ['#E5322B', '#4FE3C1', '#5B8DEF'][i % 3]} stroke={GARIS_SET} strokeWidth={3} /> })}
          </g>
        )
      case 'mesin': {
        const q = proyeksi(l, 1.9, 1.0, 2.6)
        const kk = l.f / 2.6
        const putar = s.frame * 3
        return (
          <g>
            {quad([[1.0, -0.2, 2.6], [2.9, -0.2, 2.6], [2.9, F, 2.6], [1.0, F, 2.6]], gelap('#C9A24A'), { stroke: GARIS_SET, strokeWidth: 6 })}
            {quad([[1.0, 0.6, 2.6], [2.9, 0.6, 2.6], [2.9, 0.75, 2.6], [1.0, 0.75, 2.6]], '#2A2320', { opacity: 0.4 })}
            {[[-0.35, -0.1, 0.32, 1], [0.25, 0.15, 0.22, -1]].map(([dx, dy, rr, arah], i) => (
              <g key={i} transform={`translate(${q.x + dx * kk} ${q.y + dy * kk - kk * 0.6}) rotate(${putar * arah})`}>
                <circle r={rr * kk} fill="#8E9296" stroke={GARIS_SET} strokeWidth={5} />
                {Array.from({ length: 8 }, (_, j) => <rect key={j} x={-rr * kk * 0.12} y={-rr * kk * 1.2} width={rr * kk * 0.24} height={rr * kk * 0.35} fill="#8E9296" stroke={GARIS_SET} strokeWidth={3} transform={`rotate(${j * 45})`} />)}
                <circle r={rr * kk * 0.3} fill="#4A4E52" />
              </g>
            ))}
            <text x={q.x + kk * 0.5} y={q.y - kk * 1.2} fontSize={kk * 0.3} textAnchor="middle" dominantBaseline="central">{diMeja(1)}</text>
          </g>
        )
      }
      case 'meja_buku':
        return (
          <g>
            {atasMeja(campur(aksen, '#000000', 0.1), campur(aksen, '#000000', 0.3))}
            {emojiMeja(1.2, 2.15, 0.34, diMeja(0), 'b')}
            {emojiMeja(1.95, 2.25, 0.3, diMeja(1), 'p')}
            {emojiMeja(2.5, 2.2, 0.3, diMeja(2), 'l')}
          </g>
        )
      default:
        return (
          <g>
            {atasMeja(campur(aksen, '#FFFFFF', 0.25), aksen)}
            {emojiMeja(1.2, 2.2, 0.32, diMeja(0), 'a')}
            {emojiMeja(2.2, 2.25, 0.3, diMeja(1), 'b')}
          </g>
        )
    }
  })()
  return { lensa: l, belakang, depan, lantai: () => F, tempat: [{ X: -1.1, Z: 3.4 }, { X: -0.1, Z: 3.2 }, { X: 0.9, Z: 3.5 }], langit: [540, 760] }
}

/** Gua: dinding batu tak beraturan, stalaktit, obor berkobar, genangan air. */
export function setGua(s: Suasana): HasilSet {
  const l: Lensa = { f: 900, hx: 540, hy: 900 }
  const F = 1.7
  const seed = s.seed ?? 0
  const batu = acak(seed * 100 + 1) > 0.5 ? ['#5A4E44', '#4A4038', '#3A322C'] : ['#55606A', '#454E57', '#353C44']
  const prop = s.properti?.length ? s.properti : PROPERTI_TEMA.alam
  const belakang = (
    <g>
      <rect x={-300} y={-300} width={1680} height={2520} fill={batu[2]} />
      <path d={`M -300 520 C 0 380, 300 600, 540 470 C 800 340, 1000 560, 1380 430 L 1380 1500 L -300 1500 Z`} fill={batu[1]} />
      <ellipse cx={540} cy={860} rx={360} ry={300} fill="#1A1614" />
      <ellipse cx={540} cy={880} rx={250} ry={210} fill="#0E0C0B" />
      {Array.from({ length: 11 }, (_, i) => { const x = -100 + i * 130 + acak(i + seed * 50) * 60; const h = 120 + acak(i * 3 + seed * 70) * 260; return <path key={i} d={`M ${x - 46} ${300 + (i % 3) * 40} L ${x + 46} ${300 + (i % 3) * 40} L ${x + 4} ${300 + h} Z`} fill={batu[i % 2]} stroke={GARIS_SET} strokeWidth={5} strokeLinejoin="round" /> })}
      <path d={`M -300 1130 C 100 1060, 900 1090, 1380 1120 L 1380 2300 L -300 2300 Z`} fill={batu[0]} />
      <ellipse cx={720} cy={1290} rx={260} ry={42} fill="#2E4E62" opacity={0.85} />
      <ellipse cx={720} cy={1286} rx={200} ry={14} fill="#9CC4D4" opacity={0.35 + 0.15 * Math.sin(s.frame * 0.1)} />
      {[[170, 760], [910, 740]].map(([x, y], i) => (
        <g key={i}>
          <rect x={x - 10} y={y} width={20} height={120} fill="#6E4426" stroke={GARIS_SET} strokeWidth={4} />
          <Api x={x} y={y + 4} s={0.35} frame={s.frame} n={i} />
          <circle cx={x} cy={y - 20} r={220} fill="url(#cahayaLampu)" />
        </g>
      ))}
      <text x={300} y={1180} fontSize={110} textAnchor="middle" dominantBaseline="text-after-edge">{prop[0]}</text>
      <text x={860} y={1170} fontSize={80} textAnchor="middle" dominantBaseline="text-after-edge">{prop[1 % prop.length]}</text>
    </g>
  )
  return { lensa: l, belakang, depan: null, lantai: () => F, tempat: [{ X: -1.0, Z: 3.4 }, { X: 0, Z: 3.2 }, { X: 1.0, Z: 3.5 }], langit: [540, 640] }
}
