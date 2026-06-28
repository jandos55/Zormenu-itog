# ZorMenu — Kausar

Цифровое меню для кафе **Kausar** (`kausar.zormenu.kz`).  
**PHP 8.1+ · Slim 4 · PHP-DI · MySQL**

---

## Структура (Slim 4)

```
public/                 — Document Root (единственная публичная папка)
  index.php             — front controller
  .htaccess
  assets/               — CSS, JS
  uploads/images/       — загруженные JPEG

app/
  settings.php          — слияние config/defaults + config.local
  dependencies.php      — DI-контейнер (PHP-DI)
  middleware.php        — middleware Slim
  routes.php            — все маршруты

src/
  Application/          — сборка приложения
  Controllers/
  Middleware/
  Services/
  Database/
  Support/

config/
  defaults.php          — значения по умолчанию
  config.example.php    — шаблон для config.local.php
  config.local.php      — секреты (не в git)

templates/
  pages/                — HTML страниц
  errors/               — 404, 500

database/               — install.sql, schema.sql
```

---

## Требования

| Компонент | Версия |
|-----------|--------|
| PHP | 8.1+ |
| MySQL / MariaDB | 8.0+ / 10.4+ |
| Apache | `mod_rewrite`, Document Root → **`public/`** |
| Composer | 2.x |

Расширения: `pdo_mysql`, `json`, `mbstring`, `fileinfo`

---

## Установка

```bash
cd "New pr ZOR"
composer install
copy config\config.example.php config\config.local.php
```

Отредактируйте **`config/config.local.php`** (массив PHP):

```php
return [
    'db' => ['host' => 'localhost', 'name' => '...', 'user' => '...', 'pass' => '...'],
    'jwt' => ['secret' => 'минимум_32_символа'],
    'app' => ['debug' => false, 'base_path' => ''],
];
```

Импорт БД: **`database/install.sql`**

Локальный сервер:

```bash
composer start
# или: php -S localhost:8080 -t public
```

Откройте: `http://localhost:8080/`

---

## Деплой (Plesk)

1. Загрузите весь проект на сервер.
2. **`composer install --no-dev`** (или загрузите `vendor/`).
3. **Document root** → папка **`public/`** (обязательно).
4. `config/config.local.php`, импорт `database/install.sql`.
5. Права на запись: `public/uploads/images/`.
6. Production: `'debug' => false` в config.local.php.

Если Document Root нельзя сменить на `public/`, в корне есть `.htaccess` с редиректом в `public/`.

Подпапка: `'base_path' => '/my-folder'` в config и `assets/js/config.js`.

---

## URL

| Страница | URL |
|----------|-----|
| Меню | `/` |
| Доставка | `/dostavka` |
| Админ | `/admin` |
| Панель | `/admin-dashboard` |
| API | `/api/menu`, `/api/auth/login`, … |

---

## API

| Метод | URL | Доступ |
|-------|-----|--------|
| GET | `/api`, `/api/menu` | публичный |
| POST | `/api/auth/login` | публичный |
| GET | `/api/auth/me` | JWT |
| POST | `/api/auth/change-password` | JWT |
| GET | `/api/admin/data` | JWT |
| POST | `/api/admin/save` | JWT |
| PATCH | `/api/admin/toggle?key=` | JWT |
| POST | `/api/upload` | JWT |

---

## Разработка

Новый API-эндпоинт:

1. Логика в `src/Services/`
2. Метод в `src/Controllers/`
3. Маршрут в **`app/routes.php`**
4. При необходимости — регистрация в **`app/dependencies.php`**

---

© ZorMenu — Kausar
