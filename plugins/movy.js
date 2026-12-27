/* Movy plugin for BlooBZ (movies and TV shows in many audio languages).
   BlooBZ.
   Not tested against the live site yet: the test log shows every step, send it back if something fails. */
(() => {
  const FIREBASE = ['https://cloud', 'streampluginhelper-default-rtdb.firebaseio.com/.json'].join('');
  const TMDB = 'https://db.wecollege.net/3';
  const STREAM = 'https://api.wecollege.net';
  const IMG = 'https://image.tmdb.org/t/p';
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36';
  const CITIES = [['miami', 'Miami'], ['boise', 'Boise'], ['nashville', 'Nashville'], ['chicago', 'Chicago'], ['vegas', 'Vegas'], ['reno', 'Reno'], ['oakland', 'Oakland'], ['seattle', 'Seattle'], ['phoenix', 'Phoenix'], ['atlanta', 'Atlanta'], ['portland', 'Portland'], ['austin', 'Austin'], ['dallas', 'Dallas'], ['munich', 'Munich', 'German'], ['berlin', 'Berlin', 'German'], ['paris', 'Paris', 'French'], ['delhi', 'Delhi'], ['cancun', 'Cancun', 'Spanish']];
  const ROWS = [
    ['Trending Movies', 'trending/movie/week', 'movie'], ['Trending TV Shows', 'trending/tv/week', 'tv'], ['Popular Movies', 'movie/popular', 'movie'],
    ['Popular TV Shows', 'tv/popular', 'tv'], ['Top Rated Movies', 'movie/top_rated', 'movie'], ['Top Rated TV Shows', 'tv/top_rated', 'tv'],
    ['In Theaters', 'movie/now_playing', 'movie'], ['Anime Series', 'discover/tv?with_genres=16&sort_by=popularity.desc', 'tv'],
    ['Anime Movies', 'discover/movie?with_genres=16&sort_by=popularity.desc', 'movie'],
    ['Action Movies', 'discover/movie?with_genres=28&sort_by=popularity.desc&vote_count.gte=300', 'movie'],
    ['Comedy Movies', 'discover/movie?with_genres=35&sort_by=popularity.desc&vote_count.gte=300', 'movie'],
    ['Horror Movies', 'discover/movie?with_genres=27&sort_by=popularity.desc&vote_count.gte=300', 'movie'],
    ['Sci-Fi Movies', 'discover/movie?with_genres=878&sort_by=popularity.desc&vote_count.gte=300', 'movie']
  ];
  const log = m => { try { BZ.log(String(m)); } catch (e) { /* ignore */ } };
  const wait = (p, ms, d) => Promise.race([p, new Promise(res => setTimeout(() => res(d), ms))]);
  const sleep = ms => new Promise(res => setTimeout(res, ms));
  const clean = s => String(s || '').replace(/[|~,^]/g, ' ').replace(/\s+/g, ' ').trim();
  const pic = (p, w) => p ? IMG + '/' + (w || 'w500') + p : '';

  let MAIN = 'https://www.racz.to', mainAt = 0;
  const refreshMain = async () => {
    if (1) { return; }
    if (Date.now() - mainAt < 600000) { return; }
    mainAt = Date.now();
    try {
      const r = await wait((typeof BZ.nat === 'function' ? BZ.nat(FIREBASE, { method: 'GET', headers: {}, ua: UA }) : BZ.get(FIREBASE, { ua: UA })), 6000, { body: '' });
      const v = JSON.parse(String(r.body || '{}')).movy;
      if (v && /^https:\/\//.test(v)) { MAIN = String(v).replace(/\/+$/, ''); }
    } catch (e) { /* keep the default */ }
  };
  const HD = () => ({ 'Accept': '*/*', 'Accept-Language': 'en-US,en;q=0.8', 'Origin': MAIN });
  /* the answers are fetched from the phone first, then through the BlooBZ server */
  const fetchText = async (url, timeout) => {
    if (typeof BZ.nat === 'function') {
      try {
        const r = await wait(BZ.nat(url, { method: 'GET', headers: Object.assign({ referer: MAIN + '/' }, HD()), ua: UA }), timeout || 20000, null);
        if (r && r.status) { return { status: r.status, body: String(r.body || '') }; }
      } catch (e) { /* fall back */ }
    }
    const r = await wait(BZ.get(url, { referer: MAIN + '/', ua: UA, headers: HD() }), timeout || 20000, { status: 0, body: '' });
    return { status: r.status, body: String(r.body || '') };
  };
  const tmdb = async path => {
    await refreshMain();
    const r = await fetchText(TMDB + '/' + path);
    if (r.status !== 200 || !r.body) { throw new Error('Movy data service answered ' + r.status); }
    return JSON.parse(r.body);
  };
  const tmdbPage = (path, page) => tmdb(path + (path.indexOf('?') >= 0 ? '&' : '?') + 'page=' + page + '&language=en&include_adult=false');

  const card = (it, fb) => {
    const id = it && it.id; const title = it && (it.title || it.name); if (!id || !title) { return null; }
    const kind = it.media_type || fb;
    if (kind !== 'tv' && kind !== 'movie') { return null; }
    const y = String(it.release_date || it.first_air_date || '').slice(0, 4);
    return { id: kind + '/' + id, title: String(title), poster: pic(it.poster_path, 'w342'), badge: y };
  };

  /* ---- decryption of the sources answer (port of MovyCrypto) ---- */
  const GOLDEN = -1640531527;
  const fmix = v => { v ^= v >>> 16; v = Math.imul(v, 0x85ebca6b | 0); v ^= v >>> 13; v = Math.imul(v, 0xc2b2ae35 | 0); v ^= v >>> 16; return v | 0; };
  const rotl = (v, s) => { s &= 31; if (!s) { return v | 0; } return ((v << s) | (v >>> (32 - s))) | 0; };
  const mod61 = v => (v >>> 0) % 61;
  const fnv = text => { let h = -2128831035; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x1000193); } return fmix(h); };
  const toU32 = t => { const n = parseFloat(String(t).trim()); if (!isFinite(n)) { return 0; } try { return Number(BigInt.asIntN(32, BigInt(Math.trunc(n)))); } catch (e) { return Math.trunc(n) | 0; } };
  const keystream = (seed, mediaId, len) => {
    const slots = new Array(61).fill(0), filled = new Array(61).fill(false);
    let n = fmix(fnv(seed) ^ fmix(toU32(mediaId) ^ GOLDEN));
    for (let round = 0; round < 8; round++) {
      const slot = mod61(n);
      n = rotl((n + GOLDEN) | 0, 7 + (7 & round));
      slots[slot] = (n ^ fmix(n)) | 0; filled[slot] = true;
      n = fmix((n + slot) | 0);
    }
    let acc = fmix((0xa5a5a5a5 | 0) ^ n);
    const out = new Uint8Array(len); let idx = 0, counter = 0;
    while (idx < len) {
      const slot = mod61(acc), known = filled[slot], picked = known ? slots[slot] : 0;
      const salt = picked ^ Math.imul(GOLDEN, counter + 1); counter++;
      const blended = known ? (acc | salt) : (acc ^ salt);
      const rotated = rotl((blended + acc) | 0, slot & 31) ^ rotl(acc, 31 & (slot * 7));
      const word = fmix((rotated + GOLDEN) | 0);
      slots[slot] = word; filled[slot] = true; acc = word;
      out[idx++] = word & 255; if (idx < len) { out[idx++] = (word >>> 8) & 255; } if (idx < len) { out[idx++] = (word >>> 16) & 255; } if (idx < len) { out[idx++] = (word >>> 24) & 255; }
    }
    return out;
  };
  const decrypt = (payload, seed, mediaId) => {
    try {
      let t = String(payload).trim().replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, ''); while (t.length % 4) { t += '='; }
      const bin = atob(t); if (bin.length <= 4) { return null; }
      const mask = keystream(seed, mediaId, bin.length), plain = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) { plain[i] = (bin.charCodeAt(i) ^ mask[i]) & 255; }
      if (plain[0] !== 109 || plain[1] !== 118 || plain[2] !== 109 || plain[3] !== 49) { return null; }
      const body = plain.subarray(4);
      return typeof TextDecoder === 'function' ? new TextDecoder('utf-8').decode(body) : decodeURIComponent(escape(String.fromCharCode.apply(null, body)));
    } catch (e) { return null; }
  };

  /* ---- seeds: they live about 30 seconds, one request a second ---- */
  const makePool = mediaId => {
    let seed = '', expires = 0, last = 0, chain = Promise.resolve();
    const fetchSeed = async () => {
      for (let tries = 0; tries < 2; tries++) {
        const w = last + 1000 - Date.now(); if (w > 0) { await sleep(w); }
        const r = await fetchText(STREAM + '/seed?mediaId=' + mediaId, 15000);
        last = Date.now();
        if (r.status === 200) {
          try { const j = JSON.parse(r.body); if (j.seed) { seed = String(j.seed); expires = last - 5000 + (Number(j.ttlMs) || 30000); return seed; } } catch (e) { /* bad answer */ }
          return '';
        }
        if (r.status === 429 && tries < 1) { await sleep(2500); continue; }
        log('seed answered ' + r.status);
        return '';
      }
      return '';
    };
    return {
      drop() { seed = ''; },
      current() { const p = chain.then(async () => (seed && Date.now() < expires) ? seed : fetchSeed()); chain = p.catch(() => ''); return p; }
    };
  };
  const wire = t => encodeURIComponent(t).replace(/[!'()~]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()).replace(/%/g, '%25');
  const buildUrl = (city, rq, seed) => {
    let u = 'title=' + wire(rq.title) + '&mediaType=' + rq.mediaType + '&year=' + rq.year + '&episodeId=' + rq.episode + '&seasonId=' + rq.season + '&tmdbId=' + rq.tmdbId;
    if (rq.imdbId) { u += '&imdbId=' + rq.imdbId; }
    if (city[0] === 'munich') { u += '&language=german'; }
    if (city[0] === 'berlin' && rq.german) { u += '&altTitle=' + wire(rq.german); }
    if ((city[0] === 'nashville' || city[0] === 'chicago') && rq.original && rq.original !== rq.title) { u += '&altTitle=' + wire(rq.original); }
    return STREAM + '/' + city[0] + '/sources?' + u + '&seed=' + encodeURIComponent(seed);
  };
  const citySources = async (city, rq, pool) => {
    let stale = 0, cool = 0, srv = 0, transport = 1;
    for (let attempt = 0; attempt < 6; attempt++) {
      const seed = await pool.current(); if (!seed) { return null; }
      let r;
      try { r = await fetchText(buildUrl(city, rq, seed), 30000); } catch (e) { r = { status: 0, body: '' }; }
      if (r.status === 200 && r.body) {
        const plain = decrypt(r.body, seed, rq.tmdbId);
        if (plain == null) { stale++; if (stale >= 2) { pool.drop(); stale = 0; } await sleep(250); continue; }
        try { return JSON.parse(plain); } catch (e) { return null; }
      }
      if (r.status === 0) { if (transport > 0) { transport--; await sleep(500); continue; } return null; }
      if (r.status === 401) { stale++; if (stale >= 3) { pool.drop(); stale = 0; } await sleep(250); continue; }
      if (r.status === 429) { if (cool >= 1) { return null; } cool++; await sleep(2500); pool.drop(); continue; }
      if (r.status === 500) { if (srv >= 1) { return null; } srv++; await sleep(700); continue; }
      return null;
    }
    return null;
  };

  const german = (tr, fb) => {
    const l = tr && tr.translations; if (!l) { return ''; }
    const de = l.find(x => x.iso_639_1 === 'de'); const d = de && de.data; if (!d) { return ''; }
    const t = d.title || d.name; return t && t !== fb ? t : '';
  };
  const packId = o => 'J' + encodeURIComponent(JSON.stringify(o));
  const heads = () => ({ referer: MAIN + '/', origin: MAIN, ua: UA });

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
    id: 'movy',
    name: 'Movy',
    version: 11,
    base: 'https://www.racz.to',
    test: 'avengers',

    async home() {
      const got = await Promise.all(ROWS.map(async r => {
        try { const d = await tmdbPage(r[1], 1); return { title: r[0], items: (d.results || []).map(x => card(x, r[2])).filter(Boolean), next: async n => ((await tmdbPage(r[1], n)).results || []).map(x => card(x, r[2])).filter(Boolean) }; } catch (e) { log(r[0] + ': ' + e.message); return { title: r[0], items: [] }; }
      }));
      const rows = got.filter(r => r.items.length);
      log('home rows: ' + rows.map(r => r.title + ' (' + r.items.length + ')').join(', '));
      if (!rows.length) { throw new Error('Movy returned no rows.'); }
      return { rows };
    },

    async search(qy, pg) {
      const d = await tmdb('search/multi?query=' + encodeURIComponent(qy) + '&page=' + (Number(pg) || 1) + '&language=en&include_adult=false');
      const list = (d.results || []).filter(x => x.media_type === 'movie' || x.media_type === 'tv').map(x => card(x, 'movie')).filter(Boolean);
      log('search "' + qy + '": ' + list.length + ' results');
      return list;
    },

    async details(id) {
      const kind = String(id).indexOf('tv/') === 0 ? 'tv' : 'movie', n = Number(String(id).split('/').pop());
      if (kind === 'movie') {
        const d = await tmdb('movie/' + n + '?language=en&append_to_response=external_ids,translations');
        const imdb = d.imdb_id || (d.external_ids && d.external_ids.imdb_id) || '';
        const data = { k: 'movie', i: n, t: d.title, y: Number(String(d.release_date || '').slice(0, 4)) || 0, m: imdb, g: german(d.translations, d.title), o: d.original_title || '' };
        return { title: d.title, poster: pic(d.poster_path), description: d.overview || '', genres: (d.genres || []).map(g => g.name),
          episodes: [{ id: packId(data), number: '1', title: d.title, duration: d.runtime ? d.runtime + ' min' : '' }] };
      }
      const d = await tmdb('tv/' + n + '?language=en&append_to_response=external_ids,translations');
      const seasons = (d.seasons || []).filter(s => (s.season_number || 0) >= 1 && (s.episode_count || 0) > 0);
      const sd = await Promise.all(seasons.map(s => tmdb('tv/' + n + '/season/' + s.season_number + '?language=en').catch(() => null)));
      const multi = seasons.length > 1, eps = [];
      const y = Number(String(d.first_air_date || '').slice(0, 4)) || 0, imdb = (d.external_ids && d.external_ids.imdb_id) || '', de = german(d.translations, d.name);
      seasons.forEach((s, i) => {
        ((sd[i] && sd[i].episodes) || []).forEach(e => {
          if (e.episode_number == null) { return; }
          const data = { k: 'tv', i: n, t: d.name, y, m: imdb, g: de, o: d.original_name || '', s: s.season_number, e: e.episode_number };
          eps.push({ id: packId(data), number: multi ? 'S' + s.season_number + 'E' + e.episode_number : String(e.episode_number), title: e.name || '', overview: e.overview || '', thumb: pic(e.still_path, 'w300'), rating: e.vote_average || '', date: e.air_date || '', duration: e.runtime ? e.runtime + ' min' : '' });
        });
      });
      log('details: ' + d.name + ', ' + seasons.length + ' seasons, ' + eps.length + ' episodes');
      if (!eps.length) { throw new Error('No episodes were found for this show.'); }
      return { title: d.name, poster: pic(d.poster_path), description: d.overview || '', genres: (d.genres || []).map(g => g.name), episodes: eps };
    },

    async streams(epId) {
      await refreshMain();
      let o; try { o = JSON.parse(decodeURIComponent(String(epId).slice(1))); } catch (e) { throw new Error('This episode link is not readable.'); }
      const rq = { mediaType: o.k === 'tv' ? 'tv' : 'movie', tmdbId: String(o.i), imdbId: o.m || '', title: o.t || '', year: String(o.y || 0), season: o.s || 1, episode: o.e || 1, german: o.g || '', original: o.o || '' };
      const pool = makePool(rq.tmdbId);
      const out = [], seenUrl = {}, subs = [], seenSub = {}, seenLbl = {};
      const publish = () => { try { if (BZ.part) { BZ.part(epId, out.slice()); } } catch (e) { /* ignore */ } };
      const addSubs = (city, reply) => {
        (reply.subtitles || []).forEach(s => {
          const u = s && s.url; if (!u || !/^https?:/.test(u) || seenSub[u]) { return; }
          const path = u.split('?')[0].toLowerCase(), fmt = (s.type || '').toLowerCase() || (/\.(vtt|srt)$/.test(path) ? path.split('.').pop() : '');
          if (fmt !== 'vtt' && fmt !== 'srt') { return; }
          let label = s.language || s.lang; if (!label) { return; }
          const cut = label.indexOf(' - ['); if (cut > 0) { label = label.slice(0, cut).trim(); }
          seenSub[u] = 1;
          if (seenLbl[label.toLowerCase()]) { label += ' (' + city[1] + ')'; }
          seenLbl[label.toLowerCase()] = 1;
          subs.push({ lang: label, url: u });
        });
      };
      const addLinks = (city, reply) => {
        (reply.sources || []).forEach(s => {
          const url = s && s.url; const ql = String((s && s.quality) || '').trim();
          if (!url || !/^https?:/.test(url) || !ql) { return; }
          if (city[0] === 'austin' && ql !== 'English') { return; }
          if (seenUrl[url]) { return; } seenUrl[url] = 1;
          const isQ = /^(\d{3,4}p|4k|sd)$/i.test(ql);
          const low = url.split('?')[0].toLowerCase();
          const type = /\.mpd$/.test(low) ? 'dash' : (/\/mp4\//.test(url) || /\.mp4$/.test(low) ? 'mp4' : 'hls');
          out.push({ name: clean(city[1] + (city[2] ? ' ' + city[2] : '') + (isQ ? '' : ' ' + ql)), url, type, quality: isQ ? (/^sd$/i.test(ql) ? '360p' : ql.toLowerCase()) : 'Auto', headers: heads(), subs });
        });
      };
      let finished = false;
      const all = Promise.all(CITIES.map(async city => {
        try {
          const reply = await citySources(city, rq, pool);
          if (reply) { addSubs(city, reply); addLinks(city, reply); log(city[1] + ': ' + (reply.sources || []).length + ' sources, ' + (reply.subtitles || []).length + ' subtitles'); if (finished) { publish(); } }
          else { log(city[1] + ': no answer'); }
        } catch (e) { log(city[1] + ': ' + e.message); }
      }));
      /* the first answers go to the player at once, the slower cities join the menu while it plays */
      const t0 = Date.now();
      await Promise.race([all, sleep(22000)]);
      while (!out.length && Date.now() - t0 < 60000 && !(await Promise.race([all.then(() => true), sleep(500).then(() => false)]))) { /* wait for the first link */ }
      finished = true;
      log('streams ready: ' + out.length + ', subtitles: ' + subs.length);
      if (!out.length) { throw new Error('No source answered. The site may be busy, try again in a minute.'); }
      return out.slice();
    }
  }, { id: 'movy', key: 'movy', domains: ['https://www.racz.to'], valid: null, get: () => MAIN, set: u => { MAIN = u; } }));
})();
