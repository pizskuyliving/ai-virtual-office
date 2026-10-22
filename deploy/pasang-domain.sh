#!/usr/bin/env bash
# Pasang domain + HTTPS untuk dashboard:
#   sudo bash /opt/ai-virtual-office/deploy/pasang-domain.sh office.bytex.id
# Yang dilakukan: Caddy sebagai pintu depan (sertifikat HTTPS gratis dari Let's Encrypt, diperbarui otomatis),
# dashboard hanya mendengar di 127.0.0.1, dan port 3000 ditutup dari internet. Password dashboard tetap sama.
# Syarat: record DNS A untuk domain itu sudah mengarah ke IP server ini.
set -euo pipefail
APP=/opt/ai-virtual-office
DOMAIN="${1:-}"

if [ "$(id -u)" -ne 0 ]; then echo 'Jalankan dengan sudo.'; exit 1; fi
if ! [[ "$DOMAIN" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]]; then
  echo 'Cara pakai: sudo bash /opt/ai-virtual-office/deploy/pasang-domain.sh office.bytex.id'
  exit 1
fi

echo "== 1. Cek DNS $DOMAIN"
IP_SERVER=$(curl -4 -fsS --max-time 10 https://api.ipify.org || true)
IP_DOMAIN=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1 {print $1}' || true)
echo "IP server : ${IP_SERVER:-tidak diketahui}"
echo "IP domain : ${IP_DOMAIN:-belum ada}"
if [ -z "$IP_DOMAIN" ] || { [ -n "$IP_SERVER" ] && [ "$IP_DOMAIN" != "$IP_SERVER" ]; }; then
  echo "DNS $DOMAIN belum mengarah ke server ini. Tambahkan record A ke IP server, tunggu 5-30 menit, lalu ulangi."
  exit 1
fi

echo '== 2. Password dashboard'
if ! grep -qE '^DASHBOARD_PASSWORD=.+' "$APP/.env"; then
  echo 'DASHBOARD_PASSWORD di .env masih kosong. Isi dulu (nano /opt/ai-virtual-office/.env), lalu ulangi.'
  exit 1
fi
echo 'Terisi.'

echo '== 3. Caddy (HTTPS otomatis)'
command -v caddy >/dev/null || { apt-get update -qq && apt-get install -y caddy; }
cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
	encode gzip
	header {
		Strict-Transport-Security "max-age=31536000"
		X-Content-Type-Options nosniff
		X-Frame-Options DENY
		Referrer-Policy strict-origin-when-cross-origin
		-Server
	}
	reverse_proxy 127.0.0.1:3000
}
CADDY
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
systemctl enable --now caddy >/dev/null
systemctl reload caddy || systemctl restart caddy

echo '== 4. Dashboard hanya bisa dibuka lewat Caddy'
if grep -qE '^HOST=' "$APP/.env"; then sed -i 's/^HOST=.*/HOST=127.0.0.1/' "$APP/.env"; else echo 'HOST=127.0.0.1' >> "$APP/.env"; fi
# Alamat publik (dipakai Repliz untuk mengunduh video) ikut pindah ke domain kalau masih kosong atau masih alamat IP:3000.
if ! grep -qE '^PUBLIC_URL=https://' "$APP/.env"; then
  if grep -qE '^PUBLIC_URL=' "$APP/.env"; then sed -i "s#^PUBLIC_URL=.*#PUBLIC_URL=https://$DOMAIN#" "$APP/.env"; else echo "PUBLIC_URL=https://$DOMAIN" >> "$APP/.env"; fi
fi
systemctl restart ai-virtual-office

echo '== 5. Firewall'
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw delete allow 3000/tcp >/dev/null 2>&1 || true
ufw status | sed -n '1,20p'

echo '== 6. Tes'
for i in $(seq 1 12); do
  KODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "https://$DOMAIN/" || true)
  [ "$KODE" = 401 ] || [ "$KODE" = 200 ] && break
  sleep 5
done
if [ "$KODE" = 401 ] || [ "$KODE" = 200 ]; then
  echo "Selesai. Buka https://$DOMAIN (login dengan password dashboard yang sama)."
  echo 'Alamat lama http://IP:3000 sudah ditutup.'
else
  echo "HTTPS belum siap (kode: ${KODE:-tidak ada}). Lihat log: journalctl -u caddy -n 50"
  exit 1
fi
