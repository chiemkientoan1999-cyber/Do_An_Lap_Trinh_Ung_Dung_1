// =============================================
// QUẢN LÝ TỔNG QUAN DASHBOARD & BIỂU ĐỒ TRỰC QUAN (CHART.JS)
// =============================================

let chartNhapXuat = null;
let chartDanhMuc = null;

async function loadDashboard() {
    try {
        // 1. Tải số liệu KPI tổng quan
        const resStats = await fetch('http://localhost:3000/api/dashboard');
        if (resStats.ok) {
            const data = await resStats.json();

            const elVal = document.getElementById('dash_TotalValue');
            const elProd = document.getElementById('dash_TotalProducts');
            const elItems = document.getElementById('dash_TotalItems');
            const elAlerts = document.getElementById('dash_TotalAlerts');
            const elImport = document.getElementById('dash_MonthImport');
            const elExport = document.getElementById('dash_MonthExport');

            if (elVal) elVal.innerText = Number(data.Total_Inventory_Value || 0).toLocaleString('vi-VN') + ' đ';
            if (elProd) elProd.innerText = data.Total_Products_Catalog || 0;
            if (elItems) elItems.innerText = Number(data.Total_Items_In_Stock || 0).toLocaleString('vi-VN');
            if (elAlerts) elAlerts.innerText = data.Total_Alerts || 0;
            if (elImport) elImport.innerText = Number(data.Total_Imported_This_Month || 0).toLocaleString('vi-VN');
            if (elExport) elExport.innerText = Number(data.Total_Exported_This_Month || 0).toLocaleString('vi-VN');
        }

        // 2. Tải dữ liệu biểu đồ
        const resCharts = await fetch('http://localhost:3000/api/dashboard/charts');
        if (resCharts.ok) {
            const chartData = await resCharts.json();
            renderCharts(chartData);
            renderTopProductsTable(chartData.topProducts || []);
        }
    } catch (e) {
        console.error("Lỗi tải dữ liệu Dashboard:", e);
    }
}

function renderCharts(data) {
    // 1. Biểu đồ tròn: Phân bổ Vốn theo Danh mục
    const ctxCat = document.getElementById('chartDanhMuc');
    if (ctxCat && data.categories && data.categories.length > 0) {
        if (chartDanhMuc) chartDanhMuc.destroy();

        const labels = data.categories.map(c => c.CategoryName);
        const values = data.categories.map(c => c.TotalValue);
        const colors = ['#0088FF', '#28a745', '#ffc107', '#17a2b8', '#6f42c1', '#fd7e14'];

        chartDanhMuc = new Chart(ctxCat, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: values,
                    backgroundColor: colors.slice(0, labels.length),
                    borderWidth: 2,
                    borderColor: '#ffffff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { boxWidth: 12, font: { size: 12, family: "'Segoe UI', sans-serif" } }
                    },
                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                return ` ${context.label}: ${Number(context.raw).toLocaleString('vi-VN')} đ`;
                            }
                        }
                    }
                }
            }
        });
    }

    // 2. Biểu đồ cột: So sánh Nhập vs Xuất kho (3 tháng gần nhất từ CSDL SQL Server)
    const ctxNX = document.getElementById('chartNhapXuat');
    if (ctxNX && data.nhapXuat) {
        if (chartNhapXuat) chartNhapXuat.destroy();

        const labels = data.nhapXuat.labels || [];
        const nhapData = data.nhapXuat.nhap || [];
        const xuatData = data.nhapXuat.xuat || [];

        chartNhapXuat = new Chart(ctxNX, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Số lượng Nhập (Inbound)',
                        data: nhapData,
                        backgroundColor: '#0088FF',
                        borderRadius: 4
                    },
                    {
                        label: 'Số lượng Xuất (Outbound)',
                        data: xuatData,
                        backgroundColor: '#28a745',
                        borderRadius: 4
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'top',
                        labels: { boxWidth: 12, font: { size: 12, family: "'Segoe UI', sans-serif" } }
                    },
                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                return ` ${context.dataset.label}: ${Number(context.raw).toLocaleString('vi-VN')} sp`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            precision: 0
                        },
                        grid: { color: '#f0f0f0' }
                    },
                    x: {
                        grid: { display: false }
                    }
                }
            }
        });
    }
}

function renderTopProductsTable(products) {
    const tbody = document.getElementById('dash_TopProductsTable');
    if (!tbody) return;

    if (!products || products.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:15px; color:#888;">Chưa có dữ liệu sản phẩm</td></tr>`;
        return;
    }

    let html = '';
    products.forEach((p, idx) => {
        html += `
            <tr style="border-bottom: 1px solid #f0f0f0; height: 42px;">
                <td style="text-align: center; color: #888; font-weight: 600;">#${idx + 1}</td>
                <td style="color: #0088FF; font-weight: 500;">${p.ProductID}</td>
                <td style="color: #333; font-weight: 500;">${p.Name}</td>
                <td style="text-align: center; font-weight: bold;">${p.CurrentStock}</td>
                <td style="text-align: right; padding-right: 15px; font-weight: bold; color: #28a745;">${Number(p.TotalValue).toLocaleString('vi-VN')} đ</td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}
