import { AbsoluteFill, Audio, Img, interpolate, random, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import './font'
import { bukaMulut, waktuAdegan } from './Kartun'
import { buatGaya, buatPalet, type Palet } from './gaya'
import { MUSIK, volumeEfek } from './efek'
import { volumeMusik } from './musik'
import { Penutup, Watermark } from './Penutup'
import { jadwalPeraga, Peraga, type EfekPeraga } from './Peraga'
import { Tokoh } from './Tokoh'
import { PENUTUP_DETIK, type Adegan, type Kata, type PropsShort } from './tipe'
import type { z } from 'zod'
import { AdeganLukisan } from './cerita/Lukisan'
import type { Lukisan } from './cerita/tipe'

// Gaya tipografi: judul adegan utuh di atas (langsung terbaca, seperti HUD video explainer), alat peraga
// di tengah, latar satu warna dengan vignette, tokoh kita kecil di pojok sebagai narator, subtitle tebal
// di tengah bawah yang mengikuti suara, dan adegan terakhir jadi kartu payoff (sinar + konfeti).
// Format Bedah Topik memakai komponen yang sama: adegan yang punya ilustrasi Pelukis menampilkannya selebar layar
// menggantikan peraga dan foto.

type A = z.infer<typeof Adegan>
const jepit = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const halus = (t: number) => 1 - (1 - t) ** 3
const bersih = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

const KIRI = 70
const ATAS_TEKS = 230
const MAKS_TINGGI_TEKS = 520
/**
 * Pita bawah: avatar kiri + subtitle di sampingnya (tengah subtitle ~81% tinggi layar, sama dengan referensi),
 * berakhir ~1670. Di bawahnya (±250 px) sengaja kosong: di HP tertutup judul video dan nama channel dari aplikasi Shorts.
 */
const AVATAR_ATAS = 1440
const TINGGI_PITA = 230
/** Ruang tengah (peraga + foto) dari bawah judul/meter sampai sedikit di atas pita bawah. */
const ZONA_BAWAH = AVATAR_ATAS - 40
const ZONA_MIN = 460
const KUNING = '#FFD43B'
/** Dengan meter: judul dibatasi lebih pendek, meter di bawahnya, ruang tengah mulai di bawah meter. */
const MAKS_TEKS_METER = 360
const METER_ATAS = 630
const ZONA_METER = 830
const KELUAR = 5
const FOTO_MASUK = 4
const LAMA_REAKSI = 24
/** Frame mulai animasi untuk elemen yang harus sudah utuh di frame 0 (animasi selesai sebelum video mulai). */
const SUDAH_TAMPIL = -30
const REAKSI = ['WAIT, WHAT?!', 'NO WAY.', 'SERIOUSLY?!', 'WILD.', 'HOLD ON.']

type Token = { teks: string; tekan: boolean; besar: boolean }
/** ukuran = tinggi huruf besar di baris ini, kecil = ukuran kata-kata huruf kecil (serif). */
type Baris = { token: Token[]; besar: boolean; ukuran: number; kecil: number }

/**
 * "the STRONGEST glue", "*FAILED*" -> token per kata. Kata KAPITAL tampil besar (Anton), kata huruf kecil
 * tampil kecil (serif), boleh campur dalam satu baris seperti gaya referensi.
 */
/** Tinggi satu baris termasuk jarak ke baris berikutnya (ruang untuk denyut kata yang ditekankan). */
const tinggiBaris = (b: { besar: boolean; ukuran: number; kecil: number }) => (b.besar ? Math.max(b.ukuran * 1.1, b.kecil * 1.2) : b.kecil * 1.25)

function susunBaris(layar: string[], maksTinggi: number): Baris[] {
  const baris = layar.map((l) => {
    const token = l
      .split(/\s+/)
      .filter(Boolean)
      .map((k) => {
        const teks = k.replace(/\*/g, '')
        const huruf = teks.replace(/[^A-Za-z]/g, '')
        const besar = (huruf.length >= 2 && huruf === huruf.toUpperCase()) || (/^\d/.test(teks) && /[A-Z]{2}/.test(l))
        return { teks, tekan: /\*/.test(k), besar }
      })
    const hurufBesar = token.filter((t) => t.besar).reduce((n, t) => n + t.teks.length + 1, 0)
    const hurufKecil = token.filter((t) => !t.besar).reduce((n, t) => n + t.teks.length + 1, 0)
    // Lebar huruf Anton kira-kira 0,46 kali ukurannya, serif kira-kira 0,4. Satu baris harus muat di lebar 940.
    const kecil = Math.max(56, Math.min(78, hurufKecil ? 940 / (hurufKecil * 0.4) : 78))
    const sisa = 940 - hurufKecil * 0.4 * kecil
    const ukuran = hurufBesar ? Math.max(70, Math.min(176, sisa / (Math.max(4, hurufBesar) * 0.46))) : kecil
    return { token, besar: hurufBesar > 0, ukuran, kecil }
  })
  const tinggi = baris.reduce((n, b) => n + tinggiBaris(b), 0)
  const skala = tinggi > maksTinggi ? maksTinggi / tinggi : 1
  return baris.map((b) => ({ ...b, ukuran: Math.round(b.ukuran * skala), kecil: Math.round(b.kecil * Math.max(0.85, skala)) }))
}

/** Frame saat kata yang ditekankan diucapkan, untuk denyut kecil di kata itu. */
function waktuKata(teks: string, kata: Kata[], dari: number, fps: number) {
  const k = kata.find((w) => bersih(w.kata) === bersih(teks))
  return k ? Math.round(k.mulai * fps) - dari : null
}

/** tukar = frame (relatif adegan) saat foto menggantikan peraga; null = adegan tanpa foto. */
type Rencana = { a: A; n: number; foto: string | null; lukisan: Lukisan | null; tukar: number | null; penanda: string | null; dari: number; lama: number; kata: Kata[]; baris: Baris[]; mulaiBaris: number[]; mulaiPeraga: number; reaksi: string | null; sapu: boolean; kunci: string }

function rencanakan(naskah: PropsShort['naskah'], kata: Kata[], fps: number, total: number, gambar: PropsShort['gambar']): Rencana[] {
  const mulai = waktuAdegan(naskah.adegan, kata)
  // Kartu reaksi layar penuh hanya sekali: adegan "kejutan" pertama setelah pembuka.
  const reaksiKe = naskah.adegan.findIndex((a, n) => n > 0 && a.suasana === 'kejutan')
  // Penanda dipakai seperlunya: hanya untuk menamai isi foto, paling banyak 2 adegan per video dan tidak berurutan.
  const adaPenanda = new Set<number>()
  naskah.adegan.forEach((a, n) => {
    if (adaPenanda.size < 2 && a.penanda?.[0] && typeof gambar?.[n] === 'string' && !adaPenanda.has(n - 1)) adaPenanda.add(n)
  })
  let i = 0
  return naskah.adegan.map((a, n) => {
    const dari = Math.round(mulai[n] * fps)
    const sampai = n + 1 < mulai.length ? Math.round(mulai[n + 1] * fps) : total
    const lama = Math.max(1, sampai - dari)
    const jumlah = a.narasi.trim().split(/\s+/).length
    const kataIni = kata.slice(i, i + jumlah)
    i += jumlah
    const kunci = `${naskah.judul}|${n}`
    const reaksi = n === reaksiKe ? REAKSI[Math.floor(random(`${kunci}r`) * REAKSI.length)] : null
    const baris = susunBaris(a.layar?.length ? a.layar : [a.teks_layar ?? ''], naskah.meter ? MAKS_TEKS_METER : MAKS_TINGGI_TEKS)
    // Adegan pertama (hook): semua tulisan, peraga, dan foto sudah utuh di frame 0. Di feed Shorts orang
    // memutuskan menggeser dalam 1 detik pertama, jadi frame awal harus langsung terbaca tanpa suara.
    // Animasi dimulai "sebelum" video (frame negatif) supaya di frame 0 semuanya sudah di tempatnya.
    // Adegan lain: judul utuh langsung masuk (beruntun 4 frame) lalu peraga, jadi layar tidak pernah setengah kosong.
    // Waktu per kata sudah dibawa subtitle; judul cukup berdenyut di kata *bintang* saat diucapkan.
    const awal = reaksi ? LAMA_REAKSI - 2 : 0
    // Dimulai 6 frame "sebelum" adegan: di frame pertama judul sudah setengah masuk, jadi tidak ada jeda layar kosong
    // antara adegan lama yang memudar dan adegan baru.
    const mulaiBaris = baris.map((_, b) => (n === 0 ? SUDAH_TAMPIL : awal - 6 + b * 3))
    const mulaiPeraga = n === 0 ? SUDAH_TAMPIL - 10 : awal + 2
    // Slot gambar: ilustrasi Pelukis (objek) jadi visual utama; foto (path) hanya cadangan.
    const slot = gambar?.[n] ?? null
    const lukisan = slot && typeof slot === 'object' ? slot : null
    const foto = typeof slot === 'string' ? slot : null
    // Foto menggantikan peraga di sekitar pertengahan adegan (0,8-2,5 detik setelah peraga muncul).
    // Adegan pendek (< 2 detik): langsung foto, supaya peraga tidak hanya berkedip.
    const sisa = lama - Math.max(0, mulaiPeraga)
    const tukar = !foto ? null : sisa < 60 ? mulaiPeraga : Math.max(0, mulaiPeraga) + Math.round(Math.min(75, Math.max(24, sisa * 0.45)))
    return { a, n, foto, lukisan, tukar, penanda: adaPenanda.has(n) ? (a.penanda?.[0] ?? null) : null, dari, lama, kata: kataIni, baris, mulaiBaris, mulaiPeraga, reaksi, sapu: n > 0 && !reaksi && n % 3 === 0, kunci }
  })
}

export const Tipografi = ({ naskah, audio, kata, durasi, gambar, channel }: PropsShort) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const total = Math.ceil(durasi * fps)
  const p = buatPalet(naskah.judul)
  const rencana = rencanakan(naskah, kata, fps, total, gambar)
  const musik = naskah.musik ?? 'santai'

  return (
    <AbsoluteFill style={{ backgroundColor: p.latar, overflow: 'hidden' }}>
      <Kisi p={p} />
      {/* Vignette: tepi lebih gelap, mata tertarik ke tengah. */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 80% 70% at 50% 45%, transparent 55%, rgba(0,0,0,0.3) 100%)' }} />
      {rencana.map((r) => (
        <Sequence key={r.n} from={r.dari} durationInFrames={r.lama}>
          <Layar r={r} sebelum={rencana[r.n - 1]} p={p} terakhir={r.n === rencana.length - 1} meter={Boolean(naskah.meter)} nilaiMeter={naskah.meter?.nilai[r.n]} />
          <SuaraLayar r={r} terakhir={r.n === rencana.length - 1} />
        </Sequence>
      ))}
      <Narator naskah={naskah} rencana={rencana} kata={kata} p={p} />
      <Subtitle kata={kata} />
      <Watermark total={total} />
      {naskah.label ? <Kicker teks={naskah.label} p={p} total={total} terang={rencana.some((r) => r.lukisan)} /> : null}
      {naskah.meter ? <MeterBerjalan meter={naskah.meter} rencana={rencana} p={p} total={total} terang={rencana.some((r) => r.lukisan)} /> : null}
      <Penutup total={total} pertanyaan={naskah.pertanyaan} handle={channel?.handle ?? '@brainbites60s'} w={p} />
      <div style={{ position: 'absolute', left: 0, top: 0, height: 12, width: `${(frame / Math.max(1, total)) * 100}%`, background: p.aksen }} />
      {audio ? <Audio src={staticFile(audio)} /> : null}
      {/* Musik ~20 dB di bawah narasi dan hanya naik sedikit di jeda, supaya tidak terasa memompa tiap kalimat berhenti.
          (0,2/0,4 dulu: di kartu penutup musik lebih keras dari narasi setelah normalisasi -14 LUFS.) */}
      <Audio src={staticFile(`sfx/musik-${musik}.wav`)} loop volume={volumeMusik(kata, fps, total, MUSIK.bicara, MUSIK.jeda)} />
    </AbsoluteFill>
  )
}

/** Kisi halus di latar supaya warna polos tidak terasa datar. */
const Kisi = ({ p }: { p: Palet }) => (
  <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0, opacity: 0.07 }}>
    <defs>
      <pattern id="kisi" width={90} height={90} patternUnits="userSpaceOnUse">
        <path d="M90 0 L0 0 0 90" fill="none" stroke={p.tinta} strokeWidth={2} />
      </pattern>
    </defs>
    <rect width={1080} height={1920} fill="url(#kisi)" />
  </svg>
)

const Layar = ({ r, sebelum, p, terakhir, meter, nilaiMeter }: { r: Rencana; sebelum?: Rencana; p: Palet; terakhir: boolean; meter: boolean; nilaiMeter?: number }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const keluar = terakhir ? 0 : halus(interpolate(frame, [r.lama - KELUAR, r.lama], [0, 1], jepit))

  let y = ATAS_TEKS
  const posisi = r.baris.map((b) => {
    const atas = y
    y += tinggiBaris(b)
    return atas
  })
  const atasZona = meter ? ZONA_METER : Math.max(ZONA_MIN, y + 40)
  const { kotak, foto } = tataTengah(atasZona, Boolean(r.foto))
  const skala = kotak.w / 900
  // Ada foto: peraga tampil dulu, lalu mengecil dan memudar saat foto masuk di tempat yang sama.
  const adaPeraga = r.tukar === null || r.tukar > r.mulaiPeraga
  // Peraga sudah hilang sebelum kartu foto masuk (FOTO_MASUK frame kemudian), supaya keduanya tidak sempat bertumpuk.
  const pergi = r.tukar === null ? 0 : interpolate(frame, [r.tukar - 4, r.tukar + 4], [0, 1], jepit)
  const tahun = labelTahun(r.a)
  // Label tahun hanya kalau tahunnya belum terbaca di judul atau di meter.
  const tampilTahun = tahun && !(r.a.layar ?? []).join(' ').includes(tahun) && Number(tahun) !== nilaiMeter

  return (
    <AbsoluteFill>
      {/* Gambar adegan sebelumnya tetap di bawah selama gambar baru memudar masuk: silang, tanpa kedip ke latar polos. */}
      {r.lukisan && sebelum?.lukisan && frame < SILANG ? <Ilustrasi lukisan={sebelum.lukisan} r={sebelum} atas={atasZona} geser={sebelum.lama} /> : null}
      {r.lukisan ? <Ilustrasi lukisan={r.lukisan} r={r} atas={atasZona} geser={0} masuk={Boolean(sebelum?.lukisan)} /> : null}
      {terakhir ? <Sorak p={p} kunci={r.kunci} pusat={kotak.y + kotak.h / 2} samar={Boolean(r.lukisan)} /> : null}

      {/* Kamera tidak pernah diam: zoom pelan ke arah yang bergantian tiap adegan. */}
      <AbsoluteFill style={{ transform: `translateY(${-70 * keluar}px) scale(${1 + 0.045 * Math.min(1, frame / Math.max(1, r.lama))})`, transformOrigin: r.n % 2 ? '30% 40%' : '70% 45%', opacity: 1 - keluar }}>
        {r.baris.map((b, i) => (
          <BarisTeks key={i} b={b} atas={posisi[i]} mulai={r.mulaiBaris[i]} p={p} r={r} fps={fps} />
        ))}
        {!r.lukisan && adaPeraga && pergi < 1 ? (
          <div style={{ position: 'absolute', left: kotak.x, top: kotak.y, width: kotak.w, height: kotak.h, opacity: 1 - pergi, transform: `scale(${1 - 0.12 * pergi})` }}>
            <div style={{ transform: `scale(${skala})`, transformOrigin: 'left top' }}>
              <Sequence from={r.mulaiPeraga} layout="none">
                <Peraga jenis={r.a.peraga ?? 'ikon'} isi={r.a.peraga_isi ?? ''} emoji={r.a.properti} p={p} kunci={r.kunci} />
              </Sequence>
            </div>
          </div>
        ) : null}
        {r.foto && foto && r.tukar !== null ? (
          <Sequence from={r.tukar + FOTO_MASUK} layout="none">
            <KartuFoto src={r.foto} kotak={foto} miring={r.n % 2 ? -2 : 2} p={p} />
          </Sequence>
        ) : null}
        {r.penanda && foto && r.tukar !== null ? (
          <Sequence from={r.tukar + MULAI_PENANDA} layout="none">
            <Penanda teks={r.penanda} foto={foto} p={p} />
          </Sequence>
        ) : null}
        {tampilTahun ? <Tahun teks={tahun} p={p} mulai={r.n === 0 ? SUDAH_TAMPIL : Math.max(4, (r.reaksi ? LAMA_REAKSI : 0) + 4)} /> : null}
      </AbsoluteFill>

      {r.sapu ? <Sapuan p={p} /> : null}
      {r.reaksi ? <KartuReaksi teks={r.reaksi} p={p} /> : null}
    </AbsoluteFill>
  )
}

/**
 * Ruang tengah antara `atas` dan pita bawah, dipakai bergantian oleh peraga lalu foto (satu visual besar
 * sekaligus, seperti pergantian beat di video referensi). Keduanya dibesarkan sampai pas dan rata tengah.
 */
type Kotak = { x: number; y: number; w: number; h: number }
function tataTengah(atas: number, adaFoto: boolean): { kotak: Kotak; foto: Kotak | null } {
  const tinggi = ZONA_BAWAH - atas
  const s = Math.min(1.08, tinggi / 480)
  const kotak = { x: (1080 - 900 * s) / 2, y: atas + (tinggi - 480 * s) / 2, w: 900 * s, h: 480 * s }
  if (!adaFoto) return { kotak, foto: null }
  // Kartu = gambar 16:10 + bingkai 18 + label 50 + garis 10, selebar paling banyak 900.
  const tinggiGambar = Math.min(530, tinggi - 98)
  const lebar = Math.min(900, tinggiGambar * 1.6 + 46)
  const h = tinggiGambar + 78
  return { kotak, foto: { x: (1080 - lebar) / 2, y: atas + (tinggi - h) / 2, w: lebar, h } }
}

const BarisTeks = ({ b, atas, mulai, p, r, fps }: { b: Baris; atas: number; mulai: number; p: Palet; r: Rencana; fps: number }) => {
  const frame = useCurrentFrame()
  return (
    <div style={{ position: 'absolute', left: KIRI, right: 70, top: atas, display: 'flex', flexWrap: 'wrap', gap: `0 ${b.besar ? b.ukuran * 0.18 : b.kecil * 0.25}px`, alignItems: 'baseline' }}>
      {b.token.map((t, i) => {
        // Di atas ilustrasi penuh layar: putih dan kuning bergaris tinta gelap, terbaca di warna gambar apa pun.
        const warna = r.lukisan ? (t.tekan ? KUNING : '#FFFFFF') : t.tekan ? p.aksen : p.tinta
        const garis = r.lukisan ? { WebkitTextStroke: `${t.besar ? Math.max(4, b.ukuran * 0.045) : 3}px #141414`, paintOrder: 'stroke fill', textShadow: '0 6px 0 rgba(0,0,0,0.45), 0 0 24px rgba(0,0,0,0.5)' } : {}
        const saat = t.tekan ? waktuKata(t.teks, r.kata, r.dari, fps) : null
        const denyut = saat !== null && frame >= saat ? Math.exp(-(frame - saat) / 5) : 0
        if (!t.besar) {
          // kata kecil: geser masuk dari kiri, satu per satu
          const m = spring({ frame: frame - mulai - i * 2, fps, config: { damping: 14, stiffness: 180 } })
          return (
            <span key={i} style={{ fontFamily: 'Instrument Serif', fontSize: b.kecil, lineHeight: 1.2, color: warna, opacity: m, transform: `translateX(${(1 - m) * -30}px)`, display: 'inline-block', ...garis }}>
              {t.teks}
            </span>
          )
        }
        // kata besar: utuh per kata, naik sedikit dan memantul halus (per huruf berputar terlihat berantakan di tengah transisi)
        const m = spring({ frame: frame - mulai - i * 2, fps, config: { damping: 14, stiffness: 190 } })
        return (
          <span key={i} style={{ display: 'inline-block', whiteSpace: 'nowrap', position: 'relative', fontFamily: 'Anton', fontSize: b.ukuran, lineHeight: 1.02, color: warna, opacity: Math.min(1, m * 1.6), transform: `translateY(${(1 - m) * b.ukuran * 0.3}px) scale(${(0.92 + 0.08 * m) * (1 + denyut * 0.1)}) rotate(${denyut * -2}deg)`, transformOrigin: 'left center', textShadow: p.nama === 'krem' ? 'none' : '0 6px 0 rgba(0,0,0,0.18)', ...garis }}>
            {t.tekan && !r.lukisan ? <span style={{ position: 'absolute', left: -8, right: -8, bottom: b.ukuran * 0.06, height: b.ukuran * 0.16, background: p.aksen, opacity: 0.35, transform: `scaleX(${interpolate(frame - mulai, [6, 16], [0, 1], jepit)})`, transformOrigin: 'left', zIndex: -1 }} /> : null}
            {t.teks}
          </span>
        )
      })}
    </div>
  )
}

/** Label tahun ikut tahun yang tertulis di layar adegan ini, supaya tidak pernah bertentangan (lapis pengaman kedua). */
function labelTahun(a: A) {
  const diLayar: string[] = (a.layar ?? []).join(' ').match(/\b(1[0-9]{3}|20[0-9]{2})\b/g) ?? []
  const t = (a.tahun ?? '').trim()
  return diLayar.length && !diLayar.includes(t) ? (diLayar[0] ?? t) : t
}

/** Foto asli topik (Wikimedia) dalam bingkai putih, muncul di tempatnya (naik dan membesar) lalu zoom pelan di dalam bingkai. */
const KartuFoto = ({ src, kotak, miring, p }: { src: string; kotak: Kotak; miring: number; p: Palet }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const m = spring({ frame, fps, config: { damping: 13, stiffness: 120 } })
  const zoom = 1.04 + frame * 0.0012
  return (
    <div style={{ position: 'absolute', left: kotak.x, top: kotak.y, width: kotak.w, padding: '18px 18px 0', background: '#FFFFFF', borderRadius: 10, boxShadow: '0 18px 0 rgba(0,0,0,0.22)', border: `5px solid ${p.nama === 'hitam' ? '#F2F2F2' : '#151515'}`, opacity: Math.min(1, m * 1.5), transform: `translateY(${(1 - m) * 90}px) scale(${0.88 + 0.12 * m}) rotate(${miring * m}deg)` }}>
      <div style={{ width: '100%', height: kotak.h - 78, overflow: 'hidden', borderRadius: 4, background: '#DDD' }}>
        <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})` }} />
      </div>
      <div style={{ height: 50, display: 'flex', alignItems: 'center', fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 20, color: '#555', letterSpacing: 1 }}>{/foto|\/wm\d/.test(src) ? 'REAL PHOTO' : 'AI ILLUSTRATION'}</div>
    </div>
  )
}

/**
 * Ilustrasi Pelukis untuk adegan ini, penuh satu layar (tanpa pita warna palet di atas dan bawah).
 * Supaya judul, narator, dan subtitle tetap terbaca, tepi atas dan bawah hanya diberi gradasi gelap tipis.
 * Kamera mendorong pelan ke titik fokus Pelukis.
 */
const SILANG = 9
const Ilustrasi = ({ lukisan, r, atas, geser, masuk = false }: { lukisan: Lukisan; r: Rencana; atas: number; geser: number; masuk?: boolean }) => {
  const frame = useCurrentFrame() + geser
  const { fps } = useVideoConfig()
  // Zoom kecil saja: lebih dari ~1,08 mendorong label di tepi gambar keluar layar.
  const zoom = 1 + (Math.max(1.02, Math.min(1.08, lukisan.kamera?.zoom ?? 1.05)) - 1) * halus(Math.min(1, frame / Math.max(1, r.lama)))
  const gelap = `linear-gradient(to bottom, rgba(0,0,0,0.55) 0px, rgba(0,0,0,0.3) ${atas - 120}px, transparent ${atas + 40}px, transparent 1300px, rgba(0,0,0,0.6) 1920px)`
  return (
    <AbsoluteFill style={{ opacity: r.n === 0 || geser ? 1 : halus(Math.min(1, frame / (masuk ? SILANG : 6))) }}>
      <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ transform: `scale(${zoom})`, transformOrigin: `${lukisan.kamera?.x ?? 540}px ${lukisan.kamera?.y ?? 1000}px` }}>
        <AdeganLukisan lukisan={lukisan} t={frame / fps} waktuKata={r.kata.map((k) => k.mulai - r.dari / fps)} nomor={r.n} />
      </svg>
      <AbsoluteFill style={{ background: gelap }} />
    </AbsoluteFill>
  )
}

/** Adegan terakhir = kartu payoff: sinar berputar pelan di belakang peraga dan konfeti jatuh. */
const WARNA_KONFETI = ['#FFD43B', '#4DD4FF', '#7CFF6B', '#FF7AC6', '#FF5A36']
/** samar = di atas ilustrasi Pelukis: sinar tipis supaya gambarnya tetap terbaca. */
const Sorak = ({ p, kunci, pusat, samar }: { p: Palet; kunci: string; pusat: number; samar: boolean }) => {
  const frame = useCurrentFrame()
  const muncul = interpolate(frame, [0, 10], [0, 1], jepit)
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: 540 - 1300, top: pusat - 1300, width: 2600, height: 2600, borderRadius: '50%', opacity: (samar ? 0.08 : 0.16) * muncul, background: `repeating-conic-gradient(${p.aksen} 0deg 8deg, transparent 8deg 22.5deg)`, transform: `rotate(${frame * 0.15}deg)`, WebkitMaskImage: 'radial-gradient(circle, black 8%, transparent 32%)', maskImage: 'radial-gradient(circle, black 8%, transparent 32%)' }} />
      {Array.from({ length: 34 }, (_, i) => {
        const acak = (s: string) => random(`${kunci}k${i}${s}`)
        const y = -60 - acak('y') * 700 + frame * (9 + acak('v') * 8)
        if (y > 1960) return null
        return <div key={i} style={{ position: 'absolute', left: acak('x') * 1080 + Math.sin(frame / 9 + i) * 24, top: y, width: 22, height: 12, borderRadius: 2, background: WARNA_KONFETI[i % WARNA_KONFETI.length], transform: `rotate(${acak('r') * 360 + frame * (4 + acak('s') * 6)}deg)` }} />
      })}
    </AbsoluteFill>
  )
}

/**
 * Stiker label di sudut kiri atas kartu foto, dengan garis putus-putus ke titik di dalam fotonya
 * ("SCARASSON CAVE" di atas peta). Tidak pernah menimpa peraga atau tulisan.
 */
const MULAI_PENANDA = 24
const Penanda = ({ teks, foto, p }: { teks: string; foto: Kotak; p: Palet }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const m = spring({ frame, fps, config: { damping: 11, stiffness: 190 } })
  const garis = interpolate(frame, [4, 14], [0, 1], jepit)
  const lebar = teks.length * 19 + 48
  const pil = { x: foto.x - 16, y: foto.y - 26 }
  const tuju = { x: foto.x + foto.w * 0.58, y: foto.y + 18 + (foto.h - 78) * 0.5 }
  const dari = { x: pil.x + lebar * 0.7, y: pil.y + 52 }
  const ujung = { x: dari.x + (tuju.x - dari.x) * garis, y: dari.y + (tuju.y - dari.y) * garis }
  const awas = teks.trim().endsWith('!')
  return (
    <>
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {/* garis putih di bawah garis hitam: tetap terlihat di foto terang maupun gelap */}
        <line x1={dari.x} y1={dari.y} x2={ujung.x} y2={ujung.y} stroke="#FFFFFF" strokeWidth={11} strokeLinecap="round" opacity={0.85} />
        <line x1={dari.x} y1={dari.y} x2={ujung.x} y2={ujung.y} stroke="#151515" strokeWidth={5} strokeDasharray="4 10" strokeLinecap="round" />
        <circle cx={tuju.x} cy={tuju.y} r={11 * interpolate(frame, [12, 18], [0, 1], jepit)} fill={awas ? p.aksen : KUNING} stroke="#151515" strokeWidth={5} />
      </svg>
      <div style={{ position: 'absolute', left: pil.x, top: pil.y, width: lebar, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 99, background: awas ? p.aksen : '#FFFFFF', color: awas ? p.tintaAksen : '#151515', border: '5px solid #151515', fontFamily: 'Montserrat', fontWeight: 900, fontSize: 26, letterSpacing: 1, whiteSpace: 'nowrap', transform: `scale(${m})`, boxShadow: '0 6px 0 rgba(0,0,0,0.25)' }}>
        {teks.toUpperCase()}
      </div>
    </>
  )
}

/**
 * Meter berjalan lintas adegan (seperti suhu panci di video referensi): di awal tiap adegan angkanya
 * menghitung dari nilai adegan sebelumnya ke nilai baru, bar ikut, dan chip status berganti sambil memantul.
 */
const MeterBerjalan = ({ meter, rencana, p, total, terang }: { meter: NonNullable<PropsShort['naskah']['meter']>; rencana: Rencana[]; p: Palet; total: number; terang: boolean }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const ke = Math.max(0, rencana.findLastIndex((r) => frame >= r.dari))
  const r = rencana[ke]
  const tujuan = meter.nilai[ke] ?? meter.nilai.at(-1) ?? 0
  const asal = ke === 0 ? tujuan : (meter.nilai[ke - 1] ?? tujuan)
  const t = halus(interpolate(frame - r.dari - (r.reaksi ? LAMA_REAKSI : 0), [0, Math.min(45, Math.max(15, r.lama * 0.5))], [0, 1], jepit))
  const nilai = asal + (tujuan - asal) * t
  const desimal = Math.max(0, ...meter.nilai.map((v) => (String(v).split('.')[1] ?? '').length))
  // Tanpa pemisah ribuan di bawah 10.000, supaya tahun tetap tertulis 1968, bukan 1,968.
  const maks = Math.max(1, ...meter.nilai.map(Math.abs))
  const teks = nilai.toLocaleString('en-US', { minimumFractionDigits: desimal, maximumFractionDigits: desimal, useGrouping: maks >= 10000 })
  // Bar dari nilai terkecil ke terbesar di video ini (tahun 1968-1980 tetap terlihat bergerak), minimal 8% supaya tidak hilang.
  const bawah = Math.min(...meter.nilai)
  const atas = Math.max(...meter.nilai)
  const isiBar = atas === bawah ? 1 : 0.08 + 0.92 * Math.max(0, Math.min(1, (nilai - bawah) / (atas - bawah)))
  const status = meter.status[ke] ?? ''
  const pantul = ke === 0 ? 1 : spring({ frame: frame - r.dari, fps, config: { damping: 9, stiffness: 200 } })
  const habis = total - Math.round(PENUTUP_DETIK * fps)
  // Meter tidak boleh menimpa kartu reaksi yang menutup layar ("WILD."): sembunyi selama kartu tampil.
  const tutupReaksi = r.reaksi ? interpolate(frame - r.dari, [0, 3, LAMA_REAKSI - 4, LAMA_REAKSI], [1, 0, 0, 1], jepit) : 1
  const opasitas = interpolate(frame, [habis - 4, habis], [1, 0], jepit) * tutupReaksi
  const awas = status.trim().endsWith('!')
  // Di atas ilustrasi penuh layar: panel gelap tembus pandang dengan tulisan putih supaya tetap terbaca.
  const tinta = terang ? '#FFFFFF' : p.tinta
  const panel = terang ? { background: 'rgba(15,15,20,0.55)', borderRadius: 24, padding: '14px 26px 22px', margin: '-14px -26px 0' } : {}
  return (
    <div style={{ position: 'absolute', left: KIRI, right: KIRI, top: METER_ATAS, opacity: opasitas, color: tinta, ...panel }}>
      <div style={{ fontFamily: 'Montserrat', fontWeight: 900, fontSize: 26, letterSpacing: 3, opacity: 0.7 }}>{meter.label.toUpperCase()}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, height: 116 }}>
        <span style={{ fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 104, lineHeight: 1, color: awas ? p.aksen : tinta }}>{teks}</span>
        <span style={{ fontFamily: 'Montserrat', fontWeight: 900, fontSize: 36, alignSelf: 'flex-end', marginBottom: 18 }}>{meter.satuan}</span>
        <span style={{ marginLeft: 'auto', padding: '8px 22px', borderRadius: 99, background: awas ? p.aksen : tinta, color: awas ? p.tintaAksen : terang ? '#151515' : p.latar, fontFamily: 'Montserrat', fontWeight: 900, fontSize: 28, letterSpacing: 2, transform: `scale(${pantul})` }}>{status.toUpperCase()}</span>
      </div>
      <div style={{ height: 16, borderRadius: 99, background: tinta, opacity: 0.15 }} />
      <div style={{ marginTop: -16, height: 16, borderRadius: 99, background: p.aksen, width: `${isiBar * 100}%` }} />
    </div>
  )
}

/** Label bab di samping logo sepanjang video ("● POST-IT ORIGIN"), hilang saat kartu penutup. */
const Kicker = ({ teks, p, total, terang }: { teks: string; p: Palet; total: number; terang: boolean }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const habis = total - Math.round(PENUTUP_DETIK * fps)
  const opasitas = interpolate(frame, [habis - 4, habis], [0.8, 0], jepit)
  return (
    <div style={{ position: 'absolute', left: 184, top: 74, display: 'flex', alignItems: 'center', gap: 14, fontFamily: 'Montserrat', fontWeight: 900, fontSize: 30, letterSpacing: 3, color: terang ? '#FFFFFF' : p.tinta, textShadow: terang ? '0 3px 10px rgba(0,0,0,0.7)' : 'none', opacity: opasitas, whiteSpace: 'nowrap' }}>
      <span style={{ width: 16, height: 16, borderRadius: 99, background: p.aksen }} />
      {teks.toUpperCase()}
    </div>
  )
}

/** Tahun sebagai label kotak kecil di kanan atas teks. */
const Tahun = ({ teks, p, mulai }: { teks: string; p: Palet; mulai: number }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const m = spring({ frame: frame - mulai, fps, config: { damping: 10 } })
  return (
    <div style={{ position: 'absolute', right: 150, top: 100, padding: '6px 18px', background: p.tinta, color: p.latar, fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: 40, borderRadius: 8, transform: `scale(${m}) rotate(${-4 * m}deg)` }}>{teks}</div>
  )
}

/** Panel warna aksen menyapu layar sebagai tanda babak baru. */
const Sapuan = ({ p }: { p: Palet }) => {
  const frame = useCurrentFrame()
  // Panel warna lewat dari kiri ke kanan lalu hilang: masuk menutup layar (0-8), keluar ke kanan (8-16).
  if (frame > 16) return null
  const x = interpolate(frame, [0, 16], [-1300, 1300], { ...jepit, easing: (t) => t * t * (3 - 2 * t) })
  return <div style={{ position: 'absolute', top: -100, bottom: -100, left: x, width: 1180, background: p.aksen, transform: 'skewX(-8deg)' }} />
}

/** Kartu reaksi layar penuh untuk fakta paling mengejutkan, sekali per video. */
const KartuReaksi = ({ teks, p }: { teks: string; p: Palet }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  if (frame >= LAMA_REAKSI) return null
  const keluar = interpolate(frame, [LAMA_REAKSI - 5, LAMA_REAKSI], [0, 1], jepit)
  const getar = frame < 8 ? (random(`reaksi${frame}`) - 0.5) * 24 : 0
  return (
    <AbsoluteFill style={{ background: p.aksen, transform: `translateY(${-1920 * halus(keluar)}px)`, justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', width: 960, transform: `translateX(${getar}px) rotate(-4deg)` }}>
        {[...teks].map((c, i) => {
          const m = spring({ frame: frame - i * 0.8, fps, config: { damping: 9, stiffness: 240 } })
          return (
            <span key={i} style={{ display: 'inline-block', whiteSpace: 'pre', fontFamily: 'Anton', fontSize: teks.length > 9 ? 170 : 220, color: p.tintaAksen, transform: `translateY(${(1 - m) * 160}px) scale(${0.6 + 0.4 * m})` }}>
              {c}
            </span>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}

/** Tokoh kita sebagai narator kecil di pojok kiri bawah. Ekspresinya ikut pose adegan. */
const Narator = ({ naskah, rencana, kata, p }: { naskah: PropsShort['naskah']; rencana: Rencana[]; kata: Kata[]; p: Palet }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const gaya = buatGaya(naskah.judul, naskah.adegan)
  const ke = Math.max(0, rencana.findLastIndex((r) => frame >= r.dari))
  const r = rencana[ke]
  const sebelum = rencana[Math.max(0, ke - 1)]
  const m = spring({ frame: frame - SUDAH_TAMPIL, fps, config: { damping: 11 } })
  const lonjak = Math.exp(-Math.max(0, frame - r.dari) / 5) * (ke > 0 ? 14 : 0)
  return (
    <div style={{ position: 'absolute', left: 48, top: AVATAR_ATAS - lonjak, width: 230, height: 230, borderRadius: 999, background: p.aksen, border: `7px solid ${p.nama === 'hitam' ? '#F2F2F2' : '#151515'}`, overflow: 'hidden', transform: `scale(${m})` }}>
      <svg viewBox="340 560 400 400" width={216} height={216} style={{ position: 'absolute', left: 0, top: 4 }}>
        <Tokoh pose={r.a.pose} poseSebelum={sebelum.a.pose} gantiPada={r.dari + 1} x={540} y={1380} bicara={bukaMulut(kata, frame / fps)} masuk="diam" cermin={false} warna={gaya} kunci={naskah.judul} />
      </svg>
    </div>
  )
}

/**
 * Subtitle di pita bawah, di samping avatar: 3 kata sekaligus, KAPITAL tebal dengan garis tepi gelap (terbaca di latar warna apa pun),
 * kata yang sedang diucapkan kuning. Potongan baru memantul masuk.
 */
const PER_POTONG = 3
const Subtitle = ({ kata }: { kata: Kata[] }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  const aktif = kata.findIndex((k) => t >= k.mulai && t < k.selesai + 0.05)
  const terakhir = aktif >= 0 ? aktif : kata.findLastIndex((k) => k.mulai <= t)
  if (terakhir < 0) return null
  const awal = Math.floor(terakhir / PER_POTONG) * PER_POTONG
  const masuk = spring({ frame: frame - Math.round(kata[awal].mulai * fps), fps, config: { damping: 12, stiffness: 220 } })
  return (
    <div style={{ position: 'absolute', left: 300, right: 40, top: AVATAR_ATAS, height: TINGGI_PITA, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', alignContent: 'center', gap: '0 22px', transform: `scale(${0.8 + 0.2 * masuk})` }}>
      {kata.slice(awal, awal + PER_POTONG).map((k, i) => {
        const sedang = awal + i === aktif
        return (
          <span key={i} style={{ fontFamily: 'Montserrat', fontWeight: 900, fontSize: 72, lineHeight: 1.15, textTransform: 'uppercase', color: sedang ? KUNING : '#FFFFFF', WebkitTextStroke: '14px #151515', paintOrder: 'stroke fill', textShadow: '0 7px 0 rgba(0,0,0,0.35)', opacity: awal + i > terakhir ? 0.55 : 1, transform: sedang ? 'translateY(-5px)' : undefined, display: 'inline-block' }}>
            {k.kata.replace(/[.,!?;:]+$/, '')}
          </span>
        )
      })}
    </div>
  )
}

/** Efek suara adegan: tiap baris muncul, kejadian di alat peraga, sapuan, dan kartu reaksi. */
const SuaraLayar = ({ r, terakhir }: { r: Rencana; terakhir: boolean }) => {
  const efek: EfekPeraga[] = [
    // Satu sapuan lembut saat judul baru masuk (dulu satu pop per baris = 3 pop beruntun tiap adegan).
    ...(r.n > 0 ? [{ frame: r.mulaiBaris[0], sfx: 'swipe', volume: 0.16 }] : []),
    // Efek peraga hanya selama peraga masih tampil (sebelum digantikan foto).
    ...(r.lukisan ? [] : jadwalPeraga(r.a.peraga ?? 'ikon', r.a.peraga_isi ?? '').map((e) => ({ ...e, frame: e.frame + r.mulaiPeraga })).filter((e) => r.tukar === null || e.frame < r.tukar)),
    ...(r.tukar !== null ? [{ frame: r.tukar, sfx: 'swipe', volume: 0.18 }] : []),
    ...(r.sapu ? [{ frame: 0, sfx: 'whoosh', volume: 0.4 }] : []),
    // Hook: satu hentakan di frame 0 (efek baris dan peraga adegan ini terjadi sebelum video mulai).
    ...(r.n === 0 ? [{ frame: 0, sfx: 'pop', volume: 0.3 }] : []),
    ...(r.reaksi ? [{ frame: 0, sfx: 'boom', volume: 0.3 }, { frame: LAMA_REAKSI - 5, sfx: 'whoosh', volume: 0.25 }] : []),
    ...(terakhir ? [{ frame: 2, sfx: 'kilau', volume: 0.35 }] : []),
    ...(r.penanda && r.tukar !== null ? [{ frame: r.tukar + MULAI_PENANDA, sfx: 'tik', volume: 0.22 }] : []),
  ].filter((e) => e.frame >= 0 && e.frame < r.lama)
  return (
    <>
      {efek.map((e, i) => (
        <Sequence key={i} from={e.frame} layout="none">
          <Audio src={staticFile(`sfx/${e.sfx}.wav`)} volume={volumeEfek(e.sfx)} />
        </Sequence>
      ))}
    </>
  )
}
