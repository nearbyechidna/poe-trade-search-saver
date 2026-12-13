# AGENTS.md

Tampermonkey userscript that adds a right sidebar to `pathofexile.com/trade` and `/trade2` for saving, editing and re-ordering trade searches and tracking the cheapest listing. Distributed straight from `main`; nothing is built or tested by tooling.

## Layout
- `poe-trade-search-saver.user.js` — the entire product: one IIFE with the UserScript metadata header, one injected CSS string, the DOM UI and the API calls. No modules, bundler, `package.json`, tests or CI.
- `README.md` — user-facing install/feature notes. Update it when behavior or the install link changes.

## README vs code (re-checked at commit `89ccc21`, script v31.0.0)
The README drift noted at v22.0.0 is resolved in v31.0.0: folders + share codes (`PSS1.` + gzip), live drag ghost, Ctrl+click to update a card, the buyout price block with currency, and the English / Portuguese (pt-BR) UI with flag switcher all exist. Releases are cut per shipped version on GitHub (tag `vNN`; v31 exists as tag `Live`, v33 as tag `v33`); the README's Releases link points there. Create new ones with `gh release create vNN --title vNN --notes-file <file> --target main` after pushing.

## Shipping = committing to main
- The install/update URL is the raw file on `main`, so every push to `main` reaches users.
- After every shipped code change, regenerate the copy page (one self-contained HTML file, full script in a textarea, "Copy full script" button; untracked, never committed) and open it in the in-app browser tab for the user, leaving the tab open. The user copies from there instead of pasting code out of chat.
- Tampermonkey updates only when `@version` in the metadata header increases. Versions are a single counting integer (33, 34, 35, ...), not semver; the in-sidebar header shows the same number. Bump it in the same commit as any user-visible change. History uses `vNN: summary` commit subjects.
- There is no automated test path. Before pushing to `main`, do the manual pass below.

## Manual verification
1. Install the edited file in Tampermonkey (or a throwaway copy with your own `@updateURL`).
2. Open a real search: `/trade2/search/poe2/<league>/<id>` and one PoE1 `/trade/search/<league>/<id>`.
3. Check: sidebar renders and auto-opens the filters panel; Save captures name/chips/price; chip MIN/MAX edit, clear, and remove all rewrite the saved URL and persist; drag reorder, rename, delete; export/import; click-to-refresh price; bell/watch panel; folder create/rename/delete, share code round-trip, card collapse bar, language toggle, and that every badge/✕/handle is reachable with Tab and activates on Enter.
4. The script never logs to the console — a clean console plus working UI is the only signal.

## Testing without the live site
`pathofexile.com` sits behind a Cloudflare bot check, so an agent-driven browser gets a `Just a moment...` page and never the trade UI. Don't fight it. Run the script in any page instead (this worked in the in-app browser):
1. `history.replaceState({}, '', '/trade2/search/poe2/Standard/<id>')` so `parseUrl()` matches; the origin doesn't matter.
2. Shim `GM_getValue` / `GM_setValue` / `GM_notification` (e.g. over `localStorage`) and `eval` the file fetched from the raw URL.
3. Mock only the network: wrap `window.fetch` for `/api/{game}/data/{filters,stats,items}`, `POST /api/{game}/search/...` and `/api/{game}/fetch/<hash>`. Return the site's shapes (`{result: [...]}`, `{id, result: [hash], total}`, `{result: [{listing: {price: {amount, currency}}}]}`) and the `x-rate-limit-*` headers.
4. Build a valid embedded ID with `CompressionStream('gzip')` + base64url — it starts `H4sI`; or serve 500s for `/api/**` to exercise the DOM-fallback `readChips` path (insert lookalike `.search-advanced-pane` markup).

This exercises capture/save, chip edit + re-encode, price paint, watch/drop detection and `migrate()` for real. Only the live site's actual markup and real rate limits stay unverified.

To test an *uncommitted* working copy, `python -m http.server 8123` in the repo root, open `http://127.0.0.1:8123/`, and fetch the script from `/poe-trade-search-saver.user.js` — a same-origin fetch, so no CORS. The raw.githubusercontent URL always serves `main`, so it tests the shipped version, not your edits.

Harness gotcha: almost every action triggers `render()`, which replaces the DOM. Re-query the row/chip on every step — holding an element across a `render()` gives stale results (detached nodes still fire their own handlers).

## Fixed in 31.1.0 (defects found at v22/v31 in the harness and confirmed live)
- Chip labels wrapped mid-word at the default 340 px (`"maximu m Life"`) and collapsed at narrow widths: `.pss-chip`/`.pss-hd`/`.pss-fbar`/`.pss-fhead` now `flex-wrap:wrap`, `.pss-lbl` is `flex:1 1 120px` with `word-break:normal`, and `.pss-vals`/`.pss-price` push right with `margin-left:auto`. Keep `word-break:normal` — `break-word` is what shredded the labels.
- Editable MIN/MAX badges, chip ✕, price, card name, the `+N more` toggle and the resize handle were mouse-only. They now carry `tabIndex`/`role`/`aria-label` and an Enter/Space handler; the resize handle responds to the arrow keys. Any new clickable span needs the same treatment.
- Select-type filters showed the raw option id (`weapon.bow`, `exalted`). `chipsFromQuery` now builds a `fo` map of `option id -> option text` and passes it to `mk`, so a min/max filter also keeps its currency/option text.

## On pathofexile2.com (v32.0.0)
- `pathofexile2.com` serves PoE2 at `/trade/search/poe2/<league>/<id>` — the *trade* game id, not trade2 — and its API is `/api/trade/...`, `/api/trade/search/poe2/...`, `/api/trade/data/...` (the `trade2` endpoints 404 there with an HTML page). So `game` alone cannot say "this is PoE2": `poe2Seg(s)` reads the stored `poe2` field (`'poe2/'` or `''`) and falls back to `game === 'trade2'` for entries saved before v32.
- Always build URLs with `urlBase(s)` and API paths with `poe2Seg(s)`. Never reintroduce `g === 'trade2' ? 'poe2/' : ''` outside that one fallback.
- The `@match` list needs both hosts; add `https://pathofexile2.com/trade/*` and `https://www.pathofexile2.com/trade/*` only (that host has no `/trade2/` route).
- Reference-data cache keys are `poe_saver_data_<game>[_poe2]_<kind>` so PoE2 data from `/api/trade/data/...` never overwrites `trade2` data.

## Non-obvious internals
- Persistence is `GM_getValue`/`GM_setValue`, not `localStorage` (the `@description` says "local storage"; the code doesn't use it). Keys: `poe_saved_searches_v1`, `poe_saver_width`, `poe_saver_active`, `poe_saver_data_<game>_<kind>`, `poe_saver_price_backoff`, `poe_saver_price_lock`, `poe_saver_price_ms`.
- Saved entry shape: `{uid, name, id_search, url, league, game, chips, qcache?, price?, hist?, priceFail?, watch?, alert?, migV2?, updated?, folder?}`. Folders live in the same array as `{uid, type:'folder', name}` and cards point at them with `folder: <uid>`. Chips are `{l, t?, min?, max?, o?, ref?}`, plus `{price, curId, cur}` for the buyout filter. Imported/shared chips have no `ref`, so `mutateSavedFilter` re-derives it by matching label/min/max against `chipsFromQuery`. Old saves store chips as strings (`"Life ≥ 90"`), handled by `normChip` and `migrate()`. Keep both paths working.
- Search IDs starting with `H4sI` are a gzipped base64url query embedded in the URL (`decodeRaw` / `encodeEmbedded`). Always try local decode first and fall back to `/api/{game}/search/...`. Editing a filter re-encodes a new ID and rewrites `url`/`id_search`, which is why `price` must be deleted afterwards.
- Rate limiting is the main hazard. `api()` reads the `x-rate-limit-*` headers, stores a backoff on 429, and `refreshPrices` serialises a single run across tabs via `LOCK_KEY`. One price costs 2 requests spaced by `PRICE_GAP` (7 s), cached 30 min, watched searches 15 min. Do not add per-card, hover or scroll requests.
- Price refresh order in `runPrices`: active search first (`getActive()`), then watched, then oldest price; the whole todo list is pre-marked queued so cards show Queued… up front, and the footer status shows `i/n · name · ~ETA left` with ETA = remaining × (PRICE_GAP + `expectedSec()`). Successful priced checks append `{a, c, t}` to `s.hist` (kept last 40) in the same store; the chart-button popover (`openHistPanel`) plots the last 20 points of the latest currency. Clear `hist` wherever `price` is deleted (value edit, Ctrl+click update).
- Copy-for-PoB buttons (`addCopyButtons`, PoE2 rows only via `.item-popup--poe2`): a body-wide MutationObserver (rAF-debounced) appends a site-styled `btn btn-xs btn-default pss-copy-btn` into each result row's `.btns`. Clicking builds PoB text from the row's `.item-popup` DOM (`poe2ItemText`): rarity from the popup modifier class, header lines, sections split on `.item-popup__separator`, mod text from `innerText` first line (drops tier tags and hidden bracket ranges), Requirements rewritten to `Level:`/`Str:`/`Dex:`/`Int:` lines, `~price` line dropped. Clipboard via `GM_setClipboard` first, `navigator.clipboard` fallback. Re-query the popup at click time — Vue may recycle row DOM.
- Filter labels come from the query JSON plus cached `/api/{game}/data/{filters,stats,items}` (24 h TTL, 10 min fail cooldown). DOM scraping (`readChips`) is only a fallback, and its selectors (`.search-advanced-pane`, `.filter-title`, `input.minmax`, `.toggle-search-btn`, `.multiselect__single`) mirror brittle site markup — don't change them without re-checking both trade sites.
- `QUICK_SETS` at the top of the quick-insert block is deliberately user-editable (`README` points at it). Stat `text` must match the trade site wording exactly; matching is case-insensitive with a leading `+` stripped.
- Card actions (bell/chart/update/rename/delete) sit in the meta row (`.pss-mrow`) at a uniform 28px square, with a `.pss-sep` before update and extra margin before delete; the row wraps below ~270px (`#pss.pss-narrow`, toggled by `setWidthPx`). The league is a flag icon (`.pss-meta`, full name in its tooltip) and the active search is a gold dot (`.pss-active-mark`, tooltip explains it) — no league/ACTIVE text in the row.
- Style: 2 spaces, single quotes, semicolons, `'use strict'` IIFE, English comments, `// ---------- section ----------` headers. All UI is scoped — `#pss` root, `pss-` class prefix, width through the `--pss-w` custom property.
- State classes on our own elements must also be prefixed (`pss-loading`, `pss-active`, `pss-closed`, `pss-collapsed`, `pss-v-empty`, `pss-v-edit`, `pss-eq`, `pss-min`/`pss-max`, `pss-more`, `pss-on`, `pss-bad`, `pss-slow`, `pss-emptyfolder`, `pss-dragover`). The trade site's global CSS defines bare `.loading` (200px tall + spinner gif), `.active`, `.more`, etc., and any bare class on our element inherits the site's rule — that is what stretched the price cell to 200px in v32.0.1. The only bare class names allowed are reads of the site's own DOM (`off`, `filter-padded`, `expanded`). Badge modifiers are `pss-v-empty`/`pss-v-edit` specifically because bare `.pss-edit` (the rename input) and `.pss-empty` (the empty-list message) already existed in our own CSS and inflated the badges to inconsistent heights. Badge padding is uniform (8px vertical) across min/max/type, empty badges dim via opacity .6. Save/Quick-insert sit in one `.pss-save-row` (stacked under `#pss.pss-narrow`); the quick-insert choice box inserts after that row, not after the button. The card list scrollbar is thin/gold via `scrollbar-width` plus a `@supports not` webkit fallback.
- The UI is intentionally hard-coded dark (PoE palette hex values) to sit inside the site, with no `prefers-color-scheme` variant. Don't add a light theme or design tokens here.
