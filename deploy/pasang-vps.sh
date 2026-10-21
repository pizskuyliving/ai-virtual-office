#!/usr/bin/env bash
# Pasang ai-virtual-office di VPS Ubuntu 24.04 yang masih baru. Jalankan sebagai root dari folder proyek:
#   bash deploy/pasang-vps.sh
# Pakai domain (HTTPS otomatis lewat Caddy):
#   DOMAIN=studio.contoh.id bash deploy/pasang-vps.sh
set -euo pipefail
APP=/opt/ai-virtual-office
DOMAIN="${DOMAIN:-}"

echo '== 1. Paket sistem + font emoji + pustaka Chromium'
apt-get update
apt-get install -y curl ca-certificates unzip ufw fonts-noto-color-emoji fonts-noto-core \
  libnss3 libatk-bridge2.0-0 libatk1.0-0 libgbm1 libasound2t64 libxkbcommon0 libxcomposite1 \
  libxdamage1 libxrandr2 libpango-1.0-0 libcairo2 libcups2 libdrm2 libxshmfence1
timedatectl set-timezone Asia/Jakarta || true

echo '== 2. Node.js 22'
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
node --version

echo '== 3. Swap (kalau RAM di bawah 4 GB)'
RAM_MB=$(free -m | awk '/Mem:/ {print $2}')
if [ "$RAM_MB" -lt 3800 ] && [ ! -f /swapfile ]; then
  fallocate -l 4G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo "Swap 4 GB dibuat (RAM ${RAM_MB} MB)."
fi

echo '== 4. User khusus "studio" dan folder aplikasi'
id studio >/dev/null 2>&1 || useradd -m -s /bin/bash studio
mkdir -p "$APP"
cp -r . "$APP/"
# node_modules dari laptop (Windows) tidak cocok untuk Linux, pasang ulang di bawah.
rm -rf "$APP/node_modules"
chown -R studio:studio "$APP"
chmod +x "$APP/kantor/bin/studio"

echo '== 5. Dependensi + Chromium untuk Remotion'
cd "$APP"
sudo -u studio npm ci --omit=dev || sudo -u studio npm install
sudo -u studio npx remotion browser ensure

echo '== 6. Claude Code untuk user studio'
sudo -iu studio bash -c 'command -v claude >/dev/null || curl -fsSL https://claude.ai/install.sh | bash'

echo '== 7. Satpam: aturan izin + hook yang berlaku paksa untuk semua sesi Claude di VPS ini'
mkdir -p /etc/claude-code
node "$APP/deploy/satpam/buat-settings.mjs" /etc/claude-code/managed-settings.json
# Satpam dan aturannya milik root: manajer (user studio) tidak bisa mengubahnya.
chown -R root:root "$APP/deploy/satpam" /etc/claude-code
chmod 644 /etc/claude-code/managed-settings.json

echo '== 8. Layanan: pipeline + dashboard, dan template manajer'
cp deploy/ai-virtual-office.service deploy/manajer@.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable ai-virtual-office

echo '== 9. Jam kerja manajer (cron user studio)'
crontab -u studio "$APP/deploy/cron.txt"

echo '== 10. Firewall + alamat dashboard'
ufw allow OpenSSH
if [ -n "$DOMAIN" ]; then
  apt-get install -y caddy
  printf '%s {\n  reverse_proxy 127.0.0.1:3000\n}\n' "$DOMAIN" > /etc/caddy/Caddyfile
  systemctl restart caddy
  ufw allow 80/tcp
  ufw allow 443/tcp
  ALAMAT="https://$DOMAIN (isi HOST=127.0.0.1 di .env)"
else
  ufw allow 3000/tcp
  ALAMAT="http://IP-VPS:3000 (isi HOST=0.0.0.0 di .env)"
fi
ufw --force enable

cat <<SELESAI

Selesai. Langkah berikutnya (lihat README bagian 4):
  1. nano $APP/.env                         isi kunci, password dashboard, HOST
  2. sudo -iu studio claude                 login akun Claude sekali, lalu /exit
  3. systemctl start ai-virtual-office          nyalakan pipeline + dashboard
  4. systemctl enable --now manajer@riset manajer@produksi manajer@analis
  Dashboard: $ALAMAT
  Log: journalctl -u ai-virtual-office -f
SELESAI
