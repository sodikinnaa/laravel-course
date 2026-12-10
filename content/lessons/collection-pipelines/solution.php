<?php

namespace App\Support;

use Illuminate\Support\Collection;

class SalesReport
{
    public function __construct(private array $orders) {}

    private function paid(): Collection
    {
        return collect($this->orders)->where('status', 'paid');
    }

    public function totalRevenue(): int
    {
        return $this->paid()->sum(fn (array $o) => $o['qty'] * $o['price']);
    }

    public function revenueByCity(): array
    {
        return $this->paid()
            ->groupBy('city')
            ->map(fn (Collection $g) => $g->sum(fn (array $o) => $o['qty'] * $o['price']))
            ->sortKeys()
            ->all();
    }

    public function bigOrderIds(int $min): array
    {
        return $this->paid()
            ->filter(fn (array $o) => $o['qty'] * $o['price'] >= $min)
            ->pluck('id')
            ->values()
            ->all();
    }
}
