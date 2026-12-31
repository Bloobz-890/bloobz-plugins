/*XTRA-START*/
/* Extra details for the anime page tabs (Overview, Relations, Characters, Staff). Reads the labels and sections a show page already has.
   Everything is optional: whatever is not found is left out and the app shows "Not found". Never throws. */
function bzXtra(d, base, idOf, picOf) {
  const o = {};
  try {
    const T = e => ((e && e.textContent) || '').replace(/\s+/g, ' ').trim();
    const pic = im => {
      if (!im) { return ''; }
      if (picOf) { try { const r = picOf(im); if (r) { return r; } } catch (e) { /* fall through */ } }
      for (const a of ['data-src', 'data-lazy-src', 'data-original', 'src']) { const v = (im.getAttribute(a) || '').trim(); if (v && !/^data:/i.test(v)) { try { return BZ.abs(v, base); } catch (e) { return v; } } }
      return '';
    };
    const want = [['type', /^(type|format)$/i], ['status', /^status$/i], ['studio', /^studios?$/i], ['aired', /^(aired|released|premiered|release date|year)$/i], ['season', /^season$/i], ['duration', /^duration$/i], ['source', /^source$/i], ['rating', /^(mal score|score|rating)$/i]];
    d.querySelectorAll('b, strong, dt, th, .item-head, .name-head, .label').forEach(h => {
      const raw = T(h), lab = raw.replace(/:$/, '').trim();
      if (!lab || lab.length > 14) { return; }
      const tag = (h.tagName || '').toLowerCase();
      if (!/:$/.test(raw) && tag !== 'dt' && tag !== 'th') { return; }
      const w = want.find(x => x[1].test(lab)); if (!w || o[w[0]]) { return; }
      let v = '';
      if (tag === 'dt' || tag === 'th') { v = T(h.nextElementSibling); }
      else { const p = h.parentElement; v = T(p); if (v.toLowerCase().indexOf(raw.toLowerCase()) === 0) { v = v.slice(raw.length).trim(); } }
      v = v.replace(/^[:\-\s]+/, '').trim();
      if (!v || v.length > 120 || /^(\?|n\/a|-)$/i.test(v)) { return; }
      o[w[0]] = v;
    });
    if (o.aired) { const y = o.aired.match(/\b(19|20)\d{2}\b/); if (y) { o.year = y[0]; } delete o.aired; }
    if (o.studio) { o.studios = o.studio.split(/\s*,\s*/).filter(Boolean); delete o.studio; }
    const secs = [['related', /related|sequel|prequel|franchise|other seasons/i], ['similar', /recommend|similar|you may also|more like|like this/i], ['characters', /character|voice actor|cast/i], ['staff', /^staff|staff$|crew/i]];
    const done = {};
    d.querySelectorAll('h1, h2, h3, h4, .cat-heading, .block-title, .widget-title').forEach(h => {
      const t = T(h); if (!t || t.length > 40) { return; }
      const s = secs.find(x => x[1].test(t)); if (!s || done[s[0]]) { return; }
      const box = h.closest('.bixbox, section, .block_area, .widget, .block, aside') || h.parentElement; if (!box) { return; }
      const list = [], seen = {};
      box.querySelectorAll('a[href]').forEach(a => {
        const im = a.querySelector('img') || (a.closest('article, .bs, .item, .flw-item, li') || {}).querySelector && a.closest('article, .bs, .item, .flw-item, li').querySelector('img');
        if (!im) { return; }
        const title = (a.getAttribute('title') || im.getAttribute('alt') || T(a.closest('article, .bs, .item, .flw-item, li') || a)).trim();
        if (!title || title.length > 90) { return; }
        if (s[0] === 'characters' || s[0] === 'staff') { if (!seen[title]) { seen[title] = 1; list.push({ name: title, role: '', image: pic(im) }); } return; }
        let id = ''; try { id = idOf ? idOf(a.getAttribute('href')) : ''; } catch (e) { id = ''; }
        if (!id || seen[id]) { return; }
        seen[id] = 1; list.push({ id, title, poster: pic(im), badge: '' });
      });
      if (list.length) { done[s[0]] = 1; o[s[0]] = list.slice(0, 24); }
    });
  } catch (e) { /* leave what we have */ }
  return o;
}
/*XTRA-END*/
/* Donghua Stream plugin for BlooBZ (same AnimeStream theme as Animexin). Site uses the common AnimeStream WordPress theme. */
/*HLS-START*/
const HLSQ = (() => {
  const abs = (u, base) => { try { return new URL(u, base).href; } catch (e) { return u; } };
  const attrs = s => { const o = {}; const re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g; let m; while ((m = re.exec(s))) { o[m[1]] = m[2].replace(/^"|"$/g, ''); } return o; };
  const timed = (p, ms) => Promise.race([p, new Promise(res => setTimeout(() => res({ status: 0, body: '' }), ms))]);
  /* A stream that points at an HLS master playlist hides its picture sizes. Read the playlist and give back one stream per size
     (best first) plus an "Auto" one, listing 1080p / 720p / 480p. If the sound is a separate file, or the playlist
     cannot be read, the stream is kept whole and only labelled with its best size. */
  async function expand(st, opt) {
    opt = opt || {};
    if (!st || st.type !== 'hls' || /\d{3,4}p/i.test(st.quality || '')) { return [st]; }
    let body = '';
    try {
      const h = st.headers || {}, hd = { accept: '*/*' };
      if (h.referer) { hd.referer = h.referer; } if (h.origin) { hd.origin = h.origin; } if (st.cookie) { hd.cookie = st.cookie; }
      const r = await timed(BZ.nat(st.url, { method: 'GET', headers: hd, ua: h.ua || '' }), 8000);
      if (r.status === 200) { body = String(r.body || ''); }
    } catch (e) { }
    if (!/#EXT-X-STREAM-INF/.test(body)) { return [st]; }
    const lines = body.split(/\r?\n/).map(x => x.trim()), vs = [];
    let separateAudio = false;
    for (let i = 0; i < lines.length; i++) {
      if (/^#EXT-X-MEDIA:/.test(lines[i]) && /TYPE=AUDIO/.test(lines[i]) && /URI=/.test(lines[i])) { separateAudio = true; }
      if (!/^#EXT-X-STREAM-INF:/.test(lines[i])) { continue; }
      const a = attrs(lines[i].slice(18)), m = /(\d+)x(\d+)/.exec(a.RESOLUTION || '');
      let j = i + 1; while (j < lines.length && (!lines[j] || lines[j][0] === '#')) { j++; }
      if (j >= lines.length) { break; }
      vs.push({ h: m ? +m[2] : 0, bw: +a.BANDWIDTH || 0, url: abs(lines[j], st.url) });
    }
    if (!vs.length) { return [st]; }
    const best = {}; vs.forEach(v => { if (!best[v.h] || v.bw > best[v.h].bw) { best[v.h] = v; } });
    const list = Object.keys(best).map(k => best[k]).sort((a, b) => b.h - a.h);
    const top = list[0].h;
    BZ.log('HLS ' + st.name + ': playlist offers ' + (list.map(v => v.h ? v.h + 'p' : Math.round(v.bw / 1000) + 'k').join(', ')) + (separateAudio ? ' (sound is a separate file, kept whole)' : ''));
    if (separateAudio || list.length < 2 || !top) { return [Object.assign({}, st, top ? { quality: top + 'p', h: top } : {})]; }
    const base = st.name;
    /* some sites list sizes whose playlists are protected: only list the ones that really open */
    if (opt.verify) {
      const hd2 = {}; const h2 = st.headers || {}; if (h2.referer) { hd2.referer = h2.referer; } if (h2.origin) { hd2.origin = h2.origin; } if (st.cookie) { hd2.cookie = st.cookie; }
      const ok = await Promise.all(list.map(async v => { try { const r = await timed(BZ.nat(v.url, { method: 'GET', headers: hd2, ua: h2.ua || '' }), 6000); return r.status === 200 && String(r.body || '').indexOf('#EXTM3U') >= 0; } catch (e) { return false; } }));
      const good = list.filter((v, i) => ok[i]);
      BZ.log('HLS ' + st.name + ': ' + good.length + ' of ' + list.length + ' sizes open to the player');
      if (good.length < 2) { return [Object.assign({}, st, good[0] ? { quality: good[0].h + 'p', h: good[0].h } : { quality: top + 'p', h: top })]; }
      list.length = 0; good.forEach(v => list.push(v));
    }
    return list.map(v => Object.assign({}, st, { name: base + ' ' + (v.h ? v.h + 'p' : Math.round(v.bw / 1000) + 'k'), url: v.url, quality: v.h ? v.h + 'p' : '', h: v.h }))
      .concat([Object.assign({}, st, { name: base + ' Auto', quality: 'Auto', h: top - 1 })]);
  }
  /* expand every stream, then order: highest picture first, web players last, unknown sizes before them */
  async function all(streams) {
    const parts = await Promise.all((streams || []).map(s => expand(s).catch(() => [s])));
    const flat = [].concat(...parts);
    const key = s => s.type === 'embed' ? -2 : (s.h || parseInt(s.quality, 10) || -1);
    return flat.map((s, i) => [s, i]).sort((a, b) => (key(b[0]) - key(a[0])) || (a[1] - b[1])).map(x => x[0]);
  }
  const many = async (streams, opt) => [].concat(...await Promise.all((streams || []).map(s => expand(s, opt).catch(() => [s]))));
  return { expand, all, many, attrs };
})();
/*HLS-END*/
/*EXT-START*/
/* BlooBZ shared video-host extractors.
   BlooBZ (GPL-3.0).
   Edit this file, then run `python3 build.py` to copy it into every plugin. */
const EX = {
  UA: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:144.0) Gecko/20100101 Firefox/144.0',
  /* the user-agent the phone uses for its own requests; Dailymotion signs the playlist link, so the player must send the same one */
  PUA: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
  fix(b) { b = String(b || ''); return /<[a-z][a-z0-9]*\+[a-z-]+=/i.test(b) ? b.replace(/\+/g, ' ') : b; },
  host(u) { try { return new URL(u).origin; } catch (e) { return ''; } },
  type(u) { return /\.(m3u8|txt)(\?|$)/i.test(u) || /master\.txt/i.test(u) ? 'hls' : 'mp4'; },
  clean(u) { return String(u || '').replace(/\\\//g, '/').replace(/\\u0026/g, '&').replace(/&amp;/g, '&'); },
  /* episode list of an AnimeStream series page: real episode numbers (never the list index), ascending, plus the "latest/first episode" buttons the list can miss */
  eplist(d, base) {
    const out = [], seen = {};
    const num = (t, h) => {
      let m = String(t || '').match(/(?:eps?|episode)\.?\s*(\d+(?:\.\d+)?)/i) || String(h || '').match(/-(?:episode|ep)-(\d+(?:\.\d+)?)/i) || String(t || '').match(/^\s*(\d+(?:\.\d+)?)\s*$/);
      return m ? m[1] : '';
    };
    const add = (a, t, li) => {
      if (!a) { return; }
      const href = a.getAttribute('href'); if (!href) { return; }
      const id = new URL(href, base).pathname; if (seen[id]) { return; }
      const n = num((li && (li.querySelector('.epl-num') || {}).textContent) || t, href) || num(t, href);
      seen[id] = 1; out.push({ id, number: n, title: ((li && (li.querySelector('.epl-title') || {}).textContent) || '').trim() });
    };
    d.querySelectorAll('.eplister li').forEach(li => add(li.querySelector('a'), (li.querySelector('a') || {}).textContent, li));
    if (out.length) { d.querySelectorAll('.lastend a[href], .inepcx a[href]').forEach(a => add(a, a.textContent)); }
    out.forEach((e, i) => { if (e.number === '') { e.number = String(out.length - i); } });
    /* same number twice: keep the first (the site lists newest first); a "part 2" style page stays as N.5, other copies are dead/duplicate pages */
    const asc = out.slice().sort((x, y) => (parseFloat(x.number) || 0) - (parseFloat(y.number) || 0)), keep = [], drop = [], have = {};
    asc.forEach(e => {
      if (!have[e.number]) { have[e.number] = 1; keep.push(e); return; }
      if (/part|[-/]pt-?\d|-v2|-final/i.test(e.id)) { let n = parseFloat(e.number) + 0.5; while (have[String(n)]) { n += 0.1; } e.number = String(Math.round(n * 10) / 10); have[e.number] = 1; keep.push(e); } else { drop.push(e.number + ' ' + e.id.slice(-30)); }
    });
    keep.sort((x, y) => parseFloat(x.number) - parseFloat(y.number));
    if (drop.length) { try { BZ.log('episodes duplicate dropped: ' + drop.join(' | ')); } catch (e) {} }
    const srt = keep;
    try { BZ.log('episodes: ' + srt.length + ' (' + (srt[0] || {}).number + ' .. ' + (srt[srt.length - 1] || {}).number + '), lastend=' + (((d.querySelector('.lastend a') || {}).getAttribute || (() => ''))).call(d.querySelector('.lastend a') || {}, 'href') + ', page=' + (d.documentElement ? d.documentElement.outerHTML.length : 0) + 'b'); } catch (e) {}
    return srt;
  },
  /* the series page can lag behind: walk the "next episode" links from the newest listed episode */
  async more(eps, P) {
    try {
      if (!eps.length) { return eps; }
      const seen = {}, nums = {}; eps.forEach(e => { seen[e.id] = 1; nums[parseFloat(e.number)] = 1; });
      const num = (t, h) => { const m = String(t || '').match(/(?:eps?|episode)\.?\s*(\d+(?:\.\d+)?)/i) || String(h || '').match(/-(?:episode|ep)-(\d+(?:\.\d+)?)/i); return m ? parseFloat(m[1]) : NaN; };
      let cur = eps[eps.length - 1], n = parseFloat(cur.number) || eps.length;
      for (let k = 0; k < 6; k++) {
        const d = await P.get(cur.id);
        /* the episode page lists every episode in its sidebar, newest included (div.episodelist is read too) */
        let added = 0;
        d.querySelectorAll('.episodelist a[href], .eplister a[href]').forEach(a => {
          const href = a.getAttribute('href'); if (!href || href === '#') { return; }
          let id; try { id = new URL(href, P.base).pathname; } catch (e) { return; }
          if (seen[id] || id === '/') { return; }
          const v = num(a.textContent, href); if (isNaN(v) || nums[v]) { return; }
          seen[id] = 1; nums[v] = 1; eps.push({ id, number: String(v), title: '' }); added++;
          BZ.log('episode from sidebar: ' + v);
        });
        if (added) { eps.sort((x, y) => parseFloat(x.number) - parseFloat(y.number)); cur = eps[eps.length - 1]; n = parseFloat(cur.number); continue; }
        const a = d.querySelector('a[rel="next"][href], .naveps .rght a[href], .nvs.rght a[href]');
        const href = a && a.getAttribute('href');
        if (!href || href === '#' || /\/anime\/?$/.test(href)) { break; }
        const id = new URL(href, P.base).pathname; if (seen[id] || id === '/') { break; }
        const m = id.match(/-(?:episode|ep)-(\d+(?:\.\d+)?)/i);
        n = m && parseFloat(m[1]) > n ? parseFloat(m[1]) : n + 1;
        seen[id] = 1; nums[n] = 1; cur = { id, number: String(n), title: '' }; eps.push(cur);
        BZ.log('latest episode found by next-link: ' + n);
      }
    } catch (e) { BZ.log('next-link: ' + e.message); }
    /* last resort: the newest episode page often exists before any list shows it; guess its address from the last one */
    try {
      let last = eps[eps.length - 1];
      for (let k = 0; k < 3; k++) {
        const nn = Math.floor(parseFloat(last.number)) + 1;
        const re = /-(episode|ep)-(\d+)/i; if (!re.test(last.id)) { break; }
        const id = last.id.replace(re, (m0, w) => '-' + w + '-' + nn);
        if (eps.some(e => e.id === id)) { break; }
        let d; try { d = await P.get(id); } catch (e) { BZ.log('probe episode ' + nn + ': not there'); break; }
        const h = ((d.querySelector('h1.entry-title') || {}).textContent || '');
        if (!new RegExp('(?:episode|ep)\\.?\\s*0*' + nn + '\\b', 'i').test(h) || !d.querySelector('select.mirror, option[data-index], iframe')) { BZ.log('probe episode ' + nn + ': page is not an episode'); break; }
        last = { id, number: String(nn), title: '' }; eps.push(last); BZ.log('latest episode found by probing: ' + nn);
      }
    } catch (e) { BZ.log('probe: ' + e.message); }
    return eps;
  },

  /* JSON, also when a browser wrapped it in <html><pre>..</pre> (hidden-browser fallback) */
  json(t) {
    t = String(t || '').trim();
    try { return JSON.parse(t); } catch (e) {}
    if (t[0] === '<') {
      const x = t.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
      const i = x.indexOf('{'), k = x.lastIndexOf('}');
      if (i >= 0 && k > i) { try { return JSON.parse(x.slice(i, k + 1)); } catch (e) {} }
    }
    return null;
  },

  /* Dean Edwards packer (pure string work, no eval). Unpacks every packed script found in the page. */
  unpack(html) {
    let out = '';
    const re = /\}\('([\s\S]*?)',\s*(\d+),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/g;
    let m;
    while ((m = re.exec(html))) {
      let p = m[1].replace(/\\'/g, "'"), a = parseInt(m[2], 10), c = parseInt(m[3], 10);
      const k = m[4].split('|');
      const enc = n => (n < a ? '' : enc(Math.floor(n / a))) + ((n = n % a) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
      const d = {};
      while (c--) { d[enc(c)] = k[c] || enc(c); }
      out += '\n' + p.replace(/\b\w+\b/g, w => (d[w] !== undefined ? d[w] : w));
    }
    return out;
  },

  /* JWPlayer style: sources:[{file:"..."}] , falling back to any .m3u8 / master.txt string */
  jw(text) {
    const urls = [];
    const sm = text.match(/"?sources"?\s*:\s*(\[[\s\S]*?\])/);
    if (sm) { const re = /"?file"?\s*:\s*"([^"]+)"/g; let m; while ((m = re.exec(sm[1]))) { urls.push(this.clean(m[1])); } }
    if (!urls.length) { const re = /[:=]\s*"([^"\s]+(?:\.m3u8|master\.txt)[^"\s]*)/g; let m; while ((m = re.exec(text))) { urls.push(this.clean(m[1])); } }
    const subs = [];
    const tm = text.match(/"?tracks"?\s*:\s*(\[[\s\S]*?\])/);
    if (tm) { const re = /\{[^{}]*\}/g; let m; while ((m = re.exec(tm[1]))) { const f = m[0].match(/"?file"?\s*:\s*"([^"]+)"/), l = m[0].match(/"?label"?\s*:\s*"([^"]*)"/); if (f && /\.(vtt|srt)/i.test(f[1])) { subs.push({ lang: l ? l[1] : 'Sub', url: this.clean(f[1]) }); } } }
    return { urls: urls.filter((u, i) => urls.indexOf(u) === i), subs };
  },

  /* the only servers we use: Dailymotion / GeoDailymotion, Rumble, ok.ru, Doodstream family */
  DOOD: /(?:^|\/\/|\.)(?:dood[a-z0-9]*|d0+d|d000d|ds2(?:play|video)|dsvplay|vide0|vvide0|myvidplay|playmogo|do[o0]+d)\.[a-z]{2,}/i,
  STREAMTAPE: /(?:^|\/\/|\.)(?:streamtape|strtape|strcloud|streamadblocker|tapecontent|scloud|stape|strtpe)[a-z0-9]*\.[a-z]{2,}/i,
  /* players that put the video address in the page or in a packed script (StreamWish, Filemoon, VidHide, LuluStream, Vidmoly, Mp4Upload, MixDrop, Uqload, Sendvid, YourUpload) */
  PACKED: /(?:^|\/\/|\.)(?:(?:stream|embed|hls|s?fast|a|d|str|jod)?wish[a-z0-9]*|swhoi|medixiru|filemoon|moonplayer|kerapoxy|byse[a-z0-9]*|vidhide[a-z0-9]*|dhcplay|callistanise|ahvsh|dintezuvio|peytonepre|nathanfrom|smoothpre|minochinos|luluvdo|lulustream|lulu|luluvid|lulupl|vidmoly|mp4upload|mixdrop[a-z0-9]*|mxdrop|uqload[a-z0-9]*|sendvid|yourupload|vtbe|vidguard|vgfplay|listeamed)\.[a-z]{2,}/i,
  TURBO: /(?:^|\/\/|\.)(?:emturbovid|turbovidhls|turboviplay|turbovid)[a-z0-9]*\.[a-z]{2,}/i,
  allowed(src) { return this.PACKED.test(src) || this.TURBO.test(src) || /dailymotion\.com|ok\.ru|odnoklassniki\.ru|rumble\.com/i.test(src) || this.DOOD.test(src) || this.STREAMTAPE.test(src) || /(?:^|\/\/|\.)voe\.sx\//i.test(src) || this.SNIFF.test(src) || /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?)/i.test(src); },

  async resolve(src, name, referer) {
    referer = referer || '';
    try {
      src = String(src || '');
      if (src.indexOf('//') === 0) { src = 'https:' + src; }
      let m;
      /* Dailymotion and ok.ru give one playlist that hides its sizes: list 1080p / 720p / ... as usual (only sizes that open) */
      if ((m = src.match(/dailymotion\.com\/(?:embed\/)?video\/([a-z0-9]+)/i) || src.match(/geo\.dailymotion\.com\/player.*video=([a-z0-9]+)/i) || src.match(/dai\.ly\/([a-z0-9]+)/i))) {
        let dm = await this.dailymotion(m[1], name, /geo\.dailymotion/i.test(src));
        /* the phone's plain requests are refused (403 / no answer): let the hidden browser load the player and catch the playlist it opens (at most 2 tries per 90 s so a long server list stays quick) */
        if (!dm.length) {
          const now = Date.now(); if (!this._dmW || now - this._dmW.t > 90000) { this._dmW = { t: now, n: 0 }; }
          if (++this._dmW.n <= 2) { dm = await this.sniff('https://www.dailymotion.com/embed/video/' + m[1], name, referer || ''); if (dm.length) { BZ.log('dailymotion: playlist caught by the hidden browser'); } }
        }
        return await HLSQ.many(dm, { verify: true });
      }
      if (/ok\.ru|odnoklassniki\.ru/i.test(src)) { return await HLSQ.many(await this.okru(src, name), { verify: true }); }
      if ((m = src.match(/rumble\.com\/embed\/(v[a-z0-9]+)/i))) { const rr = await this.rumble(m[1], name); return rr.some(x => x.type === 'mp4') ? rr : await HLSQ.many(rr, { verify: true }); }
      if (/vkvideo\.ru|vk\.com\/video/i.test(src)) { return await this.vk(src, name); }
      if (this.DOOD.test(src)) { return await this.doodFull(src, name, referer); }
      if (this.STREAMTAPE.test(src)) { return await this.streamtape(src, name); }
      if (/(?:^|\/\/|\.)voe\.sx\//i.test(src)) { return await this.voe(src, name); }
      if (this.TURBO.test(src)) { return await this.turbo(src, name, referer); }
      if ((m = src.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]{15,})/i))) { return await this.gdrive(m[1], name); }
      if (this.SNIFF.test(src)) { return await this.sniff(src, name, referer); }
      if (this.PACKED.test(src)) {
        const got = await this.packed(src, name, referer);
        /* the page hides the link in a way the readers above did not match: let the hidden browser watch it play */
        return got.length ? got : await this.sniff(src, name, referer);
      }
    } catch (e) { BZ.log('extract ' + name + ': ' + (e && e.message || e)); }
    return [];
  },

  API: 'https://ani-api-x9f0.onrender.com',
  /* fetch through our own server (clean datacenter request, no browser quirks); never throws */
  async srv(url, o) { try { return await (BZ.server ? BZ.server(url, o || {}) : BZ.get(url, o || {})); } catch (e) { return { status: 0, body: '' }; } },

  async dailymotion(id, name, geo) {
    const embed = 'https://www.dailymotion.com/embed/video/' + id;
    const mu = 'https://www.dailymotion.com/player/metadata/video/' + id;
    /* 1) all through our server: metadata + playlist come from one IP, and the player gets a rewritten playlist */
    try {
      const sr = await this.srv(mu, { referer: embed });
      const sj = this.json(sr.body), su = sj && sj.qualities && sj.qualities.auto && (sj.qualities.auto.filter(q => q.url && /\.m3u8/.test(q.url))[0] || {}).url;
      if (su) {
        const mr = await this.srv(su, { referer: embed });
        const ok = String(mr.body || '').indexOf('#EXTM3U') === 0;
        BZ.log('dailymotion via server: manifest ' + mr.status + (ok ? ' ok' : ' not a playlist: ' + String(mr.body || '').slice(0, 50).replace(/\s+/g, ' ')));
        if (ok) {
          const subs0 = [];
          try { Object.keys((sj.subtitles && sj.subtitles.data) || {}).forEach(k => { const s2 = sj.subtitles.data[k]; (s2.urls || []).forEach(u => subs0.push({ lang: s2.label || k, url: u })); }); } catch (e) {}
          return [{ name, url: this.API + '/proxy?url=' + encodeURIComponent(su) + '&referer=' + encodeURIComponent(embed), type: 'hls', subs: subs0, headers: { ua: this.PUA } }];
        }
      } else { BZ.log('dailymotion via server: no m3u8 (' + sr.status + ')'); }
    } catch (e) { BZ.log('dailymotion via server: ' + e.message); }
    /* 2) fallback: from the phone */
    let r = await BZ.get(mu, { referer: embed, ua: this.PUA });
    let j = this.json(r.body);
    if (!j) {
      /* ask as the geo player does (its address as embedder and referer) */
      BZ.log('dailymotion: plain ask gave ' + r.status + ', trying the geo player way');
      r = await BZ.get(mu + '?embedder=' + encodeURIComponent('https://geo.dailymotion.com/player.html?video=' + id) + '&locale=en-US&dmV1st=1', { referer: 'https://geo.dailymotion.com/', ua: this.PUA });
      j = this.json(r.body);
    }
    if (!j) { BZ.log('dailymotion: not json (' + r.status + ')'); return []; }
    const subs = [];
    try { Object.keys((j.subtitles && j.subtitles.data) || {}).forEach(k => { const s = j.subtitles.data[k]; (s.urls || []).forEach(u => subs.push({ lang: s.label || k, url: u })); }); } catch (e) {}
    const out = [];
    ((j.qualities && j.qualities.auto) || []).forEach(q => { if (q.url && /\.m3u8/.test(q.url)) { out.push({ name, url: q.url, type: 'hls', subs, headers: { ua: this.PUA } }); /* no Referer/Origin on the manifest */ } });
    /* the manifest URL is refused to plain requests (phone http, our server, the player) but a real browser gets it.
       so read it through the phone's browser, and hand the player the quality playlists inside it (usually not protected) */
    if (out.length) {
      try {
        const hits = () => (BZ.logs || []).filter(l => /^Protected page/.test(l)).length;
        const unwrap = t => { t = String(t || ''); return t[0] === '<' ? t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>') : t; };
        const h0 = hits();
        const mr = await BZ.get(out[0].url, { referer: embed, ua: this.PUA });
        const mb = unwrap(mr.body);
        BZ.log('dailymotion manifest: status ' + mr.status + (hits() > h0 ? ' (plain request blocked)' : '') + ', ' + (mb.indexOf('#EXTM3U') >= 0 ? 'playlist ok, ' + (mb.match(/#EXT-X-STREAM-INF/g) || []).length + ' qualities' : 'not a playlist: ' + mb.slice(0, 60).replace(/\s+/g, ' ')));
        if (mb.indexOf('#EXTM3U') >= 0) {
          const ls = mb.split(/\r?\n/).map(x => x.trim()), vs = {};
          ls.forEach((l, i) => {
            const m = l.match(/^#EXT-X-STREAM-INF:.*RESOLUTION=(\d+)x(\d+)/);
            if (m) { let u = ''; for (let k = i + 1; k < ls.length; k++) { if (ls[k] && ls[k][0] !== '#') { u = ls[k]; break; } } try { u = new URL(u, out[0].url).href; } catch (e) { u = ''; } if (u && !vs[m[2]]) { vs[m[2]] = u; } }
          });
          const hs = Object.keys(vs).map(Number).sort((x, y) => y - x);
          if (hs.length) {
            const h1 = hits();
            const vr = await BZ.get(vs[hs[0]], { ua: this.PUA });
            const open = hits() === h1 && String(unwrap(vr.body)).indexOf('#EXTM3U') >= 0;
            BZ.log('dailymotion ' + hs[0] + 'p playlist: ' + (open ? 'open to plain requests' : 'also blocked (status ' + vr.status + ')') + ' <- ' + vs[hs[0]].slice(0, 70));
            out.forEach(o => { o.h = hs[0]; });
            if (open) {
              const vq = hs.slice(0, 5).map(h => ({ name: name + ' ' + h + 'p', url: vs[h], type: 'hls', subs, headers: { ua: this.PUA }, h }));
              return vq.concat(out);
            }
          }
        }
      } catch (e) { BZ.log('dailymotion manifest: ' + e.message); }
      BZ.log('dailymotion link: ' + out[0].url.slice(0, 90));
    }
    if (!out.length) { BZ.log('dailymotion: no m3u8 (' + Object.keys(j).join(',') + (j.error ? ', ' + (j.error.title || j.error.message || '') : '') + ')'); }
    return out;
  },

  async okru(src, name) {
    const embed = src.replace(/\/video\//, '/videoembed/').replace(/\/videoembed\/(\d+).*/, '/videoembed/$1?nochat=1');
    const r = await BZ.get(embed, { referer: 'https://ok.ru/' });
    let body = this.fix(r.body);
    const out = [], hd = { referer: 'https://ok.ru/', origin: 'https://ok.ru' };
    const o = body.match(/data-options="([^"]+)"/i);
    if (o) {
      try {
        const opt = JSON.parse(o[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
        let md = opt.flashvars && opt.flashvars.metadata; if (typeof md === 'string') { md = JSON.parse(md); }
        md = md || {};
        const h = md.hlsManifestUrl || md.hlsMasterPlaylistUrl || md.ondemandHls;
        const hq = { MOBILE: 144, LOWEST: 240, LOW: 360, SD: 480, HD: 720, FULL: 1080, QUAD: 1440, ULTRA: 2160 };
        let mh = 0; (md.videos || []).forEach(v => { mh = Math.max(mh, hq[String(v.name).toUpperCase()] || 0); });
        if (h) { out.push({ name, url: h, type: 'hls', headers: hd, h: mh }); }
      } catch (e) { BZ.log('ok.ru options: ' + e.message); }
    }
    if (!out.length) {
      body = body.replace(/\\&quot;/g, '"').replace(/\\\\/g, '\\').replace(/\\u([0-9A-Fa-f]{4})/g, (x, h) => String.fromCharCode(parseInt(h, 16)));
      const vm = body.match(/"videos":(\[[^\]]*\])/);
      const vs = vm ? this.json(vm[1]) : null;
      const q = { MOBILE: '144p', LOWEST: '240p', LOW: '360p', SD: '480p', HD: '720p', FULL: '1080p', QUAD: '1440p', ULTRA: '4k' };
      (vs || []).slice().reverse().forEach(v => { if (v && v.url) { out.push({ name: name + ' ' + (q[String(v.name).toUpperCase()] || v.name), url: v.url.indexOf('//') === 0 ? 'https:' + v.url : v.url, type: 'mp4', h: parseInt(q[String(v.name).toUpperCase()]) || 0, quality: q[String(v.name).toUpperCase()] || '', headers: hd }); } });
    }
    if (!out.length) { BZ.log('ok.ru: nothing found (' + body.length + ' chars)'); }
    return out;
  },

  async rumble(id, name) {
    const r = await BZ.get('https://rumble.com/embedJS/u3/?request=video&ver=2&v=' + id, { referer: 'https://rumble.com/' });
    let j = this.json(r.body);
    const hd = { referer: 'https://rumble.com/' }, out = [];
    if (!j || !j.ua) {
      const sr = await this.srv('https://rumble.com/embedJS/u3/?request=video&ver=2&v=' + id, { referer: 'https://rumble.com/' });
      const sj = this.json(sr.body);
      BZ.log('rumble via server: ' + sr.status + (sj && sj.ua ? ' ok' : ' ' + String(sr.body || '').slice(0, 50).replace(/\s+/g, ' ')));
      if (sj && sj.ua) { j = sj; }
    }
    if (!j || !j.ua) {
      BZ.log('rumble: embedJS gave ' + r.status + ' ' + String(r.body || '').slice(0, 70).replace(/\s+/g, ' ') + ' - trying the embed page');
      const pr = await BZ.get('https://rumble.com/embed/' + id + '/', { referer: 'https://rumble.com/' });
      const pb = String(pr.body || '').replace(/\\\//g, '/');
      /* the player page carries the same "ua" list as embedJS (every size with its height): read it whole */
      try {
        const k = pb.indexOf('"ua":{');
        if (k >= 0) {
          let d = 0, e = -1; const s0 = k + 5;
          for (let i = s0; i < pb.length; i++) { const c = pb[i]; if (c === '{') { d++; } else if (c === '}') { d--; if (d === 0) { e = i; break; } } }
          if (e > 0) { const uo = JSON.parse(pb.slice(s0, e + 1)); if (uo && (uo.mp4 || uo.hls)) { j = { ua: uo }; BZ.log('rumble: sizes read from the embed page (' + Object.keys(uo.mp4 || {}).join('/') + ')'); } }
        }
      } catch (e) { BZ.log('rumble: embed page list not readable (' + e.message + ')'); }
      if (j && j.ua) { return await this.rumbleList(j, name, hd); }
      const seen = {};
      const re = /"url"\s*:\s*"(https?:\/\/[^"]+?\.(?:mp4|m3u8)[^"]*)"([^{}]{0,200})/g; let mm;
      while ((mm = re.exec(pb))) {
        const u = mm[1]; if (seen[u]) { continue; } seen[u] = 1;
        const h = (mm[2].match(/"h"\s*:\s*(\d{3,4})/) || [])[1];
        out.push({ name: name + (h ? ' ' + h + 'p' : ''), url: u, type: /\.m3u8/.test(u) ? 'hls' : 'mp4', headers: hd, h: parseInt(h) || 0 });
      }
      out.sort((x, y) => (y.type === 'mp4') - (x.type === 'mp4') || y.h - x.h);
      if (!out.length) { BZ.log('rumble: embed page ' + pr.status + ', ' + pb.length + ' chars, no video link'); }
      return out;
    }
    return await this.rumbleList(j, name, hd);
  },

  async rumbleList(j, name, hd) {
    const out = [];
    const ua = j.ua || {};
    /* every mp4 quality (best first, e.g. 2160p / 1440p / 1080p), plus the adaptive HLS */
    const mp4 = [];
    Object.keys(ua.mp4 || {}).filter(k => ua.mp4[k] && ua.mp4[k].url).forEach(k => {
      const m = ua.mp4[k].meta || {}, h = parseInt(m.h) || parseInt(k) || 0;
      mp4.push({ h, name: name + ' ' + (h || k) + 'p', url: ua.mp4[k].url, type: 'mp4', quality: (h || k) + 'p', headers: hd });
    });
    if (!mp4.length && j.u && j.u.mp4 && j.u.mp4.url) { mp4.push({ h: 0, name, url: j.u.mp4.url, type: 'mp4', headers: hd }); }
    mp4.sort((x, y) => y.h - x.h);
    let hls = (ua.hls && ua.hls.auto && ua.hls.auto.url) || (j.u && j.u.hls && j.u.hls.url) || '';
    if (/\/hls-vod\//.test(hls) && /playlist\.m3u8/.test(hls) && hls.indexOf('?') < 0) { hls += '?u=0&b=0'; }
    if (mp4.length) { out.push(mp4[0]); }
    if (hls) { out.push({ name: name + ' Auto', url: hls, type: 'hls', headers: hd, h: mp4.length ? mp4[0].h : (parseInt(((ua.hls.auto || {}).meta || {}).h) || 0) }); }
    mp4.slice(1).forEach(x => out.push(x));
    if (!out.length) { BZ.log('rumble: no link (' + Object.keys(j).join(',') + ')'); }
    return out;
  },

  async vk(src, name) {
    const r = await BZ.get(src, { referer: 'https://vkvideo.ru/', ua: this.UA });
    const body = String(r.body || '');
    const hd = { referer: 'https://vkvideo.ru/', ua: this.UA }, out = [];
    let m; const re = /"url([0-9]+)":"([^"]*)"/gi;
    while ((m = re.exec(body))) { out.push({ name: name + ' ' + m[1] + 'p', url: m[2].replace(/\\/g, ''), type: 'mp4', quality: m[1] + 'p', headers: hd }); }
    out.sort((a, b) => parseInt(b.quality) - parseInt(a.quality));
    const h = body.match(/"hls":"([^"]*)"/i);
    if (h) { out.unshift({ name, url: h[1].replace(/\\/g, ''), type: 'hls', headers: hd }); }
    if (!out.length) { BZ.log('vk: nothing found (' + body.length + ' chars)'); }
    return out;
  },

  /* Streamtape: the page builds the address from a text and a substring cut (not tested against the live site) */
  async streamtape(src, name) {
    const id = (src.match(/\/(?:e|v|d)\/([A-Za-z0-9]+)/) || [])[1];
    const host = this.host(src);
    const page = id ? host + '/e/' + id : src;
    const r = await BZ.get(page, { referer: host + '/' });
    const body = this.fix(r.body);
    const m = body.match(/getElementById\(['"](?:robotlink|ideoooolink|norobotlink|videolink)['"]\)\.innerHTML\s*=\s*(['"])(.*?)\1\s*\+\s*\(?\s*(['"])(.*?)\3\s*\)?((?:\.substring\(\d+\))*)/);
    if (!m) { BZ.log('streamtape: no link on ' + host + ' (' + body.length + ' chars)'); return []; }
    let tail = m[4]; (m[5].match(/substring\((\d+)\)/g) || []).forEach(x => { tail = tail.substring(+x.match(/\d+/)[0]); });
    let u = (m[2] + tail).replace(/^\/\/(?!\/)/, 'https://');
    if (/^\/[^/]/.test(u)) { u = 'https:/' + u; }
    if (!/^https?:/i.test(u)) { u = 'https://' + u.replace(/^\/+/, ''); }
    return [{ name, url: u, type: 'mp4', headers: { referer: host + '/' } }];
  },

  /* Voe: either a plain hls/mp4 field or the scrambled json (ROT13, junk marks, base64, shift, reverse; not tested against the live site) */
  async voe(src, name) {
    let host = this.host(src), r = await BZ.get(src, { referer: host + '/' });
    let body = this.fix(r.body);
    const rd = body.match(/window\.location\.href\s*=\s*['"]([^'"]+)['"]/);
    if (rd) { src = rd[1]; host = this.host(src); r = await BZ.get(src, { referer: host + '/' }); body = this.fix(r.body); }
    const out = [];
    const add = (u, t) => { if (u && /^https?:/i.test(u)) { out.push({ name, url: u, type: t || this.type(u), headers: { referer: host + '/' } }); } };
    const b64 = t => { try { return decodeURIComponent(escape(atob(t))); } catch (e) { return ''; } };
    let m = body.match(/['"]hls['"]\s*:\s*['"]([^'"]+)['"]/);
    if (m) { add(/^https?:/i.test(m[1]) ? m[1] : b64(m[1]), 'hls'); }
    m = body.match(/['"]mp4['"]\s*:\s*['"]([^'"]+)['"]/);
    if (m) { add(/^https?:/i.test(m[1]) ? m[1] : b64(m[1]), 'mp4'); }
    if (!out.length) {
      m = body.match(/<script[^>]+type=["']application\/json["'][^>]*>\s*\[?\s*"([^"]+)"/);
      if (m) {
        try {
          const rot = m[1].replace(/[a-zA-Z]/g, c => String.fromCharCode((c <= 'Z' ? 90 : 122) >= (c = c.charCodeAt(0) + 13) ? c : c - 26));
          const cl = ['@$', '^^', '~@', '%?', '*~', '!!', '#&'].reduce((a, k) => a.split(k).join(''), rot);
          const s1 = atob(cl), shifted = Array.from(s1, ch => String.fromCharCode(ch.charCodeAt(0) - 3)).join('');
          const j = JSON.parse(atob(shifted.split('').reverse().join('')));
          add(j.source, 'hls'); add(j.direct_access_url, 'mp4');
        } catch (e) { BZ.log('voe: could not read the page data'); }
      }
    }
    if (!out.length) { BZ.log('voe: no link on ' + host + ' (' + body.length + ' chars)'); }
    return out;
  },

  /* Doodstream family: embed page -> /pass_md5/ token -> direct mp4 */
  async doodFull(src, name, referer) {
    const embed = src.replace('/d/', '/e/');
    const r = await BZ.get(embed, { referer: referer ? referer + '/' : this.host(embed) + '/' });
    const out = await this.dood(embed, name, this.fix(r.body));
    if (!out) { BZ.log('dood: no pass_md5 on ' + this.host(embed) + ' (' + String(r.body || '').length + ' chars)'); }
    return out || [];
  },

  async dood(src, name, body0) {
    const embed = src.replace('/d/', '/e/'), host = this.host(embed);
    const md = body0.match(/\/pass_md5\/[^']*/);
    if (!md) { return null; }
    const r = await BZ.get(host + md[0], { referer: embed });
    const al = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let rnd = ''; for (let i = 0; i < 10; i++) { rnd += al[Math.floor(Math.random() * al.length)]; }
    const u = String(r.body || '').trim() + rnd + '?token=' + md[0].split('/').pop() + '&expiry=' + Date.now();
    if (!/^https?:/i.test(u)) { BZ.log('dood: bad link'); return []; }
    return [{ name, url: u, type: 'mp4', headers: { referer: host + '/' } }];
  },

  /* Players that build their link with scripts or keys that change often (Megacloud family, Abyss): the hidden browser loads the
     player and we take the playlist it asks for, so nothing depends on a key we would have to chase. */
  SNIFF: /(?:megacloud|rapid-?cloud|vidcloud|rabbitstream|dokicloud|videostr|mcloud|megaplay|vidwish|abyss(?:cdn)?|short\.icu|hydrax|playerx|player\.zoro)/i,
  async sniff(src, name, referer) {
    let nat = false; try { nat = !!(window.BZNet && String(window.BZNet.caps()).indexOf('webx') >= 0); } catch (e) { }
    if (!(BZ.browse && nat)) { BZ.log('sniff ' + this.host(src) + ': this phone build has no hidden browser'); return []; }
    const tap = "(function(){var t=0;function go(){try{var s=['.jw-icon-display','.vjs-big-play-button','.play-button','#player','video','.btn-play','[aria-label=Play]','button'];for(var i=0;i<s.length;i++){var e=document.querySelector(s[i]);if(e){e.click();break}}var v=document.querySelector('video');if(v){v.muted=true;v.play&&v.play()}}catch(x){}if(++t<8)setTimeout(go,1500)}go()})()";
    let r;
    try { r = await BZ.browse(src, { until: 'media', sniff: ['m3u8', 'mp4', 'vtt', 'srt'], timeout: 30000, referer: referer ? referer + '/' : undefined, js: tap }); }
    catch (e) { BZ.log('sniff ' + this.host(src) + ': ' + e.message); return []; }
    const subs = (r.media || []).filter(x => /^(vtt|srt)$/.test(x.type)).filter((x, i, l) => l.findIndex(y => y.url === x.url) === i).map(x => { const f = decodeURIComponent((x.url.split('?')[0].split('/').pop() || '').replace(/\.(vtt|srt)$/i, '')).replace(/[_-]+/g, ' ').trim(); return { lang: (f && !/^\d+$/.test(f) && f.length < 24) ? f.charAt(0).toUpperCase() + f.slice(1) : 'Subtitle', url: x.url }; });
    const out = (r.media || []).filter(x => /^(m3u8|mp4)$/.test(x.type) && !/(preview|thumb|sprite|ad[s_-])/i.test(x.url)).slice(0, 2).map(x => ({ name, url: x.url, type: x.type === 'm3u8' ? 'hls' : 'mp4', headers: { referer: this.host(r.url || src) + '/', origin: this.host(r.url || src) }, subs }));
    if (!out.length) { BZ.log('sniff ' + this.host(src) + ': no video request seen'); }
    return out;
  },

  /* Google Drive file: direct download address (large files need the confirm token from the warning page) */
  async gdrive(id, name) {
    const base = 'https://drive.usercontent.google.com/download?id=' + id + '&export=download';
    let url = base + '&confirm=t';
    try {
      const r = await BZ.get(base, { referer: 'https://drive.google.com/' });
      const b = String(r.body || '');
      if (/<form[^>]+id="download-form"/i.test(b)) {
        const f = {}; (b.match(/<input[^>]+type="hidden"[^>]*>/gi) || []).forEach(i => { const n = (i.match(/name="([^"]+)"/) || [])[1], v = (i.match(/value="([^"]*)"/) || [])[1]; if (n) { f[n] = v || ''; } });
        url = 'https://drive.usercontent.google.com/download?' + Object.keys(f).map(k => k + '=' + encodeURIComponent(f[k])).join('&');
      } else if (/Quota exceeded|Too many users/i.test(b)) { BZ.log('gdrive: quota exceeded for this file'); return []; }
    } catch (e) { BZ.log('gdrive: ' + e.message); }
    return [{ name, url, type: 'mp4', headers: { referer: 'https://drive.google.com/' } }];
  },

  /* Emturbovid / Turbovid: the playlist address sits in the player's data-hash (or urlPlay) */
  async turbo(src, name, referer) {
    if (src.indexOf('//') === 0) { src = 'https:' + src; }
    const host = this.host(src);
    const r = await BZ.get(src, { referer: referer ? referer + '/' : host + '/' });
    const body = this.clean(this.fix(r.body));
    const m = body.match(/data-hash=["']([^"']+\.m3u8[^"']*)["']/i) || body.match(/urlPlay\s*=\s*["']([^"']+)["']/i) || body.match(/(https?:\/\/[^'"\s<>]+\.m3u8[^'"\s<>]*)/i);
    if (!m) { BZ.log('turbo ' + host + ': no playlist (' + r.status + ', ' + body.length + ' chars)'); return []; }
    const u = m[1].indexOf('//') === 0 ? 'https:' + m[1] : m[1];
    return [{ name, url: u, type: 'hls', headers: { referer: host + '/', origin: host } }];
  },

  /* StreamWish / Filemoon / Vtbe / VidHide / Mp4Upload / MixDrop / Dood and other generic players */
  async packed(src, name, referer) {
    if (!/^https?:/i.test(src)) { return []; }
    let page = src.replace(/(streamwish[^/]*|wish[^/]*)\/f\//i, '$1/');
    let host = this.host(src);
    let r = await BZ.get(page, { referer: referer ? referer + '/' : host + '/' });
    let body = this.fix(r.body);
    if (/\/pass_md5\//.test(body)) { return (await this.dood(src, name, body)) || []; }
    const fi = body.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    if (fi && !/\.(m3u8|mp4)/.test(body) && !/p,a,c,k,e,d/.test(body)) {
      const ifr = new URL(this.clean(fi[1]), page).href;
      r = await BZ.get(ifr, { referer: page });
      body = this.fix(r.body); host = this.host(ifr) || host;
    }
    const pool = body + '\n' + this.unpack(body);
    const hd = { referer: this.host(src) + '/', origin: this.host(src) };
    const jw = this.jw(pool);
    const out = jw.urls.filter(u => /^(https?:)?\/\//i.test(u) || u[0] === '/').map(u => ({ name, url: u.indexOf('//') === 0 ? 'https:' + u : (u[0] === '/' ? host + u : u), type: this.type(u), headers: hd, subs: jw.subs }));
    if (!out.length) {
      const mp4 = pool.match(/player\.src\(\s*(?:\{[\s\S]*?src:\s*)?"([^"]+)"/) || pool.match(/wurl[\s\S]{0,20}?=\s*"([^"]+)";/);
      if (mp4) { const u = mp4[1].indexOf('//') === 0 ? 'https:' + mp4[1] : mp4[1]; out.push({ name, url: u, type: this.type(u), headers: hd }); }
    }
    if (!out.length) {
      const any = (pool.replace(/\\\//g, '/').match(/https?:\/\/[^'"\s<>\\]+\.m3u8[^'"\s<>\\]*/) || pool.replace(/\\\//g, '/').match(/https?:\/\/[^'"\s<>\\]+\.mp4[^'"\s<>\\]*/) || [])[0];
      if (any) { out.push({ name, url: any, type: this.type(any), headers: hd }); }
    }
    if (!out.length) { BZ.log('player ' + host + ': no video link (' + body.length + ' chars)'); }
    return out;
  }
};
/*EXT-END*/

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
  id: 'donghuastream',
  name: 'Donghua Stream',
  version: 16,
  base: 'https://donghuastream.org',
  test: 'martial universe',
  alts: ['https://donghuastream.org', 'https://donghuastream.com'],

  /* pages from the hidden browser can arrive with every space turned into '+': undo that so tags and classes work */
  fix(b) { b = String(b || ''); return /<[a-z][a-z0-9]*\+[a-z-]+=/i.test(b) ? b.replace(/\+/g, ' ') : b; },

  async get(path) {
    const r = await BZ.get(BZ.abs(path, this.base), { referer: this.base + '/' });
    if (r.status < 200 || r.status >= 300) { throw new Error('Site answered ' + r.status + (r.status === 403 || r.status === 503 ? ' (blocked by Cloudflare)' : '')); }
    BZ.log('page ' + r.status + ', ' + String(r.body || '').length + ' chars, plus-fix ' + (this.fix(r.body) !== String(r.body || '')) + ', title: ' + ((String(r.body || '').match(/<title[^>]*>([^<]*)/i) || [])[1] || '-').trim().slice(0, 60));
    return BZ.html(this.fix(r.body));
  },

  /* a page of a show or an episode has a title; when this address answers with the home page, ask the other addresses of the site */
  async getGood(path) {
    const d = await this.get(path);
    if (d.querySelector('h1.entry-title')) { return d; }
    const alts = (this.alts || []).filter(b => b && b !== this.base);
    for (const b of alts) {
      try {
        const r = await BZ.get(BZ.abs(path, b), { referer: b + '/' });
        if (r.status < 200 || r.status >= 300) { continue; }
        const d2 = BZ.html(this.fix(r.body));
        BZ.log('other address ' + b + ': ' + (d2.querySelector('h1.entry-title') ? 'show page found' : 'home page again'));
        if (d2.querySelector('h1.entry-title')) { return d2; }
      } catch (e) { BZ.log('other address ' + b + ': ' + e.message); }
    }
    return d;
  },

  /* JSON may arrive wrapped in an HTML page (browser view of a JSON url); unwrap it and show a snippet if it is still not JSON */
  parse(body) {
    let t = String(body || '').trim();
    if (t[0] === '<') {
      const m = t.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
      if (m) { t = m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }
      else { const a = t.indexOf('{'), z = t.lastIndexOf('}'); if (a >= 0 && z > a) { t = t.slice(a, z + 1); } }
    }
    try { return JSON.parse(t); } catch (e) { throw new Error('Site sent a page, not data: ' + String(body || '').replace(/\s+/g, ' ').slice(0, 90)); }
  },

  /* real poster url: lazy-load attributes, srcset, or a plain <img> inside <noscript>; never a data: placeholder */
  pic(root) {
    if (!root) { return ''; }
    const imgs = root.tagName === 'IMG' ? [root] : [...root.querySelectorAll('img')];
    for (const im of imgs) {
      for (const a of ['data-src', 'data-lazy-src', 'data-original', 'data-lazy', 'data-srcset', 'srcset', 'src']) {
        let v = (im.getAttribute(a) || '').trim().split(/\s+/)[0];
        if (v && !/^data:/i.test(v)) { return EX.API + '/proxy?url=' + encodeURIComponent(BZ.abs(v, this.base)) + '&referer=' + encodeURIComponent(this.base + '/'); }
      }
    }
    const m = (root.innerHTML || '').match(/<noscript[^>]*>[\s\S]*?src=["']([^"']+)["']/i);
    return m && !/^data:/i.test(m[1]) ? BZ.abs(m[1], this.base) : '';
  },

  card(el) {
    const a = el.querySelector('a');
    const img = el.querySelector('img');
    const tt = el.querySelector('.tt');
    const t = tt ? (tt.querySelector('h2') || tt) : null;
    return {
      id: a ? new URL(a.getAttribute('href'), this.base).pathname : '',
      title: t ? t.textContent.trim() : (a ? (a.getAttribute('title') || '').trim() : ''),
      poster: this.pic(el),
      badge: (el.querySelector('.epx') || {}).textContent ? el.querySelector('.epx').textContent.trim() : ''
    };
  },


  cards(d, label) {
    let list = [...d.querySelectorAll('.listupd article, .listupd .bs, article.bs, .bsx')].map(x => this.card(x.closest('article, .bs') || x)).filter(x => x.id && x.title);
    if (!list.length) {
      const seen = {};
      d.querySelectorAll('a[href]').forEach(a => {
        const img = a.querySelector('img'); if (!img) { return; }
        let p; try { p = new URL(a.getAttribute('href'), this.base); } catch (e) { return; }
        if (p.origin !== new URL(this.base).origin || p.pathname.length < 3 || /^\/(page|genre|tag|category|az-lists|season|studio|author|wp-)/.test(p.pathname) || seen[p.pathname]) { return; }
        seen[p.pathname] = 1;
        const title = (a.getAttribute('title') || img.getAttribute('alt') || a.textContent || '').trim();
        if (title) { list.push({ id: p.pathname, title, poster: this.pic(img), badge: '' }); }
      });
    }
    if (!list.length) { BZ.log((label || 'cards') + ': nothing found. classes: ' + [...new Set([...d.querySelectorAll('[class]')].slice(0, 400).map(e => e.className).filter(c => typeof c === 'string'))].slice(0, 25).join(' | ').slice(0, 400)); }
    return list;
  },

  /* Home rows, in this order: Latest episodes, Trending, (the app adds News), Movies, Top rated, Ongoing, Completed.
     The site's own home sections come first; the rest are its list pages (/anime/?order=... and ?status=...). */
  async home() {
    const sigOf = it => it.slice(0, 6).map(i => i.id).join(',');
    const site = [];
    try {
      const d = await this.get('/');
      d.querySelectorAll('.bixbox').forEach(box => {
        const h = box.querySelector('.releases h2, .releases h3');
        const items = this.cards(box, 'home');
        if (h && items.length) { site.push({ title: h.textContent.trim(), items }); }
      });
    } catch (e) { BZ.log('home page: ' + e.message); }
    const LISTS = [
      ['Latest updated', '/anime/?status=&type=&order=update'],
      ['Popular', '/anime/?status=&type=&order=popular'],
      ['Movies', '/anime/?status=&type=movie&order=update'],
      ['Top rated', '/anime/?status=&type=&order=rating'],
      ['Ongoing', '/anime/?status=ongoing&type=&order=update'],
      ['Completed', '/anime/?status=completed&type=&order=update']
    ];
    const got = await Promise.all(LISTS.map(async x => {
      try { const it = this.cards(await this.get(x[1]), x[0]); return it.length >= 4 ? { title: x[0], items: it, next: async n => this.cards(await this.get(x[1].replace('/anime/?', '/anime/?page=' + n + '&')), x[0]) } : null; }
      catch (e) { BZ.log('row ' + x[0] + ': ' + e.message); return null; }
    }));
    const pool = site.concat(got.filter(Boolean));
    const find = rx => pool.filter(r => rx.test(r.title) && r.items.length)[0];
    const WANT = [
      ['Latest episodes', () => find(/latest|release|recent/i) || find(/latest updated/i)],
      ['Trending', () => find(/trend|hot/i) || find(/^popular$/i)],
      ['Movies', () => find(/^movies$/i)],
      ['Top rated', () => find(/top rated/i)],
      ['Ongoing', () => find(/^ongoing$/i)],
      ['Completed', () => find(/^completed$/i)]
    ];
    const sig = {}, rows = [];
    WANT.forEach(w => {
      const r = w[1](); if (!r) { return; }
      const k = sigOf(r.items); if (sig[k]) { return; }
      sig[k] = 1; rows.push({ title: w[0], items: r.items, next: r.next });
    });
    if (!rows.length) { pool.forEach(r => { const k = sigOf(r.items); if (r.items.length && !sig[k]) { sig[k] = 1; rows.push(r); } }); }
    BZ.log('Donghua Stream home rows: ' + rows.map(r => r.title + ' (' + r.items.length + ')').join(', '));
    return { rows: rows.slice(0, 10) };
  },

  async search(q, page) {
    const d = await this.get((page && page > 1 ? '/page/' + page : '') + '/?s=' + encodeURIComponent(q));
    return this.cards(d, 'search');
  },

  eplist(d) { return EX.eplist(d, this.base); },

  async details(id) {
    let d = await this.getGood(id), eps = this.eplist(d);
    BZ.log('details id: ' + id + ', series list on page: ' + eps.length + ', title tag: ' + (d.querySelector('h1.entry-title') ? 'yes' : 'NO (this is not a show page)'));
    if (!eps.length) {
      /* home cards often point at an episode page: go to its series page */
      const cand = [];
      /* a show link without /anime/ in it can answer with the home page: the show page lives under /anime/ */
      if (!/^\/anime\//.test(String(id))) {
        const slug = String(id).replace(/^\/+|\/+$/g, '');
        if (slug && slug.indexOf('/') < 0) { cand.push('/anime/' + slug + '/'); const sg = slug.replace(/-(?:episode|ep)-\d+.*$/i, ''); if (sg !== slug) { cand.push('/anime/' + sg + '/'); } }
      }
      d.querySelectorAll('.nvsc a[href], .ts-breadcrumb a[href*="/anime/"], a[itemprop="item"][href*="/anime/"], .infox a[href*="/anime/"], .det a[href*="/anime/"]').forEach(a => cand.push(new URL(a.getAttribute('href'), this.base).pathname));
      const m = String(id).match(/\/([^/]+?)-(?:episode|ep)-\d+/i);
      if (m) { cand.push('/anime/' + m[1] + '/'); }
      for (const c of cand.filter((x, i) => x && x !== id && cand.indexOf(x) === i).slice(0, 4)) {
        try { const d2 = await this.getGood(c), e2 = this.eplist(d2); if (e2.length) { d = d2; eps = e2; BZ.log('series page: ' + c); break; } } catch (e) {}
      }
    }
    const txt = s => { const e = d.querySelector(s); return e ? e.textContent.trim() : ''; };
    const img = d.querySelector('.thumb') || d.querySelector('.thumb img');
    if (!eps.length) { eps.push({ id, number: '1', title: txt('h1.entry-title') }); }
    else { eps = await EX.more(eps, this); }
    return {
      title: txt('h1.entry-title'),
      poster: this.pic(img),
      description: txt('.entry-content'),
      genres: [...d.querySelectorAll('.genxed a')].map(a => a.textContent.trim()),
      ...bzXtra(d, this.base, h => { try { return new URL(h, this.base).pathname; } catch (e) { return ''; } }, im => this.pic(im)),
      episodes: eps
    };
  },


  async streams(id) {
    const d = await this.getGood(id);
    const items = [];
    d.querySelectorAll('select.mirror option, option[data-index]').forEach(o => {
      const v = (o.getAttribute('value') || '').trim(); if (!v) { return; }
      let src = '';
      if (/^https?:\/\//i.test(v)) { src = v; }
      else { try { const m = atob(v).match(/src=["']([^"']+)["']/i); if (m) { src = m[1]; } } catch (e) {} }
      if (src) { items.push({ src, name: o.textContent.trim() || 'Server' }); }
    });
    if (!items.length) {
      d.querySelectorAll('iframe[src], iframe[data-src], meta[itemprop=embedUrl]').forEach(x => {
        const u = x.getAttribute('src') || x.getAttribute('data-src') || x.getAttribute('content');
        if (u && /^(https?:)?\/\//i.test(u)) { items.push({ src: u.indexOf('//') === 0 ? 'https:' + u : u, name: 'Player ' + (items.length + 1) }); }
      });
    }
    BZ.log('mirrors found: ' + items.length + ' (' + items.map(x => x.src.replace(/^https?:\/\//, '').slice(0, 25)).join(', ') + ')');
    const out = [], embeds = [];
    /* direct links first, then the web version of any server we could not open directly */
    /* highest picture quality first (Rumble up to 4K/2K, ok.ru, Dailymotion); ties keep Rumble > ok.ru > Dailymotion; web versions always last */
    const rank = x => /rumble\.com/i.test(x.url) ? 0 : /okcdn|ok\.ru/i.test(x.url) ? 1 : /dailymotion|dmcdn/i.test(x.url) ? 2 : 3;
    const sorted = () => { const l = out.slice(); l.forEach((x, i) => { x.i0 = i; }); l.sort((x, y) => (y.h || 0) - (x.h || 0) || rank(x) - rank(y) || x.i0 - y.i0); return l; };
    /* every server is opened at the same time; the app starts playing as soon as the first one answers */
    await Promise.all(items.map(async it => {
      const src = BZ.abs(it.src, this.base), name = it.name;
      if (!EX.allowed(src)) { return; }
      let rs = []; try { rs = await EX.resolve(src, name, this.base); } catch (e) { BZ.log('server ' + name + ': ' + e.message); }
      rs.forEach(x => out.push(x));
      BZ.log('server ' + name + ': ' + (rs.length ? rs.length + ' link(s), ' + rs.map(x => x.quality || x.type).join('/') : 'no direct link') + ' <- ' + src.replace(/^https?:\/\//, '').slice(0, 40));
      if (!rs.length || /dailymotion\.com/i.test(src)) { embeds.push({ name: name + ' (web)', url: src, type: 'embed' }); }
      if (rs.length) { try { BZ.part && BZ.part(id, sorted()); } catch (e) { } }
    }));
    return sorted().concat(embeds);
  }
}, { id: 'donghuastream', key: 'donghuastream', domains: ['https://donghuastream.org', 'https://donghuastream.com'], valid: /listupd/ }));
