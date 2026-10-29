#!/usr/bin/env bash
# Menjalankan tugas terjadwal satu manajer tanpa ditunggui. Dipanggil oleh src/jadwal.ts (jam diatur di dashboard):
#   bash deploy/jadwal.sh riset   (FORMAT_VIDEO=cerita|tipografi|bedah untuk cari topik per format)
# Perintah yang tidak diizinkan otomatis ditolak (dontAsk), dan satpam tetap berjaga.
set -euo pipefail
APP="$(cd "$(dirname "$0")/.." && pwd)"
MANAJER="$1"
cd "$APP/kantor/$MANAJER"
export PATH="$APP/kantor/bin:$PATH"
mkdir -p "$APP/kantor/laporan"
SETTINGS=()
# Di VPS satpam terpasang di /etc/claude-code; di laptop pakai salinan lokal.
[ -f /etc/claude-code/managed-settings.json ] || SETTINGS=(--settings "$APP/kantor/satpam.settings.json")
{
  echo "=== $(date '+%F %T') $MANAJER ${FORMAT_VIDEO:-}"
  claude -p --permission-mode dontAsk --allowedTools WebSearch WebFetch ${CLAUDE_CLI_MODEL:+--model "$CLAUDE_CLI_MODEL"} "${SETTINGS[@]}" < <(sed -e "s/{{JUMLAH}}/${JUMLAH_TOPIK:-2}/g" -e "s/{{FORMAT}}/${FORMAT_VIDEO:-cerita}/g" "$APP/kantor/jadwal/$MANAJER.md")
} >> "$APP/kantor/laporan/log-$MANAJER.txt" 2>&1
