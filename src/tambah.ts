import { db } from './db.ts'

// Contoh: npm run tambah -- "Penemuan Velcro dari biji yang menempel di anjing" "Penemuan Tak Sengaja"
const [topik, seri] = process.argv.slice(2)
if (!topik) {
  console.log('Pakai: npm run tambah -- "topik" ["seri"]')
  process.exit(1)
}
const r = db.prepare('INSERT INTO video (topik, seri) VALUES (?, ?)').run(topik, seri ?? null)
console.log(`Video #${r.lastInsertRowid} masuk antrean riset.`)
