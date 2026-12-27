/* Rare Toons India plugin for BlooBZ (rareanimes.mov, Hindi-dubbed cartoons and anime).
   BlooBZ (GPL-3.0).
   First version: home rows, search, details, and streams from PixelDrain and MultiQuality links.
   Not tested against the live site yet: it writes what it sees to a log, read it by searching "log" inside Rare Toons India. */
(() => {
  let DEF = 'https://www.rareanimes.click';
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
  const img = e => { const s = e && (e.getAttribute('data-src') || e.getAttribute('data-lazy-src') || e.getAttribute('src')) || ''; return s.indexOf('//') === 0 ? 'https:' + s : (/^https?:/.test(s) ? s : (s.charAt(0) === '/' ? DEF + s : '')); };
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
    if (!out.length) {
      /* the page is not built from article blocks (the layout changed): find the biggest repeated block of picture links, the results grid */
      qa(d, 'nav, footer, .menu, #menu, header nav').forEach(e => { try { e.remove(); } catch (x) { /* ignore */ } });
      const sig = el => el ? el.tagName + '.' + String(el.className || '').split(/\s+/).filter(Boolean).slice(0, 2).join('.') : '';
      const groups = {}, host = hostOf(DEF).replace(/^www\./, '');
      qa(d, 'a[href]').forEach(a => {
        const href = absU(a.getAttribute('href')); if (!href || hostOf(href).replace(/^www\./, '') !== host) { return; }
        const id0 = path(href); if (id0.length < 6 || /\/(category|tag|page|author)\/|#|\?/.test(id0)) { return; }
        let el = a, hop = 0;
        while (el && el.parentElement && hop < 4) {
          if (q1(el, 'img') && qa(el, 'a[href]').length <= 3) { const k = sig(el.parentElement) + '>' + sig(el); (groups[k] = groups[k] || []).push({ a, el }); }
          el = el.parentElement; hop++;
        }
      });
      let best = null; Object.keys(groups).forEach(k => { if (!best || groups[k].length > groups[best].length) { best = k; } });
      if (best && groups[best].length >= 4) {
        groups[best].forEach(({ a, el }) => {
          const href = absU(a.getAttribute('href')), id = path(href); if (seen[id]) { return; }
          const im = q1(el, 'img');
          const title = (tx(q1(el, 'h1, h2, h3, h4, .entry-title, .title')) || a.getAttribute('title') || (im && im.getAttribute('alt')) || tx(a)).trim(); if (!title) { return; }
          seen[id] = 1; out.push({ id, title, poster: img(im), badge: '' });
        });
        log('layout without article blocks, ' + out.length + ' cards from ' + best.slice(0, 60));
      }
    }
    return out;
  };
  const widgetCards = box => {
    const out = [], seen = {};
    qa(box, 'a[href]').forEach(a => {
      const href = absU(a.getAttribute('href')); if (!href || hostOf(href).replace(/^www\./, '') !== hostOf(DEF).replace(/^www\./, '')) { return; }
      const id = path(href); if (id.length < 6 || /\/(category|tag|page|author)\/|#|\?/.test(id) || seen[id]) { return; }
      const im = q1(a, 'img') || (a.parentElement && q1(a.parentElement, 'img'));
      const title = (a.getAttribute('title') || tx(a) || (im && im.getAttribute('alt')) || '').trim(); if (!title || !im) { return; }
      seen[id] = 1; out.push({ id, title, poster: img(im), badge: '' });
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
      if (!m) { log('step page runs by script, opening it in the hidden browser later'); return { t: 'browse', id: target }; }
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
  const MEDIA = /\.(m3u8|mp4|mkv|webm)(\?|#|$)/i;
  const webOpen = async (url, cap) => {
    if (typeof BZ.web !== 'function') { log('the hidden browser is not available'); return null; }
    try { return await wait(BZ.web(url, { capture: cap, wait: 14000, referer: 'https://' + CODEDEW + '/' }), 40000, null); } catch (e) { log('browser: ' + e.message); return null; }
  };
  const fromMedia = (urls, label, referer) => {
    const out = [], seen = {};
    (urls || []).forEach(u => {
      u = String(u || ''); if (!MEDIA.test(u) || seen[u] || /\.(vtt|srt)(\?|$)/i.test(u)) { return; } seen[u] = 1;
      const hls = /\.m3u8/i.test(u);
      out.push({ name: label + (out.length ? ' ' + (out.length + 1) : ''), url: u, type: hls ? 'hls' : 'mp4', quality: 'Auto', headers: { referer: referer || ('https://' + CODEDEW + '/'), ua: UA } });
    });
    return out;
  };
  const viaBrowser = async (url, label) => {
    const w = await webOpen(url, /hubcloud|pixeldra|\.m3u8|\.mp4|\.mkv|streambeta|watchbeta|multiquality|zipcloud/i);
    if (!w) { return []; }
    const html = String(w.html || '');
    log('  browser page: ' + (w.url || '').slice(0, 70) + ', ' + html.length + ' chars, ' + ((w.urls || []).length) + ' requests');
    const direct = fromMedia([w.url].concat(w.urls || []), label, url); if (direct.length) { return direct; }
    const cands = [w.url].concat(w.urls || [], (html.match(/https?:\/\/[^"'\s<>\\]*(?:hubcloud|pixeldra|multiquality|watchbeta)[^"'\s<>\\]*/gi) || []), (html.match(/data-href="([^"]+)"/g) || []).map(x => absU(x.slice(11, -1).replace(/&amp;/g, '&'), url)));
    for (const c of cands) {
      const k = classify(c); if (!k || k.t === 'browse') { continue; }
      if (k.t === 'argon') { return argon(k.id, label); }
      if (k.t === 'pixel') { return pixel(k.id, label); }
      if (/hubcloud/i.test(c) && typeof DL !== 'undefined') {
        const got = await DL.resolve(c); log('  HubCloud -> ' + got.length + ' links');
        return DL.toStreams(got.map(x => Object.assign({}, x, { server: label + ' ' + x.server })), '');
      }
    }
    log('  browser found no link; the page starts ' + JSON.stringify(html.replace(/\s+/g, ' ').slice(0, 120)));
    return [];
  };
  const streambeta = async (id, label) => {
    const r = await getR('https://' + CODEDEW + '/streambeta/?url=' + encodeURIComponent(id));
    const m = r.body.match(/playerSources\s*=\s*(\[[\s\S]*?\])\s*;/);
    if (!m) { const wb = BZ.pref('rareanimes', 'slow', '') === '1' ? await viaBrowser('https://' + CODEDEW + '/streambeta/?url=' + encodeURIComponent(id), label) : []; if (wb.length) { return wb; } const i = r.body.search(/source|player|file/i); log('WatchNow page: ' + r.status + ', ' + r.body.length + ' chars, no playerSources; ' + JSON.stringify(r.body.replace(/\s+/g, ' ').slice(Math.max(0, i), Math.max(0, i) + 200))); return []; }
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
    id: 'rareanimes',
    name: 'Rare Toons India',
    version: 13,
    base: DEF,
    test: 'doraemon',
    get settings() { return [{ key: 'slow', label: 'More servers', group: 'Content', title: 'More servers', type: 'choice', options: [{ v: '', label: 'Off (fast)' }, { v: '1', label: 'On (slow, opens a hidden browser)' }] }]; },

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
        const fp = await get('/');
        const hc = cards(fp);
        log('front page cards: ' + hc.length);
        if (hc.length) { rows.push({ title: 'Latest episodes', items: hc, next: async n => cards(await get('/page/' + n + '/')) }); }
        /* lists the front page shows under its own headings (popular, trending, top ...) */
        const fd = BZ.html(fp), heads = [];
        qa(fd, 'h1, h2, h3, h4, .widget-title, .herald-widget-title').forEach(h => {
          const t = tx(h); if (!t || t.length > 40) { return; }
          heads.push(t);
          if (!/popular|trending|top|hot|most|best|featured|recommended/i.test(t) || rows.some(r => r.title === t)) { return; }
          let box = h.parentElement, items = [];
          for (let k = 0; k < 3 && box && !items.length; k++) { items = widgetCards(box); box = box.parentElement; }
          if (items.length >= 3) { rows.push({ title: t, items }); }
        });
        log('front page headings: ' + heads.slice(0, 20).join(' | '));
      } catch (e) { log('home page: ' + e.message); }
      menu = menu.filter(m => !/^(home|contact|about|dmca|privacy|request|telegram|join|disclaimer)/i.test(m[0])).slice(0, 8);
      await Promise.all(menu.map(m => addRow(m[0], n => m[1] + '/' + (n > 1 ? 'page/' + n + '/' : ''))));
      await addRow('Movies', n => (n > 1 ? '/page/' + n : '') + '/?s=' + encodeURIComponent('movie'));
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
          if (t.t === 'browse' && BZ.pref('rareanimes', 'slow', '') !== '1') { log('  ' + v[0] + ': page is built by script, skipped (Settings > More servers is off)'); return; }
          if (t.t === 'browse') { const got0 = await viaBrowser(t.id, v[0]); log('  ' + v[0] + ': browser -> ' + got0.length + ' links'); got0.forEach(x => res.push(x)); return; }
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
  }, { id: 'rareanimes', key: 'rareanimes', domains: ['https://www.rareanimes.click', 'https://www.rareanimes.mov'], valid: /entry-title/, get: () => DEF, set: u => { DEF = u; } }));
})();
