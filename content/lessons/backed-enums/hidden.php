<?php

public function test_hidden_1(): void
{
    $this->assertSame(\App\Enums\OrderStatus::Shipped, \App\Enums\OrderStatus::from('shipped'));
    $this->assertSame(\App\Enums\OrderStatus::Cancelled, \App\Enums\OrderStatus::tryFrom('cancelled'));
    $this->assertNull(\App\Enums\OrderStatus::tryFrom('refunded'));
    $this->assertCount(4, \App\Enums\OrderStatus::cases());
}

public function test_hidden_2(): void
{
    $this->assertSame('Menunggu Pembayaran', \App\Enums\OrderStatus::Pending->label());
    $this->assertSame('Dikirim', \App\Enums\OrderStatus::Shipped->label());
    $this->assertSame('Dibatalkan', \App\Enums\OrderStatus::Cancelled->label());
}

public function test_hidden_3(): void
{
    $this->assertFalse(\App\Enums\OrderStatus::Pending->isFinal());
    $this->assertFalse(\App\Enums\OrderStatus::Paid->isFinal());
    $this->assertTrue(\App\Enums\OrderStatus::Shipped->isFinal());
    $this->assertTrue(\App\Enums\OrderStatus::Cancelled->isFinal());
}

public function test_hidden_4(): void
{
    $s = \App\Enums\OrderStatus::class;
    $this->assertTrue($s::Pending->canTransitionTo($s::Cancelled));
    $this->assertTrue($s::Paid->canTransitionTo($s::Shipped));
    $this->assertTrue($s::Paid->canTransitionTo($s::Cancelled));
    $this->assertFalse($s::Paid->canTransitionTo($s::Pending));
    $this->assertFalse($s::Paid->canTransitionTo($s::Paid));
}

public function test_hidden_5(): void
{
    $s = \App\Enums\OrderStatus::class;
    foreach ($s::cases() as $next) {
        $this->assertFalse($s::Shipped->canTransitionTo($next));
        $this->assertFalse($s::Cancelled->canTransitionTo($next));
    }
}

public function test_hidden_6(): void
{
    $this->assertSame([
        'pending' => 'Menunggu Pembayaran',
        'paid' => 'Dibayar',
        'shipped' => 'Dikirim',
        'cancelled' => 'Dibatalkan',
    ], \App\Enums\OrderStatus::labels());
}
