/* markdata.js - runs Mark Data Products adventures (Black Sanctum, Calixto Island, Sea Search,
   Shenanigans, Trekboer, Vortex Factor) from their original program logic.

   An adventure with "format": "mdp-1" carries the game's own data segment as a memory image and
   its logic code (translated from the original 8086 assembler by tools/markdata/mdasm.py) as a
   small instruction list. This file interprets that code. The routines that drove the PC's screen,
   keyboard, disk and speaker are supplied here instead ("natives"): text goes to the page's log,
   pictures to the renderer, saves to browser storage.

   The game object has the same interface as GTA.Game, so app.js can use either. */
(function (global) {
  'use strict';

  const R8 = { AL: ['AX', 0], AH: ['AX', 8], BL: ['BX', 0], BH: ['BX', 8], CL: ['CX', 0], CH: ['CX', 8], DL: ['DX', 0], DH: ['DX', 8] };
  const STEP_LIMIT = 5e6;
  const hex2bytes = (h) => { const b = new Uint8Array(h.length / 2); for (let i = 0; i < b.length; i++) b[i] = parseInt(h.substr(i * 2, 2), 16); return b; };
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (s) => { const t = atob(s), u = new Uint8Array(65536); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };

  class MDGame {
    constructor(adv, opts = {}) {
      this.adv = adv;
      this.id = adv.id;
      this.out = opts.output || ((t) => console.log(t));
      this.storage = opts.storage || null;
      // the original stirred RANDOM from the PC timer 18 times a second; here it is stirred as the player types
      let seed = opts.seed != null ? opts.seed >>> 0 : (Math.random() * 4294967296) >>> 0;
      this.rand = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) & 255; };
      const vm = adv.vm;
      this.prog = vm.prog;
      this.sym = vm.sym;
      this.lab = vm.labels;
      this.image = hex2bytes(vm.mem);
      this.addrName = {};
      for (const [k, v] of Object.entries(this.sym)) if (!(v in this.addrName) || /^(SCR|OV)/.test(k)) this.addrName[v] = k;
      this.history = [];
      this.reset();
      // what each room's picture shows at the start, by object name (for art-set pictures: see picture()):
      // run the game's own start-up quietly once, look, then put everything back
      const out = this.out, rand = this.rand;
      this.out = () => {}; this.rand = () => 0;
      this.pc = this.lab.NEWGAM;
      try { this.run(); } catch (e) { /* only a probe */ }
      this.startNames = {};
      for (let r = 1; r <= Object.keys(this.adv.rooms || {}).length; r++) this.startNames[r] = this.paintedNames(r);
      this.text = ''; this.out = out; this.rand = rand;
      this.reset();
    }
    // names of the visible objects in a room that the original picture draws (they have overlays)
    paintedNames(room) {
      if (!this._movable) {
        this._movable = new Set();
        const ov2 = this.sym.SCROB2 != null;
        let q = this.sym.MOVOBJ;
        while (q != null && this.rd8(q)) {
          this._movable.add(this.rd8(q++));
          if (ov2) { while (this.rd8(q)) { if (this.rd8(q++) === 0xFF) q++; } q++; } else q += 2;
          while (this.rd8(q)) q++;
          q++;
        }
      }
      const names = (this.adv.objNames || {});
      return this.roomObjects(room).filter((o) => !(o & 0x80) && this._movable.has(o)).map((o) => names[o] || 'object' + o);
    }

    // ------------------------------------------------------------------ state
    reset() {
      this.m = new Uint8Array(65536);
      this.m.set(this.image);
      this.r = { AX: 0, BX: 0, CX: 0, DX: 0, SI: 0, DI: 0, BP: 0, SP: 0 };
      this.f = { Z: 0, C: 0, S: 0, O: 0 };
      this.stack = [];
      this.pc = 0;
      this.pic = [];
      this.over = false;
      this.text = '';
      this.inbox = [];
    }
    get state() {
      return { mem: b64(this.m), r: { ...this.r }, f: { ...this.f }, stack: this.stack.slice(), pc: this.pc, pic: this.pic.slice(), over: this.over };
    }
    set state(s) {
      this.m = unb64(s.mem); this.r = { ...s.r }; this.f = { ...s.f }; this.stack = s.stack.slice();
      this.pc = s.pc; this.pic = s.pic.slice(); this.over = !!s.over; this.text = ''; this.inbox = [];
    }
    exportSave() { return JSON.stringify({ adventure: this.id, state: this.state }); }
    importSave(json) {
      const d = JSON.parse(json);
      if (d.adventure !== this.id) throw new Error('That save is for a different adventure.');
      this.state = d.state; this.describe();
    }

    // ------------------------------------------------------------------ memory & registers
    rd8(a) { return this.m[a & 0xFFFF]; }
    rd16(a) { return this.m[a & 0xFFFF] | (this.m[(a + 1) & 0xFFFF] << 8); }
    wr8(a, v) { this.m[a & 0xFFFF] = v & 255; }
    wr16(a, v) { this.m[a & 0xFFFF] = v & 255; this.m[(a + 1) & 0xFFFF] = (v >> 8) & 255; }
    v(name) { return this.rd8(this.sym[name]); }
    reg(n) { const r8 = R8[n]; return r8 ? (this.r[r8[0]] >> r8[1]) & 255 : this.r[n]; }
    setReg(n, v) {
      const r8 = R8[n];
      if (r8) this.r[r8[0]] = (this.r[r8[0]] & ~(255 << r8[1])) | ((v & 255) << r8[1]);
      else this.r[n] = v & 0xFFFF;
    }
    size(op, other) {
      if (op[0] === 'r') return R8[op[1]] ? 1 : 2;
      if (op[0] === 'm' && op[3]) return op[3];
      if (other && other[0] === 'r') return R8[other[1]] ? 1 : 2;
      if (other && other[0] === 'm' && other[3]) return other[3];
      return 1;
    }
    addr(op) { return ((op[1] ? this.r[op[1]] : 0) + op[2]) & 0xFFFF; }
    get(op, sz) {
      switch (op[0]) {
        case 'r': return this.reg(op[1]);
        case 'i': return op[1] & (sz === 2 ? 0xFFFF : 0xFF);
        case 'm': return sz === 2 ? this.rd16(this.addr(op)) : this.rd8(this.addr(op));
        case 'ea': return (this.r[op[1]] + op[2]) & 0xFFFF;
        case 'seg': return 0;
        default: throw new Error('operand ' + JSON.stringify(op));
      }
    }
    put(op, sz, v) {
      if (op[0] === 'r') this.setReg(op[1], v);
      else if (op[0] === 'm') { if (sz === 2) this.wr16(this.addr(op), v); else this.wr8(this.addr(op), v); }
      else if (op[0] === 'seg') { /* segment registers: one flat segment */ }
      else throw new Error('store to ' + JSON.stringify(op));
    }
    flags(r, sz) {
      const mask = sz === 2 ? 0xFFFF : 0xFF, sign = sz === 2 ? 0x8000 : 0x80;
      this.f.Z = (r & mask) === 0 ? 1 : 0; this.f.S = (r & sign) ? 1 : 0;
    }
    cond(j) {
      const f = this.f;
      switch (j) {
        case 'JE': case 'JZ': return f.Z;
        case 'JNE': case 'JNZ': return !f.Z;
        case 'JB': case 'JC': case 'JNAE': return f.C;
        case 'JAE': case 'JNB': case 'JNC': return !f.C;
        case 'JA': case 'JNBE': return !f.C && !f.Z;
        case 'JBE': case 'JNA': return f.C || f.Z;
        case 'JL': case 'JNGE': return f.S !== f.O;
        case 'JGE': case 'JNL': return f.S === f.O;
        case 'JLE': case 'JNG': return f.Z || f.S !== f.O;
        case 'JG': case 'JNLE': return !f.Z && f.S === f.O;
        case 'JS': return f.S;
        case 'JNS': return !f.S;
        case 'JCXZ': return this.r.CX === 0;
        default: throw new Error('jump ' + j);
      }
    }

    // ------------------------------------------------------------------ interpreter
    run() {
      for (let n = 0; n < STEP_LIMIT; n++) {
        if (this.stopAt !== undefined && this.pc === this.stopAt) return 'stop';
        const ins = this.prog[this.pc];
        if (!ins) { this.over = true; return 'halt'; }
        const res = this.step(ins);
        if (res) return res;
      }
      console.warn('markdata: step limit reached at', this.pc);
      return 'limit';
    }
    step(ins) {
      const [op, a, b] = ins;
      let next = this.pc + 1;
      switch (op) {
        case 'MOV': {
          if (a[0] === 'r' && a[1] === 'SP') { this.stack = []; break; }
          const sz = this.size(a, b); this.put(a, sz, this.get(b, sz)); break;
        }
        case 'XCHG': { const sz = this.size(a, b), x = this.get(a, sz); this.put(a, sz, this.get(b, sz)); this.put(b, sz, x); break; }
        case 'CMP': case 'SUB': {
          const sz = this.size(a, b), x = this.get(a, sz), y = this.get(b, sz), mask = sz === 2 ? 0xFFFF : 0xFF, sign = sz === 2 ? 0x8000 : 0x80;
          const r = (x - y) & mask;
          this.flags(r, sz); this.f.C = x < y ? 1 : 0; this.f.O = ((x ^ y) & (x ^ r) & sign) ? 1 : 0;
          if (op === 'SUB') this.put(a, sz, r);
          break;
        }
        case 'ADD': {
          const sz = this.size(a, b), x = this.get(a, sz), y = this.get(b, sz), mask = sz === 2 ? 0xFFFF : 0xFF, sign = sz === 2 ? 0x8000 : 0x80;
          const r = x + y;
          this.flags(r, sz); this.f.C = r > mask ? 1 : 0; this.f.O = (~(x ^ y) & (x ^ r) & sign) ? 1 : 0;
          this.put(a, sz, r & mask); break;
        }
        case 'INC': case 'DEC': {
          const sz = this.size(a), x = this.get(a, sz), mask = sz === 2 ? 0xFFFF : 0xFF, sign = sz === 2 ? 0x8000 : 0x80;
          const r = (op === 'INC' ? x + 1 : x - 1) & mask;
          this.flags(r, sz); this.f.O = op === 'INC' ? (r === sign ? 1 : 0) : (x === sign ? 1 : 0);
          this.put(a, sz, r); break;
        }
        case 'AND': case 'OR': case 'XOR': case 'TEST': {
          const sz = this.size(a, b), x = this.get(a, sz), y = this.get(b, sz);
          const r = op === 'OR' ? x | y : op === 'XOR' ? x ^ y : x & y;
          this.flags(r, sz); this.f.C = 0; this.f.O = 0;
          if (op !== 'TEST') this.put(a, sz, r);
          break;
        }
        case 'SHL': case 'SHR': {
          const sz = this.size(a), mask = sz === 2 ? 0xFFFF : 0xFF;
          let x = this.get(a, sz); const n = b ? this.get(b, 1) : 1;
          for (let i = 0; i < n; i++) {
            if (op === 'SHL') { this.f.C = (x >> (sz * 8 - 1)) & 1; x = (x << 1) & mask; } else { this.f.C = x & 1; x >>= 1; }
          }
          this.flags(x, sz); this.put(a, sz, x); break;
        }
        case 'MUL': {
          const sz = this.size(a), y = this.get(a, sz);
          if (sz === 1) { const r = this.reg('AL') * y; this.r.AX = r & 0xFFFF; this.f.C = this.f.O = (r >> 8) ? 1 : 0; }
          else { const r = this.r.AX * y; this.r.AX = r & 0xFFFF; this.r.DX = (r >>> 16) & 0xFFFF; this.f.C = this.f.O = this.r.DX ? 1 : 0; }
          break;
        }
        case 'CBW': this.r.AX = (this.reg('AL') & 0x80) ? 0xFF00 | this.reg('AL') : this.reg('AL'); break;
        case 'PUSH': this.stack.push(this.get(a, 2)); break;
        case 'POP': { const v = this.stack.pop(); this.put(a, 2, typeof v === 'number' ? v : 0); break; }
        case 'PUSHF': this.stack.push({ ...this.f }); break;
        case 'POPF': { const v = this.stack.pop(); if (v && typeof v === 'object') this.f = { ...v }; break; }
        case 'JMP': next = a[1]; break;
        case 'JMPI': next = a[0] === 'r' ? this.reg(a[1]) : this.rd16(this.addr(a)); break;
        case 'CALL': this.stack.push(next); next = a[1]; break;
        case 'CALLI': this.stack.push(next); next = a[0] === 'r' ? this.reg(a[1]) : this.rd16(this.addr(a)); break;
        case 'RET': {
          const v = this.stack.pop();
          if (typeof v !== 'number') { this.over = true; return 'halt'; }
          next = v; break;
        }
        case 'LOOP': this.r.CX = (this.r.CX - 1) & 0xFFFF; if (this.r.CX) next = a[1]; break;
        case 'SKIP': next = this.pc + 2; break;
        case 'REP': {
          if (a === 'MOVSB') { while (this.r.CX) { this.wr8(this.r.DI, this.rd8(this.r.SI)); this.r.SI = (this.r.SI + 1) & 0xFFFF; this.r.DI = (this.r.DI + 1) & 0xFFFF; this.r.CX--; } }
          else if (a === 'STOSB') { while (this.r.CX) { this.wr8(this.r.DI, this.reg('AL')); this.r.DI = (this.r.DI + 1) & 0xFFFF; this.r.CX--; } }
          break;
        }
        case 'NATIVE': case 'JMPN': {
          const res = this.native(a);
          if (res === 'wait') return 'wait';
          if (op === 'JMPN') { const v = this.stack.pop(); if (typeof v === 'number') next = v; }
          break;
        }
        case 'INT': if (a === 0x16) { if (this.reg('AH') === 1) this.f.Z = 0; else this.setReg('AL', 13); } break;
        case 'NOP': case 'CLD': case 'STD': case 'CLI': case 'STI': case 'DB': break;
        default:
          if (op[0] === 'J') { if (this.cond(op)) next = a[1]; break; }
          throw new Error('markdata: unknown instruction ' + op);
      }
      if (next === this.pc && (op === 'JMP')) { this.over = true; return 'halt'; } // DEAD4: JMP DEAD4
      this.pc = next;
      return null;
    }

    // ------------------------------------------------------------------ natives
    native(name) {
      switch (name) {
        case 'DISPLY': this.display(this.r.BX); break;
        case 'DELAY': this.display(this.r.BX); break;
        case 'CHROUT': this.chrout(this.reg('AL')); break;
        case 'GETLIN': {
          const atEnd = this.lab.ENDGAM != null && this.pc >= this.lab.ENDGAM && this.pc < (this.lab.DEAD4 ?? Infinity);
          if (!this.inbox.length) { if (atEnd) this.over = true; return 'wait'; }
          if (atEnd) this.over = false; // "Play again?" answered; Y restarts, N halts at DEAD4
          if (this.sym.RANDOM != null) this.wr8(this.sym.RANDOM, this.rand());
          const line = this.inbox.shift().slice(0, 39);
          const kb = this.sym.KEYBUF;
          for (let i = 0; i < line.length; i++) this.wr8(kb + i, line.charCodeAt(i) & 0x7F);
          this.wr8(kb + line.length, 0);
          break;
        }
        case 'CLS': this.pic = []; this.text += '\n\n'; break;
        case 'CLSTXT': this.text += '\n\n'; break;
        case 'CLS_CLR': this.pic = []; break;
        case 'SHOSCR': { const n = this.addrName[this.r.SI]; this.pic = n ? [n] : []; break; }
        case 'SHOOVL': { const n = this.overlayName(this.reg('AL'), this.reg('AH')); if (n) this.pic.push(n); break; }
        case 'DRAWSC': this.drawRoom(); break;
        case 'SHOOBJ': this.drawRoom(true); break;
        case 'SAVGAM': this.saveGame(); break;
        case 'LODGAM': this.loadGame(); break;
        // PUTCMA prints ", " and remembers where; PERIOD goes back there and prints "." (cursor moves on the PC)
        case 'PUTCMA': this.commaAt = this.text.length; this.text += ', '; break;
        case 'PERIOD': if (this.commaAt !== undefined && this.commaAt <= this.text.length) this.text = this.text.slice(0, this.commaAt); this.text += '.'; this.commaAt = undefined; break;
        case 'SCANKEY': this.f.Z = 0; break;
        case 'GETKEY': this.setReg('AL', 0x33); this.setReg('AH', 0); break; // "3": colour monitor, any key
        default: break; // screen effects, sound, cursor, video mode: nothing to do here
      }
      return null;
    }
    overlayName(n, n2) {
      if (!n) return null;
      // Vortex Factor: 0FFH means "the next number is in the second overlay table"
      const e = n === 0xFF && this.sym.SCROB2 != null ? this.sym.SCROB2 + ((n2 || 1) - 1) * 4 : this.sym.SCROBJ + (n - 1) * 4;
      return this.addrName[this.rd16(e)] || null;
    }
    // the room picture: background, permanent overlays, then overlays for the objects lying here (DRAWSC/SHOOBJ)
    drawRoom(objectsOnly) {
      const room = this.v('ROOM');
      let p = this.sym.SCRIND;
      for (let r = 1; r < room; r++) { while (this.rd8(p)) p++; p++; }
      const list = [];
      const scr = this.rd8(p);
      if (!objectsOnly) list.push(this.addrName[this.rd16(this.sym.SCRTAB + (scr - 1) * 2)]);
      const ov2 = this.sym.SCROB2 != null;
      for (p++; this.rd8(p); p++) {
        const n = this.rd8(p);
        if (ov2 && n === 0xFF) { p++; list.push(this.overlayName(n, this.rd8(p))); } else list.push(this.overlayName(n));
      }
      for (const ob of this.roomObjects(room)) {
        if (ob & 0x80) continue;
        let q = this.sym.MOVOBJ;
        while (this.rd8(q)) {
          const o = this.rd8(q++);
          let ovs = [];
          if (ov2) {   // object, its overlays (0-terminated, 0FFH pairs), then its rooms (0-terminated)
            while (this.rd8(q)) { const n = this.rd8(q++); ovs.push(n === 0xFF ? [n, this.rd8(q++)] : [n]); }
            q++;
          } else { ovs = [[this.rd8(q)], [this.rd8(q + 1)]].filter((x) => x[0]); q += 2; }
          let here = false;
          while (this.rd8(q)) { if (this.rd8(q) === room) here = true; q++; }
          q++;
          if (o === ob && here) for (const v of ovs) list.push(this.overlayName(v[0], v[1]));
        }
      }
      this.pic = objectsOnly ? this.pic.concat(list.filter(Boolean)) : list.filter(Boolean);
    }
    roomObjects(room) {
      let p = this.sym.RMOBT1;
      for (let r = 1; r < room; r++) { while (this.rd8(p)) p++; p++; }
      const out = [];
      for (; this.rd8(p); p++) out.push(this.rd8(p));
      return out;
    }

    // ------------------------------------------------------------------ text
    display(addr) {
      // the "OK," prompt, the PC title screen, the monitor question and the DOS exit message are the page's job
      if ([this.sym.MSG000, this.sym.MSG0, this.sym.MON_MSG, this.sym.ENDMSG, this.sym.MSGMOR, this.sym.VERSN, this.sym.MDPCRE, this.sym.CREDIT].includes(addr)) return;
      this.text += this.decode(addr);
    }
    decode(addr, depth = 0) {
      let s = '';
      for (let a = addr, n = 0; n < 2000; a++, n++) {
        const c = this.rd8(a);
        if (c === 0) break;
        if (c === 13) s += '\n';
        else if (c === 0x0C) s += '\n\n';
        else if (c >= 0x80 && c <= 0x9F) s += depth < 3 ? this.phrase(c - 0x80, depth) : '';
        else if (c >= 0xA0) s += String.fromCharCode(c & 0x7F) + ' ';
        else if (c >= 32) s += String.fromCharCode(c);
      }
      return s;
    }
    phrase(n, depth) {
      let p = this.sym.TXTTAB;
      for (let i = 0; i < n; i++) { while (this.rd8(p)) p++; p++; }
      return this.decode(p, depth + 1);
    }
    chrout(c) {
      if (c === 8) { this.text = this.text.replace(/[^\n]$/, ''); return; } // backspace (PERIOD removes the last ", ")
      if (c === 13) this.text += '\n';
      else if (c === 0x0C) this.text += '\n\n';
      else if (c >= 32 && c < 127) this.text += String.fromCharCode(c);
    }
    flush() {
      const t = this.text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      this.text = '';
      if (!t) return;
      for (const par of t.split(/\n\n+/)) {
        const lines = par.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
        if (lines.length) this.out(lines.join('\n'));
      }
    }

    // ------------------------------------------------------------------ the game interface
    start() {
      this.reset();
      this.history = [];
      if (this.adv.intro) this.out(this.adv.intro, 'hint');
      this.pc = this.lab.NEWGAM;
      this.run();
      this.flush();
    }
    input(raw) {
      const cmd = String(raw).trim();
      const lc = cmd.toLowerCase();
      if (lc === 'undo') { this.undo(); return; }
      if (lc === 'restart') { this.start(); return; }
      if (this.over && lc !== 'y' && lc !== 'n') { this.out('This Adventure is over. Type RESTART or UNDO.', 'hint'); return; }
      this.history.push(this.state);
      if (this.history.length > 40) this.history.shift();
      this.inbox.push(cmd);
      const res = this.run();
      if (!this.text.trim()) this.text = 'OK.'; // the original answered every command with its "OK," prompt
      this.flush();
      if (res === 'halt') this.over = true;
    }
    undo() {
      if (!this.history.length) { this.out('There is nothing to undo.'); return; }
      this.state = this.history.pop();
      this.out('Taken back one move.', 'hint');
      this.describe();
    }
    // re-show the room without taking a turn (VLOOK, stopping before the move routines in REPLY)
    describe() {
      const saved = { pc: this.pc, stack: this.stack.slice(), r: { ...this.r }, f: { ...this.f }, noun: this.v('NOUNNO') };
      this.wr8(this.sym.NOUNNO, 0);
      this.pc = this.lab.VLOOK; this.stopAt = this.lab.REPLY;
      try { this.run(); } finally { this.stopAt = undefined; }
      this.flush();
      Object.assign(this, { pc: saved.pc, stack: saved.stack, r: saved.r, f: saved.f });
      this.wr8(this.sym.NOUNNO, saved.noun);
    }
    saveGame() {
      if (!this.storage) { this.text += '\nSaving is not available here.'; return; }
      try { this.storage.setItem(`gta:${this.id}:save`, JSON.stringify({ mem: b64(this.m), pic: this.pic })); this.text += '\nGame saved.'; }
      catch (e) { this.text += '\nThe game could not be saved.'; }
    }
    loadGame() {
      let d = null;
      try { d = this.storage && JSON.parse(this.storage.getItem(`gta:${this.id}:save`)); } catch (e) { d = null; }
      if (!d) { this.text += '\nThere is no saved game.'; return; }
      this.m = unb64(d.mem); this.pic = d.pic || [];
    }
    status() {
      const room = this.v('ROOM');
      const info = (this.adv.rooms || {})['r' + room] || {};
      const ex = [];
      const base = this.sym.ROOMTB + (room - 1) * 6;
      ['north', 'south', 'east', 'west', 'up', 'down'].forEach((d, i) => { if (this.rd8(base + i) > 0 && this.rd8(base + i) < 128) ex.push(d); });
      const pts = this.v('POINTS');
      return { room: info.name || '', score: pts, max: this.adv.maxScore || 0, turns: this.rd16(this.sym.SCORE), over: this.over, exits: ex };
    }
    picture() {
      const room = this.v('ROOM');
      const info = (this.adv.rooms || {})['r' + room] || {};
      const pic = this.pic.slice();
      const isRoomPic = pic.length > 0;
      // for art-set pictures: things painted in at the start that are gone now, and things put down here since
      const now = this.paintedNames(room), was = this.startNames[room] || [];
      const taken = was.filter((n) => !now.includes(n)), added = now.filter((n) => !was.includes(n));
      return {
        taken, added, present: now,
        room: 'r' + room, dark: false, image: null, items: [],
        art: pic.length ? [['bitmap'].concat(pic)] : [['bg', 'white']],
        artFile: isRoomPic && pic[0] === this.roomScreen(room) ? info.artFile || '' : '',
        animate: isRoomPic && pic[0] === this.roomScreen(room) ? info.animate || null : null,
        key: 'r' + room + '#' + pic.join(',')
      };
    }
    roomScreen(room) {
      let p = this.sym.SCRIND;
      for (let r = 1; r < room; r++) { while (this.rd8(p)) p++; p++; }
      return this.addrName[this.rd16(this.sym.SCRTAB + (this.rd8(p) - 1) * 2)];
    }
    check() { return false; }
  }

  global.GTA = global.GTA || {};
  global.GTA.MDGame = MDGame;
})(typeof window !== 'undefined' ? window : globalThis);
