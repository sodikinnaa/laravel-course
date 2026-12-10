<?php

private function seedOrders(): void
{
    $rows = [
        ['Ani', 'Bandung', 100000, 'paid'],
        ['Budi', 'Jakarta', 250000, 'paid'],
        ['Ani', 'Bandung', 50000, 'paid'],
        ['Citra', 'Surabaya', 75000, 'paid'],
        ['Budi', 'Jakarta', 900000, 'cancelled'],
        ['Dedi', 'Bandung', 300000, 'pending'],
        ['Eka', 'Surabaya', 75000, 'paid'],
    ];
    foreach ($rows as [$customer, $city, $total, $status]) {
        \App\Models\Order::create(compact('customer', 'city', 'total', 'status'));
    }
}

private function countQueries(callable $fn): int
{
    $count = 0;
    \Illuminate\Support\Facades\DB::listen(function () use (&$count) {
        $count++;
    });
    $fn();

    return $count;
}

public function test_sample_1(): void
{
    $this->seedOrders();
    $stats = new \App\Services\OrderStats;
    $this->assertSame(550000, $stats->revenue());
    $this->assertSame(110000.0, $stats->averageOrderValue());
}

public function test_sample_2(): void
{
    $this->seedOrders();
    $this->assertSame(
        ['Jakarta' => 250000, 'Bandung' => 150000, 'Surabaya' => 150000],
        (new \App\Services\OrderStats)->revenueByCity(),
    );
}
