// =============================================
// HỆ HỖ TRỢ QUYẾT ĐỊNH BỔ SUNG HÀNG THÔNG MINH (DECISION SUPPORT SYSTEM - ROP)
// Thuật toán: Reorder Point (ROP) = (Daily Demand * Lead Time) + Safety Stock
// =============================================

let danhSachGoiY = [];
let currentFilterGoiY = 'all';

async function loadGoiYNhapHang() {
    const tbody = document.getElementById('bangGoiY');
    if (!tbody) return;

    try {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 25px; color:#888;"><i class="fa-solid fa-spinner fa-spin"></i> Hệ thống AI đang phân tích dữ liệu tồn kho & điểm đặt hàng lại ROP...</td></tr>`;

        const res = await fetch('http://localhost:3000/api/goi-y-nhap-hang');
        if (!res.ok) throw new Error("Không thể tải dữ liệu gợi ý nhập hàng");

        danhSachGoiY = await res.json();
        renderBangGoiY();
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 20px; color:red;">Lỗi phân tích: ${e.message}</td></tr>`;
    }
}

function locGoiY(statusFilter) {
    currentFilterGoiY = statusFilter;
    renderBangGoiY();
}

function renderBangGoiY() {
    const tbody = document.getElementById('bangGoiY');
    if (!tbody) return;

    let canNhapGap = 0;
    let chamNguong = 0;
    let anToan = 0;
    let tongTienDuKien = 0;

    danhSachGoiY.forEach(item => {
        if (item.StockStatus.includes('Hết hàng') || item.StockStatus.includes('Dưới tồn tối thiểu')) {
            canNhapGap++;
            tongTienDuKien += (item.SuggestedOrderQty * item.Price);
        } else if (item.StockStatus.includes('Chạm ngưỡng')) {
            chamNguong++;
            tongTienDuKien += (item.SuggestedOrderQty * item.Price);
        } else {
            anToan++;
        }
    });

    const elGap = document.getElementById('cnt_GoiY_Gap');
    const elNguong = document.getElementById('cnt_GoiY_Nguong');
    const elAnToan = document.getElementById('cnt_GoiY_AnToan');
    const elTien = document.getElementById('sum_GoiY_Tien');

    if (elGap) elGap.innerText = canNhapGap;
    if (elNguong) elNguong.innerText = chamNguong;
    if (elAnToan) elAnToan.innerText = anToan;
    if (elTien) elTien.innerText = Number(tongTienDuKien).toLocaleString('vi-VN') + ' đ';

    let filtered = danhSachGoiY;
    if (currentFilterGoiY === 'gap') {
        filtered = danhSachGoiY.filter(i => i.StockStatus.includes('Hết hàng') || i.StockStatus.includes('Dưới tồn tối thiểu'));
    } else if (currentFilterGoiY === 'nguong') {
        filtered = danhSachGoiY.filter(i => i.StockStatus.includes('Chạm ngưỡng'));
    } else if (currentFilterGoiY === 'antoan') {
        filtered = danhSachGoiY.filter(i => i.StockStatus.includes('an toàn'));
    }

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:30px; color:#888;">Không có sản phẩm nào thuộc bộ lọc này.</td></tr>`;
        return;
    }

    let html = '';
    filtered.forEach((item, idx) => {
        let badge = '';
        if (item.StockStatus.includes('Hết hàng')) {
            badge = `<span style="display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; background: #fff1f0; color: #cf1322; border: 1px solid #ffa39e; padding: 4px 12px; border-radius: 20px; font-weight: 700; font-size: 12px;"><i class="fa-solid fa-circle-exclamation"></i> Hết hàng (Khẩn cấp)</span>`;
        } else if (item.StockStatus.includes('Dưới tồn tối thiểu')) {
            badge = `<span style="display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; background: #fff7e6; color: #d46b08; border: 1px solid #ffd591; padding: 4px 12px; border-radius: 20px; font-weight: 600; font-size: 12px;"><i class="fa-solid fa-triangle-exclamation"></i> Dưới tồn tối thiểu</span>`;
        } else if (item.StockStatus.includes('Chạm ngưỡng')) {
            badge = `<span style="display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; background: #e6f7ff; color: #0088FF; border: 1px solid #91d5ff; padding: 4px 12px; border-radius: 20px; font-weight: 600; font-size: 12px;"><i class="fa-solid fa-bell"></i> Chạm ngưỡng ROP</span>`;
        } else {
            badge = `<span style="display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; background: #f6ffed; color: #389e0d; border: 1px solid #b7eb8f; padding: 4px 12px; border-radius: 20px; font-weight: 600; font-size: 12px;"><i class="fa-solid fa-circle-check"></i> Tồn an toàn</span>`;
        }

        const cost = item.SuggestedOrderQty * item.Price;
        const btnAction = item.SuggestedOrderQty > 0
            ? `<button onclick="chuyenNhanhSangNhapHang('${item.ProductID}', '${item.SupplierID}', ${item.SuggestedOrderQty}, ${item.Price})" 
                 style="background: #0088FF; color: white; border: none; border-radius: 4px; padding: 5px 12px; font-size: 12px; cursor: pointer; font-weight: 500;">
                 <i class="fa-solid fa-cart-plus"></i> Đặt hàng
               </button>`
            : `<span style="color:#aaa; font-size:12px;">Đủ hàng</span>`;

        html += `
            <tr style="border-bottom: 1px solid #eee; height: 50px;">
                <td style="text-align: center; color: #888;">${idx + 1}</td>
                <td style="color: #0088FF; font-weight: 600; padding-left: 10px;">${item.ProductID}</td>
                <td style="padding-left: 10px; font-weight: 500; color: #333;">${item.Name}</td>
                <td style="padding-left: 10px; color: #555;">${item.SupplierName || '---'}</td>
                <td style="text-align: center; color: #666;">${item.LeadTimeDays} ngày</td>
                <td style="text-align: center; font-weight: bold; color: ${item.CurrentStock <= item.MinStockLevel ? '#dc3545' : '#333'}; font-size: 14px;">${item.CurrentStock}</td>
                <td style="text-align: center; color: #555;">${item.MinStockLevel}</td>
                <td style="text-align: center; font-weight: bold; color: #0088FF;">${item.ReorderPoint}</td>
                <td style="text-align: center;">${badge}</td>
                <td style="text-align: center; font-weight: bold; color: #28a745; font-size: 14px;">${item.SuggestedOrderQty > 0 ? '+' + item.SuggestedOrderQty : '0'}</td>
                <td style="text-align: right; padding-right: 15px; font-weight: 500; color: #333;">${cost > 0 ? Number(cost).toLocaleString() + ' đ' : '---'}</td>
                <td style="text-align: center;">${btnAction}</td>
            </tr>
        `;
    });

    tbody.innerHTML = html;
}

// Chức năng 1-Click tạo đơn nhập hàng ngay từ gợi ý ROP
function chuyenNhanhSangNhapHang(productID, supplierID, qty, price) {
    chuyenView('nhaphang');
    moGiaoDienTaoPhieuNhap();

    // Tự động gán Nhà cung cấp
    const selSup = document.getElementById('nh_Supplier');
    if (selSup && supplierID) selSup.value = supplierID;

    // Tìm thông tin sản phẩm
    let spName = productID;
    let spUnit = 'Túi';
    let spCat = 'C01';
    let sp = layDanhSachSPPhang().find(x => x.ProductID === productID);
    if (sp) {
        spName = sp.Name;
        spUnit = sp.Unit || 'Túi';
    }

    duLieuNhapTam = [{
        ProductID: productID,
        ProductName: spName,
        Category: spCat,
        Unit: spUnit,
        Quantity: qty,
        UnitPrice: price * 0.75, // Giả định giá nhập sỉ khoảng 75% giá bán lẻ
        SubTotal: qty * (price * 0.75),
        IsValid: true
    }];

    renderBangTrichXuat(qty * (price * 0.75));
}
