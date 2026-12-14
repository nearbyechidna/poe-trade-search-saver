// ==UserScript==
// @name         PoE Trade Search Saver
// @namespace    eduardo.poe.searchsaver
// @version      45
// @homepageURL  https://github.com/nearbyechidna/poe-trade-search-saver
// @updateURL    https://raw.githubusercontent.com/nearbyechidna/poe-trade-search-saver/main/poe-trade-search-saver.user.js
// @downloadURL  https://raw.githubusercontent.com/nearbyechidna/poe-trade-search-saver/main/poe-trade-search-saver.user.js
// @description  Right sidebar to save, rename, reorder and delete pathofexile.com/trade and pathofexile2.com/trade searches (local storage)
// @match        https://www.pathofexile.com/trade/*
// @match        https://www.pathofexile.com/trade2/*
// @match        https://pathofexile2.com/trade/*
// @match        https://www.pathofexile2.com/trade/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_notification
// @grant        GM_setClipboard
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

  // ---------- Language (interface only: buttons and tooltips; filter names and other game terms stay in English) ----------
  const LANG_KEY = 'poe_saver_lang';
  const plural = (n, one, many) => (n === 1 ? one : many);
  const STR = {
    en: {
      toggle: 'Toggle sidebar', title: 'Saved searches', save: '\u{1F4BE} Save search', saveTip: 'Save the current search',
      quick: '\u26A1 Quick insert', quickTip: 'Add common stat filters for the item in the current search',
      newFolder: '\u{1F4C1} New folder', newFolderTip: 'Create an empty folder', newFolderName: 'New folder', sharedFolderName: 'Shared folder', folder: 'Folder',
      impFolder: '\u{1F4E5} Import shared folder', impFolderTip: 'Import a folder that someone shared with you',
      collapseAll: '\u229F Collapse folders', expandAll: '\u229E Expand folders', foldAllTip: 'Collapse or expand all folders',
      exp: '\u2B07', expTip: 'Export all searches as a JSON file', expLabel: 'Export all searches',
      imp: '\u2B06', impTip: 'Import searches from a JSON file', impLabel: 'Import all searches',
      clearAll: '\u{1F5D1}', clearAllTip: 'Clear all saved searches and folders', clearAllLabel: 'Clear all', clearAllConfirm: (n) => `Permanently remove all ${n} saved searches and folders? This cannot be undone.`, clearAllDone: 'All saved searches cleared.', clearAllEmpty: 'There are no saved searches or folders to clear.',
      expLabel: 'Export all searches', impLabel: 'Import all searches',
      dealNotifyEnable: 'Enable Buy alerts', dealNotifyDisable: 'Turn off Buy alerts',
      dealNotifyCadence: 'Searches with Buy alerts are checked about once a minute while the trade tab is open.',
      prices: '\u21BB Prices', pricesTip: 'Refresh all cheapest prices now',
      langEn: 'English', langPt: 'Portugu\u00EAs (Brasil)',
      resize: 'Resize sidebar', resizeTip: 'Drag, or press the arrow keys, to resize',
      drag: 'Drag to reorder', emptyList: 'No saved searches yet.<br>Run a search and press Save.',
      bell: 'Notify me when the price drops', bellOn: (p) => `Watching: alert on a ${p}% drop or more (click to change)`, bellOnShort: 'on',
      upd: 'Update this saved search with the current search (or Ctrl+click the card)', ren: 'Rename', del: 'Delete this saved search',
      show: 'Show', hide: 'Hide', barShowTip: 'Click to show the filters and buyout price', barHideTip: 'Click to hide the filters',
      nFilters: (n) => `${n} ${plural(n, 'filter', 'filters')}`, noFilters: 'No filters', anyCur: 'any currency', anyCurrency: 'Any currency', unknownCur: 'Unknown currency',
      showLess: 'Show less', more: (n) => `+${n} more`,
      notSet: 'Not set \u2014 click to set a value', changeVal: 'Click to change this value', rmFilter: 'Remove this filter', rmBuy: 'Remove the buyout price filter', clearVal: 'Clear this value',
      buyTip: (cur, min, max) => `Buyout price: ${cur}${min !== undefined ? ', min ' + min : ''}${max !== undefined ? ', max ' + max : ''}`,
      buyIn: 'Buyout price in',
      share: '\u2934 Share', copied: 'Copied \u2713', shareTip: 'Copy a code that other people can import', renFolder: 'Rename folder', delFolder: 'Delete folder (the searches are kept)',
      folderEmpty: 'Drag saved searches here', folderIsEmpty: 'This folder is empty',
      codeCopied: (n) => `Code copied: ${n} ${plural(n, 'search', 'searches')}`, copyPrompt: 'Copy this share code:',
      notCode: 'This is not a shared folder code.', badCode: 'The code is damaged or incomplete.', noSearchesInCode: 'The folder in this code has no searches.',
      imported: (n) => `Imported ${n} ${plural(n, 'search', 'searches')}`, pasteCode: 'Paste a shared folder code here', impGo: 'Import folder', cancel: 'Cancel',
      saved: 'Saved', filterRemoved: 'Filter removed',
      aReadSaved: 'Could not read this saved search.', aFilterList: 'Could not load the filter list from the trade site. Try again in a moment.',
      aFindFilter: 'Could not find that filter in the saved search.', aNumber: 'Enter a number (or leave it empty to remove the value).',
      aRunFirstSave: 'Run a search first so the page has a search URL, then save.', aRunFirstUpd: 'Run a search first, then press update.',
      aStatList: 'Could not load the stat list from the trade site. Try again in a moment.', aSkipped: 'Some filters were not found on the trade site and were skipped:',
      aRunFirstQuick: 'Run a search first so the page has a search URL, then use quick insert.', aReadCurrent: 'Could not read the current search.',
      aQuickType: 'Quick insert does not recognise this item type (armour, rings, amulets and weapons are covered).',
      impFailed: 'Import failed: ', badFormat: 'bad format',
      watchLabel: 'Alert when price drops by', watchSave: 'Save', watchOff: 'Turn off', watchEnable: 'Enable', watchDisable: 'Turn off',
      nWatchOn: 'Price watch on', nWatchText: (name, p) => `${name}: alert on a ${p}% drop or more`, nDrop: 'Price drop: ',
      nDropText: (f, t, c, p, total) => `${f} \u2192 ${t} ${c} (\u2212${p}%)${total != null ? ', ' + total + ' listed' : ''}`,
      checking: 'Checking\u2026', queued: 'Queued\u2026', inQueue: (s) => `${s}s in queue`,
      checkingTip: 'Checking the cheapest price. The number after the slash is how long this usually takes', queuedTip: 'Waiting for the checks ahead of it',
      refreshTip: 'Click to refresh this price', notChecked: 'price not checked yet', noListings: 'No listings', listed: (n) => `${n} listed`,
      dropTip: (age) => `Price dropped ${age}. Click to dismiss`,
      justNow: 'just now', minAgo: (m) => `${m}m ago`, hAgo: (h) => `${h}h ago`, dAgo: (d) => `${d}d ago`,
      otherTab: 'Another tab is updating prices', upToDate: 'Prices are up to date', updating: (i, n) => `Updating prices ${i}/${n}`, etaLeft: (t) => `~${t} left`,
      activeTitle: 'Active search \u2014 the one open in this tab', histTip: 'Price history', histTitle: 'Price history \u2014 last 20 checks',
      histEmpty: 'No price history yet. Every price check records a point here.',
      histStats: (min, max, cur, n) => `Low ${min} ${cur} · High ${max} ${cur} · ${n} ${plural(n, 'check', 'checks')}`,
      histLast: (age) => `latest ${age}`, copyItem: 'Copy for PoB',
      buyTip2: 'Buy now: Travel to Hideout if an offer at this price allows it, otherwise whisper an online seller', buyAction: 'Buy', travelTip: 'Travel to the hideout', whisperTip: 'Whisper online seller',
      buyBusy: 'Checking offers…', buyNoMatch: 'No matching-price offer is currently available.',
      buyPriceChanged: 'The cheapest price changed. Price refreshed; click Buy again to recheck.',
      buyTravelSent: 'Travel request sent.', buyInDemandSent: 'Item is in demand; travel request sent anyway.',
      buyWhisperSent: (name) => `Whisper sent to ${name}.`,
      buyTravelFailed: 'Could not travel to the seller.',
      buyExpired: 'Offer token expired. Refreshing price; click Buy again to recheck.',
      buyFailed: 'Could not complete the trade action. Refresh the price and try again.',
      dealNotify: 'Notify when Buy is available', dealNotifyOn: 'Buy availability notifications enabled.', dealNotifyOff: 'Buy availability notifications disabled.',
      dealNotifyDenied: 'Allow browser notifications to use this option.', dealNotifyUnsupported: 'This browser does not support notifications.',
      dealNotifyMarker: 'Buy', dealNotifyOnState: 'Buy-availability notifications on', watchOnState: 'Price-drop notifications on',
      watchPanelTitle: 'Price-drop notification', watchPanelSet: 'Set alert threshold', on: 'On', off: 'Off',
      watchEnable: 'Enable price-drop alerts', watchDisable: 'Turn off price-drop alerts',
      dealAvailableTitle: 'Buy offer available',
      dealAvailableText: (name, amount, cur) => `${name}: ${amount} ${cur} can be bought now. Open the saved search and click Buy.`,
      limitedRetry: (m) => `Rate limited, retry in ${m}m`, limitedPaused: (m) => `Rate limited, paused ${m}m`, updFailed: 'Price update failed'
    },
    pt: {
      toggle: 'Mostrar/ocultar a barra lateral', title: 'Buscas salvas', save: '\u{1F4BE} Salvar busca', saveTip: 'Salvar a busca atual',
      quick: '\u26A1 Inser\u00E7\u00E3o r\u00E1pida', quickTip: 'Adiciona filtros de atributos comuns para o item da busca atual',
      newFolder: '\u{1F4C1} Nova pasta', newFolderTip: 'Cria uma pasta vazia', newFolderName: 'Nova pasta', sharedFolderName: 'Pasta compartilhada', folder: 'Pasta',
      impFolder: '\u{1F4E5} Importar pasta compartilhada', impFolderTip: 'Importa uma pasta que algu\u00E9m compartilhou com voc\u00EA',
      collapseAll: '\u229F Recolher pastas', expandAll: '\u229E Expandir pastas', foldAllTip: 'Recolher ou expandir todas as pastas',
      exp: '\u2B07', expTip: 'Exportar todas as buscas como arquivo JSON', expLabel: 'Exportar todas as buscas',
      imp: '\u2B06', impTip: 'Importar buscas de um arquivo JSON', impLabel: 'Importar todas as buscas',
      clearAll: '\u{1F5D1}', clearAllTip: 'Limpar todas as buscas e pastas salvas', clearAllConfirm: (n) => `Excluir permanentemente ${n} buscas e pastas salvas? Esta ação não pode ser desfeita.`,
      clearAllLabel: 'Limpar todas', clearAllDone: 'Todas as buscas salvas foram removidas.', clearAllEmpty: 'Não há buscas ou pastas salvas para limpar.',
      expLabel: 'Exportar todas as buscas', impLabel: 'Importar todas as buscas',
      dealNotifyEnable: 'Ativar alertas de compra', dealNotifyDisable: 'Desativar alertas de compra',
      dealNotifyCadence: 'Buscas com alertas de compra são verificadas cerca de uma vez por minuto enquanto a aba de troca estiver aberta.',
      prices: '\u21BB Pre\u00E7os', pricesTip: 'Atualiza agora todos os pre\u00E7os mais baratos',
      langEn: 'English', langPt: 'Portugu\u00EAs (Brasil)',
      resize: 'Redimensionar a barra lateral', resizeTip: 'Arraste, ou use as setas do teclado, para redimensionar',
      drag: 'Arraste para reordenar', emptyList: 'Nenhuma busca salva ainda.<br>Fa\u00E7a uma busca e clique em Salvar.',
      bell: 'Avisar quando o pre\u00E7o cair', bellOn: (p) => `Monitorando: avisa em quedas de ${p}% ou mais (clique para alterar)`, bellOnShort: 'ligado',
      upd: 'Atualiza esta busca salva com a busca atual (ou Ctrl+clique no card)', ren: 'Renomear', del: 'Excluir esta busca salva',
      show: 'Mostrar', hide: 'Ocultar', barShowTip: 'Clique para mostrar os filtros e o buyout', barHideTip: 'Clique para ocultar os filtros',
      nFilters: (n) => `${n} ${plural(n, 'filtro', 'filtros')}`, noFilters: 'Sem filtros', anyCur: 'qualquer moeda', anyCurrency: 'Qualquer moeda', unknownCur: 'Moeda desconhecida',
      showLess: 'Mostrar menos', more: (n) => `+${n} mais`,
      notSet: 'N\u00E3o definido \u2014 clique para definir um valor', changeVal: 'Clique para alterar este valor', rmFilter: 'Remover este filtro', rmBuy: 'Remover o filtro de buyout', clearVal: 'Limpar este valor',
      buyTip: (cur, min, max) => `Buyout: ${cur}${min !== undefined ? ', m\u00EDn. ' + min : ''}${max !== undefined ? ', m\u00E1x. ' + max : ''}`,
      buyIn: 'Buyout em',
      share: '\u2934 Compartilhar', copied: 'Copiado \u2713', shareTip: 'Copia um c\u00F3digo que outras pessoas podem importar', renFolder: 'Renomear pasta', delFolder: 'Excluir pasta (as buscas s\u00E3o mantidas)',
      folderEmpty: 'Arraste buscas salvas para c\u00E1', folderIsEmpty: 'Esta pasta est\u00E1 vazia',
      codeCopied: (n) => `C\u00F3digo copiado: ${n} ${plural(n, 'busca', 'buscas')}`, copyPrompt: 'Copie este c\u00F3digo de compartilhamento:',
      notCode: 'Este n\u00E3o \u00E9 um c\u00F3digo de pasta compartilhada.', badCode: 'O c\u00F3digo est\u00E1 danificado ou incompleto.', noSearchesInCode: 'A pasta deste c\u00F3digo n\u00E3o tem buscas.',
      imported: (n) => `${n} ${plural(n, 'busca importada', 'buscas importadas')}`, pasteCode: 'Cole aqui o c\u00F3digo da pasta compartilhada', impGo: 'Importar pasta', cancel: 'Cancelar',
      saved: 'Salvo', filterRemoved: 'Filtro removido',
      aReadSaved: 'N\u00E3o foi poss\u00EDvel ler esta busca salva.', aFilterList: 'N\u00E3o foi poss\u00EDvel carregar a lista de filtros do site de com\u00E9rcio. Tente novamente em instantes.',
      aFindFilter: 'N\u00E3o foi poss\u00EDvel encontrar esse filtro na busca salva.', aNumber: 'Digite um n\u00FAmero (ou deixe vazio para remover o valor).',
      aRunFirstSave: 'Fa\u00E7a uma busca primeiro para que a p\u00E1gina tenha uma URL de busca e depois salve.', aRunFirstUpd: 'Fa\u00E7a uma busca primeiro e depois clique em atualizar.',
      aStatList: 'N\u00E3o foi poss\u00EDvel carregar a lista de atributos do site de com\u00E9rcio. Tente novamente em instantes.', aSkipped: 'Alguns filtros n\u00E3o foram encontrados no site de com\u00E9rcio e foram ignorados:',
      aRunFirstQuick: 'Fa\u00E7a uma busca primeiro para que a p\u00E1gina tenha uma URL de busca e depois use a inser\u00E7\u00E3o r\u00E1pida.', aReadCurrent: 'N\u00E3o foi poss\u00EDvel ler a busca atual.',
      aQuickType: 'A inser\u00E7\u00E3o r\u00E1pida n\u00E3o reconhece este tipo de item (armaduras, an\u00E9is, amuletos e armas s\u00E3o suportados).',
      impFailed: 'Falha ao importar: ', badFormat: 'formato inv\u00E1lido',
      watchLabel: 'Avisar se o pre\u00E7o cair em', watchSave: 'Salvar', watchOff: 'Desativar', watchEnable: 'Ativar', watchDisable: 'Desativar',
      nWatchOn: 'Monitoramento de pre\u00E7o ativado', nWatchText: (name, p) => `${name}: avisa em quedas de ${p}% ou mais`, nDrop: 'Queda de pre\u00E7o: ',
      nDropText: (f, t, c, p, total) => `${f} \u2192 ${t} ${c} (\u2212${p}%)${total != null ? ', ' + total + ' an\u00FAncios' : ''}`,
      checking: 'Verificando\u2026', queued: 'Na fila\u2026', inQueue: (s) => `${s}s na fila`,
      checkingTip: 'Verificando o menor pre\u00E7o. O n\u00FAmero depois da barra \u00E9 quanto tempo isso costuma levar', queuedTip: 'Aguardando as verifica\u00E7\u00F5es \u00E0 frente',
      refreshTip: 'Clique para atualizar este pre\u00E7o', notChecked: 'pre\u00E7o ainda n\u00E3o verificado', noListings: 'Sem an\u00FAncios', listed: (n) => `${n} ${plural(n, 'an\u00FAncio', 'an\u00FAncios')}`,
      dropTip: (age) => `O pre\u00E7o caiu ${age}. Clique para dispensar`,
      justNow: 'agora mesmo', minAgo: (m) => `h\u00E1 ${m} min`, hAgo: (h) => `h\u00E1 ${h} h`, dAgo: (d) => `h\u00E1 ${d} d`,
      otherTab: 'Outra aba est\u00E1 atualizando os pre\u00E7os', upToDate: 'Os pre\u00E7os est\u00E3o atualizados', updating: (i, n) => `Atualizando pre\u00E7os ${i}/${n}`, etaLeft: (t) => `~${t} restantes`,
      activeTitle: 'Busca ativa \u2014 a aberta nesta aba', histTip: 'Hist\u00F3rico de pre\u00E7os', histTitle: 'Hist\u00F3rico de pre\u00E7os \u2014 \u00FAltimas 20 verifica\u00E7\u00F5es',
      histEmpty: 'Sem hist\u00F3rico ainda. Cada verifica\u00E7\u00E3o de pre\u00E7o registra um ponto aqui.',
      histStats: (min, max, cur, n) => `M\u00EDn ${min} ${cur} · M\u00E1x ${max} ${cur} · ${n} ${plural(n, 'verifica\u00E7\u00E3o', 'verifica\u00E7\u00F5es')}`,
      histLast: (age) => `\u00FAltimo ${age}`, copyItem: 'Copiar p/ PoB',
      buyTip2: 'Comprar agora: Viajar para o Esconderijo se alguma oferta neste pre\u00E7o permitir, sen\u00E3o sussurrar para um vendedor online', buyAction: 'Comprar', travelTip: 'Viajar para o esconderijo', whisperTip: 'Sussurrar para o vendedor online',
      buyBusy: 'Verificando ofertas…', buyNoMatch: 'Nenhuma oferta disponível com esse preço.',
      buyPriceChanged: 'O menor preço mudou. Preço atualizado; clique em Comprar novamente para verificar.',
      buyTravelSent: 'Solicitação de viagem enviada.', buyInDemandSent: 'Item em alta demanda; solicitação de viagem enviada mesmo assim.',
      buyWhisperSent: (name) => `Mensagem enviada para ${name}.`,
      buyTravelFailed: 'Não foi possível viajar até o vendedor.',
      buyExpired: 'Token da oferta expirado. Atualizando preço; clique em Comprar novamente para verificar.',
      buyFailed: 'Não foi possível concluir a ação. Atualize o preço e tente novamente.',
      dealNotify: 'Avisar quando Comprar estiver disponível', dealNotifyOn: 'Notificações de ofertas disponíveis ativadas.', dealNotifyOff: 'Notificações de ofertas disponíveis desativadas.',
      dealNotifyDenied: 'Permita notificações no navegador para usar esta opção.', dealNotifyUnsupported: 'Este navegador não oferece suporte a notificações.',
      dealNotifyMarker: 'Compra', dealNotifyOnState: 'Notificações de ofertas disponíveis ativadas', watchOnState: 'Notificações de queda de preço ativadas',
      watchPanelTitle: 'Notificação de queda de preço', watchPanelSet: 'Definir limite do alerta',
      on: 'Ligado', off: 'Desligado',
      watchEnable: 'Ativar alertas de queda de preço', watchDisable: 'Desativar alertas de queda de preço',
      dealAvailableTitle: 'Oferta disponível para compra',
      dealAvailableText: (name, amount, cur) => `${name}: ${amount} ${cur} pode ser comprado agora. Abra a busca salva e clique em Comprar.`,
      limitedRetry: (m) => `Limite de requisi\u00E7\u00F5es, tente em ${m} min`, limitedPaused: (m) => `Limite de requisi\u00E7\u00F5es, pausado por ${m} min`, updFailed: 'Falha ao atualizar os pre\u00E7os'
    }
  };
  let LANG = GM_getValue(LANG_KEY, '');
  if (!STR[LANG]) LANG = /^pt/i.test(navigator.language || '') ? 'pt' : 'en';
  const T = (k, ...a) => { const v = (STR[LANG] && STR[LANG][k] !== undefined) ? STR[LANG][k] : STR.en[k]; return typeof v === 'function' ? v(...a) : v; };

  // ---------- URL / query ----------
  function parseUrl() {
    const m = location.pathname.match(/^\/(trade2?)\/search\/(?:(poe2)\/)?([^/]+)\/([^/]+)/);
    if (!m) return null;
    return { game: m[1], poe2: m[2] ? 'poe2/' : '', league: decodeURIComponent(m[3]), id: m[4] };
  }
  // pathofexile2.com serves PoE2 under /trade/search/poe2/..., pathofexile.com under /trade2/search/poe2/...,
  // so the "is this PoE2" bit cannot be guessed from the game id alone. Saved before v32 it has to be.
  const poe2Seg = (s) => (s.poe2 !== undefined ? s.poe2 : (s.game === 'trade2' ? 'poe2/' : ''));
  const urlBase = (s) => `/${s.game === 'trade2' ? 'trade2' : 'trade'}/search/${poe2Seg(s)}`;
  const onPoe2Host = () => /(^|\.)pathofexile2\.com$/i.test(location.hostname);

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
      const r = await fetch(`/api/${p.game}/search/${poe2Seg(p)}${encodeURIComponent(p.league)}/${p.id}`, { credentials: 'same-origin' });
      if (!r.ok) return null;
      return (await r.json()).query || null;
    } catch { return null; }
  }

  // ---------- Chips from query (preferred), with cached lookups ----------
  const DATA_TTL = 24 * 3600 * 1000;      // reference data cached for 24h
  const FAIL_COOLDOWN = 10 * 60 * 1000;   // after a failed request, do not retry for 10 min
  const mem = {};
  async function getData(p, kind) {
    const k = 'poe_saver_data_' + p.game + (poe2Seg(p) ? '_poe2' : '') + '_' + kind;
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
    const mk = (l, v, t, opts) => {
      const c = { l };
      if (t) c.t = t;
      if (v) {
        if (has(v.min)) c.min = v.min;
        if (has(v.max)) c.max = v.max;
        if (has(v.option)) {
          let o = v.option;
          if (opts && opts[o] !== undefined) o = opts[o];   // show the option's text, not its id
          c.o = (o === true || o === 'true') ? 'Yes' : (o === false || o === 'false') ? 'No' : String(o);
        }
      }
      return c;
    };
    const fl = {}, st = {}, fo = {};   // fo: filter id -> { option id: display text }
    if (hasFilters) {
      const fd = await getData(p, 'filters');
      if (!fd) return null;
      fd.forEach(g => (g.filters || []).forEach(f => {
        fl[f.id] = f.text;
        const list = f.option && f.option.options;
        if (list) { const m = {}; list.forEach(op => { m[op.id] = op.text || op.id; }); fo[f.id] = m; }
      }));
    }
    if (hasStats) {
      const sd = await getData(p, 'stats');
      if (!sd) return null;
      sd.forEach(g => (g.entries || []).forEach(e => { st[e.id] = { text: e.text, type: e.type ? String(e.type).toLowerCase() : '' }; }));
    }
    const chips = [];
    Object.entries(q.filters || {}).forEach(([gk, g]) => {
      if (!g || g.disabled) return;
      Object.entries(g.filters || {}).forEach(([id, v]) => {
        const c = Object.assign(mk(fl[id] || id, v, '', fo[id]), { ref: ['f', gk, id] });
        if (gk === 'trade_filters' && id === 'price') {   // the buyout price filter: currency + min/max
          c.price = true; c.curId = v && v.option ? String(v.option) : ''; c.cur = (fo.price && fo.price[c.curId]) || ''; delete c.o;
        }
        chips.push(c);
      });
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
    if (onEdit) {
      v.classList.add('pss-v-edit'); v.title = cls.includes('pss-v-empty') ? T('notSet') : T('changeVal');
      v.tabIndex = 0; v.setAttribute('role', 'button');
      v.onclick = (e) => { e.stopPropagation(); onEdit(v); };
      v.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onEdit(v); } };
    }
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
      if (c.o) vals.appendChild(valEl('pss-eq', '', c.o));
      if (ranged) {
        vals.appendChild(valEl(hasMin ? 'pss-min' : 'pss-min pss-v-empty', 'MIN', hasMin ? c.min : '\u2014', s && ed('min')));
        vals.appendChild(valEl(hasMax ? 'pss-max' : 'pss-max pss-v-empty', 'MAX', hasMax ? c.max : '\u2014', s && ed('max')));
      }
      el.appendChild(vals);
    }
    el.title = [c.t, c.l, hasMin ? 'min ' + c.min : '', hasMax ? 'max ' + c.max : '', c.o || ''].filter(Boolean).join(' ');
    if (s) {
      const x = document.createElement('span'); x.className = 'pss-x'; x.textContent = '\u2715'; x.title = T('rmFilter');
      x.tabIndex = 0; x.setAttribute('role', 'button'); x.setAttribute('aria-label', T('rmFilter'));
      x.onclick = (e) => { e.stopPropagation(); removeFilter(s, c); };
      x.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); removeFilter(s, c); } };
      el.appendChild(x);
    }
    return el;
  }

  // ---------- Buyout price block ----------
  const isPrice = (c) => c && typeof c === 'object' && (c.price || c.l === 'Buyout Price');
  const COINS = { exalted: ['Ex', '#e8c765'], divine: ['Dv', '#a9d8ff'], chaos: ['Ch', '#e0833a'], alch: ['Al', '#e3cf8a'], mirror: ['Mi', '#c9d7e6'],
    annul: ['An', '#d1b0ea'], regal: ['Rg', '#8ccbf0'], vaal: ['Va', '#d05050'], aug: ['Au', '#8fb4ea'], transmute: ['Tr', '#93a8d8'], chance: ['Cn', '#98c98a'] };
  function coinFor(id, text) {
    const k = String(id || '').toLowerCase();
    if (COINS[k]) return COINS[k];
    const w = (text || '').replace(/\b(orb|of|the|a|scroll)\b/ig, '').trim().split(/\s+/)[0] || '?';
    return [w.slice(0, 2).replace(/^./, x => x.toUpperCase()), '#c8a35a'];
  }
  function filterSummary(n, buy) {
    let t = n ? T('nFilters', n) : T('noFilters');
    if (buy) {
      const cur = buy.cur || buy.o || (buy.curId && buy.curId !== 'any' ? buy.curId : '');
      const hasMin = buy.min !== undefined, hasMax = buy.max !== undefined;
      const rng = hasMin && hasMax ? `${buy.min}\u2013${buy.max}` : hasMax ? `\u2264${buy.max}` : hasMin ? `\u2265${buy.min}` : '';
      t += ` \u00b7 buyout ${[rng, cur || T('anyCur')].filter(Boolean).join(' ')}`;
    }
    return t;
  }

  function priceEl(c, s) {
    const el = document.createElement('div'); el.className = 'pss-buy';
    const curText = c.cur || c.o || '';
    const any = !curText && (!c.curId || c.curId === 'any');
    const [code, color] = coinFor(c.curId, curText);
    const coin = document.createElement('span'); coin.className = 'pss-coin';
    coin.textContent = any ? '?' : code; coin.style.setProperty('--coin', any ? '#8f7f64' : color);
    const main = document.createElement('span'); main.className = 'pss-buy-main';
    const lab = document.createElement('span'); lab.className = 'pss-buy-label'; lab.textContent = T('buyIn');
    const cur = document.createElement('span'); cur.className = 'pss-buy-cur'; cur.textContent = any ? T('anyCurrency') : (curText || T('unknownCur'));
    main.append(lab, cur);
    const vals = document.createElement('span'); vals.className = 'pss-vals';
    const hasMin = c.min !== undefined, hasMax = c.max !== undefined;
    const ed = (which) => (node) => startValueEdit(node, s, c, which);
    vals.appendChild(valEl(hasMin ? 'pss-min' : 'pss-min pss-v-empty', 'MIN', hasMin ? c.min : '\u2014', s && ed('min')));
    vals.appendChild(valEl(hasMax ? 'pss-max' : 'pss-max pss-v-empty', 'MAX', hasMax ? c.max : '\u2014', s && ed('max')));
    el.append(coin, main, vals);
    if (s) {
      const x = document.createElement('span'); x.className = 'pss-x'; x.textContent = '\u2715'; x.title = T('rmBuy');
      x.tabIndex = 0; x.setAttribute('role', 'button'); x.setAttribute('aria-label', T('rmBuy'));
      x.onclick = (e) => { e.stopPropagation(); removeFilter(s, c); };
      x.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); removeFilter(s, c); } };
      el.appendChild(x);
    }
    el.title = T('buyTip', any ? T('anyCur') : curText, c.min, c.max);
    return el;
  }

  // ---------- Edit a filter value from the sidebar ----------
  function startValueEdit(node, s, c, which) {
    const cur = (which === 'max' ? c.max : c.min);
    const curStr = cur === undefined || cur === null ? '' : String(cur);
    const row = node.closest('.pss-item'); if (row) row.draggable = false;
    const tag = node.querySelector('b');
    node.classList.remove('pss-v-edit', 'pss-v-empty'); node.onclick = null;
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
    clr.className = 'pss-vclear'; clr.textContent = '\u2715'; clr.title = T('clearVal');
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
    const q = await fetchQuery({ game: s.game, poe2: poe2Seg(s), league: s.league, id: s.id_search });
    return q ? { q } : null;
  }

  // Finds chip c inside saved search s, lets mutate(q, ref) change the query, then saves the search.
  async function mutateSavedFilter(s, c, mutate, okMsg) {
    const p = { game: s.game, poe2: poe2Seg(s), league: s.league, id: s.id_search };
    const src = await readSavedQuery(s);
    if (!src) { alert(T('aReadSaved')); render(); return; }
    const q = src.q;
    const chips = await chipsFromQuery(q, p);
    if (!chips) { alert(T('aFilterList')); render(); return; }
    const same = (a) => a.l === c.l && (a.t || '') === (c.t || '');
    const lbl = (a) => a.l === c.l;
    const eqv = (x, y) => String(x) === String(y);
    const target = chips.find(a => same(a) && eqv(a.min, c.min) && eqv(a.max, c.max)) || chips.find(same) ||
      chips.find(a => lbl(a) && eqv(a.min, c.min) && eqv(a.max, c.max)) || chips.find(lbl);
    if (!target || !target.ref) { alert(T('aFindFilter')); render(); return; }
    mutate(q, target.ref);
    const newChips = await chipsFromQuery(q, p);

    const arr = load(); const t = arr.find(x => x.uid === s.uid);
    if (!t) { render(); return; }
    if (src.raw) {
      const newId = await encodeEmbedded(src.raw);
      t.url = t.url.split(s.id_search).join(newId);
      t.id_search = newId;
    } else {
      const base = urlBase(s);
      t.qcache = q;
      t.url = `${base}${encodeURIComponent(s.league)}?q=${encodeURIComponent(JSON.stringify({ query: q, sort: { price: 'asc' } }))}`;
    }
    t.chips = newChips || t.chips;
    delete t.price; delete t.priceFail; delete t.hist;    // the old price no longer matches the search
    store(arr); render();
    setStatus(okMsg); setTimeout(() => setStatus(''), 2000);
  }

  async function saveValueEdit(s, c, which, text) {
    let num = null;
    if (text !== '') {
      num = Number(text.replace(',', '.'));
      if (!isFinite(num)) { alert(T('aNumber')); render(); return; }
    }
    await mutateSavedFilter(s, c, (q, ref) => {
      const [kind, i1, i2] = ref;
      let holder;
      if (kind === 'f') holder = q.filters[i1].filters[i2] = q.filters[i1].filters[i2] || {};
      else { const f = q.stats[i1].filters[i2]; holder = f.value = f.value || {}; }
      const set = (k) => { if (num === null) delete holder[k]; else holder[k] = num; };
      if (which === 'eq') { set('min'); set('max'); } else set(which);
    }, T('saved'));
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
    }, T('filterRemoved'));
  }

  // ---------- UI ----------
  const W = () => Math.min(Math.max(parseInt(GM_getValue(WIDTH_KEY, 340), 10) || 340, 260), 640);
  const css = `
  html{--pss-w:${W()}px}
  html.pss-open body{margin-right:var(--pss-w)!important}
  #pss{position:fixed;top:0;right:0;bottom:0;width:var(--pss-w);z-index:99999;background:#14100c;color:#d8cfc0;
    border-left:1px solid #5a4630;font:13px/1.4 "Segoe UI",system-ui,sans-serif;display:flex;flex-direction:column;box-shadow:-3px 0 14px #000b;box-sizing:border-box}
  #pss.pss-collapsed{width:36px}
  #pss.pss-collapsed .pss-hide{display:none!important}
  #pss.pss-collapsed .pss-head{justify-content:center;padding:10px 0}
  #pss-resize{position:absolute;left:-3px;top:0;bottom:0;width:6px;cursor:ew-resize}
  #pss.pss-collapsed #pss-resize{display:none}
  .pss-head{display:flex;align-items:center;gap:8px;padding:10px;background:#221a12;border-bottom:1px solid #5a4630}
  .pss-title{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600;font-size:15px;color:#e8d3a0;letter-spacing:.3px}
  .pss-ver{font-size:11px;font-weight:600;color:#b9a06a;margin-left:4px;letter-spacing:0}
  .pss-langs{display:flex;gap:5px;flex:none}
  .pss-lang{width:26px;height:18px;padding:0;border:2px solid transparent;border-radius:3px;background:none;cursor:pointer;opacity:.45;filter:grayscale(.55);overflow:hidden;line-height:0;box-sizing:border-box}
  .pss-lang svg{width:100%;height:100%;display:block}
  .pss-lang:hover{opacity:.85}
  .pss-lang.pss-on{opacity:1;filter:none;border-color:#e0b860;box-shadow:0 0 6px #e0b86088}
  .pss-count{font-size:11px;color:#8a7658;background:#2e2418;border-radius:10px;padding:1px 8px}
  .pss-btn{background:#33281a;color:#e8dcc4;border:1px solid #5f4a32;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:12px}
  .pss-btn:hover{background:#4d3b27}
  .pss-icon{padding:2px 6px;line-height:1.2;opacity:.75}
  .pss-icon:hover{opacity:1}
  .pss-save-row{display:flex;gap:6px;margin:10px}
  .pss-save-row .pss-btn{flex:1 1 0;margin:0;padding:8px 6px;font-weight:600;font-size:13px;white-space:nowrap}
  #pss.pss-narrow .pss-save-row{flex-direction:column}
  .pss-save{background:#2f4a29;border-color:#5f8a54}
  .pss-save:hover{background:#3c5e34}
  .pss-quick{background:#2a3a52;border-color:#4f6f9c}
  .pss-quick:hover{background:#364b6b}
  .pss-choice{display:flex;gap:6px;margin:0 10px 10px}
  .pss-choice .pss-btn{flex:1;padding:6px}
  .pss-body{flex:1;overflow-y:auto;padding:0 8px 8px;scrollbar-width:thin;scrollbar-color:#7a6334 transparent}
  @supports not (scrollbar-width: thin){
    .pss-body::-webkit-scrollbar{width:6px}
    .pss-body::-webkit-scrollbar-track{background:transparent}
    .pss-body::-webkit-scrollbar-thumb{background:#7a6334;border-radius:3px}
    .pss-body::-webkit-scrollbar-thumb:hover{background:#c8a35a}
  }
  .pss-item{display:flex;gap:8px;padding:10px;margin:12px 0 20px;background:#201911;border:1px solid #3a2e21;border-left:3px solid #6b5438;border-radius:5px}
  .pss-item:hover{background:#271f15}
  .pss-item.pss-active{border-color:#e0b860;border-left-width:5px;background:#33291a;box-shadow:0 0 0 1px #e0b86055,0 0 10px #e0b86033}
  .pss-item.pss-dragover{box-shadow:0 -2px 0 #e0b860}
  .pss-main{flex:1;min-width:0}
  .pss-hd{display:flex;align-items:center;align-content:flex-start;flex-wrap:wrap;gap:4px 12px;padding:9px 11px;background:linear-gradient(180deg,#130e09,#0a0705);border:1px solid #33271a;border-bottom:2px solid #5a4630;border-radius:5px}
  .pss-name{flex:1 1 96px;min-width:0;display:block;font-size:16px;font-weight:700;color:#f6e3b4;overflow-wrap:break-word;word-break:normal;cursor:pointer}
  .pss-name:hover{color:#fff1c8;text-decoration:underline}
  .pss-chips{display:flex;flex-direction:column;gap:3px;margin:6px 0 5px}
  .pss-chip{display:flex;align-items:center;flex-wrap:wrap;gap:4px 6px;padding:3px 6px;background:#2a2116;border:1px solid #44352a;border-radius:4px;font-size:12.5px;color:#e2d6bc;line-height:1.3}
  .pss-chip.pss-more{color:#e0b860;border-color:#6b5438;cursor:pointer;justify-content:center;font-size:12px}
  .pss-lbl{flex:1 1 120px;min-width:0;overflow-wrap:break-word;word-break:normal}
  .pss-tag{flex:none;font-size:9.5px;text-transform:uppercase;letter-spacing:.4px;color:#b9a77d;background:#1a140d;border:1px solid #4a3b28;border-radius:3px;padding:0 4px}
  .pss-vals{flex:0 0 auto;margin-left:auto;display:flex;align-items:center;gap:4px}
  .pss-v{display:inline-flex;align-items:center;align-self:center;gap:4px;font-size:13px;font-weight:700;border-radius:3px;padding:8px 10px;border:1px solid;line-height:1.2;white-space:nowrap}
  .pss-v b{font-size:9px;font-weight:700;letter-spacing:.5px;opacity:.85}
  .pss-x{flex:none;width:16px;text-align:center;font-size:11px;color:#d66;cursor:pointer;opacity:0;border-radius:3px}
  .pss-chip:hover .pss-x,.pss-buy:hover .pss-x{opacity:.85}
  .pss-x:focus-visible{opacity:1}
  #pss :focus-visible{outline:2px solid #e0b860;outline-offset:1px}
  .pss-v:focus-visible,.pss-name:focus-visible{background:#4a3a1f}
  .pss-x:hover{opacity:1!important;background:#5a2020;color:#fff}
  .pss-v.pss-v-empty{color:#8f7f64;background:#1b1610;border:1px dashed #5a4a36;font-weight:600;opacity:.6}
  .pss-v.pss-v-empty b{opacity:.9}
  .pss-v.pss-v-edit{cursor:pointer}
  .pss-v.pss-v-edit:hover{filter:brightness(1.3);box-shadow:0 0 0 1px #e0b86077}
  .pss-vin{width:56px;font:inherit;font-weight:700;background:#0d0a07;color:#fff;border:1px solid #c8a35a;border-radius:3px;padding:0 3px;outline:none}
  .pss-v.pss-min{color:#a9dcff;background:#16303f;border-color:#2f6a8c}
  .pss-v.pss-max{color:#ffc88a;background:#40290f;border-color:#8a5a22}
  .pss-v.pss-eq{color:#f4e6b8;background:#3a2f17;border-color:#8c7432}
  .pss-price{display:flex;flex-direction:column;align-items:flex-end;gap:3px;flex:none;margin-left:auto;text-align:right;cursor:pointer}
  .pss-price.pss-loading{gap:2px}
  .pss-deal{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;background:#22402b;border:1px solid #5f8a54;border-radius:4px;color:#c9e8ba;font:600 11px/1.2 inherit;white-space:nowrap;cursor:pointer}
  .pss-deal:hover{background:#2e5738;border-color:#82b873}
  .pss-deal.pss-whisper{background:#20374c;border-color:#527ea6;color:#c7e2fa}
  .pss-deal.pss-whisper:hover{background:#294967;border-color:#78a9d8}
  .pss-deal:disabled{opacity:.7;cursor:progress}
  .pss-deal-ico{font-size:13px;line-height:1}
  .pss-toast{position:absolute;top:54px;left:10px;right:10px;z-index:2;padding:8px 10px;background:#332818;border:1px solid #8c7432;border-left:3px solid #e0b860;border-radius:4px;color:#f4e6b8;box-shadow:0 4px 12px #0009;font-size:12px;line-height:1.35;pointer-events:none;opacity:0;visibility:hidden}
  .pss-toast.pss-on{opacity:1;visibility:visible}
  .pss-toast.pss-bad{background:#3a201c;border-color:#a44d43;border-left-color:#e36c5c;color:#ffe0db}
  .pss-price-top{display:flex;align-items:center;justify-content:flex-end;gap:6px;max-width:100%}
  .pss-bell.pss-on{background:#5a4318;border-color:#e0b860;opacity:1}
  .pss-bell.pss-off{background:#241c13;border-color:#493824;color:#8a7658;opacity:.72;filter:sepia(.65) saturate(.55) brightness(.72)}
  .pss-bell.pss-off:hover{background:#302418;border-color:#6b5438;color:#b9a06a;opacity:1;filter:none}
  .pss-actions .pss-btn.pss-on{width:auto;padding:0 8px;gap:4px}
  .pss-bell-marks{display:inline-flex;align-items:center;gap:2px}
  .pss-bell-mark{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 3px;border-radius:8px;font-size:9px;font-weight:800;line-height:1}
  .pss-bell-drop{background:#5a4318;color:#f4d98a;border:1px solid #a98945}
  .pss-bell-deal{background:#20374c;color:#c7e2fa;border:1px solid #527ea6}
  .pss-clear-all{margin-left:auto;background:#39201b;border-color:#78423a;color:#efc0b7}
  .pss-clear-all:hover{background:#512822;border-color:#b05a4d;color:#fff0eb}
  .pss-clear-all:disabled{opacity:.5;cursor:not-allowed}
  .pss-copy-btn{margin-top:4px}
  .pss-drop{color:#fff;background:#8a2a22;border:1px solid #d65a4a;border-radius:3px;padding:0 6px;font-size:12px;font-weight:700;cursor:pointer}
  .pss-drop:hover{background:#a8352b}
  .pss-watch{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:5px 0;padding:6px;background:#1b1610;border:1px solid #6b5438;border-radius:4px;font-size:12.5px}
  .pss-watch-title{flex:1 1 100%;font-size:10px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#b9a06a}
  .pss-watch-row{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-width:0;padding:6px 0}
  .pss-watch-row+.pss-watch-row{border-top:1px solid #3a2e21}
  .pss-watch-left{display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:nowrap}
  .pss-watch-left label{min-width:0}
  .pss-watch-left .pss-pct{width:48px;text-align:center}
  .pss-switch{position:relative;display:inline-flex;align-items:center;gap:6px;flex:none;cursor:pointer;font-size:11px;font-weight:700;color:#b9a06a;user-select:none}
  .pss-switch input{position:absolute;opacity:0;width:1px;height:1px}
  .pss-switch .pss-track{position:relative;width:34px;height:18px;border-radius:9px;background:#2a2116;border:1px solid #6b5438;transition:background .15s}
  .pss-switch .pss-track::after{content:'';position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:#8a7658;transition:transform .15s,background .15s}
  .pss-switch input:checked+.pss-track{background:#5a4318;border-color:#e0b860}
  .pss-switch input:checked+.pss-track::after{transform:translateX(16px);background:#f4d98a}
  .pss-switch input:focus-visible+.pss-track{outline:2px solid #e0b860;outline-offset:2px}
  .pss-switch input:checked~.pss-state{color:#f4d98a}
  .pss-watch .pss-pct{width:48px;text-align:center}
  .pss-watch .pss-pct.pss-bad{border-color:#d65a4a}
  .pss-histpop{margin:5px 0;padding:8px 10px;background:#1b1610;border:1px solid #6b5438;border-radius:4px}
  .pss-hist-head{display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;color:#f0dcae}
  .pss-hist-head .pss-hist-x{margin-left:auto}
  .pss-hist-svg{width:100%;height:64px;display:block;margin-top:6px}
  .pss-hist-stats{font-size:11.5px;color:#c9b78a;margin-top:4px}
  .pss-hist-empty{font-size:12px;color:#9a8662;margin-top:2px}
  .pss-buy{display:flex;align-items:center;flex-wrap:wrap;gap:6px 9px;margin:6px 0 2px;padding:6px 8px;background:linear-gradient(90deg,#3d2f14,#2a2116);border:1px solid #8c7432;border-left:4px solid #e0b860;border-radius:5px}
  .pss-coin{--coin:#c8a35a;flex:none;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:800;color:#1a140d;
    background:radial-gradient(circle at 35% 30%,#fff9,var(--coin) 55%,#0006);border:1px solid #0008;box-shadow:0 0 0 2px #0005,0 0 6px var(--coin)}
  .pss-buy-main{display:flex;flex-direction:column;flex:1;min-width:90px;line-height:1.2}
  .pss-buy-label{font-size:9.5px;letter-spacing:.6px;text-transform:uppercase;color:#b9a06a}
  .pss-buy-cur{font-size:14px;font-weight:700;color:#f4d98a;overflow-wrap:break-word;word-break:normal}
  .pss-buy:hover .pss-x{opacity:.85}
  .pss-tools{display:flex;flex-wrap:wrap;gap:6px;margin:0 10px 18px}
  .pss-tools .pss-btn{flex:1 1 auto;padding:5px 8px}
  .pss-impbox{margin:0 10px 10px;display:flex;flex-direction:column;gap:6px;padding:8px;background:#1b1610;border:1px solid #6b5438;border-radius:4px}
  .pss-impbox textarea{width:100%;box-sizing:border-box;height:64px;resize:vertical;background:#0d0a07;color:#e8dcc4;border:1px solid #5f4a32;border-radius:3px;font:11px/1.3 monospace;padding:4px}
  .pss-impbox .row{display:flex;gap:6px;align-items:center}
  .pss-impbox .err{color:#ff9a8a;font-size:11.5px}
  .pss-folder{margin:34px 0 28px;background:#120e0a;border:1px solid #050302;border-radius:7px;overflow:hidden}
  .pss-item+.pss-folder,.pss-folder+.pss-item,.pss-folder+.pss-folder{margin-top:42px}
  .pss-fhead{display:flex;align-items:center;flex-wrap:wrap;gap:9px 11px;padding:14px 15px;background:#1a140e;border-bottom:1px solid #050302;cursor:pointer;user-select:none}
  .pss-fhead:hover{background:#221a12}
  .pss-folder.pss-closed .pss-fhead{border-bottom-color:transparent}
  .pss-caret{color:#9a8662;font-size:12px;width:12px;text-align:center;transition:transform .12s;flex:none}
  .pss-folder.pss-closed .pss-caret{transform:rotate(-90deg)}
  .pss-fname{flex:1 1 60px;min-width:0;font-weight:600;font-size:14px;color:#d8c9a3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pss-ficon{font-size:14px;flex:none;opacity:.8}
  .pss-fcount{font-size:11px;color:#8a7658;background:#261d13;border-radius:9px;padding:0 7px;min-width:12px;text-align:center}
  .pss-factions{display:flex;gap:4px;align-items:center}
  .pss-fshare,.pss-purple{background:#4a2f6e;border-color:#9a72d6;color:#f1e6ff}
  .pss-fshare:hover,.pss-purple:hover{background:#5d3b8a}
  .pss-fbody{padding:10px 12px 12px}
  .pss-folder.pss-closed .pss-fbody{display:none}
  .pss-folder .pss-item{margin:14px 0 20px}
  .pss-fempty{display:none;padding:9px;text-align:center;color:#8a7658;font-size:12px;border:1px dashed #5a4a36;border-radius:4px;margin-top:6px}
  .pss-folder.pss-emptyfolder .pss-fempty{display:block}
  .pss-ph{opacity:.4;outline:2px dashed #e0b860;outline-offset:-2px}
  .pss-folder.pss-ph .pss-fbody{display:none}
  .pss-ghost{position:fixed;z-index:100001;pointer-events:none;margin:0!important;box-shadow:0 10px 26px #000c;opacity:.96}
  .pss-folder.pss-dropinto{box-shadow:0 0 0 2px #e0b860,0 0 14px #e0b86088}
  #pss.pss-dragging,#pss.pss-dragging *{cursor:grabbing!important;user-select:none!important}
  .pss-fold{display:grid;grid-template-rows:1fr;transition:grid-template-rows .2s ease}
  .pss-foldin{overflow:hidden;min-height:0}
  .pss-item.pss-collapsed .pss-fold{grid-template-rows:0fr}
  .pss-fbar{display:flex;align-items:center;flex-wrap:wrap;gap:4px 9px;margin:7px 0 4px;padding:9px 11px;min-height:22px;background:#2f2314;border:1px solid #6b5438;border-radius:6px;cursor:pointer;user-select:none;color:#f0dcae;font-weight:600;font-size:12.5px;line-height:1.3}
  .pss-fbar:hover,.pss-fbar:focus-visible{background:#3a2b17;border-color:#e0b860;outline:none}
  .pss-fcaret{flex:none;width:14px;text-align:center;color:#e0b860;font-size:13px;transition:transform .12s}
  .pss-item.pss-collapsed .pss-fcaret{transform:rotate(-90deg)}
  .pss-ftitle{flex:1 1 100px;min-width:0;overflow-wrap:break-word;word-break:normal}
  .pss-fhint{flex:none;font-size:10px;letter-spacing:.7px;text-transform:uppercase;color:#b9a06a;background:#1a140d;border:1px solid #4a3b28;border-radius:3px;padding:1px 6px}
  .pss-vclear{margin-left:5px;font-size:10px;color:#ff9a8a;cursor:pointer;padding:0 2px;border-radius:3px}
  .pss-vclear:hover{background:#5a2020;color:#fff}
  .pss-spin{width:11px;height:11px;border:2px solid #6b5438;border-top-color:#f4d98a;border-radius:50%;animation:pssSpin .8s linear infinite;align-self:center;flex:none}
  @keyframes pssSpin{to{transform:rotate(360deg)}}
  .pss-price .pss-sub.pss-slow{color:#e8a050}
  .pss-price b{color:#f4d98a;font-size:14.5px}
  .pss-price .pss-sub{color:#9a8662;font-size:11px}
  .pss-price .pss-age{color:#c9b78a;font-size:12.5px;font-weight:400}
  .pss-price:hover b{text-decoration:underline}
  .pss-status{flex:1;align-self:center;font-size:11px;color:#8a7658;text-align:right}
  .pss-meta{flex:none;font-size:13px;line-height:1}
  .pss-mrow{display:flex;align-items:center;flex-wrap:nowrap;gap:2px 6px;margin:0 0 4px 2px}
  #pss.pss-narrow .pss-mrow{flex-wrap:wrap}
  .pss-actions{display:flex;align-items:center;gap:2px;margin-left:auto;flex:none}
  .pss-actions .pss-btn{width:28px;height:28px;padding:0;display:flex;align-items:center;justify-content:center;font-size:14px;line-height:1;flex:none}
  .pss-actions .pss-upd{font-size:18px}
  .pss-sep{width:1px;align-self:stretch;background:#5a4630;margin:2px 2px;flex:none}
  .pss-upd{font-size:19px;padding:1px 8px 3px;opacity:1;background:#1f4a8a;border-color:#5a9bf0;color:#e3f0ff;font-weight:700}
  .pss-upd:hover{background:#2a5ca8}
  .pss-del{margin-left:5px;opacity:1;background:#7a1f1f;border-color:#d65a5a;color:#ffdada}
  .pss-del:hover{background:#9a2828}
  .pss-edit{width:100%;box-sizing:border-box;background:#0d0a07;color:#fff;border:1px solid #c8a35a;border-radius:3px;padding:4px;font:inherit}
  .pss-foot{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:14px;border-top:1px solid #5a4630}
  #pss .pss-foot>.pss-btn{min-height:32px;padding:5px 10px}
  #pss .pss-foot>#pss-exp,#pss .pss-foot>#pss-imp{width:36px;height:32px;padding:3px;font-size:17px}
  .pss-foot .pss-status{margin-left:auto}
  .pss-empty{padding:18px;color:#8a7658;text-align:center}`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);

  const VER = String((typeof GM_info !== 'undefined' && GM_info.script && GM_info.script.version) || '45').replace(/(\.0)+$/, '');
  const root = document.createElement('div'); root.id = 'pss';
  root.innerHTML = `
    <div id="pss-resize"></div>
    <div class="pss-head">
      <button class="pss-btn" id="pss-toggle" data-tt="toggle">☰</button>
      <span class="pss-title pss-hide"><span data-t="title"></span> <span class="pss-ver">v${VER}</span></span>
      <span class="pss-count pss-hide" id="pss-count"></span>
      <span class="pss-langs pss-hide"><button class="pss-lang" data-lang="en" data-tt="langEn"><svg viewBox="0 0 60 30" preserveAspectRatio="none"><clipPath id="pssuk"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z"/></clipPath><path d="M0,0v30h60v-30z" fill="#012169"/><path d="M0,0L60,30M60,0L0,30" stroke="#fff" stroke-width="6"/><path d="M0,0L60,30M60,0L0,30" clip-path="url(#pssuk)" stroke="#C8102E" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/></svg></button><button class="pss-lang" data-lang="pt" data-tt="langPt"><svg viewBox="0 0 70 50" preserveAspectRatio="none"><rect width="70" height="50" fill="#009b3a"/><path d="M35 5L65 25L35 45L5 25z" fill="#fedf00"/><circle cx="35" cy="25" r="11" fill="#002776"/><path d="M24.5 22Q35 17.5 45.5 28" stroke="#fff" stroke-width="2.2" fill="none"/></svg></button></span>
    </div>
    <div class="pss-save-row pss-hide"><button class="pss-btn pss-save" id="pss-add" data-t="save" data-tt="saveTip"></button><button class="pss-btn pss-quick" id="pss-quick" data-tt="quickTip" data-t="quick"></button></div>
    <div class="pss-tools pss-hide" id="pss-tools"><button class="pss-btn" id="pss-newfolder" data-tt="newFolderTip" data-t="newFolder"></button><button class="pss-btn pss-purple" id="pss-impfolder" data-tt="impFolderTip" data-t="impFolder"></button><button class="pss-btn" id="pss-foldall" style="display:none"></button></div>
    <div class="pss-body pss-hide" id="pss-list"></div>
    <div class="pss-foot pss-hide"><button class="pss-btn" id="pss-exp" data-tt="expTip" data-t="exp" data-tl="expLabel"></button><button class="pss-btn" id="pss-imp" data-tt="impTip" data-t="imp" data-tl="impLabel"></button><button class="pss-btn" id="pss-prices" data-tt="pricesTip" data-t="prices"></button><button class="pss-btn pss-clear-all" id="pss-clear-all" data-tt="clearAllTip" data-t="clearAll" data-tl="clearAllLabel"></button><span class="pss-status" id="pss-status"></span></div>`;

  document.body.appendChild(root);
  const toastEl = document.createElement('div'); toastEl.className = 'pss-toast'; toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite'); root.appendChild(toastEl);
  let toastTimer = 0;
  function showToast(message, isError) {
    clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.className = 'pss-toast' + (isError ? ' pss-bad' : '') + ' pss-on';
    toastTimer = setTimeout(() => { toastEl.classList.remove('pss-on'); }, 4500);
  }

  function setWidthPx(w) {
    document.documentElement.style.setProperty('--pss-w', w + 'px');
    root.classList.toggle('pss-narrow', w > 36 && w <= 270);
  }
  function applyCollapsed(c) {
    root.classList.toggle('pss-collapsed', c);
    document.documentElement.classList.add('pss-open');
    setWidthPx(c ? 36 : W());
  }
  applyCollapsed(false); // always expanded on page load

  const listEl = root.querySelector('#pss-list');

  function buildRow(s) {
    const activeId = getActive();
      const name = s.name || s.title || 'Search';
      const chips = s.chips || [];
      const row = document.createElement('div');
      row.className = 'pss-item' + (activeId && activeId === s.uid ? ' pss-active' : '');
      row.dataset.uid = s.uid;
      row.innerHTML = `<div class="pss-main">
          <div class="pss-mrow"><div class="pss-actions"><button class="pss-btn pss-icon pss-bell" data-a="bell" title="${T('bell')}">🔔</button><button class="pss-btn pss-icon" data-a="hist" title="${T('histTip')}" aria-label="${T('histTip')}">📈</button><span class="pss-sep" aria-hidden="true"></span><button class="pss-btn pss-icon pss-upd" data-a="upd" title="${T('upd')}">\u27f3</button><button class="pss-btn pss-icon" data-a="ren" title="${T('ren')}">✎</button><button class="pss-btn pss-icon pss-del" data-a="del" title="${T('del')}">✕</button></div></div>
          <div class="pss-hd"><div class="pss-name"></div><div class="pss-price"></div></div>
          <div class="pss-fbar" role="button" tabindex="0"><span class="pss-fcaret">\u25be</span><span class="pss-ftitle"></span><span class="pss-fhint"></span></div>
          <div class="pss-fold"><div class="pss-foldin">
            <div class="pss-buy-slot"></div>
            <div class="pss-chips"></div>
          </div></div>
        </div>`;
      const nameEl = row.querySelector('.pss-name');
      nameEl.textContent = name; nameEl.title = name;
      const chipBox = row.querySelector('.pss-chips');
      const all = chips.map(normChip);
      const buy = all.find(isPrice);
      const rest = all.filter(c => !isPrice(c));
      const slot = row.querySelector('.pss-buy-slot');
      if (buy) slot.appendChild(priceEl(buy, s)); else slot.remove();
      const bar = row.querySelector('.pss-fbar');
      if (!rest.length && !buy) bar.remove();   // nothing to expand
      else {
        const paintBar = () => {
          const c = row.classList.contains('pss-collapsed');
          bar.querySelector('.pss-ftitle').textContent = c ? filterSummary(rest.length, buy) : (rest.length ? T('nFilters', rest.length) : 'Buyout price') + (rest.length && buy ? ' + buyout' : '');
          bar.querySelector('.pss-fhint').textContent = c ? T('show') : T('hide');
          bar.title = c ? T('barShowTip') : T('barHideTip');
        };
        if (s.collapsed) row.classList.add('pss-collapsed');
        paintBar();
        const toggleCard = (e) => {
          e.stopPropagation();
          const c = row.classList.toggle('pss-collapsed');
          const arr = load(); const t = arr.find(x => x.uid === s.uid);
          if (t) { if (c) t.collapsed = true; else delete t.collapsed; store(arr); }
          paintBar();
        };
        bar.onclick = toggleCard;
        bar.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleCard(e); } };
      }
      const shown = expanded.has(s.uid) ? rest : rest.slice(0, MAX_CHIPS);
      shown.forEach(c => chipBox.appendChild(chipEl(c, s)));
      if (rest.length > MAX_CHIPS) {
        const more = document.createElement('div'); more.className = 'pss-chip pss-more';
        more.textContent = expanded.has(s.uid) ? T('showLess') : T('more', rest.length - MAX_CHIPS);
        more.onclick = () => { expanded.has(s.uid) ? expanded.delete(s.uid) : expanded.add(s.uid); render(); };
        more.tabIndex = 0; more.setAttribute('role', 'button');
        more.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); more.onclick(); } };
        chipBox.appendChild(more);
      }
      if (!rest.length) chipBox.remove();
      paintPrice(row, s);

      nameEl.onclick = () => {
        setActive(s.uid);
        if (s.alert) { const arr = load(); const t = arr.find(x => x.uid === s.uid); if (t) { delete t.alert; store(arr); } }
        location.href = s.url;
      };
      nameEl.tabIndex = 0; nameEl.setAttribute('role', 'link');
      nameEl.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); nameEl.onclick(); } };
      row.querySelector('[data-a=del]').onclick = () => {
        store(load().filter(x => x.uid !== s.uid)); if (getActive() === s.uid) setActive(''); render();
      };
      const bell = row.querySelector('[data-a=bell]');
      if (s.watch || s.dealNotify) {
        bell.classList.add('pss-on');
        const titles = [];
        const marks = document.createElement('span'); marks.className = 'pss-bell-marks';
        if (s.watch) {
          titles.push(T('watchOnState'));
          const mark = document.createElement('span'); mark.className = 'pss-bell-mark pss-bell-drop'; mark.textContent = '↓%';
          mark.title = T('bellOn', s.watch.pct); mark.setAttribute('aria-label', T('watchOnState')); marks.appendChild(mark);
        }
        if (s.dealNotify) {
          titles.push(T('dealNotifyOnState'));
          const mark = document.createElement('span'); mark.className = 'pss-bell-mark pss-bell-deal'; mark.textContent = T('dealNotifyMarker');
          mark.title = T('dealNotifyOnState'); mark.setAttribute('aria-label', T('dealNotifyOnState')); marks.appendChild(mark);
        }
        bell.appendChild(marks);
        bell.title = titles.join(' · '); bell.setAttribute('aria-label', bell.title);
        bell.setAttribute('aria-pressed', 'true');
      } else {
        bell.classList.add('pss-off'); bell.title = T('bell'); bell.setAttribute('aria-label', T('bell'));
        bell.setAttribute('aria-pressed', 'false');
      }
      bell.onclick = () => openWatchPanel(row, s);
      row.querySelector('[data-a=hist]').onclick = () => openHistPanel(row, s);
      row.querySelector('[data-a=upd]').onclick = () => updateSearch(s, name);
      row.addEventListener('click', (e) => {   // Ctrl+click anywhere on the card = the update button
      if (!(e.ctrlKey || e.metaKey) || e.target.closest('button,input,textarea,.pss-watch')) return;
        e.preventDefault(); e.stopPropagation(); updateSearch(s, name);
      }, true);
      row.querySelector('[data-a=ren]').onclick = () => startRename(row, s, name);
      return row;
  }

  const SHARE_PREFIX = 'PSS1.';

  function buildFolder(f, kids) {
    const el = document.createElement('div');
    el.className = 'pss-folder' + (f.open === false ? ' pss-closed' : '');
    el.dataset.uid = f.uid;
    el.innerHTML = `<div class="pss-fhead">
        <span class="pss-caret">\u25be</span>
        <span class="pss-ficon">\ud83d\udcc1</span>
        <span class="pss-fname"></span>
        <span class="pss-fcount"></span>
        <span class="pss-factions">
          <button class="pss-btn pss-fshare" title="${T('shareTip')}">${T('share')}</button>
          <button class="pss-btn pss-icon" data-a="fren" title="${T('renFolder')}">\u270e</button>
          <button class="pss-btn pss-icon" data-a="fdel" title="${T('delFolder')}">\u2715</button>
        </span>
      </div>
      <div class="pss-fbody"><div class="pss-fempty">${T('folderEmpty')}</div></div>`;
    const nameEl = el.querySelector('.pss-fname'); nameEl.textContent = f.name || T('folder'); nameEl.title = f.name || T('folder');
    const body = el.querySelector('.pss-fbody'), hint = el.querySelector('.pss-fempty');
    kids.forEach(k => body.insertBefore(buildRow(k), hint));
    el.querySelector('.pss-fhead').onclick = (e) => {
      if (e.target.closest('button,input')) return;
      const closed = el.classList.toggle('pss-closed');
      const arr = load(); const t = arr.find(x => x.uid === f.uid);
      if (t) { t.open = !closed; store(arr); }
      updateFolderUi();
    };
    el.querySelector('.pss-fshare').onclick = (e) => { e.stopPropagation(); shareFolder(f, e.currentTarget); };
    el.querySelector('[data-a=fren]').onclick = (e) => { e.stopPropagation(); startFolderRename(el, f); };
    el.querySelector('[data-a=fdel]').onclick = (e) => {
      e.stopPropagation();   // the searches stay, they just move out of the folder
      store(load().filter(x => x.uid !== f.uid).map(x => { if (x.folder === f.uid) delete x.folder; return x; }));
      render();
    };
    return el;
  }

  function updateFolderUi() {
    const all = [...listEl.querySelectorAll('.pss-folder')];
    const fa = root.querySelector('#pss-foldall');
    if (fa) {
      fa.style.display = all.length ? '' : 'none';
      fa.textContent = all.some(f => !f.classList.contains('pss-closed')) ? T('collapseAll') : T('expandAll'); fa.title = T('foldAllTip');
    }
    listEl.querySelectorAll('.pss-folder').forEach(f => {
      const n = f.querySelectorAll(':scope > .pss-fbody > .pss-item').length;
      f.querySelector('.pss-fcount').textContent = n;
      f.classList.toggle('pss-emptyfolder', n === 0);
    });
  }

  function startFolderRename(block, f) {
    const nameEl = block.querySelector('.pss-fname');
    if (!nameEl) return;
    const input = document.createElement('input');
    input.className = 'pss-edit'; input.value = f.name || ''; input.style.flex = '1';
    nameEl.replaceWith(input); input.focus(); input.select();
    input.onclick = (e) => e.stopPropagation();
    let finished = false;
    const done = (save) => {
      if (finished) return; finished = true;
      if (save && input.value.trim()) {
        const arr = load(); const t = arr.find(x => x.uid === f.uid);
        if (t) { t.name = input.value.trim().slice(0, 60); store(arr); }
      }
      render();
    };
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
    input.onblur = () => done(true);
  }

  function render() {
    const list = load();
    const folderIds = new Set(list.filter(x => x.type === 'folder').map(x => x.uid));
    root.querySelector('#pss-count').textContent = list.filter(x => x.type !== 'folder').length || '';
    listEl.innerHTML = '';
    if (!list.length) { listEl.innerHTML = '<div class="pss-empty">' + T('emptyList') + '</div>'; return; }
    list.forEach(x => {
      if (x.type === 'folder') listEl.appendChild(buildFolder(x, list.filter(k => k.type !== 'folder' && k.folder === x.uid)));
      else if (!x.folder || !folderIds.has(x.folder)) listEl.appendChild(buildRow(x));
    });
    updateFolderUi();
  }


  // Re-labels every button and tooltip in the current language, then redraws the cards.
  function applyLang() {
    root.querySelectorAll('[data-t]').forEach(el => { el.textContent = T(el.dataset.t); });
    root.querySelectorAll('[data-tt]').forEach(el => { el.title = T(el.dataset.tt); });
    root.querySelectorAll('[data-tl]').forEach(el => { el.setAttribute('aria-label', T(el.dataset.tl)); });
    root.querySelectorAll('.pss-lang').forEach(b => { const on = b.dataset.lang === LANG; b.classList.toggle('pss-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    const ib = root.querySelector('#pss-impbox'); if (ib) ib.remove();
    setStatus('');
    render();
  }
  root.querySelectorAll('.pss-lang').forEach(b => {
    b.onclick = () => { if (b.dataset.lang === LANG) return; LANG = b.dataset.lang; GM_setValue(LANG_KEY, LANG); applyLang(); };
  });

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
    applyCollapsed(!root.classList.contains('pss-collapsed'));
  };

  const resizeEl = root.querySelector('#pss-resize');
  resizeEl.tabIndex = 0;
  resizeEl.setAttribute('role', 'separator');
  resizeEl.setAttribute('aria-orientation', 'vertical');
  resizeEl.setAttribute('aria-label', T('resize'));
  resizeEl.title = T('resizeTip');
  resizeEl.onkeydown = (e) => {
    const step = e.key === 'ArrowLeft' ? 16 : e.key === 'ArrowRight' ? -16 : 0;
    if (!step) return;
    e.preventDefault();
    const w = Math.min(Math.max(W() + step, 260), 640);
    setWidthPx(w);
    GM_setValue(WIDTH_KEY, w);
  };

  root.querySelector('#pss-resize').onmousedown = (e) => {
    e.preventDefault();
    const move = (ev) => {
      const w = Math.min(Math.max(window.innerWidth - ev.clientX, 260), 640);
      setWidthPx(w);
      GM_setValue(WIDTH_KEY, w);
    };
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  };

  // ---------- Drag and drop (live, like the Firefox tab bar) ----------
  // The dragged card follows the pointer, the original turns into a dashed slot that moves through the list,
  // and everything else slides out of the way, so you see the result before you let go.
  const NO_DRAG = 'button,input,textarea,select,.pss-v,.pss-x,.pss-price,.pss-drop,.pss-watch,.pss-chip.pss-more';
  let drag = null;

  function dragPlace(y) {
    const el = drag.el;
    const top = [...listEl.children].filter(c => c !== el && (c.classList.contains('pss-item') || c.classList.contains('pss-folder')));
    const byMid = (arr) => arr.find(c => { const r = c.getBoundingClientRect(); return r.top + r.height / 2 > y; }) || null;
    let parent = listEl, before = null, into = null;
    if (drag.isFolder) before = byMid(top);
    else {
      const f = top.find(c => {
        if (!c.classList.contains('pss-folder')) return false;
        const r = c.getBoundingClientRect(); return y >= r.top && y <= r.bottom;
      });
      if (!f) before = byMid(top);
      else {
        const h = f.querySelector('.pss-fhead').getBoundingClientRect();
        const ratio = (y - h.top) / h.height, closed = f.classList.contains('pss-closed');
        if (ratio < 0.28) before = f;                                   // just above the folder
        else if (closed && ratio > 0.72) before = top[top.indexOf(f) + 1] || null;   // just below a closed folder
        else {                                                          // inside the folder
          into = f;
          const body = f.querySelector('.pss-fbody');
          const kids = [...body.children].filter(c => c !== el && c.classList.contains('pss-item'));
          parent = body;
          before = closed ? null : (y <= h.bottom ? (kids[0] || null) : byMid(kids));
          if (!before) before = body.querySelector('.pss-fempty');
        }
      }
    }
    listEl.querySelectorAll('.pss-folder').forEach(f => f.classList.toggle('pss-dropinto', f === into && f.classList.contains('pss-closed')));
    if (el.parentNode === parent && el.nextElementSibling === before) return;
    if (before && before.parentNode !== parent) before = null;   // target detached by a blur-triggered render() mid-drag
    const leaves = [...listEl.querySelectorAll('.pss-item,.pss-fhead')].filter(n => n !== el && !el.contains(n));
    const first = new Map(leaves.map(n => [n, n.getBoundingClientRect().top]));
    parent.insertBefore(el, before);
    updateFolderUi();
    leaves.forEach(n => {
      const dy = first.get(n) - n.getBoundingClientRect().top;
      if (Math.abs(dy) > 1 && n.animate) n.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 150, easing: 'ease-out' });
    });
  }

  function dragBegin(el, ev) {
    const r = el.getBoundingClientRect();
    const isFolder = el.classList.contains('pss-folder');
    let ghost;
    if (isFolder) { ghost = document.createElement('div'); ghost.className = 'pss-folder'; ghost.appendChild(el.querySelector('.pss-fhead').cloneNode(true)); }
    else ghost = el.cloneNode(true);
    ghost.classList.add('pss-ghost');
    ghost.style.cssText += `;width:${r.width}px;left:${r.left}px;top:${r.top}px`;
    document.body.appendChild(ghost);
    drag = { el, isFolder, ghost, parent: el.parentNode, next: el.nextElementSibling, dy: ev.clientY - r.top, y: ev.clientY, raf: 0 };
    el.classList.add('pss-ph'); root.classList.add('pss-dragging');
    if (window.getSelection) window.getSelection().removeAllRanges();
    const loop = () => {
      if (!drag) return;
      const lr = listEl.getBoundingClientRect();
      const edge = 40;
      let v = 0;
      if (drag.y < lr.top + edge) v = -Math.ceil((lr.top + edge - drag.y) / 4);
      else if (drag.y > lr.bottom - edge) v = Math.ceil((drag.y - (lr.bottom - edge)) / 4);
      if (v) { const before = listEl.scrollTop; listEl.scrollTop += v; if (listEl.scrollTop !== before) dragPlace(drag.y); }
      drag.raf = requestAnimationFrame(loop);
    };
    drag.raf = requestAnimationFrame(loop);
    dragPlace(ev.clientY);
  }

  function dragEnd(commit) {
    const d = drag; drag = null;
    cancelAnimationFrame(d.raf); d.ghost.remove();
    root.classList.remove('pss-dragging');
    listEl.querySelectorAll('.pss-dropinto').forEach(f => f.classList.remove('pss-dropinto'));
    d.el.classList.remove('pss-ph');
    if (!commit || !d.el.isConnected) {
      if (d.el.isConnected) { if (d.next && d.next.parentNode === d.parent) d.parent.insertBefore(d.el, d.next); else d.parent.appendChild(d.el); updateFolderUi(); }
      return;
    }
    // rebuild the stored order from what is on screen: folders, then the searches inside each folder
    const cur = load(); const map = new Map(cur.map(x => [x.uid, x]));
    const out = [], seen = new Set();
    const push = (id, folder) => {
      const x = map.get(id); if (!x || seen.has(id)) return;
      seen.add(id);
      if (folder) x.folder = folder; else delete x.folder;
      out.push(x);
    };
    [...listEl.children].forEach(c => {
      if (c.classList.contains('pss-folder')) {
        push(c.dataset.uid);
        c.querySelectorAll(':scope > .pss-fbody > .pss-item').forEach(r => push(r.dataset.uid, c.dataset.uid));
      } else if (c.classList.contains('pss-item')) push(c.dataset.uid);
    });
    cur.forEach(x => { if (!seen.has(x.uid)) out.push(x); });
    store(out); render();
  }

  listEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag) return;
    if (e.target.closest(NO_DRAG)) return;
    if (listEl.querySelector('input.pss-edit')) return;   // inline editor open: its blur saves + re-renders, so let this press finish that first
    const head = e.target.closest('.pss-fhead');
    const el = head ? head.parentElement : e.target.closest('.pss-item');
    if (!el) return;
    const sx = e.clientX, sy = e.clientY;
    let started = false;
    const onMove = (ev) => {
      if (!started) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        started = true; dragBegin(el, ev);
      }
      if (!drag) return;
      if (!el.isConnected) { finish(false); return; }
      drag.y = ev.clientY;
      drag.ghost.style.top = (ev.clientY - drag.dy) + 'px';
      dragPlace(ev.clientY);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (ev) => { if (ev.key === 'Escape') finish(false); };
    function finish(commit) {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onCancel, true);
      window.removeEventListener('keydown', onKey, true);
      if (!started || !drag) return;
      dragEnd(commit);
      const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };   // the click that ends a drag must not open the search
      window.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', stop, true), 120);
    }
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onCancel, true);
    window.addEventListener('keydown', onKey, true);
  });

  // ---------- Folders: new, share, import ----------
  root.querySelector('#pss-foldall').onclick = () => {
    const arr = load();
    const anyOpen = arr.some(x => x.type === 'folder' && x.open !== false);
    arr.forEach(x => { if (x.type === 'folder') x.open = !anyOpen; });
    store(arr);
    listEl.querySelectorAll('.pss-folder').forEach(f => f.classList.toggle('pss-closed', anyOpen));
    updateFolderUi();
  };

  root.querySelector('#pss-newfolder').onclick = () => {
    const arr = load();
    const f = { uid: uid(), type: 'folder', name: T('newFolderName'), open: true, created: Date.now() };
    arr.unshift(f); store(arr); render();
    const block = listEl.querySelector(`.pss-folder[data-uid="${f.uid}"]`);
    if (block) startFolderRename(block, f);
  };

  async function copyText(text) {
    try { if (typeof GM_setClipboard === 'function') { GM_setClipboard(text, 'text'); return true; } } catch (e) { /* fall through */ }
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
  }

  async function shareFolder(f, btn) {
    const kids = load().filter(x => x.type !== 'folder' && x.folder === f.uid && x.id_search);
    if (!kids.length) { setStatus(T('folderIsEmpty')); setTimeout(() => setStatus(''), 2500); return; }
    const payload = { v: 1, n: f.name, s: kids.map(k => {
      const o = { n: k.name || k.title || 'Search', g: k.game, l: k.league, i: k.id_search, c: k.chips || [] };
      if (k.qcache) o.q = k.qcache;
      if (k.url && !k.url.includes(k.id_search)) o.u = k.url;
      return o;
    }) };
    const code = SHARE_PREFIX + await encodeEmbedded(payload);
    if (await copyText(code)) {
      if (btn && btn.isConnected) { btn.textContent = T('copied'); setTimeout(() => { if (btn.isConnected) btn.textContent = T('share'); }, 2200); }
      setStatus(T('codeCopied', kids.length)); setTimeout(() => setStatus(''), 3000);
    } else {
      window.prompt(T('copyPrompt'), code);
    }
  }

  // Shared codes come from other people, so every field is checked and trimmed before it is stored.
  const cutStr = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  function cleanChip(c) {
    if (typeof c === 'string') return cutStr(c, 200);
    if (!c || typeof c !== 'object' || typeof c.l !== 'string') return null;
    const o = { l: cutStr(c.l, 200) };
    ['t', 'o', 'cur', 'curId'].forEach(k => { if (typeof c[k] === 'string' && c[k]) o[k] = cutStr(c[k], 200); });
    ['min', 'max'].forEach(k => { if (typeof c[k] === 'number' && isFinite(c[k])) o[k] = c[k]; else if (typeof c[k] === 'string' && c[k]) o[k] = cutStr(c[k], 20); });
    if (c.price === true) o.price = true;
    if (Array.isArray(c.ref) && c.ref.length === 3 && (c.ref[0] === 'f' || c.ref[0] === 's')) {
      o.ref = [c.ref[0], typeof c.ref[1] === 'number' ? c.ref[1] : cutStr(c.ref[1], 100), typeof c.ref[2] === 'number' ? c.ref[2] : cutStr(c.ref[2], 100)];
    }
    return o;
  }
  function cleanShared(d) {
    if (!d || typeof d !== 'object') return null;
    const game = onPoe2Host() ? 'trade' : (d.g === 'trade2' ? 'trade2' : 'trade');
    const poe2 = d.g === 'trade2' ? 'poe2/' : '';
    const league = cutStr(d.l, 80), id = cutStr(d.i, 6000);
    if (!league || !/^[\w-]+$/.test(id)) return null;
    let url = `${location.origin}${urlBase({ game, poe2 })}${encodeURIComponent(league)}/${id}`;
    if (typeof d.u === 'string' && d.u.length < 30000 && /^(\/trade2?\/|https:\/\/(?:www\.)?pathofexile(?:2)?\.com\/trade2?\/)/.test(d.u)) url = d.u.startsWith('/') ? location.origin + d.u : d.u;
    const out = { name: cutStr(d.n, 120) || 'Search', game, poe2, league, id_search: id, url,
      chips: (Array.isArray(d.c) ? d.c.slice(0, 60) : []).map(cleanChip).filter(x => x !== null) };
    if (d.q && typeof d.q === 'object' && !Array.isArray(d.q) && JSON.stringify(d.q).length < 20000) out.qcache = d.q;
    return out;
  }
  async function importSharedFolder(raw) {
    const code = raw.replace(/\s+/g, '');
    if (!code.startsWith(SHARE_PREFIX)) throw new Error(T('notCode'));
    const data = await decodeRaw(code.slice(SHARE_PREFIX.length));
    if (!data || !Array.isArray(data.s)) throw new Error(T('badCode'));
    const items = data.s.slice(0, 100).map(cleanShared).filter(Boolean);
    if (!items.length) throw new Error(T('noSearchesInCode'));
    const f = { uid: uid(), type: 'folder', name: cutStr(data.n, 60) || T('sharedFolderName'), open: true, created: Date.now() };
    const used = new Set([f.uid]);
    const mkId = () => { let x; do { x = uid(); } while (used.has(x)); used.add(x); return x; };
    const kids = items.map(it => Object.assign(it, { uid: mkId(), created: Date.now(), folder: f.uid }));
    const arr = load(); arr.unshift(f, ...kids); store(arr); render();
    refreshPrices(false);   // fetch prices for the new searches
    return kids.length;
  }

  root.querySelector('#pss-impfolder').onclick = () => {
    const old = root.querySelector('#pss-impbox');
    if (old) { old.remove(); return; }
    const box = document.createElement('div'); box.id = 'pss-impbox'; box.className = 'pss-impbox pss-hide';
    box.innerHTML = '<textarea spellcheck="false"></textarea><div class="row"><button class="pss-btn" data-a="go"></button><button class="pss-btn" data-a="no"></button><span class="err"></span></div>';
    box.querySelector('textarea').placeholder = T('pasteCode'); box.querySelector('[data-a=go]').textContent = T('impGo'); box.querySelector('[data-a=no]').textContent = T('cancel');
    root.querySelector('#pss-tools').after(box);
    const ta = box.querySelector('textarea'), err = box.querySelector('.err');
    const go = async () => {
      err.textContent = '';
      try { const n = await importSharedFolder(ta.value); box.remove(); setStatus(T('imported', n)); setTimeout(() => setStatus(''), 3000); }
      catch (e) { err.textContent = e.message || 'Import failed'; }
    };
    box.querySelector('[data-a=go]').onclick = go;
    box.querySelector('[data-a=no]').onclick = () => box.remove();
    ta.focus();
  };

  async function captureCurrent() {
    const p = parseUrl();
    if (!p) { alert(T('aRunFirstSave')); return null; }
    // No network where possible: PoE2 URLs embed the query; only fall back to the API if needed
    let q = await decodeEmbedded(p.id);
    let name = readItemName();
    if (!q && !name) q = await fetchQuery(p);
    if (!name) name = await titleFor(q, p);
    let chips = q ? await chipsFromQuery(q, p) : null;
    if (!chips) chips = readChips();
    return { id_search: p.id, name, chips, url: location.href, league: p.league, game: p.game, poe2: p.poe2 };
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
    if (!parseUrl()) { alert(T('aRunFirstUpd')); return; }
    const cur = await captureCurrent();
    if (!cur) return;
    const arr = load(); const t = arr.find(x => x.uid === s.uid);
    if (!t) return;
    // keep the saved name (it may have been renamed), position and uid
    Object.assign(t, { id_search: cur.id_search, chips: cur.chips, url: cur.url, league: cur.league, game: cur.game, poe2: cur.poe2, updated: Date.now() });
    delete t.migV2; delete t.price; delete t.alert; delete t.hist;   // a different search: old price is not comparable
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
    if (!sd) { alert(T('aStatList')); return; }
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
    if (missing.length) alert(T('aSkipped') + '\n' + missing.join('\n'));
    const base = urlBase(p);
    location.href = `${base}${encodeURIComponent(p.league)}?q=${encodeURIComponent(JSON.stringify({ query: q, sort: { price: 'asc' } }))}`;
  }

  async function quickInsert() {
    const old = root.querySelector('#pss-choice'); if (old) old.remove();
    const p = parseUrl();
    if (!p) { alert(T('aRunFirstQuick')); return; }
    const q = await fetchQuery(p);
    if (!q) { alert(T('aReadCurrent')); return; }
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
      root.querySelector('.pss-save-row').after(box);
      return;
    }
    if (!set) { alert(T('aQuickType')); return; }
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
        if (!Array.isArray(data)) throw new Error(T('badFormat'));
        const have = new Set(load().map(x => x.uid));
        store(load().concat(data.filter(x => x && !have.has(x.uid) && (x.type === 'folder' ? x.name : (x.url && (x.name || x.title))))));
        render();
      } catch (e) { alert(T('impFailed') + e.message); }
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
      const p = { game: s.game, poe2: poe2Seg(s), league: s.league, id: s.id_search };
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

  // Old saves stored the buyout filter without its currency; rebuild those chips once from the saved query (no network unless the filter list is not cached).
  async function migratePrice() {
    const todo = load().filter(s => !s.migP && (s.chips || []).map(normChip).some(c => isPrice(c) && !c.cur));
    if (!todo.length) return;
    const upd = {};
    for (const s of todo) {
      const raw = await decodeRaw(s.id_search);
      const q = raw ? (raw.query || raw) : s.qcache;
      if (!q) { upd[s.uid] = null; continue; }
      upd[s.uid] = await chipsFromQuery(q, { game: s.game, poe2: poe2Seg(s), league: s.league, id: s.id_search });
    }
    const arr = load();
    arr.forEach(x => { if (x.uid in upd) { x.migP = true; if (upd[x.uid]) x.chips = upd[x.uid]; } });
    store(arr); render();
  }

  // ---------- Price-drop notifications ----------
  const WATCH_TTL = 15 * 60 * 1000;   // price-drop watched searches are re-checked every 15 minutes
  const DEAL_TTL = 60 * 1000;         // Buy-alert searches are re-checked about once a minute
  const DEAL_DUE = DEAL_TTL - 5000;   // due slightly early: a check stamps its time when it finishes, so a full 60 s would skip every other tick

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

  async function setDealNotify(uid, input) {
    const enabled = input.checked;
    const row = input.closest('.pss-item');
    const keepPanelOpen = !!(row && row.querySelector('.pss-watch'));
    const restorePanel = (saved) => {
      render();
      if (!keepPanelOpen) return;
      const liveRow = listEl.querySelector('.pss-item[data-uid="' + uid + '"]');
      const current = load().find(x => x.uid === uid) || saved;
      if (liveRow && current) openWatchPanel(liveRow, current, false, false);
    };
    if (enabled) {
      if (!('Notification' in window)) { showToast(T('dealNotifyUnsupported'), true); restorePanel(); return; }
      let permission = Notification.permission;
      if (permission !== 'granted' && permission !== 'denied') {
        try { permission = await Notification.requestPermission(); } catch (e) { permission = 'denied'; }
      }
      if (permission !== 'granted') { showToast(T('dealNotifyDenied'), true); restorePanel(); return; }
    }
    const arr = load(), s = arr.find(x => x.uid === uid);
    if (!s) return;
    if (enabled) s.dealNotify = true; else delete s.dealNotify;
    store(arr);
    restorePanel(s);
    if (enabled) refreshPrices(true, [uid]);
  }

  function notifyDealAvailable(s, price) {
    if (!s.dealNotify || !price || !price.deal || !('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      const n = new Notification(T('dealAvailableTitle'), {
        body: T('dealAvailableText', s.name || 'Search', price.amount, CUR_SHORT[price.currency] || price.currency),
        tag: 'pss-deal-' + s.uid
      });
      n.onclick = () => {
        window.focus();
        if (s.url) window.location.href = s.url;
        n.close();
      };
    } catch (e) { /* browser may block notifications while the page is inactive */ }
  }

  // Returns an alert object when the new price is a big enough drop from the previous one.
  function detectDrop(s, prev, cur) {
    if (!s.watch || !prev || !cur || prev.none || cur.none) return null;
    if (prev.currency !== cur.currency || !(prev.amount > 0)) return null;
    const pct = Math.round((prev.amount - cur.amount) / prev.amount * 100);
    if (pct < s.watch.pct) return null;
    return { from: prev.amount, to: cur.amount, currency: cur.currency, pct, total: cur.total, t: Date.now() };
  }

  function openWatchPanel(row, s, focusInput = true, toggle = true) {
    const old = row.querySelector('.pss-watch');
    if (old && toggle) { old.remove(); return; }
    if (old) old.remove();
    row.draggable = false;
    const box = document.createElement('div'); box.className = 'pss-watch';
    const mkBtn = (txt) => { const b = document.createElement('button'); b.className = 'pss-btn'; b.textContent = txt; return b; };
    const title = document.createElement('span'); title.className = 'pss-watch-title'; title.textContent = T('watchPanelTitle');
    const dropRow = document.createElement('div'); dropRow.className = 'pss-watch-row';
    const dropLeft = document.createElement('div'); dropLeft.className = 'pss-watch-left';
    const label = document.createElement('label'); label.textContent = T('watchLabel');
    const input = document.createElement('input'); input.className = 'pss-vin pss-pct'; input.value = s.watch ? s.watch.pct : 50;
    input.setAttribute('inputmode', 'decimal');
    input.id = 'pss-watch-pct-' + s.uid;
    label.htmlFor = input.id;
    const pctSign = document.createElement('span'); pctSign.textContent = '%';
    dropLeft.append(label, input, pctSign);
    const dropSwitch = document.createElement('label'); dropSwitch.className = 'pss-switch';
    const dropBox = document.createElement('input'); dropBox.type = 'checkbox'; dropBox.checked = !!s.watch;
    dropBox.setAttribute('aria-label', T('watchLabel'));
    const dropTrack = document.createElement('span'); dropTrack.className = 'pss-track';
    const dropState = document.createElement('span'); dropState.className = 'pss-state'; dropState.textContent = s.watch ? T('on') : T('off');
    dropSwitch.append(dropBox, dropTrack, dropState);
    dropRow.append(dropLeft, dropSwitch);
    box.append(title, dropRow);
    const dropToggle = dropBox;
    dropBox.onchange = () => {
      const n = Number(String(input.value).replace(',', '.'));
      if (dropBox.checked && !(n > 0 && n <= 100)) { dropBox.checked = false; input.classList.add('pss-bad'); input.focus(); return; }
      const arr = load(), t = arr.find(x => x.uid === s.uid);
      if (!t) return;
      const turningOn = dropBox.checked;
      if (turningOn) t.watch = { pct: n }; else { delete t.watch; delete t.alert; }
      store(arr); render();
      const liveRow = listEl.querySelector('.pss-item[data-uid="' + t.uid + '"]');
      if (liveRow) openWatchPanel(liveRow, t, false, false);
      if (turningOn) {
        if (typeof GM_notification !== 'function' && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
        notify(T('nWatchOn'), T('nWatchText', t.name || 'Search', n), null, 'pss-on-' + t.uid, 5000);
        if (!t.price) refreshPrices(true, [t.uid]);
      }
    };
    if (poe2Seg(s)) {
      const buyRow = document.createElement('div'); buyRow.className = 'pss-watch-row';
      const buyLeft = document.createElement('div'); buyLeft.className = 'pss-watch-left';
      const buyLabel = document.createElement('label'); buyLabel.textContent = T('dealNotify');
      buyLeft.append(buyLabel);
      const buySwitch = document.createElement('label'); buySwitch.className = 'pss-switch';
      const buyBox = document.createElement('input'); buyBox.type = 'checkbox'; buyBox.checked = !!s.dealNotify;
      buyBox.setAttribute('aria-label', T('dealNotify'));
      const buyTrack = document.createElement('span'); buyTrack.className = 'pss-track';
      const buyState = document.createElement('span'); buyState.className = 'pss-state'; buyState.textContent = s.dealNotify ? T('on') : T('off');
      buySwitch.append(buyBox, buyTrack, buyState);
      buyBox.onchange = () => setDealNotify(s.uid, buyBox);
      buyRow.append(buyLeft, buySwitch);
      box.appendChild(buyRow);
    }
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') dropToggle.click(); if (e.key === 'Escape') render(); };
    row.querySelector('.pss-mrow').after(box);
    if (focusInput) { input.focus(); input.select(); }
  }

  // ---------- Cheapest price (kept gentle on the trade site) ----------
  // Each refresh costs 2 requests per search; PoE2 fetches up to 10 offers in its second request.
  const PRICE_TTL = 30 * 60 * 1000;          // a price counts as fresh for 30 minutes
  const PRICE_GAP = 7000;                    // pause between searches
  const PRICE_CHECK_EVERY = 5 * 60 * 1000;   // how often to look for stale prices (cheap, local)
  const BACKOFF_KEY = 'poe_saver_price_backoff';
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
  function fmtEta(sec) {
    sec = Math.max(0, Math.round(sec));
    const m = Math.floor(sec / 60);
    return m ? `${m}:${String(sec % 60).padStart(2, '0')}` : `${sec}s`;
  }
  function loadText(uid) {
    const ld = loading.get(uid); if (!ld) return '';
    const sec = Math.floor((Date.now() - ld.start) / 1000);
    return ld.active ? `${sec}s / ~${expectedSec()}s` : T('inQueue', sec);
  }
  function tickLoading() {
    listEl.querySelectorAll('.pss-load-t').forEach(el => {
      const ld = loading.get(el.dataset.uid); if (!ld) return;
      el.textContent = loadText(el.dataset.uid);
      el.classList.toggle('pss-slow', ld.active && (Date.now() - ld.start) / 1000 > expectedSec() * 2 + 2);
    });
  }
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const setStatus = (t) => { const el = root.querySelector('#pss-status'); if (el) el.textContent = t || ''; };

  function ageText(t) {
    const m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return T('justNow');
    if (m < 60) return T('minAgo', m);
    const h = Math.floor(m / 60);
    return h < 48 ? T('hAgo', h) : T('dAgo', Math.floor(h / 24));
  }

  // ---------- Price history (last 20 priced checks, drawn as a sparkline) ----------
  const HIST_KEEP = 40;   // priced points stored per search; the chart shows the last 20
  function histPoints(s) {
    let pts = (Array.isArray(s.hist) ? s.hist : []).filter(p => p && typeof p.a === 'number' && p.c);
    if (!pts.length && s.price && !s.price.none && typeof s.price.amount === 'number')
      pts = [{ a: s.price.amount, c: s.price.currency, t: s.price.t }];
    if (!pts.length) return { pts: [], cur: null };
    const cur = pts[pts.length - 1].c;
    return { pts: pts.filter(p => p.c === cur).slice(-20), cur };
  }
  function openHistPanel(row, s) {
    const old = row.querySelector('.pss-histpop');
    if (old) { old.remove(); return; }
    row.draggable = false;
    const box = document.createElement('div'); box.className = 'pss-histpop'; box.setAttribute('role', 'dialog');
    const head = document.createElement('div'); head.className = 'pss-hist-head';
    const title = document.createElement('span'); title.textContent = T('histTitle');
    const x = document.createElement('button'); x.className = 'pss-btn pss-icon pss-hist-x'; x.textContent = '\u2715'; x.title = T('cancel'); x.setAttribute('aria-label', T('cancel'));
    x.onclick = () => box.remove();
    head.append(title, x);
    box.appendChild(head);
    const hp = histPoints(load().find(x => x.uid === s.uid) || s);   // fresh copy: prices land in storage without a re-render
    if (!hp.pts.length) {
      const em = document.createElement('div'); em.className = 'pss-hist-empty'; em.textContent = T('histEmpty');
      box.appendChild(em);
    } else {
      const pts = hp.pts;
      const W = 260, H = 64, PAD = 7;
      const vals = pts.map(p => p.a);
      let mn = Math.min(...vals), mx = Math.max(...vals);
      if (mx <= mn) { const d = Math.max(Math.abs(mx) * 0.05, 1); mn -= d; mx += d; }
      const xy = pts.map((p, i2) => {
        const px = pts.length === 1 ? W / 2 : PAD + i2 * (W - 2 * PAD) / (pts.length - 1);
        const py = H - PAD - (p.a - mn) / (mx - mn) * (H - 2 * PAD);
        return [px, py];
      });
      const line = xy.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      const area = pts.length > 1 ? `<polygon points="${line} ${W - PAD},${H - PAD} ${PAD},${H - PAD}" fill="#e8c765" opacity="0.14" stroke="none"/>` : '';
      const dots = xy.map((p, i2) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i2 === xy.length - 1 ? 3.4 : 2}" fill="#f4d98a" stroke="#1b1610" stroke-width="1"/>`).join('');
      const cu = CUR_SHORT[hp.cur] || hp.cur;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none'); svg.classList.add('pss-hist-svg');
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', T('histStats', Math.min(...vals), Math.max(...vals), cu, pts.length));
      svg.innerHTML = area + (pts.length > 1 ? `<polyline points="${line}" fill="none" stroke="#e8c765" stroke-width="2"/>` : '') + dots;
      const stats = document.createElement('div'); stats.className = 'pss-hist-stats';
      stats.textContent = `${T('histStats', Math.min(...vals), Math.max(...vals), cu, pts.length)} · ${T('histLast', ageText(pts[pts.length - 1].t))}`;
      box.append(svg, stats);
    }
    row.querySelector('.pss-hd').after(box);
    x.focus();
  }

  function paintPrice(row, s) {
    const el = row.querySelector('.pss-price');
    if (!el) return;
    el.innerHTML = '';
    el.style.cursor = '';
    const ld = loading.get(s.uid);
    el.classList.toggle('pss-loading', !!ld);
    if (ld) {
      const sp = document.createElement('span'); sp.className = 'pss-spin';
      const lb = document.createElement('b'); lb.textContent = ld.active ? T('checking') : T('queued');
      const lt = document.createElement('span'); lt.className = 'pss-sub pss-load-t'; lt.dataset.uid = s.uid; lt.textContent = loadText(s.uid);
      const row = document.createElement('span'); row.className = 'pss-ld-row';
      el.title = ld.active ? T('checkingTip') : T('queuedTip');
      el.onclick = null; el.removeAttribute('tabindex'); el.removeAttribute('role'); el.style.cursor = 'progress';
      row.append(sp, lb);
      el.append(row, lt);
      return;
    }
    el.title = T('refreshTip');
    el.onclick = () => refreshPrices(true, [s.uid]);
    el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-label', T('refreshTip'));
    el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); refreshPrices(true, [s.uid]); } };
    const pr = s.price;
    const offer = !!poe2Seg(s) && pr && !pr.none && (pr.deal === 'travel' || pr.deal === 'whisper');
    let buyBtn = null;
    if (offer) {
      buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = 'pss-deal' + (pr.deal === 'whisper' ? ' pss-whisper' : '');
      buyBtn.title = pr.deal === 'whisper' ? T('whisperTip') : T('travelTip');
      buyBtn.setAttribute('aria-label', buyBtn.title);
      const ico = document.createElement('span'); ico.className = 'pss-deal-ico'; ico.setAttribute('aria-hidden', 'true'); ico.innerHTML = pr.deal === 'whisper' ? '&#9993;' : '&#8962;'; buyBtn.appendChild(ico);
      const label = document.createElement('span'); label.textContent = T('buyAction'); buyBtn.appendChild(label);
      buyBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); executeDeal(s.uid, buyBtn); };
      buyBtn.onkeydown = (e) => e.stopPropagation();
    }
    const main = document.createElement('b');
    const sub = document.createElement('span'); sub.className = 'pss-sub';
    if (!pr) { main.textContent = '\u2014'; sub.textContent = T('notChecked'); }
    else if (pr.none) { main.textContent = T('noListings'); sub.textContent = ageText(pr.t); sub.classList.add('pss-age'); }
    else {
      main.textContent = `${pr.amount} ${CUR_SHORT[pr.currency] || pr.currency}`;
      sub.textContent = ageText(pr.t); sub.classList.add('pss-age');
    }
    if (buyBtn && !pr.none) {
      const priceRow = document.createElement('span'); priceRow.className = 'pss-price-top';
      priceRow.append(main, buyBtn);
      el.appendChild(priceRow);
    } else el.appendChild(main);
    el.appendChild(sub);
    if (s.alert) {
      const d = document.createElement('span'); d.className = 'pss-drop';
      const cu = CUR_SHORT[s.alert.currency] || s.alert.currency;
      d.textContent = `\u25bc ${s.alert.from} \u2192 ${s.alert.to} ${cu} (\u2212${s.alert.pct}%)`;
      d.title = T('dropTip', ageText(s.alert.t));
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
      if (s) {
        paintPrice(row, s);
        const cb = row.querySelector('.pss-watch-deal input');
        if (cb) cb.checked = !!s.dealNotify;
      }
    });
  }

  // ---------- Copy item (for Path of Building), PoE2 trade results only ----------
  function cleanModText(el) {
    let t = (el.innerText || '').trim();
    if (el.classList.contains('item-mod')) t = t.split('\n').map(x => x.trim()).filter(Boolean)[0] || '';
    else t = t.replace(/\s*\n\s*/g, ' ');
    if (t) return t;
    return (el.textContent || '').replace(/\[[^\]]*\]/g, '').replace(/\b[PS]\d+\b/g, '').replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
  }
  function poe2ItemText(pop) {
    const pc = String(pop.className || '');
    const rarity = /--unique/.test(pc) ? 'Unique' : /--rare/.test(pc) ? 'Rare' : /--magic/.test(pc) ? 'Magic' : 'Normal';
    const head = [...pop.querySelectorAll('.item-popup__header-line')].map(e => (e.innerText || e.textContent || '').trim()).filter(Boolean);
    const content = pop.querySelector('.item-popup__content');
    if (!head.length || !content) return null;
    const sections = [];
    let cur = [];
    const flush = () => { if (cur.length) sections.push(cur); cur = []; };
    for (const el of content.children) {
      const cls = String(el.className || '');
      if (cls.includes('item-popup__separator')) { flush(); continue; }
      const t = cleanModText(el);
      if (!t || t.startsWith('~price')) continue;
      if (cls.includes('item-popup__property--requirements')) {
        cur.push('Requirements:');
        t.replace(/^Requires:\s*/, '').split(',').map(x => x.trim()).filter(Boolean).forEach(part => {
          const lv = part.match(/^Level\s+(.+)$/);
          const at = part.match(/^(\d+)\s+(Str|Dex|Int)$/);
          cur.push(lv ? `Level: ${lv[1]}` : at ? `${at[2]}: ${at[1]}` : part);
        });
        continue;
      }
      cur.push(t);
    }
    flush();
    if (!sections.length) return null;
    let itemClass = '';
    if (sections[0].length && !sections[0][0].includes(':')) itemClass = sections[0].shift();
    const headLines = [...(itemClass ? [`Item Class: ${itemClass}`] : []), `Rarity: ${rarity}`, ...head];
    return headLines.join('\n') + '\n--------\n' + sections.filter(x => x.length).map(x => x.join('\n')).join('\n--------\n');
  }
  function addCopyButtons() {
    document.querySelectorAll('.resultset > .row').forEach(row => {
      if (row.querySelector('.pss-copy-btn')) return;
      const pop = row.querySelector('.item-popup--poe2');
      const host = row.querySelector('.btns');
      if (!pop || !host) return;
      const b = document.createElement('button');
      b.className = 'btn btn-xs btn-default pss-copy-btn';
      b.type = 'button';
      b.textContent = T('copyItem');
      b.onclick = (e) => {
        e.preventDefault(); e.stopPropagation();
        const txt = poe2ItemText(row.querySelector('.item-popup--poe2') || pop);
        if (!txt) return;
        const done = () => { const old = b.textContent; b.textContent = T('copied'); setTimeout(() => { b.textContent = old; }, 1600); };
        if (typeof GM_setClipboard === 'function') { try { GM_setClipboard(txt, 'text'); done(); return; } catch { /* fall through */ } }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => {});
      };
      host.appendChild(b);
    });
  }
  let copyQueued = false;
  new MutationObserver(() => {
    if (copyQueued) return;
    copyQueued = true;
    requestAnimationFrame(() => { copyQueued = false; addCopyButtons(); });
  }).observe(document.body, { childList: true, subtree: true });
  addCopyButtons();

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
    const g = s.game, rp = poe2Seg(s);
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
    const scan = await scanOffers(g, rp, sj, null, rp ? DEAL_BATCH : 1);
    if (scan.error) return { fail: true };
    const pr = scan.cheapest;
    if (!pr) return { price: { none: true, total: sj.total, t }, cached };
    const price = { amount: pr.amount, currency: pr.currency, type: pr.type, total: sj.total, t };
    if (scan.candidate) price.deal = scan.candidate.mode;
    return { price, cached };
  }

  const DEAL_SCAN_LIMIT = 30;
  const DEAL_BATCH = 10;
  const dealBusy = new Set();
  const dealPriceKey = (p) => p && !p.none && Number.isFinite(Number(p.amount)) && p.currency
    ? `${Number(p.amount)}|${String(p.currency).toLowerCase()}` : '';
  const offerPriceMatches = (a, b) => !!dealPriceKey(a) && dealPriceKey(a) === dealPriceKey(b);

  async function fetchDealListings(game, realm, ids, queryId) {
    const g = game === 'trade2' ? 'trade2' : 'trade';
    const rp = realm || '';
    const url = `/api/${g}/fetch/${ids.join(',')}?query=${encodeURIComponent(queryId)}${rp ? `&realm=${encodeURIComponent(rp.replace(/\/$/, ''))}` : ''}`;
    const res = await api(url);
    if (!res.ok) return null;
    return (await res.json()).result || [];
  }

  // Look through contiguous cheapest-price offers; Travel wins over Whisper. Tokens stay in local variables.
  async function scanOffers(g, rp, sj, expectedPrice, limit) {
    const ids = sj.result.slice(0, limit);
    let cheapest = null;
    const travel = [], whisper = [];
    for (let i = 0; i < ids.length; i += DEAL_BATCH) {
      const batch = await fetchDealListings(g, rp, ids.slice(i, i + DEAL_BATCH), sj.id);
      if (!batch) return { error: 'failed' };
      if (i === 0) {
        const first = batch.find(x => x && x.id === ids[0]);
        cheapest = first && first.listing && first.listing.price;
        if (!cheapest) return { cheapest: null, candidate: null };
        if (expectedPrice && !offerPriceMatches(cheapest, expectedPrice)) return { error: 'changed', cheapest };
      }
      batch.forEach(item => {
        const listing = item && item.listing;
        if (!listing || !offerPriceMatches(listing.price, cheapest)) return;
        if (listing.hideout_token && listing.price.type === '~b/o') travel.push({ mode: 'travel', token: listing.hideout_token, listing });
        else if (listing.whisper_token && listing.account && listing.account.online) whisper.push({ mode: 'whisper', token: listing.whisper_token, listing });
      });
      if (travel.length) break;
      if (batch.some(x => x && x.listing && !offerPriceMatches(x.listing.price, cheapest))) break;
      if (i + DEAL_BATCH < ids.length) await sleep(600);
    }
    return { candidate: travel[0] || whisper[0] || null, cheapest };
  }

  // Click-only: re-search, confirm the cheapest price is unchanged, then look at up to DEAL_SCAN_LIMIT offers
  // (10 per fetch, the API maximum). Tokens stay in local variables and are never stored.
  async function freshDealListings(s, expectedPrice) {
    const g = s.game, rp = poe2Seg(s), L = encodeURIComponent(s.league);
    let q = await decodeEmbedded(s.id_search);
    if (!q && s.qcache) q = s.qcache;
    if (!q) {
      const stateRes = await api(`/api/${g}/search/${rp}${L}/${s.id_search}`);
      if (!stateRes.ok) return { error: 'failed' };
      q = (await stateRes.json()).query;
      if (!q) return { error: 'failed' };
      await sleep(1200);
    }
    const sr = await api(`/api/${g}/search/${rp}${L}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: q, sort: { price: 'asc' } })
    });
    if (!sr.ok) return { error: 'failed' };
    const sj = await sr.json();
    if (!sj.result || !sj.result.length) return { error: 'none' };
    return scanOffers(g, rp, sj, expectedPrice, DEAL_SCAN_LIMIT);
  }

  async function postTradeWhisper(game, token, continuation) {
    const res = await api(`/api/${game}/whisper`, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ token, ...(continuation ? { continue: continuation } : {}) })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new Error((data.error && data.error.message) || 'Trade action failed');
    return data;
  }

  async function executeDeal(uidValue, button) {
    if (dealBusy.has(uidValue)) return;
    const saved = load().find(x => x.uid === uidValue);
    if (!saved || !poe2Seg(saved) || !saved.price || saved.price.none) return;
    dealBusy.add(uidValue);
    button.disabled = true; const bl = button.lastElementChild; if (bl) bl.textContent = T('buyBusy');
    try {
      const result = await freshDealListings(saved, saved.price);
      if (result.error === 'changed') {
        const arr = load(), t = arr.find(x => x.uid === uidValue);
        if (t && result.cheapest) {
          t.price = { amount: result.cheapest.amount, currency: result.cheapest.currency, type: result.cheapest.type, total: null, t: Date.now() };
          store(arr);
        }
        showToast(T('buyPriceChanged')); render(); return;
      }
      if (result.error === 'failed') { showToast(T('buyFailed'), true); return; }
      if (result.error || !result.candidate) {
        const arr = load(), t = arr.find(x => x.uid === uidValue);
        if (t && t.price) { delete t.price.deal; store(arr); }
        showToast(T('buyNoMatch')); render(); return;
      }
      const c = result.candidate, listing = c.listing;
      const arr = load(), t = arr.find(x => x.uid === uidValue);
      if (t && t.price) { t.price.deal = c.mode; store(arr); }
      const live = document.querySelector('#pss .pss-item[data-uid="' + uidValue + '"] .pss-deal');
      if (live) { live.classList.toggle('pss-whisper', c.mode === 'whisper'); const ic = live.querySelector('.pss-deal-ico'); if (ic) ic.innerHTML = c.mode === 'whisper' ? '&#9993;' : '&#8962;'; live.title = c.mode === 'whisper' ? T('whisperTip') : T('travelTip'); }
      if (c.mode === 'travel') {
        const sent = await postTradeWhisper(saved.game, c.token);
        if (!sent.success && sent.continue) {
          const continued = await postTradeWhisper(saved.game, c.token, sent.continue);
          showToast(continued.success ? T('buyInDemandSent') : T('buyTravelFailed'), !continued.success);
        } else showToast(sent.success ? T('buyTravelSent') : T('buyTravelFailed'), !sent.success);
      } else {
        const seller = (listing.account && listing.account.name) || '?';
        const sent = await postTradeWhisper(saved.game, c.token);
        showToast(sent.success ? T('buyWhisperSent', seller) : T('buyFailed'), !sent.success);
      }
    } catch (e) {
      showToast(e && e.message === 'limited' ? T('limitedPaused', 1) : T('buyFailed'), true);
    } finally {
      dealBusy.delete(uidValue);
      const cur = document.querySelector('#pss .pss-item[data-uid="' + uidValue + '"] .pss-deal');
      if (cur) { cur.disabled = false; const l2 = cur.lastElementChild; if (l2) l2.textContent = T('buyAction'); }
    }
  }

  // Only one price run at a time. The lock is a Web Lock: the browser drops it by itself the moment the page
  // is reloaded or closed, so reloading the trade site can never leave a stale "another tab" lock behind.
  const LOCK_NAME = 'poe-saver-price-run';

  // `only` = specific searches (a click, a fresh save, a new import); they jump the queue if a run is already going.
  async function refreshPrices(force, only) {
    if (only) { only.forEach(u => loading.set(u, { start: Date.now(), active: false })); repaintPrices(); }
    const giveUp = (msg) => {
      if (only) { only.forEach(u => loading.delete(u)); repaintPrices(); }
      if (msg) setStatus(msg);
    };
    if (priceRun) { if (only) prio.push(...only); return; }
    const backoff = parseInt(GM_getValue(BACKOFF_KEY, 0), 10) || 0;
    if (Date.now() < backoff) { giveUp(T('limitedRetry', Math.ceil((backoff - Date.now()) / 60000))); return; }
    if (!navigator.locks || !navigator.locks.request) return runPrices(force, only, giveUp);
    return navigator.locks.request(LOCK_NAME, { ifAvailable: true }, (lock) => {
      if (!lock) { giveUp(only ? T('otherTab') : ''); return; }
      return runPrices(force, only, giveUp);
    });
  }

  async function runPrices(force, only, giveUp) {
    const now = Date.now();
    const activeId = getActive();   // the search being viewed goes first
    const todo = load()
      .filter(s => s.id_search && (only ? only.includes(s.uid) : (force || (
        (!s.price || now - s.price.t > (s.dealNotify ? DEAL_DUE : s.watch ? WATCH_TTL : PRICE_TTL)) &&
        now - (s.priceFail || 0) > (s.dealNotify ? DEAL_DUE : 6 * 3600 * 1000) &&
        (s.watch || s.dealNotify || document.visibilityState === 'visible')   // hidden tabs check watched/notification searches
      ))))
      .sort((a, b) => ((b.uid === activeId) - (a.uid === activeId)) || ((b.watch || b.dealNotify ? 1 : 0) - (a.watch || a.dealNotify ? 1 : 0)) || ((a.price && a.price.t) || 0) - ((b.price && b.price.t) || 0));
    if (!todo.length) { giveUp(force ? T('upToDate') : ''); if (force) setTimeout(() => setStatus(''), 3000); return; }
    priceRun = true;
    todo.forEach(x => loading.set(x.uid, { start: Date.now(), active: false }));   // everyone shows as queued up front
    repaintPrices();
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
        const nm = String(s.name || 'Search');
        const short = nm.length > 16 ? nm.slice(0, 15) + '\u2026' : nm;
        const rem = todo.length - i;
        setStatus(rem > 0 ? `${i}/${todo.length} · ${short} · ${T('etaLeft', fmtEta(rem * (PRICE_GAP / 1000 + expectedSec())))}` : `${i}/${todo.length} · ${short}`);
        loading.set(s.uid, { start: Date.now(), active: true }); repaintPrices();
        const t0 = Date.now();
        let r;
        try { r = await fetchPrice(s); } finally { loading.delete(s.uid); }
        if (r && r.price) {
          recordDuration(Date.now() - t0);
          const arr = load(); const t = arr.find(x => x.uid === s.uid);
          if (t) {
            const hadDeal = !!(t.price && (t.price.deal === 'travel' || t.price.deal === 'whisper'));
            const hasDeal = !!(r.price.deal === 'travel' || r.price.deal === 'whisper');
            const drop = detectDrop(t, t.price, r.price);
            t.price = r.price; delete t.priceFail; if (r.cached) t.qcache = r.cached;
            if (!r.price.none && typeof r.price.amount === 'number')
              t.hist = (Array.isArray(t.hist) ? t.hist : []).concat({ a: r.price.amount, c: r.price.currency, t: r.price.t }).slice(-HIST_KEEP);
            if (drop) {
              t.alert = drop;
              notify(T('nDrop') + (t.name || 'Search'),
                T('nDropText', drop.from, drop.to, CUR_SHORT[drop.currency] || drop.currency, drop.pct, drop.total),
                t.url, 'pss-drop-' + t.uid, 0);
            }
            store(arr);
            if (t.dealNotify && !hadDeal && hasDeal) notifyDealAvailable(t, r.price);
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
      setStatus(e && e.message === 'limited' ? T('limitedPaused', Math.ceil((b - Date.now()) / 60000)) : T('updFailed'));
    } finally {
      priceRun = false;
      loading.clear(); prio.length = 0; repaintPrices();
    }
  }

  root.querySelector('#pss-prices').onclick = () => refreshPrices(true);
  root.querySelector('#pss-clear-all').onclick = () => {
    const list = load();
    if (!list.length) { showToast(T('clearAllEmpty')); return; }
    if (!confirm(T('clearAllConfirm', list.filter(x => x.type !== 'folder').length))) return;
    store([]); setActive(''); render();
    showToast(T('clearAllDone'));
  };
  setTimeout(() => refreshPrices(false), 4000);
  setInterval(() => refreshPrices(false), PRICE_CHECK_EVERY);
  setInterval(() => { if (load().some(x => x.dealNotify && x.id_search)) refreshPrices(false); }, DEAL_TTL);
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
  applyLang();
  migrate();
  migratePrice();
  expandFilters();
})();
