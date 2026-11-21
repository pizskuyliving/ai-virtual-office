import Anthropic from '@anthropic-ai/sdk'
import { spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { z } from 'zod'

// Dua cara memanggil Claude, dipilih lewat CLAUDE_MODE di .env:
//   cli = `claude -p` memakai login Claude Pro/Max di laptop (tanpa API key)
//   api = Anthropic API dengan ANTHROPIC_API_KEY (untuk VPS yang jalan 24 jam)
const MODE = process.env.CLAUDE_MODE || 'cli'
const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5'
// Tugas ringan (arahan suara, paket deskripsi, QC visual, saran tim) memakai model yang lebih hemat kuota.
const MODEL_RINGAN = process.env.CLAUDE_MODEL_RINGAN || 'claude-sonnet-5-5'

type Tanya<T extends z.ZodType> = {
  sistem: string
  pesan: string
  skema: T
  webSearch?: boolean
  /** Tingkat usaha berpikir. Bawaan medium; Naskah dan Pelukis memakai high (lihat .env EFFORT_*). */
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'
  /** Tugas ringan: pakai model hemat (CLAUDE_CLI_MODEL_RINGAN / CLAUDE_MODEL_RINGAN). */
  ringan?: boolean
  /** File gambar (jpg/png) yang ikut dilihat Claude, urut sesuai yang disebut di pesan sebagai g1, g2, ... */
  gambar?: string[]
}

const jenisGambar = (f: string) => (/\.png$/i.test(f) ? ('image/png' as const) : ('image/jpeg' as const))
const namaGambar = (f: string, i: number) => `g${i + 1}${extname(f).toLowerCase() || '.jpg'}`

/** Minta jawaban JSON yang sesuai skema zod. Gagal validasi = lempar error, orchestrator akan mencoba ulang. */
export async function tanyaClaude<T extends z.ZodType>(t: Tanya<T>): Promise<z.infer<T>> {
  const skemaJson = z.toJSONSchema(t.skema) as Record<string, unknown>
  delete skemaJson.$schema
  const mentah = MODE === 'api' ? await lewatApi(t, skemaJson) : await lewatCli(t, skemaJson)
  return t.skema.parse(mentah)
}

let klien: Anthropic | undefined

async function lewatApi(t: Tanya<z.ZodType>, skema: Record<string, unknown>) {
  klien ??= new Anthropic()
  // Web search dan output terstruktur dipisah: riset menulis teks bebas berisi JSON,
  // tahap lain memakai output_config.format yang dijamin valid.
  skema = bersihkan(skema) as Record<string, unknown>
  const stream = klien.messages.stream({
    model: t.ringan ? MODEL_RINGAN : MODEL,
    max_tokens: 32000,
    thinking: { type: 'adaptive' },
    output_config: t.webSearch ? { effort: t.effort ?? 'medium' } : { effort: t.effort ?? 'medium', format: { type: 'json_schema', schema: skema } },
    tools: t.webSearch ? [{ type: 'web_search_20260209', name: 'web_search', max_uses: 10 }] : undefined,
    system: t.webSearch ? `${t.sistem}\n\nBalas akhir HANYA dengan satu objek JSON sesuai skema ini:\n${JSON.stringify(skema)}` : t.sistem,
    messages: [
      {
        role: 'user',
        content: t.gambar?.length
          ? [
              ...t.gambar.flatMap((f, i) => [
                { type: 'text' as const, text: `g${i + 1}:` },
                { type: 'image' as const, source: { type: 'base64' as const, media_type: jenisGambar(f), data: readFileSync(f).toString('base64') } },
              ]),
              { type: 'text' as const, text: t.pesan },
            ]
          : t.pesan,
      },
    ],
  })
  const res = await stream.finalMessage()
  if (res.stop_reason === 'refusal') throw new Error('Claude menolak permintaan ini')
  const teks = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
  return ambilJson(teks)
}

// Claude Code versi lama belum mengenal --effort: sekali gagal karena opsi itu, lanjut tanpa effort.
let cliTanpaEffort = false
// Mode hemat: prompt sistem Claude Code (asisten coding, ~20-35 ribu token berisi aturan dan definisi semua alat)
// diganti prompt agen kita sendiri, dan hanya alat yang dipakai yang dimuat. Diukur: satu panggilan kecil turun
// dari ~39.500 menjadi ~5.400 token masuk. Versi CLI lama yang belum mengenal opsinya kembali ke cara lama.
let cliLama = process.env.CLAUDE_CLI_HEMAT === '0'

async function lewatCli(t: Tanya<z.ZodType>, skema: Record<string, unknown>): Promise<unknown> {
  try {
    return await lewatCliSekali(t, skema)
  } catch (e) {
    if (t.effort && !cliTanpaEffort && /unknown option.*effort/i.test(String(e))) {
      cliTanpaEffort = true
      return lewatCli(t, skema)
    }
    if (!cliLama && /unknown option.*(system-prompt|tools|strict-mcp)/i.test(String(e))) {
      cliLama = true
      return lewatCli(t, skema)
    }
    throw e
  }
}

async function lewatCliSekali(t: Tanya<z.ZodType>, skema: Record<string, unknown>) {
  // Jalan di folder kosong supaya Claude Code tidak membaca file proyek ini.
  const folder = mkdtempSync(join(tmpdir(), 'studio-'))
  const alat = [...(t.webSearch ? ['WebSearch', 'WebFetch'] : []), ...(t.gambar?.length ? ['Read'] : [])]
  const args = ['-p', '--output-format', 'json', '--json-schema', JSON.stringify(skema)]
  if (cliLama) args.push('--append-system-prompt', t.sistem)
  else args.push('--system-prompt', `${t.sistem}\n\nJawaban akhir harus sesuai skema JSON yang diminta.`, '--tools', alat.join(','), '--strict-mcp-config')
  const model = t.ringan ? process.env.CLAUDE_CLI_MODEL_RINGAN || 'sonnet' : process.env.CLAUDE_CLI_MODEL
  if (model) args.push('--model', model)
  // Gambar disalin ke folder kerja sebagai g1.jpg, g2.jpg, ... lalu dibaca Claude Code dengan alat Read.
  t.gambar?.forEach((f, i) => copyFileSync(f, join(folder, namaGambar(f, i))))
  if (alat.length) args.push('--allowedTools', ...alat)
  if (t.effort && !cliTanpaEffort) args.push('--effort', t.effort)
  const pesan = t.gambar?.length ? `Baca dan lihat dulu semua gambar ini dengan alat Read: ${t.gambar.map(namaGambar).join(', ')}.\n\n${t.pesan}` : t.pesan

  const keluaran = await new Promise<string>((selesai, gagal) => {
    // Prompt lewat stdin, bukan argumen: aman dari masalah tanda kutip di Windows.
    // Batas 20 menit: claude yang macet (jaringan, login habis) dimatikan, lalu orchestrator mencoba ulang.
    const p = spawn(process.env.CLAUDE_BIN || 'claude', args, { cwd: folder, shell: false, timeout: 20 * 60_000 })
    let out = ''
    let err = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (err += d))
    p.on('error', gagal)
    // Pesan error claude -p (mis. limit habis, login kedaluwarsa) sering ada di stdout sebagai JSON, bukan di stderr.
    p.on('close', (kode, sinyal) => (kode === 0 ? selesai(out) : gagal(new Error(`claude keluar dengan kode ${kode ?? sinyal}: ${(err.trim() || alasanKeluar(out)).slice(0, 500)}`))))
    p.stdin.end(pesan)
  }).finally(() => rmSync(folder, { recursive: true, force: true }))
  const hasil = JSON.parse(keluaran)
  if (hasil.is_error) throw new Error(`claude -p gagal: ${String(hasil.result).slice(0, 500)}`)
  return hasil.structured_output ?? ambilJson(hasil.result)
}

/** Alasan gagal dari stdout claude -p: kolom result di JSON-nya, atau teks mentahnya. */
function alasanKeluar(out: string): string {
  try {
    const j = JSON.parse(out) as { result?: unknown; subtype?: unknown }
    return String(j.result ?? j.subtype ?? out).trim() || '(tanpa pesan)'
  } catch {
    return out.trim().slice(-500) || '(tanpa pesan)'
  }
}

/** Output terstruktur API tidak menerima batas panjang dan batas angka; zod tetap memeriksanya setelah jawaban datang. */
function bersihkan(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(bersihkan)
  if (!s || typeof s !== 'object') return s
  const hasil: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(s)) {
    if (['maxItems', 'maxLength', 'minLength', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum'].includes(k)) continue
    if (k === 'minItems' && typeof v === 'number' && v > 1) continue
    hasil[k] = bersihkan(v)
  }
  return hasil
}

/** Ambil objek JSON pertama dari teks (kadang dibungkus ```json). */
function ambilJson(teks: string) {
  const awal = teks.indexOf('{')
  const akhir = teks.lastIndexOf('}')
  if (awal < 0 || akhir < awal) throw new Error(`Jawaban tidak berisi JSON: ${teks.slice(0, 200)}`)
  return JSON.parse(teks.slice(awal, akhir + 1))
}
