// =============================================
// ĐIỀU HƯỚNG & QUẢN TRỊ TRẠNG THÁI HỆ THỐNG STOCKWISE
// =============================================

let danhSachSP = [];
let isEditMode = false;
let sanPhamDangKiem = null;
let danhSachNhapHang = [];

function chuyenView(viewName) {
    // 1. CHẮC CHẮN ẨN toàn bộ các giao diện (views)
    document.querySelectorAll('.view-section').forEach(el => {
        el.classList.remove('active');
        el.style.display = 'none';
    });

    // 2. Xóa active khỏi menu bên trái
    document.querySelectorAll('.sidebar-menu li').forEach(el => {
        el.classList.remove('active');
    });

    // 3. HIỂN THỊ view được chọn
    const targetView = document.getElementById('view-' + viewName);
    const targetMenu = document.getElementById('menu-' + viewName);

    if (targetView) {
        targetView.classList.add('active');
        targetView.style.display = 'block';
    }
    if (targetMenu) {
        targetMenu.classList.add('active');
    }

    // 4. Định tuyến logic tải dữ liệu theo từng tab
    if (viewName === 'dashboard') {
        document.getElementById('pageTitle').innerText = 'Tổng quan Kho hàng (Dashboard)';
        if (typeof loadDashboard === 'function') loadDashboard();
    } else if (viewName === 'sanpham') {
        document.getElementById('pageTitle').innerText = 'Danh sách Sản phẩm';
        if (typeof loadDanhSach === 'function') loadDanhSach();
    } else if (viewName === 'canhbao') {
        document.getElementById('pageTitle').innerText = 'Cảnh báo Tồn kho';
        if (typeof loadCanhBaoTonKho === 'function') loadCanhBaoTonKho();
    } else if (viewName === 'goiy') {
        document.getElementById('pageTitle').innerText = 'Gợi ý Bổ sung hàng (ROP)';
        if (typeof loadGoiYNhapHang === 'function') loadGoiYNhapHang();
    } else if (viewName === 'nhaphang') {
        document.getElementById('pageTitle').innerText = 'Quản lý Nhập kho (Inbound)';
        if (typeof loadBangDanhSachPhieuNhap === 'function') loadBangDanhSachPhieuNhap();
        if (typeof loadNhaCungCap === 'function') loadNhaCungCap();
    } else if (viewName === 'chuyenhang') {
        document.getElementById('pageTitle').innerText = 'Xuất & Chuyển hàng (Outbound)';
        if (typeof loadBangDanhSachPhieuChuyen === 'function') loadBangDanhSachPhieuChuyen();
    } else if (viewName === 'kiemhang') {
        document.getElementById('pageTitle').innerText = 'Kiểm hàng & Cân bằng tồn kho';
        if (typeof loadBangDanhSachPhieuKiem === 'function') loadBangDanhSachPhieuKiem();
    } else if (viewName === 'xnt') {
        document.getElementById('pageTitle').innerText = 'Báo cáo Xuất - Nhập - Tồn (XNT)';
        if (typeof loadBaoCaoXNT === 'function') loadBaoCaoXNT();
    } else if (viewName === 'abc') {
        document.getElementById('pageTitle').innerText = 'Báo cáo Phân tích ABC';
        if (typeof initABCView === 'function') {
            initABCView();
        } else if (typeof loadABCOutput === 'function') {
            loadABCOutput();
        }
    } else if (viewName === 'nhacungcap') {
        document.getElementById('pageTitle').innerText = 'Danh mục Nhà cung cấp';
        if (typeof loadDanhSachNhaCungCap === 'function') loadDanhSachNhaCungCap();
    }
}

function dongModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.style.display = 'none';
}

async function loadABCOutput() {
    const tbody = document.getElementById('bangABC');
    if (!tbody) return;

    try {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 20px; color:#888;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu phân tích ABC...</td></tr>`;

        const res = await fetch('http://localhost:3000/api/abc-analysis');
        if (!res.ok) throw new Error("Không thể tải báo cáo ABC");
        const data = await res.json();

        let html = '';
        data.forEach(item => {
            let badgeStyle = '';
            let note = '';
            if (item.ABC_Class === 'A') {
                badgeStyle = 'background: #ff4d4f; color: white;';
                note = 'Hàng giá trị cao nhất (Chiếm 80% vốn)';
            } else if (item.ABC_Class === 'B') {
                badgeStyle = 'background: #faad14; color: white;';
                note = 'Hàng giá trị trung bình (15% vốn)';
            } else {
                badgeStyle = 'background: #52c41a; color: white;';
                note = 'Hàng giá trị thấp (5% vốn)';
            }

            html += `
                <tr style="border-bottom: 1px solid #eee; height: 44px;">
                    <td style="color:#0088FF; font-weight:600; padding-left:10px;">${item.ProductID}</td>
                    <td style="padding-left:10px; font-weight:500; color:#333;">${item.Name}</td>
                    <td style="text-align: center; font-weight:bold;">${item.CurrentStock}</td>
                    <td style="text-align: right; font-weight: bold; padding-right:15px; color:#28a745;">${Number(item.TotalValue).toLocaleString()} đ</td>
                    <td style="text-align: center; font-weight:600;">${item.CumulativePercentage}%</td>
                    <td style="text-align: center;">
                        <span style="padding: 4px 12px; border-radius: 4px; font-weight: bold; ${badgeStyle}">${item.ABC_Class}</span>
                        <small style="display:block; color:#888; font-size:11px; margin-top:2px;">${note}</small>
                    </td>
                </tr>
            `;
        });
        tbody.innerHTML = html;
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 20px; color:red;">Lỗi tải dữ liệu: ${e.message}</td></tr>`;
    }
}