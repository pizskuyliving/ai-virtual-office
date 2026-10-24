// Boneka tokoh gaya "cerita pilihan": kepala bulat besar, badan tunik, lengan dan kaki batang bersendi.
// Semua digambar dengan SVG dari angka sendi, jadi satu boneka bisa berjalan, menunjuk, mengangkat bahu,
// menoleh, berkedip, dan bicara tanpa gambar apa pun. Titik asal = tengah telapak kaki.

const GARIS = '#2A2320'
const TEBAL = 7

export type Kostum = {
  kulit: string
  tunik: string
  sabuk: string
  rambut: string
  /** pendek = rambut gelap pendek, botak = botak atas + uban samping, kerudung = kain menutup kepala. */
  gaya: 'pendek' | 'botak' | 'kerudung'
  jenggot?: string
}

export type Ekspresi = 'netral' | 'cemas' | 'kaget' | 'santai' | 'tegas'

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

export type Gerak = 'diam' | 'jalan' | 'tunjuk' | 'angkatBahu' | 'lihatAtas' | 'takut' | 'tunjukMasuk'

const rad = (d: number) => (d * Math.PI) / 180

/** Pose dari jenis gerak dan waktu (detik sejak gerak dimulai). */
export function poseGerak(gerak: Gerak, t: number, acak = 0): Pose {
  const napas = Math.sin(t * 2.2 + acak) * 2.5
  const ayun = Math.sin(t * 1.3 + acak) * 3
  const masuk = Math.min(1, t / 0.35)
  const m = 1 - (1 - masuk) ** 3
  const p: Pose = { ...POSE_DIAM, angkat: napas, bahuDepan: 8 + ayun, bahuBelakang: -6 - ayun }
  switch (gerak) {
    case 'jalan': {
      const f = t * 2 * Math.PI * 1.6
      const s = Math.sin(f)
      return {
        ...p,
        pahaDepan: 26 * s, lututDepan: Math.max(0, -s) * 34 + 6,
        pahaBelakang: -26 * s, lututBelakang: Math.max(0, s) * 34 + 6,
        bahuDepan: -22 * s, sikuDepan: 18, bahuBelakang: 22 * s, sikuBelakang: 18,
        angkat: -Math.abs(Math.cos(f)) * 9 + 4, miring: 3,
      }
    }
    case 'tunjuk':
      return { ...p, bahuDepan: 8 + 92 * m, sikuDepan: 8 - 4 * m, kepalaMiring: -3 * m, lihatX: 1 }
    case 'tunjukMasuk':
      return { ...p, bahuDepan: 8 + 70 * m + Math.sin(t * 7) * 6 * m, sikuDepan: 8 + 30 * m, miring: -4 * m, lihatX: -0.6 }
    case 'angkatBahu': {
      // Lengan bawah mendatar ke depan dan ke belakang, telapak terbuka: "ya sudahlah".
      const naik = m * (0.8 + 0.2 * Math.sin(t * 3))
      return { ...p, bahuDepan: 12 + 6 * naik, sikuDepan: 72 * naik, bahuBelakang: -12 - 6 * naik, sikuBelakang: -72 * naik, angkat: napas - 8 * naik, kepalaMiring: 7 * naik }
    }
    case 'lihatAtas':
      return { ...p, kepalaMiring: -9 * m, lihatY: -1 * m, lihatX: 0.5, miring: -3 * m, bahuDepan: 8 + 10 * m }
    case 'takut':
      return { ...p, bahuDepan: 40 * m, sikuDepan: 8 + 120 * m, bahuBelakang: 30 * m, sikuBelakang: 10 + 120 * m, miring: -5 * m, angkat: napas + 6 * m + Math.sin(t * 30) * 1.5 * m, lihatY: -0.5 }
    default:
      return p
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

function Tungkai({ x, y, a1, a2, p1, p2, warna1, warna2, tebal, ujungBulat, ujungWarna, sandal }: { x: number; y: number; a1: number; a2: number; p1: number; p2: number; warna1: string; warna2: string; tebal: number; ujungBulat: number; ujungWarna: string; sandal?: boolean }) {
  const s = ujung(x, y, a1, p1)
  // Siku/lutut menekuk: lengan ke depan (positif), lutut ke belakang (negatif) diatur pemanggil lewat tanda a2.
  const e = ujung(s.x, s.y, a1 + a2, p2)
  return (
    <g strokeLinecap="round">
      <line x1={x} y1={y} x2={s.x} y2={s.y} stroke={GARIS} strokeWidth={tebal + TEBAL * 2} />
      <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke={GARIS} strokeWidth={tebal * 0.82 + TEBAL * 2} />
      <line x1={x} y1={y} x2={s.x} y2={s.y} stroke={warna1} strokeWidth={tebal} />
      <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke={warna2} strokeWidth={tebal * 0.82} />
      {sandal ? (
        <ellipse cx={e.x + 12} cy={e.y + 4} rx={30} ry={14} fill="#5A3A22" stroke={GARIS} strokeWidth={TEBAL - 1} />
      ) : (
        <circle cx={e.x} cy={e.y} r={ujungBulat} fill={ujungWarna} stroke={GARIS} strokeWidth={TEBAL - 1} />
      )}
    </g>
  )
}

function Wajah({ ekspresi, lihatX, lihatY, kedip, mulut, gaya }: { ekspresi: Ekspresi; lihatX: number; lihatY: number; kedip: boolean; mulut: number; gaya: Kostum['gaya'] }) {
  const ex = 22 + lihatX * 8
  const ey = -2 + lihatY * 8
  const besar = ekspresi === 'kaget' ? 1.5 : 1
  const alis = { netral: [0, 0], cemas: [-9, 8], kaget: [-14, -4], santai: [0, -2], tegas: [9, -6] }[ekspresi]
  return (
    <g>
      {/* Mata: titik hitam, kaget = lebih besar dengan putih. */}
      {[-1, 1].map((sisi) => {
        const cx = ex + sisi * 24
        return kedip ? (
          <line key={sisi} x1={cx - 8} y1={ey} x2={cx + 8} y2={ey} stroke={GARIS} strokeWidth={5} strokeLinecap="round" />
        ) : (
          <g key={sisi}>
            {ekspresi === 'kaget' ? <circle cx={cx} cy={ey} r={13} fill="#FFFFFF" stroke={GARIS} strokeWidth={3} /> : null}
            <circle cx={cx} cy={ey} r={7.5 * besar * (ekspresi === 'kaget' ? 0.7 : 1)} fill={GARIS} />
          </g>
        )
      })}
      {/* Alis: miring sesuai ekspresi. */}
      {[-1, 1].map((sisi) => {
        const cx = ex + sisi * 24
        const naik = alis[1]
        const kemiringan = alis[0] * sisi
        return <line key={`a${sisi}`} x1={cx - 11} y1={ey - 24 + naik + kemiringan / 2} x2={cx + 11} y2={ey - 24 + naik - kemiringan / 2} stroke={GARIS} strokeWidth={5} strokeLinecap="round" />
      })}
      {/* Mulut: buka saat bicara, bentuk mengikuti ekspresi. */}
      {mulut > 0.08 ? (
        <ellipse cx={ex + 2} cy={ey + 36} rx={9 + 3 * mulut} ry={3 + 11 * mulut} fill="#5B2620" stroke={GARIS} strokeWidth={3.5} />
      ) : ekspresi === 'kaget' ? (
        <ellipse cx={ex + 2} cy={ey + 38} rx={9} ry={12} fill="#5B2620" stroke={GARIS} strokeWidth={3.5} />
      ) : ekspresi === 'santai' ? (
        <path d={`M ${ex - 12} ${ey + 32} Q ${ex + 2} ${ey + 44} ${ex + 16} ${ey + 32}`} fill="none" stroke={GARIS} strokeWidth={5} strokeLinecap="round" />
      ) : ekspresi === 'cemas' ? (
        <path d={`M ${ex - 12} ${ey + 40} q 7 -6 14 0 q 7 6 14 0`} fill="none" stroke={GARIS} strokeWidth={4.5} strokeLinecap="round" />
      ) : (
        <line x1={ex - 9} y1={ey + 37} x2={ex + 12} y2={ey + 37} stroke={GARIS} strokeWidth={5} strokeLinecap="round" />
      )}
      {gaya === 'kerudung' ? null : null}
    </g>
  )
}

function Rambut({ k }: { k: Kostum }) {
  const r = KEPALA_R
  if (k.gaya === 'pendek') {
    // Rambut gelap menutup atas kepala, poni ke depan, sedikit di belakang telinga.
    return (
      <path
        d={`M ${-r - 4} 6 C ${-r - 10} ${-r - 10}, ${r * 0.6} ${-r - 34}, ${r + 6} ${-r * 0.35} C ${r * 0.7} ${-r * 0.6}, ${r * 0.1} ${-r * 0.55}, ${-r * 0.2} ${-r * 0.42} C ${-r * 0.5} ${-r * 0.2}, ${-r * 0.62} 0, ${-r * 0.7} 22 Z`}
        fill={k.rambut}
        stroke={GARIS}
        strokeWidth={TEBAL}
        strokeLinejoin="round"
      />
    )
  }
  if (k.gaya === 'botak') {
    return (
      <g fill={k.rambut} stroke={GARIS} strokeWidth={TEBAL - 1} strokeLinejoin="round">
        <path d={`M ${-r - 2} 0 C ${-r - 8} ${-r * 0.5}, ${-r * 0.6} ${-r * 0.8}, ${-r * 0.35} ${-r * 0.7} C ${-r * 0.6} ${-r * 0.4}, ${-r * 0.55} ${-r * 0.1}, ${-r * 0.55} 26 Z`} />
      </g>
    )
  }
  // Kerudung (palla): kain menutup kepala dan bahu, wajah terbuka.
  return (
    <path
      d={`M ${-r - 14} 60 C ${-r - 26} ${-r - 30}, ${r + 20} ${-r - 40}, ${r + 14} 10 L ${r - 10} 4 C ${r - 14} ${-r * 0.55}, ${-r * 0.1} ${-r * 0.7}, ${-r * 0.4} ${-r * 0.2} C ${-r * 0.6} 20, ${-r * 0.5} 60, ${-r * 0.4} 90 Z`}
      fill={k.rambut}
      stroke={GARIS}
      strokeWidth={TEBAL}
      strokeLinejoin="round"
    />
  )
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
}

export const Boneka = ({ x, y, skala, hadap, kostum: k, pose: p, ekspresi, kedip, mulut, belakang }: PropsBoneka) => {
  const kepalaY = LEHER_Y - KEPALA_R + 18
  const lebarAtas = 64
  const lebarBawah = 82
  return (
    <g transform={`translate(${x} ${y}) scale(${skala * hadap} ${skala})`}>
      {/* Bayangan di lantai. */}
      <ellipse cx={0} cy={4} rx={110} ry={20} fill="rgba(0,0,0,0.28)" />
      <g transform={`translate(0 ${p.angkat}) rotate(${p.miring} 0 ${PINGGUL_Y})`}>
        {/* Lengan dan kaki belakang (lebih gelap). */}
        <g opacity={0.92}>
          <Tungkai x={-PINGGUL_X} y={PINGGUL_Y - p.angkat} a1={p.pahaBelakang} a2={-p.lututBelakang} p1={PAHA} p2={BETIS} warna1={k.kulit} warna2={k.kulit} tebal={30} ujungBulat={0} ujungWarna={k.kulit} sandal />
          <Tungkai x={-BAHU_X} y={BAHU_Y} a1={p.bahuBelakang} a2={p.sikuBelakang} p1={LENGAN_ATAS} p2={LENGAN_BAWAH} warna1={k.tunik} warna2={k.kulit} tebal={30} ujungBulat={16} ujungWarna={k.kulit} />
        </g>
        <Tungkai x={PINGGUL_X} y={PINGGUL_Y - p.angkat} a1={p.pahaDepan} a2={-p.lututDepan} p1={PAHA} p2={BETIS} warna1={k.kulit} warna2={k.kulit} tebal={30} ujungBulat={0} ujungWarna={k.kulit} sandal />
        {/* Badan: tunik melebar ke bawah sampai lutut, sabuk di pinggang. */}
        <path
          d={`M ${-lebarAtas} ${BAHU_Y - 16} Q 0 ${BAHU_Y - 34} ${lebarAtas} ${BAHU_Y - 16} L ${lebarBawah} ${PINGGUL_Y + 70} Q 0 ${PINGGUL_Y + 86} ${-lebarBawah} ${PINGGUL_Y + 70} Z`}
          fill={k.tunik}
          stroke={GARIS}
          strokeWidth={TEBAL}
          strokeLinejoin="round"
        />
        <path d={`M ${-lebarAtas - 6} ${PINGGUL_Y - 24} Q 0 ${PINGGUL_Y - 12} ${lebarAtas + 6} ${PINGGUL_Y - 24}`} fill="none" stroke={k.sabuk} strokeWidth={14} />
        {/* Lipatan kain. */}
        <path d={`M 10 ${PINGGUL_Y - 10} L 18 ${PINGGUL_Y + 70} M -24 ${PINGGUL_Y - 10} L -34 ${PINGGUL_Y + 66}`} stroke="rgba(0,0,0,0.18)" strokeWidth={5} fill="none" />
        {/* Kepala. */}
        <g transform={`translate(10 ${kepalaY}) rotate(${p.kepalaMiring})`}>
          {k.gaya === 'kerudung' ? <Rambut k={k} /> : null}
          <circle cx={0} cy={0} r={KEPALA_R} fill={k.kulit} stroke={GARIS} strokeWidth={TEBAL} />
          {/* Telinga. */}
          {!belakang && k.gaya !== 'kerudung' ? <ellipse cx={-30} cy={8} rx={11} ry={15} fill={k.kulit} stroke={GARIS} strokeWidth={TEBAL - 2} /> : null}
          {k.gaya !== 'kerudung' ? <Rambut k={k} /> : null}
          {belakang ? (
            k.gaya === 'pendek' ? <circle cx={0} cy={-6} r={KEPALA_R - 4} fill={k.rambut} /> : null
          ) : (
            <Wajah ekspresi={ekspresi} lihatX={p.lihatX} lihatY={p.lihatY} kedip={kedip} mulut={mulut} gaya={k.gaya} />
          )}
          {k.jenggot && !belakang ? (
            <path d={`M -36 30 C -30 ${KEPALA_R + 40}, 70 ${KEPALA_R + 40}, 74 26 C 60 50, 40 34, 26 50 C 14 34, -10 50, -36 30 Z`} fill={k.jenggot} stroke={GARIS} strokeWidth={TEBAL - 2} strokeLinejoin="round" />
          ) : null}
        </g>
        {/* Lengan depan paling atas. */}
        <Tungkai x={BAHU_X} y={BAHU_Y} a1={p.bahuDepan} a2={p.sikuDepan} p1={LENGAN_ATAS} p2={LENGAN_BAWAH} warna1={k.tunik} warna2={k.kulit} tebal={30} ujungBulat={16} ujungWarna={k.kulit} />
      </g>
    </g>
  )
}

/** Kedip alami: tiap ~3,4 detik selama 4 frame, digeser per tokoh. */
export const berkedip = (frame: number, geser: number) => (frame + geser * 37) % 102 < 4
