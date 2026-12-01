# Juarez Discord Bot

Bot internal Discord untuk Cartel de Juàrez. Implementasi mengikuti `bot-Discord.md` di folder yang sama. Bot tidak terhubung ke database State Side/game server; data stats berasal dari screenshot yang dikirim pengguna.

## Fitur
- Prefix commands: `!cekic`, `!stats`, `!approve`, `!addrole`, `!tbrole`, `!help`, `!config`.
- RP name-pattern checker dengan hasil PASS / NOT MATCH / NEEDS REVIEW.
- OCR screenshot PNG/JPG/WEBP menggunakan Tesseract.js.
- Stats session persisten SQLite, warning clarification, Edit/Kirim/Close.
- Role checks berbasis ID, whitelist role management, audit log.
- DEV setup commands untuk role/channel/policy IDs.

## Requirements
- Node.js 20.11+ LTS (64-bit).
- Discord application + bot token.
- Bot diundang ke server dengan permission minimum di bawah.
- Windows CMD / PowerShell.

## Setup Windows CMD
Dari folder `Juarez-Discord-Bot`:

```bat
copy .env.example .env
notepad .env
npm install
npm run check
npm start
```

Isi `DISCORD_TOKEN` di file `.env`. Jangan kirim token ke chat, jangan commit `.env`, dan jangan taruh token di source code. Jika token pernah bocor, reset dari Discord Developer Portal.

Aktifkan **Message Content Intent** dan **Server Members Intent** pada Discord Developer Portal. Invite bot dengan scopes `bot` dan permission:
- View Channels
- Send Messages
- Read Message History
- Send Messages in Threads
- Embed Links
- Manage Roles

Jangan beri Administrator. Role bot harus berada di atas role APPROVE dan seluruh role whitelist yang akan dikelola.

## Konfigurasi awal
Isi ID yang sudah diketahui di `.env` atau jalankan command setup sebagai server owner / role DEV. Owner server selalu dapat menjalankan setup awal.

| Variable | Keterangan |
|---|---|
| `DISCORD_TOKEN` | Token bot (rahasia) |
| `GUILD_ID` | Opsional, batasi bot ke satu server |
| `DEV_ROLE_IDS` | ID role DEV, pisahkan koma |
| `LEADER_ROLE_IDS` | ID role LEADER, pisahkan koma |
| `REVIEWER_ROLE_IDS` | ID role REVIEWER, pisahkan koma |
| `JUAREZ_ROLE_ID` | ID role Cartel De Juàrez |
| `APPROVE_ROLE_ID` | ID role akses !stats |
| `MANAGED_ROLE_IDS` | Whitelist role untuk !addrole/!tbrole |
| `RESULT_CHANNEL_ID` | Channel hasil final |
| `MIN_LEVEL` | Minimum level faction; kosong berarti REVIEW sampai DEV mengatur nilai |
| `PRIVACY_HIDE_UCP` | true menyembunyikan UCP di embed |
| `SESSION_TIMEOUT_MINUTES` | Default 30 menit |
| `NAME_MODE` | review (default) atau strict |

Setup commands:
```
!setdevrole @role
!setreviewerrole @role
!setleaderrole @role
!setjuarezrole @role
!setapproverole @role
!setapprovers @role @role
!setmanagedroles @role @role
!setresultchannel #channel
!setminlevel 10
!setnamemode review
!config
```

ID role/channel bisa disalin dengan Developer Mode Discord aktif. Jangan isi ID contoh atau menebak ID.

## Commands
- `!cekic UCP | Character_Name`: hasil otomatis di channel yang sama.\n- `!overrideic @anggota PASS / MATCH | alasan`: staff yang berwenang dapat override hasil IC terakhir; alasan dan pelaku dicatat di audit log. Pola nama bisa diedit di `config/name-rules.json`. Nama bukan bukti identitas atau etnis nyata. Hasil ambigu masuk NEEDS REVIEW.
- `!approve @anggota`: hanya DEV/LEADER/REVIEWER terkonfigurasi atau owner. Member menerima role APPROVE.
- `!stats` + screenshot: hanya pemegang role APPROVE dan wajib dijalankan di thread yang dibuat anggota. Lampirkan gambar dalam pesan command yang sama.
- `!addrole @anggota @role` dan `!tbrole @anggota @role`: hanya pemegang role Cartel De Juàrez, target role harus ada di whitelist.
- `!help`: bantuan.

## Alur stats
1. Member membuat thread sendiri.
2. Kirim `!stats` dengan screenshot PNG/JPG/WEBP maksimal 8 MB.
3. Bot OCR dan mengirim tabel ke thread itu.
4. Tekan Edit untuk koreksi OCR. Tekan Isi Warning untuk melengkapi jenis warning dan tindakan yang diambil.
5. Kirim aktif setelah field wajib terbaca/terkonfirmasi dan detail warning lengkap.
6. Close menutup sesi tanpa publikasi.

Satu member hanya boleh punya satu sesi aktif. Sesi disimpan di `data/juarez.sqlite`. Data OCR yang tidak terbaca ditandai UNREADABLE/UNKNOWN, bukan ditebak. Screenshot mentah tidak dipublikasikan.

## Catatan implementasi & batasan
- OCR tidak bisa menjamin akurasi untuk semua layout, resolusi, font, atau bahasa. Selalu periksa hasil dan koreksi dengan Edit.
- Parser OCR awal memakai label umum: Name/Character Name, UCP/Username, Level, Score, Story, Warnings/Warm, Register Date. Jika UI game memakai label berbeda, sesuaikan regex di `src/services/statsParser.js`.
- OCR perlu mengunduh data bahasa Tesseract saat pertama kali dipakai; koneksi internet dibutuhkan saat awal.
- Rules nama di `config/name-rules.json` adalah daftar awal yang harus ditinjau dan disesuaikan staff. Ini bukan penilaian etnis/identitas anggota.
- Close confirmation dan tombol hanya dapat digunakan oleh pemilik sesi atau reviewer. Published sessions tidak dapat diedit ulang.
- Minimum level tidak diberi angka default. Sebelum DEV mengatur `MIN_LEVEL` atau menjalankan `!setminlevel`, Level Check berstatus REVIEW dan tombol Kirim tetap nonaktif.
- SQLite file berisi data internal dan harus tetap privat. Backup folder `data` dengan akses terbatas.

## Troubleshooting
- `Used disallowed intents`: aktifkan Message Content Intent dan Server Members Intent di Developer Portal.
- Role gagal diberikan: pastikan bot punya Manage Roles dan role bot lebih tinggi dari role target.
- OCR gagal: gunakan screenshot jelas, PNG/JPG, tidak terpotong, maksimal 8 MB.
- Command tidak merespons: cek prefix, bot permissions, intent, dan console log.

## Test checklist sebelum server utama
- [ ] Uji !cekic untuk PASS, NOT MATCH, dan NEEDS REVIEW.
- [ ] Uji !approve dengan role staff sah dan role tidak sah.
- [ ] Uji !stats tanpa APPROVE dan di luar thread (harus ditolak).
- [ ] Uji OCR, nilai UNREADABLE, Edit, warning, Kirim, dan Close.
- [ ] Uji role whitelist, role hierarchy, dan larangan self-role.
- [ ] Uji restart bot saat sesi masih aktif.
- [ ] Pastikan hasil final tidak menampilkan screenshot atau UCP jika privacy disetel.
