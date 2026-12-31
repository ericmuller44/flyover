# Flyover

Point an iPhone at the night sky and see which satellite that is. One static page, no server, no account.

- `src/app.html` is the app. `node tools/build.js` inlines the library and tables into `index.html`, which is what gets served.
- `tests/phone.js` runs it in a phone-sized Chromium with simulated iPhone sensors. `tests/check_positions.py` compares its positions with Skyfield.

Orbits come from CelesTrak (Dr. T.S. Kelso). Brightness values are estimates.

## Put it on your iPhone

1. Open https://ericmuller44.github.io/flyover/ in Safari.
2. Tap Share, then **Add to Home Screen**, then **Add**. (If you don't see it, scroll down the Share menu.)
3. Open Flyover from its new icon while you still have signal, and tap **Look up**.
4. Allow **Motion**, **Location** and **Camera** when it asks. If you said no by mistake, close the app fully, reopen it and tap **Look up** again; Location and Camera can also be changed in Settings.

After that first time it opens without signal, using the orbit data it last downloaded. Updates arrive by themselves the next time you open it with a connection.

## Home-screen files

`manifest.webmanifest`, `sw.js` and the icons sit next to `index.html`. `node tools/genicon.js` redraws the icons. `node tests/offline.js` checks that the app opens offline and picks up new versions.

Tests: `node tests/<name>.js` for phone, fallbacks, offline, sensors and predictions, and `node tests/data.mjs`.
