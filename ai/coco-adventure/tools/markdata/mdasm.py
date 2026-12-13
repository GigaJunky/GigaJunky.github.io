"""Assemble a Mark Data Products PC adventure for the markdata.js interpreter.

Reads the game's own source: the data segment (ADVDATA1, ADVDATA2, SCREENS, ADVOVL1) becomes a
byte-exact memory image; the logic code (ADVINIT from NEWGAM, ADVCODE1, ADVCODE2, ADVUTIL) becomes
a list of instructions. Screen, keyboard, disk and sound routines (ADVSYS11) are not translated:
markdata.js supplies them ("natives").
"""
import re, os, json

REG8 = {'AL', 'AH', 'BL', 'BH', 'CL', 'CH', 'DL', 'DH'}
REG16 = {'AX', 'BX', 'CX', 'DX', 'SI', 'DI', 'BP', 'SP'}
SEGREG = {'CS', 'DS', 'ES', 'SS'}
JCC = {'JE', 'JZ', 'JNE', 'JNZ', 'JB', 'JC', 'JNAE', 'JAE', 'JNB', 'JNC', 'JA', 'JNBE', 'JBE', 'JNA',
       'JL', 'JNGE', 'JLE', 'JNG', 'JG', 'JNLE', 'JGE', 'JNL', 'JS', 'JNS', 'JCXZ'}
LONG = {'LBEQ': 'JE', 'LBNE': 'JNE', 'LBHS': 'JAE', 'LBLO': 'JB', 'LBHI': 'JA'}
# routines markdata.js provides itself (screen, text, keyboard, disk, sound, timer)
NATIVE = {'CLS', 'CLS_CLR', 'CLSTXT', 'SHOSCR', 'SHOOBJ', 'SHOOVL', 'DISPOVL', 'BIT_EXPL', 'DISPLY', 'TXTOUT',
          'CHROUT', 'SCROLL', 'GETLIN', 'CURSOR', 'SOUND', 'SCRUP', 'SCRDN', 'SCRLFT', 'SCRRIT', 'REPCLR',
          'CHGCLR', 'FLPCLR', 'XCGCLR', 'LODGAM', 'SAVGAM', 'CHKANT', 'DSKERR', 'PANIC_SCR', 'CHKCOPY',
          'DRAWSC', 'DELAY', 'SHOBOX', 'DRWBOX', 'CLR_LINE', 'CLR_CHAR', 'PUTCMA', 'PERIOD'}

def strip_comment(line):
    out, q = '', False
    for ch in line:
        if ch == "'": q = not q
        if ch == ';' and not q: break
        out += ch
    return out

def split_args(s):
    out, cur, q, depth = [], '', False, 0
    for ch in s:
        if ch == "'": q = not q; cur += ch; continue
        if q: cur += ch; continue
        if ch in '([': depth += 1
        if ch in ')]': depth -= 1
        if ch == ',' and depth == 0: out.append(cur.strip()); cur = ''; continue
        cur += ch
    if cur.strip(): out.append(cur.strip())
    return out

class Asm:
    def __init__(self, d):
        self.dir = d
        self.equ = {}            # name -> int
        self.dlab = {}           # data label -> (addr, size)
        self.clab = {}           # code label -> index
        self.code = []           # raw instructions (mnemonic, [operand strings], src)
        self.mem = bytearray(65536)
        self.extra = []          # code-segment variables (name, op, args)
        self.read_equates()
        self.read_code()
        self.assemble_data()
        self.resolve_code()

    def f(self, n): return os.path.join(self.dir, n + '.ASM.txt')

    # ------------------------------------------------------------ expressions
    def ev(self, expr, radix=10, here=None):
        e = expr.strip()
        if e in ('?', ''): return 0
        e = re.sub(r'\bOFFSET\b', '', e, flags=re.I)
        e = re.sub(r'\b(BYTE|WORD)\s+PTR\b', '', e, flags=re.I)
        def tok(m):
            t = m.group(0)
            if t.startswith("'"):
                s = t[1:-1].replace("''", "'")
                return str(ord(s[0])) if s else '0'
            up = t.upper()
            if up in ('AND', 'OR', 'XOR', 'NOT', 'SHL', 'SHR', 'MOD'):
                return {'AND': '&', 'OR': '|', 'XOR': '^', 'NOT': '~', 'SHL': '<<', 'SHR': '>>', 'MOD': '%'}[up]
            if re.fullmatch(r'[0-9][0-9A-Fa-f]*[Hh]', t): return str(int(t[:-1], 16))
            if radix == 16 and re.fullmatch(r'[0-9][0-9A-Fa-f]*', t): return str(int(t, 16))
            if re.fullmatch(r'[01]+[Bb]', t): return str(int(t[:-1], 2))
            if re.fullmatch(r'[0-9]+', t): return str(int(t, 10))
            if t == '$': return str(here if here is not None else 0)
            if t in self.equ: return '(%d)' % self.equ[t]
            if t in self.dlab: return str(self.dlab[t][0])
            if t in self.clab: return str(self.clab[t])
            raise KeyError(t)
        py = re.sub(r"'(?:[^']|'')*'|[A-Za-z0-9_@$?.]+", tok, e)
        py = py.replace('/', '//')
        return int(eval(py, {}, {}))

    # ------------------------------------------------------------ equates
    def read_equates(self):
        self.pending = []
        for name in ('ADVEQU', 'ADVDATA1', 'ADVDATA2'):
            for raw in open(self.f(name), encoding='latin1'):
                line = strip_comment(raw).replace('\t', ' ')
                m = re.match(r'^(\w[\w@$]*)\s+(EQU|=)\s+(.+)$', line)
                if m and not m.group(3).strip().startswith('$'):
                    self.pending.append((m.group(1), m.group(3).strip()))
        for seg in ('STKSEG', 'DATA', 'VIDEO', 'CODE', 'ABS0'): self.equ.setdefault(seg, 0)
        self.equ['STKTOP'] = 0xFFFE
        self.settle()
    def settle(self):
        for _ in range(6):
            left = []
            for n, e in self.pending:
                try: self.equ[n] = self.ev(e)
                except Exception: left.append((n, e))
            self.pending = left
            if not left: break

    # ------------------------------------------------------------ code
    def read_code(self):
        files = ['ADVINIT', 'ADVCODE1', 'ADVCODE2', 'ADVUTIL']
        mac_id = [0]
        def emit(mn, ops, src):
            self.code.append((mn, ops, src))
        def label(n):
            if n in self.clab: n = n + '#dup'
            self.clab[n] = len(self.code)
        for fn in files:
            on = fn != 'ADVINIT'
            skip_if = []
            native_body = None
            for raw in open(self.f(fn), encoding='latin1'):
                line = strip_comment(raw).rstrip().replace('\t', ' ')
                if fn == 'ADVINIT' and re.match(r'^NEWGAM:', line): on = True
                mv = re.match(r'^(\w[\w$@]*)\s+(DB|DW|DD)\s+(.*)$', line.strip(), re.I)
                if mv and not on:
                    op = mv.group(2).upper()
                    self.extra.append((mv.group(1), 'DW' if op == 'DD' else op, mv.group(3) if op != 'DD' else '0,0')); continue
                if not on or not line.strip(): continue
                s = line.strip()
                up = s.upper()
                if re.match(r'^(IF|IFDEF|IFNDEF)\b', up):
                    cond = s.split(None, 1)[1] if ' ' in s else '1'
                    try: val = bool(self.ev(cond))
                    except Exception: val = True
                    skip_if.append(not val); continue
                if up.startswith('ELSE'):
                    if skip_if: skip_if[-1] = not skip_if[-1]
                    continue
                if up.startswith('ENDIF'):
                    if skip_if: skip_if.pop()
                    continue
                if any(skip_if): continue
                if re.match(r'^(PAGE|TITLE|SUBTTL|NAME|ASSUME|EXTRN|PUBLIC|public|INCLUDE|\.|END\b|ENDS|DATA|CODE)', s, re.I) and not s.upper().startswith('ENDP'):
                    if not re.match(r'^\w+\s+(DB|DW|DD)\b', s): continue
                # label at line start
                m = re.match(r'^(\w[\w$@]*):\s*(.*)$', s)
                if m and not line.startswith(' '):
                    label(m.group(1)); s = m.group(2).strip()
                    if not s: continue
                m = re.match(r'^(\w[\w$@]*)\s+(PROC|ENDP|LABEL)\b', s, re.I)
                if m and m.group(2).upper() == 'PROC' and m.group(1).upper() in NATIVE:
                    native_body = m.group(1).upper(); continue
                if native_body:   # a screen routine defined in game code: the interpreter supplies it
                    if m and m.group(2).upper() == 'ENDP' and m.group(1).upper() == native_body: native_body = None
                    continue
                if m:
                    if m.group(2).upper() in ('PROC', 'LABEL'): label(m.group(1))
                    continue
                m = re.match(r'^(\w[\w$@]*)\s+(DB|DW|DD)\s+(.*)$', s, re.I)
                if m:   # variable in the code segment
                    op = m.group(2).upper()
                    self.extra.append((m.group(1), 'DW' if op == 'DD' else op, m.group(3) if op != 'DD' else '0,0')); continue
                m = re.match(r'^(\w[\w$@]*)\s+(EQU|=)\s+(.*)$', s, re.I)
                if m:
                    if m.group(3).strip() == '$': label(m.group(1))   # a code label written as  NAME EQU $
                    continue
                parts = s.split(None, 1)
                mn = parts[0].upper(); ops = split_args(parts[1]) if len(parts) > 1 else []
                if mn == 'DB' and ops and ops[0].upper() in ('3DH', '03DH'):
                    emit('SKIP', [], s); continue
                if mn in LONG: emit(LONG[mn], ops, s); continue
                if mn == 'CALCX':
                    r, c = [self.ev(x) for x in ops]
                    v = (r - 1) // 2 * 80 + (c - 1) // 4 * 2 + 88
                    if (r - 1) & 1: v += 0x2000
                    emit('MOV', ['BX', str(v)], s); continue
                if mn == 'CALCD':
                    r1, c1, r2, c2 = [self.ev(x) for x in ops]
                    emit('MOV', ['AX', str((r2 - r1 + 1) * 256 + (c2 // 4) - ((c1 - 1) // 4))], s); continue
                if mn == 'DISABLE': emit('MOV', ['ANTIMSW', '0'], s); continue
                if mn == 'ENABLE': emit('MOV', ['ANTIMSW', '1'], s); continue
                if mn in ('SCANKEY', 'GETKEY', 'INIT_VIDEO', 'SETCUR', 'SCROLL_TXT', 'DISCHR', 'READSEC', 'RESETDISK'):
                    emit('NATIVE', [mn], s); continue
                if mn in ('REP', 'REPE', 'REPZ', 'REPNE', 'REPNZ'):
                    emit('REP', [ops[0] if ops else parts[1]], s); continue
                emit(mn, ops, s)

    # ------------------------------------------------------------ data
    def data_lines(self):
        """(label, op, args, radix) for the DATA segment, in order"""
        out = []
        for name in ('ADVDATA1', 'ADVDATA2', 'SCREENS', 'ADVOVL1'):
            p = self.f(name)
            if not os.path.exists(p): continue
            radix = 10; on = name != 'ADVDATA1'
            skip_if = []
            for raw in open(p, encoding='latin1'):
                line = strip_comment(raw).rstrip().replace('\t', ' ')
                if not line.strip(): continue
                s = line.strip()
                if name == 'ADVDATA1' and re.match(r'^DATA\s+SEGMENT', s, re.I): on = True; continue
                if not on: continue
                m = re.match(r'^\.RADIX\s+(\d+)', s, re.I)
                if m: radix = int(m.group(1)); continue
                up = s.upper()
                if re.match(r'^IF\b', up):
                    try: val = bool(self.ev(s.split(None, 1)[1]))
                    except Exception: val = True
                    skip_if.append(not val); continue
                if up.startswith('ELSE'):
                    if skip_if: skip_if[-1] = not skip_if[-1]
                    continue
                if up.startswith('ENDIF'):
                    if skip_if: skip_if.pop()
                    continue
                if any(skip_if): continue
                if re.match(r'^(EXTRN|PUBLIC|ASSUME|PAGE|TITLE|SUBTTL|EVEN|ORG)\b', up):
                    if up.startswith('EXTRN'):
                        for t in s.split(None, 1)[1].split(','):
                            nm, typ = t.strip().split(':')
                            self.extra.append((nm.strip(), 'DW' if typ.strip().upper() == 'WORD' else 'DB', '0'))
                    continue
                m = re.match(r'^(\w[\w@$]*)\s+(EQU)\s+\$\s*$', s, re.I)
                if m: out.append((m.group(1), 'LABEL', 'BYTE', radix)); continue
                m = re.match(r'^(\w[\w@$]*)\s+LABEL\s+(\w+)', s, re.I)
                if m: out.append((m.group(1), 'LABEL', m.group(2).upper(), radix)); continue
                m = re.match(r'^(\w[\w@$]*)\s+(DB|DW)\s+(.*)$', s, re.I)
                if m: out.append((m.group(1), m.group(2).upper(), m.group(3), radix)); continue
                m = re.match(r'^(DB|DW)\s+(.*)$', s, re.I)
                if m: out.append((None, m.group(1).upper(), m.group(2), radix)); continue
                m = re.match(r'^DEFOVL\s+(.*)$', s, re.I)
                if m: out.append((None, 'DEFOVL', m.group(1), radix)); continue
                if re.match(r'^(\w+)\s+(EQU|=)\s+', s): continue
                if re.match(r'^\w+\s+ENDS', s, re.I): continue
                raise ValueError('data line? %s: %s' % (name, s))
        for nm, op, args in self.extra:
            out.append((nm, op, args, 10))
        return out

    def items(self, op, args, radix):
        """list of (size, expr-or-int) items"""
        res = []
        for t in split_args(args):
            m = re.fullmatch(r'(.+?)\s+DUP\s*\((.*)\)', t, re.I)
            if m:
                n = self.ev(m.group(1), radix)
                inner = []
                for u in split_args(m.group(2)): inner += self.items(op, u, radix)
                res += inner * n; continue
            m = re.fullmatch(r"'((?:[^']|'')*)'(\s*\+\s*(.+))?", t)
            if m and (op == 'DB' or len(m.group(1)) > 1):
                chars = m.group(1).replace("''", "'")
                vals = [ord(c) for c in chars]
                if m.group(3) and vals: vals[-1] = (vals[-1] + self.ev(m.group(3), radix)) & 0xFF
                res += [(1, v) for v in vals]; continue
            res.append((1 if op == 'DB' else 2, t))
        return res

    def assemble_data(self):
        lines = self.data_lines()
        # pass 1: addresses
        addr = 0
        self.settle()
        for lab, op, args, radix in lines:
            if lab:
                size = {'LABEL': 1, 'DB': 1, 'DW': 2}[op] if op != 'LABEL' else (2 if args == 'WORD' else 1)
                if lab not in self.dlab: self.dlab[lab] = (addr, size)
            if op == 'LABEL': continue
            if op == 'DEFOVL': addr += 4; continue
            for sz, _ in self.items(op, args, radix): addr += sz
            self.settle()
        self.datasize = addr
        assert addr < 65536, addr
        # pass 2: values
        addr = 0
        for lab, op, args, radix in lines:
            if op == 'LABEL': continue
            if op == 'DEFOVL':
                name, r, c = [x.strip() for x in split_args(args)]
                r, c = int(r), int(c)
                w = (r - 1) // 2 * 80 + (c - 1) // 4 * 2 + 88 + (0x2000 if (r - 1) & 1 else 0)
                a = self.dlab[name][0]
                self.mem[addr:addr + 4] = bytes([a & 255, a >> 8, w & 255, w >> 8]); addr += 4; continue
            for sz, v in self.items(op, args, radix):
                if not isinstance(v, int): v = self.ev(v, radix, addr)
                v &= 0xFFFF
                self.mem[addr] = v & 255
                if sz == 2: self.mem[addr + 1] = v >> 8
                addr += sz

    # ------------------------------------------------------------ operands
    def operand(self, t, other=None):
        t = t.strip()
        u = t.upper()
        size = 0
        m = re.match(r'^(BYTE|WORD)\s+PTR\s+(.*)$', t, re.I)
        if m: size = 1 if m.group(1).upper() == 'BYTE' else 2; t = m.group(2).strip(); u = t.upper()
        t = re.sub(r'^(CS|DS|ES|SS):', '', t, flags=re.I); u = t.upper()
        if u in REG8 or u in REG16: return ['r', u]
        if u in SEGREG: return ['seg', u]
        m = re.match(r'^(OFFSET\s+)(.*)$', t, re.I)
        if m: return ['i', self.ev(m.group(2))]
        # [reg+disp] forms, possibly with a label before: LABEL[BX], LABEL+2[BX]
        m = re.match(r'^([^\[]*)\[\s*(BX|SI|DI|BP)\s*([+-]\s*[^\]]+)?\]\s*(.*)$', t, re.I)
        if m:
            pre, reg, disp, post = m.groups()
            d = 0
            if pre.strip():
                pn = pre.strip()
                if pn in self.dlab and not size: size = self.dlab[pn][1]
                d += self.ev(pn)
            if disp: d += self.ev(disp.replace(' ', ''))
            if post.strip(): d += self.ev(post)
            return ['m', reg.upper(), d, size]
        m = re.match(r'^\[(.*)\]$', t)
        if m: return ['m', None, self.ev(m.group(1)), size]
        # direct variable (label, maybe +offset)
        base = re.match(r'^([A-Za-z_][\w@$]*)', t)
        nlabels = sum(1 for x in re.findall(r'[A-Za-z_][\w@$]*', t) if x in self.dlab)
        if base and base.group(1) in self.dlab and nlabels == 1:
            nm = base.group(1)
            return ['m', None, self.ev(t), size or self.dlab[nm][1]]
        if base and base.group(1) in self.clab and other == 'jump':
            return ['l', self.clab[base.group(1)]]
        return ['i', self.ev(t)]

    def resolve_code(self):
        prog = []
        for mn, ops, src in self.code:
            try:
                if mn in ('JMP', 'CALL', 'LOOP') or mn in JCC:
                    t = ops[0]
                    t = re.sub(r'^\s*(SHORT|NEAR\s+PTR|NEAR|FAR)\s+', '', t, flags=re.I).strip()
                    if mn in ('JMP', 'CALL') and re.match(r'^(WORD\s+PTR\s+)?\[', t, re.I) or 'PTR' in t.upper() and '[' in t:
                        prog.append([mn + 'I', self.operand(t)]); continue
                    if t in self.clab and t not in NATIVE:
                        prog.append([mn, ['l', self.clab[t]]]); continue
                    if mn == 'CALL':
                        prog.append(['NATIVE', t]); continue
                    if t in NATIVE:
                        prog.append(['JMPN', t]); continue
                    raise KeyError(t)
                if mn == 'NATIVE': prog.append(['NATIVE', ops[0]]); continue
                if mn == 'INT': prog.append(['INT', self.ev(ops[0])]); continue
                if mn == 'REP': prog.append(['REP', ops[0].upper()]); continue
                if mn in ('SKIP', 'RET', 'NOP', 'CLD', 'STD', 'CLI', 'STI', 'PUSHF', 'POPF', 'CBW'):
                    prog.append([mn]); continue
                if mn == 'LEA':
                    d, s = ops
                    op = self.operand(s)
                    prog.append(['MOV', ['r', d.upper()], ['i', op[2] if op[0] == 'm' else op[1]] if op[0] != 'm' or op[1] is None else ['ea', op[1], op[2]]]); continue
                prog.append([mn] + [self.operand(o) for o in ops])
            except Exception as e:
                raise ValueError('cannot translate %r: %s' % (src, e))
        self.prog = prog

    def export(self):
        sym = {k: v[0] for k, v in self.dlab.items()}
        return {'mem': self.mem[:self.datasize].hex(), 'sym': sym, 'prog': self.prog,
                'labels': {k: v for k, v in self.clab.items() if '#' not in k}}

if __name__ == '__main__':
    import sys
    a = Asm(sys.argv[1])
    print('data bytes', a.datasize, 'code', len(a.prog), 'labels', len(a.clab), 'extra', [e[0] for e in a.extra])
    ops = {}
    for p in a.prog: ops[p[0]] = ops.get(p[0], 0) + 1
    print(sorted(ops.items(), key=lambda x: -x[1]))
    print([p for p in a.prog if p[0] in ('NATIVE', 'JMPN', 'INT')][:80])
