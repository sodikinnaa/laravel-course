<?php

public function test_hidden_1(): void
{
    $this->assertEqualsCanonicalizing(
        ['name', 'price', 'stock', 'is_active', 'tags'],
        (new \App\Models\Product)->getFillable(),
    );
}

public function test_hidden_2(): void
{
    $p = \App\Models\Product::create(['name' => 'Madu', 'price' => 80000, 'stock' => 2, 'is_active' => 0])->fresh();
    $this->assertFalse($p->is_active);
    $this->assertSame(2, $p->stock);
    $this->assertNull($p->tags);
    $this->assertTrue(\App\Models\Product::create(['name' => 'Susu', 'price' => 1, 'is_active' => 1])->fresh()->is_active);
}

public function test_hidden_3(): void
{
    $this->seedProducts();
    $names = \App\Models\Product::inStock()->orderBy('name')->pluck('name')->all();
    $this->assertSame(['Cokelat', 'Gula Aren', 'Kopi Gayo'], $names);
}

public function test_hidden_4(): void
{
    $this->seedProducts();
    $this->assertSame(
        ['Cokelat', 'Gula Aren', 'Teh Hijau'],
        \App\Models\Product::cheaperThan(30000)->orderBy('name')->pluck('name')->all(),
    );
    $this->assertSame(0, \App\Models\Product::cheaperThan(14999)->count());
}

public function test_hidden_5(): void
{
    $this->seedProducts();
    $names = \App\Models\Product::active()->inStock()->cheaperThan(45000)->orderBy('price')->pluck('name')->all();
    $this->assertSame(['Gula Aren', 'Kopi Gayo'], $names);
}

public function test_hidden_6(): void
{
    $p = \App\Models\Product::create(['name' => 'Kurma', 'price' => 60000]);
    $p->tags = ['ramadan'];
    $p->save();
    $this->assertSame(['ramadan'], \App\Models\Product::find($p->id)->tags);
}
