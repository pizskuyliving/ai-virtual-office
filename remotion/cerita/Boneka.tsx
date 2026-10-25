import { GERAK } from './tipe'
// Boneka tokoh format cerita: kepala bulat besar, badan pakaian, lengan dan kaki batang bersendi.
// Semua digambar dengan SVG dari angka sendi, jadi satu boneka bisa berjalan, berlari, menunjuk,
// mengangkat bahu, menoleh, berkedip, dan bicara tanpa gambar apa pun. Titik asal = tengah telapak kaki.

const GARIS = '#2A2320'
const TEBAL = 7
/** Merah khas Brain Bites: syal tokoh "you" di setiap video. */
export const MERAH_MEREK = '#E5322B'

export type Kostum = {
  kulit: string
  baju: string
  pakaian: 'tunik' | 'gaun' | 'kemeja' | 'mantel' | 'kaos' | 'seragam'
  /** Warna celana; null = kaki telanjang (tunik pendek). */
  celana: string | null
  sabuk: string
  rambut: string
  gaya: 'pendek' | 'panjang' | 'botak' | 'kerudung' | 'topi' | 'helm'
  /** Warna topi/helm/kerudung. */
  penutup: string
  jenggot?: string
  sandal: boolean
  syal?: boolean
  /** Helm kaca bundar (luar angkasa, menyelam). */
  kaca?: boolean
}

export type Ekspresi = 'netral' | 'cemas' | 'kaget' | 'santai' | 'tegas' | 'sedih' | 'senang'

/** Sudut dalam derajat. Lengan/kaki: 0 = lurus ke bawah, positif = ke depan (arah hadap). Siku/lutut: tekukan tambahan. */
export type Pose = {
  bahuDepan: number
  sikuDepan: number
  bahuBelakang: number
  sikuBelakang: number
  pahaDepan: number
  lututDepan: number
  pahaBelakang: number
  lututBelakang: number
  /** Badan naik/turun (px, negatif = naik). */
  angkat: number
  miring: number
  kepalaMiring: number
  /** Arah pandang mata -1..1. */
  lihatX: number
  lihatY: number
}

export const POSE_DIAM: Pose = {
  bahuDepan: 8, sikuDepan: 8, bahuBelakang: -6, sikuBelakang: 10,
  pahaDepan: 3, lututDepan: 0, pahaBelakang: -3, lututBelakang: 0,
  angkat: 0, miring: 0, kepalaMiring: 0, lihatX: 0.3, lihatY: 0,
}

export type Gerak = (typeof GERAK)[number]

const rad = (d: number) => (d * Math.PI) / 180

/** Pose dari jenis gerak dan waktu (detik sejak gerak dimulai). */
export function poseGerak(gerak: Gerak, t: number, acak = 0): Pose {
  const napas = Math.sin(t * 2.2 + acak) * 2.5
  const ayun = Math.sin(t * 1.3 + acak) * 3
  const masuk = Math.min(1, t / 0.35)
  const m = 1 - (1 - masuk) ** 3
  const p: Pose = { ...POSE_DIAM, angkat: napas, bahuDepan: 8 + ayun, bahuBelakang: -6 - ayun }
  switch (gerak) {
    case 'jalan':
    case 'lari': {
      const lari = gerak === 'lari'
      const f = t * 2 * Math.PI * (lari ? 2.6 : 1.6)
      const s = Math.sin(f)
      const k = lari ? 1.5 : 1
      return {
        ...p,
        pahaDepan: 26 * k * s, lututDepan: Math.max(0, -s) * 34 * k + 6,
        pahaBelakang: -26 * k * s, lututBelakang: Math.max(0, s) * 34 * k + 6,
        bahuDepan: -22 * k * s, sikuDepan: lari ? 70 : 18, bahuBelakang: 22 * k * s, sikuBelakang: lari ? 70 : 18,
        angkat: -Math.abs(Math.cos(f)) * 9 * k + 4, miring: lari ? 10 : 3,
      }
    }
    case 'tunjuk':
      return { ...p, bahuDepan: 8 + 92 * m, sikuDepan: 8 - 4 * m, kepalaMiring: -3 * m, lihatX: 1 }
    case 'tunjukMasuk':
      return { ...p, bahuDepan: 8 + 70 * m + Math.sin(t * 7) * 6 * m, sikuDepan: 8 + 30 * m, miring: -4 * m, lihatX: -0.6 }
    case 'melambai':
      return { ...p, bahuDepan: 8 + 150 * m, sikuDepan: 20 + Math.sin(t * 9) * 25 * m, lihatX: 0.8 }
    case 'berpikir':
      return { ...p, bahuDepan: 25 * m, sikuDepan: 8 + 135 * m, kepalaMiring: 6 * m, lihatX: 0.6, lihatY: -0.6 * m }
    case 'angkatBahu': {
      // Lengan bawah mendatar ke depan dan ke belakang, telapak terbuka: "ya sudahlah".
      const naik = m * (0.8 + 0.2 * Math.sin(t * 3))
      return { ...p, bahuDepan: 12 + 6 * naik, sikuDepan: 72 * naik, bahuBelakang: -12 - 6 * naik, sikuBelakang: -72 * naik, angkat: napas - 8 * naik, kepalaMiring: 7 * naik }
    }
    case 'lihatAtas':
      return { ...p, kepalaMiring: -9 * m, lihatY: -1 * m, lihatX: 0.5, miring: -3 * m, bahuDepan: 8 + 10 * m }
    case 'jelaskan':
      // Menjelaskan sambil bicara: dua tangan terbuka bergantian, kepala sedikit mengangguk.
      return { ...p, bahuDepan: 28 * m + Math.sin(t * 3.1 + acak) * 14 * m, sikuDepan: 8 + (70 + Math.sin(t * 4.3 + acak) * 22) * m, bahuBelakang: 18 * m + Math.sin(t * 2.6 + acak + 1) * 10 * m, sikuBelakang: 8 + 55 * m, kepalaMiring: Math.sin(t * 2.2) * 4 * m, lihatX: 0.3 }
    case 'kagum':
      // Dua tangan memegang kepala: "wah!".
      return { ...p, bahuDepan: 8 + 140 * m, sikuDepan: 8 + 118 * m, bahuBelakang: 125 * m, sikuBelakang: 10 + 125 * m, angkat: napas - 4 * m, kepalaMiring: Math.sin(t * 5) * 3 * m, lihatY: -0.3 }
    case 'lompat': {
      // Lompat girang berulang: lutut menekuk saat mendarat, tangan ke atas di udara.
      const f = (t * 1.4 + acak) % 1
      const udara = Math.sin(Math.PI * Math.min(1, f / 0.6))
      const tekuk = f > 0.6 ? Math.sin((Math.PI * (f - 0.6)) / 0.4) : 0
      return { ...p, angkat: -70 * udara + 18 * tekuk, pahaDepan: 20 * tekuk, lututDepan: 6 + 40 * tekuk, pahaBelakang: 20 * tekuk, lututBelakang: 6 + 40 * tekuk, bahuDepan: 8 + 150 * udara, sikuDepan: 15, bahuBelakang: 140 * udara, sikuBelakang: 15, lihatY: -0.4 * udara }
    }
    case 'angkat':
      // Mengangkat benda tinggi-tinggi (dipadukan dengan emoji benda).
      return { ...p, bahuDepan: 8 + 165 * m + Math.sin(t * 3) * 4 * m, sikuDepan: 8 + 4 * m, kepalaMiring: -6 * m, lihatY: -0.9 * m, lihatX: 0.4, miring: -3 * m }
    case 'takut':
      return { ...p, bahuDepan: 40 * m, sikuDepan: 8 + 120 * m, bahuBelakang: 30 * m, sikuBelakang: 10 + 120 * m, miring: -5 * m, angkat: napas + 6 * m + Math.sin(t * 30) * 1.5 * m, lihatY: -0.5 }
    default: {
      // Diam yang hidup: berat badan berpindah pelan dan sesekali tangan bergerak kecil, supaya tidak kaku.
      const geser = Math.sin(t * 0.8 + acak) * 2.5
      const fase = (t + acak * 0.7) % 3.2
      const isyarat = fase > 1.6 && fase < 2.6 ? Math.sin((Math.PI * (fase - 1.6)) / 1.0) : 0
      return { ...p, miring: geser, bahuDepan: p.bahuDepan + 22 * isyarat, sikuDepan: p.sikuDepan + 40 * isyarat, kepalaMiring: geser * 0.8 + 3 * isyarat }
    }
  }
}

// Ukuran rangka (px pada skala 1).
const KEPALA_R = 78
const LEHER_Y = -440
const BAHU_X = 52
const BAHU_Y = -420
const PINGGUL_Y = -238
const PINGGUL_X = 26
const PAHA = 122
const BETIS = 116
const LENGAN_ATAS = 112
const LENGAN_BAWAH = 104

const ujung = (x: number, y: number, sudut: number, pjg: number) => ({ x: x + Math.sin(rad(sudut)) * pjg, y: y + Math.cos(rad(sudut)) * pjg })

function Tungkai({ x, y, a1, a2, p1, p2, warna1, warna2, tebal, ujungBulat, ujungWarna, kaki }: { x: number; y: number; a1: number; a2: number; p1: number; p2: number; warna1: string; warna2: string; tebal: number; ujungBulat: number; ujungWarna: string; kaki?: 'sandal' | 'sepatu' }) {
  const s = ujung(x, y, a1, p1)
  const e = ujung(s.x, s.y, a1 + a2, p2)
  return (
    <g strokeLinecap="round">
      <line x1={x} y1={y} x2={s.x} y2={s.y} stroke={GARIS} strokeWidth={tebal + TEBAL * 2} />
      <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke={GARIS} strokeWidth={tebal * 0.82 + TEBAL * 2} />
      <line x1={x} y1={y} x2={s.x} y2={s.y} stroke={warna1} strokeWidth={tebal} />
      <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke={warna2} strokeWidth={tebal * 0.82} />
      {kaki === 'sandal' ? (
        <ellipse cx={e.x + 12} cy={e.y + 4} rx={30} ry={14} fill="#5A3A22" stroke={GARIS} strokeWidth={TEBAL - 1} />
      ) : kaki === 'sepatu' ? (
        <path d={`M ${e.x - 18} ${e.y - 8} L ${e.x + 30} ${e.y - 6} Q ${e.x + 44} ${e.y + 4} ${e.x + 34} ${e.y + 14} L ${e.x - 20} ${e.y + 14} Z`} fill="#2E2420" stroke={GARIS} strokeWidth={TEBAL - 1} strokeLinejoin="round" />
      ) : (
        <circle cx={e.x} cy={e.y} r={ujungBulat} fill={ujungWarna} stroke={GARIS} strokeWidth={TEBAL - 1} />
      )}
    </g>
  )
}

function Wajah({ ekspresi, lihatX, lihatY, kedip, mulut }: { ekspresi: Ekspresi; lihatX: number; lihatY: number; kedip: boolean; mulut: number }) {
  const ex = 22 + lihatX * 8
  const ey = -2 + lihatY * 8
  const alis = { netral: [0, 0], cemas: [-9, 8], kaget: [-14, -4], santai: [0, -2], tegas: [9, -6], sedih: [-12, 6], senang: [0, -4] }[ekspresi]
  return (
    <g>
      {[-1, 1].map((sisi) => {
        const cx = ex + sisi * 24
        return kedip ? (
          <line key={sisi} x1={cx - 8} y1={ey} x2={cx + 8} y2={ey} stroke={GARIS} strokeWidth={5} strokeLinecap="round" />
        ) : ekspresi === 'senang' ? (
          <path key={sisi} d={`M ${cx - 9} ${ey + 3} Q ${cx} ${ey - 9} ${cx + 9} ${ey + 3}`} fill="none" stroke={GARIS} strokeWidth={5} strokeLinecap="round" />
        ) : (
          <g key={sisi}>
            {ekspresi === 'kaget' ? <circle cx={cx} cy={ey} r={13} fill="#FFFFFF" stroke={GARIS} strokeWidth={3} /> : null}
            <circle cx={cx} cy={ey} r={ekspresi === 'kaget' ? 7.5 : 7.5} fill={GARIS} />
          </g>
        )
      })}
      {[-1, 1].map((sisi) => {
        const cx = ex + sisi * 24
        const naik = alis[1]
        const kemiringan = alis[0] * sisi
        return <line key={`a${sisi}`} x1={cx - 11} y1={ey - 24 + naik + kemiringan / 2} x2={cx + 11} y2={ey - 24 + naik - kemiringan / 2} stroke={GARIS} strokeWidth={5} strokeLinecap="round" />
      })}
      {mulut > 0.08 ? (
        <ellipse cx={ex + 2} cy={ey + 36} rx={9 + 3 * mulut} ry={3 + 11 * mulut} fill="#5B2620" stroke={GARIS} strokeWidth={3.5} />
      ) : ekspresi === 'kaget' ? (
        <ellipse cx={ex + 2} cy={ey + 38} rx={9} ry={12} fill="#5B2620" stroke={GARIS} strokeWidth={3.5} />
      ) : ekspresi === 'santai' || ekspresi === 'senang' ? (
        <path d={`M ${ex - 12} ${ey + 32} Q ${ex + 2} ${ey + 46} ${ex + 16} ${ey + 32}`} fill="none" stroke={GARIS} strokeWidth={5} strokeLinecap="round" />
      ) : ekspresi === 'sedih' ? (
        <path d={`M ${ex - 12} ${ey + 42} Q ${ex + 2} ${ey + 32} ${ex + 16} ${ey + 42}`} fill="none" stroke={GARIS} strokeWidth={5} strokeLinecap="round" />
      ) : ekspresi === 'cemas' ? (
        <path d={`M ${ex - 12} ${ey + 40} q 7 -6 14 0 q 7 6 14 0`} fill="none" stroke={GARIS} strokeWidth={4.5} strokeLinecap="round" />
      ) : (
        <line x1={ex - 9} y1={ey + 37} x2={ex + 12} y2={ey + 37} stroke={GARIS} strokeWidth={5} strokeLinecap="round" />
      )}
    </g>
  )
}

/** Rambut/penutup kepala bagian depan (di atas kepala). */
function Rambut({ k, belakang }: { k: Kostum; belakang?: boolean }) {
  const r = KEPALA_R
  const garis = { stroke: GARIS, strokeWidth: TEBAL, strokeLinejoin: 'round' as const }
  if (belakang && (k.gaya === 'pendek' || k.gaya === 'panjang')) {
    // Tampak belakang: telinga di kiri-kanan, rambut menutup kepala dengan ujung berombak di tengkuk
    // (kulit tengkuk tetap terlihat), dan beberapa garis helai supaya tidak tampak seperti bola polos.
    const bawah = k.gaya === 'panjang' ? r * 1.25 : r * 0.42
    return (
      <g>
        <ellipse cx={-r + 2} cy={8} rx={11} ry={16} fill={k.kulit} stroke={GARIS} strokeWidth={TEBAL - 2} />
        <ellipse cx={r - 2} cy={8} rx={11} ry={16} fill={k.kulit} stroke={GARIS} strokeWidth={TEBAL - 2} />
        <path
          d={`M ${-r - 3} ${bawah * 0.4} C ${-r - 6} ${-r * 1.4}, ${r + 6} ${-r * 1.4}, ${r + 3} ${bawah * 0.4} L ${r * 0.62} ${bawah} Q ${r * 0.42} ${bawah - 12} ${r * 0.22} ${bawah + 2} Q 0 ${bawah - 12} ${-r * 0.22} ${bawah + 2} Q ${-r * 0.42} ${bawah - 12} ${-r * 0.62} ${bawah} Z`}
          fill={k.rambut}
          {...garis}
        />
        <path d={`M ${-r * 0.1} ${-r * 0.82} Q ${-r * 0.35} ${-r * 0.2} ${-r * 0.45} ${bawah * 0.55} M ${r * 0.18} ${-r * 0.8} Q ${r * 0.3} ${-r * 0.1} ${r * 0.38} ${bawah * 0.6} M ${-r * 0.55} ${-r * 0.55} Q ${-r * 0.75} 0 ${-r * 0.78} ${bawah * 0.3}`} stroke="#FFFFFF" strokeOpacity={0.18} strokeWidth={6} strokeLinecap="round" fill="none" />
        <ellipse cx={r * 0.12} cy={-r * 0.62} rx={r * 0.32} ry={r * 0.12} fill="#FFFFFF" fillOpacity={0.12} />
      </g>
    )
  }
  switch (k.gaya) {
    case 'pendek':
    case 'panjang':
      return <path d={`M ${-r - 4} 6 C ${-r - 10} ${-r - 10}, ${r * 0.6} ${-r - 34}, ${r + 6} ${-r * 0.35} C ${r * 0.7} ${-r * 0.6}, ${r * 0.1} ${-r * 0.55}, ${-r * 0.2} ${-r * 0.42} C ${-r * 0.5} ${-r * 0.2}, ${-r * 0.62} 0, ${-r * 0.7} 22 Z`} fill={k.rambut} {...garis} />
    case 'botak':
      return <path d={`M ${-r - 2} 0 C ${-r - 8} ${-r * 0.5}, ${-r * 0.6} ${-r * 0.8}, ${-r * 0.35} ${-r * 0.7} C ${-r * 0.6} ${-r * 0.4}, ${-r * 0.55} ${-r * 0.1}, ${-r * 0.55} 26 Z`} fill={k.rambut} {...garis} strokeWidth={TEBAL - 1} />
    case 'topi':
      // Topi bertepi (gaya 1800an-1900an).
      return (
        <g>
          <path d={`M ${-r - 2} ${-r * 0.1} C ${-r - 6} ${-r * 0.5}, ${-r * 0.5} 6, ${-r * 0.7} 22 Z`} fill={k.rambut} {...garis} />
          <rect x={-r * 0.82} y={-r * 1.32} width={r * 1.64} height={r * 0.9} rx={14} fill={k.penutup} {...garis} />
          <rect x={-r * 0.82} y={-r * 0.62} width={r * 1.64} height={14} fill="#00000040" />
          <ellipse cx={8} cy={-r * 0.45} rx={r * 1.35} ry={r * 0.2} fill={k.penutup} {...garis} />
        </g>
      )
    case 'helm':
      return <path d={`M ${-r - 10} ${-r * 0.15} C ${-r - 6} ${-r * 1.45}, ${r + 6} ${-r * 1.45}, ${r + 10} ${-r * 0.15} L ${r + 22} ${-r * 0.05} L ${-r - 22} ${-r * 0.05} Z`} fill={k.penutup} {...garis} />
    default:
      return null
  }
}

export type PropsBoneka = {
  x: number
  y: number
  skala: number
  /** 1 = menghadap kanan, -1 = kiri. */
  hadap: 1 | -1
  kostum: Kostum
  pose: Pose
  ekspresi: Ekspresi
  kedip: boolean
  /** 0..1 bukaan mulut (bicara). */
  mulut: number
  /** Tampak belakang (tanpa wajah), untuk shot dari balik bahu. */
  belakang?: boolean
  frame?: number
}

export const Boneka = ({ x, y, skala, hadap, kostum: k, pose: p, ekspresi, kedip, mulut, belakang, frame = 0 }: PropsBoneka) => {
  const kepalaY = LEHER_Y - KEPALA_R + 18
  const panjang = k.pakaian === 'tunik' || k.pakaian === 'gaun' || k.pakaian === 'mantel'
  const lebarAtas = 64
  const lebarBawah = k.pakaian === 'gaun' ? 120 : k.pakaian === 'mantel' ? 90 : panjang ? 82 : 70
  const bawahY = k.pakaian === 'gaun' ? -40 : k.pakaian === 'mantel' ? PINGGUL_Y + 110 : panjang ? PINGGUL_Y + 70 : PINGGUL_Y + 14
  const kakiWarna = k.celana ?? k.kulit
  const kaki = k.sandal ? ('sandal' as const) : ('sepatu' as const)
  const lenganBawah = k.pakaian === 'mantel' || k.pakaian === 'seragam' ? k.baju : k.kulit
  const rambutPanjang = k.gaya === 'panjang'
  const kibar = Math.sin(frame * 0.25) * 6
  return (
    <g transform={`translate(${x} ${y}) scale(${skala * hadap} ${skala})`}>
      <ellipse cx={0} cy={4} rx={110} ry={20} fill="rgba(0,0,0,0.28)" />
      <g transform={`translate(0 ${p.angkat}) rotate(${p.miring} 0 ${PINGGUL_Y})`}>
        {/* Rambut panjang di belakang badan. */}
        {rambutPanjang ? <path d={`M ${-70} ${kepalaY} C ${-100} ${kepalaY + 120}, ${-70} ${BAHU_Y + 90}, ${-20} ${BAHU_Y + 80} L 40 ${BAHU_Y + 40} L 40 ${kepalaY} Z`} transform="translate(10 0)" fill={k.rambut} stroke={GARIS} strokeWidth={TEBAL} strokeLinejoin="round" /> : null}
        <g opacity={0.92}>
          <Tungkai x={-PINGGUL_X} y={PINGGUL_Y - p.angkat} a1={p.pahaBelakang} a2={-p.lututBelakang} p1={PAHA} p2={BETIS} warna1={kakiWarna} warna2={kakiWarna} tebal={k.celana ? 34 : 30} ujungBulat={0} ujungWarna={k.kulit} kaki={kaki} />
          <Tungkai x={-BAHU_X} y={BAHU_Y} a1={p.bahuBelakang} a2={p.sikuBelakang} p1={LENGAN_ATAS} p2={LENGAN_BAWAH} warna1={k.baju} warna2={lenganBawah} tebal={30} ujungBulat={16} ujungWarna={k.kulit} />
        </g>
        <Tungkai x={PINGGUL_X} y={PINGGUL_Y - p.angkat} a1={p.pahaDepan} a2={-p.lututDepan} p1={PAHA} p2={BETIS} warna1={kakiWarna} warna2={kakiWarna} tebal={k.celana ? 34 : 30} ujungBulat={0} ujungWarna={k.kulit} kaki={kaki} />
        {/* Badan. */}
        <path
          d={`M ${-lebarAtas} ${BAHU_Y - 16} Q 0 ${BAHU_Y - 34} ${lebarAtas} ${BAHU_Y - 16} L ${lebarBawah} ${bawahY} Q 0 ${bawahY + 16} ${-lebarBawah} ${bawahY} Z`}
          fill={k.baju}
          stroke={GARIS}
          strokeWidth={TEBAL}
          strokeLinejoin="round"
        />
        {k.pakaian === 'tunik' || k.pakaian === 'seragam' ? <path d={`M ${-lebarAtas - 6} ${PINGGUL_Y - 24} Q 0 ${PINGGUL_Y - 12} ${lebarAtas + 6} ${PINGGUL_Y - 24}`} fill="none" stroke={k.sabuk} strokeWidth={14} /> : null}
        {k.pakaian === 'kemeja' || k.pakaian === 'mantel' ? <path d={`M 0 ${BAHU_Y - 28} L 0 ${bawahY + 8}`} stroke="rgba(0,0,0,0.25)" strokeWidth={4} /> : null}
        {k.pakaian === 'kemeja' || k.pakaian === 'mantel' ? [0, 1, 2].map((i) => <circle key={i} cx={8} cy={BAHU_Y + 20 + i * 50} r={5} fill="rgba(0,0,0,0.35)" />) : null}
        {k.pakaian === 'seragam' ? <path d={`M -40 ${BAHU_Y - 22} L 0 ${BAHU_Y + 30} L 40 ${BAHU_Y - 22}`} fill="none" stroke="#FFFFFF" strokeWidth={8} /> : null}
        {panjang ? <path d={`M 10 ${PINGGUL_Y - 10} L 18 ${bawahY - 4} M -24 ${PINGGUL_Y - 10} L -34 ${bawahY - 6}`} stroke="rgba(0,0,0,0.18)" strokeWidth={5} fill="none" /> : null}
        {/* Syal merah khas tokoh "you". */}
        {k.syal ? (
          <g stroke={GARIS} strokeWidth={TEBAL - 1} strokeLinejoin="round">
            <path d={`M ${-58} ${BAHU_Y - 26} Q 0 ${BAHU_Y - 2} ${58} ${BAHU_Y - 26} L ${54} ${BAHU_Y - 6} Q 0 ${BAHU_Y + 18} ${-54} ${BAHU_Y - 6} Z`} fill={MERAH_MEREK} />
            <path d={`M ${-36} ${BAHU_Y - 8} L ${-62 + kibar} ${BAHU_Y + 70} L ${-30 + kibar * 0.6} ${BAHU_Y + 74} L ${-14} ${BAHU_Y - 2} Z`} fill={MERAH_MEREK} />
            <path d={`M ${-58 + kibar} ${BAHU_Y + 52} L ${-32 + kibar * 0.6} ${BAHU_Y + 56}`} stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={4} />
          </g>
        ) : null}
        {/* Kepala. */}
        <g transform={`translate(10 ${kepalaY}) rotate(${p.kepalaMiring})`}>
          {k.gaya === 'kerudung' ? (
            <path d={`M ${-KEPALA_R - 14} 60 C ${-KEPALA_R - 26} ${-KEPALA_R - 30}, ${KEPALA_R + 20} ${-KEPALA_R - 40}, ${KEPALA_R + 14} 10 L ${KEPALA_R - 10} 4 C ${KEPALA_R - 14} ${-KEPALA_R * 0.55}, ${-KEPALA_R * 0.1} ${-KEPALA_R * 0.7}, ${-KEPALA_R * 0.4} ${-KEPALA_R * 0.2} C ${-KEPALA_R * 0.6} 20, ${-KEPALA_R * 0.5} 60, ${-KEPALA_R * 0.4} 90 Z`} fill={k.penutup} stroke={GARIS} strokeWidth={TEBAL} strokeLinejoin="round" />
          ) : null}
          <circle cx={0} cy={0} r={KEPALA_R} fill={k.kulit} stroke={GARIS} strokeWidth={TEBAL} />
          {!belakang && k.gaya !== 'kerudung' && k.gaya !== 'helm' ? <ellipse cx={-30} cy={8} rx={11} ry={15} fill={k.kulit} stroke={GARIS} strokeWidth={TEBAL - 2} /> : null}
          <Rambut k={k} belakang={belakang} />
          {belakang ? null : <Wajah ekspresi={ekspresi} lihatX={p.lihatX} lihatY={p.lihatY} kedip={kedip} mulut={mulut} />}
          {k.kaca ? <circle cx={4} cy={-4} r={KEPALA_R + 26} fill="#CDEBF5" fillOpacity={0.25} stroke={GARIS} strokeWidth={TEBAL} /> : null}
          {k.kaca ? <path d={`M ${-KEPALA_R * 0.5} ${-KEPALA_R * 0.75} Q ${-KEPALA_R * 0.1} ${-KEPALA_R * 1.05} ${KEPALA_R * 0.4} ${-KEPALA_R * 0.9}`} stroke="#FFFFFF" strokeWidth={9} strokeLinecap="round" fill="none" opacity={0.8} /> : null}
          {k.jenggot && !belakang ? (
            <path d={`M -36 30 C -30 ${KEPALA_R + 40}, 70 ${KEPALA_R + 40}, 74 26 C 60 50, 40 34, 26 50 C 14 34, -10 50, -36 30 Z`} fill={k.jenggot} stroke={GARIS} strokeWidth={TEBAL - 2} strokeLinejoin="round" />
          ) : null}
        </g>
        <Tungkai x={BAHU_X} y={BAHU_Y} a1={p.bahuDepan} a2={p.sikuDepan} p1={LENGAN_ATAS} p2={LENGAN_BAWAH} warna1={k.baju} warna2={lenganBawah} tebal={30} ujungBulat={16} ujungWarna={k.kulit} />
      </g>
    </g>
  )
}

/** Kedip alami: tiap ~3,4 detik selama 4 frame, digeser per tokoh. */
export const berkedip = (frame: number, geser: number) => (frame + geser * 37) % 102 < 4
