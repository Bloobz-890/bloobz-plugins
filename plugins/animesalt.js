/* Animesalt plugin for BlooBZ (animesalt.cx, Hindi-dubbed anime and cartoons).
   BlooBZ (GPL-3.0).
   Not tested against the live site yet: it writes what it sees to a log, read it by searching "log" inside Animesalt. */
(() => {
  let DEF = 'https://animesalt.cx';
  const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
  const tx = e => ((e && e.textContent) || '').replace(/\s+/g, ' ').trim();
  const q1 = (d, s) => { try { return d.querySelector(s); } catch (e) { return null; } };
  const qa = (d, s) => { try { return [].slice.call(d.querySelectorAll(s)); } catch (e) { return []; } };
  const LK = 'bz_animesalt_log';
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
  const absU = u => { u = String(u || '').trim(); if (!u) { return ''; } if (u.indexOf('//') === 0) { return 'https:' + u; } return /^https?:/.test(u) ? u : (u.charAt(0) === '/' ? DEF + u : ''); };
  const img = e => (e && (e.getAttribute('data-src') || e.getAttribute('src'))) || '';

  const get = async (p, extra) => {
    const url = /^https?:/.test(p) ? p : DEF + p;
    const r = await BZ.get(url, Object.assign({ referer: DEF + '/', ua: UA }, extra || {}));
    const body = String(r.body || '');
    log((extra && extra.method === 'POST' ? 'POST ' : 'GET ') + path(url).slice(0, 60) + ' -> ' + r.status + ', ' + body.length + ' chars');
    if (r.status < 200 || r.status >= 300) { throw new Error('Site answered ' + r.status + (r.status === 403 || r.status === 503 || r.status === 429 ? ' (blocked by protection page)' : '')); }
    return body;
  };
  const post = (fields) => get('/wp-admin/admin-ajax.php', {
    method: 'POST',
    body: Object.keys(fields).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(fields[k])).join('&'),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', Origin: DEF }
  });

  const cards = html => {
    const d = BZ.html(html), out = [], seen = {};
    qa(d, 'article').forEach(a => {
      const l = q1(a, 'a[href]'); const href = l && l.getAttribute('href');
      const title = tx(q1(a, 'header h2')) || tx(q1(a, 'h2')) || (l && (l.getAttribute('title') || ''));
      if (!href || !title) { return; }
      const id = path(href);
      if (seen[id]) { return; }
      seen[id] = 1;
      out.push({ id, title, poster: absU(img(q1(a, 'img'))), badge: '' });
    });
    return out;
  };

  const ROWS = [
    ['On-Air Shows', 'category/status/ongoing'],
    ['New Anime Arrivals', 'category/type/anime/?type=series'],
    ['Latest Anime Movies', 'category/type/anime/?type=movies'],
    ['Cartoon Series', 'category/type/cartoon/?type=series'],
    ['Cartoon Films', 'category/type/cartoon/?type=movies'],
    ['Crunchyroll', 'category/network/crunchyroll'],
    ['Netflix', 'category/network/netflix'],
    ['Prime Video', 'category/network/prime-video']
  ];
  const rowUrl = (p, n) => { const s = p.split('/?type='); return '/' + s[0] + '/page/' + n + (s[1] ? '/?type=' + s[1] : ''); };

  const b64 = s => { try { return decodeURIComponent(escape(atob(s))); } catch (e) { try { return atob(s); } catch (e2) { return ''; } } };

  /* ask from the phone itself when the app can (some links are made for the address that asked), else through the BlooBZ server */
  const phoneGet = async (url, ref, extra) => {
    if (typeof BZ.nat === 'function') {
      try {
        const to = new Promise(res => setTimeout(() => res({ status: 0, body: '', timeout: 1 }), 12000));
        const hd = Object.assign({ referer: ref }, extra || {});
        const r = await Promise.race([BZ.nat(url, { method: 'GET', headers: hd, ua: UA }), to]);
        if (r && r.status) { r.via = 'phone'; return r; }
      } catch (e) { /* fall back */ }
    }
    const r = await BZ.get(url, { referer: ref, ua: UA, headers: extra || {} });
    r.via = 'server';
    return r;
  };

  /* subtitles: from a list the player answered with, or from the SUBTITLES lines of its playlist */
  const subList = j => {
    const out = [];
    if (!j || typeof j !== 'object') { return out; }
    ['subtitles', 'subtitle', 'tracks', 'captions', 'subs'].forEach(k => {
      const a = j[k]; if (!Array.isArray(a)) { return; }
      a.forEach(x => {
        if (!x || typeof x !== 'object') { return; }
        const u = x.file || x.url || x.src || '';
        if (!/^https?:/.test(u) || /thumb|sprite/i.test(String(x.kind || '') + u) || /\.(jpg|png|webp)(\?|$)/i.test(u)) { return; }
        out.push({ lang: String(x.label || x.lang || x.language || x.name || 'Subtitle'), url: u });
      });
    });
    return out;
  };
  const mediaSubs = async (m3u8, ref) => {
    const out = [];
    try {
      const r = await phoneGet(m3u8, ref);
      const lines = String(r.body || '').split(/\r?\n/).filter(l => /^#EXT-X-MEDIA:/.test(l) && /TYPE=SUBTITLES/.test(l)).slice(0, 12);
      log('playlist subtitle lines: ' + lines.length + (lines[0] ? ' e.g. ' + lines[0].slice(0, 110) : ''));
      await Promise.all(lines.map(async l => {
        const nm = (l.match(/NAME="([^"]*)"/) || [])[1] || (l.match(/LANGUAGE="([^"]*)"/) || [])[1] || 'Subtitle';
        const uri = (l.match(/URI="([^"]*)"/) || [])[1]; if (!uri) { return; }
        let u; try { u = new URL(uri, m3u8).href; } catch (e) { return; }
        if (/\.m3u8(\?|$)/i.test(u)) {
          try {
            const pl = String((await phoneGet(u, ref)).body || '').split(/\r?\n/).map(x => x.trim()).filter(x => x && x.charAt(0) !== '#');
            if (pl[0]) { u = new URL(pl[0], u).href; }
          } catch (e) { return; }
        }
        out.push({ lang: nm, url: u });
      }));
    } catch (e) { log('playlist subtitles: ' + e.message); }
    return out;
  };

  /* an embed page: look for a direct stream inside, otherwise hand the embed itself to the app */
  const resolve = async (embed, label) => {
    let host = '', origin = '';
    try { const u = new URL(embed); host = u.host; origin = u.origin; } catch (e) { return { name: label + ' (web)', url: embed, type: 'embed', quality: 'Auto' }; }
    /* Abyss player: the page holds an encrypted list, a public decrypt service (a public one) opens it */
    if (/abyssplayer|short\.icu/i.test(host)) {
      const au = embed.replace('https://short.icu', 'https://abyssplayer.com');
      const AH = { Origin: 'https://playhydrax.com' };
      try {
        const pr0 = await phoneGet(au, 'https://playhydrax.com/', AH);
        const pg = String(pr0.body || '');
        log('abyss page via ' + pr0.via + ' -> ' + pr0.status + ', ' + pg.length + ' chars');
        const dm = pg.match(/const\s+datas\s*=\s*"([^"]*)"/);
        if (!dm) { log('abyss: no data block on the page (' + pg.length + ' chars)'); } else {
          const r = await BZ.get('https://enc-dec.app/api/dec-abyss', { method: 'POST', body: JSON.stringify({ text: dm[1] }), ua: UA, headers: { 'Content-Type': 'application/json' } });
          let j = {}; try { j = JSON.parse(String(r.body || '')); } catch (e) { /* not json */ }
          const src = ((j.result && j.result.sources) || []).filter(x => x && x.status && x.url);
          log('abyss decrypt -> ' + r.status + ', ' + src.length + ' sources');
          if (src.length) {
            /* look at the first link once (the log shows what it is), then build every server from it */
            let kind = '';
            try {
              const f = src[0].url;
              const pr = await phoneGet(f, 'https://playhydrax.com/', { Range: 'bytes=0-255' });
              const b = String(pr.body || '');
              kind = /^\s*#EXTM3U/.test(b) ? 'hls' : (/ftyp/.test(b.slice(0, 64)) ? 'mp4' : '');
              let shape = f; try { const fu = new URL(f); shape = fu.host + fu.pathname.slice(0, 40) + (fu.search ? ' +query' : ''); } catch (e) { /* keep raw */ }
              log('abyss probe (' + pr.via + ') ' + shape + ' -> ' + pr.status + ', ' + b.length + ' chars, starts "' + b.slice(0, 20).replace(/[^\x20-\x7e]/g, '.') + '" => ' + (kind || 'unknown type'));
            } catch (e) { log('abyss probe: ' + e.message); }
            const outs = src.map(x => {
              const q = String(x.type || '').match(/\d{3,4}p/i);
              return { name: label + (q ? ' ' + q[0] : '') + (x.codec ? ' [' + String(x.codec).toUpperCase() + ']' : ''), url: x.url, type: kind || (/\.m3u8/i.test(x.url) ? 'hls' : 'mp4'), quality: q ? q[0] : 'Auto', headers: { referer: 'https://playhydrax.com/', ua: UA } };
            });
            return outs;
          }
        }
      } catch (e) { log('abyss: ' + e.message); }
      return { name: label + ' (web)', url: embed, type: 'embed', quality: 'Auto' };
    }
    /* AWSStream / Zephyrflick players: the last part of the link is a hash, ask the player for the video */
    const hm = embed.match(/\/(?:video|v|e|embed)\/([A-Za-z0-9_-]{6,})\/?(?:[?#].*)?$/) || embed.match(/\/([A-Za-z0-9_-]{8,})\/?(?:[?#].*)?$/);
    if (hm && !/megaplay|abyss|short\.icu|rapid-cloud/i.test(host)) {
      try {
        const r = await BZ.get(origin + '/player/index.php?data=' + hm[1] + '&do=getVideo', { method: 'POST', body: 'hash=' + encodeURIComponent(hm[1]) + '&r=' + encodeURIComponent(DEF), referer: embed, ua: UA, headers: { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', Origin: origin } });
        const t = String(r.body || '').replace(/\\\//g, '/');
        let src = '', jj = null;
        try { const j = JSON.parse(t); jj = j; src = j.videoSource || j.securedLink || ''; } catch (e) { const m = t.match(/https?:\/\/[^"'\s\\<>]+\.m3u8[^"'\s\\<>]*/); src = m ? m[0] : ''; }
        log('getVideo ' + host + ' -> ' + r.status + ', ' + t.length + ' chars, ' + (src ? 'stream found' : 'no stream: ' + t.slice(0, 80).replace(/\s+/g, ' ')));
        if (src) {
          const st = { name: label, url: src, type: /\.mp4(\?|$)/.test(src) ? 'mp4' : 'hls', quality: 'Auto', headers: { referer: origin + '/', origin } };
          let subs = subList(jj);
          log('answer keys: ' + (jj ? Object.keys(jj).join(',') : 'not json') + '; subtitles in answer: ' + subs.length);
          if (!subs.length && st.type === 'hls') { subs = await mediaSubs(src, origin + '/'); }
          if (subs.length) { st.subs = subs; log('subtitles found: ' + subs.map(x => x.lang).join(', ')); }
          return st;
        }
      } catch (e) { log('getVideo ' + host + ': ' + e.message); }
    } else { log('embed host ' + host + ' (no hash reader)'); }
    try {
      const r = await BZ.get(embed, { referer: DEF + '/', ua: UA });
      const h = String(r.body || '').replace(/\\\//g, '/');
      const m = h.match(/https?:\/\/[^"'\s\\<>]+\.m3u8[^"'\s\\<>]*/);
      const p = !m && h.match(/https?:\/\/[^"'\s\\<>]+\.mp4[^"'\s\\<>]*/);
      const o = new URL(embed).origin;
      if (m) { log('embed ' + path(embed).slice(0, 30) + ' -> direct hls'); return { name: label, url: m[0], type: 'hls', quality: 'Auto', headers: { referer: o + '/', origin: o } }; }
      if (p) { log('embed ' + new URL(embed).host + ' -> direct mp4'); return { name: label, url: p[0], type: 'mp4', quality: 'Auto', headers: { referer: o + '/', origin: o } }; }
    } catch (e) { log('embed ' + embed.slice(0, 50) + ': ' + e.message); }
    return { name: label + ' (web)', url: embed, type: 'embed', quality: 'Auto' };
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
    id: 'animesalt',
    name: 'Animesalt',
    version: 15,
    base: DEF,
    test: 'naruto',

    async home() {
      const got = await Promise.all(ROWS.map(async r => { try { return { title: r[0], items: cards(await get(rowUrl(r[1], 1))), next: async n => cards(await get(rowUrl(r[1], n))) }; } catch (e) { log(r[0] + ': ' + e.message); return { title: r[0], items: [] }; } }));
      const rows = got.filter(r => r.items.length);
      log('home rows: ' + rows.map(r => r.title + ' (' + r.items.length + ')').join(', '));
      return { rows };
    },

    async search(qy, page) {
      if (String(qy).trim().toLowerCase() === 'log') { return [{ id: 'log', title: 'Animesalt log', poster: '', badge: 'LOG' }]; }
      let list = [];
      try {
        const body = await post({ action: 'torofilm_infinite_scroll', page: String(page || 1), per_page: '12', query_type: 'search', 'query_args[s]': qy });
        let html = body;
        try { const j = JSON.parse(body); html = (j.data && j.data.content) || j.content || (typeof j.data === 'string' ? j.data : '') || ''; } catch (e) { /* html answer */ }
        list = cards(html);
      } catch (e) { log('search ajax: ' + e.message); }
      if (!list.length) { try { list = cards(await get('/?s=' + encodeURIComponent(qy))); } catch (e) { log('search page: ' + e.message); } }
      log('search "' + qy + '": ' + list.length + ' results');
      return list;
    },

    async details(id) {
      if (id === 'log') { return { title: 'Animesalt log', poster: '', description: readLog() || 'The log is empty. Open Home, a search or an episode, then search "log" again.', genres: [], episodes: [] }; }
      const html = await get(id);
      const d = BZ.html(html);
      const title = tx(q1(d, 'h1')) || tx(q1(d, 'title')).replace(/\s*[-|].*$/, '');
      const og = q1(d, 'meta[property="og:image"]');
      const poster = absU(img(q1(d, 'div.bd > div:nth-child(1) > img')) || img(q1(d, 'div.bgft img')) || (og && og.getAttribute('content')) || '');
      const description = tx(q1(d, '#overview-text p')) || tx(q1(d, '#overview-text'));
      const genres = [];
      qa(d, 'a[href*="/category/genre/"]').forEach(a => { const g = tx(a); if (g && genres.indexOf(g) < 0) { genres.push(g); } });
      const eps = [], have = {};
      const seasons = qa(d, 'div.season-buttons a');
      const take = (h, season, multi) => {
        qa(BZ.html(h), 'li article').forEach((a, i) => {
          const l = q1(a, 'a[href]'); const href = l && l.getAttribute('href'); if (!href) { return; }
          const eid = path(href); if (have[eid]) { return; } have[eid] = 1;
          const t = tx(q1(a, 'h2.entry-title')) || tx(q1(a, 'h2'));
          const m = t.match(/(\d+)\s*x\s*(\d+)/i);
          const n = m ? m[2] : String(i + 1);
          eps.push({ id: eid, number: multi ? 'S' + (season || (m && m[1]) || 1) + 'E' + n : n, title: t || 'Episode ' + n });
        });
      };
      if (seasons.length) {
        for (const s of seasons) {
          try { take(await post({ action: 'action_select_season', season: s.getAttribute('data-season') || '', post: s.getAttribute('data-post') || '' }), s.getAttribute('data-season'), seasons.length > 1); } catch (e) { log('season: ' + e.message); }
        }
      } else if (/\/movies\//.test(id) || !qa(d, 'section.episodes article').length) {
        eps.push({ id, number: '1', title: title || 'Movie' });
      }
      log('details: ' + title + ', ' + seasons.length + ' seasons, ' + eps.length + ' episodes');
      if (!title || !eps.length) { log('details shape: ' + html.length + ' chars, articles=' + qa(d, 'article').length + ', season-buttons=' + seasons.length + ', iframes=' + qa(d, 'iframe').length); }
      return { title, poster, description, genres, episodes: eps };
    },

    async streams(epId) {
      let html = await get(epId);
      let frames = qa(BZ.html(html), 'iframe');
      if (!frames.length) { log('no player on the first try, asking again'); html = await get(epId); frames = qa(BZ.html(html), 'iframe'); }
      log('player frames: ' + frames.length);
      const jobs = [], seen = {};
      const add = (u, label) => { u = absU(u); if (!u || seen[u]) { return; } seen[u] = 1; jobs.push(resolve(u, label)); };
      frames.forEach((f, i) => {
        const src = f.getAttribute('src') || f.getAttribute('data-src') || '';
        if (!src) { return; }
        if (/data=/.test(src)) {
          try {
            const raw = decodeURIComponent(src.split('data=')[1].split('&')[0]);
            const arr = JSON.parse(b64(raw));
            log('data list: ' + arr.length + ' entries');
            arr.forEach((o, k) => { if (o && o.link) { add(String(o.link).replace(/\\\//g, '/'), (o.language || 'Server') + (arr.length > 1 ? ' ' + (k + 1) : '')); } });
          } catch (e) { log('data= not readable: ' + e.message); }
        } else { add(src, 'Server ' + (i + 1)); }
      });
      const out = [].concat.apply([], (await Promise.all(jobs)).filter(Boolean));
      const withSubs = out.find(x => x.subs && x.subs.length);
      if (withSubs) { out.forEach(x => { if (!x.subs || !x.subs.length) { x.subs = withSubs.subs; } }); log('subtitles shared with ' + out.filter(x => x.subs === withSubs.subs).length + ' servers'); }
      out.sort((a, b) => (a.type === 'embed') - (b.type === 'embed'));
      log('streams ready: ' + out.length + ' (' + out.filter(s => s.type !== 'embed').length + ' direct)');
      if (!out.length) { throw new Error('No player found. Search "log" in Animesalt and send the log.'); }
      return out;
    }
  }, { id: 'animesalt', key: 'animesalt', domains: ['https://animesalt.cx', 'https://animesalt.ac', 'https://animesalt.to', 'https://animesalt.in'], valid: null, get: () => DEF, set: u => { DEF = u; } }));
})();
