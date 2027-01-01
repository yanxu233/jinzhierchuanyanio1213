/* yanio · 桌面：动态社交
   联系人（聊天视图里那一位）会主动发动态，也会给我发的动态点赞 / 评论。
   概率与节奏读 Y.momentsConfig（桌面【设置 → 动态】，口径同言字卡【朋友圈设置】）。
   待触发的互动存 yanio.x.social.v1，页面关掉再打开会按时间补齐，不会因为等待而丢掉。 */
(function () {
  const H = window.Home;
  const U = (window.Y && window.Y.util) || {};
  const KEY = 'yanio.x.social.v1';
  const VCHAT_KEY = 'yanio.vchat.v1';
  const QCHAT_KEY = 'yanio.qchat.v1';
  function appOff(id) {
    try { return !!(window.Home && typeof window.Home.appInstalled === 'function' && !window.Home.appInstalled(id)); } catch (e) { return false; }
  }
  /* 事件归属的桌面应用：已卸载后不再排队 / 触发联系人发圈、点赞、评论 */
  function eventApp(ev) {
    if (!ev) return '';
    const k = String(ev.kind || '');
    if (k === 'vchat-post' || k === 'vchat-like' || k === 'vchat-comment' || k === 'vchat-status') return 'vchat';
    if (k === 'qchat-post' || k === 'qchat-like' || k === 'qchat-comment') return 'qchat';
    if (k === 'post' || k === 'like' || k === 'comment' || k === 'vanish') return 'moments';
    if (k === 'shot') {
      const t = (ev.targets && typeof ev.targets === 'object') ? ev.targets : { moment: 1 };
      const alive = (t.moment && !appOff('moments')) || (t.vchat && !appOff('vchat')) || (t.qchat && !appOff('qchat'));
      return alive ? '' : 'moments';
    }
    return '';
  }
  const VCHAT_STATUS_FEED = {
    enabled: 'vchatStatusEnabled', prob: 'vchatStatusProbability', daily: 'vchatStatusDailyMax',
    min: 'vchatStatusMinIntervalMin', max: 'vchatStatusMaxIntervalMin', unit: 'vchatStatusUnit',
    cool: 'vchatStatusCooldownMin', coolUnit: 'vchatStatusCooldownUnit'
  };
  const PLATFORM_FEED = {
    moments: {
      enabled: 'postEnabled', prob: 'publishProbability', daily: 'dailyMaxMoments',
      min: 'minPublishIntervalMin', max: 'maxPublishIntervalMin', unit: 'publishUnit',
      cool: 'publishCooldownMin', coolUnit: 'publishCooldownUnit',
      cardProb: 'postMomentCardProb', chatProb: 'postChatCardProb',
      imgProb: 'postImageProb', imgMax: 'postImageMax',
      likeEvt: 'like', commentEvt: 'comment',
      likeKey: 'likeProbability', commentKey: 'taCommentOnMyPostProbability', replyKey: 'taReplyToMyCommentProbability'
    },
    vchat: {
      enabled: 'vchatPostEnabled', prob: 'vchatPublishProbability', daily: 'vchatDailyMax',
      min: 'vchatMinPublishIntervalMin', max: 'vchatMaxPublishIntervalMin', unit: 'vchatPublishUnit',
      cool: 'vchatPublishCooldownMin', coolUnit: 'vchatPublishCooldownUnit',
      cardProb: 'vchatPostMomentCardProb', chatProb: 'vchatPostChatCardProb',
      imgProb: 'vchatPostImageProb', imgMax: 'vchatPostImageMax',
      likeEvt: 'vchat-like', commentEvt: 'vchat-comment',
      likeKey: 'vchatLikeProbability', commentKey: 'vchatCommentProbability', replyKey: 'vchatReplyProbability'
    },
    qchat: {
      enabled: 'qchatPostEnabled', prob: 'qchatPublishProbability', daily: 'qchatDailyMax',
      min: 'qchatMinPublishIntervalMin', max: 'qchatMaxPublishIntervalMin', unit: 'qchatPublishUnit',
      cool: 'qchatPublishCooldownMin', coolUnit: 'qchatPublishCooldownUnit',
      cardProb: 'qchatPostMomentCardProb', chatProb: 'qchatPostChatCardProb',
      imgProb: 'qchatPostImageProb', imgMax: 'qchatPostImageMax',
      likeEvt: 'qchat-like', commentEvt: 'qchat-comment',
      likeKey: 'qchatLikeProbability', commentKey: 'qchatCommentProbability', replyKey: 'qchatReplyProbability'
    }
  };
  function rawDoc(key) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function saveDoc(key, doc, evt) {
    let ok = false;
    try {
      if (window.Y && window.Y.store && typeof window.Y.store.saveRaw === 'function') ok = window.Y.store.saveRaw(key, doc) !== false;
      else { localStorage.setItem(key, JSON.stringify(doc)); ok = true; }
    } catch (e) { ok = false; }
    if (ok && evt) {
      try { window.dispatchEvent(new CustomEvent(evt, { detail: { key: key, at: Date.now() } })); } catch (e) {}
    }
    return ok;
  }
  function vchatBlankDoc() {
    return {
      v: 1,
      profile: { name: '我', handle: 'vchat_me', sign: '', status: '', statusId: '', cover: '' },
      chats: {}, unread: {}, posts: [], cards: {}, paySlips: [], payUnread: 0,
      settings: { enterSend: true, days3: true }, seededAt: Date.now()
    };
  }
  function loadVchatDoc() {
    let d = rawDoc(VCHAT_KEY);
    if (!d || typeof d !== 'object') d = vchatBlankDoc();
    if (!d.profile || typeof d.profile !== 'object') d.profile = { name: '我', handle: 'vchat_me', sign: '', status: '', statusId: '', cover: '' };
    if (!Array.isArray(d.posts)) d.posts = [];
    if (!d.chats || typeof d.chats !== 'object') d.chats = {};
    if (!d.unread || typeof d.unread !== 'object') d.unread = {};
    if (!d.cards || typeof d.cards !== 'object') d.cards = {};
    if (!Array.isArray(d.paySlips)) d.paySlips = [];
    if (!Array.isArray(d.statusLog)) d.statusLog = [];
    if (!d.settings || typeof d.settings !== 'object') d.settings = { enterSend: true, days3: true };
    if (!d.v) d.v = 1;
    return d;
  }
  function loadQchatDoc() {
    let d = rawDoc(QCHAT_KEY);
    if (!d || typeof d !== 'object') d = {};
    if (!Array.isArray(d.zonePosts)) d.zonePosts = [];
    if (!Array.isArray(d.zoneFeedPosts)) d.zoneFeedPosts = [];
    if (!Array.isArray(d.zoneLikes)) d.zoneLikes = [];
    if (!d.zoneComments || typeof d.zoneComments !== 'object') d.zoneComments = {};
    return d;
  }

  const MOMENT_PATHS = ['moments.日常', 'moments.外出', 'moments.工作', 'moments.兴趣', 'moments.休息', 'moments.特别'];
  const SHOT_CAPTION_PATHS = ['moments.截图配文'];

  const FALLBACK_POSTS = [
    '今天过得还行。', '刚忙完，坐了一会儿。', '外面天色不错。',
    '把想做的事做完了。', '今天想早点睡。'
  ];
  /* 字卡素材模块不可用时的评论兜底短句；可用时评论从字卡库「聊天 → 主字卡」抽，
     颜文字 / emoji 只按评论概率在句后补一张，图片 / 表情包不参与评论文字 */
  const COMMENTS = [
    '这句我看了两遍。', '嗯，我看到了。', '今天也这样想。', '说得好。',
    '抱抱。', '我懂这种感觉。', '下次带上我。', '记得早点休息。',
    '看到就笑了。', '有点喜欢这句。', '我也是。', '刚刚还在想这个。',
    '好想也去看看。', '真好啊。', '这条我收下了。', '留个脚印。'
  ];
  const EMOJI = ['🌙', '☕️', '🌿', '🐈', '✨', '🫧', '🌤️', '📖', '🍂'];
  const KAOMOJI = ['（´▽｀）', '(￣▽￣)', '(・ω・)', '(｡･ω･｡)', '(๑•̀ㅂ•́)و'];

  const FALLBACK_CFG = {
    postEnabled: true, publishProbability: 35, dailyMaxMoments: 2,
    minPublishIntervalMin: 90, maxPublishIntervalMin: 480, publishUnit: 'min', publishCooldownMin: 60, publishCooldownUnit: 'min',
    hideProbability: 0, hideAfterMin: 10, hideAfterMax: 240, hideUnit: 'min',
    useKaomojiProb: 20, useEmojiProb: 20,
    postMomentCardProb: 30, postChatCardProb: 70, postImageProb: 35, postImageMax: 3,
    shotMomentCardProb: 20, shotChatCardProb: 30, shotImageProb: 30, shotImageMax: 2, shotShotsMax: 2,
    likeProbability: 70, likeMinSec: 2, likeMaxSec: 120, likeUnit: 's',
    taCommentOnMyPostProbability: 70, commentMinSec: 1, commentMaxSec: 60, commentUnit: 's',
    taReplyToMyCommentProbability: 70, replyMinSec: 20, replyMaxSec: 240, replyUnit: 's',
    selfCommentProbability: 25, selfCommentMinSec: 10, selfCommentMaxSec: 60, selfCommentUnit: 's',
    useKaomojiInComment: 15, useEmojiInComment: 15,
    privateAccount: false, defaultVisibility: 'all',
    shotEnabled: false, shotChatProb: 10, shotSmsProb: 8, shotDmProb: 8,
    shotVchatChatProb: 8, shotQchatChatProb: 8, shotTchatChatProb: 8, shotMusicChatProb: 8,
    shotCooldownMin: 45, shotCooldownUnit: 'min', shotDailyMax: 10, shotMinSec: 5, shotMaxSec: 60, shotUnit: 's',
    shotAlbumEnabled: true, shotAlbumProb: 60,
    shotMomentEnabled: true, shotMomentProb: 100,
    shotVchatEnabled: true, shotVchatProb: 25,
    shotQchatEnabled: true, shotQchatProb: 25
  };

  /* 截图发出来的配文兜底：字卡库不可用时才用 */
  const SHOT_CAPTIONS = [
    '这条我要存下来。', '刚收到的，放在这里。', '笑死，截图了。',
    '今天最想留下的一句。', '不许删。', '看到的时候愣了一下。',
    '就……留着吧。', '截图留个纪念。', '这条值得单独发一次。'
  ];

  function activeCid() {
    try {
      const C = window.Y && window.Y.contacts;
      /* 动态 / 私信的后台事件默认按动态私信页自己的联系人，不跟聊天页 activeId 跑偏 */
      if (C && typeof C.contextId === 'function') {
        const dm = String(C.contextId('dm') || '');
        if (dm) return dm;
      }
      if (C && C.activeId) return String(C.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function contactListSafe() {
    try { return (window.Y && window.Y.contacts && window.Y.contacts.list) ? window.Y.contacts.list() : []; } catch (e) { return []; }
  }
  function conf(cid) {
    const C = window.Y && window.Y.momentsConfig;
    return C ? C.load(cid) : FALLBACK_CFG;
  }
  function timeMsOf(c, key, unitKey, def, defUnit, allowZero) {
    try { if (U.timeMs) return U.timeMs(c[key], c[unitKey], def, defUnit, allowZero); } catch (e) {}
    const n = Math.max(allowZero ? 0 : 1, Number(c[key]) || def);
    return n * (defUnit === 'min' ? 60000 : 1000);
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function chance(pct) { return Math.random() * 100 < Number(pct); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function dayKey(ts) {
    if (U.dayKey) return U.dayKey(ts);
    const d = new Date(ts || Date.now());
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function tomorrowAt(now) {
    const d = new Date(now || Date.now());
    d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0);
    return d.getTime() + rnd(0, 15 * 3600e3);
  }
  /* 句后追加颜文字 / emoji：按评论或发圈各自的概率，从字卡库「聊天 → 颜文字 / emoji」抽；
     图片 / 表情包不是文字卡，不混进正文；字卡素材模块不可用时才退回内置数组。 */
  function decorate(text, c, inComment, id) {
    let out = String(text || '').trim();
    if (!out) return '';
    const kaoPct = inComment ? c.useKaomojiInComment : c.useKaomojiProb;
    const emojiPct = inComment ? c.useEmojiInComment : c.useEmojiProb;
    if (chance(Number(kaoPct) || 0)) {
      const kao = pickText(id, ['import.颜文字'], KAOMOJI, []);
      if (kao) out += ' ' + kao;
    }
    if (chance(Number(emojiPct) || 0)) {
      const emo = pickText(id, ['import.emoji'], EMOJI, []);
      if (emo) out += ' ' + emo;
    }
    return out.slice(0, 160);
  }
  /* 评论 / 回复评论：正文从字卡库「聊天 → 主字卡」抽（系统回复预设 + 自行添加主字卡），
     颜文字 / emoji 按「评论 emoji / 评论颜文字」概率从字卡库对应分类补一张。 */
  function commentText(id, c, used) {
    const main = pickText(id, chatCardPaths(), COMMENTS, used);
    if (!main) return '';
    return decorate(main, c, true, id);
  }
  function recentCommentTexts(post) {
    const out = [];
    if (post && Array.isArray(post.comments)) {
      post.comments.slice(-8).forEach(function (x) {
        if (x && x.text) out.push(String(x.text));
      });
    }
    return out;
  }

  /* ---------------- 联系人（动态及私信这一套身份） ---------------- */
  function identView(cid) {
    try {
      if (window.Y && window.Y.store && window.Y.store.identity) return window.Y.store.identity.get('moments', cid);
    } catch (e) {}
    return null;
  }
  function myName(cid) {
    const v = identView(cid);
    if (v && v.me) return String(v.me);
    try {
      const d = window.Y && window.Y.store && window.Y.store.chat();
      const me = d && d.profile && d.profile.me;
      if (me && me !== '用户' && me !== '我' && me !== '序') return String(me);
    } catch (e) {}
    return 'yanio';
  }
  function contact(cid) {
    const id = cid ? String(cid) : activeCid();
    try {
      const C = window.Y && window.Y.contacts;
      if (C && C.get && C.get(id)) {
        const v = identView(id);
        const nm = String((v && v.peer) || C.name(id, 'moments') || '').trim() || '联系人';
        return { id: id, name: nm };
      }
    } catch (e) {}
    try {
      const d = window.Y && window.Y.store && window.Y.store.chat();
      const p = d && d.profile;
      if (!p || !(p.name || p.id)) return null;
      const v = identView(id);
      return {
        id: String(p.id || id || 'ta'),
        name: String((v && v.peer) || p.name || '').trim() || '联系人'
      };
    } catch (e) {}
    return null;
  }

  /* 横幅 / 系统通知点进来：带帖子 id 时直接落到那条动态并定位高亮；
     旧数据没有帖子 id 才退回动态通知页 */
  function openMomentsFromBanner(target) {
    const H = window.Home;
    if (!H) return;
    try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
    const pid = target && target.postId ? String(target.postId) : '';
    if (pid) {
      if (typeof H.openMomentsPost === 'function') { H.openMomentsPost(pid); return; }
      try { H._momentsPost = pid; } catch (e) {}
      if (H.current !== 'moments' && typeof H.openApp === 'function') { H.openApp('moments'); return; }
    }
    if (typeof H.openMomentsNotifs === 'function') { H.openMomentsNotifs(); return; }
    if (H.current !== 'moments' && H.openApp) H.openApp('moments');
  }
  function openAppFromBanner(app) {
    const H = window.Home;
    if (!H) return;
    try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
    if (H.current !== app && typeof H.openApp === 'function') H.openApp(app);
  }
  /* vchat 朋友圈 / qchat 动态通知点进来要落到对应页签，而不是默认聊天列表 */
  function openChatBoxFromBanner(box, cid, opts) {
    const H = window.Home;
    if (!H) return;
    try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
    const t = Object.assign({ at: Date.now() }, opts || {});
    if (typeof H.openChatBoxTarget === 'function') { H.openChatBoxTarget(box, cid || '', t); return; }
    if (H.current !== box && typeof H.openApp === 'function') H.openApp(box);
  }
  function openVchatFromBanner(target) {
    openChatBoxFromBanner('vchat', '', Object.assign({ view: 'moments' }, target || {}));
  }

  /* 发圈 / 评论通知：control.js 比本文件后加载，慢网下开机第一波 flush
     可能赶在 Y.system.notify 挂上之前，不能吞掉（用户看到的就是「没弹窗」）。
     没有接口就每 300ms 再试，最多约 9 秒。 */
  function notifySocial(by, body, at, cid, tries, route, target) {
    const r = route || 'moments';
    const sys = window.Y && window.Y.system;
    if (sys && typeof sys.notify === 'function') {
      try {
        let name = String(by || '').trim() || '联系人';
        try {
          const p = cid ? contact(cid) : null;
          if (p && p.name) name = p.name;
        } catch (e) {}
        const targetPost = target && target.postId ? String(target.postId) : '';
        sys.notify('social', name, body, {
          action: r === 'vchat'
            ? function () { openVchatFromBanner(target || {}); }
            : (r === 'qchat'
              ? function () { openChatBoxFromBanner('qchat', '', { view: 'zone' }); }
              : (r === 'moments' ? function () { openMomentsFromBanner(target || {}); } : function () { openAppFromBanner(r); })),
          at: Number(at) || Date.now(),
          contactId: cid ? String(cid) : '', route: r,
          postId: r === 'moments' && targetPost ? targetPost : ''
        });
      } catch (e) {}
      return;
    }
    if ((tries || 0) < 30) setTimeout(function () { notifySocial(by, body, at, cid, (tries || 0) + 1, r, target); }, 300);
  }

  /* ---------------- 待触发队列 + 下一条动态的时间 ---------------- */
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && typeof raw === 'object') {
        const pending = Array.isArray(raw.pending) ? raw.pending.filter(function (e) {
          return e && typeof e.kind === 'string' && isFinite(Number(e.due));
        }) : [];
        const next = {};
        if (raw.next && typeof raw.next === 'object') {
          Object.keys(raw.next).forEach(function (k) {
            if (isFinite(Number(raw.next[k]))) next[k] = Number(raw.next[k]);
          });
        }
        const lastShotBy = {};
        if (raw.lastShotAtBy && typeof raw.lastShotAtBy === 'object') {
          Object.keys(raw.lastShotAtBy).forEach(function (k) {
            if (isFinite(Number(raw.lastShotAtBy[k]))) lastShotBy[k] = Number(raw.lastShotAtBy[k]);
          });
        }
        const nextVchat = {};
        if (raw.nextVchat && typeof raw.nextVchat === 'object') {
          Object.keys(raw.nextVchat).forEach(function (k) {
            if (isFinite(Number(raw.nextVchat[k]))) nextVchat[k] = Number(raw.nextVchat[k]);
          });
        }
        const nextQchat = {};
        if (raw.nextQchat && typeof raw.nextQchat === 'object') {
          Object.keys(raw.nextQchat).forEach(function (k) {
            if (isFinite(Number(raw.nextQchat[k]))) nextQchat[k] = Number(raw.nextQchat[k]);
          });
        }
        const nextVchatStatus = {};
        if (raw.nextVchatStatus && typeof raw.nextVchatStatus === 'object') {
          Object.keys(raw.nextVchatStatus).forEach(function (k) {
            if (isFinite(Number(raw.nextVchatStatus[k]))) nextVchatStatus[k] = Number(raw.nextVchatStatus[k]);
          });
        }
        const shotEventBy = {};
        if (raw.shotEventBy && typeof raw.shotEventBy === 'object') {
          Object.keys(raw.shotEventBy).forEach(function (k) {
            const m = raw.shotEventBy[k];
            if (m && typeof m === 'object') {
              const clean = {};
              Object.keys(m).forEach(function (d) {
                const n = Number(m[d]);
                if (isFinite(n) && n > 0) clean[String(d).slice(0, 20)] = Math.min(999, Math.floor(n));
              });
              if (Object.keys(clean).length) shotEventBy[String(k).slice(0, 40)] = clean;
            }
          });
        }
        return { v: 2, pending: pending, next: next, nextVchat: nextVchat, nextQchat: nextQchat, nextVchatStatus: nextVchatStatus, lastShotAt: Number(raw.lastShotAt) || 0, lastShotAtBy: lastShotBy, shotEventBy: shotEventBy };
      }
    } catch (e) {}
    return { v: 2, pending: [], next: {}, nextVchat: {}, nextQchat: {}, nextVchatStatus: {}, lastShotAt: 0, lastShotAtBy: {}, shotEventBy: {} };
  }
  let state = load();
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        v: 2,
        pending: state.pending.slice(-120),
        next: state.next,
        nextVchat: state.nextVchat || {},
        nextQchat: state.nextQchat || {},
        nextVchatStatus: state.nextVchatStatus || {},
        lastShotAt: Number(state.lastShotAt) || 0,
        lastShotAtBy: state.lastShotAtBy || {},
        shotEventBy: state.shotEventBy || {}
      }));
    } catch (e) {}
  }
  function lastShotAtOf(cid) {
    const id = cid || 'ta';
    if (id === 'ta') return Number(state.lastShotAt) || 0;
    return Number(state.lastShotAtBy && state.lastShotAtBy[id]) || 0;
  }
  function markShotAt(cid, ts) {
    const id = cid || 'ta';
    if (id === 'ta') state.lastShotAt = ts;
    else {
      if (!state.lastShotAtBy || typeof state.lastShotAtBy !== 'object') state.lastShotAtBy = {};
      state.lastShotAtBy[id] = ts;
    }
  }

  function emit() {
    try {
      window.dispatchEvent(new CustomEvent('yanio:social', { detail: { at: Date.now() } }));
    } catch (e) {}
  }

  function queue(ev) {
    if (!ev || !isFinite(Number(ev.due))) return;
    const a = eventApp(ev);
    if (a && appOff(a)) return;
    ev.due = Number(ev.due);
    if (!ev.id) ev.id = H.uid('se');
    state.pending.push(ev);
    if (state.pending.length > 120) state.pending = state.pending.slice(-120);
  }

  function postById(id) {
    return (H.S.moments || []).filter(function (m) { return m && m.id === id; })[0] || null;
  }
  /* 事件里的图片：新格式 photos 数组，兼容旧的单张 photo */
  function eventPhotos(ev) {
    const raw = [];
    if (ev && Array.isArray(ev.photos)) ev.photos.forEach(function (s) { raw.push(s); });
    if (ev && ev.photo) raw.unshift(ev.photo);
    const out = [];
    raw.forEach(function (s) {
      s = String(s || '');
      if (s && out.indexOf(s) < 0 && out.length < 9) out.push(s);
    });
    return out;
  }
  function shotSrcOf(v) {
    return v === 'sms' ? 'sms' : v === 'dm' ? 'dm' : v === 'vchat' ? 'vchat' : v === 'qchat' ? 'qchat' : 'chat';
  }
  function normalizeShot(ev, shot) {
    if (!shot || !Array.isArray(shot.msgs) || !shot.msgs.length) return null;
    const msgs = shot.msgs.slice(0, 6).map(function (x) {
      const kind = x && ['sticker', 'voice', 'image', 'card', 'poke'].indexOf(x.kind) >= 0 ? x.kind : 'text';
      const out = {
        from: x && x.from === 'ta' ? 'ta' : 'me',
        kind: kind,
        text: String((x && x.text) || '').slice(0, 400),
        at: Number(x && x.at) || Number(shot.at) || ev.due
      };
      if (kind === 'voice') out.dur = Math.max(1, Number(x && x.dur) || 4);
      if (kind === 'poke') {
        if (x.pokeFmt) out.pokeFmt = String(x.pokeFmt).slice(0, 12);
        if (x.pokeTpl) out.pokeTpl = String(x.pokeTpl).slice(0, 160);
      }
      if (kind === 'card' && x.card && typeof x.card === 'object') {
        const c = x.card;
        out.card = {
          label: String(c.label || '').slice(0, 24),
          no: String(c.no || '').slice(0, 16),
          quote: String(c.quote || x.text || '').slice(0, 300),
          note: String(c.note || '').slice(0, 120),
          foot: String(c.foot || '').slice(0, 40),
          seal: String(c.seal || '').slice(0, 4)
        };
        if (x.url && /^https?:\/\//i.test(String(x.url))) out.url = String(x.url).slice(0, 500);
      }
      /* 图片 / 图片表情包：保留原图引用（mref 或 dataURL），渲染时再取地址 */
      if ((kind === 'image' || kind === 'sticker') && x && x.img) {
        const img = shotImgRef(x.img);
        if (img) out.img = img;
      }
      /* 文字里的链接卡快照：只存展示信息，点开仍走原地址 */
      if (x && x.link && typeof x.link === 'object' && x.link.url) {
        const l = {
          url: String(x.link.url).slice(0, 500),
          site: String(x.link.site || '').slice(0, 24),
          title: String(x.link.title || '').slice(0, 60),
          desc: String(x.link.desc || '').slice(0, 60),
          mark: String(x.link.mark || '').slice(0, 2),
          tone: String(x.link.tone || '#9aa0a6').slice(0, 20),
          kind: String(x.link.kind || '').slice(0, 12),
          only: x.link.only ? 1 : 0
        };
        out.link = l;
      }
      /* 引用消息：保留引用文本与引用图片 / 表情包缩略图（雪迹图等） */
      if (x && x.quote && typeof x.quote === 'object' && (x.quote.text || x.quote.img)) {
        const q = {
          from: x.quote.from === 'me' ? 'me' : 'ta',
          kind: x.quote.kind === 'image' || x.quote.img ? 'image' : 'text',
          text: String(x.quote.text || '').slice(0, 200)
        };
        if (x.quote.img) {
          const qimg = shotImgRef(x.quote.img);
          if (qimg) q.img = qimg;
        }
        if (x.quote.sticker) q.sticker = 1;
        if (x.quote.viaPhone) q.viaPhone = 1;
        if (x.quote.fwdVia) q.fwdVia = String(x.quote.fwdVia).slice(0, 20);
        if (q.text || q.img) out.quote = q;
      }
      return out;
    }).filter(function (x) { return x.kind !== 'text' || x.text; });
    if (!msgs.length) return null;
    const shotCid = String(shot.contactId || (shot.look && shot.look.contactId) || ev.byId || '');
    return {
      source: shotSrcOf(shot.source),
      at: Number(shot.at) || ev.due,
      msgs: msgs,
      look: shot.look && typeof shot.look === 'object' ? shot.look : null,
      contactId: shotCid || undefined
    };
  }


  /* ---------------- 跨平台动态：vchat 朋友圈 / qchat 动态 ---------------- */
  function pushExternalPost(platform, opts) {
    opts = opts || {};
    const asMe = opts.asMe === true || String(opts.byId || '') === 'me';
    const cid = String(opts.byId || opts.cid || activeCid() || 'ta');
    if (!cid) return null;
    const text = String(opts.text == null ? '' : opts.text).replace(/\s+/g, ' ').trim().slice(0, platform === 'qchat' ? 500 : 280);
    const imgs = [];
    (Array.isArray(opts.images) ? opts.images : [opts.images]).forEach(function (x) {
      const v = String(x || '');
      if (!v || !/^(data:image\/|mref:)/i.test(v)) return;
      if (imgs.length < 9 && imgs.indexOf(v) < 0) imgs.push(v);
    });
    const shots = Array.isArray(opts.shots) ? opts.shots.filter(function (x) {
      return x && Array.isArray(x.msgs) && x.msgs.length;
    }).slice(0, 6) : [];
    if (!text && !imgs.length && !shots.length) return null;
    const at = Number(opts.at) || Date.now();
    const flags = opts.flags || {};
    let post = null;
    if (platform === 'vchat') {
      const doc = loadVchatDoc();
      post = { id: H.uid(opts.test ? 'test' : 'p'), cid: asMe ? 'me' : cid, text: text, imgs: imgs, at: at, likes: [], liked: false, comments: [] };
      if (flags.shot) post.shot = 1;
      if (flags.snow) post.snow = 1;
      if (flags.snowWorkId) post.snowWorkId = String(flags.snowWorkId).slice(0, 60);
      if (shots.length) {
        post.shot = shots[0];
        if (shots.length > 1) post.shots = shots;
      }
      doc.posts.unshift(post);
      if (doc.posts.length > 200) doc.posts.length = 200;
      if (!saveDoc(VCHAT_KEY, doc, 'yanio:vchat-changed')) return null;
    } else if (platform === 'qchat') {
      const doc = loadQchatDoc();
      if (asMe) {
        post = { id: H.uid(opts.test ? 'test' : 'zp'), text: text, img: imgs[0] || '', imgs: imgs, at: at, likes: 0 };
        if (flags.shot) post.shot = 1;
        if (flags.snow) post.snow = 1;
        if (flags.snowWorkId) post.snowWorkId = String(flags.snowWorkId).slice(0, 60);
        if (shots.length) {
          post.shot = shots[0];
          if (shots.length > 1) post.shots = shots;
        }
        doc.zonePosts.push(post);
        if (doc.zonePosts.length > 50) doc.zonePosts.length = 50;
      } else {
        post = { id: H.uid(opts.test ? 'test' : 'zp'), cid: cid, text: text, img: imgs[0] || '', imgs: imgs, at: at, likes: 0 };
        if (flags.shot) post.shot = 1;
        if (flags.snow) post.snow = 1;
        if (flags.snowWorkId) post.snowWorkId = String(flags.snowWorkId).slice(0, 60);
        if (shots.length) {
          post.shot = shots[0];
          if (shots.length > 1) post.shots = shots;
        }
        doc.zoneFeedPosts.unshift(post);
        if (doc.zoneFeedPosts.length > 100) doc.zoneFeedPosts.length = 100;
      }
      if (!saveDoc(QCHAT_KEY, doc, 'yanio:qchat-changed')) return null;
    } else return null;
    if (opts.selfComment && post && !asMe) {
      try {
        const p = contact(cid);
        queuePlatformSelfComment(platform, post, { byId: cid, by: p ? p.name : (opts.by || ''), due: at, test: opts.test ? 1 : 0 });
      } catch (e) {}
    }
    if (opts.notify && !asMe) {
      const p = contact(cid);
      const name = p ? p.name : (opts.by || '联系人');
      const route = platform === 'vchat' ? 'vchat' : 'qchat';
      const label = platform === 'vchat' ? '朋友圈' : '动态';
      notifySocial(name, '发了新' + label + (text ? '：' + text.slice(0, 60) : ''), at, cid, 0, route,
        route === 'vchat' ? { view: 'moments', postId: post.id } : null);
    }
    if (opts.react) {
      try {
        if (platform === 'vchat') onMyVchatPost(post, opts.reactCid);
        else if (platform === 'qchat') onMyQchatPost(post, opts.reactCid);
      } catch (e) {}
    }
    return post;
  }

  function queuePlatformSelfComment(platform, post, ev) {
    if (!post) return;
    const cid = String(ev.byId || post.cid || activeCid() || 'ta');
    const c = conf(cid);
    const pct = Number(c.selfCommentProbability);
    if (!(pct > 0)) return;
    if (!ev.test && !chance(pct)) return;
    const text = commentText(cid, c, []);
    if (!text) return;
    const p = contact(cid);
    const lo = timeMsOf(c, 'selfCommentMinSec', 'selfCommentUnit', 10, 's');
    const hi = Math.max(lo, timeMsOf(c, 'selfCommentMaxSec', 'selfCommentUnit', 60, 's'));
    const base = ev.test ? Date.now() : Math.max(Number(ev.due) || Date.now(), Date.now());
    const due = ev.test ? base + 700 : base + rnd(lo, hi);
    queue({
      kind: platform === 'vchat' ? 'vchat-comment' : 'qchat-comment',
      postId: post.id, by: p ? p.name : '', byId: cid, text: text,
      selfComment: 1, due: due, test: ev.test ? 1 : 0
    });
    save();
    schedule();
  }

  function shotRefForImage(svgOrData) {
    let data = String(svgOrData || '');
    if (!data) return '';
    if (data.indexOf('data:') !== 0) {
      if (data.indexOf('<svg') < 0) return '';
      data = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data);
    }
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      if (M && typeof M.hold === 'function') {
        const ref = M.hold(data, 'shot');
        if (ref) return ref;
      }
    } catch (e) {}
    return data;
  }

  function deliverShotToApps(ev, shots, text, photos) {
    const targets = (ev && ev.targets && typeof ev.targets === 'object') ? ev.targets : {};
    if (!targets.vchat && !targets.qchat) return;
    const cid = String(ev.byId || activeCid() || 'ta');
    const list = shots.filter(function (x) { return x && Array.isArray(x.msgs) && x.msgs.length; });
    if (!list.length) return;
    const base = {
      byId: cid, by: ev.by, text: text, images: photos || [], shots: list, at: ev.due || Date.now(),
      flags: { shot: 1 }, selfComment: true, notify: !ev.test, test: ev.test
    };
    if (targets.vchat && !appOff('vchat')) {
      const vp = pushExternalPost('vchat', Object.assign({}, base));
      /* 写盘偶发失败会静默丢帖：稍后用新一份 doc 重试一次（成功路径不会返回 null，不会重帖） */
      if (!vp) setTimeout(function () { try { pushExternalPost('vchat', Object.assign({}, base)); } catch (e) {} }, 1500);
    }
    if (targets.qchat && !appOff('qchat')) {
      const qp = pushExternalPost('qchat', Object.assign({}, base));
      if (!qp) setTimeout(function () { try { pushExternalPost('qchat', Object.assign({}, base)); } catch (e) {} }, 1500);
    }
    emit();
  }

  /* 联系人用自己的账号给自己的动态追加一条评论（不是偷拿手机） */
  function queueSelfComment(post, ev) {
    if (!post || !post.by) return;
    const c = conf(ev.byId || post.byId);
    const pct = Number(c.selfCommentProbability);
    if (!(pct > 0)) return;
    if (!ev.test && !chance(pct)) return;
    const text = commentText(ev.byId || (post && post.byId) || (contact() && contact().id), c, recentCommentTexts(post));
    if (!text) return;
    const lo = timeMsOf(c, 'selfCommentMinSec', 'selfCommentUnit', 10, 's');
    const hi = Math.max(lo, timeMsOf(c, 'selfCommentMaxSec', 'selfCommentUnit', 60, 's'));
    const base = ev.test ? Date.now() : Math.max(Number(ev.due) || Date.now(), Date.now());
    const due = ev.test ? base + 700 : base + rnd(lo, hi);
    queue({
      kind: 'comment', postId: post.id, by: ev.by, byId: ev.byId,
      text: text, selfComment: 1, due: due, test: ev.test ? 1 : 0
    });
    save();
    schedule();
  }

  /* 把到时间的互动写进动态数据 */
  function apply(ev) {
    if (ev.kind === 'post' || ev.kind === 'vchat-post' || ev.kind === 'qchat-post') {
      if (!ev.text) return false;
      const platform = ev.kind === 'vchat-post' ? 'vchat' : ev.kind === 'qchat-post' ? 'qchat' : 'moments';
      const photos = eventPhotos(ev);
      if (platform !== 'moments') {
        const post = pushExternalPost(platform, {
          byId: ev.byId, by: ev.by, text: ev.text, images: photos, at: ev.due,
          flags: {}, notify: false, test: ev.test
        });
        if (!post) return false;
        queuePlatformSelfComment(platform, post, ev);
        return true;
      }
      const post = {
        id: H.uid(ev.test ? 'test' : 'm'),
        text: String(ev.text).slice(0, 160),
        at: ev.due,
        by: ev.by,
        byId: ev.byId
      };
      if (photos.length) {
        post.photo = photos[0];
        if (photos.length > 1) post.photos = photos;
      }
      H.S.moments.unshift(post);
      ev._madePostId = post.id;
      /* 联系人自己发的动态：按设置概率在过一阵后从用户这边隐藏 / 删除；
         内容仍留在共享数据里（软隐藏），联系人手机里照样看得到 */
      if (ev.by && !ev.test) {
        const c = conf(ev.byId);
        if (chance(Number(c.hideProbability) || 0)) {
          const lo = timeMsOf(c, 'hideAfterMin', 'hideUnit', 10, 'min');
          const hi = Math.max(lo, timeMsOf(c, 'hideAfterMax', 'hideUnit', 240, 'min'));
          queue({
            kind: 'vanish', postId: post.id, by: ev.by, byId: ev.byId,
            mode: Math.random() < 0.5 ? 'hide' : 'delete',
            due: Number(ev.due || Date.now()) + rnd(lo, hi)
          });
        }
      }
      H.saveFields(['moments']);
      queueSelfComment(post, ev);
      return true;
    }
    if (ev.kind === 'vanish') {
      const m = postById(ev.postId);
      if (!m || !m.by || m.hidden) return false;
      m.hidden = 1;
      m.hiddenMode = ev.mode === 'delete' ? 'delete' : 'hide';
      m.hiddenAt = Number(ev.due) || Date.now();
      H.saveFields(['moments']);
      return true;
    }
    if (ev.kind === 'shot') {
      const rawShots = Array.isArray(ev.shots) && ev.shots.length ? ev.shots : (ev.shot ? [ev.shot] : []);
      const shots = rawShots.map(function (s) { return normalizeShot(ev, s); }).filter(Boolean);
      if (!shots.length) return false;
      const targets = (ev.targets && typeof ev.targets === 'object') ? ev.targets : { moment: 1 };
      const photos = eventPhotos(ev);
      const text = String(ev.text || '').slice(0, 160);
      let did = false;
      if (targets.moment && !appOff('moments')) {
        const shotPost = {
          id: H.uid(ev.test ? 'test' : 'm'),
          text: text,
          at: ev.due,
          by: ev.by,
          byId: ev.byId,
          shot: shots[0]
        };
        if (shots.length > 1) {
          shotPost.shots = shots;
          /* 旧字段保留第一张给旧读取方；look 快照只在 shots[0] 里存一份，避免壁纸 dataURL 重复膨胀 */
          shotPost.shot = Object.assign({}, shots[0], { look: null });
        }
        if (photos.length) {
          shotPost.photo = photos[0];
          if (photos.length > 1) shotPost.photos = photos;
        }
        H.S.moments.unshift(shotPost);
        ev._madePostId = shotPost.id;
        H.saveFields(['moments']);
        queueSelfComment(shotPost, ev);
        /* 截图动态也按发圈口径提醒一条（测试发送不提醒），不然发了没人知道 */
        if (!ev.test) {
          try { notifySocial(ev.by, text ? '发了新动态：' + text : '发了一条截图动态', Number(ev.due) || Date.now(), ev.byId, 0, 'moments', { postId: shotPost.id }); } catch (e) {}
        }
        did = true;
      }
      if (ev.saveAlbum) { try { saveShotToAlbum(ev); } catch (e) {} did = true; }
      if (targets.vchat || targets.qchat) {
        try { deliverShotToApps(ev, shots, text, photos); did = true; } catch (e) {}
      }
      return did;
    }
    if (ev.kind === 'vchat-status') {
      const doc = loadVchatDoc();
      const cid = String(ev.byId || '');
      const text = String(ev.text || '').replace(/\s+/g, ' ').trim().slice(0, 20);
      if (!cid || !text) return false;
      const at = Number(ev.due) || Date.now();
      if (!Array.isArray(doc.statusLog)) doc.statusLog = [];
      if (doc.statusLog.some(function (x) {
        return x && String(x.cid || '') === cid && Number(x.at) === at && String(x.text || '') === text;
      })) return false;
      /* 新状态生效时把同一联系人的旧状态结束掉，记录仍保留 */
      doc.statusLog.forEach(function (x) {
        if (x && String(x.cid || '') === cid) {
          const u = Number(x.until) || 0;
          if (u > at) x.until = at;
        }
      });
      const entry = {
        id: H.uid(ev.test ? 'testvcs' : 'vcs'),
        cid: cid, text: text, at: at, until: at + 24 * 3600e3, auto: 1
      };
      if (ev.emoji) entry.emoji = String(ev.emoji).slice(0, 8);
      if (ev.statusId) entry.statusId = String(ev.statusId).slice(0, 24);
      if (ev.test) entry.test = 1;
      doc.statusLog.push(entry);
      if (doc.statusLog.length > 200) doc.statusLog.splice(0, doc.statusLog.length - 200);
      return saveDoc(VCHAT_KEY, doc, 'yanio:vchat-changed');
    }
    if (ev.kind === 'vchat-like') {
      const doc = loadVchatDoc();
      const m = doc.posts.filter(function (x) { return x && x.id === ev.postId; })[0];
      if (!m) return false;
      const who = String(ev.byId || '');
      if (!who) return false;
      if (!Array.isArray(m.likes)) m.likes = [];
      if (m.likes.indexOf(who) >= 0) return false;
      m.likes.push(who);
      return saveDoc(VCHAT_KEY, doc, 'yanio:vchat-changed');
    }
    if (ev.kind === 'vchat-comment') {
      const doc = loadVchatDoc();
      const m = doc.posts.filter(function (x) { return x && x.id === ev.postId; })[0];
      if (!m) return false;
      const text = String(ev.text || '').slice(0, 120);
      if (!text) return false;
      if (!Array.isArray(m.comments)) m.comments = [];
      const who = String(ev.byId || '');
      if (m.comments.some(function (c) { return c && String(c.cid || '') === who && c.at === ev.due; })) return false;
      const cmt = { id: H.uid('c'), cid: who || 'ta', text: text, at: ev.due };
      if (ev.to) cmt.to = String(ev.to);
      if (ev.toText) cmt.toText = String(ev.toText).slice(0, 40);
      m.comments.push(cmt);
      return saveDoc(VCHAT_KEY, doc, 'yanio:vchat-changed');
    }
    if (ev.kind === 'qchat-like') {
      const doc = loadQchatDoc();
      const arr = doc.zonePosts.concat(doc.zoneFeedPosts || []);
      const m = arr.filter(function (x) { return x && x.id === ev.postId; })[0];
      if (!m) return false;
      const who = String(ev.byId || '');
      if (who) {
        if (!Array.isArray(m.likers)) m.likers = [];
        if (m.likers.indexOf(who) >= 0) return false;
        m.likers.push(who);
      }
      m.likes = Math.max(0, Number(m.likes) || 0) + 1;
      return saveDoc(QCHAT_KEY, doc, 'yanio:qchat-changed');
    }
    if (ev.kind === 'qchat-comment') {
      const doc = loadQchatDoc();
      const arr = doc.zonePosts.concat(doc.zoneFeedPosts || []);
      const pid = String(ev.postId || '');
      if (!arr.some(function (x) { return x && x.id === pid; }) && pid.indexOf('zone:') !== 0) return false;
      const text = String(ev.text || '').slice(0, 120);
      if (!text) return false;
      if (!Array.isArray(doc.zoneComments[ev.postId])) doc.zoneComments[ev.postId] = [];
      const list = doc.zoneComments[ev.postId];
      const who = String(ev.byId || '');
      if (list.some(function (c) { return c && String(c.cid || '') === who && c.at === ev.due; })) return false;
      const cmt = { id: H.uid('zc'), cid: who || 'ta', text: text, at: ev.due };
      if (ev.to) cmt.to = String(ev.to);
      if (ev.toText) cmt.toText = String(ev.toText).slice(0, 40);
      list.push(cmt);
      if (list.length > 50) list.splice(0, list.length - 50);
      return saveDoc(QCHAT_KEY, doc, 'yanio:qchat-changed');
    }
    const m = postById(ev.postId);
    if (!m) return false;
    if (ev.kind === 'like') {
      /* 点赞只发生在我的动态下面 */
      if (m.by) return false;
      m.likes = Array.isArray(m.likes) ? m.likes : [];
      if (m.likes.some(function (l) { return l && l.by === ev.by && String(l.byId || '') === String(ev.byId || ''); })) return false;
      m.likes.push({ by: ev.by, byId: ev.byId, at: ev.due });
      H.save();
      return true;
    }
    if (ev.kind === 'comment') {
      const text = String(ev.text || '').slice(0, 120);
      if (!text) return false;
      m.comments = Array.isArray(m.comments) ? m.comments : [];
      if (m.comments.some(function (c) { return c && c.by === ev.by && String(c.byId || '') === String(ev.byId || '') && c.at === ev.due; })) return false;
      const cmt = {
        id: H.uid ? H.uid('c') : ('c' + ev.due),
        by: ev.by, byId: ev.byId, text: text, at: ev.due
      };
      /* 回我的评论：写上回复对象和原评论摘录，动态里能看出回的是哪一条 */
      if (ev.to) cmt.to = String(ev.to);
      if (ev.toId) cmt.toId = String(ev.toId);
      if (ev.toText) cmt.toText = String(ev.toText).slice(0, 40);
      m.comments.push(cmt);
      H.save();
      return true;
    }
    return false;
  }


  let timer = 0;
  function schedule() {
    if (timer) { clearTimeout(timer); timer = 0; }
    if (!state.pending.length) return;
    let next = Infinity;
    state.pending.forEach(function (e) {
      const d = Number(e.due) || 0;
      if (d < next) next = d;
    });
    const wait = Math.max(40, next - Date.now() + 20);
    timer = setTimeout(function () {
      timer = 0;
      flush();
    }, Math.min(wait, 2147483000));
  }

  function flush() {
    const t = Date.now();
    const due = [], rest = [];
    state.pending.forEach(function (ev) {
      (Number(ev.due) <= t ? due : rest).push(ev);
    });
    state.pending = rest;
    if (!due.length) { schedule(); return false; }
    due.sort(function (a, b) { return a.due - b.due; });
    let changed = false;
    due.forEach(function (ev) {
      try {
        const a = eventApp(ev);
        if (a && appOff(a)) return;
        if (apply(ev)) {
          changed = true;
          if (ev.test) return;
          const text = String(ev.text || '').replace(/\s+/g, ' ').trim().slice(0, 60);
          if (ev.kind === 'post') {
            notifySocial(ev.by, text ? '发了新动态：' + text : '发了一条新动态', Number(ev.due) || Date.now(), ev.byId, 0, 'moments', { postId: ev._madePostId || ev.postId || '' });
          } else if (ev.kind === 'vchat-post') {
            notifySocial(ev.by, text ? '发了新朋友圈：' + text : '发了一条新朋友圈', Number(ev.due) || Date.now(), ev.byId, 0, 'vchat', { view: 'moments' });
          } else if (ev.kind === 'qchat-post') {
            notifySocial(ev.by, text ? '发了新动态：' + text : '发了一条新动态', Number(ev.due) || Date.now(), ev.byId, 0, 'qchat');
          } else if (ev.kind === 'comment') {
            /* 回我的评论、在我动态下评论、TA 给自己追加评论，都走桌面前台横幅 */
            const verb = ev.to ? '回复了你：' : (ev.selfComment ? '追加了一条评论：' : '评论了你的动态：');
            notifySocial(ev.by, verb + (text || '刚刚留了一句'), Number(ev.due) || Date.now(), ev.byId, 0, 'moments', { postId: ev.postId || '' });
          } else if (ev.kind === 'vchat-comment' || ev.kind === 'qchat-comment') {
            const verb = ev.to ? '回复了你：' : (ev.selfComment ? '追加了一条评论：' : '评论了你的动态：');
            notifySocial(ev.by, verb + (text || '刚刚留了一句'), Number(ev.due) || Date.now(), ev.byId, 0, ev.kind === 'vchat-comment' ? 'vchat' : 'qchat',
              ev.kind === 'vchat-comment' ? { view: 'moments', postId: ev.postId } : null);
          }
        }
      } catch (e) {}
    });
    save();
    schedule();
    if (changed) emit();
    return changed;
  }

  /* ---------------- 文字来源：字卡库优先 ---------------- */
  function poolText(id, paths, maxLen) {
    const M = window.Y && window.Y.materials;
    if (!M) return [];
    const limit = maxLen || 180;
    const out = [];
    paths.forEach(function (path) {
      try {
        (M.pool(id, path) || []).forEach(function (x) {
          const t = x && (x.text || x.title);
          if (t) out.push(String(t).replace(/\s+/g, ' ').trim());
        });
      } catch (e) {}
    });
    return out.filter(function (t) { return t && t.length <= limit; });
  }
  function pickText(id, paths, fallback, used, maxLen) {
    const M = window.Y && window.Y.materials;
    const base = poolText(id, paths, maxLen);
    let pool = base;
    if (used && used.length) {
      pool = base.filter(function (t) { return used.indexOf(t) < 0; });
    }
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
    if (base.length) return base[Math.floor(Math.random() * base.length)];
    if (M) return '';
    let fb = fallback || [];
    if (used && used.length) {
      const left = fb.filter(function (t) { return used.indexOf(t) < 0; });
      if (left.length) fb = left;
    }
    return fb[Math.floor(Math.random() * fb.length)] || '';
  }
  /* 聊天字卡：回复预设（reply.*）+ 自行添加的主字卡（import.主字卡） */
  function chatCardPaths() {
    const M = window.Y && window.Y.materials;
    const out = ['import.主字卡'];
    if (M && typeof M.categories === 'function') {
      (M.categories('chat') || []).forEach(function (c) {
        if (c && c.path && out.indexOf(c.path) < 0) out.push(c.path);
      });
    }
    return out;
  }
  /* 发圈 / 截图配文：主字卡（字卡库系统预设聊天主字卡 + 自行添加主字卡）固定作为基底；
     原「发动态」系统预设 + 自行添加卡（截图配文另含「动态 · 截图配文」）按概率与主字卡合用，
     最多两张卡拼在一条里（两张都用上时会合起来）；聊天字卡概率再补一张主字卡。 */
  function pickCombinedText(id, c, used, opt) {
    const momentPct = Math.max(0, Math.min(100, Number(opt.momentPct) || 0));
    const chatPct = Math.max(0, Math.min(100, Number(opt.chatPct) || 0));
    const momentPaths = opt.withCaption ? MOMENT_PATHS.concat(SHOT_CAPTION_PATHS) : MOMENT_PATHS;
    const momentFallback = opt.withCaption ? FALLBACK_POSTS.concat(SHOT_CAPTIONS) : FALLBACK_POSTS;
    const momentT = function (u) { return pickText(id, momentPaths, momentFallback, u); };
    const chatT = function (u) { return pickText(id, chatCardPaths(), null, u); };
    const parts = [];
    const base = chatT(used);
    if (base) parts.push(base);
    if (parts.length < 2 && chance(momentPct)) {
      const t = momentT((used || []).concat(parts));
      if (t && parts.indexOf(t) < 0) parts.push(t);
    }
    if (parts.length < 2 && chance(chatPct)) {
      const t = chatT((used || []).concat(parts));
      if (t && parts.indexOf(t) < 0) parts.push(t);
    }
    if (!parts.length) {
      const t = momentT(used);
      if (t) parts.push(t);
    }
    return parts.join(' ');
  }
  function pickPostText(id, c, used) {
    return pickCombinedText(id, c, used, {
      momentPct: c.postMomentCardProb,
      chatPct: c.postChatCardProb
    });
  }
  function pickShotCaption(id, c, used) {
    return pickCombinedText(id, c, used, {
      momentPct: c.shotMomentCardProb,
      chatPct: c.shotChatCardProb,
      withCaption: true
    });
  }
  /* vchat 联系人状态：像朋友圈一样从字卡库取内容（顶部栏 · 聊天状态 / 心情，以及短句主字卡 / 动态卡） */
  const STATUS_FALLBACK = [
    { text: '美滋滋', emoji: '😊', statusId: 'happy' },
    { text: '摸鱼', emoji: '🐟', statusId: 'slack' },
    { text: '搬砖', emoji: '💼', statusId: 'work' },
    { text: '喝咖啡', emoji: '☕', statusId: 'coffee' },
    { text: '听歌', emoji: '🎧', statusId: 'music' },
    { text: '想睡', emoji: '😴', statusId: 'sleep' },
    { text: '发呆', emoji: '🫧', statusId: 'daze' },
    { text: '等天晴', emoji: '☀️', statusId: 'sunny' },
    { text: '在路上', emoji: '🚶', statusId: 'trip' },
    { text: '有点想你', emoji: '💭', statusId: 'happy' }
  ];
  function pickWeightedStatus(list) {
    const pool = (list || []).filter(function (x) { return x && x.text && Number(x.weight == null ? 1 : x.weight) > 0; });
    if (!pool.length) return null;
    const total = pool.reduce(function (n, x) { return n + Number(x.weight == null ? 1 : x.weight); }, 0);
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= Number(pool[i].weight == null ? 1 : pool[i].weight);
      if (r < 0) return pool[i];
    }
    return pool[pool.length - 1];
  }
  function pickVchatStatus(id, used) {
    const M = window.Y && window.Y.materials;
    const VS = window.Y && window.Y.vchatStatus;
    const usedSet = {};
    (used || []).forEach(function (t) { const s = String(t || '').replace(/\s+/g, ' ').trim(); if (s) usedSet[s] = 1; });
    const pools = [];
    /* 微信状态：从 vchat「设个状态」里的预设随机抽（真实配对好的图标 + 名称） */
    if (VS && typeof VS.list === 'function') {
      const presets = [];
      try {
        VS.list().forEach(function (it) {
          if (!it || !it.label) return;
          presets.push({ text: it.label, emoji: '', statusId: it.id, weight: 1 });
        });
      } catch (e) {}
      if (presets.length) pools.push({ share: 65, list: presets });
    }
    /* 像发布朋友圈一样从字卡库取文案（聊天字卡 / 动态字卡），命中预设名称时按名称配图标 */
    if (M && typeof M.pool === 'function') {
      const shorts = [];
      const seen = {};
      poolText(id, chatCardPaths().concat(MOMENT_PATHS), 20).forEach(function (t) {
        const s = String(t || '').replace(/\s+/g, ' ').trim();
        if (!s || s.length > 20 || seen[s]) return;
        seen[s] = 1;
        const def = VS && typeof VS.find === 'function' ? VS.find('', s) : null;
        shorts.push({
          text: s, emoji: '',
          statusId: def ? def.id : '',
          weight: 1
        });
      });
      if (shorts.length) pools.push({ share: 35, list: shorts });
    }
    if (!pools.length) {
      return pickWeightedStatus(STATUS_FALLBACK.map(function (x) {
        return { text: x.text, emoji: x.emoji, statusId: x.statusId, weight: 1 };
      }));
    }
    const totalShare = pools.reduce(function (n, p) { return n + p.share; }, 0);
    let r = Math.random() * totalShare;
    let chosen = pools[0];
    for (let i = 0; i < pools.length; i++) {
      r -= pools[i].share;
      if (r < 0) { chosen = pools[i]; break; }
    }
    let list = chosen.list.filter(function (x) { return !usedSet[x.text]; });
    if (!list.length) list = chosen.list;
    return pickWeightedStatus(list) || pickWeightedStatus(pools[0].list);
  }
  function recentVchatStatusTexts(cid, n) {
    const doc = rawDoc(VCHAT_KEY);
    const who = String(cid || '');
    const list = doc && Array.isArray(doc.statusLog)
      ? doc.statusLog.filter(function (x) { return x && String(x.cid || '') === who; })
      : [];
    return list.slice(-(n || 12)).map(function (x) { return String(x.text || ''); });
  }
  function vchatStatusCountToday(cid, today) {
    const doc = rawDoc(VCHAT_KEY);
    const who = String(cid || '');
    if (!doc || !Array.isArray(doc.statusLog)) return 0;
    return doc.statusLog.filter(function (x) {
      return x && String(x.cid || '') === who && dayKey(x.at) === today && !x.test && !/^test/i.test(String(x.id || ''));
    }).length;
  }
  /* 配图从字卡库「聊天 → 表情包 / 图片」里取启用的图片字卡 */
  function imageCardPool(id) {
    const M = window.Y && window.Y.materials;
    if (!M) return [];
    const out = [];
    ['import.表情包', 'import.图片'].forEach(function (path) {
      try {
        (M.pool(id, path) || []).forEach(function (x) {
          const src = x && x.src ? String(x.src) : '';
          if (src && out.indexOf(src) < 0) out.push(src);
        });
      } catch (e) {}
    });
    return out;
  }
  function pickCardPhotos(id, pct, maxCount) {
    if (!chance(Number(pct) || 0)) return [];
    const pool = imageCardPool(id);
    if (!pool.length) return [];
    const cap = Math.max(1, Math.min(pool.length, Math.round(Number(maxCount) || 1), 9));
    const want = 1 + Math.floor(Math.random() * cap);
    const recent = {};
    ((H.S && H.S.moments) || []).slice(0, 20).forEach(function (m) {
      if (!m) return;
      if (m.photo) recent[String(m.photo)] = 1;
      if (Array.isArray(m.photos)) m.photos.forEach(function (s) { recent[String(s)] = 1; });
    });
    (state.pending || []).forEach(function (ev) {
      if (!ev) return;
      if (ev.photo) recent[String(ev.photo)] = 1;
      if (Array.isArray(ev.photos)) ev.photos.forEach(function (s) { recent[String(s)] = 1; });
    });
    const ids = pool.slice();
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = ids[i]; ids[i] = ids[j]; ids[j] = t;
    }
    const fresh = ids.filter(function (s) { return !recent[s]; });
    const rest = ids.filter(function (s) { return recent[s]; });
    return fresh.concat(rest).slice(0, Math.min(want, pool.length));
  }
  let emptyWarn = { at: 0, kind: '' };
  function remindEmptyCards(kind) {
    const now = Date.now();
    if (emptyWarn.kind === kind && now - emptyWarn.at < 5 * 60000) return;
    emptyWarn = { at: now, kind: kind };
    const msg = kind === 'shot'
      ? 'TA 的截图动态发不出来：发动态字卡、聊天字卡和截图配文都被关闭了。请到「字卡库」添加字卡，或检查字卡开关 / 启用状态。'
      : 'TA 发不出动态：发动态字卡和聊天字卡都被关闭了。请到「字卡库」添加字卡，或检查字卡开关 / 启用状态。';
    let shown = false;
    try {
      const sys = window.Y && window.Y.system;
      if (sys && typeof sys.notify === 'function') {
        let bannerOn = true, notifyOn = true, perm = false;
        try {
          const st = typeof sys.settings === 'function' ? sys.settings() : null;
          if (st && st.notify) {
            bannerOn = st.notify.banner !== false;
            notifyOn = st.notify.on !== false;
          }
        } catch (e) {}
        try { perm = typeof Notification !== 'undefined' && Notification.permission === 'granted'; } catch (e) {}
        shown = !!sys.notify('social', '动态提醒', msg, {
          action: function () { try { if (typeof H.openApp === 'function') H.openApp('cards'); } catch (e) {} },
          route: 'cards'
        });
        if (shown) {
          if (document.hidden) { if (!(notifyOn && perm)) shown = false; }
          else if (!bannerOn) shown = false;
        }
      }
    } catch (e) {}
    if (!shown) {
      try { if (typeof H.toast === 'function') H.toast(msg, 4500); } catch (e) {}
    }
  }
  function recentTexts(n) {
    return (H.S.moments || []).slice(-n).map(function (m) { return String(m.text || ''); });
  }

  /* ---------------- 我发动态后：点赞 / 评论 ----------------
     每位联系人各读各的动态设置、各自排期；互不共用冷却或概率。 */
  function onMyPostFor(post, p) {
    if (!p || !post) return;
    const c = conf(p.id);
    const base = Date.now();
    if (chance(c.likeProbability)) {
      queue({
        kind: 'like', postId: post.id, by: p.name, byId: p.id,
        due: base + rnd(timeMsOf(c, 'likeMinSec', 'likeUnit', 2, 's'), Math.max(timeMsOf(c, 'likeMinSec', 'likeUnit', 2, 's'), timeMsOf(c, 'likeMaxSec', 'likeUnit', 120, 's')))
      });
    }
    if (chance(c.taCommentOnMyPostProbability)) {
      const text = commentText(p.id, c, []);
      if (text) {
        queue({
          kind: 'comment', postId: post.id, by: p.name, byId: p.id, text: text,
          due: base + rnd(timeMsOf(c, 'commentMinSec', 'commentUnit', 1, 's'), Math.max(timeMsOf(c, 'commentMinSec', 'commentUnit', 1, 's'), timeMsOf(c, 'commentMaxSec', 'commentUnit', 60, 's')))
        });
      }
    }
  }
  function onMyPost(post, cid) {
    if (!post) return;
    const list = cid ? [contact(cid)] : contactListSafe().map(function (x) { return contact(x.id); });
    const seen = {};
    list.forEach(function (p) {
      if (!p || !p.id || seen[p.id]) return;
      seen[p.id] = 1;
      onMyPostFor(post, p);
    });
    save();
    schedule();
  }

  /* ---------------- 我评论/回复后：联系人回我一句 ---------------- */
  function onMyCommentFor(post, cmt, p) {
    if (!p || !post || !cmt) return;
    const c = conf(p.id);
    if (!chance(c.taReplyToMyCommentProbability)) return;
    const text = commentText(p.id, c, recentCommentTexts(post));
    if (!text) return;
    const toText = String(cmt.text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    queue({
      kind: 'comment', postId: post.id, by: p.name, byId: p.id,
      text: text, to: myName(),
      toId: cmt.id || '', toText: toText,
      due: Date.now() + rnd(timeMsOf(c, 'replyMinSec', 'replyUnit', 20, 's'), Math.max(timeMsOf(c, 'replyMinSec', 'replyUnit', 20, 's'), timeMsOf(c, 'replyMaxSec', 'replyUnit', 240, 's')))
    });
  }
  function onMyComment(post, cmt, cid) {
    if (!post || !cmt) return;
    let list;
    if (cid) list = [contact(cid)];
    else if (post.byId) list = [contact(post.byId)];
    else list = contactListSafe().map(function (x) { return contact(x.id); });
    const seen = {};
    list.forEach(function (p) {
      if (!p || !p.id || seen[p.id]) return;
      seen[p.id] = 1;
      onMyCommentFor(post, cmt, p);
    });
    save();
    schedule();
  }

  /* ---------------- TA 截图：聊天 / 短信 / 私信 ----------------
     只截文字消息。聊天页在 iframe 里写 yanio.chat.v1，父页收 storage 事件；
     短信 / 私信共用 S.sms，由发送处直接调用。命中后延迟一小会儿再发到动态。 */
  function isTextish(m) {
    if (!m) return false;
    if (m.kind && m.kind !== 'text' && m.kind !== 'emoji') return false;
    return !!String(m.text || '').trim();
  }
  function shotProb(c, source) {
    if (source === 'sms') return Number(c.shotSmsProb) || 0;
    if (source === 'dm') return Number(c.shotDmProb) || 0;
    if (source === 'vchat') return Number(c.shotVchatChatProb) || 0;
    if (source === 'qchat') return Number(c.shotQchatChatProb) || 0;
    if (source === 'tchat') return Number(c.shotTchatChatProb != null ? c.shotTchatChatProb : c.shotChatProb) || 0;
    if (source === 'music') return Number(c.shotMusicChatProb != null ? c.shotMusicChatProb : c.shotChatProb) || 0;
    return Number(c.shotChatProb) || 0;
  }
  /* 每日截图上限按「截图事件」计一次：同一张截图同时发到动态 / vchat 朋友圈 / qchat 动态
     只算一条，不再按各平台帖子重复累加（旧版会把多平台命中算成多条，上限提前用光）。 */
  function shotCountToday(cid) {
    const who = String(cid || 'ta');
    const byDay = (state.shotEventBy && state.shotEventBy[who]) || null;
    return byDay ? (Number(byDay[dayKey(Date.now())]) || 0) : 0;
  }
  function markShotEvent(cid) {
    const who = String(cid || 'ta');
    const k = dayKey(Date.now());
    if (!state.shotEventBy || typeof state.shotEventBy !== 'object') state.shotEventBy = {};
    const m = (state.shotEventBy[who] && typeof state.shotEventBy[who] === 'object') ? state.shotEventBy[who] : {};
    Object.keys(m).forEach(function (x) { if (x !== k) delete m[x]; });
    m[k] = Math.min(999, (Number(m[k]) || 0) + 1);
    state.shotEventBy[who] = m;
  }

  function buildShots(source, msg, threadMsgs, c, cid) {
    const list = Array.isArray(threadMsgs) && threadMsgs.length ? threadMsgs : [msg];
    /* 只倒着找最近 12 条可用消息：聊天记录很长时别每次截图都把整段历史过一遍 */
    const items = [];
    for (let i = list.length - 1; i >= 0 && items.length < 12; i--) {
      const item = shotItem(list[i], source);
      if (item) items.unshift(item);
    }
    if (!items.length) return [];
    const maxCards = Math.max(1, Math.min(6, Math.round(Number(c && c.shotShotsMax) || 1)));
    const want = 1 + Math.floor(Math.random() * maxCards);
    const count = Math.min(want, items.length);
    const at = Date.now();
    const look = captureLook(source, cid);
    if (count <= 1) {
      const shot = { source: source, msgs: items.slice(-6), at: at, look: look };
      shotHoldMsgs(shot.msgs);
      return [shot];
    }
    const out = [];
    const base = Math.floor(items.length / count);
    const rem = items.length % count;
    let idx = 0;
    for (let i = 0; i < count; i++) {
      const size = base + (i < rem ? 1 : 0);
      const chunk = items.slice(idx, idx + size).slice(0, 6);
      idx += size;
      if (!chunk.length) continue;
      const shot = { source: source, msgs: chunk, at: at };
      if (i === 0) shot.look = look;
      shotHoldMsgs(shot.msgs);
      out.push(shot);
    }
    return out;
  }
  function shotIdent(source, cid) {
    try {
      const ID = window.Y && window.Y.store && window.Y.store.identity;
      if (!ID) return null;
      return ID.get(source === 'sms' ? 'sms' : source === 'dm' ? 'moments' : 'chat', cid || undefined);
    } catch (e) { return null; }
  }
  /* 截图来源的显示 / 身份：vchat 与 qchat 用各自资料 + 通讯录头像 */
  function capturePlatformLook(source, cid, base) {
    if (source === 'vchat') {
      let doc = null;
      try { doc = JSON.parse(localStorage.getItem(VCHAT_KEY) || 'null'); } catch (e) { doc = null; }
      const prof = (doc && doc.profile) || {};
      let peerAv = '', peerName = '';
      try {
        const C = window.Y && window.Y.contacts;
        if (C && typeof C.avatarSrc === 'function') peerAv = C.avatarSrc(cid) || '';
        if (C && typeof C.name === 'function') peerName = C.name(cid, 'chat') || C.name(cid) || '';
      } catch (e) {}
      return {
        meName: String(prof.name || base.meName || '我').slice(0, 16),
        peerName: String(peerName || base.peerName || '联系人').slice(0, 16),
        peerAvatar: peerAv ? (snapShotRef(peerAv) || base.peerAvatar || '') : (base.peerAvatar || '')
      };
    }
    if (source === 'qchat') {
      let doc = null;
      try { doc = JSON.parse(localStorage.getItem(QCHAT_KEY) || 'null'); } catch (e) { doc = null; }
      const prof = (doc && doc.profile) || {};
      const look = (doc && doc.look) || {};
      const THEME = { blue: '#2b6cf6', mono: '#1f1f1f', brown: '#8a5f3c', sakura: '#e46a96', violet: '#7566e8', teal: '#1e9e93' };
      let accent = String((look.colors && look.colors.accent) || '');
      if (!/^#[0-9a-f]{6}$/i.test(accent)) accent = THEME[look.theme] || '#2b6cf6';
      let bubble = String(look.bubbleColor || '');
      if (!/^#[0-9a-f]{6}$/i.test(bubble)) bubble = accent;
      let peerAv = '', peerName = '';
      try {
        const C = window.Y && window.Y.contacts;
        if (C && typeof C.avatarSrc === 'function') peerAv = C.avatarSrc(cid) || '';
        if (C && typeof C.name === 'function') peerName = C.name(cid, 'chat') || C.name(cid) || '';
      } catch (e) {}
      let meAv = String(prof.avatar || '');
      if (meAv) meAv = snapShotRef(meAv) || meAv;
      return {
        meName: String(prof.nick || base.meName || '我').slice(0, 16),
        peerName: String(peerName || base.peerName || '联系人').slice(0, 16),
        meAvatar: meAv || base.meAvatar || '',
        peerAvatar: peerAv ? (snapShotRef(peerAv) || base.peerAvatar || '') : (base.peerAvatar || ''),
        qchatAccent: bubble,
        qchatPeerAccent: accent
      };
    }
    return null;
  }
  /* 截图快照是否属于这位联系人：新截图带 contactId；旧截图没有 contactId，
     当时按当前主联系人取的，身份字段不可信。 */
  function shotLookOwned(look, cid) {
    if (!look || typeof look !== 'object') return false;
    const lc = look.contactId ? String(look.contactId) : '';
    if (lc) return !cid || lc === String(cid);
    return false;
  }

  /* 截图里的图片引用：消息里可能是 mref / dataURL / 素材画（art）。 */
  function shotImgRaw(raw) {
    let ref = '';
    if (raw && typeof raw === 'object') ref = String(raw.img || raw.src || '').trim();
    else ref = String(raw || '').trim();
    if (!ref && raw && typeof raw === 'object' && raw.art) {
      try {
        const draw = window.Y && window.Y.art && window.Y.art.photo;
        const svg = draw ? draw(raw.art) : '';
        if (svg) ref = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      } catch (e) {}
    }
    return ref;
  }
  /* dataURL 落到媒体库换成 mref，别把整串图写进动态记录；取不到就返回空串。 */
  function shotImgRef(raw) {
    const ref = shotImgRaw(raw);
    if (!ref) return '';
    if (ref.indexOf('data:') === 0) {
      try {
        const M = window.Y && window.Y.store && window.Y.store.media;
        if (M && M.hold) return M.hold(ref, 'shot') || ref;
      } catch (e) {}
    }
    return ref;
  }
  /* 只有真正被选进截图的几条才把 dataURL 存进媒体库，避免扫历史时把旧图全写一遍 */
  function shotHoldMsgs(msgs) {
    if (!Array.isArray(msgs)) return;
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i];
      if (m && m.img && String(m.img).indexOf('data:') === 0) {
        m.img = shotImgRef({ img: m.img }) || m.img;
      }
      if (m && m.quote && m.quote.img && String(m.quote.img).indexOf('data:') === 0) {
        m.quote.img = shotImgRef({ img: m.quote.img }) || m.quote.img;
      }
    }
  }
  /* 截图时把聊天美化一起存一份：壁纸 / 气泡 / 字号 / 字体 / 头像形状，
     以后用户换美化，这张旧截图仍保持当时的样子。 */
  /* 消息里的引用（聊天 / 短信 / 私信共用形状）：保留文本与图片 / 表情包引用，
     截图卡片里才能画出「引用的消息」和引用的雪迹图等图片。 */
  function shotQuoteOf(m) {
    const q = m && m.quote;
    if (!q) return null;
    if (typeof q === 'string') {
      const t = q.trim().slice(0, 200);
      return t ? { from: 'ta', kind: 'text', text: t } : null;
    }
    if (typeof q !== 'object') return null;
    const text = String(q.text || '').trim().slice(0, 200);
    const img = q.img ? shotImgRaw({ img: q.img }) : '';
    if (!text && !img) return null;
    const out = { from: q.from === 'me' ? 'me' : 'ta', kind: img ? 'image' : 'text', text: text };
    if (img) {
      out.img = img;
      if (q.sticker) out.sticker = 1;
    }
    if (q.viaPhone) out.viaPhone = 1;
    if (q.fwdVia) out.fwdVia = String(q.fwdVia).slice(0, 20);
    return out;
  }
  /* 文字里的网址 → 链接卡快照（与聊天 / 短信 / 私信里的链接卡同源） */
  function shotLinkOf(text) {
    try {
      const L = window.Y && window.Y.links;
      if (!L || !L.first || !L.meta) return null;
      const raw = String(text || '');
      const url = L.first(raw);
      if (!url) return null;
      const m = L.meta(url);
      if (!m || !m.url) return null;
      const split = L.split ? L.split(raw) : { rest: raw };
      return {
        url: String(m.url).slice(0, 500),
        site: String(m.site || '').slice(0, 24),
        title: String(m.title || '').slice(0, 60),
        desc: String(m.desc || '').slice(0, 60),
        mark: String(m.mark || '').slice(0, 2),
        tone: String(m.tone || '#9aa0a6').slice(0, 20),
        kind: String(m.kind || '').slice(0, 12),
        only: !String((split && split.rest) || '').trim()
      };
    } catch (e) { return null; }
  }
  function shotItem(m, source) {
    if (!m) return null;
    const from = m.from === 'me' ? 'me' : 'ta';
    const kind = m.kind || 'text';
    const at = Number(m.at) || Date.now();
    const quote = shotQuoteOf(m);
    let out = null;
    if (kind === 'text' || kind === 'emoji') {
      const t = String(m.text || '').trim();
      out = t ? { from: from, kind: 'text', text: t.slice(0, 400), at: at } : null;
      if (out) {
        const link = shotLinkOf(t);
        if (link) out.link = link;
      }
    } else if (kind === 'sticker') {
      const img = shotImgRaw(m);
      out = { from: from, kind: 'sticker', text: String(m.text || '表情').slice(0, 40), at: at };
      if (img) out.img = img;
    } else if (kind === 'voice') {
      out = { from: from, kind: 'voice', dur: Math.max(1, Number(m.dur || (m.voice && m.voice.dur)) || 4), at: at };
    } else if (kind === 'image' || kind === 'pic' || kind === 'gif') {
      const img = shotImgRaw(m);
      /* 聊天里图片表情包也是 kind:'image' + sticker:1，截图里按表情包画，不套图片气泡；
         私信里回话字卡存成 kind:'image' + src（无 img），私信页本来就按表情包显示 */
      const cardSticker = source === 'dm' && from === 'ta' && !m.sticker && !!m.src && !m.img;
      const sticker = !!m.sticker || cardSticker;
      out = { from: from, kind: sticker ? 'sticker' : 'image', at: at };
      if (sticker) out.text = String(m.text || '表情').slice(0, 40);
      if (img) out.img = img;
    } else if (kind === 'card') {
      const c = (m.card && typeof m.card === 'object') ? m.card : {};
      const card = {
        label: String(c.label || '').slice(0, 24),
        no: String(c.no || '').slice(0, 16),
        quote: String(c.quote || m.text || '').slice(0, 300),
        note: String(c.note || '').slice(0, 120),
        foot: String(c.foot || '').slice(0, 40),
        seal: String(c.seal || '').slice(0, 4)
      };
      if (card.quote) {
        out = { from: from, kind: 'card', text: card.quote.slice(0, 120), card: card, at: at };
        if (m.url && /^https?:\/\//i.test(String(m.url))) out.url = String(m.url).slice(0, 500);
      }
    } else if (kind === 'poke') {
      /* 拍一拍：只存原文与念法，渲染时按截图上下的名字现拼（和原生页一致） */
      out = { from: from, kind: 'poke', text: String(m.text || '').slice(0, 160), at: at };
      if (m.pokeFmt) out.pokeFmt = String(m.pokeFmt).slice(0, 12);
      if (m.pokeTpl) out.pokeTpl = String(m.pokeTpl).slice(0, 160);
    } else if (source === 'vchat' && (kind === 'img' || kind === 'packet' || kind === 'transfer' || kind === 'family' || kind === 'gift' || kind === 'file')) {
      if (kind === 'img') {
        const img = shotImgRaw(m);
        out = { from: from, kind: 'image', at: at };
        if (img) out.img = img;
      } else {
        let t = '';
        try {
          const VC = window.VChatCore;
          if (VC && typeof VC.previewOf === 'function') t = VC.previewOf(m);
        } catch (e) {}
        if (!t) {
          if (kind === 'packet') t = '[微信红包] ' + String((m.packet && m.packet.bless) || '');
          else if (kind === 'transfer') t = '[转账] ¥' + (Number(m.transfer && m.transfer.amount) || 0).toFixed(2);
          else if (kind === 'family') t = '[亲属卡]';
          else if (kind === 'gift') t = '[礼物] ' + String((m.gift && m.gift.note) || '');
          else t = '[文件] ' + String((m.file && m.file.name) || '');
        }
        out = { from: from, kind: 'text', text: String(t || '消息').slice(0, 200), at: at };
      }
    } else if (source === 'qchat' && (kind === 'packet' || kind === 'transfer')) {
      let t = '';
      try {
        const QC = window.QChatCore;
        if (QC && typeof QC.previewOf === 'function') t = QC.previewOf(m);
      } catch (e) {}
      if (!t) {
        if (kind === 'packet') t = '[QQ红包] ' + String((m.packet && m.packet.bless) || '');
        else t = '[转账] ¥' + (Number(m.transfer && m.transfer.amount) || 0).toFixed(2);
      }
      out = { from: from, kind: 'text', text: String(t || '消息').slice(0, 200), at: at };
    }
    if (out && quote) out.quote = quote;
    return out;
  }
  function num2(v, def, lo, hi) {
    const n = Number(v);
    if (!isFinite(n)) return def;
    return Math.max(lo, Math.min(hi, Math.round(n)));
  }
  /* 截图那一刻「我」的在线状态 / 心情：梦角手机里点开聊天看到的就是这份 */
  function captureMeLook(cid) {
    try {
      const all = JSON.parse(localStorage.getItem('yanio.status.state.v1') || '{}') || {};
      const SS = window.Y && window.Y.statusState;
      const me = SS ? SS.state(all, cid || SS.activeId(), 'me', false) : (all && all.me && typeof all.me === 'object' ? all.me : {});
      const chat = me.chat && String(me.chat.text || '').trim() ? me.chat : null;
      const mood = me.mood && String(me.mood.text || '').trim() ? me.mood : null;
      return {
        meChatText: chat ? String(chat.text).slice(0, 12) : '在线',
        meChatTone: chat && chat.tone ? String(chat.tone).slice(0, 12) : 'online',
        meMoodEmoji: mood ? Array.from(String(mood.emoji || '')).slice(0, 4).join('') : '',
        meMoodText: mood ? String(mood.text).slice(0, 8) : ''
      };
    } catch (e) {
      return { meChatText: '在线', meChatTone: 'online', meMoodEmoji: '', meMoodText: '' };
    }
  }
  function captureMeHandle() {
    try {
      const ui = JSON.parse(localStorage.getItem('yanio.x.ui.v1') || '{}') || {};
      return String(ui.handle || '').replace(/^@+/, '').trim().slice(0, 24);
    } catch (e) { return ''; }
  }
  /* 夜间模式快照：真实聊天页夜间是深色气泡 / 深色顶栏，截图要跟着当时的状态 */
  function captureNight() {
    try {
      const sys = JSON.parse(localStorage.getItem('yanio.system.v1') || '{}') || {};
      return !!(sys.night && sys.night.on);
    } catch (e) { return false; }
  }
  /* 截图快照里的图片引用统一转成 mref，避免头像 / 壁纸的 dataURL 在动态记录里重复膨胀 */
  function snapShotRef(raw) {
    const s = String(raw || '');
    if (!s) return s;
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      if (M) {
        if (s.indexOf('data:') === 0) return (M.hold ? (M.hold(s, 'shot') || s) : s);
        if (s.indexOf('blob:') === 0) {
          /* 身份库对外给的是 blob: 显示地址，快照里必须换回 mref，别把临时地址写进存储 */
          const back = M.refFromSrc ? M.refFromSrc(s) : '';
          return back || '';
        }
      }
    } catch (e) {}
    return s;
  }
  function captureLook(source, cidArg) {
    const cid = String(cidArg || activeCid());
    /* 每位联系人的聊天外观独立存在 byContact.<cid>：截图按这条动态所属联系人取，
       不能再读顶层（那是默认联系人 ta 的外观）。 */
    let st = {};
    try {
      const all = JSON.parse(localStorage.getItem('yanio.chat.style.v1') || '{}') || {};
      if (cid !== 'ta') {
        const b = all && all.byContact && typeof all.byContact === 'object' ? all.byContact[cid] : null;
        st = (b && typeof b === 'object') ? b : {};
      } else st = all && typeof all === 'object' ? all : {};
    } catch (e) { st = {}; }
    let p = {};
    try {
      const C = window.Y && window.Y.contacts;
      let d = C && typeof C.chatDoc === 'function' ? C.chatDoc(cid) : null;
      if (!d) d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      p = (d && d.profile) || {};
    } catch (e) {}
    const list = Array.isArray(st.bgList) ? st.bgList : [];
    const idx = Number(st.bgIdx);
    let bg = idx >= 0 && idx < list.length ? String(list[idx] || '') : '';
    /* dataURL 壁纸 / 头像进媒体库换 mref；取不到或仍过大就别把记录撑爆 */
    bg = snapShotRef(bg);
    if (bg.length > 260000) bg = '';
    /* 截图里的「我」按来源场景取：聊天 / 短信 / 动态及私信（私信）三套身份各自独立。
       头像与联系人昵称也一起存快照，之后换头像 / 改名不会改掉旧截图。
       必须按这条动态的联系人 cid 取，否则其他联系人的截图会串成当前主联系人。 */
    const v = shotIdent(source, cid) || {};
    const out = Object.assign(captureMeLook(cid), {
      contactId: cid,
      bgRef: bg,
      bgX: num2(st.bgX, 50, 0, 100),
      bgY: num2(st.bgY, 50, 0, 100),
      bgScale: num2(st.bgScale, 100, 100, 300),
      fit: ['cover', 'contain', 'tile', 'stretch'].indexOf(st.fit) >= 0 ? st.fit : 'cover',
      bubbleOn: !!st.bubbleOn,
      inBg: String(st.inBg || 'rgba(255,255,255,.9)'),
      inInk: String(st.inInk || '#26241f'),
      outBg: String(st.outBg || 'rgba(240,236,226,.94)'),
      outInk: String(st.outInk || '#26241f'),
      radius: num2(st.radius, 18, 6, 28),
      fontSize: num2(st.fontSize, 15, 12, 22),
      bubbleAlpha: num2(st.bubbleAlpha, 100, 0, 100),
      bubblePad: num2(st.bubblePad, 18, 8, 26),
      avatarShape: st.avatarShape === 'circle' ? 'circle' : 'rounded',
      fontFamily: String(st.fontFamily || '').slice(0, 60),
      fontFile: String(st.fontFile || ''),
      fontCss: String(st.fontCss || '').slice(0, 4000),
      bubbleCss: String(st.bubbleCss || '').slice(0, 4000),
      meName: v.me || pickMeName(p.me, st.me),
      peerName: String(v.peer || p.name || '联系人').slice(0, 16),
      meAvatar: snapShotRef(v.meAvatarRef || v.meAvatar),
      peerAvatar: snapShotRef(v.peerAvatarRef || v.peerAvatar),
      night: captureNight(),
      meHandle: captureMeHandle()
    });
    const extra = capturePlatformLook(source, cid, out);
    if (extra) Object.assign(out, extra);
    return out;
  }
  /* 我的昵称：聊天档案里可能还留着默认的「用户」，这时用形象页 / 通讯录改过的名字 */
  function pickMeName(a, b) {
    a = String(a || '').trim();
    b = String(b || '').trim();
    const custom = function (v) { return v && v !== '用户' && v !== '我' && v !== '序' && v !== 'yanio'; };
    if (custom(a)) return a.slice(0, 16);
    if (custom(b)) return b.slice(0, 16);
    /* 默认昵称就是「用户」：旧版写死的「序 / 我」不当作名字显示 */
    const def = function (v) { return (v === '我' || v === '序') ? '' : v; };
    return (def(a) || def(b) || '用户').slice(0, 16);
  }

  /* ---------------- 截图存进 TA 手机相册 ----------------
     相册只认图片地址，所以把同一条截图数据画成一张 SVG 存进去；
     存在单独的 yanio.phone.shots.v1.<id>，不改 TA 手机的其它数据。 */
  function xmlEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c];
    });
  }
  /* 截图里的壁纸 / 头像 / 图片可能都在 IndexedDB（mref）：取回 dataURL 后再内嵌进 SVG */
  async function svgRefData(ref) {
    const s = String(ref || '');
    if (!s) return '';
    if (s.indexOf('mref:') !== 0) return s;
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      if (!M) return '';
      const sync = M.raw ? (M.raw(s) || '') : '';
      if (sync && sync.indexOf('data:') === 0) return sync;
      if (M.getRaw) return (await M.getRaw(M.nameFrom ? M.nameFrom(s) : s.slice(5))) || '';
    } catch (e) {}
    return '';
  }
  function svgRoundRectPath(x, y, w, h, tl, tr, br, bl) {
    const r = function (v) { return Math.max(0, Math.round(Number(v) * 100) / 100); };
    x = r(x); y = r(y); w = r(w); h = r(h);
    tl = Math.min(r(tl), w / 2, h / 2); tr = Math.min(r(tr), w / 2, h / 2);
    br = Math.min(r(br), w / 2, h / 2); bl = Math.min(r(bl), w / 2, h / 2);
    return 'M' + (x + tl) + ' ' + y +
      'H' + (x + w - tr) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + tr) +
      'V' + (y + h - br) + 'Q' + (x + w) + ' ' + (y + h) + ' ' + (x + w - br) + ' ' + (y + h) +
      'H' + (x + bl) + 'Q' + x + ' ' + (y + h) + ' ' + x + ' ' + (y + h - bl) +
      'V' + (y + tl) + 'Q' + x + ' ' + y + ' ' + (x + tl) + ' ' + y + 'Z';
  }
  function svgCharW(ch, fs) {
    if (/[\u2e80-\u9fff\uff00-\uffef\u3000-\u303f]/.test(ch)) return fs;
    if (/[A-Za-z0-9]/.test(ch)) return fs * 0.56;
    return fs * 0.5;
  }
  function svgTextW(text, fs) {
    let w = 0;
    for (let i = 0; i < String(text).length; i++) w += svgCharW(String(text)[i], fs);
    return w;
  }
  function svgWrap(text, fs, maxW, maxLines) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    if (!s) return [''];
    const lines = [];
    let line = '', w = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i], cw = svgCharW(ch, fs);
      if (w + cw > maxW && line) {
        const sp = line.lastIndexOf(' ');
        if (sp > 0 && /[A-Za-z0-9]/.test(ch)) {
          lines.push(line.slice(0, sp));
          line = line.slice(sp + 1) + ch;
          w = svgTextW(line, fs);
        } else {
          lines.push(line);
          line = ch;
          w = cw;
        }
      } else {
        line += ch;
        w += cw;
      }
    }
    if (line) lines.push(line);
    const max = Math.max(1, maxLines || 6);
    if (lines.length > max) {
      lines.length = max;
      const last = lines[max - 1] || '';
      lines[max - 1] = last.length > 1 ? last.slice(0, -1) + '…' : last + '…';
    }
    return lines;
  }
  /* 量一下图片原始宽高（SVG 相册截图按原比例画，不再固定 128×92） */
  function svgImgSize(src) {
    return new Promise(function (resolve) {
      const s = String(src || '');
      if (!s) return resolve(null);
      if (/^data:image\/svg/i.test(s)) {
        try {
          const m = s.match(/<svg[^>]*\bwidth=["']?([\d.]+)(?:px)?["']?[^>]*\bheight=["']?([\d.]+)/i);
          if (m && Number(m[1]) > 0 && Number(m[2]) > 0) return resolve({ w: Number(m[1]), h: Number(m[2]) });
        } catch (e) {}
        return resolve(null);
      }
      let done = false;
      const fin = function (v) { if (done) return; done = true; resolve(v); };
      try {
        const img = new Image();
        const timer = setTimeout(function () { fin(null); }, 1200);
        img.onload = function () { clearTimeout(timer); fin({ w: img.naturalWidth || 0, h: img.naturalHeight || 0 }); };
        img.onerror = function () { clearTimeout(timer); fin(null); };
        img.src = s;
      } catch (e) { fin(null); }
    });
  }
  function svgFitBox(dim, maxW, maxH, defW, defH) {
    if (!dim || !dim.w || !dim.h) return { w: defW, h: defH };
    let w = dim.w, h = dim.h;
    if (w > maxW || h > maxH) {
      const s = Math.min(maxW / w, maxH / h);
      w *= s; h *= s;
    }
    return { w: Math.max(36, Math.round(w)), h: Math.max(36, Math.round(h)) };
  }
  function svgColor(c, alpha) {
    if (alpha >= .999) return c;
    let r = 255, g = 255, b = 255;
    const m = String(c || '').match(/rgba?\(([^)]+)\)/i);
    if (m) {
      const p = m[1].split(',').map(Number);
      r = p[0] || 0; g = p[1] || 0; b = p[2] || 0;
    } else {
      let h = String(c || '#ffffff').replace('#', '').trim();
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      if (h.length === 4) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      r = parseInt(h.slice(0, 2), 16) || 0;
      g = parseInt(h.slice(2, 4), 16) || 0;
      b = parseInt(h.slice(4, 6), 16) || 0;
    }
    return 'rgba(' + r + ',' + g + ',' + b + ',' + Math.max(0, Math.min(1, alpha)) + ')';
  }
  function svgTime(ts) {
    const d = new Date(Number(ts) || Date.now());
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function svgDay(ts) {
    const d = new Date(Number(ts) || Date.now());
    const n = new Date(), y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
    if (d.toDateString() === n.toDateString()) return '今天';
    if (d.toDateString() === y.toDateString()) return '昨天';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function svgPerson(x, y, size, fill) {
    const s = size / 40;
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')" fill="' + (fill || 'rgba(38,36,31,.42)') + '">' +
      '<circle cx="20" cy="15" r="7.5"/>' +
      '<path d="M7 34c1.2-6.6 6.4-10 13-10s11.8 3.4 13 10z"/></g>';
  }
  /* 状态圆点颜色，和聊天页 st-dot 的色板一致（SVG 里只能写死颜色） */
  function svgToneColor(tone) {
    switch (String(tone || '')) {
      case 'busy': return '#ef8a7f';
      case 'away': return '#e8c766';
      case 'connecting': return '#e8c766';
      case 'later': return '#e8c766';
      case 'dnd': return '#e08f8f';
      case 'rest': return '#cfd6c6';
      case 'invisible': return '#9aa0a1';
      case 'offline': return '#9aa0a1';
      case 'justnow': return '#5fbf6f';
      default: return '#5fbf6f';
    }
  }
  /* ---------------- 截图 SVG（存进 TA 相册的版本） ----------------
     与动态里画的截图卡保持同一套口径：夜间、引用、链接卡 / 字卡 / 拍一拍、
     气泡、美化快照、头像、壁纸位置与图片比例都画进去。 */
  async function buildShotSvg(shot, cidArg) {
    if (!shot || !Array.isArray(shot.msgs) || !shot.msgs.length) return '';
    const look = shot.look && typeof shot.look === 'object' ? shot.look : {};
    const src = shotSrcOf(shot.source);
    const isChat = src === 'chat';
    const isVchat = src === 'vchat';
    const isQchat = src === 'qchat';
    const hasAva = isChat || isVchat || isQchat;
    const night = isChat && !!look.night;
    const W = 390, MAX_H = 585, MIN_H = 220;
    const shotCid = String(shot.contactId || look.contactId || cidArg || '');
    const owned = shotLookOwned(look, shotCid);
    const sv = shotIdent(src, shotCid) || {};
    const msgs = shot.msgs.slice(-6);
    const hasLook = function (k) { return Object.prototype.hasOwnProperty.call(look, k); };
    const meRef = (owned && hasLook('meAvatar')) ? String(look.meAvatar || '') : snapShotRef(sv.meAvatarRef || sv.meAvatar || '');
    const peerRef = (owned && hasLook('peerAvatar')) ? String(look.peerAvatar || '') : snapShotRef(sv.peerAvatarRef || sv.peerAvatar || '');
    const fontRef = isChat && look.fontFile ? String(look.fontFile) : '';
    const refs = [];
    if (isChat && look.bgRef) refs.push(String(look.bgRef));
    if (meRef) refs.push(meRef);
    if (peerRef) refs.push(peerRef);
    if (fontRef) refs.push(fontRef);
    msgs.forEach(function (m) {
      if (m && m.img) refs.push(String(m.img));
      if (m && m.quote && m.quote.img) refs.push(String(m.quote.img));
    });
    const dataMap = {};
    const uniq = refs.filter(function (r, i) { return r && refs.indexOf(r) === i; });
    await Promise.all(uniq.map(function (ref) {
      return svgRefData(ref).then(function (data) { if (data) dataMap[ref] = data; });
    }));
    const bg = isChat && look.bgRef ? String(dataMap[String(look.bgRef)] || '') : '';
    const hasBg = bg.indexOf('data:') === 0;
    const meAvaRaw = meRef ? String(dataMap[meRef] || '') : '';
    const peerAvaRaw = peerRef ? String(dataMap[peerRef] || '') : '';
    const meAva = /^data:image\//i.test(meAvaRaw) ? meAvaRaw : '';
    const peerAva = /^data:image\//i.test(peerAvaRaw) ? peerAvaRaw : '';
    const fontRaw = fontRef ? String(dataMap[fontRef] || '') : '';
    const fontData = fontRaw.indexOf('data:') === 0 && fontRaw.length <= 6000000 ? fontRaw : '';
    /* 消息里的图片按原始比例排版 */
    const imgRefs = [];
    msgs.forEach(function (m) {
      if (m && m.img) imgRefs.push(String(m.img));
      if (m && m.quote && m.quote.img) imgRefs.push(String(m.quote.img));
    });
    const imgSrcs = imgRefs.map(function (r) { return String(dataMap[r] || ''); })
      .filter(function (s, i, a) { return s && a.indexOf(s) === i; });
    const dims = {};
    await Promise.all(imgSrcs.map(function (s) {
      return svgImgSize(s).then(function (d) { if (d) dims[s] = d; });
    }));
    const alpha = Math.max(0, Math.min(100, Number(look.bubbleAlpha) || 100)) / 100;
    const fs = isChat ? Math.max(12, Math.min(15, Number(look.fontSize) || 15)) : 14;
    const padX = isChat ? Math.max(9, Math.min(16, Math.round((Number(look.bubblePad) || 18) * 0.72))) : 14;
    const padY = isChat ? Math.max(7, Math.min(12, Math.round(padX * 0.7))) : 9;
    const lineH = Math.round(fs * 1.45);
    const maxTextW = isChat ? 250 : 292;
    const metaH = 15, gap = isChat ? 12 : 8, ava = 28;
    const contentTop = src === 'chat' ? 96 : src === 'sms' ? 98 : (isVchat || isQchat) ? 94 : 82;
    const name = String((owned && look.meName) || (sv && sv.me) || look.meName || myName(shotCid) || '用户');
    const peerName = String((owned && look.peerName) || (sv && sv.peer) || look.peerName || '联系人');
    const handle = String(look.meHandle || '').trim();
    const chatFont = isChat ? (fontData ? 'YanioShotFont' : String(look.fontFamily || '').replace(/["<>\\]/g, '').slice(0, 60)) : '';
    const sansAttr = xmlEsc(chatFont ? chatFont + ',sans-serif' : 'sans-serif');
    const serifAttr = xmlEsc(chatFont ? chatFont + ',serif' : 'Songti SC,SimSun,serif');
    const round = look.avatarShape === 'circle';
    const avatarR = round ? ava / 2 : 9;
    const qfs = Math.max(9, fs - 3);
    const qlineH = Math.round(qfs * 1.45);
    const topText = night ? '#ece9e1' : '#26241f';
    const topDim = night ? 'rgba(236,233,225,.56)' : 'rgba(38,36,31,.56)';
    const personFill = night ? 'rgba(236,233,225,.45)' : 'rgba(38,36,31,.42)';
    const avaFill = night ? 'rgba(58,60,70,.92)' : 'rgba(255,255,255,.9)';
    const avaStroke = night ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.95)';
    const metaFill = isChat ? (night ? 'rgba(236,233,225,.56)' : 'rgba(60,56,50,.56)') : 'rgba(60,60,67,.6)';

    function makeQuote(m) {
      const q = m && m.quote;
      if (!q || typeof q !== 'object' || !(q.text || q.img)) return null;
      const qWho = q.from === 'me' ? name : peerName;
      let qVia = '';
      if (q.viaPhone || q.fwdVia) {
        const real = q.viaPhone ? qWho : (q.fwdVia === 'contact' ? peerName : name);
        qVia = '由 ' + real + ' 发送';
      }
      const qSrc = q.img ? String(dataMap[String(q.img)] || '') : '';
      const qSticker = !!q.sticker;
      const qBox = qSrc ? svgFitBox(dims[qSrc], qSticker ? 46 : 68, qSticker ? 46 : 52, qSticker ? 46 : 66, qSticker ? 46 : 50) : { w: 0, h: 0 };
      const maxInner = Math.max(80, maxTextW - padX * 2 - 16);
      const qLines = q.text ? svgWrap(String(q.text).slice(0, 200), qfs, maxInner, 4) : [];
      let lineW = 0;
      qLines.forEach(function (l) { lineW = Math.max(lineW, svgTextW(l, qfs)); });
      const headW = svgTextW(qWho, qfs + 0.5) + (qVia ? svgTextW(' ' + qVia, qfs - 1) : 0);
      const w = Math.min(maxTextW - padX * 2, Math.ceil(Math.max(lineW, headW, qBox.w)) + 16);
      const headH = Math.round(qfs * 1.35);
      const h = 12 + headH + (qSrc ? qBox.h + (qLines.length ? 3 : 0) : 0) + qLines.length * qlineH;
      return { who: qWho, via: qVia, img: qSrc, imgW: qBox.w, imgH: qBox.h, lines: qLines, w: w, h: h };
    }

    function svgPokeLine(m) {
      const R = window.Y && window.Y.reply;
      if (R && R.pokeSay) {
        try { return R.pokeSay(m.from, m.text || '', { me: name, peer: peerName }, m.pokeFmt || 'std', m.pokeTpl || ''); } catch (e) {}
      }
      const a = String(m.text || '').trim();
      if (!a) return m.from === 'me' ? (name + ' 拍了拍 ' + peerName) : (peerName + ' 拍了拍 ' + name);
      if (m.pokeFmt === 'raw') return a;
      return (m.from === 'me' ? name : peerName) + ' ' + a.replace(/^我/, '');
    }

    function makeLink(l) {
      if (!l || !l.url) return null;
      const lw = Math.min(maxTextW, isChat ? 236 : 260);
      const title = String(l.title || l.site || l.url);
      const tLines = svgWrap(title, 12, lw - 16 - 48, 2);
      const desc = String(l.desc || '');
      const site = String(l.site || '');
      const h = 8 + tLines.length * 15 + (desc ? 14 : 0) + 13 + 8;
      return { url: String(l.url), title: title, tLines: tLines, desc: desc, site: site,
        mark: String(l.mark || '?'), tone: String(l.tone || '#9aa0a6'), only: !!l.only, w: lw, h: h };
    }

    function makeCard(c) {
      const quote = String((c && c.quote) || '').trim();
      const lines = svgWrap(quote, fs, maxTextW - padX * 2, 6);
      let tw = 0;
      lines.forEach(function (l) { tw = Math.max(tw, svgTextW(l, fs)); });
      const note = String((c && c.note) || '').trim();
      const nLines = note ? svgWrap(note, 9, maxTextW - padX * 2, 2) : [];
      const label = String((c && c.label) || '随机字卡 · 抽取').slice(0, 24) || '随机字卡 · 抽取';
      const no = String((c && c.no) || '').slice(0, 16);
      const foot = String((c && c.foot) || '').slice(0, 40);
      const headW = svgTextW(label, 9) + (no ? svgTextW(no, 9) + 10 : 0);
      const w = Math.min(maxTextW, Math.max(150, Math.ceil(Math.max(tw, headW, svgTextW(foot, 9))) + padX * 2 + 8));
      const h = padY * 2 + 13 + 3 + lines.length * lineH + (nLines.length ? 3 + nLines.length * 13 : 0) + 15;
      return { lines: lines, nLines: nLines, label: label, no: no, foot: foot,
        seal: String((c && c.seal) || '言').slice(0, 4), w: w, h: h };
    }

    const rows = msgs.map(function (m) {
      const mine = m && m.from === 'me';
      const kind = m && ['sticker', 'voice', 'image', 'card', 'poke'].indexOf(m.kind) >= 0 ? m.kind : 'text';
      const at = Number(m && m.at) || Number(shot.at) || Date.now();
      const quote = makeQuote(m);
      const qH = quote ? quote.h + 4 : 0;
      if (kind === 'poke') {
        const plines = svgWrap(svgPokeLine(m), 11, 320, 3);
        let pw = 0;
        plines.forEach(function (l) { pw = Math.max(pw, svgTextW(l, 11)); });
        return { mine: false, kind: 'poke', lines: plines, w: Math.max(80, Math.min(340, Math.ceil(pw) + 22)),
          h: plines.length * 16 + 12, fs: 11, at: at, noMeta: true };
      }
      if (kind === 'card') {
        const cardInfo = makeCard(m.card || { quote: m.text || '' });
        return { mine: mine, kind: 'card', cardInfo: cardInfo, quote: quote, w: cardInfo.w, h: cardInfo.h, fs: fs, at: at };
      }
      if (kind === 'sticker') {
        const t = String(m.text || '表情');
        const img = m && m.img ? String(dataMap[String(m.img)] || '') : '';
        const box = img ? svgFitBox(dims[img], 130, 130, 82, 82)
          : { w: Math.max(40, svgTextW(t, 26) + 4), h: 34 };
        return { mine: mine, kind: 'sticker', img: img, lines: [t], quote: quote,
          bubbleW: box.w, bubbleH: box.h, w: Math.min(maxTextW, Math.max(box.w, quote ? quote.w : 0)),
          h: qH + box.h, fs: 26, at: at };
      }
      if (kind === 'voice') {
        const t = '▶ 0:' + String(Math.max(1, Number(m.dur) || 4)).padStart(2, '0');
        return { mine: mine, kind: 'voice', lines: [t], quote: quote, bubbleW: 92, bubbleH: 36,
          w: Math.min(maxTextW, Math.max(92, quote ? quote.w : 0)), h: qH + 36, fs: 12, at: at };
      }
      if (kind === 'image') {
        const img = m && m.img ? String(dataMap[String(m.img)] || '') : '';
        const box = img ? svgFitBox(dims[img], 175, 190, 128, 92) : { w: 128, h: 92 };
        return { mine: mine, kind: 'image', img: img, lines: ['图片'], quote: quote,
          bubbleW: box.w + 6, bubbleH: box.h + 6,
          w: Math.min(maxTextW, Math.max(box.w + 6, quote ? quote.w : 0)), h: qH + box.h + 6, fs: 11, at: at };
      }
      const link = makeLink(m && m.link);
      const hideBubble = !!(link && link.only && !quote);
      const lines = hideBubble ? [] : svgWrap((m && m.text) || '', fs, maxTextW - padX * 2, 8);
      let tw = 0;
      lines.forEach(function (l) { tw = Math.max(tw, svgTextW(l, fs)); });
      let bw = lines.length ? Math.min(maxTextW, Math.ceil(tw) + padX * 2) : 0;
      if (quote && bw) bw = Math.min(maxTextW, Math.max(bw, quote.w + padX * 2));
      let bh = lines.length ? lines.length * lineH + padY * 2 + (quote ? quote.h + 3 : 0) : 0;
      let w = bw, h = bh;
      if (link) {
        w = Math.max(bw, link.w);
        h = bw ? bh + 6 + link.h : link.h;
      }
      return { mine: mine, kind: 'text', lines: lines, quote: quote, link: link,
        showBubble: !!bw, bubbleW: bw, bubbleH: bh, w: w, h: h, fs: fs, at: at };
    });

    const avail = MAX_H - contentTop - 24;
    let total = 0;
    const keep = [];
    for (let i = rows.length - 1; i >= 0; i--) {
      const add = rows[i].h + (rows[i].noMeta ? 0 : metaH) + (keep.length ? gap : 0);
      if (keep.length && total + add > avail) break;
      total += add;
      keep.unshift(rows[i]);
    }
    const H = Math.max(MIN_H, Math.min(MAX_H, contentTop + total + 24));
    const list = keep;
    let qClipSeq = 0;
    let linkClipSeq = 0;

    let out = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
    out += '<defs><linearGradient id="paper" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f0f0f0"/><stop offset="1" stop-color="#eaeaea"/></linearGradient>' +
      '<linearGradient id="paperN" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#101216"/><stop offset=".58" stop-color="#0b0d10"/><stop offset="1" stop-color="#060709"/></linearGradient>' +
      '<clipPath id="shotBgClip"><rect x="0" y="0" width="' + W + '" height="' + H + '"/></clipPath>' +
      '<clipPath id="avaClip"><rect x="0" y="0" width="' + ava + '" height="' + ava + '" rx="' + avatarR + '"/></clipPath>' +
      '<clipPath id="avaClipDm"><circle cx="16" cy="16" r="16"/></clipPath>';
    if (fontData) {
      out += '<style>@font-face{font-family:"YanioShotFont";src:url("' + String(fontData).replace(/"/g, '%22') +
        '");font-display:swap;}</style>';
    }
    out += '</defs>';

    /* 背景：按截图的 fit / bgX / bgY / bgScale 位置绘制 */
    if (hasBg) {
      const fit = ['cover', 'contain', 'tile', 'stretch'].indexOf(look.fit) >= 0 ? look.fit : 'cover';
      const bx = Math.max(0, Math.min(100, Number(look.bgX) || 50));
      const by = Math.max(0, Math.min(100, Number(look.bgY) || 50));
      const sc = Math.max(100, Math.min(300, Number(look.bgScale) || 100)) / 100;
      const alignX = bx <= 33 ? 'Min' : bx >= 67 ? 'Max' : 'Mid';
      const alignY = by <= 33 ? 'Min' : by >= 67 ? 'Max' : 'Mid';
      const par = fit === 'stretch' ? 'none'
        : fit === 'contain' ? ('x' + alignX + 'Y' + alignY + ' meet')
        : ('x' + alignX + 'Y' + alignY + ' slice');
      if (fit === 'tile') {
        out += '<defs><pattern id="shotBgPat" patternUnits="userSpaceOnUse" width="' + W + '" height="' + H + '">' +
          '<image href="' + xmlEsc(bg) + '" x="0" y="0" width="' + W + '" height="' + H + '" preserveAspectRatio="xMidYMid slice"/></pattern></defs>' +
          '<rect width="' + W + '" height="' + H + '" fill="url(#shotBgPat)"/>';
      } else {
        const s = (fit === 'contain' || fit === 'stretch') ? 1 : sc;
        const tx = -(s - 1) * W * (bx / 100);
        const ty = -(s - 1) * H * (by / 100);
        out += '<g clip-path="url(#shotBgClip)"' +
          (s !== 1 ? ' transform="translate(' + tx.toFixed(2) + ' ' + ty.toFixed(2) + ') scale(' + s + ')"' : '') + '>' +
          '<image href="' + xmlEsc(bg) + '" x="0" y="0" width="' + W + '" height="' + H + '" preserveAspectRatio="' + par + '"/></g>';
      }
      if (night) out += '<rect width="' + W + '" height="' + H + '" fill="rgba(0,0,0,.48)"/>';
    } else {
      out += night
        ? '<rect width="' + W + '" height="' + H + '" fill="url(#paperN)"/>'
        : '<rect width="' + W + '" height="' + H + '" fill="' + (isChat ? 'url(#paper)' : '#ffffff') + '"/>';
    }

    /* 顶栏：截图里不画返回键 */
    if (!isChat || hasBg) {
      const barH = src === 'sms' ? 52 : 56;
      const barFill = isChat ? (night ? 'rgba(16,17,21,.9)' : 'rgba(246,246,245,.9)')
        : src === 'sms' ? 'rgba(249,249,249,.97)'
        : isVchat ? '#f7f7f7' : isQchat ? '#ffffff' : '#ffffff';
      out += '<rect x="0" y="0" width="' + W + '" height="' + barH + '" fill="' + barFill + '"/>' +
        '<rect x="0" y="' + (barH - 1) + '" width="' + W + '" height="1" fill="' +
        (isChat ? (night ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.06)') : 'rgba(60,60,67,.16)') + '"/>';
    }
    if (src === 'sms') {
      out += '<text x="' + (W / 2) + '" y="33" text-anchor="middle" font-family="-apple-system,SF Pro Text,Helvetica,sans-serif" font-size="15" font-weight="600" fill="#000000">' + xmlEsc(name) + '</text>';
    } else if (isVchat) {
      out += '<text x="' + (W / 2) + '" y="33" text-anchor="middle" font-family="-apple-system,SF Pro Text,Helvetica,sans-serif" font-size="15" font-weight="600" fill="#111111">' + xmlEsc(name) + '</text>';
    } else if (isQchat) {
      out += '<text x="' + (W / 2) + '" y="33" text-anchor="middle" font-family="-apple-system,SF Pro Text,Helvetica,sans-serif" font-size="15" font-weight="600" fill="#1f1f1f">' + xmlEsc(name) + '</text>';
    } else if (src === 'dm') {
      out += '<g transform="translate(16 12)">' +
        '<circle cx="16" cy="16" r="16" fill="rgba(207,217,222,.9)"/>';
      if (meAva) out += '<image href="' + xmlEsc(meAva) + '" x="0" y="0" width="32" height="32" preserveAspectRatio="xMidYMid slice" clip-path="url(#avaClipDm)"/>';
      else out += svgPerson(5, 5, 22);
      out += '</g>';
      out += '<text x="58" y="26" font-family="-apple-system,SF Pro Text,Helvetica,sans-serif" font-size="14" font-weight="700" fill="#0f1419">' + xmlEsc(name) + '</text>';
      out += '<text x="58" y="43" font-family="sans-serif" font-size="11" fill="rgba(83,100,113,.95)">' + xmlEsc('@' + (handle || name)) + '</text>';
    } else {
      const nameW = Math.max(44, svgTextW(name, 15));
      const gx = Math.round((W - (ava + 9 + nameW)) / 2);
      out += '<g transform="translate(' + gx + ' 13)">' +
        '<rect x="0" y="0" width="' + ava + '" height="' + ava + '" rx="' + avatarR + '" fill="' + avaFill + '" stroke="' + avaStroke + '"/>';
      if (meAva) {
        out += '<image href="' + xmlEsc(meAva) + '" x="0" y="0" width="' + ava + '" height="' + ava +
          '" preserveAspectRatio="xMidYMid slice" clip-path="url(#avaClip)"/>';
      } else out += svgPerson(2, 2, ava - 4, personFill);
      out += '</g>';
      out += '<text x="' + (gx + ava + 9) + '" y="28" font-family="' + serifAttr + '" font-size="15" fill="' + topText + '">' + xmlEsc(name) + '</text>';
      const chatText = String(look.meChatText || '在线');
      const moodText = String(look.meMoodText || '');
      out += '<circle cx="' + (gx + ava + 12) + '" cy="40" r="2.5" fill="' + svgToneColor(look.meChatTone) + '"/>';
      out += '<text x="' + (gx + ava + 19) + '" y="43" font-family="' + sansAttr + '" font-size="9" fill="' + topDim + '">' + xmlEsc(chatText) + '</text>';
      if (moodText) {
        const mw = Math.round(svgTextW(chatText, 9)) + 8;
        out += '<text x="' + (gx + ava + 19 + mw) + '" y="43" font-family="' + sansAttr + '" font-size="9" fill="' + topDim + '">' +
          xmlEsc((look.meMoodEmoji || '') + ' ' + moodText) + '</text>';
      }
    }

    /* 日期：聊天 / 短信居中给一个，私信不画 */
    if (src !== 'dm') {
      const dateText = svgDay(shot.at) + ' ' + svgTime(shot.at);
      const dateW = Math.round(svgTextW(dateText, 10)) + 22;
      const dx = Math.round((W - dateW) / 2);
      const light = night ? false : (hasBg || !isChat);
      out += '<rect x="' + dx + '" y="66" width="' + dateW + '" height="21" rx="10.5" fill="' +
        (night ? 'rgba(38,40,48,.7)' : light ? 'rgba(255,255,255,.5)' : 'rgba(36,36,32,.24)') + '" stroke="' +
        (night ? 'rgba(255,255,255,.08)' : light ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.14)') + '"/>';
      out += '<text x="' + (dx + dateW / 2) + '" y="80" text-anchor="middle" font-family="' + sansAttr + '" font-size="10" letter-spacing="1" fill="' +
        (night ? 'rgba(236,233,225,.6)' : light ? 'rgba(38,36,31,.6)' : 'rgba(255,255,255,.72)') + '">' + xmlEsc(dateText) + '</text>';
    }

    function bubbleRadii(kind, mine) {
      if (src === 'sms') return mine ? [18, 18, 18, 5] : [18, 18, 5, 18];
      if (src === 'dm') return [18, 18, 18, 18];
      if (isVchat || isQchat) return mine ? [18, 18, 18, 5] : [18, 18, 5, 18];
      if (look.bubbleOn && kind !== 'image' && kind !== 'sticker') {
        const r = Math.max(8, Math.min(28, Number(look.radius) || 18));
        const tail = Math.min(6, r);
        return mine ? [r, r, r, tail] : [r, r, tail, r];
      }
      return mine ? [4, 18, 18, 18] : [18, 4, 18, 18];
    }
    function drawQuote(q, x, y, w, ink) {
      const qbg = night ? 'rgba(255,255,255,.07)' : isChat ? 'rgba(20,20,18,.06)' : src === 'dm' ? 'rgba(15,20,25,.06)' : 'rgba(60,60,67,.07)';
      const qbd = night ? 'rgba(255,255,255,.2)' : isChat ? 'rgba(20,20,18,.22)' : src === 'dm' ? '#1d9bf0' : 'rgba(60,60,67,.3)';
      const ix = x + 8;
      const headH = Math.round(qfs * 1.35);
      out += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + q.h + '" rx="7" fill="' + qbg + '"/>';
      out += '<rect x="' + x + '" y="' + y + '" width="2" height="' + q.h + '" fill="' + qbd + '"/>';
      const hy = y + 6 + Math.round(qfs * 1.1);
      out += '<text x="' + ix + '" y="' + hy + '" font-family="' + sansAttr + '" font-size="' + (qfs + 0.5) + '" font-weight="600" fill="' + ink + '" fill-opacity=".88">' + xmlEsc(q.who) + '</text>';
      if (q.via) {
        const vx = ix + svgTextW(q.who, qfs + 0.5) + 4;
        out += '<text x="' + vx + '" y="' + hy + '" font-family="' + sansAttr + '" font-size="' + (qfs - 1) + '" fill="' + ink + '" fill-opacity=".62">' + xmlEsc(q.via) + '</text>';
      }
      let cy = y + 6 + headH;
      if (q.img) {
        const cid = 'shotQClip' + (++qClipSeq);
        out += '<defs><clipPath id="' + cid + '"><rect x="' + ix + '" y="' + cy + '" width="' + q.imgW + '" height="' + q.imgH + '" rx="6"/></clipPath></defs>' +
          '<image href="' + xmlEsc(q.img) + '" x="' + ix + '" y="' + cy + '" width="' + q.imgW + '" height="' + q.imgH +
          '" preserveAspectRatio="xMidYMid meet" clip-path="url(#' + cid + ')"/>';
        cy += q.imgH + (q.lines.length ? 3 : 0);
      }
      if (q.lines.length) {
        out += '<text font-family="' + sansAttr + '" font-size="' + qfs + '" fill="' + ink + '" fill-opacity=".82">';
        q.lines.forEach(function (l, i) {
          out += '<tspan x="' + ix + '" y="' + (cy + i * qlineH + Math.round(qfs * 1.05)) + '">' + xmlEsc(l) + '</tspan>';
        });
        out += '</text>';
      }
    }
    function drawLink(l, x, y, w) {
      const cbg = night ? 'rgba(36,38,46,.96)' : (isChat ? 'rgba(255,255,255,.96)' : '#ffffff');
      const cink = night ? '#ece9e1' : (isChat ? '#26241f' : src === 'dm' ? '#0f1419' : '#000000');
      const cdim = night ? 'rgba(236,233,225,.56)' : (isChat ? 'rgba(38,36,31,.55)' : 'rgba(60,60,67,.6)');
      const cbd = night ? 'rgba(255,255,255,.08)' : 'rgba(60,60,67,.14)';
      out += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + l.h + '" rx="12" fill="' + cbg + '" stroke="' + cbd + '" stroke-width="1"/>';
      const ts = 36, tx = x + w - 8 - ts, ty = y + 8;
      out += '<rect x="' + tx + '" y="' + ty + '" width="' + ts + '" height="' + ts + '" rx="8" fill="' + xmlEsc(l.tone) + '"/>' +
        '<text x="' + (tx + ts / 2) + '" y="' + (ty + ts / 2 + 5) + '" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="700" fill="#ffffff">' + xmlEsc(l.mark) + '</text>';
      const ix = x + 10;
      let base = y + 8 + 11;
      out += '<text font-family="' + sansAttr + '" font-size="12" font-weight="600" fill="' + cink + '">';
      l.tLines.forEach(function (t, i) {
        out += '<tspan x="' + ix + '" y="' + (base + i * 15) + '">' + xmlEsc(t) + '</tspan>';
      });
      out += '</text>';
      let after = base + (l.tLines.length - 1) * 15 + 12;
      if (l.desc) {
        out += '<text x="' + ix + '" y="' + after + '" font-family="' + sansAttr + '" font-size="10" fill="' + cdim + '">' + xmlEsc(l.desc) + '</text>';
        after += 14;
      }
      out += '<circle cx="' + (ix + 3) + '" cy="' + (after - 3) + '" r="2.5" fill="' + xmlEsc(l.tone) + '"/>' +
        '<text x="' + (ix + 9) + '" y="' + after + '" font-family="' + sansAttr + '" font-size="9" fill="' + cdim + '">' + xmlEsc(l.site) + '</text>';
    }
    function drawCard(c, x, y, w, h, ink) {
      const cx = x + padX;
      const dim = night ? 'rgba(236,233,225,.55)' : 'rgba(38,36,31,.55)';
      out += '<text x="' + cx + '" y="' + (y + padY + 9) + '" font-family="' + sansAttr + '" font-size="9" fill="' + dim + '">' + xmlEsc(c.label) + '</text>';
      if (c.no) out += '<text x="' + (x + w - padX) + '" y="' + (y + padY + 9) + '" text-anchor="end" font-family="' + sansAttr + '" font-size="9" fill="' + dim + '">' + xmlEsc(c.no) + '</text>';
      let ty = y + padY + 13 + 3 + fs;
      out += '<text font-family="' + sansAttr + '" font-size="' + fs + '" fill="' + ink + '">';
      c.lines.forEach(function (l, i) {
        out += '<tspan x="' + cx + '" y="' + (ty + i * lineH) + '">' + xmlEsc(l) + '</tspan>';
      });
      out += '</text>';
      let ny = y + padY + 13 + 3 + c.lines.length * lineH + 10;
      if (c.nLines.length) {
        out += '<text font-family="' + sansAttr + '" font-size="9" fill="' + dim + '">';
        c.nLines.forEach(function (l, i) {
          out += '<tspan x="' + cx + '" y="' + (ny + i * 13) + '">' + xmlEsc(l) + '</tspan>';
        });
        out += '</text>';
      }
      const fy = y + h - padY - 1;
      out += '<text x="' + cx + '" y="' + fy + '" font-family="' + sansAttr + '" font-size="9" fill="' + dim + '">' + xmlEsc(c.foot) + '</text>';
      out += '<rect x="' + (x + w - padX - 18) + '" y="' + (fy - 12) + '" width="18" height="16" rx="4" fill="none" stroke="' + dim + '" stroke-width="1"/>' +
        '<text x="' + (x + w - padX - 9) + '" y="' + (fy + 0) + '" text-anchor="middle" font-family="' + sansAttr + '" font-size="9" fill="' + dim + '">' + xmlEsc(c.seal) + '</text>';
    }

    let y = Math.max(contentTop, H - 24 - total);
    list.forEach(function (r, ri) {
      if (r.kind === 'poke') {
        const px = Math.round((W - r.w) / 2);
        const fill = night ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.55)';
        const stroke = night ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.7)';
        const ink = night ? 'rgba(236,233,225,.58)' : 'rgba(38,36,31,.6)';
        out += '<rect x="' + px + '" y="' + y + '" width="' + r.w + '" height="' + r.h + '" rx="' + Math.min(14, r.h / 2) + '" fill="' + fill + '" stroke="' + stroke + '"/>';
        out += '<text text-anchor="middle" font-family="' + sansAttr + '" font-size="11" fill="' + ink + '">';
        r.lines.forEach(function (l, i) {
          out += '<tspan x="' + (px + r.w / 2) + '" y="' + (y + 6 + 11 + i * 16) + '">' + xmlEsc(l) + '</tspan>';
        });
        out += '</text>';
        y += r.h + gap;
        return;
      }
      const edge = hasAva ? 48 : 14;
      const bxRow = r.mine ? edge : W - edge - r.w;
      if (hasAva) {
        const ax = r.mine ? 14 : W - 14 - ava;
        const avaImg = r.mine ? meAva : peerAva;
        out += '<g transform="translate(' + ax + ' ' + (y + 2) + ')">' +
          '<rect x="0" y="0" width="' + ava + '" height="' + ava + '" rx="' + avatarR + '" fill="' + avaFill + '" stroke="' + avaStroke + '"/>';
        if (avaImg) {
          out += '<image href="' + xmlEsc(avaImg) + '" x="0" y="0" width="' + ava + '" height="' + ava +
            '" preserveAspectRatio="xMidYMid slice" clip-path="url(#avaClip)"/>';
        } else out += svgPerson(2, 2, ava - 4, personFill);
        out += '</g>';
      }

      let bfill, bink, bstroke;
      if (src === 'sms') {
        bfill = r.mine ? '#e5e5ea' : '#248bf5';
        bink = r.mine ? '#000000' : '#ffffff';
        bstroke = 'none';
      } else if (src === 'dm') {
        bfill = r.mine ? '#eff3f4' : '#1d9bf0';
        bink = r.mine ? '#0f1419' : '#ffffff';
        bstroke = 'none';
      } else if (isVchat) {
        bfill = r.mine ? '#ffffff' : '#95ec69';
        bink = '#111111';
        bstroke = 'rgba(0,0,0,.06)';
      } else if (isQchat) {
        bfill = r.mine ? '#ffffff' : svgColor(look.qchatAccent || '#2b6cf6', 1);
        bink = r.mine ? '#1f1f1f' : '#ffffff';
        bstroke = r.mine ? 'rgba(0,0,0,.06)' : 'none';
      } else if (night) {
        bfill = r.mine ? 'rgba(38,40,48,.96)' : 'rgba(58,61,70,.95)';
        bink = r.mine ? '#ece9e1' : '#f3f0e8';
        bstroke = 'rgba(255,255,255,.06)';
      } else {
        bfill = look.bubbleOn ? svgColor(r.mine ? (look.inBg || 'rgba(255,255,255,.9)') : (look.outBg || 'rgba(240,236,226,.94)'), alpha)
          : (r.mine ? 'rgba(255,255,255,.96)' : 'rgba(255,255,255,.9)');
        bink = look.bubbleOn ? (r.mine ? (look.inInk || '#26241f') : (look.outInk || '#26241f')) : '#1c1b18';
        bstroke = 'rgba(255,255,255,.6)';
      }

      if (r.kind === 'card') {
        const c = r.cardInfo;
        const cbg = night ? 'rgba(46,49,58,.96)' : (isChat ? 'rgba(255,255,255,.94)' : '#ffffff');
        const cink = night ? '#ece9e1' : '#26241f';
        const rad = bubbleRadii('text', r.mine);
        out += '<path d="' + svgRoundRectPath(bxRow, y, r.w, r.h, rad[0], rad[1], rad[2], rad[3]) +
          '" fill="' + cbg + '" stroke="' + (night ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.75)') + '"/>';
        drawCard(c, bxRow, y, r.w, r.h, cink);
      } else {
        let bx = bxRow, by = y, bw = r.showBubble ? r.bubbleW : r.w, bh = r.showBubble ? r.bubbleH : r.h;
        if (r.kind !== 'text') {
          if (r.quote) {
            drawQuote(r.quote, bxRow, y, r.w, bink);
            by = y + r.quote.h + 4;
          }
          bw = r.bubbleW; bh = r.bubbleH;
          bx = r.mine ? bxRow : bxRow + r.w - bw;
        }
        if (r.kind === 'sticker') {
          if (r.img) {
            out += '<image href="' + xmlEsc(r.img) + '" x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh +
              '" preserveAspectRatio="xMidYMid meet"/>';
          } else {
            out += '<text x="' + (r.mine ? bx : bx + bw) + '" y="' + (by + 24) + '" text-anchor="' +
              (r.mine ? 'start' : 'end') + '" font-family="' + sansAttr + '" font-size="26">' + xmlEsc(r.lines[0]) + '</text>';
          }
        } else {
          const rad = bubbleRadii(r.kind, r.mine);
          if (r.kind === 'image') {
            out += '<path d="' + svgRoundRectPath(bx, by, bw, bh, rad[0], rad[1], rad[2], rad[3]) +
              '" fill="' + bfill + '" stroke="' + bstroke + '"/>';
            if (r.img) {
              const ix = bx + 3, iy = by + 3, iw = bw - 6, ih = bh - 6;
              const cid = 'shotImgClip' + ri;
              out += '<defs><clipPath id="' + cid + '"><rect x="' + ix + '" y="' + iy + '" width="' + iw + '" height="' + ih +
                '" rx="12"/></clipPath></defs>' +
                '<image href="' + xmlEsc(r.img) + '" x="' + ix + '" y="' + iy + '" width="' + iw + '" height="' + ih +
                '" preserveAspectRatio="xMidYMid meet" clip-path="url(#' + cid + ')"/>';
            } else {
              out += '<rect x="' + (bx + 6) + '" y="' + (by + 6) + '" width="' + (bw - 12) + '" height="' + (bh - 12) +
                '" rx="12" fill="' + (night ? 'rgba(255,255,255,.08)' : isChat ? 'rgba(210,207,200,.9)' : 'rgba(255,255,255,.35)') + '"/>';
              out += '<text x="' + (bx + bw / 2) + '" y="' + (by + bh / 2 + 4) +
                '" text-anchor="middle" font-family="' + sansAttr + '" font-size="11" letter-spacing="1" fill="' +
                (isChat ? (night ? 'rgba(236,233,225,.45)' : 'rgba(38,36,31,.4)') : bink) + '">图片</text>';
            }
          } else if (r.kind === 'voice') {
            out += '<path d="' + svgRoundRectPath(bx, by, bw, bh, rad[0], rad[1], rad[2], rad[3]) +
              '" fill="' + bfill + '" stroke="' + bstroke + '"/>';
            out += '<text x="' + (bx + 12) + '" y="' + (by + Math.round(bh / 2) + 4) + '" font-family="' + sansAttr +
              '" font-size="12" fill="' + bink + '">' + xmlEsc(r.lines[0]) + '</text>';
          } else {
            if (r.showBubble) {
              out += '<path d="' + svgRoundRectPath(bx, by, bw, bh, rad[0], rad[1], rad[2], rad[3]) +
                '" fill="' + bfill + '" stroke="' + bstroke + '"/>';
              let ty = by + padY + fs;
              if (r.quote) {
                drawQuote(r.quote, bx + padX, by + padY, Math.max(60, bw - padX * 2), bink);
                ty = by + padY + r.quote.h + 3 + fs;
              }
              const tx = bx + padX;
              out += '<text font-family="' + sansAttr + '" font-size="' + r.fs + '" fill="' + bink + '">';
              r.lines.forEach(function (l, i) {
                out += '<tspan x="' + tx + '" y="' + (ty + i * lineH) + '">' + xmlEsc(l) + '</tspan>';
              });
              out += '</text>';
            }
            if (r.link) {
              const ly = y + (r.showBubble ? r.bubbleH + 6 : 0);
              const lx = r.mine ? bxRow : bxRow + r.w - r.link.w;
              drawLink(r.link, lx, ly, r.link.w);
            }
          }
        }
      }
      const meta = (isChat || isVchat || isQchat) ? (svgTime(r.at || shot.at) + ' ' + (r.mine ? '已读' : '已送达')) : svgTime(r.at || shot.at);
      out += '<text x="' + (r.mine ? bxRow + 4 : bxRow + r.w - 4) + '" y="' + (y + r.h + 12) + '" text-anchor="' +
        (r.mine ? 'start' : 'end') + '" font-family="' + sansAttr + '" font-size="9" letter-spacing=".5" fill="' +
        metaFill + '">' + xmlEsc(meta) + '</text>';
      y += r.h + metaH + gap;
    });

    out += '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(out);
  }
  async function saveShotToAlbum(ev) {
    const rawShots = Array.isArray(ev && ev.shots) && ev.shots.length ? ev.shots : (ev && ev.shot ? [ev.shot] : []);
    if (!rawShots.length) return false;
    const p = contact(ev && ev.byId);
    if (!p) return false;
    /* 等媒体库读完再画 SVG：否则 mref 还没进内存，相册截图里的图片会缺 */
    const M = window.Y && window.Y.store && window.Y.store.media;
    if (M && M.ready && typeof M.ready.then === 'function') {
      try { await M.ready; } catch (e) {}
    }
    const key = 'yanio.phone.shots.v1.' + p.id;
    let arr = [];
    try { arr = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { arr = []; }
    if (!Array.isArray(arr)) arr = [];
    const baseAt = Number(ev.due) || Date.now();
    const firstLook = (rawShots[0] && rawShots[0].look && typeof rawShots[0].look === 'object') ? rawShots[0].look : {};
    /* 裁掉的旧截图如果是 mref，顺手把媒体库里对应的 SVG 也删掉，别留孤儿 */
    const dropShotMrefs = function (list) {
      if (!Array.isArray(list) || !list.length || !M || !M.remove) return;
      list.forEach(function (x) {
        const s = x && x.src ? String(x.src) : '';
        if (s.indexOf('mref:') !== 0) return;
        try { M.remove(M.nameFrom ? M.nameFrom(s) : s.slice(5)); } catch (e) {}
      });
    };
    let any = false;
    for (let idx = 0; idx < rawShots.length; idx++) {
      const shot = rawShots[idx];
      const look = (shot.look && typeof shot.look === 'object') ? shot.look : firstLook;
      const sh = (shot.look && typeof shot.look === 'object') ? shot : Object.assign({}, shot, { look: look });
      const src = await buildShotSvg(sh, p.id);
      if (!src) continue;
      const at = baseAt + idx;
      const shotSrc = shotSrcOf(sh.source);
      if (arr.some(function (x) { return x && x.shotAt === at && x.shotSrc === shotSrc; })) continue;
      const who = (shotLookOwned(look, p.id) && look.meName) || myName(p.id);
      const shotSrcName = shotSrc === 'sms' ? '短信截图' : shotSrc === 'dm' ? '私信截图' : shotSrc === 'vchat' ? 'vchat 截图' : shotSrc === 'qchat' ? 'qchat 截图' : '聊天截图';
      const shotSrcNote = shotSrc === 'sms' ? '的短信' : shotSrc === 'dm' ? '的私信' : shotSrc === 'vchat' ? '的 vchat 聊天' : shotSrc === 'qchat' ? '的 qchat 聊天' : '的聊天';
      const write = function (storedSrc) {
        arr.unshift({
          id: H.uid('ps'),
          album: '截图',
          name: shotSrcName,
          note: '和' + who + shotSrcNote,
          at: at,
          src: storedSrc,
          shotAt: at,
          shotSrc: shotSrc
        });
        if (arr.length > 24) {
          dropShotMrefs(arr.slice(24));
          arr = arr.slice(0, 24);
        }
        try {
          localStorage.setItem(key, JSON.stringify(arr));
          any = true;
          return true;
        } catch (e) {
          try {
            if (arr.length > 8) dropShotMrefs(arr.slice(8));
            arr = arr.slice(0, 8);
            localStorage.setItem(key, JSON.stringify(arr));
            any = true;
            return true;
          } catch (e2) { return false; }
        }
      };
      /* 截图 SVG 可能带壁纸，体积很大：超过小图阈值就进 IndexedDB，只把 mref 留在列表里，
         别让截图把 localStorage 顶满，连带设置 / 头像都写不进去 */
      if (M && M.put && M.isRef && src.length > 2000) {
        const name = 'phone-shot-' + (Date.now() + idx).toString(36) + '-' + Math.random().toString(36).slice(2, 6);
        let stored = src;
        try {
          const ref = await M.put(name, src, true);
          stored = M.isRef(ref) ? ref : src;
        } catch (e) { stored = src; }
        any = write(stored) || any;
      } else {
        any = write(src) || any;
      }
    }
    return any;
  }

  function shotTargetsFor(c) {
    const out = {};
    const momentOn = c.shotMomentEnabled !== false;
    const momentPct = c.shotMomentProb == null ? 100 : Number(c.shotMomentProb);
    if (momentOn && chance(momentPct)) out.moment = 1;
    if (c.shotVchatEnabled && chance(Number(c.shotVchatProb))) out.vchat = 1;
    if (c.shotQchatEnabled && chance(Number(c.shotQchatProb))) out.qchat = 1;
    return out;
  }
  function onUserMessage(source, msg, threadMsgs, cid) {
    const p = contact(cid);
    if (!p) return false;
    const c = conf(p.id);
    if (!c.shotEnabled) return false;
    if (!isTextish(msg)) return false;
    if (shotCountToday(p.id) >= (Number(c.shotDailyMax) || 0)) return false;
    const cool = timeMsOf(c, 'shotCooldownMin', 'shotCooldownUnit', 45, 'min', true);
    if (cool && Date.now() - lastShotAtOf(p.id) < cool) return false;
    if (!chance(shotProb(c, source))) return false;
    const targets = shotTargetsFor(c);
    const saveAlbum = !!c.shotAlbumEnabled && chance(Number(c.shotAlbumProb));
    if (!targets.moment && !targets.vchat && !targets.qchat && !saveAlbum) return false;
    const shots = buildShots(source, msg, threadMsgs, c, p.id);
    if (!shots.length) return false;
    const caption = decorate(pickShotCaption(p.id, c, recentTexts(30)), c, false, p.id);
    if (!caption) { remindEmptyCards('shot'); return false; }
    const photos = pickCardPhotos(p.id, c.shotImageProb, c.shotImageMax);
    markShotAt(p.id, Date.now());
    const lo = timeMsOf(c, 'shotMinSec', 'shotUnit', 5, 's');
    const hi = Math.max(lo, timeMsOf(c, 'shotMaxSec', 'shotUnit', 60, 's'));
    const ev = {
      kind: 'shot', by: p.name, byId: p.id,
      text: caption,
      shots: shots,
      targets: targets,
      saveAlbum: saveAlbum,
      createdAt: Date.now(),
      due: Date.now() + rnd(lo, hi)
    };
    if (photos.length) ev.photos = photos;
    queue(ev);
    /* 每日上限按事件计一次：同一次截图发多个平台也只算一条 */
    markShotEvent(p.id);
    save();
    schedule();
    return true;
  }


  /* 聊天页新消息：只在「我」刚发出文字时触发一次。
     示例对话的时间可能比当前时间晚，所以按消息条数判断新消息，不按 at。 */
  /* 每个联系人各自的已读条数：切换联系人后不会把新联系人的旧消息当新消息截图 */
  const chatSeenCounts = {};
  function readChatDoc() {
    try { return JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null'); } catch (e) { return null; }
  }
  function chatCidOf(doc) {
    return (doc && doc.profile && doc.profile.id) ? String(doc.profile.id) : activeCid();
  }
  function markChatSeen(doc) {
    const cid = chatCidOf(doc);
    chatSeenCounts[cid] = doc && Array.isArray(doc.messages) ? doc.messages.length : 0;
  }
  function scanChatDoc(doc) {
    if (!doc || !Array.isArray(doc.messages)) return;
    const cid = chatCidOf(doc);
    const n = doc.messages.length;
    if (chatSeenCounts[cid] == null) { chatSeenCounts[cid] = n; return; }
    const prev = chatSeenCounts[cid];
    if (n < prev) { chatSeenCounts[cid] = n; return; }
    if (n === prev) return;
    const fresh = doc.messages.slice(prev).filter(function (m) {
      return m && m.from === 'me' && isTextish(m);
    });
    chatSeenCounts[cid] = n;
    if (!fresh.length) return;
    const last = fresh[fresh.length - 1];
    const idx = doc.messages.lastIndexOf(last);
    const upto = idx >= 0 ? doc.messages.slice(0, idx + 1) : doc.messages;
    onUserMessage('chat', last, upto, cid);
  }
  try { markChatSeen(readChatDoc()); } catch (e) {}
  /* IndexedDB 兜底里的记录读回后同步已读条数，别把旧消息当新消息触发截图 */
  window.addEventListener('yanio-chat-hydrated', function () {
    try { markChatSeen(readChatDoc()); } catch (e) {}
  });
  window.addEventListener('storage', function (e) {
    if (!e || e.key !== 'yanio.chat.v1') return;
    try { scanChatDoc(JSON.parse(e.newValue || 'null')); } catch (err) {}
  });

  /* ---------------- 联系人主动发动态（言字卡发圈节奏） ---------------- */
  function nextSlot(now, c, posted) {
    const lo = timeMsOf(c, 'minPublishIntervalMin', 'publishUnit', 90, 'min');
    const hi = Math.max(lo, timeMsOf(c, 'maxPublishIntervalMin', 'publishUnit', 480, 'min'));
    let t = now + rnd(lo, hi);
    if (posted) t = Math.max(t, now + timeMsOf(c, 'publishCooldownMin', 'publishCooldownUnit', 60, 'min', true));
    return t;
  }

  /* 免打扰：TA 主动发圈让位（互动后的点赞 / 评论不受影响，那是对你动作的回应） */
  function dndOn() {
    try { return !!(window.Y && window.Y.system && window.Y.system.isDnd && window.Y.system.isDnd()); }
    catch (e) { return false; }
  }

  function platformStateMap(platform) {
    if (platform === 'vchat') {
      if (!state.nextVchat || typeof state.nextVchat !== 'object') state.nextVchat = {};
      return state.nextVchat;
    }
    if (platform === 'qchat') {
      if (!state.nextQchat || typeof state.nextQchat !== 'object') state.nextQchat = {};
      return state.nextQchat;
    }
    if (!state.next || typeof state.next !== 'object') state.next = {};
    return state.next;
  }
  function platformNext(platform, c, posted, now) {
    const F = PLATFORM_FEED[platform];
    const lo = timeMsOf(c, F.min, F.unit, 90, 'min');
    const hi = Math.max(lo, timeMsOf(c, F.max, F.unit, 480, 'min'));
    let t = now + rnd(lo, hi);
    if (posted) {
      const cool = timeMsOf(c, F.cool, F.coolUnit, 60, 'min', true);
      t = Math.max(t, now + cool);
    }
    return t;
  }
  function platformCountToday(platform, cid, today) {
    const who = String(cid || 'ta');
    if (platform === 'vchat') {
      const doc = rawDoc(VCHAT_KEY);
      return doc && Array.isArray(doc.posts) ? doc.posts.filter(function (m) {
        return m && String(m.cid || '') === who && dayKey(m.at) === today && !/^test/i.test(String(m.id || ''));
      }).length : 0;
    }
    if (platform === 'qchat') {
      const doc = rawDoc(QCHAT_KEY);
      return doc && Array.isArray(doc.zoneFeedPosts) ? doc.zoneFeedPosts.filter(function (m) {
        return m && String(m.cid || '') === who && dayKey(m.at) === today && !/^test/i.test(String(m.id || ''));
      }).length : 0;
    }
    return (H.S.moments || []).filter(function (m) {
      return m && m.byId === who && dayKey(m.at) === today && !/^test/i.test(String(m.id || ''));
    }).length;
  }
  function recentTextsFor(platform, cid, n) {
    const who = String(cid || 'ta');
    let list = [];
    if (platform === 'vchat') {
      const doc = rawDoc(VCHAT_KEY);
      list = doc && Array.isArray(doc.posts) ? doc.posts.filter(function (m) { return m && String(m.cid || '') === who && !/^test/i.test(String(m.id || '')); }) : [];
    } else if (platform === 'qchat') {
      const doc = rawDoc(QCHAT_KEY);
      list = doc && Array.isArray(doc.zoneFeedPosts) ? doc.zoneFeedPosts.filter(function (m) { return m && String(m.cid || '') === who && !/^test/i.test(String(m.id || '')); }) : [];
    } else {
      list = (H.S.moments || []).filter(function (m) { return m && String(m.byId || 'ta') === who && !/^test/i.test(String(m.id || '')); });
    }
    return list.slice(-n).map(function (m) { return String(m.text || ''); });
  }
  function pickPlatformPostText(platform, id, c, used) {
    const F = PLATFORM_FEED[platform];
    return pickCombinedText(id, c, used, {
      momentPct: c[F.cardProb],
      chatPct: c[F.chatProb]
    });
  }
  function ensurePlatformFeedFor(platform, p) {
    if (!p) return;
    const F = PLATFORM_FEED[platform];
    const c = conf(p.id);
    const now = Date.now();
    const map = platformStateMap(platform);
    const next = Number(map[p.id]);
    const today = dayKey(now);
    const todayCount = platformCountToday(platform, p.id, today);
    if (!c[F.enabled]) {
      if (!isFinite(next) || next <= now) {
        map[p.id] = platformNext(platform, c, false, now);
        save();
      }
      return;
    }
    /* 言字卡首轮只摊起点、不当场投递：2~10 分钟后开始掷 */
    if (!isFinite(next)) {
      map[p.id] = now + rnd(120, 600) * 1000;
      save();
      return;
    }
    if (now < next) return;
    const stale = now - next > 24 * 3600e3;
    let posted = false;
    if (!stale && !dndOn() && todayCount < Number(c[F.daily] || 0) && chance(c[F.prob])) {
      const text = decorate(pickPlatformPostText(platform, p.id, c, recentTextsFor(platform, p.id, 30)), c, false, p.id);
      if (text) {
        const ev = {
          kind: platform === 'moments' ? 'post' : (platform + '-post'),
          by: p.name, byId: p.id, text: text, due: now
        };
        const photos = pickCardPhotos(p.id, c[F.imgProb], c[F.imgMax]);
        if (photos.length) ev.photos = photos;
        queue(ev);
        flush();
        posted = true;
      } else {
        remindEmptyCards('post');
      }
    }
    const total = todayCount + (posted ? 1 : 0);
    map[p.id] = total >= Number(c[F.daily] || 0) ? tomorrowAt(now) : platformNext(platform, c, posted, now);
    save();
  }
  function ensureFeedFor(p) { ensurePlatformFeedFor('moments', p); }
  function vchatStatusStateMap() {
    if (!state.nextVchatStatus || typeof state.nextVchatStatus !== 'object') state.nextVchatStatus = {};
    return state.nextVchatStatus;
  }
  function vchatStatusNext(c, posted, now) {
    const F = VCHAT_STATUS_FEED;
    const lo = timeMsOf(c, F.min, F.unit, 90, 'min');
    const hi = Math.max(lo, timeMsOf(c, F.max, F.unit, 480, 'min'));
    let t = now + rnd(lo, hi);
    if (posted) {
      const cool = timeMsOf(c, F.cool, F.coolUnit, 60, 'min', true);
      t = Math.max(t, now + cool);
    }
    return t;
  }
  function ensureVchatStatusFor(p) {
    if (!p || !p.id || appOff('vchat')) return;
    const F = VCHAT_STATUS_FEED;
    const c = conf(p.id);
    const now = Date.now();
    const map = vchatStatusStateMap();
    const next = Number(map[p.id]);
    const today = dayKey(now);
    const todayCount = vchatStatusCountToday(p.id, today);
    if (!c[F.enabled]) {
      if (!isFinite(next) || next <= now) {
        map[p.id] = vchatStatusNext(c, false, now);
        save();
      }
      return;
    }
    /* 和发圈一样：首轮先摊 2~10 分钟，之后每到点掷概率 */
    if (!isFinite(next)) {
      map[p.id] = now + rnd(120, 600) * 1000;
      save();
      return;
    }
    if (now < next) return;
    const stale = now - next > 24 * 3600e3;
    let posted = false;
    if (!stale && !dndOn() && todayCount < Number(c[F.daily] || 0) && chance(c[F.prob])) {
      const card = pickVchatStatus(p.id, recentVchatStatusTexts(p.id, 12));
      if (card && card.text) {
        queue({
          kind: 'vchat-status', by: p.name, byId: p.id,
          text: card.text, emoji: card.emoji || '', statusId: card.statusId || '',
          due: now
        });
        flush();
        posted = true;
      }
    }
    const total = todayCount + (posted ? 1 : 0);
    map[p.id] = total >= Number(c[F.daily] || 0) ? tomorrowAt(now) : vchatStatusNext(c, posted, now);
    save();
  }
  function ensureFeed() {
    const list = contactListSafe();
    const seen = {};
    const contacts = [];
    list.forEach(function (x) {
      if (!x || !x.id || seen[x.id]) return;
      seen[x.id] = 1;
      const p = contact(x.id);
      if (p) contacts.push(p);
    });
    if (!contacts.length) {
      const p = contact();
      if (p) contacts.push(p);
    }
    ['moments', 'vchat', 'qchat'].forEach(function (platform) {
      contacts.forEach(function (p) {
        try { ensurePlatformFeedFor(platform, p); } catch (e) {}
      });
    });
    contacts.forEach(function (p) {
      try { ensureVchatStatusFor(p); } catch (e) {}
    });
    schedule();
  }

  /* 试发截图的素材：聊天 / vchat / qchat 里最近有文字消息的会话（与真实触发一样按来源截） */
  function recentShotThread(cid) {
    const id = String(cid || activeCid() || 'ta');
    let best = null;
    function consider(source, msgs) {
      if (!Array.isArray(msgs) || !msgs.length) return;
      for (let i = msgs.length - 1; i >= 0; i--) {
        if (isTextish(msgs[i])) {
          const at = Number(msgs[i].at) || 0;
          if (!best || at > best.at) best = { source: source, msgs: msgs.slice(), last: msgs[i], at: at };
          return;
        }
      }
    }
    try {
      const C = window.Y && window.Y.contacts;
      const cd = C && typeof C.chatDoc === 'function' ? C.chatDoc(id) : null;
      if (cd && Array.isArray(cd.messages)) consider('chat', cd.messages);
    } catch (e) {}
    try {
      const vd = loadVchatDoc();
      const th = vd.chats && vd.chats[id];
      if (Array.isArray(th)) consider('vchat', th);
    } catch (e) {}
    try {
      const qd = rawDoc(QCHAT_KEY);
      const th = qd && qd.threads && qd.threads[id];
      if (th && Array.isArray(th.msgs)) consider('qchat', th.msgs);
    } catch (e) {}
    return best;
  }

  /* 设置里「立刻试发一条」：用当前设置立刻生成一条动态 / 截图动态，不等发圈节奏 */
  function testPost(kind, cid) {
    const p = contact(cid);
    if (!p) return { ok: false, msg: '还没有联系人，先去聊天建立联系人' };
    const c = conf(p.id);
    const now = Date.now();
    if (kind === 'vchat-status') {
      if (appOff('vchat')) return { ok: false, msg: 'vchat 已卸载，先在应用中心重新下载' };
      const card = pickVchatStatus(p.id, recentVchatStatusTexts(p.id, 12));
      if (!card || !card.text) {
        return { ok: false, msg: '没有可用的状态字卡，请到字卡库添加或启用顶部栏字卡' };
      }
      const ev = {
        kind: 'vchat-status', by: p.name, byId: p.id,
        text: card.text, emoji: card.emoji || '', statusId: card.statusId || '',
        due: now, test: 1
      };
      if (!apply(ev)) return { ok: false, msg: '试发失败，请稍后再试' };
      emit();
      return {
        ok: true,
        msg: '已为 ' + p.name + ' 生成一条 vchat 状态「' + card.text + '」，去 vchat 看看'
      };
    }
    if (kind === 'shot' || kind === 'shot-vchat' || kind === 'shot-qchat') {
      const text = decorate(pickShotCaption(p.id, c, []), c, false, p.id);
      if (!text) {
        return { ok: false, msg: '没有可用的截图配文，请到字卡库添加或启用字卡' };
      }
      /* 试发截图必须用真实聊天记录，不能塞示例对话：聊天 / vchat / qchat 哪边最近聊过就用哪边 */
      const th = recentShotThread(p.id);
      if (!th) return { ok: false, msg: '先在聊天 / vchat / qchat 里和 ' + p.name + ' 发几条消息，再试发截图' };
      const shots = buildShots(th.source, th.last, th.msgs, c, p.id);
      if (!shots.length) return { ok: false, msg: '会话里还没有可截图的文字消息' };
      const targets = kind === 'shot-vchat' ? { vchat: 1 } : kind === 'shot-qchat' ? { qchat: 1 } : { moment: 1 };
      const ev = { kind: 'shot', by: p.name, byId: p.id, text: text, shots: shots, targets: targets, due: now, test: 1 };
      const photos = pickCardPhotos(p.id, c.shotImageProb, c.shotImageMax);
      if (photos.length) ev.photos = photos;
      if (!apply(ev)) return { ok: false, msg: '试发失败，请稍后再试' };
      emit();
      const where = kind === 'shot-vchat' ? '去 vchat 朋友圈看看' : kind === 'shot-qchat' ? '去 qchat 动态看看' : '去动态页看看';
      return {
        ok: true,
        msg: '已试发一条截图' + (kind === 'shot-vchat' ? '朋友圈' : kind === 'shot-qchat' ? '说说' : '动态') +
          (shots.length > 1 ? '（' + shots.length + ' 张截图）' : '') +
          (photos.length ? '（带 ' + photos.length + ' 张图）' : '') + '，' + where
      };
    }
    const platform = kind === 'vchat-post' || kind === 'vchat' ? 'vchat' : kind === 'qchat-post' || kind === 'qchat' ? 'qchat' : 'moments';
    const F = PLATFORM_FEED[platform];
    const text = decorate(pickPlatformPostText(platform, p.id, c, []), c, false, p.id);
    if (!text) {
      return { ok: false, msg: '没有可用的发圈文字，请到字卡库添加或启用字卡' };
    }
    const ev = {
      kind: platform === 'moments' ? 'post' : (platform + '-post'),
      by: p.name, byId: p.id, text: text, due: now, test: 1
    };
    const photos = pickCardPhotos(p.id, c[F.imgProb], c[F.imgMax]);
    if (photos.length) ev.photos = photos;
    if (!apply(ev)) return { ok: false, msg: '试发失败，请稍后再试' };
    emit();
    const where = platform === 'vchat' ? 'vchat 朋友圈' : platform === 'qchat' ? 'qchat 动态' : '动态页';
    return {
      ok: true,
      msg: '已试发一条' + (platform === 'moments' ? '动态' : platform === 'vchat' ? '朋友圈动态' : '说说') +
        (photos.length ? '（带 ' + photos.length + ' 张图）' : '') + '，去' + where + '看看'
    };
  }


  /* 设置里刚打开「自己发动态」时，不用等满一轮间隔 */
  function kick(cid) {
    const list = cid ? [contact(cid)] : contactListSafe().map(function (x) { return contact(x.id); });
    list.forEach(function (p) {
      if (!p || !p.id) return;
      const t = Date.now() + rnd(15, 45) * 1000;
      state.next[p.id] = t;
      platformStateMap('vchat')[p.id] = t;
      platformStateMap('qchat')[p.id] = t;
      vchatStatusStateMap()[p.id] = t;
    });
    save();
    ensureFeed();
  }


  /* ---------------- 启动 ---------------- */
  /* 旧的图片字卡如果还是超长 data:image 内嵌图，分批转进 IndexedDB（mref），
     避免之后带图动态把整串 dataURL 再写进动态记录、把 localStorage 顶满 */
  const migratedImageOwners = {};
  const migratingImageOwners = {};
  let imageMigrateRetryAt = 0;
  let imageMigrateRetryDelay = 30000;
  let imageMigrateRetryTimer = 0;
  function scheduleImageMigrateRetry(delay) {
    if (imageMigrateRetryTimer) return;
    imageMigrateRetryTimer = setTimeout(function () {
      imageMigrateRetryTimer = 0;
      try { migrateLargeCardImages(); } catch (e) {}
    }, delay || 30000);
  }
  async function migrateLargeCardImages() {
    const M = window.Y && window.Y.materials;
    const store = window.Y && window.Y.store;
    const media = store && store.media;
    if (!M || !media || !media.put || !media.isRef) return;
    if (Date.now() < imageMigrateRetryAt) return;
    const owners = contactListSafe().map(function (c) { return c && c.id; }).filter(Boolean);
    const cur = activeCid();
    if (cur && owners.indexOf(cur) < 0) owners.push(cur);
    if (!owners.length) owners.push('ta');
    let anyFailed = false;
    for (let oi = 0; oi < owners.length; oi++) {
      const owner = String(owners[oi] || '');
      if (!owner || migratingImageOwners[owner] || migratedImageOwners[owner]) continue;
      migratingImageOwners[owner] = 1;
      let failed = 0;
      try {
        const paths = ['import.表情包', 'import.图片'];
        /* 公用池与当前联系人专属库分开读写：不能把合并后的列表写回单个库，
           否则公用池里的大图字卡会一直写错池子、迁移失败并反复重试。 */
        const scopes = [M.PUBLIC_ID || 'public'];
        if (owner && scopes.indexOf(owner) < 0) scopes.push(owner);
        for (let si = 0; si < scopes.length; si++) {
          const sid = scopes[si];
          for (let pi = 0; pi < paths.length; pi++) {
            const path = paths[pi];
            let list = [];
            try {
              list = (typeof M.importedRaw === 'function' ? M.importedRaw(sid, path) : []) || [];
              list = list.slice();
            } catch (e) { list = []; }
            for (let i = 0; i < list.length; i++) {
              const it = list[i];
              const src = it && it.src ? String(it.src) : '';
              if (!/^data:image\//i.test(src) || src.length <= 2000) continue;
              try {
                const name = 'card-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
                const ref = await media.put(name, src, true);
                if (!ref || !media.isRef(ref)) throw new Error('media put failed');
                const ok = M.updateText(sid, path, it.id || '', (it.text || it.title || it.name || ''), { src: ref });
                if (!ok) {
                  /* 字卡没写回成功：删掉刚建的图，避免留孤儿，下次重试重新生成 */
                  try {
                    if (media.remove) media.remove(media.nameFrom ? media.nameFrom(ref) : String(ref).replace(/^mref:/, ''));
                  } catch (e) {}
                  failed++;
                }
              } catch (e) { failed++; }
            }
          }
        }
      } finally {
        delete migratingImageOwners[owner];
      }
      if (!failed) {
        migratedImageOwners[owner] = 1;
        imageMigrateRetryAt = 0;
        imageMigrateRetryDelay = 30000;
      } else {
        anyFailed = true;
        break;
      }
    }
    if (anyFailed) {
      /* 单次失败不标已迁移：稍后自动重试（30s 起，指数退避最多 5 分钟），不用刷新页面 */
      const wait = imageMigrateRetryDelay;
      imageMigrateRetryAt = Date.now() + wait;
      imageMigrateRetryDelay = Math.min(300000, wait * 2);
      scheduleImageMigrateRetry(wait);
    }
  }
  window.addEventListener('yanio:contacts-changed', function () {
    setTimeout(function () {
      try { ensureFeed(); } catch (e) {}
      try { migrateLargeCardImages(); } catch (e) {}
    }, 120);
  });
  /* 大字卡库从 IndexedDB 读完后再补一次迁移：避免启动 900ms 时还没加载完就被标记已迁移 */
  window.addEventListener('yanio-material-ready', function () {
    Object.keys(migratedImageOwners).forEach(function (k) { delete migratedImageOwners[k]; });
    imageMigrateRetryAt = 0;
    setTimeout(function () { try { migrateLargeCardImages(); } catch (e) {} }, 150);
  });
  /* 字卡库里改了字卡（尤其是把文字字卡全关掉）时立刻检查，别等到下一个发圈排期才提醒 */
  let cardCheckTimer = 0;
  window.addEventListener('yanio-materials-updated', function () {
    if (cardCheckTimer) clearTimeout(cardCheckTimer);
    cardCheckTimer = setTimeout(function () {
      cardCheckTimer = 0;
      try {
        const p = contact();
        if (!p) return;
        const c = conf();
        if (!c.postEnabled) return;
        if (!pickPostText(p.id, c, [])) remindEmptyCards('post');
      } catch (e) {}
    }, 400);
  });

  setTimeout(function () {
    try {
      flush();
      ensureFeed();
    } catch (e) {}
    try { migrateLargeCardImages(); } catch (e) {}
  }, 900);

  /* 页面一直开着也要到点发圈：一分钟一拍 */
  setInterval(function () {
    try {
      flush();
      ensureFeed();
    } catch (e) {}
  }, 60000);

  /* ---------------- 我发 vchat / qchat 动态后：TA 点赞 / 评论 / 回评 ---------------- */
  function likeDue(c, base) {
    const lo = timeMsOf(c, 'likeMinSec', 'likeUnit', 2, 's');
    const hi = Math.max(lo, timeMsOf(c, 'likeMaxSec', 'likeUnit', 120, 's'));
    return base + rnd(lo, hi);
  }
  function commentDue(c, base) {
    const lo = timeMsOf(c, 'commentMinSec', 'commentUnit', 1, 's');
    const hi = Math.max(lo, timeMsOf(c, 'commentMaxSec', 'commentUnit', 60, 's'));
    return base + rnd(lo, hi);
  }
  function replyDue(c, base) {
    const lo = timeMsOf(c, 'replyMinSec', 'replyUnit', 20, 's');
    const hi = Math.max(lo, timeMsOf(c, 'replyMaxSec', 'replyUnit', 240, 's'));
    return base + rnd(lo, hi);
  }
  function onMyPlatformPost(platform, post, cid) {
    if (!post || !post.id) return;
    const list = cid ? [contact(cid)] : contactListSafe().map(function (x) { return contact(x.id); });
    const seen = {};
    const F = PLATFORM_FEED[platform];
    list.forEach(function (p) {
      if (!p || !p.id || seen[p.id]) return;
      seen[p.id] = 1;
      const c = conf(p.id);
      const base = Date.now();
      if (chance(c[F.likeKey])) {
        queue({ kind: F.likeEvt, postId: post.id, by: p.name, byId: p.id, due: likeDue(c, base) });
      }
      if (chance(c[F.commentKey])) {
        const text = commentText(p.id, c, []);
        if (text) {
          queue({ kind: F.commentEvt, postId: post.id, by: p.name, byId: p.id, text: text, due: commentDue(c, base) });
        }
      }
    });
    save();
    schedule();
  }
  function onMyPlatformComment(platform, post, cmt, cid) {
    if (!post || !post.id || !cmt) return;
    const F = PLATFORM_FEED[platform];
    const list = [];
    if (post.cid && post.cid !== 'me') list.push(contact(post.cid));
    else if (cid) list.push(contact(cid));
    else contactListSafe().forEach(function (x) { list.push(contact(x.id)); });
    const seen = {};
    list.forEach(function (p) {
      if (!p || !p.id || seen[p.id]) return;
      seen[p.id] = 1;
      const c = conf(p.id);
      if (!chance(c[F.replyKey])) return;
      const text = commentText(p.id, c, [cmt.text]);
      if (!text) return;
      queue({
        kind: F.commentEvt, postId: post.id, by: p.name, byId: p.id,
        text: text, to: myName(), toText: String(cmt.text || '').slice(0, 40),
        due: replyDue(c, Date.now())
      });
    });
    save();
    schedule();
  }
  function onMyVchatPost(post, cid) { onMyPlatformPost('vchat', post, cid); }
  function onMyVchatComment(post, cmt, cid) { onMyPlatformComment('vchat', post, cmt, cid); }
  function onMyQchatPost(post, cid) { onMyPlatformPost('qchat', post, cid); }
  function onMyQchatComment(post, cmt, cid) { onMyPlatformComment('qchat', post, cmt, cid); }

  H.social = {
    KEY: KEY,
    contact: contact,
    ensureFeed: ensureFeed,
    flush: flush,
    onMyPost: onMyPost,
    onMyComment: onMyComment,
    onMyVchatPost: onMyVchatPost,
    onMyVchatComment: onMyVchatComment,
    onMyQchatPost: onMyQchatPost,
    onMyQchatComment: onMyQchatComment,
    pushExternalPost: pushExternalPost,
    onUserMessage: onUserMessage,
    testPost: testPost,
    kick: kick,
    reset: function () {
      state = { v: 2, pending: [], next: {}, nextVchat: {}, nextQchat: {}, nextVchatStatus: {}, lastShotAt: 0, lastShotAtBy: {} };
      try { localStorage.removeItem(KEY); } catch (e) {}
    },
    pendingCount: function () { return state.pending.length; }
  };
})();
