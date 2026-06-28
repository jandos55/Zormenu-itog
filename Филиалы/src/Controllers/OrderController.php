<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Services\OrderService;
use App\Support\JsonResponse;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class OrderController
{
    public function __construct(private readonly OrderService $orders) {}

    public function store(Request $request, Response $response): Response
    {
        $body = $request->getParsedBody() ?? [];

        try {
            return JsonResponse::ok($this->orders->create($body));
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::err($e->getMessage());
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Тапсырыс сақталмады', 'ORDER CREATE');
        }
    }

    public function stats(Request $request, Response $response): Response
    {
        try {
            $query = $request->getQueryParams();

            return JsonResponse::ok($this->orders->getAnalytics([
                'period'   => (string) ($query['period'] ?? 'daily'),
                'month'    => (string) ($query['month'] ?? ''),
                'date'     => (string) ($query['date'] ?? ''),
                'source'   => (string) ($query['source'] ?? 'all'),
                'delivery' => (string) ($query['delivery'] ?? 'all'),
            ]));
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Есеп жүктелмеді', 'ORDER STATS');
        }
    }
}
