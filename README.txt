The Unwritten Roads | Spyder-Net Studios | PWA 6.2

GitHub Pages deployment
1. Use a public GitHub repository and push these files to main.
2. In Settings > Pages choose Deploy from a branch, main, /(root), and Save.
3. Open the HTTPS project URL. For iPhone installation, open it in Safari and
   use Share > Add to Home Screen. Rotate to landscape to play.

Publishing an update
1. Keep the same HTTPS site address, manifest ID, and game save keys.
2. List new offline assets in ASSETS in sw.js.
3. Run python3 tools/stamp-release.py, then commit the game files and sw.js
   together. Run python3 tools/stamp-release.py --check to verify the stamp.
4. Push to main. After Pages publishes, an existing install checks on launch,
   on return to the app, and every minute while visible. Tap the update button
   to restart into the new version. Fresh visits use the published release.

Offline play starts after the first successful online load and cache install.
Updates reuse this site's local saves. Saves from a different host, browser
profile, or local preview are stored separately.

Reuse for another Spyder-Net project
Copy .nojekyll, sw.js, live-update.js, and tools/stamp-release.py. List that
project's public assets in ASSETS, set its HTML entry in sw.js if needed, add
the live-update button and script tag to its HTML, and use a relative manifest
scope and start URL. Give each game distinct localStorage keys because project
sites on the same GitHub account share an origin. Stamp and publish as above.
