/* yanio · 动态设置（桌面【设置】↔ 动态页共用）
   口径取自言字卡 v34.2.6 的 defaults.momentsSettings（【朋友圈设置】）：
   TA 发圈节奏、我发动态后的点赞/评论概率与间隔、字卡后带 emoji/颜文字的概率。
   言字卡「来评论」出厂是 0（关闭）；yanio 默认开在 70，让 TA 会回你的动态，可在设置里改回 0。
   只存参数，具体怎么发/怎么等由 src/home/social.js 执行。 */
window.Y = window.Y || {};
(function () {
  "use strict";

  const KEY = 'yanio.x.social.cfg.v1';
  const U = (window.Y && window.Y.util) || {};

  const DEFAULTS = {
    defaultsRev: 2,
    postEnabled: true,
    publishProbability: 35,
    dailyMaxMoments: 2,
    minPublishIntervalMin: 90,
    maxPublishIntervalMin: 480,
    publishUnit: 'min',
    publishCooldownMin: 60,
    publishCooldownUnit: 'min',

    /* 联系人自己发的动态：有概率在过一阵后从「用户这边」隐藏 / 删除；
       联系人手机里仍然看得到（软隐藏，不丢内容） */
    /* 默认不隐藏；想要 TA 动态过一阵从你这边消失，自己去设置里调概率 */
    hideProbability: 0,
    hideAfterMin: 10,
    hideAfterMax: 240,
    hideUnit: 'min',

    useKaomojiProb: 20,
    useEmojiProb: 20,

    /* 联系人正常发圈 / 截图配文的文字来源：
       依次按概率抽「发动态字卡」(moments.*) → 「聊天字卡」(reply.* + import.主字卡)；
       都没命中的部分，正常发圈用动态默认字卡兜底，截图配文用「动态 · 截图配文」
       （系统预设 + 自行添加，见字卡库 → 查手机 → 动态 → 截图配文）兜底。 */
    postMomentCardProb: 30,
    postChatCardProb: 70,
    postImageProb: 35,
    postImageMax: 3,
    shotMomentCardProb: 20,
    shotChatCardProb: 30,
    shotImageProb: 30,
    shotImageMax: 2,
    shotShotsMax: 2,

    likeProbability: 70,
    likeMinSec: 2,
    likeMaxSec: 120,
    likeUnit: 's',

    /* 言字卡出厂 0；这里默认 70＝开箱就有 TA 回你的动态 */
    taCommentOnMyPostProbability: 70,
    commentMinSec: 1,
    commentMaxSec: 60,
    commentUnit: 's',

    /* 我评论 / 回复后，TA 再回我一句（动态评论可来回聊） */
    taReplyToMyCommentProbability: 70,
    replyMinSec: 20,
    replyMaxSec: 240,
    replyUnit: 's',

    /* TA 发完动态后，用自己的账号追加一条评论（不是偷拿手机） */
    selfCommentProbability: 25,
    selfCommentMinSec: 10,
    selfCommentMaxSec: 60,
    selfCommentUnit: 's',

    useKaomojiInComment: 15,
    useEmojiInComment: 15,

    /* 我的账号：私密账号默认只让联系人看；也可单独设默认可见范围 */
    privateAccount: false,
    defaultVisibility: 'all',

    /* TA 截图：你在聊天 / 短信 / 私信里说的话，按概率被 TA 截图发到动态
       默认关闭，打开后才会截；概率、冷却、每日上限照常可调 */
    shotEnabled: false,
    shotChatProb: 10,
    shotSmsProb: 8,
    shotDmProb: 8,
    shotVchatChatProb: 8,
    shotQchatChatProb: 8,
    shotTchatChatProb: 8,
    shotMusicChatProb: 8,
    shotCooldownMin: 45,
    shotCooldownUnit: 'min',
    /* 按截图次数计（同一次截图发多个平台只算一次）；旧口径按帖子数，默认 10 次 */
    shotDailyMax: 10,
    shotMinSec: 5,
    shotMaxSec: 60,
    shotUnit: 's',

    /* 截图除了发动态，还可以再存一份进 TA 手机的「截图」相册 */
    shotAlbumEnabled: true,
    shotAlbumProb: 60,

    /* 截图发到哪些平台：权限开关 + 独立概率（动态默认始终发，保持旧行为；
       vchat 朋友圈 / qchat 动态默认开 25%，老档里存过「关」的升级时迁移打开一次） */
    shotMomentEnabled: true,
    shotMomentProb: 100,
    shotVchatEnabled: true,
    shotVchatProb: 25,
    shotQchatEnabled: true,
    shotQchatProb: 25,

    /* vchat 朋友圈：联系人自己发圈 + 回应我的朋友圈 */
    vchatPostEnabled: true,
    vchatPublishProbability: 30,
    vchatDailyMax: 2,
    vchatMinPublishIntervalMin: 90,
    vchatMaxPublishIntervalMin: 480,
    vchatPublishUnit: 'min',
    vchatPublishCooldownMin: 60,
    vchatPublishCooldownUnit: 'min',
    vchatPostMomentCardProb: 30,
    vchatPostChatCardProb: 70,
    vchatPostImageProb: 35,
    vchatPostImageMax: 3,
    vchatLikeProbability: 70,
    vchatCommentProbability: 70,
    vchatReplyProbability: 70,

    /* vchat 联系人状态：默认没有状态，按概率自动设置（内容取字卡库顶部栏 聊天状态 / 心情） */
    vchatStatusEnabled: true,
    vchatStatusProbability: 30,
    vchatStatusDailyMax: 2,
    vchatStatusMinIntervalMin: 90,
    vchatStatusMaxIntervalMin: 480,
    vchatStatusUnit: 'min',
    vchatStatusCooldownMin: 60,
    vchatStatusCooldownUnit: 'min',

    /* qchat 动态（QQ 空间）：联系人自己发说说 + 回应我的说说 */
    qchatPostEnabled: true,
    qchatPublishProbability: 30,
    qchatDailyMax: 2,
    qchatMinPublishIntervalMin: 90,
    qchatMaxPublishIntervalMin: 480,
    qchatPublishUnit: 'min',
    qchatPublishCooldownMin: 60,
    qchatPublishCooldownUnit: 'min',
    qchatPostMomentCardProb: 30,
    qchatPostChatCardProb: 70,
    qchatPostImageProb: 35,
    qchatPostImageMax: 3,
    qchatLikeProbability: 70,
    qchatCommentProbability: 70,
    qchatReplyProbability: 70
  };

  const RANGE = {
    publishProbability: [0, 100],
    dailyMaxMoments: [0, 99],
    minPublishIntervalMin: [1, 1440],
    maxPublishIntervalMin: [1, 1440],
    publishCooldownMin: [0, 1440],
    hideProbability: [0, 100],
    hideAfterMin: [1, 1440],
    hideAfterMax: [1, 1440],
    useKaomojiProb: [0, 100],
    useEmojiProb: [0, 100],
    postMomentCardProb: [0, 100],
    postChatCardProb: [0, 100],
    postImageProb: [0, 100],
    postImageMax: [1, 9],
    shotMomentCardProb: [0, 100],
    shotChatCardProb: [0, 100],
    shotImageProb: [0, 100],
    shotImageMax: [1, 9],
    shotShotsMax: [1, 6],
    likeProbability: [0, 100],
    likeMinSec: [1, 3600],
    likeMaxSec: [1, 3600],
    taCommentOnMyPostProbability: [0, 100],
    commentMinSec: [1, 3600],
    commentMaxSec: [1, 3600],
    taReplyToMyCommentProbability: [0, 100],
    replyMinSec: [1, 3600],
    replyMaxSec: [1, 3600],
    selfCommentProbability: [0, 100],
    selfCommentMinSec: [1, 3600],
    selfCommentMaxSec: [1, 3600],
    useKaomojiInComment: [0, 100],
    useEmojiInComment: [0, 100],
    shotChatProb: [0, 100],
    shotSmsProb: [0, 100],
    shotDmProb: [0, 100],
    shotVchatChatProb: [0, 100],
    shotQchatChatProb: [0, 100],
    shotTchatChatProb: [0, 100],
    shotMusicChatProb: [0, 100],
    shotCooldownMin: [0, 1440],
    shotDailyMax: [0, 99],
    shotMinSec: [1, 3600],
    shotMaxSec: [1, 3600],
    shotAlbumProb: [0, 100],
    shotMomentProb: [0, 100],
    shotVchatProb: [0, 100],
    shotQchatProb: [0, 100],
    vchatPublishProbability: [0, 100],
    vchatDailyMax: [0, 99],
    vchatMinPublishIntervalMin: [1, 1440],
    vchatMaxPublishIntervalMin: [1, 1440],
    vchatPublishCooldownMin: [0, 1440],
    vchatPostMomentCardProb: [0, 100],
    vchatPostChatCardProb: [0, 100],
    vchatPostImageProb: [0, 100],
    vchatPostImageMax: [1, 9],
    vchatLikeProbability: [0, 100],
    vchatCommentProbability: [0, 100],
    vchatReplyProbability: [0, 100],
    vchatStatusProbability: [0, 100],
    vchatStatusDailyMax: [0, 99],
    vchatStatusMinIntervalMin: [1, 1440],
    vchatStatusMaxIntervalMin: [1, 1440],
    vchatStatusCooldownMin: [0, 1440],
    qchatPublishProbability: [0, 100],
    qchatDailyMax: [0, 99],
    qchatMinPublishIntervalMin: [1, 1440],
    qchatMaxPublishIntervalMin: [1, 1440],
    qchatPublishCooldownMin: [0, 1440],
    qchatPostMomentCardProb: [0, 100],
    qchatPostChatCardProb: [0, 100],
    qchatPostImageProb: [0, 100],
    qchatPostImageMax: [1, 9],
    qchatLikeProbability: [0, 100],
    qchatCommentProbability: [0, 100],
    qchatReplyProbability: [0, 100]
  };

  /* 时间字段按组共享一个单位：unitKey，字段默认单位与是否允许 0 */
  const TIME_FIELDS = {
    minPublishIntervalMin: { unit: 'publishUnit', defUnit: 'min' },
    maxPublishIntervalMin: { unit: 'publishUnit', defUnit: 'min' },
    publishCooldownMin: { unit: 'publishCooldownUnit', defUnit: 'min', zero: true },
    hideAfterMin: { unit: 'hideUnit', defUnit: 'min' },
    hideAfterMax: { unit: 'hideUnit', defUnit: 'min' },
    selfCommentMinSec: { unit: 'selfCommentUnit', defUnit: 's' },
    selfCommentMaxSec: { unit: 'selfCommentUnit', defUnit: 's' },
    likeMinSec: { unit: 'likeUnit', defUnit: 's' },
    likeMaxSec: { unit: 'likeUnit', defUnit: 's' },
    commentMinSec: { unit: 'commentUnit', defUnit: 's' },
    commentMaxSec: { unit: 'commentUnit', defUnit: 's' },
    replyMinSec: { unit: 'replyUnit', defUnit: 's' },
    replyMaxSec: { unit: 'replyUnit', defUnit: 's' },
    shotCooldownMin: { unit: 'shotCooldownUnit', defUnit: 'min', zero: true },
    shotMinSec: { unit: 'shotUnit', defUnit: 's' },
    shotMaxSec: { unit: 'shotUnit', defUnit: 's' },
    vchatMinPublishIntervalMin: { unit: 'vchatPublishUnit', defUnit: 'min' },
    vchatMaxPublishIntervalMin: { unit: 'vchatPublishUnit', defUnit: 'min' },
    vchatPublishCooldownMin: { unit: 'vchatPublishCooldownUnit', defUnit: 'min', zero: true },
    vchatStatusMinIntervalMin: { unit: 'vchatStatusUnit', defUnit: 'min' },
    vchatStatusMaxIntervalMin: { unit: 'vchatStatusUnit', defUnit: 'min' },
    vchatStatusCooldownMin: { unit: 'vchatStatusCooldownUnit', defUnit: 'min', zero: true },
    qchatMinPublishIntervalMin: { unit: 'qchatPublishUnit', defUnit: 'min' },
    qchatMaxPublishIntervalMin: { unit: 'qchatPublishUnit', defUnit: 'min' },
    qchatPublishCooldownMin: { unit: 'qchatPublishCooldownUnit', defUnit: 'min', zero: true }
  };
  const UNIT_KEYS = ['publishUnit', 'publishCooldownUnit', 'hideUnit', 'selfCommentUnit',
    'likeUnit', 'commentUnit', 'replyUnit', 'shotCooldownUnit', 'shotUnit',
    'vchatPublishUnit', 'vchatPublishCooldownUnit', 'vchatStatusUnit', 'vchatStatusCooldownUnit',
    'qchatPublishUnit', 'qchatPublishCooldownUnit'];
  const UNIT_DEF = {
    publishUnit: 'min', publishCooldownUnit: 'min', hideUnit: 'min',
    selfCommentUnit: 's', likeUnit: 's', commentUnit: 's', replyUnit: 's',
    shotCooldownUnit: 'min', shotUnit: 's',
    vchatPublishUnit: 'min', vchatPublishCooldownUnit: 'min',
    vchatStatusUnit: 'min', vchatStatusCooldownUnit: 'min',
    qchatPublishUnit: 'min', qchatPublishCooldownUnit: 'min'
  };

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function num(v, def, lo, hi) {
    v = Number(v);
    if (!isFinite(v)) v = def;
    return Math.max(lo, Math.min(hi, Math.round(v)));
  }

  function normalize(raw) {
    const o = (raw && typeof raw === 'object') ? raw : {};
    const out = clone(DEFAULTS);
    out.postEnabled = o.postEnabled == null ? DEFAULTS.postEnabled : !!o.postEnabled;
    out.privateAccount = o.privateAccount == null ? DEFAULTS.privateAccount : !!o.privateAccount;
    out.shotEnabled = o.shotEnabled == null ? DEFAULTS.shotEnabled : !!o.shotEnabled;
    out.shotAlbumEnabled = o.shotAlbumEnabled == null ? DEFAULTS.shotAlbumEnabled : !!o.shotAlbumEnabled;
    out.shotMomentEnabled = o.shotMomentEnabled == null ? DEFAULTS.shotMomentEnabled : !!o.shotMomentEnabled;
    out.shotVchatEnabled = o.shotVchatEnabled == null ? DEFAULTS.shotVchatEnabled : !!o.shotVchatEnabled;
    out.shotQchatEnabled = o.shotQchatEnabled == null ? DEFAULTS.shotQchatEnabled : !!o.shotQchatEnabled;
    out.vchatPostEnabled = o.vchatPostEnabled == null ? DEFAULTS.vchatPostEnabled : !!o.vchatPostEnabled;
    out.vchatStatusEnabled = o.vchatStatusEnabled == null ? DEFAULTS.vchatStatusEnabled : !!o.vchatStatusEnabled;
    out.qchatPostEnabled = o.qchatPostEnabled == null ? DEFAULTS.qchatPostEnabled : !!o.qchatPostEnabled;
    out.defaultVisibility = o.defaultVisibility === 'contacts' ? 'contacts' : 'all';
    Object.keys(RANGE).forEach(function (k) {
      if (TIME_FIELDS[k]) return;
      const r = RANGE[k];
      out[k] = num(o[k], DEFAULTS[k], r[0], r[1]);
    });
    /* 时间字段统一按「数值 + 单位」归一化；旧档没有单位时按字段原单位（分钟或秒）理解 */
    const usedUnits = {};
    UNIT_KEYS.forEach(function (uk) {
      const raw = o[uk];
      const u = (raw === 's' || raw === 'min' || raw === 'h') ? raw : UNIT_DEF[uk];
      usedUnits[uk] = u;
      out[uk] = u;
    });
    Object.keys(TIME_FIELDS).forEach(function (k) {
      const info = TIME_FIELDS[k];
      const u = usedUnits[info.unit];
      out[k] = U.timeNorm ? U.timeNorm(o[k], u, DEFAULTS[k], info.defUnit, !!info.zero)
        : Math.max(info.zero ? 0 : 1, Number(o[k] == null ? DEFAULTS[k] : o[k]) || 0);
    });
    if (out.shotMaxSec < out.shotMinSec) out.shotMaxSec = out.shotMinSec;
    if (out.maxPublishIntervalMin < out.minPublishIntervalMin) {
      out.maxPublishIntervalMin = out.minPublishIntervalMin;
    }
    if (out.hideAfterMax < out.hideAfterMin) out.hideAfterMax = out.hideAfterMin;
    if (out.likeMaxSec < out.likeMinSec) out.likeMaxSec = out.likeMinSec;
    if (out.commentMaxSec < out.commentMinSec) out.commentMaxSec = out.commentMinSec;
    if (out.replyMaxSec < out.replyMinSec) out.replyMaxSec = out.replyMinSec;
    if (out.selfCommentMaxSec < out.selfCommentMinSec) out.selfCommentMaxSec = out.selfCommentMinSec;
    if (out.vchatMaxPublishIntervalMin < out.vchatMinPublishIntervalMin) out.vchatMaxPublishIntervalMin = out.vchatMinPublishIntervalMin;
    if (out.vchatStatusMaxIntervalMin < out.vchatStatusMinIntervalMin) out.vchatStatusMaxIntervalMin = out.vchatStatusMinIntervalMin;
    if (out.qchatMaxPublishIntervalMin < out.qchatMinPublishIntervalMin) out.qchatMaxPublishIntervalMin = out.qchatMinPublishIntervalMin;
    /* 旧版出厂默认（隐藏 30% / 自己追加评论 55% / 截图默认开）迁移到新版默认，
       用户改过的值保持不动；用 defaultsRev 标记只迁一次。 */
    if (!(Number(o.defaultsRev) >= 2)) {
      /* 这几格只要还是旧出厂值就迁到新默认，不受同一张卡里其它项是否改过影响 */
      if (Number(o.hideProbability) === 30) out.hideProbability = DEFAULTS.hideProbability;
      if (Number(o.selfCommentProbability) === 55) out.selfCommentProbability = DEFAULTS.selfCommentProbability;
      if (o.shotEnabled === true) out.shotEnabled = DEFAULTS.shotEnabled;
    }
    /* rev 3：截图默认也发到 vchat 朋友圈——老档里存过「关」的一次性迁到新默认开 */
    if (!(Number(o.defaultsRev) >= 3) && o.shotVchatEnabled === false) {
      out.shotVchatEnabled = DEFAULTS.shotVchatEnabled;
    }
    /* rev 4：每日上限改按截图次数计——旧默认 3（按帖子数）一次性迁到新默认 10 次 */
    if (!(Number(o.defaultsRev) >= 4) && Number(o.shotDailyMax) === 3) {
      out.shotDailyMax = DEFAULTS.shotDailyMax;
    }
    /* rev 5：截图默认也发到 qchat 动态——老档里存过「关」的一次性迁到新默认开 */
    if (!(Number(o.defaultsRev) >= 5) && o.shotQchatEnabled === false) {
      out.shotQchatEnabled = DEFAULTS.shotQchatEnabled;
    }
    out.defaultsRev = 5;
    return out;
  }

  function activeCid() {
    try {
      if (window.Y && window.Y.contacts && window.Y.contacts.activeId) return String(window.Y.contacts.activeId() || 'ta');
    } catch (e) {}
    try {
      if (window.Home && window.Home.contacts && window.Home.contacts.activeId) return String(window.Home.contacts.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function cidOf(cid) {
    const id = cid == null || cid === '' ? activeCid() : String(cid);
    return id || 'ta';
  }
  function readDoc() {
    try {
      const raw = localStorage.getItem(KEY);
      const o = raw ? JSON.parse(raw) : null;
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }
  function writeDoc(raw) {
    try {
      if (window.Y && Y.store && Y.store.saveRaw) return !!Y.store.saveRaw(KEY, raw);
      localStorage.setItem(KEY, JSON.stringify(raw));
      return true;
    } catch (e) { if (window.Y && window.Y.util && window.Y.util.saveFail) window.Y.util.saveFail(); return false; }
  }

  function load(cid) {
    const id = cidOf(cid);
    const raw = readDoc();
    if (!raw) return normalize(null);
    if (id === 'ta') return normalize(raw);
    const map = raw.byContact && typeof raw.byContact === 'object' ? raw.byContact : null;
    return normalize(map && map[id] ? map[id] : null);
  }

  function save(next, cid) {
    const id = cidOf(cid);
    const out = normalize(next);
    const raw = readDoc() || {};
    if (id === 'ta') {
      Object.keys(out).forEach(function (k) { raw[k] = out[k]; });
    } else {
      if (!raw.byContact || typeof raw.byContact !== 'object') raw.byContact = {};
      raw.byContact[id] = out;
    }
    writeDoc(raw);
    return out;
  }

  function reset(cid) {
    const id = cidOf(cid);
    const raw = readDoc();
    if (raw) {
      if (id === 'ta') {
        Object.keys(raw).forEach(function (k) { if (k !== 'byContact') delete raw[k]; });
        if (raw.byContact && Object.keys(raw.byContact).length) writeDoc(raw);
        else { try { localStorage.removeItem(KEY); } catch (e) {} }
      } else if (raw.byContact && raw.byContact[id]) {
        delete raw.byContact[id];
        writeDoc(raw);
      }
    }
    return id === 'ta' ? clone(DEFAULTS) : normalize(null);
  }

  Y.momentsConfig = {
    KEY: KEY,
    DEFAULTS: clone(DEFAULTS),
    RANGE: clone(RANGE),
    load: load,
    save: save,
    reset: reset,
    normalize: normalize
  };
})();
