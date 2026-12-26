/* Rare Toons India plugin for BlooBZ (rareanimes.mov, Hindi-dubbed cartoons and anime).
   BlooBZ (GPL-3.0).
   First version: home rows, search, details, and streams from PixelDrain and MultiQuality links.
   Not tested against the live site yet: it writes what it sees to a log, read it by searching "log" inside Rare Toons India. */
(() => {
  let DEF = 'https://www.rareanimes.mov';
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const AL = 'en-US,en;q=0.9';
  let CODEDEW = 'animetoonhindi.com';
  const isStep = (u, p) => new RegExp('(?:codedew\\.com|animetoonhindi\\.com)' + p).test(u);
  const ARGON = 'argon.razorshell.space', PIXEL = 'pixeldrain.net';
  const tx = e => ((e && e.textContent) || '').replace(/\s+/g, ' ').trim();
  const q1 = (d, s) => { try { return d.querySelector(s); } catch (e) { return null; } };
  const qa = (d, s) => { try { return [].slice.call(d.querySelectorAll(s)); } catch (e) { return []; } };
  const wait = (p, ms, d) => Promise.race([p, new Promise(res => setTimeout(() => res(d), ms))]);
  const LK = 'bz_rareanimes_log';
  const log = m => {
    try { BZ.log(m); } catch (e) { /* ignore */ }
    try {
      const d = new Date(), z = n => (n < 10 ? '0' : '') + n;
      let l = []; try { l = JSON.parse(localStorage.getItem(LK) || '[]'); } catch (e) { l = []; }
      l.push(z(d.getHours()) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds()) + ' ' + String(m));
      if (l.length > 150) { l = l.slice(-150); }
      localStorage.setItem(LK, JSON.stringify(l));
    } catch (e) { /* storage not available */ }
  };
  const readLog = () => { try { const l = JSON.parse(localStorage.getItem(LK) || '[]'); return l.length ? '(newest first)\n' + l.slice().reverse().join('\n') : ''; } catch (e) { return ''; } };
  const path = u => String(u || '').replace(/^https?:\/\/[^/]+/, '');
  const hostOf = u => { const m = String(u || '').match(/^https?:\/\/([^/?#]+)/i); return m ? m[1].toLowerCase() : ''; };
  const absU = (u, base) => { u = String(u || '').trim().replace(/&amp;/g, '&'); if (!u) { return ''; } if (u.indexOf('//') === 0) { return 'https:' + u; } if (/^https?:/.test(u)) { return u; } if (u.charAt(0) === '/') { return (base ? base.replace(/^(https?:\/\/[^/]+).*$/, '$1') : DEF) + u; } return ''; };
  const img = e => { const s = e && (e.getAttribute('data-src') || e.getAttribute('src')) || ''; return s.indexOf('//') === 0 ? 'https:' + s : (/^https?:/.test(s) ? s : ''); };
  const hdr = (r, k) => { const h = (r && r.headers) || {}; k = k.toLowerCase(); for (const n in h) { if (n.toLowerCase() === k) { const v = h[n]; return String(Array.isArray(v) ? v[0] : v || '').trim(); } } return ''; };
  const blocked = t => /challenge-platform|Just a moment/i.test(String(t || '').slice(0, 6000));

  /* one page: the phone first, then the BlooBZ server */
  const getR = async (url, o) => {
    o = o || {};
    if (typeof BZ.nat === 'function') {
      try {
        const r = await wait(BZ.nat(url, { method: o.method || 'GET', headers: Object.assign({ referer: DEF + '/', 'Accept-Language': AL }, o.headers || {}), body: o.body, redirect: o.redirect, ua: UA }), o.timeout || 20000, null);
        if (r && r.status && !(r.status >= 400 && r.status !== 404)) { return { status: r.status, body: String(r.body || ''), headers: r.headers || {} }; }
      } catch (e) { /* server next */ }
    }
    if (o.redirect === 'manual') { return { status: 0, body: '', headers: {} }; }
    const s = await wait(BZ.get(url, { referer: DEF + '/', ua: UA, headers: o.headers, method: o.method, body: o.body }), o.timeout || 25000, { status: 0, body: '' });
    return { status: s.status, body: String(s.body || ''), headers: s.headers || {} };
  };
  const get = async p => {
    const url = /^https?:/.test(p) ? p : DEF + p;
    const r = await getR(url);
    log('GET ' + path(url).slice(0, 60) + ' -> ' + r.status + ', ' + r.body.length + ' chars');
    if (r.status < 200 || r.status >= 300) { throw new Error('Site answered ' + r.status + (r.status === 403 || r.status === 503 ? ' (blocked by protection page)' : '')); }
    if (blocked(r.body)) { throw new Error('Site shows a protection page'); }
    return r.body;
  };

  const cards = html => {
    const d = BZ.html(html), out = [], seen = {};
    qa(d, 'article').forEach(a => {
      const l = q1(a, 'h2.entry-title a, .entry-title a'); const href = l && l.getAttribute('href');
      const title = tx(l); if (!href || !title) { return; }
      const id = path(href); if (seen[id] || href.indexOf(hostOf(DEF).replace(/^www\./, '')) < 0) { return; } seen[id] = 1;
      out.push({ id, title, poster: img(q1(a, 'img')), badge: '' });
    });
    return out;
  };
  const ROWS = [['Hindi Dub', 'hindi-dub'], ['Cartoon Network', 'cartoon-network'], ['Disney XD', 'disney-xd'], ['Hungama', 'hungama'], ['Marvel HQ', 'marvel-hq'], ['Pokemon', 'pokemon']];
  const rowUrl = (slug, n) => '/hindi/category/' + slug + '/' + (n > 1 ? 'page/' + n + '/' : '');

  /* ---- episode list of a post ---- */
  const HOSTLINK = /(?:codedew\.com|animetoonhindi\.com)\/(zipper|zipcloud)\/|store\.animetoonhindi\.com\/archives\//;
  const SOCIAL = /facebook|twitter|telegram|t\.me|whatsapp|youtube|instagram|pinterest|reddit|google\./i;
  const isProse = a => {
    let row = a; while (row.parentElement && !/^(P|LI|H1|H2|H3|H4|H5|H6)$/.test(row.tagName)) { row = row.parentElement; }
    if (!/^(P|LI)$/.test(row.tagName) || tx(row).length <= 80) { return false; }
    const html = row.innerHTML, total = (html.match(/<a\s/g) || []).length, wrapped = (html.match(/\[\s*<a\s/g) || []).length;
    return total === 0 || wrapped !== total;
  };
  const langOf = t => { t = String(t || '').toLowerCase(); return /telugu/.test(t) ? 'Telugu' : /tamil/.test(t) ? 'Tamil' : /bengali/.test(t) ? 'Bengali' : /english|\seng/.test(t) ? 'English' : /hindi/.test(t) ? 'Hindi' : ''; };
  const pack = list => 'J' + encodeURIComponent(JSON.stringify(list));
  const unpack = id => { try { return JSON.parse(decodeURIComponent(String(id).slice(1))); } catch (e) { return []; } };
  const clean = s => String(s || '').replace(/[|~,^\[\]]/g, ' ').replace(/\s+/g, ' ').trim();

  const parseEpisodes = d => {
    const content = q1(d, 'div.entry-content'); if (!content) { return { eps: [], loose: [], archives: [] }; }
    const eps = [], loose = [], archives = [];
    let cur = null, ctx = '';
    [].slice.call(content.children).forEach(el => {
      const text = tx(el); if (!text || el.tagName === 'HR') { return; }
      const links = qa(el, 'a[href]').filter(a => HOSTLINK.test(a.getAttribute('href') || '') && !isProse(a));
      const hm = text.match(/^(?:Episode|EP)\s*[.\-]?\s*(\d{1,3})\b/i);
      let started = false;
      if (hm) { cur = { n: parseInt(hm[1], 10), name: text, v: [] }; eps.push(cur); started = true; if (!links.length) { return; } }
      if (!links.length) {
        if (/^H[1-6]$/.test(el.tagName) && !qa(el, 'a').length) { ctx = text; if (!started) { cur = null; } }
        return;
      }
      const span = q1(el, 'span:not(.ra-serv-txt)');
      const lang = langOf(span ? tx(span) : text.split('[')[0]) || langOf(ctx);
      links.forEach(a => {
        const href = absU(a.getAttribute('href')), label = tx(a); if (!href || !label) { return; }
        if (/\/archives\//.test(href)) { archives.push({ label: (lang ? lang + ' ' : '') + label, url: href }); return; }
        const name = clean((lang ? lang + ' ' : '') + label);
        if (cur) { cur.v.push([name, href]); } else { loose.push([name, href]); }
      });
    });
    return { eps, loose, archives };
  };

  /* ---- link chain: codedew step pages lead to PixelDrain / MultiQuality ---- */
  const classify = u0 => {
    const u = String(u0 || '').replace(/&amp;/g, '&').split('#')[0];
    const qp = k => { const m = u.match(new RegExp('[?&]' + k + '=([^&]+)')); return m ? decodeURIComponent(m[1]) : ''; };
    if (isStep(u, '/multiquality/')) { const c = qp('url'); return c ? { t: 'argon', id: c } : null; }
    if (u.indexOf(ARGON + '/embed/') >= 0) { const c = u.split('/embed/')[1].split('?')[0].split('/')[0]; return c ? { t: 'argon', id: c } : null; }
    if (isStep(u, '/watchbeta/')) { const c = qp('url'); return c ? { t: 'pixel', id: c } : null; }
    if (/pixeldrain\.(net|dev)\/u\/|pixeldra\.in\/u\//.test(u)) { const c = u.split('/u/')[1].split('?')[0].split('/')[0]; return c ? { t: 'pixel', id: c } : null; }
    if (isStep(u, '/streambeta/')) { const c = qp('url'); return c ? { t: 'streambeta', id: c } : null; }
    if (/hubcloud|gofile\.io|mediafire\.com|mega\.(nz|io)|ziptron|downlead/.test(u) || isStep(u, '/zipcloud/')) { return { t: 'skip', id: hostOf(u) }; }
    return null;
  };
  const chase = async url => {
    const first = classify(url); if (first) { return first; }
    if (!isStep(url, '/zipper/')) { return null; }
    CODEDEW = hostOf(url).replace(/^www\./, '') || CODEDEW;
    let target = url, ref = 'https://' + CODEDEW + '/';
    for (let hop = 0; hop < 8; hop++) {
      const r = await getR(target, { redirect: 'manual', headers: { referer: ref } });
      if (r.status >= 300 && r.status < 400) {
        const loc = hdr(r, 'location'); if (!loc) { return null; }
        target = absU(loc, target) || target; ref = 'https://' + CODEDEW + '/';
        const c = classify(target); if (c) { return c; }
        continue;
      }
      if (r.status !== 200) { log('step page answered ' + r.status); return null; }
      const c0 = classify(target); if (c0) { return c0; }
      const m = r.body.match(/data-href="([^"]+)"/);
      if (!m) { log('step page without a next button (' + hostOf(target) + ', ' + r.body.length + ' chars): ' + JSON.stringify(qa(BZ.html(r.body), 'a[href], button, form[action]').slice(0, 6).map(x => tx(x).slice(0, 18) + ' ' + (x.getAttribute('href') || x.getAttribute('action') || '').slice(0, 70)))); return null; }
      target = absU(m[1], target); ref = target;
      const c = classify(target); if (c) { return c; }
      const h = hostOf(target);
      if (h && !/codedew|animetoonhindi/.test(h) && !/razorshell|pixeldra|hubcloud|gofile|mediafire|mega\.|animetoonhindi/.test(h)) { log('step button leads to ' + h + ', skipped'); return null; }
    }
    return null;
  };

  /* the player page hides its settings in a small coded script */
  const juicy = html => {
    const s = html.indexOf('_juicycodes('); if (s < 0) { return ''; }
    const e = html.indexOf(');', s); if (e < 0) { return ''; }
    const call = html.slice(s + 12, e); let p = '', q = false;
    for (let i = 0; i < call.length; i++) { const c = call.charAt(i); if (c === '"') { q = !q; } else if (q) { p += c; } }
    if (p.length < 8) { return ''; }
    try {
      const SY = '`%-+*$!_^=';
      const salt = p.slice(-3); let off = ''; for (let i = 0; i < 3; i++) { off += String(salt.charCodeAt(i) - 100); }
      off = parseInt(off, 10); if (isNaN(off)) { return ''; }
      let body = p.slice(0, -3).replace(/_/g, '+').replace(/-/g, '/'); while (body.length % 4) { body += '='; }
      const dec = atob(body); let digits = '';
      for (let i = 0; i < dec.length; i++) { const k = SY.indexOf(dec.charAt(i)); if (k < 0) { return ''; } digits += k; }
      let out = '';
      for (let i = 0; i + 4 <= digits.length; i += 4) { const code = (parseInt(digits.substr(i, 4), 10) % 1000) - off; if (code < 9 || code > 126) { return ''; } out += String.fromCharCode(code); }
      return out;
    } catch (e) { return ''; }
  };
  const argon = async (id, label) => {
    const r = await getR('https://' + ARGON + '/embed/' + id, { headers: { referer: 'https://' + CODEDEW + '/', 'Accept-Language': AL, Accept: 'text/html,*/*;q=0.8' } });
    const cfg = juicy(r.body);
    const m = cfg && cfg.match(/"file"\s*:\s*"([^"]*\.m3u8)"/);
    const u = m ? m[1].replace(/\\\//g, '/') : '';
    if (!/^https?:/.test(u)) { log('MultiQuality: no playlist (' + r.status + ', ' + r.body.length + ' chars, player script ' + (r.body.indexOf('_juicycodes(') >= 0 ? 'found' : 'missing') + ')'); return []; }
    return [{ name: label, url: u, type: 'hls', quality: 'Auto', headers: { referer: 'https://' + ARGON + '/', origin: 'https://' + ARGON, ua: UA, extra: { 'Accept-Language': AL, Accept: '*/*', 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Dest': 'empty' } } }];
  };
  const pixel = (id, label) => [{ name: label, url: 'https://' + PIXEL + '/api/file/' + id, type: 'mp4', quality: 'Auto', headers: { ua: UA } }];
  const streambeta = async (id, label) => {
    const r = await getR('https://' + CODEDEW + '/streambeta/?url=' + encodeURIComponent(id));
    const m = r.body.match(/playerSources\s*=\s*(\[[\s\S]*?\])\s*;/);
    if (!m) { const i = r.body.search(/source|player|file/i); log('WatchNow page: ' + r.status + ', ' + r.body.length + ' chars, no playerSources; ' + JSON.stringify(r.body.replace(/\s+/g, ' ').slice(Math.max(0, i), Math.max(0, i) + 200))); return []; }
    let arr = []; try { arr = JSON.parse(m[1]); } catch (e) { log('WatchNow sources not readable: ' + m[1].slice(0, 120)); return []; }
    log('WatchNow sources: ' + m[1].slice(0, 200));
    const out = [];
    arr.forEach((s, i) => { const u = s && (s.stream_url || s.url); if (/^https?:/.test(u || '') && !/mega\./.test(u)) { out.push({ name: label + (arr.length > 1 ? ' ' + (i + 1) : ''), url: u, type: 'mp4', quality: 'Auto', headers: { ua: UA } }); } });
    return out;
  };
  const probe = async st => {
    try {
      const r = await wait(BZ.nat(st.url, { method: 'GET', headers: { range: 'bytes=0-1023' }, ua: UA }), 9000, null);
      if (!r) { return true; }
      return (r.status >= 200 && r.status < 300) || r.status === 206;
    } catch (e) { return true; }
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
      if (!lists[url]) { lists[url] = wait(BZ.get(url, { ua: UA }), 6000, { body: '' }).then(r => JSON.parse(String(r.body || '{}'))).catch(() => ({})); }
      const j = await lists[url]; const out = [];
      keys.forEach(k => { const v = j && j[k]; if (v && /^https?:/.test(v)) { out.push(clean(v)); } });
      return out;
    } catch (e) { return []; }
  };
  const PARK = /domain (is )?for sale|buy this domain|parked|this domain may be for sale|sedo|hugedomains/i;
  const CHAL = /just a moment|challenge-platform|checking your browser|cf-browser-verification/i;
  /* 2 = the real site answered, 1 = alive behind a protection page, 0 = nothing useful */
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
    log('site ' + c + ' -> ok');
    return 2;
  };
  const SAVE = 'dom2_';
  const saved = id => { try { const o = JSON.parse(localStorage.getItem(SAVE + id) || 'null'); return o && o.u ? o : null; } catch (e) { return null; } };
  const keep = (id, u) => { try { localStorage.setItem(SAVE + id, JSON.stringify({ u, t: Date.now() })); } catch (e) { /* ignore */ } };
  const forget = id => { try { localStorage.removeItem(SAVE + id); } catch (e) { /* ignore */ } };

  const pick = async (cfg, skip) => {
    const first = [].concat(await remote(FIREBASE, cfg.keys || [cfg.key]), await remote(ADDR, cfg.keys || [cfg.key]));
    const list = first.concat(cfg.domains || []).map(clean).filter((c, i, l) => c && l.indexOf(c) === i && c !== skip);
    if (!list.length) { return ''; }
    const got = await new Promise(res => {
      let left = list.length, prot = '';
      list.forEach(c => { probe(c, cfg.valid).then(v => { if (v === 2) { res(c); } else if (v === 1 && !prot) { prot = c; } }, () => { /* next */ }).then(() => { if (--left === 0) { res(prot); } }); });
    });
    return got;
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
          const s = saved(id);
          if (s && !force && Date.now() - s.t < 6 * 3600000) { apply(s.u); return; }
          const w = await pick(cfg, force ? cur() : '');
          if (w) { apply(w); keep(id, w); } else if (s) { apply(s.u); } else { log('no address answered, keeping ' + cur()); }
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
        try { return await orig.apply(this, a); } catch (e) {
          if (!userAddr() && retryable(e)) {
            const before = cur(); forget(id); await ensure(true);
            if (cur() !== before) { log('switched address to ' + cur() + ', trying again'); return orig.apply(this, a); }
          }
          throw e;
        }
      };
    });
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
  return { wrap, pick, probe, remote };
})();
/*DOM-END*/
  BZ.register(DOM.wrap({
    id: 'rareanimes',
    name: 'Rare Toons India',
    version: 5,
    base: DEF,
    test: 'doraemon',

    async home() {
      const same = h => hostOf(h).replace(/^www\./, '') === hostOf(DEF).replace(/^www\./, '');
      const rows = [];
      const addRow = async (title, urlOf) => {
        try { const items = cards(await get(urlOf(1))); if (items.length) { rows.push({ title, items, next: async n => cards(await get(urlOf(n))) }); } } catch (e) { log(title + ': ' + e.message); }
      };
      let menu = [];
      try {
        const hp = BZ.html(await get('/'));
        const seen = {};
        qa(hp, 'nav a[href], .menu a[href], header a[href], #menu a[href]').forEach(a => {
          const h = absU(a.getAttribute('href')), t = tx(a);
          if (!h || !t || t.length > 28 || seen[h] || !same(h) || /^https?:\/\/[^/]+\/?$/.test(h) || /#/.test(h)) { return; }
          seen[h] = 1; menu.push([t, h.replace(/\/+$/, '')]);
        });
        log('menu links: ' + menu.slice(0, 20).map(m => m[0] + '=' + path(m[1])).join(', '));
        const hc = cards(await get('/'));
        log('front page cards: ' + hc.length);
        if (hc.length) { rows.push({ title: 'Latest', items: hc, next: async n => cards(await get('/page/' + n + '/')) }); }
      } catch (e) { log('home page: ' + e.message); }
      menu = menu.filter(m => !/^(home|contact|about|dmca|privacy|request|telegram|join|disclaimer)/i.test(m[0])).slice(0, 8);
      await Promise.all(menu.map(m => addRow(m[0], n => m[1] + '/' + (n > 1 ? 'page/' + n + '/' : ''))));
      if (rows.length < 3) {
        /* the menu gave too little: use searches for the usual channels */
        for (const r of [['Hindi Dub', 'hindi dub'], ['Cartoon Network', 'cartoon network'], ['Disney XD', 'disney xd'], ['Hungama', 'hungama'], ['Pokemon', 'pokemon'], ['Marvel', 'marvel']]) {
          await addRow(r[0], n => (n > 1 ? '/page/' + n : '') + '/?s=' + encodeURIComponent(r[1]));
        }
      }
      log('home rows: ' + rows.map(r => r.title + ' (' + r.items.length + ')').join(', '));
      return { rows };
    },

    async search(qy, page) {
      if (String(qy).trim().toLowerCase() === 'log') { return [{ id: 'log', title: 'Rare Toons India log', poster: '', badge: 'LOG' }]; }
      const n = Number(page) || 1;
      const list = cards(await get((n > 1 ? '/page/' + n : '') + '/?s=' + encodeURIComponent(qy)));
      log('search "' + qy + '": ' + list.length + ' results');
      return list;
    },

    async details(id) {
      if (id === 'log') { return { title: 'Rare Toons India log', poster: '', description: readLog() || 'The log is empty. Open Home, a search or an episode, then search "log" again.', genres: [], episodes: [] }; }
      const html = await get(id);
      const d = BZ.html(html);
      const title = tx(q1(d, 'h1.entry-title, h1')) || tx(q1(d, 'title'));
      const og = q1(d, 'meta[property="og:image"]');
      const poster = (og && og.getAttribute('content')) || img(q1(d, 'img.wp-post-image'));
      const paras = qa(d, 'div.entry-content p').map(tx);
      const plot = (paras.find(t => /^(synopsis|storyline|story:)/i.test(t)) || '').replace(/^[^:]*:\s*/, '') || paras.filter(t => t.length > 120).sort((a, b) => b.length - a.length)[0] || '';
      const genres = []; qa(d, '.meta-category a').forEach(a => { const g = tx(a); if (g && genres.indexOf(g) < 0 && genres.length < 8) { genres.push(g); } });
      const p = parseEpisodes(d);
      const eps = [];
      p.eps.sort((a, b) => a.n - b.n).forEach(e => { if (e.v.length) { eps.push({ id: pack(e.v), number: String(e.n), title: 'Episode ' + e.n }); } });
      if (!eps.length && p.loose.length) { eps.push({ id: pack(p.loose), number: '1', title: title || 'Full' }); }
      if (!eps.length && p.archives.length) {
        /* a store page lists the episodes of one dub */
        const a = p.archives[0];
        try {
          const ah = await get(a.url), ad = BZ.html(ah);
          const list = qa(ad, 'a[href*="codedew.com/zipper/"], a[href*="codedew.com/zipcloud/"]').map(x => [clean(tx(x)) || 'Episode', absU(x.getAttribute('href'))]).filter(x => x[1]);
          const seen = {}; let k = 0;
          list.forEach(x => { if (seen[x[1]]) { return; } seen[x[1]] = 1; k++; const m = x[0].match(/(\d{1,3})/); eps.push({ id: pack([[clean(a.label), x[1]]]), number: m ? m[1] : String(k), title: x[0] }); });
          log('store page: ' + eps.length + ' episodes');
        } catch (e) { log('store page: ' + e.message); }
      }
      log('details: ' + title + ', ' + eps.length + ' episodes (' + p.eps.length + ' headed, ' + p.loose.length + ' loose, ' + p.archives.length + ' store pages)');
      if (!eps.length) {
        const hosts = {}; const sample = [];
        qa(d, 'div.entry-content a[href], article a[href]').forEach(a => { const h = hostOf(absU(a.getAttribute('href'))); if (!h || SOCIAL.test(h)) { return; } hosts[h] = (hosts[h] || 0) + 1; if (sample.length < 8 && h.replace(/^www\./, '') !== hostOf(DEF).replace(/^www\./, '')) { sample.push(tx(a).slice(0, 20) + ' -> ' + absU(a.getAttribute('href')).slice(0, 80)); } });
        log('details shape: ' + html.length + ' chars, entry-content=' + (q1(d, 'div.entry-content') ? 'yes' : 'no') + ', hosts=' + JSON.stringify(hosts));
        log('link samples: ' + sample.join(' | '));
        const cls = []; qa(d, 'div, section, main').forEach(x => { const c = x.getAttribute('class') || ''; if (/content|post|entry|download|episode|link/i.test(c) && cls.length < 12 && cls.indexOf(c) < 0) { cls.push(c); } });
        log('content classes: ' + cls.join(' | '));
      }
      return { title, poster, description: plot, genres, episodes: eps };
    },

    async streams(epId) {
      const variants = unpack(epId); log('streams: ' + variants.length + ' links');
      const res = [];
      await Promise.all(variants.slice(0, 8).map(async v => {
        try {
          const t = await chase(v[1]);
          if (!t) { log('  ' + v[0] + ': no target'); return; }
          if (t.t === 'skip') { log('  ' + v[0] + ': ' + t.id + ' is not supported yet'); return; }
          const got = t.t === 'argon' ? await argon(t.id, v[0]) : t.t === 'pixel' ? pixel(t.id, v[0]) : await streambeta(t.id, v[0]);
          log('  ' + v[0] + ': ' + t.t + ' -> ' + got.length + ' links');
          got.forEach(s => res.push(s));
        } catch (e) { log('  ' + v[0] + ': ' + e.message); }
      }));
      await Promise.all(res.filter(x => x.type === 'hls').map(async st => {
        try {
          const hh = { referer: st.headers.referer, origin: st.headers.origin, 'Accept-Language': AL, Accept: '*/*' };
          const r = await wait(BZ.nat(st.url, { method: 'GET', headers: hh, ua: UA }), 9000, null);
          const body = r ? String(r.body || '') : '';
          log('  playlist check: ' + (r ? r.status : 'no answer') + ', ' + body.length + ' chars, starts ' + JSON.stringify(body.slice(0, 60)));
          body.split('\n').filter(l => /^#EXT-X-(MEDIA|STREAM-INF)/.test(l)).slice(0, 14).forEach(l => log('    ' + l.slice(0, 150)));
          const seg = (body.split('\n').filter(l => l && l.charAt(0) !== '#')[0] || '').trim();
          if (seg) {
            const su = /^https?:/.test(seg) ? seg : st.url.replace(/[^/]*$/, '') + seg;
            const r2 = await wait(BZ.nat(su, { method: 'GET', headers: Object.assign({ range: 'bytes=0-1023' }, hh), ua: UA }), 9000, null);
            const b2 = r2 ? String(r2.body || '') : '';
            log('  first part: ' + (r2 ? r2.status : 'no answer') + ' ' + su.replace(/^https?:\/\//, '').slice(0, 70) + (r2 && r2.status >= 300 ? ' body ' + JSON.stringify(b2.slice(0, 60)) : ''));
          }
        } catch (e) { log('  playlist check: ' + e.message); }
      }));
      const ok = (await Promise.all(res.map(async s => (s.type === 'hls' || await probe(s)) ? s : null))).filter(Boolean);
      log('streams ready: ' + ok.length);
      if (!ok.length) { throw new Error('No playable link was found for this episode. Search "log" in Rare Toons India and send the log.'); }
      return ok;
    }
  }, { id: 'rareanimes', key: 'rareanimes', domains: ['https://www.rareanimes.mov'], valid: /entry-title/, get: () => DEF, set: u => { DEF = u; } }));
})();
