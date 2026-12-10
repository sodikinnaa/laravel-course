<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Str;

class BookController extends Controller
{
    public const BOOKS = [
        ['id' => 1, 'title' => 'Laravel Up & Running', 'year' => 2023],
        ['id' => 2, 'title' => 'PHP Objects, Patterns, and Practice', 'year' => 2021],
        ['id' => 3, 'title' => 'Belajar Laravel dari Nol', 'year' => 2019],
        ['id' => 4, 'title' => 'Clean Code', 'year' => 2008],
        ['id' => 5, 'title' => 'Domain-Driven Laravel', 'year' => 2020],
    ];

    public function index(Request $request)
    {
        return response()->json(['data' => []]);
    }

    public function show(int $id)
    {
        return response()->json(['data' => null]);
    }
}
