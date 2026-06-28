<?php

declare(strict_types=1);

use App\Controllers\AdminController;
use App\Controllers\ApiController;
use App\Controllers\AuthController;
use App\Controllers\Gis2Controller;
use App\Controllers\CashierController;
use App\Controllers\KitchenController;
use App\Controllers\MenuController;
use App\Controllers\OrderController;
use App\Controllers\UploadController;
use App\Controllers\WebController;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\RateLimitMiddleware;
use Slim\App;
use Slim\Routing\RouteCollectorProxy;

return static function (App $app): void {
    $jwt = $app->getContainer()->get(JwtAuthMiddleware::class);

    $webPages = [
        '/',
        '/dostavka',
        '/admin',
        '/admin-dashboard',
        '/index.html',
        '/dostavka.html',
        '/admin.html',
        '/admin-dashboard.html',
    ];

    foreach ($webPages as $path) {
        $app->get($path, [WebController::class, 'page']);
    }

    $app->get('/povar/{branchId}/{token}', [WebController::class, 'cookPage']);
    $app->get('/kassir/{branchId}/{token}', [WebController::class, 'cashierPage']);

    $app->group('/api', function (RouteCollectorProxy $group) use ($jwt): void {
        $group->get('', [ApiController::class, 'index']);
        $group->get('/', [ApiController::class, 'index']);

        $group->options('/{routes:.+}', static fn ($request, $response) => $response);

        $group->get('/menu', [MenuController::class, 'index'])
            ->add(new RateLimitMiddleware('menu', 200, 60));

        $group->post('/orders', [OrderController::class, 'store'])
            ->add(new RateLimitMiddleware('orders', 30, 60));

        $group->get('/kitchen/orders', [KitchenController::class, 'orders'])
            ->add(new RateLimitMiddleware('kitchen', 120, 60));

        $group->patch('/kitchen/orders/{id}', [KitchenController::class, 'markReady'])
            ->add(new RateLimitMiddleware('kitchen-ready', 60, 60));

        $group->get('/cashier/orders', [CashierController::class, 'orders'])
            ->add(new RateLimitMiddleware('cashier', 120, 60));

        $group->patch('/cashier/orders/{id}/paid', [CashierController::class, 'markPaid'])
            ->add(new RateLimitMiddleware('cashier-paid', 60, 60));

        $group->patch('/cashier/orders/{id}/unpaid', [CashierController::class, 'markUnpaid'])
            ->add(new RateLimitMiddleware('cashier-unpaid', 60, 60));

        $group->patch('/cashier/orders/{id}/restore', [CashierController::class, 'restorePending'])
            ->add(new RateLimitMiddleware('cashier-restore', 60, 60));

        $group->get('/suggest', [Gis2Controller::class, 'suggestApi'])
            ->add(new RateLimitMiddleware('suggest', 60, 60));

        $group->get('/gis2/suggest', [Gis2Controller::class, 'suggest'])
            ->add(new RateLimitMiddleware('gis2-suggest', 60, 60));

        $group->get('/gis2/geocode', [Gis2Controller::class, 'geocode'])
            ->add(new RateLimitMiddleware('gis2-geocode', 40, 60));

        $group->post('/auth/login', [AuthController::class, 'login'])
            ->add(new RateLimitMiddleware('login', 20, 900));

        $group->get('/auth/me', [AuthController::class, 'me'])->add($jwt);

        $group->post('/auth/change-password', [AuthController::class, 'changePassword'])->add($jwt);

        $group->get('/admin/data', [AdminController::class, 'data'])->add($jwt);

        $group->post('/admin/save', [AdminController::class, 'save'])->add($jwt);

        $group->post('/admin/dish-discounts', [AdminController::class, 'saveDishDiscounts'])->add($jwt);

        $group->post('/admin/resolve-gis2', [AdminController::class, 'resolveGis2'])
            ->add($jwt)
            ->add(new RateLimitMiddleware('gis2', 40, 60));

        $group->patch('/admin/toggle', [AdminController::class, 'toggle'])->add($jwt);

        $group->get('/admin/orders/stats', [OrderController::class, 'stats'])->add($jwt);

        $group->post('/upload', [UploadController::class, 'store'])
            ->add($jwt)
            ->add(new RateLimitMiddleware('upload', 60, 60));
    });
};
