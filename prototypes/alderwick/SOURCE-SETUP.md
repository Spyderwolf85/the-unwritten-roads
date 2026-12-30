# Alderwick Lane source checkout

For the build that was reviewed, use the private `Alderwick-Lane-demo.zip`.
Its `play.html` already contains the model and runs without a build step.

To run this source checkout, copy `assets/rookback.glb` from that ZIP into
`alderwick-demo/assets/rookback.glb`. From `alderwick-demo/`, run
`python3 serve.py`. Open the displayed address. The vendored renderer runs
locally. Source edits do not require a hosted service.

Run `node --test tests/rules.test.mjs` from `alderwick-demo/`. For an
updated single HTML file, use the included build script with esbuild available
locally. See the demo's README for the browser playthrough and mobile steps.

The Git checkout tracks source. The model and any standalone HTML that embeds
it are ignored by default. A ZIP ready for review should contain both.
