# Rookback cub look development

This Blender pass uses the rigged V4 cub for The Unwritten Roads. It keeps the existing body mesh, UV layout, packed coat and normal maps, Run action, and 12 skinned rear armor plates. The scene adds a color and roughness pass, layered slate shaders, weathered plate edges, surface fibers, and studio lighting.

## Recreate the portrait

Use Blender 4.3 or newer. Open an authorized copy of the V4 source or run the render script against it:

```sh
blender -b Rookback-Cub-V4.blend --python-exit-code 1 --python render_rookback.py -- output
```

The command saves an editable Blender scene and a PNG in the output directory. The two existing maps are packed into the Blender scene. The script uses Blender's built-in Python API and Cycles.

## Reuse in Spyder-Net Studios

The script exposes an area-light setup, node helpers for layered surface detail, and a UV-driven fiber sampler. The `build` function holds the cub-specific object and material binding, palette, pose, and camera placement.

The fibers are generated on the evaluated pose at frame 0. Hide the fiber object in the studio collection to review the original Run action. For an animated groom, attach the fibers to the deforming mesh and check for slip at the shoulders and armor edges. The studio layer and procedural shading are intended for Blender rendering. A browser runtime build would need a separate material bake and device testing.

The existing V4 Run GLB remains the runtime reference. This handoff does not change the game package, Pages deployment, or Claude's PWA integration.
