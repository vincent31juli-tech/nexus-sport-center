<?php
require __DIR__ . '/helpers.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
$in = body();

// Semua orang boleh melihat daftar lapangan
if ($method === 'GET') {
    $r = pg_query($conn, 'SELECT id, nama, jenis, harga_per_jam, status FROM lapangan ORDER BY id');
    out(pg_fetch_all($r) ?: []);
}

// Selain GET khusus admin
admin_only();

if ($method === 'DELETE') {
    if (!$id) out(['error' => 'ID tidak valid'], 400);
    pg_query_params($conn, 'DELETE FROM lapangan WHERE id = $1', [$id]);
    out(['ok' => true]);
}

if ($method === 'POST' || $method === 'PUT') {
    $nama   = trim($in['nama'] ?? '');
    $jenis  = trim($in['jenis'] ?? '');
    $harga  = (int) ($in['harga_per_jam'] ?? 0);
    $status = $in['status'] ?? 'aktif';

    if ($nama === '' || $jenis === '') out(['error' => 'Nama dan jenis wajib diisi'], 422);
    if ($harga <= 0) out(['error' => 'Harga harus lebih dari 0'], 422);
    if (!in_array($status, ['aktif', 'perbaikan'], true)) out(['error' => 'Status tidak valid'], 422);

    if ($method === 'POST') {
        $sql = 'INSERT INTO lapangan (nama, jenis, harga_per_jam, status) VALUES ($1, $2, $3, $4)';
        pg_query_params($conn, $sql, [$nama, $jenis, $harga, $status]);
        out(['ok' => true], 201);
    }

    if (!$id) out(['error' => 'ID tidak valid'], 400);
    $sql = 'UPDATE lapangan SET nama=$1, jenis=$2, harga_per_jam=$3, status=$4 WHERE id=$5';
    pg_query_params($conn, $sql, [$nama, $jenis, $harga, $status, $id]);
    out(['ok' => true]);
}

out(['error' => 'Method tidak didukung'], 405);