# CoCo Graphic Adventure Engine

A web page that plays text-and-picture adventures in the style of the TRS-80 Color Computer
classics. It runs in any browser, from GitHub Pages or straight from disk (open `index.html`).

The library includes six Mark Data Products adventures converted from their original source code
(Black Sanctum, Calixto Island, Sea Search, Shenanigans, Trekboer, The Vortex Factor), plus
Colossal Cave, Zork I, St. Hilarion and a few demos.

- **Source code:** everything is on GitHub at [github.com/GigaJunky/GigaJunky.github.io/tree/master/ai/coco-adventure](https://github.com/GigaJunky/GigaJunky.github.io/tree/master/ai/coco-adventure). Download it there to run it from disk or make your own changes.
- **Playing:** type commands (`GO NORTH`, `GET LAMP`, `LOOK DESK`) or use the buttons. `UNDO` takes back a move.
  **MENU** (or Esc) picks a game, saves and loads, and changes the look. **ART** (or F2) switches the pictures. Click the picture to see it full screen; click again to come back.
- **Easier reading:** MENU, Display has clearer fonts, bigger text, and **Read aloud** (F3 repeats, F4 stops; it skips what hasn't changed, and **Say directions** can be turned off).
- **This guide** is also in the page: **MENU, README**.
- **Walkthroughs:** every converted game has a complete solution in `tools/*-walkthrough.txt`.

---

## Adding your own adventure

An adventure is a single JSON file. You write the rooms, items and puzzles; the engine does the rest.

### 1. Start from an example

Copy `adventures/postcard-tour.json` (small) or `adventures/st-hilarion.json` (a full game) and
rename it, for example `adventures/my-game.json`. The smallest working game looks like this:

```json
{
  "format": "gta-1",
  "id": "my-game",
  "title": "MY GAME",
  "author": "Your Name",
  "intro": "You wake up in a cellar.",
  "start": "cellar",
  "maxScore": 10,
  "rooms": {
    "cellar": {
      "name": "Cellar",
      "desc": "A damp cellar. Stairs lead up.",
      "exits": { "up": "kitchen" },
      "art": [["room", "stone", "wood", "black", "gray"], ["stairs", "up", "wood", 0.5, "back"]]
    },
    "kitchen": {
      "name": "Kitchen",
      "desc": "An old kitchen. The way out is down.",
      "exits": { "down": "cellar" },
      "art": [["room", "tan", "wood", "white", "black"], ["table", "back", 0.5]]
    }
  },
  "items": {
    "key": { "name": "brass key", "at": "kitchen", "desc": "Small and shiny.", "points": 10 }
  }
}
```

Everything you can put in the file (locked doors, conditions, timed events, scoring, endings,
pictures) is described in **FORMAT.md**.

### 2. Give the rooms pictures

Each room can have one or more of these:

- **`art`**: drawing commands on a 256x192 canvas, like the example above (see the *Pictures* table in FORMAT.md).
- **`image`**: a picture file or web address, for example `"image": "pics/cellar.jpg"` (a path relative to the JSON file).
- **`artFile`** with an **art set** folder, so other artists can add their own pictures later (see below).

### 3. Add it to the library

Add an entry to `adventures/index.json`:

```json
{ "file": "my-game.json", "title": "My Game", "year": 2026, "description": "One line about it." }
```

Then run this in the project folder (it needs [Node.js](https://nodejs.org)):

```
node tools/bundle.js
```

That updates `adventures/bundle.js`, which the page uses when `index.html` is opened from disk.
Run it again whenever you change a game or add art.

### 4. Test it

- In the browser: open `index.html`, then **MENU** and pick your game. You can also drag the .json onto the page,
  or use **MENU, Open file**.
- From the command line, with a list of moves:

  ```
  node tools/play.js adventures/my-game.json "up" "get key"
  node tools/play.js adventures/my-game.json -f my-walkthrough.txt
  ```

  Keeping a walkthrough file and running it after each change is the quickest way to make sure
  the game can still be finished.

### Sharing a game without changing this project

Put the JSON file anywhere that serves files publicly (a GitHub repository, a Gist) and link to it:
`index.html?adv=https://.../my-game.json`. Players can also paste the address into **MENU, Load from anywhere**.

---

## Adding your own artwork

Any game with an art folder can take new pictures from as many artists as you like. Each artist
gets their own folder, and each folder becomes a choice in **MENU, Art** and in the **ART** button.

### 1. Find the picture names

Each game's art folder has a **ROOMS.md** that lists the file name for every room:

| Game | Art folder |
|---|---|
| Black Sanctum | `adventures/art/black-sanctum/` |
| Calixto Island | `adventures/art/calixto-island/` |
| Sea Search | `adventures/art/sea-search/` |
| Shenanigans | `adventures/art/shenanigans/` |
| Trekboer | `adventures/art/trekboer/` |
| The Vortex Factor | `adventures/art/vortex-factor/` |

Rooms are named `r01`, `r02` and so on. Some rooms look alike and can share a picture: ROOMS.md
says when a room falls back to another one's picture if you don't make its own.

### 2. Make a folder and add pictures

```
adventures/art/trekboer/my-name/r01.jpg
adventures/art/trekboer/my-name/r02.jpg
...
```

- Any image type works: `.jpg`, `.png`, `.webp`, `.gif`, `.avif`, and for animation `.mp4` or `.webm`.
- Any size and shape works. Pictures are shown whole, and the picture area takes their shape. 4:3
  (for example 1152x864) fills the screen well.
- You don't need every room. Rooms without a picture in your set show the enhanced original.
- To see the original picture for a room, play to it with **ART: Original** on. Black Sanctum also has
  `PROMPTS.md` with the descriptions used for its first AI-painted set.

### 3. Name and credit the set (optional)

Add `info.json` to your folder:

```json
{ "name": "Painted by Sam", "artist": "Sam" }
```

Without it, the folder name is used. Add `"fit": "crop"` to cut the pictures to the original
picture's wide shape instead of showing them whole.

### 4. Make the page see it

- **On GitHub Pages:** just upload the folder. The page finds new folders by itself.
- **Opening `index.html` from disk, or on another web server:** run `node tools/bundle.js` again.
  It lists the art folders in `sets.json` and the bundle. If you rename or add pictures later,
  run it again.

### 5. Make the pictures follow the game (optional)

The page knows which things have been picked up or put down, so the pictures can keep up. You don't change the game's data files. You only add more pictures to your folder, named after the things listed in ROOMS.md:

| Add this | It's shown |
|---|---|
| `r07-taken-robe.jpg` | instead of `r07.jpg` once the robe painted in the closet has been taken |
| `r05-taken-jug-net.jpg` | when both are gone (names in alphabetical order, joined with `-`) |
| `r07+robe.png` | as a **layer** over `r07.jpg` while the robe is in the room. Paint the room empty, and make the layer the same size, transparent except for the robe in its place |
| `r05+door-open.png` | as a layer while the door is open (`r05+door-closed.png` while it's closed). Things that open and close are listed in ROOMS.md as `door-open/-closed` |
| `item-robe.png` | when the robe is put down in a room that has no layer for it: the robe on its own, on a transparent background (any size: see-through margins are trimmed), standing along the bottom of the picture. Not needed if there's a layer: the robe is cut out of `r07+robe.png` |

Layers must be **PNG with a transparent background**, the same size as the room picture. A JPG
can't be see-through, so it would cover the whole room.

An easy way with an AI image tool: give it your room picture and ask it to remove the robe. That
gives `r07-taken-robe.jpg`. For layers and item pictures, ask for the object alone on a
transparent background.

If there's no such picture, the page still keeps up. Anything taken that is still painted in is
listed as *gone: robe* in a small note on the picture, and things put down are listed as *also
here: lamp*. To cross out the thing instead, give its box in `info.json`, as percentages of the
picture (left, top, width, height):

```json
{ "name": "Painted by Sam", "items": { "r07": { "robe": [18, 20, 15, 50] } } }
```

### 6. Animated pictures (optional)

Use a short video instead of a still: `r01.mp4` or `r01.webm` plays silently in a loop, such as
drifting clouds, smoke from the chimney or a flickering fire. Animated `r01.gif` works too. Most AI video
tools can turn a still picture into a few seconds of gentle motion. Keep files small (a few MB),
since they load with the page. **MENU, Display, Animation** turns them off.

### Adding art to your own adventure

Give your adventure an art folder and a picture name for each room:

```json
"artSets": "art/my-game/",
"rooms": {
  "cellar":  { "name": "Cellar",  "artFile": "cellar", ... },
  "kitchen": { "name": "Kitchen", "artFile": "kitchen", ... }
}
```

Artists then add `adventures/art/my-game/<their-name>/cellar.jpg`, and so on. Run
`node tools/artlist.js` to write the ROOMS.md list for them.

---

## Files

| File | What it is |
|---|---|
| `index.html`, `app.js` | The page and its buttons, menu and settings |
| `engine.js` | Runs `gta-1` adventures (the JSON format above) |
| `markdata.js` | Runs the Mark Data adventures from their original program code (`mdp-1`) |
| `render.js` | Draws pictures: vector art, CoCo bitmaps, the enhanced style, art sets, animations |
| `adventures/` | The games, `index.json` (the library list) and `bundle.js` (made by `tools/bundle.js`) |
| `adventures/art/` | Art sets, one folder per game, one subfolder per artist |
| `tools/bundle.js` | Rebuilds the bundle and the art lists: run it after any change |
| `tools/artlist.js` | Writes ROOMS.md (picture names) in each art folder |
| `tools/play.js`, `tools/mdplay.js` | Play a game from the command line, for testing |
| `tools/markdata/` | Converts the Mark Data PC source code into `mdp-1` games |
| `FORMAT.md` | The full adventure file format |
| `CHANGELOG.md` | What changed in each version |
