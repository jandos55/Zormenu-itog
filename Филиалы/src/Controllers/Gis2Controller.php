<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Services\Gis2Service;
use App\Support\JsonResponse;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class Gis2Controller
{
    /** GET /api/suggest?q= — 2GIS прокси, тек name/full_name/lat/lon */
    public function suggestApi(Request $request, Response $response): Response
    {
        $query = trim((string) ($request->getQueryParams()['q'] ?? ''));

        if (mb_strlen($query) < 3) {
            return JsonResponse::ok(['items' => []]);
        }

        try {
            $items = (new Gis2Service())->suggestForApi($query);

            return JsonResponse::ok(['items' => $items]);
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::ok(['items' => [], 'hint' => $e->getMessage()]);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Адрес іздеу қатесі', 'SUGGEST');
        }
    }

    public function suggest(Request $request, Response $response): Response
    {
        $query = trim((string) ($request->getQueryParams()['q'] ?? ''));

        if (mb_strlen($query) < 3) {
            return JsonResponse::ok(['suggestions' => []]);
        }

        try {
            $items = (new Gis2Service())->suggest($query);
            $suggestions = array_map(static fn (array $item): array => [
                'label'    => $item['name'],
                'subtitle' => '',
                'address'  => $item['name'],
                'lat'      => $item['lat'],
                'lon'      => $item['lon'],
                'gisId'    => null,
            ], $items);

            return JsonResponse::ok(['suggestions' => $suggestions, 'source' => '2gis']);
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::ok(['suggestions' => [], 'hint' => $e->getMessage()]);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Адрес іздеу қатесі', 'GIS2 SUGGEST');
        }
    }

    public function geocode(Request $request, Response $response): Response
    {
        $query = trim((string) ($request->getQueryParams()['q'] ?? ''));
        $gisId = trim((string) ($request->getQueryParams()['id'] ?? ''));

        if ($query === '' && $gisId === '') {
            return JsonResponse::ok(['lat' => null, 'lon' => null]);
        }

        try {
            $coords = (new Gis2Service())->geocode($query, $gisId !== '' ? $gisId : null);

            return JsonResponse::ok($coords ?? ['lat' => null, 'lon' => null]);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Геокод қатесі', 'GIS2 GEOCODE');
        }
    }
}
