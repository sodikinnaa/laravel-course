---
title: Helper String
summary: Rapikan teks dengan Str::slug, Str::limit, Str::title dan kawan-kawan.
difficulty: easy
file: app/Support/TextHelper.php
database: false
hints:
  - 'Jangan lupa `use Illuminate\Support\Str;` di bagian atas file.'
  - '`Str::limit($text, $limit)` otomatis menambahkan `...` kalau teksnya terpotong.'
  - 'Untuk email, pisahkan dengan `Str::before($email, ''@'')` dan `Str::after($email, ''@'')`.'
  - '`Str::mask($nama, ''*'', 1)` menyamarkan semua huruf mulai indeks 1.'
  - 'Untuk inisial: pecah nama per spasi, ambil huruf pertama tiap kata dengan `Str::substr($kata, 0, 1)`, gabungkan, lalu `Str::upper()`.'
---

Laravel punya class `Illuminate\Support\Str` berisi puluhan helper untuk
mengolah teks. Daripada menulis regex sendiri, cukup panggil satu method.

```php
use Illuminate\Support\Str;

Str::slug('Belajar Laravel itu Seru!');
// belajar-laravel-itu-seru

Str::title('halo dunia');      // Halo Dunia
Str::upper('ok');              // OK
Str::limit('Selamat pagi semua', 12);
// Selamat pagi...

Str::before('budi@mail.com', '@'); // budi
Str::after('budi@mail.com', '@');  // mail.com
Str::mask('rahasia', '*', 2);      // ra*****
```

### Fluent string

Kalau langkahnya banyak, pakai `Str::of()` (atau helper `str()`)
supaya bisa dirangkai seperti collection:

```php
Str::of('  laravel dojo  ')
    ->trim()
    ->title()
    ->append('!')
    ->toString();
// Laravel Dojo!
```

## Tugas kamu

Lengkapi class `App\Support\TextHelper`. Semua method-nya `static`.

| Method | Contoh input | Hasil |
|--------|--------------|-------|
| `slug(string $title): string` | `'Belajar Laravel 13!'` | `'belajar-laravel-13'` |
| `excerpt(string $text, int $limit = 20): string` | `'Laravel membuat web jadi menyenangkan'` | `'Laravel membuat web...'` |
| `headline(string $text): string` | `'cara cepat belajar php'` | `'Cara Cepat Belajar Php'` |
| `maskEmail(string $email): string` | `'budi@example.com'` | `'b***@example.com'` |
| `initials(string $name): string` | `'budi santoso'` | `'BS'` |

Catatan:

- `excerpt` cukup memakai `Str::limit` (teks pendek dikembalikan apa adanya).
- `maskEmail` menyisakan huruf pertama nama pengguna, sisanya diganti `*`,
  bagian domain tetap utuh.
- `initials` mengambil huruf pertama setiap kata (abaikan spasi berlebih)
  dalam huruf besar.
