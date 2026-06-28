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
use App\Database\ConnectionFactory;
use App\Middleware\JwtAuthMiddleware;
use App\Services\AuthService;
use App\Services\CashierService;
use App\Services\KitchenService;
use App\Services\MenuService;
use App\Services\OrderService;
use App\Services\UploadService;
use DI\ContainerBuilder;
use Psr\Container\ContainerInterface;
use function DI\autowire;

return static function (array $settings): ContainerInterface {
    $builder = new ContainerBuilder();
    $builder->addDefinitions([
        'settings' => $settings,

        PDO::class => static fn () => ConnectionFactory::create($settings['db']),

        MenuService::class   => autowire(),
        OrderService::class  => autowire(),
        KitchenService::class  => autowire(),
        CashierService::class  => autowire(),
        AuthService::class   => autowire(),
        UploadService::class => autowire(),

        JwtAuthMiddleware::class => autowire(),

        WebController::class => static fn () => new WebController(
            (string) $settings['paths']['templates']
        ),

        MenuController::class => autowire(),
        AuthController::class => autowire(),
        AdminController::class => autowire(),
        OrderController::class => autowire(),
        KitchenController::class  => autowire(),
        CashierController::class  => autowire(),
        Gis2Controller::class => autowire(),
        UploadController::class => autowire(),
        ApiController::class => autowire(),
    ]);

    return $builder->build();
};
