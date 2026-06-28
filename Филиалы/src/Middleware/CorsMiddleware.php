<?php
declare(strict_types=1);

namespace App\Middleware;

use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Server\MiddlewareInterface;
use Psr\Http\Server\RequestHandlerInterface;
use Slim\Psr7\Response;

final class CorsMiddleware implements MiddlewareInterface
{
    public function process(
        ServerRequestInterface $request,
        RequestHandlerInterface $handler
    ): ResponseInterface {
        $origin = $request->getHeaderLine('Origin');
        $host   = $request->getUri()->getHost();

        $allowed = $origin === ''
            || str_contains($host, 'localhost')
            || preg_match('/^https?:\/\/([\w-]+\.)?zormenu\.kz$/', $origin)
            || preg_match('/^http:\/\/localhost(:\d+)?$/', $origin);

        if ($request->getMethod() === 'OPTIONS') {
            $response = new Response(204);
            return $this->withCorsHeaders($response, $origin, $allowed);
        }

        $response = $handler->handle($request);

        if (str_starts_with($request->getUri()->getPath(), '/api')) {
            $response = $response->withHeader('Content-Type', 'application/json; charset=UTF-8');
        }

        return $this->withCorsHeaders($response, $origin, $allowed);
    }

    private function withCorsHeaders(
        ResponseInterface $response,
        string $origin,
        bool $allowed
    ): ResponseInterface {
        if ($allowed && $origin !== '') {
            $response = $response
                ->withHeader('Access-Control-Allow-Origin', $origin)
                ->withHeader('Access-Control-Allow-Credentials', 'true');
        }

        return $response
            ->withHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
            ->withHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
}
