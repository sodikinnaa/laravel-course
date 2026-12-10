<?php

public function test_hidden_1(): void
{
    $this->get('/hello/Siti')->assertOk()->assertExactJson(['message' => 'Halo, Siti!']);
}

public function test_hidden_2(): void
{
    $this->get('/greet')->assertOk()->assertExactJson(['greeting' => 'Selamat datang, Tamu']);
}

public function test_hidden_3(): void
{
    $this->get('/greet/Rina')->assertOk()->assertExactJson(['greeting' => 'Selamat datang, Rina']);
}

public function test_hidden_4(): void
{
    $response = $this->get('/sum/40/2')->assertOk();
    $this->assertSame(42, $response->json('result'));
    $this->assertSame(0, $this->get('/sum/0/0')->json('result'));
}

public function test_hidden_5(): void
{
    $this->get('/sum/2/abc')->assertNotFound();
    $this->get('/sum/x/1')->assertNotFound();
}

public function test_hidden_6(): void
{
    $this->get('/ping')->assertHeader('Content-Type', 'application/json');
}
