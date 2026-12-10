---
title: Model Eloquent
summary: Atur $fillable, casts dan query scope pada model Product.
difficulty: medium
file: app/Models/Product.php
database: true
hints:
  - '`protected $fillable = [''name'', ''price'', ''stock'', ''is_active'', ''tags''];`'
  - 'Casts ditulis di method `protected function casts(): array { return [''is_active'' => ''boolean'', ...]; }`.'
  - 'Scope adalah method `scopeActive(Builder $query): void` dan dipanggil sebagai `Product::active()`.'
  - 'Scope dengan argumen: `scopeCheaperThan(Builder $query, int $max)` dipanggil `Product::cheaperThan(50000)`.'
  - '`Builder` di sini adalah `Illuminate\Database\Eloquent\Builder`.'
---

**Eloquent** adalah ORM bawaan Laravel: setiap tabel diwakili sebuah
*model*, dan setiap baris menjadi objek model.

```php
$p = Product::create([
    'name' => 'Kopi', 'price' => 25000,
]);

Product::where('price', '<', 30000)->get();
Product::find(1)->name;
```

Tabel `products` sudah dibuat lewat migration dengan kolom: `id`,
`name`, `price`, `stock`, `is_active`, `tags` (JSON) dan timestamps.

### Mass assignment dan $fillable

`create([...])` mengisi banyak kolom sekaligus. Demi keamanan, hanya
kolom di `$fillable` yang boleh diisi dengan cara ini. Kolom lain
diabaikan.

```php
protected $fillable = ['name', 'price'];
```

### Casts

Database menyimpan boolean sebagai `0/1` dan JSON sebagai teks.
*Casts* mengubahnya otomatis ke tipe PHP yang benar:

```php
protected function casts(): array
{
    return [
        'is_active' => 'boolean',
        'tags' => 'array',
    ];
}
```

Sekarang `$p->tags` langsung berupa array, dan kalau kamu mengisinya
dengan array, Eloquent menyimpannya sebagai JSON.

### Query scope

Scope adalah potongan query yang bisa dipakai ulang. Nama method-nya
diawali `scope`, tapi dipanggil tanpa awalan itu:

```php
use Illuminate\Database\Eloquent\Builder;

public function scopeCheap(Builder $query): void
{
    $query->where('price', '<', 10000);
}

Product::cheap()->get();
```

Scope bisa dirangkai: `Product::cheap()->orderBy('name')->get()`.

## Tugas kamu

Lengkapi model `App\Models\Product`:

1. `$fillable` berisi tepat: `name`, `price`, `stock`, `is_active`, `tags`.
2. Casts: `is_active` jadi `boolean`, `tags` jadi `array`,
   `price` dan `stock` jadi `integer`.
3. Tiga scope:
   - `active()` hanya produk dengan `is_active` bernilai true.
   - `inStock()` hanya produk dengan `stock` lebih dari 0.
   - `cheaperThan(int $max)` hanya produk dengan `price` **kurang dari
     atau sama dengan** `$max`.
