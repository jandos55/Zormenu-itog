<?php

declare(strict_types=1);

namespace App\Database;

use PDO;
use PDOException;

final class ConnectionFactory
{
    /** @param array{host:string,name:string,user:string,pass:string,charset:string} $db */
    public static function create(array $db): PDO
    {
        $dsn = sprintf(
            'mysql:host=%s;dbname=%s;charset=%s',
            $db['host'],
            $db['name'],
            $db['charset']
        );

        try {
            return new PDO($dsn, $db['user'], $db['pass'], [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ]);
        } catch (PDOException $e) {
            throw new PDOException('База данных қосылмады', 0, $e);
        }
    }
}
