/* TheMoviesFlix plugin for BlooBZ (Hindi and English movies and series).
   BlooBZ.
   Not tested against the live site yet: the test log shows every step, send it back if something fails. */
(() => {
  const FALLBACK = ['https://one.1moviesflix.lol', 'https://themoviesflixhq.com', 'https://moviesflixhq.com'];
  const FIREBASE = ['https://cloud', 'streampluginhelper-default-rtdb.firebaseio.com/.json'].join('');
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const DRIVE_REF = 'https://mobilejsr.best/';
  const tx = e => ((e && e.textContent) || '').replace(/\s+/g, ' ').trim();
  const q1 = (d, s) => { try { return d.querySelector(s); } catch (e) { return null; } };
  const qa = (d, s) => { try { return [].slice.call(d.querySelectorAll(s)); } catch (e) { return []; } };
  const log = m => { try { BZ.log(String(m)); } catch (e) { /* ignore */ } };
  const wait = (p, ms, dflt) => Promise.race([p, new Promise(res => setTimeout(() => res(dflt), ms))]);
  const origin = u => { try { return new URL(u).origin; } catch (e) { return ''; } };
  const hostOf = u => { try { return new URL(u).host.toLowerCase(); } catch (e) { return ''; } };
  const absU = (l, base) => { l = String(l || '').trim(); if (!l) { return ''; } if (/^https?:/i.test(l)) { return l; } try { return new URL(l, base).href; } catch (e) { return ''; } };
  const b64d = s => { try { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) { s += '='; } return decodeURIComponent(escape(atob(s))); } catch (e) { try { return atob(s); } catch (e2) { return ''; } } };
  const hdr = (r, k) => {
    const h = (r && r.headers) || {}; k = k.toLowerCase();
    for (const n in h) { if (n.toLowerCase() === k) { const v = h[n]; return String(Array.isArray(v) ? v[0] : v || '').trim(); } }
    return '';
  };
  const clean = s => String(s || '').replace(/[|~,^]/g, ' ').replace(/\s+/g, ' ').trim();
  const BH = ref => ({
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9',
    'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"', 'sec-ch-ua-mobile': '?0', 'sec-ch-ua-platform': '"Windows"',
    'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Site': ref ? 'same-origin' : 'none', 'Sec-Fetch-User': '?1', 'Upgrade-Insecure-Requests': '1'
  });

  /* one page: from the phone first (the site may block servers), then through the BlooBZ server */
  const fetchText = async (url, ref, extra) => {
    extra = extra || {};
    const rf = ref || '';
    let first = null;
    if (typeof BZ.nat === 'function' && !extra.method) {
      try {
        const r = await wait(BZ.nat(url, { method: 'GET', headers: Object.assign({ referer: rf || origin(url) + '/' }, BH(rf), extra.headers || {}), ua: UA }), 15000, null);
        if (r && r.status) {
          first = { status: r.status, body: String(r.body || ''), url, headers: r.headers, via: 'phone' };
          if (r.status < 400 || r.status === 404) { return first; }
        }
      } catch (e) { /* fall back */ }
    }
    const r = await wait(BZ.get(url, Object.assign({ referer: rf || origin(url) + '/', ua: UA }, extra, { headers: Object.assign(BH(rf), extra.headers || {}) })), 25000, { status: 0, body: '' });
    const sv = { status: r.status, body: String(r.body || ''), url, headers: r.headers, via: 'server' };
    if (first && !(sv.status >= 200 && sv.status < 300)) { return first; }
    return sv;
  };
  const blocked = t => /challenge-platform|Just a moment/i.test(t);

  /* follow redirects by hand, give back the last address */
  const redirectOf = async (url, ref, hops) => {
    let cur = url;
    for (let i = 0; i < (hops || 6); i++) {
      let r;
      try { r = await wait(BZ.nat(cur, { method: 'GET', headers: { referer: ref || '' }, ua: UA, redirect: 'manual' }), 15000, null); } catch (e) { return null; }
      if (!r || !r.status) { return null; }
      const loc = hdr(r, 'location');
      if (!loc) { return cur; }
      cur = absU(loc, cur);
      if (!cur) { return null; }
    }
    return cur;
  };

  let ACTIVE = '';
  const domain = async () => {
    if (ACTIVE) { return ACTIVE; }
    const cands = [];
    try {
      const r = await wait((typeof BZ.nat === 'function' ? BZ.nat(FIREBASE, { method: 'GET', headers: {}, ua: UA }) : BZ.get(FIREBASE, { ua: UA })), 6000, { body: '' });
      const j = JSON.parse(String(r.body || '{}'));
      const v = j.themoviesflix || j.themoviesflix_url || j.themoviesflix_domain;
      if (v && typeof v === 'string') { cands.push(v.replace(/\/+$/, '')); }
    } catch (e) { /* no helper */ }
    FALLBACK.forEach(f => { if (cands.indexOf(f) < 0) { cands.push(f); } });
    for (const c of cands) {
      const r = await fetchText(c + '/?s=the', null);
      log('site ' + c + ' -> ' + r.status + (blocked(r.body) ? ' (protection page)' : ''));
      if (r.status >= 200 && r.status < 300 && !blocked(r.body)) { ACTIVE = c; return c; }
    }
    ACTIVE = FALLBACK[0];
    return ACTIVE;
  };
  const page = async (path) => {
    const d = await domain();
    const url = /^https?:/.test(path) ? path : d + path;
    const r = await fetchText(url, d + '/');
    if (r.status < 200 || r.status >= 300) { throw new Error('Site answered ' + r.status + (r.status === 403 || r.status === 503 ? ' (blocked by protection page)' : '')); }
    if (blocked(r.body)) { throw new Error('Site shows a protection page'); }
    return r.body;
  };

  const ROWS = [
    ['Latest Movies & Series', ''], ['Web Series', 'category/web-series'], ['Hindi Dubbed Movies', 'category/hindi-dubbed-movies'],
    ['English Movies', 'category/english'], ['Bollywood Movies', 'category/bollywood'], ['Dual Audio Movies', 'category/dual-audio-movies'],
    ['Netflix', 'category/netflix'], ['Amazon Prime Video', 'category/amazon-prime-video'], ['JioHotstar', 'category/jiohotstar'],
    ['Disney+ Hotstar', 'category/disney-plus-hotstar'], ['4K UHD', 'category/2160p']
  ];
  const rowPath = (p, n) => (p ? '/' + p + (n > 1 ? '/page/' + n : '') + '/' : (n > 1 ? '/page/' + n + '/' : '/'));

  const cleanTitle = raw => {
    let t = String(raw || '').replace(/^Download\s*/i, '');
    [' 480p', ' 720p', ' 1080p', ' 2160p', ' {Hindi', ' {English', ' (Hindi', ' (English', ' Hindi Dubbed', ' Dual Audio', ' [480p', ' [720p', ' [1080p', ' Web Dl', ' WEB-DL', ' BluRay', ' Blu-Ray', ' Full Movie', ' Complete'].forEach(s => { const i = t.indexOf(s); if (i >= 0) { t = t.slice(0, i); } });
    return t.trim().replace(/[(\-:{\s]+$/, '');
  };
  const badge = t => /2160p|4k|uhd/i.test(t) ? '4K' : (/1080p/i.test(t) ? 'HD' : '');
  const cards = html => {
    const d = BZ.html(html), out = [], seen = {};
    qa(d, 'article.latestpost a#featured-thumbnail, article.latestpost a[id=featured-thumbnail]').forEach(a => {
      const href = a.getAttribute('href'); if (!href || seen[href]) { return; }
      const im = q1(a, 'img');
      const raw = a.getAttribute('title') || (im && (im.getAttribute('alt') || '')) || '';
      if (!raw) { return; }
      seen[href] = 1;
      out.push({ id: href.replace(/^https?:\/\/[^/]+/, ''), title: cleanTitle(raw), poster: (im && (im.getAttribute('data-src') || im.getAttribute('src'))) || '', badge: badge(raw) });
    });
    return out;
  };

  /* ---- drive pages (the page behind a Download button) ---- */
  const JUNK = ['nexdrive', 'mobilejsr', 'vglist', 'w.org', 'wordpress', 'gmpg', 'googleapis', 'googletagmanager', 'font-awesome', 'schema', 'category/', 't.me/+', 'telegram'];
  const isJunk = h => JUNK.some(j => h.toLowerCase().indexOf(j) >= 0);
  const qualityOf = t => { const m = String(t).match(/(\d{3,4})p\b/i); if (m) { return Number(m[1]); } return /2160|4k|uhd/i.test(t) ? 2160 : 0; };
  const infoOf = t => (String(t).match(/[\[{(]([^\]})]+)[\]})]/g) || []).map(x => x.slice(1, -1).trim()).filter(x => x && !/^links$/i.test(x) && !/^\d{4}$/.test(x)).join(' · ');
  const MIRRORS = ['mobilejsr.click', 'nexdrive.beer', 'nexdrive.fit'];
  const mirrors = u => { const h = hostOf(u); if (MIRRORS.indexOf(h) < 0) { return [u]; } return MIRRORS.map(m => u.replace(h, m)).filter((x, i, l) => l.indexOf(x) === i).sort((x, y) => (x === u ? -1 : 0) - (y === u ? -1 : 0)); };
  const mirror = u => /mobilejsr\.best/.test(u) ? u.replace('mobilejsr.best', 'nexdrive.beer') : (/nexdrive\.beer/.test(u) ? u.replace('nexdrive.beer', 'mobilejsr.best') : (/nexdrive\.fit/.test(u) ? u.replace('nexdrive.fit', 'mobilejsr.best') : u));
  const driveKey = u => u;

  const parseDrive = html => {
    const doc = BZ.html(html);
    const title = tx(q1(doc, 'h1')) || tx(q1(doc, 'title')).split(' – ')[0].split(' - ')[0].trim();
    let root = null;
    for (const sc of qa(doc, 'script')) {
      const data = sc.textContent || '';
      if (data.indexOf('encoded') < 0) { continue; }
      const m = data.match(/const\s+encoded\s*=\s*["']([A-Za-z0-9+/=]+)["']/);
      if (!m) { continue; }
      const dec = b64d(m[1]);
      if (dec && dec.indexOf('<') >= 0) { root = BZ.html(dec); break; }
    }
    if (!root) { root = q1(doc, 'article') || q1(doc, 'div.entry-content'); }
    if (!root) { return { title, quality: qualityOf(title), info: infoOf(title), links: [], episodes: {} }; }
    const links = [];
    qa(root, 'a[href]').forEach(a => { const h = (a.getAttribute('href') || '').trim(); if (/^https?:/i.test(h) && !isJunk(h) && links.indexOf(h) < 0) { links.push(h); } });
    const episodes = {};
    qa(root, 'h4').forEach(h4 => {
      const t = tx(h4); if (!/episode/i.test(t)) { return; }
      const m = t.match(/Episodes?\s*:?\s*0*(\d+)/i); if (!m) { return; }
      const n = Number(m[1]); const ls = [];
      let sib = h4.nextElementSibling, tries = 0;
      while (sib && tries < 3) {
        qa(sib, 'a[href]').forEach(a => { const h = (a.getAttribute('href') || '').trim(); if (/^https?:/i.test(h) && !isJunk(h)) { ls.push(h); } });
        if (ls.length) { break; }
        sib = sib.nextElementSibling; tries++;
      }
      if (ls.length) { episodes[n] = (episodes[n] || []).concat(ls.filter((x, i) => ls.indexOf(x) === i)); }
    });
    return { title, quality: qualityOf(title), info: infoOf(title), links, episodes };
  };
  const driveCache = {};
  const drivePage = async url => {
    const key = driveKey(url), c = driveCache[key];
    if (c && Date.now() - c.t < 300000) { return c.p; }
    const dom = await domain();
    let p = null;
    const tries = mirrors(key);
    for (const u of tries) {
      if (p) { break; }
      const r = await fetchText(u, dom + '/');
      log('drive page ' + hostOf(u) + ' -> ' + r.status + ', ' + r.body.length + ' chars (' + r.via + ')' + (r.status !== 200 ? ' starts: ' + r.body.slice(0, 120).replace(/\s+/g, ' ') : ''));
      if (r.status === 200 && !blocked(r.body)) { p = parseDrive(r.body); if (/zip/i.test(p.title)) { p = null; } }
    }
    driveCache[key] = { t: Date.now(), p };
    return p;
  };

  /* ---- resolvers (each gives [{name, url, headers}]) ---- */
  const resolveFastDl = async url => {
    try {
      const r = await fetchText(url, null);
      const text = r.body;
      if (/File is Deleted|Something went wrong/.test(text)) { return []; }
      const reurl = (text.match(/var\s+reurl\s*=\s*"([^"]+)"/) || [])[1] || (text.match(/'(https:\/\/fastdl\.[^']*dl\.php\?link=[^']+)'/) || [])[1] || (text.match(/'(https:\/\/hubcdn\.[^']*dl\.php\?link=[^']+)'/) || [])[1];
      if (!reurl) { return []; }
      const wrapped = (reurl.match(/[?&]r=([A-Za-z0-9+/=_-]+)/) || [])[1];
      const carrier = (wrapped && b64d(wrapped)) || reurl;
      const g = (carrier.match(/link=(https?:\/\/[^&"']+)/) || [])[1];
      if (!g) { return []; }
      const direct = decodeURIComponent(g);
      return /^https?:/.test(direct) ? [{ name: 'G-Direct', url: direct, headers: { referer: origin(url) + '/' } }] : [];
    } catch (e) { log('fastdl: ' + e.message); return []; }
  };

  const pixelUrl = (html, btn) => {
    const pxl = (html.match(/var\s+pxl\s*=\s*["']([^"']+)["']/) || [])[1];
    const link = pxl && /^https?:/.test(pxl) ? pxl : btn;
    if (!/^https?:/.test(link)) { return ''; }
    if (/download/i.test(link)) { return link; }
    const id = link.split('?')[0].split('#')[0].split('/').pop();
    return id ? origin(link) + '/api/file/' + id : '';
  };
  const isArchive = n => /\.(zip|rar|7z)\s*$/i.test(String(n || '').trim());
  const HUBJUNK = /tinyurl|t\.me|telegram|\/tg\/|winexch|a-ads|snvhost|one\.one\.one\.one|google\.com\/search|hubcloud\.fans|drive\/admin/;

  const hubButton = async (btn, base, html) => {
    const text = tx(btn).toLowerCase(), link = (btn.getAttribute('href') || '').trim();
    if (!link || HUBJUNK.test(link)) { return []; }
    const abs = absU(link, base);
    try {
      if (text.indexOf('fslv2') >= 0) { return [{ name: 'FSLv2', url: abs }]; }
      if (text.indexOf('fsl') >= 0) { return [{ name: 'FSL Server', url: abs }]; }
      if (text.indexOf('buzzserver') >= 0) {
        const r = await wait(BZ.nat(abs + '/download', { method: 'GET', headers: { referer: abs }, ua: UA, redirect: 'manual' }), 15000, null);
        const d = r && (hdr(r, 'hx-redirect'));
        return d ? [{ name: 'BuzzServer', url: absU(d, base) }] : [];
      }
      if (text.indexOf('10gbps') >= 0) {
        const t = await redirectOf(abs, base);
        if (!t) { return []; }
        const d = t.indexOf('link=') >= 0 ? t.split('link=').slice(1).join('link=') : t;
        return /^https?:/.test(d) ? [{ name: '10Gbps', url: d }] : [];
      }
      if (text.indexOf('instant download') >= 0 || text.indexOf('instant dl') >= 0) {
        const r = await wait(BZ.nat(abs, { method: 'GET', headers: { referer: base }, ua: UA, redirect: 'manual' }), 15000, null);
        const loc = r ? hdr(r, 'location') : '';
        const d = !loc ? '' : (loc.indexOf('url=') >= 0 ? loc.split('url=').slice(1).join('url=') : (loc.indexOf('link=') >= 0 ? loc.split('link=').slice(1).join('link=') : loc));
        return /^https?:/.test(d) ? [{ name: 'Instant Download', url: d }] : [];
      }
      if (text.indexOf('pixeldra') >= 0 || text.indexOf('pixelserver') >= 0 || text.indexOf('pixel server') >= 0 || link.indexOf('pixeldra') >= 0) {
        const f = pixelUrl(html, link); return f ? [{ name: 'Pixeldrain', url: f }] : [];
      }
      if (text.indexOf('s3 server') >= 0 || text.indexOf('mega server') >= 0 || text.indexOf('pdl') >= 0) { return [{ name: tx(btn), url: abs }]; }
      if (text.indexOf('download file') >= 0 || text.indexOf('download now') >= 0) { return [{ name: 'Download File', url: abs }]; }
      if (link.indexOf('fastdl.') >= 0 || link.indexOf('hubcdn.') >= 0) { return resolveFastDl(abs); }
    } catch (e) { /* skip this button */ }
    return [];
  };
  const hubStreams = async (doc, base, pageUrl, depth) => {
    const header = tx(q1(doc, 'div.card-header'));
    if (isArchive(header)) { return []; }
    const btns = qa(doc, 'a.btn, a[download]');
    const gen = btns.find(a => /generate/i.test(tx(a)));
    const gl = gen && (gen.getAttribute('href') || '').trim();
    if (gl && depth < 3) {
      try {
        const r = await fetchText(absU(gl, base), pageUrl);
        const nested = await hubStreams(BZ.html(r.body), base, pageUrl, depth + 1);
        if (nested.length) { return nested; }
      } catch (e) { /* ignore */ }
    }
    if (pageUrl.indexOf('/video/') >= 0 && depth < 3) {
      const inner = q1(doc, 'div.vd > center > a');
      const il = inner && inner.getAttribute('href');
      if (il) {
        try {
          const r = await fetchText(absU(il, base), base);
          const nested = await hubStreams(BZ.html(r.body), base, il, depth + 1);
          if (nested.length) { return nested; }
        } catch (e) { /* ignore */ }
      }
    }
    const html = doc.documentElement ? doc.documentElement.outerHTML : '';
    const got = [].concat.apply([], await Promise.all(btns.map(b => hubButton(b, base, html))));
    return got.filter((s, i) => got.findIndex(x => x.url === s.url) === i);
  };
  const vcloudLink = doc => {
    let script = '';
    for (const s of qa(doc, 'script')) { const t = s.textContent || ''; if (t.indexOf('url') >= 0) { script = t; break; } }
    if (script) {
      const m = script.match(/var\s+url\s*=\s*atob\s*\(\s*atob\s*\(\s*['"]([^'"]+)['"]\s*\)\s*\)/);
      if (m) { const d = b64d(b64d(m[1])); if (/^http/.test(d)) { return d; } }
      const p = script.match(/var\s+url\s*=\s*['"]([^'"]*)['"]/);
      if (p && /^http/.test(p[1])) { return p[1]; }
    }
    const a = q1(doc, 'div.card-body h2 a.btn[href]');
    const h = a && (a.getAttribute('href') || '').trim();
    return h && /^http/.test(h) ? h : '';
  };
  const resolveVCloud = async url => {
    try {
      const res = await fetchText(url, null);
      if (res.status < 200 || res.status >= 300) { return []; }
      const base = origin(res.url);
      const odoc = BZ.html(res.body);
      let link = '';
      const hopA = q1(odoc, 'div.main h4 a'), hop = hopA && (hopA.getAttribute('href') || '').trim();
      if (hop) {
        try { const hr = await fetchText(absU(hop, base), base); link = vcloudLink(BZ.html(hr.body)); } catch (e) { /* ignore */ }
      }
      if (!link) { link = vcloudLink(odoc); }
      if (!link && res.url.indexOf('/video/') >= 0) { const a = q1(odoc, 'div.vd > center > a'); link = (a && (a.getAttribute('href') || '').trim()) || ''; }
      if (!link) { return []; }
      const target = absU(link, base);
      if (!target) { return []; }
      const tr = await fetchText(target, base);
      const hub = await hubStreams(BZ.html(tr.body), origin(target), target, 0);
      if (hub.length) { return hub; }
      if (/drive\.google\.com|googleusercontent/.test(target)) { return [{ name: 'V-Cloud', url: target }]; }
      return [];
    } catch (e) { log('vcloud: ' + e.message); return []; }
  };
  const resolveVega = async url => {
    try {
      const pr = await fetchText(url, null);
      if (pr.status < 200 || pr.status >= 300) { return []; }
      const doc = BZ.html(pr.body);
      const token = url.split('/s/')[1] ? url.split('/s/')[1].split('?')[0].replace(/\/+$/, '') : '';
      if (!token) { return []; }
      const hit = qa(doc, 'a[href]').map(a => a.getAttribute('href') || '').find(h => h.indexOf('/d/') >= 0 || h.indexOf('/go/') >= 0);
      const vb = (hit && origin(absU(hit, url))) || 'https://one.vegadrive.me';
      const out = [];
      const [drop, pixel, buzz, tg] = await Promise.all(['skydrop', 'pixeldrain', 'buzzheavier', 'telegram'].map(s => redirectOf(vb + '/go/' + token + '/' + s, vb + '/')));
      if (drop && drop.indexOf('googleusercontent') >= 0 && !/\.zip/i.test(drop.split('/').pop())) { out.push({ name: 'V-Drive Vegadrop', url: drop }); }
      if (pixel && hostOf(pixel).indexOf('pixeldrain') >= 0) { const id = pixel.split('?')[0].split('#')[0].split('/').pop(); if (id) { out.push({ name: 'V-Drive Pixeldrain', url: 'https://pixeldrain.com/api/file/' + id }); } }
      if (buzz && buzz.indexOf('bzzhr.co') >= 0) {
        /* the share page is a web page, its download button answers with the file address in a header */
        let fu = '';
        try { const br = await wait(BZ.nat(buzz.replace(/\/+$/, '') + '/download', { method: 'GET', headers: { referer: buzz, 'HX-Request': 'true' }, ua: UA, redirect: 'manual' }), 12000, null); const l = br ? (hdr(br, 'hx-redirect') || hdr(br, 'location')) : ''; if (l) { fu = absU(l, buzz); } } catch (e) { /* keep the page link */ }
        if (fu) { out.push({ name: 'V-Drive Buzzheavier', url: fu }); } else { log('buzzheavier gave no file address, skipped'); }
      }
      if (tg && tg.indexOf('tgfiles') >= 0) { out.push({ name: 'V-Drive Telegram', url: tg }); }
      return out;
    } catch (e) { log('vegadrive: ' + e.message); return []; }
  };

  const FB = 'https://filebee.xyz/api';
  const fbPost = async (path, body) => {
    try {
      const r = await wait(BZ.get(FB + path, { method: 'POST', body: JSON.stringify(body), ua: UA, referer: 'https://filebee.xyz/', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'Origin': 'https://filebee.xyz' } }), 25000, { status: 0, body: '' });
      if (r.status < 200 || r.status >= 300) { return null; }
      const j = JSON.parse(String(r.body || '{}'));
      return j && j.status ? j.data : null;
    } catch (e) { return null; }
  };
  const resolveDotFlix = async share => {
    try {
      const r = await fetchText(share, 'https://new2.dotflix.shop/');
      const code = (r.body.match(/btoa\('([^']+)'\)/) || [])[1];
      if (!code) { return ''; }
      const obf = btoa(code).split('').reverse().join('');
      const rid = Array.from({ length: 13 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'.charAt(Math.floor(Math.random() * 36))).join('');
      const ts = String(Date.now());
      const x = await wait(BZ.get('https://dotflix.store/api/extract-download', { method: 'POST', body: JSON.stringify({ requestId: rid, timestamp: ts, data: obf }), ua: UA, referer: 'https://new2.dotflix.shop/', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Request-ID': rid, 'X-Timestamp': ts, 'Origin': 'https://new2.dotflix.shop' } }), 25000, { status: 0, body: '' });
      const j = JSON.parse(String(x.body || '{}'));
      return j.success && /^https?:/.test(j.downloadUrl || '') ? j.downloadUrl : '';
    } catch (e) { return ''; }
  };
  const resolveFilePress = async url => {
    const id = (url.match(/\/file\/([a-f0-9]{16,40})/) || [])[1];
    if (!id) { return []; }
    try {
      const ir = await fetchText(FB + '/file/get/' + id, 'https://filebee.xyz/');
      if (ir.status < 200 || ir.status >= 300) { return []; }
      let info = null; try { info = JSON.parse(ir.body).data; } catch (e) { /* ignore */ }
      if (!info || isArchive(info.name)) { return []; }
      const out = [];
      const dot = await fbPost('/file/downlaod/', { captchaValue: '', id, method: 'dotFlixDownlaod' });
      if (typeof dot === 'string' && /^https?:/.test(dot)) { const d = await resolveDotFlix(dot); if (d) { out.push({ name: 'FilePress Instant', url: d }); } }
      const tg = await fbPost('/file/downlaod/', { captchaValue: '', id, method: 'telegramDownload' });
      if (typeof tg === 'string' && /^https?:/.test(tg)) { out.push({ name: 'FilePress Telegram', url: tg }); }
      const idx = await fbPost('/file/downlaod/', { captchaValue: '', id, method: 'indexDownlaod' });
      if (typeof idx === 'string' && /^[a-f0-9]{16,40}$/.test(idx)) {
        const fin = await fbPost('/file/downlaod2/', { captchaValue: '', id: idx, method: 'indexDownlaod' });
        const link = typeof fin === 'string' ? fin : (Array.isArray(fin) ? fin.find(x => /^https?:/.test(x)) : '');
        if (link && /^https?:/.test(link)) {
          const pr = await wait(BZ.nat(link, { method: 'GET', headers: { referer: 'https://filebee.xyz/', range: 'bytes=0-1023' }, ua: UA }), 15000, null);
          if (pr && pr.status >= 200 && pr.status < 300) { out.push({ name: 'FilePress Direct', url: link }); }
        }
      }
      return out;
    } catch (e) { log('filepress: ' + e.message); return []; }
  };
  const resolves = h => /fastdl\.|hubcdn\.|mcloud\.|vcloud\.|vegadrive\.|m-drive\.|filebee\.|filepress\.|fpgo\./.test(h);
  const resolveOne = h => {
    if (/fastdl\.|hubcdn\./.test(h)) { return resolveFastDl(h); }
    if (/mcloud\.|vcloud\./.test(h)) { return resolveVCloud(h); }
    if (/vegadrive\.|m-drive\./.test(h)) { return resolveVega(h); }
    return resolveFilePress(h);
  };

  const field = (entry, name) => {
    const li = qa(entry, 'div.mfx-info-box li').find(x => tx(x).toLowerCase().indexOf(name.toLowerCase()) >= 0);
    return li ? tx(li).replace(new RegExp(name + ':\\s*', 'i'), '').trim() : '';
  };
  const SEP = '@@';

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
    id: 'themoviesflix',
    name: 'TheMoviesFlix',
    version: 13,
    base: FALLBACK[0],
    test: 'avengers',

    async home() {
      const got = await Promise.all(ROWS.map(async r => {
        try { return { title: r[0], items: cards(await page(rowPath(r[1], 1))), next: async n => cards(await page(rowPath(r[1], n))) }; } catch (e) { log(r[0] + ': ' + e.message); return { title: r[0], items: [] }; }
      }));
      const rows = got.filter(r => r.items.length);
      log('home rows: ' + rows.map(r => r.title + ' (' + r.items.length + ')').join(', '));
      return { rows };
    },

    async search(qy, pg) {
      const n = Number(pg) || 1;
      const list = cards(await page((n > 1 ? '/page/' + n + '/' : '/') + '?s=' + encodeURIComponent(qy)));
      log('search "' + qy + '": ' + list.length + ' results');
      return list;
    },

    async details(id) {
      const url = id;
      const html = await page(url);
      const d = BZ.html(html);
      const entry = q1(d, 'div.entry-content');
      if (!entry) { throw new Error('This page has no download section.'); }
      const titleRaw = tx(q1(d, 'h2.mfx-main-title')) || tx(q1(d, 'h1.entry-title')) || tx(q1(d, 'title'));
      const title = cleanTitle(titleRaw);
      const pageTitle = tx(q1(d, 'title'));
      const og = q1(d, 'meta[property="og:image"]');
      const poster = (og && og.getAttribute('content')) || '';
      const description = tx(q1(entry, 'div.mfx-plot-box'));
      const genres = field(entry, 'Genres').split(',').map(x => x.trim()).filter(Boolean);
      const groups = [];
      qa(entry, 'div.mfx-download-group').forEach(div => {
        const label = tx(q1(div, 'h3'));
        if (/\b(zip|rar|7z|batch)\b/i.test(label)) { return; }
        qa(div, 'a[href]').forEach(a => {
          const t = tx(a), h = (a.getAttribute('href') || '').trim();
          if (!/^https?:/.test(h) || /batch|zip|\b(rar|7z)\b/i.test(t) || groups.some(g => g.url === h)) { return; }
          groups.push({ label, url: h });
        });
      });
      const all = titleRaw + ' ' + pageTitle + ' ' + url + ' ' + groups.map(g => g.label).join(' ');
      const isSeries = /Season|Series|TV Show|Episode/i.test(all) || /\bS\d{1,2}\b/i.test(all);
      log('details: ' + title + ', ' + groups.length + ' download groups, ' + (isSeries ? 'series' : 'movie'));
      const base = { title, poster, description, genres };
      if (!groups.length) { throw new Error('No download links found on this page.'); }
      if (!isSeries) { return Object.assign(base, { episodes: [{ id: 'M' + SEP + groups.map(g => g.url).join(SEP), number: '1', title: title || 'Movie' }] }); }
      const seasons = {};
      groups.forEach(g => {
        const m = g.label.match(/Season\s*(\d+)/i) || g.label.match(/\bS(\d+)\b/i);
        const sn = m ? Number(m[1]) : 1;
        (seasons[sn] = seasons[sn] || []).push(g);
      });
      const eps = [], keys = Object.keys(seasons).map(Number).sort((a, b) => a - b), multi = keys.length > 1;
      for (const sn of keys) {
        const gs = seasons[sn];
        const pages = await Promise.all(gs.map(g => drivePage(g.url).catch(() => null)));
        const nums = {};
        pages.forEach(p => { if (p) { Object.keys(p.episodes).forEach(k => { nums[k] = 1; }); } });
        Object.keys(nums).map(Number).sort((a, b) => a - b).forEach(n => {
          eps.push({ id: 'E' + SEP + gs.map(g => g.url).join(SEP) + SEP + sn + SEP + n, number: multi ? 'S' + sn + 'E' + n : String(n), title: 'Episode ' + n });
        });
      }
      log('episodes: ' + eps.length);
      if (!eps.length) { throw new Error('No episodes were found behind the download pages.'); }
      return Object.assign(base, { episodes: eps });
    },

    async streams(epId) {
      const parts = String(epId).split(SEP), kind = parts.shift();
      let ep = null, drives;
      if (kind === 'E') { ep = Number(parts.pop()); parts.pop(); drives = parts; } else { drives = parts; }
      drives = drives.filter(Boolean);
      const out = [], seenUrl = {};
      await Promise.all(drives.map(async du => {
        const p = await drivePage(du).catch(() => null);
        if (!p) { log('drive page failed: ' + hostOf(du)); return; }
        const hrefs = ep != null ? (p.episodes[ep] || []) : p.links;
        log('drive ' + hostOf(du) + ': ' + hrefs.length + ' links' + (p.quality ? ', ' + p.quality + 'p' : '') + (p.info ? ', ' + p.info : ''));
        await Promise.all(hrefs.filter((h, i) => hrefs.indexOf(h) === i && resolves(h)).map(async h => {
          const got = await resolveOne(h);
          log('  ' + hostOf(h) + ' -> ' + got.length + ' streams');
          got.forEach(s => {
            if (seenUrl[s.url]) { return; } seenUrl[s.url] = 1;
            /* the same server keeps one name for every quality, so the player lists 480p, 720p and 1080p in its Quality menu (size and codec stay out of the name) */
            const lg = ((p.info || '').match(/hindi|english|tamil|telugu|malayalam|kannada|bengali|punjabi|dual audio|multi audio/gi) || []).map(x => x.toLowerCase()).filter((x, i, l) => l.indexOf(x) === i).map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(' ');
            const nm = clean(s.name + (lg ? ' ' + lg : ''));
            out.push({ name: nm, url: s.url, type: 'mp4', quality: p.quality ? p.quality + 'p' : 'Auto', headers: Object.assign({ ua: UA }, s.headers || {}) });
          });
        }));
      }));
      /* ask each file for its first bytes, a link that answers with an error or a web page is dropped before it reaches the player */
      const live = [];
      await Promise.all(out.map(async st => {
        let code = 0, ct = '';
        try {
          const r = await wait(BZ.nat(st.url, { method: 'GET', headers: Object.assign({ range: 'bytes=0-1023' }, st.headers.referer ? { referer: st.headers.referer } : {}), ua: UA }), 9000, null);
          if (r) { code = r.status; ct = hdr(r, 'content-type'); }
        } catch (e) { /* unknown */ }
        const ok = code === 200 || code === 206;
        const page = /text\/html|application\/json/i.test(ct);
        log('  check ' + st.name.slice(0, 40) + ' ' + st.quality + ' -> ' + (code || 'no answer') + (ct ? ' ' + ct.split(';')[0] : '') + (ok && !page ? ' ok' : ' dropped'));
        if (ok && !page) { live.push(st); }
      }));
      out.length = 0; Array.prototype.push.apply(out, live);
      out.sort((a, b) => (parseInt(b.quality, 10) || 0) - (parseInt(a.quality, 10) || 0));
      log('streams ready: ' + out.length);
      if (!out.length) { throw new Error('No playable link was found (the file hosts may be blocking this phone).'); }
      return out;
    }
  }, 'themoviesflix'));
})();
