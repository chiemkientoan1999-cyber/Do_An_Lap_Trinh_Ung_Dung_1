// =============================================
// QUẢN LÝ NHÀ CUNG CẤP (SUPPLIER MANAGEMENT)
// =============================================

let isEditSupplier = false;

async function loadDanhSachNhaCungCap() {
    const tbody = document.getElementById('bangNhaCungCap');
    if (!tbody) return;

    try {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 20px; color:#888;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu nhà cung cấp...</td></tr>`;

        const res = await fetch('http://localhost:3000/api/nhacungcap');
        if (!res.ok) throw new Error("Không thể tải danh sách nhà cung cấp");

        const data = await res.json();

        if (data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 30px; color:#888;">Chưa có nhà cung cấp nào. Hãy bấm "Thêm nhà cung cấp" để tạo!</td></tr>`;
            return;
        }

        let html = '';
        data.forEach((sup, idx) => {
            html += `
                <tr style="border-bottom: 1px solid #f0f0f0; height: 50px;">
                    <td style="text-align: center; color: #888;">${idx + 1}</td>
                    <td style="color: #0088FF; font-weight: 600; padding-left: 10px;">${sup.SupplierID}</td>
                    <td style="padding-left: 10px; font-weight: 500; color: #333;">${sup.SupplierName}</td>
                    <td style="padding-left: 10px; color: #555;">${sup.Phone || '---'}</td>
                    <td style="padding-left: 10px; color: #555;">${sup.ContactInfo || '---'}</td>
                    <td style="padding-left: 10px; color: #555;">${sup.Address || '---'}</td>
                    <td style="text-align: center; font-weight: bold; color: #0088FF;">${sup.LeadTimeDays || 3} ngày</td>
                    <td style="text-align: center;">
                        <button onclick="moModalSuaNCC('${sup.SupplierID}', '${sup.SupplierName.replace(/'/g, "\\'")}', '${sup.Phone || ''}', '${sup.ContactInfo || ''}', '${sup.Address || ''}', ${sup.LeadTimeDays || 3})" 
                            style="background:none; border:none; color:#0088FF; cursor:pointer; font-size:15px; margin-right:8px;" title="Chỉnh sửa"><i class="fa-solid fa-pen-to-square"></i></button>
                        <button onclick="xoaNhaCungCap('${sup.SupplierID}')" 
                            style="background:none; border:none; color:#dc3545; cursor:pointer; font-size:15px;" title="Xóa"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `;
        });
        tbody.innerHTML = html;
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 20px; color:red;">Lỗi tải dữ liệu: ${e.message}</td></tr>`;
    }
}

function moModalThemNCC() {
    isEditSupplier = false;
    document.getElementById('modalNCCTitle').innerText = "Thêm nhà cung cấp mới";
    document.getElementById('ncc_ID').value = 'S0' + Math.floor(6 + Math.random() * 20);
    document.getElementById('ncc_ID').disabled = false;
    document.getElementById('ncc_Name').value = '';
    document.getElementById('ncc_Phone').value = '';
    document.getElementById('ncc_Email').value = '';
    document.getElementById('ncc_Address').value = '';
    document.getElementById('ncc_LeadTime').value = '3';
    document.getElementById('modalNhaCungCap').style.display = 'block';
}

function moModalSuaNCC(id, name, phone, email, address, leadTime) {
    isEditSupplier = true;
    document.getElementById('modalNCCTitle').innerText = "Chỉnh sửa nhà cung cấp: " + id;
    document.getElementById('ncc_ID').value = id;
    document.getElementById('ncc_ID').disabled = true;
    document.getElementById('ncc_Name').value = name;
    document.getElementById('ncc_Phone').value = phone;
    document.getElementById('ncc_Email').value = email;
    document.getElementById('ncc_Address').value = address;
    document.getElementById('ncc_LeadTime').value = leadTime || 3;
    document.getElementById('modalNhaCungCap').style.display = 'block';
}

async function luuNhaCungCap(e) {
    if (e) e.preventDefault();

    const id = document.getElementById('ncc_ID').value.trim();
    const name = document.getElementById('ncc_Name').value.trim();
    const phone = document.getElementById('ncc_Phone').value.trim();
    const email = document.getElementById('ncc_Email').value.trim();
    const address = document.getElementById('ncc_Address').value.trim();
    const leadTime = parseInt(document.getElementById('ncc_LeadTime').value) || 3;

    if (!id || !name) {
        alert("Vui lòng điền mã và tên nhà cung cấp!");
        return;
    }

    const payload = {
        SupplierID: id,
        SupplierName: name,
        Phone: phone,
        ContactInfo: email,
        Address: address,
        LeadTimeDays: leadTime
    };

    try {
        const url = isEditSupplier ? `http://localhost:3000/api/nhacungcap/${id}` : `http://localhost:3000/api/nhacungcap`;
        const method = isEditSupplier ? 'PUT' : 'POST';

        const res = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res.ok) {
            alert(isEditSupplier ? "Cập nhật nhà cung cấp thành công!" : "Thêm nhà cung cấp thành công!");
            document.getElementById('modalNhaCungCap').style.display = 'none';
            loadDanhSachNhaCungCap();
            if (typeof loadNhaCungCap === 'function') loadNhaCungCap(); // Cập nhật dropdown ở trang Nhập hàng
        } else {
            const err = await res.text();
            alert("Lỗi: " + err);
        }
    } catch (e) {
        alert("Lỗi kết nối máy chủ: " + e.message);
    }
}

async function xoaNhaCungCap(id) {
    if (!confirm(`Bạn có chắc chắn muốn xóa Nhà cung cấp [${id}] không?`)) return;

    try {
        const res = await fetch(`http://localhost:3000/api/nhacungcap/${id}`, {
            method: 'DELETE'
        });

        if (res.ok) {
            alert("Đã xóa nhà cung cấp thành công!");
            loadDanhSachNhaCungCap();
        } else {
            const err = await res.text();
            alert(err);
        }
    } catch (e) {
        alert("Lỗi kết nối máy chủ: " + e.message);
    }
}
