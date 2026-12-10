---
title: Query Builder & Agregat
summary: Hitung statistik penjualan langsung di database dengan sum, avg, groupBy dan orderBy.
difficulty: hard
file: app/Services/OrderStats.php
database: true
hints:
  - 'Mulai setiap query dari `Order::where(''status'', ''paid'')`.'
  - '`->sum(''total'')` dan `->avg(''total'')` langsung menghasilkan satu nilai. `avg` bernilai `null` kalau tidak ada baris.'
  - 'Agregat per grup: `->selectRaw(''city, SUM(total) as revenue'')->groupBy(''city'')`.'
  - 'Urutkan dengan dua kriteria: `->orderByDesc(''revenue'')->orderBy(''city'')`.'
  - '`->pluck(''revenue'', ''city'')` menghasilkan collection `city => revenue`. Ubah nilainya ke int dengan `->map(fn ($v) => (int) $v)`.'
---

Menghitung statistik dengan `Order::all()` lalu mengolahnya di PHP itu
boros: semua baris ditarik ke memori. Lebih baik biarkan **database**
yang menghitung, lalu ambil hasilnya saja.

Model `App\Models\Order` sudah ada, dengan kolom `customer`, `city`,
`total` (integer) dan `status` (`paid`, `pending` atau `cancelled`).

### Agregat sederhana

```php
Order::count();
Order::where('status', 'paid')->sum('total');
Order::where('city', 'Bandung')->avg('total');
Order::max('total');
```

### Mengelompokkan

`groupBy` + `selectRaw` menghasilkan satu baris per grup:

```php
Order::query()
    ->selectRaw('status, COUNT(*) as jumlah')
    ->groupBy('status')
    ->orderByDesc('jumlah')
    ->get();
// [{status: paid, jumlah: 5}, ...]
```

Kolom hasil `selectRaw` (seperti `jumlah`) bisa dipakai di `orderBy`.

### Mengambil hasil

```php
->pluck('jumlah', 'status')->all();
// ['paid' => 5, 'pending' => 2]
```

Hati-hati: tergantung database, hasil `SUM` bisa berupa string
atau angka. Selalu ubah ke `int` sebelum dikembalikan.

## Tugas kamu

Lengkapi class `App\Services\OrderStats`. **Hanya pesanan `paid`** yang
dihitung. Setiap method harus memakai **satu query** ke database.

- `revenue(): int` total `total` semua pesanan `paid` (0 kalau kosong).
- `averageOrderValue(): float` rata-rata `total`, dibulatkan 2 angka di
  belakang koma (`0.0` kalau kosong).
- `revenueByCity(): array` bentuk `kota => total`, urut dari total
  terbesar. Kalau seri, urut nama kota A ke Z.
- `topCustomers(int $limit = 3): array` daftar pelanggan terbaik,
  maksimal `$limit` item, masing-masing berbentuk
  `['customer' => 'Ani', 'total' => 150000, 'orders' => 2]`
  (semua angka bertipe `int`). Urut dari `total` terbesar, kalau seri
  urut nama pelanggan A ke Z.
