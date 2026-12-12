// ==UserScript==
// @name         PoE Trade Search Saver
// @namespace    eduardo.poe.searchsaver
// @version      6.0.0
// @homepageURL  https://github.com/nearbyechidna/poe-trade-search-saver
// @updateURL    https://raw.githubusercontent.com/nearbyechidna/poe-trade-search-saver/main/poe-trade-search-saver.user.js
// @downloadURL  https://raw.githubusercontent.com/nearbyechidna/poe-trade-search-saver/main/poe-trade-search-saver.user.js
// @description  Right sidebar to save, rename, reorder and delete pathofexile.com/trade searches (local storage)
// @match        https://www.pathofexile.com/trade/*
// @match        https://www.pathofexile.com/trade2/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';
  const KEY = 'poe_saved_searches_v1';
  const WIDTH_KEY = 'poe_saver_width';
  const MAX_CHIPS = 8;
  const load = () => { try { return JSON.parse(GM_getValue(KEY, '[]')); } catch { return []; } };
  const store = (list) => GM_setValue(KEY, JSON.stringify(list));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();

  // ---------- URL / query ----------
  function parseUrl() {
    const m = location.pathname.match(/^\/(trade2?)\/search\/(?:(poe2)\/)?([^/]+)\/([^/]+)/);
    if (!m) return null;
    return { game: m[1], poe2: m[2] ? 'poe2/' : '', league: decodeURIComponent(m[3]), id: m[4] };
  }

  async function decodeEmbedded(id) {
    if (!id.startsWith('H4sI') || typeof DecompressionStream === 'undefined') return null;
    try {
      let b64 = id.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const json = JSON.parse(await new Response(stream).text());
      return json.query || json;
    } catch { return null; }
  }

  async function fetchQuery(p) {
    const embedded = await decodeEmbedded(p.id);
    if (embedded) return embedded;
    try {
      const r = await fetch(`/api/${p.game}/search/${p.poe2}${encodeURIComponent(p.league)}/${p.id}`, { credentials: 'same-origin' });
      if (!r.ok) return null;
      return (await r.json()).query || null;
    } catch { return null; }
  }

  // ---------- Chips from query (preferred), with cached lookups ----------
  const DATA_TTL = 24 * 3600 * 1000;      // reference data cached for 24h
  const FAIL_COOLDOWN = 10 * 60 * 1000;   // after a failed request, do not retry for 10 min
  const mem = {};
  async function getData(p, kind) {
    const k = 'poe_saver_data_' + p.game + '_' + kind;
    if (mem[k]) return mem[k];
    let cached = null;
    try { cached = JSON.parse(GM_getValue(k, 'null')); } catch { cached = null; }
    if (cached && cached.data && Date.now() - cached.t < DATA_TTL) return (mem[k] = cached.data);
    const failKey = k + '_fail';
    if (Date.now() - (parseInt(GM_getValue(failKey, 0), 10) || 0) < FAIL_COOLDOWN) return cached ? cached.data : null;
    try {
      const r = await fetch(`/api/${p.game}/data/${kind}`, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('http ' + r.status);
      const data = (await r.json()).result || [];
      GM_setValue(k, JSON.stringify({ t: Date.now(), data }));
      return (mem[k] = data);
    } catch {
      GM_setValue(failKey, Date.now());
      return cached ? cached.data : null; // stale data is better than none
    }
  }

  // A chip is {l: label, t: tag, min, max, o: option}. Returns an array, or null when labels are unavailable.
  async function chipsFromQuery(q, p) {
    if (!q) return null;
    const hasFilters = Object.values(q.filters || {}).some(g => g && !g.disabled && Object.keys(g.filters || {}).length);
    const hasStats = (q.stats || []).some(g => (g.filters || []).some(f => !f.disabled));
    if (!hasFilters && !hasStats) return [];  // nothing to look up, no request needed
    const has = (x) => x !== undefined && x !== null && x !== '';
    const mk = (l, v, t) => {
      const c = { l };
      if (t) c.t = t;
      if (v) {
        if (has(v.min)) c.min = v.min;
        if (has(v.max)) c.max = v.max;
        if (has(v.option) && c.min === undefined && c.max === undefined) {
          const o = v.option;
          c.o = (o === true || o === 'true') ? 'Yes' : (o === false || o === 'false') ? 'No' : String(o);
        }
      }
      return c;
    };
    const fl = {}, st = {};
    if (hasFilters) {
      const fd = await getData(p, 'filters');
      if (!fd) return null;
      fd.forEach(g => (g.filters || []).forEach(f => { fl[f.id] = f.text; }));
    }
    if (hasStats) {
      const sd = await getData(p, 'stats');
      if (!sd) return null;
      sd.forEach(g => (g.entries || []).forEach(e => { st[e.id] = { text: e.text, type: e.type ? String(e.type).toLowerCase() : '' }; }));
    }
    const chips = [];
    Object.values(q.filters || {}).forEach(g => {
      if (!g || g.disabled) return;
      Object.entries(g.filters || {}).forEach(([id, v]) => chips.push(mk(fl[id] || id, v)));
    });
    (q.stats || []).forEach(group => {
      const grp = group.type === 'not' ? 'NOT' : group.type === 'count' ? 'Count' : '';
      (group.filters || []).forEach(f => {
        if (f.disabled) return;
        const e = st[f.id];
        const type = e && e.type && e.type !== 'explicit' ? e.type : '';
        chips.push(mk(e ? e.text : f.id, f.value, grp || type));
      });
    });
    return chips;
  }

  // ---------- Chips from DOM (fallback) ----------
  function readItemName() {
    const el = document.querySelector('.search-bar .search-left .multiselect__single');
    return clean(el && el.textContent);
  }

  function domChip(label, min, max, o, t) {
    const c = { l: label };
    if (t) c.t = t;
    if (min) c.min = min;
    if (max) c.max = max;
    if (o) c.o = o;
    return c;
  }

  function readFilterRow(row) {
    const titleEl = row.querySelector('.filter-title');
    if (!titleEl) return null;
    const clone = titleEl.cloneNode(true);
    clone.querySelectorAll('.filter-tip').forEach(n => n.remove());
    const label = clean(clone.textContent);
    if (!label) return null;

    const toggle = row.querySelector(':scope > .input-group-btn .toggle-btn, :scope > .filter-body > .input-group-btn .toggle-btn');
    if (toggle && toggle.classList.contains('off')) return null;

    const inputs = row.querySelectorAll('input.minmax');
    const min = inputs[0] ? inputs[0].value.trim() : '';
    const max = inputs[1] ? inputs[1].value.trim() : '';
    const text = row.querySelector('input.form-control.text');
    const sel = row.querySelector('.multiselect.filter-select .multiselect__single');
    const selInput = row.querySelector('.multiselect.filter-select input.multiselect__input');

    let selVal = '';
    if (sel) {
      const v = clean(sel.textContent);
      const def = selInput ? clean(selInput.getAttribute('placeholder')) : '';
      if (v && v !== def) selVal = v;
    }
    const txtVal = text ? text.value.trim() : '';

    if (selVal || txtVal || min || max) return domChip(label, min, max, selVal || txtVal);
    return null;
  }

  function readChips() {
    const chips = [];
    document.querySelectorAll('.search-advanced-pane .filter-group').forEach(group => {
      const header = group.querySelector('.filter-group-header .toggle-btn');
      if (header && header.classList.contains('off')) return;
      const body = group.querySelector('.filter-group-body');
      if (!body) return;
      const isStat = !!group.closest('.brown');
      body.querySelectorAll('.filter').forEach(row => {
        if (row.classList.contains('filter-padded')) return;
        if (isStat) {
          const titleEl = row.querySelector('.filter-title');
          if (!titleEl) return;
          const toggle = row.querySelector('.toggle-btn');
          if (toggle && toggle.classList.contains('off')) return;
          const textEl = titleEl.querySelector('span');
          const tagEl = titleEl.querySelector('.mutate-type');
          const label = clean(textEl ? textEl.textContent : titleEl.textContent);
          let tag = tagEl ? clean(tagEl.textContent).toLowerCase() : '';
          if (tag === 'explicit') tag = '';
          if (!label) return;
          const inputs = row.querySelectorAll('input.minmax');
          const min = inputs[0] ? inputs[0].value.trim() : '';
          const max = inputs[1] ? inputs[1].value.trim() : '';
          chips.push(domChip(label, min, max, '', tag));
        } else {
          const c = readFilterRow(row);
          if (c) chips.push(c);
        }
      });
    });
    return chips;
  }

  function fallbackName(q, p) {
    if (q) {
      const t = q.type && typeof q.type === 'object' ? q.type.option : q.type;
      const nm = q.name && (q.name.option || q.name);
      const s = [typeof nm === 'string' && nm, typeof t === 'string' && t, typeof q.term === 'string' && q.term].filter(Boolean).join(' ');
      if (s) return s;
    }
    return 'Search ' + p.id.slice(0, 8);
  }

  // ---------- Chip rendering ----------
  const expanded = new Set();
  // Old saves stored chips as text such as "Life >= 90"; turn them into the structured form.
  function normChip(c) {
    if (typeof c !== 'string') return c;
    let t = '', l = c;
    const tm = l.match(/^\((\w+)\)\s+(.*)$/);
    if (tm) { t = tm[1]; l = tm[2]; }
    let m;
    if ((m = l.match(/^(.*?) \u2265 (-?[\d.]+)$/))) return { l: m[1], t, min: m[2] };
    if ((m = l.match(/^(.*?) \u2264 (-?[\d.]+)$/))) return { l: m[1], t, max: m[2] };
    if ((m = l.match(/^(.*?) (-?[\d.]+)\u2013(-?[\d.]+)$/))) return { l: m[1], t, min: m[2], max: m[3] };
    if ((m = l.match(/^(.*?) = (-?[\d.]+)$/))) return { l: m[1], t, min: m[2], max: m[2] };
    if ((m = l.match(/^(.*?): (.+)$/))) return { l: m[1], t, o: m[2] };
    return { l, t };
  }
  function valEl(cls, tag, value) {
    const v = document.createElement('span'); v.className = 'pss-v ' + cls;
    if (tag) { const b = document.createElement('b'); b.textContent = tag; v.appendChild(b); }
    v.appendChild(document.createTextNode(value));
    return v;
  }
  function chipEl(c) {
    const el = document.createElement('div'); el.className = 'pss-chip';
    if (c.t) { const t = document.createElement('span'); t.className = 'pss-tag'; t.textContent = c.t; el.appendChild(t); }
    const l = document.createElement('span'); l.className = 'pss-lbl'; l.textContent = c.l; el.appendChild(l);
    const hasMin = c.min !== undefined, hasMax = c.max !== undefined;
    if (hasMin || hasMax || c.o) {
      const vals = document.createElement('span'); vals.className = 'pss-vals';
      if (c.o) vals.appendChild(valEl('eq', '', c.o));
      if (hasMin && hasMax && String(c.min) === String(c.max)) vals.appendChild(valEl('eq', '=', c.min));
      else {
        if (hasMin) vals.appendChild(valEl('min', 'MIN', c.min));
        if (hasMax) vals.appendChild(valEl('max', 'MAX', c.max));
      }
      el.appendChild(vals);
    }
    el.title = [c.t, c.l, hasMin ? 'min ' + c.min : '', hasMax ? 'max ' + c.max : '', c.o || ''].filter(Boolean).join(' ');
    return el;
  }

  // ---------- UI ----------
  const W = () => Math.min(Math.max(parseInt(GM_getValue(WIDTH_KEY, 340), 10) || 340, 260), 640);
  const css = `
  html{--pss-w:${W()}px}
  html.pss-open body{margin-right:var(--pss-w)!important}
  #pss{position:fixed;top:0;right:0;bottom:0;width:var(--pss-w);z-index:99999;background:#14100c;color:#d8cfc0;
    border-left:1px solid #5a4630;font:13px/1.4 "Segoe UI",system-ui,sans-serif;display:flex;flex-direction:column;box-shadow:-3px 0 14px #000b;box-sizing:border-box}
  #pss.collapsed{width:36px}
  #pss.collapsed .pss-hide{display:none!important}
  #pss.collapsed .pss-head{justify-content:center;padding:10px 0}
  #pss-resize{position:absolute;left:-3px;top:0;bottom:0;width:6px;cursor:ew-resize}
  #pss.collapsed #pss-resize{display:none}
  .pss-head{display:flex;align-items:center;gap:8px;padding:10px;background:#221a12;border-bottom:1px solid #5a4630}
  .pss-title{flex:1;font-weight:600;font-size:15px;color:#e8d3a0;letter-spacing:.3px}
  .pss-count{font-size:11px;color:#8a7658;background:#2e2418;border-radius:10px;padding:1px 8px}
  .pss-btn{background:#33281a;color:#e8dcc4;border:1px solid #5f4a32;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:12px}
  .pss-btn:hover{background:#4d3b27}
  .pss-icon{padding:2px 6px;line-height:1.2;opacity:.75}
  .pss-icon:hover{opacity:1}
  .pss-save{margin:10px;padding:9px;font-weight:600;font-size:13px;background:#2f4a29;border-color:#5f8a54}
  .pss-save:hover{background:#3c5e34}
  .pss-body{flex:1;overflow-y:auto;padding:0 8px 8px}
  .pss-item{display:flex;gap:6px;padding:8px;margin:6px 0;background:#201911;border:1px solid #3a2e21;border-left:3px solid #6b5438;border-radius:4px}
  .pss-item:hover{background:#271f15}
  .pss-item.current{border-left-color:#e0b860;background:#2e2417}
  .pss-item.dragover{box-shadow:0 -2px 0 #e0b860}
  .pss-handle{cursor:grab;color:#6f5d44;user-select:none;padding-top:2px}
  .pss-main{flex:1;min-width:0}
  .pss-name{font-size:15px;font-weight:600;color:#f0dcae;word-break:break-word;cursor:pointer}
  .pss-name:hover{text-decoration:underline}
  .pss-chips{display:flex;flex-direction:column;gap:3px;margin:6px 0 5px}
  .pss-chip{display:flex;align-items:center;gap:6px;padding:3px 6px;background:#2a2116;border:1px solid #44352a;border-radius:4px;font-size:12.5px;color:#e2d6bc;line-height:1.3}
  .pss-chip.more{color:#e0b860;border-color:#6b5438;cursor:pointer;justify-content:center;font-size:12px}
  .pss-lbl{flex:1;min-width:0;word-break:break-word}
  .pss-tag{flex:none;font-size:9.5px;text-transform:uppercase;letter-spacing:.4px;color:#b9a77d;background:#1a140d;border:1px solid #4a3b28;border-radius:3px;padding:0 4px}
  .pss-vals{flex:none;display:flex;gap:4px}
  .pss-v{font-size:13px;font-weight:700;border-radius:3px;padding:0 6px;border:1px solid;white-space:nowrap}
  .pss-v b{font-size:9px;font-weight:700;letter-spacing:.5px;margin-right:4px;opacity:.85}
  .pss-v.min{color:#a9dcff;background:#16303f;border-color:#2f6a8c}
  .pss-v.max{color:#ffc88a;background:#40290f;border-color:#8a5a22}
  .pss-v.eq{color:#f4e6b8;background:#3a2f17;border-color:#8c7432}
  .pss-meta{font-size:11px;color:#8a7658}
  .pss-actions{display:flex;flex-direction:column;gap:3px}
  .pss-edit{width:100%;box-sizing:border-box;background:#0d0a07;color:#fff;border:1px solid #c8a35a;border-radius:3px;padding:4px;font:inherit}
  .pss-foot{display:flex;gap:6px;padding:8px 10px;border-top:1px solid #5a4630}
  .pss-empty{padding:18px;color:#8a7658;text-align:center}`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);

  const root = document.createElement('div'); root.id = 'pss';
  root.innerHTML = `
    <div id="pss-resize"></div>
    <div class="pss-head">
      <button class="pss-btn" id="pss-toggle" title="Toggle sidebar">☰</button>
      <span class="pss-title pss-hide">Saved searches</span>
      <span class="pss-count pss-hide" id="pss-count"></span>
    </div>
    <button class="pss-btn pss-save pss-hide" id="pss-add">💾 Save current search</button>
    <div class="pss-body pss-hide" id="pss-list"></div>
    <div class="pss-foot pss-hide"><button class="pss-btn" id="pss-exp">Export</button><button class="pss-btn" id="pss-imp">Import</button></div>`;
  document.body.appendChild(root);

  function applyCollapsed(c) {
    root.classList.toggle('collapsed', c);
    document.documentElement.classList.add('pss-open');
    document.documentElement.style.setProperty('--pss-w', c ? '36px' : W() + 'px');
  }
  applyCollapsed(false); // always expanded on page load

  const listEl = root.querySelector('#pss-list');
  let dragId = null;

  function render() {
    const list = load(); const cur = parseUrl();
    root.querySelector('#pss-count').textContent = list.length || '';
    listEl.innerHTML = '';
    if (!list.length) { listEl.innerHTML = '<div class="pss-empty">No saved searches yet.<br>Run a search and press Save.</div>'; return; }
    list.forEach(s => {
      const name = s.name || s.title || 'Search';
      const chips = s.chips || [];
      const row = document.createElement('div');
      row.className = 'pss-item' + (cur && cur.id === s.id_search && cur.league === s.league ? ' current' : '');
      row.draggable = true;
      row.innerHTML = `<span class="pss-handle" title="Drag to reorder">⠿</span>
        <div class="pss-main">
          <div class="pss-name"></div>
          <div class="pss-chips"></div>
          <div class="pss-meta"></div>
        </div>
        <div class="pss-actions">
          <button class="pss-btn pss-icon" data-a="ren" title="Rename">✎</button>
          <button class="pss-btn pss-icon" data-a="del" title="Delete">✕</button>
        </div>`;
      const nameEl = row.querySelector('.pss-name');
      nameEl.textContent = name; nameEl.title = name;
      const chipBox = row.querySelector('.pss-chips');
      const shown = expanded.has(s.uid) ? chips : chips.slice(0, MAX_CHIPS);
      shown.forEach(raw => chipBox.appendChild(chipEl(normChip(raw))));
      if (chips.length > MAX_CHIPS) {
        const more = document.createElement('div'); more.className = 'pss-chip more';
        more.textContent = expanded.has(s.uid) ? 'Show less' : `+${chips.length - MAX_CHIPS} more`;
        more.onclick = () => { expanded.has(s.uid) ? expanded.delete(s.uid) : expanded.add(s.uid); render(); };
        chipBox.appendChild(more);
      }
      if (!chips.length) chipBox.remove();
      row.querySelector('.pss-meta').textContent = s.league;

      nameEl.onclick = () => { location.href = s.url; };
      row.querySelector('[data-a=del]').onclick = () => {
        if (confirm(`Delete "${name}"?`)) { store(load().filter(x => x.uid !== s.uid)); render(); }
      };
      row.querySelector('[data-a=ren]').onclick = () => startRename(row, s, name);
      row.ondragstart = e => { dragId = s.uid; e.dataTransfer.effectAllowed = 'move'; };
      row.ondragover = e => { e.preventDefault(); row.classList.add('dragover'); };
      row.ondragleave = () => row.classList.remove('dragover');
      row.ondrop = e => {
        e.preventDefault(); row.classList.remove('dragover');
        if (!dragId || dragId === s.uid) return;
        const arr = load();
        const [moved] = arr.splice(arr.findIndex(x => x.uid === dragId), 1);
        arr.splice(arr.findIndex(x => x.uid === s.uid), 0, moved);
        store(arr); dragId = null; render();
      };
      listEl.appendChild(row);
    });
  }

  function startRename(row, s, current) {
    const nameBox = row.querySelector('.pss-name');
    const input = document.createElement('input');
    input.className = 'pss-edit'; input.value = current;
    nameBox.replaceWith(input); input.focus(); input.select();
    let finished = false;
    const done = (save) => {
      if (finished) return; finished = true;
      if (save && input.value.trim()) {
        const arr = load(); const t = arr.find(x => x.uid === s.uid);
        if (t) { t.name = input.value.trim(); delete t.title; store(arr); }
      }
      render();
    };
    input.onkeydown = e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
    input.onblur = () => done(true);
  }

  root.querySelector('#pss-toggle').onclick = () => {
    applyCollapsed(!root.classList.contains('collapsed'));
  };

  root.querySelector('#pss-resize').onmousedown = (e) => {
    e.preventDefault();
    const move = (ev) => {
      const w = Math.min(Math.max(window.innerWidth - ev.clientX, 260), 640);
      document.documentElement.style.setProperty('--pss-w', w + 'px');
      GM_setValue(WIDTH_KEY, w);
    };
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  };

  root.querySelector('#pss-add').onclick = async () => {
    const p = parseUrl();
    if (!p) { alert('Run a search first so the page has a search URL, then save.'); return; }
    // No network where possible: PoE2 URLs embed the query; only fall back to the API if needed
    let q = await decodeEmbedded(p.id);
    let name = readItemName();
    if (!q && !name) q = await fetchQuery(p);
    if (!name) name = fallbackName(q, p);
    let chips = q ? await chipsFromQuery(q, p) : null;
    if (!chips) chips = readChips();
    const arr = load();
    arr.unshift({
      uid: uid(), id_search: p.id, name, chips,
      url: location.href, league: p.league, game: p.game, created: Date.now()
    });
    store(arr); render();
  };

  root.querySelector('#pss-exp').onclick = () => {
    const blob = new Blob([JSON.stringify(load(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'poe-saved-searches.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  root.querySelector('#pss-imp').onclick = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
    inp.onchange = async () => {
      try {
        const data = JSON.parse(await inp.files[0].text());
        if (!Array.isArray(data)) throw new Error('bad format');
        const have = new Set(load().map(x => x.uid));
        store(load().concat(data.filter(x => x && x.url && (x.name || x.title) && !have.has(x.uid))));
        render();
      } catch (e) { alert('Import failed: ' + e.message); }
    };
    inp.click();
  };

  // ---------- Migrate old saves (ugly "Search H4sI..." titles) ----------
  // Runs only for old-style saves, decodes locally (no search API call), tries each entry once.
  async function migrate() {
    const todo = load().filter(s => {
      const label = s.name || s.title || '';
      return /^Search(\s|$)/.test(label) && (!s.chips || !s.name) && s.id_search && !s.migTried;
    });
    if (!todo.length) return;
    const updates = {};
    for (const s of todo) {
      const p = { game: s.game, poe2: s.game === 'trade2' ? 'poe2/' : '', league: s.league, id: s.id_search };
      const q = await decodeEmbedded(s.id_search);
      const name = q ? fallbackName(q, p) : '';
      if (!q || /^Search(\s|$)/.test(name)) { updates[s.uid] = { tried: true }; continue; }
      const chips = await chipsFromQuery(q, p);
      updates[s.uid] = { name, chips: chips || [], tried: true };
    }
    const arr = load();
    arr.forEach(x => {
      const u = updates[x.uid];
      if (!u) return;
      x.migTried = true;
      if (u.name) { x.name = u.name; x.chips = u.chips; delete x.title; }
    });
    store(arr); render();
  }

  let last = location.href;
  setInterval(() => { if (location.href !== last) { last = location.href; render(); } }, 700);
  render();
  migrate();
})();
