<?php

namespace App\Support;

use Illuminate\Support\Str;

class TextHelper
{
    public static function slug(string $title): string
    {
        return $title;
    }

    public static function excerpt(string $text, int $limit = 20): string
    {
        return $text;
    }

    public static function headline(string $text): string
    {
        return $text;
    }

    public static function maskEmail(string $email): string
    {
        return $email;
    }

    public static function initials(string $name): string
    {
        return '';
    }
}
