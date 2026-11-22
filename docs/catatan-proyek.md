# Catatan proyek AI Virtual Office

Rangkuman keputusan, riwayat masalah, dan hal yang belum dites, supaya sesi Claude di akun lain bisa langsung melanjutkan.
Aturan wajib dan susunan kode ada di `CLAUDE.md`; file ini melengkapinya. Ditulis 10 Nov 2026.

## Ringkas
- Channel YouTube **Brain Bites Facts** (@brainbites60s): Shorts fakta unik, bahasa Inggris, target penonton global. Kategori Education, bukan konten anak.
- Tujuan: monetisasi YPP jalur Shorts (1.000 subscriber + 10 juta views Shorts dalam 90 hari). Risiko utama penolakan adalah kebijakan "inauthentic content". Karena itu setiap video tetap ditinjau Bos dan harus punya sudut cerita sendiri.
- Target 2-3 video per hari. Jatah ide harian dibatasi `MAKS_IDE_PER_HARI` (per hari WIB).
- Narasi menyebut "Brain Bites" (`CHANNEL_SEBUTAN`). Logo pixel ada di `remotion/public/merek/`.

## Infrastruktur
- VPS IDCloudHost (prabayar), Ubuntu 24.04, 2 CPU / 4 GB / 30 GB. User login sudo `bytex-id`, aplikasi berjalan sebagai user `studio`.
- Dashboard: https://bytex-office.duckdns.org (DuckDNS gratis + Caddy). Port 3000 ditutup. ufw hanya membuka OpenSSH/80/443. Login lewat halaman `/masuk` (cookie bertanda tangan, kunci 15 menit setelah 5 kali salah).
- SSH hanya dengan kunci (`deploy/kunci-ssh.sh`, fail2ban aktif). Kalau terkunci, pakai Console IDCloudHost lalu hapus `/etc/ssh/sshd_config.d/00-kunci.conf`.
- Update: push ke `main`, lalu di server jalankan `sudo office-update`. Server hanya untuk membaca log.
- Akun Claude di server: login CLI sebagai user `studio`. `sudo` tidak menemukan `claude` di PATH, jadi pakai lokasi lengkap dan jalankan dari folder milik studio (dari `/home/bytex-id` muncul tawaran "perbaiki settings" yang tidak perlu). Untuk pindah akun:
  1. `sudo -u studio -H bash -c 'cd ~ && ~/.local/bin/claude'`
  2. `/logout`, lalu `/login`, buka link di browser yang login ke akun tujuan, dan tempel kodenya.
  3. Cek dengan `sudo -u studio -H bash -c 'cd ~ && ~/.local/bin/claude -p "halo"'`.
  4. Akun baru wajib menyetujui dua hal sekali sebelum `manajer@riset|produksi|analis` bisa jalan (kalau tidak, layanan berputar `activating auto-restart`; lihat `sudo journalctl -u manajer@riset -n 20`):
     - trust folder: `sudo -u studio -H bash -c 'cd /opt/ai-virtual-office/kantor/NAMA && ~/.local/bin/claude'`, pilih Yes, lalu `/exit` (untuk riset, produksi, analis);
     - Remote Control: hentikan layanan, jalankan `... && ~/.local/bin/claude remote-control --name "Manajer riset"`, jawab `y`, lalu Ctrl+C.
  5. `sudo systemctl restart ai-virtual-office manajer@riset manajer@produksi manajer@analis`.
  - 21 Nov 2026: pindah ke akun Bytex Studio Lab (akun lama kena limit). Manajer ternyata sudah lama gagal (restart counter >57.000) karena trust folder belum disetujui.
- Fitur "Connect Claude" di dashboard sengaja tidak dibuat. Alasannya: siapa pun yang berhasil masuk ke dashboard akan bisa mengganti akun yang menjalankan agen.
- ElevenLabs dibeli lewat aplikasi iOS. Langganan dikelola di Apple ID dan tidak bisa top-up. Kunci API diketik pemilik di `.env` server.
- Sejak 21 Nov 2026: swap 4 GB (`/swapfile`, tercatat di fstab), Docker dari apt, dan container `kokoro` (`--memory 1.5g`, hanya `127.0.0.1:8880`).
- Pelajaran 21 Nov: `/tmp` penuh 12 GB oleh bundle Remotion dan folder `studio-*` sisa restart. Menghapusnya manual ikut membuang bundle yang sedang dipakai, sehingga VID-74 dan VID-75 gagal render sampai `sudo systemctl restart ai-virtual-office`. Sekarang `src/bersih-tmp.ts` membersihkan saat server mulai dan bundle yang hilang dibuat ulang sendiri.

## YouTube
- Disambungkan lewat dashboard (OAuth Web application, redirect `PUBLIC_URL/api/youtube/kembali`). Aplikasi OAuth berstatus "In production", jadi token tidak mati setelah 7 hari.
- Audit YouTube API Services diajukan 23 Okt 2026 dan dinyatakan "in review" oleh Google pada 24 Okt. Selama belum disetujui, unggahan terkunci private dan pemilik membukanya manual di Studio. Bahan audit ada di `docs/audit-youtube/`.
- Alur unggah: video diunggah private, lalu tahap `cekyt` menunggu pemrosesan dan cek hak cipta. Setelah itu baru dibuka public atau dijadwalkan.
- Deskripsi tidak memakai baris "AI voice", dan `containsSyntheticMedia=false` (keputusan pemilik 23 Okt).
- Analitik retensi (`src/agen/retensi.ts`) memerlukan YouTube Analytics API aktif di Google Cloud dan penyambungan ulang.
- Kartu Subscriber di dashboard membaca `channels.list` dan menyimpan riwayat harian ke tabel `channel_harian`.

## Format konten (keputusan pemilik)
- **Satu format saja: cerita pilihan** (31 Okt 2026). Tipografi dan Bedah Topik dihapus dari jadwal dan dashboard. Renderer lamanya hanya dipertahankan untuk merender video lama.
- Alur cerita: hook di frame 0 (taruhan + waktu), penonton jadi tokoh ("you") dengan HUD waktu/tempat, momen keputusan (layar tebakan A/B), jawaban menurut sumber, twist, lalu penutup yang mengajak komentar.
- Setiap video adalah satu cerita utuh, tanpa serial atau episode. Topiknya fakta unik apa saja: sains, tubuh, angkasa, hewan, alam, teknologi, sejarah.
- Durasi 60-90 detik total.
- Referensi (TikTok explainer, cerita interaktif, Lembur dll): tiru tekniknya saja, jangan konten, seni, nama, atau mereknya.
- Jadwal otomatis yang tersisa hanya "Cari topik cerita pilihan" pukul 07:00 WIB. Ringkasan harian dan laporan mingguan dihapus (31 Okt).

## Visual
- Aset tidak boleh dibuat tangan. Pelukis (Laras) menggambar SVG baru per shot dari kolom `visual` naskah. Cache gambar disimpan di `data/lukisan/<id>.json` dan dihapus saat Bos menolak video.
- Pelajaran:
  - "Latar hitam" ternyata bug id bertanda kutip tunggal yang membuat gradien hilang (diperbaiki, dan `perbaikiId` juga memperbaiki saat render). Ukur warna piksel dulu sebelum menyalahkan agen.
  - Isi bentuk (misalnya daratan di bola bumi) wajib memakai clipPath.
  - Kesalahan posisi (label terpotong, label menabrak subtitle/HUD/penghitung) diperbaiki dengan jaring pengaman di renderer, bukan dengan memanggil Claude lagi.
- Pemilik ingin palet terang dan bervariasi, tanpa animasi yang menumpuk atau kesan "AI slop", dengan transisi crossfade yang halus.
- Image/video generation dan fal.ai tidak dipakai.

## Audio
- Sejak 21 Nov 2026 narasi memakai **Kokoro** di VPS (gratis, tanpa kuota), narator `am_fenrir` yang dipilih pemilik dari uji dengar. Kredit ElevenLabs habis dan tidak bisa top-up. Kokoro tidak membaca audio tag; dari arahan suara hanya tanda baca dan jeda dramatisnya yang dipakai.
- Perbandingan VID-76 (Kokoro sekali jalan) dengan video ElevenLabs lama (21 Nov): Kokoro sekitar 12% lebih cepat (sekitar 2,8 vs 2,5 kata/detik) dan jedanya pendek (16 vs 29 jeda di atas 0,35 detik, porsi bicara 58% vs 47%), loudness sama (-14 LUFS). Satu angka ("1965") membuat waktu subtitle seluruh video disebar rata. Sejak itu narasi Kokoro dibuat per kalimat/frasa (`susunSegmen`, `buatNarasiKokoro`): jeda sisipan titik 0,24 s, tanya 0,32, titik-titik 0,42, titik dua 0,18, ganti shot +0,08 (terdengar sekitar 0,2 s lebih panjang; setelan awal 0,38 terlalu lama di video uji 21 Nov: 22 jeda di atas 0,6 s vs 5 di ElevenLabs); tempo hook 1, cerita 0,97, keputusan 0,92, twist 0,94; senyap bawaan tiap potongan dipotong; pencocokan kata menyambung lagi sesudah kata yang ucapannya beda (angka), jadi hanya kata itu yang diperkirakan.
- ElevenLabs (`eleven_v4` dengan tag emosi dari `arahan-suara.ts`, cadangan `multilingual_v2`) tetap ada lewat `SUARA_LEWAT=elevenlabs`. Penutup tidak boleh datar.
- Musik latar kecil, efek sedang. Gunakan nilai di `remotion/efek.ts`, jangan menulis angka volume baru.
- Loudness -14 LUFS dengan gain tetap + limiter (`dsp.batasPuncak`), karena loudnorm linear diam-diam jatuh ke mode dinamis.
- Pustaka suara: efek dari Freesound CC0 dan ElevenLabs (sekali buat, bukan per video), musik dari ElevenLabs Music atau unggahan Bos. YouTube Audio Library tidak boleh di-scrape.
- Claude tidak bisa mendengar audio, jadi andalkan telinga pemilik untuk menilai warna suara.

## Fakta dan QC
- Riset: setiap fakta memerlukan minimal 2 situs, harus sesuai judul, dan ditulis dengan konteks kapan/di mana.
- Naskah hanya memakai fakta riset. Kode memeriksa tahun di HUD dan angka penghitung.
- Cek isi (Tari) dijalankan sebelum suara dan Pelukis bekerja, dan hasilnya dipakai ulang oleh QC akhir. Jatah tulis ulang 1 kali. Revisi bersifat terarah: naskah lama dikirim dan yang diubah sekecil mungkin.
- Fakta yang tetap salah menghentikan video ("Fakta tidak valid"). Tombol "Coba lagi" setelah itu menulis ulang naskah dengan catatan QC.

## Hemat kuota Claude
- Satu video pernah memakan sekitar 35% limit. Penyebab terbesarnya, `claude -p` mengirim system prompt bawaan + semua definisi tool (sekitar 39,5 ribu token per panggilan).
- Sekarang mode hemat (`CLAUDE_CLI_HEMAT`) memakai system prompt sendiri, tanpa tool, dan `--strict-mcp-config` (sekitar 5,4 ribu token).
- Tugas ringan (arahan suara, paket, QC visual, judul tim) memakai model ringan `CLAUDE_CLI_MODEL_RINGAN`.
- Prinsip: cegah kerja ulang (cek sebelum suara/gambar, cache Pelukis, jaring pengaman di kode) daripada menambah percobaan ulang.

## Fitur lain
- Kantor live `/kantor`: gedung pixel yang digambar kode, karakter chibi per agen, status nyata, dan obrolan dari template (tanpa kuota AI).
- Menu Tim: ganti nama/rupa pekerja dan rekrut pekerja berbasis instruksi (maks 4, hanya mengubah teks, ada uji coba).
- Repliz (tahap sosmed) hanya aktif kalau kuncinya diisi. Sejauh ini baru dites dengan server palsu.
- Tombol "Tarik & buat ulang" untuk video terjadwal tidak memakai jatah ide.

## Status terakhir (21 Nov 2026 malam)
- 22 Nov: VID-78 "You eat a bag of carrots daily for a month" (simulasi keadaan, HUD hari berjalan, perubahan tubuh terlihat) mendapat 1.000+ views dalam sehari, video lain puluhan. Pola "simulasi" ditambahkan ke prompt naskah (`naskah-cerita.ts`) dan riset terjadwal (`kantor/jadwal/riset.md`, `kantor/riset/CLAUDE.md`), diundi per topik di `src/jadwal.ts` (`POLA_SIMULASI`, bawaan 0.75: sekitar 3 dari 4 topik simulasi, sisanya bebas acak).
- Server di `6f16525` setelah `sudo office-update` (cek: `sudo git -C /opt/ai-virtual-office log -1 --oneline`). Akun Claude di server: Bytex Studio Lab.
- Narasi: Kokoro `am_fenrir` per kalimat. Video uji kedua (lift jatuh, Chicago 2018) sudah setara ElevenLabs dalam tempo dan porsi bicara; jeda kalimat masih 0,55-0,75 s, lalu dipersingkat di `6f16525` (belum diukur ulang).
- Cara mengukur: unduh video dari Meja Bos, bandingkan dengan video ElevenLabs lama (porsi bicara, jumlah jeda di atas 0,35 dan 0,6 detik, loudness). Target: porsi bicara sekitar 47%, jeda kalimat 0,4-0,55 s, sekitar 5 jeda di atas 0,6 s per video 65 detik.
- Temuan yang belum dikerjakan: HUD jam statis "0.0 SEC" di shot lift (aturan HUD naskah perlu melarang jam yang tidak bergerak); dinamika Kokoro lebih datar (12 vs 14 dB, batas model).
- Kokoro hanya diuji dengan satu narator; dua suara (kutipan tokoh) dengan Kokoro belum pernah muncul di video nyata.

## Belum dites di produksi
- Kokoro dalam video penuh: sinkron subtitle, durasi 60-90 detik, dan dua suara (uji 21 Nov baru lewat curl).
- Tombol efek dan musik ElevenLabs di Pustaka (biaya kredit nyata belum dicek).
- Analitik retensi setelah YouTube disambung ulang.
- Dua suara (kutipan tokoh) dalam pemakaian nyata.
- Repliz dengan akun asli.
- Pemakaian limit per video setelah mode hemat (pemilik diminta melaporkannya).

## Rencana yang ditunda
- Transisi dan animasi yang lebih halus.
- Desain ulang maskot.
- Cloudflare Tunnel + Access sebagai pengganti login dashboard (opsional).
