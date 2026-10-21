import { existsSync, readFileSync } from 'node:fs'
import { google } from 'googleapis'

export const CLIENT_SECRET = 'rahasia/client_secret.json'
export const TOKEN = 'rahasia/token.json'

export const youtubeSiap = () => existsSync(CLIENT_SECRET) && existsSync(TOKEN)

export function klienYoutube() {
  const isi = JSON.parse(readFileSync(CLIENT_SECRET, 'utf8'))
  const { client_id, client_secret } = isi.installed ?? isi.web
  const oauth = new google.auth.OAuth2(client_id, client_secret)
  oauth.setCredentials(JSON.parse(readFileSync(TOKEN, 'utf8')))
  return google.youtube({ version: 'v3', auth: oauth })
}
