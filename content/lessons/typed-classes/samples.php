<?php

public function test_sample_1(): void
{
    $this->assertSame('IDR 15.000', (new \App\Support\Money(15000))->format());
    $this->assertSame('USD 250', (new \App\Support\Money(250, 'USD'))->format());
}

public function test_sample_2(): void
{
    $total = (new \App\Support\Money(1000))->add(new \App\Support\Money(500));
    $this->assertSame(1500, $total->amount);
    $this->assertSame('IDR', $total->currency);
}
