<?php
declare(strict_types=1);

final class DatabaseConfigurationError extends RuntimeException {}

function db(): PDO
{
    $url = getenv('DATABASE_URL');
    $production = getenv('APP_ENV') === 'production';
    if ($url !== false && $url !== '') {
        $parts = parse_url($url);
        if (!$parts || preg_match('/[\x00-\x20\x7f]/', $url)
            || !in_array($parts['scheme'] ?? '', ['postgres', 'postgresql'], true)
            || !isset($parts['host'], $parts['user'], $parts['path']) || isset($parts['fragment'])) {
            throw new DatabaseConfigurationError('DATABASE_URL must be a PostgreSQL connection URI.');
        }
        $host = trim($parts['host'], '[]');
        $name = rawurldecode(substr($parts['path'], 1));
        $port = $parts['port'] ?? 5432;
        if (!preg_match('/\A[a-z0-9.:-]+\z/i', $host) || !preg_match('/\A[a-z0-9._-]+\z/i', $name)
            || $port < 1 || $port > 65535) {
            throw new DatabaseConfigurationError('DATABASE_URL contains an invalid PostgreSQL host, port or database name.');
        }
        parse_str($parts['query'] ?? '', $options);
        $ssl = $options['sslmode'] ?? 'require';
        $secureModes = ['require', 'verify-ca', 'verify-full'];
        if ($production && !in_array($ssl, $secureModes, true)) {
            throw new DatabaseConfigurationError('Production PostgreSQL requires sslmode=require, verify-ca or verify-full.');
        }
        if (!in_array($ssl, [...$secureModes, 'disable', 'allow', 'prefer'], true)) {
            throw new DatabaseConfigurationError('DATABASE_URL contains an invalid PostgreSQL SSL mode.');
        }
        $dsn = sprintf('pgsql:host=%s;port=%d;dbname=%s;sslmode=%s;gssencmode=disable;connect_timeout=8',
            $host, $port, $name, $ssl
        );
        if (isset($options['sslrootcert'])) {
            $cert = $options['sslrootcert'];
            if ($production && $cert === '/etc/secrets/supabase-root.crt' && is_file('/run/checkpoint/supabase-root.crt')) {
                $cert = '/run/checkpoint/supabase-root.crt';
            }
            if (!is_string($cert) || preg_match('/[;\x00-\x1f\x7f]/', $cert) || !is_readable($cert) || !is_file($cert)) {
                throw new DatabaseConfigurationError('The PostgreSQL CA certificate file could not be read.');
            }
            $dsn .= ";sslrootcert='" . addcslashes($cert, "'\\") . "'";
        }
        $db = new PDO($dsn, rawurldecode($parts['user']), rawurldecode($parts['pass'] ?? ''));
        $db->exec('SET search_path TO checkpoint');
    } else {
        if ($production) {
            throw new DatabaseConfigurationError('DATABASE_URL is required in production.');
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
