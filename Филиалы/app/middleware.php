<?php

declare(strict_types=1);

use App\Controllers\WebController;
use App\Middleware\CorsMiddleware;
use App\Support\JsonResponse;
use App\Support\Settings;
use Psr\Http\Message\ServerRequestInterface;
use Slim\App;
use Slim\Exception\HttpNotFoundException;
use Slim\Psr7\Response as SlimResponse;

return static function (App $app): void {
    $app->addBodyParsingMiddleware();
    $app->addRoutingMiddleware();
    $app->add(new CorsMiddleware());

    $errorMiddleware = $app->addErrorMiddleware(
        displayErrorDetails: Settings::debug(),
        logErrors: true,
        logErrorDetails: true
    );

    $errorMiddleware->setErrorHandler(
        HttpNotFoundException::class,
        static function (
            ServerRequestInterface $request,
            Throwable $exception,
            bool $displayErrorDetails
        ) use ($app) {
            $path = $request->getUri()->getPath();

            if (str_starts_with($path, '/api')) {
                return JsonResponse::err('Not found', 404);
            }

            $web = $app->getContainer()->get(WebController::class);

            return $web->notFound($request, new SlimResponse());
        }
    );
};
