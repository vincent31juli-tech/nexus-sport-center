<?php
require __DIR__ . '/../config/db.php';
date_default_timezone_set('Asia/Jakarta');
pg_query($conn, "SET TIME ZONE 'Asia/Jakarta'");
header('Content-Type: application/json; charset=utf-8');

session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
session_start();

function out($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data);
    exit;
}
function body() {
    return json_decode(file_get_contents('php://input'), true) ?? [];
}
function is_admin() {
    return !empty($_SESSION['admin_id']);
}
function admin_only() {
    if (!is_admin()) out(['error' => 'Khusus admin. Silakan login dulu.'], 403);
}