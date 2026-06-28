-- Аналитика фильтрлері: тапсырыс көзі және жеткізу түрі
-- phpMyAdmin: базаны таңдап, SQL → Go (бір рет)

SET NAMES utf8mb4;

ALTER TABLE orders
    ADD COLUMN order_source ENUM('whatsapp','website') NOT NULL DEFAULT 'whatsapp' AFTER items_json,
    ADD COLUMN delivery_type ENUM('delivery','pickup') NOT NULL DEFAULT 'delivery' AFTER order_source;

ALTER TABLE orders ADD INDEX idx_orders_source (order_source);
ALTER TABLE orders ADD INDEX idx_orders_delivery (delivery_type);
