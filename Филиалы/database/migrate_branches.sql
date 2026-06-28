-- Филиалдар: branches кестесі + orders.branch_id
-- Бар жобаға бір рет іске қосыңыз

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS branches (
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

-- orders кестесіне филиал өрістері
SET @col_branch_id = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'branch_id'
);
SET @sql_branch_id = IF(@col_branch_id = 0,
    'ALTER TABLE orders ADD COLUMN branch_id INT UNSIGNED NULL AFTER address',
    'SELECT 1');
PREPARE stmt FROM @sql_branch_id;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_branch_name = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'branch_name'
);
SET @sql_branch_name = IF(@col_branch_name = 0,
    'ALTER TABLE orders ADD COLUMN branch_name VARCHAR(255) NOT NULL DEFAULT \'\' AFTER branch_id',
    'SELECT 1');
PREPARE stmt FROM @sql_branch_name;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- site деректерінен бірінші филиал (егер бос болса)
INSERT INTO branches (name, address, hours, phone, whatsapp, delivery, min_order, delivery_note, sort_order)
SELECT
    COALESCE(NULLIF(cafe_name, ''), 'Негізгі филиал'),
    address, hours, phone, whatsapp, delivery, min_order, delivery_note, 0
FROM site WHERE id = 1
  AND NOT EXISTS (SELECT 1 FROM branches LIMIT 1);
