<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/catalog.php';
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/checkout.php';

final class ApiError extends RuntimeException {}

function fail(int $status, string $message): never
{
    throw new ApiError($message, $status);
}

function response(array $body, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function readBody(): array
{
    $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if ($type !== 'application/json') {
        fail(415, 'Use an application/json request.');
    }
    // Cross-site browser mutations require a preflight. This API has no cross-origin grants.
    if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
        fail(403, 'Use the marketplace to make this request.');
    }
    $content = file_get_contents('php://input', false, null, 0, 16385);
    if (strlen($content) > 16384) {
        fail(413, 'The request is too large.');
    }
    try {
        $body = json_decode($content, true, 12, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        fail(400, 'The request contains invalid JSON.');
    }
    if (!is_array($body) || !str_starts_with(ltrim($content), '{')) {
        fail(400, 'Send a JSON object.');
    }
    return $body;
}

try {
    $method = $_SERVER['REQUEST_METHOD'];
    $db = db();
    $route = trim(substr($path, 4), '/');
    if ($method === 'GET') {
        $data = match ($route) {
            'health' => ['ok' => (int) $db->query('SELECT COUNT(*) FROM banners')->fetchColumn() > 0],
            'home/banner' => bannerContent($db),
            'home/benefits' => marketplaceBenefits(),
            'home/best-sellers' => bestSellerContent($db),
            'home/deals' => dealContent($db),
            'products' => catalog($db, $_GET),
            'filters' => [
                'platforms' => query($db, 'SELECT DISTINCT platform FROM products ORDER BY platform')->fetchAll(PDO::FETCH_COLUMN),
                'regions' => query($db, 'SELECT DISTINCT region FROM products ORDER BY region')->fetchAll(PDO::FETCH_COLUMN),
            ],
            default => null,
        };
        if ($data !== null) {
            response(['data' => $data], $route === 'health' && !$data['ok'] ? 503 : 200);
        }
        if (preg_match('~^products/([a-z0-9-]{1,100})$~D', $route, $matches)) {
            response(['data' => productDetail($db, $matches[1])]);
        }
        if ($route === 'auth/me' || $route === 'orders' || preg_match('~^orders/([a-f0-9]{32})$~D', $route, $matches)) {
            startSession();
            if ($route === 'auth/me') {
                response(['data' => ['user' => currentUser()]]);
            }
            $user = requireUser();
            session_write_close();
            response(['data' => orders($db, $user['id'], $route === 'orders' ? null : $matches[1])]);
        }
    }
    if ($method === 'POST' && in_array($route, ['cart/quote', 'auth/register', 'auth/login', 'auth/logout', 'checkout'], true)) {
        $body = readBody();
        if ($route === 'cart/quote') {
            response(['data' => quoteCart($db, cartSelection($body))]);
        }
        startSession();
        if ($route === 'auth/register' || $route === 'auth/login') {
            $register = $route === 'auth/register';
            response(['data' => ['user' => authenticate($db, $body, $register)]], $register ? 201 : 200);
        }
        if ($route === 'auth/logout') {
            logout();
            response(['data' => ['user' => null]]);
        }
        $user = requireUser();
        session_write_close();
        $result = checkout($db, $user, $body);
        response(['data' => $result], $result['replayed'] ? 200 : 201);
    }
    fail(404, 'This API route does not exist.');
} catch (ApiError $error) {
    response(['error' => ['message' => $error->getMessage()]], $error->getCode());
} catch (Throwable $error) {
    error_log(sprintf('API failure %s (%s)', get_class($error), $error->getCode()));
    response(['error' => ['message' => 'The store is temporarily unavailable. Try again shortly.']], 500);
}
