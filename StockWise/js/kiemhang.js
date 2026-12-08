// =============================================
// QUẢN LÝ KIỂM HÀNG & CÂN BẰNG TỒN KHO - KẾT NỐI API SQL SERVER THẬT
// =============================================

let danhSachKiemHang = [];
let currentTabAudit = 'all';
let danhSachPhieuKiem = [];

// Lấy danh sách sản phẩm phẳng từ bộ nhớ catalog SQL Server
function layDanhSachSPPhangKiemHang() {
    let flatList = [];
    if (typeof danhSachNhomSanPham !== 'undefined' && Array.isArray(danhSachNhomSanPham)) {
        danhSachNhomSanPham.forEach(group => {
            if (group.Variants && Array.isArray(group.Variants)) {
                group.Variants.forEach(v => {
                    flatList.push({
                        ...v,
                        Name: group.GroupName + (v.Flavor && v.Flavor !== 'Tiêu chuẩn' ? ` - ${v.Flavor}` : '')
                    });
                });
            }
        });
    }
    return flatList;
}

// Tải danh sách các phiếu kiểm kê từ SQL Server
async function loadBangDanhSachPhieuKiem() {
    const tbody = document.getElementById('bangDanhSachPhieuKiem');
    if (!tbody) return;

    try {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding: 20px; color:#888;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu kiểm kê từ CSDL...</td></tr>`;
        const res = await fetch('http://localhost:3000/api/kiemhang');
        if (!res.ok) throw new Error("Không thể tải danh sách phiếu kiểm");

        danhSachPhieuKiem = await res.json();

        if (danhSachPhieuKiem.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding: 30px; color:#888;">Chưa có phiếu kiểm hàng nào. Hãy tạo phiếu kiểm kê đầu tiên!</td></tr>`;
            return;
        }

        let html = '';
        danhSachPhieuKiem.forEach(item => {
            const createdStr = item.CreatedDate ? new Date(item.CreatedDate).toLocaleString('vi-VN') : '---';
            const balancedStr = item.BalancedDate ? new Date(item.BalancedDate).toLocaleString('vi-VN') : '---';

            html += `
                <tr style="border-bottom: 1px solid #f0f0f0; height: 48px;">
                    <td style="text-align: center; color: #0088FF; cursor: pointer;" onclick="xemChiTietPhieuKiem('${item.ID}')" title="Xem chi tiết">
                        <i class="fa-solid fa-angles-right"></i>
                    </td>
                    <td style="text-align: center;"><input type="checkbox"></td>
                    <td style="padding: 0 10px;">
                        <a style="color: #0088FF; font-weight: 600; text-decoration: none;" href="javascript:void(0)" onclick="xemChiTietPhieuKiem('${item.ID}')">${item.ID}</a>
                    </td>
                    <td style="text-align: center;">
                        <span style="padding: 4px 12px; border-radius: 12px; font-size: 12px; background: #e6f7ed; color: #28a745; border: 1px solid #b7eb8f; font-weight: 500; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;">${item.Status || 'Đã cân bằng'}</span>
                    </td>
                    <td style="padding: 0 10px; color: #555;">${createdStr}</td>
                    <td style="padding: 0 10px; color: #555;">${balancedStr}</td>
                    <td style="padding: 0 10px; color: #333;">${item.Creator || 'Toàn Chiêm'}</td>
                    <td style="padding: 0 10px; color: #333;">${item.Checker || 'Toàn Chiêm'}</td>
                    <td style="padding: 0 10px; color: #333; font-weight:500;">${item.Balancer || 'Quản lý kho'}</td>
                </tr>
            `;
        });
        tbody.innerHTML = html;
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding: 20px; color:red;">Lỗi tải dữ liệu: ${e.message}</td></tr>`;
    }
}

// Modal xem chi tiết phiếu kiểm từ SQL Server
async function xemChiTietPhieuKiem(id) {
    try {
        const res = await fetch(`http://localhost:3000/api/kiemhang/${id}`);
        if (!res.ok) throw new Error("Không tìm thấy chi tiết phiếu kiểm kê");
        const phieu = await res.json();

        let modal = document.getElementById('modalChiTietPhieuKiem');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modalChiTietPhieuKiem';
            modal.style.cssText = 'display:none; position:fixed; z-index:9999; left:0; top:0; width:100%; height:100%; background:rgba(0,0,0,0.5);';
            document.body.appendChild(modal);
        }

        let itemsHtml = '';
        if (phieu.Items && phieu.Items.length > 0) {
            itemsHtml = phieu.Items.map((item, index) => {
                const actual = item.ActualStock !== null ? item.ActualStock : '-';
                const diff = item.DiffQuantity !== undefined ? item.DiffQuantity : (item.ActualStock - item.SystemStock);
                const diffColor = diff === 0 ? '#333' : (diff < 0 ? '#dc3545' : '#28a745');
                const diffSign = diff > 0 ? `+${diff}` : diff;
                return `
                    <tr style="border-bottom: 1px solid #eee; height: 40px;">
                        <td style="text-align: center; color:#666;">${index + 1}</td>
                        <td style="color: #0088FF; font-weight:600; padding-left:10px;">${item.ProductID}</td>
                        <td style="padding-left:10px;">${item.Name || item.ProductID}</td>
                        <td style="text-align: center;">${item.SystemStock}</td>
                        <td style="text-align: center; font-weight:bold;">${actual}</td>
                        <td style="text-align: center; font-weight:bold; color:${diffColor}">${diffSign}</td>
                        <td style="text-align: center; color:#666;">${item.Reason || 'Kiểm kê định kỳ'}</td>
                    </tr>
                `;
            }).join('');
        } else {
            itemsHtml = `<tr><td colspan="7" style="text-align:center; padding: 20px; color:#888;">Không có chi tiết sản phẩm</td></tr>`;
        }

        const dateStr = phieu.AuditDate ? new Date(phieu.AuditDate).toLocaleString('vi-VN') : '---';

        modal.innerHTML = `
            <div style="background: white; width: 800px; margin: 60px auto; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 25px rgba(0,0,0,0.25);">
                <div style="padding: 15px 20px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; background: #f8f9fa;">
                    <h3 style="margin: 0; font-size: 16px; font-weight:600; color:#333;">Chi tiết phiếu kiểm kê: <span style="color:#0088FF;">${phieu.AuditID}</span></h3>
                    <span onclick="document.getElementById('modalChiTietPhieuKiem').style.display='none'" style="font-size: 24px; cursor: pointer; color:#888;">&times;</span>
                </div>
                <div style="padding: 20px;">
                    <div style="margin-bottom: 15px; display: grid; grid-template-columns: 1fr 1fr; background: #fdfdfd; padding: 15px; border: 1px solid #eee; border-radius:4px; font-size:13.5px;">
                        <div><strong>Chi nhánh kiểm:</strong> ${phieu.BranchName || 'Kho Tổng (412 NTL)'}</div>
                        <div><strong>Thời gian cân bằng:</strong> ${dateStr}</div>
                        <div><strong>Trạng thái:</strong> <span style="color: #28a745; font-weight: bold;">${phieu.Status || 'Đã cân bằng'}</span></div>
                        <div><strong>Ghi chú:</strong> ${phieu.Note || 'Kiểm kê định kỳ'}</div>
                    </div>
                    <div style="max-height: 280px; overflow-y:auto; border: 1px solid #eee; border-radius:4px;">
                        <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                            <thead style="background: #f0f0f0; position:sticky; top:0;">
                                <tr style="height: 38px;">
                                    <th style="width: 40px; text-align:center;">STT</th>
                                    <th style="text-align:left; padding-left:10px;">Mã SKU</th>
                                    <th style="text-align:left; padding-left:10px;">Tên sản phẩm</th>
                                    <th style="width: 80px; text-align:center;">Tồn HT</th>
                                    <th style="width: 80px; text-align:center;">Thực tế</th>
                                    <th style="width: 80px; text-align:center;">Lệch</th>
                                    <th style="width: 130px; text-align:center;">Lý do</th>
                                </tr>
                            </thead>
                            <tbody>${itemsHtml}</tbody>
                        </table>
                    </div>
                </div>
                <div style="padding: 12px 20px; text-align: right; background: #fafafa; border-top: 1px solid #eee;">
                    <button onclick="document.getElementById('modalChiTietPhieuKiem').style.display='none'" style="padding: 8px 24px; border: 1px solid #0088FF; color: #0088FF; background: white; border-radius: 4px; font-weight:500; cursor: pointer;">Đóng</button>
                </div>
            </div>
        `;
        modal.style.display = 'block';
    } catch (e) {
        alert("Lỗi tải chi tiết phiếu kiểm kê: " + e.message);
    }
}

function moGiaoDienTaoPhieuKiem() {
    document.getElementById('kh_SubViewList').style.display = 'none';
    document.getElementById('kh_SubViewCreate').style.display = 'block';
    document.getElementById('kh_CheckID').value = 'IAN' + Math.floor(10000 + Math.random() * 90000);
    danhSachKiemHang = [];
    currentTabAudit = 'all';
    capNhatGiaoDienKiemHang();
}

function quayLaiDanhSachPhieuKiem() {
    document.getElementById('kh_SubViewCreate').style.display = 'none';
    document.getElementById('kh_SubViewList').style.display = 'block';
    loadBangDanhSachPhieuKiem();
}

function chuyenTabAuditing(tab) {
    currentTabAudit = tab;
    document.querySelectorAll('.kh-status-tab').forEach(el => {
        el.style.color = '#666'; el.style.fontWeight = 'normal'; el.style.borderBottom = 'none';
    });
    const active = document.getElementById('tab-kh-' + tab);
    if (active) {
        active.style.color = '#0088FF'; active.style.fontWeight = '600'; active.style.borderBottom = '2px solid #0088FF';
    }
    capNhatGiaoDienKiemHang();
}

function capNhatGiaoDienKiemHang() {
    const emptyBox = document.getElementById('kh_EmptyState');
    const tableBox = document.getElementById('kh_TableContainer');
    const tbody = document.getElementById('bangKiemHang');

    let chuakiemCount = 0; let khopCount = 0; let lechCount = 0;

    danhSachKiemHang.forEach(item => {
        if (item.ActualStock === null || item.ActualStock === '') chuakiemCount++;
        else if (parseInt(item.ActualStock) === parseInt(item.SystemStock)) khopCount++;
        else lechCount++;
    });

    document.getElementById('cnt-chuakiem').innerText = chuakiemCount;
    document.getElementById('cnt-khop').innerText = khopCount;
    document.getElementById('cnt-lech').innerText = lechCount;

    if (danhSachKiemHang.length === 0) {
        emptyBox.style.display = 'block'; tableBox.style.display = 'none'; return;
    }
    emptyBox.style.display = 'none'; tableBox.style.display = 'block';

    let filteredList = danhSachKiemHang;
    if (currentTabAudit === 'chuakiem') filteredList = danhSachKiemHang.filter(i => i.ActualStock === null || i.ActualStock === '');
    else if (currentTabAudit === 'khop') filteredList = danhSachKiemHang.filter(i => i.ActualStock !== null && i.ActualStock !== '' && parseInt(i.ActualStock) === parseInt(i.SystemStock));
    else if (currentTabAudit === 'lech') filteredList = danhSachKiemHang.filter(i => i.ActualStock !== null && i.ActualStock !== '' && parseInt(i.ActualStock) !== parseInt(i.SystemStock));

    let html = '';
    filteredList.forEach((item, index) => {
        const actualVal = (item.ActualStock !== null && item.ActualStock !== '') ? item.ActualStock : '';
        const diff = (actualVal !== '') ? (parseInt(actualVal) - parseInt(item.SystemStock)) : '';
        const diffColor = diff === 0 ? '#333' : (diff < 0 ? '#dc3545' : '#28a745');
        const imgTag = item.ImagePath ? `<img src="${item.ImagePath}" width="40" height="40" style="object-fit:cover; border-radius:4px;">` : `<div style="width:40px; height:40px; background:#f0f0f0; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; color:#ccc;"><i class="fa-regular fa-image"></i></div>`;

        html += `
            <tr style="border-bottom: 1px solid #eee; height: 55px;">
                <td style="text-align: center; color: #666;">${index + 1}</td>
                <td style="text-align: center;">${imgTag}</td>
                <td style="padding-left: 10px;"><strong style="color: #333;">${item.Name}</strong><br><small style="color: #0088FF;">${item.ProductID}</small></td>
                <td style="text-align: center; color: #555;">${item.Unit || 'Túi'}</td>
                <td style="text-align: center; font-weight: bold;">${item.SystemStock}</td>
                <td style="text-align: center;">
                    <input type="number" value="${actualVal}" placeholder="---" style="width: 70px; height: 32px; border: 1px solid #d9d9d9; border-radius: 4px; text-align: center; font-weight: bold;" onchange="capNhatTonThucTe('${item.ProductID}', this.value)">
                </td>
                <td style="text-align: center; font-weight: bold; color: ${diffColor};">${diff > 0 ? '+' + diff : diff}</td>
                <td style="text-align: center;">
                    <select id="reason_${item.ProductID}" style="height: 30px; border: 1px solid #d9d9d9; border-radius: 4px; font-size: 12px; width: 100px;">
                        <option value="Khác">Khác</option>
                        <option value="Hỏng hóc">Hỏng hóc</option>
                        <option value="Hết hạn">Hết hạn</option>
                        <option value="Sai số nhập">Sai số nhập</option>
                    </select>
                </td>
                <td style="text-align: center;"><input type="text" id="note_${item.ProductID}" placeholder="Ghi chú" style="width: 110px; height: 30px; border: 1px solid #d9d9d9; border-radius: 4px; padding: 0 5px; font-size: 12px;"></td>
                <td style="text-align: center;"><i class="fa-solid fa-xmark" style="color: #aaa; cursor: pointer;" onclick="xoaSPKiem('${item.ProductID}')"></i></td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

function capNhatTonThucTe(productID, val) {
    const item = danhSachKiemHang.find(i => i.ProductID === productID);
    if (item) {
        item.ActualStock = val === '' ? null : parseInt(val);
        capNhatGiaoDienKiemHang();
    }
}

function xoaSPKiem(productID) {
    danhSachKiemHang = danhSachKiemHang.filter(i => i.ProductID !== productID);
    capNhatGiaoDienKiemHang();
}

function moModalChonNhanhSPKiem() {
    const danhSachSP = layDanhSachSPPhangKiemHang();
    window.danhSachSPTempModal = danhSachSP.map(sp => ({ ...sp, selectedQty: 0 }));
    renderModalProductListKiemHang();
    document.getElementById('modalChonNhanhSP').style.display = 'block';
}

function renderModalProductListKiemHang(filtered = null) {
    const container = document.getElementById('modal_ProductList');
    const list = filtered || window.danhSachSPTempModal;
    let html = '';
    list.forEach((sp) => {
        const imgTag = sp.ImagePath ? `<img src="${sp.ImagePath}" width="45" height="45" style="object-fit:cover; border-radius:6px; border:1px solid #eee;">` : `<div style="width:45px; height:45px; background:#f0f0f0; border-radius:6px; display:inline-flex; align-items:center; justify-content:center; color:#ccc;"><i class="fa-regular fa-image" style="font-size:18px;"></i></div>`;
        html += `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid #f0f0f0;">
                <div style="display: flex; gap: 12px; align-items: center;">
                    ${imgTag}
                    <div>
                        <div style="font-weight: 600; color: #333; font-size: 13.5px;">${sp.Name}</div>
                        <div style="font-size: 12px; color: #888;">${sp.ProductID}</div>
                    </div>
                </div>
                <div style="text-align: right;">
                    <div style="font-size: 12px; color: #888;">Tồn HT: <span style="color: #dc3545; font-weight: bold;">${sp.CurrentStock}</span></div>
                    <button onclick="themSPKiemVaoDanhSach('${sp.ProductID}')" style="margin-top: 4px; background: none; border: none; color: #0088FF; font-size: 20px; cursor: pointer;"><i class="fa-solid fa-circle-plus"></i></button>
                </div>
            </div>`;
    });
    container.innerHTML = html;
}

function themSPKiemVaoDanhSach(productID) {
    const danhSachSP = layDanhSachSPPhangKiemHang();
    const sp = danhSachSP.find(item => item.ProductID === productID);
    if (!sp) return;
    if (!danhSachKiemHang.some(i => i.ProductID === productID)) {
        danhSachKiemHang.push({
            ProductID: sp.ProductID,
            Name: sp.Name,
            ImagePath: sp.ImagePath,
            Unit: sp.Unit || 'Túi',
            SystemStock: sp.CurrentStock,
            ActualStock: sp.CurrentStock // Mặc định gán bằng tồn HT để tiện đối soát
        });
    }
    const countEl = document.getElementById('modal_SelectedCount');
    if (countEl) countEl.innerText = danhSachKiemHang.length;
    capNhatGiaoDienKiemHang();
}

// LƯU PHIẾU CÂN BẰNG TỒN KHO THẬT VÀO SQL SERVER
async function xacNhanCanBangKho() {
    if (danhSachKiemHang.length === 0) {
        alert("Chưa có sản phẩm nào trong phiếu kiểm kê!");
        return;
    }

    const chuaKiem = danhSachKiemHang.filter(i => i.ActualStock === null || i.ActualStock === '');
    if (chuaKiem.length > 0) {
        if (!confirm(`Còn ${chuaKiem.length} sản phẩm chưa nhập số tồn thực tế. Hệ thống sẽ giữ nguyên tồn của các sản phẩm này. Tiếp tục cân bằng?`)) return;
    }

    const checkID = document.getElementById('kh_CheckID').value || ('IAN' + Math.floor(10000 + Math.random() * 90000));
    const branch = document.getElementById('kh_Branch') ? document.getElementById('kh_Branch').value : 'Kho Tổng (412 NTL)';
    const employee = document.getElementById('kh_Employee') ? document.getElementById('kh_Employee').value : 'Toàn Chiêm';
    const note = document.getElementById('kh_Note') ? document.getElementById('kh_Note').value : 'Kiểm kê kho';

    // Đính kèm lý do và ghi chú của từng dòng
    const detailsPayload = danhSachKiemHang.map(i => {
        const reasonEl = document.getElementById(`reason_${i.ProductID}`);
        const noteEl = document.getElementById(`note_${i.ProductID}`);
        return {
            ...i,
            Reason: reasonEl ? reasonEl.value : 'Khác',
            Note: noteEl ? noteEl.value : ''
        };
    });

    const payload = {
        CheckID: checkID,
        Branch: branch,
        Employee: employee,
        Note: note,
        Details: detailsPayload
    };

    try {
        const res = await fetch('http://localhost:3000/api/kiemhang/canbang', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res.ok) {
            const data = await res.json();
            alert(`🎉 ${data.message}\nMã phiếu kiểm: ${data.AuditID}\nToàn bộ số tồn thực tế đã được cập nhật chuẩn xác vào CSDL!`);

            if (typeof loadCacThuocTinhMoi === 'function') await loadCacThuocTinhMoi();

            quayLaiDanhSachPhieuKiem();
        } else {
            const err = await res.text();
            alert("Lỗi máy chủ khi cân bằng kho: " + err);
        }
    } catch (e) {
        console.error("Lỗi gửi API cân bằng kho:", e);
        alert("Không thể kết nối đến máy chủ Backend!");
    }
}