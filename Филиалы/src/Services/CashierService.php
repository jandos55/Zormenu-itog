<?php

declare(strict_types=1);

namespace App\Services;

use PDO;

final class CashierService
{
    private const TZ = 'Asia/Almaty';

    public function __construct(private readonly PDO $db) {}

    /** @return list<array<string, mixed>> */
    public function getOrders(int $branchId, string $token, string $section): array
    {
        $branch = $this->assertBranchToken($branchId, $token);
        $this->ensureExtendedStatus();

        $status = match ($section) {
            'paid'   => 'paid',
            'unpaid' => 'unpaid',
            default  => 'pending',
        };

        [$dayStart, $dayEnd] = $this->todayRange();
        $branchName = (string) ($branch['name'] ?? '');
        $cols       = $this->orderSelectColumns();

        $sql = "SELECT {$cols}
                FROM orders
                WHERE status = ?
                  AND created_at >= ? AND created_at < ?
                  AND (
                        branch_id = ?
                     OR (branch_id IS NULL AND branch_name != '' AND branch_name = ?)
                  )
                ORDER BY created_at DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute([$status, $dayStart, $dayEnd, $branchId, $branchName]);

        return array_map(fn (array $row): array => $this->mapOrder($row), $stmt->fetchAll());
    }

    public function markPaid(int $orderId, int $branchId, string $token): array
    {
        return $this->transition($orderId, $branchId, $token, 'pending', 'paid');
    }

    public function markUnpaid(int $orderId, int $branchId, string $token): array
    {
        return $this->transition($orderId, $branchId, $token, 'pending', 'unpaid');
    }

    public function restorePending(int $orderId, int $branchId, string $token): array
    {
        return $this->transition($orderId, $branchId, $token, 'unpaid', 'pending');
    }

    /** @return array{id: int, name: string} */
    public function getBranchInfo(int $branchId, string $token): array
    {
        $branch = $this->assertBranchToken($branchId, $token);

        return [
            'id'   => (int) $branch['id'],
            'name' => (string) $branch['name'],
        ];
    }

    private function transition(
        int $orderId,
        int $branchId,
        string $token,
        string $from,
        string $to
    ): array {
        $branch = $this->assertBranchToken($branchId, $token);
        $this->ensureExtendedStatus();

        [$dayStart, $dayEnd] = $this->todayRange();
        $branchName = (string) ($branch['name'] ?? '');

        $stmt = $this->db->prepare(
            "UPDATE orders SET status = ?
             WHERE id = ?
               AND status = ?
               AND created_at >= ? AND created_at < ?
               AND (branch_id = ? OR (branch_id IS NULL AND branch_name != '' AND branch_name = ?))"
        );
        $stmt->execute([$to, $orderId, $from, $dayStart, $dayEnd, $branchId, $branchName]);

        if ($stmt->rowCount() === 0) {
            throw new \InvalidArgumentException('Тапсырыс табылмады');
        }

        return ['success' => true, 'orderId' => $orderId, 'status' => $to];
    }

    /** @return array<string, mixed> */
    private function assertBranchToken(int $branchId, string $token): array
    {
        if ($branchId <= 0 || trim($token) === '') {
            throw new \InvalidArgumentException('Филиал немесе токен қате');
        }

        $this->ensureCashierTokenColumn();

        $stmt = $this->db->prepare('SELECT id, name, cashier_token FROM branches WHERE id = ? LIMIT 1');
        $stmt->execute([$branchId]);
        $branch = $stmt->fetch();

        if (!$branch) {
            throw new \InvalidArgumentException('Филиал табылмады');
        }

        $stored = (string) ($branch['cashier_token'] ?? '');
        if ($stored === '' || !hash_equals($stored, trim($token))) {
            throw new \InvalidArgumentException('Қол жеткізу тыйым салынған');
        }

        return $branch;
    }

    /** @return array{0: string, 1: string} */
    private function todayRange(): array
    {
        $tz    = new \DateTimeZone(self::TZ);
        $start = new \DateTimeImmutable('today', $tz);
        $end   = $start->modify('+1 day');

        return [
            $start->format('Y-m-d H:i:s'),
            $end->format('Y-m-d H:i:s'),
        ];
    }

    private function ensureExtendedStatus(): void
    {
        if (!$this->hasStatusColumn()) {
            return;
        }

        try {
            $col = $this->db->query("SHOW COLUMNS FROM orders LIKE 'status'")->fetch();
            $type = (string) ($col['Type'] ?? '');
            if (!str_contains($type, 'paid')) {
                $this->db->exec(
                    "ALTER TABLE orders MODIFY COLUMN status ENUM('pending','paid','unpaid','ready') NOT NULL DEFAULT 'pending'"
                );
            }
        } catch (\Throwable) {
            /* миграция қажет */
        }
    }

    private function ensureCashierTokenColumn(): void
    {
        try {
            if ($this->db->query("SHOW COLUMNS FROM branches LIKE 'cashier_token'")->fetch()) {
                return;
            }
            $this->db->exec(
                "ALTER TABLE branches ADD COLUMN cashier_token VARCHAR(64) NOT NULL DEFAULT '' AFTER cook_token"
            );
            $this->db->exec(
                "UPDATE branches SET cashier_token = LOWER(HEX(RANDOM_BYTES(16))) WHERE cashier_token = ''"
            );
        } catch (\Throwable) {
            /* миграция қажет */
        }
    }

    /** @param array<string, mixed> $row */
    private function mapOrder(array $row): array
    {
        $items = json_decode((string) $row['items_json'], true);

        return [
            'id'           => (int) $row['id'],
            'name'         => $row['customer_name'],
            'phone'        => $row['customer_phone'],
            'address'      => $row['address'],
            'apartment'    => $row['apartment'] ?? '',
            'floor'        => $row['floor'] ?? '',
            'entrance'     => $row['entrance'] ?? '',
            'intercom'     => $row['intercom'] ?? '',
            'comment'      => trim((string) ($row['customer_comment'] ?? '')),
            'total'        => (int) $row['total_amount'],
            'items'        => is_array($items) ? $items : [],
            'deliveryType' => $row['delivery_type'] ?? 'delivery',
            'createdAt'    => $row['created_at'],
        ];
    }

    private function hasStatusColumn(): bool
    {
        static $cache = null;
        if ($cache !== null) {
            return $cache;
        }

        try {
            $col = $this->db->query("SHOW COLUMNS FROM orders LIKE 'status'")->fetch();
            $cache = (bool) $col;
        } catch (\Throwable) {
            $cache = false;
        }

        return $cache;
    }

    private function orderSelectColumns(): string
    {
        $cols = 'id, customer_name, customer_phone, address, total_amount, items_json, delivery_type, created_at';

        try {
            if ($this->db->query("SHOW COLUMNS FROM orders LIKE 'apartment'")->fetch()) {
                $cols = 'id, customer_name, customer_phone, address, apartment, floor, entrance, intercom, total_amount, items_json, delivery_type, created_at';
            }
            if ($this->db->query("SHOW COLUMNS FROM orders LIKE 'customer_comment'")->fetch()) {
                if (!str_contains($cols, 'customer_comment')) {
                    $cols = str_contains($cols, 'intercom,')
                        ? str_replace('intercom,', 'intercom, customer_comment,', $cols)
                        : $cols . ', customer_comment';
                }
            }
        } catch (\Throwable) {
            /* orders жоқ */
        }

        return $cols;
    }
}
