<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Order extends Model
{
    protected $fillable = ['customer', 'city', 'total', 'status'];

    protected function casts(): array
    {
        return ['total' => 'integer'];
    }
}
