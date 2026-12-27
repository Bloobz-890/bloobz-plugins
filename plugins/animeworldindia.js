/* Anime World India plugin for BlooBZ (Hindi, Tamil, Telugu anime and cartoons, many audio tracks in one stream).
   BlooBZ (GPL-3.0).
   Not tested against the live site yet: the test log shows every step, send it back if something fails. */
(() => {
  const DEF = 'https://watchanimeworld.top';
  const FIREBASE = ['https://cloud', 'streampluginhelper-default-rtdb.firebaseio.com/.json'].join('');
  const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
  const tx = e => ((e && e.textContent) || '').replace(/\s+/g, ' ').trim();
  const q1 = (d, s) => { try { return d.querySelector(s); } catch (e) { return null; } };
  const qa = (d, s) => { try { return [].slice.call(d.querySelectorAll(s)); } catch (e) { return []; } };
  const log = m => { try { BZ.log(String(m)); } catch (e) { /* ignore */ } };
  const wait = (p, ms, d) => Promise.race([p, new Promise(res => setTimeout(() => res(d), ms))]);
  const path = u => String(u || '').replace(/^https?:\/\/[^/]+/, '');
  let BASE = DEF, baseAt = 0, CFCOOKIE = '';
  const absU = u => { u = String(u || '').trim(); if (!u) { return ''; } if (u.indexOf('//') === 0) { return 'https:' + u; } return /^https?:/.test(u) ? u : (u.charAt(0) === '/' ? BASE + u : ''); };
  const img = e => { const s = e && (e.getAttribute('data-src') || e.getAttribute('src')) || ''; return s.indexOf('//') === 0 ? 'https:' + s : s; };
  const blocked = (st, body) => st === 503 || (st === 403 && /just a moment|challenge-platform|checking your browser/i.test(body)) || /just a moment|challenge-platform|cf-browser-verification/i.test(String(body).slice(0, 4000));

  const refreshBase = async () => {
    if (1) { return; }
    if (Date.now() - baseAt < 600000) { return; } baseAt = Date.now();
    try {
      const r = await wait((typeof BZ.nat === 'function' ? BZ.nat(FIREBASE, { method: 'GET', headers: {}, ua: UA }) : BZ.get(FIREBASE, { ua: UA })), 6000, { body: '' });
      const v = JSON.parse(String(r.body || '{}')).animeworldindia;
      if (v && /^https?:/.test(v) && v.indexOf('animeworld') >= 0) { BASE = String(v).replace(/\/+$/, ''); }
    } catch (e) { /* keep the default */ }
  };
  /* one page: phone first, then the BlooBZ server, then the hidden browser (it can pass the protection page) */
  const get = async (url, extra) => {
    await refreshBase();
    url = /^https?:/.test(url) ? url : BASE + url;
    const hd = Object.assign({ 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' }, CFCOOKIE ? { 'Cookie': CFCOOKIE } : {}, (extra && extra.headers) || {});
    let r = null;
    if (typeof BZ.nat === 'function') {
      try { const x = await wait(BZ.nat(url, { method: 'GET', headers: Object.assign({ referer: BASE + '/' }, hd), ua: UA }), 20000, null); if (x && x.status) { r = { status: x.status, body: String(x.body || ''), via: 'phone' }; } } catch (e) { /* next */ }
    }
    if (!r || blocked(r.status, r.body)) {
      const s = await wait(BZ.get(url, { referer: BASE + '/', ua: UA, headers: hd }), 25000, { status: 0, body: '' });
      if (s.status) { r = { status: s.status, body: String(s.body || ''), via: 'server' }; }
    }
    if ((!r || blocked(r.status, r.body)) && typeof BZ.browse === 'function' && !(extra && extra.noBrowse)) {
      try {
        const b = await BZ.browse(url, { until: 'load', timeout: 40000, ua: UA });
        const html = String((b && b.html) || '');
        if (html && !blocked(200, html)) {
          const ck = (b.cookies || []).map(c => c.name + '=' + c.value).join('; '); if (ck) { CFCOOKIE = ck; }
          r = { status: 200, body: html, via: 'browser' };
        }
      } catch (e) { log('browser: ' + e.message); }
    }
    r = r || { status: 0, body: '' };
    log('GET ' + path(url).slice(0, 60) + ' -> ' + r.status + ', ' + r.body.length + ' chars (' + (r.via || 'none') + ')');
    if (r.status < 200 || r.status >= 300 || blocked(r.status, r.body)) { throw new Error('Site answered ' + r.status + ' (protection page)'); }
    return r.body;
  };

  const cardOf = el => {
    const a = q1(el, 'a[href*="/series/"]') || q1(el, 'a[href*="/movies/"]'); const href = a && a.getAttribute('href');
    if (!href || /\/(series|movies)\/$/.test(href)) { return null; }
    const title = tx(q1(el, 'h2')) || tx(q1(el, 'h3')); if (!title) { return null; }
    return { id: path(href), title, poster: img(q1(el, 'img')), badge: href.indexOf('/movies/') >= 0 ? 'Movie' : '' };
  };
  const cards = html => {
    const d = BZ.html(html), out = [], seen = {};
    qa(d, 'li.post, article.post').forEach(el => { const c = cardOf(el); if (c && !seen[c.id]) { seen[c.id] = 1; out.push(c); } });
    return out;
  };
  /* the home page is made of titled sections: every section becomes one row, in the site's own order */
  const isCard = el => el.matches && el.matches('li.post, article.post');
  const insideCard = el => { for (let p = el.parentNode; p && p.nodeType === 1; p = p.parentNode) { if (isCard(p)) { return true; } } return false; };
  const sections = html => {
    const d = BZ.html(html), rows = [], byTitle = {}; let cur = null;
    qa(d, 'h1,h2,h3,h4,.section-title,.widget-title,li.post,article.post').forEach(el => {
      if (isCard(el)) {
        const c = cardOf(el); if (!c) { return; }
        if (!cur) { cur = { title: 'Latest', items: [], seen: {} }; rows.push(cur); }
        if (!cur.seen[c.id]) { cur.seen[c.id] = 1; cur.items.push(c); }
        return;
      }
      if (insideCard(el)) { return; }
      const t = tx(el); if (!t || t.length > 50 || /navigation|^search|a to z/i.test(t)) { return; }
      if (cur && !cur.items.length) { cur.title = t; return; }
      cur = byTitle[t] || { title: t, items: [], seen: {} }; if (!byTitle[t]) { byTitle[t] = cur; rows.push(cur); }
    });
    return rows.filter(r => r.items.length).map(r => ({ title: r.title, items: r.items }));
  };

  const epName = u => {
    const raw = path(u).replace(/^.*\/episode\//, '').replace(/\/+$/, '');
    const n = raw.replace(/\d+x\d+/, '').replace(/^-|-$/g, '').split('-').filter(x => x && x !== 'ep' && x !== 'episode').join(' ').replace(/\s+/g, ' ').trim();
    return n ? n.charAt(0).toUpperCase() + n.slice(1) : '';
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
    id: 'animeworldindia',
    name: 'Anime World India',
    version: 24,
    base: DEF,
    test: 'naruto',

    async home() {
      const pgn = async (p, n) => cards(await wait(get(String(p).replace(/\/?$/, '/') + 'page/' + n + '/', { noBrowse: true }), 12000, ''));
      const html = await get('/');
      const rows = sections(html);
      if (!rows.length) { const latest = cards(html); if (latest.length) { rows.push({ title: 'Latest Series', items: latest }); } }
      /* the site's main pages as rows (a page that does not exist is simply left out) */
      const pages = [['Movies', '/movies/'], ['Series', '/series/'], ['Anime', '/category/anime/'], ['Cartoon', '/category/cartoon/']];
      const more = await Promise.all(pages.map(async pg => {
        try { const items = cards(await wait(get(pg[1], { noBrowse: true }), 12000, '')); log('page ' + pg[0] + ': ' + items.length); return items.length >= 4 ? { title: pg[0], items, next: n => pgn(pg[1], n) } : null; } catch (e) { log('page ' + pg[0] + ': ' + e.message); return null; }
      }));
      more.forEach(r => { if (r) { rows.push(r); } });
      /* the Network and Language tiles open category pages: each tile becomes a row of its own (Network: Netflix, Language: Korean ...) */
      const d = BZ.html(html), tiles = [], tseen = {};
      qa(d, 'a[href*="/category/"]').forEach(a => {
        const href = a.getAttribute('href') || '', m0 = /\/category\/([^/]+)\/([^/]+)\/?$/.exec(href);
        if (!m0 || m0[1] === 'franchise' || !q1(a, 'img') || tseen[href]) { return; }
        tseen[href] = 1;
        const img0 = q1(a, 'img'), nm = (img0 && (img0.getAttribute('alt') || '')) || tx(a) || m0[2].replace(/-/g, ' ');
        const kind = m0[1].charAt(0).toUpperCase() + m0[1].slice(1);
        tiles.push({ href: path(href), title: kind + ': ' + String(nm).replace(/\s+/g, ' ').trim().replace(/^./, c => c.toUpperCase()) });
      });
      const trows = await Promise.all(tiles.slice(0, 10).map(async t => {
        try { const items = cards(await wait(get(t.href, { noBrowse: true }), 12000, '')); return items.length ? { title: t.title, items, next: n => pgn(t.href, n) } : null; } catch (e) { return null; }
      }));
      trows.forEach(r => { if (r) { rows.push(r); } });
      log('tiles: ' + tiles.length + ', rows made: ' + trows.filter(Boolean).length);
      const fr = [], seen = {};
      qa(d, 'a[href*="/category/franchise/"]').forEach(a => {
        const title = tx(a), href = a.getAttribute('href'); if (!title || !href || seen[href]) { return; } seen[href] = 1;
        fr.push({ id: path(href), title, poster: img(q1(a, 'img')), badge: '' });
      });
      if (fr.length) { rows.push({ title: 'Franchises', items: fr }); }
      log('home rows: ' + rows.map(r => r.title + ' (' + r.items.length + ')').join(', '));
      if (!rows.length) { throw new Error('Nothing found on the home page.'); }
      return { rows };
    },

    async search(qy, pg) {
      const list = cards(await get('/page/' + (Number(pg) || 1) + '/?s=' + encodeURIComponent(qy)));
      log('search "' + qy + '": ' + list.length + ' results');
      return list;
    },

    async details(id) {
      const html = await get(id), d = BZ.html(html);
      const title = tx(q1(d, 'h1')); if (!title) { throw new Error('This page has no title.'); }
      const og = q1(d, 'meta[property="og:image"]');
      const poster = img(q1(d, '.poster img, .post-thumbnail img')) || (og && og.getAttribute('content')) || '';
      const description = tx(q1(d, '.description, .synopsis, .plot')) || tx(q1(d, '#overview-text p')) || '';
      const genres = []; qa(d, 'a[href*="genre"]').forEach(a => { const g = tx(a); if (g && genres.indexOf(g) < 0) { genres.push(g); } });
      const base = { title, poster, description, genres };
      if (id.indexOf('/movies/') >= 0) { return Object.assign(base, { episodes: [{ id, number: '1', title }] }); }
      const dp = q1(d, '[data-post]'), postId = (dp && dp.getAttribute('data-post')) || '';
      const tabs = qa(d, '[data-season]').map(e => Number(e.getAttribute('data-season'))).filter(n => n > 0);
      const first = qa(d, 'a[href*="/episode/"]').map(a => a.getAttribute('href')).filter((x, i, l) => l.indexOf(x) === i);
      const m0 = first[0] && first[0].match(/(\d+)x(\d+)/);
      const initial = m0 ? Number(m0[1]) : (tabs.length ? Math.min.apply(null, tabs) : 1);
      const maxS = Math.max.apply(null, tabs.concat([initial]));
      const eps = [], have = {};
      const take = (links, season, multi) => links.forEach((u, i) => {
        const eid = path(u); if (have[eid]) { return; } have[eid] = 1;
        const m = u.match(/(\d+)x(\d+)/), sn = m ? Number(m[1]) : season, n = m ? Number(m[2]) : i + 1;
        eps.push({ id: eid, number: multi ? 'S' + sn + 'E' + n : String(n), title: epName(u) || 'Episode ' + n });
      });
      const multi = maxS > 1;
      const seasonLinks = await Promise.all(Array.from({ length: maxS }, (_, k) => k + 1).map(async s => {
        if (s === initial && first.length) { return first; }
        if (!postId) { return []; }
        try {
          const h = await get('/wp-admin/admin-ajax.php?action=action_select_season&season=' + s + '&post=' + postId, { headers: { 'X-Requested-With': 'XMLHttpRequest' }, noBrowse: true });
          return qa(BZ.html(h), 'a[href*="/episode/"]').map(a => a.getAttribute('href')).filter((x, i, l) => l.indexOf(x) === i);
        } catch (e) { log('season ' + s + ': ' + e.message); return []; }
      }));
      seasonLinks.forEach((links, i) => take(links, i + 1, multi));
      if (!eps.length && first.length) { take(first, 1, false); }
      log('details: ' + title + ', seasons ' + maxS + ', ' + eps.length + ' episodes');
      if (!eps.length) { throw new Error('No episodes found.'); }
      return Object.assign(base, { episodes: eps });
    },

    async streams(epId) {
      const html = await get(epId), d = BZ.html(html);
      const frames = qa(d, 'iframe').map(f => f.getAttribute('data-src') || f.getAttribute('src') || '').filter(Boolean).map(absU).filter((x, i, l) => x && l.indexOf(x) === i);
      log('player frames: ' + frames.length);
      const out = [];
      for (const f of frames) {
        if (!/zephyrix|zephyrflick/i.test(f)) { log('skipped frame ' + f.slice(0, 50)); continue; }
        const vid = (f.match(/\/video\/([a-f0-9]+)/) || [])[1], pb = (f.match(/^(https?:\/\/[^/]+)/) || [])[1];
        if (!vid || !pb) { continue; }
        try {
          const r = await wait(BZ.get(pb + '/player/index.php?data=' + vid + '&do=getVideo', { method: 'POST', body: 'hash=' + encodeURIComponent(vid) + '&r=' + encodeURIComponent(BASE + '/'), referer: pb + '/video/' + vid, ua: UA, headers: { 'X-Requested-With': 'XMLHttpRequest', 'Origin': pb, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'Accept': 'application/json, text/javascript, */*; q=0.01' } }), 30000, { status: 0, body: '' });
          let j = {}; try { j = JSON.parse(String(r.body || '')); } catch (e) { /* not json */ }
          const src = j.videoSource || j.securedLink || '';
          log('getVideo ' + pb.replace(/^https?:\/\//, '') + ' -> ' + r.status + (src ? ', stream found' : ', no stream: ' + String(r.body || '').slice(0, 80).replace(/\s+/g, ' ')));
          if (src) {
            const url = /^https?:/.test(src) ? src : pb + src;
            /* ask the playlist once with a few header sets and keep the one that really returns a playlist (the log shows what came back) */
            const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
            const sets = [{ referer: pb + '/', ua: WIN }, { referer: pb + '/', origin: pb, ua: WIN }, { referer: pb + '/', ua: UA }, { referer: BASE + '/', ua: WIN }];
            let good = null;
            for (const h of sets) {
              try {
                const pr = await wait(BZ.nat(url, { method: 'GET', headers: Object.assign({ referer: h.referer, accept: '*/*' }, h.origin ? { origin: h.origin } : {}), ua: h.ua }), 10000, null);
                const body = pr ? String(pr.body || '') : '';
                const ok = /^\s*#EXTM3U/.test(body);
                log('playlist (' + (h.origin ? 'origin ' : '') + h.referer.replace(/^https?:\/\//, '').slice(0, 24) + ', ' + (h.ua === WIN ? 'desktop' : 'phone') + ') -> ' + (pr ? pr.status : 'no answer') + ', ' + body.length + ' chars, starts "' + body.slice(0, 60).replace(/[^\x20-\x7e]/g, '.') + '"' + (ok ? ' OK' : ''));
                if (ok) { good = h; break; }
              } catch (e) { log('playlist check: ' + e.message); }
            }
            let VAR = [];
            /* look inside once: the variant playlist and the first piece of video, so the log shows what the player will meet */
            try {
              const H = good || sets[0], ask = (u, o) => wait(BZ.nat(u, Object.assign({ method: 'GET', headers: Object.assign({ referer: H.referer, accept: '*/*' }, H.origin ? { origin: H.origin } : {}), ua: H.ua }, o || {})), 12000, null);
              const mp = await ask(url); const mb = String((mp && mp.body) || '');
              log('master has ' + mb.length + ' chars'); mb.replace(/URI="([^"]{0,24})[^"]*"/g, 'URI="$1~"').split(/\r?\n/).filter(Boolean).slice(0, 40).forEach((ln, k) => log('m' + (k + 1) + ': ' + ln.slice(0, 150)));
              const lines = mb.split(/\r?\n/).map(x => x.trim());
              /* one entry per quality: the player gets the video playlist itself, so the separate audio tracks (their playlists are broken) are never opened */
              lines.forEach((x, k) => { if (/^#EXT-X-STREAM-INF/.test(x)) { const rs = /RESOLUTION=\d+x(\d+)/.exec(x), u2 = lines.slice(k + 1).find(y => y && y.charAt(0) !== '#'); if (rs && u2) { VAR.push({ h: Number(rs[1]), idx: VAR.length, url: new URL(u2, url).href }); } } });
              const vi = lines.findIndex(x => /^#EXT-X-STREAM-INF/.test(x)); const vu = vi >= 0 ? lines.slice(vi + 1).find(x => x && x.charAt(0) !== '#') : '';
              if (vu) {
                const vurl = new URL(vu, url).href; const vp = await ask(vurl); const vb = String((vp && vp.body) || '');
                log('variant ' + vurl.replace(/^https?:\/\//, '').slice(0, 70) + ' -> ' + (vp ? vp.status : 'no answer') + ', ' + vb.length + ' chars: ' + vb.slice(0, 400).replace(/\r?\n/g, ' | '));
                try {
                  const vl = vb.split(/\r?\n/).map(x => x.trim()).filter(Boolean), tags = {}, odd = [];
                  vl.forEach(x => { if (x.charAt(0) === '#') { const t = x.split(/[:,]/)[0]; tags[t] = (tags[t] || 0) + 1; if (!/^#(EXTM3U|EXT-X-VERSION|EXT-X-TARGETDURATION|EXT-X-MEDIA-SEQUENCE|EXTINF|EXT-X-ENDLIST|EXT-X-PLAYLIST-TYPE)$/.test(t)) odd.push(x); } });
                  log('variant lines ' + vl.length + ', tags ' + Object.keys(tags).map(k => k.replace('#EXT-X-', '').replace('#', '') + '=' + tags[k]).join(' '));
                  odd.slice(0, 6).forEach((x, k) => log('odd' + (k + 1) + ': ' + x.slice(0, 150)));
                  vl.slice(-3).forEach((x, k) => log('tail' + (k + 1) + ': ' + x.replace(/^(https?:\/\/[^\/]+\/[^\/]{0,20})[^ ]*/, '$1~').slice(0, 120)));
                  const bad = vl.filter(x => /^#EXTINF/.test(x) && !/^#EXTINF:\d+(\.\d+)?,/.test(x));
                  log('bad EXTINF lines: ' + bad.length + (bad[0] ? ' e.g. ' + bad[0].slice(0, 80) : ''));
                  const ai = lines.findIndex(x => /^#EXT-X-MEDIA:TYPE=AUDIO/.test(x)); const am = ai >= 0 ? (lines[ai].match(/URI="([^"]+)"/) || [])[1] : '';
                  if (am) { const ap = await ask(new URL(am, url).href); const ab = String((ap && ap.body) || ''); log('audio playlist -> ' + (ap ? ap.status : 'no answer') + ', ' + ab.length + ' chars, same as variant: ' + (ab === vb) + ', starts ' + ab.slice(0, 60).replace(/\r?\n/g, ' | ')); }
                } catch (e) { log('scan: ' + e.message); }
                const sl = vb.split(/\r?\n/).map(x => x.trim()).find(x => x && x.charAt(0) !== '#');
                if (sl) {
                  const surl = new URL(sl, vurl).href; const sp = await ask(surl, { binary: true, headers: Object.assign({ referer: H.referer, accept: '*/*', range: 'bytes=0-47' }, H.origin ? { origin: H.origin } : {}) });
                  let hex = ''; try { hex = Array.from(atob(String((sp && sp.bodyB64) || '')).slice(0, 24)).map(c => ('0' + c.charCodeAt(0).toString(16)).slice(-2)).join(' '); } catch (e) { /* no bytes */ }
                  log('first segment ' + surl.replace(/^https?:\/\//, '').slice(0, 70) + ' -> ' + (sp ? sp.status : 'no answer') + ', bytes: ' + hex);
                }
              }
            } catch (e) { log('inside look: ' + e.message); }
            const hh = good || sets[0];
            const hdr = Object.assign({ referer: hh.referer, ua: hh.ua }, hh.origin ? { origin: hh.origin } : {});
            /* every playlist and video piece goes through the app's local helper: it asks with the right headers and hands the player a clean copy.
               The sound lives in separate audio tracks whose playlists lack a target duration, so the helper adds it and marks one track as the default. */
            let mk = null;
            try {
              BZ.need('proxy,listmark');
              mk = keep => {
                const pxs = {}; let routed;
                const proxyFor = origin => pxs[origin] || (pxs[origin] = BZ.proxy.create({ base: origin + '/', headers: Object.assign({}, hdr, { extra: { Accept: '*/*' } }), playlist: (path, b64) => {
                  let text = ''; try { text = BZ.crypto.str(BZ.crypto.b64d(b64)); } catch (e) { return null; }
                  if (!/^\s*#EXTM3U/.test(text)) { return null; }
                  const from = origin + '/' + path;
                  let L = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
                  const master = L.some(x => /^#EXT-X-STREAM-INF/.test(x));
                  if (master) {
                    let si = -1; const keepL = [];
                    for (let i = 0; i < L.length; i++) { if (/^#EXT-X-STREAM-INF/.test(L[i])) { si++; if (si !== keep) { i++; continue; } } keepL.push(L[i]); }
                    L = keepL;
                    if (!L.some(x => /^#EXT-X-MEDIA:.*DEFAULT=YES/.test(x))) {
                      let done = false; const want = L.some(x => /^#EXT-X-MEDIA:.*LANGUAGE="hin"/.test(x)) ? /LANGUAGE="hin"/ : /./;
                      L = L.map(x => { if (!done && /^#EXT-X-MEDIA:.*TYPE=AUDIO/.test(x) && want.test(x)) { done = true; return x.replace('DEFAULT=NO', 'DEFAULT=YES'); } return x; });
                    }
                  } else if (L.some(x => /^#EXTINF/.test(x))) {
                    if (!L.some(x => /^#EXT-X-TARGETDURATION/.test(x))) {
                      let mx = 2; L.forEach(x => { const m0 = /^#EXTINF:([\d.]+)/.exec(x); if (m0 && +m0[1] > mx) { mx = +m0[1]; } });
                      const vi = L.findIndex(x => /^#EXT-X-VERSION/.test(x)); L.splice(vi >= 0 ? vi + 1 : 1, 0, '#EXT-X-TARGETDURATION:' + Math.ceil(mx));
                    }
                    if (!L.some(x => /^#EXT-X-ENDLIST/.test(x))) { L.push('#EXT-X-ENDLIST'); }
                  }
                  const outp = L.map(x => {
                    if (x.charAt(0) === '#') { return x.replace(/URI="([^"]+)"/, (m0, u) => 'URI="' + routed(u, from, /^#EXT-X-MEDIA/.test(x)) + '"'); }
                    return routed(x, from, master);
                  }).join('\n');
                  return { bodyB64: BZ.crypto.b64e(BZ.crypto.utf8(outp)), contentType: 'application/vnd.apple.mpegurl' };
                } }));
                routed = (ref, from, isList) => { const u = new URL(ref, from), px = proxyFor(u.origin); if (!px || !px.url) { return u.href; } return px.url + (u.pathname + u.search).replace(/^\//, '') + (isList ? (u.search ? '&' : '?') + 'bzl=1' : ''); };
                return routed;
              };
            } catch (e) { log('helper: ' + e.message); mk = null; }
            if (VAR.length) {
              VAR.sort((x, y) => y.h - x.h).forEach(v => out.push({ name: 'Anime World India', url: mk ? mk(v.idx)(url, url, true) : v.url, type: 'hls', quality: v.h + 'p', headers: hdr }));
              log('playing ' + VAR.length + ' qualities ' + (mk ? 'through the helper, with audio tracks' : 'directly (no sound)'));
            }
            else { out.push({ name: 'Anime World India', url, fix: 2, type: /\.mp4(\?|$)/i.test(url) ? 'mp4' : 'hls', quality: 'Auto', headers: hdr }); }
          }
        } catch (e) { log('getVideo: ' + e.message); }
      }
      log('streams ready: ' + out.length);
      if (!out.length) { throw new Error('No player found for this episode.'); }
      return out;
    }
  }, { id: 'animeworldindia', key: 'animeworldindia', domains: ['https://watchanimeworld.top', 'https://watchanimeworld.one'], valid: /post|animeworld/i, get: () => BASE, set: u => { BASE = u; } }));
})();
