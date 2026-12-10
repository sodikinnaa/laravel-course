<?php

public function test_sample_1(): void
{
    $this->assertSame('A', grade(90));
    $this->assertSame('C', grade(60));
}

public function test_sample_2(): void
{
    $discount = make_discount(10);
    $this->assertSame(22500, $discount(25000));
}

public function test_sample_3(): void
{
    $students = [
        ['name' => 'Ani', 'score' => 90],
        ['name' => 'Budi', 'score' => 40],
        ['name' => 'Citra', 'score' => 55],
    ];
    $this->assertSame(['Ani', 'Citra'], passed_names($students));
}
