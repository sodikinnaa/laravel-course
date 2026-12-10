<?php

private function validData(array $overrides = []): array
{
    return array_merge([
        'name' => 'Budi Santoso',
        'email' => 'budi@example.com',
        'age' => 20,
        'password' => 'rahasia123',
        'password_confirmation' => 'rahasia123',
    ], $overrides);
}

public function test_sample_1(): void
{
    $this->postJson('/register', $this->validData())
        ->assertStatus(201)
        ->assertExactJson([
            'message' => 'Registrasi berhasil',
            'user' => ['name' => 'Budi Santoso', 'email' => 'budi@example.com', 'age' => 20],
        ]);
}

public function test_sample_2(): void
{
    $this->postJson('/register', $this->validData(['name' => '']))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['name' => 'Nama wajib diisi.']);
}

public function test_sample_3(): void
{
    $this->postJson('/register', $this->validData(['email' => 'bukan-email']))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['email']);
}
