---
title: Arr, data_get & Pengurutan
summary: Ambil data bersarang dengan aman lalu urutkan dengan beberapa kriteria.
difficulty: medium
file: app/Support/Leaderboard.php
database: false
hints:
  - '`data_get($player, ''address.city'', ''Tidak diketahui'')` aman walaupun `address` tidak ada.'
  - '`Arr::except($player, [''email'', ''password''])` membuang key yang tidak boleh tampil.'
  - '`Arr::pluck($players, ''stats.score'', ''name'')` membuat array `nama => skor`.'
  - 'Untuk dua kriteria: `collect($players)->sortBy([[''stats.score'', ''desc''], [''stats.time'', ''asc'']])`.'
  - 'Setelah diurutkan, `->pluck(''name'')->values()->all()`.'
---

Data dari API atau form sering berbentuk array bersarang. Laravel punya
helper supaya kita tidak perlu menulis `isset()` bertumpuk.

### data_get dan notasi titik

```php
$user = [
    'name' => 'Ani',
    'address' => ['city' => 'Bandung'],
];

data_get($user, 'address.city');        // Bandung
data_get($user, 'address.zip', '-');    // -
data_get($user, 'phone.home');          // null
```

### Arr

`Illuminate\Support\Arr` berisi helper untuk array biasa:

```php
use Illuminate\Support\Arr;

Arr::only($user, ['name']);      // ['name' => 'Ani']
Arr::except($user, ['address']); // ['name' => 'Ani']
Arr::get($user, 'address.city'); // Bandung
Arr::pluck($rows, 'score', 'name');
// ['Ani' => 90, 'Budi' => 75]
```

### Mengurutkan dengan beberapa kriteria

`sortBy()` di collection bisa menerima daftar aturan. Aturan kedua
hanya dipakai kalau aturan pertama seri. Key boleh pakai notasi titik:

```php
collect($rows)->sortBy([
    ['score', 'desc'],
    ['name', 'asc'],
]);
```

## Tugas kamu

Setiap pemain berbentuk seperti ini (beberapa key bisa tidak ada):

```php
[
    'name' => 'Ani',
    'email' => 'ani@mail.com',
    'password' => 'rahasia',
    'address' => ['city' => 'Bandung'],
    'stats' => ['score' => 90, 'time' => 120],
]
```

Lengkapi class `App\Support\Leaderboard` (semua method `static`):

- `city(array $player): string` kota pemain, atau `'Tidak diketahui'`
  kalau tidak ada.
- `publicProfile(array $player): array` data pemain **tanpa** `email`
  dan `password` (key lain tetap, urutannya juga).
- `scores(array $players): array` bentuk `nama => skor`, urutan sesuai input.
- `ranking(array $players): array` daftar **nama** pemain, diurutkan
  dari `stats.score` terbesar. Kalau skor sama, yang `stats.time`-nya
  lebih kecil (lebih cepat) di depan. Key 0, 1, 2, ...
