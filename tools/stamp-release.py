#!/usr/bin/env python3
"""Version a static PWA from its service worker and precached files."""

import argparse
import hashlib
import json
from pathlib import Path
import re


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--check", action="store_true", help="check that sw.js is already current")
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
worker = root / "sw.js"
source = worker.read_text(encoding="utf-8")
release_pattern = r"(?m)^const RELEASE = '[^']+';$"
assets_match = re.search(r"(?m)^const ASSETS = (\[.*\]);$", source)
if not assets_match or len(re.findall(release_pattern, source)) != 1:
    parser.error("sw.js needs one RELEASE declaration and one single-line ASSETS array")

assets = json.loads(assets_match[1].replace("'", '"'))
digest = hashlib.sha256()
digest.update(re.sub(release_pattern, "const RELEASE = '';", source).encode())
for asset in assets:
    if asset == "./":
        continue
    path = (root / asset).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        parser.error(f"Cache asset is missing or outside the project: {asset}")
    digest.update(hashlib.sha256(path.read_bytes()).digest())

release = digest.hexdigest()[:20]
stamped = re.sub(release_pattern, f"const RELEASE = '{release}';", source)
if args.check and stamped != source:
    parser.exit(1, "Release is out of date. Run python3 tools/stamp-release.py.\n")
if stamped != source:
    worker.write_text(stamped, encoding="utf-8")
print(release)
