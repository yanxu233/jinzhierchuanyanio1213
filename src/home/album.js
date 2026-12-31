/* yanio · 桌面：相册 */
(function () {
  const H = window.Home;
  const $ = H.$;
  const esc = H.esc, uid = H.uid, dayLabel = H.dayLabel;
  const Y = window.Y || {};
  const RK = Y.recordkit || {};
  const ALL = '__all__', NONE = '__none__';
  let albumState = RK.createState();

  /* 联系人手机里直接跑桌面同一份原生相册页（H.pov==='ta'）：数据换成 TA 手机相册适配 */
  const POV = !!(H && H.pov === 'ta');
  const PA = POV && H.povAlbum ? H.povAlbum : null;
  function photos(){ return PA ? PA.photos() : H.S.photos; }
  function setPhotos(arr){ if (PA) PA.setPhotos(arr); else H.S.photos = arr; }
  function cats(){ return PA ? PA.cats() : (Array.isArray(H.S.photoCats) ? H.S.photoCats : []); }
  function setCats(arr){ if (PA) PA.setCats(arr); else H.S.photoCats = arr; }
  function catOf(p){ return p && typeof p.cat === 'string' ? p.cat : ''; }
  function save(){ if (PA) { return PA.save() !== false; } return H.save() !== false; }

  /* 宫格只加载 360px 缩略图，大图在打开大图时才用；旧照片没有 thumb 时退回原图 */
  function photoImg(p, extra, full){
    const M = window.Y && window.Y.store && window.Y.store.media;
    let ref = p && p.src;
    if(!full && p && p.thumb) ref = p.thumb;
    const src = H.photoSrc(ref ? { src: ref } : p);
    const mref = (!src && M && M.isRef && ref && M.isRef(ref)) ? ref : '';
    return '<img ' + (src ? 'src="' + esc(src) + '" ' : '') +
      (mref ? 'data-mref="' + esc(mref) + '" ' : '') +
      (full ? '' : 'data-photo-img="1" ') +
      (full ? 'decoding="async" ' : 'loading="lazy" decoding="async" ') +
      'alt="" ' + (extra || '') + '>';
  }
  function hydratePhotos(root){
    const M = window.Y && window.Y.store && window.Y.store.media;
    if(!M) return;
    root.querySelectorAll('img[data-mref]').forEach(function(im){
      const ref = im.getAttribute('data-mref');
      const direct = M.src ? M.src(ref) : '';
      if(direct){ im.src = direct; im.removeAttribute('data-mref'); return; }
      if(M.ensureDisplay){
        /* 只取 Blob 的 object URL，不再把整张 dataURL 塞回 DOM 属性 */
        M.ensureDisplay(ref).then(function(u){
          if(u && im.isConnected){ im.src = u; im.removeAttribute('data-mref'); }
        }, function(){});
        return;
      }
      if(!M.getRaw) return;
      M.getRaw(M.nameFrom(ref)).then(function(v){
        if(v && im.isConnected){ im.src = v; im.removeAttribute('data-mref'); }
      }, function(){});
    });
  }

  function urlName(raw){
    if(/^data:image\//i.test(raw)) return '粘贴的图片';
    try {
      const u = new URL(raw, location.href);
      const seg = decodeURIComponent((u.pathname.split('/').filter(Boolean).pop() || '').replace(/\.[a-z0-9]{1,6}$/i, ''));
      return (seg || u.hostname || '网络图片').slice(0, 24);
    } catch(e){ return '网络图片'; }
  }
  function parseLinks(raw){
    const out = [];
    String(raw || '').split(/[\s，、]+/).forEach(function(x){
      const u = x.trim().replace(/^[<"'（(]+|[>"'）)]+$/g, '');
      if(!u || !/^(https?:\/\/|data:image\/)/i.test(u)) return;
      if(out.indexOf(u) < 0) out.push(u);
    });
    return out.slice(0, 200);
  }

  /* ---------------- 相册 ---------------- */
  /* 删照片时清掉 IndexedDB 大图与缩略图；只回收没有任何数据再引用的媒体，
     避免误删聊天 / 素材库共用的 mref 或重复照片共用的同一张图 */
  function dropMedia(list){
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      if(!M) return;
      const seen = {};
      const refs = [];
      (list || []).forEach(function(p){
        if(!p) return;
        [p.src, p.thumb, p.ref].forEach(function(v){
          if(typeof v === 'string' && M.isRef && M.isRef(v) && !seen[v]) { seen[v] = 1; refs.push(v); }
        });
      });
      refs.forEach(function(ref){
        const job = M.removeIfUnused ? M.removeIfUnused(ref) : Promise.resolve();
        if(job && job.catch) job.catch(function(){});
      });
    } catch(e){}
  }

  const ALBUM_PAGE_SIZE = 36;

  function buildAlbum(el){
    let filter = ALL;
    let mode = '';
    let batch = false;
    let sel = {};
    let page = 1;
    let thumbQueue = [];
    let thumbQueued = {};
    let thumbBusy = false;
    let thumbDirty = 0;
    let thumbSaveTimer = 0;

    function listFor(key){
      const all = photos();
      if(key === ALL) return all.slice();
      if(key === NONE) return all.filter(function(p){ return !catOf(p); });
      return all.filter(function(p){ return catOf(p) === key; });
    }

    function headHtml(){
      const list = listFor(filter);
      const chipList = ['<button class="album-chip' + (filter === ALL ? ' on' : '') + '" type="button" data-acat="' + ALL + '">全部</button>',
        '<button class="album-chip' + (filter === NONE ? ' on' : '') + '" type="button" data-acat="' + NONE + '">未分类</button>']
        .concat(cats().map(function(c){
          return '<button class="album-chip' + (filter === c ? ' on' : '') + '" type="button" data-acat="' + esc(c) + '">' + esc(c) + '</button>';
        })).join('');
      const allCount = photos().length;
      return '<div class="rp-card album-sum">' +
          '<div class="rp-top"><span class="rp-name">' + list.length + ' 张照片</span>' +
            '<span class="rp-badge">' + cats().length + ' 个分类</span></div>' +
          '<div class="rp-fields"><div class="album-acts">' +
            '<button class="id-btn" type="button" id="a-cats">分类</button>' +
            '<button class="id-btn" type="button" id="a-links">链接导入</button>' +
            '<label class="id-btn">添加照片<input type="file" accept="image/*" id="a-file" class="x-file-off" tabindex="-1" aria-hidden="true"></label>' +
            (POV && PA ? '<button class="id-btn" type="button" id="a-card">字卡 +1</button>' : '') +
            (batch || photos().length
              ? '<button class="id-btn' + (batch ? ' dark' : '') + '" type="button" id="a-batch">' + (batch ? '退出批量' : '批量管理') + '</button>'
              : '') +
          '</div>' +
          (allCount > 200 ? '<div class="rp-hint album-hint">已经有 ' + allCount + ' 张照片，照片多会占内存；建议按分类整理并删掉不需要的。</div>' : '') +
          '</div>' +
        '</div>' +
        '<div class="album-cats">' + chipList + '</div>';
    }

    function extraHtml(){
      if(mode === 'cats'){
        const rows = cats().map(function(c){
          const n = photos().filter(function(p){ return catOf(p) === c; }).length;
          return '<div class="album-cat-row"><span>' + esc(c) + '</span><em>' + n + ' 张</em>' +
            '<button class="st-del" type="button" data-delcat="' + esc(c) + '" aria-label="删除分类">×</button></div>';
        }).join('');
        return '<div class="rp-card album-box">' +
          '<div class="rp-top"><span class="rp-name">管理分类</span><span class="rp-badge">照片会回到未分类</span></div>' +
          '<div class="rp-fields"><div class="add-row"><input type="search" class="id-input" id="a-newcat" maxlength="12" placeholder="新分类名，例如：冬天">' +
          '<button class="id-btn" type="button" id="a-addcat">新建</button></div></div>' +
          '<div class="album-cat-list">' + (rows || '<div class="id-empty">还没有分类，先新建一个。</div>') + '</div>' +
          '</div>';
      }
      if(mode === 'links'){
        const cur = filter === ALL || filter === NONE ? '' : filter;
        return '<div class="rp-card album-box">' +
          '<div class="rp-top"><span class="rp-name">批量链接导入</span><span class="rp-badge">http(s) / data:image</span></div>' +
          '<div class="rp-fields">' +
            '<button class="id-input dd-btn" type="button" id="a-linkcat" data-v="' + esc(cur) + '">' +
              esc(cur || '未分类') + '</button>' +
            '<textarea class="id-input" id="a-urls" rows="4" spellcheck="false" placeholder="https://example.com/a.jpg&#10;https://example.com/b.png"></textarea>' +
            '<div class="add-row"><span class="rp-hint add-note">每行一个图片链接。</span>' +
            '<button class="id-btn" type="button" id="a-doimport">开始导入</button></div>' +
          '</div>' +
          '</div>';
      }
      return '';
    }

    function photoFields(p){
      return [p.cap || '', catOf(p) || '', p.kind === 'video' ? '视频' : '照片',
        dayLabel(p.at || 0), RK.dayLabel ? RK.dayLabel(p.at || 0) : '', p.id || ''];
    }
    function filteredAlbum(){
      const base = listFor(filter).slice().sort(function(a, b){ return (b.at || 0) - (a.at || 0); });
      const list = RK.filter(base, {
        state: albumState,
        ts: function(p){ return p.at || 0; },
        fields: photoFields
      }).list;
      return { base: base, list: list };
    }
    function photoBtnHtml(p, parsed){
      const on = batch && !!sel[p.id];
      const hi = function (v) { return parsed ? RK.highlight(v || '', parsed) : esc(v || ''); };
      return '<button class="photo' + (on ? ' on' : '') + '" data-photo="' + esc(p.id) + '"' +
        (batch ? ' aria-pressed="' + (on ? 'true' : 'false') + '"' : '') + '>' +
        (batch ? '<i class="photo-check" aria-hidden="true"></i>' : '') +
        (p.kind === 'video'
          ? (p.thumb
              ? photoImg(p) + '<em class="photo-play">▶</em>'
              : '<video src="' + esc(H.photoSrc(p)) + '" muted playsinline preload="metadata"></video><em class="photo-play">▶</em>')
          : photoImg(p)) +
        (catOf(p) ? '<em class="photo-cat">' + hi(catOf(p)) + '</em>' : '') +
        '<span>' + hi(p.cap || '') + '</span></button>';
    }
    function gridInnerHtml(){
      const res = filteredAlbum();
      if (!res.base.length) {
        return '<div class="album-empty">' + (filter === ALL
          ? '还没有照片，点「添加照片」或「链接导入」放几张进来。'
          : '这个分类还没有照片。') + '</div>';
      }
      if (!res.list.length) {
        return '<div class="album-empty">没有符合条件的照片。<br>换个关键词或日期试试。</div>';
      }
      const parsed = RK.parseQuery(albumState.query);
      const groups = RK.groups(res.list, { ts: function(p){ return p.at || 0; }, state: albumState });
      const limit = page * ALBUM_PAGE_SIZE;
      const shownGroups = trimGroups(groups, limit);
      let html = RK.groupsHtml(shownGroups, {
        state: albumState,
        dayItemsClass: 'album-grid',
        renderItem: function(p){ return photoBtnHtml(p, parsed); }
      });
      if(shownGroups.length && res.list.length > limit){
        html += '<div class="album-more"><button class="id-btn" type="button" id="a-more">加载更多（还有 ' +
          (res.list.length - limit) + ' 张）</button></div>';
      } else if(res.list.length > ALBUM_PAGE_SIZE){
        html += '<div class="album-end">已显示全部 ' + res.list.length + ' 张</div>';
      }
      return html;
    }
    function trimGroups(groups, limit){
      let left = limit;
      const out = [];
      (groups || []).forEach(function(g){
        if(left <= 0) return;
        const days = [];
        (g.days || []).forEach(function(d){
          if(left <= 0) return;
          const items = (d.items || []).slice(0, left);
          if(!items.length) return;
          left -= items.length;
          days.push({ key: d.key, label: d.label, count: d.count, items: items });
        });
        if(days.length) out.push({ key: g.key, label: g.label, count: g.count, items: days.reduce(function(a, d){ return a.concat(d.items); }, []), days: days });
      });
      return out;
    }
    function shownList(){
      const res = filteredAlbum();
      return res.list.slice(0, page * ALBUM_PAGE_SIZE);
    }
    function gridHtml(){
      const res = filteredAlbum();
      const shown = res.list.length;
      const total = res.base.length;
      if (!res.base.length) return gridInnerHtml();
      return RK.barHtml({
        id: 'a-q',
        state: albumState,
        total: total,
        shown: shown,
        extraActive: filter !== ALL,
        placeholder: '搜说明、分类或日期… 多词/“短语”/-排除'
      }) + '<div id="a-grid">' + gridInnerHtml() + '</div>';
    }

    function batchBarHtml(){
      const vis = filteredAlbum().list;
      const n = Object.keys(sel).length;
      const allOn = vis.length > 0 && vis.every(function(p){ return sel[p.id]; });
      return '<div class="album-batch">' +
        '<b>已选 ' + n + ' 张</b>' +
        '<span class="album-batch-acts">' +
          '<button class="id-btn" type="button" data-batch-all' + (vis.length ? '' : ' disabled') + '>' + (allOn ? '取消全选' : '全选') + '</button>' +
          '<button class="id-btn" type="button" data-batch-move' + (n ? '' : ' disabled') + '>移到分类…</button>' +
          '<button class="id-btn danger" type="button" data-batch-del' + (n ? '' : ' disabled') + '>删除所选</button>' +
        '</span>' +
      '</div>';
    }

    function refreshAlbumGrid(){
      const box = el.querySelector('#a-grid');
      if (!box) return;
      box.innerHTML = gridInnerHtml();
      bindGrid();
      hydratePhotos(el);
      const res = filteredAlbum();
      const cnt = el.querySelector('.pg-album [data-rk-count]');
      if (cnt) cnt.textContent = RK.countText(res.list.length, res.base.length, RK.stateHasFilter(albumState) || filter !== ALL);
      queueThumbs(shownList());
    }

    /* 老照片没有 thumb：按顺序一张张补，读完一张再读下一张，避免一次解码很多大图 */
    function enqueueThumb(p){
      if(!p || !p.id || p.kind === 'video' || p.thumb) return;
      if(!p.src || String(p.src).indexOf('mref:') !== 0) return;
      /* 手机里派生自聊天 / 素材的图不单独存缩略图，避免改动源数据 */
      if(POV && p._source && p._source !== 'phone' && p._source !== 'shot') return;
      if(thumbQueued[p.id]) return;
      thumbQueued[p.id] = 1;
      thumbQueue.push(p.id);
      pumpThumbs();
    }
    function queueThumbs(list){
      (list || []).forEach(enqueueThumb);
    }
    function markThumbDirty(){
      thumbDirty++;
      if(POV){
        if(thumbDirty >= 4 || !thumbQueue.length){ thumbDirty = 0; save(); }
        return;
      }
      if(thumbSaveTimer) clearTimeout(thumbSaveTimer);
      thumbSaveTimer = setTimeout(function(){
        thumbSaveTimer = 0;
        thumbDirty = 0;
        save();
      }, 700);
    }
    async function pumpThumbs(){
      if(thumbBusy) return;
      const M = window.Y && window.Y.store && window.Y.store.media;
      if(!M || typeof M.ensureThumb !== 'function') return;
      thumbBusy = true;
      try {
        while(thumbQueue.length && alive()){
          const id = thumbQueue.shift();
          const p = photos().find(function(x){ return x && x.id === id; });
          if(!p || p.kind === 'video' || p.thumb) continue;
          if(POV && p._source && p._source !== 'phone' && p._source !== 'shot') continue;
          let tr = '';
          try { tr = await M.ensureThumb(p.src); } catch(e){ tr = ''; }
          if(!tr) continue;
          const cur = photos().find(function(x){ return x && x.id === id; });
          if(!cur){
            if(M.removeIfUnused) Promise.resolve(M.removeIfUnused(tr)).catch(function(){});
            continue;
          }
          cur.thumb = tr;
          const active = (M.src && M.src(tr)) || '';
          el.querySelectorAll('[data-photo]').forEach(function(btn){
            if(btn.dataset.photo !== id) return;
            const im = btn.querySelector('img[data-photo-img]');
            if(!im) return;
            if(active){ im.src = active; im.removeAttribute('data-mref'); }
            else im.setAttribute('data-mref', tr);
          });
          markThumbDirty();
        }
      } finally {
        thumbBusy = false;
      }
      if(thumbQueue.length && alive()) pumpThumbs();
    }

    function alive(){
      return !!(el && el.isConnected && H.current === 'album' && (!H.panel || !H.panel.hidden));
    }
    function draw(){
      if(!alive()) return;
      page = 1;
      el.innerHTML = '<div class="rp-sec rp-page pg-album">' +
        H.hero('ALBUM', '照片都在这',
          '拍下的、导入的照片都收在这里；点一张可以看大图、加滤镜或换分类。') +
        headHtml() + extraHtml() + (batch ? batchBarHtml() : '') + gridHtml() + '</div>';
      bindHead();
      bindExtra();
      bindBatch();
      bindGrid();
      hydratePhotos(el);
      queueThumbs(shownList());
      const albumRoot = el.querySelector('.pg-album');
      if (RK.bind && albumRoot) RK.bind(albumRoot, { state: albumState, onChange: function(){
        page = 1;
        refreshAlbumGrid();
      } });
    }

    function bindHead(){
      el.querySelectorAll('[data-acat]').forEach(function(b){
        b.addEventListener('click', function(){ filter = b.dataset.acat; mode = ''; sel = {}; draw(); });
      });
      const c = $('#a-cats', el);
      if(c) c.addEventListener('click', function(){ mode = mode === 'cats' ? '' : 'cats'; batch = false; sel = {}; draw(); });
      const l = $('#a-links', el);
      if(l) l.addEventListener('click', function(){ mode = mode === 'links' ? '' : 'links'; batch = false; sel = {}; draw(); });
      const bt = $('#a-batch', el);
      if(bt) bt.addEventListener('click', function(){
        batch = !batch;
        sel = {};
        if(batch) mode = '';
        draw();
      });
      const card = $('#a-card', el);
      if(card && PA) card.addEventListener('click', function(){
        const cat = PA.addCard();
        if(!cat) { H.toast('字卡库还没准备好'); return; }
        mode = '';
        batch = false;
        sel = {};
        filter = ALL;
        draw();
        H.toast('从字卡里加了一张照片 · ' + cat);
      });
      const f = $('#a-file', el);
      if(f) f.addEventListener('change', async function(e){
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if(!file) return;
        if(file.size > 25e6){ H.toast('照片太大了，请选 25MB 以内的'); return; }
        const typ = String(file.type || '').toLowerCase();
        if(typ && !/^image\//.test(typ) && !/\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i.test(String(file.name || ''))){
          H.toast('请选择图片文件'); return;
        }
        const cat = filter === ALL || filter === NONE ? '' : filter;
        const id = uid('p');
        const M = window.Y && window.Y.store && window.Y.store.media;
        try {
          if(!M || typeof M.savePhoto !== 'function') throw new Error('media');
          const res = await M.savePhoto('photo', file, { maxSide: 1280, filename: file.name || '' });
          if(!res || !res.ref) throw new Error('empty');
          const photo = { id: id, src: res.ref, cap: '新照片', cat: cat, at: Date.now() };
          if(res.thumb) photo.thumb = res.thumb;
          const before = photos().slice();
          photos().unshift(photo);
          if(!save()){
            setPhotos(before);
            if(M.removeIfUnused){ Promise.resolve(M.removeIfUnused(res.ref)).catch(function(){}); if(res.thumb) Promise.resolve(M.removeIfUnused(res.thumb)).catch(function(){}); }
            draw();
            H.toast('相册没有保存成功，可能是本地存储空间不足');
            return;
          }
          draw();
          H.toast('已添加照片');
        } catch(err){
          H.toast('这张图片没存进相册，请换一张或检查存储空间');
        }
      });
    }

    /* 远端图片先尝试下载到本地媒体库，跨域失败再退回原链接 */
    async function downloadImageUrl(u){
      try {
        if(typeof fetch !== 'function') return null;
        const ctl = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = ctl ? setTimeout(function(){ try { ctl.abort(); } catch(e){} }, 5000) : 0;
        let resp = null;
        try {
          resp = await fetch(u, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined });
        } finally {
          if(timer) clearTimeout(timer);
        }
        if(!resp || !resp.ok) return null;
        const ct = String((resp.headers && resp.headers.get && resp.headers.get('content-type')) || '').toLowerCase();
        const blob = await resp.blob();
        if(!blob || !blob.size || blob.size > 25e6) return null;
        const typ = String(blob.type || ct || '').toLowerCase();
        if(typ && !/^image\//.test(typ)) return null;
        return blob;
      } catch(e){ return null; }
    }

    function bindExtra(){
      const add = $('#a-addcat', el);
      if(add) add.addEventListener('click', function(){
        const input = $('#a-newcat', el);
        const name = input ? input.value.trim().slice(0, 12) : '';
        if(!name){ H.toast('先写一个分类名'); if(input) input.focus(); return; }
        if(cats().indexOf(name) >= 0){ H.toast('已经有这个分类了'); return; }
        cats().push(name);
        save();
        filter = name;
        mode = '';
        draw();
        H.toast('已新建分类');
      });
      const newcat = $('#a-newcat', el);
      if(newcat) newcat.addEventListener('keydown', function(e){
        if(e.key === 'Enter'){ e.preventDefault(); const b = $('#a-addcat', el); if(b) b.click(); }
      });

      const linkcat = $('#a-linkcat', el);
      if(linkcat) linkcat.addEventListener('click', function(){
        const items = [{ value: '', label: '未分类' }].concat(cats().map(function(c){
          return { value: c, label: c };
        }));
        H.dropPick({ anchor: linkcat, items: items, current: linkcat.dataset.v || '' }).then(function(v){
          if(v === null) return;
          linkcat.dataset.v = v;
          linkcat.textContent = v || '未分类';
        });
      });

      el.querySelectorAll('[data-delcat]').forEach(function(b){
        b.addEventListener('click', function(){
          const name = b.dataset.delcat;
          H.confirm('删除分类', '删除分类「' + name + '」？照片会回到未分类。').then(function(ok){
            if(!ok) return;
            setCats(cats().filter(function(c){ return c !== name; }));
            photos().forEach(function(p){ if(catOf(p) === name) delete p.cat; });
            save();
            if(filter === name) filter = ALL;
            draw();
            H.toast('已删除分类');
          });
        });
      });

      const go = $('#a-doimport', el);
      if(go) go.addEventListener('click', async function(){
        if(go.disabled) return;
        go.disabled = true;
        try {
          const ta = $('#a-urls', el);
          const sel = $('#a-linkcat', el);
          const urls = parseLinks(ta ? ta.value : '');
          if(!urls.length){ H.toast('没有识别到图片链接'); return; }
          const cat = sel ? (sel.dataset.v || '') : '';
          const seen = {};
          photos().forEach(function(p){ if(p && p.src) seen[p.src] = 1; });
          const before = photos().slice();
          const addedRefs = [];
          const M = window.Y && window.Y.store && window.Y.store.media;
          let added = 0, failed = 0;
          for(let i = 0; i < urls.length; i++){
            const u = urls[i];
            if(seen[u]) continue;
            seen[u] = 1;
            const id = uid('p');
            let src = u, thumb = '';
            /* data:image 整段 base64 不能塞进 localStorage：走媒体库压成 Blob + 缩略图，
               存不进去（IDB 不可用 / 写入失败）就跳过并计数，不能退回把超长 base64 塞进相册 */
            if(/^data:image\//i.test(u)){
              if(u.length > 36e6){ failed++; continue; }
              try {
                if(M && typeof M.savePhoto === 'function'){
                  const res = await M.savePhoto('photo', u, { maxSide: 1280 });
                  if(res && res.ref && M.isRef && M.isRef(res.ref)){ src = res.ref; thumb = res.thumb || ''; }
                }
              } catch(err){}
              if(!M || !M.isRef || !M.isRef(src)){ failed++; continue; }
            } else {
              /* 远端图能读到就落到本地，离线也能看；跨域 / 失败退回原链接 */
              const blob = await downloadImageUrl(u);
              if(blob && M && typeof M.savePhoto === 'function'){
                try {
                  const res = await M.savePhoto('photo', blob, { maxSide: 1280, filename: u });
                  if(res && res.ref && M.isRef && M.isRef(res.ref)){ src = res.ref; thumb = res.thumb || ''; }
                } catch(err){}
              }
            }
            const photo = { id: id, src: src, cap: urlName(u), cat: cat, at: Date.now() - i };
            if(thumb) photo.thumb = thumb;
            photos().unshift(photo);
            if(M && M.isRef && M.isRef(src)) addedRefs.push(src);
            if(thumb && M && M.isRef && M.isRef(thumb)) addedRefs.push(thumb);
            added++;
          }
          const saved = added ? save() : true;
          if(!saved){
            /* 保存失败：整批回滚并清掉这次刚写进 IndexedDB 的图和缩略图，别让照片看着进来了刷新却没了 */
            setPhotos(before);
            try {
              addedRefs.forEach(function(ref){
                if(M && M.removeIfUnused) Promise.resolve(M.removeIfUnused(ref)).catch(function(){});
              });
            } catch(err){}
            mode = '';
            draw();
            H.toast('相册没有保存成功，可能是本地存储空间不足；这次导入没有生效');
            return;
          }
          mode = '';
          draw();
          if(added && failed) H.toast('已导入 ' + added + ' 张照片，' + failed + ' 张本地图片没存进相册');
          else if(added) H.toast('已导入 ' + added + ' 张照片');
          else if(failed) H.toast(failed + ' 张本地图片没存进相册，可能是本地存储空间不足或不可用');
          else H.toast('这些链接已经在相册里了');
        } finally {
          if(go.isConnected) go.disabled = false;
        }
      });
    }

    function syncBatchBar(){
      const bar = el.querySelector('.album-batch');
      if(!bar) return;
      const n = Object.keys(sel).length;
      const vis = listFor(filter);
      const allOn = vis.length > 0 && vis.every(function(p){ return sel[p.id]; });
      const b = bar.querySelector('b');
      if(b) b.textContent = '已选 ' + n + ' 张';
      const all = bar.querySelector('[data-batch-all]');
      if(all){ all.textContent = allOn ? '取消全选' : '全选'; all.disabled = !vis.length; }
      const mv = bar.querySelector('[data-batch-move]');
      if(mv) mv.disabled = !n;
      const del = bar.querySelector('[data-batch-del]');
      if(del) del.disabled = !n;
    }

    function toggleSel(id, btn){
      if(sel[id]) delete sel[id]; else sel[id] = 1;
      if(btn){
        btn.classList.toggle('on', !!sel[id]);
        btn.setAttribute('aria-pressed', sel[id] ? 'true' : 'false');
      }
      syncBatchBar();
    }

    function bindBatch(){
      const bar = el.querySelector('.album-batch');
      if(!bar) return;
      const all = bar.querySelector('[data-batch-all]');
      if(all) all.addEventListener('click', function(){
        const vis = filteredAlbum().list;
        const allOn = vis.length > 0 && vis.every(function(p){ return sel[p.id]; });
        if(allOn) sel = {};
        else vis.forEach(function(p){ sel[p.id] = 1; });
        el.querySelectorAll('.photo').forEach(function(b){
          const on = !!sel[b.dataset.photo];
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        syncBatchBar();
      });
      const mv = bar.querySelector('[data-batch-move]');
      if(mv) mv.addEventListener('click', function(){
        const ids = Object.keys(sel);
        if(!ids.length){ H.toast('先选照片'); return; }
        const items = [{ value: '', label: '未分类' }].concat(cats().map(function(c){
          return { value: c, label: c };
        }));
        H.dropPick({ anchor: mv, items: items, current: null }).then(function(v){
          if(v === null) return;
          let moved = 0;
          photos().forEach(function(p){
            if(!sel[p.id]) return;
            if(v) p.cat = v; else delete p.cat;
            moved++;
          });
          save();
          sel = {};
          draw();
          H.toast('已移动 ' + moved + ' 张照片' + (v ? '到「' + v + '」' : '到未分类'));
        });
      });
      const del = bar.querySelector('[data-batch-del]');
      if(del) del.addEventListener('click', function(){
        const ids = Object.keys(sel);
        if(!ids.length){ H.toast('先选照片'); return; }
        H.confirm('批量删除', '删除选中的 ' + ids.length + ' 张照片？删除后不可恢复。').then(function(ok){
          if(!ok) return;
          const before = photos().slice();
          const gone = photos().filter(function(p){ return sel[p.id]; });
          setPhotos(photos().filter(function(p){ return !sel[p.id]; }));
          const saved = save();
          if(!saved){
            setPhotos(before);
            draw();
            H.toast('相册没有保存成功，可能是本地存储空间不足；没有删除');
            return;
          }
          dropMedia(gone);
          sel = {};
          if(!photos().length) batch = false;
          draw();
          H.toast('已删除 ' + gone.length + ' 张照片');
        });
      });
    }

    function bindGrid(){
      el.querySelectorAll('[data-photo]').forEach(function(b){
        b.addEventListener('click', function(){
          if(batch){ toggleSel(b.dataset.photo, b); return; }
          openPhoto(b.dataset.photo);
        });
      });
      const more = $('#a-more', el);
      if(more) more.addEventListener('click', function(){
        page++;
        refreshAlbumGrid();
      });
    }

    const V_FILTERS = {
      mono: 'grayscale(1) contrast(1.04)',
      warm: 'sepia(.42) saturate(1.28) brightness(1.03)',
      cool: 'saturate(1.06) hue-rotate(-10deg) brightness(1.02)',
      fade: 'contrast(.9) brightness(1.06) saturate(.78)'
    };
    /* 滤镜 / 居中裁切：另存成一张新照片，原图不动 */
    function derivePhoto(p, filterKey, ratioKey){
      const src = H.photoSrc(p);
      if(!src) return;
      const img = new Image();
      img.onerror = function(){ H.toast('这张图处理不了'); };
      img.onload = async function(){
        let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
        if(ratioKey){
          const parts = ratioKey.split(':');
          const target = Number(parts[0]) / Number(parts[1]);
          if(sw / sh > target){ const nw = sh * target; sx = (sw - nw) / 2; sw = nw; }
          else { const nh = sw / target; sy = (sh - nh) / 2; sh = nh; }
        }
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(sw));
        c.height = Math.max(1, Math.round(sh));
        const x = c.getContext('2d');
        try { if(V_FILTERS[filterKey]) x.filter = V_FILTERS[filterKey]; } catch(e){}
        x.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
        let out = '';
        try { out = c.toDataURL('image/jpeg', .88); } catch(e){}
        c.width = c.height = 0;
        if(!out){ H.toast('处理失败'); return; }
        const id = uid('p');
        const M = window.Y && window.Y.store && window.Y.store.media;
        try {
          if(!M || typeof M.savePhoto !== 'function') throw new Error('media');
          const res = await M.savePhoto('photo', out, { maxSide: 1280, quality: 0.86 });
          if(!res || !res.ref) throw new Error('empty');
          const tag = filterKey ? ' · 滤镜' : ' · 裁切 ' + ratioKey;
          const photo = { id: id, src: res.ref, cap: (p.cap || '照片') + tag, cat: catOf(p), at: Date.now() };
          if(res.thumb) photo.thumb = res.thumb;
          const before = photos().slice();
          photos().unshift(photo);
          if(!save()){
            setPhotos(before);
            if(M.removeIfUnused){ Promise.resolve(M.removeIfUnused(res.ref)).catch(function(){}); if(res.thumb) Promise.resolve(M.removeIfUnused(res.thumb)).catch(function(){}); }
            H.toast('相册没有保存成功，可能是本地存储空间不足');
            return;
          }
          openPhoto(id);
          H.toast('已另存一张');
        } catch(e) {
          H.toast('处理失败，请稍后再试');
        }
      };
      img.src = src;
    }
    function openPhoto(id){
      if(!alive()) return;
      const p = photos().find(function(x){ return x.id === id; });
      if(!p) return;
      const isVideo = p.kind === 'video';
      let cur = catOf(p);
      el.innerHTML = '<div class="rp-sec rp-page pg-album">' +
        '<button class="text-back" id="v-back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>相册</button>' +
        '<div class="viewer">' +
          (isVideo
            ? '<video class="viewer-video" src="' + esc(H.photoSrc(p)) + '" controls autoplay playsinline></video>'
            : photoImg(p, '', true)) +
          '<p>' + esc(p.cap || '') + '</p><time>' + esc(dayLabel(p.at)) + '</time>' +
          (isVideo ? '' :
            '<div class="viewer-edit" id="v-edit">' +
              '<span>滤镜</span>' +
              '<button class="id-btn" type="button" data-vf="mono">黑白</button>' +
              '<button class="id-btn" type="button" data-vf="warm">暖色</button>' +
              '<button class="id-btn" type="button" data-vf="cool">冷色</button>' +
              '<button class="id-btn" type="button" data-vf="fade">褪色</button>' +
              '<span>裁切</span>' +
              '<button class="id-btn" type="button" data-vc="1:1">方形</button>' +
              '<button class="id-btn" type="button" data-vc="3:4">竖版</button>' +
              '<button class="id-btn" type="button" data-vc="16:9">横版</button>' +
            '</div>') +
          '<div class="viewer-tools"><button class="id-input" type="button" id="v-cat">' + esc(cur || '未分类') + '</button>' +
          '<button class="id-btn danger" id="v-del" type="button">删除照片</button></div>' +
          (POV && PA ? '<div class="viewer-tools viewer-pov-acts">' +
            '<button class="id-btn" type="button" data-pov-fwd>转发给我</button>' +
            '<button class="id-btn" type="button" data-pov-mine>存进我的相册</button>' +
            '<button class="id-btn" type="button" data-pov-dl>保存图片</button></div>' : '') +
        '</div></div>';
      $('#v-back', el).addEventListener('click', draw);
      hydratePhotos(el);
      const pfwd = el.querySelector('[data-pov-fwd]');
      if(pfwd && PA) pfwd.addEventListener('click', function(){ PA.forward(p); });
      const pmine = el.querySelector('[data-pov-mine]');
      if(pmine && PA) pmine.addEventListener('click', function(){ PA.saveToMy(p); });
      const pdl = el.querySelector('[data-pov-dl]');
      if(pdl && PA) pdl.addEventListener('click', function(){ PA.download(p); });
      const edit = $('#v-edit', el);
      if(edit) edit.addEventListener('click', function(e){
        const b = e.target.closest('[data-vf],[data-vc]');
        if(!b) return;
        derivePhoto(p, b.dataset.vf || '', b.dataset.vc || '');
      });
      const sel = $('#v-cat', el);
      if(sel) sel.addEventListener('click', function(){
        const items = [{ value: '', label: '未分类' }].concat(cats().map(function(c){
          return { value: c, label: c };
        }));
        H.dropPick({ anchor: sel, items: items, current: cur }).then(function(v){
          if(v === null) return;
          if(v) p.cat = v; else delete p.cat;
          sel.textContent = v || '未分类';
          cur = v;
          save();
          H.toast(v ? '已移到「' + v + '」' : '已移到未分类');
        });
      });
      const del = $('#v-del', el);
      if(del) del.addEventListener('click', function(){
        H.confirm('删除照片', '删除这张照片？').then(function(ok){
          if(!ok) return;
          const before = photos().slice();
          setPhotos(photos().filter(function(x){ return x.id !== p.id; }));
          if(!save()){
            setPhotos(before);
            H.toast('相册没有保存成功，可能是本地存储空间不足；没有删除');
            return;
          }
          dropMedia([p]);
          draw();
          H.toast('已删除照片');
        });
      });
    }

    draw();
  }
  H.register('album', { title: '相册', build: buildAlbum });
})();
