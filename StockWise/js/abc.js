// ==============================================================
// STOCKWISE - MODULE PHÂN TÍCH ABC (PARETO 80/15/5)
// Hỗ trợ tìm kiếm, quét Barcode và chọn nhiều sản phẩm xem nhanh
// ==============================================================

let allAbcData = [];                     // Toàn bộ dữ liệu phân tích ABC từ server
let selectedAbcProducts = [];            // Danh sách sản phẩm người dùng chọn xem
let modalTempSelectedIds = new Set();    // Tập ID tạm thời đang chọn trong modal
let modalCurrentFilter = 'ALL';          // Bộ lọc nhóm A, B, C trong modal
let abcCameraStream = null;              // Stream camera quét barcode
let abcScanInterval = null;

// Âm thanh Beep khi quét Barcode hoặc chọn sản phẩm
function playBeepABC() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1400, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
    } catch (e) {
        // Trình duyệt có thể chặn autoplay audio nếu chưa tương tác
    }
}

// Thông báo Toast góc phải màn hình
function showToastABC(message, type = 'success') {
    let container = document.getElementById('abc_ToastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'abc_ToastContainer';
        container.style.cssText = 'position: fixed; bottom: 25px; right: 25px; z-index: 10000; display: flex; flex-direction: column; gap: 8px; pointer-events: none;';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    const bgColor = type === 'success' ? '#28a745' : (type === 'warning' ? '#f59e0b' : (type === 'error' ? '#dc3545' : '#0088FF'));
    const icon = type === 'success' ? 'fa-circle-check' : (type === 'warning' ? 'fa-triangle-exclamation' : (type === 'error' ? 'fa-circle-xmark' : 'fa-circle-info'));

    toast.style.cssText = `background: ${bgColor}; color: white; padding: 10px 18px; border-radius: 6px; box-shadow: 0 4px 15px rgba(0,0,0,0.2); font-size: 13px; font-weight: 500; display: flex; align-items: center; gap: 8px; opacity: 0; transform: translateY(15px); transition: all 0.25s ease-out; pointer-events: auto;`;
    toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${message}</span>`;
    container.appendChild(toast);

    requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
    });

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(15px)';
        setTimeout(() => toast.remove(), 260);
    }, 2800);
}

// ==============================================================
// 1. KHỞI TẠO VÀ TẢI DỮ LIỆU TỪ SERVER
// ==============================================================
async function initABCView(forceReload = false) {
    if (allAbcData.length === 0 || forceReload) {
        try {
            const res = await fetch('http://localhost:3000/api/abc-analysis');
            if (!res.ok) throw new Error("Không thể kết nối đến API phân tích ABC");
            allAbcData = await res.json();
            
            // Nếu đã có sản phẩm chọn trước đó, cập nhật lại thông số mới nhất từ server
            if (selectedAbcProducts.length > 0) {
                const updatedList = [];
                selectedAbcProducts.forEach(sel => {
                    const fresh = allAbcData.find(item => item.ProductID === sel.ProductID);
                    if (fresh) updatedList.push(fresh);
                });
                selectedAbcProducts = updatedList;
            }
        } catch (err) {
            console.error("Lỗi tải dữ liệu ABC:", err);
            showToastABC("Lỗi tải dữ liệu phân tích ABC: " + err.message, "error");
        }
    }

    renderBangABCHienTai();
}

// Tải lại dữ liệu từ server
function taiLaiDuLieuABC() {
    initABCView(true).then(() => {
        showToastABC("Đã đồng bộ lại dữ liệu phân tích ABC mới nhất!", "info");
    });
}

// Tương thích ngược với lời gọi cũ
function loadABCOutput() {
    initABCView();
}

// ==============================================================
// 2. RENDER BẢNG PHÂN TÍCH VÀ TRẠNG THÁI EMPTY
// ==============================================================
function renderBangABCHienTai() {
    const emptyState = document.getElementById('abc_EmptyState');
    const tableContainer = document.getElementById('abc_TableContainer');
    const thongKeChon = document.getElementById('abc_ThongKeChon');
    const tbody = document.getElementById('bangABC');

    if (!tbody) return;

    // Trường hợp CHƯA chọn sản phẩm nào: Hiển thị Empty State
    if (selectedAbcProducts.length === 0) {
        if (emptyState) emptyState.style.display = 'block';
        if (tableContainer) tableContainer.style.display = 'none';
        if (thongKeChon) thongKeChon.style.display = 'none';
        return;
    }

    // Trường hợp ĐÃ có sản phẩm chọn: Ẩn Empty State và hiện bảng dữ liệu
    if (emptyState) emptyState.style.display = 'none';
    if (tableContainer) tableContainer.style.display = 'block';
    if (thongKeChon) thongKeChon.style.display = 'flex';

    // Thống kê nhanh
    let tongGiaTri = 0;
    let cntA = 0, cntB = 0, cntC = 0;
    selectedAbcProducts.forEach(item => {
        tongGiaTri += Number(item.TotalValue || 0);
        if (item.ABC_Class === 'A') cntA++;
        else if (item.ABC_Class === 'B') cntB++;
        else cntC++;
    });

    const elSoLuong = document.getElementById('abc_SoLuongChon');
    const elTongGT = document.getElementById('abc_TongGiaTriChon');
    const elCntA = document.getElementById('abc_CntA');
    const elCntB = document.getElementById('abc_CntB');
    const elCntC = document.getElementById('abc_CntC');

    if (elSoLuong) elSoLuong.innerText = selectedAbcProducts.length;
    if (elTongGT) elTongGT.innerText = tongGiaTri.toLocaleString('vi-VN') + ' đ';
    if (elCntA) elCntA.innerText = cntA;
    if (elCntB) elCntB.innerText = cntB;
    if (elCntC) elCntC.innerText = cntC;

    // Render các hàng trong bảng
    let html = '';
    selectedAbcProducts.forEach((item, index) => {
        let badgeStyle = '';
        let note = '';
        if (item.ABC_Class === 'A') {
            badgeStyle = 'background: #ff4d4f; color: white;';
            note = 'Chiếm ~80% giá trị vốn (Ưu tiên quản trị)';
        } else if (item.ABC_Class === 'B') {
            badgeStyle = 'background: #faad14; color: white;';
            note = 'Chiếm ~15% giá trị vốn (Mức kiểm soát vừa)';
        } else {
            badgeStyle = 'background: #52c41a; color: white;';
            note = 'Chiếm ~5% giá trị vốn (Hàng phổ thông)';
        }

        const imgTag = item.ImagePath
            ? `<img src="${item.ImagePath}" width="34" height="34" style="object-fit:cover; border-radius:4px; border:1px solid #e2e8f0; vertical-align:middle; margin-right:8px;">`
            : `<div style="width:34px; height:34px; background:#f1f5f9; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; color:#94a3b8; margin-right:8px; vertical-align:middle;"><i class="fa-solid fa-box" style="font-size:14px;"></i></div>`;

        html += `
            <tr style="border-bottom: 1px solid #f1f5f9; height: 48px; transition: background 0.15s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'">
                <td style="color:#0088FF; font-weight:700; padding-left:14px; font-size:13px;">${item.ProductID}</td>
                <td style="padding-left:14px; color:#1e293b; font-weight:500; font-size:13px;">
                    ${imgTag}
                    <span>${item.Name}</span>
                </td>
                <td style="padding-left:10px; font-size:12.5px; color:#475569; font-family: monospace;">
                    <i class="fa-solid fa-barcode" style="color:#94a3b8; margin-right:4px;"></i>${item.Barcode || '---'}
                </td>
                <td style="text-align: center; font-weight:700; color:${item.CurrentStock <= 5 ? '#e53e3e' : '#1e293b'}; font-size:13px;">
                    ${item.CurrentStock} <small style="font-weight:normal; color:#64748b;">${item.Unit || 'Túi'}</small>
                </td>
                <td style="text-align: right; font-weight: 700; padding-right:16px; color:#16a34a; font-size:13.5px;">
                    ${Number(item.TotalValue || 0).toLocaleString('vi-VN')} đ
                </td>
                <td style="text-align: center; font-weight:700; color:#0284c7; font-size:13px;">
                    ${item.CumulativePercentage}%
                </td>
                <td style="text-align: center;">
                    <span style="display:inline-block; padding: 3px 12px; border-radius: 4px; font-weight: 800; font-size:12px; ${badgeStyle}">${item.ABC_Class}</span>
                    <small style="display:block; color:#64748b; font-size:11px; margin-top:2px;">${note}</small>
                </td>
                <td style="text-align: center;">
                    <button onclick="xoaSPKhoiDanhSachABC('${item.ProductID}')" title="Bỏ xem sản phẩm này"
                        style="background: transparent; border: none; color: #94a3b8; cursor: pointer; padding: 6px; border-radius: 4px; font-size: 14px; transition: color 0.15s;"
                        onmouseover="this.style.color='#ef4444'" onmouseout="this.style.color='#94a3b8'">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </td>
            </tr>
        `;
    });

    tbody.innerHTML = html;
}

// ==============================================================
// 3. TÌM KIẾM SẢN PHẨM AUTOCOMPLETE (THANH TÌM KIẾM)
// ==============================================================
function timKiemSPABCAutoComplete() {
    const input = document.getElementById('abc_SearchProduct');
    const resultsContainer = document.getElementById('abc_SearchResults');
    const clearBtn = document.getElementById('abc_SearchClear');
    if (!input || !resultsContainer) return;

    const kw = input.value.trim().toLowerCase();

    if (clearBtn) clearBtn.style.display = kw ? 'block' : 'none';

    if (!kw) {
        resultsContainer.style.display = 'none';
        return;
    }

    // Đảm bảo dữ liệu đã nạp
    if (allAbcData.length === 0) {
        resultsContainer.innerHTML = `<div style="padding: 12px; text-align: center; color: #888;">Đang kết nối dữ liệu...</div>`;
        resultsContainer.style.display = 'block';
        initABCView().then(() => timKiemSPABCAutoComplete());
        return;
    }

    const filtered = allAbcData.filter(item => {
        const name = (item.Name || '').toLowerCase();
        const id = (item.ProductID || '').toLowerCase();
        const barcode = (item.Barcode || '').toLowerCase();
        return name.includes(kw) || id.includes(kw) || barcode.includes(kw);
    });

    if (filtered.length === 0) {
        resultsContainer.innerHTML = `
            <div style="padding: 14px; text-align: center; color: #64748b; font-size: 13px;">
                <i class="fa-solid fa-magnifying-glass" style="margin-right: 6px; color: #94a3b8;"></i> Không tìm thấy sản phẩm nào khớp với "<b>${input.value}</b>"
            </div>
        `;
        resultsContainer.style.display = 'block';
        return;
    }

    let html = '';
    filtered.slice(0, 10).forEach(item => {
        const isSelected = selectedAbcProducts.some(p => p.ProductID === item.ProductID);
        const badgeColor = item.ABC_Class === 'A' ? '#ff4d4f' : (item.ABC_Class === 'B' ? '#faad14' : '#52c41a');

        const imgTag = item.ImagePath
            ? `<img src="${item.ImagePath}" width="38" height="38" style="object-fit:cover; border-radius:4px; border:1px solid #e2e8f0;">`
            : `<div style="width:38px; height:38px; background:#f1f5f9; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; color:#94a3b8;"><i class="fa-solid fa-box"></i></div>`;

        html += `
            <div onclick="themSPVaoDanhSachABC('${item.ProductID}')"
                style="display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; border-bottom: 1px solid #f1f5f9; cursor: pointer; transition: background 0.15s; ${isSelected ? 'background: #f0fdf4;' : ''}"
                onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='${isSelected ? '#f0fdf4' : 'transparent'}'">
                <div style="display: flex; align-items: center; gap: 10px;">
                    ${imgTag}
                    <div>
                        <div style="font-size: 13px; font-weight: 600; color: #1e293b;">${item.Name}</div>
                        <div style="font-size: 11.5px; color: #64748b; display: flex; gap: 12px; margin-top: 2px;">
                            <span>Mã: <b style="color: #0088FF;">${item.ProductID}</b></span>
                            <span>Barcode: <b>${item.Barcode || '---'}</b></span>
                        </div>
                    </div>
                </div>
                <div style="text-align: right; display: flex; align-items: center; gap: 12px;">
                    <div>
                        <div style="font-size: 12.5px; font-weight: 700; color: #16a34a;">${Number(item.TotalValue || 0).toLocaleString('vi-VN')} đ</div>
                        <div style="font-size: 11px; color: #64748b;">Tồn: <b>${item.CurrentStock}</b></div>
                    </div>
                    <span style="display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 800; color: white; background: ${badgeColor};">
                        Nhóm ${item.ABC_Class}
                    </span>
                    ${isSelected ? '<span style="color:#16a34a; font-size:13px;" title="Đã có trong danh sách"><i class="fa-solid fa-circle-check"></i></span>' : '<span style="color:#0088FF; font-size:13px;"><i class="fa-solid fa-plus"></i></span>'}
                </div>
            </div>
        `;
    });

    resultsContainer.innerHTML = html;
    resultsContainer.style.display = 'block';
}

function xuLyPhimTimKiemABC(e) {
    if (e.key === 'Enter') {
        const input = document.getElementById('abc_SearchProduct');
        const kw = input ? input.value.trim().toLowerCase() : '';
        if (!kw) return;

        // Ưu tiên chọn sản phẩm đầu tiên trong danh sách lọc
        const found = allAbcData.find(item =>
            (item.ProductID || '').toLowerCase() === kw ||
            (item.Barcode || '').toLowerCase() === kw ||
            (item.Name || '').toLowerCase().includes(kw)
        );

        if (found) {
            themSPVaoDanhSachABC(found.ProductID);
        } else {
            showToastABC(`Không tìm thấy sản phẩm khớp với "${kw}"`, "warning");
        }
    } else if (e.key === 'Escape') {
        xoaTimKiemABC();
    }
}

function xoaTimKiemABC() {
    const input = document.getElementById('abc_SearchProduct');
    const results = document.getElementById('abc_SearchResults');
    const clearBtn = document.getElementById('abc_SearchClear');
    if (input) input.value = '';
    if (results) results.style.display = 'none';
    if (clearBtn) clearBtn.style.display = 'none';
}

// Ẩn dropdown autocomplete khi click ra ngoài
document.addEventListener('click', function (e) {
    const searchContainer = document.getElementById('abc_SearchProduct');
    const resultsContainer = document.getElementById('abc_SearchResults');
    if (searchContainer && resultsContainer) {
        if (!searchContainer.contains(e.target) && !resultsContainer.contains(e.target)) {
            resultsContainer.style.display = 'none';
        }
    }
});

// ==============================================================
// 4. QUẢN LÝ THÊM / XÓA SẢN PHẨM TRONG BẢNG PHÂN TÍCH
// ==============================================================
function themSPVaoDanhSachABC(productID) {
    const product = allAbcData.find(p => p.ProductID === productID);
    if (!product) {
        showToastABC("Không tìm thấy thông tin sản phẩm!", "error");
        return;
    }

    const isAlready = selectedAbcProducts.some(p => p.ProductID === productID);
    if (isAlready) {
        showToastABC(`Sản phẩm [${product.ProductID}] đã có trong bảng phân tích ABC!`, "info");
    } else {
        selectedAbcProducts.unshift(product); // Thêm lên đầu danh sách để dễ theo dõi
        playBeepABC();
        showToastABC(`Đã thêm [${product.Name}] vào phân tích ABC (Nhóm ${product.ABC_Class})`, "success");
    }

    xoaTimKiemABC();
    renderBangABCHienTai();
}

function xoaSPKhoiDanhSachABC(productID) {
    const idx = selectedAbcProducts.findIndex(p => p.ProductID === productID);
    if (idx !== -1) {
        const removed = selectedAbcProducts.splice(idx, 1)[0];
        showToastABC(`Đã bỏ sản phẩm [${removed.ProductID}] khỏi danh sách xem`, "info");
        renderBangABCHienTai();
    }
}

function xoaToanBoDanhSachABC() {
    if (selectedAbcProducts.length === 0) return;
    if (confirm("Bạn có chắc chắn muốn xóa toàn bộ danh sách sản phẩm đang xem phân tích ABC?")) {
        selectedAbcProducts = [];
        showToastABC("Đã xóa danh sách xem. Bảng trở về trạng thái trống.", "info");
        renderBangABCHienTai();
    }
}

function xemTatCaSanPhamABC() {
    if (allAbcData.length === 0) {
        initABCView().then(() => {
            selectedAbcProducts = [...allAbcData];
            renderBangABCHienTai();
            showToastABC(`Đang hiển thị toàn bộ ${allAbcData.length} sản phẩm trong kho!`, "success");
        });
    } else {
        selectedAbcProducts = [...allAbcData];
        renderBangABCHienTai();
        showToastABC(`Đang hiển thị toàn bộ ${allAbcData.length} sản phẩm trong kho!`, "success");
    }
}

// ==============================================================
// 5. CHỨC NĂNG QUÉT MÃ BARCODE (MÁY BẮN HOẶC CAMERA)
// ==============================================================
function xuLyQuetBarcodeABC(e) {
    if (e.key === 'Enter') {
        const input = document.getElementById('abc_BarcodeInput');
        if (!input) return;
        const code = input.value.trim();
        if (!code) return;

        // Tìm kiếm chính xác theo Barcode hoặc SKU
        const found = allAbcData.find(item => 
            (item.Barcode && item.Barcode.trim() === code) ||
            (item.ProductID && item.ProductID.toLowerCase() === code.toLowerCase())
        );

        if (found) {
            themSPVaoDanhSachABC(found.ProductID);
            input.value = '';
            input.focus();
        } else {
            showToastABC(`Không tìm thấy sản phẩm có mã Barcode/SKU: "${code}"`, "error");
            input.select();
        }
    }
}

// Mở modal Camera quét Barcode
async function kichHoatCameraQuetBarcodeABC() {
    const modal = document.getElementById('modalCameraBarcodeABC');
    const video = document.getElementById('abc_CameraVideo');
    const statusText = document.getElementById('abc_CameraStatus');

    if (modal) modal.style.display = 'block';

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (statusText) statusText.innerText = "Trình duyệt không hỗ trợ trực tiếp Camera. Vui lòng nhập mã Barcode bên dưới.";
        return;
    }

    try {
        if (statusText) statusText.innerText = "Đang khởi động Camera...";
        abcCameraStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' }
        });
        if (video) {
            video.srcObject = abcCameraStream;
            video.play();
        }

        if (statusText) statusText.innerText = "Đang quét mã vạch qua Camera... Vui lòng giữ cố định mã trước ống kính.";

        // Nếu trình duyệt hỗ trợ BarcodeDetector API chuẩn HTML5
        if ('BarcodeDetector' in window) {
            const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code', 'upc_a', 'upc_e'] });
            abcScanInterval = setInterval(async () => {
                try {
                    if (video.readyState === video.HAVE_ENOUGH_DATA) {
                        const barcodes = await detector.detect(video);
                        if (barcodes.length > 0) {
                            const rawVal = barcodes[0].rawValue;
                            console.log("Đã phát hiện Barcode từ Camera:", rawVal);
                            clearInterval(abcScanInterval);
                            dongModalCameraBarcodeABC();
                            
                            // Xử lý nạp sản phẩm
                            const found = allAbcData.find(i => (i.Barcode && i.Barcode.trim() === rawVal) || i.ProductID.toLowerCase() === rawVal.toLowerCase());
                            if (found) {
                                themSPVaoDanhSachABC(found.ProductID);
                            } else {
                                showToastABC(`Mã barcode quét được: "${rawVal}" không khớp sản phẩm nào!`, "warning");
                            }
                        }
                    }
                } catch (err) {}
            }, 300);
        }
    } catch (err) {
        console.error("Không thể mở camera:", err);
        if (statusText) statusText.innerText = "Không thể truy cập camera (Chưa cấp quyền hoặc camera bận). Bạn có thể gõ mã trực tiếp.";
    }
}

function dongModalCameraBarcodeABC() {
    const modal = document.getElementById('modalCameraBarcodeABC');
    if (modal) modal.style.display = 'none';

    if (abcScanInterval) {
        clearInterval(abcScanInterval);
        abcScanInterval = null;
    }
    if (abcCameraStream) {
        abcCameraStream.getTracks().forEach(track => track.stop());
        abcCameraStream = null;
    }
}

function nhapThuCongBarcodeTuCamera() {
    const input = document.getElementById('abc_CameraManualInput');
    if (!input) return;
    const code = input.value.trim();
    if (!code) return;

    const found = allAbcData.find(item => 
        (item.Barcode && item.Barcode.trim() === code) ||
        (item.ProductID && item.ProductID.toLowerCase() === code.toLowerCase())
    );

    if (found) {
        dongModalCameraBarcodeABC();
        themSPVaoDanhSachABC(found.ProductID);
        input.value = '';
    } else {
        showToastABC(`Không tìm thấy sản phẩm có mã "${code}"`, "error");
    }
}

// ==============================================================
// 6. CHỨC NĂNG CHỌN NHIỀU SẢN PHẨM (MODAL CHỌN NHANH)
// ==============================================================
function moModalChonNhieuABC() {
    // Đảm bảo dữ liệu đã có
    if (allAbcData.length === 0) {
        initABCView().then(() => moModalChonNhieuABC());
        return;
    }

    // Đưa các sản phẩm đang có sẵn vào tập tạm thời
    modalTempSelectedIds = new Set(selectedAbcProducts.map(p => p.ProductID));
    modalCurrentFilter = 'ALL';

    const searchInput = document.getElementById('modalABC_SearchInput');
    if (searchInput) searchInput.value = '';

    // Reset các tab filter
    document.querySelectorAll('.btn-filter-abc').forEach(btn => {
        btn.style.background = 'transparent';
        btn.style.color = '#64748b';
        btn.style.fontWeight = '500';
    });
    const defaultBtn = document.querySelector('.btn-filter-abc[data-filter="ALL"]') || document.querySelector('.btn-filter-abc');
    if (defaultBtn) {
        defaultBtn.style.background = 'white';
        defaultBtn.style.color = '#0088FF';
        defaultBtn.style.fontWeight = '700';
    }

    renderModalProductListABC();

    const modal = document.getElementById('modalChonNhieuABC');
    if (modal) modal.style.display = 'block';
}

function locModalABC() {
    renderModalProductListABC();
}

function locNhomModalABC(group, btn) {
    modalCurrentFilter = group;
    document.querySelectorAll('.btn-filter-abc').forEach(b => {
        b.style.background = 'transparent';
        b.style.color = '#64748b';
        b.style.fontWeight = '500';
    });
    if (btn) {
        btn.style.background = 'white';
        btn.style.color = '#0088FF';
        btn.style.fontWeight = '700';
    }
    renderModalProductListABC();
}

function renderModalProductListABC() {
    const container = document.getElementById('modalABC_ProductList');
    const searchInput = document.getElementById('modalABC_SearchInput');
    const filterCount = document.getElementById('modalABC_FilterCount');
    const selectedCount = document.getElementById('modalABC_SelectedCount');
    const checkAllBox = document.getElementById('modalABC_CheckAll');

    if (!container) return;

    const kw = searchInput ? searchInput.value.trim().toLowerCase() : '';

    // Lọc theo từ khóa và nhóm A, B, C
    const filtered = allAbcData.filter(item => {
        const matchesGroup = modalCurrentFilter === 'ALL' || item.ABC_Class === modalCurrentFilter;
        const matchesKw = !kw || 
            (item.Name || '').toLowerCase().includes(kw) ||
            (item.ProductID || '').toLowerCase().includes(kw) ||
            (item.Barcode || '').toLowerCase().includes(kw);
        return matchesGroup && matchesKw;
    });

    if (filterCount) filterCount.innerText = `${filtered.length} sản phẩm phù hợp`;
    if (selectedCount) selectedCount.innerText = modalTempSelectedIds.size;

    // Cập nhật trạng thái checkbox "Chọn tất cả"
    if (checkAllBox) {
        const allChecked = filtered.length > 0 && filtered.every(p => modalTempSelectedIds.has(p.ProductID));
        checkAllBox.checked = allChecked;
    }

    if (filtered.length === 0) {
        container.innerHTML = `
            <div style="padding: 40px 20px; text-align: center; color: #94a3b8;">
                <i class="fa-solid fa-box-open" style="font-size: 36px; margin-bottom: 8px;"></i>
                <div style="font-size: 14px;">Không tìm thấy sản phẩm nào phù hợp với bộ lọc</div>
            </div>
        `;
        return;
    }

    let html = '';
    filtered.forEach(item => {
        const isChecked = modalTempSelectedIds.has(item.ProductID);
        const badgeColor = item.ABC_Class === 'A' ? '#ff4d4f' : (item.ABC_Class === 'B' ? '#faad14' : '#52c41a');

        const imgTag = item.ImagePath
            ? `<img src="${item.ImagePath}" width="42" height="42" style="object-fit:cover; border-radius:6px; border:1px solid #e2e8f0;">`
            : `<div style="width:42px; height:42px; background:#f1f5f9; border-radius:6px; display:inline-flex; align-items:center; justify-content:center; color:#94a3b8;"><i class="fa-solid fa-box"></i></div>`;

        html += `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; border-bottom: 1px solid #f1f5f9; border-radius: 6px; transition: background 0.15s; ${isChecked ? 'background: #eff6ff;' : ''}"
                onmouseover="this.style.background='${isChecked ? '#eff6ff' : '#f8fafc'}'" onmouseout="this.style.background='${isChecked ? '#eff6ff' : 'transparent'}'">
                <div style="display: flex; align-items: center; gap: 12px;">
                    <input type="checkbox" onchange="toggleChonSPModalABC('${item.ProductID}', this.checked)" ${isChecked ? 'checked' : ''}
                        style="width: 17px; height: 17px; cursor: pointer; accent-color: #0088FF;">
                    ${imgTag}
                    <div>
                        <div style="font-size: 13.5px; font-weight: 600; color: #1e293b;">${item.Name}</div>
                        <div style="font-size: 12px; color: #64748b; display: flex; gap: 12px; margin-top: 3px;">
                            <span>Mã SKU: <b style="color: #0088FF;">${item.ProductID}</b></span>
                            <span>Mã vạch: <b>${item.Barcode || '---'}</b></span>
                        </div>
                    </div>
                </div>
                <div style="text-align: right; display: flex; align-items: center; gap: 14px;">
                    <div>
                        <div style="font-size: 13px; font-weight: 700; color: #16a34a;">${Number(item.TotalValue || 0).toLocaleString('vi-VN')} đ</div>
                        <div style="font-size: 11.5px; color: #64748b;">Tồn kho: <b style="color: ${item.CurrentStock <= 5 ? '#e53e3e' : '#1e293b'};">${item.CurrentStock}</b></div>
                    </div>
                    <span style="display: inline-block; padding: 3px 10px; border-radius: 4px; font-size: 12px; font-weight: 800; color: white; background: ${badgeColor}; min-width: 60px; text-align: center;">
                        Nhóm ${item.ABC_Class}
                    </span>
                </div>
            </div>
        `;
    });

    container.innerHTML = html;
}

function toggleChonSPModalABC(productID, checked) {
    if (checked) {
        modalTempSelectedIds.add(productID);
    } else {
        modalTempSelectedIds.delete(productID);
    }

    const selectedCount = document.getElementById('modalABC_SelectedCount');
    if (selectedCount) selectedCount.innerText = modalTempSelectedIds.size;

    // Cập nhật lại check all
    const searchInput = document.getElementById('modalABC_SearchInput');
    const kw = searchInput ? searchInput.value.trim().toLowerCase() : '';
    const filtered = allAbcData.filter(item => {
        const matchesGroup = modalCurrentFilter === 'ALL' || item.ABC_Class === modalCurrentFilter;
        const matchesKw = !kw || (item.Name || '').toLowerCase().includes(kw) || (item.ProductID || '').toLowerCase().includes(kw);
        return matchesGroup && matchesKw;
    });
    const checkAllBox = document.getElementById('modalABC_CheckAll');
    if (checkAllBox) {
        checkAllBox.checked = filtered.length > 0 && filtered.every(p => modalTempSelectedIds.has(p.ProductID));
    }
}

function toggleChonTatCaModalABC(checked) {
    const searchInput = document.getElementById('modalABC_SearchInput');
    const kw = searchInput ? searchInput.value.trim().toLowerCase() : '';
    const filtered = allAbcData.filter(item => {
        const matchesGroup = modalCurrentFilter === 'ALL' || item.ABC_Class === modalCurrentFilter;
        const matchesKw = !kw || (item.Name || '').toLowerCase().includes(kw) || (item.ProductID || '').toLowerCase().includes(kw);
        return matchesGroup && matchesKw;
    });

    filtered.forEach(item => {
        if (checked) {
            modalTempSelectedIds.add(item.ProductID);
        } else {
            modalTempSelectedIds.delete(item.ProductID);
        }
    });

    renderModalProductListABC();
}

function xacNhanChonNhieuModalABC() {
    selectedAbcProducts = allAbcData.filter(p => modalTempSelectedIds.has(p.ProductID));
    dongModal('modalChonNhieuABC');
    playBeepABC();
    renderBangABCHienTai();
    showToastABC(`Đã cập nhật danh sách xem: ${selectedAbcProducts.length} sản phẩm`, "success");
}
