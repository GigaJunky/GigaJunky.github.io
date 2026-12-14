# Adventure JSON format (`gta-1`)

An adventure is one JSON file. The engine knows nothing about any particular game: rooms, items, puzzles, scoring, pictures and endings all live in the data. Look at `adventures/*.json` for complete working examples.

```json
{
  "format": "gta-1",
  "id": "my-game",                 // used for save slots (defaults to a slug of the title)
  "title": "MY GAME",
  "author": "You",
  "intro": "Text shown at the start.",
  "help": "Text for the HELP command.",
  "start": "hall",                 // starting room id (required)
  "maxScore": 50,
  "maxCarry": 8,                   // optional inventory limit
  "theme": "coco",                 // phosphor | coco | amber | infocom | paper
  "roomStyle": "classic",          // optional: "Obvious directions: ..." and "I see: ..." lines, no room name
  "wordLength": 4,                 // optional: only the first 4 letters of longer words count (EXAM, LANT...)
  "screen": [256, 90],             // optional picture size (default 256x192); pixels stay square
  "showExits": true,               // print "Exits: ..." after room descriptions (default true)
  "ranks": [[0, "Novice"], [50, "Master"]],
  "messages": { "dark": "...", "noExit": "...", "won": "...", "died": "..." },
  "verbs": { "take": ["nab"], "dance": ["boogie", "cut a rug"] },
  "directions": { "downstream": "downstream" },
  "flags": ["door_painted"],       // flags that start true
  "vars": { "gold": 0 },
  "colors": { "slime": "#4f8" },   // extra named colours for art
  "artLib": { "tree2": [ ...art commands... ] },
  "imageBase": "https://example.com/pics/",   // base for relative image URLs
  "overlayItems": false,           // draw item art on top of image-URL rooms too
  "darkArt": [ ...art shown in dark rooms... ],
  "rooms":   { "<id>": { ... } },
  "items":   { "<id>": { ... } },
  "actions": [ ... ],
  "events":  [ ... ]
}
```

## Rooms

```json
"hall": {
  "name": "Great Hall",
  "desc": "Text, or a list of parts (see Conditional text).",
  "dark": false,                   // needs a lit item to see
  "image": "https://.../hall.jpg", // picture from any URL (falls back to "art" if it fails)
  "art": [ ...vector art commands... ],
  "exits": {
    "north": "kitchen",
    "east":  { "to": "vault", "door": "vault_door" },             // blocked while the door item is closed
    "up":    { "to": "tower", "if": "has:rope", "msg": "Too high to climb." },
    "down":  { "to": "pit", "say": "You slide down...", "do": [ ...effects... ] },
    "west":  { "msg": "A wall of fire blocks the way." },         // no "to": always blocked
    "south": { "to": "x", "if": "flag:a", "else": [ ...effects run when blocked... ] }
  },
  "noExit": "Custom 'can't go that way' text for this room.",
  "onEnter": [ { "if": "first", "do": [ { "score": 5 } ] } ],
  "on": { "dig": "You dig a hole. It fills with water." }        // room-only verbs
}
```

Directions: `north south east west northeast northwest southeast southwest up down in out` (and abbreviations), plus anything you add in `"directions"`.

## Items

```json
"lamp": {
  "name": "brass lantern",          // last word becomes a noun, earlier words adjectives
  "nouns": ["lamp", "light"], "adj": ["brass"],
  "article": "a",                   // "a" / "an" / "some" / "the" / "" (default a/an)
  "at": "hall",                     // room id, "player", another item id (inside it), null (nowhere)
                                    // or a list of rooms for scenery seen in several places
  "desc": "Shown by EXAMINE.",
  "here": "A lantern sits on the mantelpiece.",   // room line while it is in its starting place
  "text": "Shown by READ.",
  "scenery": true,                  // not listed, can't be taken (describe it in the room text)
  "fixed": true, "fixedMsg": "It's bolted down.",  // listed but can't be taken
  "points": 5,                      // score the first time it is taken
  "deposit": { "in": "trophy_case", "points": 10 },   // score when PUT into that container
  "container": true, "surface": true, "transparent": true,
  "open": false, "locked": true, "key": "brass_key",  // OPEN/CLOSE/UNLOCK/LOCK work automatically
  "openMsg": "...", "unlockMsg": "...",
  "lightable": true, "lit": false, "lightWith": "matches",  // LIGHT / EXTINGUISH
  "wearable": true, "edible": true, "drinkable": true,
  "hidden": true,                   // invisible until an effect shows it
  "goes": "in",                     // GO <item> / ENTER <item> moves this direction
  "art": [ ...drawn on the room picture while the item is lying there... ],
  "artAt": [128, 170], "artScale": 1,
  "on": { "push,pull": "It won't budge.", "rub": { "if": "has:cloth", "do": [...], "else": "..." } }
}
```

## Actions

Actions are checked before the built-in verbs, in order. The first match runs.

```json
{ "verb": "pour,throw", "noun": "water", "noun2": "fire", "prep": "on",
  "room": "kitchen", "if": ["has:water", "!flag:fire_out"],
  "do":   [ "The fire hisses out.", { "set": "fire_out", "score": 10 } ],
  "else": "Nothing happens.",       // run when the conditions fail (otherwise the search continues)
  "once": true,                     // only ever fires once
  "continue": true,                 // also run the built-in verb afterwards
  "turn": false }                   // doesn't count as a move
```

- `verb`: one or more verbs, comma-separated. Unknown verbs become new words automatically.
- `noun`/`noun2`: an item id (matches that item), any other word (matches the typed word), `"*"` (any noun), `"-"` (no noun), or a list of these. Omit to match anything.

## Conditions

A condition is a string, a list (all must hold), or `{ "any": [...] }` / `{ "not": ... }`. Prefix `!` to negate.

| condition | true when |
|---|---|
| `has:item` | carried (even inside a carried container) |
| `present:item` | visible (carried or in the room) |
| `here:item` | visible in the room, not carried |
| `near:item` | in the room or carried, even in the dark |
| `in:room` / `in:a\|b` | the player is in that room |
| `flag:name` | flag is set |
| `var:gold>=3` | compare a variable (`turns`, `score`, `carried` are built in) |
| `lit:item` `open:item` `locked:item` `hidden:item` `worn:item` | item state |
| `at:item:place` | item is exactly at that room / item / `player` / `nowhere` |
| `visited:room`, `first` | room was visited / first visit to this room |
| `dark` | the current room is dark |
| `chance:30` | random 30% |

## Effects

A string prints text. An object does one or more things:

| effect | does |
|---|---|
| `{"say": "text"}` | print |
| `{"set": "f"}` `{"unset": "f"}` `{"toggle": "f"}` | flags (names or lists) |
| `{"var": "gold", "add": 1}` / `{"var": "gold", "value": 0}` | variables |
| `{"move": "item", "to": "room"}` | `to`: room, `here`, `player`, item id, or `nowhere` |
| `{"give": "item"}` `{"destroy": "item"}` | to inventory / remove from play |
| `{"show": "item"}` `{"hide": "item"}` | reveal / conceal |
| `{"prop": "item", "key": "open", "value": true}` | change any item property (desc, name, art...) |
| `{"roomProp": "room", "key": "desc", "value": "..."}` | change any room property |
| `{"exit": "room", "dir": "down", "to": "cellar"}` | add, change or (`"to": null`) remove an exit |
| `{"goto": "room"}` | move the player |
| `{"score": 10}` | add points |
| `{"look": true}` | redescribe the room |
| `{"if": cond, "then": [...], "else": [...]}` | branch |
| `{"random": [[...], [...]]}` | run one option at random |
| `{"win": "text"}` / `{"die": "text"}` | end the game |

## Events

Run after every move:

```json
{ "if": ["in:cellar", "!lit:lamp"], "do": ["Something growls."], "once": true, "room": "cellar" }
```

## Conditional text

Item `"unlisted": true` keeps an item out of the classic "I see:" list. The built-in replies can
be reworded in `"messages"`: `dark noExit dontKnowVerb dontKnowWord notHere cantDo nothingHappens
taken dropped fixed alreadyHave notCarrying tooMuch emptyHanded carrying died won over`, plus
`directions` and `iSee` for the classic room style. Without a `maxScore`, the game reports moves only.

Anywhere text is allowed (`desc`, `here`, `text`, `say`), you can use a list:

```json
"desc": ["A small room.", { "if": "open:door", "text": "The door is open.", "else": "The door is shut." }]
```

`{score}`, `{max}`, `{turns}` and `{var.name}` are substituted.

## Pictures

A room shows `image` (any URL: `https://`, `data:`, or a path relative to the JSON file or `imageBase`) if it loads; otherwise its vector `art`. Art is drawn on a 256x192 canvas, the Color Computer's PMODE 4 resolution, with coordinates in that space. Colours are names (`black green yellow blue red buff cyan magenta orange white gray brown tan darkgreen navy purple gold silver stone wood sky grass water` and more) or `#hex`.

Each command is an array `[op, ...args]`:

| op | args |
|---|---|
| `bg` | colour |
| `gradient` | y0, y1, colourTop, colourBottom |
| `rect` | x, y, w, h, fill, stroke |
| `poly` | [x,y,x,y...], fill, stroke |
| `line` | [x,y,x,y...], colour, width |
| `circle` / `ellipse` | x, y, r (or rx, ry), fill, stroke |
| `arc` | x, y, r, startDeg, endDeg, colour, width |
| `text` | x, y, "text", colour, size |
| `dither` | x, y, w, h, colour1, colour2, `checker`/`lines`/`brick`/`sparse` |
| `dpoly` | points, colour1, colour2, kind (dithered polygon) |
| `glow` | x, y, r, colour, alpha |
| `stars` | count, colour, seed, maxY |
| `ground` / `hills` / `mountains` | y, colour, seed |
| `water` | y, colour, waveColour |
| `path` | colour, topY, bottomWidth, topWidth |
| `tree` / `pine` | x, y, height, colours |
| `forest` | y, colour, seed, count |
| `house` | x, y, w, h, wall, roof |
| `room` | wall, floor, ceiling, lineColour (one-point-perspective interior) |
| `wall` | side (`back`/`left`/`right`/`floor`/`ceiling`), u1, u2, v1, v2, fill, stroke |
| `texture` | side, colour1, colour2, kind |
| `door` / `arch` / `window` / `stainedglass` | side, position (0-1), ... |
| `stairs` | `up`/`down`, colour, position, side |
| `table` `bookcase` `candle` `torch` `altar` `cross` `pentagram` `coffin` `skull` `bones` `well` `statue` `bell` `gate` `grate` `rocks` | see `render.js` |
| `cave` / `tunnel` | rock, dark, floor / colour, depth |
| `use` | artLib name, dx, dy, scale |
| `group` | dx, dy, scale, [commands] |
| `if` | condition, [commands], [else commands]: pictures can follow game state |

Item `art` is drawn around (0,0) = the point where the item rests, and placed in a free floor slot unless `artAt` is given.

## CoCo bitmaps

Adventures converted from Color Computer games can use the original picture data. `"bitmaps"`
holds the data as hex strings in the Mark Data Products run-length format: `n` (1-254) = the next
`n` bytes as they are; `0, n, b` = byte `b` repeated `n` times; `0, 0, len, lines, b1, b2` = lines of
`len` bytes alternating `b1`/`b2`; `FF` = end. Each byte is four 2-bit pixels (black, blue, orange,
white by default; set `"bitmapPalette"` to change them), and each pixel is drawn two pixels wide.

```json
"bitmaps": {
  "SCRWDS": { "screen": true, "data": "0155..." },   // a whole screen, filled from the top
  "OVCBN1": "1d5508000555..."                        // an overlay: row, column, bytes per line, then data
},
"rooms": { "woods": { "art": [ ["bitmap", "SCRWDS", "OVCBN1"], ["if", "here:shovel", [["bitmap", "OVSVL2"]]] ] } }
```

`["bitmap", name, ...]` draws one or more of them in order; overlays overwrite whole bytes, as on
the CoCo. **Art → Enhanced** turns dither patterns (checkerboards, alternating rows, dots) into
the solid colours they imitate and draws the bitmaps at 8x with Scale2x smoothing.

### Art sets (new artwork from other artists)

```json
"artSets": "art/my-game/",                 // folder, relative to the adventure file
"rooms": { "hall": { "artFile": "hall" } }  // each room's picture name (text, or conditional text)
```

Every subfolder of `artSets` that holds pictures is one art set and appears as its own choice in
**Menu → Art** (and in the F2 / ART button cycle). `artFile` may list fallbacks, `"r03|r02"`: the first name the set has a picture for is used.
Pictures are named after the rooms' `artFile`
with any image extension (`hall.jpg`, `hall.png`, `hall.webp`). An optional `info.json` gives the
set a name and credit: `{ "name": "Painted by Sam", "artist": "Sam" }`; otherwise the folder name
is used. Pictures are shown whole, and the picture area takes their shape; add `"fit": "crop"` to
info.json to crop them to the adventure's own picture shape instead. Rooms a set has no picture for show the enhanced original. Empty folders are not shown.

Pictures that follow the game (no change to the adventure needed: the engine reports what was taken
from, or put down in, each room): `r07-taken-robe.jpg` replaces `r07.jpg` once the robe is gone
(`-taken-a-b` for several, alphabetical); `r07+robe.png` is a transparent layer drawn while the robe
is there (`r05+door-open.png` / `-closed` follow an item's `open` state, by its first noun or id); `item-robe.png` is drawn along the bottom of rooms it is put down in that have no layer for it.
Otherwise a small note says what is gone or also here, or info.json `"items": {"r07": {"robe": [x, y, w, h]}}`
(percent of the picture) crosses it out. Item names are the gta-1 item ids, or for Mark Data games
`objNames`; `node tools/artlist.js` lists each room's in ROOMS.md. `.mp4` / `.webm` (and animated
`.gif`) pictures play in a loop.

The page finds the folders itself on GitHub Pages (GitHub's contents API) and on local web servers
that list folders. For other servers and for opening index.html from disk, run
`node tools/bundle.js` after adding art: it writes `sets.json` in the art folder and the bundle.
`node tools/artlist.js` writes `ROOMS.md` there, listing each room's picture name for artists.

### Animations

A room can animate its bitmap picture with `"animate"`, a list of effects that each run every
`every` ticks (`"animationHz"` ticks a second, default 20). The player can turn them off in the menu.

```json
"animate": [
  { "every": 10, "scroll": [27, 28, 4, 5] },               // rotate a block right one pixel: byte column, row, bytes, lines
  { "every": 4,  "cycle": [["OVFIR3"], ["OVFIR4"]] },      // draw the next set of overlays in turn
  { "every": 4,  "xor": [11, 27, 68], "if": "here:figures" } // flip pixels: byte column, row, bit mask
]
```

## Mark Data adventures (`mdp-1`)

Calixto Island, Sea Search, Shenanigans, Trekboer and The Vortex Factor do not use the rules above.
Their files hold the original game itself, assembled from Mark Data Products' PC source code, and
`markdata.js` runs it the way the PC did: the parser, the puzzles, the messages and the pictures are
all the original program's. The page only supplies the screen, the keyboard and the save slots.

```json
{
  "format": "mdp-1",
  "id": "trekboer-1984", "title": "TREKBOER", "intro": "...",
  "screen": [256, 90],
  "rooms": { "r1": { "name": "Control room", "artFile": "r01" } },   // names for the status bar, art-set file names
  "artSets": "art/trekboer/",                                        // folders of new pictures, as above
  "bitmaps": { "SCR001": { "screen": true, "data": "..." }, "OVL001": "..." },
  "vm": { "mem": "<the game's data, hex>", "sym": { "ROOM": 1234 }, "labels": { "NEWGAM": 0 }, "prog": [ ... ] }
}
```

`vm.prog` is the game's 8086 code translated one instruction at a time (`["MOV", "AL", ["m", 1234]]`);
screen, keyboard and disk routines become `["NATIVE", "SHOSCR"]` calls that `markdata.js` handles.

- Rebuild them from the sources: `sh tools/markdata/buildall.sh <folder with pc_calixto, pc_seasrch, pc_shenan, pc_trekboer, pc_vortex>` (python3).
- Play from the command line: `node tools/mdplay.js adventures/trekboer.json -f tools/trekboer-walkthrough.txt`.
  `SEED=n` picks the random numbers (the original took them from the PC clock, so some dangers are luck).
- New art works as for Black Sanctum: a folder per artist in `adventures/art/<game>/`, files named `r01.jpg`, `r02.jpg`, ...

## Loading

- Put the file anywhere that serves it with CORS (GitHub raw, a Gist, most static hosts) and paste the URL into **Menu → Load from anywhere**, or link straight to `index.html?adv=https://.../game.json`.
- Or use **Open file** or drag and drop the .json onto the page.
- To add it to the built-in library, put it in `adventures/`, list it in `adventures/index.json`, and run `node tools/bundle.js`.
- Test from the command line: `node tools/play.js adventures/game.json "n" "take lamp"` or `-f walkthrough.txt`.
