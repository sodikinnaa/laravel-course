<?php

function grade(int $score): string
{
    if ($score < 0 || $score > 100) {
        throw new \InvalidArgumentException('Nilai harus 0 sampai 100');
    }

    return match (true) {
        $score >= 85 => 'A',
        $score >= 70 => 'B',
        $score >= 55 => 'C',
        default => 'D',
    };
}

function make_discount(int $percent): Closure
{
    return fn (int $price): int => $price - intdiv($price * $percent, 100);
}

function passed_names(array $students): array
{
    $passed = array_filter($students, fn (array $s) => $s['score'] >= 55);

    return array_values(array_map(fn (array $s) => $s['name'], $passed));
}
