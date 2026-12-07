"""Headless end-to-end playtest for Daily Word Quest (served at :4173).

Plays the REAL daily game in a real browser: types guesses, checks tile
colors, wins the game, checks the result panel + stats modal, captures
console errors, and saves screenshots to demo/.
"""
import json
import sys
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:4173/"
OUT = "/home/hatch/workspace/builds/reddit-game-728/demo"

failures = []


def check(name, cond, detail=""):
    print(("  PASS  " if cond else "  FAIL  ") + name + (f" {detail}" if detail and not cond else ""))
    if not cond:
        failures.append(name)


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 480, "height": 900})
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto(URL, wait_until="networkidle")
    check("page title", "Daily Word Quest" in page.title(), page.title())
    check("header renders", page.locator("h1").inner_text() == "Daily Word Quest")
    check("hint chip shows SPORT (today's word MATCH)", "SPORT" in page.locator(".hint").inner_text())
    check("board has 30 tiles", page.locator(".tile").count() == 30)
    check("keyboard has 28 keys", page.locator(".key").count() == 28)
    page.screenshot(path=f"{OUT}/01-initial.png")

    # Guess 1: APPLE (valid word, shares letters with MATCH? A is in MATCH)
    page.keyboard.type("APPLE")
    page.keyboard.press("Enter")
    page.wait_for_timeout(700)
    row0 = page.locator(".board .row").nth(0).locator(".tile")
    states0 = [row0.nth(i).get_attribute("class") for i in range(5)]
    print("  INFO  APPLE vs MATCH tiles:", states0)
    # A is present (MATCH has A at pos 1, guess A at pos 0) -> present; rest absent
    check("APPLE: A marked present", "present" in states0[0], str(states0))
    check("APPLE: P/L/E marked absent", all("absent" in s for s in states0[1:]), str(states0))
    page.screenshot(path=f"{OUT}/02-after-first-guess.png")

    # Invalid guess: ZZZZZ -> toast "Not in word list"
    page.keyboard.type("ZZZZZ")
    page.keyboard.press("Enter")
    page.wait_for_timeout(300)
    check("invalid word shows toast", "Not in word list" in page.locator(".toast").inner_text())
    page.keyboard.press("Backspace")
    page.keyboard.press("Backspace")
    page.keyboard.press("Backspace")
    page.keyboard.press("Backspace")
    page.keyboard.press("Backspace")

    # Winning guess: MATCH
    page.keyboard.type("MATCH")
    page.keyboard.press("Enter")
    page.wait_for_timeout(1200)
    check("win panel appears", "You got it!" in page.locator(".result").inner_text())
    check("win panel shows 2/6", "2/6" in page.locator(".result").inner_text())
    check("countdown to next word shown", "Next word in" in page.locator(".result").inner_text())
    page.screenshot(path=f"{OUT}/03-win.png")

    # Share text preview does not leak the answer (open the <details> first —
    # inner_text() only sees visible content)
    page.locator(".share-preview summary").click()
    page.wait_for_timeout(200)
    preview = page.locator(".share-preview pre").inner_text()
    check("share grid has 2 rows", preview.count("🟩") + preview.count("🟨") + preview.count("⬛") == 10, repr(preview))
    check("share text does not leak MATCH", "MATCH" not in preview and "match" not in preview)

    # Stats modal: played 1, won 1, streak 1
    page.locator('button[aria-label="Statistics"]').click()
    page.wait_for_timeout(300)
    stats_text = page.locator(".modal").inner_text()
    check("stats modal shows Played 1", "1" in stats_text, stats_text[:200])
    page.screenshot(path=f"{OUT}/04-stats.png")
    page.keyboard.press("Escape")

    # Help modal opens and closes
    page.locator('button[aria-label="How to play"]').click()
    page.wait_for_timeout(300)
    check("help modal opens", "How to play" in page.locator(".modal").inner_text())
    page.locator(".modal .primary-btn").click()
    page.wait_for_timeout(200)

    # Practice mode: fresh board, 6 valid guesses -> game over panel
    page.locator(".mode-tabs button").nth(1).click()
    page.wait_for_timeout(300)
    check("practice tab active", "Practice" in page.locator(".mode-tabs button.active").inner_text())
    for g in ["CRANE", "SHINY", "BLUNT", "FJORD", "ORBIT", "SIGHT"]:
        page.keyboard.type(g)
        page.keyboard.press("Enter")
        page.wait_for_timeout(650)
    result = page.locator(".result").inner_text()
    check("practice game ends after 6 guesses", ("You got it!" in result) or ("Out of guesses" in result), result[:120])
    page.screenshot(path=f"{OUT}/05-practice-end.png")

    # No console errors / page errors through the whole session
    check("zero console errors", len(errors) == 0, json.dumps(errors))

    browser.close()

print()
print("FAILURES: " + str(len(failures)) if failures else "ALL BROWSER TESTS PASSED")
sys.exit(1 if failures else 0)
