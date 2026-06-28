<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Support\JsonResponse;
use App\Support\Jwt;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Server\MiddlewareInterface;
use Psr\Http\Server\RequestHandlerInterface;

final class JwtAuthMiddleware implements MiddlewareInterface
{
    public function process(
        ServerRequestInterface $request,
        RequestHandlerInterface $handler
    ): ResponseInterface {
        $header = $request->getHeaderLine('Authorization');

        if (!str_starts_with($header, 'Bearer ')) {
            return JsonResponse::err('Кіру керек', 401);
        }

        $data = Jwt::decode(substr($header, 7));
        if (!$data || empty($data['adminId'])) {
            return JsonResponse::err('Сессия мерзімі өтті. Қайта кіріңіз.', 401);
        }

        return $handler->handle($request->withAttribute('admin', $data));
    }
}
