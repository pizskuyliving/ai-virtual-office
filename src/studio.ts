import { db, catat, ideHariIni, MAKS_IDE_PER_HARI, type Video } from './db.ts'
import { bacaGaya, tambahGaya } from './gaya.ts'
import { adalahFormat, narasiDari } from './format.ts'

// Alat kerja para manajer (sesi Claude Code di folder kantor/).
// Sengaja TIDAK ada perintah setujui, hapus, atau upload: itu hak Bos lewat dashboard.
//   npm run studio -- status
//   npm run studio -- daftar [tahap]
//   npm run studio -- lihat <id>
//   npm run studio -- tambah "<topik>" ["<seri>"] [cerita|tipografi|bedah]
//   npm run studio -- topik-lama
//   npm run studio -- terlaris [jumlah]
//   npm run studio -- gaya
//   npm run studio -- usul-gaya "<aturan>"

const [perintah, ...arg] = process.argv.slice(2)

const ringkas = (v: Video) => {
  const judul = v.paket ? JSON.parse(v.paket).judul : v.naskah ? JSON.parse(v.naskah).judul : v.topik
  return `#${v.id} [${v.tahap}${v.status === 'gagal' ? ', GAGAL' : ''}] ${judul}${v.views ? ` · ${v.views} views` : ''}`
}

switch (perintah) {
  case 'status': {
    const per = db.prepare('SELECT tahap, status, COUNT(*) AS n FROM video GROUP BY tahap, status').all() as { tahap: string; status: string; n: number }[]
    const agen = db.prepare('SELECT nama, peran, keadaan, video_id FROM agen ORDER BY nama').all() as { nama: string; peran: string; keadaan: string; video_id: number | null }[]
    console.log('Video per tahap:')
    for (const r of per) console.log(`  ${r.tahap}${r.status === 'gagal' ? ' (gagal)' : ''}: ${r.n}`)
    console.log('Agen pipeline:')
    for (const a of agen) console.log(`  ${a.nama} (${a.peran}): ${a.keadaan}${a.video_id ? ` #${a.video_id}` : ''}`)
    console.log(`Ide hari ini: ${ideHariIni()}/${MAKS_IDE_PER_HARI}`)
    break
  }
  case 'daftar': {
    const rows = (arg[0]
      ? db.prepare('SELECT * FROM video WHERE tahap = ? ORDER BY id DESC LIMIT 30').all(arg[0])
      : db.prepare('SELECT * FROM video ORDER BY id DESC LIMIT 30').all()) as Video[]
    console.log(rows.map(ringkas).join('\n') || 'Kosong.')
    break
  }
  case 'lihat': {
    const v = db.prepare('SELECT * FROM video WHERE id = ?').get(Number(arg[0])) as Video | undefined
    if (!v) throw new Error(`Video #${arg[0]} tidak ada`)
    console.log(ringkas(v))
    console.log(`Topik: ${v.topik}\nSeri: ${v.seri ?? '-'}\nCatatan: ${v.catatan ?? '-'}`)
    if (v.naskah) console.log(`\nNaskah:\n${narasiDari(JSON.parse(v.naskah)).map((n, i) => `${i + 1}. ${n}`).join('\n')}`)
    if (v.paket) console.log(`\nPaket: ${v.paket}`)
    const log = db.prepare('SELECT waktu, agen, pesan FROM log WHERE video_id = ? ORDER BY id').all(v.id) as { waktu: string; agen: string; pesan: string }[]
    console.log(`\nRiwayat:\n${log.map((l) => `  ${l.waktu} ${l.agen}: ${l.pesan}`).join('\n')}`)
    break
  }
  case 'tambah': {
    const [topik, seri, fmt] = arg
    if (!topik) throw new Error('Pakai: tambah "<topik>" ["<seri>"] [cerita|tipografi|bedah]')
    // Jadwal riset per format mengirim formatnya lewat argumen atau FORMAT_VIDEO; kosong = format bawaan dashboard.
    const format = [fmt, process.env.FORMAT_VIDEO].find(adalahFormat) ?? null
    // Jatah harian menjaga kuota Claude dan ElevenLabs tidak habis oleh manajer yang terlalu rajin.
    if (ideHariIni() >= MAKS_IDE_PER_HARI) throw new Error(`Jatah ide hari ini sudah ${MAKS_IDE_PER_HARI}. Jatah baru mulai 00:00 WIB, simpan sisanya untuk besok.`)
    const r = db.prepare('INSERT INTO video (topik, seri, format) VALUES (?, ?, ?)').run(topik, seri || null, format)
    catat(Number(r.lastInsertRowid), 'manajer', `ide baru${format ? ` (${format})` : ''}: ${topik}`)
    console.log(`Video #${r.lastInsertRowid} masuk antrean riset.`)
    break
  }
  case 'topik-lama': {
    const rows = db.prepare('SELECT id, topik FROM video ORDER BY id DESC LIMIT 200').all() as { id: number; topik: string }[]
    console.log(rows.map((r) => `#${r.id} ${r.topik}`).join('\n') || 'Belum ada.')
    break
  }
  case 'terlaris': {
    const rows = db.prepare('SELECT * FROM video WHERE youtube_id IS NOT NULL ORDER BY views DESC LIMIT ?').all(Number(arg[0] ?? 10)) as Video[]
    console.log(rows.map(ringkas).join('\n') || 'Belum ada video tayang.')
    break
  }
  case 'data': {
    const { pelajaranData } = await import('./agen/retensi.ts')
    console.log(pelajaranData() || 'Data penonton belum cukup (butuh minimal 3 video tayang dengan analitik).')
    break
  }
  case 'gaya':
    console.log(bacaGaya() || 'Belum ada aturan gaya.')
    break
  case 'usul-gaya':
    // Usulan manajer ditandai, supaya Bos bisa membedakannya dari aturan yang ia tulis sendiri.
    tambahGaya(`[usulan manajer] ${arg.join(' ')}`, 'usulan')
    console.log('Usulan aturan gaya disimpan.')
    break
  default:
    console.log('Perintah: status | daftar [tahap] | lihat <id> | tambah "<topik>" ["<seri>"] | topik-lama | terlaris [n] | data | gaya | usul-gaya "<aturan>"')
}

