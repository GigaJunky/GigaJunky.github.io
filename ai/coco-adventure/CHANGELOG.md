# Changelog

The engine version is `VERSION` in `engine.js`; it is shown under the command buttons and in the menu.
Bump it with every change and add a line here.

## 1.4.0 - 2026-12-12
- Calixto Island, Sea Search, Shenanigans, Trekboer and The Vortex Factor, converted from Mark Data Products' PC source code.
- New `mdp-1` format and `markdata.js`: runs each game's original program (translated 8086 code), so the parser, puzzles, text and pictures are the original ones.
- `tools/markdata/` rebuilds the games from the sources; `tools/mdplay.js` plays them from the command line; a full walkthrough for each is in `tools/`.

## 1.3.2 - 2026-12-12
- `artFile` can list fallbacks (`"r03|r02"`): a room uses its own picture if the set has one, else the shared one. Black Sanctum rooms are r01-r24, with shared fallbacks for the look-alike rooms.

## 1.3.1 - 2026-12-12
- Art-set pictures are shown whole in their own shape (the picture area follows them); `"fit": "crop"` in a set's info.json keeps the old cropped strip.
- Menu note when the page is opened from disk: new art folders need `node tools/bundle.js` there.

## 1.3.0 - 2026-12-12
- Art sets: every picture folder in an adventure's `artSets` folder (one per artist) is its own Art choice, with an optional `info.json` name and credit. Replaces the single "Modern" option; empty folders are not offered.
- Art choices only show what exists: Enhanced only for bitmap adventures, and the ART button is hidden when there is nothing to switch between.
- Folders are discovered via GitHub's contents API on github.io, a local server's folder listing, or `sets.json` / the bundle written by `node tools/bundle.js`.
- Rooms use `artFile` (a picture name) instead of `modern` (a path).

## 1.2.0 - 2026-12-12
- Enhanced pictures turn dither patterns (checkerboards, alternating rows, dots) into the colours they imitate.
- Enhanced pictures render at 8x with Scale2x smoothing and smooth display scaling.
- Layout option "Large picture": the picture fills the window width and the text area shrinks; FULL SCREEN button.
- Room animations (`animate`: scroll, cycle, xor) with an Animation on/off setting; Black Sanctum has the original smoke, clouds, fire, torches and blinking eyes.
- F2 key and ART header button cycle the picture style (Original, Enhanced, Modern).
- Version number shown on the page.

## 1.1.0 - 2026-12-12
- CoCo PMODE 4 bitmaps (`bitmaps`, `["bitmap", ...]` art op) and per-adventure picture size (`screen`).
- Classic two-word adventure options: `roomStyle: "classic"`, `wordLength`.
- Picture styles: Original, Enhanced, Modern (room `modern` artwork).
- Moves-only scoring when an adventure has no `maxScore`; more rewordable built-in messages.
- Noun matching: a typed word that is also an item id also matches other items with that noun.
- Black Sanctum (1982) converted from the original Mark Data Products source; the earlier version kept as "Black Sanctum (remake)".

## 1.0.0
- The engine before these changes.
