<?php

public function test_hidden_1(): void
{
    $this->assertSame('halo-dunia-apa-kabar', \App\Support\TextHelper::slug('  Halo,   Dunia!! Apa Kabar? '));
    $this->assertSame('tips-trik-php-8', \App\Support\TextHelper::slug('Tips & Trik PHP 8'));
}

public function test_hidden_2(): void
{
    $this->assertSame('Pendek', \App\Support\TextHelper::excerpt('Pendek'));
    $this->assertSame('Satu dua...', \App\Support\TextHelper::excerpt('Satu dua tiga empat lima', 9));
}

public function test_hidden_3(): void
{
    $this->assertSame('Laravel Dojo', \App\Support\TextHelper::headline('LARAVEL dojo'));
}

public function test_hidden_4(): void
{
    $this->assertSame('s*************@mail.id', \App\Support\TextHelper::maskEmail('siti.nurhaliza@mail.id'));
    $this->assertSame('a@b.co', \App\Support\TextHelper::maskEmail('a@b.co'));
}

public function test_hidden_5(): void
{
    $this->assertSame('SNH', \App\Support\TextHelper::initials('  siti   nur  haliza '));
    $this->assertSame('A', \App\Support\TextHelper::initials('Ani'));
}

public function test_hidden_6(): void
{
    $this->assertSame('ÉV', \App\Support\TextHelper::initials('élan vital'));
}
