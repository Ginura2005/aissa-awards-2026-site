/**
 * Syncs the entire event registration list to Google Sheet via Apps Script webhook.
 * No Cloud Functions required — runs purely from the browser.
 * Set VITE_SHEET_SYNC_URL in .env to the Apps Script Web App deployment URL.
 */
export async function syncRegistrationToSheet(rows: { schoolName: string; name: string; role: string; token?: string; addedAt?: string }[]) {
  const url = import.meta.env.VITE_SHEET_SYNC_URL;
  if (!url) {
    console.warn('VITE_SHEET_SYNC_URL not set — skipping sheet sync.');
    return;
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' }, // Apps Script requires text/plain for CORS-free POST
      body: JSON.stringify({ action: 'sync', rows }),
    });
    const json = await res.json();
    if (json.ok) {
      console.log(`Sheet sync OK — ${json.rows} rows written.`);
    } else {
      console.error('Sheet sync error:', json.error);
    }
  } catch (err) {
    console.error('Sheet sync fetch failed:', err);
  }
}
