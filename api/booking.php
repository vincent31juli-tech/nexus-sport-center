<?php
require __DIR__ . '/helpers.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
$in = body();
$admin = is_admin();
$STATUS = ['pending', 'dikonfirmasi', 'selesai', 'batal'];

// Cek bentrok jadwal (lapangan sama, tanggal sama, jam tumpang tindih)
function bentrok($conn, $lapangan_id, $tanggal, $mulai, $selesai, $kecuali_id = 0) {
    $sql = "SELECT 1 FROM booking
            WHERE lapangan_id = $1 AND tanggal = $2 AND status <> 'batal' AND id <> $3
              AND jam_mulai < $5 AND jam_selesai > $4";
    $r = pg_query_params($conn, $sql, [$lapangan_id, $tanggal, $kecuali_id, $mulai, $selesai]);
    return pg_num_rows($r) > 0;
}

// READ
if ($method === 'GET') {
    // Otomatis: yang sudah dikonfirmasi jadi selesai, yang tidak dikonfirmasi jadi batal
    pg_query($conn, "UPDATE booking SET status = 'selesai'
                     WHERE status = 'dikonfirmasi' AND (tanggal + jam_selesai) < localtimestamp");
    pg_query($conn, "UPDATE booking SET status = 'batal'
                     WHERE status = 'pending' AND (tanggal + jam_selesai) < localtimestamp");

    if ($admin) {
        $sql = "SELECT b.id, b.lapangan_id, l.nama AS nama_lapangan, b.nama_pemesan, b.no_hp, b.tanggal,
                       to_char(b.jam_mulai, 'HH24:MI') AS jam_mulai,
                       to_char(b.jam_selesai, 'HH24:MI') AS jam_selesai,
                       b.total_harga, b.status
                FROM booking b JOIN lapangan l ON l.id = b.lapangan_id
                ORDER BY b.tanggal DESC, b.jam_mulai";
    } else {
        // Pengunjung: tanpa nama, No. HP, dan harga
        $sql = "SELECT id, lapangan_id, tanggal,
                       to_char(jam_mulai, 'HH24:MI') AS jam_mulai,
                       to_char(jam_selesai, 'HH24:MI') AS jam_selesai,
                       status
                FROM booking
                WHERE status <> 'batal' AND tanggal >= CURRENT_DATE
                ORDER BY tanggal, jam_mulai";
    }
    out(pg_fetch_all(pg_query($conn, $sql)) ?: []);
}

// DELETE (admin)
if ($method === 'DELETE') {
    admin_only();
    if (!$id) out(['error' => 'ID tidak valid'], 400);
    pg_query_params($conn, 'DELETE FROM booking WHERE id = $1', [$id]);
    out(['ok' => true]);
}

// PATCH: ubah status saja (admin): konfirmasi, tolak, selesai
if ($method === 'PATCH') {
    admin_only();
    $status = $in['status'] ?? '';
    if (!$id || !in_array($status, $STATUS, true)) out(['error' => 'Data tidak valid'], 422);

    $b = pg_fetch_assoc(pg_query_params(
        $conn, 'SELECT lapangan_id, tanggal, jam_mulai, jam_selesai FROM booking WHERE id = $1', [$id]
    ));
    if (!$b) out(['error' => 'Booking tidak ditemukan'], 404);

    if ($status !== 'batal' && bentrok($conn, $b['lapangan_id'], $b['tanggal'], $b['jam_mulai'], $b['jam_selesai'], $id)) {
        out(['error' => 'Jadwal bentrok dengan booking lain'], 409);
    }
    pg_query_params($conn, 'UPDATE booking SET status = $1 WHERE id = $2', [$status, $id]);
    out(['ok' => true]);
}

// CREATE (semua orang) dan UPDATE (admin)
if ($method === 'POST' || $method === 'PUT') {
    if ($method === 'PUT') admin_only();

    $lapangan_id = (int) ($in['lapangan_id'] ?? 0);
    $nama        = trim($in['nama_pemesan'] ?? '');
    $no_hp       = trim($in['no_hp'] ?? '');
    $tanggal     = $in['tanggal'] ?? '';
    $mulai       = $in['jam_mulai'] ?? '';
    $selesai     = $in['jam_selesai'] ?? '';
    // Pengunjung selalu pending, hanya admin yang boleh menentukan status
    $status      = $admin ? ($in['status'] ?? 'pending') : 'pending';

    if (!$lapangan_id || $nama === ''
        || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)
        || !preg_match('/^\d{2}:\d{2}$/', $mulai)
        || !preg_match('/^\d{2}:\d{2}$/', $selesai)) {
        out(['error' => 'Data belum lengkap'], 422);
    }
    if (strlen($nama) > 100) out(['error' => 'Nama terlalu panjang'], 422);
    if (!preg_match('/^[0-9+\- ]{8,20}$/', $no_hp)) out(['error' => 'Nomor HP tidak valid'], 422);
    if ($selesai <= $mulai) out(['error' => 'Jam selesai harus lebih besar dari jam mulai'], 422);
    if (!in_array($status, $STATUS, true)) out(['error' => 'Status tidak valid'], 422);
    if ($method === 'PUT' && !$id) out(['error' => 'ID tidak valid'], 400);
    if (!$admin && strtotime("$tanggal $mulai") < time()) out(['error' => 'Waktu booking sudah lewat'], 422);

    $lap = pg_fetch_assoc(pg_query_params($conn, 'SELECT harga_per_jam, status FROM lapangan WHERE id = $1', [$lapangan_id]));
    if (!$lap) out(['error' => 'Lapangan tidak ditemukan'], 404);
    if ($method === 'POST' && $lap['status'] !== 'aktif') out(['error' => 'Lapangan sedang dalam perbaikan'], 422);

    if ($status !== 'batal' && bentrok($conn, $lapangan_id, $tanggal, $mulai, $selesai, $id)) {
        out(['error' => 'Jadwal bentrok dengan booking lain di lapangan ini'], 409);
    }

    $durasi = (strtotime($selesai) - strtotime($mulai)) / 3600;
    $total  = (int) round($durasi * $lap['harga_per_jam']);

    if ($method === 'POST') {
        $sql = 'INSERT INTO booking (lapangan_id, nama_pemesan, no_hp, tanggal, jam_mulai, jam_selesai, total_harga, status)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)';
        pg_query_params($conn, $sql, [$lapangan_id, $nama, $no_hp, $tanggal, $mulai, $selesai, $total, $status]);
        out(['ok' => true], 201);
    }

    $sql = 'UPDATE booking SET lapangan_id=$1, nama_pemesan=$2, no_hp=$3, tanggal=$4, jam_mulai=$5,
            jam_selesai=$6, total_harga=$7, status=$8 WHERE id=$9';
    pg_query_params($conn, $sql, [$lapangan_id, $nama, $no_hp, $tanggal, $mulai, $selesai, $total, $status, $id]);
    out(['ok' => true]);
}

out(['error' => 'Method tidak didukung'], 405);