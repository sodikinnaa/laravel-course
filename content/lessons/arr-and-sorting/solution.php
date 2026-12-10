<?php

namespace App\Support;

use Illuminate\Support\Arr;

class Leaderboard
{
    public static function city(array $player): string
    {
        return data_get($player, 'address.city', 'Tidak diketahui');
    }

    public static function publicProfile(array $player): array
    {
        return Arr::except($player, ['email', 'password']);
    }

    public static function scores(array $players): array
    {
        return Arr::pluck($players, 'stats.score', 'name');
    }

    public static function ranking(array $players): array
    {
        return collect($players)
            ->sortBy([
                ['stats.score', 'desc'],
                ['stats.time', 'asc'],
            ])
            ->pluck('name')
            ->values()
            ->all();
    }
}
