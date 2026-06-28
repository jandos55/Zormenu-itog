<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Services\AuthService;
use App\Support\JsonResponse;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class AuthController
{
    public function __construct(private readonly AuthService $auth) {}

    public function login(Request $request, Response $response): Response
    {
        $body = $request->getParsedBody() ?? [];

        try {
            return JsonResponse::ok($this->auth->login(
                (string) ($body['login'] ?? ''),
                (string) ($body['password'] ?? '')
            ));
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::err($e->getMessage());
        } catch (\RuntimeException $e) {
            return JsonResponse::err($e->getMessage(), 401);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Сервер қатесі', 'AUTH LOGIN');
        }
    }

    public function me(Request $request, Response $response): Response
    {
        $admin = $request->getAttribute('admin');

        try {
            return JsonResponse::ok($this->auth->me($admin));
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Сервер қатесі', 'AUTH ME');
        }
    }

    public function changePassword(Request $request, Response $response): Response
    {
        $admin = $request->getAttribute('admin');
        $body  = $request->getParsedBody() ?? [];

        try {
            return JsonResponse::ok($this->auth->changePassword(
                (int) $admin['adminId'],
                (string) ($body['oldPassword'] ?? ''),
                (string) ($body['newPassword'] ?? '')
            ));
        } catch (\InvalidArgumentException $e) {
            return JsonResponse::err($e->getMessage());
        } catch (\RuntimeException $e) {
            return JsonResponse::err($e->getMessage(), 401);
        } catch (\Throwable $e) {
            return JsonResponse::serverError($e, 'Сервер қатесі', 'AUTH PASSWORD');
        }
    }
}
