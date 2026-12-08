<?php
declare(strict_types=1);

function startSession(): void
{
    session_name('checkpoint_session');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_set_cookie_params([
        'path' => '/',
        'secure' => getenv('APP_ENV') === 'production' || ($_SERVER['HTTPS'] ?? '') === 'on',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function currentUser(): ?array
{
    if (!isset($_SESSION['user'], $_SESSION['authenticated_at']) || time() - $_SESSION['authenticated_at'] > 86400) {
        return null;
    }
    return $_SESSION['user'];
}

function requireUser(): array
{
    $user = currentUser();
    if (!$user) {
        fail(401, 'Sign in to continue.');
    }
    return $user;
}

function authenticate(PDO $db, array $body, bool $register): array
{
    $email = is_string($body['email'] ?? null) ? strtolower(trim($body['email'])) : '';
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';
    if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail(422, 'Enter a valid email address.');
    }
    if ($password === '' || strlen($password) > 72 || str_contains($password, "\0")) {
        fail(422, 'Enter a password between 1 and 72 bytes.');
    }
    $window = intdiv(time(), 900) * 900;
    $bucket = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . $email);
    $attempt = query($db, 'INSERT INTO auth_attempts (bucket, window_start, attempts) VALUES (?, ?, 1)
        ON CONFLICT (bucket) DO UPDATE SET attempts = CASE WHEN auth_attempts.window_start = excluded.window_start
        THEN auth_attempts.attempts + 1 ELSE 1 END, window_start = excluded.window_start RETURNING attempts',
        [$bucket, $window])->fetchColumn();
    if ((int) $attempt > 15) {
        fail(429, 'Too many attempts. Try again in a few minutes.');
    }
    if ($register) {
        $name = is_string($body['name'] ?? null) ? trim($body['name']) : '';
        if ($name === '' || strlen($name) > 80 || strlen($password) < 8) {
            fail(422, 'Enter a name and a password of at least 8 characters.');
        }
        $user = ['id' => id(), 'email' => $email, 'name' => $name];
        $insert = query($db, 'INSERT INTO accounts (id, email, name, password_hash) VALUES (?, ?, ?, ?)
            ON CONFLICT (email) DO NOTHING', [$user['id'], $email, $name, password_hash($password, PASSWORD_DEFAULT)]);
        if ($insert->rowCount() !== 1) {
            fail(409, 'An account already uses this email. You can sign in instead.');
        }
    } else {
        $user = query($db, 'SELECT id, email, name, password_hash FROM accounts WHERE email = ?', [$email])->fetch();
        $hash = $user['password_hash'] ?? '$2y$12$4FhX0CGBqgG8InNp1c9IJ.6V2cF5Gs/GW0Ib29z/H6bdhXxwhe8hK';
        if (!password_verify($password, $hash) || !$user) {
            fail(401, 'The email or password is incorrect.');
        }
        unset($user['password_hash']);
    }
    query($db, 'DELETE FROM auth_attempts WHERE bucket = ? OR window_start < ?', [$bucket, $window - 900]);
    session_regenerate_id(true);
    $_SESSION['user'] = $user;
    $_SESSION['authenticated_at'] = time();
    return $user;
}

function logout(): void
{
    $_SESSION = [];
    $cookie = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600, 'path' => $cookie['path'], 'secure' => $cookie['secure'],
        'httponly' => true, 'samesite' => 'Lax',
    ]);
    session_destroy();
}
