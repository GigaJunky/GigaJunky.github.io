# Black Sanctum: new artwork

Each art set is a **folder in this folder**, for example `modern/` or `chad-edward/`. Put the
pictures in it with the file names below (JPG, PNG or WebP). Every folder with pictures becomes its
own choice in **Menu → Art** and in the **F2 / ART** cycle; empty folders don't appear. Rooms a set
has no picture for show the enhanced original art, so you can add pictures a few at a time.

To give the set a proper name and credit, add `info.json` to its folder:

```json
{ "name": "Chad Edward AI art", "artist": "Chad Edward" }
```

On GitHub Pages and on local web servers the folders are found automatically. If you open
index.html straight from disk, run `node tools/bundle.js` after adding art.

**Names:** every room can have its own picture, `r01` to `r24` (room numbers as in the original
game). Look-alike rooms can share one: room 3 uses `r02` and the plain corridors (rooms 14, 16, 19,
21) use `corridor` when the set has no picture of their own. The table lists the shared names.

**Shape:** any shape works. The picture area takes the shape of the art, so 4:3, 16:9 or wide
3:1 pictures are all shown whole. Keep one shape for the whole set so the screen doesn't jump
between rooms. Add `"fit": "crop"` to info.json if you'd rather crop them to the original's wide
strip.

**Style line:** start every prompt with this, so the set looks like one game:

> Atmospheric 1980s fantasy book illustration, painterly, rich shadows, muted blues and warm
> amber light, a hidden 18th-century monastery in the snowbound Rocky Mountains, ultra-wide
> 3:1 panorama, no text, no lettering, no watermark.

Each description below matches what the original picture shows, so the clues stay where the
player expects them.

| File | Room | Prompt (after the style line) |
|---|---|---|
| r01.jpg | Rugged mountain country | Snowy mountain meadow at dusk, falling snow, scattered snow-laden pine trees, a small log cabin far off on the right with smoke rising from its stone chimney, low dark clouds. |
| r02.jpg | Mountain country (lost) | Same snowy meadow at dusk with only snow-laden pine trees in every direction, falling snow, no buildings, a feeling of being lost. |
| r04.jpg | Outside the cabin | Close view of a rustic log cabin wall in a snowstorm, a heavy plank wooden door in the centre, a snow shovel leaning against the wall at the right, snow drifted against the logs. |
| r05.jpg | Living room | Cosy cabin living room, a whitewashed stone fireplace with a wooden mantle and a crackling fire in the centre, a plank door on the right wall, a narrow staircase rising at the left, a clay jug of wine and a butterfly net on the plank floor. |
| r06.jpg | Bedroom | Dim cabin bedroom lit by one candle, a fully clothed young woman with long dark hair lying motionless on top of a bed with white sheets as if in a trance, a dark closet doorway in the back wall, stairs going down at the left. |
| r07.jpg | Closet | Large wooden clothes closet, a long hanging rail, a black hooded monk's robe on a hanger at the left, a tall antique full-length mirror with a carved frame on the back wall that seems to glow faintly. |
| r08.jpg | Corridor (mirror) | Long narrow stone monastery corridor in one-point perspective, iron wall torches burning, an arched opening at the far end, a full-length mirror set into the left wall. |
| r09.jpg | Corridor (locked door) | Stone monastery corridor in perspective lit by wall torches, a heavy iron-bound wooden door at the right reached by two stone steps, a small bronze plaque beside it, an arched opening on the left. |
| corridor.jpg | Corridors | Long narrow stone monastery corridor in one-point perspective, wall torches, dark arched doorways on both sides, worn flagstone floor, silent and empty. |
| r10.jpg | Impressive room | Cathedral-ceilinged hall, a great manual pipe organ with tall silver pipes in the centre, two life-size white stone statues of robed monks flanking it, an iron chandelier with candles. |
| r11.jpg | Very strange room | Black-walled ritual chamber, a lectern carved with an inverted pentacle at the left, a large circle drawn on the floor in salt, a large black raven on the floor at the right, a secret passage behind the lectern. |
| r12.jpg | Arched passage | Low vaulted stone passage under the monastery, lit only by a lantern, broad stone steps rising to a nailed-up doorway, an old iron air vent in the wall. |
| r13.jpg | Crypt | Underground crypt with rough stone walls, a heavy stone coffin on a plinth in the centre, deep shadows, a dark archway behind, lit by a single lantern. |
| r15.jpg | Small room | Small bare stone room off the corridor, a wall torch, a straw pallet in the corner, an archway at the right. |
| r17.jpg | End of corridor (stairs) | The end of a long stone corridor in perspective, wall torches, an arch on the right with a narrow stone staircase climbing up into darkness. |
| r18.jpg | Loft | Dusty attic loft under rafters, a grumpy elderly caretaker in work clothes and a cap standing with his arms crossed, a ring of keys, garden shears and a hand saw on the floorboards, the top of a staircase at the left. |
| r20.jpg | Old study | Old monastery study, a tall wall of bookcases crammed with leather-bound books and rolled parchments, a dark doorway at the left, candlelight. |
| r22.jpg | End of corridor | The dead end of a long stone corridor in perspective, wall torches, an arched opening on the right. |
| r23.jpg | Small alcove | Small stone alcove, a doorway in the back wall boarded up with wooden planks nailed across it, an old brass lantern on the floor. |
| r24.jpg | Strange place | View from inside a ritual circle on a black stone floor, hooded figures in black robes standing around with raised arms chanting, eerie green-white glow, the viewer frozen and paralysed. |
