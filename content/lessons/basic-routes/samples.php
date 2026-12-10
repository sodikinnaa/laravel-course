<?php

public function test_sample_1(): void
{
    $this->get('/ping')->assertOk()->assertExactJson(['pong' => true]);
}

public function test_sample_2(): void
{
    $this->get('/hello/Budi')->assertOk()->assertExactJson(['message' => 'Halo, Budi!']);
}

public function test_sample_3(): void
{
    $this->get('/sum/2/3')->assertOk()->assertExactJson(['result' => 5]);
}
