<?php

declare(strict_types=1);

namespace App\Application;

use App\Support\Settings;
use DI\Container;
use Slim\App;
use Slim\Factory\AppFactory;

final class Application
{
    public static function create(): App
    {
        $settings = require dirname(__DIR__, 2) . '/app/settings.php';
        Settings::load($settings);
        self::bootstrapDebug();

        /** @var Container $container */
        $container = (require dirname(__DIR__, 2) . '/app/dependencies.php')($settings);
        AppFactory::setContainer($container);

        $app = AppFactory::create();
        $container = $app->getContainer();
        $container->set(App::class, $app);

        $basePath = (string) Settings::get('app.base_path', '');
        if ($basePath !== '') {
            $app->setBasePath(rtrim($basePath, '/'));
        }

        (require dirname(__DIR__, 2) . '/app/middleware.php')($app);
        (require dirname(__DIR__, 2) . '/app/routes.php')($app);

        return $app;
    }

    private static function bootstrapDebug(): void
    {
        if (!Settings::debug()) {
            return;
        }

        error_reporting(E_ALL);
        ini_set('display_errors', '1');
        ini_set('display_startup_errors', '1');
    }
}
