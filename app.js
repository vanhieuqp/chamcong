// Configuration
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzjDtu5v02QbBZWtbWrB2dN_duPFFFlHfvSYYEv2ztK4Ow18oBk04APDlSBrbWIHklQ/exec'; // Replace after deployment

// State Management
let employees = [];
let attendanceData = [];
let leaveData = [];
let currentSection = 'dashboard';
let dashboardStats = {
    presentIds: new Set(),
    lateIds: new Set(),
    leaveIds: new Set()
};
let map, marker;
let historyMap, historyMarkers = [];
let currentUser = null;
let lastStats = null;

// DOM Elements
const sections = document.querySelectorAll('.section');
const navLinks = document.querySelectorAll('.nav-link');
const pageTitle = document.getElementById('page-title');
const currentDateEl = document.getElementById('current-date');
const employeeSelect = document.getElementById('employee-select');
const attendanceList = document.getElementById('attendance-list');
const statusMessage = document.getElementById('status-message');
const customModal = document.getElementById('custom-modal');
const modalTitle = document.getElementById('modal-title');
const modalMessage = document.getElementById('modal-message');
const modalIcon = document.getElementById('modal-icon');
const modalClose = document.getElementById('modal-close');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    checkSession();
    setupNavigation();
    updateDateTime();
    setInterval(updateDateTime, 1000); // Update clock every second
    initChart();
    loadSettings();
    populateTimeSelects();
    setupSettingsForm();
    setupHistoryMap();
    setupModal();
    setupLoginForm();
    setupLeaveForm();
    setupNotifications();
    setupResponsiveMenu();

    // Only load data if logged in
    if (currentUser) {
        if (SCRIPT_URL === 'YOUR_GOOGLE_SCRIPT_WEB_APP_URL') {
            showDemoData();
        } else {
            loadData();
        }
    }
});

function checkSession() {
    const savedUser = localStorage.getItem('currentUser');
    if (savedUser) {
        try {
            currentUser = JSON.parse(savedUser);
            showMainApp();
        } catch (e) {
            console.warn('Invalid session data found, clearing...');
            localStorage.removeItem('currentUser');
            showLoginScreen();
        }
    } else {
        showLoginScreen();
    }
}

function showLoginScreen() {
    document.getElementById('login-section').style.display = 'flex';
    document.querySelector('.sidebar').style.display = 'none';
    document.querySelector('.main-content').style.display = 'none';
}

function showMainApp() {
    document.getElementById('login-section').style.display = 'none';
    document.querySelector('.sidebar').style.display = 'flex';
    document.querySelector('.main-content').style.display = 'block';

    // Update profile name and avatar
    if (currentUser) {
        console.log('Thông tin người dùng hiện tại:', currentUser);
        console.log('Link ảnh lấy được từ Sheet:', currentUser.avatar);
        document.getElementById('header-user-name').textContent = currentUser.name || currentUser.username;
        document.getElementById('header-user-role').textContent = currentUser.position || currentUser.role || 'Nhân viên';

        const avatarImg = document.getElementById('user-avatar-img');
        const defaultIcon = document.getElementById('default-avatar-icon');

        if (currentUser.avatar && currentUser.avatar.toString().startsWith('http')) {
            let avatarUrl = currentUser.avatar.toString();

            if (avatarUrl.includes('drive.google.com')) {
                const driveMatch = avatarUrl.match(/\/d\/([^\/]+)/) || avatarUrl.match(/id=([^&]+)/);
                if (driveMatch && driveMatch[1]) {
                    // Sử dụng link thumbnail của Google Drive thường ổn định hơn cho <img> tags
                    avatarUrl = `https://drive.google.com/thumbnail?id=${driveMatch[1]}&sz=w200`;
                }
            }

            avatarImg.src = avatarUrl;
            avatarImg.style.display = 'block';
            defaultIcon.style.display = 'none';

            avatarImg.onerror = () => {
                // Nếu link ảnh lỗi, hiện ảnh theo tên viết tắt
                avatarImg.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.name)}&background=6366f1&color=fff&bold=true`;
            };
        } else {
            // Nếu không có link, hiện ảnh theo tên viết tắt
            avatarImg.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.name)}&background=6366f1&color=fff&bold=true`;
            avatarImg.style.display = 'block';
            defaultIcon.style.display = 'none';
        }
    }

    // Show Approvals tab for admins/roof
    if (currentUser) {
        const role = String(currentUser.role || '').toLowerCase().trim();
        const isAdmin = role === 'admin' || role === 'roof';
        console.log('Quyền hạn truy cập:', { role, isAdmin }); // Debug log
        
        const navApprovals = document.getElementById('nav-item-approvals');
        const dashApprovals = document.getElementById('dashboard-approvals-card');
        const navSettings = document.getElementById('nav-item-settings');

        if (navApprovals) {
            navApprovals.style.display = isAdmin ? 'block' : 'none';
        }
        if (dashApprovals) {
            dashApprovals.style.display = isAdmin ? 'block' : 'none';
        }
        if (navSettings) {
            navSettings.style.display = isAdmin ? 'block' : 'none';
        }
    }
}

function setupLoginForm() {
    const loginForm = document.getElementById('login-form');
    const loginError = document.getElementById('login-error');
    const btnLogin = document.getElementById('btn-login');

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;

        loginError.style.display = 'none';
        btnLogin.disabled = true;
        btnLogin.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang Đăng Nhập...';

        console.log('Nút đăng nhập đã được nhấn');
        try {
            console.log('Gửi yêu cầu tới:', SCRIPT_URL);
            const params = new URLSearchParams({
                action: 'login',
                username: username,
                password: password
            });

            let res;
            try {
                res = await fetch(`${SCRIPT_URL}?${params.toString()}`);
            } catch (networkError) {
                console.error('LỖI MẠNG CỤ THỂ:', networkError);
                alert('LỖI KẾT NỐI: Trình duyệt đang chặn kết nối tới Google. Hãy dùng Live Server hoặc kiểm tra mạng.');
                throw networkError;
            }

            if (!res.ok) {
                throw new Error(`Server trả về lỗi: ${res.status}`);
            }

            const result = await res.json();
            console.log('Kết quả đăng nhập:', result);

            if (result.success) {
                currentUser = result.user;
                localStorage.setItem('currentUser', JSON.stringify(currentUser));
                showMainApp();
                loadData();
            } else {
                loginError.textContent = result.message;
                loginError.style.display = 'block';
                // Hiện thông báo modal nếu là lỗi hệ thống
                if (result.message.includes('không tồn tại')) {
                    showAlert('Lỗi Sheet', result.message, 'danger');
                }
            }
        } catch (error) {
            console.error('Login error:', error);
            loginError.textContent = 'Không thể kết nối tới Google Sheets!';
            loginError.style.display = 'block';

            showAlert('Lỗi Kết Nối', 'Không thể kết nối tới Script. Hãy kiểm tra SCRIPT_URL và đảm bảo bạn đã cấp quyền truy cập Apps Script.', 'danger');
        } finally {
            btnLogin.disabled = false;
            btnLogin.innerHTML = 'Đăng Nhập <i class="fas fa-arrow-right"></i>';
        }
    });
}

function updateDateTime() {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const dateStr = `${dd}/${mm}/${yyyy}`;
    
    const timeOptions = { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false };
    const timeStr = now.toLocaleTimeString('vi-VN', timeOptions);

    currentDateEl.innerHTML = `${dateStr} | <strong style="color: var(--primary);">${timeStr}</strong>`;
}

// Navigation Logic
function setupNavigation() {
    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const sectionId = link.getAttribute('data-section');
            if (sectionId) switchSection(sectionId);
        });
    });

    // Logout
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
        btnLogout.addEventListener('click', (e) => {
            e.preventDefault();
            localStorage.removeItem('currentUser');
            currentUser = null;
            location.reload(); // Hard reload to clear everything
        });
    }
}

function switchSection(sectionId) {
    // Check permissions for settings
    if (sectionId === 'settings' && currentUser) {
        const role = String(currentUser.role || '').toLowerCase().trim();
        const isAdmin = role === 'admin' || role === 'roof';
        if (!isAdmin) {
            showAlert('Truy cập bị từ chối', 'Bạn không có quyền truy cập vào mục Cài đặt.', 'warning');
            return;
        }
    }

    // Update Nav
    navLinks.forEach(l => l.classList.remove('active'));
    const activeLink = document.querySelector(`[data-section="${sectionId}"]`);
    if (activeLink) activeLink.classList.add('active');

    // Update Title
    const titles = {
        'dashboard': 'Dashboard Overview',
        'attendance': 'Chấm Công Hàng Ngày',
        'reports': 'Báo Cáo & Lịch Sử',
        'leaves': 'Quản Lý Nghỉ Phép',
        'settings': 'Cài Đặt Hệ Thống',
        'approvals': 'Phê Duyệt Giải Trình'
    };
    pageTitle.textContent = titles[sectionId] || 'Attendance System';

    // Update Sections
    sections.forEach(s => s.classList.remove('active'));
    document.getElementById(sectionId).classList.add('active');

    currentSection = sectionId;

    // Refresh data for specific sections
    if (sectionId === 'approvals') {
        renderApprovalsTable();
        renderPendingLeavesTable();
    }
    if (sectionId === 'leaves') renderLeaveTable();
}

function setupResponsiveMenu() {
    const sidebar = document.querySelector('.sidebar');
    const sidebarToggle = document.getElementById('sidebar-toggle');
    const sidebarOverlay = document.getElementById('sidebar-overlay');
    const navLinks = document.querySelectorAll('.nav-link');

    if (!sidebar || !sidebarToggle || !sidebarOverlay) return;

    const toggleSidebar = () => {
        sidebar.classList.toggle('active');
        sidebarOverlay.classList.toggle('active');
        document.body.style.overflow = sidebar.classList.contains('active') ? 'hidden' : '';
    };

    const closeSidebar = () => {
        sidebar.classList.remove('active');
        sidebarOverlay.classList.remove('active');
        document.body.style.overflow = '';
    };

    sidebarToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleSidebar();
    });

    sidebarOverlay.addEventListener('click', closeSidebar);

    // Close sidebar when clicking a link on mobile
    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            if (window.innerWidth <= 1024) {
                closeSidebar();
            }
        });
    });

    // Close sidebar on escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeSidebar();
    });
}

// API Calls
async function loadData() {
    try {
        console.log('Bắt đầu tải dữ liệu...');
        const [empRes, statsRes, attRes, leaveRes, setRes] = await Promise.all([
            fetch(`${SCRIPT_URL}?action=getEmployees`),
            fetch(`${SCRIPT_URL}?action=getStats`),
            fetch(`${SCRIPT_URL}?action=getAttendance`),
            fetch(`${SCRIPT_URL}?action=getLeaves`),
            fetch(`${SCRIPT_URL}?action=getSettings`)
        ]);

        if (!empRes.ok || !statsRes.ok || !attRes.ok || !leaveRes.ok || !setRes.ok) {
            throw new Error('Một hoặc nhiều yêu cầu server thất bại');
        }

        employees = await empRes.json();
        lastStats = await statsRes.json();
        attendanceData = await attRes.json();
        leaveData = await leaveRes.json();
        const serverSettings = await setRes.json();

        console.log('Dữ liệu đã tải:', { employeesCount: employees.length, attendanceCount: attendanceData.length, serverSettings });

        // Sync server settings to localStorage and UI
        if (serverSettings && typeof serverSettings === 'object' && Object.keys(serverSettings).length > 0) {
            localStorage.setItem('attendanceSettings', JSON.stringify(serverSettings));
            loadSettings();
        }

        const role = (currentUser?.role || '').toLowerCase();
        const isAdmin = role === 'admin' || role === 'roof';

        updateStats(); // Computed dynamically for auto-late logic
        populateEmployees();
        renderAttendanceTable();
        
        if (isAdmin) {
            renderApprovalsTable();
            renderPendingLeavesTable();
        }

        if (currentSection === 'leaves') renderLeaveTable();

        // Also fetch notifications if logged in
        if (currentUser) fetchNotifications();

    } catch (error) {
        console.error('Lỗi khi tải dữ liệu:', error);
        showStatus(`Không thể tải dữ liệu: ${error.message}`, 'danger');
    }
}

function updateStats() {
    // Priority: 1. localStorage (which should be synced from server), 2. Default
    let settings = { startTime: '08:30' };
    try {
        const savedSettings = localStorage.getItem('attendanceSettings');
        if (savedSettings) settings = JSON.parse(savedSettings);
    } catch (e) {
        console.warn('Lỗi đọc settings từ localStorage:', e);
    }

    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const formattedToday = `${dd}/${mm}/${yyyy}`;

    // Also support D/M/YYYY if server formats it differently
    const altToday = `${now.getDate()}/${now.getMonth() + 1}/${yyyy}`;

    dashboardStats.presentIds.clear();
    dashboardStats.lateIds.clear();
    dashboardStats.leaveIds.clear();

    let startTime = settings.startTime || '08:30';
    if (typeof startTime !== 'string') startTime = '08:30';

    const timeParts = startTime.split(':');
    const startH = parseInt(timeParts[0]) || 8;
    const startM = parseInt(timeParts[1]) || 30;

    attendanceData.forEach(record => {
        const recDate = String(record.date || record.ngày || '').trim();
        const recCheckin = String(record.checkin || record.giờ_vào || record['giờ vào'] || '').trim();
        const recId = String(record.id || '').trim();

        // Use existing status from sheet if available, otherwise recalculate
        const existingStatus = String(record.status || record['trạng thái'] || record.trạng_thái || '').trim();
        let isLate = existingStatus === 'Late' || existingStatus === 'Đi muộn';
        
        if (recCheckin && recCheckin.includes(':')) {
            const timeParts = recCheckin.split(':').map(Number);
            const checkinH = timeParts[0];
            const checkinM = timeParts[1];
            const checkinS = timeParts[2] || 0;
            
            const checkinTotalSeconds = checkinH * 3600 + checkinM * 60 + checkinS;
            const startTotalSeconds = startH * 3600 + startM * 60;
            
            // If it's already Late in sheet, or recalculated as Late
            if (isLate || checkinTotalSeconds > startTotalSeconds) {
                isLate = true;
                record.status = 'Late';
            } else {
                record.status = 'On Time';
            }
        } else if (isLate) {
            record.status = 'Late';
        }

        const isToday = recDate === formattedToday || recDate === altToday;

        if (isToday && recCheckin) {
            dashboardStats.presentIds.add(recId);
            if (isLate) {
                dashboardStats.lateIds.add(recId);
            }
        }
    });

    // Final stats updates
    document.getElementById('stat-total').textContent = employees.length;
    document.getElementById('stat-present').textContent = dashboardStats.presentIds.size;
    document.getElementById('stat-late').textContent = dashboardStats.lateIds.size;
    
    const leaveStatEl = document.getElementById('stat-leave');
    if (leaveStatEl && lastStats) {
        leaveStatEl.textContent = lastStats.leave || 0;
    }
}

function populateEmployees() {
    employeeSelect.innerHTML = '<option value="">-- Chọn nhân viên --</option>';
    employees.forEach(emp => {
        const option = document.createElement('option');
        option.value = emp.id;
        option.textContent = `${emp.id} - ${emp.name}`;
        option.dataset.name = emp.name;
        employeeSelect.appendChild(option);
    });
}

function renderAttendanceTable() {
    attendanceList.innerHTML = '';
    [...attendanceData].reverse().forEach(record => {
        const tr = document.createElement('tr');
        const statusClass = record.status === 'Late' ? 'status-out' : 'status-in';

        // Check for coordinates (supporting old and new header names, and DMS format)
        const lat = parseDMSToDecimal(record.checkin_lat || record.latitude || record.lat, true);
        const lng = parseDMSToDecimal(record.checkin_lng || record.longitude || record.lng, false);
        const outLat = parseDMSToDecimal(record.checkout_lat, true);
        const outLng = parseDMSToDecimal(record.checkout_lng, false);

        let locationHtml = '-';
        if (lat && lng) {
            locationHtml = `
                <div style="display: flex; gap: 8px; align-items: center;">
                    <a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" class="status-badge" style="background: rgba(99, 102, 241, 0.1); color: var(--primary); text-decoration: none;" title="Vị trí Check-in">
                        <i class="fas fa-map-marker-alt"></i> Vào
                    </a>
                    ${outLat ? `
                    <a href="https://www.google.com/maps?q=${outLat},${outLng}" target="_blank" class="status-badge" style="background: rgba(16, 185, 129, 0.1); color: var(--success); text-decoration: none;" title="Vị trí Check-out">
                        <i class="fas fa-map-marker-alt"></i> Ra
                    </a>` : ''}
                </div>
            `;
        }

        tr.innerHTML = `
            <td>
                <div style="font-weight: 600; color: #818cf8;">${record.name}</div>
                <div style="font-size: 0.8rem; color: var(--text-muted);">${record.id}</div>
            </td>
            <td>${record.date}</td>
            <td>${record.checkin || '--:--'}</td>
            <td>${record.checkout || '--:--'}</td>
            <td><span class="status-badge ${statusClass}">${record.status}</span></td>
            <td>${locationHtml}</td>
            <td>${getVal(record, ['note', 'giải', 'lý do', 'ghi']) || '-'}</td>
        `;
        attendanceList.appendChild(tr);
    });
}

// Attendance Actions
document.getElementById('btn-checkin').addEventListener('click', () => handleAttendance('checkin'));
document.getElementById('btn-checkout').addEventListener('click', () => handleAttendance('checkout'));

async function handleAttendance(action) {
    const empId = employeeSelect.value;
    if (!empId) {
        showStatus('Vui lòng chọn nhân viên!', 'warning');
        return;
    }

    const empName = employeeSelect.options[employeeSelect.selectedIndex].dataset.name;
    const btnIn = document.getElementById('btn-checkin');
    const btnOut = document.getElementById('btn-checkout');

    // Show Loading state
    const originalInText = btnIn.innerHTML;
    const originalOutText = btnOut.innerHTML;
    btnIn.disabled = true;
    btnOut.disabled = true;
    if (action === 'checkin') btnIn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang Check-in...';
    else btnOut.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang Check-out...';

    // Geolocation Handling
    let lat = null, lng = null, address = '', accuracy = 0;
    try {
        const position = await new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            });
        });
        lat = position.coords.latitude;
        lng = position.coords.longitude;
        accuracy = position.coords.accuracy || 0;

        // Geofencing Check
        const settings = JSON.parse(localStorage.getItem('attendanceSettings')) || {};
        const companyLat = parseDMSToDecimal(settings.companyLat, true);
        const companyLng = parseDMSToDecimal(settings.companyLng, false);
        const allowedRadius = parseFloat(settings.companyRadius) || 200;

        console.log(`Location: ${lat},${lng} (accuracy: ${accuracy}m)`);
        console.log(`Company: ${companyLat},${companyLng} (radius: ${allowedRadius}m)`);

        let distanceInfo = '';

        if (companyLat !== null && companyLng !== null) {
            const rawDistance = getDistance(lat, lng, companyLat, companyLng);
            const distance = Math.max(0, rawDistance - accuracy);

            console.log(`Calculated distance: ${rawDistance}m, Adjusted: ${distance}m`);

            // Safety check: If distance calculation fails or is invalid
            if (isNaN(distance)) {
                showAlert('Lỗi tính toán', 'Không thể tính toán khoảng cách. Vui lòng kiểm tra tọa độ cài đặt!', 'danger');
                btnIn.disabled = false;
                btnOut.disabled = false;
                btnIn.innerHTML = originalInText;
                btnOut.innerHTML = originalOutText;
                return;
            }

            const distanceInKm = rawDistance > 1000 ? (rawDistance / 1000).toFixed(2) + 'km' : Math.round(rawDistance) + 'm';
            distanceInfo = `(Cách công ty ${distanceInKm}) `;

            // STRICT CHECK: Only allow if distance <= allowedRadius
            if (distance > allowedRadius) {
                const msg = `BỊ CHẶN: Bạn đang ở cách công ty ${distanceInKm}, vượt quá giới hạn cho phép ${allowedRadius}m.`;
                showStatus(msg, 'danger');

                const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${lat},${lng}&destination=${companyLat},${companyLng}&travelmode=walking`;
                const statusEl = document.getElementById('status-message');
                statusEl.innerHTML += `<br><a href="${googleMapsUrl}" target="_blank" style="color: var(--primary); text-decoration: underline; font-size: 0.8rem;">[Kiểm tra trên Google Maps]</a>`;

                btnIn.disabled = false;
                btnOut.disabled = false;
                btnIn.innerHTML = originalInText;
                btnOut.innerHTML = originalOutText;
                return;
            }
        } else if (settings.companyLat || settings.companyLng) {
            showAlert('Cấu hình lỗi', 'Tọa độ công ty trong phần Cài đặt không hợp lệ!', 'danger');
            btnIn.disabled = false;
            btnOut.disabled = false;
            btnIn.innerHTML = originalInText;
            btnOut.innerHTML = originalOutText;
            return;
        }

        try {
            const geoRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
            const geoData = await geoRes.json();
            address = distanceInfo + geoData.display_name;
        } catch (e) {
            console.error('Address lookup failed', e);
            address = distanceInfo + 'Không xác định được địa chỉ';
        }

    } catch (error) {
        console.warn('Geolocation failed:', error);
        showStatus('Không thể lấy vị trí chính xác. Vui lòng bật GPS để chấm công!', 'danger');
        btnIn.disabled = false;
        btnOut.disabled = false;
        btnIn.innerHTML = originalInText;
        btnOut.innerHTML = originalOutText;
        return;
    }

    if (SCRIPT_URL === 'YOUR_GOOGLE_SCRIPT_WEB_APP_URL') {
        setTimeout(() => {
            showStatus(`${action === 'checkin' ? 'Check-in' : 'Check-out'} thành công! ${address}`, 'success');
            btnIn.disabled = false;
            btnOut.disabled = false;
            btnIn.innerHTML = originalInText;
            btnOut.innerHTML = originalOutText;
        }, 1000);
        return;
    }

    try {
        const settings = JSON.parse(localStorage.getItem('attendanceSettings')) || { startTime: '08:30' };

        const params = new URLSearchParams({
            action: action,
            employeeId: empId,
            employeeName: empName,
            configStartTime: settings.startTime,
            lat: lat || '',
            lng: lng || ''
        });

        const res = await fetch(`${SCRIPT_URL}?${params.toString()}`);
        const result = await res.json();

        if (result.success) {
            showStatus(`${result.message} ${address}`, 'success');
            if (lat && lng) showMap(lat, lng, accuracy, address, empName);
            setTimeout(() => loadData(), 1000);
        } else {
            showStatus(result.message, 'warning');
        }
    } catch (error) {
        console.error('Attendance error details:', error);
        showStatus(`LỖI: ${error.message || 'Lỗi kết nối hoặc phiên làm việc đã đóng!'}`, 'danger');
    } finally {
        btnIn.disabled = false;
        btnOut.disabled = false;
        btnIn.innerHTML = originalInText;
        btnOut.innerHTML = originalOutText;
    }
}

function showStatus(msg, type) {
    showAlert(type === 'success' ? 'Thành công' : (type === 'danger' ? 'Lỗi' : 'Cảnh báo'), msg, type);
}

function setupModal() {
    modalClose.addEventListener('click', () => {
        customModal.classList.remove('active');
    });

    // Close on click outside
    customModal.addEventListener('click', (e) => {
        if (e.target === customModal) {
            customModal.classList.remove('active');
        }
    });

    // Employee List Modal Logic
    const cardTotalEmployees = document.getElementById('card-total-employees');
    const cardPresentEmployees = document.getElementById('card-present-employees');
    const cardLateEmployees = document.getElementById('card-late-employees');
    const cardLeaveEmployees = document.getElementById('card-leave-employees');
    const employeeListModal = document.getElementById('employee-list-modal');
    const employeeModalClose = document.getElementById('employee-modal-close');
    const employeeListBody = document.getElementById('employee-list-body');
    const employeeSearchInput = document.getElementById('employee-search-input');
    const modalListTitle = document.getElementById('modal-list-title');

    let currentModalData = [];

    function renderEmployeeTable(data, isLateCard = false) {
        employeeListBody.innerHTML = '';

        // Handle dynamic header for 'Giải trình' column
        const thead = document.getElementById('employee-list-thead');
        if (thead) {
            const tr = thead.querySelector('tr');
            if (tr) {
                // Remove existing Giải trình header if present
                const existingTh = document.getElementById('header-note-col');
                if (existingTh) existingTh.remove();

                if (isLateCard) {
                    const th = document.createElement('th');
                    th.id = 'header-note-col';
                    th.style.padding = '1rem';
                    th.style.borderBottom = '1px solid var(--glass-border)';
                    th.style.color = 'var(--text-muted)';
                    th.textContent = 'Giải trình';
                    tr.appendChild(th);
                }
            }
        }

        if (data && data.length > 0) {
            const now = new Date();
            const dd = String(now.getDate()).padStart(2, '0');
            const mm = String(now.getMonth() + 1).padStart(2, '0');
            const yyyy = now.getFullYear();
            const formattedToday = `${dd}/${mm}/${yyyy}`;
            const altToday = `${now.getDate()}/${now.getMonth() + 1}/${yyyy}`;

            data.forEach(emp => {
                const tr = document.createElement('tr');
                let positionHtml = emp.position || '-';
                let noteHtml = '';

                if (isLateCard) {
                    // Use loose equality for id just in case of type differences
                    const record = attendanceData.find(r => {
                        const recId = String(r.id || '').trim();
                        const recDate = String(r.date || r.ngày || '').trim();
                        return recId === String(emp.id).trim() && (recDate === formattedToday || recDate === altToday);
                    });
                    let noteText = '';

                    if (record) {
                        // Find a key that looks like an explanation
                        const noteKeys = Object.keys(record).filter(k => {
                            const lk = k.toLowerCase();
                            return lk.includes('note') || lk.includes('ghi') || lk.includes('giải') || lk.includes('giai') || lk.includes('lý do') || lk.includes('ly do') || lk.includes('trình');
                        });

                        let rawNote = '';
                        if (noteKeys.length > 0) {
                            for (let k of noteKeys) {
                                if (record[k] && String(record[k]).trim() !== '') {
                                    rawNote = record[k];
                                    break;
                                }
                            }
                        }

                        if (String(rawNote).trim() !== '') {
                            noteText = String(rawNote).trim();
                        } else {
                            noteText = 'Giải trình';
                        }
                    } else {
                        noteText = 'Chưa điểm danh';
                    }

                    if (noteText) {
                        const isNoNote = noteText === 'Giải trình';
                        
                        // Check for approval status in the record
                        let approvalStatus = '';
                        if (record && !isNoNote) {
                            const statusKeys = Object.keys(record).filter(k => {
                                const lk = k.toLowerCase();
                                return lk.includes('phê duyệt') || lk.includes('phe duyet') || lk.includes('trạng thái') || lk.includes('trang thai');
                            });
                            approvalStatus = statusKeys.length > 0 ? record[statusKeys[0]] : 'Chờ phê duyệt';
                        }

                        let displayText = noteText;
                        let statusClass = isNoNote ? 'status-justification' : 'status-approved';
                        let statusIcon = isNoNote ? 'fa-edit' : 'fa-clipboard-check';
                        
                        if (approvalStatus === 'Chờ phê duyệt') {
                            displayText = 'Chờ phê duyệt';
                            statusClass = 'status-pending';
                            statusIcon = 'fa-hourglass-half';
                        } else if (approvalStatus === 'Đã phê duyệt') {
                            displayText = 'Đã phê duyệt';
                            statusClass = 'status-approved';
                            statusIcon = 'fa-check-circle';
                        } else if (approvalStatus === 'Không phê duyệt') {
                            displayText = 'Không phê duyệt';
                            statusClass = 'status-out';
                            statusIcon = 'fa-times-circle';
                        }

                        noteHtml = `
                            <td style="padding: 1rem; border-bottom: 1px solid var(--glass-border); white-space: nowrap; cursor: pointer;" 
                                onclick="showNoteModal('${emp.id}', '${emp.name}')">
                                <span class="status-badge ${statusClass}" style="font-style: normal; display: inline-flex; align-items: center; gap: 5px;">
                                    <i class="fas ${statusIcon}" style="font-size: 0.8rem;"></i> ${displayText}
                                </span>
                            </td>`;
                    }
                }

                tr.innerHTML = `
                    <td style="padding: 1rem; border-bottom: 1px solid var(--glass-border);">${emp.id || '-'}</td>
                    <td style="padding: 1rem; border-bottom: 1px solid var(--glass-border); font-weight: 500;">${emp.name || '-'}</td>
                    <td style="padding: 1rem; border-bottom: 1px solid var(--glass-border);">${emp.dept || emp.department || '-'}</td>
                    <td style="padding: 1rem; border-bottom: 1px solid var(--glass-border);">${positionHtml}</td>
                    ${isLateCard ? noteHtml : ''}
                `;
                employeeListBody.appendChild(tr);
            });
        } else {
            employeeListBody.innerHTML = `<tr><td colspan="${isLateCard ? 5 : 4}" style="text-align: center; padding: 2rem; color: var(--text-muted);">Không tìm thấy dữ liệu phù hợp</td></tr>`;
        }
    }

    if (employeeListModal) {
        if (cardTotalEmployees) {
            cardTotalEmployees.addEventListener('click', () => {
                if (employeeSearchInput) employeeSearchInput.value = '';
                currentModalData = employees;
                if (modalListTitle) modalListTitle.innerHTML = '<i class="fas fa-users" style="color: var(--primary); margin-right: 10px;"></i>Danh Sách Nhân Viên';
                renderEmployeeTable(currentModalData);
                employeeListModal.classList.add('active');
            });
        }

        if (cardPresentEmployees) {
            cardPresentEmployees.addEventListener('click', () => {
                if (employeeSearchInput) employeeSearchInput.value = '';
                // Use dashboardStats.presentIds
                currentModalData = employees.filter(emp => dashboardStats.presentIds.has(String(emp.id).trim()));

                if (modalListTitle) modalListTitle.innerHTML = '<i class="fas fa-user-check" style="color: var(--success); margin-right: 10px;"></i>Nhân Viên Đã Có Mặt';
                renderEmployeeTable(currentModalData);
                employeeListModal.classList.add('active');
            });
        }

        if (cardLeaveEmployees) {
            cardLeaveEmployees.addEventListener('click', () => {
                switchSection('leaves');
            });
        }
        if (cardLateEmployees) {
            cardLateEmployees.addEventListener('click', () => {
                if (employeeSearchInput) employeeSearchInput.value = '';
                // Use dashboardStats.lateIds
                currentModalData = employees.filter(emp => dashboardStats.lateIds.has(String(emp.id).trim()));

                if (modalListTitle) modalListTitle.innerHTML = '<i class="fas fa-user-clock" style="color: var(--danger); margin-right: 10px;"></i>Nhân Viên Đi Muộn';
                renderEmployeeTable(currentModalData, true);
                employeeListModal.classList.add('active');
            });
        }

        if (employeeSearchInput) {
            employeeSearchInput.addEventListener('input', (e) => {
                const query = e.target.value.toLowerCase().trim();
                const filtered = currentModalData.filter(emp => {
                    const id = String(emp.id || '').toLowerCase();
                    const name = String(emp.name || '').toLowerCase();
                    const dept = String(emp.dept || emp.department || '').toLowerCase();
                    const position = String(emp.position || '').toLowerCase();
                    return id.includes(query) || name.includes(query) || dept.includes(query) || position.includes(query);
                });
                const isLateCard = modalListTitle && modalListTitle.innerHTML.includes('Nhân Viên Đi Muộn');
                renderEmployeeTable(filtered, isLateCard);
            });
        }

        if (employeeModalClose) {
            employeeModalClose.addEventListener('click', () => {
                employeeListModal.classList.remove('active');
            });
        }

        employeeListModal.addEventListener('click', (e) => {
            if (e.target === employeeListModal) {
                employeeListModal.classList.remove('active');
            }
        });
    }

    // Note Modal Logic
    const noteModal = document.getElementById('note-modal');
    const noteModalClose = document.getElementById('note-modal-close');
    const btnSaveNote = document.getElementById('btn-save-note');
    const lateReasonInput = document.getElementById('late-reason-input');
    const noteEmpName = document.getElementById('note-emp-name');
    const noteEmpId = document.getElementById('note-emp-id');

    window.showNoteModal = (id, name) => {
        noteEmpId.value = id;
        noteEmpName.textContent = name;
        
        // Reset modal state
        document.getElementById('approval-section').style.display = 'none';
        btnSaveNote.style.display = 'flex';
        lateReasonInput.disabled = false;

        // Pre-fill existing note if available
        const now = new Date();
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yyyy = now.getFullYear();
        const formattedToday = `${dd}/${mm}/${yyyy}`;
        const altToday = `${now.getDate()}/${now.getMonth() + 1}/${yyyy}`;
        
        const record = attendanceData.find(r => {
            const recId = String(r.id || '').trim();
            const recDate = String(r.date || r.ngày || '').trim();
            return recId === String(id).trim() && (recDate === formattedToday || recDate === altToday);
        });
        
        let existingNote = '';
        let approvalStatus = 'Chưa giải trình';

        if (record) {
            // Find note
            const noteKeys = Object.keys(record).filter(k => {
                const lk = k.toLowerCase();
                return lk.includes('note') || lk.includes('ghi') || lk.includes('giải') || lk.includes('giai') || lk.includes('lý do') || lk.includes('ly do') || lk.includes('trình');
            });
            for (let k of noteKeys) {
                if (record[k] && String(record[k]).trim() !== '' && record[k] !== 'Giải trình') {
                    existingNote = String(record[k]).trim();
                    break;
                }
            }

            // Find approval status (typically Column M/Index 12+)
            const statusKeys = Object.keys(record).filter(k => {
                const lk = k.toLowerCase();
                return lk.includes('phê duyệt') || lk.includes('phe duyet') || lk.includes('trạng thái') || lk.includes('trang thai');
            });
            
            if (statusKeys.length > 0) {
                approvalStatus = record[statusKeys[0]] || 'Chờ phê duyệt';
            } else if (existingNote) {
                approvalStatus = 'Chờ phê duyệt';
            }
        }
        
        lateReasonInput.value = existingNote;

        // Role-based UI
        const role = (currentUser.role || '').toLowerCase();
        const isAdmin = role === 'admin' || role === 'roof';
        const isSelf = String(currentUser.id || currentUser.username).trim().toLowerCase() === String(id).trim().toLowerCase();
        
        if (isAdmin) {
            btnSaveNote.style.display = 'none';
            lateReasonInput.disabled = true;
        } else if (!isSelf) {
            // Not admin and not self -> Read only
            btnSaveNote.style.display = 'none';
            lateReasonInput.disabled = true;
            document.getElementById('note-modal-subtitle').textContent = 'Xem lý do đi muộn của ' + name;
        } else {
            // It is self -> Can submit
            btnSaveNote.style.display = 'flex';
            lateReasonInput.disabled = false;
            document.getElementById('note-modal-subtitle').textContent = 'Nhập lý do đi muộn của bạn';
        }

        if (existingNote) {
            const statusEl = document.getElementById('current-approval-status');
            statusEl.textContent = approvalStatus;
            
            // Set status color
            if (approvalStatus === 'Đã phê duyệt') {
                statusEl.style.background = 'rgba(16, 185, 129, 0.1)';
                statusEl.style.color = '#10b981';
            } else if (approvalStatus === 'Không phê duyệt') {
                statusEl.style.background = 'rgba(239, 68, 68, 0.1)';
                statusEl.style.color = '#ef4444';
            } else {
                statusEl.style.background = 'rgba(245, 158, 11, 0.1)';
                statusEl.style.color = 'var(--warning)';
            }

            if (isAdmin) {
                document.getElementById('approval-section').style.display = 'block';
            }
            
            // Lock editing if already submitted, approved or rejected
            if (approvalStatus === 'Chờ phê duyệt' || approvalStatus === 'Đã phê duyệt' || approvalStatus === 'Không phê duyệt') {
                lateReasonInput.disabled = true;
                btnSaveNote.style.display = 'none';
                
                // Even admins can't re-approve if already processed
                if (isAdmin && (approvalStatus === 'Đã phê duyệt' || approvalStatus === 'Không phê duyệt')) {
                    document.getElementById('approval-section').style.display = 'none';
                }
            }
        }
        
        noteModal.classList.add('active');
        lateReasonInput.focus();
    };

    if (noteModalClose) {
        noteModalClose.addEventListener('click', () => {
            noteModal.classList.remove('active');
        });
    }

    if (btnSaveNote) {
        btnSaveNote.addEventListener('click', () => {
            const id = noteEmpId.value;
            const note = lateReasonInput.value.trim();
            
            if (!note) {
                showStatus('Vui lòng nhập lý do!', 'warning');
                return;
            }

            showConfirm('Xác nhận gửi giải trình', 'Sau khi gửi, bạn sẽ không thể chỉnh sửa nội dung giải trình này nữa. Bạn có chắc chắn muốn gửi không?', async () => {
                const originalBtnText = btnSaveNote.innerHTML;
                btnSaveNote.disabled = true;
                btnSaveNote.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang gửi...';

                try {
                    const res = await fetch(`${SCRIPT_URL}`, {
                        method: 'POST',
                        body: JSON.stringify({
                            action: 'updateNote',
                            employeeId: id,
                            note: note
                        })
                    });
                    const result = await res.json();

                    if (result.success) {
                        // Update UI immediately
                        const id = noteEmpId.value;
                        const cell = document.querySelector(`td[onclick*="showNoteModal('${id}'"]`);
                        if (cell) {
                            cell.innerHTML = '<span class="status-badge status-pending" style="display: inline-flex; align-items: center; gap: 5px;"><i class="fas fa-hourglass-half" style="font-size: 0.8rem;"></i> Chờ phê duyệt</span>';
                        }

                        noteModal.classList.remove('active');
                        showAlert('Thành công', 'Giải trình đã được gửi và đang chờ phê duyệt!', 'success');
                        
                        // Update local data
                        const now = new Date();
                        const dd = String(now.getDate()).padStart(2, '0');
                        const mm = String(now.getMonth() + 1).padStart(2, '0');
                        const yyyy = now.getFullYear();
                        const formattedToday = `${dd}/${mm}/${yyyy}`;
                        const altToday = `${now.getDate()}/${now.getMonth() + 1}/${yyyy}`;
                        
                        const record = attendanceData.find(r => {
                            const recId = String(r.id || '').trim();
                            const recDate = String(r.date || r.ngày || '').trim();
                            return recId === String(id).trim() && (recDate === formattedToday || recDate === altToday);
                        });
                        if (record) {
                            const noteKeys = Object.keys(record).filter(k => {
                                const lk = k.toLowerCase();
                                return lk.includes('note') || lk.includes('ghi') || lk.includes('giải') || lk.includes('giai') || lk.includes('lý do') || lk.includes('ly do') || lk.includes('trình');
                            });
                            
                            if (noteKeys.length > 0) {
                                noteKeys.forEach(k => record[k] = note);
                            } else {
                                record.note = note;
                            }
                            
                            const statusKeys = Object.keys(record).filter(k => {
                                const lk = k.toLowerCase();
                                return lk.includes('phê duyệt') || lk.includes('phe duyet') || lk.includes('trạng thái') || lk.includes('trang thai');
                            });
                            if (statusKeys.length > 0) statusKeys.forEach(k => record[k] = 'Chờ phê duyệt');
                            else record.approvalStatus = 'Chờ phê duyệt';
                        }

                        loadData();
                    } else {
                        showAlert('Lỗi', result.message, 'danger');
                    }
                } catch (err) {
                    console.error('Save note error:', err);
                    showAlert('Lỗi kết nối', 'Không thể gửi giải trình lên máy chủ!', 'danger');
                } finally {
                    btnSaveNote.disabled = false;
                    btnSaveNote.innerHTML = originalBtnText;
                }
            });
        });
    }

    // Approval Handlers
    const handleApproval = async (status) => {
        const id = noteEmpId.value;
        const btnApprove = document.getElementById('btn-approve-note');
        const btnReject = document.getElementById('btn-reject-note');
        
        const originalApproveText = btnApprove.innerHTML;
        const originalRejectText = btnReject.innerHTML;
        
        btnApprove.disabled = true;
        btnReject.disabled = true;
        
        if (status === 'Đã phê duyệt') {
            btnApprove.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang duyệt...';
        } else {
            btnReject.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang từ chối...';
        }

        try {
            const res = await fetch(`${SCRIPT_URL}`, {
                method: 'POST',
                body: JSON.stringify({
                    action: 'approveNote',
                    employeeId: id,
                    status: status
                })
            });
            const result = await res.json();

            if (result.success) {
                const id = noteEmpId.value;
                
                // Update local data
                const now = new Date();
                const dd = String(now.getDate()).padStart(2, '0');
                const mm = String(now.getMonth() + 1).padStart(2, '0');
                const yyyy = now.getFullYear();
                const formattedToday = `${dd}/${mm}/${yyyy}`;
                const altToday = `${now.getDate()}/${now.getMonth() + 1}/${yyyy}`;
                
                const record = attendanceData.find(r => {
                    const recId = String(r.id || '').trim();
                    const recDate = String(r.date || r.ngày || '').trim();
                    return recId === String(id).trim() && (recDate === formattedToday || recDate === altToday);
                });
                if (record) {
                    const statusKeys = Object.keys(record).filter(k => {
                        const lk = k.toLowerCase();
                        return lk.includes('phê duyệt') || lk.includes('phe duyet') || lk.includes('trạng thái') || lk.includes('trang thai');
                    });
                    if (statusKeys.length > 0) record[statusKeys[0]] = status;
                }

                // Update DOM if visible in the employee list
                if (cell) {
                    const isApproved = status === 'Đã phê duyệt';
                    const statusClass = isApproved ? 'status-approved' : 'status-out';
                    cell.innerHTML = `<span class="status-badge ${statusClass}" style="display: inline-flex; align-items: center; gap: 5px;"><i class="fas ${isApproved ? 'fa-check-circle' : 'fa-times-circle'}" style="font-size: 0.8rem;"></i> ${status}</span>`;
                }

                noteModal.classList.remove('active');
                showAlert('Thành công', 'Đã cập nhật trạng thái phê duyệt!', 'success');
                loadData();
            } else {
                showAlert('Lỗi', result.message, 'danger');
            }
        } catch (err) {
            showAlert('Lỗi kết nối', 'Không thể gửi yêu cầu phê duyệt!', 'danger');
        } finally {
            btnApprove.disabled = false;
            btnReject.disabled = false;
            btnApprove.innerHTML = originalApproveText;
            btnReject.innerHTML = originalRejectText;
        }
    };

    document.getElementById('btn-approve-note').addEventListener('click', () => {
        showConfirm('Xác nhận phê duyệt', 'Bạn có chắc chắn muốn PHÊ DUYỆT giải trình này không?', () => {
            handleApproval('Đã phê duyệt');
        });
    });
    document.getElementById('btn-reject-note').addEventListener('click', () => {
        showConfirm('Xác nhận từ chối', 'Bạn có chắc chắn muốn KHÔNG PHÊ DUYỆT giải trình này không?', () => {
            handleApproval('Không phê duyệt');
        });
    });

    noteModal.addEventListener('click', (e) => {
        if (e.target === noteModal) {
            noteModal.classList.remove('active');
        }
    });
}

function showAlert(title, message, type = 'info') {
    modalTitle.textContent = title;
    modalMessage.textContent = message;

    // Set icon based on type
    modalIcon.className = 'fas ';
    if (type === 'success') modalIcon.classList.add('fa-check');
    else if (type === 'danger' || type === 'error') modalIcon.classList.add('fa-exclamation-circle');
    else if (type === 'warning') modalIcon.classList.add('fa-exclamation-triangle');
    else modalIcon.classList.add('fa-info-circle');

    // Set modal type class
    customModal.className = 'modal-overlay active modal-type-' + (type === 'danger' ? 'error' : type);
}

// Chart.js
function initChart() {
    const ctx = document.getElementById('attendanceChart').getContext('2d');
    new Chart(ctx, {
        type: 'line',
        data: {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            datasets: [{
                label: 'Nhân viên có mặt',
                data: [45, 48, 42, 50, 47, 30, 10],
                borderColor: '#6366f1',
                backgroundColor: 'rgba(99, 102, 241, 0.1)',
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' } },
                x: { grid: { display: false } }
            }
        }
    });
}

// Demo Data
function showDemoData() {
    employees = [
        { id: 'NV001', name: 'Nguyễn Văn A', dept: 'IT' },
        { id: 'NV002', name: 'Trần Thị B', dept: 'HR' },
        { id: 'NV003', name: 'Lê Văn C', dept: 'Sales' }
    ];

    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const formattedToday = `${dd}/${mm}/${yyyy}`;

    attendanceData = [
        { id: 'NV001', name: 'Nguyễn Văn A', date: formattedToday, checkin: '08:00:15', checkout: '17:30:22', status: 'On Time', note: '', latitude: '10.762622', longitude: '106.660172' },
        { id: 'NV002', name: 'Trần Thị B', date: formattedToday, checkin: '08:45:10', checkout: '18:15:00', status: 'Late', note: 'Kẹt xe', latitude: '10.772622', longitude: '106.670172' },
        { id: 'NV003', name: 'Lê Văn C', date: formattedToday, checkin: '09:00:00', checkout: '', status: 'Late', note: '', latitude: '10.782622', longitude: '106.680172' }
    ];

    updateStats();
    populateEmployees();
    renderAttendanceTable();
}

// Map Logic
let accuracyCircle;
function showMap(lat, lng, accuracy, addr, name) {
    const container = document.getElementById('map-container');
    const info = document.getElementById('location-info');
    container.style.display = 'block';
    const distMatch = addr.match(/\(Cách công ty (.*?)\)/);
    const distText = distMatch ? distMatch[1] : '---';

    info.innerHTML = `
        <div style="font-weight: 600; color: var(--text-main); margin-bottom: 5px;">Nhân viên: <span style="color: var(--primary);">${name}</span></div>
        <div style="font-weight: 600; color: var(--text-main); margin-bottom: 8px;">
            <i class="fas fa-route"></i> Khoảng cách đến công ty: 
            <span style="color: var(--success); font-size: 1.1rem;">${distText}</span>
        </div>
        <div style="font-weight: 600; color: var(--text-main); margin-bottom: 5px;">Địa chỉ thực tế:</div>
        <div style="margin-bottom: 8px;">${addr.replace(/\(Cách công ty .*?\)/, '') || 'Không xác định được địa chỉ'}</div>
        <div style="font-size: 0.75rem; color: ${accuracy > 100 ? 'var(--danger)' : 'var(--success)'};">
            <i class="fas fa-crosshairs"></i> Độ chính xác GPS: +/- ${Math.round(accuracy)} mét
        </div>
    `;

    if (!map) {
        map = L.map('map').setView([lat, lng], 16);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap'
        }).addTo(map);
        marker = L.marker([lat, lng]).addTo(map);
        marker.bindPopup(`<b>${name}</b><br>Đang ở đây`).openPopup();
        accuracyCircle = L.circle([lat, lng], { radius: accuracy, color: '#6366f1', fillOpacity: 0.1 }).addTo(map);
    } else {
        map.setView([lat, lng], 16);
        marker.setLatLng([lat, lng]);
        marker.setPopupContent(`<b>${name}</b><br>Đang ở đây`).openPopup();
        if (accuracyCircle) map.removeLayer(accuracyCircle);
        accuracyCircle = L.circle([lat, lng], { radius: accuracy, color: '#6366f1', fillOpacity: 0.1 }).addTo(map);
    }
}

// Settings Management
function loadSettings() {
    const settings = JSON.parse(localStorage.getItem('attendanceSettings')) || {
        startTime: '08:30',
        endTime: '17:30',
        companyLat: '',
        companyLng: '',
        companyRadius: '200'
    };

    const [startH, startM] = (settings.startTime || '08:30').split(':');
    const [endH, endM] = (settings.endTime || '17:30').split(':');

    document.getElementById('setting-start-hour').value = startH;
    document.getElementById('setting-start-minute').value = startM;
    document.getElementById('setting-end-hour').value = endH;
    document.getElementById('setting-end-minute').value = endM;

    // Load company location
    document.getElementById('setting-company-lat').value = settings.companyLat || '';
    document.getElementById('setting-company-lng').value = settings.companyLng || '';
    document.getElementById('setting-company-radius').value = settings.companyRadius || '200';
}

function populateTimeSelects() {
    const hours = document.querySelectorAll('#setting-start-hour, #setting-end-hour');
    const minutes = document.querySelectorAll('#setting-start-minute, #setting-end-minute');

    hours.forEach(select => {
        for (let i = 0; i < 24; i++) {
            const h = i.toString().padStart(2, '0');
            select.innerHTML += `<option value="${h}">${h}</option>`;
        }
    });

    minutes.forEach(select => {
        for (let i = 0; i < 60; i += 5) { // Increments of 5 for convenience
            const m = i.toString().padStart(2, '0');
            select.innerHTML += `<option value="${m}">${m}</option>`;
        }
    });

    // Initial load again to set the values after options are created
    loadSettings();
}

function setupHistoryMap() {
    const btnViewMap = document.getElementById('btn-view-map');
    const btnCloseMap = document.getElementById('btn-close-history-map');
    const container = document.getElementById('history-map-container');

    btnViewMap.addEventListener('click', () => {
        container.style.display = 'block';
        renderHistoryMap();
        // Smooth scroll to map
        container.scrollIntoView({ behavior: 'smooth' });
    });

    btnCloseMap.addEventListener('click', () => {
        container.style.display = 'none';
    });
}

function renderHistoryMap() {
    if (!historyMap) {
        historyMap = L.map('history-map').setView([10.762622, 106.660172], 12);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap'
        }).addTo(historyMap);
    }

    // Clear existing markers
    historyMarkers.forEach(m => historyMap.removeLayer(m));
    historyMarkers = [];

    const bounds = [];
    attendanceData.forEach(record => {
        const lat = parseDMSToDecimal(record.checkin_lat || record.latitude || record.lat, true);
        const lng = parseDMSToDecimal(record.checkin_lng || record.longitude || record.lng, false);

        if (!isNaN(lat) && !isNaN(lng) && lat !== null && lng !== null) {
            const m = L.marker([lat, lng])
                .bindPopup(`<b>${record.name}</b><br>Giờ vào: ${record.checkin || '-'}<br>Ngày: ${record.date}`)
                .addTo(historyMap);
            historyMarkers.push(m);
            bounds.push([lat, lng]);
        }
    });

    if (bounds.length > 0) {
        historyMap.fitBounds(bounds, { padding: [50, 50] });
    } else {
        showAlert('Thông báo', 'Không có dữ liệu định vị cho ngày này!', 'warning');
    }
}

function setupSettingsForm() {
    const form = document.getElementById('settings-form');
    const status = document.getElementById('settings-status');

    // Smart Paste logic for Latitude field
    document.getElementById('setting-company-lat').addEventListener('input', (e) => {
        let val = e.target.value.trim();

        // Handle Plus Code (Global Code)
        if (typeof OpenLocationCode !== 'undefined' && OpenLocationCode.isFull(val)) {
            try {
                const decoded = OpenLocationCode.decode(val);
                // Convert to DMS format for consistency in the UI
                e.target.value = toDMS(decoded.latitudeCenter, true);
                document.getElementById('setting-company-lng').value = toDMS(decoded.longitudeCenter, false);
                updateDistancePreview();
                return;
            } catch (err) {
                console.error('Plus Code decode failed', err);
            }
        }

        if (val.includes(',') || val.includes('\t') || (val.split(' ').length >= 2 && val.includes('°'))) {
            let parts = [];
            if (val.includes(',')) parts = val.split(',');
            else if (val.includes('\t')) parts = val.split('\t');
            else parts = val.split(/(?<=[NSEW])\s+/i);

            if (parts.length >= 2) {
                e.target.value = parts[0].trim();
                document.getElementById('setting-company-lng').value = parts[1].trim();
            }
        }
        updateDistancePreview();
    });

    document.getElementById('setting-company-lng').addEventListener('input', updateDistancePreview);

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const settings = {
            startTime: `${document.getElementById('setting-start-hour').value}:${document.getElementById('setting-start-minute').value}`,
            endTime: `${document.getElementById('setting-end-hour').value}:${document.getElementById('setting-end-minute').value}`,
            companyLat: document.getElementById('setting-company-lat').value,
            companyLng: document.getElementById('setting-company-lng').value,
            companyRadius: document.getElementById('setting-company-radius').value
        };

        // Save to localStorage immediately for UI feedback
        localStorage.setItem('attendanceSettings', JSON.stringify(settings));

        status.textContent = 'Đang đồng bộ với máy chủ...';
        status.style.color = 'var(--primary)';

        try {
            const res = await fetch(`${SCRIPT_URL}`, {
                method: 'POST',
                body: JSON.stringify({
                    action: 'updateSettings',
                    settings: settings
                })
            });
            const result = await res.json();

            if (result.success) {
                showAlert('Thành công', 'Cấu hình đã được lưu và đồng bộ!', 'success');
            } else {
                showAlert('Lỗi đồng bộ', result.message, 'danger');
            }
        } catch (err) {
            console.error('Sync error:', err);
            // Even if sync fails, it's already in localStorage
            showAlert('Cảnh báo', 'Đã lưu cục bộ, nhưng không thể đồng bộ với máy chủ!', 'warning');
        }

        setTimeout(() => { status.textContent = ''; }, 3000);
    });

    // Get current location button
    document.getElementById('btn-get-current-loc').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const originalText = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang lấy vị trí...';

        try {
            const position = await new Promise((resolve, reject) => {
                navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true });
            });

            // Convert to DMS format before filling
            const dmsLat = toDMS(position.coords.latitude, true);
            const dmsLng = toDMS(position.coords.longitude, false);

            document.getElementById('setting-company-lat').value = dmsLat;
            document.getElementById('setting-company-lng').value = dmsLng;

            showAlert('Thành công', 'Đã lấy tọa độ hiện tại và chuyển sang định dạng DMS thành công!', 'success');
        } catch (error) {
            showAlert('Lỗi GPS', 'Không thể lấy vị trí. Vui lòng kiểm tra quyền truy cập GPS!', 'danger');
        } finally {
            btn.disabled = false;
            btn.innerHTML = originalText;
        }
    });
}

/**
 * Converts Decimal Degrees to DMS format
 */
function toDMS(coord, isLat) {
    if (coord === null || coord === undefined || coord === '') return '';
    const val = parseFloat(coord);
    if (isNaN(val)) return coord;

    const absolute = Math.abs(val);
    const degrees = Math.floor(absolute);
    const minutesNotTruncated = (absolute - degrees) * 60;
    const minutes = Math.floor(minutesNotTruncated);
    const seconds = ((minutesNotTruncated - minutes) * 60).toFixed(1);

    const direction = isLat
        ? (val >= 0 ? 'N' : 'S')
        : (val >= 0 ? 'E' : 'W');

    return degrees + '°' + minutes + "'" + seconds + '"' + direction;
}

/**
 * Calculates distance between two points in meters using Haversine formula
 */
function getDistance(lat1, lon1, lat2, lon2) {
    // Ensure inputs are numbers
    const p1 = parseFloat(lat1);
    const p2 = parseFloat(lon1);
    const p3 = parseFloat(lat2);
    const p4 = parseFloat(lon2);

    if (isNaN(p1) || isNaN(p2) || isNaN(p3) || isNaN(p4)) return NaN;

    const R = 6378137; // Earth radius in meters (WGS84 standard)
    const φ1 = p1 * Math.PI / 180;
    const φ2 = p3 * Math.PI / 180;
    const Δφ = (p3 - p1) * Math.PI / 180;
    const Δλ = (p4 - p2) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) *
        Math.sin(Δλ / 2) * Math.sin(Δλ / 2);

    // Safety clamp for floating point errors (a can be slightly > 1)
    const c = 2 * Math.atan2(Math.sqrt(Math.max(0, Math.min(1, a))), Math.sqrt(Math.max(0, 1 - a)));

    return R * c; // in meters
}

/**
 * Parses DMS coordinate string (e.g., 10°49'12.7"N) back to Decimal Degrees
 */
/**
 * Parses DMS coordinate string (e.g., 10°49'12.7"N) back to Decimal Degrees
 */
function parseDMSToDecimal(dms, isLat) {
    if (dms === null || dms === undefined || dms === '') return null;
    if (typeof dms === 'number') return dms;

    // Clean string and handle common variations
    let str = dms.toString().trim()
        .replace(',', '.') // Vietnamese locale comma
        .replace(/[′’]/g, "'") // Prime symbols
        .replace(/[″”]/g, '"') // Double prime symbols
        .replace(/[°dD]/g, '°'); // Degree symbols

    // Handle Plus Code (Global Code)
    if (typeof OpenLocationCode !== 'undefined' && OpenLocationCode.isFull(str)) {
        try {
            const decoded = OpenLocationCode.decode(str);
            return isLat ? decoded.latitudeCenter : decoded.longitudeCenter;
        } catch (e) {
            console.warn('Invalid Plus Code:', str);
        }
    }

    // If it's already a decimal string, parse it
    if (!isNaN(parseFloat(str)) && !str.includes('°')) {
        return parseFloat(str);
    }

    try {
        // More flexible regex to handle spaces and different formats
        // Matches: 10°45'45.4"N, 10 45 45.4 N, 10° 45' 45.4" N, etc.
        const regex = /(\d+)\s*[°\s]\s*(\d+)\s*['\s]\s*([\d.]+)\s*["\s]\s*([NSEW])/i;
        const parts = str.match(regex);

        if (!parts) {
            // Fallback for simple decimal with direction (e.g., 10.762622N)
            const fallbackRegex = /([\d.]+)\s*([NSEW])/i;
            const fallbackParts = str.match(fallbackRegex);
            if (fallbackParts) {
                let val = parseFloat(fallbackParts[1]);
                const dir = fallbackParts[2].toUpperCase();
                if (dir === 'S' || dir === 'W') val *= -1;
                return val;
            }

            const val = parseFloat(str);
            return isNaN(val) ? null : val;
        }

        const degrees = parseFloat(parts[1]);
        const minutes = parseFloat(parts[2]);
        const seconds = parseFloat(parts[3]);
        const direction = parts[4].toUpperCase();

        let dd = degrees + minutes / 60 + seconds / 3600;

        if (direction === 'S' || direction === 'W') {
            dd = dd * -1;
        }

        return dd;
    } catch (e) {
        console.error('Error parsing DMS:', dms, e);
        return null;
    }
}

// Global helper to find specific data in record, prioritizing non-empty values
function getVal(record, keywords) {
    if (!record) return null;
    const keys = Object.keys(record).filter(k => keywords.some(kw => k.toLowerCase().includes(kw)));
    if (keys.length === 0) return null;

    // Find first non-empty value if possible
    for (const k of keys) {
        if (record[k] && String(record[k]).trim() !== '' && record[k] !== 'Giải trình') {
            return record[k];
        }
    }
    return record[keys[0]]; // Fallback to first found key
}

/**
 * Updates a live preview of distance in the settings panel
 */
async function updateDistancePreview() {
    const latIn = document.getElementById('setting-company-lat').value;
    const lngIn = document.getElementById('setting-company-lng').value;
    const previewEl = document.getElementById('settings-distance-preview');
    const metersEl = document.getElementById('preview-meters');

    const companyLat = parseDMSToDecimal(latIn, true);
    const companyLng = parseDMSToDecimal(lngIn, false);

    if (companyLat !== null && companyLng !== null) {
        try {
            const position = await new Promise((resolve, reject) => {
                navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
            });
            const dist = getDistance(position.coords.latitude, position.coords.longitude, companyLat, companyLng);
            const distText = dist > 1000 ? (dist / 1000).toFixed(2) + 'km' : Math.round(dist) + 'm';

            previewEl.style.display = 'block';
            metersEl.textContent = distText;
            metersEl.style.color = dist > 1000 ? 'var(--danger)' : 'var(--success)';
        } catch (e) {
            previewEl.style.display = 'none';
        }
    } else {
        previewEl.style.display = 'none';
    }
}

function renderApprovalsTable() {
    const mainList = document.getElementById('pending-approvals-list');
    const mainMsg = document.getElementById('no-pending-msg');
    const dashList = document.getElementById('dashboard-pending-approvals-list');
    const dashMsg = document.getElementById('dashboard-no-pending-msg');
    
    if (mainList) mainList.innerHTML = '';
    if (dashList) dashList.innerHTML = '';

    const pending = attendanceData.filter(r => {
        const status = getVal(r, ['phê duyệt', 'phe duyet', 'trạng thái']);
        return status === 'Chờ phê duyệt';
    });
    
    if (pending.length === 0) {
        if (mainMsg) mainMsg.style.display = 'block';
        if (dashMsg) dashMsg.style.display = 'block';
        return;
    }
    
    if (mainMsg) mainMsg.style.display = 'none';
    if (dashMsg) dashMsg.style.display = 'none';

    pending.forEach((r, index) => {
        const emp = employees.find(e => String(e.id).trim() === String(r.id).trim()) || { name: r.name || 'Unknown' };
        const note = getVal(r, ['note', 'giải', 'lý do', 'ghi']);
        
        // Render for Main Approvals Section
        if (mainList) {
            const tr = document.createElement('tr');
            tr.style.borderBottom = '1px solid var(--glass-border)';
            tr.innerHTML = `
                <td style="padding: 1rem;">
                    <div style="font-weight: 600; color: var(--text-main);">${emp.name}</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">ID: ${r.id}</div>
                </td>
                <td style="padding: 1rem;">${r.date}</td>
                <td style="padding: 1rem;"><span class="status-badge" style="background: rgba(239, 68, 68, 0.1); color: var(--danger); font-size: 0.8rem;">${r.checkin || '-'}</span></td>
                <td style="padding: 1rem; max-width: 250px; white-space: normal; font-style: italic; color: var(--text-muted);">"${note}"</td>
                <td style="padding: 1rem;">
                    <div style="display: flex; gap: 0.5rem;">
                        <button class="btn btn-primary" onclick="approveFromTable(this, '${r.id}', 'Đã phê duyệt')" style="padding: 0.4rem 0.8rem; font-size: 0.75rem; background: var(--success); border: none;">
                            <i class="fas fa-check"></i> Duyệt
                        </button>
                        <button class="btn btn-primary" onclick="approveFromTable(this, '${r.id}', 'Không phê duyệt')" style="padding: 0.4rem 0.8rem; font-size: 0.75rem; background: var(--danger); border: none;">
                            <i class="fas fa-times"></i> Từ chối
                        </button>
                    </div>
                </td>
            `;
            mainList.appendChild(tr);
        }

        // Render for Dashboard Widget (Limit to first 5 items)
        if (dashList && index < 5) {
            const tr = document.createElement('tr');
            tr.style.borderBottom = '1px solid var(--glass-border)';
            tr.innerHTML = `
                <td style="padding: 0.75rem 1rem;">
                    <div style="font-weight: 600; font-size: 0.9rem;">${emp.name}</div>
                </td>
                <td style="padding: 0.75rem 1rem; font-size: 0.85rem;">${r.date}</td>
                <td style="padding: 0.75rem 1rem; font-size: 0.85rem; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${note}</td>
                <td style="padding: 0.75rem 1rem;">
                    <div style="display: flex; gap: 0.3rem;">
                        <button class="btn btn-primary" onclick="approveFromTable(this, '${r.id}', 'Đã phê duyệt')" style="padding: 0.2rem 0.5rem; font-size: 0.65rem; background: var(--success); border: none;">
                            Duyệt
                        </button>
                        <button class="btn btn-primary" onclick="approveFromTable(this, '${r.id}', 'Không phê duyệt')" style="padding: 0.2rem 0.5rem; font-size: 0.65rem; background: var(--danger); border: none;">
                            Từ chối
                        </button>
                    </div>
                </td>
            `;
            dashList.appendChild(tr);
        }
    });
}

function showConfirm(title, message, onConfirm) {
    const confirmModal = document.getElementById('confirm-modal');
    const titleEl = document.getElementById('confirm-title');
    const msgEl = document.getElementById('confirm-message');
    const btnOk = document.getElementById('btn-confirm-ok');
    const btnCancel = document.getElementById('btn-confirm-cancel');

    if (!confirmModal) return;

    titleEl.textContent = title;
    msgEl.textContent = message;
    confirmModal.classList.add('active');

    // Clone buttons to clear old event listeners
    const newBtnOk = btnOk.cloneNode(true);
    btnOk.parentNode.replaceChild(newBtnOk, btnOk);
    
    const newBtnCancel = btnCancel.cloneNode(true);
    btnCancel.parentNode.replaceChild(newBtnCancel, btnCancel);

    newBtnOk.addEventListener('click', () => {
        confirmModal.classList.remove('active');
        if (onConfirm) onConfirm();
    });

    newBtnCancel.addEventListener('click', () => {
        confirmModal.classList.remove('active');
    });
}

window.approveFromTable = async (btn, id, status) => {
    const actionText = status === 'Đã phê duyệt' ? 'PHÊ DUYỆT' : 'TỪ CHỐI';
    
    showConfirm(
        'Xác nhận phê duyệt',
        `Bạn có chắc chắn muốn ${actionText} giải trình của nhân viên này không?`,
        async () => {
            const originalBtnText = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            
            try {
                const res = await fetch(`${SCRIPT_URL}`, {
                    method: 'POST',
                    body: JSON.stringify({
                        action: 'approveNote',
                        employeeId: id,
                        status: status
                    })
                });
                const result = await res.json();

                if (result.success) {
                    // Update local data
                    const now = new Date();
                    const dd = String(now.getDate()).padStart(2, '0');
                    const mm = String(now.getMonth() + 1).padStart(2, '0');
                    const yyyy = now.getFullYear();
                    const formattedToday = `${dd}/${mm}/${yyyy}`;
                    const altToday = `${now.getDate()}/${now.getMonth() + 1}/${yyyy}`;
                    
                    const record = attendanceData.find(r => {
                        const recId = String(r.id || '').trim();
                        const recDate = String(r.date || r.ngày || '').trim();
                        return recId === String(id).trim() && (recDate === formattedToday || recDate === altToday);
                    });
                    if (record) {
                        const statusKeys = Object.keys(record).filter(k => {
                            const lk = k.toLowerCase();
                            return lk.includes('phê duyệt') || lk.includes('phe duyet') || lk.includes('trạng thái') || lk.includes('trang thai');
                        });
                        if (statusKeys.length > 0) record[statusKeys[0]] = status;
                    }

                    // Update Approvals tables row immediately (Main and Dashboard)
                    const rows = document.querySelectorAll('#pending-approvals-list tr, #dashboard-pending-approvals-list tr');
                    rows.forEach(row => {
                        if (row.innerHTML.includes(`approveFromTable(this, '${id}'`)) {
                            const actionTd = row.querySelector('td:last-child');
                            if (actionTd) {
                                const isApproved = status === 'Đã phê duyệt';
                                actionTd.innerHTML = `<span class="status-badge" style="background: ${isApproved ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)'}; color: ${isApproved ? '#10b981' : '#ef4444'}; font-size: 0.75rem;">${status}</span>`;
                            }
                        }
                    });

                    showAlert('Thành công', 'Đã cập nhật trạng thái phê duyệt!', 'success');
                    loadData(); // Refresh all data
                } else {
                    showAlert('Lỗi', result.message, 'danger');
                    btn.disabled = false;
                    btn.innerHTML = originalBtnText;
                }
            } catch (err) {
                showAlert('Lỗi kết nối', 'Không thể gửi yêu cầu phê duyệt!', 'danger');
                btn.disabled = false;
                btn.innerHTML = originalBtnText;
            }
        }
    );
};

// Leave Management
function setupLeaveForm() {
    const form = document.getElementById('leave-form');
    if (!form) return;

    // Populate Hour and Minute selects
    const hourStartSelect = document.getElementById('leave-start-hour');
    const minStartSelect = document.getElementById('leave-start-minute');
    const hourEndSelect = document.getElementById('leave-end-hour');
    const minEndSelect = document.getElementById('leave-end-minute');

    if (hourStartSelect) {
        hourStartSelect.innerHTML = '';
        minStartSelect.innerHTML = '';
        hourEndSelect.innerHTML = '';
        minEndSelect.innerHTML = '';
        
        for (let i = 0; i < 24; i++) {
            const h = i.toString().padStart(2, '0');
            hourStartSelect.add(new Option(h, h));
            hourEndSelect.add(new Option(h, h));
        }
        for (let i = 0; i < 60; i += 5) { // 5-minute steps
            const m = i.toString().padStart(2, '0');
            minStartSelect.add(new Option(m, m));
            minEndSelect.add(new Option(m, m));
        }
    }

    // Set default values to current date
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0]; // yyyy-MM-dd
    document.getElementById('leave-start-date').value = dateStr;
    document.getElementById('leave-end-date').value = dateStr;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        if (!currentUser) {
            showAlert('Thông báo', 'Vui lòng đăng nhập để thực hiện!', 'warning');
            return;
        }

        const startDate = document.getElementById('leave-start-date').value;
        const startHour = document.getElementById('leave-start-hour').value;
        const startMin = document.getElementById('leave-start-minute').value;
        
        const endDate = document.getElementById('leave-end-date').value;
        const endHour = document.getElementById('leave-end-hour').value;
        const endMin = document.getElementById('leave-end-minute').value;
        
        const reason = document.getElementById('leave-reason').value.trim();

        const fullStart = `${startDate}T${startHour}:${startMin}`;
        const fullEnd = `${endDate}T${endHour}:${endMin}`;

        if (new Date(fullStart) > new Date(fullEnd)) {
            showAlert('Lỗi', 'Ngày bắt đầu không thể sau ngày kết thúc!', 'danger');
            return;
        }

        showConfirm('Xác nhận đăng ký', 'Bạn có chắc chắn muốn gửi yêu cầu nghỉ phép này không?', async () => {
            const btn = form.querySelector('button[type="submit"]');
            const originalText = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang gửi...';

            try {
                const res = await fetch(`${SCRIPT_URL}`, {
                    method: 'POST',
                    body: JSON.stringify({
                        action: 'registerLeave',
                        employeeId: currentUser.username, 
                        employeeName: currentUser.name,
                        startDate: fullStart,
                        endDate: fullEnd,
                        reason: reason
                    })
                });
                const result = await res.json();

                if (result.success) {
                    showAlert('Thành công', 'Đăng ký nghỉ phép thành công! Vui lòng chờ phê duyệt.', 'success');
                    form.reset();
                    loadData(); // Reload data to update table
                } else {
                    showAlert('Lỗi', result.message, 'danger');
                }
            } catch (err) {
                showAlert('Lỗi kết nối', 'Không thể kết nối tới máy chủ!', 'danger');
            } finally {
                btn.disabled = false;
                btn.innerHTML = originalText;
            }
        });
    });
}

function renderLeaveTable() {
    const body = document.getElementById('leave-list-body');
    const msg = document.getElementById('no-leave-msg');
    if (!body) return;

    body.innerHTML = '';
    const role = (currentUser?.role || '').toLowerCase();
    const isAdmin = role === 'admin' || role === 'roof';

    // Filter leaves for current user if not admin
    let displayLeaves = leaveData;
    if (!isAdmin) {
        displayLeaves = leaveData.filter(l => String(l.id).trim().toLowerCase() === String(currentUser.username).trim().toLowerCase());
    }

    if (displayLeaves.length === 0) {
        msg.style.display = 'block';
        return;
    }

    msg.style.display = 'none';
    displayLeaves.slice().reverse().forEach(l => {
        const tr = document.createElement('tr');
        let statusClass = 'status-pending';
        if (l.status === 'Đã phê duyệt') statusClass = 'status-approved';
        if (l.status === 'Không phê duyệt') statusClass = 'status-rejected';

        const timeText = l.startdate === l.enddate ? l.startdate : `${l.startdate} - ${l.enddate}`;
        const duration = calculateLeaveDuration(l.startdate, l.enddate);
        
        tr.innerHTML = `
            <td>${timeText}</td>
            <td>${duration}</td>
            <td style="max-width: 200px; white-space: normal; font-size: 0.85rem;">${l.reason}</td>
            <td><span class="status-badge ${statusClass}">${l.status}</span></td>
        `;
        body.appendChild(tr);
    });
}

function renderPendingLeavesTable() {
    const body = document.getElementById('pending-leaves-list');
    const msg = document.getElementById('no-pending-leaves-msg');
    if (!body) return;

    body.innerHTML = '';
    const pendingLeaves = leaveData.filter(l => l.status === 'Chờ phê duyệt');

    if (pendingLeaves.length === 0) {
        msg.style.display = 'block';
        return;
    }

    msg.style.display = 'none';
    pendingLeaves.forEach(l => {
        const tr = document.createElement('tr');
        const timeText = l.startdate === l.enddate ? l.startdate : `${l.startdate} - ${l.enddate}`;
        const duration = calculateLeaveDuration(l.startdate, l.enddate);
        
        tr.innerHTML = `
            <td>
                <div style="font-weight: 600;">${l.name}</div>
                <div style="font-size: 0.75rem; color: var(--text-muted);">ID: ${l.id}</div>
            </td>
            <td>${timeText}</td>
            <td>${duration}</td>
            <td style="max-width: 250px; white-space: normal; font-size: 0.85rem;">${l.reason}</td>
            <td>
                <div style="display: flex; gap: 0.5rem;">
                    <button class="btn btn-primary" onclick="processLeave(this, '${l.requestid}', 'Đã phê duyệt')" style="padding: 0.3rem 0.6rem; font-size: 0.7rem; background: var(--success);">
                        <i class="fas fa-check"></i> Duyệt
                    </button>
                    <button class="btn btn-primary" onclick="processLeave(this, '${l.requestid}', 'Không phê duyệt')" style="padding: 0.3rem 0.6rem; font-size: 0.7rem; background: var(--danger);">
                        <i class="fas fa-times"></i> Từ chối
                    </button>
                </div>
            </td>
        `;
        body.appendChild(tr);
    });
}

window.processLeave = async (btn, requestId, status) => {
    const originalContent = btn.innerHTML;
    
    // Disable all buttons in the same container
    const container = btn.parentElement;
    const buttons = container.querySelectorAll('button');
    buttons.forEach(b => b.disabled = true);
    
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

    try {
        const res = await fetch(`${SCRIPT_URL}`, {
            method: 'POST',
            body: JSON.stringify({
                action: 'approveLeave',
                requestId: requestId,
                status: status
            })
        });
        const result = await res.json();
        if (result.success) {
            showAlert('Thành công', 'Đã cập nhật trạng thái yêu cầu!', 'success');
            loadData();
        } else {
            showAlert('Lỗi', result.message, 'danger');
            buttons.forEach(b => b.disabled = false);
            btn.innerHTML = originalContent;
        }
    } catch (err) {
        showAlert('Lỗi kết nối', 'Không thể gửi yêu cầu!', 'danger');
        buttons.forEach(b => b.disabled = false);
        btn.innerHTML = originalContent;
    }
};

function calculateLeaveDuration(startStr, endStr) {
    try {
        const parseDate = (str) => {
            if (!str) return null;
            if (str.includes('T')) return new Date(str);
            const parts = str.split(' ');
            const dateParts = parts[0].split('/');
            const timeParts = parts[1] ? parts[1].split(':') : [0, 0];
            return new Date(dateParts[2], dateParts[1] - 1, dateParts[0], timeParts[0], timeParts[1]);
        };

        const start = parseDate(startStr);
        const end = parseDate(endStr);

        if (!start || !end || isNaN(start) || isNaN(end)) return '-';
        if (end <= start) return '-';

        // Calculate total difference in hours
        const diffMs = end - start;
        const totalHours = diffMs / (1000 * 60 * 60);

        // If spanning multiple days (more than 24h), we can use a simpler approach
        // or a more precise one that excludes non-working hours.
        // For simplicity and general use, we'll assume the user selects 
        // the actual hours they are off.
        
        // If it's a single day or less
        if (totalHours <= 9) { // 8 working hours + 1 hour lunch
            const workingHours = Math.min(8, totalHours > 4 ? totalHours - 1 : totalHours);
            const days = workingHours / 8;
            return days.toFixed(1).endsWith('.0') ? Math.floor(days) + ' ngày' : days.toFixed(1) + ' ngày';
        }

        // For multi-day: (Total Ms / 24h) * (Standard 8h day) is not right.
        // Usually: Number of calendar days * 1 day.
        // Let's use: (Total Ms / 24h) and round to nearest 0.5 or 1.0.
        const calendarDays = diffMs / (1000 * 60 * 60 * 24);
        
        // If it's something like 1.3 days, we check if it's closer to 1.5 or 1.0 based on 8h logic
        // But for most people, 1 day = 24h of elapsed time for leave requests.
        // Let's stick to the 8h/day logic for partial days:
        const fullDays = Math.floor(calendarDays);
        const remainingMs = diffMs % (1000 * 60 * 60 * 24);
        const remainingHours = remainingMs / (1000 * 60 * 60);
        
        let extraDays = 0;
        if (remainingHours > 0) {
            // Adjust for lunch if it looks like a half day or more
            const effectiveExtraHours = Math.min(8, remainingHours > 4 ? remainingHours - 1 : remainingHours);
            extraDays = effectiveExtraHours / 8;
        }

        const totalDays = fullDays + extraDays;
        return totalDays.toFixed(1).endsWith('.0') ? Math.floor(totalDays) + ' ngày' : totalDays.toFixed(1) + ' ngày';
    } catch (e) {
        return '-';
    }
}
/**
 * Notifications System Logic
 */
let notifications = [];
let notificationPollInterval = null;

function setupNotifications() {
    const btnBell = document.getElementById('btn-notifications');
    const dropdown = document.getElementById('notification-dropdown');
    const btnMarkAll = document.getElementById('btn-mark-all-read');

    if (!btnBell || !dropdown) return;

    btnBell.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdown.classList.toggle('active');
        if (dropdown.classList.contains('active')) {
            fetchNotifications();
        }
    });

    // Close dropdown on click outside
    document.addEventListener('click', (e) => {
        if (!dropdown.contains(e.target) && !btnBell.contains(e.target)) {
            dropdown.classList.remove('active');
        }
    });

    if (btnMarkAll) {
        btnMarkAll.addEventListener('click', async () => {
            const unread = notifications.filter(n => n.status === 'unread');
            for (let n of unread) {
                await markNotificationAsRead(n.notificationid);
            }
            fetchNotifications();
        });
    }

    // Start polling if not already started
    if (!notificationPollInterval) {
        notificationPollInterval = setInterval(fetchNotifications, 60000); // Check every minute
    }
}

async function fetchNotifications() {
    if (!currentUser) return;
    
    try {
        const role = (currentUser.role || '').toLowerCase();
        const userId = currentUser.username || currentUser.id;
        
        const res = await fetch(`${SCRIPT_URL}?action=getNotifications&userId=${userId}&role=${role}`);
        if (!res.ok) throw new Error('Failed to fetch notifications');
        
        notifications = await res.json();
        renderNotifications();
    } catch (error) {
        console.error('Error fetching notifications:', error);
    }
}

function renderNotifications() {
    const list = document.getElementById('notification-list');
    const badge = document.getElementById('notification-count');
    
    if (!list || !badge) return;

    const unreadCount = notifications.filter(n => n.status === 'unread').length;
    
    if (unreadCount > 0) {
        badge.textContent = unreadCount > 99 ? '99+' : unreadCount;
        badge.style.display = 'flex';
    } else {
        badge.style.display = 'none';
    }

    if (notifications.length === 0) {
        list.innerHTML = '<div class="notification-empty">Không có thông báo nào</div>';
        return;
    }

    list.innerHTML = notifications.map(n => {
        const isUnread = n.status === 'unread';
        const typeClass = n.type || '';
        const icon = n.type === 'request' ? 'fa-file-alt' : 'fa-check-circle';
        
        return `
            <div class="notification-item ${isUnread ? 'unread' : ''} ${typeClass}" onclick="handleNotificationClick(event, '${n.notificationid}', '${n.type}')">
                <div class="notification-icon">
                    <i class="fas ${icon}"></i>
                </div>
                <div class="notification-content">
                    <div class="notification-message">${n.message}</div>
                    <div class="notification-time">${n.createdat}</div>
                </div>
            </div>
        `;
    }).join('');
}

async function handleNotificationClick(event, id, type) {
    const target = event.currentTarget;
    const iconContainer = target.querySelector('.notification-icon');
    if (iconContainer) {
        iconContainer.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    }

    await markNotificationAsRead(id);
    fetchNotifications();
    
    // Redirect based on type
    if (type === 'request') {
        switchSection('approvals');
    } else if (type === 'approval') {
        // If it's an approval, maybe show history or leaves
        if (notifications.find(n => n.notificationid === id)?.message.includes('nghỉ phép')) {
            switchSection('leaves');
        } else {
            switchSection('reports');
        }
    }
    
    document.getElementById('notification-dropdown').classList.remove('active');
}

async function markNotificationAsRead(notificationId) {
    try {
        await fetch(SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: 'markNotificationRead',
                notificationId: notificationId
            })
        });
    } catch (error) {
        console.error('Error marking notification as read:', error);
    }
}
