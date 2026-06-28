<?php

declare(strict_types=1);

$defaults = require dirname(__DIR__) . '/config/defaults.php';
$localFile = dirname(__DIR__) . '/config/config.local.php';
$local = is_file($localFile) ? require $localFile : [];

return array_replace_recursive($defaults, $local);
