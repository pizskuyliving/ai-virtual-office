import { authenticate } from '@google-cloud/local-auth'
import { writeFileSync } from 'node:fs'
import { CLIENT_SECRET, TOKEN } from './youtube.ts'

// Jalankan SEKALI di laptop (butuh browser). Hasilnya rahasia/token.json,
// lalu salin file itu ke VPS bersama client_secret.json.
const auth = await authenticate({
  keyfilePath: CLIENT_SECRET,
  scopes: ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'],
})
if (!auth.credentials.refresh_token) {
  console.error('Tidak dapat refresh_token. Hapus akses aplikasi di myaccount.google.com/permissions lalu coba lagi.')
  process.exit(1)
}
writeFileSync(TOKEN, JSON.stringify(auth.credentials, null, 2))
console.log(`Tersimpan di ${TOKEN}. Jangan bagikan file ini ke siapa pun.`)
