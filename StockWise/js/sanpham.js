// =============================================
// QUẢN LÝ SẢN PHẨM (TÍCH HỢP REST API VỚI BACKEND)
// =============================================

let danhSachNhomSanPham = [];
let selectedGroup = null;
let selectedVariantID = null;
let isEditing = false;
const API_URL = 'http://localhost:3000/api';

// =============================================
// 1. TẢI DỮ LIỆU TỪ SERVER & GOM NHÓM
// =============================================
async function loadCacThuocTinhMoi() {
    try {
        const response = await fetch(`${API_URL}/sanpham`);
        if (!response.ok) throw new Error("Không thể kết nối đến Server");

        const flatData = await response.json();

        // Thuật toán: Chuyển đổi dữ liệu phẳng từ SQL thành mảng Group -> Variants để UI hiển thị theo kiểu Sapo
        let groups = {};
        flatData.forEach(item => {
            // Lấy tên gốc làm GroupName để gom nhóm (VD: "Hạt SmartHeart - Puppy..." -> "Hạt SmartHeart")
            let groupName = item.Name.split(' - ')[0].trim();
            let groupID = 'GRP_' + btoa(unescape(encodeURIComponent(groupName))).replace(/[^a-zA-Z0-9]/g, '');

            if (!groups[groupID]) {
                groups[groupID] = {
                    GroupID: groupID,
                    GroupName: groupName,
                    Category: item.CategoryID,
                    CategoryName: item.CategoryName || item.CategoryID,
                    Brand: item.Brand || 'Khác',
                    CreatedDate: 'Tự động',
                    UpdatedDate: 'Tự động',
                    Variants: []
                };
            }

            // Xử lý đường dẫn ảnh (thêm domain của backend nếu là đường dẫn tĩnh)
            let imgUrl = '';
            if (item.ImagePath) {
                imgUrl = item.ImagePath.startsWith('http') ? item.ImagePath : `http://localhost:3000${item.ImagePath}`;
            }

            const extractedFlavor = item.Name.includes(' - ') ? item.Name.split(' - ').slice(1).join(' - ').trim() : '';
            const flavorLabel = (item.Flavor && item.Flavor !== 'Tiêu chuẩn') ? item.Flavor : (extractedFlavor || 'Tiêu chuẩn');

            groups[groupID].Variants.push({
                ProductID: item.ProductID,
                Name: flavorLabel !== 'Tiêu chuẩn' ? `${groupName} - ${flavorLabel}` : item.Name,
                Flavor: flavorLabel,
                Barcode: item.Barcode,
                Weight: item.Weight,
                Unit: item.Unit,
                Price: item.Price,
                CurrentStock: item.CurrentStock,
                AvailableStock: item.CurrentStock, // Chưa có xuất kho đang chờ, nên Tồn = Có thể bán
                MinStock: item.MinStockLevel,
                ImagePath: imgUrl,
                SupplierID: item.SupplierID
            });
        });

        danhSachNhomSanPham = Object.values(groups);

        loadBoLoc();
        loadDanhSach();
        loadCanhBaoTonKho();

    } catch (error) {
        console.error("Lỗi khi tải dữ liệu từ API:", error);
    }
}

// =============================================
// 2. KHỞI TẠO BỘ LỌC TỰ ĐỘNG
// =============================================
function loadBoLoc() {
    let catMap = new Map();
    danhSachNhomSanPham.forEach(item => {
        if (item.Category) catMap.set(item.Category, item.CategoryName || item.Category);
    });
    let brands = [...new Set(danhSachNhomSanPham.map(item => item.Brand))].filter(Boolean);

    let filterCategory = document.getElementById('filterCategory');
    let filterSupplier = document.getElementById('filterSupplier');

    if (filterCategory) {
        filterCategory.innerHTML = '<option value="">Loại sản phẩm</option>' +
            Array.from(catMap.entries()).map(([id, name]) => `<option value="${id}">${name}</option>`).join('');
    }
    if (filterSupplier) {
        filterSupplier.innerHTML = '<option value="">Nhãn hiệu</option>' + brands.map(b => `<option value="${b}">${b}</option>`).join('');
    }
}

function timKiemSanPham() {
    let keyword = document.getElementById('searchInput')?.value.toLowerCase() || '';
    let category = document.getElementById('filterCategory')?.value || '';
    let brand = document.getElementById('filterSupplier')?.value || '';

    let ketQuaLoc = danhSachNhomSanPham.filter(group => {
        let matchKeyword = group.GroupName.toLowerCase().includes(keyword) ||
            group.Variants.some(v =>
                v.ProductID.toLowerCase().includes(keyword) ||
                v.Name.toLowerCase().includes(keyword) ||
                (v.Flavor && v.Flavor.toLowerCase().includes(keyword)) ||
                (v.Barcode && v.Barcode.toLowerCase().includes(keyword))
            );
        let matchCategory = (category === '' || group.Category === category);
        let matchBrand = (brand === '' || group.Brand === brand);
        return matchKeyword && matchCategory && matchBrand;
    });

    loadDanhSach(ketQuaLoc);
}

// =============================================
// 3. TÍNH TOÁN & CẢNH BÁO TỒN KHO
// =============================================
function loadCanhBaoTonKho() {
    const tbody = document.getElementById('bangCanhBao');
    const menuCanhBao = document.getElementById('menu-canhbao');
    if (!tbody) return;

    let html = '';
    let countWarning = 0;

    danhSachNhomSanPham.forEach(group => {
        group.Variants.forEach(v => {
            const min = v.MinStock !== undefined ? v.MinStock : 10;
            if (v.CurrentStock <= min) {
                countWarning++;
                const imgTag = v.ImagePath
                    ? `<img src="${v.ImagePath}" width="40" height="40" style="object-fit:cover; border-radius:4px;">`
                    : `<div style="width:40px; height:40px; background:#f0f0f0; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; color:#ccc;"><i class="fa-regular fa-image"></i></div>`;

                html += `
                    <tr style="border-bottom: 1px solid #f1f5f9; height: 52px; background: #fffcfc; transition: background 0.15s;" onmouseover="this.style.background='#fef2f2'" onmouseout="this.style.background='#fffcfc'">
                        <td style="text-align: center;">${imgTag}</td>
                        <td style="padding: 0 14px; color: #0088FF; font-weight: 600; font-size: 13.5px;">${v.ProductID}</td>
                        <td style="padding: 0 14px; color: #1e293b; font-weight: 500; font-size: 13.5px;">${v.Name}</td>
                        <td style="text-align: center; color: #64748b; font-size: 13px;">${v.Unit || 'Cái'}</td>
                        <td style="text-align: center; color: #dc3545; font-weight: 800; font-size: 15px;">
                            <span style="display:inline-flex; align-items:center; justify-content:center; min-width:32px; padding:2px 8px; background:#fff1f0; border:1px solid #ffa39e; border-radius:12px;">${v.CurrentStock}</span>
                        </td>
                        <td style="text-align: center; color: #64748b; font-weight: 600; font-size: 13px;">${min}</td>
                        <td style="text-align: center; color: #475569; font-weight: 500; font-size: 13px;">${group.Brand || '---'}</td>
                    </tr>
                `;
            }
        });
    });

    if (countWarning === 0) {
        html = `<tr><td colspan="7" style="text-align:center; padding: 40px; color: #888;">Kho hàng ổn định. Không có sản phẩm nào dưới định mức tồn tối thiểu.</td></tr>`;
    }
    tbody.innerHTML = html;

    // Hiển thị huy hiệu (Badge) số lượng cảnh báo màu đỏ lên thanh Sidebar
    if (menuCanhBao) {
        const aTag = menuCanhBao.querySelector('a');
        if (aTag) {
            if (countWarning > 0) {
                aTag.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Cảnh báo tồn kho <span style="background: #dc3545; color: white; border-radius: 12px; padding: 2px 7px; font-size: 11px; margin-left: 5px; font-weight: bold;">${countWarning}</span>`;
                aTag.style.color = '#dc3545';
            } else {
                aTag.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Cảnh báo tồn kho`;
                aTag.style.color = '';
            }
        }
    }
}

// =============================================
// 4. RENDER DANH SÁCH SẢN PHẨM CHÍNH
// =============================================
function loadDanhSach(dataToRender = null) {
    const tbody = document.getElementById('bangSanPham');
    if (!tbody) return;

    const dataList = dataToRender || danhSachNhomSanPham;
    let html = '';

    dataList.forEach((group) => {
        const totalStock = group.Variants.reduce((sum, v) => sum + v.CurrentStock, 0);
        const totalAvailable = group.Variants.reduce((sum, v) => sum + v.AvailableStock, 0);
        const totalMinStock = group.Variants.reduce((sum, v) => sum + (v.MinStock !== undefined ? v.MinStock : 10), 0);
        const variantCount = group.Variants.length;

        const isWarning = group.Variants.some(v => v.CurrentStock <= (v.MinStock !== undefined ? v.MinStock : 10));
        const stockStyle = totalStock <= totalMinStock ? 'color: #dc3545; font-weight: bold;' : 'color: #333; font-weight: 500;';
        const hasMultipleVariants = variantCount > 1;

        const expandIcon = hasMultipleVariants ? `<i id="icon_exp_${group.GroupID}" class="fa-solid fa-angle-right"></i>` : '';
        const expandAttr = hasMultipleVariants ? `onclick="toggleExpandGroup('${group.GroupID}')" style="cursor: pointer; color: #0088FF;"` : `style="color: #ccc;"`;
        const variantBadge = hasMultipleVariants
            ? `<span onclick="toggleExpandGroup('${group.GroupID}')" style="background: #e6f7ff; color: #0088FF; border: 1px solid #91d5ff; font-size: 11px; padding: 1px 8px; border-radius: 10px; margin-left: 8px; font-weight: 600; cursor: pointer;">${variantCount} phiên bản</span>`
            : '';

        const mainImg = group.Variants[0]?.ImagePath
            ? `<img src="${group.Variants[0].ImagePath}" width="40" height="40" style="object-fit:cover; border-radius:4px;" onclick="moModalXemAnh('${group.Variants[0].ImagePath}')">`
            : `<div style="width:40px; height:40px; background:#f0f0f0; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; color:#ccc;"><i class="fa-regular fa-image"></i></div>`;

        html += `
            <tr style="border-bottom: 1px solid #f0f0f0; height: 52px; background: white;">
                <td style="text-align: center;" ${expandAttr}>${expandIcon}</td>
                <td style="text-align: center;"><input type="checkbox"></td>
                <td style="text-align: center;">${mainImg}</td>
                <td style="padding-left: 10px;">
                    <a href="javascript:void(0)" onclick="moChiTietSanPhamGroup('${group.GroupID}')" style="color: #0088FF; font-weight: 600; text-decoration: none;">${group.GroupName}</a>
                    ${variantBadge}
                    ${isWarning ? '<i class="fa-solid fa-circle-exclamation" style="color: #dc3545; margin-left: 5px;" title="Có phiên bản dưới định mức"></i>' : ''}
                </td>
                <td style="padding: 0 10px; color: #555;">${group.CategoryName || group.Category}</td>
                <td style="padding: 0 10px; color: #555;">${group.Brand}</td>
                <td style="text-align: center; color: #333; font-weight: 500;">
                    ${totalAvailable}<br><small style="color:#888; font-weight:normal;">(${variantCount} bản)</small>
                </td>
                <td style="text-align: center; ${stockStyle}">
                    ${totalStock}<br><small style="color:#888; font-weight:normal;">(${variantCount} bản)</small>
                </td>
                <td style="text-align: center; color: #555; font-weight: 500;">
                    ${totalMinStock}<br><small style="color:#888; font-weight:normal;">(${variantCount} bản)</small>
                </td>
                <td style="text-align: center; color: #666;">${group.CreatedDate}</td>
            </tr>
        `;

        if (hasMultipleVariants) {
            html += `
                <tr id="expand_row_${group.GroupID}" style="display: none; background: #fafafa;">
                    <td colspan="10" style="padding: 10px 20px 20px 70px;">
                        <div style="background: white; border: 1px solid #e8e8e8; border-radius: 4px; padding: 10px;">
                            <table style="width: 100%; border-collapse: collapse; font-size: 12.5px;">
                                <thead>
                                    <tr style="color: #666; border-bottom: 1px solid #eee; text-align: left; height: 32px;">
                                        <th style="padding-left: 10px;">Phiên bản</th>
                                        <th style="text-align: center; width: 90px;">Tồn kho</th>
                                        <th style="text-align: center; width: 90px;">Tồn tối thiểu</th>
                                        <th style="text-align: center; width: 90px;">Có thể bán</th>
                                        <th style="text-align: right; width: 100px;">Giá bán lẻ</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${group.Variants.map(v => {
                const min = v.MinStock !== undefined ? v.MinStock : 10;
                const vWarn = v.CurrentStock <= min;
                return `
                                        <tr style="border-bottom: 1px solid #f5f5f5; height: 42px;">
                                            <td style="padding-left: 10px;">
                                                <div style="display:flex; align-items:center; gap:10px;">
                                                    <img src="${v.ImagePath || ''}" width="30" height="30" style="object-fit:cover; border-radius:4px;" onerror="this.style.display='none'">
                                                    <div>
                                                        <a href="javascript:void(0)" onclick="moChiTietSanPhamGroup('${group.GroupID}', '${v.ProductID}')" style="color:#0088FF; text-decoration:none;">${v.Name}</a><br>
                                                        <small style="color:#999;">${v.ProductID}</small>
                                                    </div>
                                                </div>
                                            </td>
                                            <td style="text-align: center; ${vWarn ? 'color: #dc3545; font-weight: bold;' : ''}">${v.CurrentStock}</td>
                                            <td style="text-align: center; color: #555;">${min}</td>
                                            <td style="text-align: center;">${v.AvailableStock}</td>
                                            <td style="text-align: right; font-weight:500;">${Number(v.Price || 0).toLocaleString()}đ</td>
                                        </tr>`;
            }).join('')}
                                </tbody>
                            </table>
                        </div>
                    </td>
                </tr>
            `;
        }
    });

    tbody.innerHTML = html;
}

function toggleExpandGroup(groupID) {
    const row = document.getElementById(`expand_row_${groupID}`);
    const icon = document.getElementById(`icon_exp_${groupID}`);
    if (!row || !icon) return;
    if (row.style.display === 'none') {
        row.style.display = 'table-row';
        icon.className = 'fa-solid fa-angle-down';
    } else {
        row.style.display = 'none';
        icon.className = 'fa-solid fa-angle-right';
    }
}

// =============================================
// 5. CHI TIẾT SẢN PHẨM & CHỌN PHIÊN BẢN
// =============================================
function moChiTietSanPhamGroup(groupID, activeProductID = null) {
    selectedGroup = danhSachNhomSanPham.find(g => g.GroupID === groupID);
    if (!selectedGroup) return;

    document.getElementById('sp_SubViewList').style.display = 'none';
    document.getElementById('sp_SubViewDetail').style.display = 'block';

    document.getElementById('det_MainTitle').innerText = selectedGroup.GroupName;
    document.getElementById('det_CategoryText').innerText = selectedGroup.CategoryName || selectedGroup.Category;
    document.getElementById('det_BrandText').innerText = selectedGroup.Brand;
    document.getElementById('det_CreatedDate').innerText = selectedGroup.CreatedDate;
    document.getElementById('det_UpdatedDate').innerText = selectedGroup.UpdatedDate;
    document.getElementById('det_VariantCount').innerText = selectedGroup.Variants.length;

    const imgListContainer = document.getElementById('det_ImageList');
    const uniqueImgs = [...new Set(selectedGroup.Variants.map(v => v.ImagePath).filter(Boolean))];
    imgListContainer.innerHTML = uniqueImgs.map(img =>
        `<img src="${img}" width="50" height="50" style="object-fit:cover; border-radius:4px; cursor:pointer; border:1px solid #ddd;" onclick="document.getElementById('var_BigImage').src=this.src; document.getElementById('var_BigImage').style.display='block';">`
    ).join('');

    const sidebarList = document.getElementById('det_VariantSidebarList');
    sidebarList.innerHTML = selectedGroup.Variants.map(v => {
        const min = v.MinStock !== undefined ? v.MinStock : 10;
        const isLow = v.CurrentStock <= min;
        return `
        <div id="v_item_${v.ProductID}" class="variant-select-card" onclick="chonPhienBanCon('${v.ProductID}')" style="display:flex; align-items:center; gap:10px; padding:10px; border-radius:6px; cursor:pointer; margin-bottom:6px; border:1px solid transparent; transition: all 0.15s;">
            <img src="${v.ImagePath || ''}" width="38" height="38" style="object-fit:cover; border-radius:4px; border:1px solid #eee;" onerror="this.style.display='none'">
            <div style="flex:1; min-width:0;">
                <div style="font-size:13px; font-weight:600; color:#1e293b;">${v.Flavor}</div>
                <div style="font-size:11.5px; color:#64748b; margin-top:2px;">
                    SKU: ${v.ProductID} · Tồn: <strong style="color:${isLow ? '#dc3545' : '#16a34a'};">${v.CurrentStock}</strong>
                </div>
            </div>
        </div>
        `;
    }).join('');

    const defaultProductID = activeProductID || selectedGroup.Variants[0].ProductID;
    chonPhienBanCon(defaultProductID);
}

function chonPhienBanCon(productID) {
    if (!selectedGroup) return;
    const variant = selectedGroup.Variants.find(v => v.ProductID === productID);
    if (!variant) return;

    selectedVariantID = productID;

    document.querySelectorAll('.variant-select-card').forEach(el => {
        el.style.background = 'white';
        el.style.border = '1px solid #f1f5f9';
    });
    const selectedItem = document.getElementById(`v_item_${productID}`);
    if (selectedItem) {
        selectedItem.style.background = '#e6f7ff';
        selectedItem.style.border = '1px solid #1890ff';
    }

    document.getElementById('var_FullName').innerText = variant.Name;
    document.getElementById('var_SKU').innerText = variant.ProductID;
    document.getElementById('var_Barcode').innerText = variant.Barcode || '---';
    document.getElementById('var_Weight').innerText = variant.Weight || '---';
    document.getElementById('var_Unit').innerText = variant.Unit || '---';
    document.getElementById('var_Flavor').innerText = variant.Flavor || '---';
    document.getElementById('var_Price').innerText = Number(variant.Price || 0).toLocaleString('vi-VN') + ' VND';

    const min = variant.MinStock !== undefined ? variant.MinStock : 10;
    const elStock = document.getElementById('var_CurrentStock');
    const elMinStock = document.getElementById('var_MinStock');
    if (elStock) {
        elStock.innerText = variant.CurrentStock;
        elStock.style.color = variant.CurrentStock <= min ? '#dc3545' : '#16a34a';
    }
    if (elMinStock) elMinStock.innerText = min;

    const bigImg = document.getElementById('var_BigImage');
    if (variant.ImagePath && variant.ImagePath.trim() !== '') {
        bigImg.src = variant.ImagePath;
        bigImg.style.display = 'block';
    } else {
        bigImg.src = '';
        bigImg.style.display = 'none';
    }
}

function quayLaiDanhSachSP() {
    document.getElementById('sp_SubViewDetail').style.display = 'none';
    document.getElementById('sp_SubViewList').style.display = 'block';
    selectedGroup = null;
    selectedVariantID = null;
}

// =============================================
// 6. THÊM, SỬA, XÓA SẢN PHẨM (Quy trình FETCH API)
// =============================================
async function loadNhaCungCapDropdownSP() {
    const supSelect = document.getElementById('f_SupplierID');
    if (!supSelect) return;
    try {
        const res = await fetch(`${API_URL}/nhacungcap`);
        if (!res.ok) return;
        const list = await res.json();
        const currentVal = supSelect.value;
        supSelect.innerHTML = '<option value="">-- Chọn nhà cung cấp --</option>' +
            list.map(s => `<option value="${s.SupplierID}">${s.SupplierName}</option>`).join('');
        if (currentVal) supSelect.value = currentVal;
    } catch (e) {
        console.error("Lỗi tải nhà cung cấp cho form sản phẩm:", e);
    }
}

async function moFormThem() {
    isEditing = false;
    selectedGroup = null;
    selectedVariantID = null;

    const form = document.getElementById('productForm');
    if (form) form.reset();
    await loadNhaCungCapDropdownSP();
    document.getElementById('formModalTitle').innerText = "Thêm sản phẩm mới";
    document.getElementById('formModal').style.display = 'block';
    document.getElementById('f_ProductID').readOnly = false; // Cho phép nhập mã SKU
}

async function moFormThemPhienBan() {
    if (!selectedGroup) return;
    isEditing = false;

    const form = document.getElementById('productForm');
    if (form) form.reset();
    await loadNhaCungCapDropdownSP();

    const firstVariant = selectedGroup.Variants[0] || {};
    document.getElementById('f_ProductID').readOnly = false;
    document.getElementById('f_ProductID').value = '';
    document.getElementById('f_Name').value = selectedGroup.GroupName;
    document.getElementById('f_Brand').value = selectedGroup.Brand || '';
    document.getElementById('f_Unit').value = firstVariant.Unit || 'Túi';

    let catSelect = document.getElementById('f_CategoryID');
    if (catSelect) catSelect.value = selectedGroup.Category || 'C01';

    let supSelect = document.getElementById('f_SupplierID');
    if (supSelect && firstVariant.SupplierID) supSelect.value = firstVariant.SupplierID;

    document.getElementById('formModalTitle').innerText = "Thêm phiên bản mới cho " + selectedGroup.GroupName;
    document.getElementById('formModal').style.display = 'block';
}

async function suaSanPham() {
    if (!selectedGroup || !selectedVariantID) return;
    isEditing = true;

    const variant = selectedGroup.Variants.find(v => v.ProductID === selectedVariantID);
    if (!variant) return;

    await loadNhaCungCapDropdownSP();

    document.getElementById('f_ProductID').value = variant.ProductID;
    document.getElementById('f_ProductID').readOnly = true; // Không cho phép sửa SKU khi Edit

    document.getElementById('f_Name').value = selectedGroup.GroupName;

    // Set combobox
    let catSelect = document.getElementById('f_CategoryID');
    Array.from(catSelect.options).forEach(opt => {
        if (opt.text === selectedGroup.Category || opt.value === selectedGroup.Category) opt.selected = true;
    });

    let supSelect = document.getElementById('f_SupplierID');
    if (supSelect) {
        Array.from(supSelect.options).forEach(opt => {
            if (opt.value === variant.SupplierID) opt.selected = true;
        });
    }

    document.getElementById('f_Brand').value = selectedGroup.Brand;
    document.getElementById('f_Barcode').value = variant.Barcode;
    document.getElementById('f_Weight').value = variant.Weight;
    document.getElementById('f_Unit').value = variant.Unit;
    document.getElementById('f_Flavor').value = variant.Flavor;
    document.getElementById('f_Price').value = variant.Price;
    document.getElementById('f_CurrentStock').value = variant.CurrentStock;
    document.getElementById('f_MinStockLevel').value = variant.MinStock !== undefined ? variant.MinStock : 10;

    document.getElementById('formModalTitle').innerText = "Chỉnh sửa phiên bản " + variant.Flavor;
    document.getElementById('formModal').style.display = 'block';
}

// Gửi Form lên Backend
document.getElementById('productForm')?.addEventListener('submit', async function (e) {
    e.preventDefault();

    const formData = new FormData();
    const productID = document.getElementById('f_ProductID').value;
    const rawName = (document.getElementById('f_Name').value || '').trim();
    const rawFlavor = (document.getElementById('f_Flavor').value || '').trim();
    const fullName = (rawFlavor && rawFlavor !== 'Tiêu chuẩn' && !rawName.includes(' - '))
        ? `${rawName} - ${rawFlavor}`
        : rawName;

    formData.append('ProductID', productID);
    formData.append('Name', fullName);
    formData.append('CategoryID', document.getElementById('f_CategoryID').value);
    formData.append('SupplierID', document.getElementById('f_SupplierID')?.value || '');
    formData.append('Brand', document.getElementById('f_Brand').value);
    formData.append('Barcode', document.getElementById('f_Barcode').value);
    formData.append('Weight', document.getElementById('f_Weight').value);
    formData.append('Unit', document.getElementById('f_Unit').value);
    formData.append('Flavor', rawFlavor || 'Tiêu chuẩn');
    formData.append('Price', document.getElementById('f_Price').value);
    formData.append('CurrentStock', document.getElementById('f_CurrentStock').value);
    formData.append('MinStockLevel', document.getElementById('f_MinStockLevel').value);
    formData.append('IncomingStock', document.getElementById('f_IncomingStock')?.value || '0');

    // Xử lý file ảnh
    const fileInput = document.getElementById('f_ImageFile');
    if (fileInput.files.length > 0) {
        formData.append('ImageFile', fileInput.files[0]);
    }

    try {
        const url = isEditing ? `${API_URL}/sanpham/${productID}` : `${API_URL}/sanpham`;
        const method = isEditing ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method: method,
            body: formData // Backend multer sẽ nhận dạng multipart/form-data
        });

        if (response.ok) {
            alert(isEditing ? "Cập nhật sản phẩm thành công!" : "Thêm sản phẩm thành công!");
            dongModal('formModal');
            if (isEditing) { quayLaiDanhSachSP(); } // Đưa về list để reset UI view detail

            // Cập nhật lại toàn bộ lưới dữ liệu từ Server
            await loadCacThuocTinhMoi();
        } else {
            const errorText = await response.text();
            alert("Lỗi máy chủ: " + errorText);
        }
    } catch (error) {
        console.error("Lỗi khi lưu form sản phẩm:", error);
        alert("Lỗi kết nối đến Backend Server!");
    }
});

// Xóa sản phẩm qua API (Áp dụng Soft Delete bên SQL)
async function xoaSanPham(productID = null) {
    const idToDelete = productID || selectedVariantID;
    if (!idToDelete) return;

    const spInfo = danhSachNhomSanPham.flatMap(g => g.Variants).find(v => v.ProductID === idToDelete);
    const tenSP = spInfo ? spInfo.Name : idToDelete;

    if (confirm(`Hành động này sẽ Xóa Mềm mã hàng "${tenSP}" khỏi hệ thống. Bạn có chắc chắn không?`)) {
        try {
            const response = await fetch(`${API_URL}/sanpham/${idToDelete}`, {
                method: 'DELETE'
            });

            if (response.ok) {
                alert("Đã đưa sản phẩm vào lưu trữ thành công!");
                quayLaiDanhSachSP();
                await loadCacThuocTinhMoi(); // Refresh dữ liệu
            } else {
                const errorText = await response.text();
                alert("Lỗi: " + errorText);
            }
        } catch (error) {
            console.error("Lỗi khi xóa sản phẩm:", error);
            alert("Không thể kết nối đến Backend Server!");
        }
    }
}

// =============================================
// 7. CÁC HÀM TIỆN ÍCH (MODAL)
// =============================================
function moModalXemAnh(imgSrc) {
    if (!imgSrc) return;
    document.getElementById('modal_ImgPreview').src = imgSrc;
    document.getElementById('modalXemAnh').style.display = 'block';
}

function dongModal(modalID) {
    const m = document.getElementById(modalID);
    if (m) m.style.display = 'none';
}

// =============================================
// KHỞI ĐỘNG KHI TẢI TRANG
// =============================================
document.addEventListener("DOMContentLoaded", function () {
    // Gọi hàm fetch API ngay khi file js được load
    loadCacThuocTinhMoi();
});