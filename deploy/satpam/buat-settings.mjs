#!/usr/bin/env node
// Membuat file settings Claude Code untuk kantor, dengan jalur absolut folder proyek ini.
//   node deploy/satpam/buat-settings.mjs kantor/satpam.settings.json        (laptop: dipakai lewat --settings)
//   node deploy/satpam/buat-settings.mjs /etc/claude-code/managed-settings.json   (VPS: berlaku paksa untuk semua sesi)
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = resolve(dirname(fileURLToPath(import.meta.url)), '../..').replaceAll('\\', '/')
const tujuan = process.argv[2] ?? 'kantor/satpam.settings.json'
// Aturan jalur Claude Code: "//" di depan = jalur absolut.
const abs = `/${app.startsWith('/') ? '' : '/'}${app}`

const settings = {
  permissions: {
    allow: [
      'Bash(studio:*)',
      'WebSearch',
      'WebFetch',
      `Read(${abs}/kantor/**)`,
      `Edit(${abs}/kantor/laporan/**)`,
      `Edit(${abs}/kantor/*/catatan.md)`,
    ],
    deny: [
      `Read(${abs}/.env)`,
      `Read(${abs}/rahasia/**)`,
      `Edit(${abs}/src/**)`,
      `Edit(${abs}/remotion/**)`,
      `Edit(${abs}/data/**)`,
      'Bash(rm:*)',
      'Bash(curl:*)',
      'Bash(wget:*)',
      'Bash(sqlite3:*)',
      'Bash(sudo:*)',
      'Bash(ssh:*)',
      'Bash(scp:*)',
    ],
    disableBypassPermissionsMode: 'disable',
  },
  hooks: {
    PreToolUse: [
      {
        matcher: 'Bash|Read|Edit|Write|MultiEdit|NotebookEdit|Grep|Glob',
        hooks: [{ type: 'command', command: `node "${app}/deploy/satpam/satpam.mjs"` }],
      },
    ],
  },
}

mkdirSync(dirname(resolve(tujuan)), { recursive: true })
writeFileSync(tujuan, JSON.stringify(settings, null, 2) + '\n')
console.log(`Satpam terpasang di ${tujuan}`)
