<?php
// Salin file ini menjadi db.php, lalu isi password PostgreSQL kamu
$conn = pg_connect("host=localhost dbname=reservasi_lapangan user=postgres password=ISI_PASSWORD_KAMU");

if (!$conn) {
    die("Koneksi database gagal");
}