CREATE DATABASE IF NOT EXISTS smartware_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE smartware_db;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ho_ten VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    mat_khau VARCHAR(255) NOT NULL,
    vai_tro ENUM('ADMIN', 'STAFF') DEFAULT 'STAFF',
    trang_thai TINYINT DEFAULT 1
);

CREATE TABLE locations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ma_ke_hang VARCHAR(50) UNIQUE NOT NULL,
    khu_vuc VARCHAR(100) NOT NULL,
    suc_chua INT DEFAULT 100,
    nhiet_do_hien_tai DECIMAL(4,1) DEFAULT 24.0
);

CREATE TABLE products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    location_id INT NOT NULL,
    ma_sku VARCHAR(50) UNIQUE NOT NULL,
    ten_hang VARCHAR(200) NOT NULL,
    so_luong_ton INT DEFAULT 0,
    muc_canh_bao INT DEFAULT 10,
    anh_url VARCHAR(500),
    FOREIGN KEY (location_id) REFERENCES locations(id)
);

CREATE TABLE stock_transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    loai_phieu ENUM('NHAP', 'XUAT') NOT NULL,
    ma_phieu VARCHAR(50) UNIQUE NOT NULL,
    ngay_tao DATETIME DEFAULT CURRENT_TIMESTAMP,
    ghi_chu TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE transaction_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    transaction_id INT NOT NULL,
    product_id INT NOT NULL,
    so_luong INT NOT NULL,
    don_gia DECIMAL(15,0) DEFAULT 0,
    FOREIGN KEY (transaction_id) REFERENCES stock_transactions(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE sensor_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    location_id INT NOT NULL,
    nhiet_do DECIMAL(4,1) NOT NULL,
    do_am DECIMAL(4,1) NOT NULL,
    canh_bao TINYINT DEFAULT 0,
    thoi_gian DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (location_id) REFERENCES locations(id)
);

-- Dữ liệu mẫu ban đầu
INSERT INTO users (ho_ten, email, mat_khau, vai_tro) VALUES
('Hoàng Văn Quý', 'admin@ictu.vn', '123456', 'ADMIN'),
('Triệu Ngọc Quyến', 'thukho@ictu.vn', '123456', 'STAFF');

INSERT INTO locations (ma_ke_hang, khu_vuc, suc_chua, nhiet_do_hien_tai) VALUES
('Kệ A1-02', 'Kho A - Linh kiện', 200, 23.5),
('Kệ B2-05', 'Kho B - Cảm biến', 150, 24.0),
('Kệ C1-01', 'Kho C - Phụ kiện', 300, 25.0);

INSERT INTO products (location_id, ma_sku, ten_hang, so_luong_ton, muc_canh_bao, anh_url) VALUES
(1, 'SKU-LT01', 'Laptop Dell Latitude 5430', 42, 10, 'https://via.placeholder.com/150?text=Laptop'),
(2, 'SKU-DT04', 'Cảm biến nhiệt độ DHT22', 8, 15, 'https://via.placeholder.com/150?text=DHT22'),
(1, 'SKU-LK12', 'Ổ cứng SSD NVMe 512GB', 65, 20, 'https://via.placeholder.com/150?text=SSD'),
(3, 'SKU-PK09', 'Bộ nguồn Adapter 65W', 6, 10, 'https://via.placeholder.com/150?text=Adapter');

INSERT INTO sensor_logs (location_id, nhiet_do, do_am, canh_bao) VALUES
(1, 23.5, 58.0, 0);