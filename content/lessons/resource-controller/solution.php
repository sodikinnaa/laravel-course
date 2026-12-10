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
        $books = collect(self::BOOKS);

        if ($q = $request->query('q')) {
            $books = $books->filter(fn (array $book) => Str::contains($book['title'], $q, ignoreCase: true));
        }

        if ($request->query('sort') === 'year') {
            $books = $books->sortBy('year');
        }

        return response()->json(['data' => $books->values()->all()]);
    }

    public function show(int $id)
    {
        $book = collect(self::BOOKS)->firstWhere('id', $id);

        if ($book === null) {
            return response()->json(['message' => 'Buku tidak ditemukan'], 404);
        }

        return response()->json(['data' => $book]);
    }
}
