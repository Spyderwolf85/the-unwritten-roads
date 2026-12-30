# Spyder-Net Studio package validation

Spyder-Net can independently inspect an exported web demo before it goes to a
reviewer. The checker runs locally with Python 3. It uses the standard library
and requires no model service, credentials, or internet.

From the repository root:

```sh
python3 studio/tools/check_demo_package.py Alderwick-Lane-demo.zip prototypes/alderwick/pack-check.json
```

The JSON output gives the result, model size, triangle count, skin joint count,
available animation clips, and dimensions of embedded textures. It checks ZIP
integrity and compares the GLB embedded in standalone HTML to the GLB in the
source package byte for byte. It returns a nonzero exit status when checks
fail, which lets the same command run in a local release script.

A new project can supply its own file list, model path, clip requirements, and
budgets in a separate manifest. Keep the checker shared. Exported web packages
can use the same gate across projects.

Alderwick's battle rules run as a separate command from its source directory:

```sh
node --test tests/rules.test.mjs
```

The package report checks deliverables. Use the browser playthrough for
rendering and interactions, and use iPhone Safari for real-device performance
and touch. Keep those results separate in a release report.
