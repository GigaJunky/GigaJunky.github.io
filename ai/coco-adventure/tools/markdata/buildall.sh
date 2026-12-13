#!/bin/sh
# Rebuild the five Mark Data adventures (mdp-1 format, run by markdata.js) from the PC source code.
# usage: sh tools/markdata/buildall.sh <folder holding the unzipped PC sources>
#   the folder needs one sub-folder per game: pc_calixto pc_seasrch pc_shenan pc_trekboer pc_vortex
#   (each holding that game's ADV*.ASM, SCREENS.ASM and ADVOVL1.ASM files)
# needs python3; writes adventures/<game>.json next to this tools folder
set -e
S=${1:?give the folder holding pc_calixto, pc_seasrch, ...}
T=$(cd "$(dirname "$0")" && pwd)
A=$T/../../adventures
# the converter reads line-normalised copies (*.ASM.txt): no CR, no DOS end-of-file mark
python3 - "$S" <<'PY'
import sys, glob
for f in glob.glob(sys.argv[1] + '/pc_*/*.ASM'):
    b = open(f, 'rb').read().replace(b'\r', b'').replace(b'\x1a', b'')
    open(f + '.txt', 'wb').write(b if b.endswith(b'\n') else b + b'\n')
PY
python3 $T/mdbuild.py $S/pc_calixto  $A/calixto-island.json --id calixto-island-1983 --title "CALIXTO ISLAND" --art calixto-island \
  --intro "A priceless treasure has vanished. Find it on Calixto Island and bring it back to Professor Lagarto's study."
python3 $T/mdbuild.py $S/pc_seasrch  $A/sea-search.json --id sea-search-1983 --title "SEA SEARCH" --art sea-search \
  --intro "Treasure waits on the sea bed and on the island beyond. Stack it in the little cave by the beach, and say SCORE to see how you are doing."
python3 $T/mdbuild.py $S/pc_shenan   $A/shenanigans.json --id shenanigans-1983 --title "SHENANIGANS" --art shenanigans \
  --intro "Legend tells of a pot of gold at the end of the rainbow. Go and find it."
python3 $T/mdbuild.py $S/pc_trekboer $A/trekboer.json --id trekboer-1984 --title "TREKBOER" --art trekboer \
  --intro "A plague grips Earth. Find the Xendos plant and bring it home, alive, to Boer Control."
python3 $T/mdbuild.py $S/pc_vortex   $A/vortex-factor.json --id vortex-factor-1985 --title "THE VORTEX FACTOR" --art vortex-factor \
  --intro "Treasures are scattered through time. Gather them and stack them in the curator's workroom at the museum."
echo "now run: node tools/bundle.js   (for opening index.html from disk)"
