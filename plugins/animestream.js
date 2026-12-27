/* AnimeStream plugin for BlooBZ (anime in many languages: Sub, Dub and Hardsub, with subtitle files).
   BlooBZ (GPL-3.0).
   Not tested against the live site yet: the test log shows every step, send it back if something fails. */
(() => {
  const DEF = 'https://anime.uniquestream.net';
  const FIREBASE = ['https://cloud', 'streampluginhelper-default-rtdb.firebaseio.com/.json'].join('');
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const log = m => { try { BZ.log(String(m)); } catch (e) { /* ignore */ } };
  const wait = (p, ms, d) => Promise.race([p, new Promise(res => setTimeout(() => res(d), ms))]);
  const enc = encodeURIComponent;
  const clean = s => String(s || '').replace(/[|~,^]/g, ' ').replace(/\s+/g, ' ').trim();
  let BASE = DEF, baseAt = 0;

  const refreshBase = async () => {
    if (Date.now() - baseAt < 600000) { return; } baseAt = Date.now();
    try {
      const r = await wait((typeof BZ.nat === 'function' ? BZ.nat(FIREBASE, { method: 'GET', headers: {}, ua: UA }) : BZ.get(FIREBASE, { ua: UA })), 6000, { body: '' });
      const v = JSON.parse(String(r.body || '{}')).animestream;
      if (v && /^https?:/.test(v) && v.indexOf('uniquestream') >= 0) { BASE = String(v).replace(/\/+$/, ''); }
    } catch (e) { /* keep the default */ }
  };
  const apiHdr = () => ({ referer: BASE + '/', origin: BASE, accept: 'application/json, text/plain, */*' });
  /* the phone asks first, then the BlooBZ server */
  let diag = 0;
  const jget = async path => {
    await refreshBase();
    const url = BASE + path;
    const note = m => { if (diag < 14) { diag++; log('api ' + path.split('?')[0].slice(0, 30) + ': ' + m); } };
    const snip = b => String(b || '').slice(0, 80).replace(/\s+/g, ' ');
    const phone = async () => {
      const r = await wait(BZ.nat(url, { method: 'GET', headers: apiHdr(), ua: UA }), 8000, null);
      if (!r) { note('phone no answer 8 s'); return null; }
      try { return JSON.parse(String(r.body || '')); } catch (e) { note('phone status ' + r.status + ' ' + snip(r.body)); return null; }
    };
    const server = async () => {
      const r = await wait(BZ.get(url, { referer: BASE + '/', ua: UA, headers: { origin: BASE, accept: 'application/json, text/plain, */*' } }), 8000, null);
      if (!r) { note('server no answer 8 s'); return null; }
      try { return JSON.parse(String(r.body || '')); } catch (e) { note('server status ' + r.status + ' ' + snip(r.body)); return null; }
    };
    const safe = f => f().catch(e => { note('error ' + (e && e.message)); return null; });
    const both = await Promise.all([safe(phone), safe(server)]);
    const got = both[0] || both[1]; if (got) { return got; }
    if (typeof BZ.browse === 'function' && !jget.nb) {
      try {
        const b = await wait(BZ.browse(url, { until: 'load', timeout: 12000, ua: UA }), 14000, null);
        const txt = b && b.html ? String(b.html).replace(/<[^>]+>/g, '') : '';
        try { const j = JSON.parse(txt.trim()); if (j) { return j; } } catch (e) { note('browser got: ' + snip(txt)); jget.nb = 1; }
        if (!b) { note('browser no answer'); jget.nb = 1; }
      } catch (e) { note('browser error ' + (e && e.message)); jget.nb = 1; }
    }
    throw new Error('AnimeStream did not answer (' + path.split('?')[0].slice(0, 40) + ')');
  };
  const S = (o, k) => { const v = o && o[k]; return (v == null || typeof v === 'object') ? '' : String(v).trim(); };
  const lang = tag => {
    try { const n = new Intl.DisplayNames(['en'], { type: 'language' }).of(String(tag).replace('_', '-')); if (n) { return clean(n); } } catch (e) { /* plain tag */ }
    return clean(tag);
  };

  const card = (it, fb) => {
    if (!it || typeof it !== 'object') { return null; }
    const id = S(it, 'content_id') || S(it, 'id'), title = S(it, 'title'); if (!id || !title) { return null; }
    const kind = it.type ? (it.type === 'movie' ? 'movie' : 'series') : (fb || 'series');
    const y = S(it, 'year').slice(0, 4);
    return { id: kind + '|' + id, title, poster: S(it, 'image'), badge: kind === 'movie' ? 'Movie' : (y || '') };
  };
  const list = j => (Array.isArray(j) ? j : (j && Array.isArray(j.data) ? j.data : []));
  const poster = o => {
    const im = (o && o.images) || [];
    const t = im.find(x => x && x.type === 'poster_tall' && x.url) || im.find(x => x && x.url);
    return t ? String(t.url) : '';
  };

  /* ---- playing: the site's key address does not give the real key. The real key is the 32 character asset id in the playlist path, hex decoded.
     The app's local helper hands the player a playlist with that key written into it. Video pieces come straight from the cdn. ---- */
  const hex2b64 = h => BZ.crypto.b64e(h.match(/../g).map(x => parseInt(x, 16)));
  const makeEntry = (playlistUrl, mediaId, hdr) => {
    const pxs = {}; let routed;
    const proxyFor = origin => pxs[origin] || (pxs[origin] = BZ.proxy.create({ base: origin + '/', headers: hdr, cookie: hdr.cookie || '', playlist: (path, b64) => {
      let text = ''; try { text = BZ.crypto.str(BZ.crypto.b64d(b64)); } catch (e) { return null; }
      if (!/^\s*#EXTM3U/.test(text.replace(/^\uFEFF/, ''))) { return null; }
      const from = origin + '/' + path;
      const assetId = (/[0-9a-f]{32}/.exec(path) || [])[0] || mediaId;
      const keyUri = 'data:application/octet-stream;base64,' + hex2b64(assetId);
      const out = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
        if (/^#EXT-X-KEY/.test(l) && /URI="/.test(l)) { return l.replace(/URI="[^"]+"/, 'URI="' + keyUri + '"'); }
        if (l.charAt(0) === '#') { return l.replace(/URI="([^"]+)"/, (x, u) => { const a = new URL(u, from).href; return 'URI="' + (/\.m3u8/.test(a) ? routed(a, true) : a) + '"'; }); }
        const a = new URL(l, from).href; return /\.m3u8/.test(a) ? routed(a, true) : a;
      }).join('\n');
      return { bodyB64: BZ.crypto.b64e(BZ.crypto.utf8(out)), contentType: 'application/vnd.apple.mpegurl' };
    } }));
    routed = (abs, isList) => { const u = new URL(abs), px = proxyFor(u.origin); if (!px || !px.url) { return abs; } return px.url + (u.pathname + u.search).replace(/^\//, '') + (isList ? (u.search ? '&' : '?') + 'bzl=1' : ''); };
    return routed(playlistUrl, true);
  };

  BZ.register({
    id: 'animestream',
    name: 'AnimeStream',
    version: 7,
    base: DEF,
    test: 'naruto',

    async home() {
      const defs = [['New Releases', '/api/v1/videos/new?limit=20'], ['Popular', '/api/v1/videos/popular?limit=20'], ['Trending', '/api/v1/videos/trending?days=7&limit=20'], ['Highest Rated', '/api/v1/videos/highest-rated?limit=20'], ['Movies', '/api/v1/videos/movies?limit=20&sort=popular'], ['Hidden Gems', '/api/v1/videos/hidden-gems?limit=20'], ['Upcoming', '/api/v1/videos/upcoming?days_ahead=7&limit=20']];
      const res = await Promise.all(defs.map(async d => { try { const items = list(await jget(d[1] + '&page=1')).map(x => card(x)).filter(Boolean); return items.length ? { title: d[0], items } : null; } catch (e) { log(d[0] + ': ' + e.message); return null; } }));
      const rows = res.filter(Boolean);
      log('home rows: ' + rows.map(r => r.title + ' (' + r.items.length + ')').join(', '));
      if (!rows.length) { throw new Error('AnimeStream returned no rows.'); }
      return { rows };
    },

    async search(qy) {
      const j = await jget('/api/v1/search?query=' + enc(qy));
      const out = [], seen = {};
      [].concat((j.series || []).map(x => card(x, 'series')), (j.movies || []).map(x => card(x, 'movie'))).forEach(c => { if (c && !seen[c.id]) { seen[c.id] = 1; out.push(c); } });
      log('search "' + qy + '": ' + out.length + ' results');
      return out;
    },

    async details(id) {
      const kind = String(id).split('|')[0], cid = String(id).split('|')[1];
      if (kind === 'movie') {
        const m = await jget('/api/v1/movie/' + enc(cid)); const title = S(m, 'title'); if (!title) { throw new Error('This title has no data.'); }
        return { title, poster: poster(m), description: S(m, 'description'), genres: (m.genre || []).filter(x => typeof x === 'string'), episodes: [{ id: 'movie|' + cid, number: '1', title }] };
      }
      const s = await jget('/api/v1/series/' + enc(cid)); const title = S(s, 'title'); if (!title) { throw new Error('This title has no data.'); }
      const seasons = (s.seasons || []).filter(x => x && x.content_id);
      const multi = seasons.length > 1, eps = [];
      /* episodes come 20 at a time: each season is read in parallel, a few pages at once */
      const readSeason = async se => {
        const out = []; let page = 1, done = false;
        while (!done && page <= 60) {
          const batch = await Promise.all([0, 1, 2].map(i => jget('/api/v1/season/' + enc(se.content_id) + '/episodes?page=' + (page + i) + '&limit=20&order_by=asc').then(list, () => [])));
          batch.forEach(arr => { if (arr.length) { out.push.apply(out, arr); } if (arr.length < 20) { done = true; } });
          page += 3;
        }
        return out;
      };
      const per = await Promise.all(seasons.map(readSeason));
      seasons.forEach((se, i) => {
        const sn = Number(se.season_number) || (i + 1), seen = {};
        per[i].forEach(ep => {
          const cidE = S(ep, 'content_id'); if (!cidE || seen[cidE]) { return; } seen[cidE] = 1;
          const n = S(ep, 'episode') || (ep.episode_number != null ? String(Math.floor(ep.episode_number)) : ''); if (!n) { return; }
          const mins = ep.duration_ms ? Math.round(ep.duration_ms / 60000) : 0;
          eps.push({ id: 'episode|' + cidE, number: multi ? 'S' + sn + 'E' + n : n, season: sn, title: S(ep, 'title') || ('Episode ' + n), thumb: S(ep, 'image'), duration: mins ? mins + ' min' : '' });
        });
      });
      log('details: ' + title + ', ' + seasons.length + ' seasons, ' + eps.length + ' episodes');
      if (!eps.length) { throw new Error('No episodes were found for this title.'); }
      return { title, poster: poster(s), description: S(s, 'description'), genres: (s.genre || []).filter(x => typeof x === 'string'), episodes: eps };
    },

    async streams(epId) {
      BZ.need('proxy,listmark');
      const kind = String(epId).split('|')[0], cid = String(epId).split('|')[1];
      const media = await jget('/api/v1/' + (kind === 'movie' ? 'movie' : 'episode') + '/' + enc(cid) + '/media/dash/ja-JP');
      let cookieStr = '';
      try {
        const mr = await wait(BZ.nat(BASE + '/api/v1/' + (kind === 'movie' ? 'movie' : 'episode') + '/' + enc(cid) + '/media/dash/ja-JP', { method: 'GET', headers: apiHdr(), ua: UA }), 8000, null);
        const hs = (mr && mr.headers) || {}, sc = [].concat(hs['set-cookie'] || hs['Set-Cookie'] || []);
        cookieStr = sc.map(c => String(c).split(';')[0]).filter(Boolean).join('; ');
        log('media answer: header names ' + Object.keys(hs).join(',').slice(0, 160) + '; cookies ' + sc.map(c => String(c).split('=')[0]).join(',') + '; json keys ' + Object.keys(media).join(','));
      } catch (e) { log('media headers: ' + e.message); }
      const mediaId = S(media, 'media_id'); if (!/^[0-9a-f]{32}$/.test(mediaId)) { throw new Error('This episode has no media id.'); }
      const out = [], seenUrl = {}, subSeen = {}, subs = [];
      const hdr = { referer: BASE + '/', ua: UA };
      const addSubs = v => (Array.isArray(v.subtitles) ? v.subtitles : []).forEach(t => { const l = S(t, 'language'), u = S(t, 'url'); if (l && u && !subSeen[l]) { subSeen[l] = 1; subs.push({ lang: lang(l), url: u }); } });
      const add = (v, original) => {
        if (!v) { return; }
        const loc = S(v, 'locale') || 'en-US', pl = S(v, 'playlist');
        addSubs(v);
        if (pl && !seenUrl[pl]) { seenUrl[pl] = 1; out.push({ name: clean(lang(loc) + (original ? ' Sub' : ' Dub')), url: '', type: 'hls', quality: 'Auto', headers: hdr, loc, pl }); }
        (Array.isArray(v.hard_subs) ? v.hard_subs : []).forEach(h => {
          const hl = S(h, 'locale'), hp = S(h, 'playlist'); if (!hl || !hp || seenUrl[hp]) { return; }
          seenUrl[hp] = 1; out.push({ name: clean(lang(hl) + ' Hardsub'), url: '', type: 'hls', quality: 'Auto', headers: hdr, loc: hl, pl: hp });
        });
      };
      if (media.hls && typeof media.hls === 'object') { add(media.hls, true); }
      const vs = media.versions && Array.isArray(media.versions.hls) ? media.versions.hls : [];
      vs.forEach(v => add(v, !!(v && v.original)));
      log('versions: ' + out.length + ', subtitle files: ' + subs.length);
      if (!out.length) { throw new Error('No playable link was found.'); }
      /* one look at the first playlist with a few header sets, all at once: the first set the cdn accepts is used for every request of the player */
      const sets = [
        { referer: BASE + '/', origin: BASE, ua: UA, extra: { Accept: '*/*' } },
        { referer: BASE + '/', ua: UA, extra: { Accept: '*/*', 'Accept-Language': 'en-US,en;q=0.9', 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Dest': 'empty' } },
        { ua: UA, extra: { Accept: '*/*' } }
      ];
      if (cookieStr) { sets.forEach(h => { h.cookie = cookieStr; }); }
      let ph = sets[0];
      try {
        const pl = out[0].pl;
        try { const U = new URL(pl); log('playlist address: ' + U.host + U.pathname.replace(/[0-9a-f]{32}/g, '<id>').slice(0, 80) + (U.search ? ' ?' + U.search.slice(1).split('&').map(x => x.split('=')[0]).join('&') : '')); } catch (e) { /* ignore */ }
        const res = await Promise.all(sets.map(h => {
          const hh = Object.assign({}, h.extra); if (h.referer) { hh.referer = h.referer; } if (h.origin) { hh.origin = h.origin; } if (h.cookie) { hh.cookie = h.cookie; }
          return wait(BZ.nat(pl, { method: 'GET', headers: hh, ua: UA }), 10000, null);
        }));
        log('playlist full address: ' + pl);
        /* the same address through the BlooBZ server and through the hidden browser, to see who the host accepts */
        const [sv, br] = await Promise.all([
          wait(BZ.get(pl, { referer: BASE + '/', ua: UA }), 8000, null).catch(() => null),
          typeof BZ.browse === 'function' ? wait(BZ.browse(pl, { until: 'load', timeout: 9000, ua: UA }), 10000, null).catch(() => null) : Promise.resolve(null)
        ]);
        log('playlist via server: ' + (sv ? sv.status + ', ' + String(sv.body || '').replace(/\s+/g, ' ').slice(0, 80) : 'no answer'));
        log('playlist via browser: ' + (br ? String(br.html || br.body || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 100) : 'no answer'));
        res.forEach((a, i) => log('playlist, headers ' + (i + 1) + ': ' + (a ? a.status + ', ' + String(a.body || '').replace(/\s+/g, ' ').slice(0, 140) : 'no answer')));
        const ok = res.findIndex(a => a && a.status === 200 && /^\s*#EXTM3U/.test(String(a.body || '')));
        if (ok >= 0) { ph = sets[ok]; log('using headers ' + (ok + 1)); }
      } catch (e) { log('playlist probe: ' + e.message); }
      out.forEach(o => { o.url = makeEntry(o.pl, mediaId, ph); o.headers = { referer: ph.referer, origin: ph.origin, ua: UA }; });
      const rank = n => (/^Japanese Sub$/.test(n) ? 0 : /^English /.test(n) ? 1 : /^Hindi /.test(n) ? 2 : 3);
      out.sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
      out.forEach(o => { delete o.loc; delete o.pl; if (subs.length) { o.subs = subs; } });
      log('streams ready: ' + out.length);
      return out;
    }
  });
})();
