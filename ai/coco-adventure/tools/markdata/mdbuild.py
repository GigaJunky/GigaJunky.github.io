"""Build an "mdp-1" adventure JSON for markdata.js from a Mark Data Products PC source folder.

usage: python3 mdbuild.py <source dir> <out.json> --id calixto-island-1984 --title "CALIXTO ISLAND" [--meta meta.json]
meta.json (optional): {"names": {"1": "Study"}, "animate": {"1": [...]}, "artFile": {...}, "intro": "...", "help": "..."}
"""
import json, re, sys, argparse
import mdasm, mdp

def room_name(desc):
    d = re.split(r'(?<=[.!])\s', desc.split('\n')[0].strip())[0].strip().rstrip('.!')
    d = re.sub(r"^(I'm|I am|You are|You're|You're)\s+(in|on|at|inside|outside|under|near|by|standing|floating|lying|walking|beside|before)\s+", '', d, flags=re.I)
    d = re.sub(r"^(I'm|I am|You are|You're)\s+", '', d, flags=re.I)
    d = re.sub(r"^(a|an|the|some)\s+", '', d, flags=re.I)
    d = d.split(',')[0].split(' with ')[0].split(' where ')[0].split(' that ')[0].split(' which ')[0]
    words = d.split()[:6]
    while len(words) > 2 and words[-1].lower() in ('of', 'the', 'a', 'an', 'at', 'in', 'to', 'on', 'and', 'with', 'from', 'by'):
        words.pop()
    d = ' '.join(words)
    return d[:1].upper() + d[1:] if d else ''

def screen_rows(data):
    """Unpack a run-length screen (CoCo PMODE 4 layout, 32 bytes a row) to find which rows are drawn."""
    out, p = bytearray([0xFF] * 6144), 0
    def put(b):
        nonlocal p
        if p < 6144: out[p] = b
        p += 1
    i = 0
    while i < len(data) and data[i] != 0xFF:
        a = data[i]; i += 1
        if a:                                   # a literal bytes
            for b in data[i:i + a]: put(b)
            i += a
        elif data[i]:                           # 0, n, b: b repeated n times
            for _ in range(data[i]): put(data[i + 1])
            i += 2
        else:                                   # 0, 0, len, lines, b1, b2: alternating lines
            ln, lines, b1, b2 = data[i + 1:i + 5]; i += 5
            for _ in range(lines):
                for _ in range(ln): put(b1)
                b1, b2 = b2, b1
    return out

def build(src, out, gid, title, meta):
    A = mdasm.Asm(src)
    G = mdp.Game(src)
    names = meta.get('names', {})
    rooms = {}
    for n in range(1, G.consts['NORMS'] + 1):
        r = {'name': names.get(str(n)) or room_name(G.roomdesc(n) if n <= len(G.DESC) else '')}
        r['artFile'] = meta.get('artFile', {}).get(str(n), 'r%02d' % n)
        if str(n) in meta.get('animate', {}): r['animate'] = meta['animate'][str(n)]
        rooms['r%d' % n] = r
    bitmaps = {}
    for name in [s for s in G.SCRTAB] + [o[0] for o in G.SCROBJ + G.SCROB2] + list(meta.get('extraScreens', [])):
        if name in bitmaps or name not in G.BM: continue
        data = G.bitmap(name)
        e = ''.join('%02x' % (b & 255) for b in data)
        bitmaps[name] = {'screen': True, 'data': e} if G.is_screen(name) else e
    for name in G.BM:   # any other screens the code can show (title, special scenes)
        if name not in bitmaps and name.startswith('SCR'):
            bitmaps[name] = {'screen': True, 'data': ''.join('%02x' % (b & 255) for b in G.bitmap(name))}
    # the PC pictures leave white rows at the bottom of the 92-line screen; show only the drawn part
    height = meta.get('height')
    if not height:
        height = 0
        for name in G.SCRTAB:
            if name not in G.BM: continue
            try: scr = screen_rows(G.bitmap(name))
            except (IndexError, ValueError): continue
            drawn = [y for y in range(92) if any(b != 0xFF for b in scr[y * 32:(y + 1) * 32])]
            if drawn: height = max(height, drawn[-1] + 1)
        height = height or 92
    vm = A.export()
    adv = {
        'format': 'mdp-1', 'id': gid, 'title': title,
        'author': meta.get('author', "Bob Withers and Stephen O'Dea, Mark Data Products. Runs the original program logic."),
        'intro': meta.get('intro', ''),
        'theme': 'coco', 'screen': [256, height], 'animationHz': 20,
        'start': 'r1', 'rooms': rooms,
        'artSets': 'art/%s/' % meta.get('artFolder', gid),
        'bitmaps': bitmaps, 'darkArt': [['bitmap', 'SCRBLK']] if 'SCRBLK' in bitmaps else [],
        'vm': vm,
    }
    if A.equ.get('R$PNTS'): adv['maxScore'] = G.consts['MAXPNT']
    # a one-word name per object ("an unlit flashlight" -> flashlight), used for art-set picture names
    names = {}
    for k in G.OBJ:
        name = re.split(r"\b(?:in|on|under|at|with|behind|near|inside)\b", G.objname(k).lower())[0]   # "a trap door in the floor" -> door
        words = re.findall(r"[a-z]+", name)
        if words: names[str(k)] = words[-1]
    adv['objNames'] = names
    json.dump(adv, open(out, 'w'), separators=(',', ':'))
    print('wrote', out, len(json.dumps(adv)) // 1024, 'KB', len(vm['prog']), 'instructions', len(bitmaps), 'bitmaps')

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--id', required=True); ap.add_argument('--title', required=True)
    ap.add_argument('--meta'); ap.add_argument('--art', help='art folder name under adventures/art/'); ap.add_argument('--intro')
    a = ap.parse_args()
    meta = json.load(open(a.meta)) if a.meta else {}
    if a.art: meta['artFolder'] = a.art
    if a.intro: meta['intro'] = a.intro
    build(a.src, a.out, a.id, a.title, meta)
