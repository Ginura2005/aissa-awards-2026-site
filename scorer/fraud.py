"""
fraud.py — Fraud detection for AISSA Most Popular Award score updater.

Checks:
  1. Velocity spike  — count increased too fast in one 4-hr window
  2. IG:FB ratio     — Instagram count disproportionately high vs Facebook
  3. Per-school cap  — count exceeds manually configured trust cap

FraudScore:
  0 = Clean
  1 = Watch (one signal)
  2 = Review needed (two signals)
  3 = BLOCKED — score not published until manual approval
"""

from typing import TypedDict


class FraudResult(TypedDict):
    fraud_score: int
    flagged: bool
    flag_reasons: list[str]


def check_fraud(
    school_id: str,
    current: dict,
    previous: dict,
    config: dict,
    thresholds: dict,
) -> FraudResult:
    """
    Run all fraud checks for a single school.

    Args:
        school_id:  Firestore document ID for this school.
        current:    Raw fetched counts this run  {instagram, facebook, linkedin, whatsapp}.
        previous:   Displayed counts from last run (read from Firestore).
        config:     School config entry from config.json (may contain caps).
        thresholds: Global thresholds from config.json.

    Returns:
        FraudResult with fraud_score, flagged, and list of flag_reasons.
    """
    flags: list[str] = []

    # ── 1. Velocity checks ───────────────────────────────────────────────────
    checks = [
        ("instagram", thresholds.get("instagram_velocity_per_4hr", 150000)),
        ("facebook",  thresholds.get("facebook_velocity_per_4hr",  5000)),
        ("linkedin",  thresholds.get("linkedin_velocity_per_4hr",  500)),
        ("whatsapp",  thresholds.get("whatsapp_velocity_per_4hr",  500)),
    ]
    for platform, limit in checks:
        cur = current.get(platform, 0) or 0
        prev = previous.get(platform, 0) or 0
        delta = cur - prev
        if delta > limit:
            flags.append(
                f"{platform}_velocity: +{delta:,} in this window (threshold: {limit:,})"
            )

    # ── 2. IG:FB ratio check ─────────────────────────────────────────────────
    ig = current.get("instagram", 0) or 0
    fb = current.get("facebook", 0) or 0
    max_ratio = thresholds.get("ig_fb_max_ratio", 150)
    if fb > 100 and ig > 0:  # only check if FB count is meaningful
        ratio = ig / fb
        if ratio > max_ratio:
            flags.append(
                f"ig_fb_ratio: {ratio:.0f}:1 (threshold: {max_ratio}:1)  "
                f"IG={ig:,}  FB={fb:,}"
            )

    # ── 3. Per-school caps ───────────────────────────────────────────────────
    caps = config.get("caps", {})
    for platform in ["instagram", "facebook", "linkedin"]:
        cap = caps.get(platform)
        if cap is not None and current.get(platform, 0) > cap:
            flags.append(
                f"{platform}_cap: {current[platform]:,} > cap of {cap:,}"
            )

    fraud_score = min(len(flags), 3)
    return FraudResult(
        fraud_score=fraud_score,
        flagged=fraud_score > 0,
        flag_reasons=flags,
    )


def compute_displayed(
    raw: dict,
    fraud: FraudResult,
    previous_displayed: dict,
    caps: dict,
) -> dict:
    """
    Decide what values to publish.

    - fraudScore 0-2: publish raw counts (or capped if cap exceeded)
    - fraudScore 3  : refuse — keep previous displayed values unchanged
    """
    if fraud["fraud_score"] >= 3:
        # Blocked: return previous displayed, unchanged
        return {
            "instagram": previous_displayed.get("instagram", 0),
            "facebook":  previous_displayed.get("facebook", 0),
            "linkedin":  previous_displayed.get("linkedin", 0),
            "whatsapp":  previous_displayed.get("whatsapp", 0),
        }

    displayed = {}
    for platform in ["instagram", "facebook", "linkedin", "whatsapp"]:
        val = raw.get(platform, 0) or 0
        cap = caps.get(platform)
        if cap is not None:
            val = min(val, cap)
        displayed[platform] = val
    return displayed
