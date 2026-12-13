"""Reader for Mark Data Products adventure PC sources (ADVDATA2/ADVEQU/ADVDATA1/SCREENS/ADVOVL1).

Game(dir) gives: text (MSG, OBJ names, room DESC, HELP), vocabulary (VERBS, NOUNS), routine tables
(RTN by verb number, SPC by verb/noun, ENTR/EXIT/INRM by room), object tables (OBJMSG, EQU, THEM),
the map (EXITS, ROOMOBJ), pictures (SCRIND, MOVOBJ, SCRTAB, SCROBJ, ANT) and the bitmaps in CoCo
overlay format (row, col, bytes per line, stream).
"""
import re, os

def _num(t, radix):
    t = t.strip()
    if not t: raise ValueError('empty')
    m = re.fullmatch(r'([0-9][0-9A-Fa-f]*)[Hh]', t)
    if m: return int(m.group(1), 16)
    m = re.fullmatch(r'([01]+)[Bb]', t)
    if m and radix != 16: return int(m.group(1), 2)
    return int(t, radix)

def _split(args):
    out, cur, q, depth = [], '', False, 0
    for ch in args:
        if ch == "'" : q = not q; cur += ch; continue
        if q: cur += ch; continue
        if ch == ';': break
        if ch == '(': depth += 1
        if ch == ')': depth -= 1
        if ch == ',' and depth == 0: out.append(cur.strip()); cur = ''; continue
        cur += ch
    if cur.strip(): out.append(cur.strip())
    return out

class Src:
    """Ordered entries (label, op, args, radix) of one assembler file."""
    def __init__(self, path):
        self.entries = []
        radix = 10
        label = None
        for raw in open(path, encoding='latin1'):
            line = raw.rstrip('\n').replace('\t', ' ')
            s = line.split(';')[0] if "'" not in line else line
            m = re.match(r'^\s*\.RADIX\s+(\d+)', s, re.I)
            if m: radix = int(m.group(1)); continue
            m = re.match(r'^(\w[\w$]*)\s+(EQU|DB|DW|LABEL)\b\s*(.*)$', line)
            if m:
                lab, op, args = m.groups()
                if op == 'EQU' and args.strip().startswith('$'):
                    self.entries.append((lab, 'LABEL', '', radix)); continue
                if op == 'EQU':
                    self.entries.append((lab, 'EQU', args, radix)); continue
                self.entries.append((lab, 'LABEL', '', radix))
                self.entries.append((None, op, args, radix)); continue
            m = re.match(r'^\s+(DB|DW)\s+(.*)$', line)
            if m: self.entries.append((None, m.group(1), m.group(2), radix)); continue
            m = re.match(r'^\s+(\w+)\s+(.*)$', line)
            if m and m.group(1) in ('DEFOVL',):
                self.entries.append((None, m.group(1), m.group(2), radix)); continue
            m = re.match(r'^(\w[\w$]*):?\s*$', line)
            if m and not line.startswith(' '): self.entries.append((m.group(1), 'LABEL', '', radix))
    def labels(self):
        return [e[0] for e in self.entries if e[0]]
    def block(self, label, stop=None, raw=False):
        """values (or raw tokens) from label up to the next label (or `stop`)"""
        out, on = [], False
        for lab, op, args, radix in self.entries:
            if lab:
                if on and (stop is None or lab == stop): break
                if lab == label: on = True
                continue
            if on and op in ('DB', 'DW', 'DEFOVL'):
                out.append((op, args, radix))
        return out

class Game:
    def __init__(self, d):
        self.dir = d
        f = lambda n: os.path.join(d, n + '.ASM.txt')
        self.equ = {}
        for l in open(f('ADVEQU'), encoding='latin1'):
            m = re.match(r'(C\$\w+|PNT)\s+EQU\s+(\w+)', l)
            if m: self.equ[m.group(1)] = _num(m.group(2), 10)
        self.consts = {}
        for l in open(f('ADVDATA1'), encoding='latin1'):
            m = re.match(r'(\w+)0\s+EQU\s+(\d+)', l.replace('\t', ' '))
            if m: self.consts[m.group(1)] = int(m.group(2))
        self.d2 = Src(f('ADVDATA2'))
        self._text()
        self._tables()
        self._gfx(f)

    # ---------------- values
    def vals(self, op, args, radix, keep_labels=False):
        out = []
        for t in _split(args):
            out += self.val(t, radix, op, keep_labels)
        return out
    def val(self, t, radix, op='DB', keep_labels=False):
        t = t.strip()
        m = re.fullmatch(r'(\w+)\s+DUP\s*\((.*)\)', t, re.I)
        if m: return self.val(m.group(2), radix, op, keep_labels) * _num(m.group(1), radix)
        m = re.fullmatch(r"'(.*)'(\s*\+\s*(80H|SPC|080H))?", t)
        if m:
            b = [ord(c) for c in m.group(1).replace("''", "'")]
            if m.group(2) and b: b[-1] |= 0x80
            return b
        if t == 'QUOTE': return [0x27]
        if t in self.equ: return [self.equ[t]]
        m = re.fullmatch(r'(\w+)\s*\+\s*(INV|80H|080H)', t)
        if m:
            base = self.equ.get(m.group(1), 0x27 if m.group(1) == 'QUOTE' else None)
            if base is None:
                try: base = _num(m.group(1), radix)
                except ValueError: return [m.group(0)] if keep_labels else []
            return [base | 0x80]
        try:
            v = _num(t, radix)
            return [v & 0xFF] if op == 'DB' else [v]
        except ValueError:
            if keep_labels: return [t]
            return []

    # ---------------- text
    def _text(self):
        e = self.d2
        def bytes_of(label):
            out = []
            for op, args, radix in e.block(label):
                out += self.vals(op, args, radix)
            return out
        self.PHR = self._split0(bytes_of('TXTTAB'))
        self.MSG = {}
        for lab in e.labels():
            m = re.fullmatch(r'MSG(\d{1,3})', lab)
            if m:
                b = bytes_of(lab)
                if 0 in b: b = b[:b.index(0)]
                self.MSG[int(m.group(1))] = self.decode(b)
        ob = bytes_of('OBJTAB'); self.OBJ = {}; i = 0
        while i < len(ob):
            n = ob[i]; i += 1
            if n == 0 and i >= len(ob) - 1: break
            try: j = ob.index(0, i)
            except ValueError: break
            body = ob[i:j]; i = j + 1
            if body and body[0] == 0xFF: self.OBJ[n] = ('=', body[1])
            else: self.OBJ[n] = self.decode(body)
        self.DESC = []
        for b in self._split0(bytes_of('DESCTB'))[: self.consts.get('NORMS', 99)]:
            self.DESC.append(('=', b[1]) if b and b[0] == 0xFF else self.decode(b))
        self.HELP = [self.decode(b) for b in self._split0(bytes_of('GENHLP')) if b]
    def _split0(self, b):
        out, c = [], []
        for x in b:
            if x == 0: out.append(c); c = []
            else: c.append(x)
        if c: out.append(c)
        return out
    def decode(self, b, clean=True):
        s = ''
        for x in b:
            if x == 13: s += '\n'
            elif x == 0x0C: s += ''
            elif 0x80 <= x < 0x80 + len(self.PHR) and x < 0xA0: s += self.decode(self.PHR[x - 0x80], False)
            elif x >= 0x80: s += chr(x & 0x7F) + ' '
            elif x < 32: s += ''
            else: s += chr(x)
        if not clean: return s
        s = re.sub(r'[ \t]+', ' ', s)
        s = re.sub(r' *\n *', '\n', s)
        return s.strip()
    def objname(self, n):
        v = self.OBJ.get(n & 0x7F)
        while isinstance(v, tuple): v = self.OBJ.get(v[1])
        return v
    def roomdesc(self, n):
        d = self.DESC[n - 1]
        while isinstance(d, tuple): d = self.DESC[d[1] - 1]
        return d

    # ---------------- tables
    def _db(self, label, stop=None, keep_labels=False):
        out = []
        for op, args, radix in self.d2.block(label, stop):
            out += self.vals(op, args, radix, keep_labels)
        return out
    def _tables(self):
        e = self.d2
        def words(label):
            res = []
            for op, args, radix in e.block(label):
                toks = _split(args)
                if len(toks) >= 2 and toks[0].startswith("'"):
                    res.append((toks[0].strip("'").strip().lower(), self.val(toks[1], radix)[0]))
            return res
        self.VERBS = words('VERBTB')
        self.NOUNS = words('NOUNTB')
        self.RTN = [x for x in self._db('RTNTAB', keep_labels=True)]
        spc = self._db('SPCRTN', keep_labels=True)
        self.SPC = [(spc[i] >> 8, spc[i] & 0xFF, spc[i + 1]) for i in range(0, len(spc) - 1, 2) if isinstance(spc[i], int) and spc[i]]
        def roomtab(label):
            v = self._db(label, keep_labels=True); out = []
            i = 0
            while i < len(v) and v[i] != 0:
                out.append((v[i], v[i + 1])); i += 2
            return out
        self.ENTR, self.EXIT, self.INRM = roomtab('ENTRTB'), roomtab('EXITTB'), roomtab('INRMTB')
        om = self._db('OBJMSG'); self.OBJMSG = {}
        for i in range(0, len(om) - 2, 3):
            if om[i] == 0: break
            self.OBJMSG[om[i]] = (om[i + 1], om[i + 2])
        eq = self._db('EQUTAB'); self.EQU = []; cur = []
        for x in eq:
            if x == 0:
                if not cur: break
                self.EQU.append(cur); cur = []
            else: cur.append(x)
        th = self._db('THEMTB'); self.THEM = {th[i]: th[i + 1] for i in range(0, len(th) - 1, 2) if th[i]}
        nr = self.consts['NORMS']
        rt = self._db('RMTBDF')
        self.EXITS = {n + 1: tuple(rt[n * 6: n * 6 + 6]) for n in range(nr)}
        ro = self._db('RMOBDF'); self.ROOMOBJ = {}; cur = []; r = 1
        for x in ro:
            if r > nr: break
            if x == 0: self.ROOMOBJ[r] = cur; cur = []; r += 1
            else: cur.append(x)
        si = self._db('SCRIND', 'ANTTAB' if 'ANTTAB' in e.labels() else None); self.SCRIND = []; cur = []
        for x in si:
            if x == 0: self.SCRIND.append(cur); cur = []
            else: cur.append(x)
        self.SCRIND = self.SCRIND[:nr]
        mv = self._db('MOVOBJ') if 'MOVOBJ' in e.labels() else []
        self.MOVOBJ = []; i = 0
        while i < len(mv) and mv[i] != 0:
            obj, o1, o2 = mv[i], mv[i + 1], mv[i + 2]; i += 3; rooms = []
            while i < len(mv) and mv[i] != 0: rooms.append(mv[i]); i += 1
            i += 1
            self.MOVOBJ.append((obj, [o for o in (o1, o2) if o], rooms))
        self.ANT = roomtab('ANTTAB') if 'ANTTAB' in e.labels() else []
        self.SCRTAB = [t for op, args, radix in e.block('SCRTAB') for t in _split(args)]
        self.SCROBJ = []
        for op, args, radix in e.block('SCROBJ'):
            if op != 'DEFOVL': continue
            name, row, col = [t.strip() for t in _split(args)]
            self.SCROBJ.append((name, int(row), int(col)))
        self.SCROB2 = []   # Vortex Factor: overlays 255 on, called as OV2 (0FFH) followed by the number
        if 'SCROB2' in e.labels():
            for op, args, radix in e.block('SCROB2'):
                if op != 'DEFOVL': continue
                name, row, col = [t.strip() for t in _split(args)]
                self.SCROB2.append((name, int(row), int(col)))
        self.FIGRMS = [x for x in self._db('FIGRMS') if x] if 'FIGRMS' in e.labels() else []

    # ---------------- pictures
    def _gfx(self, f):
        self.BM = {}
        for name in ('SCREENS', 'ADVOVL1'):
            p = f(name)
            if not os.path.exists(p): continue
            s = Src(p)
            cur = None
            for lab, op, args, radix in s.entries:
                if lab: cur = lab; self.BM.setdefault(cur, []); continue
                if cur and op == 'DB':
                    self.BM[cur] += self.vals(op, args, radix)
        self.overlay_at = {n: (r, c) for n, r, c in self.SCROBJ + self.SCROB2}
    def bitmap(self, name):
        """CoCo-format bytes: screens = stream; overlays = row, col, len + stream"""
        d = self.BM[name]
        if name in self.overlay_at:
            r, c = self.overlay_at[name]
            return [r, c] + d
        return d[1:]  # screens: drop the PC line-length byte
    def is_screen(self, name):
        return name not in self.overlay_at

if __name__ == '__main__':
    import sys
    g = Game(sys.argv[1])
    print('consts', g.consts)
    print('verbs', len(g.VERBS), g.VERBS[:8]); print('nouns', len(g.NOUNS), g.NOUNS[:8])
    print('RTN', len(g.RTN), g.RTN[:12]); print('SPC', len(g.SPC), g.SPC[:5])
    print('ENTR', g.ENTR, 'EXIT', g.EXIT, 'INRM', g.INRM)
    print('rooms', len(g.EXITS), 'roomobj', len(g.ROOMOBJ), 'scrind', len(g.SCRIND), 'movobj', len(g.MOVOBJ), 'scrobj', len(g.SCROBJ), 'scrtab', g.SCRTAB)
    print('msgs', len(g.MSG), 'objs', len(g.OBJ), 'desc', len(g.DESC), 'help', len(g.HELP))
    print('ANT', g.ANT, 'FIG', g.FIGRMS)
    print(g.roomdesc(1)); print(g.MSG.get(1)); print([g.objname(n) for n in g.ROOMOBJ[1]])
    missing = [n for n, r, c in g.SCROBJ if n not in g.BM] + [s for s in g.SCRTAB if s not in g.BM]
    print('missing bitmaps', missing)
