/* ReAnime plugin for BlooBZ (reanime.to). */
(() => {
  let BASE = 'https://reanime.to';
  const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
  const unesc = s => String(s || '').replace(/\\u0026/g, '&').replace(/\\u002F/g, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&');
  const text = el => String((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
  const abs = u => { u = unesc(u).trim(); if (!u) { return ''; } return BZ.abs(u, BASE + '/'); };
  /* some answers come back form-encoded (+ for spaces, %XX for symbols): undo that before looking for addresses */
  const undo = b => { let t = String(b || ''); if (/<[a-z][a-z0-9]*\+[a-z-]+=/i.test(t) || /%3C|%3A%2F%2F|%2F%2F/i.test(t)) { t = t.replace(/\+/g, ' '); try { t = decodeURIComponent(t); } catch (e) { t = t.replace(/%([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))); } } return t; };
  const directMedia = (body, page) => {
    const source = unesc(undo(body)).replace(/&amp;/g, '&');
    const re = /((?:https?:)?\/\/[^"'<>\\\s`]+?\.(?:m3u8|mp4)(?:\?[^"'<>\\\s`]*)?|\/[^"'<>\\\s`]*?\.(?:m3u8|mp4)(?:\?[^"'<>\\\s`]*)?)/gi;
    const out = [], seen = {};
    let m;
    while ((m = re.exec(source))) {
      const url = BZ.abs(m[1].replace(/[),;]+$/, ''), page);
      if (!url || seen[url]) { continue; }
      seen[url] = 1;
      out.push({ url, type: /\.m3u8(?:[?#]|$)/i.test(url) ? 'hls' : 'mp4' });
    }
    return out;
  };
  /* open the player page in a hidden browser and catch the video request it makes (same idea as the shared sniffer) */
  const sniff = async (src, name) => {
    let nat = false; try { nat = !!(window.BZNet && String(window.BZNet.caps()).indexOf('webx') >= 0); } catch (e) { }
    if (!(BZ.browse && nat)) { BZ.log('ReAnime sniff: this phone build has no hidden browser'); return []; }
    const tap = "(function(){var t=0;function go(){try{var s=['.jw-icon-display','.vjs-big-play-button','.play-button','#player','video','.btn-play','[aria-label=Play]','button'];for(var i=0;i<s.length;i++){var e=document.querySelector(s[i]);if(e){e.click();break}}var v=document.querySelector('video');if(v){v.muted=true;v.play&&v.play()}}catch(x){}if(++t<8)setTimeout(go,1500)}go()})()";
    const js = "(function(){var t=0;function go(){try{var s=['.jw-icon-display','.art-state','.art-icon-state','.vjs-big-play-button','.play-button','#player','video','button'];for(var i=0;i<s.length;i++){var e=document.querySelector(s[i]);if(e){e.click();break}}var v=document.querySelector('video');if(v){v.muted=true;v.play&&v.play()}}catch(x){}if(++t<5)setTimeout(go,1200)}go();setTimeout(function(){try{var n=performance.getEntriesByType('resource').map(function(r){return r.name}).filter(function(u){return !/\\.(css|png|jpe?g|gif|svg|woff2?|ico)(\\?|$)/i.test(u)});var d=document.createElement('pre');d.id='bzres';d.textContent=n.join('\\n');document.body.appendChild(d)}catch(x){}},7000)})()";
    let w;
    try { w = await BZ.web(src, { capture: /\.(m3u8|mp4|mpd)(\?|#|$)/i, js, wait: 10500, referer: BASE + '/' }); }
    catch (e) { BZ.log('ReAnime sniff ' + name + ': ' + e.message); return []; }
    const host = u => { try { return new URL(u).origin; } catch (e) { return ''; } };
    const html = String((w && w.html) || '');
    const m = /<pre id="bzres">([\s\S]*?)<\/pre>/.exec(html);
    const seen = (w && w.urls) || [];
    const all = seen.concat(m ? m[1].replace(/&amp;/g, '&').split('\n') : []).filter(Boolean);
    const out = all.filter((u, i, l) => /\.(m3u8|mp4)(\?|#|$)/i.test(u) && !/(preview|thumb|sprite|ad[s_-])/i.test(u) && l.indexOf(u) === i).slice(0, 2).map(u => ({ url: u, type: /\.m3u8/i.test(u) ? 'hls' : 'mp4', origin: host((w && w.url) || src), subs: [] }));
    if (!out.length) { BZ.log('ReAnime ' + name + ' no video seen. requests: ' + (m ? m[1].replace(/&amp;/g, '&').split('\n').filter(x => !/\/res\/immutable\/|\.js(\?|$)|swetrix|cloudflareinsights/i.test(x)).map(x => x.slice(0, 160)).join(' | ').slice(0, 1800) || 'only page scripts (' + m[1].split('\n').length + ' requests)' : 'none listed (html ' + html.length + ' bytes)')); }
    return out;
  };
  const mediaIds = body => {
    const source = unesc(String(body || '')).replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");
    const anilist = source.match(/\/bx(\d+)-/) || source.match(/["']?anilist(?:_id|Id)["']?\s*[:=]\s*["']?(\d+)/i);
    const tmdb = source.match(/["']?(?:themoviedb_id|tmdb(?:_id|Id)?)["']?\s*[:=]\s*["']?(\d+)/i);
    return { anilistId: anilist ? anilist[1] : '', tmdbId: tmdb ? tmdb[1] : '' };
  };
  const json = async r => {
    const body = unesc(String(r.body || '').trim());
    if (!body) { return null; }
    try { return JSON.parse(body); } catch (e) { return null; }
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
    id: 'reanime',
    name: 'ReAnime',
    version: 29,
    base: BASE,

    async api(path, extra) {
      const r = await BZ.get(BASE + path, Object.assign({
        referer: BASE + '/',
        origin: BASE,
        ua: UA
      }, extra || {}));
      if (r.status < 200 || r.status >= 300) {
        throw new Error('ReAnime answered ' + r.status + (r.status === 403 || r.status === 503 || r.status === 429 ? ' (blocked by protection page)' : ''));
      }
      return r;
    },

    titleValue(o) {
      if (!o) { return ''; }
      if (typeof o === 'string') { return o; }
      return o.english || o.user_preferred || o.romaji || o.native || o.en || '';
    },

    posterValue(o) {
      if (!o) { return ''; }
      if (typeof o === 'string') { return abs(o); }
      return abs(o.extra_large || o.extraLarge || o.large || o.medium || o.thumbnail || o.url || '');
    },

    card(o) {
      const slug = o && (o.anime_id || o.slug || o.id);
      if (!slug) { return null; }
      const title = this.titleValue(o.title || o.name || o);
      if (!title) { return null; }
      return {
        id: '/anime/' + String(slug),
        title,
        poster: this.posterValue(o.cover_image || o.coverImage || o.poster || o.image),
        badge: o.format || o.status || o.type || ''
      };
    },

    fromArray(data) {
      let arr = data;
      if (arr && !Array.isArray(arr)) { arr = arr.results || arr.hits || arr.data || arr.anime || arr.items || []; }
      if (!Array.isArray(arr)) { return []; }
      const out = [], seen = {};
      arr.forEach(o => {
        const c = this.card(o);
        if (c && !seen[c.id]) { seen[c.id] = 1; out.push(c); }
      });
      return out;
    },

    cardsFromHtml(body) {
      const doc = BZ.html(body), out = [], seen = {};
      doc.querySelectorAll('a[href*="/anime/"]').forEach(a => {
        const href = a.getAttribute('href') || '';
        const m = href.match(/\/anime\/([^/?#]+)/);
        if (!m) { return; }
        const slug = m[1];
        if (seen[slug]) { return; }
        seen[slug] = 1;
        let title = text(a.querySelector('h2,h3,[class*="title"]')) ||
          text(a.querySelector('img')) ||
          String(a.getAttribute('title') || '').trim();
        const img = a.querySelector('img');
        let poster = '';
        if (img) { poster = abs(img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('src') || ''); }
        if (!title) { title = slug.replace(/[-_]/g, ' '); }
        out.push({ id: '/anime/' + slug, title, poster, badge: '' });
      });
      return out;
    },

    async home(page) {
      const n = Math.max(1, parseInt(page, 10) || 1);
      try {
        const j = await json(await this.api('/api/v1/home?limit=20&page=' + n));
        if (j) {
          const rows = [];
          [['latest_aired', 'Latest Episodes'], ['new_on_site', 'New on Site'], ['trending', 'Trending'], ['upcoming', 'Upcoming']].forEach(section => {
            const items = this.fromArray(j[section[0]]);
            if (items.length) { rows.push({ title: section[1], items, next: async k => this.fromArray((await json(await this.api('/api/v1/home?limit=20&page=' + k)) || {})[section[0]]) }); }
          });
          if (rows.length) { return { rows }; }
        }
      } catch (e) { BZ.log('ReAnime home API: ' + e.message); }

      const r = await this.api('/home');
      const body = unesc(r.body);
      const rows = [];
      [['latest_aired', 'Latest Episodes'], ['new_on_site', 'New on Site'], ['trending', 'Trending'], ['upcoming', 'Upcoming']].forEach(section => {
        const re = new RegExp(`["']?${section[0]}["']?\\s*:\\s*\\[`);
        const match = body.match(re);
        if (!match) { return; }
        const start = body.indexOf('[', match.index);
        let depth = 0, end = -1;
        for (let i = start; i < body.length; i++) {
          if (body[i] === '[') { depth++; }
          if (body[i] === ']') { depth--; if (depth === 0) { end = i + 1; break; } }
        }
        if (end < 0) { return; }
        try {
          const arr = JSON.parse(body.slice(start, end));
          const items = this.fromArray(arr);
          if (items.length) { rows.push({ title: section[1], items }); }
        } catch (e) { /* not JSON */ }
      });
      if (!rows.length) {
        const doc = BZ.html(body);
        const items = this.cardsFromHtml(body);
        if (items.length) { rows.push({ title: 'Latest', items }); }
      }
      return { rows };
    },

    async search(query, page) {
      const p = Math.max(1, parseInt(page, 10) || 1);
      const offset = (p - 1) * 30;
      try {
        const j = await json(await this.api('/api/v1/search?limit=30&offset=' + offset + '&q=' + encodeURIComponent(query)));
        if (j) {
          const items = this.fromArray(j);
          if (items.length) { return items; }
        }
      } catch (e) { BZ.log('ReAnime search API: ' + e.message); }
      const r = await this.api('/search?q=' + encodeURIComponent(query));
      return this.cardsFromHtml(r.body);
    },

    async details(id) {
      const slug = String(id).replace(/^https?:\/\/[^/]+/, '').replace(/^\/anime\//, '').replace(/\/$/, '').split('?')[0];
      const epsRes = await this.api('/api/v1/anime/' + encodeURIComponent(slug) + '/episodes?limit=2000');
      const epsJson = await json(epsRes);
      let epsArray = epsJson;
      if (epsArray && !Array.isArray(epsArray)) { epsArray = epsArray.data || epsArray.episodes || epsArray.results || []; }

      let title = slug.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      let poster = '', description = '', genres = [];
      try {
        const watch = await this.api('/api/v1/watch/' + encodeURIComponent(slug) + '?ep=1&tz=UTC');
        const w = await json(watch);
        if (w) {
          const anime = w.anime || w;
          title = this.titleValue(anime.title || anime) || title;
          poster = this.posterValue(anime.cover_image || anime.coverImage || anime.poster || anime.image);
          description = anime.description || anime.synopsis || '';
          if (Array.isArray(anime.genres)) { genres = anime.genres.map(g => typeof g === 'string' ? g : g.name).filter(Boolean); }
        }
      } catch (e) { BZ.log('ReAnime watch metadata: ' + e.message); }

      if (!Array.isArray(epsArray)) { epsArray = []; }
      const episodes = [], seen = {};
      epsArray.forEach((ep, i) => {
        const number = ep.episode_number ?? ep.number ?? ep.episode;
        if (number === undefined || number === null) { return; }
        const n = String(number);
        if (seen[n]) { return; }
        seen[n] = 1;
        const epPoster = ep.thumbnail ? abs(ep.thumbnail) : poster;
        episodes.push({
          id: '/watch/' + slug + '?ep=' + encodeURIComponent(n),
          number: n,
          title: ep.title || ('Episode ' + n),
          poster: epPoster
        });
      });
      if (!episodes.length) {
        const doc = BZ.html(String((await this.api('/anime/' + slug)).body || ''));
        doc.querySelectorAll('a[href*="/watch/"]').forEach(a => {
          const href = a.getAttribute('href') || '';
          const m = href.match(/[?&]ep=(\d+(?:\.\d+)?)/);
          if (!m || seen[m[1]]) { return; }
          seen[m[1]] = 1;
          episodes.push({ id: '/watch/' + slug + '?ep=' + m[1], number: m[1], title: 'Episode ' + m[1], poster });
        });
      }
      episodes.sort((a, b) => (parseFloat(a.number) || 0) - (parseFloat(b.number) || 0));
      if (!episodes.length) { throw new Error('No episodes found for this ReAnime title.'); }
      return { title, poster, description: String(description).replace(/<[^>]+>/g, '').trim(), genres, episodes };
    },

    /* the same episode asked twice within 3 minutes gets the same list (the links carry one-time tokens, a second run would make duplicates) */
    streams(id) {
      const c = this._sc || (this._sc = {}), e = c[id];
      if (e && Date.now() - e.t < 180000) { return e.p.then(l => l.slice()); }
      const p = this._streams(id); c[id] = { t: Date.now(), p };
      p.catch(() => { if (c[id] && c[id].p === p) { delete c[id]; } });
      return p.then(l => l.slice());
    },

    async _streams(id) {
      const url = String(id).replace(/^https?:\/\/[^/]+/, '');
      const slug = url.match(/\/watch\/([^/?#]+)/) ? url.match(/\/watch\/([^/?#]+)/)[1] : '';
      const ep = (url.match(/[?&]ep=(\d+(?:\.\d)?)/) || [])[1] || '1';
      if (!slug) { throw new Error('Invalid ReAnime episode id.'); }
      this._pg = 0; this._sn = 0;

      let anilistId = '', tmdbId = '';
      try {
        const watch = await this.api('/api/v1/watch/' + encodeURIComponent(slug) + '?ep=' + ep + '&tz=UTC');
        const ids = mediaIds(watch.body);
        anilistId = ids.anilistId;
        tmdbId = ids.tmdbId;
        if (!anilistId) {
          const j = await json(watch);
          anilistId = String((j && (j.anilist_id || j.anilistId || (j.anime && (j.anime.anilist_id || j.anime.anilistId)))) || '');
        }
      } catch (e) { BZ.log('ReAnime watch API: ' + e.message); }

      if (!anilistId || !tmdbId) {
        try {
          const page = await this.api(url);
          const ids = mediaIds(page.body);
          anilistId = anilistId || ids.anilistId;
          tmdbId = tmdbId || ids.tmdbId;
        } catch (e) { BZ.log('ReAnime episode page metadata: ' + e.message); }
      }

      const flixPath = anilistId
        ? '/api/flix/' + encodeURIComponent(anilistId) + '/' + encodeURIComponent(ep)
        : '/api/flix/0/' + encodeURIComponent(ep) + (tmdbId ? '?tmdb=' + encodeURIComponent(tmdbId) + '&season=1' : '');
      let servers = [];
      let serverError = '';
      try {
        const r = await this.api(flixPath);
        const j = await json(r);
        const payload = j && (j.data || j.results || j);
        if (Array.isArray(payload)) { servers = payload; }
        else if (payload && Array.isArray(payload.servers)) { servers = payload.servers; }
        else if (payload && Array.isArray(payload.sub)) { servers = payload.sub.concat(Array.isArray(payload.dub) ? payload.dub : []); }
        BZ.log('ReAnime server API: ' + servers.length + ' server entries, AniList ' + (anilistId || 'none') + ', TMDB ' + (tmdbId || 'none'));
      } catch (e) {
        serverError = e.message;
        BZ.log('ReAnime server API: ' + serverError);
      }

      const out = [], seen = {};
      /* FlixCloud download files: the embed id gives a data page that holds a file id and a token */
      const FLIX = 'https://flixcloud.cc', FUA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
      const fhead = { referer: FLIX + '/', ua: FUA };
      const slot = (data, slots, key) => { const i = slots && slots[key]; return typeof i === 'number' ? data[i] : undefined; };
      const flixFile = async (embedId, variant) => {
        const r = await Promise.race([BZ.get(FLIX + '/d/' + embedId + '/__data.json?v=' + variant, fhead), new Promise(res => setTimeout(() => res({ status: 0, body: '' }), 15000))]);
        if (r.status < 200 || r.status >= 300) { throw new Error('data page ' + r.status); }
        const root = JSON.parse(r.body), data = (root.nodes && root.nodes[1] && root.nodes[1].data) || null;
        if (!data) { throw new Error('data page has no data'); }
        const slots = data[0], video = slot(data, slots, 'video'), dl = slot(data, slots, 'download');
        const fileId = slot(data, video, 'fileId'), token = slot(data, dl, 'token');
        if (!fileId || !token) { throw new Error('no file id or token'); }
        if (slot(data, dl, 'disabled') === true) { throw new Error('download switched off'); }
        let base = slot(data, dl, 'base'); if (!(typeof base === 'string' && base.indexOf('https://') === 0)) { base = FLIX; }
        const res = String(slot(data, video, 'resolution') || ''), size = String(slot(data, video, 'sizeHuman') || '');
        /* asking for progress also starts the build on their side */
        BZ.get(base + '/download/' + fileId + '/progress?token=' + token, fhead).catch(() => {});
        return { prog: base + '/download/' + fileId + '/progress?token=' + token, fileId, size, quality: (res.match(/(\d{3,4})p/) || [])[1] || '', url: base + '/download/' + fileId + '?token=' + token };
      };
      /* is the built file there yet? (a 2-byte range request) */
      const isReady = async url => {
        try { const rr = await Promise.race([BZ.nat(url, { method: 'GET', headers: { range: 'bytes=0-1', referer: FLIX + '/' }, ua: FUA }), new Promise(res => setTimeout(() => res({ status: 0 }), 4000))]); return rr.status === 200 || rr.status === 206; } catch (e) { return false; }
      };
      const embeds = [];
      servers.forEach(server => {
        const link = unesc(server.dataLink || server.url || server.link || '');
        if (!link || seen[link]) { return; }
        seen[link] = 1;
        let eid = '', vv = 0; try { const u = new URL(link); eid = u.pathname.split('/').filter(Boolean).pop() || ''; vv = Number(u.searchParams.get('v')) || 0; } catch (e) { }
        embeds.push({ name: server.serverName || server.name || 'Server', link, eid, vv });
      });
      try { servers.forEach((sv, i) => BZ.log('ReAnime entry ' + (i + 1) + ': ' + JSON.stringify(sv).slice(0, 300))); } catch (e) { }
      BZ.log('ReAnime embeds: ' + embeds.map(e => e.name + ' ' + e.link.replace(/^https?:\/\//, '').slice(0, 60)).join(' | '));
      /* the lowest non-hardsub version is "Sub and Dub", version 3 is "Hardsub" */
      const soft = embeds.filter(e => e.eid && e.vv !== 3).sort((x, y) => x.vv - y.vv)[0], hard = embeds.filter(e => e.eid && e.vv === 3)[0];
      const wanted = [soft && { em: soft, label: 'Sub and Dub' }, hard && { em: hard, label: 'Hardsub' }].filter(Boolean);
      const files = [];
      await Promise.all(wanted.map(async w => {
        try { const f = await flixFile(w.em.eid, w.em.vv); f.label = w.label; files.push(f); BZ.log('ReAnime ' + w.label + ' (' + w.em.name + ' v' + w.em.vv + '): file ' + f.fileId + ' ' + f.size + ' ' + f.quality + 'p'); }
        catch (e) { BZ.log('ReAnime ' + w.label + ': ' + e.message); }
      }));
      /* one file may be listed twice (same file id): keep the first */
      const uniq = files.filter((f, i) => files.findIndex(g => g.url === f.url) === i).sort((x, y) => (x.label === 'Hardsub') - (y.label === 'Hardsub'));
      const srcOf = f => ({ name: f.label + (f.size ? ' ' + f.size : ''), url: f.url, type: 'mp4', quality: f.quality ? f.quality + 'p' : 'Auto', headers: fhead });
      const isOk = {};
      /* the list: finished files first, files still being built last and marked, so the menu never loses an entry */
      const mk = () => uniq.slice().sort((x, y) => (!isOk[x.url] - !isOk[y.url]) || (isOk[x.url] ? ((x.label === 'Hardsub') - (y.label === 'Hardsub')) : ((y.label === 'Hardsub') - (x.label === 'Hardsub')))).map(f => { const o = srcOf(f); if (!isOk[f.url]) { o.name += ' preparing'; } return o; });
      await Promise.all(uniq.map(async f => { if (await isReady(f.url)) { isOk[f.url] = 1; } }));
      if (!uniq.some(f => isOk[f.url]) && uniq.length) {
        for (let t = 0; t < 7 && !uniq.some(f => isOk[f.url]); t++) {
          await new Promise(res => setTimeout(res, 2500));
          for (const f of uniq) { if (!isOk[f.url] && await isReady(f.url)) { isOk[f.url] = 1; } }
        }
      }
      BZ.log('ReAnime ready now: ' + uniq.filter(f => isOk[f.url]).length + ', still building: ' + uniq.filter(f => !isOk[f.url]).length);
      out.push.apply(out, mk());
      if (uniq.some(f => !isOk[f.url])) {
        (async () => {
          for (let t = 0; t < 60 && uniq.some(f => !isOk[f.url]); t++) {
            await new Promise(res => setTimeout(res, 3000));
            for (const f of uniq) {
              if (!isOk[f.url]) {
                /* keep asking for progress: it keeps the build going and tells how far it is */
                try {
                  const pr = await Promise.race([BZ.get(f.prog, fhead), new Promise(res => setTimeout(() => res({ status: 0, body: '' }), 4000))]);
                  const txt = String(pr.body || '').replace(/\s+/g, ' ').slice(0, 160);
                  if (txt !== f.lastTxt) { f.lastTxt = txt; BZ.log('ReAnime ' + f.label + ' build: ' + pr.status + ' ' + txt); }
                } catch (e) { }
              }
              if (!isOk[f.url] && await isReady(f.url)) {
                isOk[f.url] = 1; BZ.log('ReAnime ' + f.label + ' is ready now');
                try { BZ.part && BZ.part(id, mk()); } catch (e) { }
              }
            }
          }
        })();
      }
      /* anything that gave no file stays as a web page */
      if (!out.length) { embeds.forEach(em => out.push({ name: em.name + ' (web)', url: em.link, type: 'embed', quality: 'Auto' })); }
      if (!out.length) {
        throw new Error(serverError
          ? 'Could not load ReAnime servers for episode ' + ep + ': ' + serverError
          : 'No ReAnime servers returned for episode ' + ep + (anilistId || tmdbId ? '.' : ' (AniList/TMDB IDs were not found on the watch page).'));
      }
      return out;
    }
  }, { id: 'reanime', key: 'reanime', domains: ['https://reanime.to'], valid: null, get: () => BASE, set: u => { BASE = u; } }));
})();
