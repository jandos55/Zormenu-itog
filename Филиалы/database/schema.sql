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
    cook_token      VARCHAR(64)      NOT NULL DEFAULT '',
    cashier_token   VARCHAR(64)      NOT NULL DEFAULT '',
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
    status          ENUM('pending','paid','unpaid','ready') NOT NULL DEFAULT 'pending',
    apartment       VARCHAR(50)      NOT NULL DEFAULT '',
    floor           VARCHAR(20)      NOT NULL DEFAULT '',
    entrance        VARCHAR(20)      NOT NULL DEFAULT '',
    intercom        VARCHAR(50)      NOT NULL DEFAULT '',
    customer_comment VARCHAR(500)     NOT NULL DEFAULT '',
    address_lat     DECIMAL(10, 7)   NULL,
    address_lon     DECIMAL(10, 7)   NULL,
    created_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_orders_created (created_at),
    INDEX idx_orders_source (order_source),
    INDEX idx_orders_delivery (delivery_type),
    INDEX idx_orders_branch (branch_id),
    INDEX idx_orders_kitchen (status, branch_id, created_at)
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
