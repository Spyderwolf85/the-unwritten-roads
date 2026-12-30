# Claude handoff · Alderwick Lane and Spyder-Net

Use the GitHub branch `integration/alderwick-lane-demo` in
`Spyderwolf85/the-unwritten-roads`. The reviewed demo source is at
`prototypes/alderwick/alderwick-demo/`. Use the private `Alderwick-Lane-demo.zip` for the
Rookback model and the ready-to-run standalone `play.html`. Follow
`prototypes/alderwick/SOURCE-SETUP.md` for local source runs. Keep work staged there. The live
version is on `main` and deployment needs a separate decision.

## Review status

The ZIP integrity and seven battle-rule tests passed. A non-rendering
playthrough using the packaged Rookback GLB independently exercised targeting,
Rune Harness, the four-round win, post-battle movement, Mossguard, defeat, and
Retry. Your browser report listed 26 passing checks. Keep that report distinct
from a real-iPhone result.

## Next pass

1. Test the unzipped demo on iPhone Safari in landscape. Check the thumbstick,
   camera drag, card and target taps, safe areas, and frame rate during Ember
   Mark. Exercise a win and a Retry.
2. Use the existing Rookback rig and approved look. The demo mesh has open
   edges after coincident UV seam vertices are grouped, and your review flagged
   visible fur speckles. Isolate the affected areas, then repair the mesh or
   investigate the export. Keep the original textures, rig, and clips.
3. Rebuild the standalone `play.html` after a source or model change. Rerun
   the rule tests and browser checks. Update the result with the device and
   browser you actually tested.
4. Run the local Spyder-Net package validator. Put reusable improvements in
   `studio/tools/` and project settings in the project manifest. Prefer commands
   that work on a local computer with no AI account or paid service.

```sh
python3 studio/tools/check_demo_package.py Alderwick-Lane-demo.zip prototypes/alderwick/pack-check.json
```

The aim is to make importing, checking, bundling and testing future demos
repeatable in Spyder-Net. Record the commands that work and the conditions
that require a human playtest.
