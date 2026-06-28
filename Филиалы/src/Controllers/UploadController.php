<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Services\UploadService;
use App\Support\JsonResponse;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class UploadController
{
    public function __construct(private readonly UploadService $upload) {}

    public function store(Request $request, Response $response): Response
    {
        $files = $request->getUploadedFiles();

        if (!isset($files['image'])) {
            return JsonResponse::err('Сурет жоқ (image)', 400);
        }

        try {
            $url = $this->upload->saveFromPsr7($files['image']);

            return JsonResponse::ok(['success' => true, 'url' => $url]);
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::err($e->getMessage(), 400);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Файл сақталмады', 'UPLOAD');
        }
    }
}
