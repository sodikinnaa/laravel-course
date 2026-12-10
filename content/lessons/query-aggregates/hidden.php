<?php

public function test_hidden_1(): void
{
    $stats = new \App\Services\OrderStats;
    $this->assertSame(0, $stats->revenue());
    $this->assertSame(0.0, $stats->averageOrderValue());
    $this->assertSame([], $stats->revenueByCity());
    $this->assertSame([], $stats->topCustomers());
}

public function test_hidden_2(): void
{
    foreach ([10000, 20000, 20001] as $total) {
        \App\Models\Order::create(['customer' => 'X', 'city' => 'Bogor', 'total' => $total, 'status' => 'paid']);
    }
    \App\Models\Order::create(['customer' => 'X', 'city' => 'Bogor', 'total' => 999999, 'status' => 'pending']);
    $stats = new \App\Services\OrderStats;
    $this->assertSame(16667.0, $stats->averageOrderValue());
    $this->assertSame(50001, $stats->revenue());
}

public function test_hidden_3(): void
{
    $this->seedOrders();
    $this->assertSame([
        ['customer' => 'Budi', 'total' => 250000, 'orders' => 1],
        ['customer' => 'Ani', 'total' => 150000, 'orders' => 2],
        ['customer' => 'Citra', 'total' => 75000, 'orders' => 1],
    ], (new \App\Services\OrderStats)->topCustomers());
}

public function test_hidden_4(): void
{
    $this->seedOrders();
    $stats = new \App\Services\OrderStats;
    $this->assertSame([['customer' => 'Budi', 'total' => 250000, 'orders' => 1]], $stats->topCustomers(1));
    $this->assertCount(4, $stats->topCustomers(10));
    $this->assertSame('Eka', $stats->topCustomers(10)[3]['customer']);
}

public function test_hidden_5(): void
{
    $this->seedOrders();
    $stats = new \App\Services\OrderStats;
    $this->assertSame(1, $this->countQueries(fn () => $stats->revenueByCity()));
    $this->assertSame(1, $this->countQueries(fn () => $stats->topCustomers(2)));
    $this->assertSame(1, $this->countQueries(fn () => $stats->revenue()));
}

public function test_hidden_6(): void
{
    $rows = [['Zul', 'Ambon', 5000], ['Ayu', 'Ternate', 5000], ['Ayu', 'Ambon', 1000]];
    foreach ($rows as [$customer, $city, $total]) {
        \App\Models\Order::create(['customer' => $customer, 'city' => $city, 'total' => $total, 'status' => 'paid']);
    }
    $stats = new \App\Services\OrderStats;
    $this->assertSame(['Ambon' => 6000, 'Ternate' => 5000], $stats->revenueByCity());
    $this->assertSame(['Ayu', 'Zul'], array_column($stats->topCustomers(), 'customer'));
    $this->assertSame(3666.67, $stats->averageOrderValue());
}
