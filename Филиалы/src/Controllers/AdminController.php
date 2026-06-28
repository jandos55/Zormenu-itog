<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Services\Gis2Service;
use App\Services\MenuService;
use App\Support\JsonResponse;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class AdminController
{
    public function __construct(private readonly MenuService $menu) {}

    public function data(Request $request, Response $response): Response
    {
        try {
            return JsonResponse::ok($this->menu->getAdminPayload());
        } catch (\RuntimeException $e) {
            return JsonResponse::err($e->getMessage(), 503);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Сервер қатесі', 'ADMIN DATA');
        }
    }

    public function save(Request $request, Response $response): Response
    {
        $body = $request->getParsedBody() ?? [];

        try {
            $this->menu->saveSiteAndMenu($body);

            return JsonResponse::ok([
                'success' => true,
                'message' => 'Барлық өзгерістер сақталды ✅',
            ]);
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::err($e->getMessage());
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Сақтау қатесі', 'ADMIN SAVE');
        }
    }

    public function saveDishDiscounts(Request $request, Response $response): Response
    {
        $body = $request->getParsedBody() ?? [];

        try {
            $result = $this->menu->saveDishBranchDiscounts(
                (string) ($body['dishKey'] ?? ''),
                is_array($body['branchDiscounts'] ?? null) ? $body['branchDiscounts'] : []
            );

            return JsonResponse::ok([
                'success'         => true,
                'message'         => 'Филиал жеңілдігі сақталды ✅',
                'branchDiscounts' => $result['branchDiscounts'],
            ]);
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::err($e->getMessage());
        } catch (\RuntimeException $e) {
            return JsonResponse::err($e->getMessage(), 404);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Сақтау қатесі', 'ADMIN DISCOUNTS');
        }
    }

    public function resolveGis2(Request $request, Response $response): Response
    {
        $body = $request->getParsedBody() ?? [];
        $url  = trim((string) ($body['url'] ?? ''));

        try {
            $resolved = (new Gis2Service())->resolveFromUrl($url);

            return JsonResponse::ok([
                'success'   => true,
                'latitude'  => $resolved['latitude'],
                'longitude' => $resolved['longitude'],
                'address'   => $resolved['address'],
                'name'      => $resolved['name'],
            ]);
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::err($e->getMessage());
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, '2GIS қатесі', 'ADMIN GIS2');
        }
    }

    public function toggle(Request $request, Response $response): Response
    {
        $key = trim($request->getQueryParams()['key'] ?? '');

        if ($key === '') {
            return JsonResponse::err('dish_key керек');
        }

        try {
            return JsonResponse::ok($this->menu->toggleDish($key));
        } catch (\RuntimeException $e) {
            return JsonResponse::err($e->getMessage(), 404);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Сервер қатесі', 'ADMIN TOGGLE');
        }
    }
}
