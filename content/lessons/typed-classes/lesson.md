---
title: Class Bertipe & Readonly
summary: Bikin value object kecil dengan constructor property promotion dan readonly.
difficulty: easy
file: app/Support/Money.php
database: false
hints:
  - 'Tulis properti langsung di constructor: `public function __construct(public int $amount, ...)`.'
  - 'Pakai `final readonly class Money` supaya semua properti otomatis readonly.'
  - 'Untuk pemisah ribuan pakai `number_format($angka, 0, '','', ''.'')`.'
  - 'Method `add()` tidak mengubah objek lama, tapi mengembalikan `new Money(...)`.'
---

PHP modern (8.1 ke atas) bikin class jauh lebih ringkas. Laravel sendiri
memakai fitur-fitur ini di mana-mana, jadi yuk kita kuasai dulu.

### Constructor property promotion

Dulu kita harus menulis properti, lalu mengisinya di constructor.
Sekarang cukup tulis di parameter constructor:

```php
class User
{
    public function __construct(
        public string $name,
        public int $age = 17,
    ) {}
}

$u = new User('Budi');
echo $u->name; // Budi
```

### Tipe data

Parameter dan nilai kembalian sebaiknya selalu diberi tipe.
Kalau tipenya salah, PHP langsung protes (lebih cepat ketahuan bug-nya).

```php
function double(int $x): int
{
    return $x * 2;
}
```

### Readonly

Properti `readonly` hanya boleh diisi sekali (di constructor).
Kalau diubah setelahnya, PHP melempar `Error`.
Tulis `readonly class` supaya semua properti jadi readonly:

```php
final readonly class Point
{
    public function __construct(
        public int $x,
        public int $y,
    ) {}

    public function moveX(int $dx): Point
    {
        return new Point($this->x + $dx, $this->y);
    }
}
```

Objek seperti ini disebut *value object*: tidak pernah berubah,
setiap "perubahan" menghasilkan objek baru.

## Tugas kamu

Lengkapi class `App\Support\Money` di `app/Support/Money.php`:

- `final readonly class Money` dengan constructor
  `__construct(public int $amount, public string $currency = 'IDR')`.
- `add(Money $other): Money` mengembalikan objek **baru** berisi jumlah
  keduanya. Kalau mata uangnya beda, lempar `\InvalidArgumentException`.
- `isZero(): bool` bernilai `true` kalau `amount` sama dengan 0.
- `format(): string` mengembalikan mata uang, spasi, lalu nominal dengan
  titik sebagai pemisah ribuan.

| Kode | Hasil |
|------|-------|
| `(new Money(15000))->format()` | `IDR 15.000` |
| `(new Money(250, 'USD'))->format()` | `USD 250` |
| `(new Money(1000))->add(new Money(500))->amount` | `1500` |
| `(new Money(0))->isZero()` | `true` |

Properti `amount` dan `currency` harus readonly: mengubahnya setelah objek
dibuat harus gagal.
