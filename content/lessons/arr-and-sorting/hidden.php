<?php

public function test_hidden_1(): void
{
    $this->assertSame('Tidak diketahui', \App\Support\Leaderboard::city(['name' => 'X', 'address' => []]));
    $this->assertSame('Tidak diketahui', \App\Support\Leaderboard::city([]));
    $this->assertSame('Surabaya', \App\Support\Leaderboard::city(['address' => ['city' => 'Surabaya', 'zip' => '60111']]));
}

public function test_hidden_2(): void
{
    $player = [
        'name' => 'Dewi',
        'email' => 'dewi@mail.com',
        'password' => 'rahasia',
        'address' => ['city' => 'Bogor'],
        'stats' => ['score' => 10, 'time' => 5],
    ];
    $this->assertSame([
        'name' => 'Dewi',
        'address' => ['city' => 'Bogor'],
        'stats' => ['score' => 10, 'time' => 5],
    ], \App\Support\Leaderboard::publicProfile($player));
}

public function test_hidden_3(): void
{
    $this->assertSame(['name' => 'Eko'], \App\Support\Leaderboard::publicProfile(['name' => 'Eko']));
}

public function test_hidden_4(): void
{
    $players = [
        ['name' => 'P1', 'stats' => ['score' => 50, 'time' => 300]],
        ['name' => 'P2', 'stats' => ['score' => 70, 'time' => 400]],
        ['name' => 'P3', 'stats' => ['score' => 50, 'time' => 100]],
        ['name' => 'P4', 'stats' => ['score' => 100, 'time' => 999]],
        ['name' => 'P5', 'stats' => ['score' => 50, 'time' => 200]],
    ];
    $this->assertSame(['P4', 'P2', 'P3', 'P5', 'P1'], \App\Support\Leaderboard::ranking($players));
}

public function test_hidden_5(): void
{
    $this->assertSame([], \App\Support\Leaderboard::ranking([]));
    $this->assertSame([], \App\Support\Leaderboard::scores([]));
}

public function test_hidden_6(): void
{
    $players = [
        ['name' => 'Zed', 'stats' => ['score' => 1, 'time' => 1]],
        ['name' => 'Ayu', 'stats' => ['score' => 3, 'time' => 1]],
    ];
    $this->assertSame(['Zed' => 1, 'Ayu' => 3], \App\Support\Leaderboard::scores($players));
    $this->assertSame(['Ayu', 'Zed'], \App\Support\Leaderboard::ranking($players));
}
