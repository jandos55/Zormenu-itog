<?php
declare(strict_types=1);

namespace App\Services;

use App\Support\Jwt;
use App\Support\Settings;
use PDO;

final class AuthService
{
    public function __construct(private readonly PDO $db) {}

    public function login(string $login, string $password): array
    {
        $login = trim(strtolower($login));

        if ($login === '' || $password === '') {
            throw new \InvalidArgumentException('Логин және пароль керек');
        }
        if (strlen($login) > 100 || strlen($password) > 200) {
            throw new \InvalidArgumentException('Деректер тым ұзын');
        }

        $stmt = $this->db->prepare(
            'SELECT id, login, password_hash FROM admins WHERE login = ? LIMIT 1'
        );
        $stmt->execute([$login]);
        $admin = $stmt->fetch();

        if (!$admin || !password_verify($password, $admin['password_hash'])) {
            throw new \RuntimeException('Логин немесе пароль қате');
        }

        return [
            'success'   => true,
            'token'     => Jwt::encode([
                'adminId' => (int) $admin['id'],
                'login'   => $admin['login'],
            ]),
            'cafeName'  => $this->getCafeName(),
            'login'     => $admin['login'],
            'expiresIn' => (int) Settings::get('jwt.expire', 28800),
        ];
    }

    public function me(array $admin): array
    {
        return [
            'adminId'  => $admin['adminId'],
            'login'    => $admin['login'],
            'cafeName' => $this->getCafeName(),
        ];
    }

    private function getCafeName(): string
    {
        try {
            $row = $this->db->query('SELECT cafe_name FROM site WHERE id = 1')->fetch();

            return is_array($row) ? (string) ($row['cafe_name'] ?? '') : '';
        } catch (\Throwable) {
            return '';
        }
    }

    public function changePassword(int $adminId, string $oldPass, string $newPass): array
    {
        if ($oldPass === '' || $newPass === '') {
            throw new \InvalidArgumentException('Ескі және жаңа пароль керек');
        }
        if (strlen($newPass) < 6) {
            throw new \InvalidArgumentException('Пароль кемінде 6 символ болуы керек');
        }

        $stmt = $this->db->prepare('SELECT password_hash FROM admins WHERE id = ?');
        $stmt->execute([$adminId]);
        $row = $stmt->fetch();

        if (!$row || !password_verify($oldPass, $row['password_hash'])) {
            throw new \RuntimeException('Ескі пароль дұрыс емес');
        }

        $newHash = password_hash($newPass, PASSWORD_BCRYPT, ['cost' => 12]);
        $this->db->prepare('UPDATE admins SET password_hash = ? WHERE id = ?')
            ->execute([$newHash, $adminId]);

        return ['success' => true, 'message' => 'Пароль өзгертілді'];
    }
}
