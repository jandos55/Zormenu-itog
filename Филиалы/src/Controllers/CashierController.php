<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Services\CashierService;
use App\Support\JsonResponse;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class CashierController
{
    public function __construct(private readonly CashierService $cashier) {}

    public function orders(Request $request, Response $response): Response
    {
        $query    = $request->getQueryParams();
        $branchId = max(0, (int) ($query['branchId'] ?? 0));
        $token    = trim((string) ($query['token'] ?? ''));
        $section  = trim((string) ($query['section'] ?? 'pending'));

        try {
            $branch = $this->cashier->getBranchInfo($branchId, $token);
            $orders = $this->cashier->getOrders($branchId, $token, $section);

            return JsonResponse::ok([
                'branch'  => $branch,
                'section' => $section,
                'orders'  => $orders,
            ]);
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::err($e->getMessage(), 403);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Тапсырыстар жүктелмеді', 'CASHIER ORDERS');
        }
    }

    public function markPaid(Request $request, Response $response, array $args): Response
    {
        return $this->action($request, $response, $args, 'markPaid');
    }

    public function markUnpaid(Request $request, Response $response, array $args): Response
    {
        return $this->action($request, $response, $args, 'markUnpaid');
    }

    public function restorePending(Request $request, Response $response, array $args): Response
    {
        return $this->action($request, $response, $args, 'restorePending');
    }

    private function action(Request $request, Response $response, array $args, string $method): Response
    {
        $orderId  = max(0, (int) ($args['id'] ?? 0));
        $body     = $request->getParsedBody() ?? [];
        $branchId = max(0, (int) ($body['branchId'] ?? 0));
        $token    = trim((string) ($body['token'] ?? ''));

        try {
            return JsonResponse::ok($this->cashier->$method($orderId, $branchId, $token));
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::err($e->getMessage());
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Статус жаңартылмады', 'CASHIER ACTION');
        }
    }
}
