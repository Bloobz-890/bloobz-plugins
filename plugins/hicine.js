/* HiCine plugin for BlooBZ (Bollywood and Hollywood movies, web series, anime and TV in dual audio).
   BlooBZ.
   Not tested against the live site yet: the test log shows every step, send it back if something fails. */
(() => {
  const APIS = ['https://hicine.help', 'https://hicine.biz'];
  const FIREBASE = ['https://cloud', 'streampluginhelper-default-rtdb.firebaseio.com/.json'].join('');
  const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  const HOST_ORDER = ['vcloud', 'gdirect', 'vdrive'];
  const LABELS = { fsl: 'FSL', fsl2: 'FSLv2', pixel: 'PixelDrain', ten: '10Gbps', gdirect: 'G-Direct', server1: 'Server 1' };
  const SEP = '@@';
  const log = m => { try { BZ.log(String(m)); } catch (e) { /* ignore */ } };
  const wait = (p, ms, d) => Promise.race([p, new Promise(res => setTimeout(() => res(d), ms))]);
  const enc = encodeURIComponent;
  const clean = s => String(s || '').replace(/[|~,^]/g, ' ').replace(/\s+/g, ' ').trim();
  const hdr = (r, k) => { const h = (r && r.headers) || {}; k = k.toLowerCase(); for (const n in h) { if (n.toLowerCase() === k) { const v = h[n]; return String(Array.isArray(v) ? v[0] : v || '').trim(); } } return ''; };

  let API = '', checked = 0;
  const serves = async base => {
    try { const r = await wait(BZ.get(base + '/hapi/home', { referer: base + '/', ua: UA }), 8000, { body: '' }); return String(r.body || '').trim().charAt(0) === '{'; } catch (e) { return false; }
  };
  const pickApi = async force => {
    if (API && !force && Date.now() - checked < 600000) { return API; }
    checked = Date.now();
    const c = [];
    try {
      const r = await wait((typeof BZ.nat === 'function' ? BZ.nat(FIREBASE, { method: 'GET', headers: {}, ua: UA }) : BZ.get(FIREBASE, { ua: UA })), 6000, { body: '' });
      const v = JSON.parse(String(r.body || '{}')).hicine;
      if (v && /^https?:/.test(v)) { c.push(String(v).replace(/\/+$/, '')); }
    } catch (e) { /* no helper */ }
    APIS.forEach(a => { if (c.indexOf(a) < 0) { c.push(a); } });
    for (const b of c) { if (b !== API || force) { if (await serves(b)) { API = b; log('site ' + b + ' answers'); return API; } else { log('site ' + b + ' does not answer'); } } }
    if (!API) { API = APIS[0]; }
    return API;
  };
  const api = async path => {
    for (let i = 0; i < 2; i++) {
      const base = await pickApi(i > 0);
      let body = '';
      try { const r = await wait(BZ.get(base + '/hapi/' + path, { referer: base + '/', ua: UA }), 14000, { body: '' }); body = String(r.body || '').trim(); } catch (e) { /* retry */ }
      if (body.charAt(0) === '{') { try { return JSON.parse(body); } catch (e) { /* retry */ } }
      if (!body && typeof BZ.nat === 'function') {
        try { const r = await wait(BZ.nat(base + '/hapi/' + path, { method: 'GET', headers: { referer: base + '/' }, ua: UA }), 14000, null); const t = String((r && r.body) || '').trim(); if (t.charAt(0) === '{') { return JSON.parse(t); } } catch (e) { /* retry */ }
      }
    }
    throw new Error('HiCine did not answer (' + path.split('?')[0] + ')');
  };
  const poster = raw => { const v = String(raw || '').trim(); if (!v) { return ''; } return /^https?:/.test(v) ? v : API + (v.charAt(0) === '/' ? '' : '/') + v; };
  const card = c => (c && c.id && c.title) ? { id: String(c.id), title: String(c.title), poster: poster(c.poster), badge: c.year ? String(c.year) : '' } : null;
  const goUrl = k => API + '/hapi/go?k=' + enc(k) + '&m=d';
  const rank = id => { const i = HOST_ORDER.indexOf(id); return i < 0 ? HOST_ORDER.length : i; };
  const qNum = q => { const m = String(q || '').match(/(\d{3,4})p/i); return m ? Number(m[1]) : (/4k/i.test(q || '') ? 2160 : 0); };

  const redirectTarget = async url => {
    try {
      const r = await wait(BZ.nat(url, { method: 'GET', headers: { referer: API + '/', range: 'bytes=0-0' }, ua: UA, redirect: 'manual' }), 10000, null);
      const l = r ? hdr(r, 'location') : '';
      return /^https?:/.test(l) ? l : '';
    } catch (e) { return ''; }
  };
  const gate = (() => { let n = 0; const q = []; const next = () => { if (n < 4 && q.length) { n++; q.shift()(); } }; return fn => new Promise((res, rej) => { q.push(() => { fn().then(res, rej).finally(() => { n--; next(); }); }); next(); }); })();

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
  BZ.register(DOM.sections({
    id: 'hicine',
    name: 'HiCine',
    version: 8,
    base: APIS[0],
    test: 'avengers',

    async home() {
      await pickApi();
      const rows = [];
      try {
        const b = await api('browse?page=1');
        const items = (b.items || []).map(card).filter(Boolean);
        if (items.length) { rows.push({ title: 'Latest Additions', items, next: async n => ((await api('browse?page=' + n)).items || []).map(card).filter(Boolean) }); }
      } catch (e) { log('latest: ' + e.message); }
      try {
        const h = await api('home');
        (h.rows || []).forEach(r => { const items = (r.items || []).map(card).filter(Boolean); if (r.title && items.length) { rows.push({ title: String(r.title), items }); } });
      } catch (e) { log('home: ' + e.message); }
      log('home rows: ' + rows.map(r => r.title + ' (' + r.items.length + ')').join(', '));
      if (!rows.length) { throw new Error('HiCine returned no rows.'); }
      return { rows };
    },

    async search(qy, pg) {
      const j = await api('search?q=' + enc(qy) + '&page=' + (Number(pg) || 1));
      const seen = {};
      const list = (j.items || []).map(card).filter(c => c && !seen[c.id] && (seen[c.id] = 1));
      log('search "' + qy + '": ' + list.length + ' results');
      return list;
    },

    async details(id) {
      const d = await api('t?c=' + enc(id));
      const title = d.title;
      if (!title) { throw new Error('This title has no data.'); }
      const groups = (d.groups || []).filter(g => g && g.k);
      const meta = d.meta || {};
      const base = { title: String(title), poster: poster(meta.poster), description: String(meta.description || d.plot || ''), genres: [] };
      const seasons = groups.map(g => g.season).filter(s => s != null).filter((s, i, l) => l.indexOf(s) === i).sort((a, b) => a - b);
      log('details: ' + title + ', ' + groups.length + ' groups, seasons: ' + (seasons.join(',') || 'none (movie)'));
      if (!seasons.length) { return Object.assign(base, { episodes: [{ id: 'M' + SEP + id, number: '1', title: String(title) }] }); }
      const multi = seasons.length > 1, eps = [];
      const per = await Promise.all(seasons.map(async s => {
        for (const g of groups.filter(x => x.season === s)) {
          try { const r = await api('g?k=' + enc(g.k)); const it = (r.items || []).filter(x => x.ep != null); if (it.length) { return it; } } catch (e) { /* try the next group */ }
        }
        return [];
      }));
      seasons.forEach((s, i) => { per[i].forEach(it => { eps.push({ id: 'E' + SEP + id + SEP + s + SEP + it.ep, number: multi ? 'S' + s + 'E' + it.ep : String(it.ep), title: 'Episode ' + it.ep }); }); });
      log('episodes: ' + eps.length);
      if (!eps.length) { throw new Error('No episodes were found for this title.'); }
      return Object.assign(base, { episodes: eps });
    },

    async streams(epId) {
      const p = String(epId).split(SEP), kind = p[0], id = p[1];
      const season = kind === 'E' ? Number(p[2]) : null, ep = kind === 'E' ? Number(p[3]) : null;
      await pickApi();
      const d = await api('t?c=' + enc(id));
      const all = (d.groups || []).filter(g => g && g.k);
      let groups = season != null ? all.filter(g => g.season === season) : all;
      if (!groups.length) { groups = all; }
      const out = [], seenUrl = {};
      await Promise.all(groups.map(async g => {
        let items = [];
        try { items = (await api('g?k=' + enc(g.k))).items || []; } catch (e) { return; }
        let scoped;
        if (ep != null) { scoped = items.filter(x => x.ep === ep); if (!scoped.length) { scoped = items.filter(x => x.ep == null); } }
        else { scoped = items.filter(x => x.ep == null); if (!scoped.length) { scoped = items.slice(0, 1); } }
        const item = scoped[0]; if (!item) { return; }
        const hosts = (item.hosts || []).filter((h, i, l) => l.findIndex(x => x.id === h.id) === i).sort((a, b) => rank(a.id) - rank(b.id)).slice(0, 3);
        await Promise.all(hosts.map(async h => {
          if (!h.k) { return; }
          let opts = [];
          try { opts = (await gate(() => api('dl?k=' + enc(h.k)))).options || []; } catch (e) { return; }
          await Promise.all(opts.map(async o => {
            const key = o.ks || o.k; if (!key) { return; }
            const server = LABELS[o.id] || o.name || o.id || 'Server';
            let url = '';
            if (o.id === 'pixel') {
              const t = await redirectTarget(goUrl(key)); const pid = t.split('?')[0].replace(/\/+$/, '').split('/').pop();
              if (pid && pid.length >= 5 && pid.length <= 15) { url = 'https://pixeldrain.dev/api/file/' + pid; }
            } else if (o.kind !== 'page') { url = goUrl(key); }
            if (!url || seenUrl[url]) { return; }
            seenUrl[url] = 1;
            out.push({ name: clean(server), url, type: 'mp4', quality: g.quality || 'Auto', headers: { referer: API + '/' } });
          }));
        }));
      }));
      log('links found: ' + out.length);
      /* a link that does not answer with a video is dropped before it reaches the player */
      const live = [];
      await Promise.all(out.map(async st => {
        let code = 0, ct = '';
        try { const r = await wait(BZ.nat(st.url, { method: 'GET', headers: { referer: API + '/', range: 'bytes=0-1023' }, ua: UA }), 9000, null); if (r) { code = r.status; ct = hdr(r, 'content-type'); } } catch (e) { /* unknown */ }
        const ok = (code === 200 || code === 206) && !/text\/html|application\/json/i.test(ct);
        log('  check ' + st.name + ' ' + st.quality + ' -> ' + (code || 'no answer') + (ct ? ' ' + ct.split(';')[0] : '') + (ok ? ' ok' : ' dropped'));
        if (ok) { live.push(st); }
      }));
      live.sort((a, b) => qNum(b.quality) - qNum(a.quality));
      log('streams ready: ' + live.length);
      if (!live.length) { throw new Error('No playable link was found.'); }
      return live;
    }
  }, 'hicine'));
})();
