---
title: Validasi Request
summary: Tolak data yang tidak valid dengan $request->validate() dan pesan error sendiri.
difficulty: medium
file: app/Http/Controllers/RegisterController.php
database: false
hints:
  - 'Aturan boleh ditulis sebagai string: `''name'' => ''required|string|min:3|max:50''`.'
  - 'Umur 17 sampai 99: `''age'' => ''required|integer|between:17,99''`.'
  - 'Aturan `confirmed` pada `password` otomatis mengecek field `password_confirmation`.'
  - 'Pesan sendiri dikirim sebagai argumen kedua: `$request->validate($rules, [''name.required'' => ''Nama wajib diisi.''])`.'
  - 'Jangan kembalikan password. Pilih field-nya satu per satu dan kirim status 201.'
---

Jangan pernah percaya data dari pengguna. Laravel membuat validasi
sangat mudah lewat `$request->validate()`.

```php
public function store(Request $request)
{
    $data = $request->validate([
        'title' => 'required|string|max:100',
        'price' => 'required|integer|min:0',
    ]);

    // Baris ini hanya jalan kalau data valid.
    return response()->json($data, 201);
}
```

Kalau ada aturan yang gagal, kode setelahnya **tidak dijalankan**.
Untuk request JSON (header `Accept: application/json`), Laravel otomatis
membalas status **422** seperti ini:

```json
{
  "message": "The title field is required.",
  "errors": {
    "title": ["The title field is required."]
  }
}
```

`validate()` mengembalikan hanya field yang punya aturan, jadi
field asing yang dikirim pengguna otomatis terbuang.

### Aturan yang sering dipakai

| Aturan | Arti |
|--------|------|
| `required` | wajib ada dan tidak kosong |
| `string`, `integer`, `email` | tipe/format |
| `min:3`, `max:50` | panjang teks (atau nilai untuk angka) |
| `between:17,99` | angka di antara dua nilai |
| `confirmed` | harus sama dengan field `..._confirmation` |

### Pesan sendiri

```php
$request->validate($rules, [
    'title.required' => 'Judul wajib diisi.',
]);
```

## Tugas kamu

Route `POST /register` sudah mengarah ke `RegisterController@store`.
Validasi data berikut:

| Field | Aturan |
|-------|--------|
| `name` | wajib, teks, 3 sampai 50 karakter |
| `email` | wajib, format email |
| `age` | wajib, bilangan bulat, 17 sampai 99 |
| `password` | wajib, minimal 8 karakter, harus sama dengan `password_confirmation` |

Pesan error khusus (bahasa Indonesia) untuk dua kasus ini:

- `name.required`: `Nama wajib diisi.`
- `age.between`: `Umur harus antara 17 dan 99 tahun.`

Kalau valid, balas status **201** dengan JSON:

```json
{
  "message": "Registrasi berhasil",
  "user": {"name": "...", "email": "...", "age": 20}
}
```

`age` harus berupa angka dan **password tidak boleh ikut dikirim balik**.
