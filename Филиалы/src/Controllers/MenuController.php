<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Services\MenuService;
use App\Support\JsonResponse;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class MenuController
{
    public function __construct(private readonly MenuService $menu) {}

    public function index(Request $request, Response $response): Response
    {
        try {
            return JsonResponse::ok($this->menu->getPublicPayload());
        } catch (\RuntimeException $e) {
            return JsonResponse::err($e->getMessage(), 503);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Сервер қатесі', 'MENU');
        }
    }
}
