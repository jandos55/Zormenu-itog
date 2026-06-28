<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Support\JsonResponse;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class ApiController
{
    public function index(Request $request, Response $response): Response
    {
        return JsonResponse::ok([
            'name'      => 'ZorMenu API',
            'endpoints' => [
                'GET  /api/menu',
                'POST /api/orders',
                'POST /api/auth/login',
                'GET  /api/auth/me',
                'POST /api/auth/change-password',
                'GET  /api/admin/data',
                'POST /api/admin/save',
                'PATCH /api/admin/toggle?key=',
                'GET  /api/admin/orders/stats',
                'POST /api/upload',
            ],
        ]);
    }
}
