<?php

public function test_hidden_1(): void
{
    $this->postJson('/register', $this->validData(['age' => 16]))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['age' => 'Umur harus antara 17 dan 99 tahun.']);
    $this->postJson('/register', $this->validData(['age' => 100]))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['age' => 'Umur harus antara 17 dan 99 tahun.']);
}

public function test_hidden_2(): void
{
    $this->postJson('/register', $this->validData(['age' => 'dua puluh']))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['age']);
    $this->postJson('/register', $this->validData(['age' => 17]))->assertStatus(201);
    $this->postJson('/register', $this->validData(['age' => 99]))->assertStatus(201);
}

public function test_hidden_3(): void
{
    $this->postJson('/register', $this->validData(['password_confirmation' => 'beda12345']))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['password']);
    $this->postJson('/register', $this->validData(['password' => 'pendek', 'password_confirmation' => 'pendek']))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['password']);
}

public function test_hidden_4(): void
{
    $this->postJson('/register', $this->validData(['name' => 'Al']))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['name']);
    $this->postJson('/register', $this->validData(['name' => str_repeat('a', 51)]))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['name']);
}

public function test_hidden_5(): void
{
    $this->postJson('/register', [])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['name' => 'Nama wajib diisi.', 'email', 'age', 'password']);
}

public function test_hidden_6(): void
{
    $response = $this->postJson('/register', $this->validData(['is_admin' => true, 'age' => 45]))
        ->assertStatus(201);
    $this->assertSame(45, $response->json('user.age'));
    $this->assertSame(['name', 'email', 'age'], array_keys($response->json('user')));
    $this->assertStringNotContainsString('rahasia123', $response->getContent());
}
