<?php

declare(strict_types=1);

$root = dirname(__DIR__);

return [
    'app' => [
        'debug'     => false,
        'base_path' => '',
    ],
    'db' => [
        'host'    => 'localhost',
        'name'    => 'zormenu_db',
        'user'    => 'zormenu_user',
        'pass'    => '',
        'charset' => 'utf8mb4',
    ],
    'jwt' => [
        'secret' => 'change_me_to_random_32_chars_minimum',
        'expire' => 8 * 60 * 60,
    ],
    'gis2' => [
        'api_key'    => '',
        /** 2GIS region_id (мысалы Шымкент: 208) — бос болса барлық KZ */
        'region_id'  => '208',
    ],
    'yandex' => [
        /** Яндекс ГО сілтемесі үшін (ресми redirect id) */
        'go_tracking_id' => '1178268795219968544',
    ],
    'upload' => [
        'url_prefix' => '/uploads/images',
        'max_bytes'  => 512 * 1024,
    ],
    /** Жаңарту кезінде арттырыңыз — телефон/браузер ескі CSS/JS кэшін тастайды */
    'assets' => [
        'version' => '15',
        /** Админ header логосы — толық https:// URL */
        'admin_logo_url' => '/assets/img/logo.png',
    ],
    'paths' => [
        'root'       => $root,
        'public'     => $root . '/public',
        'templates'  => $root . '/templates',
        'upload_dir' => $root . '/public/uploads/images',
    ],
];
