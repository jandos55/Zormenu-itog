<?php
declare(strict_types=1);

namespace App\Services;

use App\Support\Settings;
use PDO;

final class MenuService
{
    /** @var array{table: bool, gis2: bool, cookToken: bool, cashierToken: bool}|null */
    private ?array $branchSchemaCache = null;

    public function __construct(private readonly PDO $db) {}

    public function getPublicPayload(): array
    {
        $payload = $this->buildMenuPayload(false);

        return [
            'cafe'     => $payload['site'],
            'branches' => $this->getActiveBranches(),
            'menuData' => $payload['menuData'],
        ];
    }

    public function getAdminPayload(): array
    {
        $payload = $this->buildMenuPayload(true);
        $site    = $payload['site'];

        return [
            'cafeName'     => $site['cafeName'],
            'cafeSubtitle' => $site['cafeSubtitle'],
            'logoSrc'      => $site['logoSrc'],
            'address'      => $site['address'],
            'hours'        => $site['hours'],
            'phone'        => $site['phone'],
            'delivery'     => $site['delivery'],
            'minOrder'     => $site['minOrder'],
            'deliveryNote' => $site['deliveryNote'],
            'whatsapp'     => $site['whatsapp'],
            'footerText'   => $site['footerText'],
            'whyItems'     => $site['whyItems'],
            'branches'     => $this->getAllBranches(),
            'menuData'     => $payload['menuData'],
        ];
    }

    public function getSiteRow(): array
    {
        $row = $this->db->query('SELECT * FROM site WHERE id = 1')->fetch();
        if (!$row) {
            throw new \RuntimeException('Сайт бапталмаған. database/install.sql импорттаңыз.');
        }

        return $row;
    }

    public function saveDishBranchDiscounts(string $dishKey, array $branchDiscounts): array
    {
        $dishKey = trim($dishKey);
        if ($dishKey === '') {
            throw new \InvalidArgumentException('Тағам идентификаторы керек');
        }

        $this->ensureDiscountColumn();

        $stmt = $this->db->prepare('SELECT id, price FROM dishes WHERE dish_key = ? LIMIT 1');
        $stmt->execute([$dishKey]);
        $dish = $stmt->fetch();

        if (!$dish) {
            throw new \RuntimeException('Тағам табылмады');
        }

        $basePrice = max(0, (int) ($dish['price'] ?? 0));
        $encoded   = $this->encodeBranchDiscounts($branchDiscounts, $basePrice);

        $this->db->prepare('UPDATE dishes SET branch_discounts_json = ? WHERE id = ?')
            ->execute([$encoded, (int) $dish['id']]);

        return [
            'success'         => true,
            'dishKey'         => $dishKey,
            'branchDiscounts' => $this->parseBranchDiscounts($encoded, $basePrice),
        ];
    }

    public function saveSiteAndMenu(array $body): void
    {
        $cafeName = trim($body['cafeName'] ?? '');
        if ($cafeName === '') {
            throw new \InvalidArgumentException('Кафе аты міндетті');
        }

        $menuData = $body['menuData'] ?? null;
        if (!is_array($menuData)) {
            throw new \InvalidArgumentException('Мәзір деректері жоқ');
        }

        $whyItems = $body['whyItems'] ?? [];
        if (!is_array($whyItems)) {
            $whyItems = [];
        }

        $this->ensureDiscountColumn();

        $this->db->beginTransaction();

        try {
            $this->db->prepare(
                'UPDATE site SET
                    cafe_name = ?, subtitle = ?, logo_path = ?,
                    address = ?, hours = ?, phone = ?,
                    delivery = ?, min_order = ?, delivery_note = ?,
                    whatsapp = ?, footer_text = ?, why_json = ?
                 WHERE id = 1'
            )->execute([
                $cafeName,
                $body['cafeSubtitle'] ?? '',
                $this->pathFromUrl($body['logoSrc'] ?? ''),
                $body['address'] ?? '',
                $body['hours'] ?? '',
                $body['phone'] ?? '',
                $body['delivery'] ?? '',
                $body['minOrder'] ?? '',
                $body['deliveryNote'] ?? '',
                $body['whatsapp'] ?? '',
                $body['footerText'] ?? '',
                json_encode($this->sanitizeWhyItems($whyItems), JSON_UNESCAPED_UNICODE),
            ]);

            $this->syncMenu($menuData);

            $branches = $body['branches'] ?? null;
            if (is_array($branches)) {
                $this->syncBranches($branches);
            }

            $this->db->commit();
        } catch (\Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    public function toggleDish(string $dishKey): array
    {
        $stmt = $this->db->prepare(
            'SELECT id, name, is_available FROM dishes WHERE dish_key = ? LIMIT 1'
        );
        $stmt->execute([$dishKey]);
        $dish = $stmt->fetch();

        if (!$dish) {
            throw new \RuntimeException('Тағам табылмады');
        }

        $newVal = $dish['is_available'] ? 0 : 1;

        $this->db->prepare('UPDATE dishes SET is_available = ? WHERE id = ?')
            ->execute([$newVal, $dish['id']]);

        return [
            'success'   => true,
            'available' => (bool) $newVal,
            'message'   => $newVal
                ? '"' . $dish['name'] . '" қайта қосылды ✅'
                : '"' . $dish['name'] . '" уақытша жоқ ⏸',
        ];
    }

    /** @return list<array<string, mixed>> */
    public function getActiveBranches(): array
    {
        try {
            $rows = $this->db->query(
                'SELECT * FROM branches WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
            )->fetchAll();
        } catch (\Throwable) {
            return [];
        }

        return array_map(fn (array $row): array => $this->mapBranchRow($row), $rows);
    }

    /** @return list<array<string, mixed>> */
    public function getAllBranches(): array
    {
        $this->ensureBranchCookTokens();
        $this->ensureBranchCashierTokens();

        try {
            $rows = $this->db->query(
                'SELECT * FROM branches ORDER BY sort_order ASC, id ASC'
            )->fetchAll();
        } catch (\Throwable) {
            return [];
        }

        return array_map(fn (array $row): array => $this->mapBranchRow($row), $rows);
    }

    /** @param array<string, mixed> $row */
    private function mapBranchRow(array $row): array
    {
        return [
            'id'           => (int) $row['id'],
            'name'         => $row['name'],
            'address'      => $row['address'],
            'hours'        => $row['hours'],
            'phone'        => $row['phone'],
            'whatsapp'     => $row['whatsapp'],
            'delivery'     => $row['delivery'],
            'minOrder'     => $row['min_order'],
            'deliveryNote' => $row['delivery_note'],
            'gis2Url'      => $row['gis2_url'] ?? '',
            'latitude'     => $row['latitude'] !== null ? (float) $row['latitude'] : null,
            'longitude'    => $row['longitude'] !== null ? (float) $row['longitude'] : null,
            'isActive'     => (bool) $row['is_active'],
            'sortOrder'    => (int) $row['sort_order'],
            'cookToken'    => (string) ($row['cook_token'] ?? ''),
            'cashierToken' => (string) ($row['cashier_token'] ?? ''),
        ];
    }

    /** @var array{discounts: bool}|null */
    private ?array $dishSchemaCache = null;

    /** @return array{discounts: bool} */
    private function dishSchema(): array
    {
        if ($this->dishSchemaCache !== null) {
            return $this->dishSchemaCache;
        }

        $cache = ['discounts' => false];

        try {
            $col = $this->db->query("SHOW COLUMNS FROM dishes LIKE 'branch_discounts_json'")->fetch();
            $cache['discounts'] = (bool) $col;
        } catch (\Throwable) {
            /* dishes жоқ */
        }

        return $this->dishSchemaCache = $cache;
    }

    private function resetDishSchemaCache(): void
    {
        $this->dishSchemaCache = null;
    }

    private function ensureDiscountColumn(): void
    {
        if ($this->dishSchema()['discounts']) {
            return;
        }

        try {
            $this->db->exec(
                'ALTER TABLE dishes ADD COLUMN branch_discounts_json JSON NULL AFTER price'
            );
            $this->resetDishSchemaCache();
        } catch (\Throwable $e) {
            throw new \RuntimeException(
                'branch_discounts_json бағанасын қосу мүмкін болмады. database/migrate_branch_discounts.sql іске қосыңыз.'
            );
        }
    }

    /** @return array<string, int> branchId => sale price (₸) */
    private function parseBranchDiscounts(mixed $raw, int $basePrice = 0): array
    {
        if ($raw === null || $raw === '') {
            return [];
        }

        $decoded = is_string($raw) ? json_decode($raw, true) : $raw;
        if (!is_array($decoded)) {
            return [];
        }

        $out = [];
        foreach ($decoded as $branchId => $val) {
            $id        = (int) $branchId;
            $salePrice = max(0, (int) $val);
            if ($id <= 0 || $salePrice <= 0) {
                continue;
            }

            if ($basePrice > 0 && $salePrice >= $basePrice) {
                continue;
            }

            $out[(string) $id] = $salePrice;
        }

        return $out;
    }

    /** @param mixed $raw */
    private function encodeBranchDiscounts(mixed $raw, int $basePrice): string
    {
        if (!is_array($raw)) {
            return '{}';
        }

        $out = [];
        foreach ($raw as $branchId => $sale) {
            $id   = (int) $branchId;
            $price = max(0, (int) $sale);
            if ($id > 0 && $price > 0 && ($basePrice <= 0 || $price < $basePrice)) {
                $out[(string) $id] = $price;
            }
        }

        return json_encode($out, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }

    /** @return array{table: bool, gis2: bool, cookToken: bool, cashierToken: bool} */
    private function branchSchema(): array
    {
        if (is_array($this->branchSchemaCache)) {
            return $this->branchSchemaCache;
        }

        $cache = ['table' => false, 'gis2' => false, 'cookToken' => false, 'cashierToken' => false];

        try {
            $this->db->query('SELECT 1 FROM branches LIMIT 1');
            $cache['table'] = true;
            $cache['gis2'] = (bool) $this->db->query("SHOW COLUMNS FROM branches LIKE 'gis2_url'")->fetch();
            $cache['cookToken'] = (bool) $this->db->query("SHOW COLUMNS FROM branches LIKE 'cook_token'")->fetch();
            $cache['cashierToken'] = (bool) $this->db->query("SHOW COLUMNS FROM branches LIKE 'cashier_token'")->fetch();
        } catch (\Throwable) {
            /* branches жоқ */
        }

        return $this->branchSchemaCache = $cache;
    }

    private function resetBranchSchemaCache(): void
    {
        $this->branchSchemaCache = null;
    }

    private function ensureCookTokenColumn(): void
    {
        if (!$this->branchSchema()['table'] || $this->branchSchema()['cookToken']) {
            return;
        }

        try {
            $this->db->exec(
                "ALTER TABLE branches ADD COLUMN cook_token VARCHAR(64) NOT NULL DEFAULT '' AFTER sort_order"
            );
            $this->resetBranchSchemaCache();
        } catch (\Throwable $e) {
            throw new \RuntimeException(
                'cook_token бағанасын қосу мүмкін болмады. database/migrate_kitchen_and_delivery.sql іске қосыңыз.'
            );
        }
    }

    private function ensureBranchCookTokens(): void
    {
        if (!$this->branchSchema()['table']) {
            return;
        }

        $this->ensureCookTokenColumn();

        if (!$this->branchSchema()['cookToken']) {
            return;
        }

        try {
            $rows = $this->db->query(
                "SELECT id FROM branches WHERE cook_token = '' OR cook_token IS NULL"
            )->fetchAll();

            foreach ($rows as $row) {
                $this->db->prepare('UPDATE branches SET cook_token = ? WHERE id = ?')
                    ->execute([bin2hex(random_bytes(16)), (int) $row['id']]);
            }
        } catch (\Throwable) {
            /* cook_token бағанасы жоқ */
        }
    }

    /** @param list<array<string, mixed>> $branches */
    private function syncBranches(array $branches): void
    {
        $schema = $this->branchSchema();
        if (!$schema['table']) {
            return;
        }

        $stmt = $this->db->query('SELECT id FROM branches');
        $existing = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
        $keptIds  = [];

        foreach (array_values($branches) as $sortOrder => $branch) {
            if (!is_array($branch)) {
                continue;
            }

            $name = trim((string) ($branch['name'] ?? ''));
            if ($name === '') {
                continue;
            }

            $id      = (int) ($branch['id'] ?? 0);
            $address = (string) ($branch['address'] ?? '');
            $gis2Url = trim((string) ($branch['gis2Url'] ?? ''));
            $lat     = $branch['latitude'] ?? null;
            $lng     = $branch['longitude'] ?? null;

            if ($gis2Url !== '') {
                try {
                    $resolved = (new Gis2Service())->resolveFromUrl($gis2Url);
                    $lat      = $resolved['latitude'];
                    $lng      = $resolved['longitude'];
                    if (trim($address) === '' && $resolved['address'] !== '') {
                        $address = $resolved['address'];
                    }
                } catch (\Throwable $e) {
                    throw new \InvalidArgumentException(
                        '«' . $name . '» 2GIS: ' . $e->getMessage()
                    );
                }
            }

            $base = [
                $name,
                $address,
                (string) ($branch['hours'] ?? ''),
                (string) ($branch['phone'] ?? ''),
                (string) ($branch['whatsapp'] ?? ''),
                (string) ($branch['delivery'] ?? ''),
                (string) ($branch['minOrder'] ?? ''),
                (string) ($branch['deliveryNote'] ?? ''),
            ];

            if ($schema['gis2']) {
                $cookToken = $schema['cookToken']
                    ? $this->resolveCookToken($id, $existing)
                    : null;
                $cashierToken = $schema['cashierToken']
                    ? $this->resolveCashierToken($id, $existing)
                    : null;

                $data = [
                    ...$base,
                    $gis2Url,
                    $this->nullableCoord($lat),
                    $this->nullableCoord($lng),
                    isset($branch['isActive']) ? (int) (bool) $branch['isActive'] : 1,
                    $sortOrder,
                ];

                if ($schema['cookToken']) {
                    $data[] = $cookToken;
                }
                if ($schema['cashierToken']) {
                    $data[] = $cashierToken;
                }

                if ($id > 0 && in_array($id, $existing, true)) {
                    $sql = 'UPDATE branches SET
                            name = ?, address = ?, hours = ?, phone = ?, whatsapp = ?,
                            delivery = ?, min_order = ?, delivery_note = ?, gis2_url = ?,
                            latitude = ?, longitude = ?, is_active = ?, sort_order = ?';
                    if ($schema['cookToken']) {
                        $sql .= ', cook_token = COALESCE(NULLIF(cook_token, \'\'), ?)';
                    }
                    if ($schema['cashierToken']) {
                        $sql .= ', cashier_token = COALESCE(NULLIF(cashier_token, \'\'), ?)';
                    }
                    $sql .= ' WHERE id = ?';
                    $this->db->prepare($sql)->execute([...$data, $id]);
                    $keptIds[] = $id;
                } else {
                    $cols = 'name, address, hours, phone, whatsapp, delivery, min_order, delivery_note,
                             gis2_url, latitude, longitude, is_active, sort_order';
                    $vals = '?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?';
                    if ($schema['cookToken']) {
                        $cols .= ', cook_token';
                        $vals .= ', ?';
                    }
                    if ($schema['cashierToken']) {
                        $cols .= ', cashier_token';
                        $vals .= ', ?';
                    }
                    $this->db->prepare(
                        "INSERT INTO branches ({$cols}) VALUES ({$vals})"
                    )->execute($data);
                    $keptIds[] = (int) $this->db->lastInsertId();
                }

                continue;
            }

            $data = [
                ...$base,
                $this->nullableCoord($lat),
                $this->nullableCoord($lng),
                isset($branch['isActive']) ? (int) (bool) $branch['isActive'] : 1,
                $sortOrder,
            ];

            if ($id > 0 && in_array($id, $existing, true)) {
                $this->db->prepare(
                    'UPDATE branches SET
                        name = ?, address = ?, hours = ?, phone = ?, whatsapp = ?,
                        delivery = ?, min_order = ?, delivery_note = ?,
                        latitude = ?, longitude = ?, is_active = ?, sort_order = ?
                     WHERE id = ?'
                )->execute([...$data, $id]);
                $keptIds[] = $id;
            } else {
                $this->db->prepare(
                    'INSERT INTO branches
                        (name, address, hours, phone, whatsapp, delivery, min_order, delivery_note,
                         latitude, longitude, is_active, sort_order)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                )->execute($data);
                $keptIds[] = (int) $this->db->lastInsertId();
            }
        }

        foreach ($existing as $oldId) {
            if (!in_array($oldId, $keptIds, true)) {
                $this->db->prepare('DELETE FROM branches WHERE id = ?')->execute([$oldId]);
            }
        }

        $this->ensureBranchCookTokens();
        $this->ensureBranchCashierTokens();
    }

    private function nullableCoord(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        $num = (float) $value;

        return is_finite($num) ? (string) $num : null;
    }

    private function ensureBranchCashierTokens(): void
    {
        if (!$this->branchSchema()['table']) {
            return;
        }

        $this->ensureCashierTokenColumn();

        if (!$this->branchSchema()['cashierToken']) {
            return;
        }

        try {
            $rows = $this->db->query(
                "SELECT id FROM branches WHERE cashier_token = '' OR cashier_token IS NULL"
            )->fetchAll();

            foreach ($rows as $row) {
                $this->db->prepare('UPDATE branches SET cashier_token = ? WHERE id = ?')
                    ->execute([bin2hex(random_bytes(16)), (int) $row['id']]);
            }
        } catch (\Throwable) {
            /* cashier_token бағанасы жоқ */
        }
    }

    private function ensureCashierTokenColumn(): void
    {
        if (!$this->branchSchema()['table'] || $this->branchSchema()['cashierToken']) {
            return;
        }

        try {
            $this->db->exec(
                "ALTER TABLE branches ADD COLUMN cashier_token VARCHAR(64) NOT NULL DEFAULT '' AFTER cook_token"
            );
            $this->resetBranchSchemaCache();
        } catch (\Throwable $e) {
            throw new \RuntimeException(
                'cashier_token бағанасын қосу мүмкін болмады. database/migrate_cashier_flow.sql іске қосыңыз.'
            );
        }
    }

    /** @param list<int> $existing */
    private function resolveCashierToken(int $id, array $existing): string
    {
        if ($id > 0 && in_array($id, $existing, true)) {
            $stmt = $this->db->prepare('SELECT cashier_token FROM branches WHERE id = ? LIMIT 1');
            $stmt->execute([$id]);
            $row = $stmt->fetch();
            $token = trim((string) ($row['cashier_token'] ?? ''));
            if ($token !== '') {
                return $token;
            }
        }

        return bin2hex(random_bytes(16));
    }

    /** @param list<int> $existing */
    private function resolveCookToken(int $id, array $existing): string
    {
        if ($id > 0 && in_array($id, $existing, true)) {
            $stmt = $this->db->prepare('SELECT cook_token FROM branches WHERE id = ? LIMIT 1');
            $stmt->execute([$id]);
            $row = $stmt->fetch();
            $token = trim((string) ($row['cook_token'] ?? ''));
            if ($token !== '') {
                return $token;
            }
        }

        return bin2hex(random_bytes(16));
    }

    private function buildMenuPayload(bool $withDbIds): array
    {
        $site = $this->getSiteRow();

        $categories = $this->db->query(
            'SELECT id, cat_key, name, emoji, image_path, sort_order
             FROM categories ORDER BY sort_order ASC, id ASC'
        )->fetchAll();

        $discountCol = $this->dishSchema()['discounts'] ? ', branch_discounts_json' : '';
        $dishes = $this->db->query(
            "SELECT id, category_id, dish_key, name, desc_text, price{$discountCol}, weight,
                    image_path, is_available, sort_order
             FROM dishes ORDER BY sort_order ASC, id ASC"
        )->fetchAll();

        $menuData = [];
        foreach ($categories as $cat) {
            $items = [];
            foreach ($dishes as $d) {
                if ((int) $d['category_id'] !== (int) $cat['id']) {
                    continue;
                }
                $item = [
                    'id'        => $d['dish_key'],
                    'name'      => $d['name'],
                    'desc'      => $d['desc_text'],
                    'price'     => (int) $d['price'],
                    'weight'    => $d['weight'],
                    'image'     => $this->imageUrl($d['image_path']),
                    'available' => (bool) $d['is_available'],
                ];
                if ($this->dishSchema()['discounts']) {
                    $item['branchDiscounts'] = $this->parseBranchDiscounts(
                        $d['branch_discounts_json'] ?? null,
                        (int) ($d['price'] ?? 0)
                    );
                }
                if ($withDbIds) {
                    $item['_dbId'] = (int) $d['id'];
                }
                $items[] = $item;
            }

            $block = [
                'name'  => $cat['name'],
                'emoji' => $cat['emoji'],
                'image' => $this->imageUrl($cat['image_path']),
                'items' => $items,
            ];
            if ($withDbIds) {
                $block['_dbId'] = (int) $cat['id'];
                $block['sort_order'] = (int) $cat['sort_order'];
            }
            $menuData[$cat['cat_key']] = $block;
        }

        $why = json_decode($site['why_json'] ?? '[]', true);
        if (!is_array($why)) {
            $why = [];
        }

        return [
            'site' => [
                'cafeName'     => $site['cafe_name'],
                'cafeSubtitle' => $site['subtitle'],
                'logoSrc'      => $this->imageUrl($site['logo_path']),
                'address'      => $site['address'],
                'hours'        => $site['hours'],
                'phone'        => $site['phone'],
                'delivery'     => $site['delivery'],
                'minOrder'     => $site['min_order'],
                'deliveryNote' => $site['delivery_note'],
                'whatsapp'     => $site['whatsapp'],
                'footerText'   => $site['footer_text'],
                'whyItems'     => $why,
            ],
            'menuData' => $menuData,
        ];
    }

    private function imageUrl(string $path): string
    {
        if ($path === '') {
            return '';
        }
        if (str_starts_with($path, 'http') || str_starts_with($path, '/')) {
            return $path;
        }

        $prefix = (string) Settings::get('upload.url_prefix', '/uploads/images');

        return $prefix . '/' . ltrim($path, '/');
    }

    private function pathFromUrl(string $url): string
    {
        return $url;
    }

    private function sanitizeWhyItems(array $items): array
    {
        $out = [];
        $allowedBadges = ['green', 'orange', 'blue', 'pink'];

        foreach (array_slice($items, 0, 6) as $item) {
            if (!is_array($item)) {
                continue;
            }
            $out[] = [
                'title' => mb_substr(trim($item['title'] ?? ''), 0, 120),
                'body'  => mb_substr(trim($item['body'] ?? ''), 0, 500),
                'badge' => in_array($item['badge'] ?? '', $allowedBadges, true)
                    ? $item['badge'] : 'orange',
            ];
        }

        return $out;
    }

    private function syncMenu(array $menuData): void
    {
        $stmt = $this->db->query('SELECT id, cat_key FROM categories');
        $oldCats = [];
        foreach ($stmt->fetchAll() as $row) {
            $oldCats[$row['cat_key']] = (int) $row['id'];
        }

        $newCatKeys = array_keys($menuData);

        foreach ($oldCats as $key => $id) {
            if (!in_array($key, $newCatKeys, true)) {
                $this->db->prepare('DELETE FROM categories WHERE id = ?')->execute([$id]);
            }
        }

        foreach (array_values($newCatKeys) as $sortOrder => $catKey) {
            $cat   = $menuData[$catKey];
            $image = $this->pathFromUrl($cat['image'] ?? '');

            if (isset($oldCats[$catKey])) {
                $catId = $oldCats[$catKey];
                $this->db->prepare(
                    'UPDATE categories SET name=?, emoji=?, image_path=?, sort_order=? WHERE id=?'
                )->execute([
                    $cat['name'] ?? $catKey,
                    $cat['emoji'] ?? '🍴',
                    $image,
                    $sortOrder,
                    $catId,
                ]);
            } else {
                $this->db->prepare(
                    'INSERT INTO categories (cat_key, name, emoji, image_path, sort_order)
                     VALUES (?, ?, ?, ?, ?)'
                )->execute([
                    $catKey,
                    $cat['name'] ?? $catKey,
                    $cat['emoji'] ?? '🍴',
                    $image,
                    $sortOrder,
                ]);
                $catId = (int) $this->db->lastInsertId();
            }

            $this->syncDishes($catId, $catKey, $cat['items'] ?? []);
        }
    }

    private function syncDishes(int $catId, string $catKey, array $newItems): void
    {
        $stmt = $this->db->prepare('SELECT id, dish_key FROM dishes WHERE category_id = ?');
        $stmt->execute([$catId]);
        $oldDishes = [];
        foreach ($stmt->fetchAll() as $row) {
            $oldDishes[$row['dish_key']] = (int) $row['id'];
        }

        $newDishKeys = array_column($newItems, 'id');

        foreach ($oldDishes as $dKey => $dId) {
            if (!in_array($dKey, $newDishKeys, true)) {
                $this->db->prepare('DELETE FROM dishes WHERE id = ?')->execute([$dId]);
            }
        }

        foreach ($newItems as $dSort => $dish) {
            $dishKey = $dish['id'] ?? ('d_' . $catKey . '_' . $dSort);
            $price     = max(0, (int) ($dish['price'] ?? 0));
            $avail     = isset($dish['available']) ? (int) (bool) $dish['available'] : 1;
            $image     = $this->pathFromUrl($dish['image'] ?? '');
            $discounts = $this->dishSchema()['discounts']
                ? $this->encodeBranchDiscounts($dish['branchDiscounts'] ?? [], $price)
                : null;

            if (isset($oldDishes[$dishKey])) {
                if ($discounts !== null) {
                    $this->db->prepare(
                        'UPDATE dishes SET name=?, desc_text=?, price=?, branch_discounts_json=?,
                            weight=?, image_path=?, is_available=?, sort_order=? WHERE id=?'
                    )->execute([
                        $dish['name'] ?? '',
                        $dish['desc'] ?? '',
                        $price,
                        $discounts,
                        $dish['weight'] ?? '',
                        $image,
                        $avail,
                        $dSort,
                        $oldDishes[$dishKey],
                    ]);
                } else {
                    $this->db->prepare(
                        'UPDATE dishes SET name=?, desc_text=?, price=?, weight=?,
                            image_path=?, is_available=?, sort_order=? WHERE id=?'
                    )->execute([
                        $dish['name'] ?? '',
                        $dish['desc'] ?? '',
                        $price,
                        $dish['weight'] ?? '',
                        $image,
                        $avail,
                        $dSort,
                        $oldDishes[$dishKey],
                    ]);
                }
            } else {
                if ($discounts !== null) {
                    $this->db->prepare(
                        'INSERT INTO dishes
                            (category_id, dish_key, name, desc_text, price, branch_discounts_json,
                             weight, image_path, is_available, sort_order)
                         VALUES (?,?,?,?,?,?,?,?,?,?)'
                    )->execute([
                        $catId,
                        $dishKey,
                        $dish['name'] ?? '',
                        $dish['desc'] ?? '',
                        $price,
                        $discounts,
                        $dish['weight'] ?? '',
                        $image,
                        $avail,
                        $dSort,
                    ]);
                } else {
                    $this->db->prepare(
                        'INSERT INTO dishes
                            (category_id, dish_key, name, desc_text, price, weight, image_path, is_available, sort_order)
                         VALUES (?,?,?,?,?,?,?,?,?)'
                    )->execute([
                        $catId,
                        $dishKey,
                        $dish['name'] ?? '',
                        $dish['desc'] ?? '',
                        $price,
                        $dish['weight'] ?? '',
                        $image,
                        $avail,
                        $dSort,
                    ]);
                }
            }
        }
    }
}
