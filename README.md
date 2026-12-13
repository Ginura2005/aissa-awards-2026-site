# AISSA Awards 2026

The website for the AISSA Awards 2026: nominations, a social media leaderboard, event day check-in, and token-based live voting.

This is a cleaned public copy. Credentials, the Firebase project config, the real voting token pool, and all nomination, attendee and leaderboard data exports have been removed. Hard-coded emails, sheet IDs and the contact number are now environment variables.

## Context

AISSA (All Island Schools Science Association) is a network of school science societies in Sri Lanka. The 2026 awards ran in three phases:

1. Nominations. Students and schools signed in with Google and submitted nominations. The final export had a little over 100 nominations across 22 award categories.
2. "Most Popular Science Day". Around 60 schools were ranked on a public leaderboard by reactions to their posts on Instagram, Facebook, LinkedIn and WhatsApp. The page has share buttons and was meant to be passed around between schools.
3. The awards event. Attendees were checked in, given a printed voting token (520 tokens were generated, 20 per section A to Z), and voted from their phones while a results screen updated live.

There was no budget for servers.

## Design decisions

### 1. No app server. Static files on a CDN, everything else is a managed service called from the browser

The whole site is a Vite build of static files. There is no Express server, no API layer, and no container to scale. The browser talks directly to Firestore, Firebase Auth, Cloudinary and two Google Apps Script web apps.

Why: this was my answer to traffic spikes. If a school shares its leaderboard link with a few thousand students at once, a static file host or CDN does not care. Nothing I run can fall over because there is nothing I run. Firestore and Cloudinary scale on their own. I was working inside their free tiers, which is why so much of the code below is about cutting reads.

Evidence:
- `firebase.json` serves `dist/` through Firebase Hosting with an SPA rewrite. `public/.htaccess` does the same on Apache shared hosting (HTTPS redirect, SPA fallback, gzip, security headers). Both were used: there is a Firebase Hosting deploy cache, and `public/llms.txt` describes production as a serverless SPA on shared hosting. Firebase Hosting was probably the staging target, since `.firebaserc` only had a `staging` alias.
- Cache rules: `index.html` is `no-cache` (`firebase.json`) or 0 seconds (`.htaccess`). JS and CSS are cached for a month, which is safe because Vite puts a content hash in every asset filename. A deploy is picked up right away and repeat visits are almost free.
- `src/lib/cloudinary.ts` uploads images straight from the browser with an unsigned preset. `src/pages/Nominations.tsx` sends PDFs to an Apps Script web app that saves them to Drive. `src/lib/sheetSync.ts` pushes the registration list to a Google Sheet. Its header comment says it plainly: no Cloud Functions needed.
- The Apps Script calls send `Content-Type: text/plain`. That skips the CORS preflight that Apps Script cannot answer, so no proxy server is needed.

Trade-off: all logic and all config is in the client. The Firebase web config is public by design. Every access check has to live in `firestore.rules`, because there is no server to hide anything behind. Section 6 covers what that got right and what it got wrong.

### 2. The public leaderboard is one document, not 60

Visitors never read the `leaderboard` collection. They listen to a single document, `leaderboard/_summary`, which holds every school's displayed numbers in one array (`src/pages/Leaderboard.tsx`, the main `useEffect`).

Why: Firestore bills per document read, and every realtime listener re-reads what changed. Sixty documents per visitor, times every shared link, would have burned the free quota fast. With `_summary`, a visitor costs one read when they open the page and one more each time I publish. The home page and profile page read the same document (`src/pages/Home.tsx`, `src/pages/Profile.tsx`).

How `_summary` gets written: when an admin hits Sync in `/admin` (`syncToDB` in `src/pages/Admin.tsx`), it writes the per-school documents, then rebuilds `_summary` from them, then saves an immutable copy to `leaderboardSnapshots`. The "change in the last 4 hours" arrows are worked out at publish time too. A `deltaBaseline` map goes into `_summary`, so the browser never has to download each school's history array.

If `_summary` does not exist yet, for example on a fresh project, the page falls back to listening to the whole collection.

### 3. Three cache layers in front of Firestore

- `src/lib/firebase.ts` turns on Firestore's IndexedDB cache with `persistentLocalCache` and `persistentMultipleTabManager`. The leaderboard shows cached data from `getDocsFromCache` straight away, then the live listener takes over.
- `getSettings()` in the same file keeps `settings/global` in module memory and `sessionStorage` for 5 minutes. Before this, six components each fetched the same settings doc on load.
- `Home.tsx` keeps the leaderboard in `sessionStorage` for 5 minutes.
- The manual refresh button on the leaderboard has a 15 second cooldown, so people mashing it cannot run up reads.
- The admin dashboard uses `getCountFromServer` for its totals instead of downloading every user and nomination.

Why: same reason as above. Reads were the only cost that grew with traffic, so I cut them wherever I could.

### 4. Scores are collected by a script on my own PC, not by a server

`scorer/` is a Python script that Windows Task Scheduler runs every 4 hours (`scorer/run.bat`, `python main.py --auto`). It:

- pulls Facebook reactions and Instagram likes from the Meta Graph API (`fetch_facebook`, `fetch_instagram` in `scorer/main.py`),
- reads LinkedIn reaction counts with Playwright and a saved login session (`scorer/scraper.py`, with three selector fallbacks),
- uses WhatsApp counts typed in by hand and saved between runs (`manual_counts.json`),
- runs fraud checks, then writes each school's document with the Firebase Admin SDK (`scorer/firestore_ops.py`).

Why: it was the only part that needed real secrets: a Meta page token and a service account key. Keeping it on one machine meant those never had to sit on a server or in the browser, and it cost nothing to run. The cost is that updates stop if the PC is off. The 4 hour cadence fit a week-long contest.

### 5. Fraud checks, then a human publishes

`scorer/fraud.py` gives each school a score from 0 to 3, one point per signal:

- velocity: a platform's count jumped more than a set amount in one 4 hour window,
- ratio: Instagram count is out of proportion to Facebook (over 150:1 by default),
- cap: a count is over a per-school trust cap set in `config.json`.

At 3 the school is blocked. Raw counts are still stored for audit, but the displayed counts stay where they were (`compute_displayed`, `write_score`). Admins see the flags, can leave comments, override values or unblock in `/admin`.

The scorer only writes per-school documents. The public reads `_summary`. So nothing the scorer fetches goes live until an admin reviews it and presses Sync. As far as I can tell from the code, that gap is on purpose: it is a review step. Every publish is saved to `leaderboardSnapshots`, and `firestore.rules` blocks updates and deletes on that collection, so there is an audit trail and a one-click rollback.

Why: buying likes is cheap. I wanted a sudden spike to stop and wait for a person instead of moving a school to first place by itself.

### 6. Voting tokens are the credential, enforced by document IDs and an atomic batch

Event-day voters do not sign in. Each person gets a printed token like `B-4823`. `src/pages/Vote.tsx` does one `writeBatch` with three writes:

1. create `votes/{token}`,
2. set `tokens/{token}.used = true`,
3. `increment(1)` on `scienceDayVotes/{school}`.

`firestore.rules` allows creating a `votes` document but never updating it. The token is the document ID, so a second vote with the same token fails. Because it is a batch, the counter cannot move if either of the other writes is rejected. The update in step 2 also fails if the token does not exist. One vote per real token is enforced by the database, not by the UI.

Counts live in one document per school, so votes for different schools do not compete for the same document. `src/pages/LiveVoting.tsx` puts a realtime listener on `scienceDayVotes` for the results screen.

Tokens come from `scripts/generateTokenList.cjs`. It makes 20 random 4-digit tokens per section, shuffled so they cannot be guessed in order, and writes them to `src/lib/tokenList.ts` and a CSV for printing. Registrars seed them into Firestore once (`tokenPool`) and assign them to schools at check-in (`src/pages/EventRegistration.tsx`).

Trade-offs. These are real gaps in the rules as shipped. Fix them before reusing this:
- `tokens` has `allow read: if true`. In Firestore that includes listing the collection, so anyone could list unused tokens. It should be `allow get: if true; allow list: if isRegistrar();`.
- `scienceDayVotes` has `allow write: if true`. A client can bypass the batch and write any count it likes. The rule should require that `votes/{token}` exists after the write (`existsAfter`) and that the count only goes up by one.
- The token pool is compiled into the JS bundle because of how it is seeded. Anyone who opened the bundle could read the tokens. In this copy `tokenList.ts` holds a short example pool. The real one should be generated and seeded from a local script and never shipped.

Tokens were handed out in person at check-in, so a lot of the protection came from that physical step rather than from the rules.

### 7. Google Sheets as the event-day source of truth

Event registration came in through a Google Form. Instead of importing it, the check-in screen fetches the sheet's published CSV directly (`VITE_ATTENDEE_SHEET_CSV_URL` in `EventRegistration.tsx`). Check-in state goes to Firestore (`attendance`). Token assignments are written back to the sheet through the Apps Script in `functions/appsScript_SheetSync.gs`, using the `markAttendanceBulk` action.

Why: the organising team already lived in that sheet. Making it the source of truth meant no import step and no second copy to reconcile on the day.

Trade-off: a published CSV is public to anyone who has the URL. For a real deployment, the sheet should be read through an authenticated path.

`functions/` holds a Cloud Functions version of the same sync (`onRegistrationUpdated`). It re-reads every school on every member write, which costs O(n) per write. The browser and Apps Script path in `src/lib/sheetSync.ts` replaced it, I think to stay on the free plan, since Functions need the paid one. I have kept it for reference.

### 8. Rules carry the business logic

Because there is no server, `firestore.rules` does the work a backend normally would:

- Roles (`user`, `counter`, `registrar`, `admin`, `superadmin`) live on `users/{uid}`. Only superadmins can change a role, and users cannot change their own.
- Nominations can only be created while `settings/global.nominationsOpen` is true and before `nominationDeadline`. The deadline is checked against `request.time` on the server, so changing the browser clock does nothing. Field names are allow-listed with `hasOnly`.
- `auditLog`, `footprints` and `leaderboardSnapshots` are append-only.
- `settings/scorer`, which holds the Meta token for the admin UI, is superadmin-only.
- Everything not matched is denied.

The superadmin list in `AuthContext.tsx` only unlocks the UI. The rules are what enforce it.

### 9. Smaller things

- Every route is `React.lazy` loaded (`src/App.tsx`). The admin page is about 190 KB of source with charts and drag and drop, and it ships as its own chunk, so public visitors never download it.
- The Sri Lanka district map is not loaded at runtime. `scripts/gen_map.py` reads the SVG source once, groups the 25 districts into AISSA's 8 regions, and generates `src/components/SriLankaMap.tsx` with the paths inlined. Map SVG from [Simplemaps](https://simplemaps.com/resources/svg-license), free for commercial use.
- Leaderboard search filters the list but keeps each school's overall rank, so the top school is still shown as #1 when you search for it.
- School guest-edit links (`/guest-edit/:schoolId/:token`) let a school representative fix their member list on the day without a Google account. Rules check the token against `eventRegistration/{schoolId}.sessionToken`.

## How it works

```
Visitors ── static SPA (CDN / shared hosting)
   │
   ├─ Firebase Auth (Google sign-in)
   ├─ Firestore
   │    leaderboard/_summary   ← read by everyone (1 doc)
   │    leaderboard/{school}   ← written by scorer + admins
   │    nominations, users, settings, awards
   │    tokens, votes, scienceDayVotes   (event voting)
   │    eventRegistration, attendance, tokenPool   (check-in)
   │    auditLog, footprints, leaderboardSnapshots (append-only)
   ├─ Cloudinary  (image uploads, unsigned preset)
   └─ Apps Script (PDF uploads to Drive, sheet sync)

Organiser PC (every 4h)
   scorer/main.py ── Meta Graph API, LinkedIn (Playwright), manual WhatsApp
        └─ fraud checks ─ Admin SDK ─> leaderboard/{school}

Admin /admin ── review flags ── Sync ──> leaderboard/_summary + snapshot
```

## Stack

- React 19, TypeScript, Vite 6, Tailwind CSS 4, Framer Motion, Recharts
- Firebase: Auth, Firestore, Hosting (Cloud Functions optional, see above)
- Cloudinary for images, Google Apps Script for Drive and Sheets
- Python 3 scorer: `requests`, `firebase-admin`, `playwright`

## Run locally

```bash
npm install
cp .env.example .env    # fill in the values
npm run dev
```

Environment variables (see `.env.example`):

`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`, `VITE_FIRESTORE_DATABASE_ID`, `VITE_SUPERADMIN_EMAILS`, `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`, `VITE_APPS_SCRIPT_URL`, `VITE_SHEET_SYNC_URL`, `VITE_ATTENDEE_SHEET_CSV_URL`, `VITE_CONTACT_WHATSAPP`, `VITE_RECAPTCHA_SITE_KEY`

Firebase setup:

1. Create a Firebase project with Google sign-in and Firestore.
2. Replace `superadmin@example.com` in `firestore.rules` with your own email.
3. `firebase deploy --only firestore` to push the rules and the index in `firestore.indexes.json`.
4. `npm run build && firebase deploy --only hosting`, or upload `dist/` to any static host. `public/.htaccess` covers Apache.

`firebase.json` points at the `(default)` database. The original used a named database. If you do the same, set `database` there and `VITE_FIRESTORE_DATABASE_ID`.

Scorer (optional):

```bash
cd scorer
pip install -r requirements.txt
python -m playwright install chromium
cp config.example.json config.json
cp .env.example .env     # META_PAGE_ACCESS_TOKEN, LINKEDIN_SESSION_FILE, FIRESTORE_DATABASE_ID
# put a service account key at scorer/firebase_key.json (gitignored)
python main.py --setup-linkedin   # once
python main.py --dry-run
```

`scorer/SETUP.md` has the full Meta token walkthrough.

Cloud Functions (optional): `functions/.env.example` lists `SUPERADMIN_EMAILS` and `REGISTRATION_SHEET_ID`.

## Structure

```
src/
  App.tsx                 routes, lazy loading, layout
  lib/firebase.ts         Firestore init, IndexedDB cache, settings cache
  lib/cloudinary.ts       direct browser uploads
  lib/sheetSync.ts        Apps Script sheet sync
  lib/tokens.ts           token / short id helpers
  lib/tokenList.ts        example token pool (real one is generated)
  contexts/AuthContext.tsx
  pages/                  one file per route; Admin.tsx is the admin portal
  components/             map, registration QR panel, UI kit
public/                   static assets, .htaccess, sitemap, manifest
firestore.rules           access control (the real backend)
functions/                optional Cloud Functions + Apps Script source
scorer/                   Python score collector + fraud checks
scripts/                  token pool generator, map component generator
```

## Status

The 2026 awards are over and this code is not maintained. It is here as a record of how the event ran and the reasons behind the choices.

Known issues, beyond the voting rule gaps in section 6:

- App Check is written but turned off in `src/lib/firebase.ts`. The domain was never registered with reCAPTCHA, and with App Check on, all reads were blocked.
- `eventRegistration/{id}/members` is readable by anyone so the guest-edit page works without signing in. That exposes member names. It should be scoped to the session token.
- The Apps Script web apps are deployed as "Anyone" and do not check who is calling.
- Images are stored on Cloudinary but delivered as-is. Adding `f_auto,q_auto` and a width to the URLs would cut a lot of bytes. `public/Award.png` is 1.5 MB and is used as the favicon.
- `Admin.tsx` and `EventRegistration.tsx` are very large single files.
- There are no tests.
