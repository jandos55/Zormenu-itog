<?php



declare(strict_types=1);



namespace App\Services;



use PDO;



final class KitchenService

{

    private const TZ = 'Asia/Almaty';



    public function __construct(private readonly PDO $db) {}



    /** @return list<array<string, mixed>> */

    public function getOrders(int $branchId, string $token, string $section = 'active'): array

    {

        $branch = $this->assertBranchToken($branchId, $token);

        $this->ensureExtendedStatus();



        $status = $section === 'ready' ? 'ready' : 'paid';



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



        return array_map(fn (array $row): array => $this->mapKitchenOrder($row), $stmt->fetchAll());

    }



    /** @return list<array<string, mixed>> */

    public function getPendingOrders(int $branchId, string $token): array

    {

        return $this->getOrders($branchId, $token, 'active');

    }



    public function markReady(int $orderId, int $branchId, string $token): array

    {

        $branch = $this->assertBranchToken($branchId, $token);

        $this->ensureExtendedStatus();



        if (!$this->hasStatusColumn()) {

            throw new \RuntimeException('Статус бағанасы жоқ');

        }



        [$dayStart, $dayEnd] = $this->todayRange();

        $branchName = (string) ($branch['name'] ?? '');



        $stmt = $this->db->prepare(

            "UPDATE orders SET status = 'ready'

             WHERE id = ?

               AND status = 'paid'

               AND created_at >= ? AND created_at < ?

               AND (branch_id = ? OR (branch_id IS NULL AND branch_name != '' AND branch_name = ?))"

        );

        $stmt->execute([$orderId, $dayStart, $dayEnd, $branchId, $branchName]);



        if ($stmt->rowCount() === 0) {

            throw new \InvalidArgumentException('Тапсырыс табылмады');

        }



        return ['success' => true, 'orderId' => $orderId];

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



    /** @return array<string, mixed> */

    private function assertBranchToken(int $branchId, string $token): array

    {

        if ($branchId <= 0 || trim($token) === '') {

            throw new \InvalidArgumentException('Филиал немесе токен қате');

        }



        $stmt = $this->db->prepare('SELECT id, name, cook_token FROM branches WHERE id = ? LIMIT 1');

        $stmt->execute([$branchId]);

        $branch = $stmt->fetch();



        if (!$branch) {

            throw new \InvalidArgumentException('Филиал табылмады');

        }



        $stored = (string) ($branch['cook_token'] ?? '');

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

            try {

                $this->db->exec(

                    "ALTER TABLE orders ADD COLUMN status ENUM('pending','paid','unpaid','ready') NOT NULL DEFAULT 'pending' AFTER delivery_type"

                );

            } catch (\Throwable) {

                /* миграция қажет */

            }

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



    /** @param array<string, mixed> $row */

    private function mapKitchenOrder(array $row): array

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

