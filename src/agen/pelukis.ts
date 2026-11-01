import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { z } from 'zod'
import { catat, type Video } from '../db.ts'
import { tanyaClaude } from '../claude.ts'
import type { Lukisan, NaskahCerita } from '../../remotion/cerita/tipe.ts'
import type { Naskah } from '../../remotion/tipe.ts'
import { posisiTeks } from '../../remotion/cerita/teks-svg.ts'

// Agen Pelukis (Laras): menggambar adegan SVG baru untuk setiap shot (format cerita) atau adegan (format explainer), sesuai topik dan arahan
// visual dari naskah. Tidak ada pustaka gambar jadi: setiap video mendapat latar dan benda yang digambar
// khusus untuknya. Lapisan diberi tanda animasi (data-masuk, data-kata, data-gerak) yang dijalankan
// remotion/cerita/Lukisan.tsx. Shot yang gagal digambar memakai set bawaan sebagai cadangan.

const PER_PANGGILAN = Number(process.env.PELUKIS_PER_PANGGILAN || 3)
const MAKS_HURUF = 30_000

// Bagian khusus format: zona yang tertutup teks, tokoh, dan keragaman latar.
const ZONA_CERITA = `ZONA AMAN: y 0-600 dipakai teks HUD/kartu fakta dan y 1440-1620 dipakai subtitle, jadi di zona itu hanya latar (langit, dinding, lantai), tanpa benda penting atau label. Benda utama di y 640-1420, besar dan jelas di tengah.
TOKOH: kalau shot punya tokoh, isi "lantai" dengan y garis lantai (1450-1650) dan kosongkan kotak tokoh kartun channel: x 330-750, y (lantai - 560) sampai lantai. Di kotak itu hanya latar dan lantai, JANGAN ada benda utama, label, panah, atau angka, karena tokoh berdiri di depannya dan akan menutupinya. Benda utama di kiri/kanan kotak itu atau di atasnya (y 640 sampai lantai - 600). Shot tanpa tokoh: benda utama memenuhi tengah.
LATAR: latar dan palet HARUS berbeda di tiap shot dan tiap topik; jangan selalu ruangan dengan dinding + lantai yang sama.`

const zonaExplainer = (atas: number) => `FORMAT EXPLAINER (video "bedah" atau simulasi): satu objek utama dari topik berlanjut antar shot seperti simulasi hidup. Shot berikutnya memperbesar bagian dalamnya, memotongnya (cutaway) sampai mekanismenya terlihat, membandingkan ukurannya, atau menunjukkan perubahan keadaannya (panas, penuh, rusak, bergerak). Contoh: rice cooker utuh -> dibelah, terlihat panci, air, dan magnet di bawahnya -> zoom ke magnet yang lepas.
GAMBAR PENUH SATU LAYAR: latar (langit, dinding, laut, tanah, lantai) harus sampai ke keempat tepi kanvas, tanpa pita atau bingkai warna polos di atas dan bawah. Tapi y 0-${atas} nanti ditimpa judul putih di atas gradasi gelap, dan y 1420-1920 ditimpa narator dan subtitle: di dua bagian itu hanya latar dan suasana (langit, dinding, lantai, air), tanpa benda penting atau label. Objek utama besar di y ${atas + 40}-1380, lebar 700-860, di tengah. Lebar objek utama tetap di dalam batas TEPI di bawah.
TANPA TOKOH manusia (narator channel sudah tampil sendiri). Isi "lantai" dengan 1560.
LATAR: satu tempat khas topik ini (dapur, dasar laut, permukaan planet, dalam mesin, lab), konsisten selama video kecuali cerita pindah tempat. Jangan memakai ruangan polos krem generik; tiap video harus terasa berbeda dari video lain.`

const GAYA = (zona: string) => `Kamu Pelukis channel YouTube Shorts "Brain Bites Facts". Gambar setiap shot sebagai SVG ilustrasi vektor datar (flat vector explainer) yang menjelaskan isi narasi secara visual, seperti simulasi atau diagram hidup.

KANVAS: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920">. Isi seluruh kanvas (latar penuh, tidak transparan).
${zona}
TEPI: semua label, kapsul, kartu, angka, dan benda penting utuh di dalam x 110-970 (kamera sedikit memperbesar gambar dan memotong tepi). Ukur lebar kapsul label dari panjang teksnya (kira-kira 0,7 x ukuran font per huruf + 40), jangan sampai melewati batas itu; pecah jadi 2 baris kalau terlalu panjang.
BENTUK TERTUTUP (QC VID globe: daratan hijau keluar dari bola bumi): isi apa pun yang berada DI DALAM sebuah bentuk (daratan dan awan di bola bumi atau planet, air di gelas atau akuarium, isi layar, pemandangan di jendela, bagian dalam potongan melintang, cairan di tabung) wajib dipotong dengan clipPath bentuk itu, lalu garis luarnya digambar di atas. Pola: <defs><clipPath id="bola"><circle cx="540" cy="900" r="300"/></clipPath></defs><g clip-path="url(#bola)"><circle .../>(laut) <path .../>(daratan)</g><circle ... fill="none" stroke="#2A2320" stroke-width="6"/>. Daratan, bayangan malam, dan awan tidak boleh berupa persegi atau poligon yang menonjol keluar dari bola. Bola bumi tampak sebagai bola: laut biru di seluruh lingkaran, benua dengan bentuk yang bisa dikenali di posisi yang benar, sisi malam berupa lengkungan gelap transparan di dalam lingkaran.
PERIKSA SEBELUM MENGIRIM: bayangkan hasil gambarnya dan cek satu per satu: (1) tidak ada bentuk yang keluar dari wadahnya atau terpotong tanpa sengaja, (2) benda yang dikenal orang (bumi, peta negara, organ tubuh, hewan, kendaraan, bendera) bentuk, warna, dan letaknya benar, (3) angka dan label sesuai narasi, (4) tidak ada label atau benda yang saling menimpa. Perbaiki SVG-nya kalau ada yang salah.
TIDAK BERTUMPUK: label tidak menimpa benda lain atau label lain, dan dua lapisan yang muncul bergantian di tempat yang sama harus memakai data-hilang supaya yang lama hilang dulu.

GAYA GAMBAR:
- Datar dan bersih, garis luar tinta #2A2320 tebal 5-7 pada benda utama, bayangan lembut (elips gelap opacity 0.2), sorotan putih tipis. Gradien linear/radial boleh untuk langit, air, cahaya.
- LATAR TERANG DAN BERWARNA: hindari latar hitam atau hampir hitam; pakai hanya untuk malam, gua, atau luar angkasa, dan itu pun biru tua/ungu tua yang berwarna, bukan hitam. Latar pertama SVG selalu <rect width="1080" height="1920"> dengan warna solid atau gradien yang menutup seluruh kanvas. Setiap shot memakai palet berbeda dari shot sebelumnya (mis. krem hangat -> toska -> kuning mentega -> ungu muda), seperti video explainer profesional yang cerah. Pakai kutip ganda untuk semua atribut.
- Warna kaya dan sesuai suasana: biru tua malam untuk angkasa, krem hangat untuk dapur, hijau mint untuk rumah sakit, dll. Pakai tempat nyata dari cerita (dek kapal, permukaan Mars, potongan melintang tanah, dalam pembuluh darah, meja laboratorium, peta kota, dalam mesin) atau latar diagram polos bertekstur.
- Gambarkan BENDA dari topik dengan detail yang bisa dikenali (bentuk khas, bagian-bagian), bukan emoji. Komposisi seperti video explainer: perbandingan ukuran, timbangan, akuarium, potongan melintang dengan bagian dalam terlihat, grafik batang, peta dengan rute, garis waktu, sebelum/sesudah.
- Maksimal 3 label: kapsul putih (rect rx besar, garis tinta) berisi teks KAPITAL bahasa Inggris, font-family="Montserrat" font-weight="900" ukuran 30-44, dengan garis penunjuk tipis ke bendanya. Angka dan nama di label harus dari narasi.
- Teks hanya untuk label; jangan menulis ulang narasi.

ANIMASI (wajib, supaya tidak kaku): bungkus benda dalam <g> dan beri atribut:
- data-masuk: pop | jatuh | naik | geser-kiri | geser-kanan | tumbuh | isi | gambar | pudar  (cara muncul; isi = tumbuh pelan dari bawah untuk cairan/batang grafik; gambar = garis tergambar untuk rute/panah/grafik garis)
- data-kata: nomor kata di narasi shot (lihat daftar kata bernomor) saat benda muncul, supaya muncul tepat ketika diucapkan. Tanpa data-kata = muncul bergiliran di awal shot.
- data-hilang: nomor kata saat benda menghilang (untuk perubahan keadaan, mis. label ON diganti OFF).
- data-gerak: melayang | putar | putar-lambat | goyang | denyut | getar | ayun | kedip | arus | naik-turun  (gerak terus-menerus: awan arus, roda/gir/kipas putar, alarm kedip, mesin getar, benda ringan melayang). putar hanya untuk benda bundar simetris (roda, gir, kipas, galaksi spiral); cincin miring atau benda lonjong jangan diputar, pakai goyang atau melayang
- data-pusat="x,y": titik putar untuk putar/goyang/ayun (koordinat kanvas), mis. poros jarum atau engsel.
Setiap shot minimal 4 lapisan beranimasi dan minimal 2 yang muncul tepat pada kata penting. Latar diam (tanpa atribut). Shot 0 adalah frame pertama video: benda utamanya harus sudah terlihat sejak awal (tanpa data-masuk), hanya detail tambahan yang muncul belakangan.

ATURAN TEKNIS: tanpa <script>, <style>, <image>, <foreignObject>, <use> ke file luar, atau atribut on*. Semua id unik di dalam satu SVG. Ukuran tiap SVG maksimal 25.000 huruf; utamakan path dan bentuk sederhana daripada ribuan titik.
KAMERA: isi kamera.x/y dengan titik fokus benda utama dan kamera.zoom 1.02-1.08 (kamera mendorong pelan ke titik itu).`

const Hasil = z.strictObject({
  adegan: z.array(
    z.strictObject({
      shot: z.number().int().describe('Nomor shot (mulai 0) sesuai daftar'),
      svg: z.string().describe('Satu dokumen <svg> lengkap 1080x1920'),
      lantai: z.number().int().describe('y garis lantai untuk kaki tokoh (1450-1650); isi 1560 kalau shot tanpa tokoh'),
      kamera: z.strictObject({ x: z.number().int(), y: z.number().int(), zoom: z.number() }),
    }),
  ),
})

/** Bersihkan SVG dari Pelukis: hanya gambar, tanpa skrip atau tautan luar, dan id diberi awalan per shot. */
export function bersihkanSvg(mentah: string, awalan: string): string | null {
  const m = mentah.match(/<svg[\s\S]*<\/svg>/i)
  if (!m) return null
  let s = m[0]
  if (s.length > MAKS_HURUF * 1.4) return null
  if (/<\s*(script|foreignObject|iframe|object|embed|image|audio|video)\b/i.test(s) || /javascript:|data:text\/html/i.test(s)) return null
  s = s.replace(/<style[\s\S]*?<\/style>/gi, '')
  s = s.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, '')
  // Hanya rujukan internal (#id) yang boleh.
  s = s.replace(/\s(xlink:)?href\s*=\s*("[^"#][^"]*"|'[^'#][^']*')/gi, '')
  s = s.replace(/url\(\s*(?!['"]?#)[^)]*\)/gi, 'none')
  // Id diberi awalan supaya gradien antar shot tidak saling menimpa.
  // Pelukis sering memakai kutip tunggal (id='langit'). Dulu hanya kutip ganda yang diberi awalan, jadi url(#...)
  // menunjuk id yang tidak ada: gradien langit/dinding hilang dan latar hitam kantor terlihat (VID-38).
  s = s.replace(/\sid\s*=\s*(["'])([^"']+)\1/g, (_, q: string, id: string) => ` id=${q}${awalan}-${id}${q}`)
  s = s.replace(/url\(\s*['"]?#([^)'"]+)['"]?\s*\)/g, `url(#${awalan}-$1)`)
  s = s.replace(/(\s(?:xlink:)?href\s*=\s*)(["'])#([^"']+)\2/g, (_, a: string, q: string, id: string) => `${a}${q}#${awalan}-${id}${q}`)
  // Ukuran kanvas dipaksa 1080x1920 apa pun viewBox Pelukis.
  s = s.replace(/<svg\b([^>]*)>/i, (_, atr: string) => {
    const viewBox = atr.match(/viewBox\s*=\s*"([^"]+)"/i)?.[1] ?? '0 0 1080 1920'
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" x="0" y="0" width="1080" height="1920" preserveAspectRatio="xMidYMid slice" overflow="hidden">`
  })
  return s
}

type ShotCerita = NaskahCerita['shot'][number]

/** Kotak penghitung angka di layar, mengikuti Penghitung di remotion/cerita/Cerita.tsx. */
function zonaAngka(i: number, s: ShotCerita) {
  if (!s.angka) return null
  const atas = i === 0 || s.fakta ? 560 : 330
  const teks = s.angka.ke.toLocaleString('en-US', { minimumFractionDigits: s.angka.desimal, maximumFractionDigits: s.angka.desimal })
  const lebar = Math.min(980, 120 + teks.length * 70 + s.angka.satuan.length * 30) + 60
  return { atas, bawah: atas + 300, kiri: Math.round(540 - lebar / 2), kanan: Math.round(540 + lebar / 2) }
}

/** Label Pelukis yang jatuh di bawah lapisan teks video (subtitle, HUD/kartu fakta, penghitung). Kosong = aman. */
function masalahTata(l: Lukisan, s: ShotCerita, i: number): string[] {
  const angka = zonaAngka(i, s)
  const adaTeksAtas = i === 0 || !!s.hud || !!s.fakta
  const m = new Set<string>()
  for (const t of posisiTeks(l.svg)) {
    const y = Math.round(t.y)
    if (y > 1440) m.add(`label "${t.teks}" di y ${y} tertutup subtitle (y 1440-1620)`)
    else if (adaTeksAtas && y < 630) m.add(`label "${t.teks}" di y ${y} tertutup HUD/kartu fakta (y 0-600)`)
    else if (angka && y > angka.atas && y - 40 < angka.bawah && t.x > angka.kiri && t.x < angka.kanan) m.add(`label "${t.teks}" di y ${y} tertutup penghitung angka`)
  }
  return m.size ? [...m, 'pindahkan label itu ke y 640-1420 dan di luar kotak penghitung'] : []
}

const daftarKata = (narasi: string) =>
  narasi
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => `${i}:${w}`)
    .join(' ')

export function buatLukisan(v: Video, naskah: NaskahCerita): Promise<(Lukisan | null)[]> {
  // Catatan dari QC visual ("QC visual shot N: ..."): shot itu digambar ulang dengan catatan ini.
  // Arahan yang berubah mengubah kunci simpanan, jadi hanya shot itu yang dimintakan ke Claude.
  const catatanQC = new Map<number, string>()
  for (const m of (v.catatan ?? '').matchAll(/QC visual shot (\d+): ([^\n]+)/g)) catatanQC.set(Number(m[1]) - 1, m[2])
  const tugas = naskah.shot.map((s, i) => {
    const tokoh = s.tokoh.length ? `ada ${s.tokoh.length} tokoh (${s.tokoh.map((t) => `${t.id === 'kamu' ? 'you' : t.id} di ${t.posisi}`).join(', ')}), sisakan ruang` : 'tanpa tokoh'
    const z = zonaAngka(i, s)
    const angka = z && s.angka ? `, penghitung angka "${s.angka.label}" menutupi x ${z.kiri}-${z.kanan}, y ${z.atas}-${z.bawah}: kosongkan kotak itu dari benda dan label, dan jangan menulis angka ${s.angka.ke} lagi di label karena penghitung sudah menampilkannya` : ''
    const perbaiki = catatanQC.has(i) ? `\nPERBAIKI (QC melihat video sebelumnya): ${catatanQC.get(i)}. Susun ulang tata letaknya supaya tidak ada yang saling menimpa.` : ''
    return `SHOT ${i} (${s.peran}, ${tokoh}${angka})\nKata bernomor: ${daftarKata(s.narasi)}\nArahan visual: ${s.visual || `gambarkan isi narasi ini di tempat ${s.set}${s.set === 'alam' || s.set === 'angkasa' ? ` (${s.varian})` : ''}, waktu ${s.waktu}, cuaca ${s.cuaca}`}${perbaiki}`
  })
  const konteks = `Video: ${naskah.judul}\nEra: ${naskah.era}. Tema: ${naskah.tema}.\n\nSeluruh cerita (untuk konteks):\n${naskah.shot.map((s, i) => `${i}. [${s.peran}] ${s.narasi}`).join('\n')}`
  return lukis(v, GAYA(ZONA_CERITA), konteks, tugas, 'masing-masing dengan latar berbeda', (i, l) => masalahTata(l, naskah.shot[i], i))
}

/** Format Bedah Topik: satu ilustrasi per adegan, objek utama berlanjut antar adegan. */
export function buatLukisanBedah(v: Video, naskah: Naskah): Promise<(Lukisan | null)[]> {
  const tugas = naskah.adegan.map((a, i) => `SHOT ${i}\nKata bernomor: ${daftarKata(a.narasi)}\nArahan visual: ${a.ilustrasi?.trim() || `gambarkan isi narasi ini sebagai simulasi atau diagram hidup`}${a.penanda?.length ? `\nLabel yang boleh dipakai: ${a.penanda.join(', ')}` : ''}`)
  const konteks = `Video: ${naskah.judul}\n\nSeluruh narasi (untuk konteks):\n${naskah.adegan.map((a, i) => `${i}. ${a.narasi}`).join('\n')}`
  return lukis(v, GAYA(zonaExplainer(naskah.meter ? 820 : 700)), konteks, tugas, 'dengan objek utama dan latar yang berlanjut')
}

/**
 * Gambar yang sudah jadi disimpan per video, dengan kunci isi tugasnya (gaya, konteks, dan arahan shot).
 * Kalau tahap ini diulang tanpa naskah berubah (suara dibuat ulang, tombol Coba lagi, sebagian shot gagal),
 * hanya shot yang belum punya gambar yang dimintakan ke Claude. Konteks cerita sengaja tidak masuk kunci: kalau naskah
 * ditulis ulang di satu shot saja, shot lain yang kata dan arahannya sama tetap memakai gambar lamanya.
 */
const fileSimpanan = (id: number) => `data/lukisan/${id}.json`
function bacaSimpanan(id: number): Record<string, Lukisan> {
  try {
    return JSON.parse(readFileSync(fileSimpanan(id), 'utf8'))
  } catch {
    return {}
  }
}

async function lukis(v: Video, sistem: string, konteks: string, tugas: string[], catatan: string, periksa?: (i: number, l: Lukisan) => string[]): Promise<(Lukisan | null)[]> {
  const simpanan = bacaSimpanan(v.id)
  const kunci = tugas.map((t) => createHash('sha1').update(`${sistem}\n${catatan}\n${t}`).digest('hex').slice(0, 16))
  const hasil: (Lukisan | null)[] = kunci.map((k) => simpanan[k] ?? null)
  const sisa = tugas.map((_, i) => i).filter((i) => !hasil[i])
  if (sisa.length < tugas.length) catat(v.id, 'Laras', `memakai ${tugas.length - sisa.length} gambar yang sudah jadi, menggambar ${sisa.length} shot`)
  const effort = (process.env.EFFORT_PELUKIS || 'high') as 'medium' | 'high'
  const tulis = () => {
    mkdirSync('data/lukisan', { recursive: true })
    writeFileSync(fileSimpanan(v.id), JSON.stringify(simpanan))
  }

  const gambar = async (daftar: number[], tambahan: Record<number, string> = {}) => {
    for (let awal = 0; awal < daftar.length; awal += PER_PANGGILAN) {
      const nomor = daftar.slice(awal, awal + PER_PANGGILAN)
      const isi = nomor.map((i) => tugas[i] + (tambahan[i] ? `\nPERBAIKI dari gambar sebelumnya: ${tambahan[i]}` : ''))
      const pesan = `${konteks}\n\nGambar shot berikut, satu SVG per shot, ${catatan}:\n\n${isi.join('\n\n')}`
      try {
        const r = await tanyaClaude({ sistem, pesan, skema: Hasil, effort })
        for (const a of r.adegan) {
          if (!nomor.includes(a.shot)) continue
          const svg = bersihkanSvg(a.svg, `v${v.id}s${a.shot}`)
          if (!svg) {
            catat(v.id, 'Laras', `gambar shot ${a.shot + 1} ditolak (tidak aman atau terlalu besar), pakai set bawaan`)
            continue
          }
          hasil[a.shot] = { svg, lantai: a.lantai, kamera: { x: a.kamera.x, y: a.kamera.y, zoom: a.kamera.zoom } }
          simpanan[kunci[a.shot]] = hasil[a.shot]!
        }
        // Disimpan tiap kelompok, supaya kalau kuota habis di tengah jalan gambar yang sudah jadi tidak hilang.
        tulis()
      } catch (e) {
        catat(v.id, 'Laras', `gagal menggambar shot ${nomor[0] + 1}-${nomor.at(-1)! + 1}: ${e instanceof Error ? e.message.slice(0, 200) : e}`)
      }
    }
  }

  await gambar(sisa)

  // Pemeriksaan mesin: label di zona subtitle, HUD, atau penghitung digambar ulang sekali (QC VID-44).
  // Kalau hasil ulang malah lebih buruk atau gagal, gambar pertama tetap dipakai.
  if (periksa) {
    const tambahan: Record<number, string> = {}
    for (const i of sisa) {
      const m = hasil[i] ? periksa(i, hasil[i]!) : []
      if (m.length) tambahan[i] = m.join('; ')
    }
    const ulangi = Object.keys(tambahan).map(Number)
    if (ulangi.length) {
      catat(v.id, 'Laras', `gambar ulang shot ${ulangi.map((i) => i + 1).join(', ')}: ${Object.values(tambahan).join(' | ')}`.slice(0, 600))
      const lama = ulangi.map((i) => hasil[i])
      await gambar(ulangi, tambahan)
      ulangi.forEach((i, n) => {
        const dulu = lama[n]
        if (dulu && hasil[i] && periksa(i, hasil[i]!).length > periksa(i, dulu).length) {
          hasil[i] = dulu
          simpanan[kunci[i]] = dulu
        }
      })
      tulis()
    }
  }
  return hasil
}
