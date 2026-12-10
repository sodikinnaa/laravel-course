<?php

public function test_hidden_1(): void
{
    $report = new \App\Support\SalesReport([]);
    $this->assertSame(0, $report->totalRevenue());
    $this->assertSame([], $report->revenueByCity());
    $this->assertSame([], $report->bigOrderIds(1));
}

public function test_hidden_2(): void
{
    $report = new \App\Support\SalesReport([
        ['id' => 7, 'city' => 'Surabaya', 'qty' => 3, 'price' => 15000, 'status' => 'cancelled'],
        ['id' => 8, 'city' => 'Surabaya', 'qty' => 1, 'price' => 15000, 'status' => 'pending'],
    ]);
    $this->assertSame(0, $report->totalRevenue());
    $this->assertSame([], $report->revenueByCity());
}

public function test_hidden_3(): void
{
    $report = new \App\Support\SalesReport([
        ['id' => 1, 'city' => 'Yogyakarta', 'qty' => 1, 'price' => 5000, 'status' => 'paid'],
        ['id' => 2, 'city' => 'Medan', 'qty' => 2, 'price' => 7000, 'status' => 'paid'],
        ['id' => 3, 'city' => 'Bali', 'qty' => 3, 'price' => 1000, 'status' => 'paid'],
        ['id' => 4, 'city' => 'Medan', 'qty' => 1, 'price' => 6000, 'status' => 'paid'],
        ['id' => 5, 'city' => 'Aceh', 'qty' => 9, 'price' => 9000, 'status' => 'cancelled'],
    ]);
    $this->assertSame(['Bali' => 3000, 'Medan' => 20000, 'Yogyakarta' => 5000], $report->revenueByCity());
    $this->assertSame(28000, $report->totalRevenue());
}

public function test_hidden_4(): void
{
    $report = new \App\Support\SalesReport($this->orders());
    $this->assertSame([2], $report->bigOrderIds(60000));
    $this->assertSame([1, 2, 4], $report->bigOrderIds(30000));
    $this->assertSame([], $report->bigOrderIds(1000000));
}

public function test_hidden_5(): void
{
    $report = new \App\Support\SalesReport([
        ['id' => 10, 'city' => 'Depok', 'qty' => 1, 'price' => 1000, 'status' => 'pending'],
        ['id' => 11, 'city' => 'Depok', 'qty' => 4, 'price' => 2500, 'status' => 'paid'],
        ['id' => 12, 'city' => 'Bogor', 'qty' => 2, 'price' => 5000, 'status' => 'paid'],
    ]);
    $this->assertSame([11, 12], $report->bigOrderIds(10000));
}
