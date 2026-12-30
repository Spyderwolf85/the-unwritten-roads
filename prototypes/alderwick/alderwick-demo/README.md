# Alderwick Lane: playable prototype

Walk a short street with Rookback, fight the Briar Husk with cards, keep walking.

## Play it

**Quickest (computer):** double-click `play.html`. No install, no internet.

**On an iPhone:** the phone needs the game served from your computer.

1. Install Python (free) if you do not have it.
2. Unzip the folder. Windows: double-click `start-windows.bat`. Mac: open
   Terminal in the folder and run `python3 serve.py`.
3. On the iPhone, on the same Wi-Fi, open the "On your iPhone" address in Safari.
4. Turn the phone sideways. If Windows asks, allow access on private networks.

While `serve.py` runs, others on your Wi-Fi can open this folder. Press Ctrl+C
when you finish. Nothing is published to the internet.

**Controls:** thumbstick or WASD to walk; drag (or Q/E) to look around. In battle,
tap a card, tap the highlighted target, then Resolve turn. Tap a queued card to
take it back. "Pass turn" ends a round without acting.

## Verified in a browser (headless Chromium, software graphics)

- 7 rule tests (`node --test tests/rules.test.mjs`).
- 26 playthrough checks (`python3 tests/browser.py`): thumbstick and follow,
  walls, encounter, card detail, targeting, queue and refund, the spec's
  four-round win, movement after winning, Mossguard, defeat and Retry, layouts at
  667x375, 844x340, 844x390, 932x430 and 1280x720, portrait notice, `play.html`
  from disk, no page errors, no internet requests.
- About 63 draw calls and 87,000 triangles in the street.

## Still needs a real iPhone

- [ ] Frame rate and heat, especially during Ember Mark
- [ ] Loading time and memory in Safari
- [ ] Thumbstick, camera drag and card taps with real fingers
- [ ] Readable text; safe areas around the notch and Safari toolbar
- [ ] Full win, a guard, equipping the harness, and a Retry after a loss
- [ ] Animations look stable (no stretching or sliding feet)

## Choices made where the spec was silent

- Mossguard uses Rookback's action; Rune Harness uses the player's.
- A round may be passed, so a defeat can be tested.
- Rookback trots to catch up and sometimes shakes his head when idle.
- No sound and no saving.

## Placeholders and known issues

- The player, Briar Husk, harness, street and card art are simple shapes drawn in
  code. All are original; none are final art.
- The Wizard101 screenshots named in the spec were not attached, so the battle
  layout follows the written description only. No Wizard101 art is used.
- The Rookback mesh has small gaps that show as speckles in the fur, and the
  stone rings look jagged close up. This is in the GLB. A cleaner re-export or
  touch-up in Blender should fix it.
- The model file is included in this ZIP. Check its Hyper3D usage terms before
  sharing the game publicly.

## Folder

| Path | What it is |
|---|---|
| `src/rules.js` | Battle rules, no engine code |
| `src/main.js` | Movement, camera, cards, animation sequence |
| `src/world.js`, `src/actors.js` | Street; Rookback, player, Husk |
| `assets/rookback.glb` | Supplied model, unchanged |
| `vendor/three/` | Three.js r188, MIT licence included |
| `tools/build-standalone.mjs` | Rebuilds `play.html` after edits (needs free esbuild) |

Edit files in `src/`, test with `serve.py`, then rebuild `play.html`.
