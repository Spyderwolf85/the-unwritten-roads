# Companion integration review

Game baseline: integration/alderwick-lane-demo at 5a746d3. This work updates the Chapter One PWA, independent of the separate Alderwick Lane prototype. Read Studio issue #23 and drafts #28, #29 and #30 for the assets and real-time rules.

## Player-visible changes

- The bridge still uses its three original rescuers. Emberfin Pup is an additional traveling option in the development roster. The review roster can switch your active companion on land while retaining progression and health separately per companion.
- Rookback Cub has Stone Bash and smaller Boulder Guard. The adult adds Guardian's Roar, Earth Wall, and the tested mouth Fireball. Earth Wall previews stones at the front and both sides. Adult speed metadata is 68. Rookback uses his forepaws for non-Fireball spell charges.
- Emberfin can swim, brace, spit embers, jet water, sweep her tail, veil herself in steam, and use Water Cannon, Volcanic Breath and Glacial Beam. Wetness removes burning. Freezing a wet target skips its next action. Tail Sweep and Steam Veil unlock at level 6 for this review. The Pup can evolve to Adolescent from level 10. Prime is registered without an unlock rule.
- The Card Shop carries ten turn-based Spell Forge cards. These are player spells with review energy costs and prices. Buying cards or changing companions does not replace the old deck.
- First-time Warden wins award 50 companion XP and rematches award 10 without a duplicate card or coin payment. Every 10 XP grants one level in this review. That makes level 16 reachable at the end of Chapter One. Older saves receive credit for already claimed first wins.
- Accept Rookback’s offer from level 16 or Emberfin’s from level 10, or defer it. The private preview uses Claude’s rock cocoon and lava river. A deliberate interruption defers the offer to the next level, while a background or interrupted app visit keeps the same offer open. The higher form is saved only when the scene completes. The player can receive the next offer after earning a level through a rematch. The original save key is unchanged.

## Scope and testing

The PWA is turn-based. The real-time Spell Forge durations and source damage remain unchanged in Studio. Game-facing damage, cost, effect duration and level-award figures are preview tuning. The currently authored approved adult bash is 90 source damage, equivalent to 9 in this review's duel scale. The game uses low-poly stand-ins for the adult and Emberfin until their separate private rigs are wired into the field renderer. The code-only build has a game-rendered fallback. The private review package loads the supplied cutscenes and companion review models with ?private-evolution=1. Nothing here embeds the private sources or publishes the PWA.

Run node --experimental-loader ./tests/roads-loader.mjs --test tests/companion-integration.test.mjs and python3 tools/stamp-release.py --check. Browser coverage is in tests/companion-browser.py. The physical iPhone check is still open.
