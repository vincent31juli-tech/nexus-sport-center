
CREATE TABLE lapangan (
    id SERIAL PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    jenis VARCHAR(50) NOT NULL,
    harga_per_jam INT NOT NULL,
    status VARCHAR(20) DEFAULT 'aktif'
);

CREATE TABLE booking (
    id SERIAL PRIMARY KEY,
    lapangan_id INT NOT NULL REFERENCES lapangan(id) ON DELETE CASCADE,
    nama_pemesan VARCHAR(100) NOT NULL,
    no_hp VARCHAR(20),
    tanggal DATE NOT NULL,
    jam_mulai TIME NOT NULL,
    jam_selesai TIME NOT NULL,
    total_harga INT NOT NULL,
    status VARCHAR(20) DEFAULT 'pending'
);

CREATE TABLE admin (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL
);

INSERT INTO lapangan (nama, jenis, harga_per_jam) VALUES
('Lapangan Futsal A', 'Futsal', 100000),
('Lapangan Badminton 1', 'Badminton', 50000);