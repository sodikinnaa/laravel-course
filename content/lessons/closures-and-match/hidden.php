<?php

public function test_hidden_1(): void
{
    $this->assertSame('A', grade(85));
    $this->assertSame('A', grade(100));
    $this->assertSame('B', grade(84));
    $this->assertSame('B', grade(70));
    $this->assertSame('C', grade(69));
    $this->assertSame('C', grade(55));
    $this->assertSame('D', grade(54));
    $this->assertSame('D', grade(0));
}

public function test_hidden_2(): void
{
    $this->expectException(\InvalidArgumentException::class);
    grade(101);
}

public function test_hidden_3(): void
{
    $this->expectException(\InvalidArgumentException::class);
    grade(-1);
}

public function test_hidden_4(): void
{
    $half = make_discount(50);
    $none = make_discount(0);
    $this->assertInstanceOf(\Closure::class, $half);
    $this->assertSame(5000, $half(10000));
    $this->assertSame(5000, $half(9999));
    $this->assertSame(1234, $none(1234));
    $this->assertSame(0, make_discount(100)(80000));
}

public function test_hidden_5(): void
{
    $students = [
        ['name' => 'Dedi', 'score' => 10],
        ['name' => 'Eka', 'score' => 54],
        ['name' => 'Fajar', 'score' => 100],
        ['name' => 'Gita', 'score' => 77],
    ];
    $this->assertSame(['Fajar', 'Gita'], passed_names($students));
}

public function test_hidden_6(): void
{
    $this->assertSame([], passed_names([]));
    $this->assertSame([], passed_names([['name' => 'Hadi', 'score' => 0]]));
}
