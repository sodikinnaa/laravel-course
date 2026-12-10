---
title: Relasi Eloquent
summary: Hubungkan Post dengan Author dan Comment memakai belongsTo dan hasMany.
difficulty: hard
file: app/Models/Post.php
database: true
hints:
  - '`return $this->belongsTo(Author::class);` otomatis memakai kolom `author_id`.'
  - '`return $this->hasMany(Comment::class);` otomatis mencari `post_id` di tabel `comments`.'
  - 'Beri tipe kembalian `BelongsTo` / `HasMany` dari `Illuminate\Database\Eloquent\Relations`.'
  - 'Untuk `published`: `whereNotNull(''published_at'')->where(''published_at'', ''<='', now())`.'
  - 'Untuk `popular`: `$query->has(''comments'', ''>='', $min)`.'
  - 'Cast `published_at` ke `datetime` supaya bisa dibandingkan: `$this->published_at->isPast()`.'
---

Data jarang berdiri sendiri: sebuah artikel ditulis oleh seorang
penulis dan punya banyak komentar. Eloquent menyebutnya **relasi**.

Tabelnya sudah ada:

- `authors`: `id`, `name`
- `posts`: `id`, `author_id`, `title`, `body`, `published_at`
- `comments`: `id`, `post_id`, `body`

Model `Author` (punya `posts()`) dan `Comment` (punya `post()`) juga
sudah disediakan. Kamu tinggal menulis model `Post`.

### belongsTo dan hasMany

Tabel yang menyimpan *foreign key* (`posts.author_id`) memakai
`belongsTo`. Sisi sebaliknya memakai `hasMany`.

```php
class Post extends Model
{
    public function author(): BelongsTo
    {
        return $this->belongsTo(Author::class);
    }
}
```

Relasi bisa dibaca sebagai **properti** (hasilnya data) atau
dipanggil sebagai **method** (hasilnya query builder):

```php
$post->author->name;          // objek Author
$post->comments;              // Collection
$post->comments()->count();   // query COUNT
$post->comments()->create([
    'body' => 'Mantap!',
]);                           // post_id terisi otomatis
```

### Query lewat relasi

```php
// eager loading: hindari query N+1
Post::with('author')->get();

// jumlah komentar sebagai kolom comments_count
Post::withCount('comments')->get();

// hanya post yang punya minimal 2 komentar
Post::has('comments', '>=', 2)->get();
```

## Tugas kamu

Buat model `App\Models\Post`:

1. `$fillable`: `author_id`, `title`, `body`, `published_at`.
2. Cast `published_at` ke `datetime`.
3. Relasi `author(): BelongsTo` ke `Author` dan
   `comments(): HasMany` ke `Comment`.
4. Scope `published()`: hanya post yang `published_at`-nya terisi dan
   tidak di masa depan.
5. Scope `popular(int $min)`: hanya post yang punya minimal `$min`
   komentar.
6. Method `isPublished(): bool` dengan aturan yang sama seperti scope
   `published()`, tapi untuk satu objek.
