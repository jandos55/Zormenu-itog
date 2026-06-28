<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Services\KitchenService;
use App\Support\JsonResponse;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class KitchenController
{
    public function __construct(private readonly KitchenService $kitchen) {}

    public function orders(Request $request, Response $response): Response
    {
        $query    = $request->getQueryParams();
        $branchId = max(0, (int) ($query['branchId'] ?? 0));
        $token    = trim((string) ($query['token'] ?? ''));
        $section  = trim((string) ($query['section'] ?? 'active'));

        try {
            $branch = $this->kitchen->getBranchInfo($branchId, $token);
            $orders = $this->kitchen->getOrders($branchId, $token, $section);

            return JsonResponse::ok([
                'branch'  => $branch,
                'section' => $section,
                'orders'  => $orders,
            ]);
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::err($e->getMessage(), 403);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Тапсырыстар жүктелмеді', 'KITCHEN ORDERS');
        }
    }

    public function markReady(Request $request, Response $response, array $args): Response
    {
        $orderId  = max(0, (int) ($args['id'] ?? 0));
        $body     = $request->getParsedBody() ?? [];
        $branchId = max(0, (int) ($body['branchId'] ?? 0));
        $token    = trim((string) ($body['token'] ?? ''));

        try {
            return JsonResponse::ok($this->kitchen->markReady($orderId, $branchId, $token));
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::err($e->getMessage());
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Статус жаңартылмады', 'KITCHEN READY');
        }
    }
}
