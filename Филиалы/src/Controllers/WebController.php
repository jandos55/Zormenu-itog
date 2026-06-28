<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Support\Settings;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Slim\Psr7\Response as SlimResponse;

final class WebController
{
    private const PAGES = [
        '/'                => 'pages/index.html',
        '/dostavka'        => 'pages/dostavka.html',
        '/admin'           => 'pages/admin.html',
        '/admin-dashboard' => 'pages/admin-dashboard.html',
    ];

    public function __construct(private readonly string $templatesDir) {}

    public function page(Request $request, Response $response, array $args = []): Response
    {
        $path = self::normalizePath($request->getUri()->getPath());
        $file = self::PAGES[$path] ?? null;

        if ($file === null) {
            return $this->errorPage(404);
        }

        return $this->serveTemplate($file, $response);
    }

    public function cookPage(Request $request, Response $response, array $args): Response
    {
        return $this->serveTemplate('pages/povar.html', $response);
    }

    public function cashierPage(Request $request, Response $response, array $args): Response
    {
        return $this->serveTemplate('pages/kassir.html', $response);
    }

    private function serveTemplate(string $file, Response $response): Response
    {
        $full = $this->templatesDir . '/' . $file;
        if (!is_file($full)) {
            return $this->errorPage(404);
        }

        $html = $this->withPlaceholders($this->withAssetVersion((string) file_get_contents($full)));
        $response = new SlimResponse(200);
        $response->getBody()->write($html);

        return $response
            ->withHeader('Content-Type', 'text/html; charset=UTF-8')
            ->withHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }

    public function notFound(Request $request, Response $response): Response
    {
        return $this->errorPage(404);
    }

    public function serverError(Request $request, Response $response): Response
    {
        return $this->errorPage(500);
    }

    private function errorPage(int $code): Response
    {
        $file = $this->templatesDir . '/errors/' . $code . '.html';
        $body = is_file($file) ? (string) file_get_contents($file) : "<h1>$code</h1>";

        $response = new SlimResponse($code);
        $response->getBody()->write($body);

        return $response->withHeader('Content-Type', 'text/html; charset=UTF-8');
    }

    private function withPlaceholders(string $html): string
    {
        $logo = (string) Settings::get('assets.admin_logo_url', '');

        return str_replace(
            '{{ADMIN_LOGO_URL}}',
            htmlspecialchars($logo, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'),
            $html
        );
    }

    /** ?v=… — мобильді браузер ескі /assets/css|js кэшін жаңартады */
    private function withAssetVersion(string $html): string
    {
        if ($html === '') {
            return '';
        }

        $v = rawurlencode((string) Settings::get('assets.version', '1'));

        return (string) preg_replace(
            '#(?<=href="|src=")(/assets/(?:css|js)/[^"?]+)(?:\?v=[^"]*)?(?=")#',
            '$1?v=' . $v,
            $html
        );
    }

    /** Чистый URL и legacy *.html → один маршрут */
    public static function normalizePath(string $path): string
    {
        $path = rtrim($path, '/') ?: '/';

        if (str_ends_with($path, '.html')) {
            $path = substr($path, 0, -5) ?: '/';
        }

        if ($path === '/index') {
            return '/';
        }

        return $path;
    }
}
