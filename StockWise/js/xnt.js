// =============================================
// BÁO CÁO XUẤT - NHẬP - TỒN (XNT) TỔNG HỢP & XUẤT EXCEL
// =============================================

let duLieuXNT = [];

async function loadBaoCaoXNT() {
    const tbody = document.getElementById('bangXNT');
    if (!tbody) return;

    try {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 25px; color:#888;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tổng hợp dữ liệu Nhập - Xuất - Tồn từ CSDL...</td></tr>`;

        const res = await fetch('http://localhost:3000/api/baocao/xnt');
        if (!res.ok) throw new Error("Không thể tải báo cáo XNT");

        duLieuXNT = await res.json();
        renderBangXNT();
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 20px; color:red;">Lỗi tải báo cáo: ${e.message}</td></tr>`;
    }
}

function renderBangXNT() {
    const tbody = document.getElementById('bangXNT');
    if (!tbody) return;

    let tongTonDau = 0;
    let tongNhap = 0;
    let tongXuat = 0;
    let tongTonCuoi = 0;
    let tongGiaTri = 0;

    let html = '';
    duLieuXNT.forEach((item, idx) => {
        tongTonDau += item.InitialStock || 0;
        tongNhap += item.TotalImported || 0;
        tongXuat += item.TotalExported || 0;
        tongTonCuoi += item.CurrentStock || 0;
        tongGiaTri += item.TotalInventoryValue || 0;

        html += `
            <tr style="border-bottom: 1px solid #eee; height: 44px;">
                <td style="text-align: center; color: #888;">${idx + 1}</td>
                <td style="color: #0088FF; font-weight: 600; padding-left: 10px;">${item.ProductID}</td>
                <td style="padding-left: 10px; font-weight: 500; color: #333;">${item.Name}</td>
                <td style="text-align: center; color: #666;">${item.Unit || 'Túi'}</td>
                <td style="text-align: center; color: #555;">${item.InitialStock || 0}</td>
                <td style="text-align: center; color: #0088FF; font-weight: bold;">${item.TotalImported || 0}</td>
                <td style="text-align: center; color: #28a745; font-weight: bold;">${item.TotalExported || 0}</td>
                <td style="text-align: center; font-weight: bold; color: ${item.CurrentStock <= 5 ? '#dc3545' : '#333'}; font-size: 14px;">${item.CurrentStock || 0}</td>
                <td style="text-align: right; padding-right: 15px;">${Number(item.Price || 0).toLocaleString('vi-VN')} đ</td>
                <td style="text-align: right; padding-right: 15px; font-weight: bold; color: #28a745;">${Number(item.TotalInventoryValue || 0).toLocaleString('vi-VN')} đ</td>
            </tr>
        `;
    });

    tbody.innerHTML = html;

    // Cập nhật dòng tổng kết
    const elDau = document.getElementById('xnt_TongTonDau');
    const elNhap = document.getElementById('xnt_TongNhap');
    const elXuat = document.getElementById('xnt_TongXuat');
    const elCuoi = document.getElementById('xnt_TongTonCuoi');
    const elGiaTri = document.getElementById('xnt_TongGiaTri');

    if (elDau) elDau.innerText = tongTonDau;
    if (elNhap) elNhap.innerText = tongNhap;
    if (elXuat) elXuat.innerText = tongXuat;
    if (elCuoi) elCuoi.innerText = tongTonCuoi;
    if (elGiaTri) elGiaTri.innerText = Number(tongGiaTri).toLocaleString('vi-VN') + ' đ';
}

// Xuất file Excel Báo cáo XNT
function xuatExcelBaoCaoXNT() {
    if (!duLieuXNT || duLieuXNT.length === 0) {
        alert("Chưa có dữ liệu để xuất file!");
        return;
    }

    const exportData = duLieuXNT.map((item, index) => ({
        "STT": index + 1,
        "Mã Sản Phẩm": item.ProductID,
        "Tên Sản Phẩm": item.Name,
        "Đơn Vị": item.Unit || 'Túi',
        "Tồn Đầu Kỳ": item.InitialStock || 0,
        "Nhập Trong Kỳ": item.TotalImported || 0,
        "Xuất Trong Kỳ": item.TotalExported || 0,
        "Tồn Cuối Kỳ": item.CurrentStock || 0,
        "Đơn Giá (VND)": item.Price || 0,
        "Tổng Giá Trị Tồn (VND)": item.TotalInventoryValue || 0
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "BaoCao_XNT");

    const now = new Date();
    const fileName = `Bao_Cao_Xuat_Nhap_Ton_${now.getDate()}_${now.getMonth() + 1}_${now.getFullYear()}.xlsx`;
    XLSX.writeFile(wb, fileName);
}
