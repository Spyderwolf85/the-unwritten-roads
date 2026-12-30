#!/usr/bin/env python3
"""Play the demo through its real controls. Needs Python Playwright with Chromium.

usage: python3 tests/browser.py [screenshot_folder]
"""
import asyncio
import functools
import http.server
import sys
import tempfile
import threading
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp())
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""), flush=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


async def get(page, expression):
    return await page.evaluate(expression)


async def until(page, expression):
    await page.wait_for_function(expression, timeout=120000)


async def hold(page, key, condition):
    await page.keyboard.down(key)
    await until(page, condition)
    await page.keyboard.up(key)


async def walk_to_husk(page):
    await hold(page, "KeyW", "window.demo.positions.player[2] < -2")
    await hold(page, "KeyD", "window.demo.positions.player[0] > 4.8")
    await hold(page, "KeyW", "window.demo.mode === 'select'")


async def queue(page, card):
    await page.tap(f"[data-card={card}]")
    await page.tap("[data-target]")


async def turn(page, *cards):
    for card in cards:
        await queue(page, card)
    await page.tap("#resolve")
    await until(page, "window.demo.mode === 'select' || window.demo.mode === 'result'")


async def framing(page):
    """All fighters between the health bars and the card hand, inside the screen."""
    await page.wait_for_timeout(2500)
    boxes = await get(page, "window.demo.fighters")
    top = await get(page, "document.querySelector('#battle header').getBoundingClientRect().bottom")
    bottom = await get(page, "document.querySelector('#tray').getBoundingClientRect().top")
    width = page.viewport_size["width"]
    clipped = {k: [round(v) for v in b] for k, b in boxes.items()
               if b[0] < 0 or b[2] > width or b[1] < top - 12 or b[3] > bottom + 6}
    return not clipped, f"band {top:.0f}-{bottom:.0f} {clipped or ''}"


async def main():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}/index.html?speed=3"
    errors, external = [], []
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader",
                                                "--enable-unsafe-swiftshader", "--no-sandbox"])

        async def open_page(width=844, height=390, address=url):
            for old in browser.contexts:  # one running game at a time
                await old.close()
            context = await browser.new_context(viewport={"width": width, "height": height},
                                                has_touch=True, is_mobile=True)
            page = await context.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: m.type == "error" and errors.append(m.text))
            page.on("request", lambda r: r.url.startswith("http") and "127.0.0.1" not in r.url and external.append(r.url))
            await page.goto(address)
            await until(page, "window.demo")
            return page

        page = await open_page()
        clips = await get(page, "window.demo.clips")
        check("supplied model loads with its seven animations", len(clips) == 7, ", ".join(clips))
        await page.screenshot(path=OUT / "1-street.png")

        before = await get(page, "window.demo.positions")
        box = await page.locator("#stick").bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x, y - 45)
        await until(page, f"window.demo.positions.player[2] < {before['player'][2] - 3}")
        await page.mouse.up()
        await page.wait_for_timeout(1500)
        after = await get(page, "window.demo.positions")
        gap = ((after["player"][0] - after["rook"][0]) ** 2 + (after["player"][2] - after["rook"][2]) ** 2) ** .5
        check("thumbstick walks the player and Rookback follows beside", gap < 1.8
              and after["rook"][2] < before["rook"][2] - 2, f"gap {gap:.2f}")

        await page.mouse.move(600, 120)
        await page.mouse.down()
        await page.mouse.move(420, 120, steps=5)
        await page.mouse.up()
        await page.wait_for_timeout(800)
        await page.screenshot(path=OUT / "2-orbit.png")
        await page.mouse.move(420, 120)
        await page.mouse.down()
        await page.mouse.move(600, 120, steps=5)
        await page.mouse.up()

        await hold(page, "KeyA", "window.demo.positions.player[0] < -2")
        await page.keyboard.down("KeyA")
        await page.wait_for_timeout(600)
        await page.keyboard.up("KeyA")
        check("walls stop the player", (await get(page, "window.demo.positions.player"))[0] >= -2.61)
        await hold(page, "KeyD", "window.demo.positions.player[0] > -.3")

        await walk_to_husk(page)
        check("approaching the Husk starts the battle", await page.is_visible("#hand"))
        check("five cards shown", await page.locator(".card").count() == 5)
        ok, detail = await framing(page)
        check("fighters clear of bars and cards at 844x390", ok, detail)
        await page.screenshot(path=OUT / "3-battle.png")

        await page.tap("[data-card=ember]")
        check("tapping a card enlarges it with cost and effect",
              "2 Focus" in await page.inner_text("#detail") and "8 damage" in await page.inner_text("#detail"))
        await page.tap("[data-target]")
        dimmed = await page.locator(".card.dim").count()
        check("Ember Mark takes both actions and dims the other cards", dimmed == 4
              and "Ember Mark" in await page.inner_text("#slot-companion"), f"{dimmed} dimmed")
        await page.tap("[data-card=ember]")
        check("tapping a queued card clears it and refunds Focus",
              "Focus 2/2" in await page.inner_text("#forecast") and await page.locator(".card.dim").count() == 0)

        await page.tap("[data-card=harness]")
        await page.screenshot(path=OUT / "4-card.png")
        await page.tap("[data-target]")
        await page.tap("#resolve")
        await page.wait_for_timeout(100)
        check("hand tucks away while the turn plays",
              "tucked" in await page.get_attribute("#tray", "class"))
        await until(page, "window.demo.mode === 'select'")
        state = await get(page, "window.demo.battle")
        check("round 1: harness equipped, Rake hits Rookback", await get(page, "window.demo.harness")
              and state["hp"] == {"player": 18, "rook": 19, "husk": 30} and state["focus"] == 3, str(state["hp"]))
        await turn(page, "strike", "bash")
        state = await get(page, "window.demo.battle")
        check("round 2: Strike 3 + equipped Bash 7", state["hp"] == {"player": 13, "rook": 19, "husk": 20}, str(state["hp"]))
        await queue(page, "ember")
        await page.tap("#resolve")
        await until(page, "window.demo.battle.queue.length >= 0 && document.querySelector('#log').textContent.includes('Ember')")
        await page.wait_for_timeout(450)
        await page.screenshot(path=OUT / "5-ember.png")
        await until(page, "window.demo.mode === 'select'")
        await turn(page, "ember")
        state = await get(page, "window.demo.battle")
        check("spec route wins in round 4", state["outcome"] == "victory" and state["round"] == 4, str(state["hp"]))
        await page.screenshot(path=OUT / "6-victory.png")
        await page.tap("#result button")
        z = (await get(page, "window.demo.positions.player"))[2]
        await hold(page, "KeyS", f"window.demo.positions.player[2] > {z + 1.5}")
        await hold(page, "KeyW", f"window.demo.positions.player[2] < {z - 1}")
        check("movement returns and the beaten Husk does not restart", await get(page, "window.demo.mode") == "explore")
        info = await get(page, "window.demo.info")

        page = await open_page()
        await walk_to_husk(page)
        await turn(page, "guard")
        state = await get(page, "window.demo.battle")
        check("Mossguard blocks the Rake", state["hp"]["rook"] == 24, str(state["hp"]))
        for _ in range(20):
            if await get(page, "window.demo.mode") != "select":
                break
            await page.tap("#resolve")
            await until(page, "window.demo.mode === 'select' || window.demo.mode === 'result'")
        state = await get(page, "window.demo.battle")
        check("passing turns ends in defeat with Retry", state["outcome"] == "defeat"
              and await page.inner_text("#result button") == "Retry")
        await page.screenshot(path=OUT / "7-defeat.png")
        await page.tap("#result button")
        state = await get(page, "window.demo.battle")
        check("Retry restores both allies and the encounter", state["hp"] == {"player": 18, "rook": 24, "husk": 30}
              and state["round"] == 1 and not await get(page, "window.demo.harness"))
        await turn(page, "strike")
        check("retried battle plays on", (await get(page, "window.demo.battle"))["hp"]["husk"] == 27)

        for width, height in ((667, 375), (844, 340), (932, 430), (1280, 720)):
            page = await open_page(width, height)
            await walk_to_husk(page)
            ok, detail = await framing(page)
            check(f"layout at {width}x{height}", ok and await get(
                page, "[...document.querySelectorAll('.card')].every(c=>{const r=c.getBoundingClientRect();"
                      "return r.left>=-6&&r.right<=innerWidth&&r.bottom<=innerHeight&&r.width>=44&&c.scrollHeight<=c.clientHeight+6})"), detail)
            await page.screenshot(path=OUT / f"size-{width}x{height}.png")

        page = await open_page(390, 844)
        check("portrait asks to turn the phone", await page.is_visible("#rotate"))

        page = await open_page(address=(ROOT / "play.html").as_uri() + "?speed=3")
        await walk_to_husk(page)
        await turn(page, "bash")
        check("single-file play.html runs from disk", (await get(page, "window.demo.battle"))["hp"]["husk"] == 25)

        check("no page errors", not errors, "; ".join(errors[:3]))
        check("no requests leave the computer", not external, ", ".join(external[:3]))
        await browser.close()
    print(f"Render load: {info['calls']} draw calls, {info['triangles']} triangles")
    print(f"{sum(results)}/{len(results)} passed. Screenshots in {OUT}")
    sys.exit(0 if all(results) else 1)


asyncio.run(main())
