<?php

namespace App\Support;

use Illuminate\Support\Str;

class TextHelper
{
    public static function slug(string $title): string
    {
        return Str::slug($title);
    }

    public static function excerpt(string $text, int $limit = 20): string
    {
        return Str::limit($text, $limit);
    }

    public static function headline(string $text): string
    {
        return Str::title($text);
    }

    public static function maskEmail(string $email): string
    {
        $name = Str::before($email, '@');

        return Str::mask($name, '*', 1) . '@' . Str::after($email, '@');
    }

    public static function initials(string $name): string
    {
        $letters = Str::of($name)
            ->squish()
            ->explode(' ')
            ->filter()
            ->map(fn (string $word) => Str::substr($word, 0, 1))
            ->implode('');

        return Str::upper($letters);
    }
}
