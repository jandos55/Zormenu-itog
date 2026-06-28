-- Филиалдарға 2GIS сілтемесі өрісі (бір рет)
SET NAMES utf8mb4;

SET @col = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'branches' AND COLUMN_NAME = 'gis2_url'
);
SET @sql = IF(@col = 0,
    'ALTER TABLE branches ADD COLUMN gis2_url VARCHAR(512) NOT NULL DEFAULT \'\' AFTER delivery_note',
    'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
