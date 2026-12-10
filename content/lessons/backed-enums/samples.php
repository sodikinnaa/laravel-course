<?php

public function test_sample_1(): void
{
    $this->assertSame('paid', \App\Enums\OrderStatus::Paid->value);
    $this->assertSame('Dibayar', \App\Enums\OrderStatus::Paid->label());
}

public function test_sample_2(): void
{
    $pending = \App\Enums\OrderStatus::Pending;
    $this->assertTrue($pending->canTransitionTo(\App\Enums\OrderStatus::Paid));
    $this->assertFalse($pending->canTransitionTo(\App\Enums\OrderStatus::Shipped));
}
