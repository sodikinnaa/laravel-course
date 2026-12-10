<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class RegisterController extends Controller
{
    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|min:3|max:50',
            'email' => 'required|email',
            'age' => 'required|integer|between:17,99',
            'password' => 'required|string|min:8|confirmed',
        ], [
            'name.required' => 'Nama wajib diisi.',
            'age.between' => 'Umur harus antara 17 dan 99 tahun.',
        ]);

        return response()->json([
            'message' => 'Registrasi berhasil',
            'user' => [
                'name' => $data['name'],
                'email' => $data['email'],
                'age' => (int) $data['age'],
            ],
        ], 201);
    }
}
