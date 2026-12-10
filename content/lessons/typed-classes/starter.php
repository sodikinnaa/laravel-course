<?php

namespace App\Support;

final readonly class Money
{
    public function __construct(
        public int $amount,
        public string $currency = 'IDR',
    ) {}

    public function add(Money $other): Money
    {
        throw new \RuntimeException('Belum dikerjakan');
    }

    public function isZero(): bool
    {
        throw new \RuntimeException('Belum dikerjakan');
    }

    public function format(): string
    {
        throw new \RuntimeException('Belum dikerjakan');
    }
}
