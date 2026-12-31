/* yanio · 梦角手机应用：备忘录（没发出去的话）
   读 TA 手机里已有的 whispers 草稿（聊天 / 短信 / 动态 / 通话里打了又删掉的话），
   再把字卡库「查手机 → 草稿」三组文字与聊天字卡（主字卡 / 回复分类 / 颜文字 / emoji / 拍一拍）
   按「联系人 + 日期」做种子补几条今日备忘；同一天刷新稳定，不写新存储键，也不预铺早于手机创建时间的记录。 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const PD = Y.phoneData;
  const M = Y.materials;
  const H = Y.phoneAppsShared;
  const esc = H.esc;

  const DAY_PATHS = [
    { path: 'unsent.想对你说', cat: '想对你说' },
    { path: 'unsent.没来得及发', cat: '没来得及发' },
    { path: 'unsent.编辑中', cat: '编辑中' }
  ];
  /* 聊天字卡：主字卡（含自行添加）/ 回复分类 / 颜文字 / emoji / 拍一拍；
     备忘录和聊天草稿一样可以从聊天字卡里抽，不再只能抽「查手机 → 草稿」 */
  const CHAT_PATHS = [
    'import.主字卡', 'import.颜文字', 'import.emoji', 'import.拍一拍',
    'reply.晚安', 'reply.早安', 'reply.吃饭', 'reply.累了', 'reply.想你', 'reply.天气',
    'reply.照片', 'reply.工作', 'reply.闲聊', 'reply.感谢', 'reply.笑', 'reply.难过', 'reply.疑问',
    'reply.清晨问候', 'reply.中午问候', 'reply.下午问候', 'reply.晚上问候', 'reply.深夜问候',
    'reply.通用', 'reply.导入'
  ];
  const APP_LABEL = {
    chat: '聊天草稿',
    sms: '短信草稿',
    moments: '动态草稿',
    calls: '通话草稿',
    note: '写在备忘录里'
  };
  const CAT_ORDER = ['想对你说', '没来得及发', '编辑中', '差点被发现'];

  function clean(s, max) {
    const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    const n = max || 160;
    return t.length > n ? t.slice(0, n - 1) + '…' : t;
  }
  function keyOf(s) { return String(s || '').replace(/\s+/g, ''); }
  function cidOf(d) {
    try {
      const p = H.chatProfile();
      return String((d && d.id) || (p && p.id) || 'ta');
    } catch (e) { return String((d && d.id) || 'ta'); }
  }

  /* 字卡池（公用 + 当前联系人专属，已过滤停用卡） */
  function poolTexts(cid, path) {
    const out = [];
    const seen = {};
    try {
      (M.pool(cid, path) || []).forEach(function (x) {
        const t = clean(x && (x.text || x.title || x.name), 120);
        if (!t) return;
        const k = keyOf(t);
        if (seen[k]) return;
        seen[k] = 1;
        out.push(t);
      });
    } catch (e) {}
    return out;
  }
  function chatTexts(cid) {
    const out = [];
    const seen = {};
    CHAT_PATHS.forEach(function (path) {
      poolTexts(cid, path).forEach(function (t) {
        const k = keyOf(t);
        if (!k || seen[k]) return;
        seen[k] = 1;
        out.push(t);
      });
    });
    return out;
  }
  function pickText(memo, chat, rnd) {
    const from = function (pool) { return pool[Math.floor(rnd() * pool.length)] || ''; };
    if (memo.length && chat.length) return rnd() < 0.5 ? from(memo) : from(chat);
    const pool = memo.length ? memo : chat;
    return pool.length ? from(pool) : '';
  }

  /* 真实草稿：梦角打了又删、存在手机里的 whispers */
  function whisperNotes(d) {
    const arr = Array.isArray(d && d.whispers) ? d.whispers : [];
    const out = [];
    arr.forEach(function (w) {
      if (!w || typeof w !== 'object') return;
      const text = clean(w.text, 200);
      if (!text) return;
      const app = APP_LABEL[w.app] ? w.app : 'chat';
      out.push({
        id: String(w.id || ('wh-' + app + '-' + (Number(w.at) || 0))),
        app: app,
        cat: clean(w.cat, 16) || '未发送',
        text: text,
        at: Number(w.at) || 0
      });
    });
    return out;
  }

  /* 今日备忘：按角色 + 日期 + 分类做种子，从草稿字卡池或聊天字卡池抽一条；
     同一天内文字稳定，手机创建当天从创建后几分钟起陆续出现，隔天不补旧账 */
  function todayNotes(cid, d, now) {
    const day = new Date(now);
    const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    const created = Number(d && d.createdAt) || 0;
    const todayKey = U.dayKey(now);
    const fresh = created >= dayStart;
    const chat = chatTexts(cid);
    const out = [];
    DAY_PATHS.forEach(function (spec, i) {
      const memo = poolTexts(cid, spec.path);
      if (!memo.length && !chat.length) return;
      const rnd = U.rand(U.hash(cid + '|notes|' + todayKey + '|' + spec.path));
      const text = pickText(memo, chat, rnd);
      if (!text) return;
      let at;
      if (fresh) {
        /* 手机创建当天：第一条当场就在，后两条过一会儿陆续写下来 */
        const offMin = [0, 26, 64][i];
        at = created + offMin * 60000 + (i ? Math.floor(rnd() * 20) * 1000 + 6000 : 0);
      } else {
        const mins = [7 * 60 + 42, 12 * 60 + 41, 20 * 60 + 15][i] + U.randInt(0, 14, rnd);
        at = dayStart + mins * 60000;
      }
      if (at > now) return;
      if (created && at < created) at = created;
      out.push({
        id: 'nt-day-' + i + '-' + todayKey,
        app: 'note',
        cat: spec.cat,
        text: text,
        at: at
      });
    });
    return out;
  }

  function allNotes(d) {
    const now = Date.now();
    const cid = cidOf(d);
    const real = whisperNotes(d);
    const seenText = {};
    real.forEach(function (n) { seenText[keyOf(n.text)] = 1; });
    const day = todayNotes(cid, d, now).filter(function (n) {
      const k = keyOf(n.text);
      if (seenText[k]) return false;
      seenText[k] = 1;
      return true;
    });
    const seenId = {};
    const out = [];
    real.concat(day).forEach(function (n) {
      if (seenId[n.id]) return;
      seenId[n.id] = 1;
      out.push(n);
    });
    out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    return out;
  }

  function when(ts, full) {
    if (!ts) return '';
    const key = U.dayKey(ts);
    const now = new Date();
    if (key === U.todayKey()) return '今天 ' + U.hm(ts);
    const yKey = U.dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime());
    if (key === yKey) return '昨天 ' + U.hm(ts);
    const d = new Date(ts);
    const y = d.getFullYear() !== now.getFullYear() ? d.getFullYear() + ' 年 ' : '';
    return y + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日' + (full ? ' ' + U.hm(ts) : '');
  }

  function catRank(cat) {
    const i = CAT_ORDER.indexOf(cat);
    return i < 0 ? 99 : i;
  }

  function noteHtml(n) {
    return '<button class="pnote-item" type="button" data-note="' + esc(n.id) + '">' +
      '<span class="pnote-item-top">' +
        '<span class="pnote-tag">' + esc(n.cat) + '</span>' +
        '<time>' + esc(when(n.at)) + '</time>' +
      '</span>' +
      '<p class="pnote-text">' + esc(n.text) + '</p>' +
      '<span class="pnote-from">' + esc(APP_LABEL[n.app] || '未发送') + '</span>' +
    '</button>';
  }

  function detailHtml(n) {
    return '<div class="pnote pnote-detail">' +
      '<article class="pnote-sheet">' +
        '<div class="pnote-sheet-top">' +
          '<span class="pnote-tag">' + esc(n.cat) + '</span>' +
          '<time>' + esc(when(n.at, true)) + '</time>' +
        '</div>' +
        '<p class="pnote-sheet-text">' + esc(n.text) + '</p>' +
        '<div class="pnote-sheet-foot">' + esc(APP_LABEL[n.app] || '未发送') + '</div>' +
      '</article>' +
      '<p class="app-note">这条没有发出去，留在了手机里。</p>' +
    '</div>';
  }

  Y.phoneApps.register('notes', {
    render(ctx, d) {
      const data = d || (PD.get ? PD.get() : null) || {};
      const notes = allNotes(data);
      if (ctx.view === 'note') {
        const found = notes.find(function (n) { return String(n.id) === String(ctx.noteId || ''); });
        if (found) {
          return { title: '备忘录', sub: found.cat, body: detailHtml(found) };
        }
        ctx.view = '';
      }
      const counts = {};
      notes.forEach(function (n) { counts[n.cat] = (counts[n.cat] || 0) + 1; });
      const cats = Object.keys(counts).sort(function (a, b) {
        return catRank(a) - catRank(b) || counts[b] - counts[a];
      });
      let active = ctx.cat || '';
      if (active && cats.indexOf(active) < 0) { active = ''; ctx.cat = ''; }
      const list = active ? notes.filter(function (n) { return n.cat === active; }) : notes;
      const todayKey = U.todayKey();
      const todayCount = notes.filter(function (n) { return U.dayKey(n.at) === todayKey; }).length;

      const tabs = H.tabbar([['', '全部']].concat(cats.map(function (c) {
        return [c, c + ' ' + counts[c]];
      })), active, 'cat');

      let body;
      if (!notes.length) {
        body = '<div class="pnote">' +
          '<div class="pnote-hero">' +
            '<div class="pnote-hero-main">' +
              '<span class="pnote-kicker">未发送</span>' +
              '<b class="pnote-hero-title">有些话，写了又删了。</b>' +
              '<small class="pnote-hero-sub">这里还空着</small>' +
            '</div>' +
            '<span class="pnote-hero-ic" aria-hidden="true">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3.8" width="14" height="16.4" rx="2.4"/><path d="M8.4 8h7.2M8.4 11.4h7.2M8.4 14.8h4.4"/></svg>' +
            '</span>' +
          '</div>' +
          H.empty('还没有留下什么', '梦角还没写下什么，过几天再来翻翻。') +
          '<p class="app-note">梦角存在手机里的零碎记录，有的写了又删了。</p>' +
        '</div>';
      } else {
        body = '<div class="pnote">' +
          '<div class="pnote-hero">' +
            '<div class="pnote-hero-main">' +
              '<span class="pnote-kicker">未发送</span>' +
              '<b class="pnote-hero-title">有些话，写了又删了。</b>' +
              '<small class="pnote-hero-sub">共 ' + notes.length + ' 条' + (todayCount ? ' · 今天 ' + todayCount + ' 条' : '') + '</small>' +
            '</div>' +
            '<span class="pnote-hero-ic" aria-hidden="true">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3.8" width="14" height="16.4" rx="2.4"/><path d="M8.4 8h7.2M8.4 11.4h7.2M8.4 14.8h4.4"/></svg>' +
            '</span>' +
          '</div>' +
          tabs +
          '<div class="pnote-list">' + list.map(noteHtml).join('') + '</div>' +
          '<p class="app-note">梦角存在手机里的零碎记录，有的写了又删了。</p>' +
        '</div>';
      }
      return { title: '备忘录', sub: notes.length ? notes.length + ' 条' : '未发送', body: body };
    },

    bind(ctx, root, rerender) {
      if (!root || !root.querySelectorAll) return;
      root.querySelectorAll('[data-cat]').forEach(function (el) {
        el.addEventListener('click', function () {
          ctx.cat = el.dataset.cat || '';
          ctx.view = '';
          ctx.noteId = '';
          rerender();
        });
      });
      root.querySelectorAll('[data-note]').forEach(function (el) {
        el.addEventListener('click', function () {
          const id = el.dataset.note || '';
          const data = PD.get ? PD.get() : null;
          const found = allNotes(data || {}).find(function (n) { return String(n.id) === id; });
          if (!found) return;
          ctx.view = 'note';
          ctx.noteId = id;
          rerender();
        });
      });
    }
  });
})();
