<?php

declare(strict_types=1);

namespace App\Services;

use PDO;

final class OrderService
{
    public function __construct(private readonly PDO $db) {}

    public function create(array $body): array
    {
        $name         = trim($body['customerName'] ?? '');
        $phone        = preg_replace('/\D/', '', (string) ($body['customerPhone'] ?? ''));
        $deliveryType = $this->detectDeliveryType('', $body['deliveryType'] ?? null);
        $address      = trim($body['address'] ?? '');
        $apartment    = trim((string) ($body['apartment'] ?? ''));
        $floor        = trim((string) ($body['floor'] ?? ''));
        $entrance     = trim((string) ($body['entrance'] ?? ''));
        $intercom     = trim((string) ($body['intercom'] ?? ''));
        $comment      = mb_substr(trim((string) ($body['customerComment'] ?? '')), 0, 500);
        $addressLat   = $this->nullableCoord($body['addressLat'] ?? null);
        $addressLon   = $this->nullableCoord($body['addressLon'] ?? null);
        $items        = $body['items'] ?? [];

        if ($name === '' || strlen($phone) < 11) {
            throw new \InvalidArgumentException('Аты және телефон міндетті');
        }

        if ($deliveryType === 'delivery' && $address === '') {
            throw new \InvalidArgumentException('Жеткізу мекенжайы міндетті');
        }

        if ($deliveryType === 'pickup') {
            $address = 'Самовывоз';
        }

        if (!is_array($items) || $items === []) {
            throw new \InvalidArgumentException('Тапсырыс бос');
        }

        $source     = $this->normalizeSource((string) ($body['orderSource'] ?? ''));
        $branchId   = max(0, (int) ($body['branchId'] ?? 0));
        $branchName = trim((string) ($body['branchName'] ?? ''));

        $normalized = [];
        $total      = 0;

        foreach ($items as $item) {
            if (!is_array($item)) {
                continue;
            }

            $qty       = max(1, (int) ($item['qty'] ?? 0));
            $title     = trim((string) ($item['name'] ?? ''));
            $dishKey   = (string) ($item['id'] ?? '');
            $realPrice = $this->resolveServerPrice($dishKey, $branchId);

            if ($title === '' || $realPrice === null || $realPrice <= 0) {
                continue;
            }

            $lineTotal = $qty * $realPrice;
            $total += $lineTotal;

            $normalized[] = [
                'id'         => $dishKey,
                'name'       => $title,
                'qty'        => $qty,
                'price'      => $realPrice,
                'line_total' => $lineTotal,
            ];
        }

        if ($normalized === []) {
            throw new \InvalidArgumentException('Тапсырыс бос');
        }

        $columns = [
            'customer_name', 'customer_phone', 'address', 'branch_id', 'branch_name',
            'total_amount', 'items_json', 'order_source', 'delivery_type',
        ];
        $values = [
            $name,
            $phone,
            $address,
            $branchId > 0 ? $branchId : null,
            $branchName,
            $total,
            json_encode($normalized, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            $source,
            $deliveryType,
        ];

        $schema = $this->orderSchema();
        if ($schema['status']) {
            $columns[] = 'status';
            $values[]  = 'pending';
        }
        if ($schema['addressExtra']) {
            array_push($columns, 'apartment', 'floor', 'entrance', 'intercom', 'address_lat', 'address_lon');
            array_push($values, $apartment, $floor, $entrance, $intercom, $addressLat, $addressLon);
        }
        if ($schema['customerComment']) {
            $columns[] = 'customer_comment';
            $values[]  = $comment;
        }

        $placeholders = implode(', ', array_fill(0, count($columns), '?'));
        $stmt         = $this->db->prepare(
            'INSERT INTO orders (' . implode(', ', $columns) . ') VALUES (' . $placeholders . ')'
        );
        $stmt->execute($values);

        return [
            'success' => true,
            'orderId' => (int) $this->db->lastInsertId(),
            'total'   => $total,
        ];
    }

    /**
     * Тапсырыс жасалғанда клиенттен келген бағаға сенбей, дерекқордан
     * dishes.price және (бар болса) сол филиалдың branch_discounts_json
     * мәнін алып, нақты бағаны серверде есептейді.
     */
    private function resolveServerPrice(string $dishKey, int $branchId): ?int
    {
        if ($dishKey === '') {
            return null;
        }

        $hasDiscountCol = false;
        try {
            $col = $this->db->query("SHOW COLUMNS FROM dishes LIKE 'branch_discounts_json'")->fetch();
            $hasDiscountCol = (bool) $col;
        } catch (\Throwable) {
            // dishes кестесінде баған жоқ деп есептейміз
        }

        $select = $hasDiscountCol ? 'price, branch_discounts_json' : 'price';
        $stmt   = $this->db->prepare("SELECT {$select} FROM dishes WHERE dish_key = ? LIMIT 1");
        $stmt->execute([$dishKey]);
        $row = $stmt->fetch();

        if ($row === false) {
            return null;
        }

        $basePrice = max(0, (int) $row['price']);

        if ($hasDiscountCol && $branchId > 0 && !empty($row['branch_discounts_json'])) {
            $decoded = json_decode((string) $row['branch_discounts_json'], true);
            if (is_array($decoded) && isset($decoded[(string) $branchId])) {
                $salePrice = max(0, (int) $decoded[(string) $branchId]);
                if ($salePrice > 0 && $salePrice < $basePrice) {
                    return $salePrice;
                }
            }
        }

        return $basePrice > 0 ? $basePrice : null;
    }

    /** @param array<string, string> $query */
    public function getAnalytics(array $query): array
    {
        $period   = in_array($query['period'] ?? '', ['daily', 'weekly', 'monthly'], true)
            ? $query['period']
            : 'daily';
        $month    = $this->normalizeMonth($query['month'] ?? date('Y-m'));
        $date     = $this->normalizeDate($query['date'] ?? '');
        $source   = $this->normalizeFilterSource($query['source'] ?? 'all');
        $delivery = $this->normalizeFilterDelivery($query['delivery'] ?? 'all');

        $filters = $this->buildFilters($source, $delivery);
        $returnFilters = $this->buildReturnFilters($source, $delivery);

        $daily   = $this->periodStats('DATE(created_at) = CURDATE()', $filters);
        $weekly  = $this->periodStats(
            'created_at >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)',
            $filters
        );
        $monthly = $this->periodStats(
            'YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE())',
            $filters
        );

        $prevWeekly = $this->periodStats(
            'created_at >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) + 7 DAY)
             AND created_at < DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)',
            $filters
        );
        $prevMonthly = $this->periodStats(
            'YEAR(created_at) = YEAR(DATE_SUB(CURDATE(), INTERVAL 1 MONTH))
             AND MONTH(created_at) = MONTH(DATE_SUB(CURDATE(), INTERVAL 1 MONTH))',
            $filters
        );

        $kpis = $this->computeKpis($filters);
        $calendar = $period === 'daily' ? $this->calendarDays($month, $filters) : [];
        $chart = $this->chartData($period, $month, $filters);
        $dayOrders = $date !== '' ? $this->ordersForDate($date, $filters) : [];
        $dayReturns = $date !== '' ? $this->returnsForDateWithFilters($date, $returnFilters) : [];
        $branchReports = $this->branchReports($filters, $returnFilters, $period, $date);
        $peakHour = $this->peakHour($filters, $period);
        $returnSummary = $this->returnSummary($returnFilters, $period, $date);

        return [
            'period'        => $period,
            'month'         => $month,
            'summary'       => [
                'daily'   => $daily,
                'weekly'  => array_merge($weekly, ['growth' => $this->growth($weekly, $prevWeekly)]),
                'monthly' => array_merge($monthly, ['growth' => $this->growth($monthly, $prevMonthly)]),
            ],
            'kpis'          => $kpis,
            'calendar'      => $calendar,
            'chart'         => $chart,
            'dayOrders'     => $dayOrders,
            'dayReturns'    => $dayReturns,
            'branchReports' => $branchReports,
            'returnSummary' => $returnSummary,
            'peakHour'      => $peakHour,
        ];
    }

    public function getStats(): array
    {
        return $this->getAnalytics(['period' => 'daily']);
    }

    private function normalizeSource(string $value): string
    {
        return in_array($value, ['whatsapp', 'website'], true) ? $value : 'whatsapp';
    }

    private function normalizeFilterSource(string $value): string
    {
        return in_array($value, ['all', 'whatsapp', 'website'], true) ? $value : 'all';
    }

    private function normalizeFilterDelivery(string $value): string
    {
        return in_array($value, ['all', 'delivery', 'pickup'], true) ? $value : 'all';
    }

    private function detectDeliveryType(string $address, mixed $explicit): string
    {
        if ($explicit === 'pickup' || $explicit === 'delivery') {
            return $explicit;
        }

        $lower = mb_strtolower($address);
        foreach (['самовывоз', 'өзім алам', 'өзім ал', 'алуға', 'pickup'] as $keyword) {
            if (str_contains($lower, $keyword)) {
                return 'pickup';
            }
        }

        return 'delivery';
    }

    /** @return array{status: bool, addressExtra: bool, customerComment: bool} */
    private function orderSchema(): array
    {
        $cache = ['status' => false, 'addressExtra' => false, 'customerComment' => false];

        try {
            $cache['status'] = (bool) $this->db->query("SHOW COLUMNS FROM orders LIKE 'status'")->fetch();
            $cache['addressExtra'] = (bool) $this->db->query("SHOW COLUMNS FROM orders LIKE 'apartment'")->fetch();
            $cache['customerComment'] = (bool) $this->db->query("SHOW COLUMNS FROM orders LIKE 'customer_comment'")->fetch();
        } catch (\Throwable) {
            /* orders жоқ */
        }

        return $cache;
    }

    private function nullableCoord(mixed $value): ?float
    {
        if ($value === null || $value === '') {
            return null;
        }

        $num = (float) $value;

        return is_finite($num) ? $num : null;
    }

    private function normalizeMonth(string $value): string
    {
        if (preg_match('/^\d{4}-\d{2}$/', $value) === 1) {
            return $value;
        }

        return date('Y-m');
    }

    private function normalizeDate(string $value): string
    {
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1) {
            return $value;
        }

        return '';
    }

    /** @return array{where: string, params: array<int, string>} */
    private function buildFilters(string $source, string $delivery): array
    {
        $parts  = ['1=1'];
        $params = [];

        if ($source !== 'all') {
            $parts[]  = 'order_source = ?';
            $params[] = $source;
        }

        if ($delivery !== 'all') {
            $parts[]  = 'delivery_type = ?';
            $params[] = $delivery;
        }

        if ($this->hasExtendedStatus()) {
            $parts[] = "status IN ('paid', 'ready')";
        }

        return [
            'where'  => implode(' AND ', $parts),
            'params' => $params,
        ];
    }

    /** @return array{where: string, params: array<int, string>} */
    private function buildReturnFilters(string $source, string $delivery): array
    {
        $parts  = ["status = 'unpaid'"];
        $params = [];

        if ($source !== 'all') {
            $parts[]  = 'order_source = ?';
            $params[] = $source;
        }

        if ($delivery !== 'all') {
            $parts[]  = 'delivery_type = ?';
            $params[] = $delivery;
        }

        return [
            'where'  => implode(' AND ', $parts),
            'params' => $params,
        ];
    }

    private function hasExtendedStatus(): bool
    {
        static $cache = null;
        if ($cache !== null) {
            return $cache;
        }

        try {
            $col = $this->db->query("SHOW COLUMNS FROM orders LIKE 'status'")->fetch();
            if (!$col) {
                $cache = false;
                return false;
            }
            $type = (string) ($col['Type'] ?? '');
            $cache = str_contains($type, 'paid');
        } catch (\Throwable) {
            $cache = false;
        }

        return $cache;
    }

    /** @param array{where: string, params: array<int, string>} $filters */
    private function periodStats(string $periodWhere, array $filters): array
    {
        $sql = "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount), 0) AS total
                FROM orders
                WHERE ({$periodWhere}) AND ({$filters['where']})";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($filters['params']);
        $row = $stmt->fetch();

        $count = (int) ($row['cnt'] ?? 0);
        $total = (int) ($row['total'] ?? 0);

        return [
            'count'     => $count,
            'total'     => $total,
            'avgCheck'  => $count > 0 ? (int) round($total / $count) : 0,
        ];
    }

    /**
     * @param array{count: int, total: int} $current
     * @param array{count: int, total: int} $previous
     *
     * @return array{revenue: array{value: float, direction: string}, orders: array{value: float, direction: string}}
     */
    private function growth(array $current, array $previous): array
    {
        return [
            'revenue' => $this->percentChange((int) $current['total'], (int) $previous['total']),
            'orders'  => $this->percentChange((int) $current['count'], (int) $previous['count']),
        ];
    }

    /** @return array{value: float, direction: string} */
    private function percentChange(int $current, int $previous): array
    {
        if ($previous === 0) {
            return [
                'value'     => $current > 0 ? 100.0 : 0.0,
                'direction' => $current >= $previous ? 'up' : 'down',
            ];
        }

        $change = round((($current - $previous) / $previous) * 100, 1);

        return [
            'value'     => abs($change),
            'direction' => $change >= 0 ? 'up' : 'down',
        ];
    }

    /** @param array{where: string, params: array<int, string>} $filters */
    private function computeKpis(array $filters): array
    {
        $today = $this->periodStats('DATE(created_at) = CURDATE()', $filters);
        $topDish = $this->topDish($filters);

        return [
            'todayRevenue' => $today['total'],
            'todayOrders'  => $today['count'],
            'avgCheck'     => $today['avgCheck'],
            'topDish'      => $topDish,
        ];
    }

    /** @param array{where: string, params: array<int, string>} $filters */
    private function topDish(array $filters): array
    {
        $sql = "SELECT items_json FROM orders
                WHERE DATE(created_at) = CURDATE() AND ({$filters['where']})";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($filters['params']);
        $rows = $stmt->fetchAll();

        $counts = [];
        foreach ($rows as $row) {
            $items = json_decode((string) $row['items_json'], true);
            if (!is_array($items)) {
                continue;
            }
            foreach ($items as $item) {
                if (!is_array($item)) {
                    continue;
                }
                $name = trim((string) ($item['name'] ?? ''));
                $qty  = max(0, (int) ($item['qty'] ?? 0));
                if ($name === '' || $qty === 0) {
                    continue;
                }
                $counts[$name] = ($counts[$name] ?? 0) + $qty;
            }
        }

        if ($counts === []) {
            return ['name' => '', 'qty' => 0];
        }

        arsort($counts);
        $name = (string) array_key_first($counts);

        return [
            'name' => $name,
            'qty'  => $counts[$name],
        ];
    }

    /** @param array{where: string, params: array<int, string>} $filters */
    private function calendarDays(string $month, array $filters): array
    {
        [$year, $mon] = array_map('intval', explode('-', $month));
        $start = sprintf('%04d-%02d-01', $year, $mon);
        $end   = date('Y-m-t', strtotime($start));

        $sql = "SELECT DATE(created_at) AS day,
                       COUNT(*) AS cnt,
                       COALESCE(SUM(total_amount), 0) AS total
                FROM orders
                WHERE DATE(created_at) BETWEEN ? AND ?
                  AND ({$filters['where']})
                GROUP BY DATE(created_at)";

        $stmt = $this->db->prepare($sql);
        $stmt->execute(array_merge([$start, $end], $filters['params']));
        $rows = $stmt->fetchAll();

        $byDay = [];
        foreach ($rows as $row) {
            $byDay[(string) $row['day']] = [
                'count' => (int) $row['cnt'],
                'total' => (int) $row['total'],
            ];
        }

        $totals = array_column($byDay, 'total');
        $max    = $totals !== [] ? max($totals) : 0;

        $daysInMonth = (int) date('t', strtotime($start));
        $calendar    = [];

        for ($d = 1; $d <= $daysInMonth; $d++) {
            $dateKey = sprintf('%04d-%02d-%02d', $year, $mon, $d);
            $data    = $byDay[$dateKey] ?? ['count' => 0, 'total' => 0];
            $level   = 'none';

            if ($data['total'] > 0 && $max > 0) {
                $ratio = $data['total'] / $max;
                if ($ratio >= 0.66) {
                    $level = 'high';
                } elseif ($ratio >= 0.33) {
                    $level = 'medium';
                } else {
                    $level = 'low';
                }
            }

            $calendar[] = [
                'date'  => $dateKey,
                'day'   => $d,
                'count' => $data['count'],
                'total' => $data['total'],
                'level' => $level,
            ];
        }

        return $calendar;
    }

    /** @param array{where: string, params: array<int, string>} $filters */
    private function chartData(string $period, string $month, array $filters): array
    {
        if ($period === 'weekly') {
            return $this->weeklyChart($filters);
        }

        if ($period === 'monthly') {
            return $this->monthlyChart($month, $filters);
        }

        return [];
    }

    /** @param array{where: string, params: array<int, string>} $filters */
    private function weeklyChart(array $filters): array
    {
        $sql = "SELECT DATE(created_at) AS day,
                       COUNT(*) AS cnt,
                       COALESCE(SUM(total_amount), 0) AS total
                FROM orders
                WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
                  AND ({$filters['where']})
                GROUP BY DATE(created_at)
                ORDER BY day ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($filters['params']);
        $rows = $stmt->fetchAll();

        $byDay = [];
        foreach ($rows as $row) {
            $byDay[(string) $row['day']] = [
                'count' => (int) $row['cnt'],
                'total' => (int) $row['total'],
            ];
        }

        $chart = [];
        for ($i = 6; $i >= 0; $i--) {
            $dateKey = date('Y-m-d', strtotime("-{$i} day"));
            $data    = $byDay[$dateKey] ?? ['count' => 0, 'total' => 0];
            $chart[] = [
                'date'  => $dateKey,
                'label' => $this->weekdayLabel($dateKey),
                'count' => $data['count'],
                'total' => $data['total'],
            ];
        }

        return $chart;
    }

    /** @param array{where: string, params: array<int, string>} $filters */
    private function monthlyChart(string $month, array $filters): array
    {
        [$year, $mon] = array_map('intval', explode('-', $month));
        $start = sprintf('%04d-%02d-01', $year, $mon);
        $end   = date('Y-m-t', strtotime($start));

        $sql = "SELECT DATE(created_at) AS day,
                       COUNT(*) AS cnt,
                       COALESCE(SUM(total_amount), 0) AS total
                FROM orders
                WHERE DATE(created_at) BETWEEN ? AND ?
                  AND ({$filters['where']})
                GROUP BY DATE(created_at)
                ORDER BY day ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute(array_merge([$start, $end], $filters['params']));
        $rows = $stmt->fetchAll();

        $chart = [];
        foreach ($rows as $row) {
            $dateKey = (string) $row['day'];
            $chart[] = [
                'date'  => $dateKey,
                'label' => (string) (int) date('j', strtotime($dateKey)),
                'count' => (int) $row['cnt'],
                'total' => (int) $row['total'],
            ];
        }

        return $chart;
    }

    private function weekdayLabel(string $date): string
    {
        $labels = ['Жс', 'Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб'];

        return $labels[(int) date('w', strtotime($date))] ?? $date;
    }

    /** @param array{where: string, params: array<int, string>} $filters */
    private function ordersForDate(string $date, array $filters): array
    {
        $sql = 'SELECT ' . $this->analyticsSelectColumns() . '
                FROM orders
                WHERE DATE(created_at) = ?
                  AND (' . $filters['where'] . ')
                ORDER BY created_at DESC';

        $stmt = $this->db->prepare($sql);
        $stmt->execute(array_merge([$date], $filters['params']));

        return array_map(fn (array $row): array => $this->mapOrderRow($row), $stmt->fetchAll());
    }

    /** @param array{where: string, params: array<int, string>} $filters */
    private function returnsForDateWithFilters(string $date, array $filters): array
    {
        if (!$this->hasExtendedStatus()) {
            return [];
        }

        $sql = 'SELECT ' . $this->analyticsSelectColumns() . '
                FROM orders
                WHERE DATE(created_at) = ?
                  AND (' . $filters['where'] . ')
                ORDER BY created_at DESC';

        $stmt = $this->db->prepare($sql);
        $stmt->execute(array_merge([$date], $filters['params']));

        return array_map(fn (array $row): array => $this->mapOrderRow($row), $stmt->fetchAll());
    }

    /** @param array{where: string, params: array<int, string>} $filters */
    /** @param array{where: string, params: array<int, string>} $returnFilters */
    private function branchReports(array $filters, array $returnFilters, string $period, string $date = ''): array
    {
        if ($date !== '') {
            $periodWhere = 'DATE(created_at) = ?';
            $params      = array_merge([$date], $filters['params']);
            $returnPeriodWhere = 'DATE(created_at) = ?';
            $returnParams = array_merge([$date], $returnFilters['params']);
        } else {
            $periodWhere = match ($period) {
                'weekly'  => 'created_at >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)',
                'monthly' => 'YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE())',
                default   => 'DATE(created_at) = CURDATE()',
            };
            $params = $filters['params'];
            $returnPeriodWhere = $periodWhere;
            $returnParams = $returnFilters['params'];
        }

        $sql = "SELECT branch_id,
                       COALESCE(NULLIF(branch_name, ''), 'Филиал көрсетілмеген') AS branch_name,
                       COUNT(*) AS cnt,
                       COALESCE(SUM(total_amount), 0) AS total
                FROM orders
                WHERE ({$periodWhere}) AND ({$filters['where']})
                GROUP BY branch_id, branch_name";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $returnByBranch = [];
        if ($this->hasExtendedStatus()) {
            $returnSql = "SELECT branch_id,
                                 COALESCE(NULLIF(branch_name, ''), 'Филиал көрсетілмеген') AS branch_name,
                                 COUNT(*) AS cnt,
                                 COALESCE(SUM(total_amount), 0) AS total
                          FROM orders
                          WHERE ({$returnPeriodWhere}) AND ({$returnFilters['where']})
                          GROUP BY branch_id, branch_name";
            $returnStmt = $this->db->prepare($returnSql);
            $returnStmt->execute($returnParams);
            foreach ($returnStmt->fetchAll() as $row) {
                $id  = $row['branch_id'] !== null ? (int) $row['branch_id'] : 0;
                $key = $id > 0 ? (string) $id : 'name:' . (string) $row['branch_name'];
                $returnByBranch[$key] = [
                    'returnCount' => (int) $row['cnt'],
                    'returnTotal' => (int) $row['total'],
                ];
            }
        }

        $byBranch = [];
        foreach ($rows as $row) {
            $id   = $row['branch_id'] !== null ? (int) $row['branch_id'] : 0;
            $key  = $id > 0 ? (string) $id : 'name:' . (string) $row['branch_name'];
            $cnt  = (int) $row['cnt'];
            $total = (int) $row['total'];
            $returns = $returnByBranch[$key] ?? ['returnCount' => 0, 'returnTotal' => 0];

            if (!isset($byBranch[$key])) {
                $byBranch[$key] = [
                    'branchId'     => $id > 0 ? $id : null,
                    'branchName'   => (string) $row['branch_name'],
                    'count'        => 0,
                    'total'        => 0,
                    'returnCount'  => $returns['returnCount'],
                    'returnTotal'  => $returns['returnTotal'],
                ];
            }

            $byBranch[$key]['count'] += $cnt;
            $byBranch[$key]['total'] += $total;
        }

        // Branches with only returns (no sales)
        foreach ($returnByBranch as $key => $returns) {
            if (isset($byBranch[$key])) {
                continue;
            }
            $branchName = str_starts_with($key, 'name:') ? substr($key, 5) : 'Филиал көрсетілмеген';
            $branchId = str_starts_with($key, 'name:') ? null : (int) $key;
            $byBranch[$key] = [
                'branchId'     => $branchId,
                'branchName'   => $branchName,
                'count'        => 0,
                'total'        => 0,
                'returnCount'  => $returns['returnCount'],
                'returnTotal'  => $returns['returnTotal'],
            ];
        }

        $known = $this->knownBranches();
        foreach ($known as $branch) {
            $key = (string) $branch['id'];
            if (!isset($byBranch[$key])) {
                $byBranch[$key] = [
                    'branchId'     => $branch['id'],
                    'branchName'   => $branch['name'],
                    'count'        => 0,
                    'total'        => 0,
                    'returnCount'  => 0,
                    'returnTotal'  => 0,
                ];
            } else {
                $byBranch[$key]['branchName'] = $branch['name'];
                if (!isset($byBranch[$key]['returnCount'])) {
                    $byBranch[$key]['returnCount'] = $returnByBranch[$key]['returnCount'] ?? 0;
                    $byBranch[$key]['returnTotal'] = $returnByBranch[$key]['returnTotal'] ?? 0;
                }
            }
        }

        $reports = array_values($byBranch);
        foreach ($reports as &$report) {
            $report['avgCheck'] = $report['count'] > 0
                ? (int) round($report['total'] / $report['count'])
                : 0;
            $report['returnCount'] = $report['returnCount'] ?? 0;
            $report['returnTotal'] = $report['returnTotal'] ?? 0;
        }
        unset($report);

        usort($reports, static fn (array $a, array $b): int => $b['total'] <=> $a['total']);

        return $reports;
    }

    /** @param array{where: string, params: array<int, string>} $returnFilters */
    private function returnSummary(array $returnFilters, string $period, string $date = ''): array
    {
        if (!$this->hasExtendedStatus()) {
            return ['count' => 0, 'total' => 0];
        }

        if ($date !== '') {
            $periodWhere = 'DATE(created_at) = ?';
            $params = array_merge([$date], $returnFilters['params']);
        } else {
            $periodWhere = match ($period) {
                'weekly'  => 'created_at >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)',
                'monthly' => 'YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE())',
                default   => 'DATE(created_at) = CURDATE()',
            };
            $params = $returnFilters['params'];
        }

        $sql = "SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount), 0) AS total
                FROM orders
                WHERE ({$periodWhere}) AND ({$returnFilters['where']})";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch();

        return [
            'count' => (int) ($row['cnt'] ?? 0),
            'total' => (int) ($row['total'] ?? 0),
        ];
    }

    /** @return list<array{id: int, name: string}> */
    private function knownBranches(): array
    {
        try {
            $rows = $this->db->query(
                'SELECT id, name FROM branches WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
            )->fetchAll();
        } catch (\Throwable) {
            return [];
        }

        return array_map(static fn (array $row): array => [
            'id'   => (int) $row['id'],
            'name' => (string) $row['name'],
        ], $rows);
    }

    /** @param array{where: string, params: array<int, string>} $filters */
    private function peakHour(array $filters, string $period): array
    {
        $periodWhere = match ($period) {
            'weekly'  => 'created_at >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)',
            'monthly' => 'YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE())',
            default   => 'DATE(created_at) = CURDATE()',
        };

        $sql = "SELECT HOUR(created_at) AS hr, COUNT(*) AS cnt
                FROM orders
                WHERE ({$periodWhere}) AND ({$filters['where']})
                GROUP BY HOUR(created_at)
                ORDER BY cnt DESC
                LIMIT 1";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($filters['params']);
        $row = $stmt->fetch();

        if (!$row) {
            return ['hour' => null, 'count' => 0, 'label' => '—'];
        }

        $hour = (int) $row['hr'];

        return [
            'hour'  => $hour,
            'count' => (int) $row['cnt'],
            'label' => sprintf('%02d:00 – %02d:59', $hour, $hour),
        ];
    }

    /** @param array<string, mixed> $row */
    private function mapOrderRow(array $row): array
    {
        $items = json_decode((string) $row['items_json'], true);

        return [
            'id'           => (int) $row['id'],
            'name'         => $row['customer_name'],
            'phone'        => $row['customer_phone'],
            'address'      => $row['address'],
            'branchId'     => isset($row['branch_id']) ? (int) $row['branch_id'] : null,
            'branchName'   => $row['branch_name'] ?? '',
            'total'        => (int) $row['total_amount'],
            'items'        => is_array($items) ? $items : [],
            'source'       => $row['order_source'] ?? 'whatsapp',
            'deliveryType' => $row['delivery_type'] ?? 'delivery',
            'comment'      => trim((string) ($row['customer_comment'] ?? '')),
            'createdAt'    => $row['created_at'],
        ];
    }

    private function analyticsSelectColumns(): string
    {
        $cols = 'id, customer_name, customer_phone, address, branch_id, branch_name,
                 total_amount, items_json, order_source, delivery_type, created_at';

        try {
            if ($this->db->query("SHOW COLUMNS FROM orders LIKE 'customer_comment'")->fetch()) {
                $cols = str_replace('address,', 'address, customer_comment,', $cols);
            }
        } catch (\Throwable) {
            /* orders жоқ */
        }

        return $cols;
    }
}
