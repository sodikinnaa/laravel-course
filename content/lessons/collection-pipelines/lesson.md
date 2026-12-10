---
title: Pipeline Collection
summary: Rangkai filter, map, groupBy dan sum untuk membuat laporan penjualan.
difficulty: easy
file: app/Support/SalesReport.php
database: false
hints:
  - 'Mulai dari `collect($this->orders)` lalu rangkai method-nya.'
  - 'Hanya pesanan `paid` yang dihitung: `->where(''status'', ''paid'')`.'
  - '`sum()` boleh menerima closure: `->sum(fn ($o) => $o[''qty''] * $o[''price''])`.'
  - 'Setelah `groupBy(''city'')`, pakai `map(...)` untuk menjumlah tiap grup, lalu `sortKeys()` dan `all()`.'
---

`Collection` adalah "array versi super" milik Laravel. Hasil query Eloquent
juga berupa collection, jadi ini salah satu alat yang paling sering kamu pakai.

### Membuat collection

```php
$c = collect([3, 1, 2]);

$c->sum();          // 6
$c->sort()->values()->all(); // [1, 2, 3]
```

`all()` mengubahnya kembali menjadi array biasa.

### Pipeline

Kekuatan collection ada pada **rangkaian** method. Setiap method
mengembalikan collection baru, jadi bisa disambung terus:

```php
$orders = collect([
    ['item' => 'Kopi', 'qty' => 2, 'paid' => true],
    ['item' => 'Teh', 'qty' => 1, 'paid' => false],
    ['item' => 'Kopi', 'qty' => 3, 'paid' => true],
]);

$orders
    ->filter(fn ($o) => $o['paid'])
    ->groupBy('item')
    ->map(fn ($g) => $g->sum('qty'))
    ->all();
// ['Kopi' => 5]
```

Beberapa method favorit:

| Method | Fungsi |
|--------|--------|
| `filter(fn)` / `where('k', v)` | menyaring item |
| `map(fn)` | mengubah tiap item |
| `pluck('k')` | mengambil satu kolom |
| `groupBy('k')` | mengelompokkan berdasarkan kolom |
| `sum('k')` / `sum(fn)` | menjumlah |
| `sortKeys()` / `sortBy('k')` | mengurutkan |
| `values()` | reset key jadi 0, 1, 2, ... |

## Tugas kamu

Class `App\Support\SalesReport` menerima daftar pesanan di constructor.
Setiap pesanan berbentuk:

```php
['id' => 1, 'city' => 'Bandung',
 'qty' => 2, 'price' => 25000,
 'status' => 'paid']
```

`status` bisa `paid`, `pending` atau `cancelled`. **Hanya pesanan `paid`
yang dihitung** di semua method. Nilai sebuah pesanan = `qty * price`.

- `totalRevenue(): int` total nilai semua pesanan `paid`.
- `revenueByCity(): array` total nilai per kota, bentuk `kota => total`,
  diurutkan berdasarkan nama kota (A ke Z). Kota tanpa pesanan `paid`
  tidak muncul.
- `bigOrderIds(int $min): array` daftar `id` pesanan `paid` yang nilainya
  minimal `$min`, urutan sesuai data, key 0, 1, 2, ...
