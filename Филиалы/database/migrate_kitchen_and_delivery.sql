-- Повар экраны + жеткізу адресі + Яндекс ГО
-- phpMyAdmin: базаны таңдап, SQL → Go (бір рет)

SET NAMES utf8mb4;

ALTER TABLE branches
    ADD COLUMN cook_token VARCHAR(64) NOT NULL DEFAULT '' AFTER sort_order;

UPDATE branches
SET cook_token = LOWER(HEX(RANDOM_BYTES(16)))
WHERE cook_token = '';

ALTER TABLE orders
    ADD COLUMN status ENUM('pending','ready') NOT NULL DEFAULT 'pending' AFTER delivery_type,
    ADD COLUMN apartment VARCHAR(50) NOT NULL DEFAULT '' AFTER address,
    ADD COLUMN floor VARCHAR(20) NOT NULL DEFAULT '' AFTER apartment,
    ADD COLUMN entrance VARCHAR(20) NOT NULL DEFAULT '' AFTER floor,
    ADD COLUMN intercom VARCHAR(50) NOT NULL DEFAULT '' AFTER entrance,
    ADD COLUMN address_lat DECIMAL(10, 7) NULL AFTER intercom,
    ADD COLUMN address_lon DECIMAL(10, 7) NULL AFTER address_lat;

ALTER TABLE orders ADD INDEX idx_orders_kitchen (status, branch_id, created_at);
