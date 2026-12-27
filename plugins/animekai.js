/* AnimeKai plugin for BlooBZ (animekai.ro, sub and dub anime).
   BlooBZ (GPL-3.0).
   Not tested against the live site yet: it writes what it sees to a log, read it by searching "log" inside AnimeKai. */
(() => {
  let DEF = 'https://animekai.ro';
  /* an earlier version remembered animekai.be, whose pages are laid out differently: forget it */
  try { if (/animekai\.be/.test(localStorage.getItem('dom2_animekai') || '')) { localStorage.removeItem('dom2_animekai'); } } catch (e) { /* ignore */ }
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const tx = e => ((e && e.textContent) || '').replace(/\s+/g, ' ').trim();
  const q1 = (d, s) => { try { return d.querySelector(s); } catch (e) { return null; } };
  const qa = (d, s) => { try { return [].slice.call(d.querySelectorAll(s)); } catch (e) { return []; } };
  const wait = (p, ms, d) => Promise.race([p, new Promise(res => setTimeout(() => res(d), ms))]);
  const LK = 'bz_animekai_log';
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
  const hostOf = u => { const m = String(u || '').match(/^https?:\/\/([^/?#]+)/i); return m ? m[1].toLowerCase() : ''; };
  const path = u => String(u || '').replace(/^https?:\/\/[^/]+/, '');
  const absU = u => { u = String(u || '').trim(); if (!u) { return ''; } if (u.indexOf('//') === 0) { return 'https:' + u; } return /^https?:/.test(u) ? u : (u.charAt(0) === '/' ? DEF + u : ''); };
  const blocked = t => /challenge-platform|Just a moment/i.test(String(t || '').slice(0, 6000));
  const nm = s => String(s || '').replace(/[|~,^]/g, ' ').replace(/\s+/g, ' ').trim();

  /* one request: the phone first, then the BlooBZ server */
  const getR = async (url, o) => {
    o = o || {};
    const hd = Object.assign({ referer: DEF + '/home' }, o.headers || {});
    if (typeof BZ.nat === 'function') {
      try {
        const r = await wait(BZ.nat(url, { method: 'GET', headers: hd, ua: UA }), o.timeout || 20000, null);
        if (r && r.status && !(r.status >= 400 && r.status !== 404)) { return { status: r.status, body: String(r.body || '') }; }
      } catch (e) { /* server next */ }
    }
    let s = { status: 0, body: '' }, err = '';
    try { s = await wait(BZ.get(url, { referer: hd.referer, ua: UA, headers: hd }), o.timeout || 25000, { status: 0, body: '' }); } catch (e) { err = e.message; }
    return { status: s.status || 0, body: String(s.body || ''), err };
  };
  const get = async p => {
    const url = /^https?:/.test(p) ? p : DEF + p;
    const r = await getR(url);
    log('GET ' + path(url).slice(0, 70) + ' -> ' + r.status + ', ' + r.body.length + ' chars');
    if (r.status < 200 || r.status >= 300) { throw new Error('Site answered ' + r.status + (r.status === 403 || r.status === 503 ? ' (blocked by protection page)' : '')); }
    if (blocked(r.body)) { throw new Error('Site shows a protection page'); }
    return r.body;
  };
  const json = async (url, headers) => { const r = await getR(url, { headers, timeout: 15000 }); try { return JSON.parse(r.body); } catch (e) { return null; } };

  /* ---- lists ---- */
  const cards = html => {
    const d = BZ.html(html), out = [], seen = {};
    qa(d, '.aitem').forEach(a => {
      const p = q1(a, '.poster'); const href = p && p.getAttribute('href'); const title = tx(q1(a, '.title'));
      if (!href || !title) { return; }
      const id = path(href).replace(/^\/anime\//, '/watch/'); if (seen[id]) { return; } seen[id] = 1;
      const im = q1(a, '.poster img');
      const sub = tx(q1(a, '.info .sub')), dub = tx(q1(a, '.info .dub'));
      out.push({ id, title, poster: absU((im && (im.getAttribute('data-src') || im.getAttribute('src'))) || ''), badge: [sub ? 'SUB ' + sub : '', dub ? 'DUB ' + dub : ''].filter(Boolean).join(' ') });
    });
    return out;
  };
  /* Home rows. f = names of the site's own filter options (read from its filter page), fb = the address to use if they can't be read,
     opt = starts hidden (Settings > Home rows), big = a longer first page, base = the plain list this row must differ from */
  const SORT = { updated: 'Updated date', added: 'Added date', trending: 'Trending', viewed: 'Most viewed', followed: 'Most followed', score: 'Average score', release: 'Release date' };
  const DEFS = [
    { t: 'Recent Episodes', f: [SORT.updated], fb: 'sort=latest-updated' },
    { t: 'Trending', f: [SORT.trending], fb: 'sort=trending' },
    { t: 'Popular', f: [SORT.viewed], fb: 'sort=most-viewed' },
    { t: 'Airing Now', f: ['Releasing', SORT.updated], fb: 'status%5B%5D=releasing&sort=latest-updated', base: 'Recent Episodes' },
    { t: 'New Anime', f: [SORT.added], fb: 'sort=latest-added' },
    { t: 'New Movies', f: ['Movie', SORT.release], fb: 'type%5B%5D=movie&sort=release-date', big: 1, base: 'Recent Episodes' },
    { t: 'Trending Movies', f: ['Movie', SORT.trending], fb: 'type%5B%5D=movie&sort=trending', big: 1, base: 'Trending' },
    { t: 'Popular Movies', f: ['Movie', SORT.viewed], fb: 'type%5B%5D=movie&sort=most-viewed', big: 1, base: 'Popular' },
    { t: 'Top Rated', f: [SORT.score], fb: 'sort=score' },
    { t: 'Donghua', q: 'country%5B%5D=china&sort=latest-updated' },
    { t: 'Most Followed', f: [SORT.followed], fb: 'sort=most-followed', opt: 1 },
    { t: 'Upcoming', f: ['Not Yet Aired', SORT.added], fb: 'status%5B%5D=not-yet-aired&sort=latest-added', opt: 1, base: 'New Anime' },
    { t: 'Completed', f: ['Completed', SORT.viewed], fb: 'status%5B%5D=completed&sort=most-viewed', opt: 1, base: 'Popular' },
    { t: 'TV Series', f: ['TV', SORT.updated], fb: 'type%5B%5D=tv&sort=latest-updated', opt: 1, base: 'Recent Episodes' },
    { t: 'OVA', f: ['OVA', SORT.updated], fb: 'type%5B%5D=ova&sort=latest-updated', opt: 1, base: 'Recent Episodes' },
    { t: 'ONA', f: ['ONA', SORT.updated], fb: 'type%5B%5D=ona&sort=latest-updated', opt: 1, base: 'Recent Episodes' },
    { t: 'Action', f: ['Action', SORT.viewed], fb: 'genre%5B%5D=action&sort=most-viewed', opt: 1, base: 'Popular' },
    { t: 'Romance', f: ['Romance', SORT.viewed], fb: 'genre%5B%5D=romance&sort=most-viewed', opt: 1, base: 'Popular' },
    { t: 'Fantasy', f: ['Fantasy', SORT.viewed], fb: 'genre%5B%5D=fantasy&sort=most-viewed', opt: 1, base: 'Popular' },
    { t: 'Comedy', f: ['Comedy', SORT.viewed], fb: 'genre%5B%5D=comedy&sort=most-viewed', opt: 1, base: 'Popular' }
  ];
  let FACETS = null;
  const facets = async () => {
    if (FACETS) { return FACETS; }
    FACETS = {};
    try {
      const d = BZ.html(await get(LP[0] + '?page=1'));
      qa(d, 'input[name][value]').forEach(i => {
        const nmI = i.getAttribute('name'), v = i.getAttribute('value'); if (!nmI || !v || /^(keyword|page)$/.test(nmI)) { return; }
        let lab = ''; const id = i.getAttribute('id');
        if (id) { lab = tx(q1(d, 'label[for="' + id + '"]')); }
        if (!lab && i.parentElement) { lab = tx(i.parentElement); }
        if (!lab && i.nextElementSibling) { lab = tx(i.nextElementSibling); }
        lab = lab.toLowerCase(); if (lab && lab.length < 30 && !FACETS[lab]) { FACETS[lab] = { name: nmI, value: v }; }
      });
      log('filter labels read: ' + Object.keys(FACETS).length);
    } catch (e) { log('filter labels: ' + e.message); }
    return FACETS;
  };
  const defQuery = async r => {
    if (r.q) { return r.q; }
    const F = await facets(), parts = r.f.map(l => F[String(l).toLowerCase()]);
    if (parts.every(Boolean)) { return parts.map(x => encodeURIComponent(x.name) + '=' + encodeURIComponent(x.value)).join('&'); }
    return r.fb;
  };
  /* the list page is /filter on some addresses and /browse on others: use whichever gives cards, and remember it */
  let LP = ['/filter', '/browse'];
  const listCards = async (q, n) => {
    let last = [];
    for (let i = 0; i < LP.length; i++) {
      try {
        const c = cards(await get(LP[i] + '?' + q + '&page=' + n));
        if (c.length) { if (i) { LP = [LP[i], LP[0]]; log('list page is ' + LP[0]); } return c; }
        last = c;
      } catch (e) { if (i === LP.length - 1) { throw e; } }
    }
    return last;
  };

  /* ---- signed links of the video hosts ---- */
  const C = () => BZ.crypto;
  const b64u = a => C().b64e(a).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const TOKEN_KEY = 'MpCdnT0k3n!9f2K#xQ7vL5mR8wN1pY4s';
  const signUrl = url => {
    const m = String(url).match(/\/([a-f0-9]{32})\/([a-f0-9]{32})\//i); if (!m) { return url; }
    const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
    const payload = exp + '|' + m[1].toLowerCase() + '/' + m[2].toLowerCase();
    const sig = C().hmacSha256(C().utf8(TOKEN_KEY), C().utf8(payload));
    return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'token=' + b64u(C().utf8(payload)) + '.' + b64u(sig);
  };
  const variants = (master, text) => {
    const base = master.split('?')[0].replace(/[^/]*$/, ''); const out = []; const L = text.split('\n');
    for (let i = 0; i < L.length; i++) {
      const l = L[i].trim(); if (l.indexOf('#EXT-X-STREAM-INF:') !== 0) { continue; }
      const m = l.match(/RESOLUTION=(\d+)x(\d+)/); let j = i + 1;
      while (j < L.length && (!L[j].trim() || L[j].charAt(0) === '#')) { j++; }
      if (j < L.length) { const u = L[j].trim(); out.push({ url: /^https?:/.test(u) ? u : base + u, q: m ? parseInt(m[2], 10) : 0 }); i = j; }
    }
    return out;
  };
  /* a master playlist becomes one stream per quality, each signed */
  const hlsStreams = async (master, label, referer, subs) => {
    const hd = { referer, 'User-Agent': UA };
    const signed = signUrl(master);
    let r = await getR(signed, { headers: { referer }, timeout: 12000 });
    const sh = { referer, ua: UA };
    if (!/#EXTM3U/.test(r.body)) {
      log('  playlist ' + r.status + ' from ' + hostOf(master) + path(master).replace(/[a-f0-9]{32}/g, 'id').slice(0, 50));
      const o = (referer.match(/^https?:\/\/[^/]+/) || [''])[0];
      const again = await getR(signed, { headers: { referer, Origin: o, Accept: '*/*' }, timeout: 12000 });
      if (/#EXTM3U/.test(again.body)) { r = again; }
      else { const plain = await getR(master, { headers: { referer }, timeout: 12000 }); if (/#EXTM3U/.test(plain.body)) { r = plain; log('  works without the token'); } }
    }
    if (!/#EXTM3U/.test(r.body)) {
      /* the video host may be unreachable from this network: the same files are also served from other addresses */
      const U0 = new URL(master), p0 = U0.pathname + U0.search, p1 = p0.replace(/^\/anime(?=\/)/, '');
      const alts = [['https://megap.norami.top', p1], ['https://megap.norami.top', p0], ['https://cdn.imgnex.top', '/anime' + p1]].filter(a => a[0] !== U0.origin);
      const tried = await Promise.all(alts.map(async a => { const u = signUrl(a[0] + a[1]); const x = await getR(u, { headers: { referer }, timeout: 10000 }); log('  other host ' + hostOf(a[0]) + ' ' + a[1].slice(0, 12) + ': ' + x.status + (x.err ? ' ' + x.err : '')); return { u, x, m: a[0] + a[1] }; }));
      const ok = tried.filter(t => /#EXTM3U/.test(t.x.body))[0];
      if (ok) { r = ok.x; master = ok.m; log('  using ' + hostOf(master)); }
    }
    const vs = /#EXTM3U/.test(r.body) ? variants(master, r.body) : [];
    log('  playlist ' + r.status + ': ' + vs.length + ' qualities' + (vs.length || /#EXTM3U/.test(r.body) ? '' : ', body ' + JSON.stringify(r.body.slice(0, 60))));
    if (vs.length) { return vs.sort((a, b) => b.q - a.q).map(v => ({ name: nm(label), url: signUrl(v.url), type: 'hls', quality: v.q ? v.q + 'p' : 'Auto', headers: sh, subs })); }
    if (/#EXTM3U/.test(r.body)) { return [{ name: nm(label), url: signed, type: 'hls', quality: 'Auto', headers: sh, subs }]; }
    /* our own request was refused: hand the address to the player anyway, it sends its own headers */
    /* our own request was refused: the app's local helper fetches it with the right headers and signs every quality inside it */
    try {
      if (BZ.proxy && BZ.proxy.create) {
        const U = new URL(signed), origin = U.origin;
        const px = BZ.proxy.create({ base: origin + '/', headers: { referer, ua: UA, origin: (referer.match(/^https?:\/\/[^/]+/) || [''])[0], extra: { Accept: '*/*' } }, playlist: (pth, b64) => {
          let text = ''; try { text = C().str(C().b64d(b64)); } catch (e) { return null; }
          if (!/^\s*#EXTM3U/.test(text) || !/#EXT-X-STREAM-INF|#EXT-X-MEDIA/.test(text)) { return null; }
          const dir = origin + '/' + String(pth).split('?')[0].replace(/[^/]*$/, '');
          const fix = u => { try { const sg = signUrl(new URL(u, dir).href); return sg.indexOf(dir) === 0 ? sg.slice(dir.length) : sg; } catch (e) { return u; } };
          const out = text.split(/\r?\n/).map(l => {
            const t = l.trim(); if (!t) { return l; }
            if (t.charAt(0) === '#') { return t.replace(/URI="([^"]+)"/, (m0, u) => 'URI="' + fix(u) + '"'); }
            return fix(t);
          }).join('\n');
          return { bodyB64: C().b64e(C().utf8(out)), contentType: 'application/vnd.apple.mpegurl' };
        } });
        if (px && px.url) { log('  playlist goes through the app helper'); return [{ name: nm(label), url: px.url + (U.pathname + U.search).replace(/^\//, ''), type: 'hls', quality: 'Auto', headers: sh, subs }]; }
      }
    } catch (e) { log('  helper: ' + e.message); }
    log('  could not read the playlist here, giving it to the player as it is');
    return [{ name: nm(label), url: signed, type: 'hls', quality: 'Auto', headers: sh, subs }];
  };
  const subsOf = root => ((root && root.tracks) || []).filter(t => t && (t.kind === 'captions' || t.kind === 'subtitles') && t.file).map(t => ({ lang: nm(t.label || 'English'), url: t.file }));

  /* MegaVid player: /source lists providers */
  const megavid = async (embed, label) => {
    const ref = 'https://megavid.buzz/';
    const src = async prov => {
      for (let i = 0; i < 3; i++) {
        const j = await json(embed.replace(/\/+$/, '') + '/source' + (prov ? '?axsv=' + prov : ''), { referer: DEF + '/', Accept: 'application/json' });
        if (j && j.status === 'ok' && j.source) { return j; }
        if (!j || j.status !== 'countdown') { return null; }
        await new Promise(res => setTimeout(res, 800));
      }
      return null;
    };
    const first = await src(''); if (!first) { log('  megavid: no source answer'); return []; }
    const roots = [first];
    const provs = (first.providers || []).map(p => ({ id: p && p.id, hard: p && p.hard })).filter(p => p.id);
    (await Promise.all(provs.map(async p => { const r = await src(p.id); if (r) { r.__hard = p.hard; } return r; }))).forEach(r => { if (r) { roots.push(r); } });
    const seen = {}, out = [];
    for (const r of roots) {
      if (!r.source || seen[r.source]) { continue; } seen[r.source] = 1;
      const pn = String(r.provider || 'default'); const lab = label + ' ' + pn.charAt(0).toUpperCase() + pn.slice(1) + (r.__hard ? ' Hardsub' : '');
      if (r.type && r.type !== 'hls') { out.push({ name: nm(lab), url: r.source, type: 'mp4', quality: 'Auto', headers: { referer: ref, ua: UA }, subs: subsOf(r) }); continue; }
      (await hlsStreams(r.source, lab, ref, subsOf(r))).forEach(s => out.push(s));
    }
    return out;
  };

  /* MegaPlay player: getSources gives a plain or coded playlist address */
  /* any other player: look for a playlist address in its page */
  const generic = async (embed, label, referer) => {
    try {
      const r = await getR(embed, { headers: { referer }, timeout: 12000 });
      const body = r.body.replace(/\\\//g, '/');
      const m = body.match(/https?:\/\/[^"'\s<>\\]+\.m3u8[^"'\s<>\\]*/);
      if (m) { log('  found a playlist by scanning ' + hostOf(embed)); return hlsStreams(m[0], label + ' ' + hostOf(embed).split('.')[0], embed, []); }
      const js = (body.match(/<script[^>]+src="([^"]+)"/g) || []).slice(0, 4).map(x => x.slice(x.indexOf('src="') + 5, -1).slice(0, 60));
      log('  player ' + hostOf(embed) + path(embed).replace(/[A-Za-z0-9_-]{12,}/g, 'x').slice(0, 40) + ': ' + r.status + ', ' + body.length + ' chars, scripts ' + js.join(' ') + ', starts ' + JSON.stringify(body.replace(/\s+/g, ' ').slice(0, 100)));
    } catch (e) { log('  player scan: ' + e.message); }
    return [];
  };
  let seeds = null;
  const decodeEnc = async (enc, base) => {
    const dec = (k, v) => {
      try {
        let b = enc.replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) { b += '='; }
        const key = C().utf8(k).slice(0, 32); while (key.length < 32) { key.push(0); }
        const iv = C().utf8(v).slice(0, 16); while (iv.length < 16) { iv.push(0); }
        const m = C().str(C().cbc(C().b64d(b), key, iv, true)).match(/"file"\s*:\s*"([^"]+)"/);
        return m ? m[1].replace(/\\\//g, '/') : '';
      } catch (e) { return ''; }
    };
    const cand = [];
    if (!seeds) { try { const js = (await getR(base + '/lib/newclient.min.js', { timeout: 10000 })).body; const m = js.match(/[A-Za-z]\w*="([^"]{16})",[A-Za-z]\w*="([^"]{16})"/); if (m) { seeds = [m[1], m[2]]; } } catch (e) { /* fallback */ } }
    if (seeds) { cand.push(seeds); }
    cand.push(['i?LMTAx0Q6,:}50U', "W0;27ToaUpl_P%'c"]);
    for (const c of cand) { const f = dec(c[0], c[1]); if (f) { return f; } }
    return '';
  };
  const megaplay = async (embed, label, referer) => {
    const host = (embed.match(/^https?:\/\/([^/]+)/) || [])[1]; if (!host) { return []; }
    const page = (await getR(embed, { headers: { referer: referer || ('https://' + host + '/') } })).body;
    const attrs = (page.match(/data-[a-z-]+=["'][^"']{1,40}["']/g) || []).slice(0, 10).join(' ');
    const ids = [];
    [page.match(/data-realid=["']([^"']+)/), page.match(/data-id=["']([^"']+)/), embed.match(/\/stream\/(?:videojs\/)?s-\d+\/([^/?#]+)/), embed.match(/\/e\/([^/?#]+)/)].forEach(m => { if (m && m[1] && ids.indexOf(m[1]) < 0) { ids.push(m[1]); } });
    log('  megaplay page: ' + page.length + ' chars, ids ' + ids.join('/') + ', attributes ' + attrs.slice(0, 160) + ', embed ' + path(embed).slice(0, 50));
    if (!ids.length) { return []; }
    const type = (embed.match(/\/(dub|sub|hsub)(?:[/?#]|$)/) || [])[1] || 'sub';
    const alt = (page.match(/data-domain=["']([^"']+)["']/) || [])[1];
    const hosts = [host].concat(alt && alt !== host ? [alt] : []);
    for (const h of hosts) {
      const base = 'https://' + h;
      for (const id of ids) {
        for (const ep of ['getSourcesNew', 'getSources']) {
          const url = base + '/stream/' + ep + '?id=' + encodeURIComponent(id) + '&type=' + type;
          const j = await json(url, { referer: embed, Origin: base, 'X-Requested-With': 'XMLHttpRequest', Accept: '*/*' });
          if (!j) { log('  megaplay ' + h + ' ' + ep + ' id ' + id + ': no readable answer'); continue; }
          let file = j.sources && (j.sources.file || (j.sources[0] && j.sources[0].file)) || '';
          if (!file && j.enc) { file = await decodeEnc(String(j.enc), base); }
          if (!file) { log('  megaplay ' + h + ' ' + ep + ' id ' + id + ': ' + JSON.stringify(j).slice(0, 120)); continue; }
          return hlsStreams(file, label + ' MegaPlay', embed, subsOf(j));
        }
      }
    }
    log('  megaplay: no playlist from ' + hosts.join(', '));
    return [];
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
    id: 'animekai',
    name: 'AnimeKai',
    version: 14,
    base: DEF,
    test: 'naruto',

    async home() {
      DOM.rows.info('animekai', DEFS.map(r => r.t), DEFS.filter(r => r.opt).map(r => r.t));
      const want = DEFS.filter(r => DOM.rows.shown('animekai', r.t));
      const one = async r => {
        try {
          const q = await defQuery(r);
          let items = await wait(listCards(q, 1), 15000, []);
          if (r.big && items.length) { const more = await wait(listCards(q, 2), 12000, []); const seen = {}; items = items.concat(more).filter(x => !seen[x.id] && (seen[x.id] = 1)); }
          return { title: r.t, items, optional: !!r.opt, next: async n => listCards(q, n + (r.big ? 1 : 0)) };
        } catch (e) { log(r.t + ': ' + e.message); return { title: r.t, items: [] }; }
      };
      /* a few at a time: the site refuses a burst of requests */
      const got = [];
      for (let i = 0; i < want.length; i += 5) { (await Promise.all(want.slice(i, i + 5).map(one))).forEach(x => got.push(x)); }
      /* a filter the site did not understand returns the plain list: leave such a row out instead of showing the wrong things */
      const key = r => r.items.slice(0, 12).map(x => x.id).join(',');
      const rows = got.filter(r => {
        if (!r.items.length) { return false; }
        const def = DEFS.filter(d => d.t === r.title)[0], ref = def && def.base ? got.filter(x => x.title === def.base)[0] : null;
        if (ref && ref.items.length && key(ref) === key(r)) { log(r.title + ': the site ignored this filter, row left out'); return false; }
        return true;
      });
      log('home rows: ' + rows.map(r => r.title + ' (' + r.items.length + ')').join(', '));
      return { rows };
    },

    async search(qy, page) {
      if (String(qy).trim().toLowerCase() === 'log') { return [{ id: 'log', title: 'AnimeKai log', poster: '', badge: 'LOG' }]; }
      const list = await listCards('keyword=' + encodeURIComponent(qy), Number(page) || 1);
      log('search "' + qy + '": ' + list.length + ' results');
      return list;
    },

    async details(id) {
      if (id === 'log') { return { title: 'AnimeKai log', poster: '', description: readLog() || 'The log is empty. Open Home, a search or an episode, then search "log" again.', genres: [], episodes: [] }; }
      const html = await get(id);
      const d = BZ.html(html);
      const t = q1(d, 'h1.title .d-title'); const title = tx(t);
      const og = q1(d, 'meta[property="og:image"]');
      const poster = (og && og.getAttribute('content')) || '';
      const description = tx(q1(d, '.desc .content'));
      const genres = qa(d, '.detail div a[href*="genres"]').map(tx).filter((g, i, l) => g && l.indexOf(g) === i).slice(0, 8);
      const eps = [], have = {};
      qa(d, '.eplist a[data-id]').forEach(a => {
        const n = a.getAttribute('data-num'); const href = a.getAttribute('href') || '';
        const sub = a.getAttribute('data-sub') === '1', dub = a.getAttribute('data-dub') === '1';
        if (!n || !href || have[n] || (!sub && !dub)) { return; } have[n] = 1;
        const p = a.parentElement; const nameT = (p && p.getAttribute('title')) || '';
        eps.push({ id: path(href) + '#' + (sub ? 1 : 0) + (dub ? 1 : 0), number: n, title: nameT || 'Episode ' + n });
      });
      log('details: ' + title + ', ' + eps.length + ' episodes');
      if (!title || !eps.length) { log('details shape: ' + html.length + ' chars, d-title=' + (t ? 'yes' : 'no') + ', eplist links=' + qa(d, '.eplist a').length + ', h1=' + tx(q1(d, 'h1')).slice(0, 40) + ', eplist html ' + (((q1(d, '.eplist') || {}).outerHTML) || 'none').replace(/\s+/g, ' ').slice(0, 260) + ', scripts ' + qa(d, 'script[src]').map(x => (x.getAttribute('src') || '').slice(-30)).slice(0, 4).join(' ')); }
      return { title, poster, description, genres, episodes: eps };
    },

    async streams(epId) {
      const parts = String(epId).split('#'); const epPath = parts[0];
      const html = await get(epPath); const d = BZ.html(html);
      const jobs = [];
      qa(d, '.server-items.type').forEach(sec => {
        const ty = sec.getAttribute('data-type') || ''; if (['sub', 'hsub', 'dub'].indexOf(ty) < 0) { return; }
        qa(sec, 'li[data-link-id]').forEach(li => { jobs.push({ ty, id: li.getAttribute('data-link-id'), name: tx(li) || 'Server' }); });
      });
      log('servers: ' + jobs.map(j => j.ty + ':' + j.name).join(', '));
      if (!jobs.length) { log('streams shape: ' + html.length + ' chars, server-items=' + qa(d, '.server-items').length); }
      const out = [], seenEmbed = {};
      /* the site refuses a burst of requests, so the server addresses are asked one after another and retried */
      const embeds = [];
      for (const j of jobs) {
        let embed = '', last = '';
        for (let a = 0; a < 3 && !embed; a++) {
          if (a) { await new Promise(res => setTimeout(res, 600 * a)); }
          const rr = await getR(DEF + '/ajax/server?get=' + encodeURIComponent(j.id), { headers: { referer: DEF + epPath, 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json, text/plain, */*' }, timeout: 12000 });
          last = rr.status + (rr.err ? ' ' + rr.err : '');
          try { const jj = JSON.parse(rr.body); embed = (jj && jj.result && jj.result.url) || ''; } catch (e) { /* retry */ }
        }
        if (embed) { embeds.push({ j, embed }); } else { log('  ' + j.ty + ' ' + j.name + ': no embed address (' + last + ')'); }
        await new Promise(res => setTimeout(res, 150));
      }
      log('players: ' + embeds.map(x => x.j.ty + ':' + x.j.name + '=' + hostOf(x.embed)).join(', '));
      await Promise.all(embeds.map(async ({ j, embed }) => {
        try {
          if (seenEmbed[embed]) { return; } seenEmbed[embed] = 1;
          const label = (j.ty === 'dub' ? 'Dub ' : j.ty === 'hsub' ? 'Hardsub ' : 'Sub ') + nm(j.name);
          let got = [];
          if (/megavid/i.test(embed)) { got = await megavid(embed, label); } else if (/megaplay/i.test(embed)) { got = await megaplay(embed, label, DEF + epPath); } else if (await (got = await generic(embed, label, DEF + epPath), got.length)) { /* found by scanning */ } else { log('  ' + j.ty + ' ' + j.name + ': player ' + (embed.match(/^https?:\/\/([^/]+)/) || [])[1] + ' is not supported yet'); }
          log('  ' + label + ': ' + got.length + ' streams');
          got.forEach(s => out.push(s));
        } catch (e) { log('  ' + j.ty + ' ' + j.name + ': ' + e.message); }
      }));
      out.sort((a, b) => (/^Sub/.test(a.name) ? 0 : /^Dub/.test(a.name) ? 1 : 2) - (/^Sub/.test(b.name) ? 0 : /^Dub/.test(b.name) ? 1 : 2) || (parseInt(b.quality, 10) || 0) - (parseInt(a.quality, 10) || 0));
      log('streams ready: ' + out.length);
      if (!out.length) { throw new Error('No playable link was found. Search "log" in AnimeKai and send the log.'); }
      return out;
    }
  }, { id: 'animekai', key: 'animekai', domains: ['https://animekai.ro', 'https://animekai.to', 'https://animekai.bz', 'https://animekai.cc'], valid: /aitem/, get: () => DEF, set: u => { DEF = u; } }));
})();
