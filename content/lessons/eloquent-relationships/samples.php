<?php

private function blog(): array
{
    $ani = \App\Models\Author::create(['name' => 'Ani']);
    $budi = \App\Models\Author::create(['name' => 'Budi']);
    $p1 = \App\Models\Post::create(['author_id' => $ani->id, 'title' => 'Belajar Eloquent', 'published_at' => now()->subDays(3)]);
    $p2 = \App\Models\Post::create(['author_id' => $ani->id, 'title' => 'Draft Rahasia']);
    $p3 = \App\Models\Post::create(['author_id' => $budi->id, 'title' => 'Tips Laravel', 'published_at' => now()->subDay()]);
    $p4 = \App\Models\Post::create(['author_id' => $budi->id, 'title' => 'Artikel Besok', 'published_at' => now()->addDay()]);
    \App\Models\Comment::create(['post_id' => $p1->id, 'body' => 'Keren']);
    \App\Models\Comment::create(['post_id' => $p1->id, 'body' => 'Mantap']);
    \App\Models\Comment::create(['post_id' => $p1->id, 'body' => 'Terima kasih']);
    \App\Models\Comment::create(['post_id' => $p3->id, 'body' => 'Bermanfaat']);

    return [$ani, $budi, $p1, $p2, $p3, $p4];
}

public function test_sample_1(): void
{
    [$ani, , $p1] = $this->blog();
    $this->assertSame('Ani', $p1->author->name);
    $this->assertSame(3, $p1->comments()->count());
}

public function test_sample_2(): void
{
    $this->blog();
    $titles = \App\Models\Post::published()->orderBy('title')->pluck('title')->all();
    $this->assertSame(['Belajar Eloquent', 'Tips Laravel'], $titles);
}
