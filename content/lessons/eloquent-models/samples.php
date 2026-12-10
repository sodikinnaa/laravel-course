<?php

private function seedProducts(): void
{
    \App\Models\Product::create(['name' => 'Kopi Gayo', 'price' => 45000, 'stock' => 10, 'is_active' => true]);
    \App\Models\Product::create(['name' => 'Teh Hijau', 'price' => 20000, 'stock' => 0, 'is_active' => true]);
    \App\Models\Product::create(['name' => 'Cokelat', 'price' => 30000, 'stock' => 5, 'is_active' => false]);
    \App\Models\Product::create(['name' => 'Gula Aren', 'price' => 15000, 'stock' => 3, 'is_active' => true]);
}

public function test_sample_1(): void
{
    $p = \App\Models\Product::create([
        'name' => 'Kopi Toraja',
        'price' => 50000,
        'stock' => 7,
        'is_active' => true,
        'tags' => ['kopi', 'arabika'],
    ]);
    $p = $p->fresh();
    $this->assertSame('Kopi Toraja', $p->name);
    $this->assertSame(50000, $p->price);
    $this->assertSame(['kopi', 'arabika'], $p->tags);
}

public function test_sample_2(): void
{
    $this->seedProducts();
    $names = \App\Models\Product::active()->orderBy('name')->pluck('name')->all();
    $this->assertSame(['Gula Aren', 'Kopi Gayo', 'Teh Hijau'], $names);
}
