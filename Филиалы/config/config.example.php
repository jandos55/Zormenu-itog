<?php

declare(strict_types=1);

/**
 * Скопируйте в config.local.php и заполните значения.
 * Возвращает только переопределения (мержится с config/defaults.php).
 */
return [
    'app' => [
        'debug'     => false,
        'base_path' => '',
    ],
    'db' => [
        'host' => 'localhost',
        'name' => 'zormenu_db',
        'user' => 'zormenu_user',
        'pass' => 'your_password',
    ],
    'jwt' => [
        'secret' => 'change_me_to_random_32_chars_minimum',
    ],
    'gis2' => [
        'api_key' => '',
    ],
    'assets' => [
        'admin_logo_url' => '/assets/img/logo.png',
    ],
];
