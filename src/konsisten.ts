import type { Naskah } from '../remotion/tipe.ts'

// Pemeriksaan konsistensi tulisan di layar dengan narasi, tanpa AI. Contoh kasus nyata: label tahun 1908
// sementara teks layar adegan yang sama menulis 1903. Penonton melihat keduanya bersamaan, jadi harus cocok.

const KATA_ANGKA: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
  eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18',
  nineteen: '19', twenty: '20', thirty: '30', forty: '40', fifty: '50', sixty: '60', seventy: '70', eighty: '80', ninety: '90',
  hundred: '100', thousand: '1000', million: '1000000', billion: '1000000000',
  satu: '1', dua: '2', tiga: '3', empat: '4', lima: '5', enam: '6', tujuh: '7', delapan: '8', sembilan: '9', sepuluh: '10',
}

/** Semua angka dalam teks, dinormalkan: "6,000" -> "6000", "20-year" -> "20", "five" -> "5". */
export function angkaDi(teks: string): string[] {
  const angka = (teks.match(/\d[\d,.]*\d|\d/g) ?? []).map((a) => a.replace(/[,.](?=\d{3}\b)/g, '').replace(/[,.]$/, ''))
  const kata = (teks.toLowerCase().match(/[a-z]+/g) ?? []).flatMap((k) => (KATA_ANGKA[k] ? [KATA_ANGKA[k]] : []))
  return [...angka, ...kata]
}

const tahunDi = (teks: string): string[] => teks.match(/\b(1[0-9]{3}|20[0-9]{2})\b/g) ?? []

/**
 * Perbaikan pasti (tanpa bertanya ke AI): label tahun harus sama dengan tahun yang tertulis di layar adegan
 * itu, atau minimal disebut di narasinya. Kalau tidak bisa dipastikan, label dihapus.
 */
export function rapikanTahun(n: Naskah): string[] {
  const ubah: string[] = []
  n.adegan.forEach((a, i) => {
    const diLayar = tahunDi((a.layar ?? []).join(' '))
    const diNarasi = tahunDi(a.narasi)
    const lama = (a.tahun ?? '').trim()
    let baru = lama
    if (diLayar.length) baru = diLayar.includes(lama) ? lama : (diLayar[0] ?? '')
    else if (lama && !diNarasi.includes(lama)) baru = diNarasi[0] ?? ''
    if (baru !== lama) {
      a.tahun = baru
      ubah.push(`adegan ${i + 1}: label tahun ${lama || '(kosong)'} -> ${baru || '(dihapus)'}`)
    }
  })
  return ubah
}

/**
 * Angka di tulisan layar dan peraga harus berasal dari narasi adegan itu atau dari riset.
 * Mengembalikan daftar masalah (kosong = aman), untuk dikirim balik ke penulis naskah.
 */
export function cekAngkaLayar(n: Naskah, riset: string): string[] {
  const dariRiset = new Set(angkaDi(riset))
  const masalah: string[] = []
  n.adegan.forEach((a, i) => {
    const sah = new Set([...angkaDi(a.narasi), ...dariRiset])
    const tampil = [
      ...(a.layar ?? []).map((t) => ({ di: 'layar', t })),
      { di: 'peraga_isi', t: a.peraga_isi ?? '' },
      ...(a.penanda ?? []).map((t) => ({ di: 'penanda', t })),
      ...(n.meter ? [{ di: 'meter.nilai', t: String(n.meter.nilai[i] ?? '') }] : []),
    ]
    for (const { di, t } of tampil) {
      for (const x of angkaDi(t)) {
        if (!sah.has(x)) masalah.push(`adegan ${i + 1}: angka "${x}" di ${di} ("${t}") tidak ada di narasi adegan itu maupun di riset`)
      }
    }
  })
  const m = n.meter
  if (m) {
    if (m.nilai.length !== n.adegan.length || m.status.length !== n.adegan.length) masalah.push(`meter: nilai dan status harus tepat ${n.adegan.length} (satu per adegan)`)
    for (const x of angkaDi(`${m.label} ${m.satuan} ${m.status.join(' ')}`)) {
      if (!dariRiset.has(x)) masalah.push(`meter: angka "${x}" di label/satuan/status tidak ada di riset`)
    }
  }
  return masalah
}
