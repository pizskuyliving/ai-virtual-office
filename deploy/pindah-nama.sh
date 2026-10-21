#!/usr/bin/env bash
# Sekali saja: pindahkan instalasi lama /opt/studio-shorts menjadi /opt/ai-virtual-office
# yang tersambung ke GitHub. Jalankan dari hasil clone repo:
#   sudo bash /root/ai-virtual-office-baru/deploy/pindah-nama.sh
# .env, data/, rahasia/, out/, node_modules/, dan login Claude milik user studio tetap utuh.
set -euo pipefail
LAMA=/opt/studio-shorts
APP=/opt/ai-virtual-office
CLONE=$(cd "$(dirname "$0")/.." && pwd)

[ "$(id -u)" -eq 0 ] || { echo 'Jalankan dengan sudo.'; exit 1; }
[ -d "$CLONE/.git" ] || { echo "Tidak menemukan repo git di $CLONE"; exit 1; }

if [ -d "$LAMA" ] && [ ! -e "$APP" ]; then
  echo "== 1. Hentikan layanan lama dan pindahkan $LAMA ke $APP"
  systemctl stop studio-shorts 2>/dev/null || true
  systemctl disable studio-shorts 2>/dev/null || true
  rm -f /etc/systemd/system/studio-shorts.service /usr/local/bin/studio-update
  systemctl daemon-reload
  mv "$LAMA" "$APP"
elif [ -d "$APP" ]; then
  echo "== 1. $APP sudah ada, lewati pemindahan"
else
  echo "Tidak ada $LAMA maupun $APP. Untuk server baru, pakai deploy/pasang-vps.sh."
  exit 1
fi

echo '== 2. Sambungkan folder ke repo GitHub'
git config --global --get-all safe.directory | grep -qx "$APP" || git config --global --add safe.directory "$APP"
rm -rf "$APP/.git"
cp -a "$CLONE/.git" "$APP/.git"
git -C "$APP" reset --quiet --hard origin/main
ln -sf "$APP/deploy/perbarui.sh" /usr/local/bin/office-update

echo '== 3. Pasang layanan baru, jadwal, satpam, lalu nyalakan'
bash "$APP/deploy/perbarui.sh"
systemctl enable ai-virtual-office >/dev/null 2>&1
rm -rf "$CLONE"
echo "Beres. Mulai sekarang update cukup dengan: sudo office-update"
