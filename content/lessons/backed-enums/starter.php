<?php

namespace App\Enums;

enum OrderStatus: string
{
    case Pending = 'pending';

    public function label(): string
    {
        return '';
    }

    public function isFinal(): bool
    {
        return false;
    }

    public function canTransitionTo(OrderStatus $next): bool
    {
        return false;
    }

    public static function labels(): array
    {
        return [];
    }
}
