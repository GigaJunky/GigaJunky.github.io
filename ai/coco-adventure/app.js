/* UI glue: library, loading adventures from URL/file, input, picture updates. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const log = $('log'), cmd = $('cmd'), menu = $('menu');
  const renderer = new GTARenderer.Renderer($('pic'));
  const store = (() => { try { const s = window.localStorage; s.setItem('gta:test', '1'); s.removeItem('gta:test'); return s; } catch (e) { return null; } })();
  const pref = (k, d) => { try { return store ? (store.getItem('gta:pref:' + k) ?? d) : d; } catch (e) { return d; } };
  const setPref = (k, v) => { try { store && store.setItem('gta:pref:' + k, v); } catch (e) { /* ignore */ } };

  let game = null, lastPicKey = null, lastRoom = null, cmdHistory = [], hIdx = 0, library = [];

  // ---------- output ----------
  function print(text, cls) {
    const p = document.createElement('p');
    if (cls) p.className = cls;
    p.textContent = text;
    log.appendChild(p);
    if (cls !== 'cmd') speak(text, cls);
  }

  // ---------- read aloud (text to speech, the browser's own voices) ----------
  // Everything printed after a command is collected and read in one go; a new command interrupts it.
  const tts = window.speechSynthesis || null;
  let ttsQueue = [], ttsTimer = 0, lastSpoken = '';
  let lastHeard = [], lastHeardRoom = null;   // description lines already read in this room
  const isDirections = (t, cls) => cls === 'exits' || /^\s*(obvious\s+(directions|exits)|exits)\s*:/i.test(t);
  function speak(text, cls) {
    if (!tts || pref('tts', '0') !== '1' || !text || !text.trim()) return;
    if (pref('ttsDirs', '1') !== '1') text = text.split('\n').filter((l) => !isDirections(l, cls)).join('\n');
    if (!text.trim()) return;
    // room description lines (where I am, the exits, what I see) are marked, so a repeat of them can be skipped
    for (const l of text.split('\n')) if (l.trim()) ttsQueue.push({ t: l.trim(), desc: ['room', 'exits', 'item'].includes(cls) || /^(I'm|I am|You're|You are|I see|Obvious|Exits)\b/i.test(l.trim()) });
    clearTimeout(ttsTimer);
    ttsTimer = setTimeout(sayNow, 60);
  }
  function sayNow(again) {
    if (!tts) return;
    let text;
    if (again) text = lastSpoken;
    else {
      // don't repeat what hasn't changed: in the same room, description lines already read
      // (where I am, the exits, "I see" with the same things) are skipped; answers are always read
      const room = game && game.status ? game.status().room : null;
      if (room !== lastHeardRoom) { lastHeard = []; lastHeardRoom = room; }
      const fresh = ttsQueue.filter((q) => !(q.desc && lastHeard.includes(q.t)));
      for (const q of ttsQueue) if (q.desc && !lastHeard.includes(q.t)) lastHeard.push(q.t);
      text = fresh.map((q) => q.t).join('\n');
      if (ttsQueue.length) lastSpoken = ttsQueue.map((q) => q.t).join('\n');   // AGAIN reads the whole reply
    }
    ttsQueue = [];
    if (!text) return;
    tts.cancel();
    // read the game's spelling the way a person would: "I see : a lamp" -> "I see: a lamp", no ASCII art lines
    const clean = text.replace(/\s+:/g, ':').replace(/^[\W_]{4,}$/gm, '').replace(/\.{3,}/g, '...');
    for (const part of clean.split(/\n+/)) {
      if (!part.trim()) continue;
      const u = new SpeechSynthesisUtterance(part);
      const v = tts.getVoices().find((x) => x.voiceURI === pref('ttsVoice', ''));
      if (v) { u.voice = v; u.lang = v.lang; }
      u.rate = +pref('ttsRate', '1');
      tts.speak(u);
    }
  }
  function scrollDown() { log.scrollTop = log.scrollHeight; }

  function refresh(forceAnim) {
    if (!game) return;
    const st = game.status();
    $('roomName').textContent = st.room;
    $('score').textContent = st.max ? `SCORE ${st.score}/${st.max}` : '';
    $('moves').textContent = `MOVES ${st.turns}`;
    const spec = game.picture();
    if (spec.key !== lastPicKey || forceAnim) {
      const animate = forceAnim || spec.room !== lastRoom || spec.dark !== (lastPicKey || '').includes('#true#');
      lastPicKey = spec.key; lastRoom = spec.room;
      renderer.draw(spec, animate);
    }
    // quick buttons: highlight available exits
    document.querySelectorAll('#quick button[data-dir]').forEach((b) => b.classList.toggle('off', !st.exits.includes(b.dataset.dir)));
  }
  renderer.onImageLoad = () => { if (game) { lastPicKey = null; refresh(); } };

  function autosave() {
    if (!game || !store) return;
    try { store.setItem(`gta:${game.id}:auto`, game.exportSave()); } catch (e) { /* full or blocked */ }
  }

  function run(text) {
    if (!game) return;
    print('> ' + text, 'cmd');
    game.input(text);
    autosave();
    refresh();
    scrollDown();
  }

  // ---------- loading ----------
  function validate(adv) {
    if (!adv || typeof adv !== 'object') throw new Error('Not a JSON object.');
    if (!adv.rooms || !Object.keys(adv.rooms).length) throw new Error('Adventure has no "rooms".');
    if (!adv.start) throw new Error('Adventure has no "start" room.');
    return adv;
  }
  function startAdventure(adv, sourceUrl) {
    validate(adv);
    log.textContent = '';
    // Mark Data adventures run their original program logic (markdata.js)
    game = adv.format === 'mdp-1' ? new GTA.MDGame(adv, { output: print, storage: store }) : new GTA.Game(adv, { output: print, storage: store });
    renderer.setAdventure(adv, sourceUrl ? new URL(sourceUrl, location.href).href : location.href);
    renderer.check = (c) => game.check(c);
    // pictures that aren't 256x192 (e.g. a CoCo picture strip above the text) keep square pixels;
    // art-set pictures can change the shape room by room
    renderer.onAspect = (w, h) => { $('pic').style.aspectRatio = document.querySelector('.screen').style.aspectRatio = `${w} / ${h}`; };
    renderer.onAspect(...renderer.size);
    lastPicKey = null; lastRoom = null;
    if (adv.theme && !pref('themeLocked', '')) applyTheme(adv.theme, false);
    document.title = (adv.title || 'Adventure') + ' – Graphic Adventure Engine';
    let resumed = false;
    try {
      const saved = store && store.getItem(`gta:${game.id}:auto`);
      if (saved) {
        game.start();
        log.textContent = '';
        game.state = JSON.parse(saved).state;
        print(adv.title || 'Adventure', 'title');
        print('(Resuming where you left off. Type RESTART to begin again.)', 'hint');
        game.describe();
        resumed = true;
      }
    } catch (e) { resumed = false; }
    if (!resumed) { log.textContent = ''; game.start(); }
    setPref('last', sourceUrl || '');
    setArtChoices([]);
    const thisGame = game;
    discoverArt(adv, sourceUrl).then((sets) => { if (game === thisGame && sets.length) setArtChoices(sets); }).catch(() => {});
    refresh(true);
    scrollDown();
    if (menu.open) menu.close();
    cmd.focus();
  }

  // ---------- art sets ----------
  // An adventure's "artSets" names a folder (e.g. "art/black-sanctum/"). Every subfolder in it
  // holding pictures is one art set: files named after the rooms' "artFile" (r01.jpg, corridor.png...),
  // plus an optional info.json { "name": "...", "artist": "..." }. Folders are found from GitHub's
  // contents API on github.io, a local server's folder listing, or sets.json written by tools/bundle.js.
  const IMG = /\.(jpe?g|png|webp|gif|apng|avif|mp4|webm)$/i;
  async function discoverArt(adv, sourceUrl) {
    if (!adv.artSets) return [];
    const base = new URL(adv.artSets.replace(/\/?$/, '/'), new URL(sourceUrl || location.href, location.href)).href;
    let found = null;
    const bundled = window.GTA_BUNDLE_ART && window.GTA_BUNDLE_ART[sourceUrl];
    if (location.protocol === 'file:') found = bundled || null;
    if (!found && /\.github\.io$/i.test(location.hostname)) found = await listGitHub(base).catch(() => null);
    if (!found && location.protocol !== 'file:') found = await listServer(base).catch(() => null);
    if (!found) found = await fetch(base + 'sets.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((j) => j && j.sets).catch(() => null);
    if (!found) found = bundled || [];
    const sets = [];
    for (const s of found) {
      const files = {};
      for (const f of s.files || []) if (IMG.test(f)) files[f.replace(IMG, '').toLowerCase()] = f;
      if (!Object.keys(files).length) continue;
      let info = { name: s.name, artist: s.artist, fit: s.fit, items: s.items, boxes: s.boxes };
      if (!info.name && (s.files || []).includes('info.json')) info = await fetch(base + s.folder + '/info.json').then((r) => r.json()).catch(() => ({}));
      const nice = s.folder.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      if (!info.fit) info.fit = s.fit;
      sets.push({ folder: s.folder, name: info.name || nice, artist: info.artist || '', fit: info.fit || 'whole', items: info.items || null, boxes: info.boxes || s.boxes || null, url: base + encodeURIComponent(s.folder) + '/', files });
    }
    return sets;
  }
  async function listGitHub(base) {
    const u = new URL(base), owner = u.hostname.split('.')[0], parts = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    // a user site (owner.github.io) or a project site (owner.github.io/repo/...)
    const tries = [[u.hostname, parts], [parts[0], parts.slice(1)]];
    for (const [repo, p] of tries) {
      const api = (q) => fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${q.map(encodeURIComponent).join('/')}`).then((r) => (r.ok ? r.json() : null));
      const top = await api(p);
      if (!Array.isArray(top)) continue;
      const sets = [];
      for (const d of top.filter((e) => e.type === 'dir')) {
        const list = await api([...p, d.name]);
        if (Array.isArray(list)) sets.push({ folder: d.name, files: list.filter((e) => e.type === 'file').map((e) => e.name) });
      }
      return sets;
    }
    return null;
  }
  async function listServer(base) {
    const links = async (url) => {
      const r = await fetch(url, { cache: 'no-cache' });
      if (!r.ok || !/html/i.test(r.headers.get('content-type') || '')) return null;
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      return [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'))
        .filter((h) => h && !/^(\.\.|\/|\?|#|[a-z]+:)/i.test(h)).map((h) => decodeURIComponent(h.split(/[?#]/)[0]));
    };
    const top = await links(base);
    if (!top) return null;
    const sets = [];
    for (const d of top.filter((h) => h.endsWith('/'))) {
      const files = await links(base + encodeURIComponent(d.slice(0, -1)) + '/');
      if (files) sets.push({ folder: d.slice(0, -1), files: files.filter((f) => !f.endsWith('/')) });
    }
    return sets;
  }

  async function loadUrl(url) {
    $('loadErr').textContent = 'Loading ' + url + ' ...';
    try {
      const bundled = window.GTA_BUNDLE && window.GTA_BUNDLE[url];
      let adv;
      if (location.protocol === 'file:' && bundled) adv = JSON.parse(JSON.stringify(bundled));
      else {
        try {
          const res = await fetch(url, { cache: 'no-cache' });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          adv = await res.json();
        } catch (e) {
          if (!bundled) throw e;
          adv = JSON.parse(JSON.stringify(bundled));
        }
      }
      $('loadErr').textContent = '';
      startAdventure(adv, url);
      const u = new URL(location.href);
      u.searchParams.set('adv', url);
      window.history.replaceState(null, '', u);
    } catch (e) {
      $('loadErr').textContent = `Couldn't load that adventure: ${e.message}. ` +
        (/fetch|network|cors/i.test(e.message) ? 'The server must allow cross-origin requests (CORS). GitHub raw, Gist raw and most static hosts do.' : '');
      if (!menu.open) menu.showModal();
    }
  }
  function loadText(text, name) {
    try { startAdventure(JSON.parse(text), null); }
    catch (e) { $('loadErr').textContent = `${name || 'File'}: ${e.message}`; if (!menu.open) menu.showModal(); }
  }

  async function loadLibrary() {
    let list = null;
    try { const r = await fetch('adventures/index.json', { cache: 'no-cache' }); if (r.ok) list = await r.json(); } catch (e) { /* file:// */ }
    if (!list && window.GTA_BUNDLE_INDEX) list = window.GTA_BUNDLE_INDEX;
    library = list || [];
    const el = $('lib');
    el.textContent = '';
    if (!library.length) { el.innerHTML = '<p class="note">No built-in library found. Load an adventure by URL or file below.</p>'; return; }
    for (const a of library) {
      const b = document.createElement('button');
      const t = document.createElement('b'); t.textContent = a.title + (a.year ? ` (${a.year})` : '');
      const d = document.createElement('span'); d.textContent = a.description || '';
      b.append(t, d);
      b.onclick = () => loadUrl('adventures/' + a.file);
      el.appendChild(b);
    }
  }

  // ---------- settings ----------
  function applyTheme(t, save = true) {
    document.body.dataset.theme = t;
    $('theme').value = t;
    if (save) { setPref('theme', t); setPref('themeLocked', '1'); }
  }
  applyTheme(pref('theme', 'phosphor'), false);
  // Font and text size, for players who find the retro font hard to read
  const setFont = (f) => { document.body.dataset.font = f; $('font').value = f; setPref('font', f); };
  const setSize = (z) => { document.body.dataset.size = z; $('textsize').value = z; setPref('textsize', z); };
  // Read aloud settings
  if (!tts) $('ttsRow').hidden = true;
  else {
    const fillVoices = () => {
      const sel = $('ttsVoice'), want = pref('ttsVoice', '');
      const voices = tts.getVoices().slice().sort((a, b) => (b.lang.startsWith('en') - a.lang.startsWith('en')) || a.name.localeCompare(b.name));
      sel.innerHTML = '<option value="">Default voice</option>' + voices.map((v) => `<option value="${v.voiceURI.replace(/"/g, '&quot;')}">${v.name.replace(/</g, '&lt;')} (${v.lang})</option>`).join('');
      sel.value = voices.some((v) => v.voiceURI === want) ? want : '';
    };
    fillVoices(); tts.onvoiceschanged = fillVoices;
    $('tts').checked = pref('tts', '0') === '1';
    $('tts').onchange = (e) => { setPref('tts', e.target.checked ? '1' : '0'); if (!e.target.checked) tts.cancel(); else { lastSpoken = 'Reading aloud is on.'; sayNow(true); } };
    $('ttsVoice').onchange = (e) => { setPref('ttsVoice', e.target.value); if (pref('tts', '0') === '1') { lastSpoken = 'This is how I sound.'; sayNow(true); } };
    $('ttsRate').value = pref('ttsRate', '1');
    $('ttsRate').onchange = (e) => { setPref('ttsRate', e.target.value); if (pref('tts', '0') === '1') { lastSpoken = 'This is how fast I read.'; sayNow(true); } };
    $('ttsDirs').checked = pref('ttsDirs', '1') === '1';
    $('ttsDirs').onchange = (e) => setPref('ttsDirs', e.target.checked ? '1' : '0');
    $('ttsAgain').onclick = () => { if (lastSpoken) sayNow(true); };
    $('ttsStop').onclick = () => tts.cancel();
    // F3 reads the last reply again, F4 stops reading
    document.addEventListener('keydown', (e) => {
      if (e.key === 'F3') { e.preventDefault(); if (lastSpoken) sayNow(true); }
      if (e.key === 'F4') { e.preventDefault(); tts.cancel(); }
    });
  }
  setFont(pref('font', 'retro')); setSize(pref('textsize', 'normal'));
  $('font').onchange = (e) => setFont(e.target.value);
  $('textsize').onchange = (e) => setSize(e.target.value);
  $('theme').onchange = (e) => applyTheme(e.target.value);
  $('picstyle').value = 'original';
  renderer.setStyle('original');
  $('picstyle').onchange = (e) => { renderer.setStyle(e.target.value); setPref('picstyle', e.target.value); lastPicKey = null; refresh(true); };
  // Art choices: Original and Enhanced (for bitmap adventures), plus one per art folder found
  function setArtChoices(sets) {
    const sel = $('picstyle'), want = pref('picstyle', 'original');
    const hasBitmaps = !!(game && game.adv.bitmaps && Object.keys(game.adv.bitmaps).length);
    const opts = [['original', 'Original']];
    if (hasBitmaps) opts.push(['enhanced', 'Enhanced']);
    renderer.artSets = {};
    for (const s of sets) { renderer.artSets[s.folder] = s; opts.push(['set:' + s.folder, s.name]); }
    sel.innerHTML = '';
    for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; if (v.startsWith('set:')) o.title = renderer.artSets[v.slice(4)].artist || ''; sel.appendChild(o); }
    sel.value = opts.some(([v]) => v === want) ? want : 'original';
    renderer.setStyle(sel.value);
    $('artBtn').hidden = opts.length < 2;
    $('artNote').hidden = !(location.protocol === 'file:' && game && game.adv.artSets);
    sel.dispatchEvent(new Event('change'));
    setPref('picstyle', want); // keep the player's choice for when that art is available again
  }
  // smooth display scaling for the enhanced and modern pictures; the original art stays crisp
  const smoothPics = () => document.body.classList.toggle('smooth', $('picstyle').value !== 'original');
  smoothPics();
  $('picstyle').addEventListener('change', smoothPics);
  $('anim').checked = pref('anim', '1') === '1';
  renderer.animate = $('anim').checked;
  $('anim').onchange = (e) => { renderer.animate = e.target.checked; setPref('anim', e.target.checked ? '1' : '0'); if (!e.target.checked) renderer.stopAnim(); lastPicKey = null; refresh(true); };
  $('layout').value = pref('layout', 'normal');
  document.body.classList.toggle('big', $('layout').value === 'big');
  $('layout').onchange = (e) => { document.body.classList.toggle('big', e.target.value === 'big'); setPref('layout', e.target.value); };
  $('fullscreen').onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  };
  // the picture alone, full screen: click it to go in, click again (or Esc) to come back.
  // Browsers without full-screen support (iPhone) get the same view inside the page.
  const scr = document.querySelector('.screen');
  $('pic').addEventListener('click', () => {
    if (document.fullscreenElement === scr) document.exitFullscreen();
    else if (document.body.classList.contains('picfull')) document.body.classList.remove('picfull');
    else if (scr.requestFullscreen && document.fullscreenEnabled !== false) scr.requestFullscreen().catch(() => document.body.classList.add('picfull'));
    else document.body.classList.add('picfull');
  });
  $('pic').title = 'Click for full screen';
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('picfull')) { document.body.classList.remove('picfull'); e.stopPropagation(); } }, true);
  document.addEventListener('fullscreenchange', () => { $('fullscreen').textContent = document.fullscreenElement ? 'EXIT FULL SCREEN' : 'FULL SCREEN'; });
  $('speed').value = pref('speed', '60');
  renderer.speed = Number($('speed').value);
  $('speed').onchange = (e) => { renderer.speed = Number(e.target.value); setPref('speed', e.target.value); };
  $('showPic').checked = pref('pic', '1') === '1';
  document.body.classList.toggle('nopic', !$('showPic').checked);
  $('showPic').onchange = (e) => { document.body.classList.toggle('nopic', !e.target.checked); setPref('pic', e.target.checked ? '1' : '0'); };
  $('scan').checked = pref('scan', '1') === '1';
  document.body.classList.toggle('noscan', !$('scan').checked);
  $('scan').onchange = (e) => { document.body.classList.toggle('noscan', !e.target.checked); setPref('scan', e.target.checked ? '1' : '0'); };

  // ---------- events ----------
  $('form').onsubmit = (e) => {
    e.preventDefault();
    const t = cmd.value.trim();
    cmd.value = '';
    if (!t) return;
    cmdHistory.push(t); hIdx = cmdHistory.length;
    if (!game) { menu.showModal(); return; }
    run(t);
  };
  cmd.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' && hIdx > 0) { cmd.value = cmdHistory[--hIdx]; e.preventDefault(); }
    else if (e.key === 'ArrowDown') { hIdx = Math.min(cmdHistory.length, hIdx + 1); cmd.value = cmdHistory[hIdx] || ''; e.preventDefault(); }
  });
  $('menuBtn').onclick = () => menu.showModal();
  $('version').textContent = $('menuVersion').textContent = 'Engine v' + GTA.VERSION;
  // F2 (or the ART button) cycles the picture style: Original -> Enhanced -> Modern
  const showArt = () => { const o = $('picstyle').selectedOptions[0]; $('artBtn').textContent = 'ART: ' + (o ? o.textContent : '').toUpperCase(); };
  const cycleArt = () => {
    const sel = $('picstyle');
    if (sel.options.length < 2) return;
    sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length;
    sel.dispatchEvent(new Event('change'));
    showArt();
  };
  showArt();
  $('picstyle').addEventListener('change', showArt);
  $('artBtn').onclick = () => { cycleArt(); cmd.focus(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'F2') { e.preventDefault(); cycleArt(); } });
  $('closeMenu').onclick = () => { menu.close(); cmd.focus(); };
  $('loadUrl').onclick = () => { const u = $('url').value.trim(); if (u) loadUrl(u); };
  $('url').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('loadUrl').click(); });
  $('loadFile').onclick = () => $('file').click();
  $('file').onchange = async (e) => { const f = e.target.files[0]; if (f) loadText(await f.text(), f.name); e.target.value = ''; };
  menu.querySelectorAll('[data-cmd]').forEach((b) => (b.onclick = () => { menu.close(); run(b.dataset.cmd); cmd.focus(); }));
  $('exportSave').onclick = () => {
    if (!game) return;
    const blob = new Blob([game.exportSave()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${game.id}-save.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('importSave').onclick = () => $('saveFile').click();
  $('saveFile').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f || !game) return;
    try { game.importSave(await f.text()); autosave(); menu.close(); refresh(true); scrollDown(); }
    catch (err) { $('loadErr').textContent = err.message; }
  };
  // drag & drop
  document.addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('drop'); });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
  document.addEventListener('drop', async (e) => {
    e.preventDefault(); document.body.classList.remove('drop');
    const f = e.dataTransfer.files[0];
    if (f) loadText(await f.text(), f.name);
    else { const u = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain'); if (u) loadUrl(u.trim()); }
  });
  // click the picture or log to focus the prompt
  log.addEventListener('click', () => { if (!window.getSelection().toString()) cmd.focus(); });

  // quick command bar
  const quick = [['N', 'north'], ['S', 'south'], ['E', 'east'], ['W', 'west'], ['NE', 'northeast'], ['NW', 'northwest'], ['SE', 'southeast'], ['SW', 'southwest'], ['U', 'up'], ['D', 'down'], ['IN', 'in'], ['OUT', 'out']];
  for (const [label, dir] of quick) {
    const b = document.createElement('button'); b.textContent = label; b.dataset.dir = dir; b.title = dir;
    b.onclick = () => { run(dir); cmd.focus(); }; $('quick').appendChild(b);
  }
  for (const [label, c] of [['LOOK', 'look'], ['INV', 'inventory'], ['WAIT', 'wait'], ['UNDO', 'undo']]) {
    const b = document.createElement('button'); b.textContent = label; b.onclick = () => { run(c); cmd.focus(); }; $('quick').appendChild(b);
  }

  // ---------- README (how to add adventures and art) ----------
  // Shows README.md from the project folder; from disk (file://) it uses the copy tools/bundle.js puts in the bundle.
  function mdToHtml(md) {
    const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const inline = (t) => esc(t)
      .replace(/`([^`]+)`/g, (m, c) => '<code>' + c + '</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/\*([^*\s][^*]*)\*/g, '<i>$1</i>')
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    const lines = md.replace(/\r/g, '').split('\n'), out = [];
    let i = 0;
    const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    while (i < lines.length) {
      const l = lines[i];
      const fence = l.match(/^(\s*)```/);
      if (fence) {
        const ind = fence[1].length, body = [];
        for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) body.push(lines[i].slice(ind));
        out.push('<pre><code>' + esc(body.join('\n')) + '</code></pre>'); i++; continue;
      }
      let m;
      if ((m = l.match(/^(#{1,3})\s+(.*)/))) { out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); i++; continue; }
      if (/^---+\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/^\|/.test(l) && /^\|?\s*:?-{3}/.test(lines[i + 1] || '')) {
        let h = '<table><tr>' + cells(l).map((c) => '<th>' + inline(c) + '</th>').join('') + '</tr>';
        for (i += 2; i < lines.length && /^\|/.test(lines[i]); i++) h += '<tr>' + cells(lines[i]).map((c) => '<td>' + inline(c) + '</td>').join('') + '</tr>';
        out.push(h + '</table>'); continue;
      }
      if ((m = l.match(/^(\s*)([-*]|\d+\.)\s+/))) {
        const tag = /\d/.test(m[2]) ? 'ol' : 'ul', items = [];
        while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
          let t = lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''); i++;
          // continuation lines, and code blocks indented under the item
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
            if (/^\s*```/.test(lines[i])) break;
            t += ' ' + lines[i].trim(); i++;
          }
          let extra = '';
          if (i < lines.length - 1 && lines[i] === '' && /^\s+```/.test(lines[i + 1])) {
            const ind = lines[i + 1].match(/^\s*/)[0].length, body = [];
            for (i += 2; i < lines.length && !/^\s*```/.test(lines[i]); i++) body.push(lines[i].slice(ind));
            i++; extra = '<pre><code>' + esc(body.join('\n')) + '</code></pre>';
          }
          items.push('<li>' + inline(t) + extra + '</li>');
          if (lines[i] === '' && /^\s*([-*]|\d+\.)\s+/.test(lines[i + 1] || '')) i++;
        }
        out.push(`<${tag}>${items.join('')}</${tag}>`); continue;
      }
      if (!l.trim()) { i++; continue; }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(#|```|\||---|\s*([-*]|\d+\.)\s)/.test(lines[i])) para.push(lines[i++]);
      out.push('<p>' + inline(para.join(' ')) + '</p>');
    }
    return out.join('\n');
  }
  async function showReadme() {
    const box = $('readmeText');
    let md = null;
    try { const r = await fetch('README.md', { cache: 'no-cache' }); if (r.ok) md = await r.text(); } catch (e) { /* file:// */ }
    if (md == null) md = window.GTA_README;
    box.innerHTML = md ? mdToHtml(md) : '<p class="note">README.md could not be loaded. Open it from the project folder, or run <b>node tools/bundle.js</b>.</p>';
    if (menu.open) menu.close();
    $('readme').showModal(); $('readme').scrollTop = 0;
  }
  $('readmeBtn').onclick = showReadme;
  $('closeReadme').onclick = () => { $('readme').close(); cmd.focus(); };

  // ---------- boot ----------
  (async function boot() {
    await loadLibrary();
    const params = new URLSearchParams(location.search);
    if (params.has('readme')) { showReadme(); return; }
    const want = params.get('adv') || pref('last', '');
    if (want) loadUrl(want);
    else {
      print('GRAPHIC ADVENTURE ENGINE', 'title');
      print('Choose an adventure from the library, or load any adventure JSON by URL or file.', 'byline');
      menu.showModal();
    }
  })();
})();
