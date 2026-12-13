"""
scraper.py — LinkedIn post reaction count scraper using Playwright.

First-time setup:
    python main.py --setup-linkedin
    → Opens a visible browser, you log in manually, session is saved.

Subsequent runs:
    Uses saved session (headless). Falls back to prompting for manual input
    if the session has expired or scraping fails.
"""

import json
import re
import time
import logging
from pathlib import Path
from typing import Optional

log = logging.getLogger(__name__)

SESSION_FILE = Path(__file__).parent / "linkedin_session.json"


def setup_linkedin_session() -> None:
    """
    Open a visible Chromium browser, wait for the user to log in to LinkedIn,
    then save the session cookies to linkedin_session.json.
    Call this once with: python main.py --setup-linkedin
    """
    from playwright.sync_api import sync_playwright

    print("\n  ── LinkedIn Session Setup ──────────────────────────────")
    print("  A browser window will open. Log in to the secondary LinkedIn")
    print("  account, then come back here and press ENTER.")
    print("  ────────────────────────────────────────────────────────\n")

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        context = browser.new_context()
        page = context.new_page()
        page.goto("https://www.linkedin.com/login")

        input("  Browser is open. Log in, then press ENTER here to save the session...")

        context.storage_state(path=str(SESSION_FILE))
        browser.close()

    print(f"  ✅  Session saved to {SESSION_FILE}")
    print("  You won't need to log in again unless LinkedIn invalidates it.\n")


def _extract_count(text: str) -> Optional[int]:
    """Parse a reaction count from strings like '1,234', '1.2K', '23K', '1M'."""
    text = text.strip().replace(",", "").replace("\u202f", "")

    # Handle K/M suffixes (LinkedIn sometimes abbreviates)
    m = re.match(r"^([\d.]+)\s*([KkMm]?)$", text)
    if not m:
        return None
    num_str, suffix = m.groups()
    try:
        num = float(num_str)
    except ValueError:
        return None

    suffix = suffix.upper()
    if suffix == "K":
        num *= 1_000
    elif suffix == "M":
        num *= 1_000_000

    return int(num)


def get_linkedin_reaction_count(post_url: str) -> Optional[int]:
    """
    Navigate to a LinkedIn post and extract its total reaction count.

    Returns the count as an int, or None if scraping fails.
    """
    if not SESSION_FILE.exists():
        log.warning("LinkedIn session file not found. Run --setup-linkedin first.")
        return None

    from playwright.sync_api import sync_playwright

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(storage_state=str(SESSION_FILE))
            page = context.new_page()

            # Block images/fonts to speed up loading
            page.route(
                "**/*.{png,jpg,jpeg,gif,webp,svg,woff,woff2,ttf}",
                lambda route: route.abort(),
            )

            page.goto(post_url, wait_until="domcontentloaded", timeout=30_000)
            # Give JS a moment to render the reaction count
            time.sleep(3)

            # ── Try multiple selector strategies ─────────────────────────────

            # Strategy 1: aria-label on the reactions button
            # e.g.  aria-label="1,234 reactions. React to this post."
            try:
                btns = page.locator("button[aria-label*='reaction']").all()
                for btn in btns:
                    label = btn.get_attribute("aria-label") or ""
                    m = re.search(r"([\d,.\u202f]+\s*[KkMm]?)\s*reaction", label)
                    if m:
                        count = _extract_count(m.group(1))
                        if count is not None:
                            browser.close()
                            return count
            except Exception:
                pass

            # Strategy 2: span inside the social count container
            selectors = [
                ".social-details-social-counts__reactions-count",
                "[data-test-id='social-actions__reaction-count']",
                ".reactions-count",
                "span.v-align-middle",
            ]
            for sel in selectors:
                try:
                    el = page.locator(sel).first
                    if el.is_visible():
                        text = el.text_content() or ""
                        count = _extract_count(text.strip())
                        if count is not None:
                            browser.close()
                            return count
                except Exception:
                    continue

            # Strategy 3: scan all visible text for a pattern near "reaction"
            try:
                html = page.content()
                matches = re.findall(
                    r'"numReactions"\s*:\s*(\d+)', html
                )
                if matches:
                    browser.close()
                    return int(matches[0])
            except Exception:
                pass

            browser.close()
            log.warning("LinkedIn scraper: no reaction count found for %s", post_url)
            return None

    except Exception as exc:
        log.error("LinkedIn scraper error for %s: %s", post_url, exc)
        return None


def get_linkedin_count_with_fallback(school: dict, saved: dict) -> int:
    """
    Try to scrape LinkedIn. If it fails, fall back to the last saved count
    and log a warning. Never returns None.
    """
    post_url = school.get("linkedin_post_url", "")
    school_id = school["id"]
    saved_key = f"{school_id}__li"

    if not post_url:
        log.info("No LinkedIn URL for %s — using saved count", school["name"])
        return saved.get(saved_key, 0)

    count = get_linkedin_reaction_count(post_url)
    if count is not None:
        return count

    fallback = saved.get(saved_key, 0)
    log.warning(
        "LinkedIn scrape failed for %s. Using saved count: %d",
        school["name"],
        fallback,
    )
    return fallback
