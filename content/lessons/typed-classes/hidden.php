<?php

public function test_hidden_1(): void
{
    $a = new \App\Support\Money(1000);
    $b = $a->add(new \App\Support\Money(2000));
    $this->assertNotSame($a, $b);
    $this->assertSame(1000, $a->amount);
    $this->assertSame(3000, $b->amount);
}

public function test_hidden_2(): void
{
    $this->expectException(\InvalidArgumentException::class);
    (new \App\Support\Money(1000))->add(new \App\Support\Money(1000, 'USD'));
}

public function test_hidden_3(): void
{
    $this->assertTrue((new \App\Support\Money(0))->isZero());
    $this->assertFalse((new \App\Support\Money(1))->isZero());
    $this->assertFalse((new \App\Support\Money(-5))->isZero());
}

public function test_hidden_4(): void
{
    $this->assertSame('IDR 1.250.000', (new \App\Support\Money(1250000))->format());
    $this->assertSame('IDR 0', (new \App\Support\Money(0))->format());
    $this->assertSame('EUR 999', (new \App\Support\Money(999, 'EUR'))->format());
}

public function test_hidden_5(): void
{
    $m = new \App\Support\Money(100);
    $this->expectException(\Error::class);
    $m->amount = 200;
}

public function test_hidden_6(): void
{
    $ref = new \ReflectionClass(\App\Support\Money::class);
    $this->assertTrue($ref->isReadOnly());
    $this->assertTrue($ref->isFinal());
}
