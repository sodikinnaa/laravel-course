<?php

namespace App\Services;

use App\Models\Order;
use Illuminate\Database\Eloquent\Builder;

class OrderStats
{
    private function paid(): Builder
    {
        return Order::where('status', 'paid');
    }

    public function revenue(): int
    {
        return (int) $this->paid()->sum('total');
    }

    public function averageOrderValue(): float
    {
        return round((float) $this->paid()->avg('total'), 2);
    }

    public function revenueByCity(): array
    {
        return $this->paid()
            ->selectRaw('city, SUM(total) as revenue')
            ->groupBy('city')
            ->orderByDesc('revenue')
            ->orderBy('city')
            ->pluck('revenue', 'city')
            ->map(fn ($v) => (int) $v)
            ->all();
    }

    public function topCustomers(int $limit = 3): array
    {
        return $this->paid()
            ->selectRaw('customer, SUM(total) as total_sum, COUNT(*) as orders_count')
            ->groupBy('customer')
            ->orderByDesc('total_sum')
            ->orderBy('customer')
            ->limit($limit)
            ->toBase()
            ->get()
            ->map(fn ($row) => [
                'customer' => $row->customer,
                'total' => (int) $row->total_sum,
                'orders' => (int) $row->orders_count,
            ])
            ->all();
    }
}
