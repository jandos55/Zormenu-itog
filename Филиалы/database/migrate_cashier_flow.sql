-- Кассир → Повар ағымы: статустар және cashier_token
-- MySQL 8.0+ / MariaDB 10.4+

SET NAMES utf8mb4;

ALTER TABLE orders
    MODIFY COLUMN status ENUM('pending','paid','unpaid','ready') NOT NULL DEFAULT 'pending';

ALTER TABLE branches
    ADD COLUMN cashier_token VARCHAR(64) NOT NULL DEFAULT '' AFTER cook_token;

UPDATE branches
SET cashier_token = LOWER(HEX(RANDOM_BYTES(16)))
WHERE cashier_token = '';
