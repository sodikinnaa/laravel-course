<?php

namespace App\Services;

use App\Models\Order;

class OrderStats
{
    public function revenue(): int
    {
        return 0;
    }

    public function averageOrderValue(): float
    {
        return 0.0;
    }

    public function revenueByCity(): array
    {
        return [];
    }

    public function topCustomers(int $limit = 3): array
    {
        return [];
    }
}
