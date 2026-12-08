const express = require('express');
const sql = require('mssql');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const app = express();

// Cho phép Frontend gọi API mà không bị chặn lỗi CORS
app.use(cors());
app.use(express.json()); // Hỗ trợ đọc dữ liệu JSON gửi lên

// Phục vụ file tĩnh (HTML, CSS, JS, Ảnh)
app.use(express.static(path.join(__dirname)));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/AnhSanPham', express.static(path.join(__dirname, 'AnhSanPham')));

// Đảm bảo thư mục uploads tồn tại
if (!fs.existsSync(path.join(__dirname, 'uploads'))) {
    fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });
}

// Cấu hình Multer để upload ảnh sản phẩm
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, path.join(__dirname, 'uploads'));
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '_'));
    }
});
const upload = multer({ storage: storage });

// ==========================================
// THÔNG TIN CẤU HÌNH KẾT NỐI SQL SERVER
// ==========================================
const config = {
    user: 'sa',
    password: '123',
    server: 'localhost',
    database: 'WAREHOUSE',
    options: {
        encrypt: false,
        trustServerCertificate: true,
        instanceName: 'SQLEXPRESS'
    }
};

async function ensureSchema(pool) {
    await pool.request().query(`
        IF OBJECT_ID('SUPPLIER', 'U') IS NOT NULL AND NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('SUPPLIER') AND name = 'LeadTimeDays')
            ALTER TABLE SUPPLIER ADD LeadTimeDays INT DEFAULT 3;

        IF OBJECT_ID('OUTBOUND_ORDER', 'U') IS NOT NULL AND NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('OUTBOUND_ORDER') AND name = 'OrderType')
            ALTER TABLE OUTBOUND_ORDER ADD OrderType NVARCHAR(50) DEFAULT N'Chuyển kho';

        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'INVENTORY_AUDIT')
        BEGIN
            CREATE TABLE INVENTORY_AUDIT (
                AuditID VARCHAR(50) PRIMARY KEY,
                UserID VARCHAR(50),
                BranchName NVARCHAR(255) DEFAULT N'Kho Tổng (412 NTL)',
                AuditDate DATETIME DEFAULT GETDATE(),
                Status NVARCHAR(50) DEFAULT N'Đã cân bằng',
                Note NVARCHAR(500)
            );
        END

        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'INVENTORY_AUDIT_DETAIL')
        BEGIN
            CREATE TABLE INVENTORY_AUDIT_DETAIL (
                AuditID VARCHAR(50) FOREIGN KEY REFERENCES INVENTORY_AUDIT(AuditID) ON DELETE CASCADE,
                ProductID VARCHAR(50) FOREIGN KEY REFERENCES PRODUCT(ProductID),
                SystemStock INT NOT NULL,
                ActualStock INT NOT NULL,
                DiffQuantity INT NOT NULL,
                Reason NVARCHAR(255),
                Note NVARCHAR(255),
                PRIMARY KEY (AuditID, ProductID)
            );
        END
    `);

    await pool.request().query(`
        CREATE OR ALTER VIEW V_Inventory_Dashboard AS
        SELECT 
            (SELECT COUNT(*) FROM PRODUCT WHERE IsActive = 1) AS Total_Products_Catalog,
            (SELECT ISNULL(SUM(CurrentStock), 0) FROM PRODUCT WHERE IsActive = 1) AS Total_Items_In_Stock,
            (SELECT ISNULL(SUM(CurrentStock * Price), 0) FROM PRODUCT WHERE IsActive = 1) AS Total_Inventory_Value,
            (SELECT COUNT(*) FROM V_Low_Stock_Alerts) AS Total_Alerts,
            ISNULL((SELECT SUM(d.Quantity) FROM INBOUND_DETAIL d JOIN INBOUND_ORDER r ON d.InboundID = r.InboundID WHERE MONTH(r.InboundDate) = MONTH(GETDATE()) AND YEAR(r.InboundDate) = YEAR(GETDATE())), 0) AS Total_Imported_This_Month,
            ISNULL((SELECT SUM(d.Quantity) FROM OUTBOUND_DETAIL d JOIN OUTBOUND_ORDER i ON d.OutboundID = i.OutboundID WHERE MONTH(i.OutboundDate) = MONTH(GETDATE()) AND YEAR(i.OutboundDate) = YEAR(GETDATE())), 0) AS Total_Exported_This_Month;
    `);

    await pool.request().query(`
        CREATE OR ALTER VIEW V_Reorder_Suggestions AS
        SELECT 
            p.ProductID,
            p.Name,
            p.CurrentStock,
            p.MinStockLevel,
            ISNULL(s.LeadTimeDays, 3) AS LeadTimeDays,
            ISNULL(s.SupplierName, N'Chưa gán') AS SupplierName,
            s.SupplierID,
            p.Price,
            CAST(ROUND((2.0 * ISNULL(s.LeadTimeDays, 3)) + p.MinStockLevel, 0) AS INT) AS ReorderPoint,
            CASE 
                WHEN p.CurrentStock = 0 THEN N'Hết hàng (Khẩn cấp)'
                WHEN p.CurrentStock <= p.MinStockLevel THEN N'Dưới tồn tối thiểu'
                WHEN p.CurrentStock <= ROUND((2.0 * ISNULL(s.LeadTimeDays, 3)) + p.MinStockLevel, 0) THEN N'Chạm ngưỡng đặt hàng'
                ELSE N'Tồn kho an toàn'
            END AS StockStatus,
            CASE 
                WHEN p.CurrentStock <= ROUND((2.0 * ISNULL(s.LeadTimeDays, 3)) + p.MinStockLevel, 0)
                THEN (p.MinStockLevel * 3) - p.CurrentStock + 10
                ELSE 0
            END AS SuggestedOrderQty
        FROM PRODUCT p
        LEFT JOIN SUPPLIER s ON p.SupplierID = s.SupplierID
        WHERE p.IsActive = 1;
    `);
}

let poolPromise = null;
async function getPool() {
    if (!poolPromise) {
        poolPromise = sql.connect(config).then(async pool => {
            console.log("✅ Đã kết nối thành công tới SQL Server (SQLEXPRESS) - Database: WAREHOUSE");
            await ensureSchema(pool);
            return pool;
        }).catch(err => {
            console.error("❌ Kết nối SQL Server thất bại:", err.message);
            poolPromise = null;
            throw err;
        });
    }
    return poolPromise;
}

// Khởi tạo kết nối khi khởi động
getPool().catch(() => { });

// ==========================================
// CÁC ĐƯỜNG DẪN API (REST API)
// ==========================================

// 1. API Test kết nối
app.get('/api/test-connection', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query('SELECT @@VERSION AS SQL_Version');
        res.json({
            message: "Kết nối Database thành công!",
            version: result.recordset[0].SQL_Version
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 2. API Lấy danh sách sản phẩm (kèm thông tin nhà cung cấp)
app.get('/api/sanpham', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT p.*, s.SupplierName, c.CategoryName 
            FROM PRODUCT p
            LEFT JOIN SUPPLIER s ON p.SupplierID = s.SupplierID
            LEFT JOIN CATEGORY c ON p.CategoryID = c.CategoryID
            WHERE p.IsActive = 1
            ORDER BY p.ProductID ASC
        `);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).send("Lỗi: " + err.message);
    }
});

// 3. API Quản lý Nhà cung cấp (Full CRUD)
app.get('/api/nhacungcap', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query('SELECT * FROM SUPPLIER ORDER BY SupplierID ASC');
        res.json(result.recordset);
    } catch (err) {
        console.error("Lỗi lấy nhà cung cấp:", err.message);
        res.status(500).send("Lỗi lấy danh sách nhà cung cấp: " + err.message);
    }
});

app.post('/api/nhacungcap', async (req, res) => {
    try {
        const { SupplierID, SupplierName, ContactInfo, Phone, Address, LeadTimeDays } = req.body;
        if (!SupplierID || !SupplierName) {
            return res.status(400).send("Mã và tên nhà cung cấp không được để trống!");
        }
        const pool = await getPool();
        await pool.request()
            .input('SupplierID', sql.VarChar, SupplierID)
            .input('SupplierName', sql.NVarChar, SupplierName)
            .input('ContactInfo', sql.NVarChar, ContactInfo || '')
            .input('Phone', sql.VarChar, Phone || '')
            .input('Address', sql.NVarChar, Address || '')
            .input('LeadTimeDays', sql.Int, parseInt(LeadTimeDays) || 3)
            .query(`
                INSERT INTO SUPPLIER (SupplierID, SupplierName, ContactInfo, Phone, Address, LeadTimeDays)
                VALUES (@SupplierID, @SupplierName, @ContactInfo, @Phone, @Address, @LeadTimeDays)
            `);
        res.status(201).json({ message: "Thêm nhà cung cấp thành công!" });
    } catch (err) {
        res.status(500).send("Lỗi thêm nhà cung cấp: " + err.message);
    }
});

app.put('/api/nhacungcap/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { SupplierName, ContactInfo, Phone, Address, LeadTimeDays } = req.body;
        const pool = await getPool();
        await pool.request()
            .input('SupplierID', sql.VarChar, id)
            .input('SupplierName', sql.NVarChar, SupplierName)
            .input('ContactInfo', sql.NVarChar, ContactInfo || '')
            .input('Phone', sql.VarChar, Phone || '')
            .input('Address', sql.NVarChar, Address || '')
            .input('LeadTimeDays', sql.Int, parseInt(LeadTimeDays) || 3)
            .query(`
                UPDATE SUPPLIER 
                SET SupplierName = @SupplierName, ContactInfo = @ContactInfo, Phone = @Phone, Address = @Address, LeadTimeDays = @LeadTimeDays
                WHERE SupplierID = @SupplierID
            `);
        res.json({ message: "Cập nhật nhà cung cấp thành công!" });
    } catch (err) {
        res.status(500).send("Lỗi cập nhật nhà cung cấp: " + err.message);
    }
});

app.delete('/api/nhacungcap/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await getPool();
        await pool.request()
            .input('SupplierID', sql.VarChar, id)
            .query('DELETE FROM SUPPLIER WHERE SupplierID = @SupplierID');
        res.json({ message: "Đã xóa nhà cung cấp!" });
    } catch (err) {
        res.status(500).send("Không thể xóa (có thể do đang có sản phẩm liên kết): " + err.message);
    }
});

// 4. API Thêm mới sản phẩm (kèm tải ảnh)
app.post('/api/sanpham', upload.single('ImageFile'), async (req, res) => {
    try {
        const {
            ProductID, Name, CategoryID, SupplierID,
            Brand, Barcode, Weight, Unit, Flavor,
            MinStockLevel, CurrentStock, Price
        } = req.body;

        const cleanID = (ProductID || '').trim();
        if (!cleanID || !(Name || '').trim()) {
            return res.status(400).send("Mã SKU và Tên sản phẩm không được để trống!");
        }

        const imagePath = req.file ? '/uploads/' + req.file.filename : (req.body.ImagePath || null);
        const cleanSupplierID = (SupplierID && SupplierID.trim() !== '') ? SupplierID.trim() : null;

        const pool = await getPool();

        // Kiểm tra trùng mã SKU trước khi INSERT
        const existCheck = await pool.request()
            .input('ProductID', sql.VarChar, cleanID)
            .query('SELECT ProductID, Name, IsActive FROM PRODUCT WHERE ProductID = @ProductID');

        if (existCheck.recordset.length > 0) {
            const existing = existCheck.recordset[0];
            if (existing.IsActive) {
                return res.status(409).send(`Mã SKU "${cleanID}" đã tồn tại (${existing.Name}). Vui lòng chọn mã SKU khác (VD: ${cleanID}_NEW) hoặc vào chi tiết sản phẩm để chỉnh sửa!`);
            }
            // Nếu sản phẩm đã từng xóa mềm (IsActive = 0), khôi phục & cập nhật thông tin mới
            await pool.request()
                .input('ProductID', sql.VarChar, cleanID)
                .input('Name', sql.NVarChar, Name.trim())
                .input('CategoryID', sql.VarChar, CategoryID || 'C01')
                .input('SupplierID', sql.VarChar, cleanSupplierID)
                .input('Brand', sql.NVarChar, Brand || '')
                .input('Barcode', sql.VarChar, Barcode || cleanID)
                .input('Weight', sql.NVarChar, Weight || '')
                .input('Unit', sql.NVarChar, Unit || 'Cái')
                .input('Flavor', sql.NVarChar, Flavor || 'Tiêu chuẩn')
                .input('MinStockLevel', sql.Int, parseInt(MinStockLevel) || 10)
                .input('CurrentStock', sql.Int, parseInt(CurrentStock) || 0)
                .input('Price', sql.Decimal(18, 2), parseFloat(Price) || 0)
                .input('ImagePath', sql.NVarChar, imagePath)
                .query(`
                    UPDATE PRODUCT
                    SET Name = @Name, CategoryID = @CategoryID, SupplierID = @SupplierID,
                        Brand = @Brand, Barcode = @Barcode, Weight = @Weight, Unit = @Unit,
                        Flavor = @Flavor, MinStockLevel = @MinStockLevel, CurrentStock = @CurrentStock,
                        Price = @Price, ImagePath = ISNULL(@ImagePath, ImagePath), IsActive = 1
                    WHERE ProductID = @ProductID
                `);
            return res.status(201).json({ message: "Đã khôi phục và cập nhật sản phẩm thành công!" });
        }

        await pool.request()
            .input('ProductID', sql.VarChar, cleanID)
            .input('Name', sql.NVarChar, Name.trim())
            .input('CategoryID', sql.VarChar, CategoryID || 'C01')
            .input('SupplierID', sql.VarChar, cleanSupplierID)
            .input('Brand', sql.NVarChar, Brand || '')
            .input('Barcode', sql.VarChar, Barcode || cleanID)
            .input('Weight', sql.NVarChar, Weight || '')
            .input('Unit', sql.NVarChar, Unit || 'Cái')
            .input('Flavor', sql.NVarChar, Flavor || 'Tiêu chuẩn')
            .input('MinStockLevel', sql.Int, parseInt(MinStockLevel) || 10)
            .input('CurrentStock', sql.Int, parseInt(CurrentStock) || 0)
            .input('Price', sql.Decimal(18, 2), parseFloat(Price) || 0)
            .input('ImagePath', sql.NVarChar, imagePath)
            .query(`
                INSERT INTO PRODUCT (ProductID, Name, CategoryID, SupplierID, Brand, Barcode, Weight, Unit, Flavor, MinStockLevel, CurrentStock, Price, ImagePath, IsActive)
                VALUES (@ProductID, @Name, @CategoryID, @SupplierID, @Brand, @Barcode, @Weight, @Unit, @Flavor, @MinStockLevel, @CurrentStock, @Price, @ImagePath, 1)
            `);

        res.status(201).json({ message: "Thêm sản phẩm thành công!" });
    } catch (err) {
        console.error("Lỗi thêm sản phẩm:", err.message);
        res.status(500).send("Lỗi thêm sản phẩm: " + err.message);
    }
});

// 5. API Cập nhật thông tin sản phẩm
app.put('/api/sanpham/:id', upload.single('ImageFile'), async (req, res) => {
    try {
        const productID = req.params.id;
        const {
            Name, CategoryID, SupplierID,
            Brand, Barcode, Weight, Unit, Flavor,
            MinStockLevel, CurrentStock, Price
        } = req.body;

        const pool = await getPool();

        let query = `
            UPDATE PRODUCT 
            SET Name = @Name, 
                CategoryID = @CategoryID, 
                SupplierID = @SupplierID, 
                Brand = @Brand, 
                Barcode = @Barcode, 
                Weight = @Weight, 
                Unit = @Unit, 
                Flavor = @Flavor, 
                MinStockLevel = @MinStockLevel, 
                CurrentStock = @CurrentStock, 
                Price = @Price
        `;

        if (req.file) {
            query += `, ImagePath = @ImagePath `;
        }
        query += ` WHERE ProductID = @ProductID `;

        const cleanSupplierID = (SupplierID && SupplierID.trim() !== '') ? SupplierID.trim() : null;

        const reqBuilder = pool.request()
            .input('ProductID', sql.VarChar, productID)
            .input('Name', sql.NVarChar, Name)
            .input('CategoryID', sql.VarChar, CategoryID)
            .input('SupplierID', sql.VarChar, cleanSupplierID)
            .input('Brand', sql.NVarChar, Brand || '')
            .input('Barcode', sql.VarChar, Barcode || productID)
            .input('Weight', sql.NVarChar, Weight || '')
            .input('Unit', sql.NVarChar, Unit || 'Cái')
            .input('Flavor', sql.NVarChar, Flavor || 'Tiêu chuẩn')
            .input('MinStockLevel', sql.Int, parseInt(MinStockLevel) || 10)
            .input('CurrentStock', sql.Int, parseInt(CurrentStock) || 0)
            .input('Price', sql.Decimal(18, 2), parseFloat(Price) || 0);

        if (req.file) {
            reqBuilder.input('ImagePath', sql.NVarChar, '/uploads/' + req.file.filename);
        }

        await reqBuilder.query(query);
        res.status(200).json({ message: "Cập nhật sản phẩm thành công!" });
    } catch (err) {
        console.error("Lỗi cập nhật sản phẩm:", err.message);
        res.status(500).send("Lỗi cập nhật sản phẩm: " + err.message);
    }
});

// 6. API Xóa sản phẩm (Xóa mềm)
app.delete('/api/sanpham/:id', async (req, res) => {
    try {
        const productID = req.params.id;
        const pool = await getPool();
        await pool.request()
            .input('ProductID', sql.VarChar, productID)
            .query('UPDATE PRODUCT SET IsActive = 0 WHERE ProductID = @ProductID');
        res.status(200).json({ message: "Đã đưa sản phẩm vào lưu trữ (Xóa mềm)!" });
    } catch (err) {
        res.status(500).send("Lỗi xóa sản phẩm: " + err.message);
    }
});

// 7. API Lấy cảnh báo tồn kho thấp
app.get('/api/canhbaotonkho', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT p.ProductID, p.Name, p.CurrentStock, p.MinStockLevel, p.Brand, p.ImagePath, p.Unit,
                   s.SupplierName, (p.MinStockLevel - p.CurrentStock) AS Shortage
            FROM PRODUCT p
            LEFT JOIN SUPPLIER s ON p.SupplierID = s.SupplierID
            WHERE p.IsActive = 1 AND p.CurrentStock <= p.MinStockLevel
            ORDER BY (p.MinStockLevel - p.CurrentStock) DESC
        `);
        res.json(result.recordset);
    } catch (err) {
        console.error("Lỗi lấy cảnh báo tồn kho:", err.message);
        res.status(500).send("Lỗi cảnh báo tồn kho: " + err.message);
    }
});

// ==========================================
// 8. API NHẬP HÀNG (LẤY DANH SÁCH & LƯU PHIẾU THẬT)
// ==========================================
app.get('/api/nhaphang', async (req, res) => {
    try {
        const pool = await getPool();
        const ordersResult = await pool.request().query(`
            SELECT 
                r.InboundID AS ID,
                r.InboundDate AS Date,
                r.Status,
                r.Note,
                r.SupplierID,
                ISNULL(s.SupplierName, N'Nhà cung cấp khác') AS Supplier,
                ISNULL(SUM(d.Quantity), 0) AS TotalQty,
                ISNULL(SUM(d.Quantity * d.UnitPrice), 0) AS TotalAmount
            FROM INBOUND_ORDER r
            LEFT JOIN SUPPLIER s ON r.SupplierID = s.SupplierID
            LEFT JOIN INBOUND_DETAIL d ON r.InboundID = d.InboundID
            GROUP BY r.InboundID, r.InboundDate, r.Status, r.Note, r.SupplierID, s.SupplierName
            ORDER BY r.InboundDate DESC
        `);

        const detailsResult = await pool.request().query(`
            SELECT 
                d.InboundID,
                d.ProductID,
                p.Name AS ProductName,
                p.ImagePath,
                p.Unit,
                d.Quantity,
                d.UnitPrice,
                (d.Quantity * d.UnitPrice) AS SubTotal
            FROM INBOUND_DETAIL d
            LEFT JOIN PRODUCT p ON d.ProductID = p.ProductID
        `);

        const orders = ordersResult.recordset.map(ord => ({
            ...ord,
            Items: detailsResult.recordset.filter(d => d.InboundID === ord.ID)
        }));

        res.json(orders);
    } catch (err) {
        res.status(500).send("Lỗi lấy danh sách phiếu nhập: " + err.message);
    }
});

app.get('/api/nhaphang/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await getPool();
        const head = await pool.request()
            .input('InboundID', sql.VarChar, id)
            .query(`
                SELECT r.*, ISNULL(s.SupplierName, N'Nhà cung cấp khác') AS SupplierName
                FROM INBOUND_ORDER r
                LEFT JOIN SUPPLIER s ON r.SupplierID = s.SupplierID
                WHERE r.InboundID = @InboundID
            `);

        if (head.recordset.length === 0) return res.status(404).send("Không tìm thấy phiếu nhập!");

        const details = await pool.request()
            .input('InboundID', sql.VarChar, id)
            .query(`
                SELECT d.*, p.Name AS ProductName, (d.Quantity * d.UnitPrice) AS SubTotal
                FROM INBOUND_DETAIL d
                LEFT JOIN PRODUCT p ON d.ProductID = p.ProductID
                WHERE d.InboundID = @InboundID
            `);

        res.json({
            ...head.recordset[0],
            Items: details.recordset
        });
    } catch (err) {
        res.status(500).send("Lỗi xem chi tiết phiếu nhập: " + err.message);
    }
});

app.post('/api/nhaphang', async (req, res) => {
    const { InboundID, SupplierID, UserID, Note, Details } = req.body;
    if (!Details || !Array.isArray(Details) || Details.length === 0) {
        return res.status(400).send("Thiếu thông tin chi tiết hàng hóa nhập kho!");
    }

    const pool = await getPool();
    const transaction = new sql.Transaction(pool);

    try {
        await transaction.begin();
        const inboundID = InboundID || ('PON' + Math.floor(10000 + Math.random() * 90000));
        const actualUserID = UserID || 'U01';

        // 1. Tạo phiếu nhập
        await transaction.request()
            .input('InboundID', sql.VarChar, inboundID)
            .input('SupplierID', sql.VarChar, SupplierID || null)
            .input('UserID', sql.VarChar, actualUserID)
            .input('Status', sql.NVarChar, 'Đã nhập')
            .input('Note', sql.NVarChar, Note || 'Nhập kho thông minh')
            .query(`INSERT INTO INBOUND_ORDER (InboundID, SupplierID, UserID, Status, Note, InboundDate) 
                    VALUES (@InboundID, @SupplierID, @UserID, @Status, @Note, GETDATE())`);

        // 2. Xử lý từng sản phẩm trong phiếu
        for (let item of Details) {
            const checkProd = await transaction.request()
                .input('ProductID', sql.VarChar, item.ProductID)
                .query('SELECT ProductID FROM PRODUCT WHERE ProductID = @ProductID');

            if (checkProd.recordset.length === 0) {
                // Nếu sản phẩm chưa có trong danh mục -> Tự động thêm mới
                await transaction.request()
                    .input('ProductID', sql.VarChar, item.ProductID)
                    .input('Name', sql.NVarChar, item.ProductName || 'Sản phẩm mới nhập')
                    .input('CategoryID', sql.VarChar, item.Category || 'C01')
                    .input('SupplierID', sql.VarChar, SupplierID || null)
                    .input('Brand', sql.NVarChar, item.Brand || 'Khác')
                    .input('Unit', sql.NVarChar, item.Unit || 'Túi')
                    .input('MinStockLevel', sql.Int, 10)
                    .input('CurrentStock', sql.Int, 0) // Trigger sẽ tự cộng khi insert detail
                    .input('Price', sql.Decimal(18, 2), (item.UnitPrice ? item.UnitPrice * 1.3 : 100000))
                    .query(`INSERT INTO PRODUCT (ProductID, Name, CategoryID, SupplierID, Brand, Barcode, Unit, MinStockLevel, CurrentStock, Price, IsActive) 
                            VALUES (@ProductID, @Name, @CategoryID, @SupplierID, @Brand, @ProductID, @Unit, @MinStockLevel, @CurrentStock, @Price, 1)`);
            }

            // Ghi vào chi tiết (Trigger TRG_Import_Inventory tự động cộng tồn kho vào bảng PRODUCT)
            await transaction.request()
                .input('InboundID', sql.VarChar, inboundID)
                .input('ProductID', sql.VarChar, item.ProductID)
                .input('Quantity', sql.Int, parseInt(item.Quantity) || 1)
                .input('UnitPrice', sql.Decimal(18, 2), parseFloat(item.UnitPrice) || 0)
                .query(`INSERT INTO INBOUND_DETAIL (InboundID, ProductID, Quantity, UnitPrice) 
                        VALUES (@InboundID, @ProductID, @Quantity, @UnitPrice)`);
        }

        await transaction.commit();
        res.status(200).json({ message: "Nhập kho thành công!", InboundID: inboundID });
    } catch (err) {
        await transaction.rollback();
        console.error("Lỗi nhập kho:", err.message);
        res.status(500).send("Lỗi hệ thống khi nhập kho: " + err.message);
    }
});

// ==========================================
// 9. API XUẤT HÀNG & CHUYỂN HÀNG (OUTBOUND)
// ==========================================
app.get('/api/chuyenhang', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT 
                o.OutboundID AS ID,
                o.OutboundDate AS Date,
                o.Destination AS [To],
                ISNULL(o.Note, N'Kho Tổng (412 NTL)') AS [From],
                o.Status,
                ISNULL(o.OrderType, N'Chuyển kho') AS OrderType,
                ISNULL(SUM(d.Quantity), 0) AS Qty,
                ISNULL(SUM(d.Quantity * d.UnitPrice), 0) AS TotalAmount
            FROM OUTBOUND_ORDER o
            LEFT JOIN OUTBOUND_DETAIL d ON o.OutboundID = d.OutboundID
            GROUP BY o.OutboundID, o.OutboundDate, o.Destination, o.Note, o.Status, o.OrderType
            ORDER BY o.OutboundDate DESC
        `);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).send("Lỗi lấy danh sách phiếu xuất: " + err.message);
    }
});

app.get('/api/chuyenhang/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await getPool();
        const head = await pool.request()
            .input('OutboundID', sql.VarChar, id)
            .query('SELECT * FROM OUTBOUND_ORDER WHERE OutboundID = @OutboundID');

        if (head.recordset.length === 0) return res.status(404).send("Không tìm thấy phiếu xuất!");

        const details = await pool.request()
            .input('OutboundID', sql.VarChar, id)
            .query(`
                SELECT d.*, p.Name, p.Unit, (d.Quantity * d.UnitPrice) AS SubTotal
                FROM OUTBOUND_DETAIL d
                LEFT JOIN PRODUCT p ON d.ProductID = p.ProductID
                WHERE d.OutboundID = @OutboundID
            `);

        res.json({
            ...head.recordset[0],
            Items: details.recordset
        });
    } catch (err) {
        res.status(500).send("Lỗi xem chi tiết phiếu xuất: " + err.message);
    }
});

app.post('/api/chuyenhang', async (req, res) => {
    const { OutboundID, SourceBranch, DestinationBranch, UserID, Note, OrderType, Details } = req.body;

    if (!Details || !Array.isArray(Details) || Details.length === 0) {
        return res.status(400).send("Thiếu chi tiết sản phẩm cần xuất/chuyển.");
    }

    const pool = await getPool();
    const transaction = new sql.Transaction(pool);

    try {
        await transaction.begin();
        const outboundID = OutboundID || ('STN' + Math.floor(100000 + Math.random() * 900000));
        const actualUserID = UserID || 'U01';
        const destination = DestinationBranch || 'Chi nhánh Quận 1';
        const orderType = OrderType || 'Chuyển kho';
        const note = Note || `Từ: ${SourceBranch || 'Kho Tổng (412 NTL)'}`;

        // 1. Tạo phiếu Xuất/Chuyển hàng
        await transaction.request()
            .input('OutboundID', sql.VarChar, outboundID)
            .input('UserID', sql.VarChar, actualUserID)
            .input('Destination', sql.NVarChar, destination)
            .input('Status', sql.NVarChar, 'Đã chuyển')
            .input('Note', sql.NVarChar, note)
            .input('OrderType', sql.NVarChar, orderType)
            .query(`
                INSERT INTO OUTBOUND_ORDER (OutboundID, UserID, Destination, Status, Note, OrderType, OutboundDate) 
                VALUES (@OutboundID, @UserID, @Destination, @Status, @Note, @OrderType, GETDATE())
            `);

        // 2. Thêm từng chi tiết sản phẩm (Trigger TRG_Export_Inventory sẽ tự động trừ kho)
        for (let item of Details) {
            const stockCheck = await transaction.request()
                .input('ProductID', sql.VarChar, item.ProductID)
                .query('SELECT CurrentStock, Name FROM PRODUCT WHERE ProductID = @ProductID AND IsActive = 1');

            if (stockCheck.recordset.length === 0) {
                throw new Error(`Sản phẩm ${item.ProductID} không tồn tại hoặc đã bị xóa.`);
            }

            const currentStock = stockCheck.recordset[0].CurrentStock;
            if (currentStock < item.Quantity) {
                throw new Error(`Sản phẩm [${stockCheck.recordset[0].Name}] không đủ tồn kho (Còn: ${currentStock}, Cần chuyển: ${item.Quantity}).`);
            }

            await transaction.request()
                .input('OutboundID', sql.VarChar, outboundID)
                .input('ProductID', sql.VarChar, item.ProductID)
                .input('Quantity', sql.Int, parseInt(item.Quantity))
                .input('UnitPrice', sql.Decimal(18, 2), parseFloat(item.Price) || 0)
                .query(`
                    INSERT INTO OUTBOUND_DETAIL (OutboundID, ProductID, Quantity, UnitPrice)
                    VALUES (@OutboundID, @ProductID, @Quantity, @UnitPrice)
                `);
        }

        await transaction.commit();
        res.status(200).json({ message: "Xuất chuyển hàng thành công!", OutboundID: outboundID });
    } catch (err) {
        await transaction.rollback();
        console.error("Lỗi xuất chuyển hàng:", err.message);
        res.status(500).send("Lỗi hệ thống khi chuyển hàng: " + err.message);
    }
});

// ==========================================
// 10. API KIỂM KÊ & CÂN BẰNG TỒN KHO (AUDIT)
// ==========================================
app.get('/api/kiemhang', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT 
                a.AuditID AS ID,
                a.AuditDate AS CreatedDate,
                a.AuditDate AS BalancedDate,
                a.Status,
                a.BranchName,
                ISNULL(u.Username, N'Toàn Chiêm') AS Checker,
                ISNULL(u.Username, N'Toàn Chiêm') AS Balancer,
                ISNULL(u.Username, N'Quản lý kho') AS Creator,
                ISNULL(COUNT(d.ProductID), 0) AS TotalItems
            FROM INVENTORY_AUDIT a
            LEFT JOIN [USER] u ON a.UserID = u.UserID
            LEFT JOIN INVENTORY_AUDIT_DETAIL d ON a.AuditID = d.AuditID
            GROUP BY a.AuditID, a.AuditDate, a.Status, a.BranchName, u.Username
            ORDER BY a.AuditDate DESC
        `);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).send("Lỗi lấy danh sách phiếu kiểm: " + err.message);
    }
});

app.get('/api/kiemhang/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await getPool();
        const head = await pool.request()
            .input('AuditID', sql.VarChar, id)
            .query('SELECT * FROM INVENTORY_AUDIT WHERE AuditID = @AuditID');

        if (head.recordset.length === 0) return res.status(404).send("Không tìm thấy phiếu kiểm!");

        const details = await pool.request()
            .input('AuditID', sql.VarChar, id)
            .query(`
                SELECT d.*, p.Name, p.Unit
                FROM INVENTORY_AUDIT_DETAIL d
                LEFT JOIN PRODUCT p ON d.ProductID = p.ProductID
                WHERE d.AuditID = @AuditID
            `);

        res.json({
            ...head.recordset[0],
            Items: details.recordset
        });
    } catch (err) {
        res.status(500).send("Lỗi xem chi tiết phiếu kiểm: " + err.message);
    }
});

app.post('/api/kiemhang/canbang', async (req, res) => {
    try {
        const { CheckID, Branch, Employee, Note, Details } = req.body;
        if (!Details || !Array.isArray(Details) || Details.length === 0) {
            return res.status(400).send("Thiếu thông tin chi tiết kiểm hàng.");
        }

        const pool = await getPool();
        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const auditID = CheckID || ('IAN' + Math.floor(10000 + Math.random() * 90000));

            // Lưu bảng chính
            await transaction.request()
                .input('AuditID', sql.VarChar, auditID)
                .input('UserID', sql.VarChar, 'U01')
                .input('BranchName', sql.NVarChar, Branch || 'Kho Tổng (412 NTL)')
                .input('Status', sql.NVarChar, 'Đã cân bằng')
                .input('Note', sql.NVarChar, Note || 'Kiểm kê định kỳ')
                .query(`
                    INSERT INTO INVENTORY_AUDIT (AuditID, UserID, BranchName, Status, Note, AuditDate)
                    VALUES (@AuditID, @UserID, @BranchName, @Status, @Note, GETDATE())
                `);

            // Lưu chi tiết & cập nhật tồn kho về số thực tế
            for (let item of Details) {
                const actual = parseInt(item.ActualStock !== undefined && item.ActualStock !== null ? item.ActualStock : item.SystemStock);
                const system = parseInt(item.SystemStock) || 0;
                const diff = actual - system;

                await transaction.request()
                    .input('AuditID', sql.VarChar, auditID)
                    .input('ProductID', sql.VarChar, item.ProductID)
                    .input('SystemStock', sql.Int, system)
                    .input('ActualStock', sql.Int, actual)
                    .input('DiffQuantity', sql.Int, diff)
                    .input('Reason', sql.NVarChar, item.Reason || 'Khác')
                    .input('Note', sql.NVarChar, item.Note || '')
                    .query(`
                        INSERT INTO INVENTORY_AUDIT_DETAIL (AuditID, ProductID, SystemStock, ActualStock, DiffQuantity, Reason, Note)
                        VALUES (@AuditID, @ProductID, @SystemStock, @ActualStock, @DiffQuantity, @Reason, @Note)
                    `);

                // Cập nhật số tồn thực tế vào bảng PRODUCT
                await transaction.request()
                    .input('ProductID', sql.VarChar, item.ProductID)
                    .input('ActualStock', sql.Int, actual)
                    .query(`
                        UPDATE PRODUCT 
                        SET CurrentStock = @ActualStock 
                        WHERE ProductID = @ProductID
                    `);
            }

            await transaction.commit();
            res.status(200).json({ message: "Cân bằng tồn kho thành công!", AuditID: auditID });
        } catch (innerErr) {
            await transaction.rollback();
            throw innerErr;
        }
    } catch (err) {
        console.error("Lỗi cân bằng tồn kho:", err.message);
        res.status(500).send("Lỗi hệ thống khi cân bằng tồn kho: " + err.message);
    }
});

// ==========================================
// 11. API PHÂN TÍCH ABC (HỖ TRỢ QUẢN TRỊ KHO)
// ==========================================
app.get('/api/abc-analysis', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT 
                a.ProductID, 
                a.Name, 
                a.CurrentStock, 
                a.TotalValue,
                a.CumulativePercentage,
                a.ABC_Class,
                p.Barcode,
                p.ImagePath,
                p.Price,
                p.Unit
            FROM V_ABC_Analysis a
            LEFT JOIN PRODUCT p ON a.ProductID = p.ProductID
            ORDER BY a.TotalValue DESC
        `);
        res.status(200).json(result.recordset);
    } catch (err) {
        res.status(500).send("Lỗi phân tích ABC: " + err.message);
    }
});

// ==========================================
// 12. API HỖ TRỢ QUYẾT ĐỊNH BỔ SUNG HÀNG (ROP - DECISION SUPPORT)
// ==========================================
app.get('/api/goi-y-nhap-hang', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT * FROM V_Reorder_Suggestions
            ORDER BY 
                CASE 
                    WHEN StockStatus LIKE N'%Hết hàng%' THEN 1
                    WHEN StockStatus LIKE N'%Dưới tồn tối thiểu%' THEN 2
                    WHEN StockStatus LIKE N'%Chạm ngưỡng%' THEN 3
                    ELSE 4
                END ASC,
                CurrentStock ASC
        `);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).send("Lỗi lấy dữ liệu gợi ý nhập hàng: " + err.message);
    }
});

// ==========================================
// 13. API BÁO CÁO XUẤT - NHẬP - TỒN (XNT)
// ==========================================
app.get('/api/baocao/xnt', async (req, res) => {
    try {
        const pool = await getPool();
        // Tính toán Xuất - Nhập - Tồn tổng hợp
        const result = await pool.request().query(`
            SELECT 
                p.ProductID,
                p.Name,
                p.Unit,
                p.Price,
                ISNULL(p.CurrentStock, 0) AS CurrentStock,
                ISNULL((SELECT SUM(d.Quantity) FROM INBOUND_DETAIL d WHERE d.ProductID = p.ProductID), 0) AS TotalImported,
                ISNULL((SELECT SUM(o.Quantity) FROM OUTBOUND_DETAIL o WHERE o.ProductID = p.ProductID), 0) AS TotalExported,
                (ISNULL(p.CurrentStock, 0) * ISNULL(p.Price, 0)) AS TotalInventoryValue
            FROM PRODUCT p
            WHERE p.IsActive = 1
            ORDER BY TotalInventoryValue DESC
        `);

        // Gắn thêm tính toán Tồn đầu kỳ giả định (Tồn đầu = Tồn cuối - Nhập + Xuất)
        const report = result.recordset.map(item => {
            const initialStock = Math.max(0, item.CurrentStock - item.TotalImported + item.TotalExported);
            return {
                ...item,
                InitialStock: initialStock
            };
        });

        res.json(report);
    } catch (err) {
        res.status(500).send("Lỗi lấy báo cáo XNT: " + err.message);
    }
});

// ==========================================
// 14. API DASHBOARD TỔNG QUAN & DỮ LIỆU BIỂU ĐỒ
// ==========================================
app.get('/api/dashboard', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query('SELECT * FROM V_Inventory_Dashboard');

        if (result.recordset.length > 0) {
            res.status(200).json(result.recordset[0]);
        } else {
            res.status(404).json({ message: "Chưa có dữ liệu thống kê" });
        }
    } catch (err) {
        res.status(500).send("Lỗi thống kê Dashboard: " + err.message);
    }
});

app.get('/api/dashboard/charts', async (req, res) => {
    try {
        const pool = await getPool();

        // 1. Dữ liệu phân bổ vốn theo Danh mục
        const catData = await pool.request().query(`
            SELECT 
                ISNULL(c.CategoryName, N'Khác') AS CategoryName,
                COUNT(p.ProductID) AS ProductCount,
                ISNULL(SUM(p.CurrentStock * p.Price), 0) AS TotalValue
            FROM PRODUCT p
            LEFT JOIN CATEGORY c ON p.CategoryID = c.CategoryID
            WHERE p.IsActive = 1
            GROUP BY c.CategoryName
        `);

        // 2. Thống kê Nhập - Xuất 3 tháng gần nhất (gồm tháng hiện tại và 2 tháng trước) trực tiếp từ CSDL
        const now = new Date();
        const targetMonths = [];
        for (let i = 2; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            targetMonths.push({
                year: d.getFullYear(),
                month: d.getMonth() + 1
            });
        }

        // Định dạng nhãn tháng: nếu span qua 2 năm thì kèm năm, ngược lại hiển thị Tháng X
        const isMultiYear = targetMonths[0].year !== targetMonths[2].year;
        targetMonths.forEach(m => {
            m.label = isMultiYear ? `Tháng ${m.month}/${m.year}` : `Tháng ${m.month}`;
        });

        // Lấy số lượng nhập kho theo năm/tháng trực tiếp từ INBOUND_ORDER & INBOUND_DETAIL
        const inData = await pool.request().query(`
            SELECT 
                YEAR(o.InboundDate) AS [Year],
                MONTH(o.InboundDate) AS [Month],
                ISNULL(SUM(d.Quantity), 0) AS TotalQty
            FROM INBOUND_ORDER o
            JOIN INBOUND_DETAIL d ON o.InboundID = d.InboundID
            WHERE o.InboundDate IS NOT NULL
            GROUP BY YEAR(o.InboundDate), MONTH(o.InboundDate)
        `);

        // Lấy số lượng xuất kho theo năm/tháng trực tiếp từ OUTBOUND_ORDER & OUTBOUND_DETAIL
        const outData = await pool.request().query(`
            SELECT 
                YEAR(o.OutboundDate) AS [Year],
                MONTH(o.OutboundDate) AS [Month],
                ISNULL(SUM(d.Quantity), 0) AS TotalQty
            FROM OUTBOUND_ORDER o
            JOIN OUTBOUND_DETAIL d ON o.OutboundID = d.OutboundID
            WHERE o.OutboundDate IS NOT NULL
            GROUP BY YEAR(o.OutboundDate), MONTH(o.OutboundDate)
        `);

        // Ghép dữ liệu cho 3 tháng: tháng nào không có giao dịch thì giá trị bằng 0
        const nhapXuatStats = {
            labels: targetMonths.map(m => m.label),
            nhap: targetMonths.map(m => {
                const found = inData.recordset.find(r => r.Year === m.year && r.Month === m.month);
                return found ? found.TotalQty : 0;
            }),
            xuat: targetMonths.map(m => {
                const found = outData.recordset.find(r => r.Year === m.year && r.Month === m.month);
                return found ? found.TotalQty : 0;
            })
        };

        // 3. Top 5 sản phẩm giá trị tồn kho cao nhất
        const topProducts = await pool.request().query(`
            SELECT TOP 5 
                p.ProductID, p.Name, p.CurrentStock, p.Price, (p.CurrentStock * p.Price) AS TotalValue
            FROM PRODUCT p
            WHERE p.IsActive = 1
            ORDER BY (p.CurrentStock * p.Price) DESC
        `);

        res.json({
            categories: catData.recordset,
            nhapXuat: nhapXuatStats,
            topProducts: topProducts.recordset
        });
    } catch (err) {
        res.status(500).send("Lỗi lấy biểu đồ Dashboard: " + err.message);
    }
});

// Phục vụ giao diện chính
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Khởi chạy Server
const PORT = 3000;
app.listen(PORT, () => {
    console.log(`🚀 Server StockWise đang chạy tại: http://localhost:${PORT}`);
});