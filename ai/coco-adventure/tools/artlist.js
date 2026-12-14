// Write ROOMS.md in each adventure's art folder: which picture file each room uses.
// Artists name their pictures after these (r01.jpg, r02.png, ...). Usage: node tools/artlist.js
const fs = require('fs'), path = require('path');
global.window = global;
require('../engine.js'); require('../markdata.js');
const dir = path.join(__dirname, '..', 'adventures');
const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
for (const a of index) {
  const adv = JSON.parse(fs.readFileSync(path.join(dir, a.file), 'utf8'));
  if (!adv.artSets) continue;
  // the things each room starts with that can be picked up (their names are used in file names)
  let things = () => [];
  if (adv.format === 'mdp-1') { const g = new GTA.MDGame(adv, { output: () => {}, seed: 1 }); things = (id) => g.startNames[+id.slice(1)] || []; }
  else things = (id) => Object.entries(adv.items).filter(([, it]) => it.at === id && !it.hidden && !it.scenery && !it.fixed).map(([k]) => k)
    // things that open and close have two looks: door-open / door-closed
    .concat(Object.entries(adv.items).filter(([, it]) => it.open !== undefined && (it.at === id || (Array.isArray(it.at) && it.at.includes(id)))).map(([k, it]) => ((it.nouns && it.nouns[0]) || k) + '-open/-closed'));
  const rows = [];
  for (const [id, r] of Object.entries(adv.rooms)) {
    const f = typeof r.artFile === 'string' ? r.artFile : r.artFile && JSON.stringify(r.artFile);
    if (!f) continue;
    const [own, ...also] = f.split('|');
    const t = [...new Set(things(id))];
    rows.push('| `' + own + '` | ' + (r.name || id) + ' | ' + (t.length ? t.map((n) => '`' + n + '`').join(', ') : '') + ' | ' + (also.length ? 'uses `' + also.join('`, `') + '` if missing' : '') + ' |');
  }
  const out = path.join(dir, adv.artSets);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'ROOMS.md'),
    '# ' + a.title + ' - picture names\n\n' +
    'Make a folder here for your art set (for example `adventures/' + adv.artSets + 'my-name/`) and name each picture\n' +
    'after its room below, with any image extension: `r01.jpg`, `r01.png`, `r01.webp`.\n' +
    'You do not need every room: rooms without a picture show the enhanced original.\n' +
    '"Things" are what the room starts with that can be picked up, by the names used in file names:\n' +
    '`r07-taken-robe.jpg` (the room once the robe is gone), `r07+robe.png` (a layer holding just the robe),\n' +
    '`item-robe.png` (the robe on its own, shown wherever it is put down), `r05+door-open.png` (a layer for\n' +
    'how something that opens looks). See README.md for the details.\n\n' +
    '| File | Room | Things | Note |\n|---|---|---|---|\n' + rows.join('\n') + '\n');
  console.log(path.join('adventures', adv.artSets, 'ROOMS.md'), rows.length, 'rooms');
}
