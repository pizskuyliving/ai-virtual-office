import { authenticate } from '@google-cloud/local-auth'
import { writeFileSync } from 'node:fs'
import { CLIENT_SECRET, TOKEN, SCOPES } from './youtube.ts'

// Cara lama (di laptop, butuh browser). Cara yang disarankan: tombol "Sambungkan YouTube" di dashboard.
// Hasilnya rahasia/token.json, lalu salin file itu ke VPS bersama client_secret.json.
const auth = await authenticate({
  keyfilePath: CLIENT_SECRET,
  scopes: SCOPES,
})
if (!auth.credentials.refresh_token) {
  console.error('Tidak dapat refresh_token. Hapus akses aplikasi di myaccount.google.com/permissions lalu coba lagi.')
  process.exit(1)
}
writeFileSync(TOKEN, JSON.stringify(auth.credentials, null, 2))
console.log(`Tersimpan di ${TOKEN}. Jangan bagikan file ini ke siapa pun.`)
