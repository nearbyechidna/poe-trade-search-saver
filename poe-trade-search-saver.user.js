// ==UserScript==
// @name         PoE Trade Search Saver
// @namespace    eduardo.poe.searchsaver
// @version      22.0.0
// @homepageURL  https://github.com/nearbyechidna/poe-trade-search-saver
// @updateURL    https://raw.githubusercontent.com/nearbyechidna/poe-trade-search-saver/main/poe-trade-search-saver.user.js
// @downloadURL  https://raw.githubusercontent.com/nearbyechidna/poe-trade-search-saver/main/poe-trade-search-saver.user.js
// @description  Right sidebar to save, rename, reorder and delete pathofexile.com/trade searches (local storage)
// @match        https://www.pathofexile.com/trade/*
// @match        https://www.pathofexile.com/trade2/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_notification
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';
  const KEY = 'poe_saved_searches_v1';
  const WIDTH_KEY = 'poe_saver_width';
  const ACTIVE_KEY = 'poe_saver_active';
  const getActive = () => GM_getValue(ACTIVE_KEY, '');
  const setActive = (id) => GM_setValue(ACTIVE_KEY, id || '');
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

  async function decodeRaw(id) {
    if (!id.startsWith('H4sI') || typeof DecompressionStream === 'undefined') return null;
    try {
      let b64 = id.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return JSON.parse(await new Response(stream).text());
    } catch { return null; }
  }

  async function decodeEmbedded(id) {
    const json = await decodeRaw(id);
    return json ? (json.query || json) : null;
  }

  async function encodeEmbedded(obj) {
    const stream = new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream('gzip'));
    const buf = new Uint8Array(await new Response(stream).arrayBuffer());
    let bin = '';
    buf.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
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
    Object.entries(q.filters || {}).forEach(([gk, g]) => {
      if (!g || g.disabled) return;
      Object.entries(g.filters || {}).forEach(([id, v]) => chips.push(Object.assign(mk(fl[id] || id, v), { ref: ['f', gk, id] })));
    });
    (q.stats || []).forEach((group, gi) => {
      const grp = group.type === 'not' ? 'NOT' : group.type === 'count' ? 'Count' : '';
      (group.filters || []).forEach((f, fi) => {
        if (f.disabled) return;
        const e = st[f.id];
        const type = e && e.type && e.type !== 'explicit' ? e.type : '';
        chips.push(Object.assign(mk(e ? e.text : f.id, f.value, grp || type), { ref: ['s', gi, fi] }));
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

  // Name from the search itself: unique name and/or base type, or free text. '' when there is none.
  function fallbackName(q) {
    if (!q) return '';
    const t = q.type && typeof q.type === 'object' ? q.type.option : q.type;
    const nm = q.name && (q.name.option || q.name);
    return [typeof nm === 'string' && nm, typeof t === 'string' && t, typeof q.term === 'string' && q.term].filter(Boolean).join(' ');
  }

  // Readable title: item name/base, else the item category (e.g. "Helmet"), else "Any item".
  async function titleFor(q, p) {
    const direct = fallbackName(q);
    if (direct) return direct;
    const cat = queryCategory(q);
    if (cat) {
      const fd = await getData(p, 'filters');
      if (fd) {
        for (const g of fd) for (const f of (g.filters || [])) {
          if (f.id !== 'category') continue;
          const o = ((f.option && f.option.options) || []).find(x => x.id === cat);
          if (o && o.text) return o.text;
        }
      }
      const last = cat.split('.').pop().replace(/[_-]+/g, ' ');
      return last.charAt(0).toUpperCase() + last.slice(1);
    }
    return 'Any item';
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
  function valEl(cls, tag, value, onEdit) {
    const v = document.createElement('span'); v.className = 'pss-v ' + cls;
    if (tag) { const b = document.createElement('b'); b.textContent = tag; v.appendChild(b); }
    v.appendChild(document.createTextNode(value));
    if (onEdit) { v.classList.add('edit'); v.title = cls.includes('empty') ? 'Not set \u2014 click to set a value' : 'Click to change this value'; v.onclick = (e) => { e.stopPropagation(); onEdit(v); }; }
    return v;
  }
  function chipEl(c, s) {
    const el = document.createElement('div'); el.className = 'pss-chip';
    if (c.t) { const t = document.createElement('span'); t.className = 'pss-tag'; t.textContent = c.t; el.appendChild(t); }
    const l = document.createElement('span'); l.className = 'pss-lbl'; l.textContent = c.l; el.appendChild(l);
    const hasMin = c.min !== undefined, hasMax = c.max !== undefined;
    // numeric filters always show both MIN and MAX so either can be set or cleared from the sidebar
    const ranged = hasMin || hasMax || (!c.o && c.ref && c.ref[0] === 's' && c.l.includes('#'));
    if (ranged || c.o) {
      const vals = document.createElement('span'); vals.className = 'pss-vals';
      const ed = (which) => (node) => startValueEdit(node, s, c, which);
      if (c.o) vals.appendChild(valEl('eq', '', c.o));
      if (ranged) {
        vals.appendChild(valEl(hasMin ? 'min' : 'min empty', 'MIN', hasMin ? c.min : '\u2014', s && ed('min')));
        vals.appendChild(valEl(hasMax ? 'max' : 'max empty', 'MAX', hasMax ? c.max : '\u2014', s && ed('max')));
      }
      el.appendChild(vals);
    }
    el.title = [c.t, c.l, hasMin ? 'min ' + c.min : '', hasMax ? 'max ' + c.max : '', c.o || ''].filter(Boolean).join(' ');
    if (s) {
      const x = document.createElement('span'); x.className = 'pss-x'; x.textContent = '\u2715'; x.title = 'Remove this filter';
      x.onclick = (e) => { e.stopPropagation(); removeFilter(s, c); };
      el.appendChild(x);
    }
    return el;
  }

  // ---------- Edit a filter value from the sidebar ----------
  function startValueEdit(node, s, c, which) {
    const cur = (which === 'max' ? c.max : c.min);
    const curStr = cur === undefined || cur === null ? '' : String(cur);
    const row = node.closest('.pss-item'); if (row) row.draggable = false;
    const tag = node.querySelector('b');
    node.classList.remove('edit', 'empty'); node.onclick = null;
    node.textContent = '';
    if (tag) node.appendChild(tag);
    const input = document.createElement('input');
    input.className = 'pss-vin'; input.value = curStr; input.setAttribute('inputmode', 'decimal');
    input.style.width = Math.max(44, curStr.length * 9 + 22) + 'px';
    let done = false;
    const finish = async (save) => {
      if (done) return; done = true;
      const text = input.value.trim();
      if (save && text !== curStr) await saveValueEdit(s, c, which, text); else render();
    };
    // small button that empties the value (mousedown is cancelled so the input keeps focus and does not save first)
    const clr = document.createElement('span');
    clr.className = 'pss-vclear'; clr.textContent = '\u2715'; clr.title = 'Clear this value';
    clr.onmousedown = (e) => { e.preventDefault(); e.stopPropagation(); };
    clr.onclick = (e) => { e.stopPropagation(); input.value = ''; finish(true); };
    const sync = () => { clr.style.display = input.value.trim() === '' ? 'none' : ''; };
    input.oninput = sync; sync();
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); };
    input.onblur = () => finish(true);      // clicking outside saves too
    input.onclick = (e) => e.stopPropagation();
    node.appendChild(input); node.appendChild(clr);
    input.focus(); input.select();
  }

  async function readSavedQuery(s) {
    const raw = await decodeRaw(s.id_search);
    if (raw) return { q: raw.query || raw, raw };
    if (s.qcache) return { q: JSON.parse(JSON.stringify(s.qcache)) };
    const q = await fetchQuery({ game: s.game, poe2: s.game === 'trade2' ? 'poe2/' : '', league: s.league, id: s.id_search });
    return q ? { q } : null;
  }

  // Finds chip c inside saved search s, lets mutate(q, ref) change the query, then saves the search.
  async function mutateSavedFilter(s, c, mutate, okMsg) {
    const p = { game: s.game, poe2: s.game === 'trade2' ? 'poe2/' : '', league: s.league, id: s.id_search };
    const src = await readSavedQuery(s);
    if (!src) { alert('Could not read this saved search.'); render(); return; }
    const q = src.q;
    const chips = await chipsFromQuery(q, p);
    if (!chips) { alert('Could not load the filter list from the trade site. Try again in a moment.'); render(); return; }
    const same = (a) => a.l === c.l && (a.t || '') === (c.t || '');
    const lbl = (a) => a.l === c.l;
    const eqv = (x, y) => String(x) === String(y);
    const target = chips.find(a => same(a) && eqv(a.min, c.min) && eqv(a.max, c.max)) || chips.find(same) ||
      chips.find(a => lbl(a) && eqv(a.min, c.min) && eqv(a.max, c.max)) || chips.find(lbl);
    if (!target || !target.ref) { alert('Could not find that filter in the saved search.'); render(); return; }
    mutate(q, target.ref);
    const newChips = await chipsFromQuery(q, p);

    const arr = load(); const t = arr.find(x => x.uid === s.uid);
    if (!t) { render(); return; }
    if (src.raw) {
      const newId = await encodeEmbedded(src.raw);
      t.url = t.url.split(s.id_search).join(newId);
      t.id_search = newId;
    } else {
      const base = s.game === 'trade2' ? '/trade2/search/poe2/' : '/trade/search/';
      t.qcache = q;
      t.url = `${base}${encodeURIComponent(s.league)}?q=${encodeURIComponent(JSON.stringify({ query: q, sort: { price: 'asc' } }))}`;
    }
    t.chips = newChips || t.chips;
    delete t.price; delete t.priceFail;    // the old price no longer matches the search
    store(arr); render();
    setStatus(okMsg); setTimeout(() => setStatus(''), 2000);
  }

  async function saveValueEdit(s, c, which, text) {
    let num = null;
    if (text !== '') {
      num = Number(text.replace(',', '.'));
      if (!isFinite(num)) { alert('Enter a number (or leave it empty to remove the value).'); render(); return; }
    }
    await mutateSavedFilter(s, c, (q, ref) => {
      const [kind, i1, i2] = ref;
      let holder;
      if (kind === 'f') holder = q.filters[i1].filters[i2] = q.filters[i1].filters[i2] || {};
      else { const f = q.stats[i1].filters[i2]; holder = f.value = f.value || {}; }
      const set = (k) => { if (num === null) delete holder[k]; else holder[k] = num; };
      if (which === 'eq') { set('min'); set('max'); } else set(which);
    }, 'Saved');
  }

  async function removeFilter(s, c) {
    await mutateSavedFilter(s, c, (q, ref) => {
      const [kind, i1, i2] = ref;
      if (kind === 'f') {
        delete q.filters[i1].filters[i2];
        if (!Object.keys(q.filters[i1].filters).length) delete q.filters[i1];
      } else {
        q.stats[i1].filters.splice(i2, 1);
        if (!q.stats[i1].filters.length) q.stats.splice(i1, 1);
      }
    }, 'Filter removed');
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
  .pss-quick{margin:0 10px 10px;padding:7px;font-weight:600;font-size:13px;background:#2a3a52;border-color:#4f6f9c}
  .pss-quick:hover{background:#364b6b}
  .pss-choice{display:flex;gap:6px;margin:0 10px 10px}
  .pss-choice .pss-btn{flex:1;padding:6px}
  .pss-body{flex:1;overflow-y:auto;padding:0 8px 8px}
  .pss-item{display:flex;gap:6px;padding:8px;margin:6px 0;background:#201911;border:1px solid #3a2e21;border-left:3px solid #6b5438;border-radius:4px}
  .pss-item:hover{background:#271f15}
  .pss-item.active{border-color:#e0b860;border-left-width:5px;background:#33291a;box-shadow:0 0 0 1px #e0b86055,0 0 10px #e0b86033}
  .pss-item.active .pss-meta{color:#e0b860}
  .pss-item.active .pss-meta::after{content:'  \u25cf ACTIVE';font-weight:700;letter-spacing:.5px}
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
  .pss-x{flex:none;width:16px;text-align:center;font-size:11px;color:#d66;cursor:pointer;opacity:0;border-radius:3px}
  .pss-chip:hover .pss-x{opacity:.85}
  .pss-x:hover{opacity:1!important;background:#5a2020;color:#fff}
  .pss-v.empty{color:#8f7f64;background:#1b1610;border:1px dashed #5a4a36;font-weight:600}
  .pss-v.empty b{opacity:.7}
  .pss-v.edit{cursor:pointer}
  .pss-v.edit:hover{filter:brightness(1.3);box-shadow:0 0 0 1px #e0b86077}
  .pss-vin{width:56px;font:inherit;font-weight:700;background:#0d0a07;color:#fff;border:1px solid #c8a35a;border-radius:3px;padding:0 3px;outline:none}
  .pss-v.min{color:#a9dcff;background:#16303f;border-color:#2f6a8c}
  .pss-v.max{color:#ffc88a;background:#40290f;border-color:#8a5a22}
  .pss-v.eq{color:#f4e6b8;background:#3a2f17;border-color:#8c7432}
  .pss-price{display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 8px;margin:3px 0 0;cursor:pointer}
  .pss-bell.on{background:#5a4318;border-color:#e0b860;opacity:1}
  .pss-drop{color:#fff;background:#8a2a22;border:1px solid #d65a4a;border-radius:3px;padding:0 6px;font-size:12px;font-weight:700;cursor:pointer}
  .pss-drop:hover{background:#a8352b}
  .pss-watch{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:5px 0;padding:6px;background:#1b1610;border:1px solid #6b5438;border-radius:4px;font-size:12.5px}
  .pss-watch .pss-pct{width:48px;text-align:center}
  .pss-watch .pss-pct.bad{border-color:#d65a4a}
  .pss-vclear{margin-left:5px;font-size:10px;color:#ff9a8a;cursor:pointer;padding:0 2px;border-radius:3px}
  .pss-vclear:hover{background:#5a2020;color:#fff}
  .pss-spin{width:11px;height:11px;border:2px solid #6b5438;border-top-color:#f4d98a;border-radius:50%;animation:pssSpin .8s linear infinite;align-self:center;flex:none}
  @keyframes pssSpin{to{transform:rotate(360deg)}}
  .pss-price .pss-sub.slow{color:#e8a050}
  .pss-price b{color:#f4d98a;font-size:14.5px}
  .pss-price .pss-sub{color:#9a8662;font-size:11px}
  .pss-price:hover b{text-decoration:underline}
  .pss-status{flex:1;align-self:center;font-size:11px;color:#8a7658;text-align:right}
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
    <button class="pss-btn pss-quick pss-hide" id="pss-quick" title="Add common stat filters for the item in the current search">⚡ Quick insert filters</button>
    <div class="pss-body pss-hide" id="pss-list"></div>
    <div class="pss-foot pss-hide"><button class="pss-btn" id="pss-exp">Export</button><button class="pss-btn" id="pss-imp">Import</button><button class="pss-btn" id="pss-prices" title="Refresh all cheapest prices now">\u21bb Prices</button><span class="pss-status" id="pss-status"></span></div>`;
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
    const list = load(); const activeId = getActive();
    root.querySelector('#pss-count').textContent = list.length || '';
    listEl.innerHTML = '';
    if (!list.length) { listEl.innerHTML = '<div class="pss-empty">No saved searches yet.<br>Run a search and press Save.</div>'; return; }
    list.forEach(s => {
      const name = s.name || s.title || 'Search';
      const chips = s.chips || [];
      const row = document.createElement('div');
      row.className = 'pss-item' + (activeId && activeId === s.uid ? ' active' : '');
      row.draggable = true;
      row.dataset.uid = s.uid;
      row.innerHTML = `<span class="pss-handle" title="Drag to reorder">⠿</span>
        <div class="pss-main">
          <div class="pss-name"></div>
          <div class="pss-price"></div>
          <div class="pss-chips"></div>
          <div class="pss-meta"></div>
        </div>
        <div class="pss-actions">
          <button class="pss-btn pss-icon pss-bell" data-a="bell" title="Notify me when the price drops">🔔</button>
          <button class="pss-btn pss-icon" data-a="upd" title="Update with current search">\u27f3</button>
          <button class="pss-btn pss-icon" data-a="ren" title="Rename">✎</button>
          <button class="pss-btn pss-icon" data-a="del" title="Delete">✕</button>
        </div>`;
      const nameEl = row.querySelector('.pss-name');
      nameEl.textContent = name; nameEl.title = name;
      const chipBox = row.querySelector('.pss-chips');
      const shown = expanded.has(s.uid) ? chips : chips.slice(0, MAX_CHIPS);
      shown.forEach(raw => chipBox.appendChild(chipEl(normChip(raw), s)));
      if (chips.length > MAX_CHIPS) {
        const more = document.createElement('div'); more.className = 'pss-chip more';
        more.textContent = expanded.has(s.uid) ? 'Show less' : `+${chips.length - MAX_CHIPS} more`;
        more.onclick = () => { expanded.has(s.uid) ? expanded.delete(s.uid) : expanded.add(s.uid); render(); };
        chipBox.appendChild(more);
      }
      if (!chips.length) chipBox.remove();
      row.querySelector('.pss-meta').textContent = s.league;
      paintPrice(row, s);

      nameEl.onclick = () => {
        setActive(s.uid);
        if (s.alert) { const arr = load(); const t = arr.find(x => x.uid === s.uid); if (t) { delete t.alert; store(arr); } }
        location.href = s.url;
      };
      row.querySelector('[data-a=del]').onclick = () => {
        store(load().filter(x => x.uid !== s.uid)); if (getActive() === s.uid) setActive(''); render();
      };
      const bell = row.querySelector('[data-a=bell]');
      if (s.watch) { bell.classList.add('on'); bell.title = `Watching: alert on a ${s.watch.pct}% drop or more (click to change)`; }
      bell.onclick = () => openWatchPanel(row, s);
      row.querySelector('[data-a=upd]').onclick = () => updateSearch(s, name);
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

  async function captureCurrent() {
    const p = parseUrl();
    if (!p) { alert('Run a search first so the page has a search URL, then save.'); return null; }
    // No network where possible: PoE2 URLs embed the query; only fall back to the API if needed
    let q = await decodeEmbedded(p.id);
    let name = readItemName();
    if (!q && !name) q = await fetchQuery(p);
    if (!name) name = await titleFor(q, p);
    let chips = q ? await chipsFromQuery(q, p) : null;
    if (!chips) chips = readChips();
    return { id_search: p.id, name, chips, url: location.href, league: p.league, game: p.game };
  }

  root.querySelector('#pss-add').onclick = async () => {
    const cur = await captureCurrent();
    if (!cur) return;
    const arr = load();
    const entry = Object.assign({ uid: uid(), created: Date.now() }, cur);
    arr.unshift(entry);
    store(arr); setActive(entry.uid); render();
    refreshPrices(true, [entry.uid]);   // log the cheapest price right away
  };

  async function updateSearch(s, name) {
    if (!parseUrl()) { alert('Run a search first, then press update.'); return; }
    const cur = await captureCurrent();
    if (!cur) return;
    const arr = load(); const t = arr.find(x => x.uid === s.uid);
    if (!t) return;
    // keep the saved name (it may have been renamed), position and uid
    Object.assign(t, { id_search: cur.id_search, chips: cur.chips, url: cur.url, league: cur.league, game: cur.game, updated: Date.now() });
    delete t.migV2; delete t.price; delete t.alert;   // a different search: old price is not comparable
    store(arr); setActive(t.uid); render();
    refreshPrices(true, [t.uid]);
  }

  // ---------- Quick insert filters ----------
  // Edit this block to change what each button inserts.
  // kind: 'pseudo' | 'explicit' | 'implicit'. text must match the trade site wording (case-insensitive).
  // Local weapon mods are also tried with " (Local)" appended. min is optional. boots:true = only for boots.
  const QUICK_SETS = {
    armour: { label: 'armour', stats: [
      { kind: 'pseudo', text: '+#% total Elemental Resistance', min: 40 },
      { kind: 'pseudo', text: '+#% total to Fire Resistance' },
      { kind: 'pseudo', text: '+#% total to Cold Resistance' },
      { kind: 'pseudo', text: '+#% total to Lightning Resistance' },
      { kind: 'pseudo', text: '+#% total to Chaos Resistance' },
      { kind: 'pseudo', text: '#% increased Movement Speed', boots: true },
      { kind: 'pseudo', text: '+# total maximum Life' },
      { kind: 'pseudo', text: '+# total maximum Mana' }
    ] },
    ring: { label: 'ring', stats: [
      { kind: 'pseudo', text: '+#% total Elemental Resistance' },
      { kind: 'pseudo', text: '+#% total to Fire Resistance' },
      { kind: 'pseudo', text: '+#% total to Cold Resistance' },
      { kind: 'pseudo', text: '+#% total to Lightning Resistance' },
      { kind: 'pseudo', text: '+#% total to Chaos Resistance' },
      { kind: 'pseudo', text: '+# total maximum Life' },
      { kind: 'pseudo', text: '+# total maximum Mana' },
      { kind: 'explicit', text: '#% increased Cast Speed' },
      { kind: 'explicit', text: '#% increased Rarity of Items found' }
    ] },
    amulet: { label: 'amulet', stats: [
      { kind: 'pseudo', text: '+#% total Elemental Resistance' },
      { kind: 'pseudo', text: '+#% total to Chaos Resistance' },
      { kind: 'pseudo', text: '+# total maximum Life' },
      { kind: 'pseudo', text: '+# total maximum Mana' },
      { kind: 'explicit', text: '+# to Spirit' },
      { kind: 'explicit', text: '#% increased Rarity of Items found' }
    ] },
    weapon_attack: { label: 'attack weapon', stats: [
      // local: 'first' = prefer the "(Local)" version, fall back to the plain one; 'only' = local version only
      { kind: 'explicit', text: 'Adds # to # Physical Damage', local: 'first' },
      { kind: 'explicit', text: '#% increased Physical Damage', local: 'first' },
      { kind: 'explicit', text: '#% increased Attack Speed', local: 'only' },
      { kind: 'explicit', text: '#% increased Critical Hit Chance', local: 'first' },
      { kind: 'explicit', text: '# to Level of all Melee Skills', melee: true },
      { kind: 'explicit', text: '# to Level of all Projectile Skills', ranged: true }
    ] },
    weapon_spell: { label: 'spell weapon', stats: [
      { kind: 'explicit', text: '# to Level of all Spell Skills' },
      { kind: 'explicit', text: '#% increased Spell Damage' },
      { kind: 'explicit', text: '#% increased Cast Speed' },
      { kind: 'explicit', text: '#% increased Critical Hit Chance for Spells' }
    ] }
  };
  const norm = (t) => clean(t).toLowerCase();
  const key = (t) => norm(t).replace(/^\+/, '');   // ignore a leading '+' so '+# to X' and '# to X' match

  function queryCategory(q) {
    const f = q && q.filters && q.filters.type_filters && q.filters.type_filters.filters;
    const c = f && f.category && f.category.option;
    return typeof c === 'string' ? c.toLowerCase() : '';
  }

  const isSpellBase = (n) => /(wand|sceptre)$/i.test(n) || (/staff$/i.test(n) && !/quarterstaff$/i.test(n));

  // Returns { set, cat } where set is a QUICK_SETS key, 'weapon' (attack or spell unknown) or ''.
  async function detectKind(q, p) {
    const cat = queryCategory(q);
    if (cat) {
      if (cat.startsWith('armour')) return { set: 'armour', cat };
      if (cat.includes('ring')) return { set: 'ring', cat };
      if (cat.includes('amulet')) return { set: 'amulet', cat };
      if (cat.startsWith('weapon')) {
        if (/^weapon\.(wand|staff|sceptre|caster)$/.test(cat)) return { set: 'weapon_spell', cat };
        if (cat === 'weapon') return { set: 'weapon', cat };
        return { set: 'weapon_attack', cat };
      }
      return { set: '', cat };
    }
    const t = q && (typeof q.type === 'object' && q.type ? q.type.option : q.type);
    if (typeof t !== 'string' || !t) return { set: '', cat: '' };
    if (/\bring$/i.test(t)) return { set: 'ring', cat: '' };
    if (/\bamulet$/i.test(t)) return { set: 'amulet', cat: '' };
    if (isSpellBase(t)) return { set: 'weapon_spell', cat: '' };
    const items = await getData(p, 'items');
    if (!items) return { set: '', cat: '' };
    for (const g of items) {
      if (!(g.entries || []).some(e => e.type === t || e.text === t)) continue;
      const tag = (g.id || '') + ' ' + (g.label || '');
      if (/armou?r/i.test(tag)) return { set: 'armour', cat: '' };
      if (/weapon/i.test(tag)) return { set: 'weapon_attack', cat: '' };
    }
    return { set: '', cat: '' };
  }

  async function applySet(setKey, q, p, cat, ranged) {
    const set = QUICK_SETS[setKey];
    const sd = await getData(p, 'stats');
    if (!sd) { alert('Could not load the stat list from the trade site. Try again in a moment.'); return; }
    const byKey = {};
    sd.forEach(g => (g.entries || []).forEach(e => {
      const k = String(e.type || '').toLowerCase() + '|' + key(e.text);
      if (!byKey[k]) byKey[k] = e.id;
    }));
    const wantBoots = !cat || cat.includes('boots');
    q = JSON.parse(JSON.stringify(q));
    q.stats = q.stats || [];
    let group = q.stats.find(g => g.type === 'and');
    if (!group) { group = { type: 'and', filters: [] }; q.stats.unshift(group); }
    const have = new Set();
    q.stats.forEach(g => (g.filters || []).forEach(f => have.add(f.id)));
    const missing = [];
    set.stats.forEach(def => {
      if (def.boots && !wantBoots) return;
      if (def.melee && ranged) return;
      if (def.ranged && !ranged) return;
      const plain = byKey[def.kind + '|' + key(def.text)], local = byKey[def.kind + '|' + key(def.text) + ' (local)'];
      const id = def.local === 'only' ? local : def.local === 'first' ? (local || plain) : (plain || local);
      if (!id) { missing.push(def.text); return; }
      if (have.has(id)) return;
      have.add(id);
      group.filters.push({ id, disabled: true, value: def.min ? { min: def.min } : {} });  // start unticked; the user enables what they want
    });
    if (missing.length) alert('Some filters were not found on the trade site and were skipped:\n' + missing.join('\n'));
    const base = p.game === 'trade2' ? '/trade2/search/poe2/' : '/trade/search/';
    location.href = `${base}${encodeURIComponent(p.league)}?q=${encodeURIComponent(JSON.stringify({ query: q, sort: { price: 'asc' } }))}`;
  }

  async function quickInsert() {
    const old = root.querySelector('#pss-choice'); if (old) old.remove();
    const p = parseUrl();
    if (!p) { alert('Run a search first so the page has a search URL, then use quick insert.'); return; }
    const q = await fetchQuery(p);
    if (!q) { alert('Could not read the current search.'); return; }
    const { set, cat } = await detectKind(q, p);
    const bt = typeof q.type === 'object' && q.type ? q.type.option : q.type;
    const ranged = /bow/.test(cat) || /bow$/i.test(typeof bt === 'string' ? bt : '');
    if (set === 'weapon') {
      const box = document.createElement('div'); box.id = 'pss-choice'; box.className = 'pss-choice pss-hide';
      [['weapon_attack', 'Attack weapon'], ['weapon_spell', 'Spell weapon']].forEach(([k, label]) => {
        const b = document.createElement('button'); b.className = 'pss-btn'; b.textContent = label;
        b.onclick = () => applySet(k, q, p, cat, ranged);
        box.appendChild(b);
      });
      root.querySelector('#pss-quick').after(box);
      return;
    }
    if (!set) { alert('Quick insert does not recognise this item type (armour, rings, amulets and weapons are covered).'); return; }
    await applySet(set, q, p, cat, ranged);
  }

  root.querySelector('#pss-quick').onclick = quickInsert;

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
    const todo = load().filter(s => /^Search [\w-]{8}$/.test(s.name || s.title || '') && s.id_search && !s.migV2);
    if (!todo.length) return;
    const updates = {};
    for (const s of todo) {
      const p = { game: s.game, poe2: s.game === 'trade2' ? 'poe2/' : '', league: s.league, id: s.id_search };
      const q = await decodeEmbedded(s.id_search);
      if (!q) { updates[s.uid] = {}; continue; }
      const name = await titleFor(q, p);
      const chips = await chipsFromQuery(q, p);
      updates[s.uid] = { name, chips: chips || s.chips || [] };
    }
    const arr = load();
    arr.forEach(x => {
      const u = updates[x.uid];
      if (!u) return;
      x.migV2 = true;
      if (u.name) { x.name = u.name; x.chips = u.chips; delete x.title; }
    });
    store(arr); render();
  }

  // ---------- Price-drop notifications ----------
  const WATCH_TTL = 15 * 60 * 1000;   // watched searches are re-checked every 15 minutes

  function notify(title, text, url, tag, timeout) {
    const onclick = () => { if (url) window.open(url, '_blank'); };
    try {
      if (typeof GM_notification === 'function') { GM_notification({ title, text, tag, timeout: timeout || 0, onclick }); return; }
    } catch (e) { /* fall through */ }
    if ('Notification' in window && Notification.permission === 'granted') {
      const n = new Notification(title, { body: text, tag });
      n.onclick = () => { window.focus(); onclick(); };
    }
  }

  // Returns an alert object when the new price is a big enough drop from the previous one.
  function detectDrop(s, prev, cur) {
    if (!s.watch || !prev || !cur || prev.none || cur.none) return null;
    if (prev.currency !== cur.currency || !(prev.amount > 0)) return null;
    const pct = Math.round((prev.amount - cur.amount) / prev.amount * 100);
    if (pct < s.watch.pct) return null;
    return { from: prev.amount, to: cur.amount, currency: cur.currency, pct, total: cur.total, t: Date.now() };
  }

  function openWatchPanel(row, s) {
    const old = row.querySelector('.pss-watch');
    if (old) { old.remove(); return; }
    row.draggable = false;
    const box = document.createElement('div'); box.className = 'pss-watch';
    const mkBtn = (txt) => { const b = document.createElement('button'); b.className = 'pss-btn'; b.textContent = txt; return b; };
    const label = document.createElement('span'); label.textContent = 'Alert when price drops by';
    const input = document.createElement('input'); input.className = 'pss-vin pss-pct'; input.value = s.watch ? s.watch.pct : 50;
    input.setAttribute('inputmode', 'decimal');
    const pctSign = document.createElement('span'); pctSign.textContent = '%';
    const ok = mkBtn(s.watch ? 'Save' : 'Enable'), cancel = mkBtn('Cancel');
    box.append(label, input, pctSign, ok, cancel);
    if (s.watch) {
      const off = mkBtn('Turn off');
      off.onclick = () => {
        const arr = load(); const t = arr.find(x => x.uid === s.uid);
        if (t) { delete t.watch; delete t.alert; store(arr); }
        render();
      };
      box.appendChild(off);
    }
    const commit = () => {
      const n = Number(String(input.value).replace(',', '.'));
      if (!(n > 0 && n <= 100)) { input.classList.add('bad'); input.focus(); return; }
      const arr = load(); const t = arr.find(x => x.uid === s.uid);
      if (!t) return;
      const first = !t.watch;
      t.watch = { pct: n };
      store(arr); render();
      if (first) {
        if (typeof GM_notification !== 'function' && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
        notify('Price watch on', `${t.name || 'Search'}: alert on a ${n}% drop or more`, null, 'pss-on-' + t.uid, 5000);
        if (!t.price) refreshPrices(true, [t.uid]);   // get a starting price to compare against
      }
    };
    ok.onclick = commit;
    cancel.onclick = () => render();
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') commit(); if (e.key === 'Escape') render(); };
    row.querySelector('.pss-price').after(box);
    input.focus(); input.select();
  }

  // ---------- Cheapest price (kept gentle on the trade site) ----------
  // Each refresh costs 2 requests per search (search + fetch of the first result).
  const PRICE_TTL = 30 * 60 * 1000;          // a price counts as fresh for 30 minutes
  const PRICE_GAP = 7000;                    // pause between searches
  const PRICE_CHECK_EVERY = 5 * 60 * 1000;   // how often to look for stale prices (cheap, local)
  const BACKOFF_KEY = 'poe_saver_price_backoff';
  const LOCK_KEY = 'poe_saver_price_lock';
  const CUR_SHORT = { exalted: 'ex', divine: 'div', chaos: 'chaos', mirror: 'mirror', annul: 'annul', regal: 'regal', alch: 'alch', vaal: 'vaal' };
  const DUR_KEY = 'poe_saver_price_ms';
  const loading = new Map();   // uid -> { start, active }   cards that are waiting for / running a price check
  const prio = [];             // uids requested while a run is already going
  let priceRun = false;
  // How long one check usually takes: median of the last 7 real checks, 3s until there is data.
  function expectedSec() {
    let a = []; try { a = JSON.parse(GM_getValue(DUR_KEY, '[]')); } catch { a = []; }
    if (!a.length) return 3;
    a.sort((x, y) => x - y);
    return Math.max(1, Math.round(a[Math.floor(a.length / 2)] / 1000));
  }
  function recordDuration(ms) {
    let a = []; try { a = JSON.parse(GM_getValue(DUR_KEY, '[]')); } catch { a = []; }
    a.push(ms); GM_setValue(DUR_KEY, JSON.stringify(a.slice(-7)));
  }
  function loadText(uid) {
    const ld = loading.get(uid); if (!ld) return '';
    const sec = Math.floor((Date.now() - ld.start) / 1000);
    return ld.active ? `${sec}s / ~${expectedSec()}s` : `${sec}s in queue`;
  }
  function tickLoading() {
    listEl.querySelectorAll('.pss-load-t').forEach(el => {
      const ld = loading.get(el.dataset.uid); if (!ld) return;
      el.textContent = loadText(el.dataset.uid);
      el.classList.toggle('slow', ld.active && (Date.now() - ld.start) / 1000 > expectedSec() * 2 + 2);
    });
  }
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const setStatus = (t) => { const el = root.querySelector('#pss-status'); if (el) el.textContent = t || ''; };

  function ageText(t) {
    const m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return m + 'm ago';
    const h = Math.floor(m / 60);
    return h < 48 ? h + 'h ago' : Math.floor(h / 24) + 'd ago';
  }

  function paintPrice(row, s) {
    const el = row.querySelector('.pss-price');
    if (!el) return;
    el.innerHTML = '';
    el.style.cursor = '';
    const ld = loading.get(s.uid);
    if (ld) {
      const sp = document.createElement('span'); sp.className = 'pss-spin';
      const lb = document.createElement('b'); lb.textContent = ld.active ? 'Checking\u2026' : 'Queued\u2026';
      const lt = document.createElement('span'); lt.className = 'pss-sub pss-load-t'; lt.dataset.uid = s.uid; lt.textContent = loadText(s.uid);
      el.title = ld.active ? 'Checking the cheapest price. The number after the slash is how long this usually takes' : 'Waiting for the checks ahead of it';
      el.onclick = null; el.style.cursor = 'progress';
      el.append(sp, lb, lt);
      return;
    }
    el.title = 'Click to refresh this price';
    el.onclick = () => refreshPrices(true, [s.uid]);
    const pr = s.price;
    const main = document.createElement('b');
    const sub = document.createElement('span'); sub.className = 'pss-sub';
    if (!pr) { main.textContent = '\u2014'; sub.textContent = 'price not checked yet'; }
    else if (pr.none) { main.textContent = 'No listings'; sub.textContent = ageText(pr.t); }
    else {
      main.textContent = `${pr.amount} ${CUR_SHORT[pr.currency] || pr.currency}`;
      sub.textContent = `${pr.total != null ? pr.total + ' listed \u00b7 ' : ''}${ageText(pr.t)}`;
    }
    el.appendChild(main); el.appendChild(sub);
    if (s.alert) {
      const d = document.createElement('span'); d.className = 'pss-drop';
      const cu = CUR_SHORT[s.alert.currency] || s.alert.currency;
      d.textContent = `\u25bc ${s.alert.from} \u2192 ${s.alert.to} ${cu} (\u2212${s.alert.pct}%)`;
      d.title = 'Price dropped ' + ageText(s.alert.t) + '. Click to dismiss';
      d.onclick = (e) => {
        e.stopPropagation();
        const arr = load(); const t = arr.find(x => x.uid === s.uid);
        if (t) { delete t.alert; store(arr); }
        render();
      };
      el.appendChild(d);
    }
  }

  function repaintPrices() {
    const list = load();
    listEl.querySelectorAll('.pss-item').forEach(row => {
      const s = list.find(x => x.uid === row.dataset.uid);
      if (s) paintPrice(row, s);
    });
  }

  // One API call. Honours the site's rate-limit headers: slows down near the limit, stops on a 429.
  async function api(url, opts) {
    const res = await fetch(url, Object.assign({ credentials: 'same-origin' }, opts));
    if (res.status === 429) {
      const ra = (parseInt(res.headers.get('retry-after'), 10) || 60) + 5;
      GM_setValue(BACKOFF_KEY, Date.now() + ra * 1000);
      throw new Error('limited');
    }
    let wait = 0;
    (res.headers.get('x-rate-limit-rules') || '').split(',').filter(Boolean).forEach(rule => {
      const lim = (res.headers.get('x-rate-limit-' + rule) || '').split(',');
      const st = (res.headers.get('x-rate-limit-' + rule + '-state') || '').split(',');
      lim.forEach((l, i) => {
        const [max, per] = l.split(':').map(Number);
        const hits = Number((st[i] || '').split(':')[0]);
        if (max && hits >= max - 2) wait = Math.max(wait, (per + 1) * 1000);
      });
    });
    if (wait) await sleep(Math.min(wait, 90000));
    return res;
  }

  // Returns {price} on success, {fail:true} when it could not be read. May throw 'limited'.
  async function fetchPrice(s) {
    const g = s.game, rp = g === 'trade2' ? 'poe2/' : '';
    const L = encodeURIComponent(s.league);
    let q = await decodeEmbedded(s.id_search), cached = null;
    if (!q && s.qcache) q = s.qcache;
    if (!q) {
      const r = await api(`/api/${g}/search/${rp}${L}/${s.id_search}`);
      if (!r.ok) return { fail: true };
      q = (await r.json()).query;
      if (!q) return { fail: true };
      cached = q;
      await sleep(1500);
    }
    const sr = await api(`/api/${g}/search/${rp}${L}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: q, sort: { price: 'asc' } })
    });
    if (!sr.ok) return { fail: true };
    const sj = await sr.json();
    const t = Date.now();
    if (!sj.result || !sj.result.length) return { price: { none: true, total: 0, t }, cached };
    await sleep(600);
    const fr = await api(`/api/${g}/fetch/${sj.result[0]}?query=${sj.id}${g === 'trade2' ? '&realm=poe2' : ''}`);
    if (!fr.ok) return { fail: true };
    const fj = await fr.json();
    const pr = fj.result && fj.result[0] && fj.result[0].listing && fj.result[0].listing.price;
    if (!pr) return { price: { none: true, total: sj.total, t }, cached };
    return { price: { amount: pr.amount, currency: pr.currency, total: sj.total, t }, cached };
  }

  // Refreshes stale prices one search at a time. Only one tab runs at a time.
  // `only` = specific searches (a click or a fresh save); they jump the queue if a run is already going.
  async function refreshPrices(force, only) {
    if (only) { only.forEach(u => loading.set(u, { start: Date.now(), active: false })); repaintPrices(); }
    const giveUp = (msg) => {
      if (only) { only.forEach(u => loading.delete(u)); repaintPrices(); }
      if (msg) setStatus(msg);
    };
    if (priceRun) { if (only) prio.push(...only); return; }
    const backoff = parseInt(GM_getValue(BACKOFF_KEY, 0), 10) || 0;
    if (Date.now() < backoff) { giveUp(`Rate limited, retry in ${Math.ceil((backoff - Date.now()) / 60000)}m`); return; }
    if (Date.now() - (parseInt(GM_getValue(LOCK_KEY, 0), 10) || 0) < 60000) { giveUp(only ? 'Another tab is updating prices' : ''); return; }
    const now = Date.now();
    const todo = load()
      .filter(s => s.id_search && (only ? only.includes(s.uid) : (force || (
        (!s.price || now - s.price.t > (s.watch ? WATCH_TTL : PRICE_TTL)) &&
        now - (s.priceFail || 0) > 6 * 3600 * 1000 &&
        (s.watch || document.visibilityState === 'visible')   // a hidden tab only checks watched searches
      ))))
      .sort((a, b) => (b.watch ? 1 : 0) - (a.watch ? 1 : 0) || ((a.price && a.price.t) || 0) - ((b.price && b.price.t) || 0));
    if (!todo.length) { giveUp(force ? 'Prices are up to date' : ''); if (force) setTimeout(() => setStatus(''), 3000); return; }
    priceRun = true;
    let i = 0;
    try {
      while (true) {
        if (prio.length) {   // searches requested during this run go next
          const ids = prio.splice(0);
          const extra = load().filter(x => ids.includes(x.uid) && !todo.slice(i).some(y => y.uid === x.uid));
          todo.splice(i, 0, ...extra);
        }
        if (i >= todo.length) break;
        const s = todo[i++];
        GM_setValue(LOCK_KEY, Date.now());
        setStatus(`Updating prices ${i}/${todo.length}`);
        loading.set(s.uid, { start: Date.now(), active: true }); repaintPrices();
        const t0 = Date.now();
        let r;
        try { r = await fetchPrice(s); } finally { loading.delete(s.uid); }
        if (r && r.price) {
          recordDuration(Date.now() - t0);
          const arr = load(); const t = arr.find(x => x.uid === s.uid);
          if (t) {
            const drop = detectDrop(t, t.price, r.price);
            t.price = r.price; delete t.priceFail; if (r.cached) t.qcache = r.cached;
            if (drop) {
              t.alert = drop;
              notify('Price drop: ' + (t.name || 'Search'),
                `${drop.from} \u2192 ${drop.to} ${CUR_SHORT[drop.currency] || drop.currency} (\u2212${drop.pct}%)${drop.total != null ? ', ' + drop.total + ' listed' : ''}`,
                t.url, 'pss-drop-' + t.uid, 0);
            }
            store(arr);
          }
        } else if (r && r.fail) {
          const arr = load(); const t = arr.find(x => x.uid === s.uid);
          if (t) { t.priceFail = Date.now(); store(arr); }   // do not retry this one for 6 hours
        }
        repaintPrices();
        if (i < todo.length || prio.length) await sleep(PRICE_GAP);
      }
      setStatus('');
    } catch (e) {
      const b = parseInt(GM_getValue(BACKOFF_KEY, 0), 10) || 0;
      setStatus(e && e.message === 'limited' ? `Rate limited, paused ${Math.ceil((b - Date.now()) / 60000)}m` : 'Price update failed');
    } finally {
      priceRun = false; GM_setValue(LOCK_KEY, 0);
      loading.clear(); prio.length = 0; repaintPrices();
    }
  }

  root.querySelector('#pss-prices').onclick = () => refreshPrices(true);
  setTimeout(() => refreshPrices(false), 4000);
  setInterval(() => refreshPrices(false), PRICE_CHECK_EVERY);
  setInterval(repaintPrices, 60000);
  setInterval(tickLoading, 250);

  // Open the filters panel (and its stat filter group) as soon as the page loads.
  function expandFilters() {
    const clicks = new Map();
    let tries = 0, stable = 0;
    const tick = () => {
      tries++;
      let open = true;
      // 1) the whole filters panel ("Show Filters" / "Hide Filters")
      const btn = document.querySelector('.toggle-search-btn');
      if (btn && /show/i.test(btn.textContent)) { btn.click(); open = false; }
      // 2) the stat filter group(s) inside the panel
      const groups = document.querySelectorAll('.search-advanced-pane.brown .filter-group');
      if (!groups.length) open = false;
      groups.forEach(g => {
        if (g.classList.contains('expanded')) return;
        open = false;
        const n = clicks.get(g) || 0;
        if (n >= 4) return;
        clicks.set(g, n + 1);
        const target = n % 2 === 0
          ? g.querySelector('.filter-group-header .filter-title-clickable')
          : g.querySelector('.filter-group-header');
        if (target) target.click();
      });
      // keep watching a little after it opens, in case the page re-renders and collapses it again
      stable = open ? stable + 1 : 0;
      if (stable >= 6 || tries > 60) clearInterval(timer);
    };
    const timer = setInterval(tick, 250);
    tick();
  }

  let last = location.href;
  setInterval(() => { if (location.href !== last) { last = location.href; render(); } }, 700);
  render();
  migrate();
  expandFilters();
})();
