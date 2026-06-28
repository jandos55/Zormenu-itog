-- Админ логин / пароль (phpMyAdmin → SQL)
--
-- Пароль bcrypt hash болуы керек (PHP password_hash сияқты).
-- Hash алу: https://bcrypt-generator.com/  (Rounds: 12)
-- немесе https://www.browserling.com/tools/bcrypt
--
-- МЫСАЛ: логин = admin, пароль = admin123 (дайын hash төменде)

SET NAMES utf8mb4;

-- ── 1) Жаңа админ қосу (егер жоқ болса) ───────────────────────
INSERT INTO admins (login, password_hash) VALUES (
    'admin',
    '$2y$12$JpNDCedrGI6vB3HW9JcZBeS6.1s8QZHst7z/fR7ISjmvWlUhnLkyS'
)
ON DUPLICATE KEY UPDATE
    password_hash = VALUES(password_hash);

-- ── 2) Бар админнің паролін өзгерту ────────────────────────────
-- Логин: admin
-- Жаңа пароль: admin123  (өз пароліңіздің hash-ін қойыңыз)
--
-- UPDATE admins
-- SET password_hash = '$2y$12$JpNDCedrGI6vB3HW9JcZBeS6.1s8QZHst7z/fR7ISjmvWlUhnLkyS'
-- WHERE login = 'admin';

-- ── 3) Басқа логин қою ───────────────────────────────────────
-- UPDATE admins SET login = 'teremok' WHERE id = 1;
