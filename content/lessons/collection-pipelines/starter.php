<?php

namespace App\Support;

class SalesReport
{
    public function __construct(private array $orders) {}

    public function totalRevenue(): int
    {
        return 0;
    }

    public function revenueByCity(): array
    {
        return [];
    }

    public function bigOrderIds(int $min): array
    {
        return [];
    }
}
