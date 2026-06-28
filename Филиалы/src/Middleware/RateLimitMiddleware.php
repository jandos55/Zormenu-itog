<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Support\JsonResponse;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Server\MiddlewareInterface;
use Psr\Http\Server\RequestHandlerInterface;

final class RateLimitMiddleware implements MiddlewareInterface
{
    public function __construct(
        private readonly string $key,
        private readonly int $max,
        private readonly int $windowSec
    ) {}

    public function process(
        ServerRequestInterface $request,
        RequestHandlerInterface $handler
    ): ResponseInterface {
        $ip  = $request->getServerParams()['REMOTE_ADDR'] ?? 'unknown';
        $dir = sys_get_temp_dir() . '/zormenu_rl/';

        if (!is_dir($dir)) {
            mkdir($dir, 0700, true);
        }

        $file = $dir . md5($this->key . '_' . $ip) . '.json';
        $now  = time();
        $data = [];

        if (is_file($file)) {
            $data = json_decode((string) file_get_contents($file), true) ?? [];
        }

        $windowSec = $this->windowSec;
        $data = array_values(array_filter(
            $data,
            static fn (int $t) => $t > $now - $windowSec
        ));

        if (count($data) >= $this->max) {
            return JsonResponse::err('Тым көп әрекет. Кейінірек қайталаңыз.', 429);
        }

        $data[] = $now;
        file_put_contents($file, json_encode($data), LOCK_EX);

        return $handler->handle($request);
    }
}
