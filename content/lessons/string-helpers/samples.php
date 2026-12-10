<?php

public function test_sample_1(): void
{
    $this->assertSame('belajar-laravel-13', \App\Support\TextHelper::slug('Belajar Laravel 13!'));
    $this->assertSame('Cara Cepat Belajar Php', \App\Support\TextHelper::headline('cara cepat belajar php'));
}

public function test_sample_2(): void
{
    $this->assertSame('Laravel membuat web...', \App\Support\TextHelper::excerpt('Laravel membuat web jadi menyenangkan'));
}

public function test_sample_3(): void
{
    $this->assertSame('b***@example.com', \App\Support\TextHelper::maskEmail('budi@example.com'));
    $this->assertSame('BS', \App\Support\TextHelper::initials('budi santoso'));
}
