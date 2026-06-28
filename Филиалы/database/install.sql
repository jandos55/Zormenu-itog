-- ZorMenu — толық орнату (кестелер + тест деректері)
-- phpMyAdmin / Plesk: бір рет импорттаңыз

-- ZorMenu — бір кафе (kausar.zormenu.kz)
-- MySQL 8.0+ / MariaDB 10.4+

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS dishes;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS branches;
DROP TABLE IF EXISTS admins;
DROP TABLE IF EXISTS site;

CREATE TABLE site (
    id              TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
    cafe_name       VARCHAR(255)     NOT NULL DEFAULT '',
    subtitle        VARCHAR(500)     NOT NULL DEFAULT '',
    logo_path       VARCHAR(512)     NOT NULL DEFAULT '',
    address         TEXT             NOT NULL,
    hours           VARCHAR(255)     NOT NULL DEFAULT '',
    phone           VARCHAR(50)      NOT NULL DEFAULT '',
    delivery        VARCHAR(255)     NOT NULL DEFAULT '',
    min_order       VARCHAR(100)     NOT NULL DEFAULT '',
    delivery_note   TEXT             NOT NULL,
    whatsapp        VARCHAR(50)      NOT NULL DEFAULT '',
    footer_text     VARCHAR(255)     NOT NULL DEFAULT '',
    why_json        JSON             NOT NULL,
    updated_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_single_site CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE admins (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    login           VARCHAR(100) NOT NULL,
    password_hash   VARCHAR(255) NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_login (login)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE categories (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    cat_key         VARCHAR(64)  NOT NULL,
    name            VARCHAR(255) NOT NULL,
    emoji           VARCHAR(16)  NOT NULL DEFAULT '🍴',
    image_path      VARCHAR(512) NOT NULL DEFAULT '',
    sort_order      INT          NOT NULL DEFAULT 0,
    UNIQUE KEY uq_cat_key (cat_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE branches (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(255)     NOT NULL DEFAULT '',
    address         TEXT             NOT NULL,
    hours           VARCHAR(255)     NOT NULL DEFAULT '',
    phone           VARCHAR(50)      NOT NULL DEFAULT '',
    whatsapp        VARCHAR(50)      NOT NULL DEFAULT '',
    delivery        VARCHAR(255)     NOT NULL DEFAULT '',
    min_order       VARCHAR(100)     NOT NULL DEFAULT '',
    delivery_note   TEXT             NOT NULL,
    gis2_url        VARCHAR(512)     NOT NULL DEFAULT '',
    latitude        DECIMAL(10, 7)   NULL,
    longitude       DECIMAL(10, 7)   NULL,
    is_active       TINYINT(1)       NOT NULL DEFAULT 1,
    sort_order      INT              NOT NULL DEFAULT 0,
    created_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_branches_active (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE orders (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_name   VARCHAR(255)     NOT NULL,
    customer_phone  VARCHAR(50)      NOT NULL,
    address         TEXT             NOT NULL,
    branch_id       INT UNSIGNED     NULL,
    branch_name     VARCHAR(255)     NOT NULL DEFAULT '',
    total_amount    INT UNSIGNED     NOT NULL DEFAULT 0,
    items_json      JSON             NOT NULL,
    order_source    ENUM('whatsapp','website') NOT NULL DEFAULT 'whatsapp',
    delivery_type   ENUM('delivery','pickup') NOT NULL DEFAULT 'delivery',
    created_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_orders_created (created_at),
    INDEX idx_orders_source (order_source),
    INDEX idx_orders_delivery (delivery_type),
    INDEX idx_orders_branch (branch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE dishes (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    category_id     INT UNSIGNED NOT NULL,
    dish_key        VARCHAR(64)  NOT NULL,
    name            VARCHAR(255) NOT NULL,
    desc_text       TEXT         NOT NULL,
    price           INT UNSIGNED NOT NULL DEFAULT 0,
    branch_discounts_json JSON NULL,
    weight          VARCHAR(50)  NOT NULL DEFAULT '',
    image_path      VARCHAR(512) NOT NULL DEFAULT '',
    is_available    TINYINT(1)   NOT NULL DEFAULT 1,
    sort_order      INT          NOT NULL DEFAULT 0,
    UNIQUE KEY uq_cat_dish (category_id, dish_key),
    CONSTRAINT fk_dish_category FOREIGN KEY (category_id)
        REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ── Тест деректері ──

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DELETE FROM dishes;
DELETE FROM categories;
DELETE FROM branches;
DELETE FROM admins;
DELETE FROM site;

-- ── Сайт ───────────────────────────────────────────────────────
INSERT INTO site (
    id, cafe_name, subtitle, logo_path,
    address, hours, phone, delivery, min_order, delivery_note,
    whatsapp, footer_text, why_json
) VALUES (
    1,
    'Kausar',
    'Дәмді тамақ — жылы атмосфера',
    '',
    'Жеңіс к-сі 12,\n1-қабат',
    '09:00 — 22:00\nКүн сайын',
    '+7 700 123 4567',
    'Тегін — 3 км\n30–50 мин',
    '1500 ₸',
    'Қалалық аймақ бойынша жеткіземіз. Мекенжайыңызды нақты жазыңыз.',
    '+77001234567',
    '© 2025 Kausar — Барлық құқықтар қорғалған',
    JSON_ARRAY(
        JSON_OBJECT('title', 'Тазалық', 'body', 'Жаңа жасда дайындалған — тек таза өнімдер, күнделікті бақылау', 'badge', 'green'),
        JSON_OBJECT('title', 'Сапа', 'body', 'Тамақтарымыз жергілікті фермерлерден алынған табиғи өнімдерден', 'badge', 'orange'),
        JSON_OBJECT('title', 'Жылдам жеткізу', 'body', '30–50 минутта есігіңізге дейін жеткіземіз', 'badge', 'blue'),
        JSON_OBJECT('title', 'Жылы атмосфера', 'body', 'Отбасымен немесе достарыңызбен демалу үшін ең жайлы орын', 'badge', 'pink')
    )
);

-- ── Филиал (бір филиал — бұрынғыдай жұмыс істейді) ───────────
INSERT INTO branches (name, address, hours, phone, whatsapp, delivery, min_order, delivery_note, sort_order) VALUES (
    'Kausar — Жеңіс',
    'Жеңіс к-сі 12,\n1-қабат',
    '09:00 — 22:00\nКүн сайын',
    '+7 700 123 4567',
    '+77001234567',
    'Тегін — 3 км\n30–50 мин',
    '1500 ₸',
    'Қалалық аймақ бойынша жеткіземіз. Мекенжайыңызды нақты жазыңыз.',
    0
);

-- ── Админ (логин: admin, пароль: admin123) ─────────────────────
INSERT INTO admins (id, login, password_hash) VALUES (
    1,
    'admin',
    '$2y$12$JpNDCedrGI6vB3HW9JcZBeS6.1s8QZHst7z/fR7ISjmvWlUhnLkyS'
);

-- ── Категориялар ───────────────────────────────────────────────
INSERT INTO categories (id, cat_key, name, emoji, image_path, sort_order) VALUES
(1, 'birinshi', 'Бірінші', '🍲', '', 0),
(2, 'ekinshi',  'Екінші',  '🥩', '', 1),
(3, 'desert',   'Десерт',  '🍰', '', 2),
(4, 'susyn',    'Сусын',   '🧃', '', 3),
(5, 'nan',      'Нан',     '🍞', '', 4),
(6, 'salat',    'Салат',   '🥗', '', 5);

-- ── Тағамдар ───────────────────────────────────────────────────
INSERT INTO dishes (category_id, dish_key, name, desc_text, price, weight, image_path, is_available, sort_order) VALUES
(1, 'b1', 'Бешбармак сорпа', 'Қой еті, ерішпе, пияз', 900, '350 г', '', 1, 0),
(1, 'b2', 'Лагман', 'Ерішпе, қой еті, пияз, бұрыш', 1400, '400 г', '', 1, 1),
(1, 'b3', 'Кеспе', 'Қой еті, қамыр, пияз', 1100, '350 г', '', 1, 2),
(1, 'b4', 'Шорпа', 'Табиғи ет, көкөніс', 800, '300 мл', '', 1, 3),

(2, 'e1', 'Бесбармақ', 'Қой еті, ерішпе, пияз', 2400, '450 г', '', 1, 0),
(2, 'e2', 'Манты', 'Қой еті, пияз', 1600, '6 дана', '', 1, 1),
(2, 'e3', 'Плов', 'Ет, күріш, сәбіз', 1500, '400 г', '', 1, 2),

(3, 'd1', 'Медовик', 'Бал, қаймақ', 650, '150 г', '', 1, 0),
(3, 'd2', 'Чизкейк', 'Сыр, жидек', 700, '120 г', '', 1, 1),

(4, 's1', 'Шай', 'Қара немесе жасыл', 300, '400 мл', '', 1, 0),
(4, 's2', 'Компот', 'Жемісті', 350, '400 мл', '', 1, 1),
(4, 's3', 'Кола', 'Суық', 400, '0.5 л', '', 1, 2),

(5, 'n1', 'Баурсақ', 'Дәмді, жылы', 200, '5 дана', '', 1, 0),
(5, 'n2', 'Лепешка', 'Пеште пісірілген', 150, '1 дана', '', 1, 1),

(6, 'sl1', 'Оливье', 'Картоп, ет, майонез', 800, '200 г', '', 1, 0),
(6, 'sl2', 'Греческий', 'Қияр, сыр, зәйтүн', 900, '250 г', '', 1, 1);

ALTER TABLE categories AUTO_INCREMENT = 7;
ALTER TABLE dishes AUTO_INCREMENT = 17;
ALTER TABLE admins AUTO_INCREMENT = 2;

SET FOREIGN_KEY_CHECKS = 1;
