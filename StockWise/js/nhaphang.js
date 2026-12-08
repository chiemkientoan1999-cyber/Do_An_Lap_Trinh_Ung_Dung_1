// =============================================
// QUẢN LÝ NHẬP HÀNG - KẾT NỐI API SQL SERVER THẬT
// =============================================

let danhSachNhaCungCap = [];
let duLieuNhapTam = [];
let currentSupplierID = '';
let danhSachPhieuNhap = [];

// Tải danh sách nhà cung cấp từ SQL Server
async function loadNhaCungCap() {
    try {
        const res = await fetch('http://localhost:3000/api/nhacungcap');
        if (res.ok) {
            danhSachNhaCungCap = await res.json();
            const select = document.getElementById('nh_Supplier');
            if (select) {
                let html = '<option value="">-- Chọn hoặc để AI tự động nhận diện Hãng --</option>';
                danhSachNhaCungCap.forEach(sup => {
                    html += `<option value="${sup.SupplierID}">${sup.SupplierName} (Giao: ${sup.LeadTimeDays || 3} ngày)</option>`;
                });
                select.innerHTML = html;
            }
        }
    } catch (e) {
        console.error("Lỗi tải nhà cung cấp:", e);
    }
}

// Tải danh sách phiếu nhập kho từ SQL Server
async function loadBangDanhSachPhieuNhap() {
    const tbody = document.getElementById('bangDanhSachPhieuNhap');
    if (!tbody) return;

    try {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding: 25px; color:#64748b;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải danh sách phiếu nhập kho...</td></tr>`;
        const res = await fetch('http://localhost:3000/api/nhaphang');
        if (!res.ok) throw new Error("Không thể tải danh sách phiếu nhập");

        danhSachPhieuNhap = await res.json();
        renderBangPhieuNhap(danhSachPhieuNhap);
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding: 25px; color:#ef4444;">Lỗi tải dữ liệu: ${e.message}</td></tr>`;
    }
}

function locDanhSachPhieuNhap() {
    const input = document.getElementById('nh_SearchPhieuNhap');
    const kw = input ? input.value.trim().toLowerCase() : '';
    if (!kw) {
        renderBangPhieuNhap(danhSachPhieuNhap);
        return;
    }

    const filtered = danhSachPhieuNhap.filter(p => {
        const idMatch = (p.ID || '').toLowerCase().includes(kw);
        const supMatch = (p.Supplier || '').toLowerCase().includes(kw);
        const itemMatch = p.Items && p.Items.some(i => 
            (i.ProductName || '').toLowerCase().includes(kw) || 
            (i.ProductID || '').toLowerCase().includes(kw)
        );
        return idMatch || supMatch || itemMatch;
    });

    renderBangPhieuNhap(filtered);
}

function renderBangPhieuNhap(list) {
    const tbody = document.getElementById('bangDanhSachPhieuNhap');
    if (!tbody) return;

    if (!list || list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding: 40px; color:#64748b;">
            <i class="fa-solid fa-box-open" style="font-size: 36px; color:#cbd5e1; margin-bottom: 8px; display:block;"></i>
            Chưa có phiếu nhập hàng nào phù hợp với tìm kiếm.
        </td></tr>`;
        return;
    }

    let html = '';
    list.forEach((p, idx) => {
        const dateStr = p.Date ? new Date(p.Date).toLocaleString('vi-VN') : '---';
        const totalQty = p.TotalQty || 0;
        const totalAmount = Number(p.TotalAmount || 0).toLocaleString('vi-VN');
        const items = p.Items || [];

        // Preview các sản phẩm bên trong phiếu nhập (thumbnail + tên vắn tắt)
        let itemsPreviewHtml = '';
        if (items.length > 0) {
            const firstTwo = items.slice(0, 2);
            itemsPreviewHtml = firstTwo.map(i => {
                const img = i.ImagePath 
                    ? `<img src="${i.ImagePath}" width="24" height="24" style="object-fit:cover; border-radius:4px; border:1px solid #e2e8f0; vertical-align:middle;">`
                    : `<span style="width:24px; height:24px; background:#f1f5f9; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; color:#94a3b8; font-size:10px;"><i class="fa-solid fa-box"></i></span>`;
                return `<div style="display:flex; align-items:center; gap:6px; font-size:12px; color:#334155; margin-bottom:2px;">
                    ${img}
                    <span style="font-weight:500; max-width:210px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${i.ProductName || i.ProductID}</span>
                    <span style="color:#0088FF; font-weight:700;">x${i.Quantity}</span>
                </div>`;
            }).join('');

            if (items.length > 2) {
                itemsPreviewHtml += `<div style="font-size:11px; color:#64748b; font-style:italic;">+ ${items.length - 2} sản phẩm khác...</div>`;
            }
        } else {
            itemsPreviewHtml = `<span style="color:#94a3b8; font-style:italic; font-size:12px;">Chưa có chi tiết</span>`;
        }

        // Sub-table chi tiết khi mở rộng
        let subTableRows = '';
        if (items.length > 0) {
            subTableRows = items.map((item, iIdx) => {
                const imgTag = item.ImagePath 
                    ? `<img src="${item.ImagePath}" width="34" height="34" style="object-fit:cover; border-radius:4px; border:1px solid #e2e8f0;">`
                    : `<div style="width:34px; height:34px; background:#f1f5f9; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; color:#94a3b8;"><i class="fa-solid fa-box"></i></div>`;
                return `
                    <tr style="border-bottom: 1px solid #f1f5f9; height: 42px; background: white;">
                        <td style="text-align: center; color: #64748b; font-size: 12px;">${iIdx + 1}</td>
                        <td style="padding-left: 12px; font-weight: 700; color: #0088FF; font-size: 12.5px;">${item.ProductID}</td>
                        <td style="text-align: center;">${imgTag}</td>
                        <td style="padding-left: 10px; font-weight: 600; color: #1e293b; font-size: 13px;">${item.ProductName || item.ProductID}</td>
                        <td style="text-align: center; color: #64748b; font-size: 12px;">${item.Unit || 'Túi'}</td>
                        <td style="text-align: center; font-weight: 700; color: #0088FF; font-size: 13px;">${item.Quantity}</td>
                        <td style="text-align: right; padding-right: 15px; color: #475569; font-size: 12.5px;">${Number(item.UnitPrice).toLocaleString('vi-VN')} đ</td>
                        <td style="text-align: right; padding-right: 15px; font-weight: 700; color: #16a34a; font-size: 13px;">${Number(item.SubTotal || item.Quantity * item.UnitPrice).toLocaleString('vi-VN')} đ</td>
                    </tr>
                `;
            }).join('');
        }

        html += `
            <tr style="border-bottom: 1px solid #f1f5f9; height: 58px; transition: background 0.15s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='white'">
                <td style="text-align: center; color: #64748b; font-weight: 500;">${idx + 1}</td>
                <td style="padding-left: 12px;">
                    <a href="javascript:void(0)" onclick="toggleXemChiTietSanPhamPhieuNhap('${p.ID}')" style="color:#0088FF; font-weight:700; text-decoration:none; font-size:13.5px; display:inline-flex; align-items:center; gap:5px;">
                        <i class="fa-solid fa-file-invoice"></i> ${p.ID}
                    </a>
                </td>
                <td style="padding-left: 12px;">
                    <div style="font-weight: 700; color: #1e293b; font-size: 13.5px;">${p.Supplier || 'Nhà cung cấp'}</div>
                    <div style="display:inline-flex; align-items:center; gap:4px; color:#0088FF; font-size:11.5px; margin-top:2px; font-weight:500;">
                        <i class="fa-solid fa-truck-ramp-box"></i> Chuyển đến Kho Tổng (412 NTL)
                    </div>
                </td>
                <td style="padding-left: 12px; padding-top: 8px; padding-bottom: 8px;">
                    ${itemsPreviewHtml}
                    <button type="button" onclick="toggleXemChiTietSanPhamPhieuNhap('${p.ID}')" style="margin-top: 4px; border: 1px solid #bae0ff; background: #f0f7ff; color: #0088FF; border-radius: 4px; padding: 2px 8px; font-size: 11.5px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">
                        <i class="fa-solid fa-chevron-down" id="icon-toggle-${p.ID}"></i> Xem chi tiết (${items.length} SP)
                    </button>
                </td>
                <td style="padding-left: 12px; color: #475569; font-size: 12.5px;">${dateStr}</td>
                <td style="text-align: center; font-weight: 800; color: #1e293b; font-size: 13.5px;">${totalQty}</td>
                <td style="text-align: right; padding-right: 18px; font-weight: 800; color: #16a34a; font-size: 13.5px;">${totalAmount} đ</td>
                <td style="text-align: center;">
                    <span style="display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; padding: 5px 14px; border-radius: 20px; font-size: 12.5px; font-weight: 600; background: #e6f7ed; color: #16a34a; border: 1px solid #b7eb8f; box-shadow: 0 1px 2px rgba(0,0,0,0.03);">
                        <i class="fa-solid fa-circle-check"></i> ${p.Status || 'Hoàn thành'}
                    </span>
                </td>
                <td style="text-align: center;">
                    <button onclick="xemChiTietPhieuNhap('${p.ID}')" style="background: white; border: 1px solid #cbd5e0; color: #334155; padding: 5px 12px; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 500; display: inline-flex; align-items: center; gap: 4px;" title="Xem phiếu hóa đơn chi tiết">
                        <i class="fa-solid fa-eye" style="color: #0088FF;"></i> Chi tiết
                    </button>
                </td>
            </tr>

            <!-- DÒNG MỞ RỘNG (ACCORDION) HIỂN THỊ CÁC SẢN PHẨM NHÃN HÀNG CHUYỂN ĐẾN KHO TỔNG -->
            <tr id="nh-detail-row-${p.ID}" style="display: none; background: #f8fafc;">
                <td colspan="9" style="padding: 12px 20px 18px 45px; border-bottom: 2px solid #e2e8f0;">
                    <div style="background: white; border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; box-shadow: 0 2px 6px rgba(0,0,0,0.04);">
                        <div style="padding: 10px 16px; background: #f1f5f9; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
                            <div style="font-weight: 600; color: #1e293b; font-size: 13px; display: flex; align-items: center; gap: 8px;">
                                <i class="fa-solid fa-boxes-stacked" style="color: #0088FF;"></i>
                                Danh sách các sản phẩm do nhãn hàng <b style="color: #0088FF;">${p.Supplier}</b> chuyển đến Kho Tổng trong phiếu <b>${p.ID}</b>
                            </div>
                            <div style="font-size: 12px; color: #64748b;">
                                Ghi chú: <b>${p.Note || 'Nhập hàng định kỳ'}</b>
                            </div>
                        </div>
                        <table style="width: 100%; border-collapse: collapse; font-size: 12.5px;">
                            <thead>
                                <tr style="background: #fafafa; border-bottom: 1px solid #e2e8f0; height: 36px; color: #475569;">
                                    <th style="width: 45px; text-align: center;">STT</th>
                                    <th style="width: 110px; text-align: left; padding-left: 12px;">Mã SKU</th>
                                    <th style="width: 50px; text-align: center;">Ảnh</th>
                                    <th style="text-align: left; padding-left: 10px;">Tên sản phẩm</th>
                                    <th style="width: 80px; text-align: center;">ĐVT</th>
                                    <th style="width: 110px; text-align: center;">Số lượng nhận</th>
                                    <th style="width: 140px; text-align: right; padding-right: 15px;">Đơn giá nhập</th>
                                    <th style="width: 150px; text-align: right; padding-right: 15px;">Thành tiền</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${subTableRows}
                            </tbody>
                            <tfoot>
                                <tr style="background: #f8fafc; font-weight: 700; height: 40px; border-top: 1px solid #e2e8f0;">
                                    <td colspan="5" style="text-align: right; padding-right: 15px; color: #334155;">Tổng cộng (${items.length} sản phẩm):</td>
                                    <td style="text-align: center; color: #0088FF; font-size: 13.5px;">${p.TotalQty}</td>
                                    <td></td>
                                    <td style="text-align: right; padding-right: 15px; color: #16a34a; font-size: 13.5px;">${totalAmount} đ</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </td>
            </tr>
        `;
    });

    tbody.innerHTML = html;
}

function toggleXemChiTietSanPhamPhieuNhap(id) {
    const row = document.getElementById(`nh-detail-row-${id}`);
    const icon = document.getElementById(`icon-toggle-${id}`);
    if (!row) return;

    if (row.style.display === 'none' || !row.style.display) {
        row.style.display = 'table-row';
        if (icon) {
            icon.classList.remove('fa-chevron-down');
            icon.classList.add('fa-chevron-up');
        }
    } else {
        row.style.display = 'none';
        if (icon) {
            icon.classList.remove('fa-chevron-up');
            icon.classList.add('fa-chevron-down');
        }
    }
}

function moGiaoDienTaoPhieuNhap() {
    document.getElementById('nh_SubViewList').style.display = 'none';
    document.getElementById('nh_SubViewCreate').style.display = 'block';
    document.getElementById('ketQuaTrichXuat').style.display = 'none';
    duLieuNhapTam = [];
}

function quayLaiDanhSachPhieuNhap() {
    document.getElementById('nh_SubViewCreate').style.display = 'none';
    document.getElementById('nh_SubViewList').style.display = 'block';
    loadBangDanhSachPhieuNhap();
}

// AI Phân loại sản phẩm thông minh
function tuDongPhanLoaiSanPham(tenSanPham) {
    const nameLower = tenSanPham.toLowerCase();
    if (nameLower.includes('hạt') || nameLower.includes('pate') || nameLower.includes('thức ăn')) return 'C01';
    if (nameLower.includes('cát') || nameLower.includes('vệ sinh')) return 'C02';
    if (nameLower.includes('vòng cổ') || nameLower.includes('đồ chơi') || nameLower.includes('khay')) return 'C03';
    return 'C01';
}

// Đọc file Excel thông minh (SheetJS)
function xuLyFilePhieuNhap() {
    const fileInput = document.getElementById('filePhieuNhap');
    const selectSupplier = document.getElementById('nh_Supplier');

    if (!fileInput || !fileInput.files.length) {
        alert('Vui lòng chọn file Excel phiếu nhập hàng!');
        return;
    }

    const file = fileInput.files[0];
    const fileName = file.name;

    // Tự động nhận diện Hãng cung cấp dựa trên tên file
    let foundSupplier = danhSachNhaCungCap.find(sup =>
        fileName.toLowerCase().replace(/\s+/g, '').includes((sup.SupplierName || '').toLowerCase().replace(/\s+/g, ''))
    );
    if (foundSupplier && selectSupplier) {
        selectSupplier.value = foundSupplier.SupplierID;
        currentSupplierID = foundSupplier.SupplierID;
    }

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const worksheet = workbook.Sheets[workbook.SheetNames[0]];
            const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });

            if (rawRows.length === 0) return alert('File Excel không có dữ liệu!');

            let headerRowIndex = -1;
            let colMap = { pid: -1, name: -1, category: -1, qty: -1, price: -1, unit: -1 };

            for (let r = 0; r < rawRows.length; r++) {
                const rowArr = rawRows[r];
                for (let c = 0; c < rowArr.length; c++) {
                    const cellStr = String(rowArr[c]).replace(/\n/g, ' ').trim().toLowerCase();
                    if (['productid', 'sku', 'mã sp', 'mã sản phẩm'].includes(cellStr)) colMap.pid = c;
                    if (['productname', 'tên sản phẩm', 'tên sp', 'name'].includes(cellStr)) colMap.name = c;
                    if (['category', 'loại', 'danh mục'].includes(cellStr)) colMap.category = c;
                    if (['quantity', 'số lượng', 'sl', 'qty'].includes(cellStr)) colMap.qty = c;
                    if (['unitprice', 'đơn giá', 'giá nhập', 'price'].includes(cellStr)) colMap.price = c;
                    if (['unit', 'đơn vị', 'đvt'].includes(cellStr)) colMap.unit = c;
                }
                if (colMap.pid !== -1 && colMap.qty !== -1) {
                    headerRowIndex = r;
                    break;
                }
            }

            if (headerRowIndex === -1) {
                return alert('File Excel không hợp lệ! Bảng cần có cột: ProductID (Mã SP), Quantity (Số lượng), UnitPrice (Đơn giá).');
            }

            duLieuNhapTam = [];
            let totalAmount = 0;

            for (let r = headerRowIndex + 1; r < rawRows.length; r++) {
                const rowArr = rawRows[r];
                if (!rowArr || !rowArr[colMap.pid]) continue;

                const pid = String(rowArr[colMap.pid]).trim();
                const qty = parseInt(rowArr[colMap.qty]) || 0;
                const price = parseFloat(rowArr[colMap.price]) || 0;
                const unit = colMap.unit !== -1 ? String(rowArr[colMap.unit]).trim() : 'Túi';
                const subtotal = qty * price;
                let productName = (colMap.name !== -1 && rowArr[colMap.name]) ? String(rowArr[colMap.name]).trim() : ("Sản phẩm " + pid);
                let productCategory = (colMap.category !== -1 && rowArr[colMap.category]) ? String(rowArr[colMap.category]).trim() : tuDongPhanLoaiSanPham(productName);

                if (pid && qty > 0) {
                    totalAmount += subtotal;
                    let isValid = false;
                    if (typeof danhSachNhomSanPham !== 'undefined') {
                        for (let group of danhSachNhomSanPham) {
                            if (group.Variants && group.Variants.some(v => v.ProductID === pid)) {
                                isValid = true;
                                break;
                            }
                        }
                    }
                    duLieuNhapTam.push({
                        ProductID: pid,
                        ProductName: productName,
                        Category: productCategory,
                        Unit: unit,
                        Quantity: qty,
                        UnitPrice: price,
                        SubTotal: subtotal,
                        IsValid: isValid
                    });
                }
            }

            renderBangTrichXuat(totalAmount);
        } catch (err) {
            console.error("Lỗi đọc Excel:", err);
            alert("Lỗi khi đọc file Excel: " + err.message);
        }
    };
    reader.readAsArrayBuffer(file);
}

function renderBangTrichXuat(totalAmount) {
    const tbody = document.getElementById('bangTrichXuat');
    let html = '';
    duLieuNhapTam.forEach((item, index) => {
        html += `
            <tr style="border-bottom: 1px solid #eee; height: 40px;">
                <td style="text-align: center;">${index + 1}</td>
                <td style="font-weight: 600; color: #0088FF; padding-left: 10px;">${item.ProductID}</td>
                <td style="padding-left: 10px;">${item.ProductName}</td>
                <td style="padding-left: 10px; color: #555;">${item.Category}</td>
                <td style="text-align: center; font-weight: bold;">${item.Quantity}</td>
                <td style="text-align: right; padding-right: 20px;">${Number(item.UnitPrice).toLocaleString()} đ</td>
                <td style="text-align: right; font-weight: bold; padding-right: 20px; color: #28a745;">${Number(item.SubTotal).toLocaleString()} đ</td>
                <td style="text-align: center; color: ${item.IsValid ? '#28a745' : '#fa8c16'};">
                    <i class="fa-solid ${item.IsValid ? 'fa-circle-check' : 'fa-plus-circle'}"></i> ${item.IsValid ? 'Đã có' : 'Thêm mới'}
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
    document.getElementById('nh_TotalAmount').innerText = Number(totalAmount).toLocaleString('vi-VN') + ' đ';
    document.getElementById('ketQuaTrichXuat').style.display = 'flex';
}

// LƯU PHIẾU NHẬP TRỰC TIẾP XUỐNG SQL SERVER (Kèm Transaction & Trigger)
async function xacNhanLuuKho() {
    if (duLieuNhapTam.length === 0) return alert("Chưa có dữ liệu hàng hóa để nhập!");

    const selectSupplier = document.getElementById('nh_Supplier');
    const supplierID = selectSupplier ? selectSupplier.value : '';

    if (!supplierID) {
        if (!confirm("Bạn chưa chọn Nhà cung cấp. Bạn có muốn tiếp tục lưu không?")) return;
    }

    const payload = {
        InboundID: 'PON' + Math.floor(10000 + Math.random() * 90000),
        SupplierID: supplierID || 'S01',
        UserID: 'U01',
        Note: `Nhập kho từ file Excel (${duLieuNhapTam.length} mặt hàng)`,
        Details: duLieuNhapTam
    };

    try {
        const res = await fetch('http://localhost:3000/api/nhaphang', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res.ok) {
            const data = await res.json();
            alert(`🎉 ${data.message}\nMã phiếu nhập: ${data.InboundID}\nTồn kho đã được cập nhật tự động vào CSDL!`);

            // Refresh lại danh sách sản phẩm và cảnh báo
            if (typeof loadCacThuocTinhMoi === 'function') await loadCacThuocTinhMoi();

            quayLaiDanhSachPhieuNhap();
        } else {
            const err = await res.text();
            alert("Lỗi máy chủ khi lưu phiếu nhập: " + err);
        }
    } catch (e) {
        console.error("Lỗi khi gửi API nhập hàng:", e);
        alert("Không thể kết nối đến máy chủ Backend!");
    }
}

// Modal Xem Chi Tiết Phiếu Nhập Thật từ SQL Server
async function xemChiTietPhieuNhap(id) {
    try {
        const res = await fetch(`http://localhost:3000/api/nhaphang/${id}`);
        if (!res.ok) throw new Error("Không tìm thấy chi tiết phiếu nhập");
        const phieu = await res.json();

        let modal = document.getElementById('modalChiTietPhieuNhap');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modalChiTietPhieuNhap';
            modal.style.cssText = 'display:none; position:fixed; z-index:9999; left:0; top:0; width:100%; height:100%; background:rgba(0,0,0,0.5);';
            document.body.appendChild(modal);
        }

        let itemsHtml = '';
        let totalAmount = 0;
        let totalQty = 0;
        if (phieu.Items && phieu.Items.length > 0) {
            itemsHtml = phieu.Items.map((item, index) => {
                const subTotal = (item.Quantity * item.UnitPrice);
                totalAmount += subTotal;
                totalQty += item.Quantity;
                const imgTag = item.ImagePath 
                    ? `<img src="${item.ImagePath}" width="36" height="36" style="object-fit:cover; border-radius:4px; border:1px solid #e2e8f0; vertical-align:middle; margin-right:8px;">`
                    : `<span style="width:36px; height:36px; background:#f1f5f9; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; color:#94a3b8; margin-right:8px; vertical-align:middle;"><i class="fa-solid fa-box"></i></span>`;
                return `
                    <tr style="border-bottom: 1px solid #f1f5f9; height: 46px;">
                        <td style="text-align: center; color:#64748b; font-size:12px;">${index + 1}</td>
                        <td style="color: #0088FF; font-weight:700; padding-left:10px; font-size:12.5px;">${item.ProductID}</td>
                        <td style="padding-left:10px; font-weight:600; color:#1e293b;">
                            ${imgTag}
                            <span>${item.ProductName || item.ProductID}</span>
                        </td>
                        <td style="text-align: center; font-weight: 700; color:#0088FF; font-size:13px;">${item.Quantity}</td>
                        <td style="text-align: right; padding-right:15px; color:#475569;">${Number(item.UnitPrice).toLocaleString('vi-VN')} đ</td>
                        <td style="text-align: right; font-weight:700; color:#16a34a; padding-right:15px; font-size:13px;">${Number(subTotal).toLocaleString('vi-VN')} đ</td>
                    </tr>
                `;
            }).join('');
        } else {
            itemsHtml = `<tr><td colspan="6" style="text-align:center; padding: 25px; color:#888;">Không có chi tiết sản phẩm</td></tr>`;
        }

        const dateStr = phieu.InboundDate ? new Date(phieu.InboundDate).toLocaleString('vi-VN') : '---';

        modal.innerHTML = `
            <div style="background: white; width: 850px; max-width: 95vw; margin: 50px auto; border-radius: 8px; overflow: hidden; box-shadow: 0 8px 30px rgba(0,0,0,0.25);">
                <div style="padding: 16px 20px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; background: #f8fafc;">
                    <h3 style="margin: 0; font-size: 16px; font-weight:700; color:#1e293b; display: flex; align-items: center; gap: 8px;">
                        <i class="fa-solid fa-file-invoice" style="color: #0088FF;"></i> Chi tiết phiếu nhập kho: <span style="color:#0088FF;">${phieu.InboundID}</span>
                    </h3>
                    <span onclick="document.getElementById('modalChiTietPhieuNhap').style.display='none'" style="font-size: 24px; cursor: pointer; color:#888; line-height: 1;">&times;</span>
                </div>
                <div style="padding: 20px;">
                    <div style="margin-bottom: 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; background: #f8fafc; padding: 15px 18px; border: 1px solid #e2e8f0; border-radius:6px; font-size:13px;">
                        <div><strong>Nhãn hàng / NCC chuyển đến:</strong> <span style="color:#1e293b; font-weight:600;">${phieu.SupplierName || '---'}</span></div>
                        <div><strong>Điểm tiếp nhận:</strong> <span style="color:#0088FF; font-weight:600;"><i class="fa-solid fa-warehouse"></i> Kho Tổng StockWise (412 NTL)</span></div>
                        <div><strong>Thời gian nhập kho:</strong> ${dateStr}</div>
                        <div><strong>Trạng thái:</strong> <span style="display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; padding: 3px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; background: #e6f7ed; color: #16a34a; border: 1px solid #b7eb8f;"><i class="fa-solid fa-circle-check"></i> ${phieu.Status || 'Hoàn thành'}</span></div>
                        <div style="grid-column: span 2;"><strong>Ghi chú:</strong> <span style="color: #64748b;">${phieu.Note || 'Nhập hàng định kỳ từ nhãn hàng'}</span></div>
                    </div>

                    <div style="font-weight: 600; color: #334155; margin-bottom: 8px; font-size: 13.5px; display: flex; align-items: center; gap: 6px;">
                        <i class="fa-solid fa-boxes-packing" style="color: #0088FF;"></i> Danh sách các sản phẩm trong phiếu nhập:
                    </div>

                    <div style="max-height: 320px; overflow-y:auto; border: 1px solid #e2e8f0; border-radius:6px;">
                        <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                            <thead style="background: #f1f5f9; position: sticky; top: 0; z-index: 1;">
                                <tr style="height: 38px; color: #475569;">
                                    <th style="width: 45px; text-align: center;">STT</th>
                                    <th style="width: 110px; text-align:left; padding-left:10px;">Mã SKU</th>
                                    <th style="text-align:left; padding-left:10px;">Tên sản phẩm</th>
                                    <th style="width: 90px; text-align: center;">Số lượng</th>
                                    <th style="width: 130px; text-align: right; padding-right:15px;">Đơn giá</th>
                                    <th style="width: 150px; text-align: right; padding-right:15px;">Thành tiền</th>
                                </tr>
                            </thead>
                            <tbody>${itemsHtml}</tbody>
                            <tfoot style="background: #f8fafc; font-weight: 700; height: 38px; border-top: 1px solid #e2e8f0;">
                                <tr>
                                    <td colspan="3" style="text-align: right; padding-right: 15px; color: #334155;">Tổng cộng (${phieu.Items ? phieu.Items.length : 0} SP):</td>
                                    <td style="text-align: center; color: #0088FF; font-size: 13.5px;">${totalQty}</td>
                                    <td></td>
                                    <td style="text-align: right; padding-right: 15px; color: #16a34a; font-size: 14px;">${Number(totalAmount).toLocaleString('vi-VN')} đ</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>
                <div style="padding: 12px 20px; text-align: right; background: #fafafa; border-top: 1px solid #eee;">
                    <button onclick="document.getElementById('modalChiTietPhieuNhap').style.display='none'" style="padding: 8px 24px; border: 1px solid #0088FF; color: #0088FF; background: white; border-radius: 4px; font-weight:600; cursor: pointer;">Đóng</button>
                </div>
            </div>
        `;
        modal.style.display = 'block';
    } catch (e) {
        alert("Lỗi khi tải chi tiết phiếu nhập: " + e.message);
    }
}