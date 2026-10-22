#!/usr/bin/env bash
# Pemeriksaan keamanan server (hanya membaca, tidak mengubah apa pun, tidak menampilkan isi .env):
#   sudo bash /opt/ai-virtual-office/deploy/cek-keamanan.sh
set -uo pipefail
APP=/opt/ai-virtual-office
if [ "$(id -u)" -ne 0 ]; then echo 'Jalankan dengan sudo.'; exit 1; fi

OK=0; AWAS=0
ok()   { echo "  [OK]    $*"; OK=$((OK+1)); }
awas() { echo "  [AWAS]  $*"; AWAS=$((AWAS+1)); }
info() { echo "  [info]  $*"; }
nilai() { grep -E "^$1=" "$APP/.env" 2>/dev/null | head -1 | cut -d= -f2-; }

echo '== Firewall'
if ufw status | grep -q 'Status: active'; then ok 'ufw aktif'; else awas 'ufw mati (sudo ufw enable)'; fi
LAIN=$(ufw status | awk 'NR>4 && $1!="" {print $1}' | grep -vE '^(OpenSSH|80/tcp|443/tcp|80|443|22/tcp|22)(\s|$)' | sort -u | tr '\n' ' ')
if [ -z "$LAIN" ]; then ok 'hanya SSH, 80, 443 yang dibuka'; else awas "port lain terbuka di ufw: $LAIN"; fi

echo '== Port yang mendengar dari luar'
LUAR=$(ss -Htlnp | awk '{print $4, $6}' | grep -vE '^(127\.|\[::1\]|::1)' | grep -vE ':(22|80|443) ' | grep -v 'systemd-resolve')
if [ -z "$LUAR" ]; then ok 'tidak ada layanan lain yang terbuka ke internet'; else awas "layanan mendengar di alamat publik:"; echo "$LUAR" | sed 's/^/          /'; fi
if ss -Htlnp | awk '{print $4}' | grep -qE '^127\.0\.0\.1:3000$'; then ok 'dashboard hanya di 127.0.0.1:3000 (lewat Caddy)'; else awas 'dashboard tidak di 127.0.0.1:3000 (cek HOST di .env)'; fi

echo '== SSH'
S=$(sshd -T 2>/dev/null)
[ "$(echo "$S" | awk '$1=="passwordauthentication"{print $2}')" = no ] && ok 'login password SSH mati' || awas 'login password SSH masih hidup (jalankan kunci-ssh.sh)'
[ "$(echo "$S" | awk '$1=="permitrootlogin"{print $2}')" = no ] && ok 'login root SSH mati' || awas 'login root SSH masih boleh'
[ "$(echo "$S" | awk '$1=="kbdinteractiveauthentication"{print $2}')" = no ] && ok 'keyboard-interactive mati' || awas 'keyboard-interactive masih hidup'
if systemctl is-active fail2ban >/dev/null; then
  ok 'fail2ban aktif'
  for j in sshd ai-office-masuk; do
    fail2ban-client status "$j" >/dev/null 2>&1 || { [ "$j" = sshd ] && awas "jail $j tidak ada"; [ "$j" = ai-office-masuk ] && awas "jail $j belum ada (jalankan sudo office-update)"; continue; }
    B=$(fail2ban-client status "$j" | awk -F': *' '/Currently banned/{print $2}')
    T=$(fail2ban-client status "$j" | awk -F': *' '/Total banned/{print $2}')
    info "jail $j: $B IP diblokir sekarang, $T total"
  done
else awas 'fail2ban tidak jalan'; fi
GAGAL=$(journalctl -u ssh --since '24 hours ago' 2>/dev/null | grep -cE 'Invalid user|Failed password|authentication failure')
info "percobaan login SSH gagal 24 jam terakhir: $GAGAL (normal kalau banyak: bot internet, semuanya ditolak)"

echo '== Akun'
ROOT_UID=$(awk -F: '$3==0 && $1!="root"{print $1}' /etc/passwd)
[ -z "$ROOT_UID" ] && ok 'hanya root yang punya UID 0' || awas "akun lain ber-UID 0: $ROOT_UID"
KOSONG=$(awk -F: '($2=="") {print $1}' /etc/shadow)
[ -z "$KOSONG" ] && ok 'tidak ada akun tanpa password' || awas "akun tanpa password: $KOSONG"
NOPASS=$(grep -rhsE '^[^#].*NOPASSWD' /etc/sudoers /etc/sudoers.d/ | grep -v '^Defaults')
[ -z "$NOPASS" ] && ok 'sudo selalu minta password' || awas "ada aturan sudo tanpa password: $NOPASS"
if id studio >/dev/null 2>&1; then
  id -nG studio | grep -qwE 'sudo|admin|wheel' && awas 'user studio (AI) punya sudo' || ok 'user studio (AI) tidak punya sudo'
fi
KEYS=$(cat /root/.ssh/authorized_keys 2>/dev/null | grep -cE '^(ssh-|ecdsa-|sk-)')
[ "${KEYS:-0}" -eq 0 ] && ok 'root tidak punya SSH key terpasang' || info "root punya $KEYS SSH key (biasanya dari penyedia VPS)"

echo '== File rahasia'
izin() { stat -c '%a %U' "$1" 2>/dev/null; }
[ -f "$APP/.env" ] && { I=$(izin "$APP/.env"); [[ "$I" == 600\ studio || "$I" == 640\ studio ]] && ok ".env hanya bisa dibaca studio ($I)" || awas ".env izinnya $I (seharusnya 600 studio; sudo office-update)"; }
for d in rahasia data; do [ -d "$APP/$d" ] && { I=$(izin "$APP/$d"); [[ "$I" == 700\ studio ]] && ok "$d/ tertutup ($I)" || awas "$d/ izinnya $I (seharusnya 700 studio; sudo office-update)"; }; done
SANDI=$(nilai DASHBOARD_PASSWORD)
[ ${#SANDI} -ge 16 ] && ok "password dashboard panjangnya ${#SANDI} karakter" || awas "password dashboard hanya ${#SANDI} karakter (minimal 16)"
unset SANDI
git -C "$APP" ls-files --error-unmatch .env >/dev/null 2>&1 && awas '.env ikut masuk git!' || ok '.env tidak ada di git'
[ "$(stat -c %U "$APP/deploy/satpam" 2>/dev/null)" = root ] && ok 'aturan satpam milik root' || awas 'folder satpam bukan milik root'
TULIS=$(find "$APP" -path "$APP/node_modules" -prune -o -perm -0002 -type f -print 2>/dev/null | head -5)
[ -z "$TULIS" ] && ok 'tidak ada file yang bisa diubah semua orang' || awas "file bisa diubah siapa saja: $TULIS"

echo '== Web (HTTPS)'
DOM=$(awk 'NF && $1 !~ /^#/ && $2=="{" {print $1; exit}' /etc/caddy/Caddyfile 2>/dev/null)
if [ -n "$DOM" ]; then
  H=$(curl -sS -o /dev/null -D - --max-time 15 "https://$DOM/" 2>/dev/null)
  echo "$H" | grep -qi '^strict-transport-security' && ok 'HSTS aktif' || awas 'HSTS tidak ada'
  echo "$H" | grep -qi '^x-frame-options\|^content-security-policy' && ok 'anti-clickjacking aktif' || awas 'tidak ada perlindungan clickjacking'
  echo "$H" | grep -qi '^x-powered-by' && awas 'header X-Powered-By masih bocor (sudo office-update)' || ok 'versi software tidak dibocorkan'
  K=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "https://$DOM/api/video")
  [ "$K" = 401 ] && ok 'API menolak tanpa login (401)' || awas "API tanpa login menjawab $K (seharusnya 401)"
  K=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 10 "http://$DOM/")
  [[ "$K" == 30?\ https://* ]] && ok 'http:// dialihkan ke https://' || awas "http:// tidak dialihkan ($K)"
  AKHIR=$(echo | openssl s_client -connect "$DOM:443" -servername "$DOM" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
  [ -n "$AKHIR" ] && ok "sertifikat berlaku sampai $AKHIR (diperbarui otomatis)" || awas 'sertifikat tidak terbaca'
else awas 'Caddy belum dipasang (pasang-domain.sh)'; fi

echo '== Update sistem'
dpkg -s unattended-upgrades >/dev/null 2>&1 && systemctl is-enabled unattended-upgrades >/dev/null 2>&1 && ok 'update keamanan otomatis aktif' || awas 'update keamanan otomatis mati (sudo apt install unattended-upgrades)'
N=$(apt-get -s -o Debug::NoLocking=1 upgrade 2>/dev/null | grep -c '^Inst.*-security')
[ "$N" -eq 0 ] && ok 'tidak ada update keamanan yang tertunda' || awas "$N update keamanan menunggu (sudo apt update && sudo apt upgrade)"
[ -f /var/run/reboot-required ] && awas 'server perlu restart untuk update kernel (sudo reboot)' || ok 'tidak perlu restart'

echo
echo "Hasil: $OK OK, $AWAS AWAS."
[ "$AWAS" -eq 0 ] && echo 'Bersih.' || echo 'Kirim screenshot bagian [AWAS] ke Claude.'
