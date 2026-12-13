#!/usr/bin/env python3
"""
main.py — AISSA Most Popular Award Score Updater
─────────────────────────────────────────────────
Fetches:   Instagram + Facebook → Meta Graph API (auto)
           LinkedIn              → Playwright session (auto, falls back to saved)
           WhatsApp              → Manual input (saved between runs)

Writes to: Firebase Firestore  leaderboard/{schoolId}
           Raw counts always written. Displayed counts blocked if fraudScore >= 3.

Usage:
  python main.py                  → Interactive: prompts for WhatsApp counts + review
  python main.py --auto           → Silent: uses saved WA counts, no review prompt
  python main.py --setup-linkedin → One-time: open browser, log in, save LI session
  python main.py --dry-run        → Fetch + fraud check but do NOT write to Firestore
"""

import os
import sys
import json
import argparse
import logging
from datetime import datetime, timezone
from pathlib import Path

import requests
from dotenv import load_dotenv
import firebase_admin
from firebase_admin import credentials, firestore

from fraud import check_fraud, compute_displayed
from scraper import setup_linkedin_session, get_linkedin_count_with_fallback
from firestore_ops import read_current_state, write_score, write_run_log

# ── Bootstrap ──────────────────────────────────────────────────────────────────

load_dotenv()
BASE_DIR = Path(__file__).parent

logging.basicConfig(
    filename=BASE_DIR / "score_log.txt",
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
# Also log warnings+ to console
console_handler = logging.StreamHandler()
console_handler.setLevel(logging.WARNING)
logging.getLogger().addHandler(console_handler)
log = logging.getLogger(__name__)

# ── Constants ──────────────────────────────────────────────────────────────────

POINTS = {"facebook": 1.0, "instagram": 1.5, "linkedin": 1.5, "whatsapp": 0.8}
META_BASE   = "https://graph.facebook.com/v19.0"
CONFIG_FILE = BASE_DIR / "config.json"
SAVED_FILE  = BASE_DIR / "manual_counts.json"
FIREBASE_KEY = BASE_DIR / "firebase_key.json"

DIV = "═" * 60

# ── Helpers ────────────────────────────────────────────────────────────────────

def load_json(path):
    try:
        with open(path) as f:
            return json.load(f)
    except FileNotFoundError:
        return {}

def save_json(path, data):
    with open(path, "w") as f:
        json.dump(data, f, indent=2)

def fmt(n):
    return f"{int(n):,}"

def score_line(label, count, multiplier, note=""):
    pts = count * multiplier
    note_str = f"  [{note}]" if note else ""
    return f"    {label:<12} {fmt(count):>10}  × {multiplier:.1f}  = {pts:>12,.1f} pts{note_str}"

# ── Meta API ───────────────────────────────────────────────────────────────────

def fetch_facebook(post_id: str, token: str) -> int | None:
    """Fetch total reaction count for a Facebook Page post."""
    try:
        r = requests.get(
            f"{META_BASE}/{post_id}/reactions",
            params={"summary": "total_count", "access_token": token},
            timeout=15,
        )
        data = r.json()
        if "error" in data:
            log.error("Facebook [%s]: %s", post_id, data["error"].get("message"))
            return None
        return data["summary"]["total_count"]
    except Exception as exc:
        log.error("Facebook fetch failed [%s]: %s", post_id, exc)
        return None


def fetch_instagram(media_id: str, token: str) -> int | None:
    """Fetch like_count for an Instagram Business post."""
    try:
        r = requests.get(
            f"{META_BASE}/{media_id}",
            params={"fields": "like_count", "access_token": token},
            timeout=15,
        )
        data = r.json()
        if "error" in data:
            log.error("Instagram [%s]: %s", media_id, data["error"].get("message"))
            return None
        return data.get("like_count", 0)
    except Exception as exc:
        log.error("Instagram fetch failed [%s]: %s", media_id, exc)
        return None

# ── Interactive override prompt ────────────────────────────────────────────────

def prompt_override(school_name: str, raw: dict, current_displayed: dict) -> dict | None:
    """
    Show a blocked school's counts and ask the admin what to do.

    Returns:
        None                 → keep current displayed (do nothing)
        dict of counts       → publish these values (approve raw or set manual)
    """
    print(f"\n  ⛔  BLOCKED: {school_name}")
    print(f"      Flag reasons already shown above.")
    print(f"      Current displayed:  IG={fmt(current_displayed.get('instagram',0))}  "
          f"FB={fmt(current_displayed.get('facebook',0))}  "
          f"LI={fmt(current_displayed.get('linkedin',0))}  "
          f"WA={fmt(current_displayed.get('whatsapp',0))}")
    print(f"      Raw fetched:        IG={fmt(raw.get('instagram',0))}  "
          f"FB={fmt(raw.get('facebook',0))}  "
          f"LI={fmt(raw.get('linkedin',0))}  "
          f"WA={fmt(raw.get('whatsapp',0))}")
    print()
    print("      Options:")
    print("        [a] Approve raw counts — publish the raw fetched values")
    print("        [m] Manual override    — you enter each value manually")
    print("        [k] Keep current       — do not update displayed scores")
    choice = input("      Your choice [a/m/k]: ").strip().lower()

    if choice == "a":
        return dict(raw)
    elif choice == "m":
        result = {}
        for platform in ["instagram", "facebook", "linkedin", "whatsapp"]:
            prev = raw.get(platform, 0)
            val = input(f"        {platform.capitalize()} count [raw: {fmt(prev)}]: ").strip()
            result[platform] = int(val) if val.isdigit() else prev
        return result
    else:
        return None  # keep current displayed, do not publish new values

# ── Main ───────────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description="AISSA Score Updater")
    parser.add_argument("--auto",            action="store_true", help="No prompts — use saved WA counts")
    parser.add_argument("--dry-run",         action="store_true", help="Fetch + check but do NOT write to Firestore")
    parser.add_argument("--setup-linkedin",  action="store_true", help="Set up LinkedIn session (run once)")
    args = parser.parse_args()

    if args.setup_linkedin:
        setup_linkedin_session()
        return

    # ── Header ─────────────────────────────────────────────────────────────────
    mode_label = "DRY RUN 🧪" if args.dry_run else ("AUTO 🤖" if args.auto else "INTERACTIVE 👤")
    print(f"\n{DIV}")
    print(f"  🏆  AISSA Most Popular Award — Score Updater")
    print(f"  ⏰  {datetime.now().strftime('%d %b %Y  %H:%M:%S')}")
    print(f"  📌  Mode: {mode_label}")
    print(DIV)

    if args.dry_run:
        print("  ⚠️  DRY RUN — no changes will be written to Firestore\n")

    # ── Load config ────────────────────────────────────────────────────────────
    config = load_json(CONFIG_FILE)
    if not config or not config.get("schools"):
        print("\n❌  config.json missing or has no schools. See SETUP.md")
        sys.exit(1)

    schools = config["schools"]
    thresholds = config.get("thresholds", {})

    # ── Credentials ────────────────────────────────────────────────────────────
    meta_token = os.getenv("META_PAGE_ACCESS_TOKEN", "")
    if not meta_token:
        print("⚠️  META_PAGE_ACCESS_TOKEN not set — Instagram + Facebook will be skipped\n")

    # ── Firebase ───────────────────────────────────────────────────────────────
    if not FIREBASE_KEY.exists():
        print(f"\n❌  {FIREBASE_KEY} not found. See SETUP.md → Step 2")
        sys.exit(1)

    try:
        cred = credentials.Certificate(str(FIREBASE_KEY))
        firebase_admin.initialize_app(cred)
        # We must explicitly specify the named database ID used by this project
        db = firestore.client(database_id=os.getenv("FIRESTORE_DATABASE_ID", "(default)"))
    except Exception as exc:
        print(f"\n❌  Firebase init failed: {exc}")
        sys.exit(1)

    # ── Saved manual counts ────────────────────────────────────────────────────
    saved = load_json(SAVED_FILE)
    updated_saved: dict = {}

    if args.auto and not saved:
        print("⚠️  No saved manual counts found. Run without --auto first to enter WA counts.\n")

    # ── Process schools ────────────────────────────────────────────────────────
    leaderboard = []
    flagged_ids = []

    for school in schools:
        sid  = school["id"]
        name = school["name"]
        caps = school.get("caps", {})

        print(f"\n  📊  {name}")
        print(f"      {'─' * 54}")

        raw: dict = {}

        # Instagram ─────────────────────────────────────────────────────────────
        ig_id = school.get("instagram_media_id", "")
        if ig_id and meta_token:
            val = fetch_instagram(ig_id, meta_token)
            if val is None:
                print("      Instagram    ⚠️  API error → 0 (see score_log.txt)")
                val = 0
            raw["instagram"] = val
            print(score_line("Instagram", val, POINTS["instagram"]))
        else:
            raw["instagram"] = 0
            reason = "no media ID" if not ig_id else "no META token"
            print(f"      Instagram    SKIPPED ({reason})")

        # Facebook ──────────────────────────────────────────────────────────────
        fb_id = school.get("facebook_post_id", "")
        if fb_id and meta_token:
            val = fetch_facebook(fb_id, meta_token)
            if val is None:
                print("      Facebook     ⚠️  API error → 0 (see score_log.txt)")
                val = 0
            raw["facebook"] = val
            print(score_line("Facebook", val, POINTS["facebook"]))
        else:
            raw["facebook"] = 0
            reason = "no post ID" if not fb_id else "no META token"
            print(f"      Facebook     SKIPPED ({reason})")

        # LinkedIn ──────────────────────────────────────────────────────────────
        li_key = f"{sid}__li"
        if args.auto:
            val = get_linkedin_count_with_fallback(school, saved)
            note = "scraped/saved"
        else:
            scraped = get_linkedin_count_with_fallback(school, saved)
            prompt = input(f"      LinkedIn     [scraped: {fmt(scraped)}] Override? (ENTER=keep): ").strip()
            val = int(prompt) if prompt.isdigit() else scraped
            note = "manual" if prompt.isdigit() else "scraped"
        raw["linkedin"] = val
        updated_saved[li_key] = val
        print(score_line("LinkedIn", val, POINTS["linkedin"], note))

        # WhatsApp ──────────────────────────────────────────────────────────────
        wa_key = f"{sid}__wa"
        prev_wa = saved.get(wa_key, 0)
        if args.auto:
            val = prev_wa
            note = "saved"
        else:
            prompt = input(f"      WhatsApp     [prev: {fmt(prev_wa)}] Enter count: ").strip()
            val = int(prompt) if prompt.isdigit() else prev_wa
            note = "manual"
        raw["whatsapp"] = val
        updated_saved[wa_key] = val
        print(score_line("WhatsApp", val, POINTS["whatsapp"], note))

        # ── Fraud check ────────────────────────────────────────────────────────
        current_firestore = read_current_state(db, sid)
        previous_displayed = {
            "instagram": current_firestore.get("instagram", 0),
            "facebook":  current_firestore.get("facebook",  0),
            "linkedin":  current_firestore.get("linkedin",  0),
            "whatsapp":  current_firestore.get("whatsapp",  0),
        }

        fraud = check_fraud(sid, raw, previous_displayed, school, thresholds)
        displayed = compute_displayed(raw, fraud, previous_displayed, caps)
        blocked = fraud["fraud_score"] >= 3

        print(f"      {'─' * 54}")

        if fraud["flagged"]:
            flagged_ids.append(sid)
            score_badge = "⛔ BLOCKED" if blocked else ("⚠️  WATCH" if fraud["fraud_score"] == 1 else "🔴 REVIEW")
            print(f"      {score_badge}  (fraudScore: {fraud['fraud_score']}/3)")
            for reason in fraud["flag_reasons"]:
                print(f"        • {reason}")

        total = sum(displayed[p] * POINTS[p] for p in POINTS)
        print(f"      {'TOTAL SCORE':<30}  {total:>14,.2f} pts")

        # ── Blocked: interactive review ────────────────────────────────────────
        if blocked and not args.auto:
            override_values = prompt_override(name, raw, previous_displayed)
            if override_values is not None:
                displayed = override_values
                blocked = False
                fraud["fraud_score"] = 2  # stays flagged but no longer blocked
                print(f"      ✅  Manual override accepted — will publish these values")
            else:
                print(f"      ⏸️   Kept current displayed scores")

        # ── Write to Firestore ─────────────────────────────────────────────────
        if not args.dry_run:
            try:
                write_score(db, sid, raw, displayed, fraud, blocked)
                status = "⛔ BLOCKED (raw saved)" if blocked else "✅ Saved to Firebase"
                print(f"      {status}")
                log.info("%-40s  fraud=%d  score=%.2f", name, fraud["fraud_score"], total)
            except Exception as exc:
                print(f"      ❌  Firebase write failed: {exc}")
                log.error("Firebase write failed for %s: %s", name, exc)
        else:
            print("      🧪  DRY RUN — not written")

        leaderboard.append({"name": name, "score": total, "blocked": blocked})

    # ── Save manual counts ─────────────────────────────────────────────────────
    save_json(SAVED_FILE, {**saved, **updated_saved})

    # ── Write run log ──────────────────────────────────────────────────────────
    if not args.dry_run:
        write_run_log(db, "auto" if args.auto else "manual", len(schools), flagged_ids)

    # ── Final leaderboard summary ──────────────────────────────────────────────
    leaderboard.sort(key=lambda x: x["score"], reverse=True)
    medals = ["🥇", "🥈", "🥉"]

    print(f"\n{DIV}")
    print("  📋  CURRENT LEADERBOARD  (displayed scores)")
    print(DIV)
    for i, entry in enumerate(leaderboard, 1):
        badge = medals[i - 1] if i <= 3 else f"  {i:2d}."
        blocked_tag = "  [BLOCKED]" if entry["blocked"] else ""
        print(f"  {badge}  {entry['name']:<38}  {entry['score']:>14,.2f} pts{blocked_tag}")

    if flagged_ids:
        print(f"\n  ⚠️  {len(flagged_ids)} school(s) flagged. Review at awards.aissa.lk/admin → Fraud Review tab.")

    print(f"\n  ✅  Done! {len(schools)} schools processed.")
    print(f"{DIV}\n")


if __name__ == "__main__":
    main()
