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
        if ($other->currency !== $this->currency) {
            throw new \InvalidArgumentException('Mata uang berbeda');
        }

        return new Money($this->amount + $other->amount, $this->currency);
    }

    public function isZero(): bool
    {
        return $this->amount === 0;
    }

    public function format(): string
    {
        return $this->currency . ' ' . number_format($this->amount, 0, ',', '.');
    }
}
