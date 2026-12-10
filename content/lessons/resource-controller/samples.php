<?php

public function test_sample_1(): void
{
    $response = $this->get('/books')->assertOk();
    $this->assertCount(5, $response->json('data'));
    $this->assertSame('Laravel Up & Running', $response->json('data.0.title'));
}

public function test_sample_2(): void
{
    $this->get('/books/4')
        ->assertOk()
        ->assertExactJson(['data' => ['id' => 4, 'title' => 'Clean Code', 'year' => 2008]]);
}

public function test_sample_3(): void
{
    $response = $this->get('/books?q=laravel')->assertOk();
    $this->assertSame([1, 3, 5], array_column($response->json('data'), 'id'));
}
