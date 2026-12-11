# SQUELCH: handoff log

## The pitch
**SQUELCH: there's something living in the static.** You hold an old portable radio with a little CRT on top. Spin the
chunky detented dial (every click buzzes your thumb) through roaring static while an SDR-style waterfall scrolls below.
Somewhere in the noise, tiny pixel critters are broadcasting: each one hums its own 8-note tune, and as you drift onto its
frequency the hiss drops away, the tune comes into tune, and the critter fades out of the snow on the CRT. Hold it steady
and LOCK it to catch it: a QSL card prints with its callsign, frequency and a dumb little bio ("Afraid of Pi-hole"). Every
band plays differently: Airband critters drift like Doppler, Marine ones bob in and out on the waves, Ham critters spook if
you spin too fast, satellites pass overhead and are gone, and the `???` numbers band hops. Read the waterfall like a SOC
analyst: some traces are **spoofs** (too clean, never wobble) that pull a mask off and laugh at you, and **gremlins** jump
around and blow up when caught. Everything you catch moves into your **Station**, a little TV where your critters bounce and
play their tunes together as one band you build yourself. A daily WANTED critter, night-time rare skip, 54 species to log,
infinite unique critters (every one is generated from its signal).

## Log
- 2026-12-11: folder, git, role file. Built v1 (tuner, waterfall, 6 bands, spoofs, gremlins, station, log, QSL cards,
  daily WANTED, night skip, PWA offline).
- 2026-12-11: deployed. Repo CapSail/squelch-r7q2 (public, Pages from main root), live https://capsail.github.io/squelch-r7q2/
  (noindex, no analytics/counter). Deploy = commit + push; bump `V` in `sw.js` each time. `CLAUDE.md` is local only (git-ignored).
  Tested at 390x844 in the browser pane: power on, dial + waterfall drag, lock and catch, QSL card, spoof, gremlin explosion,
  station ON AIR, log/dex. The pane can't register service workers on any site (Motes too), so offline is not verified there.
  Test hooks in the console: `__sq.state`, `__sq.tuneTo(x)`, `__sq.plant('s'|'g'|'c')`, `__sq.give(n)`.
  Ideas for later: decode the numbers band for a secret critter, critters that breed on the station, share a QSL card as an image.

## 2026-12-11 · Install prompt (PM ask)
- Manifest: separate `any` and `maskable` icons (new `icon-maskable-192/512.png`, critter at 42% so it sits in the safe circle; made by `scripts/icons.mjs`), added `id`.
- New `js/install.js`: "Get the app" card under the header, shown ~6s after POWER (never over the POWER button). Android/Chrome: INSTALL button via `beforeinstallprompt`. iPhone/iPad: Share → Add to Home Screen steps. Hidden when standalone/installed; × hides it for 14 days (`squelch.installHide`).
- SW `V` → `squelch-2`, new files in `FILES`.
- Tested at 390x844 with a faked install event (the pane never fires the real one): card shows, INSTALL calls prompt(), × saves 14-day hide. Test hook `window.__sqInstall.show('ios'|'android')`.
