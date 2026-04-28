/**
 * Google Apps Script Backend for Attendance App
 * 
 * Instructions:
 * 1. Create a Google Sheet.
 * 2. Rename 'Sheet1' to 'Attendance'.
 * 3. Create another sheet named 'Employees'.
 * 4. In 'Employees', add headers: ID, Name, Department, Position.
 * 5. In 'Attendance', add headers: ID, Name, Date, CheckIn, CheckOut, Status, Note, CheckIn_Lat, CheckIn_Lng, CheckOut_Lat, CheckOut_Lng.
 * 6. Go to Extensions > Apps Script and paste this code.
 * 7. Deploy as Web App (Execute as: Me, Who has access: Anyone).
 */

const SS = SpreadsheetApp.getActiveSpreadsheet();
const ATTENDANCE_SHEET = SS.getSheetByName('Attendance');
const EMPLOYEE_SHEET = SS.getSheetByName('Employees');
const SETTINGS_SHEET = SS.getSheetByName('Settings');
const USERS_SHEET = SS.getSheetByName('Users');
const LEAVE_SHEET = SS.getSheetByName('Leave');
const NOTIFICATIONS_SHEET = SS.getSheetByName('Notifications');

function doGet(e) {
  const action = e.parameter.action;
  
  if (action === 'getEmployees') {
    const data = EMPLOYEE_SHEET.getDataRange().getValues();
    const headers = data.shift();
    const result = data.map(row => {
      let obj = {};
      headers.forEach((h, i) => obj[h.toLowerCase()] = row[i]);
      return obj;
    });
    return contentResponse(result);
  }
  
  if (action === 'getAttendance') {
    const data = ATTENDANCE_SHEET.getDataRange().getValues();
    const headers = data.shift();
    const result = data.map(row => {
      let obj = {};
      headers.forEach((h, i) => {
        let val = row[i];
        if (val instanceof Date) {
          if (h.toLowerCase().includes('time') || h.toLowerCase().includes('check')) {
            val = Utilities.formatDate(val, SS.getSpreadsheetTimeZone(), "HH:mm:ss");
          } else {
            val = Utilities.formatDate(val, SS.getSpreadsheetTimeZone(), "dd/MM/yyyy");
          }
        }
        obj[h.toLowerCase()] = val;
      });
      
      // Safety fallbacks for Column L (Index 11) and Column M (Index 12)
      // These are 0-indexed in the 'row' array
      if (!obj['giải trình'] && !obj['note'] && row[11]) {
        obj['giải trình'] = row[11];
      }
      if (!obj['phê duyệt'] && !obj['status'] && row[12]) {
        obj['phê duyệt'] = row[12];
      }
      
      return obj;
    });
    return contentResponse(result);
  }
  
  if (action === 'getStats') {
    const employees = EMPLOYEE_SHEET.getLastRow() - 1;
    const timezone = SS.getSpreadsheetTimeZone();
    const today = Utilities.formatDate(new Date(), timezone, "dd/MM/yyyy");
    const attendanceData = ATTENDANCE_SHEET.getDataRange().getValues();
    
    let presentIds = new Set();
    let lateIds = new Set();
    let leaveCount = 0;
    
    attendanceData.forEach((row, i) => {
      if (i === 0 || !row[2]) return;
      let date;
      if (row[2] instanceof Date) {
        date = Utilities.formatDate(row[2], timezone, "dd/MM/yyyy");
      } else {
        date = row[2].toString(); 
      }
      
      if (date === today) {
        presentIds.add(row[0]);
        const status = String(row[5] || '').trim();
        if (status === 'Late' || status === 'Đi muộn') lateIds.add(row[0]);
      }
    });

    if (LEAVE_SHEET) {
      const leaveData = LEAVE_SHEET.getDataRange().getValues();
      leaveData.forEach((row, i) => {
        if (i === 0) return;
        const startDate = row[2] instanceof Date ? Utilities.formatDate(row[2], timezone, "dd/MM/yyyy") : row[2];
        const endDate = row[3] instanceof Date ? Utilities.formatDate(row[3], timezone, "dd/MM/yyyy") : row[3];
        const status = row[5];
        
        if (status === 'Đã phê duyệt') {
          // Check if today is between start and end date
          const todayDate = new Date();
          todayDate.setHours(0,0,0,0);
          const start = new Date(row[2]);
          const end = new Date(row[3]);
          if (todayDate >= start && todayDate <= end) {
            leaveCount++;
          }
        }
      });
    }
    
    return contentResponse({
      total: employees > 0 ? employees : 0,
      present: presentIds.size,
      late: lateIds.size,
      leave: leaveCount 
    });
  }

  if (action === 'getSettings') {
    return contentResponse(getSettings());
  }
  
  if (action === 'checkin') {
    return checkIn(e.parameter.employeeId, e.parameter.employeeName, e.parameter.configStartTime, e.parameter.lat, e.parameter.lng);
  }
  
  if (action === 'checkout') {
    return checkOut(e.parameter.employeeId, e.parameter.lat, e.parameter.lng);
  }

  if (action === 'login') {
    return login(e.parameter.username, e.parameter.password);
  }

  if (action === 'getLeaves') {
    if (!LEAVE_SHEET) return contentResponse([]);
    const data = LEAVE_SHEET.getDataRange().getValues();
    const headers = data.shift();
    const result = data.map(row => {
      let obj = {};
      // Use headers to map values, but also catch extra columns like RequestId
      headers.forEach((h, i) => {
        let val = row[i];
        if (val instanceof Date) {
          val = Utilities.formatDate(val, SS.getSpreadsheetTimeZone(), "dd/MM/yyyy HH:mm:ss");
        }
        obj[h.toString().toLowerCase().replace(/\s+/g, '_')] = val;
      });
      
      // Safety: if RequestId is not in headers but exists in Column H
      if (!obj.requestid && row[7]) {
        obj.requestid = row[7];
      }
      
      return obj;
    });
    return contentResponse(result);
  }

  if (action === 'getNotifications') {
    return contentResponse(getNotifications(e.parameter.userId, e.parameter.role));
  }

  return contentResponse({ 
    success: false, 
    message: 'Kết nối thành công! Tuy nhiên bạn không nên mở trực tiếp link này. Hãy quay lại giao diện web (index.html) để đăng nhập.' 
  });
}

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const action = data.action;
  
  if (action === 'checkin') {
    return checkIn(data.employeeId, data.employeeName, data.configStartTime, data.lat, data.lng);
  }
  
  if (action === 'checkout') {
    return checkOut(data.employeeId, data.lat, data.lng);
  }

  if (action === 'updateSettings') {
    return updateSettings(data.settings);
  }

  if (action === 'login') {
    return login(data.username, data.password);
  }

  if (action === 'updateNote') {
    return updateNote(data.employeeId, data.note);
  }

  if (action === 'approveNote') {
    return approveNote(data.employeeId, data.status);
  }

  if (action === 'registerLeave') {
    return registerLeave(data);
  }

  if (action === 'approveLeave') {
    return approveLeave(data.requestId, data.status);
  }

  if (action === 'markNotificationRead') {
    return markNotificationRead(data.notificationId);
  }

  return contentResponse({ success: false, message: 'Action POST "' + action + '" không hợp lệ!' });
}

function login(username, password) {
  if (!username || !password) {
    return contentResponse({ success: false, message: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu!' });
  }

  if (!USERS_SHEET) {
    return contentResponse({ success: false, message: 'Sheet "Users" không tồn tại! Vui lòng tạo sheet "Users" với các cột: Username, Password, Name, Role.' });
  }

  const data = USERS_SHEET.getDataRange().getValues();
  if (data.length <= 1) {
    return contentResponse({ success: false, message: 'Chưa có tài khoản nào trong hệ thống!' });
  }

  const headers = data.shift();
  
  const user = data.find(row => {
    if (!row[0] || !row[1]) return false;
    return row[0].toString().toLowerCase().trim() === username.toString().toLowerCase().trim() && 
           row[1].toString().trim() === password.toString().trim();
  });
  
  if (user) {
    let userRole = user[3] || 'User'; // Role from Users sheet (Column D)
    let userPosition = ''; 
    let avatar = '';
    
    // Try to find more details in Employees sheet
    if (EMPLOYEE_SHEET) {
      const empData = EMPLOYEE_SHEET.getDataRange().getValues();
      const empHeaders = empData[0].map(h => h.toString().toLowerCase().trim());
      
      const employee = empData.find((row, idx) => {
        if (idx === 0) return false;
        return (row[0] && row[0].toString().toLowerCase() === user[0].toString().toLowerCase()) ||
               (row[1] && row[1].toString().toLowerCase() === user[2].toString().toLowerCase());
      });
      
      if (employee) {
        // Find columns by header name for better accuracy
        const posIdx = empHeaders.indexOf('chức vụ') !== -1 ? empHeaders.indexOf('chức vụ') : 
                       empHeaders.indexOf('position') !== -1 ? empHeaders.indexOf('position') : 3;
        
        const avatarIdx = empHeaders.indexOf('avatar') !== -1 ? empHeaders.indexOf('avatar') : 
                          empHeaders.indexOf('ảnh') !== -1 ? empHeaders.indexOf('ảnh') : 4;

        userPosition = employee[posIdx] || '';
        avatar = employee[avatarIdx] || '';
        
        // Optionally, if there's a 'Role' column in Employees, it can override the Users sheet
        const roleIdx = empHeaders.indexOf('role') !== -1 ? empHeaders.indexOf('role') : 
                        empHeaders.indexOf('quyền') !== -1 ? empHeaders.indexOf('quyền') : -1;
        if (roleIdx !== -1 && employee[roleIdx]) {
          userRole = employee[roleIdx];
        }
      }
    }

    return contentResponse({ 
      success: true, 
      user: {
        username: user[0],
        name: user[2] || user[0],
        role: userRole,
        position: userPosition,
        avatar: avatar
      }
    });
  } else {
    return contentResponse({ success: false, message: 'Sai tên đăng nhập hoặc mật khẩu!' });
  }
}

function getSettings() {
  if (!SETTINGS_SHEET) return {};
  const data = SETTINGS_SHEET.getDataRange().getValues();
  const timezone = SS.getSpreadsheetTimeZone();
  let settings = {};
  data.forEach((row, i) => {
    if (i === 0) return; // Skip headers
    if (row[0]) {
      let val = row[1];
      if (val instanceof Date) {
        // If it's a date, format it. If it's just a time (year 1899), format as HH:mm
        if (val.getFullYear() < 1970) {
          val = Utilities.formatDate(val, timezone, "HH:mm:ss");
        } else {
          val = Utilities.formatDate(val, timezone, "dd/MM/yyyy HH:mm:ss");
        }
      }
      settings[row[0]] = val;
    }
  });
  return settings;
}

function updateSettings(settings) {
  if (!SETTINGS_SHEET) return contentResponse({ success: false, message: 'Sheet "Settings" không tồn tại!' });
  
  const data = SETTINGS_SHEET.getDataRange().getValues();
  const keys = data.map(row => row[0]);
  
  for (let key in settings) {
    const value = settings[key];
    const index = keys.indexOf(key);
    
    if (index !== -1) {
      SETTINGS_SHEET.getRange(index + 1, 2).setValue(value);
    } else {
      SETTINGS_SHEET.appendRow([key, value]);
      keys.push(key);
    }
  }
  
  return contentResponse({ success: true, message: 'Cài đặt đã được cập nhật!' });
}

function checkIn(id, name, configStartTime, lat, lng) {
  const now = new Date();
  const timezone = SS.getSpreadsheetTimeZone();
  const date = Utilities.formatDate(now, timezone, "dd/MM/yyyy");
  const time = Utilities.formatDate(now, timezone, "HH:mm:ss");
  
  const attendanceData = ATTENDANCE_SHEET.getDataRange().getValues();
  for (let i = attendanceData.length - 1; i >= 1; i--) {
    let rowDate;
    if (attendanceData[i][2] instanceof Date) {
      rowDate = Utilities.formatDate(attendanceData[i][2], timezone, "dd/MM/yyyy");
    } else {
      rowDate = attendanceData[i][2].toString();
    }

    if (attendanceData[i][0] == id && rowDate === date) {
      if (attendanceData[i][4] === '') {
        return contentResponse({ success: false, message: 'Bạn đang trong ca làm việc (chưa check-out)!' });
      }
    }
  }
  
  // Use server-side settings as source of truth
  const settings = getSettings();
  let effectiveStartTime = settings.startTime || configStartTime;
  
  // Ensure effectiveStartTime is a string before splitting
  if (effectiveStartTime instanceof Date) {
    effectiveStartTime = Utilities.formatDate(effectiveStartTime, timezone, "HH:mm");
  } else if (effectiveStartTime) {
    effectiveStartTime = effectiveStartTime.toString();
  }
  
  let status = 'On Time';
  if (effectiveStartTime && effectiveStartTime.includes(':')) {
    const [h, m] = effectiveStartTime.split(':');
    const startLimit = new Date(now.getTime());
    startLimit.setHours(parseInt(h), parseInt(m), 0);
    if (now > startLimit) status = 'Late';
  }
  
  // Columns: A:ID, B:Name, C:Date, D:CheckIn, E:CheckOut, F:Status, G:Note, H:Lat, I:Lng
  ATTENDANCE_SHEET.appendRow([id, name, date, time, '', status, '', toDMS(lat, true), toDMS(lng, false)]);
  
  const lastRow = ATTENDANCE_SHEET.getLastRow();
  ATTENDANCE_SHEET.getRange(lastRow, 4).setNumberFormat('HH:mm:ss');
  
  return contentResponse({ success: true, message: 'Check-in thành công!' });
}

function checkOut(id, lat, lng) {
  const now = new Date();
  const timezone = SS.getSpreadsheetTimeZone();
  const date = Utilities.formatDate(now, timezone, "dd/MM/yyyy");
  const time = Utilities.formatDate(now, timezone, "HH:mm:ss");
  
  const attendanceData = ATTENDANCE_SHEET.getDataRange().getValues();
  for (let i = attendanceData.length - 1; i >= 1; i--) {
    let rowDate;
    if (attendanceData[i][2] instanceof Date) {
      rowDate = Utilities.formatDate(attendanceData[i][2], timezone, "dd/MM/yyyy");
    } else {
      rowDate = attendanceData[i][2].toString();
    }

    if (attendanceData[i][0] == id && rowDate === date) {
      if (attendanceData[i][4] === '') {
        const checkoutCell = ATTENDANCE_SHEET.getRange(i + 1, 5);
        checkoutCell.setValue(time);
        checkoutCell.setNumberFormat('HH:mm:ss');
        
        // Update Check-out Coordinates (Columns J:10 and K:11)
        if (lat) ATTENDANCE_SHEET.getRange(i + 1, 10).setValue(toDMS(lat, true));
        if (lng) ATTENDANCE_SHEET.getRange(i + 1, 11).setValue(toDMS(lng, false));
        
        return contentResponse({ success: true, message: 'Check-out thành công!' });
      }
    }
  }
  
  return contentResponse({ success: false, message: 'Không tìm thấy lượt Check-in phù hợp để Check-out!' });
}

function updateNote(id, note) {
  const now = new Date();
  const timezone = SS.getSpreadsheetTimeZone();
  const date = Utilities.formatDate(now, timezone, "dd/MM/yyyy");
  
  const attendanceData = ATTENDANCE_SHEET.getDataRange().getValues();
  for (let i = attendanceData.length - 1; i >= 1; i--) {
    let rowDate;
    if (attendanceData[i][2] instanceof Date) {
      rowDate = Utilities.formatDate(attendanceData[i][2], timezone, "dd/MM/yyyy");
    } else {
      rowDate = attendanceData[i][2].toString();
    }

    if (attendanceData[i][0] == id && rowDate === date) {
      ATTENDANCE_SHEET.getRange(i + 1, 12).setValue(note); // Column L (Index 12)
      ATTENDANCE_SHEET.getRange(i + 1, 13).setValue('Chờ phê duyệt'); // Column M (Index 13)
      
      // Notify Admin/Roof
      const empName = attendanceData[i][1] || id;
      createNotification('admin', 'Hệ thống', `Nhân viên ${empName} đã gửi giải trình đi muộn mới.`, 'request');
      createNotification('roof', 'Hệ thống', `Nhân viên ${empName} đã gửi giải trình đi muộn mới.`, 'request');
      
      return contentResponse({ success: true, message: 'Giải trình đã được gửi và đang chờ phê duyệt!' });
    }
  }
  
  return contentResponse({ success: false, message: 'Không tìm thấy dữ liệu điểm danh để cập nhật giải trình!' });
}

function approveNote(id, status) {
  const now = new Date();
  const timezone = SS.getSpreadsheetTimeZone();
  const date = Utilities.formatDate(now, timezone, "dd/MM/yyyy");
  
  const attendanceData = ATTENDANCE_SHEET.getDataRange().getValues();
  for (let i = attendanceData.length - 1; i >= 1; i--) {
    let rowDate;
    if (attendanceData[i][2] instanceof Date) {
      rowDate = Utilities.formatDate(attendanceData[i][2], timezone, "dd/MM/yyyy");
    } else {
      rowDate = attendanceData[i][2].toString();
    }

    if (attendanceData[i][0] == id && rowDate === date) {
      ATTENDANCE_SHEET.getRange(i + 1, 13).setValue(status); // Column M (Index 13)
      
      // Notify User
      createNotification(id, 'Quản lý', `Giải trình đi muộn của bạn đã được ${status.toLowerCase()}.`, 'approval');
      
      return contentResponse({ success: true, message: 'Đã cập nhật trạng thái phê duyệt!' });
    }
  }
  return contentResponse({ success: false, message: 'Không tìm thấy dữ liệu!' });
}

function registerLeave(data) {
  if (!LEAVE_SHEET) {
    // Create sheet if not exists
    SS.insertSheet('Leave');
    const newSheet = SS.getSheetByName('Leave');
    newSheet.appendRow(['ID', 'Name', 'StartDate', 'EndDate', 'Reason', 'Status', 'RequestedAt', 'RequestId']);
  }
  
  const sheet = SS.getSheetByName('Leave');
  
  // Ensure headers exist even if sheet was created manually
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  if (headers.indexOf('RequestId') === -1) {
    sheet.getRange(1, 8).setValue('RequestId');
  }

  const requestId = Utilities.getUuid();
  const now = new Date();
  const timezone = SS.getSpreadsheetTimeZone();
  const requestedAt = Utilities.formatDate(now, timezone, "dd/MM/yyyy HH:mm:ss");
  
  sheet.appendRow([
    data.employeeId,
    data.employeeName,
    data.startDate,
    data.endDate,
    data.reason,
    'Chờ phê duyệt',
    requestedAt,
    requestId // Column H (Index 7) for unique ID
  ]);

  // Notify Admin/Roof
  createNotification('admin', 'Hệ thống', `Nhân viên ${data.employeeName} đã gửi yêu cầu nghỉ phép mới.`, 'request');
  createNotification('roof', 'Hệ thống', `Nhân viên ${data.employeeName} đã gửi yêu cầu nghỉ phép mới.`, 'request');

  const lastRow = sheet.getLastRow();
  // Columns C (3) and D (4) are StartDate and EndDate
  sheet.getRange(lastRow, 3, 1, 2).setNumberFormat('dd/mm/yyyy HH:mm');
  // Column G (7) is RequestedAt
  sheet.getRange(lastRow, 7).setNumberFormat('dd/mm/yyyy HH:mm:ss');
  
  return contentResponse({ success: true, message: 'Đăng ký nghỉ phép thành công!' });
}

function approveLeave(requestId, status) {
  if (!LEAVE_SHEET) return contentResponse({ success: false, message: 'Sheet "Leave" không tồn tại!' });
  
  const data = LEAVE_SHEET.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][7] === requestId) {
      LEAVE_SHEET.getRange(i + 1, 6).setValue(status); // Column F (Index 6)
      
      // Notify User
      const empId = data[i][0];
      createNotification(empId, 'Quản lý', `Yêu cầu nghỉ phép của bạn đã được ${status.toLowerCase()}.`, 'approval');
      
      return contentResponse({ success: true, message: 'Đã cập nhật trạng thái nghỉ phép!' });
    }
  }
  return contentResponse({ success: false, message: 'Không tìm thấy yêu cầu nghỉ phép!' });
}

function contentResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Converts Decimal Degrees to DMS format (Degrees, Minutes, Seconds)
 * Example: 10.8202 -> 10°49'12.7"N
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
 * Notifications Logic
 */
function createNotification(recipientId, senderName, message, type) {
  if (!NOTIFICATIONS_SHEET) {
    SS.insertSheet('Notifications');
    const sheet = SS.getSheetByName('Notifications');
    sheet.appendRow(['NotificationID', 'RecipientID', 'SenderName', 'Message', 'Type', 'Status', 'CreatedAt']);
  }
  
  const sheet = SS.getSheetByName('Notifications');
  const notificationId = Utilities.getUuid();
  const timezone = SS.getSpreadsheetTimeZone();
  const createdAt = Utilities.formatDate(new Date(), timezone, "dd/MM/yyyy HH:mm:ss");
  
  sheet.appendRow([
    notificationId,
    recipientId,
    senderName,
    message,
    type,
    'unread',
    createdAt
  ]);
}

function getNotifications(userId, role) {
  if (!NOTIFICATIONS_SHEET) return [];
  
  const data = NOTIFICATIONS_SHEET.getDataRange().getValues();
  const headers = data.shift();
  const result = [];
  
  const normalizedRole = String(role || '').toLowerCase();
  
  data.forEach(row => {
    const recipientId = String(row[1] || '').toLowerCase();
    // Show if it's for this specific user, or if it's for their role (admin/roof)
    if (recipientId === String(userId).toLowerCase() || recipientId === normalizedRole) {
      let obj = {};
      headers.forEach((h, i) => {
        let val = row[i];
        if (val instanceof Date) {
          val = Utilities.formatDate(val, SS.getSpreadsheetTimeZone(), "dd/MM/yyyy HH:mm:ss");
        }
        obj[h.toLowerCase()] = val;
      });
      result.push(obj);
    }
  });
  
  // Return last 20 notifications, newest first
  return result.reverse().slice(0, 20);
}

function markNotificationRead(notificationId) {
  if (!NOTIFICATIONS_SHEET) return contentResponse({ success: false });
  
  const data = NOTIFICATIONS_SHEET.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === notificationId) {
      NOTIFICATIONS_SHEET.getRange(i + 1, 6).setValue('read');
      return contentResponse({ success: true });
    }
  }
  return contentResponse({ success: false });
}
