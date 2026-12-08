const sql = require('mssql');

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

async function migrate() {
    console.log("Đang kết nối SQL Server...");
    const pool = await sql.connect(config);
    console.log("✅ Kết nối thành công!");

    // 0. Cập nhật và chuẩn hóa tiếng Việt cho bảng CATEGORY
    await pool.request().query(`
        UPDATE CATEGORY SET CategoryName = N'Thức ăn chó mèo' WHERE CategoryID = 'C01';
        UPDATE CATEGORY SET CategoryName = N'Cát vệ sinh' WHERE CategoryID = 'C02';
        IF NOT EXISTS (SELECT * FROM CATEGORY WHERE CategoryID = 'C03')
            INSERT INTO CATEGORY (CategoryID, CategoryName) VALUES ('C03', N'Phụ kiện thú cưng');
    `);
    console.log("✅ Đã chuẩn hóa danh mục sản phẩm (CATEGORY)");

    // 1. Alter SUPPLIER add LeadTimeDays if not exists
    await pool.request().query(`
        IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('SUPPLIER') AND name = 'LeadTimeDays')
        BEGIN
            ALTER TABLE SUPPLIER ADD LeadTimeDays INT DEFAULT 3;
        END
    `);
    console.log("✅ Đã kiểm tra trường LeadTimeDays trong SUPPLIER");

    // 2. Thêm dữ liệu Nhà cung cấp phong phú
    await pool.request().query(`
        IF NOT EXISTS (SELECT * FROM SUPPLIER WHERE SupplierID = 'S03')
            INSERT INTO SUPPLIER (SupplierID, SupplierName, Phone, LeadTimeDays, ContactInfo, Address) 
            VALUES ('S03', N'DoggyMan VN', '0922334455', 2, 'doggyman@gmail.com', N'Quận 7, TP.HCM');
        IF NOT EXISTS (SELECT * FROM SUPPLIER WHERE SupplierID = 'S04')
            INSERT INTO SUPPLIER (SupplierID, SupplierName, Phone, LeadTimeDays, ContactInfo, Address) 
            VALUES ('S04', N'Whiskas & Pedigree (Mars Petcare)', '0933445566', 3, 'mars@petcare.com', N'KCN VSIP, Bình Dương');
        IF NOT EXISTS (SELECT * FROM SUPPLIER WHERE SupplierID = 'S05')
            INSERT INTO SUPPLIER (SupplierID, SupplierName, Phone, LeadTimeDays, ContactInfo, Address) 
            VALUES ('S05', N'Cát vệ sinh Intersand Canada', '0944556677', 5, 'intersand@canada.vn', N'Quận Tân Bình, TP.HCM');
        
        UPDATE SUPPLIER SET LeadTimeDays = 3, ContactInfo = 'contact@royalcanin.vn', Address = N'Quận 1, TP.HCM' WHERE SupplierID = 'S01';
        UPDATE SUPPLIER SET LeadTimeDays = 4, ContactInfo = 'order@smartheart.vn', Address = N'Bình Thạnh, TP.HCM' WHERE SupplierID = 'S02';
    `);
    console.log("✅ Đã cập nhật danh sách Nhà cung cấp");

    // 3. Alter OUTBOUND_ORDER add OrderType if not exists
    await pool.request().query(`
        IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('OUTBOUND_ORDER') AND name = 'OrderType')
        BEGIN
            ALTER TABLE OUTBOUND_ORDER ADD OrderType NVARCHAR(50) DEFAULT N'Chuyển kho';
        END
    `);

    // 4. Bảng kiểm kê INVENTORY_AUDIT và INVENTORY_AUDIT_DETAIL
    await pool.request().query(`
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
    console.log("✅ Đã tạo bảng Kiểm kê INVENTORY_AUDIT");

    // 5. Cập nhật View Dashboard tính tổng giá trị kho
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

    // 6. View Hỗ trợ quyết định bổ sung hàng (Decision Support System - ROP)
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
    console.log("✅ Đã cập nhật các View Dashboard và Gợi ý bổ sung hàng (ROP)");

    // 7. Thêm dữ liệu sản phẩm phong phú từ các file PetShop để demo đẹp mắt
    const sampleProducts = [
        // Royal Canin
        { id: 'RC001', name: 'Hạt Royal Canin Kitten 2kg', cat: 'C01', sup: 'S01', brand: 'Royal Canin', weight: '2kg', unit: 'Túi', min: 10, stock: 45, price: 380000, img: '/AnhSanPham/RCBrishtishShortHairKitten.webp' },
        { id: 'RC002', name: 'Hạt Royal Canin Puppy 1.5kg', cat: 'C01', sup: 'S01', brand: 'Royal Canin', weight: '1.5kg', unit: 'Túi', min: 10, stock: 8, price: 350000, img: '/AnhSanPham/th-c-n-h-t-cho-ch-poodle-tr-ng-th-nh-royal-canin-p.avif' },
        { id: 'RC003', name: 'Hạt Royal Canin Indoor 27 2kg', cat: 'C01', sup: 'S01', brand: 'Royal Canin', weight: '2kg', unit: 'Túi', min: 15, stock: 32, price: 390000, img: '/AnhSanPham/RCIndoor27.webp' },
        { id: 'RC004', name: 'Hạt Royal Canin Hair & Skin 2kg', cat: 'C01', sup: 'S01', brand: 'Royal Canin', weight: '2kg', unit: 'Túi', min: 10, stock: 6, price: 410000, img: '/AnhSanPham/RCHair&Skin.webp' },
        { id: 'RC005', name: 'Hạt Royal Canin Mother & Babycat 2kg', cat: 'C01', sup: 'S01', brand: 'Royal Canin', weight: '2kg', unit: 'Túi', min: 10, stock: 20, price: 450000, img: '/AnhSanPham/RCMother&BabyCat.jpg' },
        { id: 'RC006', name: 'Hạt Royal Canin Mini Adult 2kg', cat: 'C01', sup: 'S01', brand: 'Royal Canin', weight: '2kg', unit: 'Túi', min: 10, stock: 28, price: 360000, img: '/AnhSanPham/RCFit32.jpg' },
        { id: 'RC007', name: 'Hạt Royal Canin Poodle Adult 1.5kg', cat: 'C01', sup: 'S01', brand: 'Royal Canin', weight: '1.5kg', unit: 'Túi', min: 12, stock: 15, price: 370000, img: '/AnhSanPham/th-c-n-h-t-cho-ch-poodle-tr-ng-th-nh-royal-canin-p.avif' },
        { id: 'RC008', name: 'Hạt Royal Canin Urinary S/O Cat 1.5kg', cat: 'C01', sup: 'S01', brand: 'Royal Canin', weight: '1.5kg', unit: 'Túi', min: 10, stock: 4, price: 480000, img: '/AnhSanPham/RCUrinarySO.jpg' },
        { id: 'RC009', name: 'Hạt Royal Canin British Shorthair Adult 2kg', cat: 'C01', sup: 'S01', brand: 'Royal Canin', weight: '2kg', unit: 'Túi', min: 8, stock: 18, price: 420000, img: '/AnhSanPham/RCBrishtishShortHairAdult.webp' },
        { id: 'RC010', name: 'Hạt Royal Canin Sterilised 2kg', cat: 'C01', sup: 'S01', brand: 'Royal Canin', weight: '2kg', unit: 'Túi', min: 10, stock: 22, price: 400000, img: '/AnhSanPham/RCStrerillised.png' },

        // SmartHeart (Gộp chung nhóm sản phẩm đại diện: Hạt SmartHeart, tách các vị làm phiên bản con)
        { id: 'SH001', name: 'Hạt SmartHeart - Puppy Bò & Sữa (1.5kg)', flavor: 'Puppy Vị Bò & Sữa (1.5kg)', cat: 'C01', sup: 'S02', brand: 'SmartHeart', weight: '1.5kg', unit: 'Túi', min: 15, stock: 35, price: 125000, img: '/AnhSanPham/smartheart-2-1747129666776.png' },
        { id: 'SH002', name: 'Hạt SmartHeart - Adult Bò Nướng (1.5kg)', flavor: 'Adult Vị Bò Nướng (1.5kg)', cat: 'C01', sup: 'S02', brand: 'SmartHeart', weight: '1.5kg', unit: 'Túi', min: 15, stock: 5, price: 115000, img: '/AnhSanPham/smartheart-4-1747129667764.png' },
        { id: 'SH003', name: 'Hạt SmartHeart - Adult Gà & Trứng (3kg)', flavor: 'Adult Vị Gà & Trứng (3kg)', cat: 'C01', sup: 'S02', brand: 'SmartHeart', weight: '3.0kg', unit: 'Bao', min: 10, stock: 12, price: 210000, img: '/AnhSanPham/smartheart-6-1747129668605.png' },
        { id: 'SH004', name: 'Hạt SmartHeart - Gold Puppy (1kg)', flavor: 'Gold Puppy (1kg)', cat: 'C01', sup: 'S02', brand: 'SmartHeart', weight: '1.0kg', unit: 'Túi', min: 8, stock: 3, price: 145000, img: '/AnhSanPham/smartheart-8-1747129669562.png' },
        { id: 'SH007', name: 'Hạt SmartHeart - Cat Kitten Cá Ngừ (1.2kg)', flavor: 'Cat Kitten Vị Cá Ngừ (1.2kg)', cat: 'C01', sup: 'S02', brand: 'SmartHeart', weight: '1.2kg', unit: 'Túi', min: 12, stock: 25, price: 130000, img: '/AnhSanPham/smartheart-2-1747129666776.png' },
        { id: 'SH008', name: 'Hạt SmartHeart - Cat Adult Hải Sản (1.2kg)', flavor: 'Cat Adult Vị Hải Sản (1.2kg)', cat: 'C01', sup: 'S02', brand: 'SmartHeart', weight: '1.2kg', unit: 'Túi', min: 12, stock: 9, price: 120000, img: '/AnhSanPham/smartheart-4-1747129667764.png' },

        // Cát Intersand (Gộp chung nhóm sản phẩm đại diện: Cát vệ sinh Intersand)
        { id: 'IS001', name: 'Cát vệ sinh Intersand - Odourlock (12kg)', flavor: 'Odourlock (12kg)', cat: 'C02', sup: 'S05', brand: 'Intersand', weight: '12kg', unit: 'Bao', min: 20, stock: 55, price: 345000, img: '/AnhSanPham/2512a7f1-2de7-4ae2-a8e3-1a52f8b60870.jpg' },
        { id: 'IS002', name: 'Cát vệ sinh Intersand - Classic Hương Phấn (14kg)', flavor: 'Classic Hương Phấn (14kg)', cat: 'C02', sup: 'S05', brand: 'Intersand', weight: '14kg', unit: 'Bao', min: 15, stock: 7, price: 320000, img: '/AnhSanPham/bd9c5903-9d0a-4c6c-91fe-006511d3f8ad.jpg' }
    ];

    for (let p of sampleProducts) {
        await pool.request()
            .input('ProductID', sql.VarChar, p.id)
            .input('Name', sql.NVarChar, p.name)
            .input('CategoryID', sql.VarChar, p.cat)
            .input('SupplierID', sql.VarChar, p.sup)
            .input('Brand', sql.NVarChar, p.brand)
            .input('Flavor', sql.NVarChar, p.flavor || 'Tiêu chuẩn')
            .input('Weight', sql.NVarChar, p.weight)
            .input('Unit', sql.NVarChar, p.unit)
            .input('MinStockLevel', sql.Int, p.min)
            .input('CurrentStock', sql.Int, p.stock)
            .input('Price', sql.Decimal(18, 2), p.price)
            .input('ImagePath', sql.NVarChar, p.img)
            .query(`
                IF EXISTS (SELECT * FROM PRODUCT WHERE ProductID = @ProductID)
                BEGIN
                    UPDATE PRODUCT 
                    SET Name = @Name, CategoryID = @CategoryID, SupplierID = @SupplierID, 
                        Brand = @Brand, Flavor = @Flavor, Weight = @Weight, Unit = @Unit, MinStockLevel = @MinStockLevel, 
                        CurrentStock = @CurrentStock, Price = @Price, ImagePath = @ImagePath, IsActive = 1
                    WHERE ProductID = @ProductID;
                END
                ELSE
                BEGIN
                    INSERT INTO PRODUCT (ProductID, Name, CategoryID, SupplierID, Brand, Barcode, Flavor, Weight, Unit, MinStockLevel, CurrentStock, Price, ImagePath, IsActive)
                    VALUES (@ProductID, @Name, @CategoryID, @SupplierID, @Brand, @ProductID, @Flavor, @Weight, @Unit, @MinStockLevel, @CurrentStock, @Price, @ImagePath, 1);
                END
            `);
    }
    console.log(`✅ Đã nạp thành công ${sampleProducts.length} sản phẩm mẫu phong phú vào CSDL.`);

    // 8. Tạo các phiếu nhập kho mẫu thật trong CSDL (bao gồm tháng hiện tại và 2 tháng trước)
    // Tạm tắt Trigger tồn kho khi nạp lịch sử 2 tháng trước để giữ nguyên tồn kho hiện tại chuẩn
    await pool.request().query(`DISABLE TRIGGER TRG_Import_Inventory ON INBOUND_DETAIL;`);
    await pool.request().query(`DISABLE TRIGGER TRG_Export_Inventory ON OUTBOUND_DETAIL;`);
    try {
        await pool.request().query(`
            -- Tháng trước nữa (Tháng -2): Tổng Nhập = 75
            IF NOT EXISTS (SELECT * FROM INBOUND_ORDER WHERE InboundID = 'PON09101')
            BEGIN
                INSERT INTO INBOUND_ORDER (InboundID, SupplierID, UserID, InboundDate, Status, Note)
                VALUES ('PON09101', 'S01', 'U01', DATEADD(month, -2, DATEADD(day, -2, GETDATE())), N'Hoàn thành', N'Nhập hàng định kỳ Royal Canin');

                INSERT INTO INBOUND_DETAIL (InboundID, ProductID, Quantity, UnitPrice)
                VALUES 
                ('PON09101', 'RC001', 30, 310000),
                ('PON09101', 'RC003', 20, 320000);
            END

            IF NOT EXISTS (SELECT * FROM INBOUND_ORDER WHERE InboundID = 'PON09102')
            BEGIN
                INSERT INTO INBOUND_ORDER (InboundID, SupplierID, UserID, InboundDate, Status, Note)
                VALUES ('PON09102', 'S05', 'U01', DATEADD(month, -2, DATEADD(day, 5, GETDATE())), N'Hoàn thành', N'Nhập cát vệ sinh Intersand');

                INSERT INTO INBOUND_DETAIL (InboundID, ProductID, Quantity, UnitPrice)
                VALUES 
                ('PON09102', 'IS001', 25, 260000);
            END

            -- Tháng trước (Tháng -1): Tổng Nhập = 90
            IF NOT EXISTS (SELECT * FROM INBOUND_ORDER WHERE InboundID = 'PON10101')
            BEGIN
                INSERT INTO INBOUND_ORDER (InboundID, SupplierID, UserID, InboundDate, Status, Note)
                VALUES ('PON10101', 'S02', 'U01', DATEADD(month, -1, DATEADD(day, -3, GETDATE())), N'Hoàn thành', N'Nhập hàng SmartHeart tháng trước');

                INSERT INTO INBOUND_DETAIL (InboundID, ProductID, Quantity, UnitPrice)
                VALUES 
                ('PON10101', 'SH001', 40, 95000),
                ('PON10101', 'SH003', 20, 160000);
            END

            IF NOT EXISTS (SELECT * FROM INBOUND_ORDER WHERE InboundID = 'PON10102')
            BEGIN
                INSERT INTO INBOUND_ORDER (InboundID, SupplierID, UserID, InboundDate, Status, Note)
                VALUES ('PON10102', 'S05', 'U01', DATEADD(month, -1, DATEADD(day, 6, GETDATE())), N'Hoàn thành', N'Nhập bổ sung cát Intersand');

                INSERT INTO INBOUND_DETAIL (InboundID, ProductID, Quantity, UnitPrice)
                VALUES 
                ('PON10102', 'IS001', 30, 260000);
            END

            -- Tháng trước nữa (Tháng -2): Tổng Xuất = 40
            IF NOT EXISTS (SELECT * FROM OUTBOUND_ORDER WHERE OutboundID = 'TR09101')
            BEGIN
                INSERT INTO OUTBOUND_ORDER (OutboundID, UserID, Destination, OutboundDate, Status, Note, OrderType)
                VALUES ('TR09101', 'U01', N'Chi nhánh Quận 1', DATEADD(month, -2, DATEADD(day, 3, GETDATE())), N'Hoàn thành', N'Chuyển hàng chi nhánh Q1', N'Chuyển kho');

                INSERT INTO OUTBOUND_DETAIL (OutboundID, ProductID, Quantity, UnitPrice)
                VALUES 
                ('TR09101', 'RC001', 15, 380000),
                ('TR09101', 'RC003', 10, 390000);
            END

            IF NOT EXISTS (SELECT * FROM OUTBOUND_ORDER WHERE OutboundID = 'ORD09102')
            BEGIN
                INSERT INTO OUTBOUND_ORDER (OutboundID, UserID, Destination, OutboundDate, Status, Note, OrderType)
                VALUES ('ORD09102', 'U01', N'Khách sỉ - PetMart Q3', DATEADD(month, -2, DATEADD(day, 10, GETDATE())), N'Hoàn thành', N'Xuất bán sỉ định kỳ', N'Xuất bán');

                INSERT INTO OUTBOUND_DETAIL (OutboundID, ProductID, Quantity, UnitPrice)
                VALUES 
                ('ORD09102', 'IS001', 15, 345000);
            END

            -- Tháng trước (Tháng -1): Tổng Xuất = 65
            IF NOT EXISTS (SELECT * FROM OUTBOUND_ORDER WHERE OutboundID = 'TR10101')
            BEGIN
                INSERT INTO OUTBOUND_ORDER (OutboundID, UserID, Destination, OutboundDate, Status, Note, OrderType)
                VALUES ('TR10101', 'U01', N'168 Trường Sa', DATEADD(month, -1, DATEADD(day, 2, GETDATE())), N'Hoàn thành', N'Điều chuyển chi nhánh Trường Sa', N'Chuyển kho');

                INSERT INTO OUTBOUND_DETAIL (OutboundID, ProductID, Quantity, UnitPrice)
                VALUES 
                ('TR10101', 'SH001', 25, 125000),
                ('TR10101', 'SH003', 15, 210000);
            END

            IF NOT EXISTS (SELECT * FROM OUTBOUND_ORDER WHERE OutboundID = 'ORD10102')
            BEGIN
                INSERT INTO OUTBOUND_ORDER (OutboundID, UserID, Destination, OutboundDate, Status, Note, OrderType)
                VALUES ('ORD10102', 'U01', N'Chi nhánh Bình Thạnh', DATEADD(month, -1, DATEADD(day, 11, GETDATE())), N'Hoàn thành', N'Chuyển hàng bổ sung chi nhánh', N'Chuyển kho');

                INSERT INTO OUTBOUND_DETAIL (OutboundID, ProductID, Quantity, UnitPrice)
                VALUES 
                ('ORD10102', 'IS001', 25, 345000);
            END
        `);
    } finally {
        await pool.request().query(`ENABLE TRIGGER TRG_Import_Inventory ON INBOUND_DETAIL;`);
        await pool.request().query(`ENABLE TRIGGER TRG_Export_Inventory ON OUTBOUND_DETAIL;`);
    }

    await pool.request().query(`
        -- Tháng hiện tại
        IF NOT EXISTS (SELECT * FROM INBOUND_ORDER WHERE InboundID = 'PON10001')
        BEGIN
            INSERT INTO INBOUND_ORDER (InboundID, SupplierID, UserID, InboundDate, Status, Note)
            VALUES ('PON10001', 'S01', 'U01', DATEADD(day, -5, GETDATE()), N'Hoàn thành', N'Nhập hàng định kỳ Royal Canin');

            INSERT INTO INBOUND_DETAIL (InboundID, ProductID, Quantity, UnitPrice)
            VALUES 
            ('PON10001', 'RC001', 30, 310000),
            ('PON10001', 'RC003', 20, 320000);
        END

        IF NOT EXISTS (SELECT * FROM INBOUND_ORDER WHERE InboundID = 'PON10002')
        BEGIN
            INSERT INTO INBOUND_ORDER (InboundID, SupplierID, UserID, InboundDate, Status, Note)
            VALUES ('PON10002', 'S02', 'U01', DATEADD(day, -2, GETDATE()), N'Hoàn thành', N'Nhập bổ sung SmartHeart');

            INSERT INTO INBOUND_DETAIL (InboundID, ProductID, Quantity, UnitPrice)
            VALUES 
            ('PON10002', 'SH001', 40, 95000),
            ('PON10002', 'SH003', 15, 160000);
        END
    `);

    // 9. Tạo 1 số phiếu xuất/chuyển kho mẫu thật trong CSDL (tháng hiện tại)
    await pool.request().query(`
        IF NOT EXISTS (SELECT * FROM OUTBOUND_ORDER WHERE OutboundID = 'TR10001')
        BEGIN
            INSERT INTO OUTBOUND_ORDER (OutboundID, UserID, Destination, OutboundDate, Status, Note, OrderType)
            VALUES ('TR10001', 'U01', N'Chi nhánh Quận 1', DATEADD(day, -3, GETDATE()), N'Hoàn thành', N'Điều chuyển hàng bán chạy', N'Chuyển kho');

            INSERT INTO OUTBOUND_DETAIL (OutboundID, ProductID, Quantity, UnitPrice)
            VALUES 
            ('TR10001', 'RC001', 5, 380000),
            ('TR10001', 'SH001', 10, 125000);
        END

        IF NOT EXISTS (SELECT * FROM OUTBOUND_ORDER WHERE OutboundID = 'ORD10002')
        BEGIN
            INSERT INTO OUTBOUND_ORDER (OutboundID, UserID, Destination, OutboundDate, Status, Note, OrderType)
            VALUES ('ORD10002', 'U01', N'Khách mua lẻ - Anh Minh', DATEADD(day, -1, GETDATE()), N'Hoàn thành', N'Xuất bán đơn lẻ', N'Xuất bán');

            INSERT INTO OUTBOUND_DETAIL (OutboundID, ProductID, Quantity, UnitPrice)
            VALUES 
            ('ORD10002', 'RC005', 2, 450000),
            ('ORD10002', 'IS001', 1, 345000);
        END
    `);
    console.log("✅ Đã tạo các phiếu Nhập và Xuất mẫu chuẩn trong CSDL!");

    console.log("🎉 Toàn bộ quá trình Cập nhật CSDL đã HOÀN TẤT!");
    process.exit(0);
}

migrate().catch(err => {
    console.error("❌ Lỗi migration:", err);
    process.exit(1);
});
