// =============================================
// QUẢN LÝ XUẤT HÀNG & CHUYỂN KHO - KẾT NỐI API SQL SERVER THẬT
// =============================================
let danhSachChuyenHang = [];
let danhSachSPTempModal = [];
let currentSubTab = 'all';
let danhSachPhieuChuyen = [];

// Hàm lấy tất cả các phiên bản sản phẩm từ bộ nhớ catalog đã tải từ CSDL
function layDanhSachSPPhang() {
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

// Hàm khởi chạy khi mở tab Chuyển hàng
function initChuyenHangView() {
    loadBangDanhSachPhieuChuyen();
}

// Chuyển đổi giữa các Sub-tabs
function chuyenSubTabChuyenHang(tabName) {
    currentSubTab = tabName;
    document.querySelectorAll('.ch-tab').forEach(el => {
        el.style.color = '#666';
        el.style.fontWeight = 'normal';
        el.style.borderBottom = 'none';
    });

    const activeTab = document.getElementById('tab-ch-' + tabName);
    if (activeTab) {
        activeTab.style.color = '#0088FF';
        activeTab.style.fontWeight = '600';
        activeTab.style.borderBottom = '2px solid #0088FF';
    }
    renderBangPhieuChuyenTheoFilter();
}

// Load danh sách phiếu xuất/chuyển từ SQL Server
async function loadBangDanhSachPhieuChuyen() {
    const tbody = document.getElementById('bangDanhSachPhieuChuyen');
    if (!tbody) return;

    try {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 25px; color:#64748b;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu từ CSDL...</td></tr>`;
        const res = await fetch('http://localhost:3000/api/chuyenhang');
        if (!res.ok) throw new Error("Không thể tải danh sách phiếu xuất/chuyển");

        danhSachPhieuChuyen = await res.json();
        renderBangPhieuChuyenTheoFilter();
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 20px; color:#ef4444;">Lỗi tải dữ liệu: ${e.message}</td></tr>`;
    }
}

function renderBangPhieuChuyenTheoFilter() {
    const tbody = document.getElementById('bangDanhSachPhieuChuyen');
    if (!tbody) return;

    let filterData = danhSachPhieuChuyen;
    if (currentSubTab === 'di') {
        filterData = danhSachPhieuChuyen.filter(item => (item.From || '').includes('412') || (item.From || '').includes('Tổng'));
    } else if (currentSubTab === 've') {
        filterData = danhSachPhieuChuyen.filter(item => (item.To || '').includes('412') || (item.To || '').includes('Tổng'));
    }

    // Lọc theo từ khóa tìm kiếm
    const searchVal = (document.getElementById('ch_SearchInputList')?.value || '').trim().toLowerCase();
    if (searchVal) {
        filterData = filterData.filter(item => 
            (item.ID && item.ID.toLowerCase().includes(searchVal)) ||
            (item.From && item.From.toLowerCase().includes(searchVal)) ||
            (item.To && item.To.toLowerCase().includes(searchVal)) ||
            (item.OrderType && item.OrderType.toLowerCase().includes(searchVal)) ||
            (item.Status && item.Status.toLowerCase().includes(searchVal))
        );
    }

    if (filterData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 35px; color:#94a3b8; font-size: 13.5px;">Không tìm thấy phiếu xuất/chuyển nào phù hợp.</td></tr>`;
        return;
    }

    let html = '';
    filterData.forEach((p, idx) => {
        const isDaChuyen = p.Status === 'Hoàn thành' || p.Status === 'Đã chuyển' || p.Status === 'Đã nhận';
        const badgeStyle = isDaChuyen
            ? 'background: #e6f7ed; color: #16a34a; border: 1px solid #b7eb8f;'
            : 'background: #e6f7ff; color: #0088FF; border: 1px solid #91d5ff;';

        const dateStr = p.Date ? new Date(p.Date).toLocaleString('vi-VN') : '---';
        const orderType = p.OrderType || 'Chuyển kho';
        const totalAmountStr = Number(p.TotalAmount || 0).toLocaleString('vi-VN');

        html += `
            <tr style="border-bottom: 1px solid #f1f5f9; height: 50px; transition: background 0.2s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='white'">
                <td style="text-align: center; color: #64748b; font-weight: 500;">${idx + 1}</td>
                <td style="text-align: center;"><input type="checkbox" class="ch_RowCheckbox" style="cursor: pointer;"></td>
                <td style="padding-left: 12px; color: #475569; font-size: 12.5px;">${dateStr}</td>
                <td style="padding-left: 12px;">
                    <a style="color: #0088FF; font-weight: 700; text-decoration: none; font-size: 13.5px;" href="javascript:void(0)" onclick="xemChiTietPhieuChuyen('${p.ID}')">${p.ID}</a>
                    <span style="display:inline-block; font-size:11px; padding:2px 7px; border-radius:4px; margin-left:6px; background:#f1f5f9; color:#475569; font-weight: 500;">${orderType}</span>
                </td>
                <td style="padding-left: 12px; color: #1e293b; font-weight: 500;">
                    <i class="fa-solid fa-arrow-up-from-bracket" style="color: #64748b; margin-right: 5px;"></i>${p.From || 'Kho Tổng (412 NTL)'}
                </td>
                <td style="padding-left: 12px; color: #1e293b; font-weight: 600;">
                    <i class="fa-solid fa-location-dot" style="color: #0088FF; margin-right: 5px;"></i>${p.To || 'Chi nhánh nhận'}
                </td>
                <td style="text-align: center;">
                    <span style="padding: 4px 14px; border-radius: 20px; font-size: 12px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; font-weight: 600; ${badgeStyle}">
                        <i class="fa-solid ${isDaChuyen ? 'fa-circle-check' : 'fa-truck-fast'}"></i> ${p.Status || 'Hoàn thành'}
                    </span>
                </td>
                <td style="text-align: center; font-weight: 800; color: #1e293b; font-size: 14px;">${p.Qty || 0}</td>
                <td style="text-align: right; padding-right: 18px; font-weight: 700; color: #16a34a; font-size: 13px;">${totalAmountStr} đ</td>
                <td style="text-align: center;">
                    <button onclick="xemChiTietPhieuChuyen('${p.ID}')" style="background: white; border: 1px solid #cbd5e0; color: #334155; padding: 5px 12px; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 500; display: inline-flex; align-items: center; gap: 4px; transition: all 0.2s;" onmouseover="this.style.borderColor='#0088FF'; this.style.color='#0088FF';" onmouseout="this.style.borderColor='#cbd5e0'; this.style.color='#334155';" title="Xem chi tiết phiếu">
                        <i class="fa-solid fa-eye" style="color: #0088FF;"></i> Chi tiết
                    </button>
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

function locDanhSachPhieuChuyen() {
    renderBangPhieuChuyenTheoFilter();
}

function toggleChonTatCaPhieuChuyen(checked) {
    document.querySelectorAll('.ch_RowCheckbox').forEach(cb => {
        cb.checked = checked;
    });
}

// Xem chi tiết phiếu chuyển từ CSDL thật qua Modal
async function xemChiTietPhieuChuyen(id) {
    try {
        const res = await fetch(`http://localhost:3000/api/chuyenhang/${id}`);
        if (!res.ok) throw new Error("Không tìm thấy chi tiết phiếu xuất");
        const phieu = await res.json();

        let modal = document.getElementById('modalChiTietPhieuChuyen');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modalChiTietPhieuChuyen';
            modal.style.cssText = 'display:none; position:fixed; z-index:9999; left:0; top:0; width:100%; height:100%; background:rgba(0,0,0,0.5);';
            document.body.appendChild(modal);
        }

        let itemsHtml = '';
        let totalQty = 0;
        let totalAmount = 0;

        if (phieu.Items && phieu.Items.length > 0) {
            phieu.Items.forEach((item, index) => {
                totalQty += item.Quantity;
                totalAmount += (item.Quantity * item.UnitPrice);
                itemsHtml += `
                    <tr style="border-bottom: 1px solid #eee; height: 40px;">
                        <td style="text-align: center; color: #666;">${index + 1}</td>
                        <td style="color: #0088FF; font-weight:600; padding-left:10px;">${item.ProductID}</td>
                        <td style="color: #333; padding-left:10px;">${item.Name || item.ProductID}</td>
                        <td style="text-align: center; font-weight: bold;">${item.Quantity}</td>
                        <td style="text-align: right; padding-right:15px;">${Number(item.UnitPrice).toLocaleString()} đ</td>
                        <td style="text-align: right; font-weight: bold; padding-right:15px; color:#28a745;">${Number(item.Quantity * item.UnitPrice).toLocaleString()} đ</td>
                    </tr>
                `;
            });
        } else {
            itemsHtml = `<tr><td colspan="6" style="text-align:center; padding: 20px; color:#888;">Không có chi tiết sản phẩm</td></tr>`;
        }

        const dateStr = phieu.OutboundDate ? new Date(phieu.OutboundDate).toLocaleString('vi-VN') : '---';

        modal.innerHTML = `
            <div style="background: white; width: 750px; margin: 60px auto; border-radius: 8px; box-shadow: 0 4px 25px rgba(0,0,0,0.25); overflow: hidden;">
                <div style="padding: 15px 20px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; background: #f8f9fa;">
                    <h3 style="margin: 0; font-size: 16px; font-weight: 600; color: #333;">Chi tiết phiếu xuất / chuyển: <span style="color:#0088FF;">${phieu.OutboundID}</span></h3>
                    <span onclick="document.getElementById('modalChiTietPhieuChuyen').style.display='none'" style="font-size: 24px; cursor: pointer; color: #aaa;">&times;</span>
                </div>
                <div style="padding: 20px;">
                    <div style="margin-bottom: 15px; font-size: 13.5px; color: #444; line-height: 1.6; display: grid; grid-template-columns: 1fr 1fr; background: #fdfdfd; padding: 15px; border: 1px solid #eee; border-radius: 4px;">
                        <div><strong>Từ:</strong> ${phieu.Note || 'Kho Tổng (412 NTL)'}</div>
                        <div><strong>Đến đích:</strong> ${phieu.Destination}</div>
                        <div><strong>Thời gian:</strong> ${dateStr}</div>
                        <div><strong>Loại phiếu:</strong> <span style="color: #0088FF; font-weight: 600;">${phieu.OrderType || 'Chuyển kho'}</span></div>
                        <div><strong>Trạng thái:</strong> <span style="color: #28a745; font-weight: 600;">${phieu.Status || 'Hoàn thành'}</span></div>
                    </div>
                    <div style="max-height: 280px; overflow-y:auto; border: 1px solid #eee; border-radius:4px;">
                        <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                            <thead style="background: #f0f0f0; position:sticky; top:0;">
                                <tr style="height: 38px; color: #555;">
                                    <th style="width: 40px; text-align: center;">STT</th>
                                    <th style="width: 120px; text-align: left; padding-left:10px;">Mã SKU</th>
                                    <th style="text-align: left; padding-left:10px;">Tên sản phẩm</th>
                                    <th style="width: 70px; text-align: center;">SL</th>
                                    <th style="width: 110px; text-align: right; padding-right:15px;">Đơn giá</th>
                                    <th style="width: 130px; text-align: right; padding-right:15px;">Thành tiền</th>
                                </tr>
                            </thead>
                            <tbody>${itemsHtml}</tbody>
                        </table>
                    </div>
                    <div style="text-align: right; margin-top: 15px; font-size: 14px;">
                        Tổng số lượng: <strong style="color:#0088FF; font-size:16px;">${totalQty}</strong> | 
                        Tổng tiền: <strong style="color:#28a745; font-size:16px;">${Number(totalAmount).toLocaleString()} đ</strong>
                    </div>
                </div>
                <div style="padding: 12px 20px; border-top: 1px solid #eee; text-align: right; background: #fafafa;">
                    <button onclick="document.getElementById('modalChiTietPhieuChuyen').style.display='none'" style="height: 36px; border: 1px solid #0088FF; border-radius: 4px; padding: 0 24px; background: white; color: #0088FF; font-weight: 500; cursor: pointer;">Đóng</button>
                </div>
            </div>
        `;
        modal.style.display = 'block';
    } catch (e) {
        alert("Lỗi tải chi tiết phiếu xuất: " + e.message);
    }
}

// Mở giao diện tạo phiếu
function moGiaoDienTaoPhieu() {
    document.getElementById('ch_SubViewList').style.display = 'none';
    document.getElementById('ch_SubViewCreate').style.display = 'block';
    document.getElementById('ch_TransferID').value = 'STN' + Math.floor(100000 + Math.random() * 900000);
    danhSachChuyenHang = [];
    capNhatGiaoDienBangChuyen();
}

function quayLaiDanhSachPhieu() {
    document.getElementById('ch_SubViewCreate').style.display = 'none';
    document.getElementById('ch_SubViewList').style.display = 'block';
    loadBangDanhSachPhieuChuyen();
}

function themSPChuyenVaoDanhSach(productID, qty = 1) {
    const danhSachSP = layDanhSachSPPhang();
    const sp = danhSachSP.find(item => item.ProductID === productID);
    if (!sp) return;

    if (sp.CurrentStock <= 0) {
        alert(`Sản phẩm [${sp.Name}] hiện đã hết hàng trong kho, không thể xuất/chuyển!`);
        return;
    }

    const idx = danhSachChuyenHang.findIndex(item => item.ProductID === productID);
    if (idx !== -1) {
        const newQty = danhSachChuyenHang[idx].Quantity + parseInt(qty);
        if (newQty > sp.CurrentStock) {
            alert(`Kho chỉ còn ${sp.CurrentStock} sản phẩm, không thể chuyển vượt quá tồn!`);
            return;
        }
        danhSachChuyenHang[idx].Quantity = newQty;
    } else {
        danhSachChuyenHang.push({
            ProductID: sp.ProductID,
            Name: sp.Name,
            ImagePath: sp.ImagePath,
            CurrentStock: sp.CurrentStock,
            Quantity: Math.min(parseInt(qty), sp.CurrentStock),
            Price: sp.Price || 0
        });
    }
    capNhatGiaoDienBangChuyen();
}

function capNhatGiaoDienBangChuyen() {
    const emptyBox = document.getElementById('ch_EmptyState');
    const tableBox = document.getElementById('ch_TableContainer');
    const tbody = document.getElementById('bangChuyenHang');

    if (danhSachChuyenHang.length === 0) {
        emptyBox.style.display = 'block';
        tableBox.style.display = 'none';
        return;
    }

    emptyBox.style.display = 'none';
    tableBox.style.display = 'block';

    let html = '';
    let totalQty = 0;

    danhSachChuyenHang.forEach((item, index) => {
        totalQty += item.Quantity;
        const imgTag = item.ImagePath
            ? `<img src="${item.ImagePath}" width="40" height="40" style="object-fit:cover; border-radius:4px;">`
            : `<div style="width:40px; height:40px; background:#f0f0f0; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; color:#ccc;"><i class="fa-regular fa-image"></i></div>`;

        html += `
            <tr style="border-bottom: 1px solid #eee; height: 55px;">
                <td style="text-align: center; color: #666;">${index + 1}</td>
                <td style="text-align: center;">${imgTag}</td>
                <td style="padding-left: 10px;">
                    <strong style="color: #333;">${item.Name}</strong><br>
                    <small style="color: #888;">${item.ProductID}</small>
                </td>
                <td style="text-align: center; color: #555; font-weight:bold;">${item.CurrentStock}</td>
                <td style="text-align: center;">
                    <input type="number" value="${item.Quantity}" min="1" max="${item.CurrentStock}" 
                        style="width: 70px; height: 32px; border: 1px solid #0088FF; border-radius: 4px; text-align: center; font-weight: bold; color: #0088FF;"
                        onchange="capNhatSoLuongChuyen(${index}, this.value)">
                </td>
                <td style="text-align: center;">
                    <i class="fa-solid fa-trash" style="color: #dc3545; cursor: pointer;" onclick="xoaSPChuyen(${index})"></i>
                </td>
            </tr>
        `;
    });

    tbody.innerHTML = html;
    document.getElementById('ch_TotalItems').innerText = totalQty;
}

function capNhatSoLuongChuyen(index, val) {
    let qty = parseInt(val) || 1;
    const max = danhSachChuyenHang[index].CurrentStock;
    if (qty > max) {
        alert(`Số lượng vượt quá tồn kho (Tối đa: ${max})!`);
        qty = max;
    }
    if (qty < 1) qty = 1;
    danhSachChuyenHang[index].Quantity = qty;
    capNhatGiaoDienBangChuyen();
}

function xoaSPChuyen(index) {
    danhSachChuyenHang.splice(index, 1);
    capNhatGiaoDienBangChuyen();
}

// Modal chọn nhanh sản phẩm
function moModalChonNhanhSP() {
    const danhSachSP = layDanhSachSPPhang();
    danhSachSPTempModal = danhSachSP.map(sp => ({ ...sp, selectedQty: 0 }));
    renderModalProductList();
    document.getElementById('modalChonNhanhSP').style.display = 'block';
}

function renderModalProductList(filtered = null) {
    const container = document.getElementById('modal_ProductList');
    const list = filtered || danhSachSPTempModal;

    let html = '';
    list.forEach((sp) => {
        const imgTag = sp.ImagePath
            ? `<img src="${sp.ImagePath}" width="45" height="45" style="object-fit:cover; border-radius:6px; border:1px solid #eee;">`
            : `<div style="width:45px; height:45px; background:#f0f0f0; border-radius:6px; display:inline-flex; align-items:center; justify-content:center; color:#ccc;"><i class="fa-regular fa-image" style="font-size:18px;"></i></div>`;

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
                    <div style="font-weight: 600; color: #333; font-size: 13.5px;">${Number(sp.Price || 0).toLocaleString('vi-VN')} đ</div>
                    <div style="font-size: 12px; color: #888;">Tồn hiện tại: <span style="color: ${sp.CurrentStock <= 5 ? '#dc3545' : '#28a745'}; font-weight: bold;">${sp.CurrentStock}</span></div>
                    <button onclick="congSoLuongModal('${sp.ProductID}')" style="margin-top: 4px; background: none; border: none; color: #0088FF; font-size: 20px; cursor: pointer;"><i class="fa-solid fa-circle-plus"></i></button>
                </div>
            </div>
        `;
    });
    container.innerHTML = html;
}

function locModalSP() {
    const kw = document.getElementById('modal_SearchInput').value.toLowerCase();
    const filtered = danhSachSPTempModal.filter(sp => sp.Name.toLowerCase().includes(kw) || sp.ProductID.toLowerCase().includes(kw));
    renderModalProductList(filtered);
}

function congSoLuongModal(productID) {
    themSPChuyenVaoDanhSach(productID, 1);
    const countEl = document.getElementById('modal_SelectedCount');
    if (countEl) countEl.innerText = danhSachChuyenHang.length;
}

function xacNhanChonNhanhModal() {
    const m = document.getElementById('modalChonNhanhSP');
    if (m) m.style.display = 'none';
}

// LƯU PHIẾU XUẤT/CHUYỂN THẬT XUỐNG SQL SERVER (Kèm Transaction & Trigger tự động trừ kho)
async function xacNhanChuyenHang() {
    if (danhSachChuyenHang.length === 0) {
        alert('Vui lòng thêm ít nhất 1 sản phẩm vào phiếu chuyển/xuất!');
        return;
    }
    const destBranch = document.getElementById('ch_DestinationBranch').value;
    if (!destBranch) {
        alert('Vui lòng chọn Đích đến / Chi nhánh nhận!');
        return;
    }

    const transferID = document.getElementById('ch_TransferID').value || ('STN' + Math.floor(100000 + Math.random() * 900000));
    const sourceBranch = document.getElementById('ch_SourceBranch').value;
    const note = document.getElementById('ch_Note')?.value || `Chuyển từ: ${sourceBranch}`;

    const payload = {
        OutboundID: transferID,
        SourceBranch: sourceBranch,
        DestinationBranch: destBranch,
        UserID: 'U01',
        OrderType: 'Chuyển kho',
        Note: note,
        Details: danhSachChuyenHang
    };

    try {
        const res = await fetch('http://localhost:3000/api/chuyenhang', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res.ok) {
            const data = await res.json();
            alert(`🎉 ${data.message}\nMã phiếu xuất/chuyển: ${data.OutboundID}\nTrigger SQL đã tự động trừ tồn kho!`);

            if (typeof loadCacThuocTinhMoi === 'function') await loadCacThuocTinhMoi();

            quayLaiDanhSachPhieu();
        } else {
            const err = await res.text();
            alert("Lỗi máy chủ khi tạo phiếu chuyển: " + err);
        }
    } catch (e) {
        console.error("Lỗi gửi API chuyển hàng:", e);
        alert("Không thể kết nối đến máy chủ Backend!");
    }
}