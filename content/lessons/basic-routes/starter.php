<?php

use Illuminate\Support\Facades\Route;

// Tulis route kamu di sini.
Route::get('/ping', function () {
    return ['pong' => false];
});
