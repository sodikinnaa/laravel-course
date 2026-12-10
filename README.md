# Laravel Dojo

Kursus Laravel interaktif ala HackerRank. Siswa membaca materi singkat, menulis kode PHP di browser, menekan **Jalankan** untuk tes contoh dan **Kirim** untuk tes tersembunyi. Lesson yang lulus mengisi sabuk progres.

Skemanya sama dengan [rust-course](https://github.com/sodikinnaa/rust-course): satu **Cloudflare Worker** melayani aplikasi dan API, dan GitHub menyimpan materi serta menjalankan CI/CD. Bedanya:

- **Login dengan Google.** Progres dan solusi tiap siswa disimpan di Google Drive milik siswa itu sendiri, di folder **Laravel Dojo** (scope `drive.file`: aplikasi hanya bisa melihat file yang dibuatnya sendiri).
- **Penilaian di GitHub Actions.** Worker tidak bisa menjalankan PHP, jadi setiap Jalankan/Kirim memicu workflow `judge.yml` yang menjalankan Laravel dan PHPUnit sungguhan, lalu mengirim hasilnya kembali ke Worker. Satu penilaian biasanya butuh 30 sampai 60 detik.

```
 siswa ──► Worker ──(workflow_dispatch, kode terenkripsi)──► GitHub Actions: judge.yml
   ▲         │  ▲                                              Laravel 13 + PHPUnit
   │ polling │  └──────────(hasil, ditandatangani HMAC)──────── di docker tanpa jaringan
   │         ▼
   │   Durable Object (status job)
   │
   └── login Google ──► Google Drive siswa: Laravel Dojo/progress.json, solution-<lesson>.php
```

## Struktur

| Bagian | Isi |
| --- | --- |
| `content/` | Materi: `course.json` dan satu folder per lesson (`lesson.md`, `starter.php`, `solution.php`, `samples.php`, `hidden.php`, opsional `support/`). |
| `judge/app/` | Aplikasi Laravel 13 yang dipakai menilai (tanpa `vendor/`, dipasang oleh Composer di CI). |
| `judge/judge.php` | Memasang kode siswa ke salinan baru aplikasi, menjalankan PHPUnit, menulis hasil JSON. |
| `judge/validate.php` | Untuk setiap lesson: solusi harus lulus, kode awal harus gagal. Dijalankan CI. |
| `judge/ci.mjs` | Dekripsi kiriman dan pengiriman hasil bertanda tangan, dipakai `judge.yml`. |
| `src/` | Worker: API, login Google, Google Drive, pemicu GitHub Actions, Durable Object `Jobs`. |
| `web/` | Aplikasi browser (TypeScript, CodeMirror 6). |
| `.github/workflows/ci.yml` | Cek di setiap push/PR, deploy saat push ke `main`. |
| `.github/workflows/judge.yml` | Penilai, dipicu oleh Worker. |

### Keamanan penilai

- **Tes tersembunyi tidak pernah dikirim ke browser.** Worker bahkan tidak menyimpannya; hanya workflow penilai yang membacanya dari repo. (Repo ini publik, jadi siswa yang sengaja membuka GitHub tetap bisa melihatnya. Pindahkan `content/` ke repo privat kalau itu penting.)
- **Kode siswa dienkripsi** (AES-GCM, kunci `JUDGE_KEY`) sebelum masuk ke input workflow, karena input dan log Actions di repo publik bisa dilihat siapa saja. Log penilai juga tidak pernah mencetak kode atau output siswa.
- **Kode siswa berjalan di dalam docker** `php:8.3-cli` tanpa jaringan, dengan batas memori, CPU, jumlah proses, dan waktu 30 detik. Langkah itu tidak memegang secret apa pun.
- **Hasil ditandatangani** HMAC-SHA256 dengan `JUDGE_KEY`; Worker menolak hasil tanpa tanda tangan yang benar.
- Tes tersembunyi yang gagal tidak menampilkan pesan apa pun. Error yang berasal dari kode tes diganti dengan petunjuk umum.
- Siswa yang benar-benar berniat curang tetap bisa (kode mereka berjalan satu proses dengan PHPUnit). Ini platform belajar, bukan ujian.

## Menjalankan lokal

Butuh Node 22+, PHP 8.3 dengan pdo_sqlite, dan Composer.

```bash
npm install
(cd judge/app && composer install)

# validasi semua lesson tanpa docker
npm run validate:content

# Worker + aplikasi
cp .dev.vars.example .dev.vars    # isi nilainya
npm run dev                        # http://localhost:8787
```

Penilaian lokal tetap lewat GitHub Actions (butuh `GITHUB_DISPATCH_TOKEN` dan URL yang bisa dijangkau GitHub untuk callback, misalnya lewat tunnel). Untuk mengecek satu kode secara lokal:

```bash
php judge/judge.php --lesson=content/lessons/<id> --code=jawaban.php --mode=submit --out=/tmp/r.json && cat /tmp/r.json
```

## Setup produksi

Semua secret disimpan di **GitHub repository secrets** (Settings > Secrets and variables > Actions). Job deploy menyalin secret Worker ke Cloudflare setiap kali deploy.

| Secret | Untuk | Cara mendapatkan |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | deploy | Cloudflare > My Profile > API Tokens, template **Edit Cloudflare Workers** |
| `CLOUDFLARE_ACCOUNT_ID` | deploy | Dashboard Cloudflare |
| `JUDGE_KEY` | Worker + penilai | String acak panjang: `openssl rand -base64 32` |
| `SESSION_SECRET` | Worker | String acak panjang lain |
| `JUDGE_DISPATCH_TOKEN` | Worker | GitHub > Settings > Developer settings > Fine-grained tokens. Repository: hanya repo ini. Permission: **Actions: Read and write**. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Worker | Google Cloud Console > APIs & Services > Credentials > OAuth client ID (Web application). Redirect URI: `https://<worker>.workers.dev/api/auth/callback`. Aktifkan **Google Drive API** di project yang sama. |

Selama layar persetujuan OAuth masih berstatus *Testing*, hanya akun yang didaftarkan sebagai test user yang bisa login. Publikasikan aplikasinya kalau kursus dibuka untuk umum.

Tanpa secret Google, kursus tetap jalan untuk tamu (progres di browser). Tanpa `JUDGE_KEY`/`JUDGE_DISPATCH_TOKEN`, tombol Jalankan dan Kirim menampilkan pesan bahwa penilai belum dikonfigurasi.

## Menulis lesson

Buat folder di `content/lessons/<id>/` dan daftarkan id-nya di `content/course.json`.

```yaml
---
title: Enum dengan nilai
summary: Satu kalimat ringkas.
difficulty: easy          # easy = 10 XP, medium = 20, hard = 30
file: app/Enums/Status.php   # tempat kode siswa dipasang di aplikasi Laravel
database: false           # true = RefreshDatabase + SQLite in-memory
hints:
  - 'Petunjuk dengan `kode`.'
---
```

- `samples.php` dan `hidden.php` dimulai dengan `<?php`, lalu hanya berisi method tes publik bernama `test_sample_*` dan `test_hidden_*`. Isinya ditempel ke dalam class yang meng-extend `Tests\TestCase`, jadi `$this->get()`, `$this->postJson()` dan semua assertion Laravel bisa dipakai. Method helper privat boleh ditaruh di `samples.php`.
- `support/` berisi file pendukung yang disalin ke aplikasi sebelum kode siswa (migration, model yang sudah jadi, file route).
- Jalankan `npm run validate:content` sebelum push. CI menjalankannya juga, di dalam docker.
