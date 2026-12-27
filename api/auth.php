<?php
require __DIR__ . '/helpers.php';

$method = $_SERVER['REQUEST_METHOD'];

// Cek status login
if ($method === 'GET') {
    out(['admin' => is_admin(), 'username' => $_SESSION['admin_username'] ?? null]);
}

// Login
if ($method === 'POST') {
    $in = body();
    $username = trim($in['username'] ?? '');
    $password = $in['password'] ?? '';

    $r = pg_query_params($conn, 'SELECT id, password_hash FROM admin WHERE username = $1', [$username]);
    $row = pg_fetch_assoc($r);
    if (!$row || !password_verify($password, $row['password_hash'])) {
        out(['error' => 'Username atau password salah'], 401);
    }
    session_regenerate_id(true);
    $_SESSION['admin_id'] = (int) $row['id'];
    $_SESSION['admin_username'] = $username;
    out(['ok' => true, 'username' => $username]);
}

// Logout
if ($method === 'DELETE') {
    $_SESSION = [];
    session_destroy();
    out(['ok' => true]);
}

out(['error' => 'Method tidak didukung'], 405);