<?php
/**
 * REDBOND CMS PDO Database Layer (MySQL / MariaDB & SQLite Portable)
 */

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

function db_driver(): string
{
    $cfg = app_config();
    $d = strtolower((string) ($cfg['db_driver'] ?? 'sqlite'));
    return $d === 'mysql' ? 'mysql' : 'sqlite';
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $cfg = app_config();
    $driver = db_driver();

    try {
        if ($driver === 'mysql') {
            $m = $cfg['mysql'];
            $dsn = sprintf(
                'mysql:host=%s;port=%d;dbname=%s;charset=%s',
                $m['host'] ?? '127.0.0.1',
                (int) ($m['port'] ?? 3306),
                $m['database'] ?? '',
                $m['charset'] ?? 'utf8mb4'
            );
            $pdo = new PDO($dsn, (string) ($m['username'] ?? ''), (string) ($m['password'] ?? ''), [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);
        } else {
            $sqlitePath = (string) ($cfg['sqlite_path'] ?? (REDBOND_ROOT . '/storage/redbond.sqlite'));
            $dir = dirname($sqlitePath);
            if (!is_dir($dir)) {
                mkdir($dir, 0775, true);
            }
            $pdo = new PDO('sqlite:' . $sqlitePath, null, null, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);
            $pdo->exec('PRAGMA foreign_keys = ON;');
            $pdo->exec('PRAGMA busy_timeout = 5000;');
        }
    } catch (Throwable $e) {
        $isDev = ($cfg['app_env'] ?? 'production') === 'development';
        json_error(
            $isDev
                ? ('Database connection failed: ' . $e->getMessage())
                : 'Database connection unavailable. Please verify config.php credentials.',
            500
        );
    }

    return $pdo;
}

function db_now(): string
{
    return gmdate('Y-m-d H:i:s');
}

function db_prepare_and_execute(string $sql, array $params = []): PDOStatement
{
    $stmt = db()->prepare($sql);
    $idx = 1;
    foreach ($params as $val) {
        if ($val === null) {
            $stmt->bindValue($idx, null, PDO::PARAM_NULL);
        } elseif (is_int($val)) {
            $stmt->bindValue($idx, $val, PDO::PARAM_INT);
        } elseif (is_bool($val)) {
            $stmt->bindValue($idx, $val ? 1 : 0, PDO::PARAM_INT);
        } else {
            $stmt->bindValue($idx, (string) $val, PDO::PARAM_STR);
        }
        $idx++;
    }
    $stmt->execute();
    return $stmt;
}

function db_fetch_all(string $sql, array $params = []): array
{
    return db_prepare_and_execute($sql, $params)->fetchAll();
}

function db_fetch_one(string $sql, array $params = []): ?array
{
    $row = db_prepare_and_execute($sql, $params)->fetch();
    return $row === false ? null : $row;
}

function db_execute(string $sql, array $params = []): int
{
    return db_prepare_and_execute($sql, $params)->rowCount();
}

function db_insert_id(): int
{
    return (int) db()->lastInsertId();
}

function db_transaction(callable $fn): mixed
{
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $res = $fn($pdo);
        $pdo->commit();
        return $res;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
