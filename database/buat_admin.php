<?php
// Pemakaian: php database\buat_admin.php USERNAME PASSWORD
require __DIR__ . '/../config/db.php';

if ($argc < 3) exit("Pemakaian: php database\\buat_admin.php USERNAME PASSWORD\n");
[$user, $pass] = [$argv[1], $argv[2]];
if (strlen($pass) < 8) exit("Password minimal 8 karakter\n");

$hash = password_hash($pass, PASSWORD_DEFAULT);
$sql = 'INSERT INTO admin (username, password_hash) VALUES ($1, $2)
        ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash';
pg_query_params($conn, $sql, [$user, $hash]);
echo "Admin '$user' siap dipakai\n";