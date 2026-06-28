<?php
declare(strict_types=1);

namespace App\Support;

use Psr\Http\Message\ResponseInterface as Response;
use Slim\Psr7\Response as SlimResponse;

final class JsonResponse
{
    public static function ok(array $data, int $status = 200): Response
    {
        return self::json($data, $status);
    }

    public static function err(string $message, int $status = 400): Response
    {
        return self::json(['error' => $message], $status);
    }

    /** 500 — production-да жалпы хабарлама, debug-та толық қате */
    public static function serverError(\Throwable $e, string $message, string $logTag): Response
    {
        error_log("[$logTag] " . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());

        if (Settings::debug()) {
            return self::json([
                'error'   => $message,
                'debug'   => $e->getMessage(),
                'type'    => $e::class,
                'file'    => $e->getFile(),
                'line'    => $e->getLine(),
                'trace'   => explode("\n", $e->getTraceAsString()),
            ], 500);
        }

        return self::err($message, 500);
    }

    private static function json(array $data, int $status): Response
    {
        $response = new SlimResponse($status);
        $response->getBody()->write(
            json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)
        );

        return $response->withHeader('Content-Type', 'application/json; charset=UTF-8');
    }
}
