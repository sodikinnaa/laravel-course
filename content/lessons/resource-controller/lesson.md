---
title: Controller
summary: Pindahkan logika dari route ke controller yang membaca query string.
difficulty: medium
file: app/Http/Controllers/BookController.php
database: false
hints:
  - 'Ambil query string dengan `$request->query(''q'')` atau `$request->input(''q'')`.'
  - 'Mulai dari `collect(self::BOOKS)` supaya bisa `filter`, `sortBy` dan `values`.'
  - 'Pencarian tanpa membedakan huruf besar/kecil: `Str::contains($book[''title''], $q, ignoreCase: true)`.'
  - 'Kalau buku tidak ketemu: `return response()->json([''message'' => ''Buku tidak ditemukan''], 404);`.'
---

Kalau logika route makin panjang, pindahkan ke **controller**.
Controller adalah class biasa di `app/Http/Controllers`, dan setiap
method publiknya bisa jadi *action* sebuah route.

```php
// routes/web.php
Route::get('/books',
    [BookController::class, 'index']);
Route::get('/books/{id}',
    [BookController::class, 'show']);
```

### Request dan parameter

Laravel otomatis mengisi argumen method: objek `Request` (karena
tipenya) dan parameter route (karena namanya sama).

```php
use Illuminate\Http\Request;

class BookController extends Controller
{
    public function show(Request $request, int $id)
    {
        $lang = $request->query('lang', 'id');
        // /books/3?lang=en -> $id = 3, $lang = 'en'
    }
}
```

### Mengembalikan JSON dengan status lain

```php
return response()->json(
    ['message' => 'Tidak ada'],
    404,
);
```

## Tugas kamu

File route sudah disiapkan:

- `GET /books` memanggil `BookController@index`
- `GET /books/{id}` memanggil `BookController@show`

Di kode awal ada konstanta `BOOKS` berisi daftar buku. Lengkapi:

**`index(Request $request)`** mengembalikan JSON
`{"data": [ ...buku... ]}`:

- Tanpa query string: semua buku, urutan asli.
- `?q=teks`: hanya buku yang judulnya mengandung `teks`
  (huruf besar/kecil tidak dibedakan).
- `?sort=year`: urutkan dari tahun terlama ke terbaru.
- Keduanya bisa digabung, misalnya `?q=laravel&sort=year`.

**`show(int $id)`** mengembalikan JSON `{"data": {...buku...}}`.
Kalau `id` tidak ada, kembalikan status **404** dengan
`{"message": "Buku tidak ditemukan"}`.
