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
| !cekic | !cekic <UCP> \| <Nama_Karakter> | Cek nama IC otomatis, hasil publik di channel yang sama | semua |
| !stats | !stats + lampiran screenshot | OCR stats otomatis dan tabel di thread yang sama | Hanya pengguna yang memiliki role APPROVE |
| !approve | !approve @anggota | Memberikan role APPROVE agar anggota bisa memakai !stats | Hanya DEV/LEADER/REVIEWER yang diizinkan |
| !addrole | !addrole @anggota @role | Memberikan role yang masuk whitelist | Hanya role Cartel De Juàrez |
| !tbrole | !tbrole @anggota @role | Take back/mencabut role whitelist | Hanya role Cartel De Juàrez |
| !help | !help | Bantuan command | Semua pengguna |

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

## 5. Command !approve dan alur !stats otomatis

### !approve

- Format: `!approve @anggota`.
- Command ini memberikan role Discord khusus bernama/terkonfigurasi `APPROVE_ROLE_ID` kepada anggota yang ditandai layak oleh petinggi.
- Role APPROVE adalah role akses pemeriksaan stats, terpisah dari role faction `Cartel De Juàrez`.
- Hanya role DEV, LEADER, atau REVIEWER yang Role ID-nya telah dikonfigurasi yang boleh menjalankan `!approve`. Jangan memberi akses berdasarkan nama role saja.
- Bot memeriksa target, mencegah pemberian role ganda, memeriksa hierarki role bot, lalu mencatat pemberi, penerima, waktu, dan hasil ke audit log.
- Bot mengirim konfirmasi di channel yang sama atau secara ephemeral sesuai konfigurasi privasi.
- `!approve` hanya memberikan role APPROVE. Command ini tidak memberikan role faction dan tidak mengubah permission `!addrole`/`!tbrole`.
- Jika pengguna belum punya role APPROVE, `!stats` ditolak dengan pesan bahwa mereka harus meminta petinggi menjalankan `!approve` terlebih dahulu.

### Alur !stats otomatis

1. Anggota yang sudah memiliki role APPROVE membuat thread Discord sendiri di channel yang disediakan Juarez. Bot tidak membuat thread otomatis.
2. Anggota mengirim !stats dengan screenshot stats sebagai attachment pada pesan command yang sama, di dalam thread tersebut.
3. Bot otomatis memproses screenshot dengan OCR.
4. Bot membuat tabel stats dan mengirimnya ke thread yang sama.
5. Tidak perlu approval manual !cekic untuk menjalankan OCR stats.
6. Jika ada hasil !cekic sebelumnya, bot dapat mencocokkan UCP/nama IC sebagai pemeriksaan konsistensi. Jika berbeda, tandai MISMATCH / REVIEW. Jika belum ada, tandai NOT VERIFIED.
7. Bot tidak membuat thread baru dan tidak memindahkan proses ke DM.
8. Jika command dipakai di luar thread, bot meminta pengguna membuat thread terlebih dahulu.
9. Pengguna wajib memiliki role APPROVE. Jika tidak, bot menolak command sebelum OCR berjalan.
10. Thread publik terlihat oleh anggota yang punya akses ke channel induk. Jika UCP harus dibatasi, anggota perlu membuat private thread sesuai pengaturan Discord.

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

## 9. Permission !approve

- `!approve @anggota` hanya dapat digunakan role DEV, LEADER, atau REVIEWER yang ID-nya dikonfigurasi.
- Role target yang diberikan adalah `APPROVE_ROLE_ID`, bukan role faction `Cartel De Juàrez`.
- Role APPROVE tidak boleh dimasukkan ke whitelist `MANAGED_ROLE_IDS` untuk menghindari tumpang tindih fungsi.
- Hanya bot dengan permission Manage Roles dan posisi role bot di atas role APPROVE yang dapat memberikan role.
- Catat semua grant, kegagalan, dan pencabutan role APPROVE di audit log.

## 10. Permission !addrole dan !tbrole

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

## 11. Command konfigurasi DEV

Hanya role DEV yang dikonfigurasi atau pemilik server yang dapat memakai command konfigurasi. Saat setup awal DEV belum diatur, hanya pemilik server yang boleh mengatur.

| Command | Fungsi |
|---|---|
| !setdevrole @role | Menetapkan role DEV |
| !setreviewerrole @role | Menetapkan role reviewer |
| !setleaderrole @role | Menetapkan role petinggi |
| !setjuarezrole @role | Menetapkan role Cartel De Juàrez |
| !setapproverole @role | Menetapkan role APPROVE yang menjadi syarat akses !stats |
| !setapprovers @role... | Menetapkan role DEV/LEADER/REVIEWER yang boleh menjalankan !approve |
| !setmanagedroles @role... | Mengatur whitelist role !addrole/!tbrole |
| !setresultchannel #channel | Menentukan channel hasil final |
| !setminlevel angka | Mengatur minimum level |
| !setnamemode strict/review | Mengatur tingkat ketat pemeriksaan nama |
| !config | Menampilkan konfigurasi non-rahasia |

Semua pengecekan permission menggunakan Role ID. Jangan pernah memberi akses berdasarkan nama role yang dikirim sebagai teks.

## 12. Database minimum

Simpan sekurangnya:

- users: discord_user_id, ucp, ic_name, approved_role_granted_at, approved_by, created_at
- ic_checks: user_id, ucp, ic_name, result, reason, checked_at, override_by
- stats_sessions: session_id, user_id, thread_id, screenshot_message_id, parsed_data_json, status, created_at, updated_at, published_at, result_message_id, closed_at
- warning_details: session_id, warning_number, warning_type, action_taken, completed_at
- audit_logs: actor_id, action, target_id, details_json, created_at
- settings: key, value

Jangan simpan token bot atau data rahasia di database yang bisa dibaca anggota.

## 13. State machine

IC_CHECKED (PASS / NOT_MATCH / NEEDS_REVIEW) → STATS_SUBMITTED → OCR_DONE → DATA_CONFIRMED → WARNING_DETAILS_REQUIRED (jika warning > 0) → READY_TO_SEND → PUBLISHED → CLOSED.

Aturan:
- Satu user hanya boleh punya satu sesi stats aktif pada satu waktu.
- Sesi tidak aktif kedaluwarsa setelah periode configurable, default 30 menit.
- Simpan sesi agar bot tetap bisa pulih setelah restart.
- Validasi pemilik sesi pada setiap interaksi tombol/modal.
- Interaksi lama atau tombol dari sesi tertutup harus ditolak dengan pesan yang jelas.
- Simpan audit log untuk edit, close, publish, role changes, dan staff override.

## 14. Permission Discord yang diperlukan

- View Channels
- Send Messages
- Read Message History
- Send Messages in Threads
- Embed Links
- Attach Files (hanya jika bot perlu mengirim file)
- Manage Roles untuk !addrole/!tbrole
- Manage Threads hanya jika bot perlu mengarsipkan thread

Jangan meminta Administrator. Bot tidak perlu Create Private Threads karena anggota membuat thread sendiri.

## 15. Struktur project yang disarankan

juarez-discord-bot/
  src/
    commands/
      cekic.js
      stats.js
      approve.js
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

## 16. Acceptance criteria

1. !cekic <UCP> | <Nama_Karakter> otomatis memeriksa nama IC.
2. !approve @anggota hanya dapat dijalankan DEV/LEADER/REVIEWER yang diizinkan dan memberikan role APPROVE.
3. !stats ditolak jika pengguna tidak memiliki role APPROVE.
4. Hasil !cekic muncul di channel yang sama dengan command dan dapat dilihat anggota yang punya akses channel.
5. Hasil nama memiliki status PASS, NOT MATCH, atau NEEDS REVIEW.
6. Anggota membuat thread sendiri; bot tidak membuat thread otomatis.
7. !stats berjalan otomatis di thread valid hanya untuk pengguna dengan role APPROVE.
8. !stats menerima screenshot dan OCR membaca nama IC, UCP, level, score, story, serta warnings/warm.
9. Bot membuat tabel stats di thread yang sama.
10. OCR tidak boleh menebak data yang tidak terbaca.
11. Jika warning/warm > 0, bot otomatis meminta jenis warning dan tindakan yang dilakukan.
12. Tabel menyediakan tombol Kirim, Edit, dan Close.
13. Edit memperbarui tabel yang sama; Kirim menerbitkan hasil final; Close menutup sesi tanpa menerbitkan.
14. Hasil tidak bisa dikirim sebelum data wajib lengkap dan detail warning diisi.
15. Hasil final tidak menyertakan screenshot mentah atau data sensitif yang tidak perlu.
16. !addrole dan !tbrole hanya dapat digunakan pemegang role Cartel De Juàrez dan hanya mengelola role whitelist.
17. Hanya DEV/pemilik server yang dapat mengubah konfigurasi.
18. Bot mencegah publikasi ganda dan pulih setelah restart.
19. Semua permission, command, OCR, modal, thread, dan privasi diuji di server uji sebelum dipakai.

## 17. Instruksi pengerjaan

Bangun bot bertahap. Prioritaskan command dasar, permission, database, dan audit log terlebih dahulu. Setelah itu implementasikan !cekic otomatis, OCR !stats, form warning, tombol Kirim/Edit/Close, lalu pengujian. Berikan kode lengkap per file, instruksi CMD langkah demi langkah, .env.example, dan README. Jangan mengarang Role ID, Channel ID, minimum level, atau aturan detail faction; buat konfigurasi yang bisa diisi pemilik server.
