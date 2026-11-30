# Juarez Discord Bot Specification

## 1. Tujuan

Membangun bot Discord untuk server internal Cartel de Juàrez. Bot membantu anggota dan petinggi memeriksa nama IC, membaca screenshot stats, mengumpulkan klarifikasi warning/warm, menerbitkan hasil pemeriksaan, serta mengelola role faction.

Bot ini bukan bagian dari server State Side Roleplay dan tidak memiliki akses langsung ke database/game server. Data game berasal dari screenshot atau input yang dikonfirmasi pengguna. Pemeriksaan Mexican-American hanya menilai nama karakter fiksi untuk kebutuhan roleplay, bukan etnis atau identitas asli anggota.

## 2. Teknologi

- Node.js LTS, discord.js v14.
- JavaScript CommonJS agar mudah dijalankan lewat Windows CMD.
- SQLite + better-sqlite3 untuk sesi dan audit log.
- dotenv untuk konfigurasi rahasia.
- OCR menggunakan Tesseract.js atau solusi OCR setara.
- Jangan hardcode token, guild ID, channel ID, atau role ID. Simpan di .env/config.
- Jangan meminta permission Administrator. Gunakan permission minimum.
- Jangan pernah menampilkan token bot di log atau chat.

## 3. Command

| Command | Format | Fungsi | Akses |
|---|---|---|---|
| !cekic | !cekic <UCP> \| <Nama_Karakter> | Cek nama IC otomatis, hasil publik di channel yang sama | Anggota yang dapat mengakses channel |
| !stats | !stats + lampiran screenshot | OCR stats otomatis dan tabel di thread yang sama | Anggota yang dapat mengakses thread |
| !addrole | !addrole @anggota @role | Memberikan role yang masuk whitelist | Hanya role Cartel De Juàrez |
| !tbrole | !tbrole @anggota @role | Take back/mencabut role whitelist | Hanya role Cartel De Juàrez |
| !help | !help | Bantuan command | Semua anggota |

## 4. Alur !cekic otomatis

1. Pengguna menjalankan !cekic <UCP> | <Nama_Karakter> di channel Discord.
2. Bot langsung memeriksa pola nama karakter Mexican-American berdasarkan rules yang dapat dikonfigurasi.
3. Bot mengirim hasil di channel yang sama dengan tempat command digunakan. Hasil dapat dilihat semua anggota yang punya akses ke channel tersebut.
4. Hasil: PASS / MATCH, NOT MATCH, atau NEEDS REVIEW jika ambigu.
5. Tidak ada approval petinggi wajib sebelum hasil otomatis ditampilkan. Petinggi dapat melakukan override manual dengan alasan dan audit log.
6. Jangan menganggap satu nama depan atau marga sebagai bukti mutlak. Jika tidak cukup yakin, hasilkan NEEDS REVIEW.

Contoh hasil publik:

CARTEL DE JUAREZ | IC NAME CHECK

UCP      : username_ucp
IC NAME  : Character_Name
RESULT   : PASS / MATCH
BASIS    : Mexican-American RP naming pattern

Rules nama disimpan terpisah, misalnya config/name-rules.json. Normalisasi huruf besar/kecil, spasi, underscore, tanda hubung, dan aksen. Sediakan daftar nama depan, nama keluarga, variasi ejaan, pola susunan nama, serta pengecualian yang bisa diedit dev. Rules hanya untuk karakter fiksi RP.

## 5. Alur !stats otomatis

1. Anggota membuat thread Discord sendiri di channel yang disediakan Juarez. Bot tidak membuat thread otomatis.
2. Anggota mengirim !stats dengan screenshot stats sebagai attachment pada pesan command yang sama, di dalam thread tersebut.
3. Bot otomatis memproses screenshot dengan OCR.
4. Bot membuat tabel stats dan mengirimnya ke thread yang sama.
5. Tidak perlu approval manual !cekic untuk menjalankan OCR stats.
6. Jika ada hasil !cekic sebelumnya, bot dapat mencocokkan UCP/nama IC sebagai pemeriksaan konsistensi. Jika berbeda, tandai MISMATCH / REVIEW. Jika belum ada, tandai NOT VERIFIED.
7. Bot tidak membuat thread baru dan tidak memindahkan proses ke DM.
8. Jika command dipakai di luar thread, bot meminta pengguna membuat thread terlebih dahulu.
9. Thread publik terlihat oleh anggota yang punya akses ke channel induk. Jika UCP harus dibatasi, anggota perlu membuat private thread sesuai pengaturan Discord.

### Field OCR

- Nama IC
- UCP (jika terlihat)
- Level
- Score
- Story (ON/OFF atau status yang tampak)
- Warnings/Warm (jumlah yang tampak)
- Register Date (jika terlihat)

Jangan menebak nilai yang tidak terbaca. Tandai UNREADABLE dan minta screenshot ulang atau koreksi manual. Jangan menyalin informasi tidak relevan seperti nomor telepon, saldo, bank, phone credits, atau data akun sensitif ke hasil publik.

## 6. Format tabel stats

Gunakan format ringkas berikut, dengan pemisahan In Character dan Out of Character:

CARTEL DE JUAREZ | MEMBER STATS CHECK

IN CHARACTER
Character Name : Character_Name

OUT OF CHARACTER
UCP            : username_ucp
Level          : 7
Score          : 24/28
Story          : ACCEPTED
Warnings/Warm  : 2/20

VERIFICATION
IC Name Check  : PASS / REVIEW
Level Check    : PASS / FAIL / REVIEW
Story Check    : PASS / FAIL / REVIEW
Warning Check  : NEEDS DETAILS / CLEAR
Overall Status : WAITING FOR CONFIRMATION

Nilai minimum level harus berasal dari konfigurasi Juarez, bukan angka yang dikarang. Story hanya boleh dinilai dari informasi yang terbaca. Jika tidak terlihat, gunakan UNKNOWN/REVIEW.

## 7. Form warning/warm otomatis

Jika warning/warm lebih dari 0:

1. Bot tetap menampilkan tabel stats.
2. Bot otomatis menampilkan form/tabel klarifikasi di thread yang sama.
3. Pengguna wajib mengisi jenis warning dan tindakan yang sudah dilakukan untuk setiap warning yang tercatat.
4. Gunakan Discord modal atau input bertahap jika jumlah warning melebihi batas komponen modal.
5. Setelah jawaban lengkap, bot memperbarui tabel klarifikasi dan status menjadi WAITING FOR REVIEW atau READY TO SEND sesuai aturan server.
6. Bot tidak boleh mengarang jenis warning atau tindakan pengguna.

Contoh:

WARNING / WARM DETAILS

| No. | Warning Type | Action Taken |
|-----|--------------|--------------|
| 1   | [Fill in]    | [Fill in]    |
| 2   | [Fill in]    | [Fill in]    |

Pertanyaan: “Warning/warm ini jenisnya apa dan tindakan apa yang sudah kamu lakukan?”

Jika warning/warm = 0, tampilkan CLEAR dan jangan minta form.

## 8. Tombol tabel: Kirim, Edit, Close

Setelah tabel stats dibuat, tampilkan tiga tombol:

- **Kirim**: menerbitkan tabel final ke channel hasil internal Juarez. Aktif hanya jika data wajib sudah dikonfirmasi dan semua detail warning telah diisi. Jika kebijakan server mewajibkan review petinggi atas warning, tunggu review sebelum mengaktifkan tombol.
- **Edit**: membuka modal untuk memperbaiki hasil OCR atau detail warning. Perbarui pesan tabel yang sama, jangan membuat duplikat. Catat perubahan di audit log.
- **Close**: menutup sesi tanpa menerbitkan hasil. Minta konfirmasi sebelum menutup.

Hanya pemilik sesi yang dapat mengedit dan mengisi klarifikasi miliknya. Petinggi/reviewer dapat melakukan review sesuai role yang dikonfigurasi. Cegah double-click, race condition, dan publikasi ganda.

Setelah tombol Kirim berhasil:
- Publikasikan hanya tabel final ke channel hasil internal yang dikonfigurasi.
- Jangan publikasikan screenshot mentah.
- Sembunyikan UCP di channel yang aksesnya lebih luas jika konfigurasi privasi mengharuskan.
- Simpan published_at dan result_message_id agar hasil tidak terkirim dua kali.

Close tidak sama dengan Kirim. Close tidak mempublikasikan apa pun.

## 9. Permission !addrole dan !tbrole

Kedua command hanya dapat digunakan oleh anggota yang memiliki role Discord **Cartel De Juàrez**.

- Syarat akses wajib diperiksa berdasarkan Role ID, bukan nama role saja.
- DEV/LEADER tidak mendapat pengecualian otomatis. Mereka juga wajib memiliki role Cartel De Juàrez untuk menggunakan !addrole dan !tbrole.
- !addrole @anggota @role memberikan role target yang ada di whitelist.
- !tbrole @anggota @role mencabut role target yang ada di whitelist.
- Hanya role yang dimasukkan ke MANAGED_ROLE_IDS oleh DEV yang dapat dikelola.
- Role Cartel De Juàrez, role DEV, role administrator, dan role dengan permission berbahaya tidak boleh masuk whitelist.
- Bot harus mengecek hierarki role Discord. Role bot harus berada di atas role target.
- Cegah pengguna mengubah role dirinya sendiri atau target terlarang sesuai konfigurasi.
- Catat pelaku, target, role, waktu, dan aksi ke audit log.

## 10. Command konfigurasi DEV

Hanya role DEV yang dikonfigurasi atau pemilik server yang dapat memakai command konfigurasi. Saat setup awal DEV belum diatur, hanya pemilik server yang boleh mengatur.

| Command | Fungsi |
|---|---|
| !setdevrole @role | Menetapkan role DEV |
| !setreviewerrole @role | Menetapkan role reviewer |
| !setleaderrole @role | Menetapkan role petinggi |
| !setjuarezrole @role | Menetapkan role Cartel De Juàrez |
| !setmanagedroles @role... | Mengatur whitelist role !addrole/!tbrole |
| !setresultchannel #channel | Menentukan channel hasil final |
| !setminlevel angka | Mengatur minimum level |
| !setnamemode strict/review | Mengatur tingkat ketat pemeriksaan nama |
| !config | Menampilkan konfigurasi non-rahasia |

Semua pengecekan permission menggunakan Role ID. Jangan pernah memberi akses berdasarkan nama role yang dikirim sebagai teks.

## 11. Database minimum

Simpan sekurangnya:

- users: discord_user_id, ucp, ic_name, created_at
- ic_checks: user_id, ucp, ic_name, result, reason, checked_at, override_by
- stats_sessions: session_id, user_id, thread_id, screenshot_message_id, parsed_data_json, status, created_at, updated_at, published_at, result_message_id, closed_at
- warning_details: session_id, warning_number, warning_type, action_taken, completed_at
- audit_logs: actor_id, action, target_id, details_json, created_at
- settings: key, value

Jangan simpan token bot atau data rahasia di database yang bisa dibaca anggota.

## 12. State machine

IC_CHECKED (PASS / NOT_MATCH / NEEDS_REVIEW) → STATS_SUBMITTED → OCR_DONE → DATA_CONFIRMED → WARNING_DETAILS_REQUIRED (jika warning > 0) → READY_TO_SEND → PUBLISHED → CLOSED.

Aturan:
- Satu user hanya boleh punya satu sesi stats aktif pada satu waktu.
- Sesi tidak aktif kedaluwarsa setelah periode configurable, default 30 menit.
- Simpan sesi agar bot tetap bisa pulih setelah restart.
- Validasi pemilik sesi pada setiap interaksi tombol/modal.
- Interaksi lama atau tombol dari sesi tertutup harus ditolak dengan pesan yang jelas.
- Simpan audit log untuk edit, close, publish, role changes, dan staff override.

## 13. Permission Discord yang diperlukan

- View Channels
- Send Messages
- Read Message History
- Send Messages in Threads
- Embed Links
- Attach Files (hanya jika bot perlu mengirim file)
- Manage Roles untuk !addrole/!tbrole
- Manage Threads hanya jika bot perlu mengarsipkan thread

Jangan meminta Administrator. Bot tidak perlu Create Private Threads karena anggota membuat thread sendiri.

## 14. Struktur project yang disarankan

juarez-discord-bot/
  src/
    commands/
      cekic.js
      stats.js
      addrole.js
      tbrole.js
      help.js
    handlers/
      messageHandler.js
      buttonHandler.js
      modalHandler.js
    services/
      ocrService.js
      nameCheckService.js
      statsParser.js
      roleService.js
      publishService.js
    database/
      db.js
      migrations/
    config/
      name-rules.json
  .env.example
  .gitignore
  package.json
  README.md

## 15. Acceptance criteria

1. !cekic <UCP> | <Nama_Karakter> otomatis memeriksa nama IC.
2. Hasil !cekic muncul di channel yang sama dengan command dan dapat dilihat anggota yang punya akses channel.
3. Hasil nama memiliki status PASS, NOT MATCH, atau NEEDS REVIEW.
4. Anggota membuat thread sendiri; bot tidak membuat thread otomatis.
5. !stats berjalan otomatis di thread valid tanpa menunggu approval IC manual.
6. !stats menerima screenshot dan OCR membaca nama IC, UCP, level, score, story, serta warnings/warm.
7. Bot membuat tabel stats di thread yang sama.
8. OCR tidak boleh menebak data yang tidak terbaca.
9. Jika warning/warm > 0, bot otomatis meminta jenis warning dan tindakan yang dilakukan.
10. Tabel menyediakan tombol Kirim, Edit, dan Close.
11. Edit memperbarui tabel yang sama; Kirim menerbitkan hasil final; Close menutup sesi tanpa menerbitkan.
12. Hasil tidak bisa dikirim sebelum data wajib lengkap dan detail warning diisi.
13. Hasil final tidak menyertakan screenshot mentah atau data sensitif yang tidak perlu.
14. !addrole dan !tbrole hanya dapat digunakan pemegang role Cartel De Juàrez dan hanya mengelola role whitelist.
15. Hanya DEV/pemilik server yang dapat mengubah konfigurasi.
16. Bot mencegah publikasi ganda dan pulih setelah restart.
17. Semua permission, command, OCR, modal, thread, dan privasi diuji di server uji sebelum dipakai.

## 16. Instruksi pengerjaan

Bangun bot bertahap. Prioritaskan command dasar, permission, database, dan audit log terlebih dahulu. Setelah itu implementasikan !cekic otomatis, OCR !stats, form warning, tombol Kirim/Edit/Close, lalu pengujian. Berikan kode lengkap per file, instruksi CMD langkah demi langkah, .env.example, dan README. Jangan mengarang Role ID, Channel ID, minimum level, atau aturan detail faction; buat konfigurasi yang bisa diisi pemilik server.
