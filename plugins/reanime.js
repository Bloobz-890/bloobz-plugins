/* ReAnime plugin for BlooBZ (reanime.to). */
(() => {
  const BASE = 'https://reanime.to';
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

  BZ.register({
    id: 'reanime',
    name: 'ReAnime',
    version: 15,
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
            if (items.length) { rows.push({ title: section[1], items }); }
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

    async streams(id) {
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
      /* FlixCloud download files (the same files the CloudStream plugin plays): the embed id gives a data page that holds a file id and a token */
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
        const url = base + '/download/' + fileId + '?token=' + token;
        let status = '';
        try {
          const pr = await Promise.race([BZ.get(base + '/download/' + fileId + '/progress?token=' + token, fhead), new Promise(res => setTimeout(() => res({ status: 0, body: '' }), 6000))]);
          const all = String(pr.body || '').match(/"status":"(\w+)"/g) || []; status = all.length ? all[all.length - 1].replace(/"status":"|"/g, '') : String(pr.status || 'no answer');
        } catch (e) { status = 'error'; }
        /* the file is built on their side: wait until a small range request is answered, so the player does not meet a 404 */
        let ready = false, code = 0;
        for (let t = 0; t < 6 && !ready; t++) {
          try {
            const rr = await Promise.race([BZ.nat(url, { method: 'GET', headers: { range: 'bytes=0-1', referer: FLIX + '/' }, ua: FUA }), new Promise(res => setTimeout(() => res({ status: 0 }), 4000))]);
            code = rr.status; ready = code === 200 || code === 206;
          } catch (e) { code = -1; }
          if (!ready) { await new Promise(res => setTimeout(res, 2500)); }
        }
        BZ.log('ReAnime file ' + fileId + ' build ' + status + ', first bytes answer ' + code + (ready ? ' (ready)' : ' (not ready yet)'));
        return { fileId, size, quality: (res.match(/(\d{3,4})p/) || [])[1] || '', url, ready };
      };
      const embeds = [];
      servers.forEach(server => {
        const link = unesc(server.dataLink || server.url || server.link || '');
        if (!link || seen[link]) { return; }
        seen[link] = 1;
        let eid = '', vv = 0; try { const u = new URL(link); eid = u.pathname.split('/').filter(Boolean).pop() || ''; vv = Number(u.searchParams.get('v')) || 0; } catch (e) { }
        embeds.push({ name: server.serverName || server.name || 'Server', link, eid, vv });
      });
      BZ.log('ReAnime embeds: ' + embeds.map(e => e.name + ' ' + e.link.replace(/^https?:\/\//, '').slice(0, 60)).join(' | '));
      const gotFile = {};
      await Promise.all(embeds.map(async em => {
        if (!em.eid) { return; }
        await Promise.all([em.vv].map(async v => {
          try {
            const f = await flixFile(em.eid, v);
            if (gotFile[f.fileId]) { BZ.log('ReAnime ' + em.name + ' variant ' + v + ': same file as another server, skipped'); return; } gotFile[f.fileId] = 1;
            BZ.log('ReAnime ' + em.name + ' variant ' + v + ': file ' + f.fileId + ' ' + f.size + ' ' + f.quality + 'p');
            out.push({ name: em.name + (f.size ? ' ' + f.size : '') + (f.ready ? '' : ' (preparing)'), url: f.url, type: 'mp4', quality: f.quality ? f.quality + 'p' : 'Auto', headers: fhead });
          } catch (e) { BZ.log('ReAnime ' + em.name + ' variant ' + v + ': ' + e.message); }
        }));
      }));
      /* anything that gave no file stays as a web page */
      embeds.forEach(em => { if (!out.length) { out.push({ name: em.name + ' (web)', url: em.link, type: 'embed', quality: 'Auto' }); } });
      if (!out.length) {
        throw new Error(serverError
          ? 'Could not load ReAnime servers for episode ' + ep + ': ' + serverError
          : 'No ReAnime servers returned for episode ' + ep + (anilistId || tmdbId ? '.' : ' (AniList/TMDB IDs were not found on the watch page).'));
      }
      return out;
    }
  });
})();
