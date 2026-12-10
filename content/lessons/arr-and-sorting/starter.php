<?php

namespace App\Support;

use Illuminate\Support\Arr;

class Leaderboard
{
    public static function city(array $player): string
    {
        return $player['address']['city'];
    }

    public static function publicProfile(array $player): array
    {
        return $player;
    }

    public static function scores(array $players): array
    {
        return [];
    }

    public static function ranking(array $players): array
    {
        return [];
    }
}
