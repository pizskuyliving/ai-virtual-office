#!/usr/bin/env bash
# Backup harian gratis: database, .env, rahasia/, aturan gaya, dan laporan manajer.
# Disimpan di /home/studio/backup (di luar folder aplikasi), 14 hari terakhir.
# Ambil ke laptop: scp USER@IP-VPS:/home/studio/backup/studio-TANGGAL.tar.gz .
set -euo pipefail
APP=/opt/ai-virtual-office
TUJUAN=/home/studio/backup
mkdir -p "$TUJUAN" && chmod 700 "$TUJUAN"
cd "$APP"
tanggal=$(date +%F)
sementara=$(mktemp -d)
trap 'rm -rf "$sementara"' EXIT

# Salinan database yang aman walaupun server sedang menulis.
if [ -f data/studio.db ]; then
  node -e "new (require('node:sqlite').DatabaseSync)('data/studio.db').exec(\"VACUUM INTO '$sementara/studio.db'\")" 2>/dev/null
fi
isi=()
for f in .env rahasia data/aturan-gaya.md kantor/laporan; do [ -e "$f" ] && isi+=("$f"); done
tar -czf "$TUJUAN/studio-$tanggal.tar.gz" "${isi[@]}" -C "$sementara" $( [ -f "$sementara/studio.db" ] && echo studio.db )
chmod 600 "$TUJUAN/studio-$tanggal.tar.gz"
# Hapus backup yang lebih dari 14 hari.
find "$TUJUAN" -name 'studio-*.tar.gz' -mtime +14 -delete
echo "backup: $TUJUAN/studio-$tanggal.tar.gz"

# Hemat disk: video dan suara yang sudah tayang di YouTube lebih dari 14 hari dihapus
# dari VPS (videonya tetap ada di YouTube). Thumbnail dan data di database tetap disimpan.
if [ -f data/studio.db ]; then
  for id in $(node -e "for (const r of new (require('node:sqlite').DatabaseSync)('data/studio.db').prepare(\"SELECT id FROM video WHERE tahap='tayang'\").all()) console.log(r.id)" 2>/dev/null); do
    for f in "out/$id.mp4" "remotion/public/audio/$id.mp3"; do
      [ -n "$(find "$f" -mtime +14 2>/dev/null)" ] && rm -f "$f" && echo "hapus: $f"
    done
  done
fi
df -h / | awk 'NR==2 {print "disk terpakai: " $3 " dari " $2 " (" $5 ")"}'
