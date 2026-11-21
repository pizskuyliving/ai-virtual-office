#!/usr/bin/env bash
# Pasang Kokoro (TTS gratis, open-weight Apache) di VPS sebagai container Docker yang hanya listen di 127.0.0.1:8880.
# Dipakai src/agen/kokoro.ts kalau SUARA_LEWAT=kokoro. Aman dijalankan ulang.
#   sudo bash deploy/pasang-kokoro.sh
# Image CPU sekitar beberapa GB di disk; saat bekerja memakai sekitar 1-1,5 GB RAM (dibatasi 1.5g).
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo 'Jalankan dengan sudo: sudo bash deploy/pasang-kokoro.sh'
  exit 1
fi

if ! command -v docker >/dev/null; then
  echo '== Pasang Docker (apt, bukan snap)'
  apt-get update -q
  apt-get install -y -q docker.io
  systemctl enable --now docker
fi

if docker ps -a --format '{{.Names}}' | grep -qx kokoro; then
  echo '== Container kokoro sudah ada'
  docker start kokoro >/dev/null
else
  echo '== Jalankan container kokoro'
  docker run -d --name kokoro --restart unless-stopped -p 127.0.0.1:8880:8880 --memory 1.5g ghcr.io/remsky/kokoro-fastapi-cpu:latest
fi

echo '== Menunggu Kokoro siap (unduhan pertama bisa beberapa menit)'
for _ in $(seq 1 60); do
  if curl -sf http://127.0.0.1:8880/v1/audio/voices >/dev/null; then
    echo 'Kokoro siap di http://127.0.0.1:8880'
    echo 'Isi SUARA_LEWAT=kokoro di /opt/ai-virtual-office/.env, lalu: sudo systemctl restart ai-virtual-office'
    exit 0
  fi
  sleep 5
done
echo 'Kokoro belum menjawab. Cek: sudo docker logs kokoro'
exit 1
