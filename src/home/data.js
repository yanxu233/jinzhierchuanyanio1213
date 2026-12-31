/* yanio · 桌面：统计
   只读本机真实数据（yanio.chat.v1 的聊天 / 收藏 + yanio.glass.home.v1 的通话记录），
   按言字卡聊天统计 / mochi 聊天统计的维度现算：概览 · 时段 · 字卡 · 收藏 · 通话 · 时光线。
   不联网、不上传；「查看存储 / 导入导出」在控制中心的「数据」页。 */
(function () {
  const H = window.Home;
  const Y = window.Y;
  const RK = Y.recordkit || {};
  const esc = H.esc;

  const DAY = 86400000;
  const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
  const STOP = '的了是我你他她它们在有就不都一也这那和与吗呢吧啊呀很还又去来说着过给把被对要会能好没';
  const TYPES = [
    ['text', '文字'], ['emoji', '大表情'], ['sticker', '表情包'], ['image', '图片'],
    ['voice', '语音'], ['card', '字卡'], ['link', '网页卡'], ['poke', '拍一拍'],
    ['call', '通话消息'], ['other', '其他']
  ];

  let cache = null;
  let cacheSig = '';
  let statsCid = 'all';
  /* 统计结果按存储版本缓存：重复打开 / 切页签不重新遍历全部消息；数据或日期变了自动重算。 */
  function statsKeyRev(key) {
    try {
      const S = window.YanioStorage;
      if (S && typeof S.rev === 'function') {
        const r = S.rev(key);
        if (r != null) return r;
      }
    } catch (e) {}
    let raw = '';
    try { raw = localStorage.getItem(key) || ''; } catch (e) { raw = ''; }
    return raw.length + ':' + raw.slice(0, 24) + ':' + raw.slice(-32);
  }
  function statsSig() {
    const parts = [String(statsCid || 'all'), dateKey(Date.now()), statsKeyRev('yanio.glass.home.v1'), statsKeyRev('yanio.chat.v1'), statsKeyRev('yanio.contacts.v1')];
    try {
      if (window.Y && Y.contacts && Y.contacts.list) {
        (Y.contacts.list() || []).forEach(function (c) {
          if (c && c.id) parts.push(c.id + ':' + statsKeyRev('yanio.chat.v1.archive.' + c.id));
        });
      }
    } catch (e) {}
    return parts.join('|');
  }
  function statsFor(force) {
    const sig = statsSig();
    if (!force && cache && cacheSig === sig) return cache;
    cache = compute();
    cacheSig = sig;
    return cache;
  }
  let tab = 'overview';
  let cardSide = 'ta';
  let allDaysOpen = false;
  let statsState = RK.createState();
  function tsFromKey(k) {
    const p = String(k || '').split('-').map(Number);
    return p[0] ? new Date(p[0], (p[1] || 1) - 1, p[2] || 1).getTime() : 0;
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function fmtNum(n) { return Number(n || 0).toLocaleString('zh-CN'); }
  function dateKey(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function dayNoOfKey(key) {
    const p = String(key || '').split('-').map(Number);
    return Math.round(Date.UTC(p[0], (p[1] || 1) - 1, p[2] || 1) / DAY);
  }
  function weekdayOfKey(key) {
    const p = String(key || '').split('-').map(Number);
    return new Date(p[0], (p[1] || 1) - 1, p[2] || 1).getDay();
  }
  function fmtDateKey(key) {
    const p = String(key || '').split('-').map(Number);
    if (!p[0]) return '—';
    return (p[1] || 1) + ' 月 ' + (p[2] || 1) + ' 日';
  }
  function fmtWhen(ts, withTime) {
    if (!ts) return '—';
    const d = new Date(ts);
    const y = d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + ' 年 ' : '';
    const s = y + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
    return withTime ? s + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : s;
  }
  function fmtDayTime(ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    if (!sec) return '0 秒';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h) return h + ' 小时' + (m ? ' ' + m + ' 分' : '');
    if (m) return m + ' 分' + (s ? ' ' + s + ' 秒' : '');
    return s + ' 秒';
  }
  function snippet(text, n) {
    const arr = Array.from(String(text == null ? '' : text).replace(/\s+/g, ' ').trim());
    return arr.length > n ? arr.slice(0, n).join('') + '…' : arr.join('');
  }
  function pct(n, max) {
    if (!max || !n) return 0;
    return Math.max(4, Math.round(n / max * 100));
  }
  function topEntries(map, limit) {
    return Object.keys(map || {}).map(function (k) {
      return { k: k, n: map[k] };
    }).sort(function (a, b) {
      return (b.n - a.n) || a.k.localeCompare(b.k);
    }).slice(0, limit);
  }

  function chatDoc() {
    try {
      const d = Y.store.chat();
      if (d && typeof d === 'object') return d;
    } catch (e) {}
    try { return JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null'); } catch (e) { return null; }
  }
  function statsContacts() {
    try {
      const C = window.Y && Y.contacts;
      if (C && typeof C.list === 'function') return C.list() || [];
    } catch (e) {}
    return [];
  }
  function statsContactName(cid) {
    try {
      const C = window.Y && Y.contacts;
      if (C && typeof C.contactName === 'function') {
        const n = C.contactName(cid);
        if (n) return String(n);
      }
    } catch (e) {}
    const hit = statsContacts().filter(function (c) { return c && String(c.id) === String(cid); })[0];
    return hit ? String(hit.name || '联系人') : '联系人';
  }
  /* 返回当前有效的联系人筛选 cid；'all' / 已删除的联系人返回 ''（全部） */
  function statsCidActive() {
    if (!statsCid || statsCid === 'all') return '';
    const list = statsContacts();
    if (list.length && !list.some(function (c) { return c && String(c.id) === String(statsCid); })) return '';
    return String(statsCid);
  }
  function rootChatCid(root) {
    const id = root && root.profile && root.profile.id;
    if (id) return String(id);
    try {
      const C = window.Y && Y.contacts;
      if (C && typeof C.activeId === 'function') return String(C.activeId() || '');
    } catch (e) {}
    return '';
  }
  function allChatDocsWithCid() {
    const out = [];
    const root = chatDoc();
    const rcid = root ? rootChatCid(root) : '';
    if (root && Array.isArray(root.messages)) out.push({ doc: root, cid: rcid });
    try {
      const C = window.Y && Y.contacts;
      if (C && C.list) {
        C.list().forEach(function (c) {
          if (!c || !c.id) return;
          if (root && rcid === String(c.id)) return;
          const d = C.chatDoc ? C.chatDoc(c.id) : null;
          if (d && Array.isArray(d.messages)) out.push({ doc: d, cid: String(c.id) });
        });
      }
    } catch (e) {}
    return out;
  }
  function allChatDocs() {
    return allChatDocsWithCid().map(function (x) { return x.doc; });
  }
  function allMsgs() {
    const out = [];
    allChatDocs().forEach(function (d) {
      (d.messages || []).forEach(function (m) {
        if (m && typeof m === 'object' && (+m.at || 0) > 0 && m.kind !== 'quiet' && m.kind !== 'call') out.push(m);
      });
    });
    return out;
  }
  function kindOf(m) {
    const k = String(m && m.kind != null ? m.kind : 'text').toLowerCase();
    if (k === 'poke') return 'poke';
    if (k === 'image' || k === 'pic' || k === 'gif') return m.sticker ? 'sticker' : 'image';
    if (k === 'voice' || k === 'audio') return 'voice';
    if (k === 'sticker') return 'sticker';
    if (k === 'emoji') return 'emoji';
    if (k === 'card') return /^https?:\/\//i.test(String(m.url || '')) ? 'link' : 'card';
    if (k === 'call') return 'call';
    if (k === 'text') return 'text';
    return 'other';
  }
  function textOf(m, kind) {
    if (!m) return '';
    if (kind === 'text' || kind === 'emoji' || kind === 'sticker' || kind === 'poke') return String(m.text == null ? '' : m.text);
    if (kind === 'card' || kind === 'link') {
      const c = m.card && typeof m.card === 'object' ? m.card : null;
      const q = c ? (c.quote || c.text || '') : '';
      return String(q || m.text || '');
    }
    return String(m.text == null ? '' : m.text);
  }
  function previewMsg(m) {
    if (!m) return '';
    const k = kindOf(m);
    const t = String(m.text == null ? '' : m.text).replace(/\s+/g, ' ').trim();
    if (k === 'poke') return '拍了拍 · ' + (t || '');
    if (k === 'image') return '[图片]' + (t && t !== '[图片]' ? ' ' + t : '');
    if (k === 'voice') return '[语音 ' + (Number(m.dur) || 4) + '″]' + (t && t !== '语音' && t !== '（语音）' ? ' ' + t : '');
    if (k === 'sticker') return '[表情] ' + (t || '');
    if (k === 'emoji') return t || '[大表情]';
    if (k === 'card') return textOf(m, 'card').replace(/\s+/g, ' ').trim() || '[字卡]';
    if (k === 'link') return '[网页卡] ' + (textOf(m, 'link').replace(/\s+/g, ' ').trim() || t || '');
    if (k === 'call') return '[通话消息] ' + (t || '');
    return t || '[消息]';
  }
  function favAt(m, side) {
    if (!m) return 0;
    if (side === 'mine') {
      const v = Number(m.fav);
      return (isFinite(v) && v > 1e11) ? v : (+m.at || 0);
    }
    const a = Number(m.taFav), b = Number(m.taSelfFav);
    const hi = Math.max(isFinite(a) && a > 1e11 ? a : 0, isFinite(b) && b > 1e11 ? b : 0);
    return hi || (+m.at || 0);
  }
  function callStats(cid) {
    const raw = (H.S && Array.isArray(H.S.calls)) ? H.S.calls : [];
    let list = raw.filter(function (x) { return x && typeof x === 'object'; });
    if (cid) {
      const cname = statsContactName(cid);
      list = list.filter(function (x) {
        const xcid = x.contactId ? String(x.contactId) : '';
        if (xcid) return xcid === String(cid);
        const nm = String(x.name || x.contactName || '').trim();
        return !!nm && !!cname && nm === cname;
      });
    }
    list = list.slice().sort(function (a, b) { return (+b.at || 0) - (+a.at || 0); });
    let totalSec = 0, outN = 0, inN = 0, missN = 0, connected = 0, longest = null;
    list.forEach(function (x) {
      const sec = Math.max(0, Number(x.sec) || 0);
      totalSec += sec;
      if (sec > 0) connected++;
      if (x.type === 'in') inN++;
      else if (x.type === 'miss') missN++;
      else outN++;
      if (!longest || sec > (Number(longest.sec) || 0)) longest = x;
    });
    const firstCall = list.length ? list[list.length - 1] : null;
    return {
      list: list, total: list.length, totalSec: totalSec, connected: connected,
      outN: outN, inN: inN, missN: missN, longest: longest,
      avgSec: list.length ? Math.round(totalSec / list.length) : 0,
      firstCall: firstCall, lastCall: list[0] || null
    };
  }

  function compute() {
    const picked = statsCidActive();
    let docsWith = allChatDocsWithCid();
    if (picked) docsWith = docsWith.filter(function (x) { return x.cid === picked; });
    const docs = docsWith.map(function (x) { return x.doc; });
    const doc = docs[0] || {};
    const list = [];
    docsWith.forEach(function (x) {
      (x.doc.messages || []).forEach(function (m) {
        if (m && typeof m === 'object' && (+m.at || 0) > 0 && m.kind !== 'quiet' && m.kind !== 'call') list.push(m);
      });
    });
    const p = doc.profile || {};
    let meName = String(p.me == null ? '' : p.me).trim();
    if (!meName || meName === '我' || meName === '序') meName = '用户';
    let peerName = String(p.name == null ? '' : p.name).trim() || '联系人';
    if (picked) peerName = statsContactName(picked) || peerName;
    else if (docs.length > 1) peerName = '全部联系人';

    const out = {
      meName: meName, peerName: peerName, total: list.length,
      me: 0, ta: 0, days: {}, hours: new Array(24).fill(0), weeks: new Array(7).fill(0),
      months: {}, kinds: {}, first: 0, last: 0,
      chars: 0, textN: 0, longest: 0, longestText: '',
      emoji: {}, charsTop: {}, rank: { me: {}, ta: {} },
      firstMsgOf: {}, firstAny: null,
      favMine: [], favTa: [],
      daysSince: 0, dayCount: 0, avgPer: 0,
      streakLongest: 0, streakCurrent: 0,
      last7: [], sum7: 0, max7: 0, peakDay: null,
      hoursMax: 0, peakHour: -1, peakHourN: 0, topHours: [],
      weekBars: [], peakWeek: null,
      topEmoji: [], topChars: [], topRank: { me: [], ta: [] },
      maxDayKey: '', maxDayN: 0,
      monthBars: [], milestones: [], dayRows: [],
      calls: callStats(picked)
    };

    list.forEach(function (m) {
      const at = +m.at;
      const kind = kindOf(m);
      out.kinds[kind] = (out.kinds[kind] || 0) + 1;
      if (m.from === 'me') out.me++; else out.ta++;

      const d = new Date(at);
      const dk = dateKey(at);
      out.days[dk] = (out.days[dk] || 0) + 1;
      out.hours[d.getHours()]++;
      out.weeks[d.getDay()]++;
      const mk = d.getFullYear() + '-' + pad(d.getMonth() + 1);
      out.months[mk] = (out.months[mk] || 0) + 1;

      if (!out.first || at < out.first) { out.first = at; out.firstAny = m; }
      if (at > out.last) out.last = at;
      if (!out.firstMsgOf[kind] || at < (+out.firstMsgOf[kind].at || 0)) out.firstMsgOf[kind] = m;

      if (kind === 'text') {
        const t = String(m.text == null ? '' : m.text);
        if (t.trim()) {
          out.textN++;
          const clean = Array.from(t.replace(/\s+/g, ''));
          out.chars += clean.length;
          const full = Array.from(t.trim());
          if (full.length > out.longest) { out.longest = full.length; out.longestText = t.trim(); }
          clean.forEach(function (ch) {
            if (/[\u4e00-\u9fa5]/.test(ch) && STOP.indexOf(ch) < 0) {
              out.charsTop[ch] = (out.charsTop[ch] || 0) + 1;
            }
          });
        }
      }

      const emoSrc = textOf(m, kind);
      if (emoSrc) {
        const em = emoSrc.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu);
        if (em) em.forEach(function (e) { out.emoji[e] = (out.emoji[e] || 0) + 1; });
      }

      if (kind === 'text' || kind === 'card' || kind === 'sticker') {
        const raw = textOf(m, kind).replace(/\s+/g, ' ').trim();
        if (raw && raw.length <= 120) {
          const side = m.from === 'me' ? 'me' : 'ta';
          out.rank[side][raw] = (out.rank[side][raw] || 0) + 1;
        }
      }

      if (m.fav) out.favMine.push(m);
      if (m.taFav || m.taSelfFav || (m.taFavByContact && Object.keys(m.taFavByContact).length)) out.favTa.push(m);
    });

    out.favMine.sort(function (a, b) { return favAt(b, 'mine') - favAt(a, 'mine'); });
    out.favTa.sort(function (a, b) { return favAt(b, 'ta') - favAt(a, 'ta'); });

    const dayKeys = Object.keys(out.days).sort();
    out.dayCount = dayKeys.length;
    let maxN = 0, maxKey = '';
    dayKeys.forEach(function (k) {
      if (out.days[k] > maxN) { maxN = out.days[k]; maxKey = k; }
    });
    out.maxDayN = maxN;
    out.maxDayKey = maxKey;

    const dayNums = dayKeys.map(dayNoOfKey).sort(function (a, b) { return a - b; });
    let longestRun = 0, run = 0, prev = null;
    dayNums.forEach(function (n) {
      run = (prev != null && n === prev + 1) ? run + 1 : 1;
      if (run > longestRun) longestRun = run;
      prev = n;
    });
    out.streakLongest = longestRun;

    const todayNo = dayNoOfKey(dateKey(Date.now()));
    const daySet = {};
    dayNums.forEach(function (n) { daySet[n] = 1; });
    let cursor = daySet[todayNo] ? todayNo : (daySet[todayNo - 1] ? todayNo - 1 : null);
    let curRun = 0;
    while (cursor != null && daySet[cursor]) { curRun++; cursor--; }
    out.streakCurrent = curRun;

    out.daysSince = dayKeys.length ? Math.max(1, todayNo - dayNoOfKey(dayKeys[0]) + 1) : 0;
    out.avgPer = out.dayCount ? Math.round(out.total / out.dayCount * 10) / 10 : 0;

    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = dateKey(d.getTime());
      const n = out.days[key] || 0;
      out.sum7 += n;
      out.max7 = Math.max(out.max7, n);
      const item = {
        n: n, key: key,
        label: i === 0 ? '今天' : '周' + WEEK[d.getDay()],
        date: (d.getMonth() + 1) + '/' + d.getDate()
      };
      if (!out.peakDay || n > out.peakDay.n) out.peakDay = item;
      out.last7.push(item);
    }
    if (out.peakDay && !out.peakDay.n) out.peakDay = null;

    out.hours.forEach(function (n, h) {
      if (n > out.hoursMax) out.hoursMax = n;
      if (n > out.peakHourN) { out.peakHourN = n; out.peakHour = h; }
    });
    out.topHours = out.hours.map(function (n, h) { return { h: h, n: n }; })
      .filter(function (x) { return x.n > 0; })
      .sort(function (a, b) { return (b.n - a.n) || (a.h - b.h); })
      .slice(0, 3);

    [1, 2, 3, 4, 5, 6, 0].forEach(function (w) {
      const item = { d: w, label: '周' + WEEK[w], n: out.weeks[w] || 0 };
      if (!out.peakWeek || item.n > out.peakWeek.n) out.peakWeek = item;
      out.weekBars.push(item);
    });
    if (out.peakWeek && !out.peakWeek.n) out.peakWeek = null;

    out.topEmoji = topEntries(out.emoji, 12);
    out.topChars = topEntries(out.charsTop, 20);
    out.topRank = { me: topEntries(out.rank.me, 12), ta: topEntries(out.rank.ta, 12) };

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = d.getFullYear() + '-' + pad(d.getMonth() + 1);
      out.monthBars.push({
        key: key, n: out.months[key] || 0,
        label: i === 0 ? '本月' : (d.getMonth() + 1) + ' 月',
        title: d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月'
      });
    }

    out.dayRows = dayKeys.slice().reverse().map(function (k) {
      return {
        key: k, n: out.days[k],
        label: fmtDateKey(k) + ' 周' + WEEK[weekdayOfKey(k)]
      };
    });

    const firstImage = out.firstMsgOf.image;
    const firstVoice = out.firstMsgOf.voice;
    const firstSticker = out.firstMsgOf.sticker;
    const firstEmoji = out.firstMsgOf.emoji;
    const firstCard = out.firstMsgOf.card;
    const firstLink = out.firstMsgOf.link;
    const firstPoke = out.firstMsgOf.poke;
    function pickFirst(a, b) {
      if (!a) return b || null;
      if (!b) return a;
      return (+a.at || 0) <= (+b.at || 0) ? a : b;
    }
    const firstMood = pickFirst(firstSticker, firstEmoji);
    const ms = [];
    function pushMs(at, label, text) {
      if ((+at || 0) > 0 && text) ms.push({ at: +at, label: label, text: text });
    }
    if (out.total && out.firstAny) {
      pushMs(out.firstAny.at, '第一次聊天', '「' + snippet(previewMsg(out.firstAny), 34) + '」');
    }
    if (firstImage) pushMs(firstImage.at, '第一张图片', snippet(previewMsg(firstImage), 34));
    if (firstMood) pushMs(firstMood.at, firstMood === firstSticker ? '第一个表情包' : '第一个大表情', snippet(previewMsg(firstMood), 34));
    if (firstVoice) pushMs(firstVoice.at, '第一条语音', (Number(firstVoice.dur) || 4) + ' 秒' + (firstVoice.text && firstVoice.text !== '语音' ? ' · ' + snippet(firstVoice.text, 24) : ''));
    if (firstCard) pushMs(firstCard.at, '第一张字卡', '「' + snippet(textOf(firstCard, 'card'), 34) + '」');
    if (firstLink) pushMs(firstLink.at, '第一张网页卡', snippet(previewMsg(firstLink), 34));
    if (firstPoke) pushMs(firstPoke.at, '第一次拍一拍', snippet(firstPoke.text || '拍了拍你', 34));
    const earlyMineFav = out.favMine.slice().sort(function (a, b) { return (+a.at || 0) - (+b.at || 0); })[0];
    if (earlyMineFav) pushMs(earlyMineFav.at, '我收藏的第一条', '「' + snippet(previewMsg(earlyMineFav), 34) + '」');
    const earlyTaFav = out.favTa.slice().sort(function (a, b) { return (+a.at || 0) - (+b.at || 0); })[0];
    if (earlyTaFav) pushMs(earlyTaFav.at, 'TA 收藏的第一条', '「' + snippet(previewMsg(earlyTaFav), 34) + '」');
    if (out.calls.total && out.calls.firstCall) {
      const fc = out.calls.firstCall;
      pushMs(fc.at, '第一次通话', (fc.name || peerName) + ' · ' + fmtDur(fc.sec) + ' · ' + (fc.mode === 'video' ? '视频' : '语音'));
    }
    ms.sort(function (a, b) { return a.at - b.at; });
    out.milestones = ms;

    return out;
  }

  function tile(n, label) {
    return '<div class="stat"><b>' + esc(String(n)) + '</b><span>' + esc(label) + '</span></div>';
  }
  function kv(label, valHtml) {
    return '<div class="st-kv"><span>' + esc(label) + '</span><b>' + valHtml + '</b></div>';
  }
  function emptyHint(text) {
    return '<div class="rp-card"><p class="rp-hint">' + text + '</p></div>';
  }
  function ratioRow(name, n, total, ta) {
    const pctVal = total ? Math.round(n / total * 100) : 0;
    const w = total ? Math.max(n ? 2 : 0, pctVal) : 0;
    return '<div class="st-ratio-row' + (ta ? ' ta' : '') + '">' +
      '<span class="who">' + esc(name) + '</span>' +
      '<span class="track"><i style="width:' + w + '%"></i></span>' +
      '<span class="val">' + fmtNum(n) + ' 条 · ' + pctVal + '%</span></div>';
  }
  function barRow(label, n, max, total) {
    const pctVal = total ? Math.round(n / total * 100) : 0;
    return '<div class="st-bar-row"><span class="lb">' + esc(label) + '</span>' +
      '<span class="tr"><i style="width:' + pct(n, max) + '%"></i></span>' +
      '<b>' + fmtNum(n) + '<em>' + pctVal + '%</em></b></div>';
  }
  function week7Html(s) {
    return '<div class="st-bars">' + s.last7.map(function (d) {
      return '<div class="st-day' + (d.n ? '' : ' zero') + '" title="' + esc(d.date + ' ' + d.label + ' · ' + d.n + ' 条') + '">' +
        '<span class="st-n">' + (d.n || '') + '</span>' +
        '<span class="st-bar"><i style="height:' + (d.n ? pct(d.n, s.max7) : 0) + '%"></i></span>' +
        '<em>' + esc(d.label) + '</em></div>';
    }).join('') + '</div>';
  }

  function overviewHtml(s) {
    if (!s.total) {
      return '<div class="rp-card"><p class="rp-hint">还没有聊天记录。先去和 TA 说一句，再回来看看。</p>' +
        '<div class="id-acts"><button class="id-btn" type="button" data-st-go>去聊天</button></div></div>';
    }
    const activeTypes = TYPES.filter(function (t) { return (s.kinds[t[0]] || 0) > 0; });
    const maxType = activeTypes.reduce(function (m, t) { return Math.max(m, s.kinds[t[0]] || 0); }, 1);
    const typeRows = activeTypes.map(function (t) { return barRow(t[1], s.kinds[t[0]] || 0, maxType, s.total); }).join('');
    const typeSummary = activeTypes.map(function (t) { return t[1] + ' ' + fmtNum(s.kinds[t[0]] || 0) + ' 条'; }).join('、');
    return '<div class="rp-card">' +
      '<div class="st-big"><b>' + fmtNum(s.daysSince) + '</b><span>天 · 相处天数</span>' +
        '<em>从 ' + esc(fmtWhen(s.first, false)) + ' 开始</em></div>' +
      '<div class="st-kv-list">' +
        kv('第一次聊天', esc(fmtWhen(s.first, true))) +
        kv('最近聊天', esc(fmtWhen(s.last, true))) +
        kv('聊天消息', fmtNum(s.total) + ' 条 <small>我 ' + fmtNum(s.me) + ' · ' + esc(s.peerName) + ' ' + fmtNum(s.ta) + '</small>') +
        kv('文字数量', fmtNum(s.chars) + ' 字 <small>' + fmtNum(s.textN) + ' 条 · 平均 ' + (s.textN ? Math.round(s.chars / s.textN) : 0) + ' 字/条</small>') +
        kv('收藏记录', '我 ' + fmtNum(s.favMine.length) + ' 条 <small>· ' + esc(s.peerName) + ' ' + fmtNum(s.favTa.length) + ' 条</small>') +
        kv('平均每天', esc(String(s.avgPer)) + ' 条 <small>按 ' + fmtNum(s.dayCount) + ' 个有聊的天</small>') +
      '</div>' +
      '<div class="st-sub">消息比例</div>' +
      '<div class="st-ratio">' +
        ratioRow(s.meName || '我', s.me, s.total, false) +
        ratioRow(s.peerName || 'TA', s.ta, s.total, true) +
      '</div>' +
      '<div class="st-sub">说是哪种消息</div>' +
      (typeRows ? '<div class="st-bars-list">' + typeRows + '</div>' : '') +
      '<p class="rp-hint">共 ' + fmtNum(s.total) + ' 条消息' + (typeSummary ? '：' + esc(typeSummary) : '') + '。</p>' +
    '</div>';
  }

  function hoursHtml(s) {
    if (!s.total) return emptyHint('还没有聊天记录。');
    const h24 = s.hours.map(function (n, h) {
      const cls = (n ? '' : ' zero') + (h === s.peakHour ? ' peak' : '');
      return '<div class="col' + cls + '" title="' + h + ':00–' + ((h + 1) % 24) + ':00 · ' + n + ' 条">' +
        '<i style="height:' + (n ? pct(n, s.hoursMax) : 0) + '%"></i></div>';
    }).join('');
    const ticks = s.hours.map(function (n, h) {
      return '<span>' + ((h === 0 || h === 6 || h === 12 || h === 18 || h === 23) ? h : '') + '</span>';
    }).join('');
    const topHours = s.topHours.length
      ? '<div class="st-chips">' + s.topHours.map(function (x) {
          return '<span class="st-chip">' + x.h + ' 点<i>' + fmtNum(x.n) + ' 条</i></span>';
        }).join('') + '</div>'
      : '<p class="rp-hint">还没有聊天记录。</p>';
    const maxWeek = s.weekBars.reduce(function (m, x) { return Math.max(m, x.n); }, 1);
    const weekRows = s.weekBars.map(function (x) { return barRow(x.label, x.n, maxWeek, s.total); }).join('');
    const peakHourText = s.peakHour >= 0
      ? pad(s.peakHour) + ':00 – ' + (s.peakHour === 23 ? '24:00' : pad(s.peakHour + 1) + ':00') + '（' + fmtNum(s.peakHourN) + ' 条）'
      : '—';
    const peakDayText = s.peakDay ? s.peakDay.date + ' ' + s.peakDay.label + '（' + fmtNum(s.peakDay.n) + ' 条）' : '—';
    const maxDayText = s.maxDayN
      ? fmtDateKey(s.maxDayKey) + ' 周' + WEEK[weekdayOfKey(s.maxDayKey)] + '（' + fmtNum(s.maxDayN) + ' 条）'
      : '—';
    return '<div class="rp-card">' +
        '<div class="st-sub">24 小时活跃分布</div>' +
        '<div class="st-h24">' + h24 + '</div>' +
        '<div class="st-h24-x">' + ticks + '</div>' +
        '<div class="st-sub">最活跃时段</div>' + topHours +
        '<div class="st-sub">星期分布</div>' +
        '<div class="st-bars-list">' + weekRows + '</div>' +
      '</div>' +
      '<div class="rp-card">' +
        '<div class="st-sub">近七天</div>' +
        week7Html(s) +
        '<p class="rp-hint">这七天共 ' + fmtNum(s.sum7) + ' 条' +
          (s.peakDay ? '，最多的一天 ' + esc(s.peakDay.date) + ' ' + esc(s.peakDay.label) + ' · ' + fmtNum(s.peakDay.n) + ' 条' : '') + '。</p>' +
        '<div class="st-kv-list">' +
          kv('最常聊天时间', esc(peakHourText)) +
          kv('最常聊天星期', s.peakWeek ? esc(s.peakWeek.label + '（' + fmtNum(s.peakWeek.n) + ' 条）') : '—') +
          kv('单日最高消息', esc(maxDayText)) +
          kv('最长连续聊天', fmtNum(s.streakLongest) + ' 天 <small>当前连续 ' + fmtNum(s.streakCurrent) + ' 天</small>') +
          kv('平均每日消息', esc(String(s.avgPer)) + ' 条 <small>按 ' + fmtNum(s.dayCount) + ' 个有聊的天</small>') +
        '</div>' +
      '</div>';
  }

  function cardsHtml(s) {
    if (!s.total) return emptyHint('还没有聊天记录。');
    const sideName = cardSide === 'me' ? (s.meName || '我') : (s.peerName || 'TA');
    const list = s.topRank[cardSide] || [];
    const rankHtml = list.length
      ? '<div class="st-rank">' + list.map(function (x, i) {
          const w = Math.max(4, Math.round(x.n / list[0].n * 100));
          return '<div class="st-rank-row">' +
            '<span class="st-rank-no">' + (i + 1) + '</span>' +
            '<span class="st-rank-main">' +
              '<span class="st-rank-text">' + esc(x.k) + '</span>' +
              '<span class="st-rank-bar"><i style="width:' + w + '%"></i></span>' +
            '</span>' +
            '<span class="st-rank-n">' + fmtNum(x.n) + ' 次</span></div>';
        }).join('') + '</div>'
      : '<p class="rp-hint">' + esc(sideName) + ' 还没有可上榜的文字 / 字卡 / 表情。</p>';
    const emojiHtml = s.topEmoji.length
      ? '<div class="st-chips">' + s.topEmoji.map(function (e) {
          return '<span class="st-chip st-emoji">' + esc(e.k) + '<i>' + fmtNum(e.n) + '</i></span>';
        }).join('') + '</div>'
      : '<p class="rp-hint">还没发过 emoji。</p>';
    const charsHtml = s.topChars.length
      ? '<div class="st-chips">' + s.topChars.map(function (c) {
          return '<span class="st-chip">' + esc(c.k) + '<i>' + fmtNum(c.n) + '</i></span>';
        }).join('') + '</div>'
      : '<p class="rp-hint">文字还不多，算不出常用字。</p>';
    return '<div class="rp-card">' +
        '<div class="rp-seg st-seg">' +
          '<button type="button" class="' + (cardSide === 'ta' ? 'on' : '') + '" data-st-side="ta">' + esc(s.peerName) + '</button>' +
          '<button type="button" class="' + (cardSide === 'me' ? 'on' : '') + '" data-st-side="me">' + esc(s.meName) + '</button>' +
        '</div>' +
        '<div class="st-sub">常用字卡 · ' + esc(sideName) + '</div>' + rankHtml +
      '</div>' +
      '<div class="rp-card">' +
        '<div class="st-sub">常用 emoji</div>' + emojiHtml +
        '<div class="st-sub">常用字</div>' + charsHtml +
        '<p class="rp-hint">按本机聊天记录里真实发送的文字、字卡、表情统计；关闭的预设字卡或未发送过的内容不会上榜。</p>' +
      '</div>';
  }

  function whoSaid(m, s) {
    const fromMe = m.from === 'me';
    if (m.viaPhone && fromMe) return s.peerName;
    if (m.viaPhone && !fromMe) return s.meName;
    return fromMe ? s.meName : s.peerName;
  }
  function favFieldsOf(m, side, s) {
    const ts = favAt(m, side);
    return [previewMsg(m), whoSaid(m, s), fmtDayTime(ts), RK.dayLabel ? RK.dayLabel(ts) : '',
      (m.from === 'me' ? '我发的' : 'TA 发的'), String(m.kind || '')];
  }
  function favFiltered(arr, side, s) {
    return RK.filter(arr, {
      state: statsState,
      ts: function (m) { return favAt(m, side); },
      fields: function (m) { return favFieldsOf(m, side, s); }
    }).list;
  }
  function favSectionBody(arr, side, s, titleHtml, emptyHtmlText, parsed) {
    const filtered = favFiltered(arr, side, s);
    let body;
    if (!arr.length) body = '<p class="rp-hint">' + emptyHtmlText + '</p>';
    else if (!filtered.length) body = '<p class="rp-hint">没有匹配的收藏。</p>';
    else {
      const groups = RK.groups(filtered, { ts: function (m) { return favAt(m, side); }, state: statsState });
      body = RK.groupsHtml(groups, {
        state: statsState,
        dayItemsClass: 'st-favs',
        renderItem: function (m) {
          const ts = favAt(m, side);
          const hi = function (v) { return parsed ? RK.highlight(v, parsed) : esc(v); };
          return '<div class="st-fav">' +
            '<div class="st-fav-txt">' + hi(previewMsg(m)) + '</div>' +
            '<div class="st-fav-meta"><span>★ ' + hi(whoSaid(m, s)) + ' 说的</span><time>' + esc(fmtDayTime(ts)) + '</time></div>' +
          '</div>';
        }
      });
    }
    return titleHtml + body;
  }
  function favsBodyHtml(s) {
    const parsed = RK.parseQuery(statsState.query);
    return favSectionBody(s.favMine, 'mine', s,
        '<div class="st-sub">我收藏的 · ' + fmtNum(s.favMine.length) + ' 条</div>',
        '还没有我收藏的消息。在聊天里长按消息进入多选再点「收藏」会出现在这里。', parsed) +
      favSectionBody(s.favTa, 'ta', s,
        '<div class="st-sub">' + esc(s.peerName) + ' 收藏的 · ' + fmtNum(s.favTa.length) + ' 条</div>',
        esc(s.peerName) + ' 还没有收藏消息。', parsed);
  }
  function favsHtml(s) {
    const total = s.favMine.length + s.favTa.length;
    const shown = favFiltered(s.favMine, 'mine', s).length + favFiltered(s.favTa, 'ta', s).length;
    return '<div class="rp-card" id="st-favs-card">' +
      RK.barHtml({
        id: 'st-favs-q',
        state: statsState,
        total: total,
        shown: shown,
        placeholder: '搜收藏的句子、说话人或日期… 多词/“短语”/-排除'
      }) +
      '<div id="st-favs-body">' + favsBodyHtml(s) + '</div>' +
      '<p class="rp-hint">数据来自本机聊天记录里的真实星标；在聊天里长按消息进入多选可以收藏或取消。</p>' +
    '</div>';
  }

  function callTypeLabel(t) {
    if (t === 'in') return '呼入';
    if (t === 'miss') return '未接';
    return '呼出';
  }
  function callFieldsOf(x, s) {
    const sec = Math.max(0, Number(x.sec) || 0);
    const tn = Array.isArray(x.transcript) ? x.transcript.length : 0;
    return [x.name || s.peerName || '', callTypeLabel(x.type), x.mode === 'video' ? '视频' : '语音',
      fmtWhen(x.at, true), RK.dayLabel ? RK.dayLabel(x.at) : '', fmtDur(sec), String(tn) + ' 条消息'];
  }
  function callsFiltered(c, s) {
    return RK.filter(c.list, {
      state: statsState,
      ts: function (x) { return x.at; },
      fields: function (x) { return callFieldsOf(x, s); }
    }).list;
  }
  function callsRowsHtml(c, s) {
    const list = callsFiltered(c, s);
    if (!list.length) return '<p class="rp-hint">没有匹配的通话记录。</p>';
    const parsed = RK.parseQuery(statsState.query);
    const groups = RK.groups(list, { ts: function (x) { return x.at; }, state: statsState });
    return RK.groupsHtml(groups, {
      state: statsState,
      dayItemsClass: 'st-favs',
      renderItem: function (x) {
        const sec = Math.max(0, Number(x.sec) || 0);
        const tn = Array.isArray(x.transcript) ? x.transcript.length : 0;
        const hi = function (v) { return parsed ? RK.highlight(v, parsed) : esc(v); };
        return '<div class="st-call">' +
          '<div class="who"><b>' + hi(x.name || s.peerName) + '</b>' +
            '<small>' + esc(callTypeLabel(x.type)) + ' · ' + (x.mode === 'video' ? '视频' : '语音') + ' · ' + esc(fmtWhen(x.at, true)) +
              (tn ? ' · ' + tn + ' 条消息' : '') + '</small></div>' +
          '<div class="val"><b>' + esc(fmtDur(sec)) + '</b></div>' +
        '</div>';
      }
    });
  }
  function callsHtml(s) {
    const c = s.calls;
    if (!c.total) {
      return '<div class="rp-card"><p class="rp-hint">还没有通话记录。在桌面「通话」里拨一通，时长、类型和通话消息都会统计在这里。</p>' +
        '<div class="id-acts"><button class="id-btn" type="button" data-st-go-calls>去通话</button></div></div>';
    }
    const tiles = '<div class="st-call-grid">' +
      tile(fmtNum(c.total), '通话次数') +
      tile(fmtDur(c.totalSec), '累计时长') +
      tile(fmtNum(c.outN), '呼出') +
      tile(fmtNum(c.inN), '呼入') +
      tile(fmtNum(c.missN), '未接') +
      tile(fmtDur(c.avgSec), '平均每通') +
    '</div>';
    const lg = c.longest;
    const filtered = callsFiltered(c, s);
    return '<div class="rp-card">' + tiles +
        '<div class="st-kv-list" style="margin-top:10px">' +
          kv('最长一通', lg ? esc((lg.name || s.peerName) + ' · ' + fmtDur(lg.sec) + ' · ' + fmtDayTime(lg.at)) : '—') +
          kv('最近通话', c.lastCall ? esc(fmtWhen(c.lastCall.at, true)) : '—') +
        '</div>' +
      '</div>' +
      '<div class="rp-card" id="st-calls-card">' +
        RK.barHtml({
          id: 'st-calls-q',
          state: statsState,
          total: c.list.length,
          shown: filtered.length,
          placeholder: '搜联系人、通话类型或日期… 多词/“短语”/-排除'
        }) +
        '<div class="st-sub">通话记录 · ' + fmtNum(c.total) + ' 通</div>' +
        '<div id="st-calls-body">' + callsRowsHtml(c, s) + '</div>' +
      '</div>';
  }

  function timelineHtml(s) {
    if (!s.total) return emptyHint('还没有聊天记录，等聊过之后再来看时光线。');
    const msHtml = s.milestones.length
      ? '<div class="st-tl">' + s.milestones.map(function (x) {
          return '<div class="st-tl-item"><time>' + esc(fmtDayTime(x.at)) + '</time>' +
            '<b>' + esc(x.label) + '</b><p>' + esc(x.text) + '</p></div>';
        }).join('') + '</div>'
      : '<p class="rp-hint">还没有事件。</p>';
    const maxM = s.monthBars.reduce(function (m, x) { return Math.max(m, x.n); }, 1);
    const months = '<div class="st-bars st-months">' + s.monthBars.map(function (x) {
      return '<div class="st-day' + (x.n ? '' : ' zero') + '" title="' + esc(x.title + ' · ' + x.n + ' 条') + '">' +
        '<span class="st-n">' + (x.n || '') + '</span>' +
        '<span class="st-bar"><i style="height:' + (x.n ? pct(x.n, maxM) : 0) + '%"></i></span>' +
        '<em>' + esc(x.label) + '</em></div>';
    }).join('') + '</div>';
    const maxDayBar = s.maxDayN || 1;
    const dayRowsAll = s.dayRows;
    const dayFields = function (x) {
      return [x.label, fmtDateKey(x.key), x.key, String(x.n) + ' 条', fmtNum(x.n)];
    };
    const dayFiltered = RK.filter(dayRowsAll, {
      state: statsState,
      ts: function (x) { return tsFromKey(x.key); },
      fields: dayFields
    }).list;
    let dayRows = '';
    if (!dayRowsAll.length) dayRows = '<p class="rp-hint">还没有每日记录。</p>';
    else if (!dayFiltered.length) dayRows = '<p class="rp-hint">没有匹配的每日记录。</p>';
    else {
      const parsed = RK.parseQuery(statsState.query);
      const groups = RK.groups(dayFiltered, { ts: function (x) { return tsFromKey(x.key); }, state: statsState });
      dayRows = RK.groupsHtml(groups, {
        state: statsState,
        dayItemsClass: 'st-days',
        renderItem: function (x) {
          const hi = function (v) { return parsed ? RK.highlight(v, parsed) : esc(v); };
          return '<div class="st-dayrow"><time>' + hi(x.label) + '</time>' +
            '<span class="tr"><i style="width:' + pct(x.n, maxDayBar) + '%"></i></span>' +
            '<b>' + fmtNum(x.n) + '</b></div>';
        }
      });
    }
    return '<div class="rp-card">' +
        '<div class="st-sub">里程碑</div>' + msHtml +
        '<div class="st-kv-list" style="margin-top:10px">' +
          kv('聊得最多的一天', s.maxDayN ? esc(fmtDateKey(s.maxDayKey) + ' 周' + WEEK[weekdayOfKey(s.maxDayKey)]) + ' <small>' + fmtNum(s.maxDayN) + ' 条</small>' : '—') +
          kv('最长连续聊天', fmtNum(s.streakLongest) + ' 天') +
          kv('最近聊天', esc(fmtWhen(s.last, true))) +
        '</div>' +
      '</div>' +
      '<div class="rp-card">' +
        '<div class="st-sub">近 6 个月</div>' + months +
      '</div>' +
      '<div class="rp-card" id="st-timeline-card">' +
        RK.barHtml({
          id: 'st-tl-q',
          state: statsState,
          total: dayRowsAll.length,
          shown: dayFiltered.length,
          placeholder: '搜日期、星期或消息数… 多词/“短语”/-排除'
        }) +
        '<div class="st-sub">每日记录 · ' + fmtNum(dayRowsAll.length) + ' 天</div>' +
        '<div id="st-tl-body">' + dayRows + '</div>' +
      '</div>';
  }

  function refreshStatsPanel(root) {
    const s = statsFor();
    if (tab === 'favs') {
      const body = root.querySelector('#st-favs-body');
      if (body) body.innerHTML = favsBodyHtml(s);
      const cnt = root.querySelector('#st-favs-card [data-rk-count]');
      if (cnt) cnt.textContent = RK.countText(favFiltered(s.favMine, 'mine', s).length + favFiltered(s.favTa, 'ta', s).length,
        s.favMine.length + s.favTa.length, RK.stateHasFilter(statsState));
    } else if (tab === 'calls' && s.calls && s.calls.total) {
      const body = root.querySelector('#st-calls-body');
      if (body) body.innerHTML = callsRowsHtml(s.calls, s);
      const cnt = root.querySelector('#st-calls-card [data-rk-count]');
      if (cnt) cnt.textContent = RK.countText(callsFiltered(s.calls, s).length, s.calls.list.length, RK.stateHasFilter(statsState));
    } else if (tab === 'timeline') {
      const dayRowsAll = s.dayRows || [];
      const dayFiltered = RK.filter(dayRowsAll, {
        state: statsState,
        ts: function (x) { return tsFromKey(x.key); },
        fields: function (x) { return [x.label, fmtDateKey(x.key), x.key, String(x.n) + ' 条', fmtNum(x.n)]; }
      }).list;
      const body = root.querySelector('#st-tl-body');
      if (body) {
        if (!dayRowsAll.length) body.innerHTML = '<p class="rp-hint">还没有每日记录。</p>';
        else if (!dayFiltered.length) body.innerHTML = '<p class="rp-hint">没有匹配的每日记录。</p>';
        else {
          const parsed = RK.parseQuery(statsState.query);
          const maxDayBar = s.maxDayN || 1;
          const groups = RK.groups(dayFiltered, { ts: function (x) { return tsFromKey(x.key); }, state: statsState });
          body.innerHTML = RK.groupsHtml(groups, {
            state: statsState,
            dayItemsClass: 'st-days',
            renderItem: function (x) {
              const hi = function (v) { return parsed ? RK.highlight(v, parsed) : esc(v); };
              return '<div class="st-dayrow"><time>' + hi(x.label) + '</time>' +
                '<span class="tr"><i style="width:' + pct(x.n, maxDayBar) + '%"></i></span>' +
                '<b>' + fmtNum(x.n) + '</b></div>';
            }
          });
        }
      }
      const cnt = root.querySelector('#st-timeline-card [data-rk-count]');
      if (cnt) cnt.textContent = RK.countText(dayFiltered.length, dayRowsAll.length, RK.stateHasFilter(statsState));
    }
  }

  function contactsBarHtml() {
    const list = statsContacts();
    if (list.length <= 1) return '';
    const cur = statsCidActive() || 'all';
    return '<div class="st-contacts" role="group" aria-label="选择联系人">' +
      '<span class="st-contacts-k">看谁</span>' +
      '<button type="button" class="st-contact-chip' + (cur === 'all' ? ' on' : '') + '" data-st-cid="all">全部</button>' +
      list.map(function (c) {
        if (!c || !c.id) return '';
        const nm = statsContactName(c.id);
        return '<button type="button" class="st-contact-chip' + (cur === String(c.id) ? ' on' : '') + '" data-st-cid="' + esc(c.id) + '">' + esc(nm) + '</button>';
      }).join('') +
    '</div>';
  }

  function paint(el) {
    if (statsCid !== 'all' && !statsCidActive()) statsCid = 'all';
    const s = statsFor();
    let root = el.querySelector('.pg-stats');
    if (!root) {
      el.innerHTML = '';
      root = document.createElement('div');
      root.className = 'rp-sec yg-sec pg-stats';
      el.appendChild(root);
    }
    const tabs = [
      ['overview', '概览'], ['hours', '时段'], ['cards', '字卡'],
      ['favs', '收藏'], ['calls', '通话'], ['timeline', '时光线']
    ];
    if (!tabs.some(function (t) { return t[0] === tab; })) tab = 'overview';
    let panel;
    if (tab === 'hours') panel = hoursHtml(s);
    else if (tab === 'cards') panel = cardsHtml(s);
    else if (tab === 'favs') panel = favsHtml(s);
    else if (tab === 'calls') panel = callsHtml(s);
    else if (tab === 'timeline') panel = timelineHtml(s);
    else panel = overviewHtml(s);

    const pickedName = statsCidActive() ? statsContactName(statsCidActive()) : '';
    root.innerHTML =
      H.hero('STATS', '我们说了多少话', '只统计这台设备上的真实记录：聊天、收藏与通话都在本机现算，不联网、不上传。') +
      contactsBarHtml() +
      '<div class="rp-card st-top-card"><div class="st-top-grid">' +
        tile(fmtNum(s.total), pickedName ? pickedName + ' 的消息' : '聊天消息') +
        tile(fmtNum(s.dayCount), '聊天天数') +
        tile(fmtNum(s.streakLongest), '最长连续') +
      '</div></div>' +
      '<div class="st-tabs" role="tablist">' + tabs.map(function (t) {
        const on = tab === t[0];
        return '<button type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" class="st-tab' + (on ? ' on' : '') + '" data-st-tab="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="st-panel" role="tabpanel">' + panel + '</div>' +
      '<button class="rp-reset" type="button" data-st-again>再算一次</button>';

    root.onclick = function (e) {
      const cidBtn = e.target.closest('[data-st-cid]');
      if (cidBtn) {
        const next = String(cidBtn.dataset.stCid || 'all');
        if (next !== statsCid) {
          statsCid = next;
          statsState = RK.createState();
          paint(el);
        }
        return;
      }
      const tabBtn = e.target.closest('[data-st-tab]');
      if (tabBtn) {
        if (tab !== tabBtn.dataset.stTab) {
          tab = tabBtn.dataset.stTab;
          allDaysOpen = false;
          statsState = RK.createState();
          paint(el);
        }
        return;
      }
      const sideBtn = e.target.closest('[data-st-side]');
      if (sideBtn) {
        cardSide = sideBtn.dataset.stSide;
        paint(el);
        return;
      }
      if (e.target.closest('[data-st-more-days]')) {
        allDaysOpen = !allDaysOpen;
        paint(el);
        return;
      }
      if (e.target.closest('[data-st-again]')) {
        statsFor(true);
        paint(el);
        H.toast('统计已刷新');
        return;
      }
      if (e.target.closest('[data-st-go]')) { H.openApp('chat'); return; }
      if (e.target.closest('[data-st-go-calls]')) { H.openApp('calls'); return; }
    };
    if (RK.bind) RK.bind(root, { state: statsState, onChange: function () { refreshStatsPanel(root); } });
  }

  function buildStats(el) {
    allDaysOpen = false;
    paint(el);
  }

  H.register('data', { title: '统计', build: buildStats });
})();
