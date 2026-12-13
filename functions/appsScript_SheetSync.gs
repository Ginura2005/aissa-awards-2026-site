// ============================================================
// GOOGLE APPS SCRIPT — AISSA Event Registration Sheet Sync
// ============================================================
// SETUP INSTRUCTIONS:
// 1. Open your Google Sheet: https://docs.google.com/spreadsheets/d/<YOUR_SHEET_ID>
// 2. Click Extensions → Apps Script
// 3. Paste this entire file into the editor (replace the existing code)
// 4. Click Deploy → New Deployment → Web App
//    - Execute as: Me
//    - Who has access: Anyone
// 5. Copy the Deployment URL and set it as VITE_SHEET_SYNC_URL in your .env file
// ============================================================

const SHEET_NAME = 'Sheet1';

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);

    if (data.action === 'sync') {
      // Clear existing data (keep header)
      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        sheet.getRange(2, 1, lastRow - 1, 6).clearContent();
      }

      // Write header if needed
      if (sheet.getLastRow() === 0) {
        sheet.appendRow(['School Name', 'Member Name', 'Role', 'Token', 'Added At', 'Synced At']);
      } else {
        sheet.getRange(1, 1, 1, 6).setValues([
          ['School Name', 'Member Name', 'Role', 'Token', 'Added At', 'Synced At']
        ]);
      }

      // Write member rows
      const rows = data.rows || [];
      if (rows.length > 0) {
        const syncedAt = new Date().toLocaleString('en-LK', { timeZone: 'Asia/Colombo' });
        const values = rows.map(r => [r.schoolName, r.name, r.role, r.token || 'Unassigned', r.addedAt || '', syncedAt]);
        sheet.getRange(2, 1, values.length, 6).setValues(values);
      }

      return ContentService.createTextOutput(JSON.stringify({ ok: true, rows: rows.length }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    if (data.action === 'markAttendance') {
      const sheetName = 'Form Responses 1'; // Change this if your form responses sheet is named differently
      const targetSheet = ss.getSheetByName(sheetName) || ss.getSheets()[0]; // Fallback to first sheet
      const lastRow = targetSheet.getLastRow();
      
      if (lastRow > 1) {
        const range = targetSheet.getRange(2, 1, lastRow - 1, 12);
        const values = range.getValues();
        let updated = false;
        
        for (let i = 0; i < values.length; i++) {
          const row = values[i];
          const name = (row[1] || '').toString().toLowerCase().trim();
          const school = (row[3] || '').toString().toLowerCase().trim(); // Column D is School
          
          if (name === (data.name || '').toString().toLowerCase().trim() && 
              school === (data.school || '').toString().toLowerCase().trim()) {
            
            // Write to column L (12th column)
            targetSheet.getRange(i + 2, 12).setValue(data.token ? `Attended (${data.token})` : 'Attended');
            updated = true;
            break; // Assuming one unique member per school
          }
        }
        
        if (!updated) {
           return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Member not found in sheet' }))
             .setMimeType(ContentService.MimeType.JSON);
        }
      }
      
      return ContentService.createTextOutput(JSON.stringify({ ok: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === 'markAttendanceBulk') {
      const sheetName = 'Form Responses 1'; 
      const targetSheet = ss.getSheetByName(sheetName) || ss.getSheets()[0];
      const lastRow = targetSheet.getLastRow();
      
      if (lastRow > 1) {
        const range = targetSheet.getRange(2, 1, lastRow - 1, 12);
        const values = range.getValues();
        let tokens = data.tokens || [];
        let updatedCount = 0;
        
        for (let i = 0; i < values.length; i++) {
          if (tokens.length === 0) break; // No more tokens to assign
          
          const row = values[i];
          const school = (row[3] || '').toString().toLowerCase().trim(); // Column D is School
          const currentAttendance = (row[11] || '').toString().trim(); // Column L is Attendance
          
          if (school === (data.school || '').toString().toLowerCase().trim() && !currentAttendance) {
            // Write to column L (12th column)
            const tokenToAssign = tokens.shift();
            targetSheet.getRange(i + 2, 12).setValue(`Attended (${tokenToAssign})`);
            updatedCount++;
          }
        }
        
        return ContentService.createTextOutput(JSON.stringify({ ok: true, updatedCount }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }
    
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unknown action' }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, message: 'AISSA Sync endpoint is live.' }))
    .setMimeType(ContentService.MimeType.JSON);
}
