---
title: Closure, Array Function & match
summary: Olah data dengan closure, arrow function, array_map/array_filter dan match.
difficulty: medium
file: solution_functions.php
database: false
hints:
  - '`match (true) { $score >= 85 => ''A'', ... }` mengecek kondisi dari atas ke bawah.'
  - 'Cek nilai di luar 0 sampai 100 lebih dulu dan lempar `new \InvalidArgumentException(...)`.'
  - '`make_discount()` cukup `return fn (int $price): int => ...;`, variabel `$percent` otomatis ikut ke dalam arrow function.'
  - '`array_filter` menjaga key lama. Bungkus dengan `array_values(...)` supaya key-nya 0, 1, 2 lagi.'
---

Banyak kode Laravel ditulis dengan gaya fungsional: data dioper ke
fungsi kecil, bukan diolah dengan `for` panjang. Bekalnya ada tiga.

### Closure dan arrow function

Fungsi bisa disimpan di variabel. Arrow function (`fn`) otomatis
bisa membaca variabel di luarnya:

```php
$tax = 11;
$withTax = fn (int $p): int
    => $p + intdiv($p * $tax, 100);

$withTax(1000); // 1110
```

Closure biasa (`function`) perlu `use` untuk membaca variabel luar:

```php
$greet = function (string $name) use ($tax) {
    return "Halo $name, pajak $tax%";
};
```

Fungsi juga bisa **mengembalikan** closure. Ini disebut *factory*.

### array_map dan array_filter

```php
$nums = [1, 2, 3, 4];

array_map(fn ($n) => $n * 10, $nums);
// [10, 20, 30, 40]

array_filter($nums, fn ($n) => $n % 2 === 0);
// [1 => 2, 3 => 4]  (key lama tetap!)
```

### match

`match` mirip `switch`, tapi berupa ekspresi, membandingkan dengan `===`
dan tidak perlu `break`. Dengan `match (true)` kita bisa mengecek kondisi:

```php
$size = match (true) {
    $cm >= 180 => 'tinggi',
    $cm >= 160 => 'sedang',
    default => 'pendek',
};
```

## Tugas kamu

Tulis tiga fungsi global (tanpa namespace) di file ini:

1. `grade(int $score): string`

   | Nilai | Hasil |
   |-------|-------|
   | 85 sampai 100 | `A` |
   | 70 sampai 84 | `B` |
   | 55 sampai 69 | `C` |
   | 0 sampai 54 | `D` |

   Di luar 0 sampai 100, lempar `\InvalidArgumentException`.

2. `make_discount(int $percent): Closure` mengembalikan fungsi yang
   menerima harga (`int`) dan mengembalikan harga setelah diskon:
   `$price - intdiv($price * $percent, 100)`.
   Contoh: `make_discount(10)(25000)` menghasilkan `22500`.

3. `passed_names(array $students): array` menerima daftar seperti
   `[['name' => 'Ani', 'score' => 90], ...]` dan mengembalikan **nama**
   siswa yang nilainya minimal 55, urutan tetap, dengan key 0, 1, 2, ...
