-- Тапсырыс есебі + админ логин/пароль (бір рет іске қосыңыз)
-- phpMyAdmin: сол жақтан базаны таңдаңыз, содан кейін SQL → Go
--
-- Төмендегі атауды өз сервер базаңызбен ауыстырыңыз
-- (config/config.local.php → db.name немесе Plesk → Databases)

USE `zormenu_db`;

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS orders (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_name   VARCHAR(255)     NOT NULL,
    customer_phone  VARCHAR(50)      NOT NULL,
    address         TEXT             NOT NULL,
    total_amount    INT UNSIGNED     NOT NULL DEFAULT 0,
    items_json      JSON             NOT NULL,
    created_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_orders_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

UPDATE admins
SET login = 'admin_tokburger',
    password_hash = '$2a$12$.RlwhsBLdV8xAjOEvYFGMexh195iTui8c1YIK89q4Ozqe0bI0BlgG'
WHERE id = 1;
