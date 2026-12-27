/* GoTaku plugin for BlooBZ (anime, sub and dub, several qualities).
   BlooBZ (GPL-3.0).
   Not tested against the live site yet: the test log shows every step, send it back if something fails. */
(() => {
  const SITE0 = 'https://gotaku.to';
  const FIREBASE = ['https://cloud', 'streampluginhelper-default-rtdb.firebaseio.com/.json'].join('');
  const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const BROWSER = { 'Accept-Language': 'en-US,en;q=0.9', 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Site': 'cross-site', 'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"', 'sec-ch-ua-mobile': '?0', 'sec-ch-ua-platform': '"Windows"' };
  const SEP = '@@';
  const log = m => { try { BZ.log(String(m)); } catch (e) { /* ignore */ } };
  const wait = (p, ms, d) => Promise.race([p, new Promise(res => setTimeout(() => res(d), ms))]);
  const enc = encodeURIComponent;
  const clean = s => String(s || '').replace(/[|~,^]/g, ' ').replace(/\s+/g, ' ').trim();
  const C = () => BZ.crypto;
  const apiSeed = [30, 99, 206, 236, 176, 26, 228, 147, 55, 35, 152, 123, 6, 17, 126, 179, 40, 181, 197, 210, 194, 90, 232, 35, 247, 20, 130, 43, 71, 117, 123, 82];
  const manifestSeed = () => C().unhex('458e5403c40a7333' + '2706df406193dd6b' + '040a2ea97a6bb59b' + '52b294a61006e6ef');
  const b64u = a => C().b64e(a).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64ud = s => { s = String(s).trim().replace(/-/g, '+').replace(/_/g, '/'); return C().b64d(s + '='.repeat((4 - s.length % 4) % 4)); };
  const rnd = n => Array.from({ length: n }, () => Math.floor(Math.random() * 256));

  let SITE = SITE0, checked = 0;
  const site = async () => {
    if (1) { return SITE; }
    if (Date.now() - checked < 600000) { return SITE; }
    checked = Date.now();
    try { const r = await wait((typeof BZ.nat === 'function' ? BZ.nat(FIREBASE, { method: 'GET', headers: {}, ua: WIN }) : BZ.get(FIREBASE, { ua: WIN })), 6000, { body: '' }); const v = JSON.parse(String(r.body || '{}')).gotaku; if (v && /^https?:/.test(v)) { SITE = String(v).replace(/\/+$/, ''); } } catch (e) { /* default */ }
    return SITE;
  };
  const siteHdr = extra => Object.assign({ referer: SITE + '/', accept: 'application/json' }, BROWSER, { 'Sec-Fetch-Site': 'same-origin' }, extra || {});
  const bytesOf = r => { try { return r && r.bodyB64 ? C().b64d(String(r.bodyB64)) : null; } catch (e) { return null; } };

  /* the site limits how fast it is asked (answers 429): requests go out one after another with a small gap, a 429 waits and tries again,
     and an answer is kept for a minute so the same page is not asked twice */
  let lastAt = 0, chain = Promise.resolve();
  const slot = () => { const t = chain.then(async () => { const w = lastAt + 300 - Date.now(); if (w > 0) { await new Promise(res => setTimeout(res, w)); } lastAt = Date.now(); }); chain = t.catch(() => {}); return t; };
  const MEM = {};
  const getBytes = async (url, headers) => {
    const hit = MEM[url]; if (hit && Date.now() - hit.t < 60000) { return hit.b; }
    for (let i = 0; i < 5; i++) {
      try {
        await slot();
        const r = await wait(BZ.nat(url, { method: 'GET', headers, ua: WIN, binary: true }), 15000, null);
        if (r && r.status >= 200 && r.status < 300) { const b = bytesOf(r); if (/\/api\/v1\//.test(url)) { MEM[url] = { t: Date.now(), b }; } return b; }
        if (r && r.status !== 426 && r.status !== 429) { log('GET ' + url.replace(/^https?:\/\/[^/]+/, '').slice(0, 60) + ' -> ' + r.status); return null; }
        if (r && r.status === 429) { log('slow down (429), waiting'); }
      } catch (e) { log('fetch failed: ' + e.message); }
      await new Promise(res => setTimeout(res, 900 + i * 900));
    }
    return null;
  };
  const unseal = body => {
    if (!body || body.length <= 29 || body[0] !== 10) { return null; }
    try {
      const key = C().hkdfSha256(apiSeed, [], C().utf8('api-seal|v1'), 32);
      return C().zlibInflate(C().gcmDec(body.slice(13), key, body.slice(1, 13), []));
    } catch (e) { log('unseal: ' + e.message); return null; }
  };
  const api = async (path, k) => {
    await site();
    const url = SITE + '/api/v1/' + path + (k ? (path.indexOf('?') >= 0 ? '&' : '?') + 'k=10' : '');
    const b = await getBytes(url, siteHdr());
    if (!b) { throw new Error('GoTaku did not answer (' + path.split('?')[0] + ')'); }
    const plain = unseal(b) || b;
    try { return JSON.parse(C().str(plain)); } catch (e) { throw new Error('GoTaku sent an answer that could not be read (' + path.split('?')[0] + ')'); }
  };

  const card = t => (t && t.id && t.name) ? { id: String(t.id), title: String(t.name), poster: t.poster_url || t.backdrop_url || '', badge: t.year ? String(t.year) : '' } : null;
  const titles = async params => { const q = Object.keys(params).map(k => k + '=' + enc(params[k])).join('&'); const j = await api('titles?' + q); return (j.data || []).map(card).filter(Boolean); };

  /* ---- stream: embed page -> sealed manifest -> decrypting local proxy ---- */
  const manifest = async (base, stamp) => {
    const nonce = rnd(16), iv = rnd(12), M = manifestSeed();
    const payload = C().utf8('{"nonce":"' + b64u(nonce) + '","stamp":"' + stamp + '"}');
    const path = b64u(iv.concat(C().gcmEnc(payload, M, iv, [])));
    const b = await getBytes(base + '/' + path, siteHdr({ accept: 'text/plain' }));
    if (!b) { return null; }
    try {
      const key = C().hkdfSha256(M, nonce, C().utf8('manifest-resp|v1'), 32);
      const blob = b64ud(C().str(b));
      const j = JSON.parse(C().str(C().gcmDec(blob.slice(12), key, blob.slice(0, 12), [])));
      if (!j.source || !j.token || !j.keySeed) { return null; }
      return { source: j.source, token: j.token, exp: j.expiresAt || 0, seed: b64ud(j.keySeed), stamp: j.stamp || stamp, segBytes: (j.obf && j.obf.segmentBytes) || 0 };
    } catch (e) { log('manifest: ' + e.message); return null; }
  };

  const openStream = async embedUrl => {
    const page = /^https?:/.test(embedUrl) ? embedUrl : SITE + embedUrl;
    const hb = await getBytes(page, Object.assign({ referer: SITE + '/', accept: '*/*' }, BROWSER));
    const html = hb ? C().str(hb) : '';
    const mb = (/data-manifest-base="([^"]+)"/.exec(html) || [])[1], ms = (/data-manifest-stamp="([^"]+)"/.exec(html) || [])[1];
    log('embed ' + page.replace(/^https?:\/\//, '').slice(0, 50) + ' -> ' + html.length + ' chars, manifest ' + (mb ? 'found' : 'missing'));
    if (!mb || !ms) { throw new Error('The player page did not give a manifest.'); }
    let m = null;
    for (let i = 0; i < 3 && !m; i++) { m = await manifest(mb, ms); }
    if (!m) { throw new Error('The manifest could not be opened (the site may have rotated its key).'); }
    const embedOrigin = new URL(mb).origin;
    const src = new URL(m.source);
    log('manifest ok: segmentBytes ' + m.segBytes + ', source ' + src.host + src.pathname.replace(/[^/]{14,}/g, s => s.slice(0, 6) + '~').slice(0, 80));
    const hdr = { referer: embedOrigin + '/', origin: embedOrigin, ua: WIN, extra: Object.assign({ Accept: '*/*' }, BROWSER) };
    const proxies = {};
    /* the token and expiry sit in the path of every cdn address: always use the fresh ones */
    const fresh = u => { try { const p = u.pathname.split('/'); if (p[1] === 'p' && p.length > 4) { p[3] = String(m.exp); p[4] = m.token; u.pathname = p.join('/'); } } catch (e) { /* keep */ } return u; };
    /* playlist addresses have no .m3u8 ending, so the helper is told which ones are playlists (bzl=1) */
    const routed = (ref, from, isList) => {
      const u = fresh(new URL(ref, from));
      return proxyFor(u.origin).url + (u.pathname + u.search).replace(/^\//, '') + (isList ? (u.search ? '&' : '?') + 'bzl=1' : '');
    };
    const plKey = u => C().hkdfSha256(m.seed, C().utf8(m.token), C().utf8('pl|v1'), 32);
    const proxyFor = origin => {
      if (proxies[origin]) { return proxies[origin]; }
      const px = BZ.proxy.create({
        base: origin + '/', headers: hdr,
        playlist: (path, b64) => {
          const raw = C().b64d(b64);
          let text;
          try { text = C().str(C().gcmDec(raw.slice(12), plKey(), raw.slice(0, 12), [])); } catch (e) { log('playlist not opened: ' + path.slice(0, 40) + ' ' + e.message); return null; }
          if (!/^#EXTM3U/.test(text)) { log('playlist not text: ' + path.slice(0, 40)); return null; }
          const from = origin + '/' + path;
          const master = /#EXT-X-STREAM-INF/.test(text);
          const out = text.split(/\r?\n/).filter(Boolean).map(l => {
            if (l.charAt(0) === '#') { return l.replace(/URI="([^"]+)"/, (x, u) => 'URI="' + routed(u, from, /^#EXT-X-MEDIA/.test(l)) + '"'); }
            return routed(l, from, master);
          }).join('\n');
          log('playlist ' + path.replace(/[^/]{14,}/g, s => s.slice(0, 6) + '~').slice(-60) + ': ' + text.length + ' chars, ' + out.split('\n').length + ' lines');
          return { bodyB64: C().b64e(C().utf8(out)), contentType: 'application/vnd.apple.mpegurl' };
        },
        head: m.segBytes > 0 ? { bytes: m.segBytes, fn: (path, b64) => {
          const data = C().b64d(b64);
          const parts = ('/' + path).split('/').filter(Boolean).slice(2).join('/');
          const id = parts.lastIndexOf('.') >= 0 ? parts.slice(0, parts.lastIndexOf('.')) : parts;
          const d = C().sha256(C().utf8(id));
          return C().b64e(C().ctr(data, m.seed, d.slice(0, 8).concat([0, 0, 0, 0, 0, 0, 0, 0]), 16));
        } } : undefined
      });
      if (!px || !px.url) { throw new Error('This needs a newer BlooBZ app (local proxy).'); }
      proxies[origin] = px; return px;
    };
    return routed(m.source, m.source, true);
  };

/*DOM-START*/
/* Site address helper shared by the plugins: an address list per site, automatic switching when one stops answering,
   the Site address setting, and a remembered working address.
   Use: DOM.wrap(plugin, { id, key, domains: [...], valid: /marker in the real page/, get: () => current, set: u => {...} }) returns the plugin. */
const DOM = (() => {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const log = m => { try { BZ.log(String(m)); } catch (e) { /* ignore */ } };
  const wait = (p, ms, dflt) => Promise.race([p, new Promise(res => setTimeout(() => res(dflt), ms))]);
  const FIREBASE = ['https://cloud', 'streampluginhelper-default-rtdb.firebaseio.com/.json'].join('');
  const ADDR = ['https://raw.githubusercontent.com/', 'Saurabh', 'Kaperwan/Utils/refs/heads/main/urls.json'].join('');
  const clean = u => String(u || '').trim().replace(/\/+$/, '');
  const lists = {};
  const remote = async (url, keys) => {
    try {
      if (!lists[url]) { lists[url] = wait(typeof BZ.nat === 'function' ? BZ.nat(url, { method: 'GET', headers: {}, ua: UA }) : BZ.get(url, { ua: UA }), 6000, { body: '' }).then(r => JSON.parse(String(r.body || '{}'))).catch(() => ({})); }
      const j = await lists[url]; const out = [];
      keys.forEach(k => { const v = j && j[k]; if (v && /^https?:/.test(v)) { out.push(clean(v)); } });
      return out;
    } catch (e) { return []; }
  };
  const PARK = /domain (is )?for sale|buy this domain|parked|this domain may be for sale|sedo|hugedomains/i;
  const CHAL = /just a moment|challenge-platform|checking your browser|cf-browser-verification/i;
  /* 2 = the real site answered, 1 = alive behind a protection page, 0 = nothing useful */
  const RICH = {};
  const central = id => { try { return clean((BZ.domain && BZ.domain(id, '')) || ''); } catch (e) { return ''; } };
  const probe = async (c, valid) => {
    let r = null;
    try {
      r = typeof BZ.nat === 'function' ? await wait(BZ.nat(c + '/', { method: 'GET', headers: { referer: c + '/', Accept: 'text/html,*/*' }, ua: UA }), 8000, null) : await wait(BZ.get(c + '/', { ua: UA }), 8000, null);
    } catch (e) { r = null; }
    if (!r || !r.status) { log('site ' + c + ' -> no answer'); return 0; }
    const body = String(r.body || '');
    if ((r.status === 403 || r.status === 503) && CHAL.test(body)) { log('site ' + c + ' -> protection page'); return 1; }
    if (r.status < 200 || r.status >= 300) { log('site ' + c + ' -> ' + r.status); return 0; }
    if (PARK.test(body.slice(0, 4000)) || body.length < 1200) { log('site ' + c + ' -> not the site (' + body.length + ' chars)'); return 0; }
    if (valid && !valid.test(body)) { log('site ' + c + ' -> a different page'); return 0; }
    RICH[c] = (body.match(/<img\b/gi) || []).length + 3 * (body.match(/<article\b/gi) || []).length;
    log('site ' + c + ' -> ok');
    return 2;
  };
  const SAVE = 'dom2_';
  const saved = id => { try { const o = JSON.parse(localStorage.getItem(SAVE + id) || 'null'); return o && o.u ? o : null; } catch (e) { return null; } };
  const keep = (id, u, c) => { try { localStorage.setItem(SAVE + id, JSON.stringify({ u, c: c || '', t: Date.now() })); } catch (e) { /* ignore */ } };
  const forget = id => { try { localStorage.removeItem(SAVE + id); } catch (e) { /* ignore */ } };

  const pick = async (cfg, skip) => {
    /* the address kept in the repo's domains.json comes first when it answers like the real site */
    const c0 = central(cfg.id);
    if (c0 && c0 !== skip && await probe(c0, cfg.valid) === 2) { return c0; }
    const first = [].concat(await remote(FIREBASE, cfg.keys || [cfg.key]), await remote(ADDR, cfg.keys || [cfg.key]));
    const list = first.concat(cfg.domains || []).map(clean).filter((c, i, l) => c && l.indexOf(c) === i && c !== skip && c !== c0);
    if (!list.length) { return ''; }
    /* the first real answer starts a short wait for the others, then the one with the most content wins (look-alike pages are nearly empty) */
    return await new Promise(res => {
      let left = list.length, prot = '', timer = null; const oks = [];
      const fin = () => { if (timer) { clearTimeout(timer); } if (oks.length) { oks.sort((a, b) => (RICH[b] || 0) - (RICH[a] || 0)); res(oks[0]); } else { res(prot); } };
      list.forEach(c => { probe(c, cfg.valid).then(v => { if (v === 2) { oks.push(c); if (!timer) { timer = setTimeout(fin, 1200); } } else if (v === 1 && !prot) { prot = c; } }, () => { /* next */ }).then(() => { if (--left === 0) { fin(); } }); });
    });
  };


  /* Home rows the person can hide, show or reorder (Settings > Home rows). A row with optional:true starts hidden.
     DOM.rows.info(id, allTitles, optionalTitles) registers the rows before they are fetched, DOM.rows.shown(id, title) says if one should be fetched. */
  const RK = 'rows_';
  const rowInfo = id => { try { const o = JSON.parse(localStorage.getItem(RK + id) || 'null'); return o && o.all ? o : { all: [], opt: [] }; } catch (e) { return { all: [], opt: [] }; } };
  const rowSave = (id, all, opt) => { try { localStorage.setItem(RK + id, JSON.stringify({ all, opt })); } catch (e) { /* ignore */ } };
  const rowPref = id => { try { return BZ.pref(id, 'sections', null) || null; } catch (e) { return null; } };
  const rowHidden = id => { const st = rowPref(id); return st && st.order ? (st.hidden || []) : rowInfo(id).opt; };
  const rows = {
    info(id, all, opt) { rowSave(id, all, opt || []); },
    shown(id, title) { return rowHidden(id).indexOf(title) < 0; }
  };
  const sections = (plugin, id) => {
    const homeIn = plugin.home;
    if (typeof homeIn === 'function') {
      plugin.home = async function () {
        const res = await homeIn.apply(this, arguments);
        try {
          if (!res || !Array.isArray(res.rows)) { return res; }
          const old = rowInfo(id), titles = res.rows.map(r => r.title), opt = res.rows.filter(r => r.optional).map(r => r.title);
          const all = titles.concat(old.all.filter(t => titles.indexOf(t) < 0)), op2 = opt.concat(old.opt.filter(t => opt.indexOf(t) < 0 && titles.indexOf(t) < 0));
          rowSave(id, all, op2);
          const hid = rowHidden(id), st = rowPref(id), ord = (st && st.order) || [];
          let out = res.rows.filter(r => hid.indexOf(r.title) < 0);
          if (!out.length) { out = res.rows; }
          if (ord.length) { out = out.map((r, i) => ({ r, i, k: ord.indexOf(r.title) })).sort((a, b) => (a.k < 0 ? 1e6 + a.i : a.k) - (b.k < 0 ? 1e6 + b.i : b.k)).map(x => x.r); }
          return Object.assign({}, res, { rows: out });
        } catch (e) { return res; }
      };
    }
    const d1 = Object.getOwnPropertyDescriptor(plugin, 'settings');
    const own1 = () => { try { return d1 ? (d1.get ? d1.get.call(plugin) : d1.value) || [] : []; } catch (e) { return []; } };
    Object.defineProperty(plugin, 'settings', { configurable: true, enumerable: true, get() {
      const l = [].concat(own1()), inf = rowInfo(id);
      if (inf.all.length > 1 && !l.some(x => x && x.key === 'sections')) { l.push({ key: 'sections', title: 'Home rows (show, hide, reorder)', type: 'sections', group: 'Home', items: inf.all, hiddenDefault: inf.opt }); }
      return l;
    } });
    return plugin;
  };

  const wrap = (plugin, cfg) => {
    const id = cfg.id;
    const cur = cfg.get || (() => plugin.base), put = cfg.set || (u => { plugin.base = u; });
    const userAddr = () => { try { let u = clean(BZ.pref(id, 'domain', '') || BZ.pref(id, 'server', '')); if (u && !/^https?:/i.test(u)) { u = 'https://' + u; } return u; } catch (e) { return ''; } };
    let ready = null;
    const apply = u => { if (u && u !== cur()) { log('using ' + u); } if (u) { put(u); plugin.base = u; } };
    const ensure = force => {
      const u = userAddr(); if (u) { apply(u); return Promise.resolve(); }
      if (force) { ready = null; }
      if (!ready) {
        ready = (async () => {
          const s = saved(id), c1 = central(id);
          if (s && !force && Date.now() - s.t < 6 * 3600000 && (s.c || '') === c1) { apply(s.u); return; }
          const w = await pick(cfg, force ? cur() : '');
          if (w) { apply(w); keep(id, w, c1); } else if (s) { apply(s.u); } else { log('no address answered, keeping ' + cur()); }
        })().catch(e => { log('address check: ' + e.message); });
      }
      return ready;
    };
    const retryable = e => /answered (0|5\d\d|403|404|503)|no answer|did not answer|protection|blocked|failed to fetch|http 5|api 5|timeout|network|not the site|returned no/i.test(String((e && e.message) || e));
    ['home', 'search', 'details', 'streams', 'more'].forEach(m => {
      const orig = plugin[m]; if (typeof orig !== 'function') { return; }
      plugin[m] = async function () {
        const a = arguments;
        await ensure(false);
        try {
          const got = await orig.apply(this, a);
          /* every row empty: this address may be a broken copy of the site, so try the next one */
          if (m === 'home' && got && Array.isArray(got.rows) && !got.rows.length && !userAddr()) {
            const b0 = cur(); forget(id); await ensure(true);
            if (cur() !== b0) { log('home had no rows, switched address to ' + cur() + ', trying again'); return await orig.apply(this, a); }
          }
          return got;
        } catch (e) {
          if (!userAddr() && retryable(e)) {
            const before = cur(); forget(id); await ensure(true);
            if (cur() !== before) { log('switched address to ' + cur() + ', trying again'); return orig.apply(this, a); }
          }
          throw e;
        }
      };
    });
    sections(plugin, id);
    /* a Server list (Auto + every known address) next to the app's own typed Site address */
    const d0 = Object.getOwnPropertyDescriptor(plugin, 'settings');
    const own = () => { try { return d0 ? (d0.get ? d0.get.call(plugin) : d0.value) || [] : []; } catch (e) { return []; } };
    Object.defineProperty(plugin, 'settings', { configurable: true, enumerable: true, get() {
      const l = [].concat(own());
      if (!l.some(x => x && x.key === 'server')) { l.push({ key: 'server', label: 'Server', group: 'Connection', title: 'Server', type: 'choice', options: [{ v: '', label: 'Auto (try every address)' }].concat((cfg.domains || []).map(d => ({ v: d, label: d.replace(/^https?:\/\//, '') }))) }); }
      return l;
    } });
    return plugin;
  };
  return { wrap, pick, probe, remote, rows, sections };
})();
/*DOM-END*/
  BZ.register(DOM.wrap({
    id: 'gotaku',
    name: 'GoTaku',
    version: 12,
    base: SITE0,
    test: 'naruto',

    async home() {
      await site();
      const defs = [['Trending Today', { sort: 'trending_day' }], ['Trending This Week', { sort: 'trending_week' }], ['Recently Updated', { sort: 'latest' }], ['Latest Sub', { sort: 'latest', track: 'sub' }], ['Latest Dub', { sort: 'latest', track: 'dub' }], ['Anime Movies', { sort: 'latest', type: 'MOVIE' }], ['ONA', { sort: 'latest', type: 'ONA' }]];
      const res = await Promise.all(defs.map(async d => { try { return { title: d[0], items: await titles(Object.assign({ limit: '28', page: '1' }, d[1])), next: n => titles(Object.assign({ limit: '28', page: String(n) }, d[1])) }; } catch (e) { log(d[0] + ': ' + e.message); return null; } }));
      const rows = res.filter(r => r && r.items.length);
      log('home rows: ' + rows.map(r => r.title + ' (' + r.items.length + ')').join(', '));
      if (!rows.length) { throw new Error('GoTaku returned no rows.'); }
      return { rows };
    },

    async search(qy, pg) {
      const list = await titles({ q: qy, limit: '28', page: String(Number(pg) || 1) });
      log('search "' + qy + '": ' + list.length + ' results');
      return list;
    },

    async details(id) {
      const [d, e] = await Promise.all([api('titles/' + enc(id)), api('titles/' + enc(id) + '/episodes', true)]);
      const t = (d.data && d.data.title) || {};
      if (!t.name) { throw new Error('This title has no data.'); }
      const eps = ((e && e.data) || []).filter(x => x && x.id).map(x => {
        const lab = x.label && !/^\d+$/.test(String(x.label)) ? ' (' + x.label + ')' : '';
        return { id: x.id + SEP + (x.sub ? 's' : '') + (x.dub ? 'd' : ''), number: String(x.number != null ? x.number : (x.label || '')), title: clean((x.name || 'Episode ' + (x.number || '')) + lab), thumb: x.thumbnail_url || '', date: x.aired_at ? String(x.aired_at).split('T')[0] : '', overview: x.is_filler ? 'Filler episode' : '' };
      });
      log('details: ' + t.name + ', ' + eps.length + ' episodes');
      if (!eps.length) { throw new Error('No episodes were found for this title.'); }
      return { title: String(t.name), poster: t.poster_url || t.backdrop_url || '', description: String(t.synopsis || ''), genres: (t.genres || []).map(g => g && g.name).filter(Boolean), episodes: eps };
    },

    async streams(epId) {
      const p = String(epId).split(SEP), id = p[0], fl = p[1] || 'sd';
      const tracks = [];
      if (fl.indexOf('s') >= 0) { tracks.push(['hard_sub', 'Hardsub']); }
      if (fl.indexOf('d') >= 0) { tracks.push(['dub', 'Dub']); }
      if (!tracks.length) { tracks.push(['hard_sub', 'Hardsub']); }
      BZ.need('proxy,listmark');
      const out = [];
      await Promise.all(tracks.map(async tr => {
        try {
          const j = await api('episodes/' + enc(id) + '/embed?type=' + tr[0], true);
          const url = j && j.data && j.data.url;
          if (!url) { log(tr[1] + ': no player address'); return; }
          const u = await openStream(String(url));
          out.push({ name: tr[1], url: u, type: 'hls', quality: 'Auto' });
        } catch (e) { log(tr[1] + ': ' + e.message); }
      }));
      log('streams ready: ' + out.length);
      if (!out.length) { throw new Error('No playable link was found.'); }
      return out.sort((a, b) => (a.name === 'Hardsub' ? 0 : 1) - (b.name === 'Hardsub' ? 0 : 1));
    }
  }, { id: 'gotaku', key: 'gotaku', domains: ['https://gotaku.to'], valid: null, get: () => SITE, set: u => { SITE = u; } }));
})();
