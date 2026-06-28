<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Settings;

final class Gis2Service
{
    private const USER_AGENT = 'ZorMenu/1.0 (branch geocoder)';

    /**
     * @return array{latitude: float, longitude: float, address: string, name: string}
     */
    public function resolveFromUrl(string $url): array
    {
        $url = trim($url);
        if ($url === '') {
            throw new \InvalidArgumentException('2GIS сілтемесі бос');
        }

        if (!preg_match('#^https?://#i', $url)) {
            $url = 'https://' . ltrim($url, '/');
        }

        if (!preg_match('#2gis\.(kz|ru|com|uz|kg|az|ua)#i', $url)) {
            throw new \InvalidArgumentException('2GIS сілтемесі емес');
        }

        $mapCoords = $this->parseMapCenter($url);
        if ($mapCoords !== null) {
            return [
                'latitude'  => $mapCoords['lat'],
                'longitude' => $mapCoords['lng'],
                'address'   => '',
                'name'      => '',
            ];
        }

        $apiKey = trim((string) Settings::get('gis2.api_key', ''));
        $geoId  = $this->parseGeoId($url);

        if ($geoId !== null && $apiKey !== '') {
            return $this->resolveViaApi($geoId, $apiKey);
        }

        if ($geoId !== null) {
            $page = $this->fetchPage($url);
            if ($page !== null) {
                $parsed = $this->parsePagePayload($page);
                if ($parsed !== null) {
                    return $parsed;
                }
            }
        }

        throw new \InvalidArgumentException(
            'Координат табылмады. 2GIS сілтемесін тексеріңіз.'
        );
    }

    /** @return array{lat: float, lng: float}|null */
    private function parseMapCenter(string $url): ?array
    {
        $query = parse_url($url, PHP_URL_QUERY);
        if (!is_string($query) || $query === '') {
            return null;
        }

        parse_str($query, $params);
        $m = $params['m'] ?? '';
        if (!is_string($m) || $m === '') {
            return null;
        }

        $parts = explode('/', str_replace('%2C', ',', $m));
        $coords = explode(',', $parts[0] ?? '');
        if (count($coords) < 2) {
            return null;
        }

        $lng = (float) $coords[0];
        $lat = (float) $coords[1];

        if (!$this->isValidCoord($lat, $lng)) {
            return null;
        }

        return ['lat' => $lat, 'lng' => $lng];
    }

    private function parseGeoId(string $url): ?string
    {
        if (preg_match('#/geo/(\d+)#', $url, $m)) {
            return $m[1];
        }

        if (preg_match('#/firm/([^/?#]+)#', $url, $m)) {
            return $m[1];
        }

        return null;
    }

    /**
     * @return array{latitude: float, longitude: float, address: string, name: string}
     */
    private function resolveViaApi(string $geoId, string $apiKey): array
    {
        $endpoint = 'https://catalog.api.2gis.com/3.0/items/byid?' . http_build_query([
            'id'     => $geoId,
            'key'    => $apiKey,
            'fields' => 'items.point,items.full_address_name,items.address_name,name',
            'locale' => 'ru_KZ',
        ]);

        $json = $this->httpGet($endpoint);
        if ($json === null) {
            throw new \RuntimeException('2GIS API жауап бермеді');
        }

        $data = json_decode($json, true);
        $item = $data['result']['items'][0] ?? null;
        if (!is_array($item)) {
            throw new \RuntimeException('2GIS объект табылмады');
        }

        $lat = (float) ($item['point']['lat'] ?? 0);
        $lng = (float) ($item['point']['lon'] ?? 0);
        if (!$this->isValidCoord($lat, $lng)) {
            throw new \RuntimeException('2GIS координат қайтармады');
        }

        return [
            'latitude'  => $lat,
            'longitude' => $lng,
            'address'   => trim((string) ($item['full_address_name'] ?? $item['address_name'] ?? '')),
            'name'      => trim((string) ($item['name'] ?? '')),
        ];
    }

    private function fetchPage(string $url): ?string
    {
        return $this->httpGet($url, true);
    }

    /**
     * @return array{latitude: float, longitude: float, address: string, name: string}|null
     */
    private function parsePagePayload(string $html): ?array
    {
        $lat = null;
        $lng = null;

        if (preg_match('/"lat"\s*:\s*([\d.]+)\s*,\s*"lon"\s*:\s*([\d.]+)/', $html, $m)) {
            $lat = (float) $m[1];
            $lng = (float) $m[2];
        } elseif (preg_match('/"lon"\s*:\s*([\d.]+)\s*,\s*"lat"\s*:\s*([\d.]+)/', $html, $m)) {
            $lng = (float) $m[1];
            $lat = (float) $m[2];
        }

        if ($lat === null || $lng === null || !$this->isValidCoord($lat, $lng)) {
            return null;
        }

        $address = '';
        if (preg_match('/"full_address_name"\s*:\s*"([^"]+)"/u', $html, $m)) {
            $address = stripcslashes($m[1]);
        } elseif (preg_match('/"address_name"\s*:\s*"([^"]+)"/u', $html, $m)) {
            $address = stripcslashes($m[1]);
        }

        $name = '';
        if (preg_match('/"name"\s*:\s*"([^"]{2,120})"/u', $html, $m)) {
            $name = stripcslashes($m[1]);
        }

        return [
            'latitude'  => $lat,
            'longitude' => $lng,
            'address'   => $address,
            'name'      => $name,
        ];
    }

    /**
     * GET /api/suggest — 2GIS Suggest прокси.
     *
     * @return list<array{name: string, lat: float, lon: float}>
     */
    public function suggestForApi(string $query): array
    {
        $query = trim($query);
        if (mb_strlen($query) < 3) {
            return [];
        }

        $apiKey = trim((string) Settings::get('gis2.api_key', ''));
        if ($apiKey === '') {
            throw new \InvalidArgumentException('2GIS кілті орнатылмаған');
        }

        $params = [
            'q'      => $query,
            'fields' => 'items.point,items.full_name',
            'key'    => $apiKey,
            'locale' => 'ru_KZ',
            'location' => '69.590,42.341', // Шымкент орталығы
            'radius'   => '30000',
        ];

        $json = $this->httpGet('https://catalog.api.2gis.com/3.0/suggests?' . http_build_query($params));
        if ($json === null) {
            return [];
        }

        $data = json_decode($json, true);
        if (!is_array($data)) {
            return [];
        }

        $items = $data['result']['items'] ?? null;
        if (!is_array($items)) {
            return [];
        }

        $out = [];
        foreach ($items as $item) {
            if (!is_array($item) || !isset($item['point']['lat'], $item['point']['lon'])) {
                continue;
            }

            $lat = (float) $item['point']['lat'];
            $lon = (float) $item['point']['lon'];

            if (!$this->isValidCoord($lat, $lon)) {
                continue;
            }

            $name = trim((string) ($item['full_name'] ?? $item['name'] ?? ''));
            if ($name === '') {
                continue;
            }

            $out[] = [
                'name' => $name,
                'lat'  => $lat,
                'lon'  => $lon,
            ];
        }

        return $out;
    }

    /**
     * @return list<array{name: string, lat: float, lon: float}>
     */
    public function suggest(string $query): array
    {
        return $this->suggestForApi($query);
    }

    /** @return array{lat: float, lon: float}|null */
    public function geocode(string $address, ?string $gisId = null): ?array
    {
        $apiKey = trim((string) Settings::get('gis2.api_key', ''));
        if ($apiKey === '') {
            return null;
        }

        if ($gisId !== null && $gisId !== '') {
            $coords = $this->resolve2GisById($gisId, $apiKey);
            if ($coords !== null) {
                return $coords;
            }
        }

        $address = trim($address);
        if ($address === '') {
            return null;
        }

        return $this->geocode2Gis($address, $apiKey);
    }

    /** @return array{lat: float, lon: float}|null */
    private function resolve2GisById(string $gisId, string $apiKey): ?array
    {
        $params = [
            'id'     => $gisId,
            'key'    => $apiKey,
            'fields' => 'items.point',
            'locale' => 'ru_KZ',
        ];

        $json = $this->httpGet('https://catalog.api.2gis.com/3.0/items/byid?' . http_build_query($params));
        if ($json === null) {
            return null;
        }

        $data = json_decode($json, true);
        $item = $data['result']['items'][0] ?? null;
        if (!is_array($item)) {
            return null;
        }

        $lat = isset($item['point']['lat']) ? (float) $item['point']['lat'] : null;
        $lon = isset($item['point']['lon']) ? (float) $item['point']['lon'] : null;

        if ($lat === null || $lon === null || !$this->isValidCoord($lat, $lon)) {
            return null;
        }

        return ['lat' => $lat, 'lon' => $lon];
    }

    /** @return array{lat: float, lon: float}|null */
    private function geocode2Gis(string $address, string $apiKey): ?array
    {
        $params = [
            'q'      => $address,
            'key'    => $apiKey,
            'fields' => 'items.point',
            'locale' => 'ru_KZ',
        ];

        $json = $this->httpGet('https://catalog.api.2gis.com/3.0/items/geocode?' . http_build_query($params));
        if ($json === null) {
            return null;
        }

        $data = json_decode($json, true);
        $item = $data['result']['items'][0] ?? null;
        if (!is_array($item)) {
            return null;
        }

        $lat = isset($item['point']['lat']) ? (float) $item['point']['lat'] : null;
        $lon = isset($item['point']['lon']) ? (float) $item['point']['lon'] : null;

        if ($lat === null || $lon === null || !$this->isValidCoord($lat, $lon)) {
            return null;
        }

        return ['lat' => $lat, 'lon' => $lon];
    }

    private function isValidCoord(float $lat, float $lng): bool
    {
        return $lat >= -90 && $lat <= 90 && $lng >= -180 && $lng <= 180
            && abs($lat) <= 89.9999 && abs($lng) <= 179.9999
            && !($lat === 0.0 && $lng === 0.0);
    }

    private function httpGet(string $url, bool $asPage = false): ?string
    {
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_TIMEOUT        => 12,
                CURLOPT_HTTPHEADER     => [
                    'Accept: ' . ($asPage ? 'text/html' : 'application/json'),
                    'User-Agent: ' . self::USER_AGENT,
                ],
            ]);
            $body = curl_exec($ch);
            $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);

            if ($body === false || $code < 200 || $code >= 400) {
                return null;
            }

            return (string) $body;
        }

        $ctx = stream_context_create([
            'http' => [
                'timeout' => 12,
                'header'  => 'User-Agent: ' . self::USER_AGENT . "\r\n",
            ],
        ]);
        $body = @file_get_contents($url, false, $ctx);

        return is_string($body) ? $body : null;
    }
}
