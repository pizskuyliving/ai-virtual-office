#!/usr/bin/env node
// Satpam kantor: hook PreToolUse Claude Code. Dijalankan SEBELUM setiap alat dipakai manajer.
// Keluar dengan kode 2 = alat diblokir, dan pesan di stderr dibaca Claude sebagai alasannya.
// Dipasang lewat managed-settings.json, jadi manajer tidak bisa mematikannya sendiri.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const masuk = JSON.parse(readFileSync(0, 'utf8'))
const alat = masuk.tool_name ?? ''
const isi = masuk.tool_input ?? {}
const folder = masuk.cwd ?? process.cwd()

// Bagian yang selalu rahasia: kunci, token, dan aturan satpam itu sendiri.
const RAHASIA = /(^|[\/\s'"=])\.env\b|rahasia\/|backup|token\.json|client_secret|managed-settings|satpam\.mjs|\.ssh\/|\.claude\.json|credentials/i

// Perintah terminal yang selalu dikembalikan ke Bos.
const TERLARANG = [
  [/(^|[\s;&|(])(rm|rmdir|unlink|shred|truncate|dd)\s/, 'menghapus file'],
  [/sqlite3|DatabaseSync|\b(DELETE\s+FROM|DROP\s+TABLE|UPDATE\s+\w+\s+SET|INSERT\s+INTO)\b/i, 'mengubah database langsung (pakai alat studio)'],
  [/\/api\/video\/\d+\/(setujui|tolak|ulang)/, 'menyetujui atau menolak video (itu hak Bos di dashboard)'],
  [/(^|[\s;&|(])(curl|wget|nc|ncat|ssh|scp|rsync|ftp|telnet)\s/, 'mengirim data keluar dari server'],
  [/(^|[\s;&|(])(sudo|su|systemctl|crontab|chmod|chown|useradd|passwd|ufw|apt|apt-get|npm\s+(i|install|uninstall))\b/, 'mengubah sistem atau memasang program'],
  [/git\s+(push|remote|reset\s+--hard|clean)/, 'mengubah riwayat atau mengirim kode'],
  [/login-youtube|agen\/publisher|videos\.insert/, 'mengunggah ke YouTube di luar alur persetujuan'],
  [/fal\.run|queue\.fal|agen\/ilustrator/i, 'membuat gambar fal.ai di luar alur produksi (memakai saldo)'],
  [/repliz|agen\/sosmed|\/public\/schedule/i, 'memposting ke sosmed (Repliz) di luar alur persetujuan'],
]

function tolak(alasan) {
  process.stderr.write(`Satpam: diblokir karena ${alasan}. Jangan coba jalan lain; laporkan ke Bos dan minta keputusannya.\n`)
  process.exit(2)
}

if (alat === 'Bash') {
  const perintah = String(isi.command ?? '')
  if (RAHASIA.test(perintah)) tolak('menyentuh file rahasia')
  for (const [pola, alasan] of TERLARANG) if (pola.test(perintah)) tolak(alasan)
}

if (['Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'Grep', 'Glob'].includes(alat)) {
  const jalur = String(isi.file_path ?? isi.path ?? isi.notebook_path ?? '')
  const pola = String(isi.pattern ?? '')
  if (RAHASIA.test(jalur) || RAHASIA.test(pola)) tolak('menyentuh file rahasia')
  // Menulis hanya boleh di kantor/laporan/ dan catatan.md milik manajer. Kode, SOP, dan database tidak.
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(alat)) {
    const penuh = resolve(folder, jalur)
    if (!/\/kantor\/laporan\/[^/]+$/.test(penuh) && !/\/kantor\/[^/]+\/catatan\.md$/.test(penuh)) tolak('menulis di luar kantor/laporan/ atau catatan.md')
  }
}

process.exit(0)
