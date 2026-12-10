<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class RegisterController extends Controller
{
    public function store(Request $request)
    {
        return response()->json([
            'message' => 'Registrasi berhasil',
            'user' => $request->all(),
        ], 201);
    }
}
