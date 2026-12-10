---
title: Route Pertama
summary: Daftarkan route GET dengan parameter dan kembalikan JSON.
difficulty: easy
file: routes/web.php
database: false
hints:
  - 'Array yang di-`return` dari route otomatis diubah jadi JSON oleh Laravel.'
  - 'Parameter opsional ditulis `{name?}` dan argumen closure-nya wajib punya nilai default: `function (string $name = ''Tamu'')`.'
  - 'Batasi parameter hanya angka dengan `->whereNumber([''a'', ''b''])`.'
  - 'Ubah parameter ke angka dengan `(int) $a` sebelum dijumlah.'
---

Setiap request yang masuk ke aplikasi Laravel dicocokkan dengan
**route**. Route untuk halaman web ditulis di `routes/web.php`.

### Route sederhana

```php
use Illuminate\Support\Facades\Route;

Route::get('/status', function () {
    return ['ok' => true];
});
```

Kalau route mengembalikan array, Laravel otomatis mengirimnya sebagai
JSON: `{"ok":true}`. Mau lebih eksplisit? Pakai
`response()->json([...])`.

### Parameter route

Bagian URL di dalam `{...}` menjadi argumen closure:

```php
Route::get('/users/{id}', function (string $id) {
    return ['id' => $id];
});
```

Tambahkan `?` untuk parameter opsional (beri nilai default):

```php
Route::get('/lang/{code?}',
    fn (string $code = 'id') => ['lang' => $code]);
```

### Batasan parameter

Supaya `/users/abc` tidak cocok, batasi dengan *constraint*.
URL yang tidak cocok dengan route mana pun otomatis mendapat 404.

```php
Route::get('/users/{id}', fn ($id) => ['id' => $id])
    ->whereNumber('id');
```

## Tugas kamu

Tulis isi `routes/web.php` dengan empat route `GET` berikut:

| URL | Respons JSON |
|-----|--------------|
| `/ping` | `{"pong": true}` |
| `/hello/{name}` | `{"message": "Halo, {name}!"}` |
| `/greet/{name?}` | `{"greeting": "Selamat datang, {name}"}`, tanpa nama pakai `Tamu` |
| `/sum/{a}/{b}` | `{"result": a + b}` sebagai **angka** |

Contoh: `/hello/Budi` menghasilkan `{"message": "Halo, Budi!"}`,
`/greet` menghasilkan `{"greeting": "Selamat datang, Tamu"}` dan
`/sum/2/3` menghasilkan `{"result": 5}`.

`/sum` hanya menerima angka bulat positif: `/sum/2/abc` harus 404.
