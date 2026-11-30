require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const { Storage } = require('@google-cloud/storage');

const app = express();
app.use(cors());
app.use(express.json());

// Kết nối Cloud SQL (MySQL)
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10
});

// Cấu hình Upload ảnh lên Google Cloud Storage
const upload = multer({ storage: multer.memoryStorage() });
const storage = new Storage();
const bucket = storage.bucket(process.env.GCS_BUCKET);

// 1. API Đăng nhập
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, mat_khau } = req.body;
    const [rows] = await pool.query(
      'SELECT id, ho_ten, email, vai_tro FROM users WHERE email = ? AND mat_khau = ?',
      [email, mat_khau]
    );
    if (rows.length === 0) return res.status(401).json({ message: 'Sai email hoặc mật khẩu' });
    const token = jwt.sign(rows[0], process.env.JWT_SECRET, { expiresIn: '1d' });
    res.json({ user: rows[0], token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. API Thống kê tổng quan Dashboard
app.get('/api/dashboard', async (req, res) => {
  try {
    const [[pStats]] = await pool.query(`
      SELECT COUNT(*) AS tong_sku,
             COALESCE(SUM(so_luong_ton), 0) AS tong_ton,
             SUM(CASE WHEN so_luong_ton <= muc_canh_bao THEN 1 ELSE 0 END) AS sap_het
      FROM products
    `);
    const [[sensor]] = await pool.query(
      'SELECT nhiet_do, do_am, thoi_gian FROM sensor_logs ORDER BY id DESC LIMIT 1'
    );
    res.json({ ...pStats, sensor: sensor || { nhiet_do: 24.0, do_am: 60.0 } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. API Lấy danh sách hàng hóa
app.get('/api/products', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.*, l.ma_ke_hang, l.khu_vuc
      FROM products p JOIN locations l ON p.location_id = l.id
      ORDER BY p.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. API Thêm hàng hóa mới (có upload ảnh lên Cloud Storage)
app.post('/api/products', upload.single('anh'), async (req, res) => {
  try {
    const { location_id, ma_sku, ten_hang, so_luong_ton, muc_canh_bao } = req.body;
    let anh_url = 'https://via.placeholder.com/150?text=No+Image';

    if (req.file) {
      const fileName = `${Date.now()}-${req.file.originalname.replace(/\s+/g, '_')}`;
      const blob = bucket.file(fileName);
      await blob.save(req.file.buffer, { contentType: req.file.mimetype });
      anh_url = `https://storage.googleapis.com/${process.env.GCS_BUCKET}/${fileName}`;
    }

    await pool.query(
      'INSERT INTO products (location_id, ma_sku, ten_hang, so_luong_ton, muc_canh_bao, anh_url) VALUES (?, ?, ?, ?, ?, ?)',
      [location_id || 1, ma_sku, ten_hang, so_luong_ton || 0, muc_canh_bao || 10, anh_url]
    );
    res.json({ message: 'Thêm hàng hóa thành công', anh_url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. API Nhập / Xuất kho (Cộng trừ tồn kho tự động)
app.post('/api/transactions', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { user_id, loai_phieu, ma_sku, so_luong, ghi_chu } = req.body;
    const qty = parseInt(so_luong, 10);
    await conn.beginTransaction();

    const [[prod]] = await conn.query('SELECT * FROM products WHERE ma_sku = ? FOR UPDATE', [ma_sku]);
    if (!prod) throw new Error('Không tìm thấy mã SKU này trong kho');
    if (loai_phieu === 'XUAT' && prod.so_luong_ton < qty) {
      throw new Error(`Không đủ tồn kho! Hiện chỉ còn ${prod.so_luong_ton} sản phẩm`);
    }

    const ma_phieu = `${loai_phieu}-${Date.now().toString().slice(-6)}`;
    const [tx] = await conn.query(
      'INSERT INTO stock_transactions (user_id, loai_phieu, ma_phieu, ghi_chu) VALUES (?, ?, ?, ?)',
      [user_id || 1, loai_phieu, ma_phieu, ghi_chu || '']
    );

    await conn.query(
      'INSERT INTO transaction_items (transaction_id, product_id, so_luong) VALUES (?, ?, ?)',
      [tx.insertId, prod.id, qty]
    );

    const newStock = loai_phieu === 'NHAP' ? prod.so_luong_ton + qty : prod.so_luong_ton - qty;
    await conn.query('UPDATE products SET so_luong_ton = ? WHERE id = ?', [newStock, prod.id]);

    await conn.commit();
    res.json({ message: `Lập phiếu ${ma_phieu} thành công`, ton_moi: newStock });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// 6. API Nhận dữ liệu từ cảm biến nhiệt độ / độ ẩm (IoT)
app.post('/api/sensors', async (req, res) => {
  try {
    const { location_id, nhiet_do, do_am } = req.body;
    const canh_bao = (nhiet_do > 35 || do_am > 80) ? 1 : 0;
    await pool.query(
      'INSERT INTO sensor_logs (location_id, nhiet_do, do_am, canh_bao) VALUES (?, ?, ?, ?)',
      [location_id || 1, nhiet_do, do_am, canh_bao]
    );
    res.json({ message: 'Đã ghi nhận dữ liệu cảm biến', canh_bao });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`SmartWare API đang chạy tại cổng ${PORT}`));