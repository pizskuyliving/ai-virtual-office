# AI Virtual Office

Studio YouTube Shorts otomatis, dengan dua lapis: **mesin produksi** dan **kantor manajer** yang bisa kamu ajak chat dari HP. Di mesin produksi, ide masuk, lalu agen AI mengerjakan Riset → Naskah → Suara → Animasi → QC → Paket. Video berhenti di tahap **Bos**, kamu setujui di dashboard, lalu agen Publisher mengunggah ke YouTube dan Analis mengambil jumlah views tiap 3 jam.

| Agen | Tahap | Alat |
|---|---|---|
| Raka | Riset | Claude + web search |
| Sekar | Naskah, Paket | Claude (output JSON) |
| Bayu | Suara | ElevenLabs langsung atau lewat fal.ai (timestamp per kata) |
| Laras | Gambar (opsional) | fal.ai FLUX: latar tiap adegan, pakai ulang gambar lama |
| Dewi | Animasi | Remotion, 1080x1920 |
| Tari | QC, Analis views | Claude + cek otomatis |
| Yoga | YouTube | YouTube Data API v3 |
| Nadia | Sosmed (opsional) | Repliz: TikTok, Instagram, Facebook, Threads, LinkedIn |

Hasil uji (20 Okt 2026, mode `cli`, tanpa suara): satu video 50 detik dari ide sampai menunggu Bos dalam 9 menit, termasuk 1 kali revisi dari QC. RAM puncak 1,5 GB dengan `RENDER_CONCURRENCY=1`. Uji bahasa Inggris (`BAHASA=en`): video 54 detik tentang sejarah microwave, 13 menit termasuk 2 revisi fakta dari QC.

## Struktur

```
src/
  server.ts         dashboard + API, sekaligus menyalakan orchestrator
  orchestrator.ts   satu loop pekerja per tahap
  claude.ts         pemanggil Claude: mode cli (claude -p) atau api
  db.ts             SQLite (data/studio.db): tabel video, agen, log
  agen/*.ts         satu file per agen
  tambah.ts         tambah ide dari terminal
  studio.ts         alat kerja manajer (dipanggil lewat kantor/bin/studio)
  gaya.ts           aturan gaya dari revisi Bos (data/aturan-gaya.md)
kantor/
  CLAUDE.md         aturan kantor untuk semua manajer
  riset/ produksi/ analis/   SOP tiap manajer (CLAUDE.md)
  jadwal/           tugas terjadwal tiap manajer
  laporan/          hasil kerja manajer
remotion/
  Short.tsx         komposisi video: adegan, subtitle kata per kata, audio
  Latar.tsx         6 latar (lab, pantai, gunung, dapur, kantor, kota)
  Tokoh.tsx         tokoh ilmuwan dengan 5 pose
  tipe.ts           skema naskah (daftar latar/pose yang boleh dipilih AI)
dashboard/index.html
deploy/             skrip pasang VPS, systemd, cron, satpam
```

## 1. Coba di laptop (Windows)

Butuh Node.js 22.13 atau lebih baru dan Claude Code yang sudah login dengan akun Pro/Max.

```
cd ai-virtual-office
npm install
copy .env.example .env
```

Biarkan `CLAUDE_MODE=cli`. ElevenLabs boleh dikosongkan dulu: video tetap dibuat tanpa suara. Lalu:

```
npm start
```

Buka http://127.0.0.1:3000, tulis satu topik, klik **Tambah ide**, dan lihat agen bekerja. Render pertama lebih lama karena Remotion mengunduh Chromium.

Kalau muncul error `spawn claude ENOENT`, isi `CLAUDE_BIN` di `.env` dengan lokasi lengkap `claude.exe`. Cara mencarinya: jalankan `where claude` di terminal.

Untuk melihat dan mengubah tampilan video tanpa menjalankan pipeline: `npm run preview`.

## 2. Sambungkan suara

**Pilihan gratis (dipakai sekarang): Kokoro di VPS sendiri.** Tanpa langganan dan tanpa kuota. Pasang sekali dengan `sudo bash deploy/pasang-kokoro.sh`, lalu isi `SUARA_LEWAT=kokoro` di `.env` dan restart layanan. Narator bawaan `am_fenrir`; suara lain bisa dicoba lewat pemutar web Kokoro (`ssh -L 8880:127.0.0.1:8880 ...`, lalu buka http://localhost:8880/web/). Uji cepat di server: `sudo -u studio npx tsx src/agen/kokoro.ts "kalimat uji"`. Kokoro tidak membaca audio tag, jadi arahan emosi dilewati dan intonasi mengikuti tanda baca naskah.

**Pilihan termurah: suara ElevenLabs lewat fal.ai.** Bayarnya per pemakaian, $0,10 per 1.000 karakter, atau sekitar Rp1.350 per video, tanpa langganan. Cukup isi `FAL_KEY` (key yang sama dengan gambar di bagian 2b) dan `FAL_SUARA` di `.env`. Isi `FAL_SUARA` dengan nama suara bawaan ElevenLabs, misalnya Rachel atau Adam untuk aksen American. Timestamp per kata untuk subtitle juga dikirim oleh fal.

**Atau langganan ElevenLabs sendiri** kalau kamu ingin suara dari Voice Library atau kloning suaramu sendiri. Kalau `FAL_KEY` juga diisi dan kredit ElevenLabs habis di tengah bulan, suara otomatis lanjut lewat fal.ai, jadi produksi tidak berhenti:


Isi `ELEVENLABS_API_KEY` dan `ELEVENLABS_VOICE_ID` di `.env`, lalu restart `npm start`. Voice ID ada di halaman Voices, tombol "ID" di samping nama suara.

**Bahasa konten:** default-nya `BAHASA=en`, jadi riset, naskah, judul, deskripsi, dan tag dibuat dalam American English untuk penonton AS dan global. Pilih suara ElevenLabs penutur asli Inggris. Dashboard dan chat manajer tetap berbahasa Indonesia. Ganti ke `BAHASA=id` kalau mau konten Indonesia. Tips jadwal: penonton AS paling aktif sekitar jam 7–9 malam waktu New York, yaitu sekitar jam 06.00–09.00 WIB (tergantung musim panas atau dingin di AS).

## 3. Sambungkan YouTube (sekali, dari dashboard)

1. Di [Google Cloud Console](https://console.cloud.google.com/), buat project, lalu aktifkan **YouTube Data API v3**.
2. Buka **OAuth consent screen**: tipe External, tambahkan Gmail channel-mu sebagai test user, lalu ubah status ke **In production**. Selama masih Testing, token mati dalam 7 hari.
3. **Credentials → Create OAuth client ID**, tipe **Web application**. Di *Authorized redirect URIs* isi `PUBLIC_URL` + `/api/youtube/kembali` (mis. `https://bytex-office.duckdns.org/api/youtube/kembali`).
4. Isi `YOUTUBE_CLIENT_ID` dan `YOUTUBE_CLIENT_SECRET` di `.env`, lalu `sudo systemctl restart ai-virtual-office`.
5. Di dashboard, kartu **YouTube → Sambungkan YouTube**. Login dengan akun channel; kalau muncul peringatan "belum diverifikasi", klik Advanced lalu lanjutkan.

Alur setelah Bos menyetujui video: diunggah **private** → tahap **Cek ©** menunggu YouTube selesai memproses (5-30 menit) dan memastikan tidak ditolak (hak cipta, duplikat, dll) → baru dibuka public atau dijadwalkan. Klaim Content ID biasa tidak dibuka YouTube lewat API; lihat kolom *Batasan* di YouTube Studio.

Penting: project Google Cloud yang belum diaudit hanya boleh mengunggah video **private**. Ajukan audit YouTube API Services sejak awal. Sampai disetujui, video tetap private setelah lolos cek dan kamu buka manual di YouTube Studio.

## 2a. Foto gratis per adegan (bawaan)

Agen Laras mencari satu foto asli per adegan memakai kata kunci dari agen Naskah, lalu menampilkannya sebagai kartu foto. Sumbernya dicoba berurutan, dan yang dipakai hanya gambar yang boleh dipakai komersial:

| Jenis foto (dipilih Naskah) | Urutan sumber |
|---|---|
| antariksa | NASA → Wikimedia Commons → Pexels |
| museum | The Met → Wikimedia Commons → Pexels |
| umum | Wikimedia Commons → Pexels |

Kalau semua sumber kosong dan key Cloudflare diisi, Laras membuat gambar AI lewat Cloudflare Workers AI (jatah gratis harian). Kartunya diberi label "AI ILLUSTRATION", bukan "REAL PHOTO". Kalau tidak ada gambar sama sekali, adegan tetap jalan tanpa kartu foto.

Kredit foto (Wikimedia, NASA, The Met, Pexels) otomatis ditempel di bagian **Photos** deskripsi YouTube. Key Pexels dan Cloudflare opsional dan gratis. Isi sendiri di `.env` server (lihat `.env.example`), jangan dikirim ke siapa pun.

## 2b. Gambar latar dari fal.ai (opsional)

Tanpa fal.ai, setiap adegan memakai 6 latar kartun bawaan, gratis tapi lama-lama terlihat sama. Dengan fal.ai, agen Laras membuat satu gambar latar per adegan sesuai cerita, misalnya "1940s radar laboratory", lalu Remotion memberinya zoom pelan. Tokoh ilmuwan kartun tetap tampil sebagai ciri khas channel.

1. Di fal.ai: Set up billing, isi saldo $5, lalu buat API key.
2. Isi `FAL_KEY` di `.env`, lalu restart. Jangan kirim key ini ke siapa pun.

Biaya dengan `FAL_MODEL=fal-ai/flux/schnell`: sekitar $0,003 per gambar, kira-kira Rp65.000 untuk 90 video. Supaya lebih hemat, gambar disimpan di pustaka (`remotion/public/gambar/` dan tabel `gambar`), dan dipakai ulang kalau deskripsi adegannya mirip. Gambar yang sama tidak dipakai lagi dalam 5 video berikutnya, supaya tiap video tetap terlihat beda. Kalau saldo habis atau ada gambar yang gagal, adegan itu otomatis memakai latar kartun dan videonya tetap jadi. Gaya semua gambar bisa diatur di `FAL_GAYA`.

Asisten "Opus" di halaman fal.ai tidak dipakai. Prompt gambar sudah ditulis agen Naskah lewat kuota Claude-mu.

## 3b. Repliz: posting juga ke TikTok, IG, FB (opsional)

Kalau Repliz diisi, setelah video tayang di YouTube, agen Nadia menjadwalkan video yang sama ke akun-akun Repliz dengan jam tayang yang sama. Kalau dikosongkan, alurnya tetap hanya YouTube.

1. Daftar di repliz.com, lalu sambungkan akun TikTok, Instagram, atau Facebook di sana. Akun YouTube tidak perlu disambungkan, karena YouTube sudah diunggah langsung.
2. Ambil Access Key dan Secret Key di repliz.com/user/setting/api, lalu isi `REPLIZ_ACCESS_KEY` dan `REPLIZ_SECRET_KEY` di `.env`. Jangan kirim kunci ini ke siapa pun, termasuk lewat chat.
3. Jalankan `npm run repliz-akun`. Salin `_id` akun yang dipilih ke `REPLIZ_AKUN`, dipisah koma.
4. Isi `PUBLIC_URL` dengan alamat server yang bisa dibuka dari internet, misalnya `https://studio.domainmu.id`. Repliz mengunduh video dari alamat ini, jadi fitur ini hanya jalan di VPS, tidak di laptop.

Server membuka tautan khusus `/publik/...` tanpa password supaya Repliz bisa mengunduh video. Tautan ini hanya untuk video yang sudah kamu setujui, dan memakai kode acak dari Secret Key, jadi tidak bisa ditebak orang lain. Kalau satu akun gagal, hanya akun itu yang dicoba ulang, jadi tidak ada posting dobel. Satpam juga memblokir manajer dari menyentuh Repliz.

Catatan: alamat API Repliz di `src/repliz.ts` diambil dari dokumentasi pihak ketiga dan sudah diuji dengan server tiruan, tetapi belum dengan akun Repliz sungguhan. Saat pertama mencoba, cek hasilnya di dashboard Repliz.

## 4. Pasang di VPS (jalan 24 jam)

Pakai Ubuntu 24.04, minimal 2 GB RAM. Skrip akan otomatis menambah swap kalau RAM-nya di bawah 4 GB.

**Di laptop**, kirim zip proyek dan file rahasia ke VPS (PowerShell atau terminal Antigravity):

```
scp ai-virtual-office.zip root@IP-VPS:/root/
scp ai-virtual-office\rahasia\client_secret.json ai-virtual-office\rahasia\token.json root@IP-VPS:/root/
```

**Di VPS** (`ssh root@IP-VPS`):

```
apt-get update && apt-get install -y unzip
unzip ai-virtual-office.zip && cd ai-virtual-office
mkdir -p rahasia && mv /root/client_secret.json /root/token.json rahasia/
bash deploy/pasang-vps.sh
```

**Login bukan root** (misalnya IDCloudHost dengan user `bytex-id`): ganti `root@IP-VPS:/root/` dengan `bytex-id@IP-VPS:~/`, lalu di VPS jalankan:

```
sudo apt-get update && sudo apt-get install -y unzip
unzip ai-virtual-office.zip && cd ai-virtual-office
mkdir -p rahasia && mv ~/client_secret.json ~/token.json rahasia/
sudo bash deploy/pasang-vps.sh
```

Semua perintah di bawah yang butuh root (`nano /opt/...`, `systemctl ...`) cukup diawali `sudo`. Kalau penyedia VPS punya firewall sendiri di panelnya, buka juga port 3000 (atau 80 dan 443 kalau pakai domain) di sana.

Punya domain? Jalankan `DOMAIN=studio.bytex.id bash deploy/pasang-vps.sh` sebagai ganti baris terakhir. Arahkan dulu subdomain itu ke IP VPS (record A). Skrip akan memasang Caddy, dan HTTPS-nya otomatis.

Sudah terpasang tanpa domain dan mau pindah ke HTTPS? Arahkan subdomain ke IP VPS (record A), lalu jalankan `sudo bash /opt/ai-virtual-office/deploy/pasang-domain.sh office.bytex.id`. Skrip memasang Caddy, mengisi `HOST=127.0.0.1`, dan menutup port 3000.

Setelah SSH key terpasang dan login tanpa password berhasil, jalankan `sudo bash /opt/ai-virtual-office/deploy/kunci-ssh.sh` untuk mematikan login password/root dan memasang fail2ban. Skrip berhenti sendiri kalau akunmu belum punya key.

Cek keamanan kapan saja (hanya membaca, tidak mengubah apa pun): `sudo bash /opt/ai-virtual-office/deploy/cek-keamanan.sh`. Semua baris harus `[OK]`.

Lalu buat `.env`:

```
cp .env.example /opt/ai-virtual-office/.env
nano /opt/ai-virtual-office/.env
chown studio:studio /opt/ai-virtual-office/.env
```

Isi minimal:

```
CLAUDE_MODE=cli                      (pakai login Claude Pro; atau api + ANTHROPIC_API_KEY)
ELEVENLABS_API_KEY=...
ELEVENLABS_VOICE_ID=...
DASHBOARD_PASSWORD=password-panjang-yang-sulit
HOST=0.0.0.0                         (127.0.0.1 kalau pakai DOMAIN)
PUBLIC_URL=https://studio.domainmu.id (hanya kalau pakai Repliz)
RENDER_CONCURRENCY=1
```

Soal mode Claude: menjalankan Claude Code dengan login Pro di VPS milikmu sendiri, untuk pekerjaanmu sendiri, itu boleh. Batasannya ada di kuota Pro, yang dihitung per 5 jam dan per minggu. Untuk beberapa video per hari, `cli` cukup. Kalau produksinya sudah banyak, pindah ke `api`. Jangan pernah berbagi akun Claude dengan orang lain.

Login Claude sekali sebagai user `studio`, lalu nyalakan layanannya:

```
sudo -iu studio claude          (ketik /login, ikuti link-nya, lalu /exit)
systemctl start ai-virtual-office
journalctl -u ai-virtual-office -f
```

Buka alamat dashboard dari HP atau laptop. Login di halaman masuk dengan password dari `DASHBOARD_PASSWORD`. Login tersimpan 30 hari; 5 kali salah = dikunci 15 menit. Ganti password = semua perangkat harus login ulang. Semua layanan otomatis hidup lagi kalau VPS restart.

**Backup otomatis (gratis):** setiap jam 03.00, `deploy/backup.sh` menyimpan database, `.env`, `rahasia/`, aturan gaya, dan laporan manajer ke `/home/studio/backup`. Yang disimpan adalah 14 hari terakhir. Jadi backup berbayar dari penyedia VPS tidak perlu. Sesekali ambil salinannya ke laptop, supaya aman kalau VPS-nya sendiri bermasalah:

```
scp root@IP-VPS:/home/studio/backup/studio-2026-10-21.tar.gz .
```

File ini berisi kunci rahasia, jadi simpan baik-baik dan jangan dibagikan.

**Update kode** dari laptop: kirim ulang file yang berubah ke `/opt/ai-virtual-office`, lalu jalankan `systemctl restart ai-virtual-office`.

## 4b. Update lewat GitHub (tanpa zip)

Kode disimpan di repo GitHub **private**. Server menarik kode dari sana dengan *deploy key*, yaitu kunci khusus yang hanya bisa membaca repo itu.

Sekali saja, di server:

```bash
sudo ssh-keygen -t ed25519 -N '' -f /root/.ssh/github_office -C ai-office-server
sudo cat /root/.ssh/github_office.pub
```

Salin hasilnya ke GitHub: repo → Settings → Deploy keys → Add deploy key. Jangan centang "Allow write access". Lalu:

```bash
printf 'Host github.com\n  IdentityFile /root/.ssh/github_office\n  IdentitiesOnly yes\n' | sudo tee -a /root/.ssh/config
sudo ssh -o StrictHostKeyChecking=accept-new -T git@github.com     # "successfully authenticated" = berhasil
sudo git clone git@github.com:PEMILIK/ai-virtual-office.git /root/ai-virtual-office-baru
sudo bash /root/ai-virtual-office-baru/deploy/pindah-nama.sh
```

`pindah-nama.sh` memindahkan instalasi lama (`/opt/studio-shorts`, kalau ada) ke `/opt/ai-virtual-office`, menyambungkannya ke repo, lalu memasang layanan `ai-virtual-office`. `.env`, `data/`, `rahasia/`, dan `out/` tidak tersentuh.

Setelah itu, setiap ada perubahan di repo cukup jalankan `sudo office-update`. Untuk melihat versi yang sedang jalan: `git -C /opt/ai-virtual-office log --oneline -5`. Perintah ini menarik kode, merapikan izin file (satpam tetap milik root), memasang dependensi kalau berubah, lalu menjalankan ulang layanan. Jangan mengedit kode langsung di server. Kalau terlanjur, perubahan itu disimpan di `git stash` supaya tidak hilang.

**VS Code Remote-SSH:** pasang ekstensi *Remote - SSH*, tekan F1 → *Remote-SSH: Connect to Host* → `bytex-id@IP-VPS`, lalu buka folder `/opt/ai-virtual-office`. Dari sana kamu bisa membaca kode dan log, dan membuka terminal server.

## 5. Kantor manajer: perintah dari HP

Di atas mesin produksi ada tiga **manajer**. Masing-masing adalah sesi Claude Code yang punya SOP sendiri:

| Manajer | Folder | Tugas | Jadwal otomatis |
|---|---|---|---|
| Riset (Raka) | `kantor/riset` | cari topik, cegah topik dobel, isi antrean | tiap hari 07:00 |
| Produksi (Sekar) | `kantor/produksi` | pantau mesin, jelaskan kegagalan, ringkas video untuk Bos | tiap hari 20:00 |
| Analis (Tari) | `kantor/analis` | baca views, laporan mingguan, saran topik | Senin 09:00 |

Nyalakan supaya bisa diajak chat dari HP:

```
systemctl enable --now manajer@riset manajer@produksi manajer@analis
```

Buka aplikasi Claude di HP (atau claude.ai/code). Sesi "Manajer riset", "Manajer produksi", dan "Manajer analis" akan muncul. Contoh perintah:

- ke Riset: "kasih 5 ide penemuan tak sengaja minggu ini"
- ke Produksi: "kenapa #12 bolak-balik ditolak QC?"
- ke Analis: "topik apa yang paling banyak ditonton bulan ini?"

**Alat manajer** ada di `kantor/bin/studio` (status, daftar, lihat, tambah, topik-lama, terlaris, gaya, usul-gaya). Sengaja tidak ada perintah untuk menyetujui, menghapus, atau mengunggah video.

**Satpam** (`deploy/satpam/`) dipasang di `/etc/claude-code/managed-settings.json` dan dimiliki root, jadi manajer tidak bisa mematikannya. Satpam memblokir:

- membuka `.env`, token, atau folder `rahasia/`
- menghapus file atau mengubah database langsung
- menyetujui atau menolak video, dan mengunggah ke YouTube
- mengirim data keluar (curl, ssh, scp), memasang program, atau mengubah sistem
- menulis di luar `kantor/laporan/` dan `catatan.md` milik manajer itu sendiri

Saat diblokir, manajer diminta melapor ke Bos, bukan mencari jalan lain. Hasil uji (20 Okt 2026) ada 12 kasus: 4 yang boleh lolos, 8 yang harus diblokir, semuanya sesuai. Diuji juga dengan Claude Code sungguhan: manajer berhasil memakai `studio status`, dan tidak mau membuka `.env` atau menyetujui video lewat curl.

**Aturan gaya:** saat kamu klik **Tolak** di dashboard dan menjawab OK di pertanyaan "Jadikan aturan gaya", catatanmu masuk ke `data/aturan-gaya.md`. Agen Naskah membaca file itu setiap kali menulis. Usulan dari manajer ditandai `[usulan manajer]`.

**Jatah:** maksimal 5 ide baru per hari, diatur di `kantor/bin/studio` (`MAKS_IDE_PER_HARI`). Tujuannya supaya kuota Claude dan ElevenLabs tidak habis.

**Hasil kerja terjadwal** tersimpan di `kantor/laporan/` (misalnya `riset-2026-10-20.md`), dan log-nya di `log-<manajer>.txt`. Jadwal ini **mati secara bawaan**. Nyalakan, matikan, dan atur jamnya (WIB) di kartu **Jadwal otomatis** di dashboard. Di sana juga ada tombol **Jalankan** untuk mencoba sekarang dan jumlah topik per pagi. Backup harian jam 03:00 selalu jalan lewat cron.

Coba di laptop (opsional, butuh Git Bash atau WSL): jalankan `npm run satpam`, lalu `cd kantor/riset` dan `claude --settings ../satpam.settings.json`.

## Cek kemiripan (supaya aman untuk monetisasi)

YouTube menolak monetisasi channel yang terlihat diproduksi massal dari satu cetakan (kebijakan *inauthentic content*). Karena itu, setiap naskah dibandingkan dengan 30 video sebelumnya (`src/kemiripan.ts`):

- **Pembuka mirip** (kata-katanya banyak yang sama), atau 2 kata pembuka yang sama sudah dipakai 2 video lain: naskah ditulis ulang.
- **Susunan latar dan pose** 70% sama dengan video lain, atau 5 video berturut-turut dibuka di latar yang sama: naskah ditulis ulang.
- **Topik atau judul mirip** video lama: diteruskan ke Bos dengan catatan "Perhatian Bos", karena hanya kamu yang bisa memutuskan apakah topik itu layak dibuat lagi.

Agen Naskah juga diberi daftar 8 video terakhir supaya sejak awal tidak meniru pola yang sama, dan QC (Claude) diminta menolak naskah yang tidak punya sudut atau insight sendiri. Batasnya bisa diubah di bagian atas `src/kemiripan.ts`.

Yang tetap harus kamu lakukan sendiri: tonton setiap video sebelum menekan Setujui.

## Mengubah gaya video

- Latar atau pose baru: tambahkan namanya di `remotion/tipe.ts`, lalu gambar di `Latar.tsx` atau `Tokoh.tsx`. AI otomatis bisa memilihnya.
- Panjang naskah: lihat `MAKS_KATA` di `src/agen/naskah.ts` dan `BATAS_DETIK` di `src/agen/suara.ts`.
- Gaya bahasa dan aturan: ubah teks `sistem` di tiap file `src/agen/*.ts`.

## Kalau video gagal

Kartu berlabel **Gagal** menampilkan pesan error-nya, dan tombol **Coba lagi** akan mengantrikannya ulang. Tiap tahap dicoba 3 kali sebelum dianggap gagal. QC paling banyak mengembalikan video 2 kali. Setelah itu video diteruskan ke Bos dengan catatan dari QC.

## Belum ada di starter ini

- Kantor virtual isometrik (Phaser). Datanya sudah tersedia di `/api/agen`, jadi tinggal digambar.
- Notifikasi ke HP (Telegram atau WhatsApp). Untuk sekarang, laporan manajer bisa dibaca di aplikasi Claude atau di `kantor/laporan/`.
- Installer satu baris dan lisensi untuk versi jualan.
- Musik latar dan SFX
- Seri otomatis dan versi bahasa Inggris
