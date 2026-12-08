<?php
declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';
if ($path === '/api' || str_starts_with($path, '/api/')) {
    require dirname(__DIR__) . '/api.php';
}

$frontend = __DIR__ . '/index.html';
if (is_file($frontend) && !pathinfo($path, PATHINFO_EXTENSION)) {
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-cache');
    readfile($frontend);
    exit;
}
http_response_code(404);
echo 'Page not found.';
