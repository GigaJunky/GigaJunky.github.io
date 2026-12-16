# Changelog

The engine version is `VERSION` in `engine.js`; it is shown under the command buttons and in the menu.
Bump it with every change and add a line here.

## 1.6.7 - 2026-12-15
- Click the picture to see it full screen; click again (or Esc) to come back.

## 1.6.6 - 2026-12-15
- Art sets: no more flash of the original picture while a room's art loads. The old picture stays until the new one (and its layers) are ready; after 2 seconds the original is shown while waiting. The rest of the set loads quietly in the background, so later rooms appear at once.

## 1.6.5 - 2026-12-13
- Layers can show how things look: `r05+door-open.png` / `r05+door-closed.png` follow a door's state (gta-1 adventures).

## 1.6.4 - 2026-12-13
- An item without its own `item-*.png` uses its layer from another room (`r07+robe.png`), trimmed, so one robe picture is enough.

## 1.6.3 - 2026-12-13
- Item pictures (`item-*.png`) are trimmed to the object, so a full-size picture with a lot of see-through space works; `tools/bundle.js` measures them for opening from disk.

## 1.6.2 - 2026-12-13
- Link to the full source code on GitHub in the menu (Make your own) and the README.

## 1.6.1 - 2026-12-13
- Read aloud skips what hasn't changed: in the same room, the room, exits and "I see" lines already read are not read again (LOOK with nothing new is silent); answers are always read. AGAIN (F3) still reads the whole last reply.
- Read aloud option **Say directions**: untick to skip the "Obvious directions" line.

## 1.6.0 - 2026-12-13
- Art-set pictures follow the game: `-taken-` versions of a room, transparent layers (`r07+robe.png`) and item pictures (`item-robe.png`), crossed-out boxes from info.json, or a small "gone / also here" note. ROOMS.md lists each room's things.
- Animated art: `.mp4` / `.webm` pictures play in a loop (animated `.gif` too).
- Enhanced pictures: dither now gets filled right up to the edges of objects (e.g. beside the robe in Black Sanctum's closet), and smaller dithered patches are caught.

## 1.5.0 - 2026-12-13
- **Font** choice in MENU > Display: Retro (VT323), Clear typewriter, Plain, Book, or Wide, easy to read. **Text size**: Small to Extra large; menus scale with it.
- **Read aloud**: the browser's own voices read each reply. Pick the voice and speed; AGAIN (F3) repeats the last reply, STOP (F4) stops. A new command interrupts the reading.

## 1.4.1 - 2026-12-13
- The top bar (room, score, ART, MENU) stays in view when the page scrolls.
- The menu opens with the Game and Display options at the top, and they stay there while the adventure library scrolls underneath (on short screens everything scrolls).
- CoCo theme: the menu's drop-down lists were dark on dark; now readable.
- README.md: how to add your own adventures and art sets. It opens in the page from **MENU, README** (also `index.html?readme`), and `tools/bundle.js` copies it into the bundle for opening from disk.
- `tools/artlist.js` writes ROOMS.md in each art folder: the picture file name for every room.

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
