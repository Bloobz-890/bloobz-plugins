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
      const r = await wait(BZ.get(FIREBASE, { ua: UA }), 6000, { body: '' });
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

  BZ.register({
    id: 'hicine',
    name: 'HiCine',
    version: 3,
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
  });
})();
