# AI Virtual Office (Brain Bites Facts)

Pipeline YouTube Shorts otomatis untuk channel **Brain Bites Facts** (@brainbites60s, konten bahasa Inggris, target global).
Pemilik: Pizskuy. Kode, komentar, dan pesan commit memakai Bahasa Indonesia.

## Alur kerja
- Edit di laptop (folder ini) → commit → `git push origin main` → di server jalankan `sudo office-update`.
- Server: VPS `/opt/ai-virtual-office`, service `ai-virtual-office`, dashboard https://bytex-office.duckdns.org.
- Server hanya untuk baca log. Jangan mengedit file di sana. Deploy key server tetap read-only. File satpam tetap milik root.
- Cek tipe sebelum commit: `npx tsc --noEmit -p .`
  - Server memasang paket dengan `--omit=dev`, jadi `tsc` langsung di `/opt` menampilkan ribuan error palsu. Kalau harus cek di server, salin ke folder sementara tanpa `.env`/`rahasia`/`data`, `npm ci --ignore-scripts`, lalu `npx tsc`, dan hapus lagi.

Riwayat keputusan, pelajaran, dan hal yang belum dites: `docs/catatan-proyek.md`.

## Susunan
- `src/server.ts`: dashboard Express + orchestrator. Tahap: riset → naskah → suara → ilustrasi → animasi → qc → paket → bos → youtube → cekyt → sosmed (`src/orchestrator.ts`).
- `src/agen/`: satu agen per tahap. Format cerita: `naskah-cerita.ts` (Sekar) dan `pelukis.ts` (Laras, menggambar SVG per shot).
- `src/claude.ts`: `tanyaClaude` dengan `CLAUDE_MODE=cli` (`claude -p`, login Pro/Max) atau `api`. Effort per panggilan: `EFFORT_NASKAH` dan `EFFORT_PELUKIS` bawaannya high.
- `remotion/cerita/`: komposisi `Cerita` 1080x1920 @30fps.
  - `Cerita.tsx`: garis waktu, HUD, subtitle, layar tebakan, penghitung.
  - `Lukisan.tsx`: menggerakkan SVG Pelukis lewat atribut data-masuk, data-kata, data-hilang, data-gerak, data-pusat.
  - `Set.tsx` dan `Ruang.tsx`: set bawaan, hanya cadangan.
  - `Boneka.tsx`: tokoh.
- `src/agen/suara.ts`: narasi. `SUARA_LEWAT=kokoro` (sejak 21 Nov 2026, kredit ElevenLabs habis) memakai `src/agen/kokoro.ts`: container Docker `kokoro` di VPS, `127.0.0.1:8880`, narator `am_fenrir`, dipasang dengan `deploy/pasang-kokoro.sh`. ElevenLabs tetap ada; kalau kreditnya habis, otomatis pindah ke Kokoro.
- `src/pustaka-suara.ts`: efek dan musik (Freesound + ElevenLabs). Pipeline hanya memakai stok tersimpan, ElevenLabs dipanggil dari tombol Pustaka saja.
- `src/agen/dua-suara.ts`: suara tokoh dalam kutipan (ElevenLabs atau Kokoro).
- `src/bersih-tmp.ts`: saat server mulai, hapus sisa bundle Remotion dan folder sementara di /tmp. Jangan menghapus /tmp manual selagi layanan jalan; bundle aktif ikut terhapus (render gagal sampai dibuat ulang).
- `src/agen/retensi.ts`: YouTube Analytics.
- Render uji di laptop/server: `npx remotion render remotion/index.ts Cerita out.mp4 --props=props.json --public-dir=remotion/public --gl=angle`

## Aturan pemilik (wajib)
- **Aset:** jangan membuat latar atau aset gambar buatan tangan di renderer. Agen (Pelukis) yang menggambar aset baru untuk setiap video, supaya tiap video berbeda. Perbaiki prompt dan kosakata animasi Pelukis, bukan menambah gambar jadi.
- **Durasi:** minimal 60 detik dan maksimal 90 detik total, termasuk jeda tebakan dan penutup (keputusan pemilik 28 Okt 2026). Tahap Suara mengembalikan naskah di luar rentang ini.
- **Fakta:** hanya dari riset bersumber (minimal 2 situs). QC memeriksa ulang.
- **Referensi:** tiru tekniknya saja, jangan konten atau merek dari video referensi (Lembur, TikTok dll).
- **Kunci dan rahasia:** jangan pernah meminta atau menulis rahasia (.env, `rahasia/`, token DuckDNS, client secret, kunci SSH). Pemilik mengetiknya sendiri di server.
- **Layanan yang tidak dipakai:** fal.ai tidak dipakai. Image/video generation dilewati. YouTube Audio Library tidak boleh di-scrape.
- **Bos:** setiap video tetap disetujui Bos di dashboard sebelum tayang.
- **Commit:** author `Pizskuy <pizskuyliving@gmail.com>`. Jangan menulis nama atau versi model di file repo.

## Status terakhir (28 Okt 2026)
- Format satu-satunya adalah cerita pilihan: hook, cerita, keputusan, jawaban, twist. Tipografi dan Bedah Topik dihapus dari jadwal dan dashboard (31 Okt 2026); kode render lamanya hanya untuk video lama.
- Setiap shot sekarang digambar oleh Pelukis dari kolom `visual` naskah. Kolom `angka` menampilkan penghitung besar.
- Sudah diuji 3 shot dan berhasil (sekitar 4,5 menit untuk menggambar 3 shot).
- Belum diuji di produksi:
  - video penuh dari Pelukis;
  - tombol efek dan musik ElevenLabs di Pustaka;
  - analitik setelah YouTube disambung ulang;
  - dua suara dalam pemakaian nyata.
- Dashboard punya tombol "Tarik & buat ulang" untuk video terjadwal: video dihapus dari YouTube lalu naskahnya dibuat ulang. Tombol ini tidak memakai jatah ide.
