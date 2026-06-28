<?php
declare(strict_types=1);

namespace App\Support;

final class Jwt
{
    public static function encode(array $payload): string
    {
        $secret = (string) Settings::get('jwt.secret');
        $expire = (int) Settings::get('jwt.expire', 28800);
        $header  = self::base64UrlEncode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $payload['iat'] = time();
        $payload['exp'] = time() + $expire;
        $body    = self::base64UrlEncode(json_encode($payload));
        $sig     = self::base64UrlEncode(hash_hmac('sha256', "$header.$body", $secret, true));

        return "$header.$body.$sig";
    }

    public static function decode(string $token): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return null;
        }

        [$header, $body, $sig] = $parts;
        $secret   = (string) Settings::get('jwt.secret');
        $expected = self::base64UrlEncode(hash_hmac('sha256', "$header.$body", $secret, true));

        if (!hash_equals($expected, $sig)) {
            return null;
        }

        $data = json_decode(self::base64UrlDecode($body), true);
        if (!$data) {
            return null;
        }

        if (isset($data['exp']) && $data['exp'] < time()) {
            return null;
        }

        return $data;
    }

    private static function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private static function base64UrlDecode(string $data): string
    {
        return base64_decode(
            strtr($data, '-_', '+/') . str_repeat('=', (4 - strlen($data) % 4) % 4)
        );
    }
}
