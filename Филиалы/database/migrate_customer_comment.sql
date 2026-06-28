-- Клиент комментарийі (доставка формасы)
SET NAMES utf8mb4;

SET @col = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'customer_comment'
);
SET @sql = IF(@col = 0,
    'ALTER TABLE orders ADD COLUMN customer_comment VARCHAR(500) NOT NULL DEFAULT \'\'',
    'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
