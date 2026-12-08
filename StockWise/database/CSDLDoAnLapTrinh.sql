USE master;
GO

IF EXISTS (SELECT * FROM sys.databases WHERE name = 'WAREHOUSE')
BEGIN
    ALTER DATABASE WAREHOUSE SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE WAREHOUSE;
END
GO 

CREATE DATABASE WAREHOUSE;
GO 

USE WAREHOUSE;
GO

-- 1. Tạo bảng Danh mục (CATEGORY)
CREATE TABLE CATEGORY (
    CategoryID VARCHAR(50) PRIMARY KEY,
    CategoryName NVARCHAR(255) NOT NULL
);

-- 2. Tạo bảng Nhà cung cấp (SUPPLIER)
CREATE TABLE SUPPLIER (
    SupplierID VARCHAR(50) PRIMARY KEY,
    SupplierName NVARCHAR(255) NOT NULL,
    ContactInfo NVARCHAR(500),
    Phone VARCHAR(20),
    Address NVARCHAR(255),
    LeadTimeDays INT DEFAULT 3
);

-- 3. Tạo bảng Người dùng (USER)
CREATE TABLE [USER] (
    UserID VARCHAR(50) PRIMARY KEY,
    Username NVARCHAR(100) NOT NULL,
    Role NVARCHAR(50) 
);

-- 4. Tạo bảng Sản phẩm (PRODUCT)
CREATE TABLE PRODUCT (
    ProductID VARCHAR(50) PRIMARY KEY,
    Name NVARCHAR(255) NOT NULL,
    CategoryID VARCHAR(50) FOREIGN KEY REFERENCES CATEGORY(CategoryID),
    SupplierID VARCHAR(50) FOREIGN KEY REFERENCES SUPPLIER(SupplierID),
    Brand NVARCHAR(100),
    Barcode VARCHAR(100),
    Weight NVARCHAR(50),
    Flavor NVARCHAR(100),
    Unit NVARCHAR(50), 
    MinStockLevel INT DEFAULT 10,
    CurrentStock INT DEFAULT 0,
    Price DECIMAL(18, 2),
    LocationCode VARCHAR(50),
    ImagePath NVARCHAR(500),
    IsActive BIT DEFAULT 1
);

-- 5. Tạo bảng Phiếu nhập kho (INBOUND_ORDER)
CREATE TABLE INBOUND_ORDER (
    InboundID VARCHAR(50) PRIMARY KEY,
    SupplierID VARCHAR(50) FOREIGN KEY REFERENCES SUPPLIER(SupplierID),
    UserID VARCHAR(50) FOREIGN KEY REFERENCES [USER](UserID),
    InboundDate DATETIME DEFAULT GETDATE(),
    Status NVARCHAR(50) DEFAULT N'Hoàn thành', 
    Note NVARCHAR(500)
);

-- 6. Tạo bảng Chi tiết phiếu nhập (INBOUND_DETAIL)
CREATE TABLE INBOUND_DETAIL (
    InboundID VARCHAR(50) FOREIGN KEY REFERENCES INBOUND_ORDER(InboundID),
    ProductID VARCHAR(50) FOREIGN KEY REFERENCES PRODUCT(ProductID),
    Quantity INT NOT NULL,
    UnitPrice DECIMAL(18, 2) NOT NULL,
    ExpiryDate DATE,
    PRIMARY KEY (InboundID, ProductID)
);

-- 7. Tạo bảng Phiếu xuất kho (OUTBOUND_ORDER)
CREATE TABLE OUTBOUND_ORDER (
    OutboundID VARCHAR(50) PRIMARY KEY,
    UserID VARCHAR(50) FOREIGN KEY REFERENCES [USER](UserID),
    Destination NVARCHAR(255), 
    OutboundDate DATETIME DEFAULT GETDATE(),
    Status NVARCHAR(50) DEFAULT N'Hoàn thành',
    Note NVARCHAR(500),
    OrderType NVARCHAR(50) DEFAULT N'Chuyển kho'
);

-- 8. Tạo bảng Chi tiết phiếu xuất (OUTBOUND_DETAIL)
CREATE TABLE OUTBOUND_DETAIL (
    OutboundID VARCHAR(50) FOREIGN KEY REFERENCES OUTBOUND_ORDER(OutboundID),
    ProductID VARCHAR(50) FOREIGN KEY REFERENCES PRODUCT(ProductID),
    Quantity INT NOT NULL,
    UnitPrice DECIMAL(18, 2) NOT NULL,
    PRIMARY KEY (OutboundID, ProductID)
);

-- 9. Tạo bảng Kiểm kê & Cân bằng tồn kho (INVENTORY_AUDIT)
CREATE TABLE INVENTORY_AUDIT (
    AuditID VARCHAR(50) PRIMARY KEY,
    UserID VARCHAR(50) FOREIGN KEY REFERENCES [USER](UserID),
    BranchName NVARCHAR(255) DEFAULT N'Kho Tổng (412 NTL)',
    AuditDate DATETIME DEFAULT GETDATE(),
    Status NVARCHAR(50) DEFAULT N'Đã cân bằng',
    Note NVARCHAR(500)
);

-- 10. Tạo bảng Chi tiết kiểm kê (INVENTORY_AUDIT_DETAIL)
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
GO

-- Trigger Nhập Kho
CREATE TRIGGER TRG_Import_Inventory
ON INBOUND_DETAIL
AFTER INSERT
AS
BEGIN
    UPDATE p
    SET p.CurrentStock = p.CurrentStock + i.Quantity
    FROM PRODUCT p
    INNER JOIN inserted i ON p.ProductID = i.ProductID;
END;
GO

-- Trigger Xuất Kho
CREATE TRIGGER TRG_Export_Inventory
ON OUTBOUND_DETAIL
AFTER INSERT
AS
BEGIN
    UPDATE p
    SET p.CurrentStock = p.CurrentStock - i.Quantity
    FROM PRODUCT p
    INNER JOIN inserted i ON p.ProductID = i.ProductID;
END;
GO

-- Views báo cáo
CREATE VIEW V_Low_Stock_Alerts AS
SELECT ProductID, Name, CurrentStock, MinStockLevel, SupplierID, Brand
FROM PRODUCT
WHERE IsActive = 1 AND CurrentStock <= MinStockLevel;
GO

CREATE VIEW V_Inventory_Dashboard AS
SELECT 
    (SELECT COUNT(*) FROM PRODUCT WHERE IsActive = 1) AS Total_Products_Catalog,
    (SELECT ISNULL(SUM(CurrentStock), 0) FROM PRODUCT WHERE IsActive = 1) AS Total_Items_In_Stock,
    (SELECT ISNULL(SUM(CurrentStock * Price), 0) FROM PRODUCT WHERE IsActive = 1) AS Total_Inventory_Value,
    (SELECT COUNT(*) FROM V_Low_Stock_Alerts) AS Total_Alerts,
    ISNULL((SELECT SUM(d.Quantity) FROM INBOUND_DETAIL d JOIN INBOUND_ORDER r ON d.InboundID = r.InboundID WHERE MONTH(r.InboundDate) = MONTH(GETDATE()) AND YEAR(r.InboundDate) = YEAR(GETDATE())), 0) AS Total_Imported_This_Month,
    ISNULL((SELECT SUM(d.Quantity) FROM OUTBOUND_DETAIL d JOIN OUTBOUND_ORDER i ON d.OutboundID = i.OutboundID WHERE MONTH(i.OutboundDate) = MONTH(GETDATE()) AND YEAR(i.OutboundDate) = YEAR(GETDATE())), 0) AS Total_Exported_This_Month;
GO

CREATE VIEW V_Reorder_Suggestions AS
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
GO

CREATE VIEW V_ABC_Analysis AS
WITH InventoryValue AS (
    SELECT ProductID, Name, CurrentStock, Price, (CurrentStock * ISNULL(Price, 0)) AS TotalValue
    FROM PRODUCT WHERE IsActive = 1 AND CurrentStock > 0
),
TotalSum AS (
    SELECT SUM(TotalValue) AS GrandTotal FROM InventoryValue
),
Cumulative AS (
    SELECT ProductID, Name, CurrentStock, TotalValue,
        (SUM(TotalValue) OVER(ORDER BY TotalValue DESC) / NULLIF((SELECT GrandTotal FROM TotalSum), 0)) * 100 AS CumPercentage
    FROM InventoryValue
)
SELECT ProductID, Name, CurrentStock, TotalValue, ROUND(CumPercentage, 2) AS CumulativePercentage,
    CASE 
        WHEN CumPercentage <= 80 THEN 'A'
        WHEN CumPercentage <= 95 THEN 'B'
        ELSE 'C'
    END AS ABC_Class
FROM Cumulative;
GO

-- Dữ liệu mẫu
INSERT INTO [USER] (UserID, Username, Role) VALUES ('U01', N'Toàn Chiêm', N'Admin Kho');
INSERT INTO CATEGORY (CategoryID, CategoryName) VALUES ('C01', N'Thức ăn chó mèo'), ('C02', N'Cát vệ sinh');
INSERT INTO SUPPLIER (SupplierID, SupplierName, Phone) VALUES ('S01', N'Royal Canin VN', '0901234567'), ('S02', N'SmartHeart', '0911223344');
INSERT INTO PRODUCT (ProductID, Name, CategoryID, SupplierID, Brand, Barcode, Weight, Unit, MinStockLevel, CurrentStock, Price, IsActive)
VALUES 
('RC001', N'Hạt Royal Canin Poodle Adult 1.5kg', 'C01', 'S01', 'Royal Canin', '8850477810037', '1.5kg', N'Túi', 10, 50, 265000, 1),
('SH002', N'Hạt SmartHeart Gold 3kg', 'C01', 'S02', 'SmartHeart', '8850477810038', '3.0kg', N'Bao', 5, 2, 189000, 1);
GO