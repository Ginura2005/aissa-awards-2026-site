"""
firestore_ops.py — Firestore read/write helpers for the AISSA score updater.

Firestore document structure in leaderboard/{school_id}:

  Displayed (what the public leaderboard shows):
    instagram, facebook, linkedin, whatsapp  ← integers

  Raw (what was actually fetched this run):
    raw_instagram, raw_facebook, raw_linkedin, raw_whatsapp

  Fraud metadata:
    fraudScore       0-3
    flagged          bool
    flagReasons      list[str]
    blocked          bool   ← True if fraudScore >= 3 and not yet approved

  Override metadata (set from the Admin Portal):
    override         bool
    overrideBy       str (admin email)
    overrideAt       str (ISO timestamp)
    overrideValues   dict {instagram, facebook, linkedin, whatsapp}

  Standard fields (existing, not touched by scorer):
    schoolName, district, societyTheme, postLink,
    schoolLogo, societyLogo, themeColors, lastUpdated
"""

import logging
from datetime import datetime, timezone
from typing import Optional
from firebase_admin import firestore

log = logging.getLogger(__name__)


def read_current_state(db, school_id: str) -> dict:
    """
    Read the current Firestore document for a school.
    Returns an empty dict if the document doesn't exist.
    """
    try:
        snap = db.collection("leaderboard").document(school_id).get()
        if snap.exists:
            return snap.to_dict()
    except Exception as exc:
        log.error("Firestore read failed for %s: %s", school_id, exc)
    return {}


def write_score(
    db,
    school_id: str,
    raw: dict,
    displayed: dict,
    fraud: dict,
    blocked: bool,
) -> None:
    """
    Write raw counts, displayed counts, and fraud metadata to Firestore.

    If blocked=True, the displayed values are NOT updated (kept as-is).
    Raw counts are always written for audit purposes.
    """
    now_iso = datetime.now(tz=timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

    update: dict = {
        # Raw data — always written, never capped
        "raw_instagram": raw.get("instagram", 0),
        "raw_facebook":  raw.get("facebook",  0),
        "raw_linkedin":  raw.get("linkedin",  0),
        "raw_whatsapp":  raw.get("whatsapp",  0),
        # Fraud metadata
        "fraudScore":   fraud["fraud_score"],
        "flagged":      fraud["flagged"],
        "flagReasons":  fraud["flag_reasons"],
        "blocked":      blocked,
        "lastScored":   now_iso,
    }

    if not blocked:
        # Publish displayed values
        update.update({
            "instagram":  displayed.get("instagram", 0),
            "facebook":   displayed.get("facebook",  0),
            "linkedin":   displayed.get("linkedin",  0),
            "whatsapp":   displayed.get("whatsapp",  0),
            "lastUpdated": now_iso,
            # Append to history array for analytics
            "history": firestore.ArrayUnion([{
                "timestamp": now_iso,
                "instagram": displayed.get("instagram", 0),
                "facebook":  displayed.get("facebook", 0),
                "linkedin":  displayed.get("linkedin", 0),
                "whatsapp":  displayed.get("whatsapp", 0),
            }])
        })

    db.collection("leaderboard").document(school_id).set(update, merge=True)


def write_run_log(db, mode: str, school_count: int, flagged_ids: list[str]) -> None:
    """
    Append a summary entry to scoreRuns collection for audit.
    """
    try:
        db.collection("scoreRuns").add({
            "timestamp":    datetime.now(tz=timezone.utc).isoformat(),
            "mode":         mode,
            "schoolCount":  school_count,
            "flaggedCount": len(flagged_ids),
            "flaggedIds":   flagged_ids,
        })
    except Exception as exc:
        log.warning("Could not write run log: %s", exc)
