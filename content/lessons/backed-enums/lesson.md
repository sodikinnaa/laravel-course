---
title: Enum dengan Nilai
summary: Pakai backed enum lengkap dengan method untuk memodelkan status pesanan.
difficulty: easy
file: app/Enums/OrderStatus.php
database: false
hints:
  - 'Backed enum ditulis `enum OrderStatus: string` lalu tiap case diberi nilai: `case Pending = ''pending'';`.'
  - 'Di dalam method, pakai `match ($this) { self::Pending => ..., }`.'
  - 'Satu lengan `match` boleh berisi beberapa case: `self::Shipped, self::Cancelled => true`.'
  - '`in_array($next, [self::Paid, self::Cancelled], true)` berguna untuk `canTransitionTo()`.'
---

Status seperti `pending` atau `paid` sering ditulis sebagai string biasa.
Masalahnya, typo `'piad'` tidak akan ketahuan. **Enum** menyelesaikan ini:
nilainya terbatas dan dicek oleh PHP.

### Backed enum

Enum yang setiap case-nya punya nilai (string atau int) disebut
*backed enum*. Nilai inilah yang biasa disimpan di database.

```php
enum Role: string
{
    case Admin = 'admin';
    case Member = 'member';
}

Role::Admin->value;        // 'admin'
Role::from('member');      // Role::Member
Role::tryFrom('hacker');   // null
Role::cases();             // [Role::Admin, Role::Member]
```

`from()` melempar `ValueError` kalau nilainya tidak dikenal,
sedangkan `tryFrom()` mengembalikan `null`.

### Method di dalam enum

Enum boleh punya method. Pasangan terbaiknya adalah `match`:

```php
enum Role: string
{
    case Admin = 'admin';
    case Member = 'member';

    public function label(): string
    {
        return match ($this) {
            self::Admin => 'Administrator',
            self::Member => 'Anggota',
        };
    }
}
```

Di Laravel, enum bisa langsung dipakai sebagai *cast* di model Eloquent,
jadi kolom `status` otomatis jadi objek enum.

## Tugas kamu

Buat enum `App\Enums\OrderStatus` bertipe `string` dengan case berikut:

| Case | Nilai | `label()` |
|------|-------|-----------|
| `Pending` | `pending` | `Menunggu Pembayaran` |
| `Paid` | `paid` | `Dibayar` |
| `Shipped` | `shipped` | `Dikirim` |
| `Cancelled` | `cancelled` | `Dibatalkan` |

Tambahkan method:

- `label(): string` sesuai tabel di atas.
- `isFinal(): bool` bernilai `true` hanya untuk `Shipped` dan `Cancelled`.
- `canTransitionTo(OrderStatus $next): bool`. Perpindahan yang boleh:
  `Pending` ke `Paid` atau `Cancelled`, dan `Paid` ke `Shipped` atau
  `Cancelled`. Selain itu `false` (termasuk ke status yang sama).
- `static labels(): array` berisi semua status dengan bentuk
  `nilai => label`, urut sesuai urutan case, misalnya
  `['pending' => 'Menunggu Pembayaran', ...]`.
