# AISSA Score Updater — Setup Guide

## What this script does

Runs every 4 hours on your PC. Automatically fetches Instagram + Facebook reaction counts via Meta Graph API, scrapes LinkedIn via a saved browser session, prompts you for WhatsApp counts, runs fraud detection, and writes scores directly to your Firestore `leaderboard` collection — which the live website reads in real-time.

---

## Step 1 — Install Python dependencies

```bash
cd scorer
pip install -r requirements.txt
python -m playwright install chromium
```

---

## Step 2 — Firebase Service Account

1. Go to [Firebase Console](https://console.firebase.google.com) → Your project → ⚙️ Project Settings
2. Click **Service Accounts** tab
3. Click **Generate New Private Key** → Download JSON
4. Rename the file to `firebase_key.json`
5. Move it into the `scorer/` folder

> ⚠️ **Never share or commit firebase_key.json — it gives full write access to your database.**

---

## Step 3 — Meta (Facebook + Instagram) Token

One token covers both platforms.

### 3a. Create Meta Developer App
1. Go to [developers.facebook.com](https://developers.facebook.com) → **My Apps** → **Create App**
2. Select **Business** → fill in app name (e.g. "AISSA Score Sync") → Create
3. From the App Dashboard, add the **Facebook Login** product

### 3b. Get a Page Access Token
1. Open [Graph API Explorer](https://developers.facebook.com/tools/explorer/)
2. Select your App from the top dropdown
3. Click **Generate Access Token** → select your AISSA Facebook Page → grant `pages_read_engagement`, `instagram_basic`, `instagram_manage_insights`
4. Copy the short-lived token

### 3c. Exchange for a Long-Lived Page Token (never expires)
```
GET https://graph.facebook.com/oauth/access_token
  ?grant_type=fb_exchange_token
  &client_id={YOUR_APP_ID}
  &client_secret={YOUR_APP_SECRET}
  &fb_exchange_token={SHORT_LIVED_TOKEN}
```
Then:
```
GET https://graph.facebook.com/me/accounts?access_token={LONG_LIVED_USER_TOKEN}
```
Copy the `access_token` value next to your AISSA Page — this is your permanent Page Access Token.

### 3d. Set the token
Create a `.env` file in `scorer/` (copy from `.env.example`):
```
META_PAGE_ACCESS_TOKEN=EAA...your...token...
```

---

## Step 4 — Find Post IDs

### Facebook Post ID
```
GET https://graph.facebook.com/{PAGE_ID}/posts?fields=id,message&access_token={TOKEN}
```
The `id` field looks like `123456789_987654321` — that's your `facebook_post_id`.

### Instagram Media ID
```
GET https://graph.facebook.com/{IG_USER_ID}/media?fields=id,caption&access_token={TOKEN}
```
Your IG User ID is in: `GET https://graph.facebook.com/me/accounts?fields=instagram_business_account&access_token={TOKEN}`

### LinkedIn Post URL
Open the LinkedIn post in a browser. Copy the URL — it looks like:
`https://www.linkedin.com/feed/update/urn:li:ugcPost:7123456789012345678/`

---

## Step 5 — Fill config.json

For each of the 57 schools, add an entry to `config.json`:

```json
{
  "id": "school_001",
  "name": "School Name (must match Firestore doc ID)",
  "facebook_post_id": "123456789_987654321",
  "instagram_media_id": "17855...",
  "linkedin_post_url": "https://www.linkedin.com/feed/update/urn:li:ugcPost:7123.../",
  "caps": {
    "instagram": null,
    "facebook": null,
    "linkedin": null
  }
}
```

> The `id` field MUST exactly match the document ID in your Firestore `leaderboard` collection.
> Set a `cap` value (e.g. `"instagram": 1200000`) to hard-limit a school's displayed count.

---

## Step 6 — LinkedIn Browser Session Setup

Run this **once** (shows a visible browser window):
```bash
python main.py --setup-linkedin
```
1. The browser opens LinkedIn's login page
2. Log in using the **secondary LinkedIn account** (not the main AISSA admin)
3. Come back to the terminal and press ENTER
4. Session is saved to `linkedin_session.json`

The session typically stays valid for weeks. If LinkedIn ever blocks the scrape, re-run `--setup-linkedin`.

---

## Step 7 — Test run

```bash
# Dry run (no Firestore writes)
python main.py --dry-run

# Interactive run (prompts for WhatsApp counts + blocked school review)
python main.py

# Auto run (uses saved counts, no prompts)
python main.py --auto
```

---

## Step 8 — Windows Task Scheduler (every 4 hours)

1. Open **Task Scheduler** (search in Start Menu)
2. Click **Create Basic Task**
3. Name: `AISSA Score Updater`
4. Trigger: **Daily** → Start time: `08:00`
5. On the trigger, check **Repeat task every: 4 hours** for **Indefinitely**
6. Action: **Start a program**
   - Program: full path to `run.bat` (e.g. `C:\Users\ginur\Documents\aissa-awards-2026\scorer\run.bat`)
   - Start in: `C:\Users\ginur\Documents\aissa-awards-2026\scorer`
7. ✅ **Run whether user is logged on or not** — enable this
8. Save

To test: right-click the task → **Run**. Check `score_log.txt` for output.

---

## Fraud Score Reference

| Score | Meaning | Action |
|---|---|---|
| 0 | Clean | Published immediately |
| 1 | Watch | Published, flagged in Admin Portal |
| 2 | Review | Published with warning badge |
| 3 | Blocked | Raw data saved, displayed score frozen until admin reviews |

Flagged schools appear in the **Fraud Review** tab of your Admin Portal at `awards.aissa.lk/admin`.

---

## Adjusting Thresholds

Edit the `thresholds` block in `config.json`:
```json
"thresholds": {
  "instagram_velocity_per_4hr": 150000,
  "facebook_velocity_per_4hr": 5000,
  "linkedin_velocity_per_4hr": 500,
  "whatsapp_velocity_per_4hr": 500,
  "ig_fb_max_ratio": 150
}
```

Based on last competition: genuine peak was ~1.2M IG total, so ~150K per 4hr window is reasonable. Adjust to taste.

---

## Files Reference

| File | Purpose |
|---|---|
| `main.py` | Main script |
| `scraper.py` | LinkedIn Playwright scraper |
| `fraud.py` | Fraud detection logic |
| `firestore_ops.py` | Firestore read/write |
| `config.json` | Schools + thresholds |
| `.env` | API credentials (never commit) |
| `firebase_key.json` | Firebase service account (never commit) |
| `linkedin_session.json` | Saved LinkedIn login session (never commit) |
| `manual_counts.json` | Saved WhatsApp + LinkedIn override counts |
| `score_log.txt` | Full run history log |
