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
  function save(){ if (PA) { PA.save(); return true; } return H.save() !== false; }

  /* 手机分享过来的大图是 mref：桌面启动后又写进 IndexedDB 的，异步补一下 */
  function photoImg(p, extra){
    const src = H.photoSrc(p);
    const M = window.Y && window.Y.store && window.Y.store.media;
    const ref = (!src && M && p && p.src && M.isRef(p.src)) ? p.src : '';
    return '<img ' + (src ? 'src="' + esc(src) + '" ' : '') +
      (ref ? 'data-mref="' + esc(ref) + '" ' : '') + 'alt="" ' + (extra || '') + '>';
  }
  function hydratePhotos(root){
    const M = window.Y && window.Y.store && window.Y.store.media;
    if(!M || !M.getRaw) return;
    root.querySelectorAll('img[data-mref]').forEach(function(im){
      const ref = im.getAttribute('data-mref');
      const direct = M.src(ref);
      if(direct){ im.src = direct; im.removeAttribute('data-mref'); return; }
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
  /* 删照片时一起清掉存在 IndexedDB 的大图 */
  function dropMedia(list){
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      if(!M || !M.remove) return;
      list.forEach(function(p){
        if(p && M.isRef && M.isRef(p.src) && M.nameFrom) M.remove(M.nameFrom(p.src));
      });
    } catch(e){}
  }

  function buildAlbum(el){
    let filter = ALL;
    let mode = '';
    let batch = false;
    let sel = {};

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
          '</div></div>' +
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
          ? '<video src="' + esc(H.photoSrc(p)) + '" muted playsinline preload="metadata"></video><em class="photo-play">▶</em>'
          : photoImg(p, 'loading="lazy"')) +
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
      return RK.groupsHtml(groups, {
        state: albumState,
        dayItemsClass: 'album-grid',
        renderItem: function(p){ return photoBtnHtml(p, parsed); }
      });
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
    }

    function alive(){
      return !!(el && el.isConnected && H.current === 'album' && (!H.panel || !H.panel.hidden));
    }
    function draw(){
      if(!alive()) return;
      el.innerHTML = '<div class="rp-sec rp-page pg-album">' +
        H.hero('ALBUM', '照片都在这',
          '拍下的、导入的照片都收在这里；点一张可以看大图、加滤镜或换分类。') +
        headHtml() + extraHtml() + (batch ? batchBarHtml() : '') + gridHtml() + '</div>';
      bindHead();
      bindExtra();
      bindBatch();
      bindGrid();
      hydratePhotos(el);
      const albumRoot = el.querySelector('.pg-album');
      if (RK.bind && albumRoot) RK.bind(albumRoot, { state: albumState, onChange: refreshAlbumGrid });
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
      if(f) f.addEventListener('change', function(e){
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if(!file) return;
        if(file.size > 25e6){ H.toast('照片太大了，请选 25MB 以内的'); return; }
        const r = new FileReader();
        r.onerror = function(){ H.toast('读取图片失败'); };
        r.onload = async function(){
          const cat = filter === ALL || filter === NONE ? '' : filter;
          const id = uid('p');
          let src = String(r.result || '');
          try {
            const M = window.Y && window.Y.store && window.Y.store.media;
            if(M) src = await M.put('photo-' + id, src);
          } catch(err){}
          photos().unshift({ id: id, src: src, cap: '新照片', cat: cat, at: Date.now() });
          save();
          draw();
          H.toast('已添加照片');
        };
        r.readAsDataURL(file);
      });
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
          let added = 0, failed = 0;
          for(let i = 0; i < urls.length; i++){
            const u = urls[i];
            if(seen[u]) continue;
            seen[u] = 1;
            const id = uid('p');
            let src = u;
            /* data:image 整段 base64 不能塞进 localStorage：强制存进 IndexedDB，只留 mref；
               存不进去（IDB 不可用 / 写入失败）就跳过并计数，不能退回把超长 base64 塞进相册 */
            if(/^data:image\//i.test(u)){
              let ok = false;
              try {
                const M = window.Y && window.Y.store && window.Y.store.media;
                if(M && M.put && M.isRef){
                  const ref = await M.put('photo-' + id, u, true);
                  if(ref && M.isRef(ref)){ src = ref; addedRefs.push(ref); ok = true; }
                }
              } catch(err){}
              if(!ok){ failed++; continue; }
            }
            photos().unshift({ id: id, src: src, cap: urlName(u), cat: cat, at: Date.now() - i });
            added++;
          }
          const saved = added ? save() : true;
          if(!saved){
            /* 保存失败：整批回滚并清掉这次刚写进 IndexedDB 的图，别让照片看着进来了刷新却没了 */
            setPhotos(before);
            try {
              const M = window.Y && window.Y.store && window.Y.store.media;
              if(M && M.remove) addedRefs.forEach(function(ref){
                M.remove(M.nameFrom ? M.nameFrom(ref) : String(ref).replace(/^mref:/, ''));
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
          const gone = photos().filter(function(p){ return sel[p.id]; });
          setPhotos(photos().filter(function(p){ return !sel[p.id]; }));
          dropMedia(gone);
          sel = {};
          save();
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
        if(!out){ H.toast('处理失败'); return; }
        const id = uid('p');
        let ref = out;
        try {
          const M = window.Y && window.Y.store && window.Y.store.media;
          if(M) ref = await M.put('photo-' + id, out);
        } catch(e){}
        const tag = filterKey ? ' · 滤镜' : ' · 裁切 ' + ratioKey;
        photos().unshift({ id: id, src: ref, cap: (p.cap || '照片') + tag, cat: catOf(p), at: Date.now() });
        save();
        openPhoto(id);
        H.toast('已另存一张');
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
            : photoImg(p)) +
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
          setPhotos(photos().filter(function(x){ return x.id !== p.id; }));
          save();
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
