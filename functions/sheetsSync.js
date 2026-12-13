const { google } = require('googleapis');

const SHEET_ID = process.env.REGISTRATION_SHEET_ID; // set in functions/.env

async function getSheetsClient() {
  // In Firebase Functions, the runtime is already authenticated as the service account.
  // We use Application Default Credentials (ADC) — no need for a keyFile.
  // This works automatically in the deployed Cloud Functions environment.
  const auth = new google.auth.GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const client = await auth.getClient();
  return google.sheets({ version: 'v4', auth: client });
}

async function syncAllToSheet(db) {
  let sheets;
  try {
    sheets = await getSheetsClient();
  } catch (err) {
    console.error('Failed to authenticate with Google Sheets:', err);
    return;
  }

  // Fetch all schools and their members
  const schoolsSnap = await db.collection('leaderboard').get();
  const rows = [['School Name', 'Member Name', 'Role', 'Assigned Token', 'Added At']];

  for (const schoolDoc of schoolsSnap.docs) {
    if (schoolDoc.id === '_summary') continue;
    const schoolName = schoolDoc.data().schoolName || schoolDoc.id;
    
    const membersSnap = await db.collection(`eventRegistration/${schoolDoc.id}/members`).get();
    membersSnap.forEach(memberDoc => {
      const data = memberDoc.data();
      rows.push([
        schoolName,
        data.name || '',
        data.role || '',
        data.tokenAssigned || 'Unassigned',
        data.addedAt ? new Date(data.addedAt).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' }) : ''
      ]);
    });
  }

  // Clear sheet and update
  try {
    await sheets.spreadsheets.values.clear({
      spreadsheetId: SHEET_ID,
      range: 'Sheet1!A:E',
    });

    await sheets.spreadsheets.values.update({
      spreadsheetId: SHEET_ID,
      range: 'Sheet1!A1',
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: rows
      }
    });
    console.log(`Successfully synced ${rows.length - 1} members to Google Sheets`);
  } catch (error) {
    console.error('Error syncing to Google Sheets:', error.message);
  }
}

module.exports = { syncAllToSheet };
