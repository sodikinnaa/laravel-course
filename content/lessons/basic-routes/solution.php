<?php

use Illuminate\Support\Facades\Route;

Route::get('/ping', function () {
    return ['pong' => true];
});

Route::get('/hello/{name}', function (string $name) {
    return ['message' => "Halo, $name!"];
});

Route::get('/greet/{name?}', function (string $name = 'Tamu') {
    return ['greeting' => "Selamat datang, $name"];
});

Route::get('/sum/{a}/{b}', function (string $a, string $b) {
    return ['result' => (int) $a + (int) $b];
})->whereNumber(['a', 'b']);
