/* MoviesDrive plugin for BlooBZ (Hindi dubbed, dual audio and English movies and series).
   BlooBZ.
   Not tested against the live site yet: the test log shows every step, send it back if something fails. */
(() => {
  /*DL-START*/
/* File-host helper shared by the movie plugins: opens HubCloud, GDFlix and Driveleech style download pages and gives back direct file links.
   Every helper returns [{ server, url, file, size, q, headers }]. Nothing here throws; a step that fails is logged and skipped. */
const DL = (() => {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const log = m => { try { BZ.log(String(m)); } catch (e) { /* ignore */ } };
  const wait = (p, ms, dflt) => Promise.race([p, new Promise(res => setTimeout(() => res(dflt), ms))]);
  const tx = e => ((e && e.textContent) || '').replace(/\s+/g, ' ').trim();
  const q1 = (d, s) => { try { return d.querySelector(s); } catch (e) { return null; } };
  const qa = (d, s) => { try { return [].slice.call(d.querySelectorAll(s)); } catch (e) { return []; } };
  const origin = u => { try { return new URL(u).origin; } catch (e) { return ''; } };
  const hostOf = u => { try { return new URL(u).host.toLowerCase(); } catch (e) { return ''; } };
  const absU = (l, base) => { l = String(l || '').trim(); if (!l) { return ''; } if (/^https?:/i.test(l)) { return l; } try { return new URL(l, base).href; } catch (e) { return ''; } };
  const hdr = (r, k) => {
    const h = (r && r.headers) || {}; k = k.toLowerCase();
    for (const n in h) { if (n.toLowerCase() === k) { const v = h[n]; return String(Array.isArray(v) ? v[0] : v || '').trim(); } }
    return '';
  };
  const hdrAll = (r, k) => {
    const h = (r && r.headers) || {}; k = k.toLowerCase(); const out = [];
    for (const n in h) { if (n.toLowerCase() === k) { [].concat(h[n]).forEach(v => out.push(String(v))); } }
    return out;
  };
  const quality = s => {
    s = String(s || ''); const m = s.match(/(\d{3,4})\s*[pP]/); if (m) { return Number(m[1]); }
    const l = s.toLowerCase(); return l.indexOf('8k') >= 0 ? 4320 : l.indexOf('4k') >= 0 ? 2160 : l.indexOf('2k') >= 0 ? 1440 : 0;
  };
  const BH = ref => ({
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Site': ref ? 'same-origin' : 'none', 'Sec-Fetch-User': '?1', 'Upgrade-Insecure-Requests': '1'
  });
  const blocked = t => /challenge-platform|Just a moment/i.test(t);

  /* one page: from the phone first (a site may block servers), then through the BlooBZ server */
  const JAR = {}, BRW = {}, PROT = {};
  const ckOf = url => { const o = origin(url); if (!JAR[o]) { try { const j = JSON.parse(localStorage.getItem('jar_' + o) || 'null'); if (j && Date.now() - j.t < 1800000) { JAR[o] = j.c; } } catch (e) { /* none */ } } return JAR[o] || ''; };
  const fetchText = async (url, ref, extra) => {
    extra = extra || {};
    if (ckOf(url) && !(extra.headers && (extra.headers.cookie || extra.headers.Cookie))) { extra = Object.assign({}, extra, { headers: Object.assign({}, extra.headers || {}, { Cookie: ckOf(url) }) }); }
    const o0 = origin(url);
    /* a site that already showed a protection page (or did not answer at all) goes straight to the hidden browser */
    const out = PROT[o0] && !extra.noBrowse && typeof BZ.browse === 'function' ? { status: 0, body: '' } : await fetchText0(url, ref, extra);
    const bad = blocked(out.body) || out.status === 0 || out.status === 403 || out.status === 503;
    if (!bad || extra.noBrowse || typeof BZ.browse !== 'function') { return out; }
    PROT[o0] = 1;
    /* the hidden browser passes the protection page; one at a time per site, its cookie is kept for the next requests */
    const o = origin(url);
    const browse1 = async u => {
      try {
        log('opening ' + hostOf(u) + ' in the hidden browser');
        const r = await BZ.browse(u, { until: 'load', timeout: 25000, ua: UA });
        const html = String((r && r.html) || '');
        const ck = ((r && r.cookies) || []).map(c => c.name + '=' + c.value).join('; ');
        if (ck) { JAR[o] = ck; try { localStorage.setItem('jar_' + o, JSON.stringify({ c: ck, t: Date.now() })); } catch (e) { /* ignore */ } }
        log('hidden browser: ' + (html ? html.length + ' chars' + (blocked(html) ? ', still a protection page' : '') : 'no page') + ', cookie ' + (ck ? 'kept' : 'none'));
        return html && !blocked(html) ? { status: 200, body: html, url: u, headers: {}, via: 'browser' } : null;
      } catch (e) { log('browser: ' + e.message); return null; }
    };
    /* one browser at a time per site; after the first pass its cookie is tried on the phone/server for the other pages */
    const prev = BRW[o] || Promise.resolve();
    const mine = prev.then(async () => {
      if (JAR[o]) { const again = await fetchText0(url, ref, Object.assign({}, extra, { headers: Object.assign({}, extra.headers || {}, { Cookie: JAR[o] }) })); log('cookie retry -> ' + again.status + (blocked(again.body) ? ' (protection page)' : ' ok')); if (!blocked(again.body)) { return again; } }
      return (await browse1(url)) || out;
    });
    BRW[o] = mine.catch(() => null);
    return mine;
  };
  const fetchText0 = async (url, ref, extra) => {
    extra = extra || {};
    const rf = ref || '';
    let first = null;
    if (typeof BZ.nat === 'function') {
      try {
        const r = await wait(BZ.nat(url, { method: 'GET', headers: Object.assign({ referer: rf || origin(url) + '/' }, BH(rf), extra.headers || {}), ua: UA }), 15000, null);
        if (r && r.status) {
          first = { status: r.status, body: String(r.body || ''), url, headers: r.headers, via: 'phone' };
          if ((r.status < 400 || r.status === 404) && !blocked(first.body)) { return first; }
        }
      } catch (e) { /* fall back */ }
    }
    const hh = extra.headers || {}, ck = hh.cookie || hh.Cookie || '';
    const r = await wait(BZ.get(url, { referer: rf || origin(url) + '/', ua: UA, cookie: ck || undefined }), 25000, { status: 0, body: '' });
    const sv = { status: r.status, body: String(r.body || ''), url, headers: r.headers, via: 'server' };
    if (first && !(sv.status >= 200 && sv.status < 300) || (first && blocked(sv.body) && !blocked(first.body))) { return first; }
    return sv;
  };
  /* any request from the phone (form posts, redirects kept by hand) */
  const natReq = async (url, o) => {
    o = o || {};
    try {
      const r = await wait(BZ.nat(url, { method: o.method || 'GET', headers: Object.assign({}, o.headers || {}), body: o.body, redirect: o.redirect, ua: UA }), 20000, null);
      return r ? { status: r.status || 0, body: String(r.body || ''), headers: r.headers || {}, url } : { status: 0, body: '', headers: {}, url };
    } catch (e) { return { status: 0, body: '', headers: {}, url }; }
  };
  const form = o => Object.keys(o).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(o[k])).join('&');
  const locOf = async (url, ref, extra) => {
    const r = await natReq(url, { redirect: 'manual', headers: Object.assign({ referer: ref || '' }, extra || {}) });
    return { r, loc: hdr(r, 'location') };
  };
  /* follow redirects by hand, give back the last address */
  const finalOf = async (url, ref, hops) => {
    let cur = url;
    for (let i = 0; i < (hops || 6); i++) {
      const { loc } = await locOf(cur, ref);
      if (!loc) { return cur; }
      cur = absU(loc, cur); if (!cur) { return null; }
    }
    return cur;
  };
  const doc = async (url, ref) => { const r = await fetchText(url, ref); if (r.status < 200 || r.status >= 300 || blocked(r.body)) { log('page ' + hostOf(url) + ' -> ' + r.status + (blocked(r.body) ? ' (protection page)' : '')); return null; } return { d: BZ.html(r.body), body: r.body, status: r.status }; };
  const pixel = (html, btn) => {
    const pxl = (String(html).match(/var\s+pxl\s*=\s*["']([^"']+)["']/) || [])[1];
    const link = pxl && /^https?:/.test(pxl) ? pxl : btn;
    if (!/^https?:/.test(link || '')) { return ''; }
    return /download/i.test(link) ? link : origin(link) + '/api/file/' + link.split('/').pop().split('?')[0] + '?download';
  };

  /* ---- HubCloud ---- */
  const hubcloud = async url => {
    const out = [];
    try {
      const base = origin(url);
      const r = await fetchText(url, null);
      let link = '';
      if (/\/video\//.test(url)) { const a = q1(BZ.html(r.body), 'div.vd > center > a'); link = a ? (a.getAttribute('href') || '') : ''; }
      else { link = (r.body.match(/var url = '([^']*)'/) || [])[1] || ''; }
      if (!link) { log('hubcloud: no next link (' + r.status + ')'); return out; }
      if (!/^https:\/\//.test(link)) { link = base + link; }
      const p = await doc(link, url); if (!p) { return out; }
      const header = tx(q1(p.d, 'div.card-header')), size = tx(q1(p.d, 'i#size')), q = quality(header);
      const add = (u, server) => { if (/^https?:/.test(u || '')) { out.push({ server: 'HubCloud' + server, url: u, file: header, size, q }); } };
      for (const a of qa(p.d, 'h2 a.btn')) {
        const l = a.getAttribute('href') || '', t = tx(a);
        try {
          if (/FSL Server/.test(t)) { add(l, ' FSL'); }
          else if (/FSLv2/.test(t)) { add(l, ' FSLv2'); }
          else if (/Mega Server/.test(t)) { add(l, ' Mega'); }
          else if (/Download File/.test(t)) { add(l, ''); }
          else if (/BuzzServer/.test(t)) {
            const x = await natReq(l + '/download', { redirect: 'manual', headers: { referer: l } });
            const d = hdr(x, 'hx-redirect'); if (d) { add(/^https?:/.test(d) ? d : origin(l) + d, ' Buzz'); }
          }
          else if (/pixeldra/.test(l)) { add(pixel(p.body, l), ' Pixeldrain'); }
          else if (/Server : 10Gbps/.test(t)) {
            let f = await finalOf(l, ''); if (f && f.indexOf('link=') >= 0) { f = f.split('link=')[1]; }
            add(f, ' 10Gbps');
          }
        } catch (e) { log('hubcloud button: ' + e.message); }
      }
    } catch (e) { log('hubcloud: ' + e.message); }
    return out;
  };

  /* ---- GDFlix ---- */
  const gdflix = async url => {
    const out = [];
    try {
      const base = origin(url);
      const p = await doc(url, null); if (!p) { return out; }
      const li = key => { const e = qa(p.d, 'ul > li.list-group-item').filter(x => tx(x).indexOf(key) >= 0)[0]; return e ? tx(e).replace(new RegExp('^.*?' + key + '\\s*:\\s*'), '') : ''; };
      const file = li('Name'), size = li('Size'), q = quality(file);
      const add = (u, server) => { if (/^https?:/.test(u || '')) { out.push({ server: 'GDFlix' + server, url: u, file, size, q }); } };
      for (const a of qa(p.d, 'div.text-center a')) {
        const t = tx(a), l = absU(a.getAttribute('href') || '', base);
        try {
          if (/FSL V2/.test(t)) { add(l, ' FSLv2'); }
          else if (/DIRECT DL|DIRECT SERVER/.test(t)) { add(l, ' Direct'); }
          else if (/CLOUD DOWNLOAD \[R2\]/.test(t)) { add(l, ' Cloud'); }
          else if (/FAST CLOUD/.test(t)) {
            const q2 = await doc(l, url); const x = q2 && q1(q2.d, 'div.card-body a'); if (x) { add(absU(x.getAttribute('href'), l), ' Fast Cloud'); }
          }
          else if (/pixeldra/.test(l)) { add(pixel('', l), ' Pixeldrain'); }
          else if (/Instant DL/.test(t)) { const { loc } = await locOf(l, url); const u = (loc || '').split('url=')[1]; if (u) { add(decodeURIComponent(u), ' Instant'); } }
        } catch (e) { log('gdflix button: ' + e.message); }
      }
      /* backup links */
      try {
        const wf = url.replace('file', 'wfile'); let n = 0;
        for (const t of ['1', '2']) {
          const q2 = await doc(wf + '?type=' + t, url); if (!q2) { continue; }
          for (const a of qa(q2.d, 'a.btn-success')) { if (n++ >= 3) { break; } const f = await finalOf(a.getAttribute('href') || '', ''); add(f, ' CF'); }
        }
      } catch (e) { /* optional */ }
    } catch (e) { log('gdflix: ' + e.message); }
    return out;
  };

  /* ---- Driveleech / Driveseed ---- */
  const resumeBot = async url => {
    const r = await natReq(url, {});
    const ck = hdrAll(r, 'set-cookie').map(s => s.split(';')[0]).filter(s => /PHPSESSID/.test(s))[0] || '';
    const token = (r.body.match(/formData\.append\('token', '([a-f0-9]+)'\)/) || [])[1];
    const path = (r.body.match(/fetch\('\/download\?id=([a-zA-Z0-9/+]+)'/) || [])[1];
    if (!token || !path) { return ''; }
    const base = url.split('/download')[0];
    const x = await natReq(base + '/download?id=' + path, { method: 'POST', body: form({ token }), headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: '*/*', Origin: base, 'Sec-Fetch-Site': 'same-origin', referer: url, cookie: ck } });
    try { return JSON.parse(x.body).url || ''; } catch (e) { return ''; }
  };
  const driveleech = async url => {
    const out = [];
    try {
      const base = origin(url);
      let p;
      if (/r\?key=/.test(url)) {
        const r = await fetchText(url, null);
        const t = (r.body.match(/replace\("([^"]+)"\)/) || [])[1] || '';
        p = await doc(base + t, url);
      } else { p = await doc(url, null); }
      if (!p) { return out; }
      const li = key => { const e = qa(p.d, 'ul > li.list-group-item').filter(x => tx(x).indexOf(key) >= 0)[0]; return e ? tx(e).replace(new RegExp('^.*?' + key + '\\s*:\\s*'), '') : ''; };
      const file = li('Name'), size = li('Size'), q = quality(file);
      const add = (u, server) => { if (/^https?:/.test(u || '')) { out.push({ server: 'Driveleech' + server, url: u, file, size, q }); } };
      for (const a of qa(p.d, 'div.text-center > a')) {
        const t = tx(a), h = a.getAttribute('href') || '';
        try {
          if (/Cloud Download/.test(t)) { add(h, ' Cloud'); }
          else if (/Instant Download/.test(t)) { const { loc } = await locOf(h, url); const u = (loc || '').split('?url=')[1]; if (u) { add(decodeURIComponent(u), ' Instant'); } }
          else if (/Resume Worker Bot/.test(t)) { add(await resumeBot(h), ' ResumeBot'); }
          else if (/Direct Links/.test(t)) {
            let n = 0;
            for (const ty of ['1', '2']) { const q2 = await doc(base + h + '?type=' + ty, url); if (q2) { qa(q2.d, 'a.btn-success').forEach(x => { if (n++ < 3) { add(x.getAttribute('href'), ' CF'); } }); } }
          }
          else if (/Resume Cloud/.test(t)) { const q2 = await doc(base + h, url); const x = q2 && q1(q2.d, 'a.btn-success'); if (x) { add(x.getAttribute('href'), ' ResumeCloud'); } }
        } catch (e) { log('driveleech button: ' + e.message); }
      }
    } catch (e) { log('driveleech: ' + e.message); }
    return out;
  };

  /* the "unblocked" gate: three small forms, then the file page address */
  const bypass = async url => {
    try {
      const host = origin(url);
      const f = d => { const fm = q1(d, 'form#landing'); const data = {}; if (fm) { qa(fm, 'input').forEach(i => { const n = i.getAttribute('name'); if (n) { data[n] = i.getAttribute('value') || ''; } }); } return { action: fm ? (fm.getAttribute('action') || '') : '', data }; };
      let r = await fetchText(url, null), s = f(BZ.html(r.body));
      for (let i = 0; i < 2; i++) {
        if (!s.action) { log('bypass: no form at step ' + (i + 1)); return null; }
        r = await natReq(s.action, { method: 'POST', body: form(s.data), headers: { 'Content-Type': 'application/x-www-form-urlencoded', referer: host + '/' } });
        const next = f(BZ.html(r.body));
        if (i === 1) { s = { action: next.action, data: s.data, body: r.body }; } else { s = next; }
      }
      const tok = (s.body.match(/\?go=([^"']+)["']/) || [])[1];
      if (!tok) { log('bypass: no go token'); return null; }
      const g = await fetchText(host + '/?go=' + tok, null, { headers: { cookie: tok + '=' + (s.data._wp_http2 || '') } });
      const dest = (g.body.match(/http-equiv=["']refresh["'][^>]*content=["'][^"']*url=([^"']+)["']/i) || [])[1];
      if (!dest) { log('bypass: no redirect page'); return null; }
      const t = await fetchText(dest, null);
      const path = (t.body.match(/replace\("([^"]+)"\)/) || [])[1];
      if (!path || path === '/404') { return null; }
      return absU(path, origin(dest));
    } catch (e) { log('bypass: ' + e.message); return null; }
  };

  /* the current address of a site, from the shared address list kept online */
  const ADDR = ['https://raw.githubusercontent.com/', 'Saurabh', 'Kaperwan/Utils/refs/heads/main/urls.json'].join('');
  let addrMem = null;
  const remoteDomain = async key => {
    try {
      if (!addrMem) { const r = await wait(BZ.get(ADDR, { ua: UA }), 7000, { body: '' }); addrMem = JSON.parse(String(r.body || '{}')); }
      const v = addrMem && addrMem[key];
      return v && /^https?:/.test(v) ? String(v).replace(/\/+$/, '') : '';
    } catch (e) { addrMem = {}; return ''; }
  };
  /* find the address that answers: the one remembered from last time first, then every candidate at once (first good answer wins) */
  const pickDomain = async (key, cands, extraFirst, valid) => {
    const ok = async c => {
      const r = await wait(fetchText(c + "/", null, { noBrowse: true }), 22000, { status: 0, body: '' });
      const bl = blocked(r.body);
      log('site ' + c + ' -> ' + r.status + (bl ? ' (protection page)' : ''));
      if (r.status >= 200 && r.status < 300 && !bl && (!valid || valid.test(r.body))) { return 2; }
      return bl && r.status > 0 ? 1 : 0;
    };
    let saved = ''; try { saved = localStorage.getItem('dom_' + key) || ''; } catch (e) { /* none */ }
    const list = [].concat(extraFirst || [], cands).filter((c, i, l) => c && l.indexOf(c) === i);
    if (saved && await ok(saved) === 2) { return saved; }
    let prot = '';
    const win = await new Promise(res => {
      let left = list.length; if (!left) { res(''); return; }
      list.forEach(c => { ok(c).then(g => { if (g === 2) { res(c); } else if (g === 1 && !prot) { prot = c; } }, () => { /* next */ }).then(() => { if (--left === 0) { res(prot); } }); });
    });
    if (win && win !== prot) { try { localStorage.setItem('dom_' + key, win); } catch (e) { /* ignore */ } }
    return win || (valid ? '' : list[0]);
  };

  const supports = h => /hubcloud|vcloud|hubcdn|gdflix|gdlink|driveseed|driveleech/i.test(h);
  /* these file hosts change address often: use the current one from the address list when it differs */
  const fresh = async url => {
    try {
      const h = hostOf(url), key = /hubcloud/.test(h) ? 'hubcloud' : /vcloud/.test(h) ? 'vcloud' : /gdflix|gdlink/.test(h) ? 'gdflix' : '';
      if (!key) { return url; }
      const cur = await remoteDomain(key);
      if (cur && origin(url) !== cur) { log('  ' + key + ' address: ' + hostOf(url) + ' -> ' + hostOf(cur)); return cur + url.slice(origin(url).length); }
    } catch (e) { /* keep */ }
    return url;
  };
  const resolve = async url0 => {
    const url = await fresh(url0);
    const h = hostOf(url);
    if (/hubcloud|vcloud|hubcdn/.test(h)) { return hubcloud(url); }
    if (/gdflix|gdlink/.test(h)) { return gdflix(url); }
    if (/driveseed|driveleech/.test(h)) { return driveleech(url); }
    return [];
  };

  /* ask each file for its first bytes: a link that answers with an error or a web page is dropped before it reaches the player */
  const probe = async list => {
    const live = [];
    await Promise.all(list.map(async st => {
      let code = 0, ct = '';
      try {
        const r = await wait(BZ.nat(st.url, { method: 'GET', headers: Object.assign({ range: 'bytes=0-1023' }, st.headers && st.headers.referer ? { referer: st.headers.referer } : {}), ua: UA }), 9000, null);
        if (r) { code = r.status; ct = hdr(r, 'content-type'); }
      } catch (e) { /* unknown */ }
      const ok = (code === 200 || code === 206) && !/text\/html|application\/json/i.test(ct);
      log('  check ' + st.name.slice(0, 40) + ' ' + st.quality + ' -> ' + (code || 'no answer') + (ct ? ' ' + ct.split(';')[0] : '') + (ok ? ' ok' : ' dropped'));
      if (ok) { live.push(st); }
    }));
    return live;
  };
  /* turn host results into player servers: one name per server, the quality in its own field */
  const toStreams = (res, lang) => res.map(s => ({
    name: String(s.server + (s.lang ? ' ' + s.lang : (lang ? ' ' + lang : ''))).replace(/[|~,^]/g, ' ').replace(/\s+/g, ' ').trim(),
    url: s.url, type: 'mp4', quality: s.q ? s.q + 'p' : 'Auto', headers: { ua: UA }
  }));
  const langs = s => ((String(s || '').match(/hindi|english|tamil|telugu|malayalam|kannada|bengali|punjabi|dual audio|multi audio/gi) || []).map(x => x.toLowerCase()).filter((x, i, l) => l.indexOf(x) === i).map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(' '));

  return { UA, pickDomain, remoteDomain, log, wait, tx, q1, qa, origin, hostOf, absU, fetchText, natReq, doc, blocked, hubcloud, gdflix, driveleech, bypass, supports, resolve, probe, toStreams, langs, quality };
})();
/*DL-END*/
  const { tx, q1, qa, log, wait, origin, absU, fetchText } = DL;
  const FALLBACK = ['https://new7.moviesdrive.cyou', 'https://new5.moviesdrive.cyou', 'https://new4.moviesdrive.cyou', 'https://new1.moviesdrive.cyou', 'https://new5.moviesdrive.christmas', 'https://moviesdrive.forum'];
  const FIREBASE = ['https://cloud', 'streampluginhelper-default-rtdb.firebaseio.com/.json'].join('');
  const SEP = '@@';
  const cleanTitle = s => String(s || '').replace(/^\s*Download\s+/i, '').replace(/\s+/g, ' ').trim();

  let ACTIVE = '', DP = null;
  const domain = () => (DP = DP || domain0());
  const domain0 = async () => {
    if (ACTIVE) { return ACTIVE; }
    /* an address typed in Settings > MoviesDrive > Settings always wins */
    try {
      let u = String(BZ.pref('moviesdrive', 'domain', '') || BZ.pref('moviesdrive', 'server', '') || '').trim().replace(/\/+$/, '');
      if (u) { if (!/^https?:/i.test(u)) { u = 'https://' + u; } log('using the address from Settings: ' + u); ACTIVE = u; return ACTIVE; }
    } catch (e) { /* no setting */ }
    const first = [];
    try {
      const r = await wait((typeof BZ.nat === 'function' ? BZ.nat(FIREBASE, { method: 'GET', headers: {}, ua: DL.UA }) : BZ.get(FIREBASE, { ua: DL.UA })), 6000, { body: '' });
      const j = JSON.parse(String(r.body || '{}'));
      const v = j.moviesdrive || j.moviesdrive_url;
      if (v && typeof v === 'string') { first.push(v.replace(/\/+$/, '')); }
    } catch (e) { /* no helper */ }
    try { const rd = await DL.remoteDomain('moviesdrive'); if (rd) { first.push(rd); DL.log('address list says ' + rd); } } catch (e) { /* none */ }
    ACTIVE = await DL.pickDomain('moviesdrive', FALLBACK, first);
    return ACTIVE;
  };
  const page = async path => {
    const d = await domain();
    const url = /^https?:/.test(path) ? path : d + path;
    const r = await fetchText(url, d + '/');
    if (r.status < 200 || r.status >= 300) { throw new Error('Site answered ' + r.status + (r.status === 403 || r.status === 503 ? ' (blocked by protection page)' : '')); }
    if (DL.blocked(r.body)) { throw new Error('Site shows a protection page'); }
    return r.body;
  };

  const ROWS = [['Latest', '/page/'], ['Prime Video', '/category/amzn-prime-video/page/'], ['Netflix', '/category/netflix/page/'], ['Hotstar', '/category/hotstar/page/'], ['Anime', '/category/anime/page/'], ['K-Drama', '/category/k-drama/page/']];
  const cards = html => {
    const d = BZ.html(html), out = [], seen = {}, org = ACTIVE || FALLBACK[0];
    let list = qa(d, '#moviesGridMain > a');
    if (!list.length) {
      /* the page layout changed: any link that holds a picture and leads to a title page */
      list = qa(d, 'a[href]').filter(a => { if (!q1(a, 'img')) { return false; } try { const u = new URL(a.getAttribute('href'), org); return u.origin === origin(org) && u.pathname.length > 3 && !/^\/(page|category|tag|genre|search|wp-|\?)/.test(u.pathname); } catch (e) { return false; } });
    }
    list.forEach(a => {
      const href = a.getAttribute('href') || '', im = q1(a, 'img');
      const title = cleanTitle(tx(q1(a, 'p')) || tx(q1(a, 'h1, h2, h3, h4, h5')) || (im && im.getAttribute('alt')) || a.getAttribute('title') || '');
      if (!href || !title || seen[href]) { return; } seen[href] = 1;
      let id; try { const u = new URL(href, org); id = u.pathname + u.search; } catch (e) { return; }
      out.push({ id, title, poster: im ? absU(im.getAttribute('src') || im.getAttribute('data-src') || '', org) : '', badge: '' });
    });
    if (!out.length) { log('no cards found; page has ' + qa(d, 'a[href]').length + ' links, starts: ' + String(html).slice(0, 160).replace(/\s+/g, ' ')); }
    return out;
  };
  const row = async (p, n) => cards(await page(p + n));

  /* the download buttons on a page that open a link page of their own */
  const epsFromPage = html => {
    /* episode pages list "Ep01" labels followed by host buttons; a page without labels is read link by link */
    const d = BZ.html(html), list = [];
    const spans = qa(d, 'span').filter(s => /Ep/i.test(tx(s)) && /Ep\s*\d/i.test(s.outerHTML || ''));
    if (spans.length) {
      let e = 1;
      spans.forEach(sp => {
        const m = /Ep\s*(\d{1,3})/i.exec(sp.outerHTML || ''); if (m) { e = Number(m[1]); }
        let h = sp.parentElement && sp.parentElement.nextElementSibling; const links = [];
        while (h && /hubcloud|gdflix|gdlink/i.test(tx(h))) { const a = q1(h, 'a'); if (a && a.getAttribute('href')) { links.push(a.getAttribute('href')); } h = h.nextElementSibling; }
        if (links.length) { list.push({ e, links }); }
        e++;
      });
    } else {
      let e = 1;
      qa(d, 'a').filter(a => /hubcloud|gdflix/i.test(tx(a))).forEach(a => { list.push({ e: e++, links: [a.getAttribute('href') || ''] }); });
    }
    return list;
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
  BZ.register(DOM.sections({
    id: 'moviesdrive',
    get settings() { return [{ key: 'server', label: 'Server', group: 'Connection', title: 'Server', type: 'choice', options: [{ v: '', label: 'Auto (try every address)' }].concat(FALLBACK.map(d => ({ v: d, label: d.replace(/^https?:\/\//, '') }))) }]; },
    name: 'MoviesDrive',
    version: 18,
    base: FALLBACK[0],
    test: 'avengers',

    async home() {
      const got = await Promise.all(ROWS.map(async r => {
        try { return { title: r[0], items: await row(r[1], 1), next: n => row(r[1], n) }; } catch (e) { log(r[0] + ': ' + e.message); return { title: r[0], items: [] }; }
      }));
      const rows = got.filter(r => r.items.length);
      log('home rows: ' + rows.map(r => r.title + ' (' + r.items.length + ')').join(', '));
      if (!rows.length) { throw new Error('MoviesDrive returned no rows.'); }
      return { rows };
    },

    async search(qy, pg) {
      const d = await domain();
      const r = await fetchText(d + '/search.php?q=' + encodeURIComponent(qy) + '&page=' + (Number(pg) || 1), d + '/');
      let j = null; try { j = JSON.parse(r.body); } catch (e) { log('search answer is not JSON (' + r.status + ')'); }
      let list = ((j && j.hits) || []).map(h => h.document).filter(x => x && x.permalink && x.post_title).map(x => ({ id: x.permalink.replace(/^https?:\/\/[^/]+/, ''), title: cleanTitle(x.post_title), poster: x.post_thumbnail || '', badge: '' }));
      if (!list.length && !j) { try { list = cards(await page((Number(pg) > 1 ? '/page/' + Number(pg) + '/' : '/') + '?s=' + encodeURIComponent(qy))); } catch (e) { log('search page: ' + e.message); } }
      log('search "' + qy + '": ' + list.length + ' results');
      return list;
    },

    async details(id) {
      const html = await page(id);
      const d = BZ.html(html);
      const title = cleanTitle(tx(q1(d, 'title')));
      const im = q1(d, 'main > p > img') || q1(d, 'meta[property="og:image"]');
      const poster = im ? (im.getAttribute('src') || im.getAttribute('content') || '') : '';
      const og = q1(d, 'meta[property="og:description"]');
      const description = (og && og.getAttribute('content')) || '';
      const isSeries = /Episode|Season\s*\d+|series/i.test(title);
      const buttons = qa(d, 'h5 > a').filter(a => !/zip/i.test(tx(a)) && a.getAttribute('href'));
      log('details: ' + title + ', ' + buttons.length + ' buttons, ' + (isSeries ? 'series' : 'movie'));
      if (!buttons.length) { throw new Error('No download links found on this page.'); }
      const base = { title, poster, description, genres: [] };
      if (!isSeries) {
        return Object.assign(base, { episodes: [{ id: 'M' + SEP + buttons.map(b => b.getAttribute('href')).join(SEP), number: '1', title: title || 'Movie' }] });
      }
      const map = {};
      await Promise.all(buttons.map(async b => {
        const label = tx(b.parentElement && b.parentElement.previousElementSibling);
        const sn = Number((/(?:Season |S)(\d+)/i.exec(label) || [])[1]) || 1;
        try {
          const html2 = await page(b.getAttribute('href'));
          epsFromPage(html2).forEach(x => { const k = sn + ':' + x.e; const o = map[k] = map[k] || { sn, e: x.e, links: [] }; x.links.forEach(l => { if (o.links.indexOf(l) < 0) { o.links.push(l); } }); });
        } catch (e) { log('season page: ' + e.message); }
      }));
      const eps = Object.keys(map).map(k => map[k]).sort((a, b) => a.sn - b.sn || a.e - b.e)
        .map(o => ({ id: 'E' + SEP + o.links.join(SEP), number: String(o.e), title: 'Episode ' + o.e, season: o.sn }));
      if (!eps.length) { throw new Error('No episodes were found on the season pages.'); }
      return Object.assign(base, { episodes: eps });
    },

    async streams(epId) {
      const parts = String(epId).split(SEP), kind = parts.shift();
      let links = parts.filter(Boolean);
      const found = [];
      if (kind === 'M') {
        /* a movie button opens a page with the host buttons */
        await Promise.all(links.map(async l => {
          try {
            const p = BZ.html(await page(l));
            qa(p, 'a').map(a => a.getAttribute('href') || '').filter(h => /hubcloud|gdflix|gdlink/i.test(h)).forEach(h => found.push(h));
          } catch (e) { log('movie page: ' + e.message); }
        }));
      } else { links.forEach(l => found.push(l)); }
      const uniq = found.filter((h, i) => found.indexOf(h) === i && DL.supports(h));
      log('host links: ' + uniq.length);
      const res = [];
      await Promise.all(uniq.map(async h => {
        const got = await DL.resolve(h);
        log('  ' + DL.hostOf(h) + ' -> ' + got.length + ' links');
        got.forEach(s => res.push(Object.assign(s, { lang: DL.langs(s.file) })));
      }));
      res.forEach(s => log('  file: ' + s.server + ' | ' + s.q + 'p | ' + (s.size || '?') + ' | ' + String(s.file || '').slice(0, 140)));
      const seen = {};
      const list = DL.toStreams(res.filter(s => !seen[s.url] && (seen[s.url] = 1)), '');
      const live = await DL.probe(list);
      live.sort((a, b) => (parseInt(b.quality, 10) || 0) - (parseInt(a.quality, 10) || 0));
      log('streams ready: ' + live.length);
      if (!live.length) { throw new Error('No playable link was found (the file hosts may be blocking this phone).'); }
      return live;
    }
  }, 'moviesdrive'));
})();
