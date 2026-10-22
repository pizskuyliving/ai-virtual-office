#!/usr/bin/env bash
# Kunci SSH: login hanya pakai SSH key, password dan root dimatikan, fail2ban memblokir IP yang menebak-nebak.
#   sudo bash /opt/ai-virtual-office/deploy/kunci-ssh.sh
# Pengaman: skrip berhenti kalau akun kamu belum punya SSH key, supaya kamu tidak terkunci dari server.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then echo 'Jalankan dengan sudo.'; exit 1; fi
PENGGUNA="${SUDO_USER:-}"
if [ -z "$PENGGUNA" ] || [ "$PENGGUNA" = root ]; then
  echo 'Jalankan dari akun biasa kamu (mis. bytex-id) dengan sudo, bukan dari root.'; exit 1
fi
KUNCI="$(getent passwd "$PENGGUNA" | cut -d: -f6)/.ssh/authorized_keys"

echo "== 1. Cek SSH key untuk $PENGGUNA"
if ! grep -qE '^(ssh-ed25519|ssh-rsa|ecdsa-sha2-[a-z0-9-]+|sk-[a-z0-9@.-]+) ' "$KUNCI" 2>/dev/null; then
  echo "Belum ada SSH key di $KUNCI."
  echo 'Kirim dulu public key dari laptop (langkah 2), tes login tanpa password, lalu ulangi skrip ini.'
  exit 1
fi
echo "Ada $(grep -cE '^(ssh-|ecdsa-|sk-)' "$KUNCI") key."
chmod 700 "$(dirname "$KUNCI")"; chmod 600 "$KUNCI"; chown -R "$PENGGUNA": "$(dirname "$KUNCI")"

if [ "${1:-}" != "--yakin" ]; then
  echo
  echo 'Pastikan kamu SUDAH berhasil login pakai key (tanpa ditanya password server).'
  read -r -p 'Sudah? Ketik ya untuk lanjut: ' JAWAB
  [ "$JAWAB" = ya ] || { echo 'Dibatalkan, tidak ada yang diubah.'; exit 1; }
fi

echo '== 2. Matikan login password dan root'
# Nama 00- supaya dibaca sebelum 50-cloud-init.conf (di sshd, nilai pertama yang menang).
cat > /etc/ssh/sshd_config.d/00-kunci.conf <<CONF
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
PubkeyAuthentication yes
MaxAuthTries 4
CONF
sshd -t
systemctl restart ssh 2>/dev/null || systemctl restart sshd
sshd -T 2>/dev/null | grep -E '^(passwordauthentication|permitrootlogin) '

echo '== 3. fail2ban'
command -v fail2ban-client >/dev/null || { apt-get update -qq && apt-get install -y fail2ban; }
cat > /etc/fail2ban/jail.d/ssh-kantor.conf <<CONF
[sshd]
enabled = true
backend = systemd
maxretry = 5
findtime = 10m
bantime = 1h
CONF
systemctl enable --now fail2ban >/dev/null
systemctl restart fail2ban
sleep 2
fail2ban-client status sshd | sed -n '1,4p' || true

echo
echo 'Selesai. JANGAN tutup jendela ini dulu: buka terminal baru dan tes login sekali lagi.'
echo 'Kalau terkunci, masuk lewat Console di panel IDCloudHost lalu: sudo rm /etc/ssh/sshd_config.d/00-kunci.conf && sudo systemctl restart ssh'
