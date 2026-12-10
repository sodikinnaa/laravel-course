<?php

private function players(): array
{
    return [
        ['name' => 'Ani', 'email' => 'ani@mail.com', 'address' => ['city' => 'Bandung'], 'stats' => ['score' => 80, 'time' => 120]],
        ['name' => 'Budi', 'email' => 'budi@mail.com', 'stats' => ['score' => 95, 'time' => 200]],
        ['name' => 'Citra', 'email' => 'citra@mail.com', 'address' => ['city' => 'Medan'], 'stats' => ['score' => 80, 'time' => 90]],
    ];
}

public function test_sample_1(): void
{
    $players = $this->players();
    $this->assertSame('Bandung', \App\Support\Leaderboard::city($players[0]));
    $this->assertSame('Tidak diketahui', \App\Support\Leaderboard::city($players[1]));
}

public function test_sample_2(): void
{
    $this->assertSame(['Budi', 'Citra', 'Ani'], \App\Support\Leaderboard::ranking($this->players()));
}

public function test_sample_3(): void
{
    $this->assertSame(['Ani' => 80, 'Budi' => 95, 'Citra' => 80], \App\Support\Leaderboard::scores($this->players()));
}
