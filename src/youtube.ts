import { existsSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { google } from 'googleapis'
import { db } from './db.ts'

export const CLIENT_SECRET = 'rahasia/client_secret.json'
export const TOKEN = 'rahasia/token.json'
// youtube = ubah status video (private → public) setelah lolos cek; upload = unggah; readonly = baca status & views.
export const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/youtube', 'https://www.googleapis.com/auth/yt-analytics.readonly']

/** Client OAuth dari .env (YOUTUBE_CLIENT_ID + YOUTUBE_CLIENT_SECRET) atau dari rahasia/client_secret.json. */
function kunciKlien() {
  if (process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET) return { client_id: process.env.YOUTUBE_CLIENT_ID, client_secret: process.env.YOUTUBE_CLIENT_SECRET }
  if (!existsSync(CLIENT_SECRET)) return null
  const isi = JSON.parse(readFileSync(CLIENT_SECRET, 'utf8'))
  return (isi.web ?? isi.installed) as { client_id: string; client_secret: string }
}
export const alamatKembali = () => `${(process.env.PUBLIC_URL ?? '').replace(/\/$/, '')}/api/youtube/kembali`

export const klienAda = () => !!kunciKlien()
export const youtubeSiap = () => klienAda() && existsSync(TOKEN)

function oauth() {
  const k = kunciKlien()
  if (!k) throw new Error('YOUTUBE_CLIENT_ID dan YOUTUBE_CLIENT_SECRET belum diisi di .env')
  const o = new google.auth.OAuth2(k.client_id, k.client_secret, alamatKembali())
  // Token akses diperbarui otomatis; simpan yang baru supaya tetap ada setelah restart.
  o.on('tokens', (baru) => {
    if (!existsSync(TOKEN)) return
    const lama = JSON.parse(readFileSync(TOKEN, 'utf8'))
    simpanToken({ ...lama, ...baru, refresh_token: baru.refresh_token ?? lama.refresh_token })
  })
  return o
}
function simpanToken(t: object) {
  mkdirSync('rahasia', { recursive: true, mode: 0o700 })
  writeFileSync(TOKEN, JSON.stringify(t, null, 2), { mode: 0o600 })
}

export function authYoutube() {
  const o = oauth()
  o.setCredentials(JSON.parse(readFileSync(TOKEN, 'utf8')))
  return o
}

export function klienYoutube() {
  return google.youtube({ version: 'v3', auth: authYoutube() })
}

// ---------- Sambungkan lewat dashboard (tanpa laptop) ----------
const STATE = new Map<string, number>()
export function urlSambung() {
  if (!process.env.PUBLIC_URL?.startsWith('https://')) throw new Error('PUBLIC_URL di .env harus alamat https dashboard (mis. https://bytex-office.duckdns.org)')
  const state = randomBytes(18).toString('base64url')
  STATE.set(state, Date.now() + 10 * 60_000)
  return oauth().generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: SCOPES, state, include_granted_scopes: true })
}
export async function terimaKode(code: string, state: string) {
  const sampai = STATE.get(state)
  STATE.delete(state)
  if (!sampai || sampai < Date.now()) throw new Error('Tautan sambung kedaluwarsa, ulangi dari dashboard')
  const { tokens } = await oauth().getToken(code)
  if (!tokens.refresh_token) throw new Error('Google tidak memberi refresh token. Hapus akses aplikasi di myaccount.google.com/permissions lalu sambungkan lagi.')
  simpanToken(tokens)
}
/** Putus: hapus token dan data statistik YouTube yang tersimpan (sesuai kebijakan privasi). */
export function putuskan() {
  rmSync(TOKEN, { force: true })
  db.prepare('UPDATE video SET views = 0, analitik = NULL').run()
}

export async function infoChannel() {
  const r = await klienYoutube().channels.list({ part: ['snippet', 'statistics'], mine: true })
  const c = r.data.items?.[0]
  return c ? { nama: c.snippet?.title ?? '', id: c.id ?? '', subscriber: Number(c.statistics?.subscriberCount ?? 0), video: Number(c.statistics?.videoCount ?? 0), views: Number(c.statistics?.viewCount ?? 0) } : null
}
