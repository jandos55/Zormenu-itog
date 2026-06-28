<?php

declare(strict_types=1);

namespace App\Support;

final class Settings
{
    /** @var array<string, mixed> */
    private static array $data = [];

    /** @param array<string, mixed> $settings */
    public static function load(array $settings): void
    {
        self::$data = $settings;
    }

    public static function all(): array
    {
        return self::$data;
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        $value = self::$data;
        foreach (explode('.', $key) as $segment) {
            if (!is_array($value) || !array_key_exists($segment, $value)) {
                return $default;
            }
            $value = $value[$segment];
        }

        return $value;
    }

    public static function debug(): bool
    {
        return (bool) self::get('app.debug', false);
    }
}
