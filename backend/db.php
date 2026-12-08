<?php
declare(strict_types=1);

function db(): PDO
{
    $url = getenv('DATABASE_URL');
    if ($url) {
        $parts = parse_url($url);
        if (!$parts || !in_array($parts['scheme'] ?? '', ['postgres', 'postgresql'], true)
            || !isset($parts['host'], $parts['user'], $parts['path'])) {
            throw new RuntimeException('Invalid DATABASE_URL.');
        }
        parse_str($parts['query'] ?? '', $options);
        $ssl = $options['sslmode'] ?? 'require';
        if (!in_array($ssl, ['disable', 'prefer', 'require', 'verify-ca', 'verify-full'], true)) {
            throw new RuntimeException('Invalid database SSL mode.');
        }
        $dsn = sprintf('pgsql:host=%s;port=%d;dbname=%s;sslmode=%s;connect_timeout=8',
            $parts['host'], $parts['port'] ?? 5432, substr($parts['path'], 1), $ssl
        );
        $db = new PDO($dsn, rawurldecode($parts['user']), rawurldecode($parts['pass'] ?? ''));
        $db->exec('SET search_path TO checkpoint');
    } else {
        if (getenv('APP_ENV') === 'production') {
            throw new RuntimeException('DATABASE_URL is required in production.');
        }
        $path = getenv('SQLITE_PATH') ?: __DIR__ . '/var/store.sqlite';
        if ($path !== ':memory:' && !is_dir(dirname($path))) {
            mkdir(dirname($path), 0700, true);
        }
        $db = new PDO('sqlite:' . $path);
        $db->exec('PRAGMA foreign_keys = ON');
        $db->exec('PRAGMA busy_timeout = 5000');
    }
    $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    return $db;
}

function query(PDO $db, string $sql, array $parameters = []): PDOStatement
{
    $statement = $db->prepare($sql);
    foreach (array_values($parameters) as $index => $parameter) {
        $type = match (true) {
            is_int($parameter) => PDO::PARAM_INT,
            $parameter === null => PDO::PARAM_NULL,
            default => PDO::PARAM_STR,
        };
        $statement->bindValue($index + 1, $parameter, $type);
    }
    $statement->execute();
    return $statement;
}

function id(): string
{
    return bin2hex(random_bytes(16));
}
