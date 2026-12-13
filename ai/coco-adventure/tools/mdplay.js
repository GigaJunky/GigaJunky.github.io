// Play a Mark Data ("mdp-1") adventure from the command line.
// node tools/mdplay.js adventures/calixto-island.json [commands... | -f walkthrough.txt]
// QUIET=1 prints only the last line summary. SEED=n picks the random numbers (default 1).
const fs = require('fs');
require('../markdata.js');
const [, , file, ...rest] = process.argv;
const adv = JSON.parse(fs.readFileSync(file, 'utf8'));
let cmds = rest;
if (rest[0] === '-f') cmds = fs.readFileSync(rest[1], 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const quiet = !!process.env.QUIET;
const out = (t) => { if (!quiet) console.log(t); };
const g = new GTA.MDGame(adv, { output: out, seed: process.env.SEED != null ? +process.env.SEED : 1 });
g.start();
for (const c of cmds) {
  if (!quiet) console.log('\n> ' + c);
  g.input(c);
  if (!quiet) { const s = g.status(); console.log(`   [${s.room} | moves ${s.turns}${s.max ? ' | score ' + s.score + '/' + s.max : ''}]`); }
}
const s = g.status();
console.log(`== room ${s.room} moves ${s.turns} score ${s.score}/${s.max} over=${s.over}`);
