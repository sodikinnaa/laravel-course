<?php

public function test_hidden_1(): void
{
    $this->get('/books/99')
        ->assertNotFound()
        ->assertExactJson(['message' => 'Buku tidak ditemukan']);
}

public function test_hidden_2(): void
{
    $response = $this->get('/books?sort=year')->assertOk();
    $this->assertSame([4, 3, 5, 2, 1], array_column($response->json('data'), 'id'));
}

public function test_hidden_3(): void
{
    $response = $this->get('/books?q=LARAVEL&sort=year')->assertOk();
    $this->assertSame([3, 5, 1], array_column($response->json('data'), 'id'));
}

public function test_hidden_4(): void
{
    $this->get('/books?q=python')->assertOk()->assertExactJson(['data' => []]);
}

public function test_hidden_5(): void
{
    $response = $this->get('/books?q=pattern')->assertOk();
    $this->assertSame([2], array_column($response->json('data'), 'id'));
    $this->assertSame([0], array_keys($response->json('data')));
}

public function test_hidden_6(): void
{
    $this->get('/books/1')->assertOk()->assertJsonPath('data.title', 'Laravel Up & Running');
    $this->get('/books/5')->assertOk()->assertJsonPath('data.year', 2020);
}
