<?php

public function test_hidden_1(): void
{
    $post = new \App\Models\Post;
    $this->assertInstanceOf(\Illuminate\Database\Eloquent\Relations\BelongsTo::class, $post->author());
    $this->assertInstanceOf(\Illuminate\Database\Eloquent\Relations\HasMany::class, $post->comments());
}

public function test_hidden_2(): void
{
    [, , $p1, $p2] = $this->blog();
    $this->assertCount(3, $p1->comments);
    $this->assertSame(['Keren', 'Mantap', 'Terima kasih'], $p1->comments->pluck('body')->all());
    $this->assertCount(0, $p2->comments);
    $p2->comments()->create(['body' => 'Pertamax']);
    $this->assertSame(1, $p2->comments()->count());
}

public function test_hidden_3(): void
{
    $this->blog();
    $this->assertSame(['Belajar Eloquent'], \App\Models\Post::popular(2)->pluck('title')->all());
    $this->assertSame(['Belajar Eloquent', 'Tips Laravel'], \App\Models\Post::popular(1)->orderBy('id')->pluck('title')->all());
    $this->assertSame(4, \App\Models\Post::popular(0)->count());
}

public function test_hidden_4(): void
{
    [, , $p1, $p2, $p3, $p4] = $this->blog();
    $this->assertTrue($p1->fresh()->isPublished());
    $this->assertFalse($p2->fresh()->isPublished());
    $this->assertTrue($p3->fresh()->isPublished());
    $this->assertFalse($p4->fresh()->isPublished());
    $this->assertInstanceOf(\Carbon\CarbonInterface::class, $p1->fresh()->published_at);
}

public function test_hidden_5(): void
{
    [$ani] = $this->blog();
    $posts = \App\Models\Post::with('author')->withCount('comments')->orderBy('id')->get();
    $this->assertTrue($posts->first()->relationLoaded('author'));
    $this->assertSame([3, 0, 1, 0], $posts->pluck('comments_count')->map(fn ($n) => (int) $n)->all());
    $this->assertSame(['Ani', 'Ani', 'Budi', 'Budi'], $posts->pluck('author.name')->all());
    $this->assertSame(['Belajar Eloquent', 'Draft Rahasia'], $ani->posts()->orderBy('id')->pluck('title')->all());
}

public function test_hidden_6(): void
{
    [$ani, $budi] = $this->blog();
    $titles = \App\Models\Post::published()->popular(1)
        ->whereBelongsTo($budi, 'author')
        ->pluck('title')->all();
    $this->assertSame(['Tips Laravel'], $titles);
    $this->assertSame(['Belajar Eloquent'], $ani->posts()->published()->pluck('title')->all());
}
