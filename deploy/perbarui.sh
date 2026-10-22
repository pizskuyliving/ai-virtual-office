#!/usr/bin/env bash
# Ambil kode terbaru dari GitHub lalu jalankan ulang studio. Dipasang sebagai perintah `office-update`:
#   sudo office-update
# File yang tidak ada di repo (.env, data/, rahasia/, out/, laporan manajer) tidak disentuh.
set -euo pipefail
APP=/opt/ai-virtual-office
cd "$APP"

if [ "$(id -u)" -ne 0 ]; then
  echo 'Jalankan dengan sudo: sudo office-update'
  exit 1
fi

# Folder milik user studio, git dijalankan sebagai root: tandai aman supaya git tidak menolak.
git config --global --get-all safe.directory | grep -qx "$APP" || git config --global --add safe.directory "$APP"

echo '== 1. Ambil kode terbaru'
LAMA=$(git rev-parse HEAD)
git fetch --quiet origin main
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo 'Ada file yang diubah langsung di server. Perubahan itu disimpan dulu:'
  git status --short --untracked-files=no
  git stash push --quiet -m "server $(date +%F_%T)"
  echo '(lihat dengan: sudo git -C /opt/ai-virtual-office stash list)'
fi
git merge --ff-only --quiet origin/main
BARU=$(git rev-parse HEAD)
if [ "$LAMA" = "$BARU" ]; then
  echo 'Sudah versi terbaru.'
else
  git log --oneline "$LAMA..$BARU"
fi

echo '== 2. Izin file'
chown -R studio:studio "$APP"
# Kunci dan data hanya bisa dibaca user studio (dan root).
chmod 600 "$APP/.env" 2>/dev/null || true
for d in rahasia data; do [ -d "$APP/$d" ] && chmod 700 "$APP/$d"; done
chmod +x "$APP/kantor/bin/studio" "$APP/deploy/perbarui.sh" "$APP/deploy/pasang-domain.sh" "$APP/deploy/kunci-ssh.sh" "$APP/deploy/cek-keamanan.sh"
# Satpam milik root supaya manajer AI (user studio) tidak bisa mengubah aturannya sendiri.
chown -R root:root "$APP/deploy/satpam" "$APP/.git"
node "$APP/deploy/satpam/buat-settings.mjs" /etc/claude-code/managed-settings.json >/dev/null
chmod 644 /etc/claude-code/managed-settings.json

# fail2ban juga menjaga halaman login dashboard (kalau fail2ban sudah dipasang lewat kunci-ssh.sh).
if command -v fail2ban-client >/dev/null; then
  if ! cmp -s deploy/fail2ban/dashboard.conf /etc/fail2ban/filter.d/ai-office-masuk.conf || ! cmp -s deploy/fail2ban/jail.conf /etc/fail2ban/jail.d/ai-office-masuk.conf; then
    cp deploy/fail2ban/dashboard.conf /etc/fail2ban/filter.d/ai-office-masuk.conf
    cp deploy/fail2ban/jail.conf /etc/fail2ban/jail.d/ai-office-masuk.conf
    systemctl reload fail2ban || systemctl restart fail2ban
  fi
fi

echo '== 3. Dependensi (hanya kalau package-lock.json berubah)'
if [ "$LAMA" != "$BARU" ] && git diff --quiet "$LAMA" "$BARU" -- package-lock.json; then
  echo 'Tidak berubah, lewati.'
elif [ "$LAMA" != "$BARU" ]; then
  sudo -u studio npm ci --omit=dev
fi

echo '== 4. Layanan'
if ! cmp -s deploy/ai-virtual-office.service /etc/systemd/system/ai-virtual-office.service || ! cmp -s deploy/manajer@.service /etc/systemd/system/manajer@.service; then
  cp deploy/ai-virtual-office.service deploy/manajer@.service /etc/systemd/system/
  systemctl daemon-reload
fi
# Jadwal manajer (topik otomatis tiap pagi, dst.) hanya dipasang kalau JADWAL_OTOMATIS=1 di .env.
# Backup harian selalu dipasang.
if grep -qE '^JADWAL_OTOMATIS=(1|true|ya)' .env 2>/dev/null; then
  crontab -u studio deploy/cron.txt
  echo 'Jadwal manajer: AKTIF'
else
  grep -v 'jadwal.sh' deploy/cron.txt | crontab -u studio -
  echo 'Jadwal manajer: mati (nyalakan dengan JADWAL_OTOMATIS=1 di .env lalu sudo office-update)'
fi
systemctl restart ai-virtual-office
sleep 3
systemctl is-active ai-virtual-office >/dev/null && echo "Selesai: ai-virtual-office berjalan ($(git log -1 --format='%h %s'))." || {
  echo 'Studio gagal jalan. Lihat log: journalctl -u ai-virtual-office -n 50'
  exit 1
}
