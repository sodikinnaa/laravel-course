<?php

private function orders(): array
{
    return [
        ['id' => 1, 'city' => 'Bandung', 'qty' => 2, 'price' => 25000, 'status' => 'paid'],
        ['id' => 2, 'city' => 'Jakarta', 'qty' => 1, 'price' => 100000, 'status' => 'paid'],
        ['id' => 3, 'city' => 'Bandung', 'qty' => 5, 'price' => 10000, 'status' => 'pending'],
        ['id' => 4, 'city' => 'Bandung', 'qty' => 1, 'price' => 30000, 'status' => 'paid'],
    ];
}

public function test_sample_1(): void
{
    $report = new \App\Support\SalesReport($this->orders());
    $this->assertSame(180000, $report->totalRevenue());
}

public function test_sample_2(): void
{
    $report = new \App\Support\SalesReport($this->orders());
    $this->assertSame(['Bandung' => 80000, 'Jakarta' => 100000], $report->revenueByCity());
}

public function test_sample_3(): void
{
    $report = new \App\Support\SalesReport($this->orders());
    $this->assertSame([1, 2], $report->bigOrderIds(50000));
}
