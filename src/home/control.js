/* yanio · 桌面：控制中心 + 系统能力
   - 在桌面顶部下滑，拉下控制中心（12 格）
   - 12 格：音效 / 来电铃声 / 后台保活 / 通知弹窗 /
            MiniMax 语音 / 桌面美化 / 手机锁屏 / 信息诊断 /
            夜间模式 / 全屏模式 / 免打扰 / 数据
   - 功能页沿用桌面【设置】的纸卡排版（rp-*）；设置存 yanio.system.v1
   - 口径参考言字卡 / 序字卡：
     · 音效与铃声按事件分开（TA 发来 / 我发出 / 点按 / 语音来电 / 视频来电），
       每个事件都能选内置音、上传自定义音频；
     · 后台保活走「切后台循环播放一段近无声 WebAudio」，不是把屏幕点亮；
     · MiniMax 直接连官方 t2a_v2，Key / GroupId / 模型 / voice_id / 语速 / 情绪都在本机；
     · 夜间免打扰只在 23:00–07:00 生效，支持「每晚问我 / 到点自动 / 不用了」；
     · 夜间模式是整站深色，不只是压一层蒙版。 */

(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const Y = window.Y || {};
  const $ = H.$, esc = H.esc;
  const HOME = document.getElementById('home');
  if (!HOME) return;

  const KEY = 'yanio.system.v1';

  /* ---------------- 内置音色（WebAudio 合成，不引音频文件） ----------------
     序列每一项 = [频率, 起始秒, 时长, 波形, 音量]。
     前四枚是旧版逐拍等价的原值，老存档里的 preset 命中后听感不变。 */
  const TONE_SEQ = {
    ding:      [[1047, 0, .22, 'sine', .40]],
    pop:       [[1250, 0, .08, 'triangle', .35]],
    note:      [[659, 0, .28, 'sine', .40]],
    drop:      [[1318, 0, .10, 'sine', .32], [1046, .09, .22, 'sine', .28]],
    bubble:    [[740, 0, .07, 'sine', .32], [988, .06, .08, 'sine', .28], [1245, .13, .13, 'sine', .24]],
    dual:      [[880, 0, .15, 'triangle', .30], [1175, .14, .24, 'sine', .28]],
    wood:      [[523, 0, .11, 'triangle', .32], [784, .10, .18, 'triangle', .26]],
    ring:      [[784, 0, .24, 'sine', .40], [784, .34, .24, 'sine', .40]],
    ringOld:   [[660, 0, .10, 'square', .22], [660, .16, .10, 'square', .22],
                [660, .44, .10, 'square', .22], [660, .60, .10, 'square', .22]],
    ringSoft:  [[523, 0, .30, 'sine', .34], [659, .22, .30, 'sine', .34], [784, .44, .40, 'sine', .32]],
    ringChime: [[1046, 0, .30, 'sine', .30], [1318, .16, .45, 'sine', .26], [1046, .78, .25, 'sine', .28]],
    ringPulse: [[440, 0, .14, 'triangle', .30], [440, .26, .14, 'triangle', .30],
                [440, .52, .14, 'triangle', .30], [440, .78, .14, 'triangle', .30]],
    ringBell:  [[392, 0, 1.10, 'sine', .38], [392, 1.30, 1.10, 'sine', .32]]
  };
  const MSG_PRESETS = ['ding', 'pop', 'note', 'drop', 'bubble', 'dual', 'wood'];
  const RING_PRESETS = ['ring', 'ringOld', 'ringSoft', 'ringChime', 'ringPulse', 'ringBell'];
  const PRESET_NAME = {
    ding: '清脆叮', pop: '轻点', note: '柔和音',
    drop: '水滴', bubble: '气泡', dual: '双音', wood: '木琴',
    ring: '电话铃', ringOld: '老电话', ringSoft: '风铃',
    ringChime: '钟声', ringPulse: '脉动', ringBell: '远钟'
  };
  /* 音效事件配置表：页面分组、内置预设校验、免打扰拦截都从这里读 */
  const EVENTS = [
    { key: 'chatMsg', name: '聊天消息', incoming: true, sub: 'TA 在聊天里发来新消息时响一声' },
    { key: 'smsMsg', name: '短信', incoming: true, sub: 'TA 发来短信时响一声' },
    { key: 'dmMsg', name: '动态私信', incoming: true, sub: 'TA 发来动态私信时响一声' },
    { key: 'socialMsg', name: '动态互动', incoming: true, sub: '联系人发新动态、评论或回复你的动态时响一声' },
    { key: 'myMsg', name: '我发出消息', sub: '我按下发送时响一声' },
    { key: 'tap', name: '界面点按', sub: '点界面按钮、切换页面时轻响' },
    { key: 'dial', name: '拨号按键', sub: '电话拨号键盘的双音按键音' },
    { key: 'call', name: '语音来电铃声', group: 'ring', sub: '语音通话呼出或接听时循环响，接通才停' },
    { key: 'callVideo', name: '视频来电铃声', group: 'ring', sub: '视频通话呼出或接听时循环响，接通才停' }
  ];
  const EV_BY_KEY = {};
  EVENTS.forEach(function (e) { EV_BY_KEY[e.key] = e; });
  /* 对方主动发来的四类提示音，彼此独立设置；旧版 partnerMsg 迁移后分给这四个 */
  const INCOMING_EV = EVENTS.filter(function (e) { return e.incoming; }).map(function (e) { return e.key; });

  /* ---------------- MiniMax 语音 ---------------- */
  const MM_HOSTS = [
    { host: 'https://api.minimaxi.com', legacy: false },
    { host: 'https://api.minimax.cn', legacy: false },
    { host: 'https://api.minimax.chat', legacy: true },
    { host: 'https://api.minimaxi.chat', legacy: true },
    { host: 'https://api.minimax.io', legacy: false }
  ];
  /* 音色不再给预设清单：只填 Key 就走官方默认，模型也不摆一排，
     留空时按下面的顺序自动试（新旧平台的模型名不通用，硬写死一枚会整页报错）。
     同一枚 voice_id 在 HD 模型里保留的共鸣与齿音细节明显多于 turbo，
     所以贴合音色优先排 HD，账号没有这代模型再往下轮。 */
  const MM_DEF_VOICE = 'female-shaonv';
  const MM_TRY = ['speech-2.8-hd', 'speech-2.8-turbo', 'speech-2.6-hd', 'speech-2.6-turbo',
    'speech-02-hd', 'speech-02-turbo', 'speech-01-hd', 'speech-01-turbo'];
  /* 省流档：只走 turbo + 32kHz/128k，快、省额度，细节少一些 */
  const MM_LITE = ['speech-2.8-turbo', 'speech-2.6-turbo', 'speech-02-turbo', 'speech-01-turbo'];
  /* 情绪方式：auto 按句子粗判，其余固定；neutral 最稳、最接近原声 */
  const MM_EMOS = [
    ['auto', '自动'], ['neutral', '中性'], ['happy', '开心'], ['sad', '难过'],
    ['angry', '生气'], ['fearful', '不安'], ['surprised', '惊讶'], ['calm', '平静']
  ];

  /* 后台保活真实时段：只留今天和昨天 / 最多 200 段，统计以当天为主 */
  const KA_SEG_MAX = 200;
  const KA_SEG_MAX_SPAN = 24 * 3600 * 1000;

  /* ---------------- 默认设置 ---------------- */
  function defSoundEv() {
    /* 新用户四类来音默认各不相同；老用户由 load 从 partnerMsg 原样迁移 */
    return {
      chatMsg: { on: true, preset: 'ding', custom: '' },
      smsMsg: { on: true, preset: 'pop', custom: '' },
      dmMsg: { on: true, preset: 'note', custom: '' },
      socialMsg: { on: true, preset: 'drop', custom: '' },
      myMsg: { on: true, preset: 'note', custom: '' },
      tap: { on: true, preset: 'pop', custom: '' },
      dial: { on: true, preset: 'pop', custom: '' },
      call: { on: true, preset: 'ring', custom: '' },
      callVideo: { on: true, preset: 'ringChime', custom: '' }
    };
  }
  const DEF = {
    sound: { on: true, vol: 55, ev: defSoundEv() },
    /* 保活：on 是意图；at 是这次开启的时刻；custom 可换成自己的音频；
       ms 是实际检测到保活音频在运行、累计下来的保活毫秒数（挂起/被杀期间不计入）；
       mode: mix=混音优先（不抢其他 App 音频，iPhone 后台可能被挂起）/ bg=后台优先（playback，锁屏更稳但会暂停其他 App 音频） */
    keep: { on: false, at: 0, ms: 0, custom: '', mode: 'mix', vol: 55,
      /* segs：按本机时钟记录的真实保活时间段 [{s,e,o,b,m}]（s/e 毫秒时间戳，o=仍在进行，
         b=1 后台/0 前台，m=mix/bg/auto），只统计检测到保活音频真的在运行的时间；
         lastBreakAt/lastBreakReason 记最近一次中断，供今日摘要与诊断查看 */
      segs: [], lastBreakAt: 0, lastBreakReason: '' },
    /* 通知：banner=桌面前台横幅（默认开），on=后台系统通知（默认开）；
       msg/call/social 是三类事件；unfocused=桌面窗口失焦（被别的窗口挡住 / 切到别的应用）时也走系统通知；
       migrated/keepAuto/asked 是旧档迁移与手机自动保活/询问标记 */
    notify: {
      on: true, banner: true, msg: true, call: true, social: true, sound: true, dur: 6,
      unfocused: true,
      migrated: false, keepAuto: false, asked: false
    },
    /* MiniMax：group 只有老控制台 Key 才要；host 留空=自动轮询；
       model / voice 留空=自动（模型按 MM_TRY 轮，音色走官方默认） */
    voice: {
      on: false, key: '', group: '', host: '', model: '',
      /* emotion 默认关：情绪会改写语气/顿挫，开得越猛越偏离 voice_id 原声；
         emo 是开着时的偏好（auto/neutral/happy/sad/angry/fearful/surprised/calm），
         q 是音质档（hd/lite）；btn＝TA 文字 / 表情消息旁常驻矢量播放键（默认开，关了仍可长按消息朗读）；
         models＝手动拉取到的语音模型名（可选，内置候选仍会铺底） */
      voice: '', speed: 1, pitch: 0, vol: 100, emotion: false, emo: 'auto', q: 'hd', btn: true,
      prefetch: true, autoplay: false, readMine: false, readMap: '', voices: [], models: [],
      /* 其他联系人的独立音色覆盖（默认联系人 ta 沿用上面的全局字段）：
         { voice?, speed?, pitch?, q?, emotion?, emo? }，缺省项自动跟随全局 */
      byContact: {}
    },
    /* 夜间模式：level 是额外压暗的百分比（10~70） */
    night: { on: false, level: 34 },
    /* 免打扰：on=手动立即生效；mode=每晚策略；nightOn=今晚是否已生效 */
    dnd: { on: false, mode: 'ask', nightOn: false, by: '', askedDay: '' },
    /* 全屏：tipOff=进全屏时不再弹浏览器限制提示；
       auto=触屏设备上进入页面 / 从后台回来后，第一次点按自动进真全屏（面板里可关） */
    full: { tipOff: false, auto: true },
    /* 我自己的锁屏：壁纸（含压暗/模糊）、时钟、一句话、底部快捷键与 4 位密码；
       uiV2 标记旧默认（左对齐衬线 76px）已迁到新手机锁屏样式，避免每次刷新重置字体 */
    lock: {
      wall: 'paper', custom: '', lightText: false, dim: 0, blur: 0,
      font: 'sans', size: 80, date: true,
      quote: '', name: '', notif: true, quick: true,
      quickL: 'camera', quickR: 'album', pass: '', uiV2: true
    },
    /* 流畅模式：默认开；关掉后恢复完整雪迹滤镜 / 动画与全部页面绘制（高配设备可关）；
       tipShown 记首次打开控制中心时给旧设备 + 开保活用户的轻提示已弹过；
       autoLow/autoAt 记运行期掉帧自适应判定为低配（持久化，下次启动首帧直接按低档）；
       设备静态档（low / mid / high）由 YanioPerfDetect.deviceTier() 统一给出 */
    perf: { on: true, tipShown: false, autoLow: false, autoAt: 0 },
    /* 控制中心格子布局：order 全部格子的顺序（可含隐藏项），hidden 隐藏的格子 id */
    ctrl: { order: [], hidden: [] },
    diag: { errors: [] }
  };

  function getP(path, o) {
    return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o || S);
  }
  function setP(path, v) {
    const keys = path.split('.');
    let cur = S;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!cur[keys[i]] || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = v;
  }
  function num(v, def, lo, hi) {
    v = Number(v);
    if (!isFinite(v)) v = def;
    return Math.max(lo, Math.min(hi, Math.round(v)));
  }
  function dec(v, def, lo, hi) {
    v = Number(v);
    if (!isFinite(v)) v = def;
    return Math.max(lo, Math.min(hi, v));
  }
  function str(v, def) { return typeof v === 'string' ? v : (def || ''); }

  /* 旧版只有一枚全局铃声：按听感映射到新预设，老用户不会突然换声 */
  const OLD_RING_MAP = { plain: 'ring', wood: 'pop', water: 'ringSoft', night: 'ringBell', old: 'ringOld', glass: 'ringChime' };

  function idList(v) {
    const out = [];
    (Array.isArray(v) ? v : []).forEach(function (x) {
      if (typeof x !== 'string') return;
      x = x.trim();
      if (!x || x.length > 40 || out.indexOf(x) >= 0) return;
      out.push(x);
    });
    return out.slice(0, 40);
  }

  function load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    const o = raw && typeof raw === 'object' ? raw : {};
    const out = JSON.parse(JSON.stringify(DEF));
    ['sound', 'ring', 'keep', 'notify', 'voice', 'night', 'dnd', 'full', 'lock', 'perf', 'ctrl', 'diag'].forEach(function (k) {
      if (!o[k] || typeof o[k] !== 'object') o[k] = {};
    });

    out.sound.on = o.sound.on == null ? DEF.sound.on : !!o.sound.on;
    out.sound.vol = num(o.sound.vol, DEF.sound.vol, 0, 100);

    /* 音效事件：新档直接读 ev；老档只有 tap/msg 两枚布尔 + 一枚 ring，就地折算。
       上一版的 partnerMsg（TA 发来消息）抄给聊天 / 短信 / 动态私信 / 动态互动四类，
       其中自定义音频引用保留同一份，老用户原来的声音不会突然变掉。 */
    const oldEv = o.sound.ev && typeof o.sound.ev === 'object' ? o.sound.ev : null;
    if (oldEv) {
      const oldPartner = oldEv.partnerMsg && typeof oldEv.partnerMsg === 'object' ? oldEv.partnerMsg : null;
      Object.keys(defSoundEv()).forEach(function (k) {
        const raw = oldEv[k];
        const e = raw && typeof raw === 'object' ? raw
          : (INCOMING_EV.indexOf(k) >= 0 && oldPartner ? oldPartner : {});
        const d = DEF.sound.ev[k];
        out.sound.ev[k].on = e.on == null ? d.on : !!e.on;
        out.sound.ev[k].preset = str(e.preset, d.preset);
        out.sound.ev[k].custom = str(e.custom, '');
      });
    } else {
      out.sound.ev.tap.on = o.sound.tap == null ? true : !!o.sound.tap;
      INCOMING_EV.forEach(function (k) {
        out.sound.ev[k].on = o.sound.msg == null ? true : !!o.sound.msg;
      });
      const oldRing = o.ring || {};
      if (OLD_RING_MAP[oldRing.id]) out.sound.ev.call.preset = OLD_RING_MAP[oldRing.id];
      out.sound.ev.call.custom = str(oldRing.custom, '');
    }
    /* 预设名兜底：旧档里存过已删掉的 id 时回默认 */
    Object.keys(out.sound.ev).forEach(function (k) {
      const c = out.sound.ev[k];
      const list = (EV_BY_KEY[k] && EV_BY_KEY[k].group === 'ring') ? RING_PRESETS : MSG_PRESETS;
      if (list.indexOf(c.preset) < 0) c.preset = DEF.sound.ev[k].preset;
    });

    out.keep.on = !!o.keep.on;
    out.keep.at = num(o.keep.at, 0, 0, 9e15) || 0;
    out.keep.ms = num(o.keep.ms, 0, 0, 9e15) || 0;
    out.keep.custom = str(o.keep.custom, '');
    out.keep.mode = (o.keep.mode === 'bg' || o.keep.mode === 'auto') ? o.keep.mode : 'mix';
    /* modeSet：用户手动选过策略；没选过时手机端首次开启自动用推荐的 auto（锁屏更稳） */
    out.keep.modeSet = o.keep.modeSet === true;
    out.keep.vol = num(o.keep.vol, DEF.keep.vol, 0, 100);
    /* 真实保活时间段：读档时把上次还没落完的开放段按最后心跳封口，
       避免整页刷新 / 重开后把离线那段空档也算进来；顺手清掉 30 天前的旧段 */
    const segMinAt = keepSegFloor(Date.now());
    out.keep.segs = (Array.isArray(o.keep.segs) ? o.keep.segs : []).map(function (g) {
      if (!g || typeof g !== 'object') return null;
      const s0 = Number(g.s);
      if (!isFinite(s0) || s0 <= 0) return null;
      let e0 = Number(g.e);
      if (!isFinite(e0) || e0 < s0) e0 = s0;
      if (e0 - s0 > KA_SEG_MAX_SPAN) e0 = s0 + KA_SEG_MAX_SPAN;
      if (e0 < segMinAt) return null;
      return {
        s: Math.round(s0), e: Math.round(e0), o: false,
        b: g.b === 0 ? 0 : 1,
        m: (g.m === 'bg' || g.m === 'auto') ? g.m : 'mix'
      };
    }).filter(Boolean).slice(-KA_SEG_MAX);
    out.keep.lastBreakAt = num(o.keep.lastBreakAt, 0, 0, 9e15) || 0;
    out.keep.lastBreakReason = str(o.keep.lastBreakReason, '').slice(0, 60);
    /* 老档没有 migrated：旧版后台通知默认关且此前并不可用，升级后一次性改成默认开；
       之后用户自己关掉会记下 migrated=true，下次不再改回 */
    out.notify.migrated = o.notify.migrated === true;
    out.notify.keepAuto = o.notify.keepAuto === true;
    out.notify.asked = o.notify.asked === true;
    out.notify.on = o.notify.on == null ? DEF.notify.on : !!o.notify.on;
    if (!out.notify.migrated) {
      out.notify.on = true;
      out.notify.migrated = true;
    }
    out.notify.banner = o.notify.banner == null ? DEF.notify.banner : !!o.notify.banner;
    out.notify.msg = o.notify.msg == null ? true : !!o.notify.msg;
    out.notify.call = o.notify.call == null ? true : !!o.notify.call;
    out.notify.social = o.notify.social == null ? true : !!o.notify.social;
    out.notify.sound = o.notify.sound == null ? true : !!o.notify.sound;
    out.notify.dur = num(o.notify.dur, DEF.notify.dur, 2, 12);
    out.notify.unfocused = o.notify.unfocused == null ? DEF.notify.unfocused : !!o.notify.unfocused;
    out.notify.keepGuideOff = o.notify.keepGuideOff === true;

    out.voice.on = !!o.voice.on;
    out.voice.key = str(o.voice.key, '');
    out.voice.group = str(o.voice.group, '');
    out.voice.host = str(o.voice.host, '');
    out.voice.model = str(o.voice.model, DEF.voice.model);
    out.voice.voice = str(o.voice.voice, DEF.voice.voice);
    out.voice.speed = dec(o.voice.speed, DEF.voice.speed, 0.5, 2);
    out.voice.pitch = num(o.voice.pitch, DEF.voice.pitch, -12, 12);
    out.voice.vol = num(o.voice.vol, DEF.voice.vol, 0, 100);
    out.voice.emotion = o.voice.emotion == null ? DEF.voice.emotion : !!o.voice.emotion;
    out.voice.emo = MM_EMOS.some(function (x) { return x[0] === o.voice.emo; }) ? o.voice.emo : DEF.voice.emo;
    out.voice.q = o.voice.q === 'lite' ? 'lite' : 'hd';
    out.voice.btn = o.voice.btn == null ? true : !!o.voice.btn;
    out.voice.prefetch = o.voice.prefetch == null ? DEF.voice.prefetch : !!o.voice.prefetch;
    out.voice.autoplay = o.voice.autoplay == null ? DEF.voice.autoplay : !!o.voice.autoplay;
    out.voice.readMine = o.voice.readMine == null ? DEF.voice.readMine : !!o.voice.readMine;
    out.voice.readMap = str(o.voice.readMap, '');
    out.voice.voices = Array.isArray(o.voice.voices) ? o.voice.voices.slice(0, 30).filter(function (v) {
      return v && typeof v.id === 'string' && v.id.trim();
    }).map(function (v) { return { id: v.id.trim(), name: String(v.name || v.id).slice(0, 60) }; }) : [];
    out.voice.models = Array.isArray(o.voice.models) ? o.voice.models.filter(function (m) {
      return typeof m === 'string' && m.trim();
    }).map(function (m) { return m.trim().slice(0, 60); }).filter(function (m, i, arr) { return arr.indexOf(m) === i; }).slice(0, 40) : [];
    out.voice.byContact = {};
    const vcRaw = o.voice.byContact && typeof o.voice.byContact === 'object' && !Array.isArray(o.voice.byContact) ? o.voice.byContact : null;
    if (vcRaw) {
      Object.keys(vcRaw).forEach(function (k) {
        const cid = String(k || '').trim().slice(0, 64);
        const src = vcRaw[k];
        if (!cid || !src || typeof src !== 'object' || Array.isArray(src)) return;
        const ent = {};
        if (src.voice !== undefined) ent.voice = str(src.voice, '');
        if (src.speed !== undefined) ent.speed = dec(src.speed, DEF.voice.speed, 0.5, 2);
        if (src.pitch !== undefined) ent.pitch = num(src.pitch, DEF.voice.pitch, -12, 12);
        if (src.q === 'hd' || src.q === 'lite') ent.q = src.q;
        if (src.emotion !== undefined) ent.emotion = !!src.emotion;
        if (MM_EMOS.some(function (x) { return x[0] === src.emo; })) ent.emo = src.emo;
        if (Object.keys(ent).length) out.voice.byContact[cid] = ent;
      });
    }

    out.night.on = !!o.night.on;
    out.night.level = num(o.night.level, DEF.night.level, 10, 70);

    out.dnd.on = !!o.dnd.on;
    out.dnd.mode = (o.dnd.mode === 'auto' || o.dnd.mode === 'off') ? o.dnd.mode
      : (o.dnd.auto ? 'auto' : 'ask');
    out.dnd.nightOn = !!o.dnd.nightOn;
    out.dnd.by = str(o.dnd.by, '');
    out.dnd.askedDay = str(o.dnd.askedDay, '');

    out.full.tipOff = !!o.full.tipOff;
    out.full.auto = o.full.auto == null ? DEF.full.auto : !!o.full.auto;

    out.lock.wall = str(o.lock.wall, DEF.lock.wall);
    out.lock.custom = str(o.lock.custom, '');
    out.lock.lightText = !!o.lock.lightText;
    out.lock.dim = num(o.lock.dim, DEF.lock.dim, 0, 70);
    out.lock.blur = num(o.lock.blur, DEF.lock.blur, 0, 16);
    out.lock.font = o.lock.font === 'serif' ? 'serif' : (o.lock.font === 'mono' ? 'mono' : 'sans');
    out.lock.size = num(o.lock.size, DEF.lock.size, 52, 108);
    out.lock.date = o.lock.date == null ? true : !!o.lock.date;
    out.lock.quote = str(o.lock.quote, '');
    out.lock.name = str(o.lock.name, '');
    out.lock.notif = o.lock.notif == null ? true : !!o.lock.notif;
    out.lock.quick = o.lock.quick == null ? true : !!o.lock.quick;
    const lkQuick = ['camera', 'album', 'chat', 'sms', 'none'];
    out.lock.quickL = lkQuick.indexOf(o.lock.quickL) >= 0 ? o.lock.quickL : DEF.lock.quickL;
    out.lock.quickR = lkQuick.indexOf(o.lock.quickR) >= 0 ? o.lock.quickR : DEF.lock.quickR;
    out.lock.pass = /^\d{4}$/.test(String(o.lock.pass || '')) ? String(o.lock.pass) : '';
    out.lock.uiV2 = o.lock.uiV2 === true;
    /* 旧版默认左对齐衬线 76px 看起来像海报不是手机；旧档一次性迁到居中系统字 80px */
    if (!out.lock.uiV2) {
      if (o.lock.font == null || o.lock.font === 'serif') out.lock.font = 'sans';
      if (o.lock.size == null || +o.lock.size === 76) out.lock.size = DEF.lock.size;
      out.lock.uiV2 = true;
    }

    out.perf.on = o.perf && o.perf.on === false ? false : true;
    out.perf.tipShown = !!(o.perf && o.perf.tipShown);
    out.perf.autoLow = !!(o.perf && o.perf.autoLow);
    out.perf.autoAt = Number(o.perf && o.perf.autoAt) || 0;
    out.ctrl.order = idList(o.ctrl.order);
    out.ctrl.hidden = idList(o.ctrl.hidden);
    out.diag.errors = Array.isArray(o.diag.errors) ? o.diag.errors.slice(0, 20).filter(Boolean) : [];
    return out;
  }
  let S = load();

  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    /* 定时任务 / 错误诊断安排写盘时可能处在 quiet 作用域里；真正落盘在
       60ms 后，quiet 已经退出，所以把「这次要静音」记在闭包里带过去。 */
    const quiet = !!(Y.util && Y.util.isQuiet && Y.util.isQuiet());
    saveTimer = setTimeout(function () {
      const write = function () {
        try {
          if (Y.store && Y.store.saveRaw) { Y.store.saveRaw(KEY, S); return; }
          localStorage.setItem(KEY, JSON.stringify(S));
        } catch (e) { if (Y.util && Y.util.saveFail) Y.util.saveFail(); }
      };
      if (quiet && Y.util && Y.util.quiet) Y.util.quiet(write);
      else write();
    }, 60);
  }
  function saveNow() {
    clearTimeout(saveTimer);
    try {
      if (Y.store && Y.store.saveRaw) Y.store.saveRaw(KEY, S);
      else localStorage.setItem(KEY, JSON.stringify(S));
    } catch (e) { if (Y.util && Y.util.saveFail) Y.util.saveFail(); }
    /* 同源聊天 / 手机 iframe 里挂着的常驻播放键随开关即时重扫（storage 事件之外再补一发） */
    try {
      (function walk(doc, depth) {
        if (!doc || depth > 2) return;
        Array.prototype.forEach.call(doc.querySelectorAll('iframe'), function (f) {
          try {
            if (f.contentWindow) f.contentWindow.postMessage({ type: 'yanio:system' }, '*');
            if (f.contentDocument) walk(f.contentDocument, depth + 1);
          } catch (e) {}
        });
      })(document, 0);
    } catch (e) {}
  }

  function media() { return Y.store && Y.store.media; }
  function mediaSrc(ref) {
    const M = media();
    try { return M && ref ? M.src(ref) : ''; } catch (e) { return ''; }
  }
  function toast(msg, ms) { if (H.toast) H.toast(msg, ms); }
  function pad(n) { return String(n).padStart(2, '0'); }

  function evCfg(key) {
    const e = (S.sound.ev && S.sound.ev[key]) || {};
    const d = DEF.sound.ev[key] || DEF.sound.ev.chatMsg;
    return {
      on: e.on == null ? d.on : !!e.on,
      preset: str(e.preset, d.preset),
      custom: str(e.custom, '')
    };
  }
  /* 没有任何事件再引用时，把音频从 IndexedDB 里删掉，别越存越多；
     旧 partnerMsg 迁过来的音频可能被多个事件共用，还有人用就保留 */
  function pruneEvCustom(ref) {
    if (!ref) return;
    const still = Object.keys(S.sound.ev || {}).some(function (k) {
      return S.sound.ev[k] && S.sound.ev[k].custom === ref;
    });
    if (still) return;
    try {
      const M = media();
      if (M && M.remove) M.remove(M.nameFrom ? M.nameFrom(ref) : ref);
    } catch (e) {}
  }
  function dropEvCustom(key) {
    const old = S.sound.ev[key] && S.sound.ev[key].custom;
    if (!old) return;
    S.sound.ev[key].custom = '';
    pruneEvCustom(old);
  }
  /* 把聊天那一套音色（含自定义音频）复制给短信 / 动态私信 / 动态互动 */
  function copyChatSoundEv() {
    const src = evCfg('chatMsg');
    const olds = [];
    INCOMING_EV.forEach(function (k) {
      if (k === 'chatMsg') return;
      if (!S.sound.ev[k]) S.sound.ev[k] = {};
      olds.push(S.sound.ev[k].custom || '');
      S.sound.ev[k].on = src.on;
      S.sound.ev[k].preset = src.preset;
      S.sound.ev[k].custom = src.custom;
    });
    olds.forEach(pruneEvCustom);
  }
  /* 恢复音效页提示音默认值（不动总开关、音量和来电铃声） */
  function resetSoundEv() {
    const next = defSoundEv();
    const olds = [];
    Object.keys(S.sound.ev || {}).forEach(function (k) {
      if (EV_BY_KEY[k] && EV_BY_KEY[k].group === 'ring') {
        next[k] = S.sound.ev[k];
        return;
      }
      olds.push(S.sound.ev[k] && S.sound.ev[k].custom);
    });
    S.sound.ev = next;
    olds.forEach(pruneEvCustom);
  }
  function presetName(id) { return PRESET_NAME[id] || id || '默认'; }
  function ringShort() {
    const c = evCfg('call');
    return c.custom ? '我的铃声' : presetName(c.preset);
  }
  /* 音色只显示「默认 / 自己的 id」，不再有预设名可对 */
  function voiceShort(id) {
    const v = String(id || '').trim();
    if (!v) return '默认';
    return v === MM_DEF_VOICE ? '默认' : '自定义';
  }
  function permText() {
    if (!('Notification' in window)) return '不支持';
    const p = Notification.permission;
    return p === 'granted' ? '已允许' : p === 'denied' ? '已拒绝' : '未授权';
  }
  function elapsedText(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    if (s < 3600) return pad(Math.floor(s / 60)) + ':' + pad(s % 60);
    return Math.floor(s / 3600) + ':' + pad(Math.floor(s % 3600 / 60)) + ':' + pad(s % 60);
  }
  function keepElapsed() {
    if (!S.keep.on) return '';
    /* 当前音频时钟还没落进 kaMs 的那一小段也实时算上，不再用墙钟估算 */
    return elapsedText(kaMs + kaClockPending());
  }
  function keepDayStart(now) {
    const d = new Date(now || Date.now());
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function keepDayEnd(dayStart) {
    const d = new Date(dayStart);
    d.setDate(d.getDate() + 1);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function keepDayKey(ts) {
    const d = new Date(Number(ts) || Date.now());
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  /* 只保留今天和昨天的时段：更早的明细对“看当天”没有用，加载 / 写入时清掉省空间 */
  function keepSegFloor(now) {
    const d = new Date(keepDayStart(now));
    d.setDate(d.getDate() - 1);
    return d.getTime();
  }
  function keepClockText(ts, withSec) {
    const d = new Date(ts);
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + (withSec ? (':' + pad(d.getSeconds())) : '');
  }
  function keepDurText(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    if (sec < 60) return sec + ' 秒';
    if (sec < 3600) return Math.floor(sec / 60) + ' 分' + (sec % 60 ? (' ' + (sec % 60) + ' 秒') : '');
    return Math.floor(sec / 3600) + ' 小时 ' + Math.floor(sec % 3600 / 60) + ' 分';
  }
  /* 控制中心格子用的短时长：小时:分:秒，放不下太多字 */
  function keepCompactDur(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor(sec % 3600 / 60);
    const ss = sec % 60;
    if (h) return h + ':' + pad(m) + ':' + pad(ss);
    if (m) return m + ':' + pad(ss);
    return '0:' + pad(ss);
  }
  function keepRangeLabel(g, live, withSec) {
    const s = g.s, e = live ? Date.now() : g.e;
    const sameMin = Math.floor(s / 60000) === Math.floor(e / 60000);
    const sec = !!withSec || sameMin;
    return keepClockText(s, sec) + '–' + (live ? '现在' : keepClockText(e, sec));
  }
  function keepModeTag(m) {
    if (m === 'bg') return '优先';
    if (m === 'auto') return '自动';
    return '混音';
  }
  function keepModeShort(m) {
    if (m === 'bg') return '后台优先';
    if (m === 'auto') return '自动';
    return '混音优先';
  }
  /* 任意一段 [from, to) 内的真实保活时段：按区间裁切、按前后台与模式分段、合并重叠。
     连续段 runs 忽略前后台 / 模式切换，只按音频有没有真的断开合并。 */
  function keepRangeInfo(from, to, now) {
    now = Number(now) || Date.now();
    from = Number(from) || 0;
    to = Math.min(Number(to) || now, now);
    const raw = [];
    (S.keep.segs || []).forEach(function (g) {
      if (!g) return;
      const s0 = Number(g.s);
      if (!isFinite(s0)) return;
      const live = !!g.o;
      let e0 = live ? now : Number(g.e);
      if (!isFinite(e0) || e0 < s0) e0 = s0;
      if (e0 - s0 > KA_SEG_MAX_SPAN) e0 = s0 + KA_SEG_MAX_SPAN;
      if (e0 <= from || s0 >= to) return;
      const cs = Math.max(s0, from), ce = Math.min(e0, to);
      if (ce <= cs) return;
      raw.push({
        s: cs, e: ce,
        live: live && ce >= now - 500,
        b: g.b === 0 ? 0 : 1,
        m: (g.m === 'bg' || g.m === 'auto') ? g.m : 'mix'
      });
    });
    raw.sort(function (a, b) { return a.s - b.s; });
    const segs = [];
    raw.forEach(function (g) {
      const last = segs[segs.length - 1];
      if (last && last.b === g.b && last.m === g.m && g.s <= last.e + 1000) {
        if (g.e > last.e) last.e = g.e;
        if (g.live) last.live = true;
      } else segs.push({ s: g.s, e: g.e, live: g.live, b: g.b, m: g.m });
    });
    const runs = [];
    segs.forEach(function (g) {
      const last = runs[runs.length - 1];
      if (last && g.s <= last.e + 2000) {
        if (g.e > last.e) last.e = g.e;
        if (g.live) last.live = true;
      } else runs.push({ s: g.s, e: g.e, live: g.live });
    });
    let total = 0, bg = 0, fg = 0, longest = 0;
    const modes = { mix: 0, bg: 0, auto: 0 };
    segs.forEach(function (g) {
      const d = Math.max(0, g.e - g.s);
      total += d;
      if (g.b) bg += d; else fg += d;
      if (modes[g.m] != null) modes[g.m] += d;
    });
    runs.forEach(function (r) {
      const d = Math.max(0, r.e - r.s);
      if (d > longest) longest = d;
    });
    return {
      total: total, bg: bg, fg: fg, modes: modes, longest: longest,
      breaks: Math.max(0, runs.length - 1), runs: runs,
      segs: segs, from: from, to: to
    };
  }
  function keepTodayInfo(now) {
    now = Number(now) || Date.now();
    const ds = keepDayStart(now);
    return keepRangeInfo(ds, keepDayEnd(ds), now);
  }
  function keepTodayShort() {
    return keepCompactDur(keepTodayInfo().total);
  }
  function keepTodaySegsText(info) {
    info = info || keepTodayInfo();
    if (!info.segs.length) return '今天还没有保活时段';
    const list = info.segs.slice(-6);
    const parts = list.map(function (g) { return (g.b ? '' : '前台 ') + keepRangeLabel(g, g.live); });
    return (info.segs.length > list.length ? '…、' : '') + parts.join('、');
  }
  function keepTodayBadge() {
    return keepDurText(keepTodayInfo().total);
  }
  function keepTodayDesc() {
    return keepTodaySegsText(keepTodayInfo());
  }
  function keepLiveSeg(info) {
    for (let i = 0; i < info.segs.length; i++) {
      if (info.segs[i].live) return info.segs[i];
    }
    return null;
  }
  function keepSegDetail(g, live) {
    const e = live ? Date.now() : g.e;
    return (g.b ? '后台' : '前台') + ' · ' + keepModeShort(g.m) + ' · ' +
      keepClockText(g.s, true) + '–' + (live ? '现在' : keepClockText(e, true)) + ' · ' + keepDurText(e - g.s);
  }
  function keepMarkBreak(at, reason) {
    if (!S.keep) return;
    S.keep.lastBreakAt = Math.round(Number(at) || Date.now());
    S.keep.lastBreakReason = String(reason || '保活中断').slice(0, 60);
  }
  let keepLastDayKey = '';
  function keepCheckDayRollover(now) {
    const key = keepDayKey(now);
    if (!keepLastDayKey) { keepLastDayKey = key; return false; }
    if (key === keepLastDayKey) return false;
    keepLastDayKey = key;
    return true;
  }
  function keepBreakTodayText(ds) {
    const lbAt = Number(S.keep.lastBreakAt) || 0;
    if (lbAt && keepDayStart(lbAt) === ds) {
      return keepClockText(lbAt, true) + ' · ' + (S.keep.lastBreakReason || '保活中断');
    }
    return '今日暂无中断';
  }
  function keepNowStateHtml(info, now) {
    const live = keepLiveSeg(info);
    if (live) return '正在保活 · 已持续 ' + keepDurText(live.e - live.s) + ' · 始于 ' + keepClockText(live.s, true);
    if (!S.keep.on) return '后台保活未开启';
    const st = keepState();
    if (st.fgSilent && !document.hidden) return '前台省电待命 · 切到后台自动开始保活';
    if (st.audio) return '正在保活 · 正在记录当前时段';
    return '当前未在保活 · 等待音频恢复';
  }
  function keepTodayReport(now) {
    now = Number(now) || Date.now();
    const info = keepTodayInfo(now);
    const ds = keepDayStart(now);
    const lines = [];
    lines.push('今日保活统计 · ' + keepDayKey(now));
    lines.push('总时长：' + keepDurText(info.total));
    lines.push('后台：' + keepDurText(info.bg) + ' · 前台：' + keepDurText(info.fg));
    lines.push('最长连续：' + keepDurText(info.longest) + ' · 连续段：' + info.runs.length + ' · 中断：' + info.breaks + ' 次');
    lines.push('模式：混音优先 ' + keepDurText(info.modes.mix) + ' / 后台优先 ' + keepDurText(info.modes.bg) + ' / 自动 ' + keepDurText(info.modes.auto));
    lines.push('首次开始：' + (info.runs.length ? keepClockText(info.runs[0].s, true) : '—'));
    lines.push('最近中断：' + keepBreakTodayText(ds));
    lines.push('时段：');
    if (!info.segs.length) lines.push('（今天还没有保活时段）');
    else info.segs.forEach(function (g, i) { lines.push((i + 1) + '. ' + keepSegDetail(g, g.live)); });
    return lines.join('\n');
  }
  function keepTimelineSig() {
    const list = (S.keep.segs || []).map(function (g) {
      if (!g) return '';
      return (g.s || 0) + '-' + (g.o ? 'o' : (g.e || 0)) + '-' + (g.b === 0 ? 0 : 1) + '-' + (g.m || 'mix');
    }).join('|');
    return keepDayKey(Date.now()) + '#' + list + '#' +
      (Number(S.keep.lastBreakAt) || 0) + ':' + String(S.keep.lastBreakReason || '') + '#' + (S.keep.on ? 1 : 0);
  }
  function keepTimelineHtml(now) {
    now = Number(now) || Date.now();
    const ds = keepDayStart(now);
    const de = keepDayEnd(ds);
    const info = keepRangeInfo(ds, de, now);
    const dayMs = Math.max(1, de - ds);
    const live = keepLiveSeg(info);
    const bars = info.segs.map(function (g) {
      const left = Math.max(0, Math.min(100, (g.s - ds) / dayMs * 100));
      const width = Math.max(0.35, Math.min(100 - left, (g.e - g.s) / dayMs * 100));
      return '<i class="keep-tl-seg' + (g.live ? ' live' : '') + (g.b ? '' : ' fg') + '" style="left:' + left.toFixed(3) + '%;width:' + width.toFixed(3) + '%"></i>';
    }).join('');
    const nowLeft = Math.max(0, Math.min(100, (now - ds) / dayMs * 100));
    const rows = info.segs.length ? info.segs.map(function (g) {
      return '<div class="keep-tl-row' + (g.live ? ' live' : '') + '" data-keep-row data-s="' + g.s + '" data-e="' + (g.live ? '' : g.e) + '" data-b="' + (g.b ? 1 : 0) + '" data-m="' + esc(g.m) + '" title="' + esc(keepSegDetail(g, g.live)) + '">' +
        '<i class="keep-tl-dot' + (g.live ? ' live' : '') + (g.b ? '' : ' fg') + '"></i>' +
        '<span class="keep-tl-tag ' + (g.b ? 'bg' : 'fg') + '">' + (g.b ? '后台' : '前台') + '</span>' +
        '<span class="keep-tl-mode">' + esc(keepModeTag(g.m)) + '</span>' +
        '<span class="keep-tl-time"' + (g.live ? ' data-keep-live-range' : '') + '>' + esc(keepRangeLabel(g, g.live, true)) + '</span>' +
        '<span class="keep-tl-dur"' + (g.live ? ' data-keep-live-dur' : '') + '>' + esc(keepDurText(g.e - g.s)) + '</span>' +
      '</div>';
    }).join('') : '<p class="keep-tl-empty">今天还没有保活时段</p>';
    const modeParts = [];
    ['mix', 'bg', 'auto'].forEach(function (k) {
      if (info.modes[k] > 0) modeParts.push(keepModeShort(k) + ' ' + keepDurText(info.modes[k]));
    });
    const elapsedDay = Math.max(1, now - ds);
    const pct = Math.max(0, Math.min(100, Math.round(info.total / elapsedDay * 100)));
    const sum = '<div class="keep-tl-sum">' +
      '<span><em>今日总时长</em><b data-keep-stat="total">' + esc(keepDurText(info.total)) + '</b></span>' +
      '<span><em>后台</em><b data-keep-stat="bg">' + esc(keepDurText(info.bg)) + '</b></span>' +
      '<span><em>前台</em><b data-keep-stat="fg">' + esc(keepDurText(info.fg)) + '</b></span>' +
      '<span><em>最长连续</em><b data-keep-stat="longest">' + esc(keepDurText(info.longest)) + '</b></span>' +
      '<span><em>连续段</em><b data-keep-stat="runs">' + info.runs.length + ' 段</b></span>' +
      '<span><em>中断</em><b data-keep-stat="breaks">' + info.breaks + ' 次</b></span>' +
    '</div>' +
    '<div class="keep-tl-modes" data-keep-modes>' + (modeParts.length ? '模式：' + esc(modeParts.join(' · ')) : '模式：—') + '</div>' +
    '<div class="keep-tl-meta">' +
      '<span>首次开始 <b>' + esc(info.runs.length ? keepClockText(info.runs[0].s, true) : '—') + '</b></span>' +
      '<span>最近中断 <b>' + esc(keepBreakTodayText(ds)) + '</b></span>' +
      '<span>占今日已过 <b data-keep-stat="pct">' + pct + '%</b></span>' +
    '</div>';
    return '<div class="keep-tl">' +
      '<div class="keep-tl-now' + (live ? ' on' : '') + '" data-keep-now>' + esc(keepNowStateHtml(info, now)) + '</div>' +
      '<div class="keep-tl-dayhead"><b>今天</b><span>' + esc(keepDayKey(ds)) + '</span>' +
        '<em data-keep-daystate>' + (live ? '保活中' : '今日统计') + '</em></div>' +
      '<div class="keep-tl-bar" aria-hidden="true">' + bars +
        '<i class="keep-tl-nowline" data-keep-nowline style="left:' + nowLeft.toFixed(3) + '%"></i></div>' +
      '<div class="keep-tl-ticks" aria-hidden="true"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>' +
      sum + rows +
    '</div>';
  }
  function keepModeName(mode) {
    mode = mode || S.keep.mode;
    if (mode === 'bg') return '后台优先';
    if (mode === 'auto') return '自动';
    return '混音优先';
  }
  function keepAudioText() {
    if (S.keep.custom) return '自定义音频（音量 ' + (Number(S.keep.vol) || 0) + '% · 会占用手机音频通道）';
    if (S.keep.mode === 'bg') return '默认近无声音频（后台优先，会占用手机音频通道）';
    if (S.keep.mode === 'auto') return '默认近无声音频（自动：手机端持续保持后台音频，桌面端平时混音、挂起时临时切后台优先）';
    return '默认近无声音频（混音优先，不抢别的 App 声音）';
  }
  function keepModeDesc() {
    if (S.keep.mode === 'bg') return '后台优先（playback，锁屏更稳，可能暂停其他 App 声音）';
    if (S.keep.mode === 'auto') return isPhoneUA()
      ? '自动（手机端：始终保持后台音频通道，切后台无需重新起播；桌面端：平时混音优先，挂起时临时切后台优先）'
      : '自动（平时混音优先；后台被挂起时临时切到后台优先，回前台降回混音优先）';
    return '混音优先（不抢其他 App 声音，iPhone 锁屏后可能被挂起）';
  }
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }

  /* ================= 夜间模式 ================= */
  let nightEl = null;
  function applyNight() {
    const on = !!S.night.on;
    const a = Math.max(10, Math.min(70, Number(S.night.level) || 34)) / 100;
    document.documentElement.style.setProperty('--night-a', a);
    document.documentElement.classList.toggle('night', on);
    document.body.classList.toggle('night', on);
    try { document.documentElement.style.colorScheme = on ? 'dark' : 'light'; } catch (e) {}
    if (!nightEl) {
      nightEl = document.createElement('div');
      nightEl.className = 'night-veil';
      nightEl.setAttribute('aria-hidden', 'true');
      document.body.appendChild(nightEl);
    }
    nightEl.classList.toggle('on', on);
    /* 聊天 / 手机是 iframe：除了 storage 事件，再推一条 postMessage，切得快一帧 */
    ['chat-frame', 'phone-frame'].forEach(function (id) {
      const f = document.getElementById(id);
      if (!f || !f.contentWindow) return;
      try { f.contentWindow.postMessage({ type: 'yanio:night', on: on }, '*'); } catch (e) {}
    });
  }
  function nightLabel() {
    if (!S.night.on) return '未开启';
    const lv = S.night.level >= 50 ? '深' : S.night.level >= 32 ? '中' : '轻';
    return '已开启 · ' + lv;
  }
  /* ---------------- 流畅模式（默认开，可关；三档：low / mid / high） ----------------
     静态档由 YanioPerfDetect.deviceTier() 统一给出：
       · low  旧 iOS（<16）/ 2G·省流量 / 减少动效 / 低配；或运行掉帧、低电量自适应
       · mid  iOS 16+ 与 4 核 / 4GB 级安卓：只砍重特效（纸面颗粒 / 雪迹 SVG 滤镜 /
              毛玻璃 / 阴影与滤镜动画 / will-change），保留常规动效与外观
       · high 其余设备：只做离屏页优化与缓存
     运行期掉帧自适应会持久化到 S.perf.autoLow，下次启动首帧直接按低档生效；
     iframe 内采样到的掉帧会 postMessage 回顶层（yanio:perf-lag）。 */
  let perfAdaptiveLow = !!(S && S.perf && S.perf.autoLow);
  let perfBatteryLow = false;
  let perfAdaptiveStarted = false;
  let perfSampling = false;
  function perfDeviceTier() {
    if (perfBatteryLow || perfAdaptiveLow) return 'low';
    try {
      const D = window.YanioPerfDetect;
      if (D && typeof D.deviceTier === 'function') return D.deviceTier();
    } catch (e) {}
    try {
      if (window.__yanioPerfLite === true) return 'low';
      if (window.__yanioPerfLite === false) return 'high';
    } catch (e) {}
    return 'high';
  }
  function perfDeviceLow() { return perfDeviceTier() === 'low'; }
  function perfDeviceMid() { return perfDeviceTier() === 'mid'; }
  function perfOn() { return !(S && S.perf && S.perf.on === false); }
  function perfEffectiveTier() { return perfOn() ? perfDeviceTier() : 'high'; }
  function applyPerfMode() {
    const on = perfOn();
    const tier = on ? perfDeviceTier() : 'high';
    const lite = tier === 'low';
    const mid = tier === 'low' || tier === 'mid';
    try { window.__yanioPerfOn = on; } catch (e) {}
    try { window.__yanioPerfTier = tier; } catch (e) {}
    try { window.__yanioPerfLiteActive = lite; } catch (e) {}
    try {
      document.documentElement.classList.toggle('perf-lite', lite);
      document.documentElement.classList.toggle('perf-mid', mid);
    } catch (e) {}
    /* 聊天 / 手机是独立 iframe：把档位同步进去（和夜间模式同款 postMessage；
       新文档首帧也会自己读 yanio.system.v1；嵌套 iframe 一并转发） */
    try {
      (function walk(doc, depth) {
        if (!doc || depth > 3) return;
        Array.prototype.forEach.call(doc.querySelectorAll('iframe'), function (f) {
          try {
            if (f.contentWindow) f.contentWindow.postMessage({ type: 'yanio:perf', lite: lite, mid: mid, on: on, low: lite, tier: tier }, '*');
            if (f.contentDocument) walk(f.contentDocument, depth + 1);
          } catch (e) {}
        });
      })(document, 0);
    } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('yanio:perf-changed', { detail: { on: on, low: lite, mid: mid, tier: tier } })); } catch (e) {}
  }
  function markPerfAdaptiveLow(source) {
    if (!perfOn() || perfAdaptiveLow) return;
    perfAdaptiveLow = true;
    try { window.__yanioLagAt = Date.now(); } catch (e) {}
    /* 持久化：下次启动首帧直接按低档处理，不用每次重新等采样 */
    try {
      if (S && S.perf && S.perf.autoLow !== true) {
        S.perf.autoLow = true;
        S.perf.autoAt = Date.now();
        saveNow();
      }
    } catch (e) {}
    applyPerfMode();
    try { window.dispatchEvent(new CustomEvent('yanio-lag', { detail: { source: source || 'sample' } })); } catch (e) {}
  }
  /* 运行时掉帧自适应：静态 UA 判不出来（例如 2–4 核安卓 / iOS 16+ 老机型 / 某个页面特别重）时，
     首屏稳定后与交互期（点击 / 滚动 / 翻页 / 滚轮，节流 4 秒）各抽测 30 帧；
     平均帧间隔 > 26ms 或 90% 帧 > 48ms 就按低配精简并持久化。
     长任务（PerformanceObserver longtask > 220ms）与 iframe 内回报同样会触发；
     首屏加载超过 5 秒时阈值收紧到 22ms / 42ms。采样只是一圈 rAF，不读布局；隐藏时不采。 */
  function watchPerfAdaptive() {
    if (perfAdaptiveStarted || !perfOn()) return;
    if (perfAdaptiveLow || perfDeviceLow()) { perfAdaptiveStarted = true; return; }
    try {
      if (window.__yanioPerfLite === false) return;
    } catch (e) {}
    perfAdaptiveStarted = true;
    function bootSlow() {
      try {
        let ms = 0;
        if (performance.getEntriesByType) {
          const nav = performance.getEntriesByType('navigation')[0];
          if (nav && nav.loadEventEnd) ms = nav.loadEventEnd - (nav.startTime || 0);
        }
        if (!ms) {
          const t = performance.timing;
          if (t && t.loadEventEnd && t.navigationStart) ms = t.loadEventEnd - t.navigationStart;
        }
        return ms > 5000;
      } catch (e) { return false; }
    }
    function judge(avg, p90, source) {
      if (!perfOn() || perfAdaptiveLow) return;
      const slow = bootSlow();
      const avgLim = slow ? 22 : 26;
      const p90Lim = slow ? 42 : 48;
      if (avg > avgLim || p90 > p90Lim) markPerfAdaptiveLow(source);
    }
    function runSample(delay, source) {
      if (perfSampling || !perfOn() || perfAdaptiveLow) return;
      perfSampling = true;
      setTimeout(function () {
        if (document.hidden || !perfOn() || perfAdaptiveLow) { perfSampling = false; return; }
        const frames = [];
        let last = 0, count = 0;
        const tick = function (ts) {
          if (last) frames.push(ts - last);
          last = ts;
          count++;
          if (count < 30) { try { requestAnimationFrame(tick); } catch (e) { perfSampling = false; } return; }
          perfSampling = false;
          const ok = frames.filter(function (d) { return d > 0 && d < 400; });
          if (ok.length < 12) return;
          let sum = 0;
          ok.forEach(function (d) { sum += d; });
          const avg = sum / ok.length;
          const sorted = ok.slice().sort(function (a, b) { return a - b; });
          const p90 = sorted[Math.floor(sorted.length * 0.9)] || avg;
          judge(avg, p90, source);
        };
        try { requestAnimationFrame(tick); } catch (e) { perfSampling = false; }
      }, delay || 0);
    }
    /* 首屏后采样 */
    setTimeout(function () {
      if (!perfOn() || perfAdaptiveLow) return;
      if (document.hidden) {
        try {
          document.addEventListener('visibilitychange', function onVis() {
            if (document.hidden) return;
            document.removeEventListener('visibilitychange', onVis);
            runSample(400, 'boot');
          });
        } catch (e) {}
        return;
      }
      runSample(0, 'boot');
    }, 1800);
    /* 交互期采样：点击 / 滚动 / 翻页后抽测（节流，隐藏时不采） */
    let lastInteractAt = 0;
    function onInteract(source) {
      if (!perfOn() || perfAdaptiveLow) return;
      const now = Date.now();
      if (now - lastInteractAt < 4000) return;
      lastInteractAt = now;
      runSample(120, source);
    }
    try {
      ['pointerdown', 'touchstart', 'wheel'].forEach(function (ev) {
        window.addEventListener(ev, function () { onInteract(ev); }, { passive: true, capture: true });
      });
      document.addEventListener('scroll', function () { onInteract('scroll'); }, { passive: true, capture: true });
      window.addEventListener('yanio:home-page', function () { onInteract('page'); });
    } catch (e) {}
    /* 长任务：>220ms 直接判定低配（Safari 不支持 longtask，自动忽略） */
    try {
      if (typeof PerformanceObserver === 'function') {
        const po = new PerformanceObserver(function (list) {
          if (!perfOn() || perfAdaptiveLow) return;
          const es = (list && list.getEntries) ? list.getEntries() : [];
          for (let i = 0; i < es.length; i++) {
            if (es[i] && es[i].duration > 220) { markPerfAdaptiveLow('longtask'); break; }
          }
        });
        po.observe({ entryTypes: ['longtask'] });
      }
    } catch (e) {}
  }
  /* iframe 内掉帧回报（views/chat、views/phone 的 perf 脚本采样后 postMessage 到顶层） */
  try {
    window.addEventListener('message', function (e) {
      const d = e && e.data;
      if (!d || d.type !== 'yanio:perf-lag') return;
      if (perfOn() && !perfAdaptiveLow) markPerfAdaptiveLow('iframe');
    });
  } catch (e) {}
  /* 运行时信号：省流量开关变化 / 低电量（不插电且 ≤20%）临时按低配精简，不写存储 */
  function watchPerfRuntime() {
    try {
      const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (c && typeof c.addEventListener === 'function') {
        c.addEventListener('change', function () { if (perfOn()) applyPerfMode(); });
      }
    } catch (e) {}
    const syncBat = function (b) {
      const low = !!(b && !b.charging && b.level > 0 && b.level <= 0.2);
      if (low === perfBatteryLow) return;
      perfBatteryLow = low;
      if (perfOn()) applyPerfMode();
    };
    try {
      if (typeof navigator.getBattery === 'function') {
        navigator.getBattery().then(function (b) {
          try {
            syncBat(b);
            b.addEventListener('levelchange', function () { syncBat(b); });
            b.addEventListener('chargingchange', function () { syncBat(b); });
          } catch (e) {}
        }, function () {});
      }
    } catch (e) {}
  }
  function perfHintText() {
    const on = perfOn(), tier = perfDeviceTier();
    if (tier === 'low' && on) return '检测到旧 iOS / 低配（或运行掉帧）：建议保持开启。已关闭离屏页面绘制、雪迹 SVG 重滤镜与飘雪 / 落笔动画、纸面颗粒与毛玻璃、卡片重阴影，并把雪迹 / 触碰存档解析推迟到首屏后；如果仍觉得卡，可以在「后台保活」里关掉保活。';
    if (tier === 'low' && !on) return '当前设备较旧，关闭流畅模式后会恢复完整雪迹滤镜 / 动画与全部页面绘制，可能更卡；如果出现卡顿，建议重新开启。';
    if (tier === 'mid' && on) return '当前设备（iOS / 中配安卓）已启用中档精简：关闭纸面颗粒、雪迹 SVG 重滤镜、毛玻璃、阴影 / 滤镜动画与 will-change 合成层，保留常规动效与外观；关闭流畅模式会恢复全部效果。';
    if (tier === 'mid' && !on) return '已关闭流畅模式：恢复完整雪迹滤镜、纸面颗粒与全部页面绘制；中配设备可能更卡，建议重新开启。';
    if (on) return '当前设备（桌面 / 高配）通常不会卡：流畅模式只做离屏页面优化与缓存，不会关闭雪迹滤镜、飘雪动画或向日葵摆动。如果想恢复全部页面绘制，或怀疑离屏优化有兼容问题，可以关闭。';
    return '已关闭流畅模式：恢复全部页面绘制；旧 iOS 设备上的完整雪迹滤镜 / 动画也会全部恢复。如果之后觉得卡顿，可以重新开启。';
  }
  function keepAdviceText() {
    if (!S.keep.on) return '';
    return perfDeviceLow()
      ? '旧系统 / 低配设备长时间开保活会更耗电、占用音频通道；不需要锁屏收消息时可以关掉。'
      : '保活会在后台持续播放近无声音频、占用一个音频通道；不需要锁屏保活时可以随时关闭。';
  }
  function isFull() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }
  /* 真全屏：全屏 API 或独立应用以 fullscreen 方式运行。standalone（添加到主屏）不算——
     系统原生状态栏仍会显示，此时非桌面页不能重复画模拟状态栏（样式见 panel.css）。 */
  function isRealFs() {
    if (isFull()) return true;
    try { return !!(window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches); } catch (e) { return false; }
  }
  function syncRealFs() {
    document.documentElement.classList.toggle('real-fs', isRealFs());
  }
  syncRealFs();
  try {
    const fsMq = window.matchMedia && window.matchMedia('(display-mode: fullscreen)');
    if (fsMq && fsMq.addEventListener) fsMq.addEventListener('change', syncRealFs);
    else if (fsMq && fsMq.addListener) fsMq.addListener(syncRealFs);
  } catch (e) {}

  /* ================= 夜间免打扰（23:00–07:00） ================= */
  const NIGHT_FROM = 23, NIGHT_TO = 7, ASK_GRACE = 2;
  function nightWindow(d) {
    const h = (d ? new Date(d) : new Date()).getHours();
    return h >= NIGHT_FROM || h < NIGHT_TO;
  }
  function nightAskWindow(d) {
    const h = (d ? new Date(d) : new Date()).getHours();
    return h >= NIGHT_FROM || h < ASK_GRACE;
  }
  function nightKey(d) {
    let t = d ? new Date(d) : new Date();
    if (t.getHours() < NIGHT_TO) t = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1);
    return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate();
  }
  function dndActive() {
    if (S.dnd.on) return true;
    return !!(S.dnd.nightOn && nightWindow());
  }
  function dndLabel() {
    if (S.dnd.on) return '已开启（手动）';
    if (S.dnd.nightOn && nightWindow()) return '夜间生效中';
    if (S.dnd.mode === 'off') return '未开启';
    return S.dnd.mode === 'auto' ? '未开启 · 夜里自动' : '未开启 · 夜里问';
  }
  function nightModeText() {
    if (S.dnd.mode === 'auto') return '到点自动开';
    if (S.dnd.mode === 'off') return '不用了';
    return '每晚问我';
  }
  function dndTick() {
    if (Y.util && Y.util.quiet) Y.util.quiet(dndTickBody);
    else dndTickBody();
  }
  function dndTickBody() {
    if (!nightWindow()) {
      if (S.dnd.nightOn && S.dnd.by !== 'manual') {
        S.dnd.nightOn = false;
        S.dnd.by = '';
        saveNow();
        paintGrid();
      }
      return;
    }
    if (S.dnd.on || S.dnd.nightOn) return;
    if (S.dnd.mode === 'off') return;
    if (S.dnd.mode === 'auto') {
      S.dnd.nightOn = true;
      S.dnd.by = 'auto';
      saveNow();
      paintGrid();
      return;
    }
    if (S.dnd.mode === 'ask' && nightAskWindow() && S.dnd.askedDay !== nightKey() && !document.hidden) {
      if (showDndAsk()) {
        S.dnd.askedDay = nightKey();
        saveNow();
      }
    }
  }
  /* 返回 true 表示弹窗确实建出来了；已有别的 .ctrl-ask 时返回 false，让调用方下次再问 */
  function showDndAsk() {
    if (document.querySelector('.ctrl-ask')) return false;
    const inNight = nightWindow();
    const box = document.createElement('div');
    box.className = 'ctrl-ask';
    box.innerHTML =
      '<div class="ctrl-ask-scrim" data-ask="later"></div>' +
      '<div class="ctrl-ask-card" role="dialog" aria-modal="true" aria-label="夜间免打扰">' +
        '<b>夜里免打扰</b>' +
        '<p>' + (inNight
          ? ('现在夜里 ' + NIGHT_FROM + ' 点了。要不要开启夜间免打扰——到早上 ' + NIGHT_TO +
            ' 点之前，TA 不会主动发消息、也不会主动打来；早上 ' + NIGHT_TO + ' 点自动解除。')
          : ('要开启每晚 ' + NIGHT_FROM + ':00–' + pad(NIGHT_TO) + ':00 的夜间免打扰吗？这段时间 TA 不会主动发消息、也不会主动打来；早上 ' +
            NIGHT_TO + ' 点自动解除。')) + '</p>' +
        '<div class="ctrl-ask-acts">' +
          '<button type="button" data-ask="on">开启</button>' +
          '<button type="button" data-ask="later" class="ghost">今晚不用</button>' +
          '<button type="button" data-ask="never" class="ghost">别再问我</button>' +
        '</div>' +
      '</div>';
    HOME.appendChild(box);
    setTimeout(function () { box.classList.add('on'); }, 20);
    try { const first = box.querySelector('button'); if (first) first.focus({ preventScroll: true }); } catch (e) {}
    box.addEventListener('click', function (e) {
      const b = e.target.closest('[data-ask]');
      if (!b) return;
      const act = b.dataset.ask;
      if (act === 'on') {
        if (inNight) {
          S.dnd.nightOn = true;
          S.dnd.by = 'auto';
          toast('夜间免打扰已开启 · 早上 ' + NIGHT_TO + ' 点自动解除');
        } else {
          S.dnd.mode = 'auto';
          S.dnd.nightOn = false;
          S.dnd.by = '';
          toast('已设为每晚 ' + NIGHT_FROM + ':00 自动开启夜间免打扰');
        }
        saveNow();
        paintGrid();
        if (H.current === 'dnd') H.openApp('dnd');
      } else if (act === 'never') {
        S.dnd.mode = 'off';
        S.dnd.nightOn = false;
        S.dnd.by = '';
        saveNow();
        paintGrid();
        toast('以后不再问了');
      } else {
        S.dnd.askedDay = nightKey();
        saveNow();
      }
      box.classList.remove('on');
      setTimeout(function () { box.remove(); }, 220);
    });
    return true;
  }

  /* 全屏提示弹窗：进入全屏后讲清浏览器限制。
     · 切后台会自动退出全屏、系统状态栏跟着回来 —— 浏览器限制；
     · 长期全屏要走「添加到主屏幕」。可选「不再提醒」持久记住。 */
  /* 手机端权限允许后引导开启后台保活（只弹一次，可点以后再说） */
  function showKeepGuide(force) {
    if (!isPhoneUA() || S.keep.on || !S.notify.on) return;
    if (document.querySelector('.ctrl-ask')) return;
    if (!force && S.notify.keepGuideOff === true) return;
    const box = document.createElement('div');
    box.className = 'ctrl-ask';
    box.innerHTML =
      '<div class="ctrl-ask-scrim" data-kask="later"></div>' +
      '<div class="ctrl-ask-card" role="dialog" aria-modal="true" aria-label="开启后台保活">' +
        '<b>还差一步：开启后台保活</b>' +
        '<p>通知权限已经允许了，但手机锁屏或切到后台后，系统通常很快会冻结网页。不开保活时页面不会再生成新消息，系统通知也就弹不出来。</p>' +
        '<p>开启后会在后台循环播放一段近乎无声的音频，提高页面存活率；更耗一点电，但锁屏通知才能稳定弹。</p>' +
        '<div class="ctrl-ask-acts">' +
          '<button type="button" data-kask="off" class="ghost">以后再说</button>' +
          '<button type="button" data-kask="ok">开启后台保活</button>' +
        '</div>' +
      '</div>';
    HOME.appendChild(box);
    setTimeout(function () { box.classList.add('on'); }, 20);
    box.addEventListener('click', function (e) {
      const b = e.target.closest('[data-kask]');
      if (!b) return;
      const act = b.dataset.kask;
      if (act === 'ok') {
        keepToggle(true);
        const pr = deviceProfile();
        if (S.keep.mode !== pr.keepModeRecommended) {
          S.keep.mode = pr.keepModeRecommended;
          saveNow();
          if (S.keep.on) kaSync();
        }
        paintGrid();
        announceNotifyHealth();
        toast('已开启后台保活，锁屏后也会尽量继续收消息');
      } else if (act === 'off') {
        S.notify.keepGuideOff = true;
        saveNow();
      }
      box.classList.remove('on');
      setTimeout(function () { box.remove(); }, 220);
    });
  }
  function showFullTip(force) {
    if ((!force && S.full.tipOff) || document.querySelector('.ctrl-ask')) return;
    const box = document.createElement('div');
    box.className = 'ctrl-ask';
    box.innerHTML =
      '<div class="ctrl-ask-scrim" data-fask="ok"></div>' +
      '<div class="ctrl-ask-card" role="dialog" aria-modal="true" aria-label="全屏模式提示">' +
        '<b>已进入全屏</b>' +
        '<p>注意：把浏览器切到后台会<b style="color:#e5484d">自动退出全屏模式</b>，手机系统自带的顶部栏（状态栏）也会跟着回来——这是<b style="color:#e5484d">浏览器的限制</b>而非网站的问题。</p>' +
        '<p>想长期使用全屏模式：把本网页「添加到主屏幕」，之后从桌面图标打开，就是不带地址栏的独立全屏应用。</p>' +
        '<p class="ctrl-ask-hint">' + (S.full.tipOff
          ? '长按控制中心的「全屏模式」可随时再次打开本提示。'
          : '点「不再提醒」后，长按控制中心的「全屏模式」仍可再次打开本提示。') + '</p>' +
        '<div class="ctrl-ask-acts">' +
          '<button type="button" data-fask="off" class="ghost">' + (S.full.tipOff ? '已关闭自动提醒' : '不再提醒') + '</button>' +
          '<button type="button" data-fask="ok">知道了</button>' +
        '</div>' +
      '</div>';
    HOME.appendChild(box);
    setTimeout(function () { box.classList.add('on'); }, 20);
    box.addEventListener('click', function (e) {
      const b = e.target.closest('[data-fask]');
      if (!b) return;
      if (b.dataset.fask === 'off') {
        S.full.tipOff = true;
        saveNow();
        toast('已关闭自动提醒 · 长按控制中心的「全屏模式」可再次查看');
      }
      box.classList.remove('on');
      setTimeout(function () { box.remove(); }, 220);
    });
  }

  /* ================= 声音引擎 ================= */
  let ac = null;
  function acGet() {
    if (ac && ac.state === 'closed') ac = null;
    if (!ac) {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) ac = new Ctx();
      } catch (e) { ac = null; }
    }
    const st = ac && String(ac.state || '');
    if (ac && (st === 'suspended' || st === 'interrupted')) {
      try { const p = ac.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    }
    return ac;
  }
  /* 首次手势解锁：浏览器只允许在手势里创建 / 恢复音频上下文 */
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, function () { try { acGet(); } catch (e) {} }, { once: true, capture: true });
  });

  function toneLen(preset) {
    const seq = TONE_SEQ[preset] || TONE_SEQ.ding;
    return seq.reduce(function (m, x) { return Math.max(m, x[1] + x[2]); }, 0);
  }
  function playTone(preset, mul) {
    const vol = Math.max(0, Math.min(100, S.sound.vol)) / 100;
    if (vol <= 0) return false;
    const ctx = acGet();
    if (!ctx) return false;
    const seq = TONE_SEQ[preset] || TONE_SEQ.ding;
    const master = ctx.createGain();
    master.gain.value = vol * (mul == null ? 1 : mul);
    master.connect(ctx.destination);
    /* 播完断开总线节点，长挂机反复响铃 / 连点试听不往音频图里堆死节点 */
    setTimeout(function () { try { master.disconnect(); } catch (e) {} }, Math.round((toneLen(preset) + 0.2) * 1000));
    const t0 = ctx.currentTime + 0.012;
    seq.forEach(function (n) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = n[3] || 'sine';
      o.frequency.setValueAtTime(n[0], t0 + n[1]);
      g.gain.setValueAtTime(0.0001, t0 + n[1]);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, n[4] || 0.3), t0 + n[1] + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + n[2]);
      o.connect(g); g.connect(master);
      o.start(t0 + n[1]); o.stop(t0 + n[1] + n[2] + 0.03);
    });
    return true;
  }

  /* 提示音与界面点按各占一个自定义音频槽：点按声不打断正在播的消息 / 来电提示音 */
  let previewAudio = null, tapAudio = null;
  function stopSlotAudio(slot) {
    const cur = slot === 'tap' ? tapAudio : previewAudio;
    if (!cur) return;
    try { cur.pause(); } catch (e) {}
    if (slot === 'tap') tapAudio = null; else previewAudio = null;
  }
  function stopPreviewAudio() {
    stopSlotAudio('main');
    stopSlotAudio('tap');
  }
  function playAudioSrc(src, loop, onFail, slot) {
    if (!src) return false;
    slot = slot === 'tap' ? 'tap' : 'main';
    const vol = Math.max(0, Math.min(100, S.sound.vol)) / 100;
    if (vol <= 0) { stopSlotAudio(slot); return false; }
    stopSlotAudio(slot);
    try {
      const a = new Audio(src);
      a.loop = !!loop;
      a.volume = vol;
      const isCur = function () { return (slot === 'tap' ? tapAudio : previewAudio) === a; };
      a.addEventListener('ended', function () { if (isCur()) { if (slot === 'tap') tapAudio = null; else previewAudio = null; } });
      a.play().catch(function () {
        if (isCur()) { if (slot === 'tap') tapAudio = null; else previewAudio = null; }
        if (onFail) onFail();
      });
      if (slot === 'tap') tapAudio = a; else previewAudio = a;
      return true;
    } catch (e) { if (onFail) onFail(); return false; }
  }

  /* 同一类来音短时间连响只留第一声（补发多条动态 / 连收消息不至于叠成一团） */
  const EV_GAP = 450;
  const evLastAt = {};
  /* 播放一个事件音：dnd 对「TA 主动」那几类生效，点按/自己发送不受影响 */
  function playEvent(key, force) {
    if (!force && !S.sound.on) return false;
    if (!force && dndActive() && (INCOMING_EV.indexOf(key) >= 0 || key === 'call' || key === 'callVideo')) return false;
    const c = evCfg(key);
    if (!force && !c.on) return false;
    if (!force && EV_BY_KEY[key] && EV_BY_KEY[key].incoming) {
      const now = Date.now();
      if (now - (evLastAt[key] || 0) < EV_GAP) return false;
      evLastAt[key] = now;
    }
    /* 新提示音先停掉上一段自定义音频，避免两段叠着放；点按声单独走自己的槽，不切断提示音 */
    const isTap = key === 'tap';
    if (!isTap) stopPreviewAudio();
    if (c.custom) {
      const src = mediaSrc(c.custom);
      if (src) return playAudioSrc(src, false, function () { playTone(c.preset, 0.42); }, isTap ? 'tap' : 'main');
    }
    return playTone(c.preset, 0.42);
  }
  function previewEvent(key) {
    stopPreviewAudio();
    const c = evCfg(key);
    if (c.custom) {
      const src = mediaSrc(c.custom);
      if (src) {
        playAudioSrc(src, false, function () { toast('这段音频播不了，换一个'); playTone(c.preset, 0.42); });
        return;
      }
    }
    playTone(c.preset, 0.42);
  }
  /* 拨号键音不是单音预设，直接走共用的 DTMF 合成 */
  function previewDial(key) {
    try { if (Y.util && Y.util.dialTone) Y.util.dialTone(key, true); } catch (e) {}
  }

  /* ================= 来电铃声 ================= */
  let ringNext = null, ringOn = false, ringAudio = null, ringPrevTimer = null;
  function stopRing(silent) {
    ringOn = false;
    if (ringPrevTimer) { clearTimeout(ringPrevTimer); ringPrevTimer = null; }
    if (ringNext) { clearTimeout(ringNext); ringNext = null; }
    if (ringAudio) {
      try { ringAudio.pause(); } catch (e) {}
      ringAudio = null;
    }
    if (!silent && H.toast) toast('铃声已停');
  }
  function ringStart(video, force) {
    stopRing(true);
    if (!force && !S.sound.on) return;
    const key = video ? 'callVideo' : 'call';
    const c = evCfg(key);
    if (!force && !c.on) return;
    /* 音量拉到 0 就是静音：试听也不响，免得看起来像关不掉 */
    if (Math.max(0, Math.min(100, S.sound.vol)) <= 0) return;
    ringOn = true;
    const ringPreset = function () {
      const gap = Math.max(1200, Math.round(toneLen(c.preset) * 1000) + 500);
      const fire = function () {
        if (!ringOn) return;
        playTone(c.preset, force ? 0.32 : 0.5);
        ringNext = setTimeout(fire, gap);
      };
      fire();
    };
    if (c.custom) {
      const src = mediaSrc(c.custom);
      if (src) {
        try {
          const a = new Audio(src);
          ringAudio = a;
          a.loop = true;
          a.volume = Math.max(0, Math.min(1, S.sound.vol / 100));
          const pr = a.play();
          if (pr && pr.catch) pr.catch(function () {
            if (ringAudio !== a) return;
            try { a.pause(); } catch (e) {}
            ringAudio = null;
            if (ringOn) ringPreset();
          });
          return;
        } catch (e) { ringAudio = null; }
      }
    }
    ringPreset();
  }
  function previewRing(video) {
    stopPreviewAudio();
    stopRing(true);
    ringStart(video, true);
    ringPrevTimer = setTimeout(function () {
      ringPrevTimer = null;
      if (ringOn) stopRing(true);
    }, 6000);
  }
  /* 关掉设置面板时停掉试听，别让自定义长音频在桌面接着响 */
  window.addEventListener('yanio:panel-close', function () {
    stopPreviewAudio();
    stopRing(true);
  });

  /* ================= 后台保活 =================
     两种策略，用户自己按场景选：
     · mix（混音优先，默认）：WebAudio 循环 18kHz 近无声正弦，不建 <audio>、不写 MediaSession、
       audioSession 用 ambient，不抢手机其他 App 的音频焦点，可边保活边看视频；
       iPhone 锁屏后 WebAudio 可能被系统挂起。
     · bg（后台优先）：<audio> 循环 18kHz WAV + MediaSession + audioSession=playback，
       锁屏后更稳，但会占用音频通道、暂停其他 App 的视频 / 音乐。
     自定义保活音频（要出声）在两种模式下都走 <audio> + playback。
     关掉保活时把 <audio>、AudioContext、MediaSession 与 audioSession 全部释放干净。
     不建 WebRTC / RTCPeerConnection：Android 会把它当成通话中，把整页音频（含音效）
     路由到通话音量通道，导致媒体音量关不掉声音、音量面板只剩通话条。 */
  /* 18kHz 正弦（44100Hz / 1 秒循环），振幅安卓 0.02 / iOS 0.002；
     太小会被系统当成静音通道挂起，太大又怕有人听得到。 */
  const KA_RATE = 44100, KA_SECS = 6, KA_GAIN = 0.2;
  const KA_WATCH_STEPS = [5000, 15000, 60000];
  const KA_SAVE_MS = 15000;
  const KA_SAVE_CLOCK_MS = 5000;
  const KA_STALL_MS = 25000;
  const KA_EL_STALL_MS = 2000;
  const KA_EL_COOLDOWN = 20000;
  let kaCtx = null, kaSrc = null, kaBuf = null, kaEl = null, kaArmed = false, kaBound = false;
  let kaWatchTimer = null, kaWatchDue = 0, kaWatchStep = 0, kaUnlockAt = 0, kaLastOkAt = 0;
  let kaSilentSrc = '';
  /* auto 策略的后台临时升级标记 / <audio> 自动播放失败冷却 / 前台省电待命 */
  let kaAutoBg = false, kaElFailAt = 0, kaElFailSrc = '', kaFgSilent = false;
  /* <audio> 进度与停滞：stalled / waiting 时先记下，超过 2 秒没进度再重建元素 */
  let kaElProgressAt = 0, kaElStallTimer = null;
  const keepEvents = [];
  const DIAG_EVENTS_KEY = 'yanio.diag.events';
  let diagEventsTimer = null;
  function persistDiagEvents() {
    if (diagEventsTimer) return;
    diagEventsTimer = setTimeout(function () {
      diagEventsTimer = null;
      try {
        sessionStorage.setItem(DIAG_EVENTS_KEY, JSON.stringify({
          keep: keepEvents.slice(0, 5),
          notify: notifyEvents.slice(0, 5),
          probe: lastNotifyProbe || null,
          suppress: lastNotifySuppress || null
        }));
      } catch (e) {}
    }, 150);
  }
  function loadDiagEvents() {
    try {
      const raw = sessionStorage.getItem(DIAG_EVENTS_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      const clean = function (list) {
        if (!Array.isArray(list)) return [];
        return list.filter(function (x) {
          return x && typeof x.msg === 'string' && isFinite(Number(x.at));
        }).slice(0, 5).map(function (x) {
          return { at: Number(x.at), msg: String(x.msg).slice(0, 120) };
        });
      };
      if (!keepEvents.length) clean(data && data.keep).forEach(function (x) { keepEvents.push(x); });
      if (!notifyEvents.length) clean(data && data.notify).forEach(function (x) { notifyEvents.push(x); });
      if (!lastNotifyProbe && data && data.probe && typeof data.probe === 'object') {
        lastNotifyProbe = {
          at: Number(data.probe.at) || 0,
          ok: !!data.probe.ok,
          via: String(data.probe.via || ''),
          status: String(data.probe.status || 'ok')
        };
      }
      if (!lastNotifySuppress && data && data.suppress && typeof data.suppress === 'object') {
        lastNotifySuppress = {
          at: Number(data.suppress.at) || 0,
          reason: String(data.suppress.reason || ''),
          detail: String(data.suppress.detail || '')
        };
      }
    } catch (e) {}
  }
  function logKeepEvent(msg) {
    msg = String(msg || '').slice(0, 120);
    if (!msg) return;
    if (keepEvents[0] && keepEvents[0].msg === msg && Date.now() - keepEvents[0].at < 3000) {
      keepEvents[0].at = Date.now();
      persistDiagEvents();
      return;
    }
    keepEvents.unshift({ at: Date.now(), msg: msg });
    if (keepEvents.length > 5) keepEvents.length = 5;
    persistDiagEvents();
  }
  function kaKeepMode() {
    if (S.keep.mode === 'auto') {
      /* 手机端 auto 直接用 <audio> 持续保活，切后台不需要重新 play()，避免无手势起播被拒 */
      if (isPhoneUA()) return 'bg';
      return (kaAutoBg && document.hidden) ? 'bg' : 'mix';
    }
    return S.keep.mode === 'bg' ? 'bg' : 'mix';
  }
  /* 暂存正在播放的 <audio>：暂停但不销毁，保留已解锁的播放许可，供后台 auto 升级复用 */
  function kaParkEl() {
    if (!kaEl) return;
    const el = kaEl;
    if (!el.paused && !el.ended) {
      kaAliveTick();
      el.__yanioKeepFgPause = true;
      try { el.pause(); } catch (e) {}
    }
    try { el.volume = 0; } catch (e) {}
  }
  /* 实际保活计时：直接读保活音频自己的时钟（WebAudio currentTime / <audio> currentTime），
     只有它真的在走的那一段才算进 kaMs；页面被系统挂起、音频停止、上下文挂起时
     时钟不会前进，自然不计入。S.keep.ms 定时落盘（15 秒一次 + 切后台/冻结/离页强制），
     整页刷新/重开后接着之前已确认的时间累加。 */
  let kaMs = Number(S.keep.ms) || 0;
  let kaSavedMs = kaMs;
  let kaBeatAt = 0, kaSaveAt = 0, kaTickTimer = null;
  let kaClockEl = null, kaClockElPos = 0, kaClockCtx = null, kaClockCtxPos = 0;
  let kaProgressAt = 0, kaInTick = false;
  let kaRecoverTimer = null, kaRecoverAt = 0;
  function kaClockSource() {
    if (kaEl && !kaEl.paused && !kaEl.ended) {
      const dur = Number(kaEl.duration);
      return { kind: 'el', ref: kaEl, pos: Number(kaEl.currentTime) || 0, dur: isFinite(dur) && dur > 0 ? dur : 0 };
    }
    if (kaSrc && kaCtx && kaCtx.state === 'running') {
      return { kind: 'ctx', ref: kaCtx, pos: Number(kaCtx.currentTime) || 0, dur: 0 };
    }
    return null;
  }
  function kaClockStep(src) {
    if (!src) { kaClockEl = null; kaClockElPos = 0; kaClockCtx = null; kaClockCtxPos = 0; return 0; }
    let add = 0;
    let same = false;
    if (src.kind === 'el') {
      same = kaClockEl === src.ref;
      if (same) {
        let d = src.pos - kaClockElPos;
        if (d < 0) d = src.dur > 0 ? Math.max(0, src.dur - kaClockElPos + src.pos) : 0;
        if (d > 0) add = d * 1000;
      }
      kaClockEl = src.ref; kaClockElPos = src.pos;
      kaClockCtx = null; kaClockCtxPos = 0;
    } else {
      same = kaClockCtx === src.ref;
      if (same) {
        const d = src.pos - kaClockCtxPos;
        if (d > 0) add = d * 1000;
      }
      kaClockCtx = src.ref; kaClockCtxPos = src.pos;
      kaClockEl = null; kaClockElPos = 0;
    }
    if (!same || add > 0) kaProgressAt = Date.now();
    return add;
  }
  /* 还没并进 kaMs 的当前音频时钟增量（给「实际保活」显示用） */
  function kaClockPending() {
    const src = kaClockSource();
    if (!src) return 0;
    if (src.kind === 'el') {
      if (kaClockEl !== src.ref) return 0;
      let d = src.pos - kaClockElPos;
      if (d < 0) d = src.dur > 0 ? Math.max(0, src.dur - kaClockElPos + src.pos) : 0;
      return d > 0 ? d * 1000 : 0;
    }
    if (kaClockCtx !== src.ref) return 0;
    const d = src.pos - kaClockCtxPos;
    return d > 0 ? d * 1000 : 0;
  }
  /* 真实保活时段：只在检测到保活音频真的在运行时记一段，按本机时钟落 s/e。
     页面被系统挂起 / 冻结 / 关闭、桌面进入前台省电待命时封口，音频恢复后再另起一段；
     和音频时钟累计的 S.keep.ms 相互独立。 */
  const KA_SEG_GAP_MS = 5000;
  let kaSegAt = 0;
  let kaSegForceStartAt = 0;
  function kaSegPrune(now) {
    now = Number(now) || Date.now();
    if (!Array.isArray(S.keep.segs)) S.keep.segs = [];
    const segs = S.keep.segs;
    const cut = keepSegFloor(now);
    while (segs.length && (Number(segs[0].e) || 0) < cut) segs.shift();
    for (let i = segs.length - 1; i >= 0; i--) {
      if (segs[i] && !segs[i].o && Number(segs[i].e) <= Number(segs[i].s)) segs.splice(i, 1);
    }
    if (segs.length > KA_SEG_MAX) segs.splice(0, segs.length - KA_SEG_MAX);
  }
  function kaSegMeta() {
    return {
      b: document.hidden ? 1 : 0,
      m: S.keep.mode === 'bg' ? 'bg' : (S.keep.mode === 'auto' ? 'auto' : 'mix')
    };
  }
  function kaSegOpen(now, meta) {
    now = Number(now) || Date.now();
    meta = meta || kaSegMeta();
    const b = meta.b === 0 ? 0 : 1;
    const m = (meta.m === 'bg' || meta.m === 'auto') ? meta.m : 'mix';
    kaSegPrune(now);
    const segs = S.keep.segs;
    let cur = segs[segs.length - 1];
    if (cur && cur.o) {
      const cb = cur.b === 0 ? 0 : 1;
      const cm = (cur.m === 'bg' || cur.m === 'auto') ? cur.m : 'mix';
      if (cb === b && cm === m) {
        if (now - Number(cur.s) > KA_SEG_MAX_SPAN) {
          /* 系统时钟异常跳变：单段最多保留 24 小时 */
          kaSegClose(Number(cur.s) + KA_SEG_MAX_SPAN);
          cur = segs[segs.length - 1];
        } else {
          if (now > cur.e) cur.e = now;
          return;
        }
      }
      /* 前后台或策略切换：旧段封口到此刻，新段按新标记另起 */
      kaSegClose(now);
      cur = segs[segs.length - 1];
    }
    /* 和上一段几乎接着（<=2 秒，例如换源 / 短暂暂停）且同标记同一天就合并，别拆成碎段；
       跨午夜不合并，保证今天从 00:00 重新起段 */
    if (cur && !cur.o && (cur.b === 0 ? 0 : 1) === b &&
        ((cur.m === 'bg' || cur.m === 'auto') ? cur.m : 'mix') === m &&
        now >= Number(cur.e) && now - Number(cur.e) <= 2000 &&
        keepDayKey(Number(cur.e)) === keepDayKey(now)) {
      cur.e = now;
      cur.o = true;
      return;
    }
    segs.push({ s: now, e: now, o: true, b: b, m: m });
    if (segs.length > KA_SEG_MAX) segs.splice(0, segs.length - KA_SEG_MAX);
  }
  function kaSegClose(now) {
    now = Number(now) || Date.now();
    const segs = S.keep.segs;
    if (!Array.isArray(segs)) return;
    segs.forEach(function (g) {
      if (!g || !g.o) return;
      const s0 = Number(g.s);
      if (!isFinite(s0) || s0 < 0) { g.o = false; return; }
      g.e = Math.max(s0, now);
      g.o = false;
    });
    /* 清掉切换瞬间产生的零时长空段 */
    for (let i = segs.length - 1; i >= 0; i--) {
      const g = segs[i];
      if (g && !g.o && Number(g.e) <= Number(g.s)) segs.splice(i, 1);
    }
  }
  function kaBreakAlive(reason) {
    /* 封口到最后一次确认活着的心跳，不把之后挂起 / 待命的空档算进来；
       有进行中的段时记下这次中断的时间与原因，给今日摘要和诊断看 */
    if (kaSegAt) {
      keepMarkBreak(kaSegAt, reason || '保活音频中断');
      kaSegClose(kaSegAt);
      kaSegAt = 0;
    }
    kaBeatAt = 0;
    kaProgressAt = 0;
    kaClockEl = null; kaClockElPos = 0;
    kaClockCtx = null; kaClockCtxPos = 0;
  }
  function kaPersistMs(force) {
    const ms = Math.max(0, Math.round(kaMs));
    kaSavedMs = ms;
    if (!force && S.keep.ms === ms) return;
    S.keep.ms = ms;
    /* 保活计时定时落盘，不是用户改设置：别让它触发「已保存」 */
    const write = function () { if (force) saveNow(); else save(); };
    if (Y.util && Y.util.quiet) Y.util.quiet(write); else write();
  }
  function kaAliveTick() {
    if (kaInTick) return;
    kaInTick = true;
    try {
      const now = Date.now();
      if (!S.keep.on) { kaBreakAlive(); return; }
      const rolled = keepCheckDayRollover(now);
      if (rolled) {
        logKeepEvent('跨天 · 今日保活统计已重置');
        try { toast('新的一天 · 今日保活统计已重置'); } catch (e) {}
      }
      /* 桌面端纯前台省电待命：没有音频在跑，不计入真实保活时段 */
      if (!document.hidden && kaFgSilent) { kaBreakAlive('进入前台省电待命'); return; }
      /* 后台保活期间顺手把提示音 AudioContext 叫醒：系统可能把它挂起，
         挂起状态下的提示音 / 来电铃声会没声，这里每秒补一次 resume */
      if (document.hidden && ac && (ac.state === 'suspended' || ac.state === 'interrupted')) {
        try { const p = ac.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      }
      const src = kaClockSource();
      if (!src) { kaBreakAlive('保活音频停止'); return; }
      const add = kaClockStep(src);
      const gap = kaSegAt ? now - kaSegAt : 0;
      /* 音频时钟超过 25 秒没前进：可能 stalled / 被系统挂起，先封口再重建一次 */
      if (add <= 0 && kaProgressAt && now - kaProgressAt > KA_STALL_MS) {
        kaBreakAlive('音频时钟停滞');
        logKeepEvent('音频时钟停滞，强制重建');
        if (src.kind === 'el') kaDropEl(); else kaStopTone();
        kaRecoverSoon();
        return;
      }
      /* 心跳间隔突然变长（后台定时器被节流 / 页面被系统挂起）：
         5 秒以上就核对音频时钟是否真的跟着走了；
         走了才算连续，没走就封旧段、从现在另起一段，不把挂起空档算进「今日保活」 */
      let continuous = true;
      if (kaSegAt && (gap > KA_SEG_GAP_MS || gap < 0)) {
        if (gap < 0) continuous = false;
        else if (src.kind === 'ctx') continuous = add >= Math.max(500, gap - 1500);
        else continuous = add > 50;
      }
      /* 连续时的心跳间隔里有音频一直在跑，按真实间隔累计（<audio> 循环换圈也不会少算）；
         中间断过就不赌那段空档，从此刻重新起一段并记下中断原因 */
      const elapsed = continuous ? ((kaSegAt && gap > KA_SEG_GAP_MS) ? gap : add) : 0;
      if (!continuous) {
        let brokeAt = kaSegAt || now;
        const why = gap < 0 ? '系统时间异常跳变' : '页面挂起或后台断档';
        if (brokeAt > now || brokeAt <= 0) brokeAt = now;
        keepMarkBreak(brokeAt, why);
        kaSegClose(brokeAt);
        kaSegAt = 0;
      }
      const meta = kaSegMeta();
      if (rolled && kaSegAt) {
        /* 跨过 00:00：旧段在午夜前封口，新的一天从 00:00 起算当前这一段 */
        const midnight = keepDayStart(now);
        kaSegClose(midnight - 1);
        kaSegForceStartAt = midnight;
      }
      if (kaSegForceStartAt) {
        kaSegOpen(kaSegForceStartAt, meta);
        kaSegForceStartAt = 0;
      }
      kaSegOpen(now, meta);
      kaSegAt = now;
      if (elapsed > 0) {
        kaMs += elapsed;
        /* 按音频时钟累计每 +5 秒静默落盘一次：后台 setInterval 被节流时也不会丢太多 */
        if (kaMs - kaSavedMs >= KA_SAVE_CLOCK_MS) kaPersistMs(false);
      }
      kaBeatAt = now;
      if (now - kaSaveAt >= KA_SAVE_MS) { kaSaveAt = now; kaPersistMs(false); }
    } finally { kaInTick = false; }
  }
  function kaTickStart() {
    if (kaTickTimer) return;
    kaTickTimer = setInterval(kaAliveTick, 1000);
  }
  function kaTickStop() {
    if (kaTickTimer) { clearInterval(kaTickTimer); kaTickTimer = null; }
    kaBreakAlive();
  }
  function kaSilentUrl() {
    if (kaSilentSrc) return kaSilentSrc;
    try {
      const n = KA_RATE * KA_SECS;
      const amp = isIOSUA() ? 0.002 : 0.02;
      const k = 2 * Math.PI * 18000 / KA_RATE;
      const buf = new ArrayBuffer(44 + n * 2);
      const v = new DataView(buf);
      const w = function (o, s) { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE');
      w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, KA_RATE, true); v.setUint32(28, KA_RATE * 2, true);
      v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      w(36, 'data'); v.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(k * i) * amp * 32767), true);
      kaSilentSrc = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    } catch (e) { kaSilentSrc = ''; }
    return kaSilentSrc;
  }
  function kaBuffer(ctx) {
    const n = KA_RATE * KA_SECS;
    const b = ctx.createBuffer(1, n, KA_RATE);
    const d = b.getChannelData(0);
    const amp = isIOSUA() ? 0.002 : 0.02;
    const k = 2 * Math.PI * 18000 / KA_RATE;
    for (let i = 0; i < n; i++) d[i] = Math.sin(k * i) * amp;
    return b;
  }
  /* 把 WebAudio 里还没计入的时钟增量并进 kaMs；上下文挂起时它不前进，所以不计 */
  function kaFlushCtx(ctx) {
    if (!ctx || kaClockCtx !== ctx) return;
    const pos = Number(ctx.currentTime) || 0;
    const d = pos - kaClockCtxPos;
    if (d > 0) kaMs += d * 1000;
    kaClockCtxPos = pos;
    if (ctx.state !== 'running') { kaClockCtx = null; kaClockCtxPos = 0; }
  }
  /* 事件驱动恢复：上下文被系统挂起/打断时立刻尝试补播，不再等 5s/15s/60s 看门狗 */
  function kaBindCtx(ctx) {
    if (!ctx || ctx.__yanioKeepBound) return;
    ctx.__yanioKeepBound = true;
    ctx.onstatechange = function () {
      if (kaCtx !== ctx) return;
      if (ctx.state === 'running') {
        if (!S.keep.on) return;
        logKeepEvent('AudioContext 恢复运行');
        kaMarkOk();
        kaAliveTick();
        return;
      }
      kaFlushCtx(ctx);
      if (ctx.state === 'closed') {
        if (kaCtx === ctx) { kaSrc = null; kaCtx = null; kaBuf = null; }
        logKeepEvent('AudioContext 已关闭');
        kaBreakAlive();
        return;
      }
      if (!S.keep.on) return;
      /* 自动策略：后台混音上下文被系统挂起时，临时升级到后台优先的 <audio> 播放 */
      const autoUp = !!(S.keep.mode === 'auto' && document.hidden);
      if (autoUp) kaAutoBg = true;
      logKeepEvent('AudioContext ' + ctx.state + (autoUp ? ' → 自动切后台优先' : ''));
      kaBreakAlive();
      kaRecoverSoon();
    };
  }
  function kaEnsure() {
    if (kaCtx && kaCtx.state === 'closed') { kaCtx = null; kaSrc = null; kaBuf = null; }
    if (!kaCtx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        kaCtx = new AC();
        kaBuf = kaBuffer(kaCtx);
      } catch (e) { kaCtx = null; kaBuf = null; return null; }
    }
    kaBindCtx(kaCtx);
    return kaCtx;
  }
  /* 系统媒体卡（安卓通知栏 / 锁屏）读的是这个页面的 MediaSession：
     不主动写一笔，浏览器就会退回去读 <audio> 自带标签，锁屏上就挂成
     「言字卡 后台保活 / mochi」——那是自定义保活音频从别的站导出时带的 ID3，
     不是本站在冒充别人。这里统一改成 yanio 自己的名字与图标。 */
  let kaActions = false;
  function kaMeta(on) {
    if (!('mediaSession' in navigator)) return;
    try {
      const ms = navigator.mediaSession;
      if (on && window.MediaMetadata) {
        ms.metadata = new MediaMetadata({
          title: 'yanio · 后台保活',
          artist: 'yanio',
          album: 'yanio',
          artwork: [{ src: absAsset('assets/icons/png/yanio-square-512.png'), sizes: '512x512', type: 'image/png' }]
        });
        ms.playbackState = 'playing';
        if (!kaActions) {
          kaActions = true;
          /* 从系统卡上按播放继续；按暂停/停止就直接关掉保活，别 5 秒后又自己播回来 */
          try { ms.setActionHandler('play', function () { if (S.keep.on) kaPlay(); }); } catch (e) {}
          try { ms.setActionHandler('pause', function () { if (S.keep.on) keepToggle(false); else kaStop(); }); } catch (e) {}
          try { ms.setActionHandler('stop', function () { if (S.keep.on) keepToggle(false); else kaStop(); }); } catch (e) {}
        }
      } else {
        ms.metadata = null;
        ms.playbackState = 'none';
        if (kaActions) {
          kaActions = false;
          try { ms.setActionHandler('play', null); } catch (e) {}
          try { ms.setActionHandler('pause', null); } catch (e) {}
          try { ms.setActionHandler('stop', null); } catch (e) {}
        }
      }
    } catch (e) {}
  }
  function kaDropEl() {
    if (!kaEl) return;
    const el = kaEl;
    if (!el.paused && !el.ended) kaAliveTick();
    el.__yanioKeepDrop = true;
    kaClearElStall();
    try { el.pause(); } catch (e) {}
    try { el.removeAttribute('src'); el.load(); } catch (e) {}
    kaEl = null;
    kaBreakAlive();
  }
  function kaClearElStall() {
    if (kaElStallTimer) { clearTimeout(kaElStallTimer); kaElStallTimer = null; }
  }
  /* stalled / waiting 先观察 2 秒：timeupdate 恢复了就没事，一直没进度再重建元素 */
  function kaCheckElStall(el) {
    kaClearElStall();
    if (!el || !S.keep.on || kaEl !== el) return;
    const at = kaElProgressAt;
    kaElStallTimer = setTimeout(function () {
      kaElStallTimer = null;
      if (!S.keep.on || kaEl !== el || el.paused || el.ended || el.__yanioKeepDrop) return;
      if (kaElProgressAt > at) return;
      logKeepEvent('音频元素停滞，强制重建');
      kaDropEl();
      kaRecoverSoon();
    }, KA_EL_STALL_MS);
  }
  /* 音频元素事件：起播立即确认存活；被系统暂停 / 播放失败立即走恢复 */
  function kaBindEl(el) {
    if (!el || el.__yanioKeepBound) return;
    el.__yanioKeepBound = true;
    el.addEventListener('playing', function () {
      if (!S.keep.on || kaEl !== el) return;
      el.__yanioPrimed = true;
      kaElFailAt = 0; kaElFailSrc = '';
      kaElProgressAt = Date.now();
      kaClearElStall();
      kaApplyToneVolume();
      kaMarkOk();
      kaAliveTick();
    });
    el.addEventListener('timeupdate', function () {
      if (!S.keep.on || kaEl !== el) return;
      kaElProgressAt = Date.now();
      kaClearElStall();
    });
    ['stalled', 'waiting'].forEach(function (type) {
      el.addEventListener(type, function () {
        if (!S.keep.on || kaEl !== el || el.__yanioKeepDrop || el.paused) return;
        /* 前台省电待命时元素只用来预激活，起播瞬间的 waiting / stalled 不代表后台停滞 */
        if (!document.hidden && kaFgSilent) return;
        logKeepEvent('音频元素 ' + type);
        kaCheckElStall(el);
      });
    });
    ['pause', 'ended', 'error'].forEach(function (type) {
      el.addEventListener(type, function () {
        if (!S.keep.on || kaEl !== el || el.__yanioKeepDrop) return;
        if (el.__yanioKeepFgPause) { el.__yanioKeepFgPause = false; return; }
        logKeepEvent('音频元素 ' + type);
        kaClearElStall();
        kaBreakAlive();
        kaRecoverSoon();
      });
    });
  }
  function kaEnsureEl(want) {
    if (!want) return null;
    if (kaEl && kaEl.dataset.src === want) return kaEl;
    kaDropEl();
    try {
      kaEl = new Audio();
      kaEl.loop = true;
      kaEl.preload = 'auto';
      kaEl.setAttribute('playsinline', '');
      kaEl.dataset.src = want;
      kaBindEl(kaEl);
      kaApplyToneVolume();
      kaEl.src = want;
      return kaEl;
    } catch (e) { kaEl = null; return null; }
  }
  function kaApplyToneVolume() {
    if (!kaEl) return;
    try {
      if (!document.hidden && kaFgSilent) { kaEl.volume = 0; return; }
      if (S.keep.custom) {
        const v = Math.max(0, Math.min(100, Number(S.keep.vol) || 0)) / 100;
        kaEl.volume = v;
      } else kaEl.volume = document.hidden ? 0.2 : 0;
    } catch (e) {}
  }
  /* 前台省电待命：只保留音频上下文 / <audio> 的解锁许可，不持续播放；
     切到后台时再真正起播，避免前台一直跑 18kHz 循环。 */
  function kaPrimeEl(el) {
    if (!el || el.__yanioPrimed) return;
    try {
      kaApplyToneVolume();
      const p = el.play();
      const done = function () {
        if (kaEl !== el) return;
        el.__yanioPrimed = true;
        if (document.hidden) return;
        el.__yanioKeepFgPause = true;
        try { el.pause(); } catch (e) {}
        kaBreakAlive();
      };
      if (p && p.then) p.then(done, function () {});
      else done();
    } catch (e) {}
  }
  function kaPrimeForeground() {
    if (!S.keep.on) return;
    const customSrc = S.keep.custom ? mediaSrc(S.keep.custom) : '';
    if (customSrc || kaKeepMode() === 'bg') {
      const want = customSrc || kaSilentUrl();
      if (kaElFailSrc === want && Date.now() - kaElFailAt < KA_EL_COOLDOWN) return;
      const el = kaEnsureEl(want);
      if (el && !el.__yanioPrimed) kaPrimeEl(el);
      return;
    }
    const ctx = kaEnsure();
    if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
      try {
        const p = ctx.resume();
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }
    /* 桌面 mix / auto：提前在用户手势里预激活静音 <audio>，
       后台 auto 临时升级时才能直接 play()，不依赖后台无手势起播 */
    const want = kaSilentUrl();
    if (!(kaElFailSrc === want && Date.now() - kaElFailAt < KA_EL_COOLDOWN)) {
      const el = kaEnsureEl(want);
      if (el && !el.__yanioPrimed) kaPrimeEl(el);
    }
  }
  /* 仅桌面端使用的前台省电待命；手机端直接走 kaEnterForeground() 保持持续播放 */
  function kaEnterForegroundSilent() {
    if (!S.keep.on) return;
    if (isPhoneUA()) { kaFgSilent = false; return; }
    if (kaFgSilent && !document.hidden) {
      kaPrimeForeground();
      return;
    }
    /* 先把后台那一段收尾到切回前台的此刻，再进入省电待命 */
    if (!kaFgSilent) kaAliveTick();
    kaFgSilent = true;
    const customSrc = S.keep.custom ? mediaSrc(S.keep.custom) : '';
    if (customSrc || kaKeepMode() === 'bg') {
      const want = customSrc || kaSilentUrl();
      const el = kaEnsureEl(want);
      if (el) {
        kaApplyToneVolume();
        if (!el.paused && !el.__yanioKeepDrop) {
          el.__yanioKeepFgPause = true;
          try { el.pause(); } catch (e) {}
        }
        if (!el.__yanioPrimed && !(kaElFailSrc === want && Date.now() - kaElFailAt < KA_EL_COOLDOWN)) {
          kaPrimeEl(el);
        }
      }
    } else {
      kaParkEl();
      if (kaSrc) {
        try { kaSrc.stop(); } catch (e) {}
        try { kaSrc.disconnect(); } catch (e) {}
        kaSrc = null;
      }
      const ctx = kaEnsure();
      if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
        try {
          const p = ctx.resume();
          if (p && p.catch) p.catch(function () {});
        } catch (e) {}
      }
      const want = kaSilentUrl();
      if (!(kaElFailSrc === want && Date.now() - kaElFailAt < KA_EL_COOLDOWN)) {
        const el = kaEnsureEl(want);
        if (el && !el.__yanioPrimed) kaPrimeEl(el);
      }
    }
    kaBreakAlive('进入前台省电待命');
  }
  /* 回到前台：手机保持持续播放（音量归 0），桌面进入省电待命 */
  function kaEnterForeground() {
    if (!S.keep.on) return;
    kaAutoBg = false;
    if (isPhoneUA()) {
      kaFgSilent = false;
      kaAliveTick();
      kaApplyToneVolume();
      if (kaNeedsPlay()) kaPlay();
      return;
    }
    kaEnterForegroundSilent();
  }
  function kaStopTone() {
    if (kaSrc) {
      if (S.keep.on) kaAliveTick();
      kaBreakAlive();
      try { kaSrc.stop(); } catch (e) {}
      try { kaSrc.disconnect(); } catch (e) {}
      kaSrc = null;
    }
    if (kaCtx) {
      try { if (kaCtx.state !== 'closed') kaCtx.close(); } catch (e) {}
      kaCtx = null; kaBuf = null;
    }
  }
  function kaMarkOk() { kaLastOkAt = Date.now(); }
  function kaFallbackPlay() {
    if (!S.keep.on) return false;
    const ctx = kaEnsure();
    if (!ctx || !kaBuf) return false;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      try {
        const p = ctx.resume();
        if (p && p.then) p.then(function () { if (S.keep.on && kaSrc) kaMarkOk(); }, function () {});
        else if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }
    if (kaSrc) { if (ctx.state === 'running') kaMarkOk(); return true; }
    try {
      kaSrc = ctx.createBufferSource();
      kaSrc.buffer = kaBuf;
      kaSrc.loop = true;
      const g = ctx.createGain();
      g.gain.value = KA_GAIN;
      kaSrc.connect(g);
      g.connect(ctx.destination);
      kaSrc.start();
      if (ctx.state === 'running') kaMarkOk();
      return true;
    } catch (e) { kaSrc = null; return false; }
  }
  function kaPlayEl(want) {
    /* 同一个音频刚被自动播放策略拒绝过：冷却期内不反复 new Audio()，直接停在 WebAudio 兜底 */
    if (want && kaElFailSrc === want && Date.now() - kaElFailAt < KA_EL_COOLDOWN) {
      kaMeta(false);
      try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
      return kaFallbackPlay();
    }
    const el = kaEnsureEl(want);
    if (el) {
      try {
        kaApplyToneVolume();
        const p = el.play();
        kaMeta(true);
        const ok = function () {
          if (S.keep.on && kaEl === el && !el.paused) {
            kaElFailAt = 0; kaElFailSrc = '';
            kaMarkOk(); kaAliveTick();
          }
        };
        const fail = function () {
          if (!S.keep.on || kaEl !== el) return;
          logKeepEvent('<audio> 起播被拒，转 WebAudio 兜底');
          kaElFailAt = Date.now(); kaElFailSrc = want || '';
          kaDropEl();
          kaMeta(false);
          try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
          kaFallbackPlay();
        };
        if (p && p.then) p.then(ok, fail);
        else if (p && p.catch) { ok(); p.catch(fail); }
        else ok();
        return true;
      } catch (e) {
        if (want) { kaElFailAt = Date.now(); kaElFailSrc = want; logKeepEvent('<audio> 创建失败，转 WebAudio 兜底'); }
      }
    }
    kaMeta(false);
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
    return kaFallbackPlay();
  }
  function kaPlay() {
    if (!S.keep.on) return false;
    if (!document.hidden && !isPhoneUA()) {
      kaEnterForegroundSilent();
      return true;
    }
    const customSrc = S.keep.custom ? mediaSrc(S.keep.custom) : '';
    if (customSrc) {
      /* 从默认静音切到自定义音频时，先把 WebAudio 循环停掉，免得两份声音叠着 */
      kaStopTone();
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
      return kaPlayEl(customSrc);
    }
    if (kaKeepMode() === 'bg') {
      /* 后台优先：<audio> + playback 会话 + 媒体卡，锁屏后更稳（会暂停其他 App 音频） */
      kaStopTone();
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
      return kaPlayEl(kaSilentUrl());
    }
    /* 混音优先（默认）：WebAudio 混音，不写 MediaSession / 不抢音频焦点 */
    kaParkEl();
    kaMeta(false);
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
    return kaFallbackPlay();
  }
  function kaStop() {
    kaDropEl();
    kaMeta(false);
    try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (e) {}
    kaStopTone();
  }
  function kaAudioAlive() {
    const elPlaying = !!(kaEl && !kaEl.paused && !kaEl.ended);
    return !!(elPlaying || (kaSrc && kaCtx && kaCtx.state === 'running'));
  }
  function kaUseEl() {
    return !!(S.keep.custom ? mediaSrc(S.keep.custom) : '') || kaKeepMode() === 'bg';
  }
  function kaNeedsPlay() {
    if (!document.hidden && kaFgSilent) return false;
    if (kaUseEl()) return !(kaEl && !kaEl.paused && !kaEl.ended);
    return !(kaSrc && kaCtx && kaCtx.state === 'running');
  }
  function kaBindUnlockDoc(doc) {
    if (!doc || doc.__yanioKeepUnlock) return;
    doc.__yanioKeepUnlock = 1;
    ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach(function (ev) {
      doc.addEventListener(ev, function () {
        if (!kaArmed) return;
        kaApplyToneVolume();
        if (!document.hidden && kaFgSilent) {
          /* 前台省电待命：手势里只补解锁上下文 / 元素，不持续起播 */
          kaPrimeForeground();
          return;
        }
        /* 自定义音频 / 后台优先依赖 <audio>：刷新后如果浏览器拦了自动播放，
           先落了 WebAudio 兜底，要在下一次手势里补一次 el.play() 升级回去 */
        if (!kaNeedsPlay()) return;
        const now = Date.now();
        if (now - kaUnlockAt < 400) return;
        kaUnlockAt = now;
        /* 手势里允许立刻重试被自动播放拦下的 <audio>，不吃失败冷却 */
        kaElFailAt = 0; kaElFailSrc = '';
        kaPlay();
      }, { passive: true });
    });
  }
  function kaBindFrameUnlock(frame) {
    try { if (frame && frame.contentDocument) kaBindUnlockDoc(frame.contentDocument); } catch (e) {}
  }
  function kaBindFrames() {
    try {
      const list = document.querySelectorAll('iframe');
      for (let i = 0; i < list.length; i++) kaBindFrameUnlock(list[i]);
    } catch (e) {}
  }
  function kaBindUnlock() {
    if (kaBound) return;
    kaBound = true;
    kaBindUnlockDoc(document);
    kaBindFrames();
    /* 聊天 / 手机是同源 iframe：它们里的点击不会冒泡到顶层 document，
       懒加载或刷新后要把解锁手势重新挂进子文档 */
    document.addEventListener('load', function (e) {
      const t = e && e.target;
      if (t && String(t.tagName || '').toUpperCase() === 'IFRAME') kaBindFrameUnlock(t);
    }, true);
  }
  /* 事件驱动恢复：音频/上下文掉线后尽快补播，带冷却避免失败时反复重建元素 */
  function kaRecoverSoon() {
    if (!S.keep.on || kaRecoverTimer) return;
    const now = Date.now();
    if (now - kaRecoverAt < 800) return;
    kaRecoverAt = now;
    kaRecoverTimer = setTimeout(function () {
      kaRecoverTimer = null;
      if (!S.keep.on) return;
      kaApplyToneVolume();
      if (kaNeedsPlay()) kaPlay();
    }, 250);
  }
  function kaRecoverStop() {
    if (kaRecoverTimer) { clearTimeout(kaRecoverTimer); kaRecoverTimer = null; }
  }
  function kaWatchStop() {
    if (kaWatchTimer) { clearTimeout(kaWatchTimer); kaWatchTimer = null; }
    kaWatchDue = 0;
    kaWatchStep = 0;
  }
  /* 后台补播只在隐藏时跑，按 5s → 15s → 60s 退避；回到前台就停并重置 */
  /* 自动策略兜底：有些浏览器刷新后 AudioContext 一创建就是 suspended，不会补发
     onstatechange；这里在隐藏状态主动检查，发现没在运行就临时升级到后台优先 */
  function kaMaybeAutoEscalate() {
    if (!S.keep.on || !document.hidden) return;
    if (S.keep.mode !== 'auto' || kaAutoBg) return;
    if (kaKeepMode() === 'bg') return;
    if (kaCtx && kaCtx.state !== 'running') {
      kaAutoBg = true;
      logKeepEvent('AudioContext 未运行 → 自动切后台优先');
    }
  }
  function kaWatchTick() {
    kaWatchTimer = null;
    kaWatchDue = 0;
    if (!S.keep.on || !document.hidden) { kaWatchStep = 0; return; }
    kaAliveTick();
    kaMaybeAutoEscalate();
    kaApplyToneVolume();
    if (kaNeedsPlay()) kaPlay();
    kaWatchStep = Math.min(kaWatchStep + 1, KA_WATCH_STEPS.length - 1);
    kaWatchSchedule();
  }
  function kaWatchSchedule() {
    if (kaWatchTimer || !S.keep.on || !document.hidden) return;
    const delay = KA_WATCH_STEPS[Math.min(kaWatchStep, KA_WATCH_STEPS.length - 1)];
    kaWatchDue = Date.now() + delay;
    kaWatchTimer = setTimeout(kaWatchTick, delay);
  }
  function kaWatchStart() {
    if (!S.keep.on || !document.hidden) return;
    if (kaWatchTimer) return;
    kaWatchStep = 0;
    kaWatchSchedule();
  }
  function kaSync() {
    if (!S.keep.on) {
      kaArmed = false;
      kaAutoBg = false;
      kaFgSilent = false;
      kaTickStop();
      kaWatchStop();
      kaRecoverStop();
      kaStop();
      return;
    }
    if (S.keep.mode !== 'auto') kaAutoBg = false;
    kaArmed = true;
    kaBindUnlock();
    kaBindFrames();
    kaTickStart();
    if (document.hidden) kaWatchStart(); else kaWatchStop();
    kaApplyToneVolume();
    kaPlay();
  }
  function keepState() {
    const elPlaying = !!(kaEl && !kaEl.paused && !kaEl.ended);
    const elState = kaEl ? (elPlaying ? 'playing' : (kaEl.ended ? 'ended' : 'paused')) : 'none';
    let session = '';
    try {
      if ('audioSession' in navigator && navigator.audioSession) session = navigator.audioSession.type || 'auto';
    } catch (e) {}
    return {
      on: !!S.keep.on,
      audio: !!(elPlaying || (kaSrc && kaCtx && kaCtx.state === 'running')),
      hidden: !!document.hidden,
      since: S.keep.at || 0,
      ms: Math.max(0, Math.round(kaMs + kaClockPending())),
      custom: !!S.keep.custom,
      mode: (S.keep.mode === 'bg' || S.keep.mode === 'auto') ? S.keep.mode : 'mix',
      effective: kaKeepMode(),
      autoBg: !!(S.keep.mode === 'auto' && kaAutoBg && document.hidden),
      fgSilent: !!(S.keep.on && kaFgSilent && !document.hidden),
      ctx: kaCtx ? kaCtx.state : 'none',
      el: kaEl ? {
        state: elState,
        playing: elPlaying,
        paused: !!kaEl.paused,
        ended: !!kaEl.ended,
        volume: Math.round((Number(kaEl.volume) || 0) * 100) / 100,
        readyState: typeof kaEl.readyState === 'number' ? kaEl.readyState : 0
      } : null,
      wantEl: kaUseEl(),
      vol: Math.max(0, Math.min(100, Number(S.keep.vol) || 0)),
      elFail: !!(kaElFailAt && Date.now() - kaElFailAt < KA_EL_COOLDOWN),
      session: session,
      watch: kaWatchTimer ? Math.max(0, kaWatchDue - Date.now()) : 0,
      lastOk: kaLastOkAt || 0
    };
  }
  function keepDiagRows(raw) {
    const st = raw || keepState();
    const rows = [];
    function add(name, ok, state, detail) {
      rows.push({ name: name, ok: !!ok, state: state || (ok ? 'ok' : 'warn'), detail: String(detail == null ? '' : detail) });
    }
    add('后台保活开关', st.on, st.on ? 'ok' : 'warn', st.on ? '已开启' : '未开启');
    add('保活策略', true, 'ok', st.mode === 'bg'
      ? '后台优先（audio + MediaSession + playback）'
      : st.mode === 'auto'
        ? ('自动（当前实际：' + (st.effective === 'bg' ? '后台优先' : '混音优先') + '）')
        : '混音优先（WebAudio + ambient）');
    add('保活音频', st.audio || !!st.fgSilent, st.audio || !!st.fgSilent ? 'ok' : (st.on ? 'warn' : 'ok'),
      st.audio ? '正在播放'
        : st.fgSilent ? '前台省电待命（切后台自动起播）'
          : (st.on ? '尚未起播（可能被自动播放策略拦下，点一下页面重试）' : '未播放'));
    add('AudioContext', st.ctx === 'running' || st.ctx === 'none' || !st.on, st.on && st.ctx !== 'running' && !st.fgSilent ? 'warn' : 'ok',
      st.ctx === 'none' ? '未创建' : st.ctx);
    const elNeed = !!(st.on && st.wantEl && !st.fgSilent);
    add('音频元素', !(elNeed && (!st.el || !st.el.playing)),
      elNeed && (!st.el || !st.el.playing) ? 'warn' : 'ok',
      st.el ? (st.el.state + ' · 音量 ' + st.el.volume + ' · ready ' + st.el.readyState)
        : (st.wantEl ? (st.fgSilent ? '前台省电待命（按需创建）' : '未创建（点一下页面可重试）') : '未创建（当前策略不需要）'));
    if (st.elFail) {
      add('自动切换提示', false, 'warn', '后台优先 <audio> 起播被浏览器拦下，已退回混音兜底；点一下页面即可恢复');
    }
    add('音频会话', true, 'ok', st.session ? st.session : '浏览器不支持 audioSession');
    add('最后一次起播', true, 'ok', st.lastOk ? new Date(st.lastOk).toLocaleTimeString('zh-CN') : '—');
    {
      const ti = keepTodayInfo();
      add('今日保活时段', true, 'ok',
        '累计 ' + keepDurText(ti.total) +
        '（后台 ' + keepDurText(ti.bg) + ' · 前台 ' + keepDurText(ti.fg) + '）' +
        ' · 最长连续 ' + keepDurText(ti.longest) + ' · 连续 ' + ti.runs.length + ' 段 / 中断 ' + ti.breaks + ' 次' +
        ' · 首次开始 ' + (ti.runs.length ? keepClockText(ti.runs[0].s, true) : '—') +
        ' · 最近中断 ' + keepBreakTodayText(ti.from) +
        ' · ' + keepTodaySegsText(ti));
      add('今日保活模式', true, 'ok',
        '混音优先 ' + keepDurText(ti.modes.mix) +
        ' · 后台优先 ' + keepDurText(ti.modes.bg) +
        ' · 自动 ' + keepDurText(ti.modes.auto));
    }
    add('隐藏补播', true, 'ok', st.watch ? ('已排程 · 约 ' + Math.max(1, Math.round(st.watch / 1000)) + 's 后检查') : '前台不跑定时器 / 未开启');
    keepEvents.slice(0, 5).forEach(function (ev) {
      add('最近事件', true, 'ok', new Date(ev.at).toLocaleTimeString('zh-CN') + ' · ' + ev.msg);
    });
    return rows;
  }
  function keepToggle(on) {
    const now = Date.now();
    /* 关掉时先把当前真实时段封口；重新打开等音频真正起播后再另起一段，
       当天历史时段保留 */
    if (!on && S.keep.on) keepMarkBreak(now, '手动关闭保活');
    kaSegClose(now);
    kaSegAt = 0;
    kaSegForceStartAt = 0;
    keepLastDayKey = keepDayKey(now);
    S.keep.on = !!on;
    S.keep.at = on ? now : 0;
    /* 手机端从没手动选过策略就首次开启：直接用推荐的「自动」，否则混音模式在锁屏后容易
       被系统挂起、后台通知也就弹不出来（选过 mix/bg 的人按自己的来） */
    if (on && isPhoneUA() && !S.keep.modeSet && S.keep.mode === 'mix') {
      S.keep.mode = 'auto';
      logKeepEvent('手机首次开启保活 · 自动切到推荐策略 auto');
    }
    /* 每次手动打开都重新计时；关掉后清空，重新打开不会把上一次的时间带过来 */
    kaMs = 0; kaSavedMs = 0; kaBeatAt = 0; kaSaveAt = 0;
    kaBreakAlive();
    kaClearElStall();
    kaAutoBg = false;
    kaFgSilent = false;
    kaElFailAt = 0; kaElFailSrc = '';
    S.keep.ms = 0;
    if (!on) { kaTickStop(); kaRecoverStop(); }
    /* keepAuto 是旧版自动保活标记，留字段兼容旧存档；现在保活只认这里的开关 */
    if (S.notify) S.notify.keepAuto = true;
    if (on) requestPersistStorage();
    logKeepEvent(on ? ('保活已开启 · ' + keepModeName()) : '保活已关闭');
    saveNow();
    kaSync();
    paintGrid();
    announceNotifyHealth();
    try {
      document.querySelectorAll('[data-sys-switch="keep.on"]').forEach(function (b) {
        b.classList.toggle('on', !!S.keep.on);
        b.setAttribute('aria-checked', S.keep.on ? 'true' : 'false');
      });
      document.querySelectorAll('[data-sys-on="keep.on"]').forEach(function (c) {
        c.classList.toggle('off', !S.keep.on);
      });
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () {
    if (!S.keep.on) return;
    if (!document.hidden) {
      /* 回到前台：手机保持持续播放，桌面进省电待命 */
      kaEnterForeground();
      kaPersistMs(false);
      kaWatchStop();
      kaBindFrames();
      syncSummaryNotify(0);
      return;
    }
    /* 切到后台：解除省电待命，按当前策略起播 */
    kaFgSilent = false;
    kaAliveTick();
    kaMaybeAutoEscalate();
    kaApplyToneVolume();
    if (kaNeedsPlay()) kaPlay();
    kaPersistMs(true);
    kaWatchStart();
    const retry = function () {
      if (!S.keep.on || !document.hidden) return;
      kaAliveTick();
      kaMaybeAutoEscalate();
      kaApplyToneVolume();
      if (kaNeedsPlay()) { kaPlay(); }
    };
    setTimeout(retry, 500);
    setTimeout(retry, 1800);
  });
  window.addEventListener('pageshow', function () {
    if (!S.keep.on) return;
    if (!document.hidden) {
      kaEnterForeground();
      kaWatchStop(); kaBindFrames();
      return;
    }
    kaFgSilent = false;
    kaAliveTick();
    kaMaybeAutoEscalate();
    kaApplyToneVolume();
    if (kaNeedsPlay()) kaPlay();
    kaWatchStart();
  });
  window.addEventListener('pagehide', function () {
    if (!S.keep.on) return;
    kaAliveTick();
    const last = S.keep.segs && S.keep.segs[S.keep.segs.length - 1];
    if (last && last.o) keepMarkBreak(Date.now(), '页面关闭');
    kaSegClose(Date.now());
    kaSegAt = 0;
    kaPersistMs(true);
  });
  /* Page Lifecycle：冻结前落盘并记下音频停点；解冻后立刻核对并补播 */
  document.addEventListener('freeze', function () {
    if (!S.keep.on) return;
    kaAliveTick();
    const last = S.keep.segs && S.keep.segs[S.keep.segs.length - 1];
    if (last && last.o) keepMarkBreak(Date.now(), '页面冻结');
    kaSegClose(Date.now());
    kaSegAt = 0;
    kaPersistMs(true);
  });
  document.addEventListener('resume', function () {
    if (!S.keep.on) return;
    if (!document.hidden) {
      kaEnterForeground();
      kaWatchStop(); kaBindFrames();
      return;
    }
    kaFgSilent = false;
    kaMaybeAutoEscalate();
    kaApplyToneVolume();
    if (kaNeedsPlay()) kaPlay();
    kaAliveTick();
    kaWatchStart();
  });
  /* 自定义保活音频存在 IndexedDB 里，异步读完后再起播；没读完前先用默认静音兜底 */
  window.addEventListener('yanio-media-ready', function () {
    if (S.keep.on) kaPlay();
  });

  /* ================= 通知 =================
     前台：桌面顶部横幅（showBanner，默认开）。
     后台：页面切到后台 / 锁屏后，横幅没人看得见，改由 Service Worker 的
     reg.showNotification 交给系统通知（默认开）。纯本地站点没有推送服务端：
     页面被系统彻底回收后弹不出，回来自动补看消息，不丢。 */
  /* 通知权限：兼容回调式（旧 Safari / iOS 主屏幕）与 Promise 式；同时只挂一次请求 */
  let notifyPermPromise = null;
  function requestNotify() {
    if (!('Notification' in window)) return Promise.resolve('unsupported');
    if (Notification.permission === 'granted') return Promise.resolve('granted');
    if (Notification.permission === 'denied') return Promise.resolve('denied');
    if (notifyPermPromise) return notifyPermPromise;
    notifyPermPromise = new Promise(function (resolve) {
      let done = false;
      let timer = null;
      const finish = function (res) {
        if (done) return;
        done = true;
        if (timer) { clearTimeout(timer); timer = null; }
        let out = res;
        if (out !== 'granted' && out !== 'denied') {
          try { out = Notification.permission; } catch (e) {}
        }
        if (out !== 'granted' && out !== 'denied') out = 'default';
        notifyPermPromise = null;
        resolve(out);
      };
      timer = setTimeout(function () { finish('default'); }, 120000);
      try {
        const ret = Notification.requestPermission(function (res) { finish(res); });
        if (ret && typeof ret.then === 'function') {
          ret.then(function (res) { finish(res); }, function () { finish('denied'); });
        } else if (typeof ret === 'string') {
          finish(ret);
        }
      } catch (e) {
        finish('denied');
      }
    });
    return notifyPermPromise;
  }
  function isPhoneUA() {
    try {
      return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
        /iPad|iPhone|iPod/.test(navigator.platform || '') ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    } catch (e) { return false; }
  }
  function isIOSUA() {
    try {
      return /iPad|iPhone|iPod/.test(navigator.userAgent || '') ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    } catch (e) { return false; }
  }
  function isStandalone() {
    try {
      if (navigator.standalone === true) return true;
      return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    } catch (e) { return false; }
  }
  /* ================= 设备 / 浏览器适配档案 =================
     同一套通知能力在 iOS Safari、安装态 PWA、安卓各家浏览器、应用内 WebView、
     桌面 Chrome / Safari / Firefox 上差异很大。这里按 UA + 能力探测生成一份档案：
     · 运行期按 supports* 裁剪通知 payload（actions / vibrate / renotify / badge / 字数）；
     · 权限申请、提示文案、测试入口按 status 拦截并给出对应系统的开启路径；
     · 通知弹窗页展示本机设备 / 浏览器、能力矩阵与品牌专属的保活 / 电池设置步骤。 */
  function parseIOSVer(ua) {
    let m = /OS (\d+)[_.](\d+)/.exec(ua || '');
    if (m) return { major: Number(m[1]), minor: Number(m[2]) };
    m = /Version\/(\d+)(?:\.(\d+))?/.exec(ua || '');
    if (m) return { major: Number(m[1]), minor: Number(m[2] || 0) };
    return { major: 0, minor: 0 };
  }
  function refreshDeviceProfile() { return deviceProfile(); }
  /* 每次现算：UA 静态字段 + standalone / 权限 / SW 等动态状态都不缓存，
     避免页面切到独立应用模式或能力变化后仍用旧结论；必要时可点「重新检测设备」。 */
  function deviceProfile() {
    const ua = navigator.userAgent || '';
    const uad = (navigator.userAgentData && typeof navigator.userAgentData === 'object') ? navigator.userAgentData : null;
    const uadBrands = uad && Array.isArray(uad.brands)
      ? uad.brands.map(function (b) { return b && b.brand ? String(b.brand) : ''; }).filter(Boolean).join(' ') : '';
    const uadPlatform = uad && uad.platform ? String(uad.platform) : '';
    const plat = navigator.platform || '';
    const touchMac = plat === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
    const iOS = /iPad|iPhone|iPod/i.test(ua) || /iPad|iPhone|iPod/.test(plat) || touchMac;
    const android = /Android/i.test(ua);
    const harmony = /HarmonyOS|OpenHarmony|ArkWeb/i.test(ua);
    const mac = /Macintosh|Mac OS X/i.test(ua) && !iOS;
    const win = /Windows/i.test(ua);
    const iosVer = iOS ? parseIOSVer(ua) : { major: 0, minor: 0 };
    const inAppName = /MicroMessenger/i.test(ua) ? '微信内置浏览器'
      : /(^|[\s;\/])QQ\//i.test(ua) && !/MQQBrowser/i.test(ua) ? 'QQ 内置浏览器'
        : /Weibo/i.test(ua) ? '微博内置浏览器'
          : /DingTalk/i.test(ua) ? '钉钉内置浏览器'
            : /Lark\//i.test(ua) || /Feishu/i.test(ua) ? '飞书内置浏览器'
              : /AlipayClient/i.test(ua) ? '支付宝内置浏览器'
                : /FBAN|FBAV|Instagram|Line\//i.test(ua) ? '应用内置浏览器' : '';
    const knownMobileBrowser = /Chrome|CriOS|Firefox|FxiOS|Edg|EdgiOS|Safari|HuaweiBrowser|HonorBrowser|MiuiBrowser|HeyTapBrowser|VivoBrowser|SamsungBrowser|UCBrowser|Quark|MQQBrowser/i.test(ua);
    const webview = !inAppName && (android || harmony) &&
      (/;\s*wv\)/i.test(ua) || (!knownMobileBrowser && (/ArkWeb\//i.test(ua) || /AppleWebKit/i.test(ua))));
    let browser = '未知浏览器';
    if (inAppName) browser = inAppName;
    else if (/EdgiOS|EdgA|\bEdg\//i.test(ua)) browser = 'Edge';
    else if (/Firefox|FxiOS/i.test(ua)) browser = 'Firefox';
    else if (/CriOS/i.test(ua)) browser = 'Chrome';
    else if (/SamsungBrowser/i.test(ua)) browser = '三星浏览器';
    else if (/UCBrowser/i.test(ua)) browser = 'UC 浏览器';
    else if (/Quark/i.test(ua)) browser = '夸克浏览器';
    else if (/MQQBrowser/i.test(ua)) browser = 'QQ 浏览器';
    else if (/MiuiBrowser/i.test(ua)) browser = '小米浏览器';
    else if (/HuaweiBrowser/i.test(ua)) browser = '华为浏览器';
    else if (/HonorBrowser/i.test(ua)) browser = '荣耀浏览器';
    else if (/HeyTapBrowser/i.test(ua)) browser = 'OPPO 浏览器';
    else if (/VivoBrowser/i.test(ua)) browser = 'vivo 浏览器';
    else if (/Chrome|Chromium/i.test(ua)) browser = 'Chrome';
    else if (/Safari/i.test(ua)) browser = 'Safari';
    else if (webview) browser = '系统 WebView';
    else if (uadBrands) {
      if (/Edge/i.test(uadBrands)) browser = 'Edge';
      else if (/Opera|OPR/i.test(uadBrands)) browser = 'Opera';
      else if (/Brave/i.test(uadBrands)) browser = 'Brave';
      else if (/Samsung/i.test(uadBrands)) browser = '三星浏览器';
      else if (/Chrome|Chromium/i.test(uadBrands)) browser = 'Chrome';
    }
    let brand = '';
    if (/HONOR/i.test(ua)) brand = '荣耀';
    else if (/HUAWEI/i.test(ua)) brand = '华为';
    else if (/XIAOMI|REDMI|POCO|MIUI/i.test(ua)) brand = '小米 / 红米';
    else if (/ONEPLUS/i.test(ua)) brand = '一加';
    else if (/REALME/i.test(ua)) brand = 'realme';
    else if (/OPPO|CPH\d|PG[A-Z]\d/i.test(ua)) brand = 'OPPO';
    else if (/IQOO/i.test(ua)) brand = 'iQOO';
    else if (/VIVO/i.test(ua)) brand = 'vivo';
    else if (/SAMSUNG|SM-[A-Z0-9]/i.test(ua)) brand = '三星';
    else if (/MEIZU/i.test(ua)) brand = '魅族';
    else if (/PIXEL/i.test(ua)) brand = 'Google Pixel';
    else if (/MOTOROLA|MOTO/i.test(ua)) brand = '摩托罗拉';
    let model = '';
    const mm = /Android[^;)]*;\s*([^;)]+?)\s+Build\//i.exec(ua);
    if (mm) {
      const cand = mm[1].trim();
      if (cand && cand !== 'K' && !/^wv$/i.test(cand)) model = cand;
    }
    if (!brand && model) {
      if (/^(SM|SAMSUNG)/i.test(model)) brand = '三星';
      else if (/^(Pixel|G)/i.test(model)) brand = 'Google Pixel';
      else if (/^(CPH|PG)/i.test(model)) brand = 'OPPO';
      else if (/^(V\d{4}|iQOO)/i.test(model)) brand = 'vivo / iQOO';
      else if (/^(M\d{4}|Redmi|Mi)/i.test(model)) brand = '小米 / 红米';
    }
    let os, osLabel;
    if (iOS) {
      os = 'ios';
      osLabel = (touchMac || /iPad/i.test(ua) ? 'iPadOS' : 'iOS') +
        (iosVer.major ? ' ' + iosVer.major + (iosVer.minor ? '.' + iosVer.minor : '') : '');
    } else if (harmony) {
      os = 'harmony';
      const hv = /HarmonyOS[\s\/]*([\d.]+)?/i.exec(ua);
      osLabel = 'HarmonyOS / 鸿蒙' + (hv && hv[1] ? ' ' + hv[1] : '');
    } else if (android) {
      os = 'android';
      const av = /Android\s+([\d.]+)/i.exec(ua);
      osLabel = 'Android' + (av ? ' ' + av[1] : '');
    } else if (mac) { os = 'mac'; osLabel = 'macOS'; }
    else if (win) { os = 'windows'; osLabel = 'Windows'; }
    else if (/Linux|CrOS/i.test(ua)) { os = 'linux'; osLabel = /CrOS/i.test(ua) ? 'ChromeOS' : 'Linux'; }
    else { os = 'other'; osLabel = '未知系统'; }
    if (os === 'other' && uadPlatform) {
      const up = uadPlatform.toLowerCase();
      if (/android/.test(up)) { os = 'android'; osLabel = 'Android'; }
      else if (/ios/.test(up)) { os = 'ios'; osLabel = 'iOS'; }
      else if (/mac/.test(up)) { os = 'mac'; osLabel = 'macOS'; }
      else if (/win/.test(up)) { os = 'windows'; osLabel = 'Windows'; }
    }
    const chromiumEngine = !iOS && !inAppName && !webview && /Chrome|Chromium|Edg\//i.test(ua);
    const vendorChromium = chromiumEngine && /UCBrowser|Quark|MQQBrowser|MiuiBrowser|HuaweiBrowser|HonorBrowser|HeyTapBrowser|VivoBrowser|OPPO|SamsungBrowser/i.test(ua);
    const chromiumFull = chromiumEngine && !vendorChromium;
    const firefox = /Firefox|FxiOS/i.test(ua);
    const safari = /Safari/i.test(ua) && !/Chrome|CriOS|Chromium|Edg|EdgiOS|FxiOS|OPPO|Vivo|Miui|Huawei|Honor|HeyTapBrowser|UCBrowser|Quark|MicroMessenger|MQQBrowser|SamsungBrowser/i.test(ua);
    const standalone = isStandalone();
    const notifApi = ('Notification' in window);
    const swApi = ('serviceWorker' in navigator);
    const iosTooOld = !!(iOS && iosVer.major > 0 && (iosVer.major < 16 || (iosVer.major === 16 && iosVer.minor < 4)));
    let status = 'ok';
    if (!window.isSecureContext) status = 'http';
    else if (inAppName) status = 'inapp';
    else if (webview) status = 'webview';
    else if (iOS) {
      if (!standalone) status = 'install';
      else if (iosTooOld) status = 'ios-old';
      else if (!notifApi) status = 'no-notification';
      else if (!swApi) status = 'no-sw';
    } else if (!notifApi) status = 'no-notification';
    else if (!swApi) status = 'no-sw';
    const supportsActions = chromiumFull;
    const supportsVibrate = chromiumFull;
    const supportsRenotify = chromiumFull;
    const supportsRequire = chromiumFull;
    const supportsBadge = chromiumEngine;
    const supportsFixedTag = chromiumFull;
    const supportsSilent = chromiumEngine;
    const limited = !!((mac && safari) || vendorChromium);
    const bodyMax = iOS ? 88 : (isPhoneUA() ? 120 : (firefox ? 140 : 160));
    const titleMax = iOS ? 42 : (isPhoneUA() ? 54 : 72);
    const keepModeRecommended = isPhoneUA() ? 'auto' : 'mix';
    const label = [osLabel, brand, model, browser + (standalone ? '（独立应用）' : '')].filter(Boolean).join(' · ');
    return {
      ua: ua, os: os, osLabel: osLabel, iOS: iOS, android: android, harmony: harmony, mac: mac, win: win,
      iosVer: iosVer, iosTooOld: iosTooOld, standalone: standalone,
      inApp: !!inAppName, inAppName: inAppName, webview: webview,
      browser: browser, chromiumEngine: chromiumEngine, chromiumFull: chromiumFull, vendorChromium: vendorChromium,
      firefox: firefox, safari: safari, brand: brand, model: model, uadBrands: uadBrands,
      notifApi: notifApi, swApi: swApi, secure: !!window.isSecureContext,
      status: status,
      supportsActions: supportsActions, supportsVibrate: supportsVibrate, supportsRenotify: supportsRenotify,
      supportsRequire: supportsRequire, supportsBadge: supportsBadge, supportsFixedTag: supportsFixedTag,
      supportsSilent: supportsSilent, limited: limited,
      bodyMax: bodyMax, titleMax: titleMax, keepModeRecommended: keepModeRecommended, label: label
    };
  }
  function deviceStatusShort(p) {
    p = p || deviceProfile();
    switch (p.status) {
      case 'http': return '需要 HTTPS';
      case 'inapp': return '应用内浏览器';
      case 'webview': return '系统 WebView';
      case 'install': return '需添加到主屏幕';
      case 'ios-old': return 'iOS 版本过低';
      case 'no-notification': return '浏览器不支持通知';
      case 'no-sw': return '不支持后台通道';
      default: return p.limited ? '已适配 · 建议实测' : '已适配';
    }
  }
  function deviceStatusHint(p) {
    p = p || deviceProfile();
    switch (p.status) {
      case 'http': return '当前不是 HTTPS（本机 localhost 除外）：浏览器不会给网页通知权限，请用 HTTPS 线上地址打开。';
      case 'inapp': return '当前在' + (p.inAppName || '应用内浏览器') + '里打开，内置浏览器通常不支持后台系统通知：建议点右上角「在浏览器打开」改用系统浏览器；也可以点「后台通知测试 / 强制尝试」试一次并查看实测结果。';
      case 'webview': return '当前是 Android 系统 WebView / ArkWeb 内置页面，后台通知通常不稳定：建议用系统浏览器（Chrome / Edge / 手机自带浏览器）打开本站；也可以点「后台通知测试 / 强制尝试」试一次。';
      case 'install': return 'iPhone / iPad 的 Safari 标签页不能弹系统通知：请点浏览器「分享」→「添加到主屏幕」，再从主屏幕图标打开并在弹窗里允许通知（需要 iOS 16.4 及以上）。';
      case 'ios-old': return '当前 iOS 版本低于 16.4，不支持网页系统通知；升级系统后把本站添加到主屏幕，再从主屏幕图标打开。';
      case 'no-notification': return '当前浏览器不支持系统通知 API：请换 Chrome / Edge / Safari / Firefox 或手机系统自带浏览器打开。';
      case 'no-sw': return '当前浏览器不支持后台通知通道（Service Worker）：请换 Chrome / Edge / Safari / Firefox 打开。';
      default: return '';
    }
  }
  /* 真正无法尝试系统通知的环境才硬拦截；WebView / 应用内 / 无 SW 放宽为可强制尝试 */
  function deviceHardBlock(p) {
    p = p || deviceProfile();
    return p.status === 'http' || p.status === 'install' || p.status === 'ios-old';
  }
  function deviceCapabilityText(p) {
    p = p || deviceProfile();
    return [
      '系统通知：' + (p.notifApi ? '支持' : '不支持'),
      'Service Worker：' + (p.swApi ? '支持' : '不支持'),
      '通知动作：' + (p.supportsActions ? '回复 / 标已读' : '降级为点击直达'),
      '会话合并：' + ((p.android || p.harmony) ? '同会话新通知替换旧通知' : (p.supportsFixedTag ? '固定 tag 替换' : '逐条提醒 + 读后清理')),
      '通知图标：' + (p.supportsBadge ? '头像缩略图 + 角标' : '按系统支持显示'),
      '独立应用：' + (p.standalone ? '已安装' : '建议添加到主屏幕')
    ].join(' · ');
  }
  function deviceAdaptSteps(p) {
    p = p || deviceProfile();
    const steps = [];
    if (p.status === 'http') {
      steps.push('请用 HTTPS 地址打开本站（本机 127.0.0.1 / localhost 除外），否则浏览器不提供通知权限。');
      return steps;
    }
    if (p.status === 'inapp') {
      steps.push('点击右上角「在浏览器打开」，改用系统浏览器（Chrome / Safari / 手机自带浏览器）访问本站。');
      steps.push('在系统浏览器里允许通知；建议再按引导「添加到主屏幕」，从桌面图标打开。');
      return steps;
    }
    if (p.status === 'webview') {
      steps.push('不要在 App 内置 WebView 中使用后台通知；请复制网址到系统浏览器打开。');
      return steps;
    }
    if (p.iOS) {
      if (!p.standalone) steps.push('点 Safari 底部「分享」→「添加到主屏幕」，再从主屏幕里的 yanio 图标打开。');
      if (p.iosTooOld) steps.push('网页系统通知需要 iOS 16.4 及以上，请先升级系统。');
      steps.push('从主屏幕图标打开后，在通知权限弹窗里点「允许」；之后可在 设置 → 通知 → yanio 调整横幅与声音。');
      steps.push('开启低电量模式或长时间锁屏后系统可能暂停后台页面；保活策略推荐用「自动」或「后台优先」。');
      return steps;
    }
    if (p.android || p.harmony) {
      const br = p.browser || '浏览器';
      const appEntry = p.standalone ? ('已安装的「yanio」应用（系统设置里通常显示为 yanio 或桌面图标同名，不是 ' + br + '）') : br;
      steps.push('在' + br + '打开本站并允许通知；若被拒绝，去' + br + '设置 → 网站设置 / 隐私 → 通知 → 找到本站改为允许。');
      steps.push('手机设置 → 应用管理 → ' + appEntry + ' → 通知：打开通知总开关，并单独开启「悬浮通知 / 横幅通知」「锁屏通知」「声音」「振动」；点进通知类别（如 站点 / Sites / 默认）把重要程度设为「高 / 紧急」，关闭「静默通知 / 静音」。');
      if (p.standalone) steps.push('如果系统里同时有 Chrome 和 yanio 两个应用通知项，两个都要允许通知：独立应用的通知归 yanio，普通标签页归 ' + br + '。');
      if (/华为|荣耀/.test(p.brand)) steps.push('华为 / 荣耀后台限制：手机设置 → 应用 → 应用启动管理 → ' + br + '（及 yanio）→ 关闭自动管理，允许自启动、关联启动和后台活动。');
      else if (/小米|红米/.test(p.brand)) steps.push('小米 / 红米后台限制：手机设置 → 应用设置 → 应用管理 → ' + br + '（及 yanio）→ 省电策略 → 无限制，并允许自启动；通知管理里确认未开启「静默通知」。');
      else if (/OPPO|一加|realme/i.test(p.brand)) steps.push('OPPO / 一加 / realme 后台限制：手机设置 → 电池 → 应用耗电管理 → ' + br + '（及 yanio）→ 允许完全后台行为 / 允许自启动。');
      else if (/vivo|iQOO/i.test(p.brand)) steps.push('vivo / iQOO 后台限制：手机设置 → 电池 → 后台耗电管理 → ' + br + '（及 yanio）→ 允许后台高耗电，并在 i 管家允许自启动。');
      else if (/三星/.test(p.brand)) steps.push('三星后台限制：手机设置 → 电池 → 后台使用限制 → 从不休眠的应用 → 加入' + br + '（及 yanio）。');
      else steps.push('安卓后台限制：手机设置 → 电池 → 关闭对' + br + '（及 yanio）的电池优化 / 允许后台活动，否则锁屏后可能收不到通知。');
      steps.push('不要从聊天 App 的内置浏览器使用；建议用系统浏览器「添加到主屏幕」，并开启后台保活（推荐「自动」策略）。');
      steps.push('自检：控制中心 → 通知弹窗 → 「后台通知测试」，切到后台后必须看到屏幕顶部弹出横幅才算悬浮通知成功；只在通知栏出现说明系统仍把它当静音 / 低优先级通知。');
      return steps;
    }
    if (p.safari) {
      steps.push('Safari → 设置 → 网站 → 通知 → 找到本站允许；同时确认 系统设置 → 通知 → Safari 已开启通知。');
      steps.push('macOS 上网页推送可能需要把站点添加到 Dock / 独立应用，并允许 Safari 的系统通知权限。');
    } else if (p.firefox) {
      steps.push('Firefox → 设置 → 隐私与安全 → 权限 → 通知 → 允许本站；或点地址栏左侧锁图标 → 权限 → 通知。');
      steps.push('确认系统设置 → 通知 → Firefox 已开启；勿扰 / 专注助手模式下系统可能不显示横幅。');
    } else if (p.chromiumEngine) {
      steps.push('浏览器地址栏左侧图标 → 网站设置 → 通知 → 允许；或在设置 → 隐私和安全 → 网站设置 → 通知里允许本站。');
      steps.push('确认系统设置 → 通知 → ' + (p.browser || '浏览器') + ' 已开启，且没有开启勿扰 / 专注助手。');
    } else {
      steps.push('在浏览器网站设置里允许本站通知，并确认系统通知总开关已打开。');
    }
    if (p.limited) {
      steps.push('这个浏览器 / 系统组合对网页通知支持不完全一致：请在通知页点一次「后台通知测试」确认实际能弹；失败时换 Chrome / Edge / 系统认证浏览器。');
    }
    if (!isPhoneUA()) steps.push('桌面端建议后台保活用「混音优先」：浏览器后台仍可运行 AudioContext 生成通知。');
    return steps;
  }
  /* 第一次点页面时顺手请求通知权限。
     只弹一次（asked 记在本机设置里），不打断公告、控制中心和功能页里的操作。
     不再「替用户自动开启后台保活」：保活开关只认控制中心的手动开关。 */
  let notifyBootBound = false;
  function armNotifyBoot() {
    if (notifyBootBound || !S.notify.on) return;
    if (!('Notification' in window)) return;
    if (deviceProfile().status !== 'ok') return;   /* 非安装态 / 应用内浏览器 / 旧 iOS 等先留给设置页提示 */
    const p = Notification.permission;
    if (p !== 'default' || S.notify.asked === true) return;
    notifyBootBound = true;
    let done = false;
    const onTap = function (e) {
      if (done) return;
      try {
        const t = e && e.target;
        if (t && t.closest && t.closest('.ctrl-layer,#panel,.ctrl-ask,#home-notify-check,[data-sys-switch],[data-sys-act]')) return;
      } catch (err) {}
      done = true;
      try { document.removeEventListener('click', onTap, true); } catch (err) {}
      if (!S.notify.on || !('Notification' in window) || Notification.permission !== 'default') return;
      if (S.notify.asked === true) return;
      requestNotify().then(function (res) {
        /* 用户关掉弹窗 / 没选（default）：不记 asked，下次进站还能再问一次；
           granted / denied 才落盘，避免没完没了地弹 */
        if (res === 'default') { paintGrid(); return; }
        S.notify.asked = true;
        /* 首次点击触发的权限询问记账，不是用户改设置 */
        const askWrite = function () { saveNow(); };
        if (Y.util && Y.util.quiet) Y.util.quiet(askWrite); else askWrite();
        if (res === 'granted') {
          requestPersistStorage();
          ensureSW();
          announceNotifyHealth();
          showKeepGuide();
          toast('通知已允许，锁屏后也会弹消息');
          paintGrid();
        } else if (res === 'denied') {
          toast('通知权限被拒绝，可在浏览器网站设置里重新允许');
          paintGrid();
        }
      });
    };
    try { document.addEventListener('click', onTap, true); } catch (e) {}
  }
  function notifyBgShort() {
    if (!S.notify.on) return '未开启';
    const p = deviceProfile();
    if (p.status === 'install') return '需添加到主屏幕';
    if (p.status === 'inapp') return '应用内（可试）';
    if (p.status === 'webview') return 'WebView（可试）';
    if (p.status === 'ios-old') return 'iOS 版本过低';
    if (p.status !== 'ok') return '后台不支持';
    if (Notification.permission === 'denied') return '后台被拒';
    if (Notification.permission !== 'granted') return '待授权';
    if (!(swReg && swReg.active)) return '后台准备中';
    return '后台已就绪';
  }
  let persistAsked = false;
  function requestPersistStorage() {
    if (persistAsked) return;
    persistAsked = true;
    try {
      if (navigator.storage && typeof navigator.storage.persist === 'function') {
        const p = navigator.storage.persist();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    } catch (e) {}
  }
  function pwaInstallHintText() {
    const p = deviceProfile();
    if (p.standalone) return '已从主屏幕 / 独立应用方式打开，后台存活与系统通知会更稳。';
    if (p.iOS) return 'iPhone / iPad：点浏览器底部「分享」→「添加到主屏幕」，再从主屏幕图标打开；iOS 16.4 及以上才支持网页系统通知与后台存活。';
    if (p.android || p.harmony) return '手机浏览器：点菜单 →「添加到主屏幕」或「安装应用」，从桌面图标打开后后台存活、系统通知与应用角标会更稳。';
    if (p.safari) return 'macOS Safari：菜单栏「文件」→「添加到程序坞」把本站装成网页应用，更容易获得系统通知与后台存活。';
    return '桌面 Chrome / Edge：点地址栏右侧的「安装」图标把本站装成应用，窗口独立、后台存活与角标更稳。';
  }
  function notifyHintText() {
    const p = deviceProfile();
    if (p.status !== 'ok') return deviceStatusHint(p);
    if (!('Notification' in window)) return deviceStatusHint({ status: 'no-notification' });
    if (Notification.permission === 'denied') {
      if (p.iOS) return '通知权限被拒绝：去 设置 → 通知 → yanio → 允许通知；再回到站内刷新。';
      if (p.firefox) return '通知权限被拒绝：点地址栏左侧锁图标 → 权限 → 通知 → 允许；或 Firefox 设置 → 隐私与安全 → 权限 → 通知里找到本站允许。';
      if (p.safari) return '通知权限被拒绝：Safari → 设置 → 网站 → 通知 → 找到本站允许；同时确认 系统设置 → 通知 → Safari 已开启。';
      if (p.chromiumEngine) return '通知权限被拒绝：点地址栏左侧图标 → 网站设置 → 通知 → 允许；' + (p.android || p.harmony ? '再去手机设置 → 应用管理 → ' + (p.browser || '浏览器') + ' → 通知 打开总开关。' : '并确认系统已允许浏览器通知。');
      return '通知权限被拒绝，请到浏览器网站设置里重新允许本站通知。';
    }
    if (Notification.permission !== 'granted') return '还没拿到通知权限：点「申请权限」，或在页面任意处点一下并在弹窗里点允许；没允许之前后台不会弹。';
    if (isPhoneUA() && !S.keep.on) return '手机锁屏后系统会冻结页面：请打开「后台保活」，否则消息不会在后台生成、通知也弹不出来；即使打开保活，系统省电或内存不足时仍可能截断后台运行，这属于设备限制。';
    if (swErr) return '后台通知通道没就绪（' + swErr + '）：刷新页面后再试一次。';
    return '页面切到后台 / 锁屏后，TA 的新消息、短信、私信和动态改用系统通知弹出；点通知直接回到对应页面。纯本地站点在被系统彻底回收 / 截断后台期间弹不出，回来自动补看。';
  }
  const NOTIFY_ICON = 'assets/icons/png/yanio-256.png';
  const NOTIFY_BADGE = 'assets/icons/png/yanio-96.png';
  let swReg = null, swPromise = null, swErr = '';
  function absAsset(p) {
    try { return new URL(p, location.href).href; } catch (e) { return p; }
  }
  /* 联系人头像：通知弹窗优先显示 TA 的头像，没设头像再退回应用图标。
     头像按场景取对应身份库（聊天 / 通讯录 / 动态及私信），独立库时互不串；
     mref 走媒体库换成 dataURL，系统通知直接拿这份 dataURL 当 icon。 */
  function resolveAvaSrc(v) {
    const s = String(v || '').trim();
    if (!s) return '';
    if (s.indexOf('mref:') === 0) {
      try {
        const m = window.Y && Y.store && Y.store.media;
        return m && m.src ? (m.src(s) || '') : '';
      } catch (e) { return ''; }
    }
    return /^(data:image\/|blob:|https?:\/\/|\/|\.\/|assets\/)/i.test(s) ? s : '';
  }
  function peerAvatar(ctx, cid) {
    ctx = ctx === 'sms' ? 'sms' : ctx === 'moments' ? 'moments' : 'chat';
    let useCid = cid ? String(cid) : '';
    if (useCid) {
      try {
        const C = contactsLink();
        if (C && C.get && !C.get(useCid)) useCid = '';
      } catch (e) {}
    }
    let src = '';
    try {
      const ID = window.Y && Y.store && Y.store.identity;
      const v = ID && ID.get ? ID.get(ctx, useCid || undefined) : null;
      if (v && v.peerAvatar) src = v.peerAvatar;
    } catch (e) {}
    /* 指定了联系人 id 时只认这位联系人自己的名片，别再退回默认联系人的旧根字段 */
    if (!src && !useCid) {
      try {
        const raw = JSON.parse(localStorage.getItem('yanio.chat.style.v1') || 'null');
        if (raw) {
          const view = raw.idPool === 'split' && raw.idViews ? raw.idViews[ctx] : null;
          if (view && view.peerAvatar) src = view.peerAvatar;
          if (!src) src = raw.peerAvatar || '';
        }
      } catch (e) {}
    }
    return resolveAvaSrc(src);
  }
  /* 系统通知头像缩略图：大 dataURL 在部分安卓上会让 showNotification 被拒，
     统一缩到 96px 方形再塞进 icon；按源地址缓存。
     http(s) 头像也拉进 canvas 转 dataURL（跨域失败 / 画布污染就退回应用图标），
     避免远程图标在部分安卓上读不到或被拒。 */
  const notifyIconCache = Object.create(null);
  function shrinkNotifyIcon(src) {
    if (!src) return Promise.resolve(absAsset(NOTIFY_ICON));
    const remote = /^https?:\/\//i.test(src);
    if (!/^(data:|blob:)/i.test(src) && !remote) return Promise.resolve(src);
    if (notifyIconCache[src]) return notifyIconCache[src];
    const fallback = remote ? absAsset(NOTIFY_ICON) : src;
    const p = new Promise(function (resolve) {
      try {
        const img = new Image();
        if (remote) { try { img.crossOrigin = 'anonymous'; } catch (e) {} }
        img.onload = function () {
          try {
            const w = img.naturalWidth || img.width || 0;
            const h = img.naturalHeight || img.height || 0;
            if (!w || !h) { resolve(fallback); return; }
            const size = 96;
            const c = document.createElement('canvas');
            c.width = size; c.height = size;
            const g = c.getContext('2d');
            if (!g) { resolve(fallback); return; }
            const s = Math.min(w, h);
            g.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, size, size);
            const out = c.toDataURL('image/png');
            resolve(out && (!remote || out.length < src.length || out.length < 40000) ? out : fallback);
          } catch (e) { resolve(fallback); }
        };
        img.onerror = function () { resolve(fallback); };
        img.src = src;
      } catch (e) { resolve(fallback); }
    });
    const keys = Object.keys(notifyIconCache);
    if (keys.length >= 24) delete notifyIconCache[keys[0]];
    notifyIconCache[src] = p;
    return p;
  }
  /* 只有联系人发来的通知才挂联系人头像；测试 / 系统提醒（yanio、动态提醒）仍用应用图标 */
  function notifyAvatar(kind, name, cid) {
    const n = String(name || '').trim();
    if (!n || n === 'yanio' || n === '动态提醒' || n.indexOf('yanio ·') === 0) return '';
    const ctx = kind === 'sms' ? 'sms' : (kind === 'social' || kind === 'dm') ? 'moments' : 'chat';
    return peerAvatar(ctx, cid);
  }
  /* 通知来源：聊天 / 短信 / 私信 / 动态 / 触碰 / 雪迹 / 查手机，标题前统一加 [来源] 前缀 */
  function notifySrcLabel(kind, route) {
    const k = String(kind || ''), r = String(route || '');
    if (r === 'touch') return '触碰';
    if (r === 'xueji') return '雪迹';
    if (r === 'phone') return '手机';
    if (r === 'qchat-chat') return 'qchat';
    if (r === 'vchat-chat') return 'vchat';
    if (r === 'tchat-chat') return 'tchat';
    if (r === 'music-dm') return '音乐私信';
    if (r === 'reading' || k === 'reading') return '阅读';
    if (r === 'vchat') return '朋友圈';
    if (r === 'qchat') return 'qchat 动态';
    if (k === 'sms' || r === 'sms') return '短信';
    if (k === 'dm' || r === 'dm') return '私信';
    if (k === 'social' || r === 'moments') return '动态';
    if (k === 'call') return '通话';
    if (k === 'msg' || r === 'chat' || !k) return '聊天';
    return '';
  }
  function notifyTitle(name, kind, route) {
    const n = String(name || '').trim() || 'TA';
    if (/^\[[^\]]+\]\s/.test(n)) return n;
    if (n === 'yanio' || n.indexOf('yanio ·') === 0) return n;
    const label = notifySrcLabel(kind, route);
    if (!label || n.indexOf(label) === 0) return n;
    return '[' + label + '] ' + n;
  }
  /* 部分安卓 / 手机锁屏的通知卡不渲染 timestamp（浏览器传了也不显示时间），
     把发消息的时分直接写进标题里，保证任何系统弹窗都能看到时间 */
  function notifyTimeTitle(title, ts) {
    const n = String(title || '').trim();
    if (!n || n === 'yanio' || n.indexOf('yanio ·') === 0) return n;
    const d = new Date(Number(ts) || Date.now());
    const hhmm = pad(d.getHours()) + ':' + pad(d.getMinutes());
    if (n.indexOf(hhmm) >= 0) return n;
    return n + ' · ' + hhmm;
  }
  /* SW 从 installing → activated 时主动刷新通知页 / 首页检查胶囊 / 诊断里的通道状态 */
  function watchSW(reg) {
    if (!reg || reg.__yanioWatched) return;
    reg.__yanioWatched = true;
    const onActive = function () {
      if (!reg.active) return;
      swReg = reg;
      swErr = '';
      try { syncSys(document); } catch (e) {}
      try { paintGrid(); } catch (e) {}
      try { announceNotifyHealth(); } catch (e) {}
    };
    const track = function (w) {
      if (!w) return;
      if (w.state === 'activated') { onActive(); return; }
      try {
        w.addEventListener('statechange', function () {
          if (w.state === 'activated') onActive();
        });
      } catch (e) {}
    };
    try {
      reg.addEventListener('updatefound', function () {
        try { track(reg.installing); } catch (e) {}
      });
    } catch (e) {}
    track(reg.installing);
    track(reg.waiting);
    track(reg.active);
  }
  function ensureSW() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return Promise.resolve(null);
    /* 后台通知离不开 SW；本机调试也注册，但默认不带 local=1，
       这样 sw.js 的离线缓存是关的（不会把改完的文件缓存成旧版）。
       要看离线兜底再加 ?sw=1，注册时才会带 local=1。 */
    const host = location.hostname;
    const local = /^(localhost|127\.0\.0\.1|::1|\[::1\])$/.test(host) || /\.local$/.test(host);
    const forceLocal = /[?&]sw=1(&|$)/.test(location.search);
    if (swReg && !swReg.active) { swReg = null; swPromise = null; }
    if (swReg && swReg.active) return Promise.resolve(swReg);
    if (swPromise) return swPromise;
    const meta = document.querySelector('meta[name="yanio-build"]');
    const qs = [];
    if (meta && meta.content) qs.push('v=' + encodeURIComponent(meta.content));
    if (local && forceLocal) qs.push('local=1');
    const q = qs.length ? ('?' + qs.join('&')) : '';
    swPromise = navigator.serviceWorker.register('sw.js' + q).then(function (reg) {
      return new Promise(function (resolve) {
        let done = false;
        const finish = function (r) { if (done) return; done = true; resolve(r || reg); };
        const timer = setTimeout(function () { finish(reg); }, 4500);
        try {
          navigator.serviceWorker.ready.then(function (r) { clearTimeout(timer); finish(r || reg); },
            function () { clearTimeout(timer); finish(reg); });
        } catch (e) { clearTimeout(timer); finish(reg); }
      });
    }).then(function (reg) {
      swReg = reg || null;
      swErr = swReg ? '' : '取不到 active registration';
      if (swReg) watchSW(swReg);
      return swReg;
    }).catch(function (e) {
      swErr = (e && (e.message || e.name)) || '注册失败';
      swPromise = null;   /* 下次还能再试 */
      return null;
    });
    return swPromise;
  }
  function swChannelText() {
    if (!('serviceWorker' in navigator)) return '浏览器不支持';
    if (!window.isSecureContext) return '需要 HTTPS';
    if (swReg && swReg.active) return '已就绪';
    if (swErr) return '未就绪';
    return '准备中';
  }
  function notifyFgText() { return S.notify.banner ? '已开启' : '已关闭'; }
  function notifyBgText() {
    if (!S.notify.on) return '已关闭';
    const p = deviceProfile();
    if (p.status !== 'ok') return deviceStatusShort(p);
    if (!('Notification' in window)) return '浏览器不支持';
    if (Notification.permission === 'denied') return '权限被拒绝';
    if (Notification.permission !== 'granted') return '待授权';
    return swReg && swReg.active ? '已就绪' : '准备中';
  }
  /* 通知动作「标记已读」：只推已读水位并收通知，不跳页面。
     带 cid 时只标记那一位联系人（聊天 / 短信），不带才沿用当前会话 / 全部联系人。 */
  function markRouteRead(route, dmId, cid) {
    const at = Date.now();
    const C = contactsLink();
    cid = String(cid || '');
    if (route === 'chat') {
      if (cid && C && typeof C.markRead === 'function') {
        try { C.markRead('chat', cid, at); } catch (e) { bumpRead('chat', '', at); }
      } else bumpRead('chat', '', at);
    } else if (route === 'sms') {
      if (cid && C && typeof C.markRead === 'function') {
        try { C.markRead('sms', cid, at); } catch (e) {}
      } else if (C && C.markRead && C.list) {
        /* 无 cid 的老通知：短信系统通知按会话合并成一条，把各联系人的短信未读一起收掉 */
        try { C.list().forEach(function (c) { if (c && c.id) C.markRead('sms', c.id, at); }); } catch (e) { bumpRead('sms', '', at); }
      } else bumpRead('sms', '', at);
    } else if (route === 'dm' && dmId) bumpRead('dm', dmId, at);
    else if (route === 'tchat-chat' && cid) {
      try { if (H.chatboxMarkRead && typeof H.chatboxMarkRead.tchat === 'function') H.chatboxMarkRead.tchat(cid, at); } catch (e) {}
    }
    clearSystemNotify(route, dmId, at, cid);
    try { window.dispatchEvent(new CustomEvent('yanio:badges')); } catch (e) {}
  }
  /* 通知动作「回复」：打开对应会话后把输入框聚焦（聊天是同源 iframe，等视图就绪后重试） */
  function focusReplyInput(route, dmId) {
    route = String(route || '');
    let tries = 0;
    const find = function () {
      try {
        if (route === 'chat') {
          const frame = document.getElementById('chat-frame');
          const doc = frame && frame.contentDocument;
          return doc && (doc.getElementById('input') || doc.querySelector('.composer-input, textarea, [contenteditable="true"]'));
        }
        if (route === 'sms') return document.getElementById('sms-text');
        if (route === 'dm') return document.getElementById('x-dm-input');
        if (route === 'tchat-chat') return document.querySelector('.tc-field');
      } catch (e) {}
      return null;
    };
    const attempt = function () {
      tries++;
      const vc = document.getElementById('view-chat');
      const vp = document.getElementById('view-phone');
      if (route === 'chat') {
        if (!vc || vc.hidden) { if (tries < 35) setTimeout(attempt, 150); return; }
      } else if ((vc && !vc.hidden) || (vp && !vp.hidden)) {
        if (tries < 35) setTimeout(attempt, 150);
        return;
      }
      const inp = find();
      if (inp && typeof inp.focus === 'function') {
        try { inp.focus({ preventScroll: true }); } catch (e) { try { inp.focus(); } catch (er) {} }
        try {
          if (inp.value != null && typeof inp.setSelectionRange === 'function') {
            const len = String(inp.value).length;
            inp.setSelectionRange(len, len);
          }
        } catch (e) {}
        return;
      }
      if (tries < 35) setTimeout(attempt, 150);
    };
    setTimeout(attempt, 120);
  }
  /* 系统通知点进来：按来源落到对应页面（聊天通知进聊天、短信进短信、
     动态进动态、动态私信进那一条私信）。action=read 只标记已读，action=reply 打开后聚焦输入框。 */
  function routeNotify(route, dmId, action, cid, postId) {
    route = String(route || 'chat');
    dmId = String(dmId || '');
    action = String(action || '');
    cid = String(cid || '');
    postId = String(postId || '');
    if (action === 'read') {
      markRouteRead(route, dmId, cid);
      hideBanner();
      return;
    }
    if (route === 'home') {
      notifySummarySuppressUntil = Date.now() + 5000;
      clearSystemNotify('home', '', 0);
      hideBanner();
      try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
      return;
    }
    clearSystemNotify(route, dmId, Date.now(), cid);
    hideBanner();
    if (action === 'reply') focusReplyInput(route, dmId);
    const C = contactsLink();
    if (route === 'chat') {
      if (cid && C && typeof C.switchTo === 'function') {
        try { if (String(C.activeId ? C.activeId() : '') !== cid) C.switchTo(cid); } catch (e) {}
      }
      if (window.YanioShell) window.YanioShell.open('chat');
      return;
    }
    if (route === 'phone') {
      /* 旧版遗留的「手机」来源通知：不再自动打开查手机，只回到桌面 */
      try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
      return;
    }
    if (route === 'reading') {
      if (dmId) H._readingTarget = String(dmId);
      try { if (typeof H.markReadingRead === 'function') H.markReadingRead(dmId); } catch (e) {}
      if (H.current !== 'reading' && typeof H.openApp === 'function') H.openApp('reading');
      else if (dmId && typeof H.openReadingBook === 'function') H.openReadingBook(dmId);
      return;
    }
    try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
    if (route === 'sms') {
      if (cid && C && typeof C.setContextId === 'function') {
        try { C.setContextId('sms', cid); } catch (e) {}
      }
      if (H.current !== 'sms' && typeof H.openApp === 'function') H.openApp('sms');
      return;
    }
    if (route === 'moments') {
      if (postId) {
        if (typeof H.openMomentsPost === 'function') { H.openMomentsPost(postId); return; }
        /* 动态面板还没加载过：记下待定位帖子，打开后由 moments 构建时接手 */
        try { H._momentsPost = postId; } catch (e) {}
        if (H.current !== 'moments' && typeof H.openApp === 'function') H.openApp('moments');
        return;
      }
      if (typeof H.openMomentsNotifs === 'function') H.openMomentsNotifs();
      else if (H.current !== 'moments' && typeof H.openApp === 'function') H.openApp('moments');
      return;
    }
    if (route === 'vchat') {
      /* vchat 通知来自朋友圈（发圈 / 评论）：落到朋友圈页签；聊天页没有对应消息 */
      try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
      if (typeof H.openVchatTarget === 'function') {
        H.openVchatTarget({ view: 'moments', at: Date.now() });
        return;
      }
      if (H.current !== 'vchat' && typeof H.openApp === 'function') H.openApp('vchat');
      return;
    }
    if (route === 'qchat') {
      /* qchat 动态通知落到 qchat 的动态页签 */
      try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
      if (typeof H.openChatBoxTarget === 'function') {
        H.openChatBoxTarget('qchat', '', { view: 'zone', at: Date.now() });
        return;
      }
      if (H.current !== 'qchat' && typeof H.openApp === 'function') H.openApp('qchat');
      return;
    }
    if (route === 'qchat-chat' || route === 'vchat-chat' || route === 'tchat-chat' || route === 'music-dm') {
      /* qchat / vchat / tchat / 音乐私信的聊天消息：直达对应联系人的会话 */
      const box = route === 'qchat-chat' ? 'qchat' : (route === 'vchat-chat' ? 'vchat' : (route === 'tchat-chat' ? 'tchat' : 'music'));
      try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
      if (typeof H.openChatBoxTarget === 'function') {
        H.openChatBoxTarget(box, cid || '', { view: 'chat', at: Date.now() });
        return;
      }
      if (H.current !== box && typeof H.openApp === 'function') H.openApp(box);
      return;
    }
    if (route === 'dm') {
      if (dmId && typeof H.openMomentsDm === 'function') H.openMomentsDm(dmId);
      else if (H.current !== 'moments' && typeof H.openApp === 'function') H.openApp('moments');
      /* 私信会话已被删 / id 对不上时也别把用户留在原地：退回私信列表 */
      if (H.current !== 'moments') {
        try { if (typeof H.openApp === 'function') H.openApp('moments'); } catch (e) {}
      }
      return;
    }
    if (route === 'cards') {
      if (H.current !== 'cards' && typeof H.openApp === 'function') H.openApp('cards');
      return;
    }
    if (window.YanioShell) window.YanioShell.open('chat');
  }
  /* 通知点击统一走公开入口：雪迹 / 触碰会在 YanioControl.routeNotify 外包一层路由，
     内部直接调本地 routeNotify 会绕过包装。 */
  function dispatchNotifyRoute(route, dmId, action, cid, postId) {
    const ctl = window.YanioControl;
    if (ctl && typeof ctl.routeNotify === 'function') return ctl.routeNotify(route, dmId, action, cid, postId);
    return routeNotify(route, dmId, action, cid, postId);
  }
  /* ---------- 同一会话系统通知合并 + 清理 ---------- */
  /* 聊天 / 短信 / 私信各自固定一个 tag：新消息原地替换旧通知（renotify 仍会再提醒），
     短时间连发时正文带「共 N 条新消息」，通知栏不会堆一串。
     用户点通知、读到消息或回前台确认已读后，把对应会话的通知清掉并重置计数。 */
  const notifyConvs = Object.create(null);
  const notifyQueues = Object.create(null);
  const notifyEvents = [];
  const NOTIFY_MERGE_MS = 10 * 60 * 1000;
  let notifySummaryTimer = null, notifySummarySuppressUntil = 0;
  let lastNotifyProbe = null;
  let lastNotifySuppress = null;
  function notifySuppress(reason, detail, quiet) {
    const rec = {
      at: Date.now(),
      reason: String(reason || '未弹通知').slice(0, 60),
      detail: String(detail || '').slice(0, 100)
    };
    /* 常规早退（前台由横幅提示 / 发送前已读取消）记日志，但不覆盖已有的真实拦截原因 */
    if (!quiet || !lastNotifySuppress) lastNotifySuppress = rec;
    logNotifyEvent((quiet ? '未弹（常规）：' : '未弹：') + rec.reason + (rec.detail ? ' · ' + rec.detail : ''));
    persistDiagEvents();
  }
  function logNotifyEvent(msg) {
    msg = String(msg || '').slice(0, 120);
    if (!msg) return;
    if (notifyEvents[0] && notifyEvents[0].msg === msg && Date.now() - notifyEvents[0].at < 3000) {
      notifyEvents[0].at = Date.now();
      persistDiagEvents();
      return;
    }
    notifyEvents.unshift({ at: Date.now(), msg: msg });
    if (notifyEvents.length > 5) notifyEvents.length = 5;
    persistDiagEvents();
  }
  loadDiagEvents();
  /* 同一会话的通知异步链（查通知栏 → 算条数 → 显示 → 提交）排队，避免两条消息并发都读到旧计数 */
  function notifyConvEnqueue(key, task) {
    const prev = notifyQueues[key] || Promise.resolve();
    const run = function () {
      return Promise.resolve().then(task).catch(function () { return false; });
    };
    const next = prev.then(run, run);
    const tail = next.then(function () {}, function () {});
    notifyQueues[key] = tail;
    tail.then(function () { if (notifyQueues[key] === tail) delete notifyQueues[key]; });
    return next;
  }
  function notifyConvInfo(route, dmId, cid) {
    route = String(route || '');
    dmId = String(dmId || '');
    cid = String(cid || '');
    if (route !== 'dm' && ['chat', 'sms', 'qchat-chat', 'vchat-chat', 'tchat-chat', 'music-dm'].indexOf(route) < 0) return null;
    if (route === 'dm' && !dmId) return null;
    /* 聊天框类按联系人分会话：不同联系人的系统通知不合并、也不互相清掉；
       点击 / 标记已读时靠 cid 落到那一位，而不是「此刻活跃的那本」 */
    const perContact = !!(cid && route !== 'dm');
    return {
      key: route + '|' + dmId + (perContact ? '|' + cid : ''),
      route: route,
      dmId: route === 'dm' ? dmId : '',
      cid: perContact ? cid : '',
      tag: route === 'dm'
        ? ('yanio-msg-dm-' + encodeURIComponent(dmId).slice(0, 60))
        : ('yanio-msg-' + route + (perContact ? '-' + encodeURIComponent(cid).slice(0, 40) : ''))
    };
  }
  function notifyConvPeek(info, now) {
    if (!info) return 0;
    const prev = notifyConvs[info.key];
    if (!prev) return 0;
    if (now - prev.lastAt > NOTIFY_MERGE_MS) { delete notifyConvs[info.key]; return 0; }
    return Math.max(0, Number(prev.count) || 0);
  }
  function notifyConvCommit(info, at, now, count) {
    if (!info) return;
    notifyConvs[info.key] = {
      key: info.key, route: info.route, dmId: info.dmId, cid: info.cid || '', tag: info.tag,
      count: Math.max(1, Number(count) || 1), at: at, lastAt: now
    };
    syncSummaryNotify(200);
  }
  function swClearNotify(route, dmId, before, cid) {
    const msg = {
      type: 'yanio:notify-clear',
      route: String(route || ''),
      dmId: String(dmId || ''),
      cid: String(cid || ''),
      before: Math.max(0, Math.floor(Number(before) || 0))
    };
    const post = function (reg) {
      try { if (reg && reg.active) reg.active.postMessage(msg); } catch (e) {}
    };
    if (swReg && swReg.active) { post(swReg); return; }
    if (swPromise) { swPromise.then(post, function () {}); return; }
    if (window.isSecureContext && 'serviceWorker' in navigator) ensureSW().then(post, function () {});
  }
  function clearSystemNotify(route, dmId, before, cid) {
    route = String(route || '');
    dmId = String(dmId || '');
    cid = String(cid || '');
    const cap = Math.max(0, Math.floor(Number(before) || 0));
    Object.keys(notifyConvs).forEach(function (key) {
      const rec = notifyConvs[key];
      if (!rec) return;
      if (route && rec.route !== route) return;
      if (route === 'dm' && dmId && rec.dmId !== dmId) return;
      if (cid && rec.cid && rec.cid !== cid) return;
      /* 带时间水位时不误删水位之后的新通知记录 */
      if (cap > 0 && Number(rec.at) > cap) return;
      delete notifyConvs[key];
    });
    swClearNotify(route, dmId, cap, cid);
    syncSummaryNotify(120);
  }
  /* ---------- 多会话汇总通知：隐藏期间 2 个以上会话有未读时补一条汇总（静音，点开回桌面） ---------- */
  function notifySummaryRecords() {
    const now = Date.now();
    return Object.keys(notifyConvs).map(function (k) { return notifyConvs[k]; }).filter(function (r) {
      return r && Number(r.count) > 0 && now - Number(r.lastAt || 0) <= NOTIFY_MERGE_MS;
    });
  }
  function runNotifySummarySync() {
    notifySummaryTimer = null;
    if (!S.notify.on || !('Notification' in window) || Notification.permission !== 'granted') return;
    ensureSW().then(function (reg) {
      if (!reg || typeof reg.showNotification !== 'function' || typeof reg.getNotifications !== 'function') return;
      return withNotifyLock(function () {
        /* 查询卡住不能一直占着 Web Lock，否则后续每条通知都要等锁超时 */
        let query = null;
        try { query = reg.getNotifications(); } catch (e) { return; }
        const guard = new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 1500); });
        return Promise.race([
          Promise.resolve(query).catch(function () { return null; }),
          guard
        ]).then(function (list) {
          if (!list) return;
          const old = (list || []).filter(function (n) { return n && n.tag === 'yanio-msg-summary'; });
          /* 以通知栏里实际残留的会话通知为准：手动划掉 / 刷新后不会把已消失的通知算进汇总 */
          const activeMap = {};
          (list || []).forEach(function (n) {
            if (!n || n.tag === 'yanio-msg-summary') return;
            const nd = (n.data && typeof n.data === 'object') ? n.data : {};
            if (!nd.conv) return;
            const route = String(nd.route || '');
            if (route !== 'dm' && ['chat', 'sms', 'qchat-chat', 'vchat-chat', 'tchat-chat', 'music-dm'].indexOf(route) < 0) return;
            const at = Number(nd.at) || 0;
            if (at && Date.now() - at > NOTIFY_MERGE_MS) return;
            const dmId = String(nd.dmId || '');
            const cid = String(nd.cid || '');
            const key = route + '|' + dmId + (cid ? '|' + cid : '');
            if (!activeMap[key]) activeMap[key] = { route: route, dmId: dmId, cid: cid, at: at };
            else activeMap[key].at = Math.max(activeMap[key].at, at);
          });
          const active = Object.keys(activeMap).map(function (k) { return activeMap[k]; });
          const prof = deviceProfile();
          /* 静音选项不被可靠支持的平台不发汇总通知，避免多响一声或被系统拒收 */
          const canShow = prof.status === 'ok' && prof.supportsSilent && bgActive() && active.length >= 2 && Date.now() >= notifySummarySuppressUntil;
          old.forEach(function (n) { try { n.close(); } catch (e) {} });
          if (!canShow) return;
          const latest = active.reduce(function (m, r) { return Math.max(m, Number(r.at) || 0); }, 0) || Date.now();
          const names = [];
          active.forEach(function (r) {
            const label = r.route === 'chat' ? '聊天' : r.route === 'sms' ? '短信'
              : r.route === 'qchat-chat' ? 'qchat' : r.route === 'vchat-chat' ? 'vchat'
              : r.route === 'tchat-chat' ? 'tchat' : r.route === 'music-dm' ? '音乐私信' : '私信';
            if (names.indexOf(label) < 0) names.push(label);
          });
          const body = '还有 ' + active.length + ' 个会话有新消息：' + names.join('、');
          try {
            const opts = {
              body: body.slice(0, prof.bodyMax),
              tag: 'yanio-msg-summary',
              icon: absAsset(NOTIFY_ICON),
              silent: true,
              timestamp: latest,
              data: { url: './#notify=home', route: 'home', dmId: '', at: latest, count: active.length, summary: 1 }
            };
            if (prof.supportsBadge) opts.badge = absAsset(NOTIFY_BADGE);
            const p = reg.showNotification('yanio · 多个会话有新消息', opts);
            Promise.resolve(p).then(function () {
              logNotifyEvent('汇总通知已发送 · ' + active.length + ' 个会话');
            }, function () {});
          } catch (e) {}
        });
      });
    }).catch(function () {});
  }
  function syncSummaryNotify(delay) {
    if (notifySummaryTimer) clearTimeout(notifySummaryTimer);
    notifySummaryTimer = setTimeout(runNotifySummarySync, delay == null ? 200 : delay);
  }
  function notifyDiagRows() {
    const rows = [];
    function add(name, ok, state, detail) {
      rows.push({ name: name, ok: !!ok, state: state || (ok ? 'ok' : 'warn'), detail: String(detail == null ? '' : detail) });
    }
    const prof = deviceProfile();
    add('设备适配', prof.status === 'ok', prof.status === 'ok' ? 'ok' : 'warn', prof.label + ' · ' + deviceStatusShort(prof));
    add('适配能力', true, 'ok', deviceCapabilityText(prof));
    if (prof.status !== 'ok') add('适配提示', false, 'warn', deviceStatusHint(prof));
    add('通知实测', !lastNotifyProbe ? true : !!lastNotifyProbe.ok,
      lastNotifyProbe ? (lastNotifyProbe.ok ? 'ok' : 'warn') : 'ok',
      lastNotifyProbe
        ? ((lastNotifyProbe.ok ? '成功' : '失败') + (lastNotifyProbe.via ? ' · ' + lastNotifyProbe.via : '') + ' · ' + new Date(lastNotifyProbe.at).toLocaleTimeString('zh-CN'))
        : '尚未实测（通知弹窗页点「后台通知测试」）');
    const has = ('Notification' in window);
    const perm = has ? Notification.permission : '';
    add('通知权限', has && perm === 'granted', has && perm === 'granted' ? 'ok' : 'warn', permText());
    add('后台通道', !!(swReg && swReg.active), (swReg && swReg.active) ? 'ok' : 'warn', swChannelText());
    add('最近发送', true, 'ok', notifyEvents.length ? ('最近 ' + notifyEvents.length + ' 条记录') : '暂无发送记录');
    if (lastNotifySuppress) {
      add('上次未弹原因', true, 'warn',
        new Date(lastNotifySuppress.at).toLocaleTimeString('zh-CN') + ' · ' + lastNotifySuppress.reason +
        (lastNotifySuppress.detail ? ' · ' + lastNotifySuppress.detail : ''));
    }
    notifyEvents.slice(0, 5).forEach(function (ev) {
      add('发送记录', true, 'ok', new Date(ev.at).toLocaleTimeString('zh-CN') + ' · ' + ev.msg);
    });
    return rows;
  }
  /* ---------- 通知检查清单（通知页 / 首页常驻入口共用） ---------- */
  function notifyHealthRows() {
    const prof = deviceProfile();
    const rows = [];
    const has = ('Notification' in window);
    const perm = has ? Notification.permission : '';
    rows.push({ name: '后台通知开关', ok: !!S.notify.on, state: S.notify.on ? 'ok' : 'warn', detail: S.notify.on ? '已开启' : '已关闭' });
    rows.push({
      name: '系统通知权限',
      ok: has && perm === 'granted',
      state: has && perm === 'granted' ? 'ok' : (has && perm === 'denied' ? 'bad' : 'warn'),
      detail: !has ? '浏览器不支持' : perm === 'granted' ? '已允许' : perm === 'denied' ? '被拒绝（浏览器网站设置里重新允许）' : '未允许（点下方申请权限）'
    });
    const hard = deviceHardBlock(prof);
    rows.push({
      name: '浏览器 / 设备环境',
      ok: prof.status === 'ok',
      state: prof.status === 'ok' ? 'ok' : (hard ? 'bad' : 'warn'),
      detail: prof.label + ' · ' + deviceStatusShort(prof) + (prof.status === 'ok' ? '' : (hard ? '（无法后台通知）' : '（受限，可强制尝试）'))
    });
    const swOk = !!(swReg && swReg.active);
    rows.push({ name: '后台通知通道', ok: swOk, state: swOk ? 'ok' : 'warn', detail: swOk ? 'Service Worker 已就绪' : swChannelText() });
    if (isPhoneUA()) {
      rows.push({
        name: '后台保活',
        ok: !!S.keep.on,
        state: S.keep.on ? 'ok' : 'warn',
        detail: S.keep.on ? ('已开启 · ' + keepModeName()) : '未开启（锁屏 / 切后台后容易被系统冻结）'
      });
    }
    rows.push({
      name: '最近通知实测',
      ok: !lastNotifyProbe || !!lastNotifyProbe.ok,
      state: !lastNotifyProbe ? 'warn' : (lastNotifyProbe.ok ? 'ok' : 'warn'),
      detail: lastNotifyProbe
        ? ((lastNotifyProbe.ok ? '成功' : '失败') + (lastNotifyProbe.via ? ' · ' + lastNotifyProbe.via : '') + ' · ' + new Date(lastNotifyProbe.at).toLocaleTimeString('zh-CN'))
        : '尚未实测'
    });
    if (lastNotifySuppress) {
      rows.push({
        name: '上次未弹原因',
        ok: true,
        state: 'warn',
        detail: lastNotifySuppress.reason + (lastNotifySuppress.detail ? ' · ' + lastNotifySuppress.detail : '') + ' · ' + new Date(lastNotifySuppress.at).toLocaleTimeString('zh-CN')
      });
    }
    return rows;
  }
  function notifyHealthIssues() {
    const prof = deviceProfile();
    const issues = [];
    if (!S.notify.on) issues.push('后台通知已关闭');
    const has = ('Notification' in window);
    const perm = has ? Notification.permission : '';
    if (!has) issues.push('浏览器不支持通知');
    else if (perm === 'denied') issues.push('通知权限被拒绝');
    else if (perm !== 'granted') issues.push('通知权限未允许');
    if (deviceHardBlock(prof)) issues.push(deviceStatusShort(prof));
    else if (prof.status !== 'ok' && perm === 'granted') issues.push(deviceStatusShort(prof) + '（可试）');
    if (isPhoneUA() && !S.keep.on) issues.push('后台保活未开');
    if (lastNotifyProbe && !lastNotifyProbe.ok) issues.push('上次通知实测失败');
    return issues;
  }
  function notifyChecklistHtml() {
    return notifyHealthRows().map(function (r) {
      const cls = r.state === 'bad' ? ' bad' : (r.state === 'warn' ? ' warn' : ' ok');
      return '<div class="diag-row"><span class="diag-dot' + cls + '"></span><b>' + esc(r.name) + '</b><em>' + esc(r.detail) + '</em></div>';
    }).join('');
  }
  /* 顶栏胶囊只在「通知开着 + 用户回应过授权 + 被拒绝」时出现：
     新访客没授权、浏览器本身不支持、手机没开保活、手动关了通知都不常驻顶栏；
     完整体检清单在控制中心 → 通知弹窗里。 */
  function notifyChipIssues() {
    if (!S.notify.on || S.notify.asked !== true) return [];
    if (!('Notification' in window)) return [];
    if (Notification.permission !== 'denied') return [];
    return ['通知权限被拒绝'];
  }
  function refreshHomeNotifyChip() {
    const left = document.querySelector('.home-left');
    if (!left) return;
    const issues = notifyChipIssues();
    let chip = document.getElementById('home-notify-check');
    if (!issues.length) {
      if (chip) chip.hidden = true;
      return;
    }
    if (!chip) {
      chip = document.createElement('button');
      chip.id = 'home-notify-check';
      chip.type = 'button';
      chip.className = 'home-notify-check';
      chip.innerHTML = '<i class="hnc-dot" aria-hidden="true"></i><span class="hnc-text"></span>';
      chip.addEventListener('click', function (e) {
        e.preventDefault();
        showNotifyChecklist();
      });
      left.appendChild(chip);
    }
    chip.hidden = false;
    const txt = issues[0] + (issues.length > 1 ? ' +' + (issues.length - 1) : '');
    const span = chip.querySelector('.hnc-text');
    if (span && span.textContent !== txt) span.textContent = txt;
    chip.title = '通知检查：' + issues.join('；');
  }
  function announceNotifyHealth() {
    try { refreshHomeNotifyChip(); } catch (e) {}
  }
  function showNotifyChecklist() {
    if (document.querySelector('.ctrl-ask')) return;
    const issues = notifyHealthIssues();
    const prof = deviceProfile();
    const needPerm = ('Notification' in window) && Notification.permission !== 'granted' && !deviceHardBlock(prof);
    const needKeep = isPhoneUA() && !S.keep.on;
    const box = document.createElement('div');
    box.className = 'ctrl-ask';
    box.innerHTML =
      '<div class="ctrl-ask-scrim" data-hk="close"></div>' +
      '<div class="ctrl-ask-card" role="dialog" aria-modal="true" aria-label="通知检查清单">' +
        '<b>通知检查清单</b>' +
        '<p>' + (issues.length ? ('有 ' + issues.length + ' 项需要处理：' + esc(issues.join('；'))) : '通知已就绪，可以直接收后台通知。') + '</p>' +
        '<div class="diag-checks hk-list">' + notifyChecklistHtml() + '</div>' +
        '<div class="ctrl-ask-acts">' +
          (needPerm ? '<button type="button" data-hk="perm">申请通知权限</button>' : '') +
          (needKeep ? '<button type="button" data-hk="keep">开启后台保活</button>' : '') +
          '<button type="button" class="ghost" data-hk="test">通知测试</button>' +
          '<button type="button" class="ghost" data-hk="open">通知设置</button>' +
          '<button type="button" class="ghost" data-hk="close">关闭</button>' +
        '</div>' +
      '</div>';
    HOME.appendChild(box);
    setTimeout(function () { box.classList.add('on'); }, 20);
    const closeBox = function () {
      box.classList.remove('on');
      setTimeout(function () { box.remove(); }, 220);
    };
    box.addEventListener('click', function (e) {
      const b = e.target.closest('[data-hk]');
      if (!b) return;
      const act = b.dataset.hk;
      if (act === 'close') { closeBox(); return; }
      if (act === 'keep') {
        keepToggle(true);
        const pr = deviceProfile();
        if (S.keep.mode !== pr.keepModeRecommended) {
          S.keep.mode = pr.keepModeRecommended;
          saveNow();
          if (S.keep.on) kaSync();
        }
        paintGrid();
        announceNotifyHealth();
        closeBox();
        toast('已开启后台保活，锁屏后也会尽量继续收消息');
        return;
      }
      if (act === 'perm') {
        requestPersistStorage();
        requestNotify().then(function (res) {
          ensureSW();
          syncSys(document.querySelector('.yg-page') || document);
          paintGrid();
          announceNotifyHealth();
          if (res === 'granted') {
            showKeepGuide();
            toast('通知权限已允许');
          } else {
            toast('系统通知权限：' + permText());
          }
        });
        closeBox();
        return;
      }
      if (act === 'test' || act === 'open') {
        closeBox();
        try { if (H.openApp) H.openApp('notify'); } catch (err) {}
      }
    });
  }
  let notifyReadSig = '';
  function notifyReadMarks() {
    const ui = uiDoc();
    const list = [
      { route: 'chat', dmId: '', cid: '', readAt: Number(ui.chatReadAt) || 0 },
      { route: 'sms', dmId: '', cid: '', readAt: Number(ui.smsReadAt) || 0 }
    ];
    const chatBy = ui.chatReadBy && typeof ui.chatReadBy === 'object' ? ui.chatReadBy : {};
    Object.keys(chatBy).forEach(function (id) {
      list.push({ route: 'chat', dmId: '', cid: String(id), readAt: Number(chatBy[id]) || 0 });
    });
    const smsBy = ui.smsReadBy && typeof ui.smsReadBy === 'object' ? ui.smsReadBy : {};
    Object.keys(smsBy).forEach(function (id) {
      list.push({ route: 'sms', dmId: '', cid: String(id), readAt: Number(smsBy[id]) || 0 });
    });
    const dm = ui.dmRead && typeof ui.dmRead === 'object' ? ui.dmRead : {};
    Object.keys(dm).forEach(function (id) {
      list.push({ route: 'dm', dmId: String(id), cid: '', readAt: Number(dm[id]) || 0 });
    });
    return list;
  }
  function swSweepReadNotify(list) {
    if (!swReg || !swReg.active) return;
    try { swReg.active.postMessage({ type: 'yanio:notify-sweep', list: list || [] }); } catch (e) {}
  }
  /* 扫描已读水位：本地记录 + SW 通知栏里的同会话通知，用户在前台读过了就关掉。
     刷新 / 重开后面内存记录会清空，所以还要把已读水位发给 SW 按 data.at 扫一遍。 */
  function sweepReadNotify(force) {
    const C = contactsLink();
    Object.keys(notifyConvs).forEach(function (key) {
      const rec = notifyConvs[key];
      if (!rec) return;
      let read = false;
      let mark = 0;
      if (rec.route === 'chat') {
        if (rec.cid && C && typeof C.readAt === 'function') mark = Number(C.readAt('chat', rec.cid)) || 0;
        if (!mark) mark = readMark('chat', '');
        read = mark > 0 && rec.at <= mark;
      } else if (rec.route === 'sms') {
        if (rec.cid && C && typeof C.readAt === 'function') mark = Number(C.readAt('sms', rec.cid)) || 0;
        if (!mark) mark = readMark('sms', '');
        read = mark > 0 && rec.at <= mark;
      } else if (rec.route === 'dm') {
        mark = readMark('dm', rec.dmId);
        read = mark > 0 && rec.at <= mark;
      }
      if (read) clearSystemNotify(rec.route, rec.dmId, mark, rec.cid);
    });
    const marks = notifyReadMarks();
    const sig = marks.map(function (m) { return m.route + ':' + m.dmId + ':' + m.cid + ':' + m.readAt; }).join('|');
    if (!force && sig === notifyReadSig) return;
    if (!swReg || !swReg.active) return;
    notifyReadSig = sig;
    swSweepReadNotify(marks);
  }
  /* ---------- 后台提示音归属：能自己播就用自定义音效 + 系统通知静音，否则交给系统通知响 ---------- */
  function notifyEventKey(kind, route) {
    const k = String(kind || '');
    const r = String(route || '');
    if (k === 'social' || r === 'moments') return 'socialMsg';
    if (r === 'qchat-chat' || r === 'vchat-chat' || r === 'tchat-chat') return 'chatMsg';
    if (r === 'music-dm') return 'dmMsg';
    if (k === 'sms' || r === 'sms') return 'smsMsg';
    if (k === 'dm' || r === 'dm') return 'dmMsg';
    if (k === 'call') return 'call';
    if (!k || k === 'msg' || k === 'chat') {
      if (!k || k === 'chat' || r === 'chat' || !r) return 'chatMsg';
      return '';
    }
    return '';
  }
  function notifyEvCfgOn(kind, route) {
    const key = notifyEventKey(kind, route);
    if (!key) return true;
    const c = evCfg(key);
    return !!(c && c.on !== false);
  }
  function notifyKindEnabled(kind) {
    const isMsg = !kind || kind === 'msg' || kind === 'chat' || kind === 'sms' || kind === 'dm';
    if (isMsg && S.notify.msg === false) return false;
    if (kind === 'social' && S.notify.social === false) return false;
    if (kind === 'call' && S.notify.call === false) return false;
    return true;
  }
  function pageCanPlayEvent(kind, route) {
    if (!S.sound.on || dndActive()) return false;
    if (Math.max(0, Number(S.sound.vol) || 0) <= 0) return false;
    const key = notifyEventKey(kind, route);
    if (key && !notifyEvCfgOn(kind, route)) return false;
    /* 后台 AudioContext 常处于挂起：先主动恢复一次再判断能不能由页面自己出声。
       上下文存在就认为能播（系统通知同时保留默认响铃，页面万一没响也不至于两边都没声）。 */
    try {
      const ctx = acGet();
      return !!ctx && ctx.state !== 'closed';
    } catch (e) {}
    return !!(ac && ac.state === 'running');
  }
  function bgNotifyWillTakeOver(kind, route) {
    if (!bgActive()) return false;
    if (deviceProfile().status !== 'ok') return false;
    if (!S.notify.on) return false;
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    if (dndActive()) return false;
    if (!notifyKindEnabled(kind)) return false;
    return true;
  }
  /* 'system'=页面跳过音效交给系统通知；'page+silent'=页面播自定义音效、通知静音；
     'page'=页面自己出声、系统通知仍按默认响铃；'page-only'=没有系统通知，页面自己播；'fg'=前台照常 */
  function bgSoundMode(kind, route) {
    if (!bgActive()) return 'fg';
    if (!bgNotifyWillTakeOver(kind, route)) return 'page-only';
    const prof = deviceProfile();
    /* 手机端后台：页面能出声就自己播（和言字卡一致），系统通知保持默认响铃不标静音——
       静音通知在小米等系统上只会安静进通知栏、不弹悬浮横幅，系统通知本身也可能不出声；
       页面自己播 + 系统通知不静音，两边总有一边响。 */
    if (isPhoneUA()) return pageCanPlayEvent(kind, route) ? 'page' : 'system';
    /* 静音选项不被支持的平台不要让页面抢音效，否则可能系统通知也响 = 双响 */
    if (!prof.supportsSilent) return 'system';
    return pageCanPlayEvent(kind, route) ? 'page+silent' : 'system';
  }
  function pageNotify(title, body, tag, route, dmId, silent, iconUrl, stampedAt, cid, postId) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    const base = { body: body, tag: tag || 'yanio-msg' };
    /* 旧 WebView 可能连 icon / badge / timestamp / silent 都不吃：逐级减字段直到只剩正文 tag */
    const tries = [
      Object.assign({}, base, { icon: iconUrl || absAsset(NOTIFY_ICON), badge: absAsset(NOTIFY_BADGE), timestamp: Number(stampedAt) || Date.now(), silent: !!silent }),
      Object.assign({}, base, { icon: iconUrl || absAsset(NOTIFY_ICON), silent: !!silent }),
      Object.assign({}, base, { silent: !!silent }),
      base
    ];
    for (let i = 0; i < tries.length; i++) {
      try {
        const n = new Notification(title, tries[i]);
        n.onclick = function () {
          try { window.focus(); } catch (e) {}
          try { n.close(); } catch (e) {}
          dispatchNotifyRoute(route, dmId, '', cid, postId);
        };
        return true;
      } catch (e) {}
    }
    return false;
  }
  /* 页面可见性时间线：在事件处理 / 通知派发里主动同步一次，
     避免后台积压的任务抢在 visibilitychange 事件之前执行时还拿到上一轮状态。
     visibleSince 只在可见时有效；每次从隐藏回到可见 epoch + 1。 */
  let visHidden = !!document.hidden;
  let visSince = visHidden ? 0 : Date.now();
  let visEpoch = 1;
  function syncVis() {
    const h = !!document.hidden;
    if (h === visHidden) return h;
    visHidden = h;
    if (h) visSince = 0;
    else { visSince = Date.now(); visEpoch++; }
    return h;
  }
  document.addEventListener('visibilitychange', syncVis);

  /* 桌面窗口失焦也算后台：document.hidden 只在标签隐藏 / 最小化时为真；
     窗口只是被别的窗口挡住、或切到别的应用时，用 1s 一次的焦点轮询判断。
     焦点在站内 iframe（聊天 / 手机）时 contentDocument.hasFocus() 为真，不算离开页面。 */
  let lastFocusedAt = Date.now(), wasUnfocusedBg = false;
  function pageHasFocus() {
    try {
      if (document.hasFocus && document.hasFocus()) return true;
      const ae = document.activeElement;
      if (ae && String(ae.tagName || '').toUpperCase() === 'IFRAME') {
        try {
          if (ae.contentDocument && ae.contentDocument.hasFocus && ae.contentDocument.hasFocus()) return true;
        } catch (e) {}
      }
    } catch (e) {}
    return false;
  }
  function unfocusedBg() {
    if (!S.notify || S.notify.unfocused === false) return false;
    if (isPhoneUA()) return false;
    if (document.hidden) return false;
    if (document.visibilityState && document.visibilityState !== 'visible') return false;
    return Date.now() - lastFocusedAt > 1500;
  }
  function bgActive() { syncVis(); return visHidden || unfocusedBg(); }
  /* 失焦只算「后台」的前提是系统通知真的能接棒：权限没给 / 后台通知关着 / 环境不支持时，
     页面明明还看得见，横幅必须照常弹，否则两边都落空（用户看到的就是「消息不弹了」）。 */
  function systemNotifyCanTakeOver() {
    if (!S.notify || S.notify.on === false) return false;
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    try { if (deviceHardBlock(deviceProfile())) return false; } catch (e) {}
    return true;
  }
  /* 页面可见但失焦：只有系统通知确认能发时才收起横幅；发不了就继续画在页面里 */
  function bannerHiddenByBlur() {
    return unfocusedBg() && systemNotifyCanTakeOver();
  }
  function tickFocusBg() {
    if (document.hidden) { wasUnfocusedBg = false; return; }
    if (pageHasFocus()) lastFocusedAt = Date.now();
    const ub = unfocusedBg();
    if (ub && !wasUnfocusedBg) {
      if (!bgMissed) bgMissed = { at: Date.now(), incoming: 0, notified: 0 };
    } else if (!ub && wasUnfocusedBg) {
      setTimeout(function () { showBgMissedBanner(); sweepReadNotify(true); syncSummaryNotify(0); }, 300);
    }
    wasUnfocusedBg = ub;
  }
  window.addEventListener('focus', function () {
    if (pageHasFocus()) lastFocusedAt = Date.now();
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && pageHasFocus()) lastFocusedAt = Date.now();
  });

  /* 多标签页 / iframe 同时收到同一条消息时，用 Web Locks 串行化「读通知栏 → 发通知」，
     没有 Web Locks 的环境就直接执行；发送前再按 route + dmId + at 去重。 */
  function withNotifyLock(task) {
    let running = null;
    const run = function () {
      if (!running) running = Promise.resolve().then(task);
      return running;
    };
    let viaLock = null;
    try {
      if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
        viaLock = Promise.resolve(navigator.locks.request('yanio-notify-dispatch', function () {
          return run();
        })).catch(function () { return run(); });
      }
    } catch (e) { viaLock = null; }
    if (!viaLock) return run();
    /* 前一个持锁任务若被系统挂起 / Promise 悬住，锁会一直不放：
       等 4 秒还没拿到锁就先发这条，run() 自带一次性保护，不会弹两次 */
    const fallback = new Promise(function (resolve) { setTimeout(function () { resolve(); }, 4000); });
    return Promise.race([viaLock, fallback.then(run)]);
  }
  /* 同一会话短时间连发几条时先攒 450ms 再发一条「共 N 条」：
     避免每条都 showNotification + renotify 导致连响 / 连震。 */
  const NOTIFY_COALESCE_MS = 450;
  const notifyCoalesceMap = Object.create(null);
  function notifyCoalesceFlush(key) {
    const slot = notifyCoalesceMap[key];
    if (!slot) return;
    delete notifyCoalesceMap[key];
    if (slot.timer) { clearTimeout(slot.timer); slot.timer = null; }
    const opts = Object.assign({}, slot.opts || {});
    opts.count = slot.total;
    if (slot.at) opts.at = slot.at;
    const finish = function (ok) {
      slot.waiters.forEach(function (fn) { try { fn(!!ok); } catch (e) {} });
    };
    Promise.resolve(systemNotifySend(slot.title, slot.body, slot.tag, opts)).then(finish, function () { finish(false); });
  }
  function notifyCoalescePush(key, title, body, tag, opts) {
    let slot = notifyCoalesceMap[key];
    if (!slot) {
      slot = notifyCoalesceMap[key] = { total: 0, waiters: [], timer: null, title: '', body: '', tag: '', opts: null, at: 0 };
    }
    const add = Math.max(1, Math.floor(Number(opts && opts.count) || 1));
    slot.total += add;
    slot.title = title;
    slot.body = body;
    slot.tag = tag;
    const next = Object.assign({}, opts || {});
    delete next.count;
    if (!next.valid && slot.opts && slot.opts.valid) next.valid = slot.opts.valid;
    slot.opts = next;
    const at = Number(next.at) || 0;
    if (at && at > slot.at) slot.at = at;
    const wait = new Promise(function (resolve) { slot.waiters.push(resolve); });
    if (!slot.timer) {
      slot.timer = setTimeout(function () { slot.timer = null; notifyCoalesceFlush(key); }, NOTIFY_COALESCE_MS);
    }
    return wait;
  }
  /* 通知来源 → 所属桌面应用：应用中心卸载后，对应横幅 / 系统通知 / 摘要一律停发。
     汇总（home）与无归属的系统测试通知不按单一应用拦截。 */
  const NOTIFY_ROUTE_APP = {
    chat: 'chat', sms: 'sms', moments: 'moments', dm: 'moments',
    vchat: 'vchat', 'vchat-chat': 'vchat', qchat: 'qchat', 'qchat-chat': 'qchat',
    tchat: 'tchat', 'tchat-chat': 'tchat', music: 'music', 'music-dm': 'music',
    reading: 'reading', cards: 'cards', touch: 'touch', xueji: 'xueji',
    phone: 'phone', mailbox: 'mailbox', gift: 'gift', calls: 'calls'
  };
  function notifyRouteOff(route) {
    const app = NOTIFY_ROUTE_APP[String(route || '')];
    if (!app) return false;
    try { return !!(H.appInstalled && !H.appInstalled(app)); } catch (e) { return false; }
  }
  function systemNotify(title, body, tag, opts) {
    opts = opts || {};
    if (opts.route && notifyRouteOff(opts.route)) return Promise.resolve(false);
    const route = String(opts.route || 'chat');
    const dmId = String(opts.dmId || '');
    const cid = String(opts.cid || opts.contactId || '');
    const postId = String(opts.postId || '');
    const baseTag = tag || 'yanio-msg';
    const conv = baseTag === 'yanio-msg' ? notifyConvInfo(route, dmId, cid) : null;
    if (!conv || opts.force || opts.immediate) return systemNotifySend(title, body, tag, opts);
    return notifyCoalescePush(conv.key, title, body, tag, opts);
  }

  /* 只在页面真在后台时发系统通知；前台交给横幅，避免同一条消息弹两次。
     opts.force 给设置里的「后台通知测试」用；opts.route / opts.dmId 交给 SW 点击路由。
     opts.valid 在真正调用 showNotification 前再复查一次（比如这条消息现在是否已经已读）。
     以前只在进函数时看了一次 document.hidden，之后 ensureSW() 是异步的：
     若等待期间用户切回前台读完消息，通知仍会在前台补弹出来。 */
  function systemNotifySend(title, body, tag, opts) {
    opts = opts || {};
    if (!S.notify.on) { notifySuppress('后台通知开关已关闭', '', false); return Promise.resolve(false); }
    if (!('Notification' in window)) { notifySuppress('当前浏览器不支持系统通知', '', false); return Promise.resolve(false); }
    if (Notification.permission !== 'granted') {
      notifySuppress(Notification.permission === 'denied' ? '通知权限被拒绝' : '通知权限尚未允许', '', false);
      return Promise.resolve(false);
    }
    const prof = deviceProfile();
    /* 安卓 / 鸿蒙上同会话固定 tag 更新时，部分系统（小米 / OPPO 等）不会重置提醒，只安静替换旧通知。
       这些平台改用每条唯一 tag，弹新通知后再关掉同会话旧通知，确保新消息能触发悬浮横幅。 */
    const useFixedTag = prof.supportsFixedTag && !(prof.android || prof.harmony);
    /* 只对确定不可能的环境硬拦截（非 HTTPS、iOS 非独立应用 / 旧版本）；
       WebView / 应用内浏览器 / 缺 SW 放宽为可尝试（失败再落到页面 Notification 或记录原因） */
    if (!opts.force && deviceHardBlock(prof)) {
      notifySuppress('设备环境不支持', deviceStatusShort(prof) + ' · ' + prof.label, false);
      return Promise.resolve(false);
    }
    syncVis();
    const reqHidden = visHidden || (opts.force ? false : unfocusedBg());
    const reqEpoch = visEpoch;
    if (!reqHidden && !opts.force) {
      notifySuppress('页面在前台（交给横幅 / 页面提示）', '', true);
      return Promise.resolve(false);
    }
    let cancelLogged = false;
    const checkValid = function () {
      if (opts.force) return true;
      syncVis();
      const bgNow = visHidden || unfocusedBg();
      if (!bgNow || visEpoch !== reqEpoch) {
        if (!cancelLogged) {
          cancelLogged = true;
          notifySuppress('发送前已失效', bgNow ? '页面状态变化' : '页面已回到前台', true);
        }
        return false;
      }
      if (typeof opts.valid === 'function') {
        try {
          if (!opts.valid()) {
            if (!cancelLogged) { cancelLogged = true; notifySuppress('发送前已失效', '消息已读', true); }
            return false;
          }
        } catch (e) {
          if (!cancelLogged) { cancelLogged = true; notifySuppress('发送前校验出错', String(e && e.message || e), false); }
          return false;
        }
      }
      return true;
    };
    if (!checkValid()) return Promise.resolve(false);
    const route = String(opts.route || 'chat');
    const dmId = String(opts.dmId || '');
    const cid = String(opts.cid || opts.contactId || '');
    const postId = String(opts.postId || '');
    const baseTag = tag || 'yanio-msg';
    const now = Date.now();
    const stampedAt = Number(opts.at) || now;
    let showTitle = notifyTimeTitle(notifyTitle(title, opts.kind, route), stampedAt);
    if (showTitle.length > prof.titleMax) showTitle = showTitle.slice(0, prof.titleMax - 1) + '…';
    /* 聊天 / 短信 / 私信同会话（同联系人）合并到固定 tag（不支持的浏览器按条唯一 tag，读后按 route 统一清理） */
    const conv = baseTag === 'yanio-msg' ? notifyConvInfo(route, dmId, cid) : null;
    const addCount = Math.max(1, Math.floor(Number(opts.count) || 1));
    const rawBody = String(body || '收到一条新消息').slice(0, Math.max(60, prof.bodyMax));
    const ava = resolveAvaSrc(opts.avatar);
    let iconUrl = ava || absAsset(NOTIFY_ICON);
    /* 头像缩略图只是锦上添花：解码 / 画布卡住也不能把整条通知拖没，
       后台环境里 0.8 秒没缩完就先用原图或应用图标发出去 */
    let iconTask = Promise.resolve(iconUrl);
    if (ava) {
      try { iconTask = Promise.resolve(shrinkNotifyIcon(ava)); } catch (e) { iconTask = Promise.resolve(iconUrl); }
      iconTask = iconTask.then(function (u) { return u || iconUrl; }, function () { return iconUrl; });
    }
    const iconReady = ava
      ? Promise.race([
          iconTask,
          new Promise(function (resolve) { setTimeout(function () { resolve(iconUrl); }, 800); })
        ])
      : Promise.resolve(iconUrl);
    const evOn = opts.force ? true : notifyEvCfgOn(opts.kind, route);
    /* 整体音效关掉 / notify.sound 关掉 / 免打扰生效 / 事件音关闭 / 音量 0 / 页面已自己播过音效时，
       系统通知静音，不额外响一声 */
    const silentBase = !S.sound.on || S.notify.sound === false || dndActive() ||
      Math.max(0, Number(S.sound.vol) || 0) <= 0 || !evOn || !!opts.pageSound;
    let staleNotes = [];
    const deliver = function (reg, swPrev) {
      let via = '';
      const localPrev = conv ? notifyConvPeek(conv, now) : 0;
      const prev = Math.max(localPrev, swPrev || 0);
      const total = conv ? prev + addCount : 0;
      const showBody = conv && total > 1
        ? ('共 ' + total + ' 条新消息 · ' + rawBody).slice(0, prof.bodyMax)
        : rawBody.slice(0, prof.bodyMax);
      const uniqueTag = baseTag + '-' + now.toString(36) + '-' + Math.floor(Math.random() * 1e4).toString(36);
      const notifTag = conv && useFixedTag ? conv.tag : uniqueTag;
      const payload = {
        body: showBody,
        tag: notifTag,
        icon: iconUrl,
        timestamp: stampedAt,
        data: {
          url: (route === 'chat' && !cid) ? './#chat' : ('./#notify=' + encodeURIComponent(route) +
            (dmId ? '&dm=' + encodeURIComponent(dmId) : '') +
            (cid ? '&cid=' + encodeURIComponent(cid) : '') +
            (postId ? '&post=' + encodeURIComponent(postId) : '')),
          route: route, dmId: dmId, cid: cid, at: stampedAt, count: total, conv: conv ? 1 : 0,
          postId: postId
        }
      };
      /* 只有确实要静音时才带 silent：默认响铃时不写这个键（和言字卡一致），
         避免个别安卓系统把显式 silent:false 也归进安静通知、不弹悬浮横幅 */
      if (silentBase) payload.silent = true;
      if (prof.chromiumEngine) payload.badge = absAsset(NOTIFY_BADGE);
      payload.urgency = 'high';
      if (prof.supportsRenotify && !silentBase) payload.renotify = true;
      if (!opts.force && conv && prof.supportsActions && (route === 'chat' || route === 'sms' || route === 'dm' || route === 'tchat-chat')) {
        payload.actions = [
          { action: 'reply', title: '回复' },
          { action: 'read', title: '标记已读' }
        ];
      }
      if (opts.call) {
        if (prof.supportsRequire) payload.requireInteraction = true;
        if (prof.supportsVibrate) payload.vibrate = [700, 300, 700, 300, 700, 300];
      }
      const done = function (ok) {
        if (ok && conv) {
          notifyConvCommit(conv, stampedAt, now, total);
          if (!useFixedTag && staleNotes.length) {
            staleNotes.forEach(function (n) { try { n.close(); } catch (e) {} });
            staleNotes = [];
          }
        }
        if (opts.probe) {
          lastNotifyProbe = { at: Date.now(), ok: !!ok, via: via || '', status: prof.status };
          persistDiagEvents();
        }
        if (!ok) notifySuppress('系统通知发送失败', '已尝试到：' + (via || '完整字段') + '，请检查系统通知权限 / 勿扰 / 电池优化', false);
        logNotifyEvent(ok
          ? ('已发送' + (conv ? ' · 共 ' + total + ' 条' : '') + (via ? ' · ' + via : '') +
            (payload.actions ? ' · 带动作' : '') + (payload.silent ? ' · 静音' : ' · 响铃'))
          : '发送未成功（降级链全部失败或已失效）');
        return !!ok;
      };
      if (!reg || typeof reg.showNotification !== 'function') {
        return Promise.resolve(checkValid() ? pageNotify(showTitle, payload.body, payload.tag, route, dmId, payload.silent, iconUrl, payload.timestamp, cid, postId) : false).then(function (ok) {
          if (ok) via = '页面 Notification 兜底';
          return done(ok);
        });
      }
      const show = function (p) {
        if (!checkValid()) return Promise.resolve(false);
        /* 少数 WebView 的 showNotification Promise 会一直悬着不 resolve：
           等 2.5 秒就算已受理，避免卡住发送队列 / Web Lock 让后面所有通知都发不出 */
        const guard = new Promise(function (resolve) {
          setTimeout(function () { resolve('timeout'); }, 2500);
        });
        try {
          return Promise.race([
            Promise.resolve(reg.showNotification(showTitle, p)).then(function () { return true; }, function () { return false; }),
            guard
          ]).then(function (r) { return r === 'timeout' ? true : !!r; });
        } catch (e) { return Promise.resolve(false); }
      };
      /* 降级链：完整字段 → 去掉 vibrate / requireInteraction / urgency 但保留该平台支持的能力 →
         去掉 renotify 的最小字段 → 只剩正文 / tag / 时间 / 跳转数据 → 页面 Notification 兜底 */
      const mid = {
        body: payload.body, tag: payload.tag, icon: payload.icon,
        timestamp: payload.timestamp, data: payload.data, urgency: 'high'
      };
      if (silentBase) mid.silent = true;
      if (payload.badge) mid.badge = payload.badge;
      if (prof.supportsRenotify && !silentBase) mid.renotify = true;
      if (payload.actions) mid.actions = payload.actions;
      const minimal = {
        body: payload.body, tag: payload.tag, icon: payload.icon,
        timestamp: payload.timestamp, data: payload.data, urgency: 'high'
      };
      if (silentBase) minimal.silent = true;
      if (payload.badge) minimal.badge = payload.badge;
      const bare = { body: payload.body, tag: payload.tag, timestamp: payload.timestamp, data: payload.data, urgency: 'high' };
      if (silentBase) bare.silent = true;
      const tiny = { body: payload.body, tag: payload.tag, data: payload.data };
      if (silentBase) tiny.silent = true;
      const fallbackPage = function () {
        if (!checkValid()) return false;
        const pg = pageNotify(showTitle, payload.body, payload.tag, route, dmId, payload.silent, iconUrl, payload.timestamp, cid, postId);
        if (pg) via = '页面 Notification 兜底';
        return pg;
      };
      return show(payload).then(function (ok) {
        if (ok) { via = '完整字段'; return true; }
        return show(mid).then(function (ok2) {
          if (ok2) { via = 'renotify 降级'; return true; }
          return show(minimal).then(function (ok3) {
            if (ok3) { via = '最小字段'; return true; }
            return show(bare).then(function (ok4) {
              if (ok4) { via = '裸字段'; return true; }
              return show(tiny).then(function (ok5) {
                if (ok5) { via = '极简字段'; return true; }
                /* 静音档（音效关 / 音量 0 / 免打扰）如果平台不接受 silent，
                   前面的每一档都带着 silent；再去掉 silent 试一次，别让整条通知发不出 */
                if (!silentBase) return fallbackPage();
                const noSilent = { body: payload.body, tag: payload.tag, data: payload.data };
                return show(noSilent).then(function (ok6) {
                  if (ok6) { via = '去静音兜底'; return true; }
                  return fallbackPage();
                });
              });
            });
          });
        });
      }).then(done);
    };
    const run = function () {
      return iconReady.then(function (u) {
        if (u) iconUrl = u;
        return ensureSW().then(function (reg) {
          if (!checkValid()) return false;
          return withNotifyLock(function () {
            if (!checkValid()) return false;
            /* 另一个标签页 / iframe 已经为同一条消息发过通知：直接跳过，别重复弹、也别重复累加计数 */
            const alreadyShown = function (list) {
              if (!list || !list.length) return false;
              for (let i = 0; i < list.length; i++) {
                const n = list[i];
                if (!n) continue;
                const nd = (n.data && typeof n.data === 'object') ? n.data : {};
                if (String(nd.route || '') !== route) continue;
                if (route === 'dm' && String(nd.dmId || '') !== dmId) continue;
                if (conv && conv.cid && String(nd.cid || '') && String(nd.cid) !== conv.cid) continue;
                if (Number(nd.at) === stampedAt) return true;
              }
              return false;
            };
            if (!reg || typeof reg.getNotifications !== 'function') return deliver(reg, 0);
            /* 刷新 / 重开后面内存计数会丢：先从通知栏里同 tag 的旧通知读回条数。
               查询失败或卡住不能把通知拖没了，1.5 秒没回就按本地计数继续发。 */
            let q = null;
            try { q = reg.getNotifications(); } catch (e) { return deliver(reg, 0); }
            const timeout = new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 1500); });
            return Promise.race([
              Promise.resolve(q).catch(function () { return null; }),
              timeout
            ]).then(function (list) {
              if (!checkValid()) return false;
              if (!list) return deliver(reg, 0);
              if (alreadyShown(list)) {
                logNotifyEvent('多标签页去重 · 同一条通知已由其它窗口发送');
                return false;
              }
              let swPrev = 0;
              let found = false;
              if (conv) {
                list.forEach(function (n) {
                  if (!n) return;
                  const nd = (n.data && typeof n.data === 'object') ? n.data : {};
                  if (String(nd.route || '') !== conv.route) return;
                  if (conv.route === 'dm' && String(nd.dmId || '') !== conv.dmId) return;
                  /* 按联系人分开计数：另一位联系人的短信 / 聊天通知不算进这一位的条数 */
                  if (conv.cid && String(nd.cid || '') && String(nd.cid) !== conv.cid) return;
                  /* 不支持固定 tag 的平台：记下旧通知，等新通知成功弹出后再关掉，避免同会话堆叠 */
                  if (!useFixedTag) staleNotes.push(n);
                  const at = Number(nd.at) || 0;
                  if (at && now - at > NOTIFY_MERGE_MS) return;
                  found = true;
                  const c = Number(nd.count) || 0;
                  if (c > swPrev) swPrev = c;
                });
                if (!found) {
                  /* 通知栏里找不到该会话的旧通知：用户可能从系统通知栏手动划掉了，本地计数一起归零 */
                  delete notifyConvs[conv.key];
                  return deliver(reg, 0);
                }
              }
              return deliver(reg, swPrev);
            });
          });
        });
      });
    };
    /* 发送链路里任何意外异常都不能只留下未处理拒绝：记下原因与实测失败，
       让诊断页能看出是代码 / 环境问题，而不是一直停在「尚未实测」 */
    const finish = function (p) {
      return Promise.resolve(p).catch(function (e) {
        const msg = String((e && e.message) || e || '未知错误').slice(0, 80);
        notifySuppress('通知发送异常', msg, false);
        if (opts.probe) {
          lastNotifyProbe = { at: Date.now(), ok: false, via: '异常：' + msg, status: prof.status };
          persistDiagEvents();
        }
        logNotifyEvent('发送异常（' + (opts.probe ? '实测' : '普通') + '）· ' + msg);
        return false;
      });
    };
    if (conv) return notifyConvEnqueue(conv.key, function () { return finish(run()); });
    return finish(run());
  }

  /* 系统通知点进来：SW 把 tag / route / dmId 发回根页面 */
  if ('serviceWorker' in navigator) {
    try {
      navigator.serviceWorker.addEventListener('message', function (e) {
        const d = e.data;
        if (!d) return;
        if (d.type === 'yanio:notify-click') {
          dispatchNotifyRoute(d.route, d.dmId, d.action, d.cid, d.postId);
          return;
        }
        /* 用户手动划掉 / 关闭了系统通知：清掉本地同会话计数并刷新汇总，下一条重新从 1 开始数 */
        if (d.type === 'yanio:notify-closed') {
          const route = String(d.route || '');
          const dmId = String(d.dmId || '');
          const cid = String(d.cid || '');
          const at = Number(d.at) || 0;
          if (!route || route === 'home') return;
          Object.keys(notifyConvs).forEach(function (key) {
            const rec = notifyConvs[key];
            if (!rec || rec.route !== route) return;
            if (route === 'dm' && dmId && rec.dmId !== dmId) return;
            if (cid && rec.cid && rec.cid !== cid) return;
            if (at > 0 && Number(rec.at) > at) return;
            delete notifyConvs[key];
          });
          syncSummaryNotify(0);
          return;
        }
      });
    } catch (e) {}
  }
  /* 进站后就把 SW 注册上；第一次点页面时让 armNotifyBoot 顺手请求通知权限（不再自动开保活） */
  setTimeout(function () { ensureSW().then(function () { paintGrid(); sweepReadNotify(true); syncSummaryNotify(0); announceNotifyHealth(); }); }, 1200);
  armNotifyBoot();
  setTimeout(announceNotifyHealth, 0);
  /* 后台通知测试：点按钮后一进后台就发，不赌后台页面里的 3 秒定时器还活着 */
  let bgTestPending = false, bgTestTimer = null, bgTestSince = 0;
  function fireBgTestNow() {
    if (!bgTestPending) return;
    bgTestPending = false;
    bgTestSince = 0;
    if (bgTestTimer) { clearTimeout(bgTestTimer); bgTestTimer = null; }
    systemNotify('yanio · 后台通知测试', '看到这条就说明后台通知通了。', 'yanio-test-bg', { force: true, probe: true });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { fireBgTestNow(); return; }
    /* 回到前台后给角标 / 会话一点时间推进已读水位，再把已读会话的系统通知收掉 */
    setTimeout(sweepReadNotify, 400);
    setTimeout(sweepReadNotify, 1600);
    syncSummaryNotify(0);
  });

  /* 桌面横幅 */
  let bannerEl = null, bannerTimer = null, bannerAction = null, bannerSeq = 0;
  const BANNER_IC = {
    msg: '<path d="M4.5 5.5h15v10h-8l-4 3v-3h-3z"/>',
    social: '<path d="M12 3.5a6 6 0 0 0-6 6c0 6-2.2 7.5-2.2 7.5h16.4S18 15.5 18 9.5a6 6 0 0 0-6-6z"/><path d="M10.2 19a2 2 0 0 0 3.6 0"/>',
    sms: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7.5 7.5 5 7.5-5"/>'
  };
  /* 图片 / 表情包消息的横幅缩略图：mref 走媒体缓存，未命中再从 IndexedDB 取 */
  function bannerThumbSrc(ref) {
    const s = String(ref || '').trim();
    if (!s) return '';
    try {
      if (window.Y && Y.store && Y.store.media && Y.store.media.src) {
        const u = Y.store.media.src(s);
        if (u) return u;
      }
    } catch (e) {}
    if (/^(data:|blob:|https?:|\/|\.\/|assets\/)/i.test(s)) return s;
    return '';
  }
  function paintBannerIcon(icEl, kind, avaSrc) {
    if (!icEl) return;
    const src = resolveAvaSrc(avaSrc);
    if (src) {
      icEl.classList.add('has-ava');
      icEl.innerHTML = '';
      const img = document.createElement('img');
      img.className = 'cb-ava';
      img.alt = '';
      img.decoding = 'async';
      img.src = src;
      icEl.appendChild(img);
      return;
    }
    icEl.classList.remove('has-ava');
    icEl.innerHTML = '<svg viewBox="0 0 24 24">' + (BANNER_IC[kind] || BANNER_IC.msg) + '</svg>';
  }
  /* 图片 / 表情包预览单独占右侧缩略位，不顶掉左侧的事件图标 */
  function paintBannerThumb(picEl, thumbRef, seq) {
    if (!picEl) return;
    const show = function (src) {
      if (seq !== bannerSeq) return;
      picEl.innerHTML = '';
      const img = document.createElement('img');
      img.className = 'cb-thumb';
      img.alt = '';
      img.decoding = 'async';
      img.src = src;
      picEl.appendChild(img);
      picEl.hidden = false;
    };
    const hide = function () {
      if (seq !== bannerSeq) return;
      picEl.innerHTML = '';
      picEl.hidden = true;
    };
    const ref = String(thumbRef || '').trim();
    if (!ref) { hide(); return; }
    const src = bannerThumbSrc(ref);
    if (src) { show(src); return; }
    hide();
    if (/^mref:/.test(ref) && window.Y && Y.store && Y.store.media && Y.store.media.getRaw) {
      try {
        Promise.resolve(Y.store.media.getRaw(ref.slice(5))).then(function (raw) {
          if (seq !== bannerSeq || !raw) return;
          show(raw);
        }).catch(function () {});
      } catch (e) {}
    }
  }
  let bannerQueue = [], bannerTimerRemain = 0, bannerTimerAt = 0, bannerPaused = false;
  let bannerSwipe = null, bannerSuppressClick = 0, bannerAdvanceSeq = 0;
  function bannerVisible() {
    return !!(bannerEl && !bannerEl.hidden && bannerEl.classList.contains('on'));
  }
  function bannerResetTimer() {
    if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
    bannerTimerRemain = 0;
    bannerPaused = false;
  }
  function bannerRunTimer() {
    if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
    if (!bannerVisible() || bannerPaused) return;
    if (!bannerTimerRemain || bannerTimerRemain <= 0) {
      bannerTimerRemain = Math.max(2000, (Number(S.notify.dur) || 6) * 1000);
    }
    bannerTimerAt = Date.now();
    bannerTimer = setTimeout(function () {
      bannerTimer = null;
      dismissBanner();
    }, bannerTimerRemain);
  }
  function bannerPauseTimer() {
    if (!bannerVisible() || bannerPaused) return;
    if (bannerTimerRemain > 0) {
      bannerTimerRemain = Math.max(0, bannerTimerRemain - Math.max(0, Date.now() - bannerTimerAt));
    }
    if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
    bannerPaused = true;
  }
  function bannerResumeTimer() {
    if (!bannerVisible() || !bannerPaused) return;
    bannerPaused = false;
    bannerRunTimer();
  }
  function bannerPaintQueue() {
    if (!bannerEl) return;
    const more = bannerEl.querySelector('.cb-more');
    if (!more) return;
    const n = bannerQueue.length;
    more.hidden = n <= 0;
    more.textContent = n > 0 ? ('还有 ' + n + ' 条') : '';
  }
  function hideBanner() {
    bannerAdvanceSeq++;
    bannerQueue = [];
    bannerAction = null;
    bannerSwipe = null;
    bannerResetTimer();
    if (!bannerEl) return;
    bannerEl.classList.remove('on', 'swiping');
    bannerEl.style.transform = '';
    const el = bannerEl;
    setTimeout(function () { if (!el.classList.contains('on')) el.hidden = true; }, 360);
  }
  /* 当前条结束后自动弹队列下一条；外部 hideBanner() 会清空队列 */
  function dismissBanner() {
    const seq = ++bannerAdvanceSeq;
    bannerAction = null;
    bannerResetTimer();
    bannerSwipe = null;
    if (bannerEl) {
      bannerEl.classList.remove('on', 'swiping');
      bannerEl.style.transform = '';
      const el = bannerEl;
      setTimeout(function () { if (!el.classList.contains('on')) el.hidden = true; }, 360);
    }
    if (!bannerQueue.length) { bannerPaintQueue(); return; }
    setTimeout(function () {
      if (seq !== bannerAdvanceSeq) return;
      if (document.hidden || bannerHiddenByBlur() || bannerVisible()) return;
      const next = bannerQueue.shift();
      if (next) presentBanner(next);
    }, 380);
  }
  function placeBanner() {
    if (!bannerEl) return;
    const r = HOME.getBoundingClientRect();
    const pad = 12;
    bannerEl.style.left = Math.round(r.left + pad) + 'px';
    bannerEl.style.width = Math.max(0, Math.round(r.width - pad * 2)) + 'px';
    bannerEl.style.right = 'auto';
    bannerEl.style.top = 'calc(' + Math.round(r.top) + 'px + 9px + var(--safe-t))';
  }
  function ensureBannerEl() {
    if (bannerEl) return bannerEl;
    bannerEl = document.createElement('button');
    bannerEl.type = 'button';
    bannerEl.className = 'ctrl-banner';
    bannerEl.innerHTML = '<span class="cb-ic"><svg viewBox="0 0 24 24">' + BANNER_IC.msg + '</svg></span>' +
      '<span class="cb-tx"><b></b><span></span><i class="cb-more" hidden></i></span>' +
      '<span class="cb-pic" hidden></span><time class="cb-time"></time>';
    bannerEl.addEventListener('click', function () {
      if (Date.now() - bannerSuppressClick < 500) return;
      const act = bannerAction;
      dismissBanner();
      if (typeof act === 'function') { try { act(); } catch (e) {} return; }
      if (window.YanioShell) window.YanioShell.open('chat');
    });
    /* 悬停 / 按住暂停倒计时；上滑关闭；点击后自动弹下一条 */
    bannerEl.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'mouse') bannerPauseTimer();
    });
    bannerEl.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'mouse') bannerResumeTimer();
    });
    bannerEl.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      bannerPauseTimer();
      bannerSwipe = { id: e.pointerId, y: e.clientY, moved: false };
      try { bannerEl.setPointerCapture(e.pointerId); } catch (err) {}
    });
    bannerEl.addEventListener('pointermove', function (e) {
      const sw = bannerSwipe;
      if (!sw || e.pointerId !== sw.id) return;
      const dy = e.clientY - sw.y;
      if (dy < -6) {
        sw.moved = true;
        bannerEl.classList.add('swiping');
        bannerEl.style.transform = 'translateY(' + Math.max(-90, dy) + 'px)';
      }
    });
    const endSwipe = function (e) {
      const sw = bannerSwipe;
      if (!sw || (e && e.pointerId != null && e.pointerId !== sw.id)) return;
      bannerSwipe = null;
      try { bannerEl.releasePointerCapture(sw.id); } catch (err) {}
      bannerEl.classList.remove('swiping');
      bannerEl.style.transform = '';
      const dy = e && e.clientY != null ? (e.clientY - sw.y) : 0;
      if (sw.moved && dy < -36) {
        bannerSuppressClick = Date.now();
        dismissBanner();
        return;
      }
      bannerResumeTimer();
    };
    bannerEl.addEventListener('pointerup', endSwipe);
    bannerEl.addEventListener('pointercancel', function () {
      if (!bannerSwipe) return;
      const sw = bannerSwipe;
      bannerSwipe = null;
      try { bannerEl.releasePointerCapture(sw.id); } catch (err) {}
      bannerEl.classList.remove('swiping');
      bannerEl.style.transform = '';
      bannerResumeTimer();
    });
    /* 挂到 body 而不是 #home：.home 自带 isolation:isolate 会把它关在
       z-index:0 的层叠上下文里，压不过 z-index:300 的聊天/手机 iframe 视图 */
    document.body.appendChild(bannerEl);
    return bannerEl;
  }
  function presentBanner(item) {
    item = item || {};
    const el = ensureBannerEl();
    if (!el || document.hidden || bannerHiddenByBlur()) return false;
    bannerAdvanceSeq++;
    bannerAction = typeof item.action === 'function' ? item.action : null;
    bannerSeq++;
    paintBannerIcon(el.querySelector('.cb-ic'), item.kind, item.avaSrc === undefined ? notifyAvatar(item.kind, item.name) : item.avaSrc);
    paintBannerThumb(el.querySelector('.cb-pic'), item.thumbRef, bannerSeq);
    el.hidden = false;
    el.querySelector('.cb-tx b').textContent = item.name || 'TA';
    el.querySelector('.cb-tx span').textContent = item.text || '发来一条消息';
    const t = el.querySelector('.cb-time');
    const d = new Date();
    t.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes());
    bannerPaintQueue();
    placeBanner();
    void el.offsetWidth;
    el.classList.add('on');
    bannerResetTimer();
    bannerTimerRemain = Math.max(2000, (Number(S.notify.dur) || 6) * 1000);
    bannerRunTimer();
    return true;
  }
  function showBanner(name, text, action, kind, thumbRef, avaSrc) {
    /* 页面在后台（含桌面窗口失焦且系统通知能接棒）时不画横幅；否则仍画在页面里 */
    if (document.hidden || bannerHiddenByBlur()) return false;
    const item = {
      name: name || 'TA',
      text: text || '发来一条消息',
      action: typeof action === 'function' ? action : null,
      kind: kind || 'msg',
      thumbRef: thumbRef,
      avaSrc: avaSrc
    };
    if (bannerVisible()) {
      /* 同会话连续消息在队列末尾合并，避免连弹 */
      const tail = bannerQueue[bannerQueue.length - 1];
      if (tail && tail.kind === item.kind && tail.name === item.name) {
        tail.count = (tail.count || 1) + 1;
        tail.text = '共 ' + tail.count + ' 条 · ' + item.text;
        tail.action = item.action || tail.action;
        tail.thumbRef = item.thumbRef || tail.thumbRef;
        if (item.avaSrc !== undefined) tail.avaSrc = item.avaSrc;
      } else {
        if (bannerQueue.length >= 6) bannerQueue.shift();
        bannerQueue.push(item);
      }
      bannerPaintQueue();
      return true;
    }
    return presentBanner(item);
  }
  window.addEventListener('resize', function () { if (bannerEl && !bannerEl.hidden) placeBanner(); });

  /* 进聊天 / 手机视图时收起横幅：横幅挂着会盖住聊天顶栏右上角的「···」，
     点设置像失灵（点一下实际落在横幅上，横幅自己收了，面板没开）。
     注意本脚本先于 #view-chat 解析，必须等 DOM 就绪再挂。 */
  (function watchViewsForBanner() {
    const bind = function () {
      ['view-chat', 'view-phone'].forEach(function (id) {
        const v = document.getElementById(id);
        if (!v || !window.MutationObserver) return;
        new MutationObserver(function () {
          if (!v.hidden) hideBanner();
        }).observe(v, { attributes: true, attributeFilter: ['hidden'] });
      });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
    else bind();
  })();

  /* 后台期间错过通知的统计：回到前台时补一条提示横幅，避免“有内容但完全不知道通知没弹” */
  let bgMissed = null;
  function noteBgIncoming(n) {
    if (!bgActive()) return;
    if (!bgMissed) bgMissed = { at: Date.now(), incoming: 0, notified: 0 };
    bgMissed.incoming += Math.max(1, Math.floor(Number(n) || 1));
  }
  function noteBgNotified(n) {
    if (!bgMissed) return;
    bgMissed.notified += Math.max(1, Math.floor(Number(n) || 1));
  }
  function showBgMissedBanner() {
    if (!bgMissed) return;
    const p = bgMissed;
    bgMissed = null;
    if (!p.incoming) return;
    if (digest.count > 0) return;
    const missed = Math.max(0, p.incoming - Math.min(p.incoming, p.notified));
    if (missed <= 0) return;
    const why = (lastNotifySuppress && lastNotifySuppress.at >= p.at)
      ? ('系统通知未弹出：' + lastNotifySuppress.reason + (lastNotifySuppress.detail ? ' · ' + lastNotifySuppress.detail : ''))
      : '系统通知没有弹出（可点开查看通知检查清单）';
    const text = '后台收到 ' + missed + ' 条新消息，' + why;
    const action = function () {
      try { if (H.openApp) H.openApp('notify'); } catch (e) {}
    };
    setTimeout(function () {
      if (S.notify.banner) showBanner('yanio · 通知提醒', text, action, 'msg', '', '');
      else if (H.toast) H.toast(text, 5200);
    }, 500);
  }

  /* 离开期间 / 免打扰期间的消息汇总：不逐条弹横幅，回来或免打扰结束后合成一条，
     点开汇总横幅再看明细。 */
  let digest = { count: 0, items: [] };
  const digestSeen = Object.create(null);
  let digestTimer = 0;
  function justReturned() {
    return visSince > 0 && Date.now() - visSince < 2600;
  }
  function addDigest(route, cid, at, name, text, count) {
    const n = Math.max(1, Math.floor(Number(count) || 1));
    const key = String(route || 'msg') + '|' + String(cid || '') + '|' + String(at || 0) + '|' + String(text || '').slice(0, 60);
    if (digestSeen[key]) return;
    digestSeen[key] = Date.now();
    if (notifyRouteOff(route)) return;
    const now = Date.now();
    Object.keys(digestSeen).forEach(function (k) { if (now - digestSeen[k] > 5 * 60e3) delete digestSeen[k]; });
    digest.count += n;
    if (digest.items.length < 30) {
      const label = ({ chat: '聊天', sms: '短信', dm: '私信', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: '音乐私信', reading: '阅读', mailbox: '信箱', gift: '商城' })[route] || '';
      const nm = String(name || '').trim() || label || 'TA';
      digest.items.push({ route: route || '', name: nm, text: String(text || '').slice(0, 120), at: Number(at) || now, count: n });
    }
    scheduleDigestFlush();
  }
  function digestFlush() {
    if (document.hidden || dndActive() || !digest.count) return;
    const p = { count: digest.count, items: digest.items.slice() };
    digest = { count: 0, items: [] };
    const shown = p.items.slice(0, 3).map(function (x) { return x.name + '：' + String(x.text || '').slice(0, 42); }).join('；');
    const preview = shown + (p.count > p.items.length ? ' 等 ' + p.count + ' 条' : (p.count > 3 ? ' 等 ' + p.count + ' 条' : ''));
    const title = '离开期间收到 ' + p.count + ' 条新消息';
    const detail = function () {
      const lines = p.items.map(function (x) {
        return '· ' + x.name + '：' + String(x.text || '').slice(0, 90) + (x.count > 1 ? '（共 ' + x.count + ' 条）' : '');
      });
      if (p.count > p.items.length) lines.push('…另有 ' + (p.count - p.items.length) + ' 条');
      try {
        if (typeof H.confirm === 'function') H.confirm(title, lines.join('\n') || preview, '知道了');
        else if (H.toast) H.toast(lines.join(' / '), 6000);
      } catch (e) {}
    };
    if (S.notify.banner) showBanner(title, preview, detail, 'msg', '', '');
    else if (H.toast) H.toast(title + ' · ' + preview, 5200);
    else detail();
  }
  function scheduleDigestFlush(delay) {
    if (digestTimer) return;
    digestTimer = setTimeout(function () {
      digestTimer = 0;
      digestFlush();
    }, delay == null ? 1200 : delay);
  }
  setInterval(function () {
    if (!document.hidden && !dndActive() && digest.count) digestFlush();
  }, 5000);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      bgMissed = { at: Date.now(), incoming: 0, notified: 0 };
      return;
    }
    showBgMissedBanner();
    scheduleDigestFlush(1400);
  });

  /* 聊天里的新消息 → 提示音 / 横幅 / 系统通知 */
  function peerName() {
    try {
      const d = Y.store ? Y.store.chat() : null;
      if (d && d.profile && d.profile.name) return d.profile.name;
    } catch (e) {}
    try { if (H.contact) return H.contact('chat').name; } catch (e) {}
    return 'TA';
  }
  function msgText(m) {
    if (!m) return '';
    if (m.kind === 'poke') {
      try {
        if (window.Y && Y.reply && Y.reply.pokeSay) {
          const d = Y.store ? Y.store.chat() : null;
          const p = (d && d.profile) || {};
          return Y.reply.pokeSay(m.from, m.text, { me: p.me || '用户', peer: p.name || peerName() }, m.pokeFmt || 'std', m.pokeTpl || '');
        }
      } catch (e) {}
      return '[拍一拍]';
    }
    switch (m.kind) {
      case 'image': case 'pic': case 'gif': return m.sticker ? '[表情包]' : '[图片]';
      case 'audio': case 'voice': return '[语音]';
      case 'sticker': return (m.img || m.src) ? '[表情包]' : (m.text || '[表情]');
      case 'card': return m.text || '分享了一个网页';
      case 'call': return '通话消息';
      default: return String(m.text || '').slice(0, 90) || '发来一条消息';
    }
  }
  function msgImageRef(m) {
    if (!m) return '';
    const kind = String(m.kind || '');
    if (kind !== 'image' && kind !== 'pic' && kind !== 'gif' && kind !== 'sticker') return '';
    return String(m.img || m.src || '').trim();
  }
  function contactMsgText(d, cid) {
    const k = String(d.kind || '');
    const thumb = String(d.img || '').trim();
    if (k === 'poke') {
      try {
        if (window.Y && Y.reply && Y.reply.pokeSay) {
          const doc = Y.store ? Y.store.chat() : null;
          const p = (doc && doc.profile) || {};
          const C = contactsLink();
          let peer = '';
          try { if (cid && C && C.name) peer = C.name(cid, 'sms') || ''; } catch (e) {}
          if (!peer) peer = String(d.name || '').trim() || p.name || peerName();
          return Y.reply.pokeSay(d.from === 'me' ? 'me' : 'ta', d.text, { me: p.me || '用户', peer: peer }, d.pokeFmt || 'std', d.pokeTpl || '');
        }
      } catch (e) {}
      return '[拍一拍]' + (d.text ? ' ' + d.text : '');
    }
    if (k === 'voice' || k === 'audio') return '[语音]';
    if (thumb) return (k === 'sticker' || d.sticker) ? '[表情包]' : '[图片]';
    if (k === 'image' || k === 'pic' || k === 'gif' || k === 'img') return (d.sticker ? '[表情包]' : '[图片]');
    if (k === 'sticker') return String(d.text || '') || '[表情]';
    if (k === 'packet') return '[红包]';
    if (k === 'transfer') return '[转账]';
    if (k === 'family') return '[亲属卡]';
    if (k === 'gift') return '[礼物]' + (d.giftName ? ' ' + String(d.giftName).slice(0, 30) : '');
    if (k === 'file') return '[文件]';
    if (k === 'dice') return '[骰子]';
    if (k === 'emoji') return String(d.text || '').slice(0, 90) || '[表情]';
    if (k === 'invite') return '邀请你一起听' + (d.trackTitle ? '《' + String(d.trackTitle).slice(0, 40) + '》' : '');
    if (k === 'track') return '分享了《' + String(d.trackTitle || '一首歌').slice(0, 40) + '》';
    if (k === 'music') return String(d.trackTitle ? ('分享了《' + String(d.trackTitle).slice(0, 40) + '》') : (d.text || '[音乐]')).slice(0, 90);
    return String(d.text || '').slice(0, 90) || '发来一条消息';
  }
  /* 通知尊重「已读」：已读位置由 badges.js / moments.js 记在 yanio.x.ui.v1，
     这里读它 —— 前台读过的消息，切到后台后不能再当成新消息弹一遍。
     过去通知只看自己的 lastTaAt 水位，延迟投递 / IndexedDB 补水二次触发时
     会把已读消息重新推进通知流程，就是用户看到的「已读还弹后台通知」。 */
  let uiDocCache = { raw: null, val: null };
  function uiDoc() {
    try {
      const raw = localStorage.getItem('yanio.x.ui.v1') || '{}';
      if (uiDocCache.raw === raw && uiDocCache.val) return uiDocCache.val;
      const o = JSON.parse(raw);
      const val = (o && typeof o === 'object') ? o : {};
      uiDocCache = { raw: raw, val: val };
      return val;
    } catch (e) { return {}; }
  }
  function contactsLink() {
    try { return window.Y && Y.contacts ? Y.contacts : null; } catch (e) { return null; }
  }
  function threadContactId(id) {
    const s = String(id || '');
    if (s.indexOf('sms-') === 0) return s.slice(4);
    if (s.indexOf('dm-') === 0) return s.slice(3);
    return s;
  }
  function readMark(kind, id, cidArg) {
    const ui = uiDoc();
    const C = contactsLink();
    if (kind === 'chat') {
      if (C && typeof C.readAt === 'function') {
        let cid = String(cidArg || '');
        if (!cid) { try { cid = C.activeId ? C.activeId() : ''; } catch (e) {} }
        if (cid) return Number(C.readAt('chat', cid)) || 0;
      }
      return Number(ui.chatReadAt) || 0;
    }
    if (kind === 'sms') {
      if (C && typeof C.readAt === 'function') {
        let cid = threadContactId(id);
        if (!cid && typeof C.contextId === 'function') { try { cid = C.contextId('sms'); } catch (e) {} }
        if (!cid && C.activeId) { try { cid = C.activeId(); } catch (e) {} }
        if (cid) return Number(C.readAt('sms', cid)) || 0;
      }
      return Number(ui.smsReadAt) || 0;
    }
    if (kind === 'dm') return Number((ui.dmRead || {})[id]) || 0;
    return 0;
  }
  function alreadyRead(kind, id, at, cidArg) {
    const mark = readMark(kind, id, cidArg);
    return mark > 0 && (Number(at) || 0) <= mark;
  }
  /* 前台正看着会话时立刻把已读水位推进到这条消息：不等角标 1.2s 定时刷新，
     免得刚读完就切后台时水位还落后一拍，延迟到达的事件又被当成新消息推送。 */
  function bumpRead(kind, id, at, cidArg) {
    const ts = Number(at) || 0;
    if (!ts) return;
    const C = contactsLink();
    if ((kind === 'chat' || kind === 'sms') && C && typeof C.markRead === 'function') {
      try {
        if (kind === 'chat') {
          let cid = String(cidArg || '');
          if (!cid) try { cid = C.activeId ? C.activeId() : ''; } catch (e) {}
          if (cid) { C.markRead('chat', cid, ts); sweepReadNotify(); return; }
        } else {
          let cid = threadContactId(id);
          if (!cid && typeof C.contextId === 'function') { try { cid = C.contextId('sms'); } catch (e) {} }
          if (!cid && C.activeId) { try { cid = C.activeId(); } catch (e) {} }
          if (cid) { C.markRead('sms', cid, ts); sweepReadNotify(); return; }
        }
      } catch (e) {}
    }
    try {
      const ui = uiDoc();
      let cur = 0;
      if (kind === 'chat') cur = Number(ui.chatReadAt) || 0;
      else if (kind === 'sms') cur = Number(ui.smsReadAt) || 0;
      else if (kind === 'dm') {
        if (!ui.dmRead || typeof ui.dmRead !== 'object') ui.dmRead = {};
        cur = Number(ui.dmRead[id]) || 0;
      }
      if (ts <= cur) return;
      if (kind === 'chat') ui.chatReadAt = ts;
      else if (kind === 'sms') ui.smsReadAt = ts;
      else if (kind === 'dm') ui.dmRead[id] = ts;
      localStorage.setItem('yanio.x.ui.v1', JSON.stringify(ui));
    } catch (e) {}
    sweepReadNotify();
  }

  /* 聊天通知水位按联系人各自记：yanio.chat.v1 会随当前联系人切换，
     过去全局一份会把新切过来的联系人旧消息全当成新消息弹出来。 */
  const chatWaterByCid = Object.create(null);
  function bumpChatWater(cid, list, reset) {
    const id = String(cid || 'ta') || 'ta';
    let rec = chatWaterByCid[id];
    if (!rec || reset) rec = chatWaterByCid[id] = { ta: 0, me: 0 };
    ((list && list.length ? list : [])).forEach(function (m) {
      if (!m) return;
      const at = +m.at || 0;
      if (m.from === 'ta') rec.ta = Math.max(rec.ta, at);
      else if (m.from === 'me') rec.me = Math.max(rec.me, at);
    });
    return rec;
  }
  function docCidOf(d) {
    try {
      const id = String((d && d.profile && d.profile.id) || '');
      if (id) return id;
      const C = contactsLink();
      return (C && typeof C.activeId === 'function') ? String(C.activeId() || 'ta') : 'ta';
    } catch (e) { return 'ta'; }
  }
  function seedChatWatermarks() {
    try {
      const C = contactsLink();
      const ids = [];
      if (C && typeof C.list === 'function') (C.list() || []).forEach(function (c) { if (c && c.id) ids.push(String(c.id)); });
      const cur = Y.store ? Y.store.chat() : null;
      if (cur) {
        const cid = docCidOf(cur);
        if (ids.indexOf(cid) < 0) ids.push(cid);
        if (!chatWaterByCid[cid]) bumpChatWater(cid, cur.messages || [], true);
      }
      if (C && typeof C.chatDoc === 'function') {
        ids.forEach(function (cid) {
          if (chatWaterByCid[cid]) return;
          try { const d = C.chatDoc(cid); if (d) bumpChatWater(cid, d.messages || [], true); } catch (e) {}
        });
      }
    } catch (e) {}
  }
  seedChatWatermarks();

  /* 聊天记录从 IndexedDB 兜底读回：先把当前联系人的已读水位抬到最新，避免随后的同步事件
     把旧会话里的消息当成“新消息”再响一遍 / 再弹一遍通知 */
  window.addEventListener('yanio-chat-hydrated', function () {
    try {
      const d = Y.store ? Y.store.chat() : null;
      if (d) bumpChatWater(docCidOf(d), d.messages || [], true);
    } catch (e) {}
  });
  window.addEventListener('yanio:contacts-changed', function () {
    try { seedChatWatermarks(); } catch (e) {}
  });

  window.addEventListener('storage', function (e) {
    if (e.key !== 'yanio.chat.v1' || !e.newValue) return;
    const hiddenNow = bgActive();
    let d = null;
    try { d = JSON.parse(e.newValue); } catch (er) { return; }
    const list = (d && d.messages) || [];
    const chatCid = docCidOf(d);
    /* 首次见到这位联系人（例如刚新增后第一条消息）：先把当前档案当作基线，避免旧消息被当成新消息 */
    if (!chatWaterByCid[chatCid]) bumpChatWater(chatCid, list, true);
    const water = chatWaterByCid[chatCid] || (chatWaterByCid[chatCid] = { ta: 0, me: 0 });
    /* viaPhone：用 TA 手机代发的（梦角视角聊天），是自己按的，不算 TA 发来的新消息；
       fwd：查岗转发 / 查岗同步副本，不是新开口的话，不弹通知也不响自己的发送音 */
    const newTa = list.filter(function (m) { return m && m.from === 'ta' && !m.viaPhone && !m.fwd && (+m.at || 0) > water.ta; });
    const freshMe = list.filter(function (m) { return m && m.from === 'me' && !m.fwd && (+m.at || 0) > water.me; });
    newTa.forEach(function (m) { water.ta = Math.max(water.ta, +m.at || 0); });
    freshMe.forEach(function (m) { water.me = Math.max(water.me, +m.at || 0); });
    /* 已读水位之前的消息不弹：前台读过、或因补水二次触发的，都不算新消息 */
    const freshTa = newTa.filter(function (m) { return !alreadyRead('chat', '', m.at, chatCid); });

    if (freshMe.length) playEvent('myMsg');
    if (!freshTa.length) return;
    const last = freshTa[freshTa.length - 1];
    const msgAt = Number(last.at) || Date.now();
    /* 回到前台后才补到的旧事件（后台积压的 storage / 定时回调）：不补响、不补横幅、不补通知 */
    const stale = !hiddenNow && visSince > 0 && msgAt < visSince;
    /* 水位已在上面推进：卸载「聊天」时不弹横幅 / 系统通知，重新下载也不会补弹旧消息 */
    if (notifyRouteOff('chat')) return;
    if (hiddenNow || dndActive() || stale || justReturned()) {
      const dn = String((d.profile && d.profile.name) || '').trim() || peerName();
      addDigest('chat', chatCid, msgAt, dn, msgText(last), freshTa.length);
    }
    const soundMode = bgSoundMode('chat', 'chat');
    if (!stale && soundMode !== 'system') playEvent('chatMsg');
    if (dndActive()) return;   /* 免打扰：消息照收，不弹不响（声音已在 playEvent 里拦） */
    const chatView = document.getElementById('view-chat');
    /* 正在聊天页里看且页面还亮着，才不重复弹；切到后台后照样发系统通知 */
    if (chatView && !chatView.hidden && !hiddenNow) {
      newTa.forEach(function (m) { bumpRead('chat', '', m.at, chatCid); });
      return;
    }
    if (stale) return;
    if (hiddenNow && S.notify.msg === false) notifySuppress('消息类后台通知已关闭', '', false);
    const name = String((d.profile && d.profile.name) || '').trim() || peerName();
    const ava = peerAvatar('chat', chatCid || undefined);
    const title = notifyTitle(name, 'msg', 'chat');
    let bannerShown = false;
    if (S.notify.msg !== false && S.notify.banner) bannerShown = !!showBanner(title, msgText(last), null, 'msg', msgImageRef(last), ava);
    if (hiddenNow && !bannerShown) noteBgIncoming(freshTa.length);
    if (S.notify.msg !== false) {
      const np = systemNotify(name, msgText(last), 'yanio-msg', {
        route: 'chat', kind: 'msg', avatar: ava, contactId: chatCid || undefined, at: msgAt,
        count: freshTa.length, noDigest: true,
        pageSound: soundMode === 'page+silent',
        valid: function () { return !alreadyRead('chat', '', msgAt, chatCid); }
      });
      if (hiddenNow && np && np.then) np.then(function (ok) { if (ok) noteBgNotified(freshTa.length); });
    }
  });

  /* 聊天 / 查手机的 iframe 盖在桌面上时，里面的面板虽还开着也不算「正在看」 */
  function viewsOverlay() {
    const vc = document.getElementById('view-chat');
    const vp = document.getElementById('view-phone');
    return !!((vc && !vc.hidden) || (vp && !vp.hidden));
  }

  /* 短信 / 动态私信：和聊天走同一套横幅 + 系统通知
     （这两页的消息写在当前文档里，不会触发 storage 事件，过去只有聊天会弹） */
  window.addEventListener('yanio:contact-message', function (e) {
    const d = e.detail || {};
    const id = String(d.id || '');
    if (!id) return;
    const isSms = id.indexOf('sms-') === 0;
    const isDm = id.indexOf('dm-') === 0;
    if (!isSms && !isDm) return;
    if (d.fwd) return;   /* 监视转发落过来的副本：不是 TA 新说的话，不弹 */
    const hiddenNow = bgActive();
    const kind = isSms ? 'sms' : 'dm';
    const rid = id;
    const msgAt = Number(d.at) || Date.now();
    /* 已读的不弹：前台看过这条会话的水位已推进，切后台后不再重推同一批消息 */
    if (alreadyRead(kind, rid, msgAt)) return;
    /* 回到前台后才补到的旧事件（后台积压的回调）：不补响、不补横幅、不补通知 */
    const stale = !hiddenNow && visSince > 0 && msgAt < visSince;
    const routeOff = notifyRouteOff(isSms ? 'sms' : 'moments');
    if (hiddenNow || dndActive() || stale || justReturned()) {
      if (!routeOff) {
        const cid0 = String(d.contactId || threadContactId(id) || '');
        let nm0 = '';
        try { const C0 = contactsLink(); if (cid0 && C0 && C0.name) nm0 = C0.name(cid0, isSms ? 'sms' : 'moments') || ''; } catch (e) {}
        if (!nm0) nm0 = String(d.name || '').trim() || '联系人';
        addDigest(isSms ? 'sms' : 'dm', id, msgAt, nm0, contactMsgText(d, cid0), 1);
      }
    }
    if (routeOff) return;
    const soundMode = bgSoundMode(isSms ? 'sms' : 'dm', isSms ? 'sms' : 'dm');
    if (!stale && soundMode !== 'system') playEvent(isSms ? 'smsMsg' : 'dmMsg');
    if (dndActive()) return;
    /* 正在看这条会话且页面还亮着就不弹；切到后台后照样发系统通知。
       短信页开着也要对一下联系人和当前会话，别的联系人来消息不能被当成「正在看」 */
    const over = viewsOverlay();
    let smsScan = false;
    if (isSms && H.current === 'sms' && !hiddenNow && !over) {
      const C = contactsLink();
      let activeCid = '';
      try { activeCid = C && C.contextId ? C.contextId('sms') : ''; } catch (e) {}
      const cid = threadContactId(id);
      smsScan = !activeCid || activeCid === cid;
    }
    if (smsScan) {
      bumpRead('sms', id, msgAt);
      return;
    }
    if (isDm && typeof H.momentsDmOpen === 'function' && H.momentsDmOpen(id) && !hiddenNow && !over) {
      bumpRead('dm', id, msgAt);
      return;
    }
    if (stale) return;
    if (S.notify.msg === false) {
      if (hiddenNow) { noteBgIncoming(1); notifySuppress('消息类后台通知已关闭', '', false); }
      return;
    }
    const cid = String(d.contactId || threadContactId(id) || '');
    let name = '';
    try {
      const C = contactsLink();
      if (cid && C && C.name) name = C.name(cid, isSms ? 'sms' : 'moments') || '';
    } catch (e) {}
    if (!name) name = String(d.name || '').trim() || peerName();
    const thumb = String(d.img || '').trim();
    const text = contactMsgText(d, cid);
    const action = isSms
      ? function () {
          try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
          if (H.current !== 'sms') H.openApp('sms');
        }
      : function () {
          try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
          if (typeof H.openMomentsDm === 'function') H.openMomentsDm(id);
          else if (H.current !== 'moments') H.openApp('moments');
        };
    const ava = isSms ? peerAvatar('sms', cid || undefined) : peerAvatar('moments', cid || undefined);
    const title = notifyTitle(name, kind, kind);
    const bannerShown = S.notify.banner ? !!showBanner(title, text, action, isSms ? 'sms' : 'social', thumb, ava) : false;
    if (hiddenNow && !bannerShown) noteBgIncoming(1);
    const np = systemNotify(name, text, 'yanio-msg', {
      route: isSms ? 'sms' : 'dm', dmId: isSms ? '' : id, kind: kind, avatar: ava, contactId: cid || undefined, at: msgAt,
      noDigest: true,
      pageSound: soundMode === 'page+silent',
      valid: function () { return !alreadyRead(kind, rid, msgAt); }
    });
    if (hiddenNow && np && np.then) np.then(function (ok) { if (ok) noteBgNotified(1); });
  });

  /* qchat / vchat / 音乐私信 / 非当前联系人聊天：七个聊天框共用一套来消息通知 */
  function chatBoxPeerName(cid, fallback) {
    let name = '';
    try {
      const C = contactsLink();
      if (cid && C && typeof C.name === 'function') name = C.name(cid, 'chat') || '';
      if (!name && cid && C && typeof C.get === 'function') { const c = C.get(cid); if (c && c.name) name = c.name; }
    } catch (e) {}
    return String(name || fallback || '').trim() || peerName();
  }
  function chatBoxPeerAvatar(cid) {
    let src = '';
    try {
      const C = contactsLink();
      if (C && typeof C.avatarSrc === 'function') src = C.avatarSrc(cid) || '';
    } catch (e) {}
    if (!src) src = peerAvatar('chat', cid || undefined);
    return resolveAvaSrc(src);
  }
  function chatBoxViewOpen(box, cid) {
    if (document.hidden) return false;
    if (box === 'chat') {
      const v = document.getElementById('view-chat');
      if (!v || v.hidden) return false;
      let active = '';
      try { const C = contactsLink(); if (C && typeof C.activeId === 'function') active = String(C.activeId() || ''); } catch (e) {}
      return !cid || !active || active === String(cid);
    }
    const fn = H.chatboxView && H.chatboxView[box];
    return typeof fn === 'function' ? !!fn(cid) : false;
  }
  const chatBoxNotifySeen = Object.create(null);
  function notifyChatBoxIncoming(d) {
    if (!d || typeof d !== 'object') return false;
    const box = String(d.box || '');
    if (box !== 'chat' && box !== 'qchat' && box !== 'vchat' && box !== 'tchat' && box !== 'music') return false;
    if (d.fwd || d.silent || d.mute) return false;
    const kind = String(d.kind || '');
    if (kind === 'sys') return false;
    const cid = String(d.cid || d.contactId || '');
    if (!cid) return false;
    const msgAt = Number(d.at) || Date.now();
    const hiddenNow = bgActive();
    const over = viewsOverlay();
    if (!hiddenNow && !over && chatBoxViewOpen(box, cid)) {
      if (!d.localApp) {
        try {
          const fn = H.chatboxMarkRead && H.chatboxMarkRead[box];
          if (typeof fn === 'function') fn(cid, msgAt);
        } catch (e) {}
      }
      return false;
    }
    const dk = box + '|' + cid + '|' + msgAt + '|' + kind + '|' + String(d.text || '').slice(0, 40) + '|' + (d.img ? '1' : '0');
    const now = Date.now();
    Object.keys(chatBoxNotifySeen).forEach(function (k) { if (now - chatBoxNotifySeen[k] > 5000) delete chatBoxNotifySeen[k]; });
    if (chatBoxNotifySeen[dk]) return false;
    chatBoxNotifySeen[dk] = now;
    const route = box === 'qchat' ? 'qchat-chat' : (box === 'vchat' ? 'vchat-chat' : (box === 'tchat' ? 'tchat-chat' : (box === 'music' ? 'music-dm' : 'chat')));
    const routeOff = notifyRouteOff(route);
    const stale = !hiddenNow && visSince > 0 && msgAt < visSince;
    if (!routeOff && (hiddenNow || dndActive() || stale || justReturned())) {
      addDigest(box, cid, msgAt, chatBoxPeerName(cid, d.name),
        contactMsgText({ kind: kind, text: d.text, img: d.img, sticker: d.sticker, giftName: d.giftName, trackTitle: d.trackTitle, from: 'ta' }, cid), 1);
    }
    if (routeOff) return false;
    const soundKey = notifyEventKey('msg', route) || 'chatMsg';
    const soundMode = bgSoundMode('msg', route);
    if (!stale && soundMode !== 'system') playEvent(soundKey);
    if (dndActive()) return false;
    if (stale) return false;
    if (S.notify.msg === false) {
      if (hiddenNow) { noteBgIncoming(1); notifySuppress('消息类后台通知已关闭', '', false); }
      return false;
    }
    const name = chatBoxPeerName(cid, d.name);
    const text = contactMsgText({
      kind: kind, text: d.text, img: d.img, sticker: d.sticker,
      giftName: d.giftName, trackTitle: d.trackTitle, from: 'ta'
    }, cid);
    const thumb = String(d.img || '').trim();
    const ava = chatBoxPeerAvatar(cid);
    const title = notifyTitle(name, 'msg', route);
    const action = function () {
      try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
      if (box === 'chat') {
        const C = contactsLink();
        if (cid && C && typeof C.switchTo === 'function') {
          try { if (String(C.activeId ? C.activeId() : '') !== cid) C.switchTo(cid); } catch (e) {}
        }
        try { if (window.YanioShell && typeof window.YanioShell.open === 'function') window.YanioShell.open('chat'); } catch (e) {}
        return;
      }
      try {
        if (typeof H.openChatBoxTarget === 'function') H.openChatBoxTarget(box, cid, { view: 'chat', at: Date.now() });
        else if (H.current !== box && typeof H.openApp === 'function') H.openApp(box);
      } catch (e) {}
    };
    const bannerShown = S.notify.banner ? !!showBanner(title, text, action, 'msg', thumb, ava) : false;
    if (hiddenNow && !bannerShown) noteBgIncoming(1);
    const np = systemNotify(name, text, 'yanio-msg', {
      route: route, kind: 'msg', avatar: ava, contactId: cid, at: msgAt, count: 1,
      noDigest: true,
      pageSound: soundMode === 'page+silent'
    });
    if (hiddenNow && np && np.then) np.then(function (ok) { if (ok) noteBgNotified(1); });
    return true;
  }
  window.addEventListener('yanio:chatbox-message', function (e) {
    if (e && e.detail) notifyChatBoxIncoming(e.detail);
  });
  window.addEventListener('yanio:mailbox-changed', function (e) {
    const d = (e && e.detail) || {};
    const hiddenNow = bgActive();
    const at = Number(d.at) || Date.now();
    if (hiddenNow || dndActive() || (!hiddenNow && visSince > 0 && at < visSince) || justReturned()) {
      addDigest('mailbox', '', at, '信箱', '有新的来信' + (d.unread ? '（未读 ' + d.unread + ' 封）' : ''), d.added || 1);
    }
  });
  window.addEventListener('yanio:gift-delivered', function (e) {
    const d = (e && e.detail) || {};
    const hiddenNow = bgActive();
    const at = Number(d.at) || Date.now();
    if (hiddenNow || dndActive() || (!hiddenNow && visSince > 0 && at < visSince) || justReturned()) {
      addDigest('gift', '', at, '商城', '送出的礼物已送达并收到回复', d.count || 1);
    }
  });

  /* ================= 信息诊断 ================= */
  const errSeen = {};
  function logErr(kind, msg) {
    msg = String(msg == null ? '' : msg).replace(/\s+/g, ' ').slice(0, 300);
    if (!msg) return;
    const k = kind + '|' + msg;
    if (errSeen[k] && Date.now() - errSeen[k] < 6000) return;
    errSeen[k] = Date.now();
    S.diag.errors.unshift({ at: Date.now(), kind: kind, msg: msg });
    S.diag.errors = S.diag.errors.slice(0, 20);
    if (Y.util && Y.util.quiet) Y.util.quiet(save);
    else save();
  }
  window.addEventListener('error', function (e) {
    if (!e) return;
    const file = String(e.filename || '').split('/').pop();
    const stack = e.error && e.error.stack ? String(e.error.stack).split('\n').slice(1, 3).join(' ') : '';
    logErr('error', (e.message || '脚本错误') + (file ? ' @' + file + ':' + (e.lineno || 0) : '') + (stack ? ' | ' + stack : ''));
  });
  window.addEventListener('unhandledrejection', function (e) {
    const r = e && e.reason;
    const msg = (r && (r.message || r)) || '未处理的 Promise 错误';
    const stack = r && r.stack ? String(r.stack).split('\n').slice(1, 3).join(' ') : '';
    logErr('reject', stack ? msg + ' | ' + stack : msg);
  });

  /* ================= MiniMax TTS ================= */
  /* 参考言字卡口径：合成按「上次成功的地址 / 模型」优先，少撞无效候选；
     文本先清洗（去表情 / 颜文字 / 纯符号）再送接口；播放被系统拦下时挂到下一次触摸，
     停止时把在飞的请求也真的断掉，不让旧任务回包后接着念。 */
  let mmAudio = null, mmAudioBusy = false, mmPending = null, mmHintAt = 0;
  let mmHoldBound = false, mmHoldBindings = [];
  let mmGen = 0, mmReqs = new Set(), mmRoute = null, mmEndCb = null;
  let mmCache = new Map();          /* cacheKey -> { url, model, played } */
  let mmBlobUrls = new Map();       /* cacheKey -> blob URL，清缓存时回收 */
  let mmInflight = new Map();       /* cacheKey -> Promise，同句并发只发一次请求 */
  let mmCacheWrites = new Map();    /* cacheKey -> 正在落盘的 Promise，标记已播放要等它写完 */
  let mmCacheEpoch = 0;             /* 清缓存时递增，拦住清空后才回包的旧写入 */
  let mmPlayingUrl = '';
  const MM_ROUTE_KEY = 'yanio.mm.route';
  try {
    const r = JSON.parse(sessionStorage.getItem(MM_ROUTE_KEY) || 'null');
    if (r && r.host && r.model && (r.q === 'hd' || r.q === 'lite')) mmRoute = { host: r.host, model: r.model, q: r.q };
  } catch (e) {}
  function mmRouteSave() {
    try { if (mmRoute) sessionStorage.setItem(MM_ROUTE_KEY, JSON.stringify(mmRoute)); } catch (e) {}
  }

  /* 25ms 静音 wav：在用户手势里先起播一次，把隐藏 <audio> 解锁 */
  const MM_SILENT_ID = (function () {
    try {
      const sr = 8000, n = 200, len = 44 + n * 2;
      const ab = new ArrayBuffer(len), v = new DataView(ab);
      const w = function (o, str) { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
      w(0, 'RIFF'); v.setUint32(4, len - 8, true); w(8, 'WAVE'); w(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true);
      v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      w(36, 'data'); v.setUint32(40, n * 2, true);
      let bin = '';
      for (let i = 0; i < len; i++) bin += String.fromCharCode(v.getUint8(i));
      return 'data:audio/wav;base64,' + btoa(bin);
    } catch (e) { return ''; }
  })();

  function mmHoldUnbind() {
    if (!mmHoldBound) return;
    mmHoldBound = false;
    mmHoldBindings.forEach(function (b) {
      try { b.doc.removeEventListener(b.ev, b.fn, true); } catch (e) {}
    });
    mmHoldBindings = [];
  }
  function mmHoldArm() {
    if (mmHoldBound || !document.addEventListener) return;
    mmHoldBound = true;
    const h = function () {
      if (!mmPending) { mmHoldUnbind(); return; }
      const p = mmPending;
      mmPending = null;
      mmHoldUnbind();
      if (!p || p.gen !== mmGen) return;
      mmPlay(p.text, { onEnd: p.onEnd, onProgress: p.onProgress, contactId: p.contactId }).catch(function (e) {
        if (e && e.cancelled) return;
        toast((e && e.message) || '朗读失败');
      });
    };
    /* 聊天 / 手机是 iframe：下一次触摸可能落在子文档里，同源子文档一起挂上 */
    const docs = [];
    (function walk(doc, depth) {
      if (!doc || depth > 2) return;
      docs.push(doc);
      try {
        Array.prototype.forEach.call(doc.querySelectorAll('iframe'), function (f) {
          try { if (f.contentDocument) walk(f.contentDocument, depth + 1); } catch (e) {}
        });
      } catch (e) {}
    })(document, 0);
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach(function (ev) {
      docs.forEach(function (doc) {
        try {
          doc.addEventListener(ev, h, true);
          mmHoldBindings.push({ doc: doc, ev: ev, fn: h });
        } catch (e) {}
      });
    });
  }
  function mmHint() {
    const now = Date.now();
    if (now - mmHintAt < 20000) return;
    mmHintAt = now;
    toast('这一声被系统拦住了（切出去 / 锁屏之后常见）：点一下屏幕就接着放');
  }
  function mmAudioEl() {
    if (mmAudio) return mmAudio;
    try {
      const el = document.createElement('audio');
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.style.display = 'none';
      if (document.body) document.body.appendChild(el);
      mmAudio = el;
    } catch (e) { mmAudio = null; }
    return mmAudio;
  }
  function mmWarm() {
    const el = mmAudioEl();
    if (!el || mmAudioBusy || !MM_SILENT_ID) return;
    try {
      el.onended = null; el.onerror = null;
      el.src = MM_SILENT_ID;
      const p = el.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  function mmStop() {
    mmGen++;
    const p = mmPending; mmPending = null;
    if (p && p.onEnd) { try { p.onEnd({ natural: false }); } catch (e) {} }
    mmHoldUnbind();
    mmReqs.forEach(function (ac) {
      try { ac.__stopped = true; ac.abort(); } catch (e) {}
    });
    mmReqs.clear();
    if (mmAudio) { try { mmAudio.pause(); } catch (e) {} }
    mmAudioBusy = false;
    mmPlayingUrl = '';
    const cb = mmEndCb; mmEndCb = null;
    if (cb) { try { cb(false); } catch (e) {} }
  }
  function mmHosts() {
    const v = S.voice;
    const group = (v.group || '').trim();
    const custom = String(v.host || '').trim().replace(/\/+$/, '');
    const list = MM_HOSTS.filter(function (h) { return !h.legacy || group; });
    if (custom) {
      const i = list.findIndex(function (h) { return h.host === custom; });
      const item = i >= 0 ? list.splice(i, 1)[0] : { host: custom, legacy: /minimax(i)?\.chat/i.test(custom) };
      list.unshift(item);
    }
    if (mmRoute && mmRoute.host) {
      list.sort(function (a, b) { return (b.host === mmRoute.host ? 1 : 0) - (a.host === mmRoute.host ? 1 : 0); });
    }
    return list;
  }
  /* 粘贴时常带上的前缀 / 引号 / 换行 / 零宽字符统一清掉，Key 本身不含空白 */
  function mmCleanKey(raw) {
    return String(raw || '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/^\s*bearer\s+/i, '')
      .replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, '')
      .replace(/\s+/g, '');
  }
  function mmKey() {
    return mmCleanKey(S.voice && S.voice.key);
  }
  function mmAuthErr(e) {
    return !!(e && (e.auth || /auth|token|key|permission|un-author|invalid api/i.test(String(e.message || ''))));
  }
  function mmNetErr(e) {
    return !!(e && (e.timeout || e.net || e instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(String(e.message || ''))));
  }
  function mmHint(msg, hint) {
    return msg.indexOf(hint) >= 0 ? msg : msg + '（' + hint + '）';
  }
  function mmWhy(e) {
    if (e && e.cancelled) return '已停止';
    const msg = String((e && e.message) || e || '');
    if ((e && (e.timeout || e.name === 'AbortError'))) return '等 MiniMax 回话超时了，换个网络或稍后再试';
    if (mmNetErr(e)) return '这台设备连不上 MiniMax（CORS / 网络），检查 Key 与网络';
    const low = msg.toLowerCase();
    if (/token not match group|group\s*id/i.test(low)) return mmHint(msg, 'Key 和 GroupId 不在同一个账户组：老控制台 Key 去 api.minimax.chat 核对 GroupId；新版平台 Key 把 GroupId 留空');
    /* MiniMax 对无效 / 过期 / 平台不匹配的 Key 都回这句 1004，并不是真没带 Authorization */
    if (/carry the api secret key|login fail/i.test(low)) return mmHint(msg, 'Key 没通过校验：确认粘贴的是完整 Key、没有多带 Bearer / 引号 / 空格；旧控制台 Key 要填 GroupId，新版平台 Key 把 GroupId 留空；Key 在控制台被重置过就重新复制一枚');
    if (mmAuthErr(e)) return mmHint(msg, 'Key 失效或填错：旧控制台 Key 与新版平台 Key 不通用');
    if (/insufficient|balance|quota|limit/i.test(low)) return mmHint(msg, '账户额度不够或被限流，去 MiniMax 控制台看余额');
    if (/sensitive|risk/i.test(low)) return mmHint(msg, '这句话被内容风控拦下了，换一句试试');
    return msg || '未知错误';
  }
  async function mmFetchJSON(cand, path, body, ms, track) {
    const v = S.voice;
    const group = (v.group || '').trim();
    const q = cand.legacy && group ? '?GroupId=' + encodeURIComponent(group) : '';
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const ms2 = Math.max(1200, Number(ms) || 20000);
    if (track && ac) mmReqs.add(ac);
    const timeoutErr = function () {
      const e = new Error('等 MiniMax 回话超时了，换个网络或稍后再试');
      e.timeout = true;
      return e;
    };
    let timer = 0;
    /* guard 兜底：有些老内核 AbortController 不生效，fetch 会一直挂着 */
    const guard = new Promise(function (_, reject) {
      timer = setTimeout(function () {
        if (ac) { try { ac.abort(); } catch (e) {} }
        reject(timeoutErr());
      }, ms2);
    });
    try {
      const opt = {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + mmKey() }
      };
      if (body) opt.body = JSON.stringify(body);
      if (ac) opt.signal = ac.signal;
      const req = fetch(cand.host + path + q, opt);
      req.catch(function () {});
      const res = await Promise.race([req, guard]);
      const bodyP = res.json().catch(function () { return null; });
      const j = await Promise.race([bodyP, guard]);
      if (!j) {
        const e = new Error('HTTP ' + res.status + '：没拿到返回内容');
        e.auth = res.status === 401 || res.status === 403;
        throw e;
      }
      const st = j.base_resp;
      if (st && st.status_code !== 0) {
        const m = st.status_msg || ('错误码 ' + st.status_code);
        const e = new Error(m);
        e.auth = /auth|token|key|permission|un-author|invalid api/i.test(m);
        throw e;
      }
      if (!st && (res.status >= 400 || j.type === 'error' || (j.error && typeof j.error === 'object'))) {
        const eo = (j.error && typeof j.error === 'object') ? j.error : j;
        const m = String((eo && (eo.message || eo.code || eo.type)) || ('HTTP ' + res.status));
        const e = new Error(m);
        e.auth = res.status === 401 || res.status === 403 || /author|login fail|api secret|invalid|token/i.test(m);
        throw e;
      }
      return j;
    } catch (e) {
      if (track && ac && ac.__stopped) { const ce = new Error('已停止'); ce.cancelled = true; throw ce; }
      if (e && e.name === 'AbortError') throw timeoutErr();
      throw e;
    } finally {
      clearTimeout(timer);
      if (track && ac) mmReqs.delete(ac);
    }
  }
  /* 送进 MiniMax 前的清洗：去掉表情 / 颜文字 / 链接 / 标记符号，只留能念出来的字；
     emoji、括号颜文字、T_T / QAQ / OwO / orz / :D / =w= / 0_0 / 2333 都不念；
     支持中文 / 英文数字 / 日文假名 / 韩文音节；不再截断，长句交给 mmChunkText 按句分段。 */
  const MM_EMOJI_RE = (function () {
    try {
      return new RegExp('[\\p{Extended_Pictographic}\\u{FE00}-\\u{FE0F}\\u{200D}\\u{20E3}\\u{1F1E6}-\\u{1F1FF}\\u{1F3FB}-\\u{1F3FF}\\u{E0020}-\\u{E007F}]+', 'gu');
    } catch (e) {
      return /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF\uFE0F\u200D\u20E3]/g;
    }
  })();
  const MM_WORD_RANGES = 'A-Za-z0-9\\u4e00-\\u9fff\\u3400-\\u4dbf\\u3040-\\u30ff\\uac00-\\ud7af';
  const MM_HAS_WORD = new RegExp('[A-Za-z0-9\\u4e00-\\u9fff\\u3040-\\u30ff\\uac00-\\ud7af]');
  const MM_KEEP = new RegExp('[^' + MM_WORD_RANGES + ' ，。！？、；：…—·《》「」『』（）()./%℃°,!?\'"\\-]', 'g');
  /* ASCII 颜文字 / 表情符号（T_T、QAQ、OwO、orz、:D、=w= 等）不算可念文字 */
  const MM_ASCII_KAO = /(^|[^A-Za-z0-9])(?:([A-Za-z0-9])[._\-~^=]\2|[QqOoUu][uUwWvVaAoO][QqOoUuVv]|qwq|T[AaTtVv]T|TwT|orz|Orz|ORZ|OTZ|oTZ|[Xx]D|o\.O|O\.o|:D|:P|:p|;P|;p|:3|:O|:o|8\)|8-\)|D:|=\w=|o7|[><^][A-Za-z][><^]|[0-9][vVwWoO][0-9])(?![A-Za-z0-9])/g;
  const MM_KAO_HINT = /[~^_=<>•´`｀▽∀ω・°□ヽノ๑و✧♡♥●ツシД◡ᴥ]/;
  function mmLooksKao(inner) {
    const t = String(inner || '').trim();
    if (!t) return true;
    if (MM_KAO_HINT.test(t)) return true;
    MM_ASCII_KAO.lastIndex = 0;
    if (MM_ASCII_KAO.test(t)) return true;
    const realWord = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(t);
    if (realWord) return false;
    const alnum = t.replace(/[^A-Za-z0-9]/g, '');
    if (!alnum) return true;
    /* (OK) / (hi) / (2026) 这类正常短词保留；只有纯符号 / 单字母 / 符号夹着的怪串才当颜文字 */
    if (alnum.length <= 1) return true;
    if (alnum.length <= 4 && !/[aeiouAEIOU]/.test(alnum) && /[^A-Za-z0-9]/.test(t)) return true;
    return false;
  }
  function mmSpeakable(text) {
    let s = String(text || '').replace(/\s+/g, ' ');
    /* Markdown 图片整段去掉，链接保留可读的文字；裸网址不念 */
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
    s = s.replace(/\[([^\]\n]{1,60})\]\((?:https?:)?\/\/[^)\n]+\)/g, '$1');
    s = s.replace(/(?:https?:\/\/|www\.)[^\s，。！？、；：）)】\]》]+/gi, ' ');
    s = s.replace(/<\/?[A-Za-z][^<>\n]{0,24}>/g, ' ');
    s = s.replace(/[\[【(（](?:图片|语音|表情包?|表情|视频|卡片)[\]】)）]/g, ' ');
    s = s.replace(MM_EMOJI_RE, '');
    s = s.replace(/([#*0-9])\uFE0F?\u20E3/g, '');
    /* 括号里的颜文字整段丢掉；正常括号内容（中英日韩 / (OK)）保留 */
    s = s.replace(/[（(《【\[［][^（）()《》【】\[\]［］\n]{0,28}[）)》】\]］]/g, function (seg) {
      const inner = seg.slice(1, -1);
      if (!inner.trim()) return '';
      return mmLooksKao(inner) ? '' : seg;
    });
    /* 颜文字常见的括号外装饰假名（ヽノヾ / ヾo），普通日文里的ノ不会被单字剥掉 */
    s = s.replace(/[ヾゞヽノ][A-Za-z](?![A-Za-z])|[ヾゞヽ]/g, ' ');
    s = s.replace(/(^|[^\u3040-\u30ff])ノ(?=$|[^\u3040-\u30ff])/g, '$1 ');
    s = s.replace(MM_ASCII_KAO, function (m, lead) { return lead; });
    /* 2333 / 666 这类笑声数字串不念 */
    s = s.replace(/(^|[^0-9])([2-9])(?:\2{2,}|3{2,})(?![0-9])/g, function (m, lead) { return lead; });
    /* Markdown 粗体 / 删除线 / 行内代码标记不念 */
    s = s.replace(/\*\*|__|`|~~/g, ' ');
    s = s.replace(MM_KEEP, '');
    s = s.replace(/\s+/g, ' ').trim();
    if (!MM_HAS_WORD.test(s)) return '';
    return s;
  }
  /* 自定义读法：每行「原文=读法」，只改写送进 TTS 的文字，不改消息本身 */
  function mmReadMapText(text) {
    const raw = String((S.voice && S.voice.readMap) || '').trim();
    let out = String(text || '');
    if (!raw) return out;
    raw.split(/\r?\n/).forEach(function (line) {
      const m = String(line || '').match(/^\s*(.+?)\s*(?:=>|=|→)\s*(.+?)\s*$/);
      if (!m) return;
      const from = m[1], to = m[2];
      if (!from || from.length > 40 || to.length > 40) return;
      out = out.split(from).join(to);
    });
    return out;
  }
  /* 长文本按句切成 ≤500 字的小段：首段先合成先播，后面的边播边合成（低延迟流水线） */
  const MM_CHUNK_MAX = 500;
  function mmChunkText(raw) {
    const s = String(raw || '');
    if (!s.trim()) return [];
    const parts = s.match(/[^。！？!?；;\n]+[。！？!?；;\n]*|[。！？!?；;\n]+/g) || [s];
    const out = [];
    let buf = '';
    const flush = function () {
      if (!buf.trim()) { buf = ''; return; }
      const cleaned = mmSpeakable(buf);
      if (!cleaned) { buf = ''; return; }
      const arr = Array.from(cleaned);
      if (arr.length <= MM_CHUNK_MAX) {
        out.push({ raw: buf, text: cleaned });
      } else {
        for (let i = 0; i < arr.length; i += MM_CHUNK_MAX) {
          const piece = arr.slice(i, i + MM_CHUNK_MAX).join('').trim();
          if (piece) out.push({ raw: piece, text: piece });
        }
      }
      buf = '';
    };
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;
      if (buf && Array.from(mmSpeakable(buf + part)).length > MM_CHUNK_MAX) {
        flush();
        buf = part;
      } else {
        buf += part;
      }
    }
    flush();
    return out;
  }
  function mmHexToBuf(hex) {
    const clean = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
    if (clean.length < 2) return null;
    const n = clean.length - (clean.length % 2);
    const bytes = new Uint8Array(n / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.substr(i * 2, 2), 16);
    return bytes.buffer;
  }
  function mmBufToUrl(buf, mime) {
    const type = mime || 'audio/mpeg';
    try {
      if (window.URL && URL.createObjectURL && window.Blob) return URL.createObjectURL(new Blob([buf], { type: type }));
    } catch (e) {}
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return 'data:' + type + ';base64,' + btoa(bin);
  }
  /* 按文本主体文字判定 language_boost，避免中英日韩混排时 auto 误判 */
  function mmLangBoost(text) {
    const s = String(text || '');
    const cjk = (s.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
    const kana = (s.match(/[\u3040-\u30ff]/g) || []).length;
    const hangul = (s.match(/[\uac00-\ud7af]/g) || []).length;
    const latin = (s.match(/[A-Za-z]/g) || []).length;
    if (kana >= 1 && (kana + cjk) > 0) return 'Japanese';
    if (hangul >= 1) return 'Korean';
    if (cjk > 0) return (latin > cjk * 3 && cjk <= 2) ? 'auto' : 'Chinese';
    if (latin >= 2) return 'English';
    return 'auto';
  }
  const MM_MOOD_WORDS = {
    sad: ['难过', '伤心', '失落', '委屈', '孤单', '寂寞', '哭', '泪', '累', '疲惫', '抱歉', '对不起', '舍不得', '失望', '心酸', '沮丧', '郁闷', '难受', '低落', '遗憾', 'emo', '想你了', '抱抱', '心疼', '失眠', '崩溃'],
    angry: ['生气', '愤怒', '恼火', '烦死', '气死', '讨厌', '可恶', '受不了', '烦人', '滚开', '别烦', '火大', '暴躁', '凶'],
    fearful: ['害怕', '恐惧', '担心', '焦虑', '紧张', '不安', '慌张', '忐忑', '怕', '慌', '不敢', '吓'],
    surprised: ['惊讶', '震惊', '没想到', '居然', '竟然', '天哪', '天啊', '真的假的', '不会吧', '哇塞', '吃惊', '惊了'],
    happy: ['开心', '高兴', '好棒', '喜欢', '爱你', '太好了', '哈哈', '嘻嘻', '嘿嘿', '期待', '惊喜', '快乐', '幸福', '满足', '棒', '可爱', '贴贴', '亲亲', '甜', '好耶', '耶', '笑死', '早安', '晚安'],
    calm: ['平静', '冷静', '淡定', '放松', '安心', '没事', '还好', '慢慢来', '别急', '没关系', '放心', '安静', '稳稳', '顺其自然']
  };
  const MM_MOOD_EMOJI = {
    happy: ['😊', '😄', '😁', '😆', '😂', '🥰', '😍', '😘', '🥳', '😋', '🤗', '❤', '💕', '✨', '🌸'],
    sad: ['😢', '😭', '🥺', '😞', '😔', '💔', '😿', '😥', '😪', '🥲'],
    angry: ['😡', '😠', '💢', '😤', '👿'],
    fearful: ['😨', '😰', '😱', '😖', '😣'],
    surprised: ['😲', '😮', '😯', '😳', '🤯'],
    calm: ['😌', '😴', '🌙', '🍃']
  };
  function mmMoodHas(t, words) {
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      let at = t.indexOf(w);
      while (at >= 0) {
        const pre = t.slice(Math.max(0, at - 3), at);
        if (!/[不没未别无莫甭休]/.test(pre)) return true;
        at = t.indexOf(w, at + w.length);
      }
    }
    return false;
  }
  function mmEmotion(rawText, cfg) {
    const c = cfg || S.voice;
    if (!c.emotion) return '';
    /* 用户指定了就照办；自动档按原句（含 emoji）逐句打分，再取整段主导情绪 */
    const fixed = c.emo;
    if (fixed && fixed !== 'auto') return fixed;
    const raw = String(rawText || '');
    if (!raw.trim()) return '';
    const sentences = raw.match(/[^。！？!?；;\n]+[。！？!?；;\n]*/g) || [raw];
    const total = { sad: 0, angry: 0, fearful: 0, surprised: 0, happy: 0, calm: 0 };
    sentences.forEach(function (sen) {
      Object.keys(MM_MOOD_WORDS).forEach(function (k) {
        if (mmMoodHas(sen, MM_MOOD_WORDS[k])) total[k] += 1;
        const cues = MM_MOOD_EMOJI[k] || [];
        for (let i = 0; i < cues.length; i++) {
          if (sen.indexOf(cues[i]) >= 0) { total[k] += 1; break; }
        }
      });
    });
    let best = '', bestScore = 0;
    ['sad', 'angry', 'fearful', 'surprised', 'happy', 'calm'].forEach(function (k) {
      if (total[k] > bestScore) { best = k; bestScore = total[k]; }
    });
    return bestScore > 0 ? best : '';
  }
  function mmCancelled() { const e = new Error('已停止'); e.cancelled = true; return e; }
  /* ---------------- 持久语音缓存（IndexedDB yanio-voice） ----------------
     同句同音色同参数第二次不再花钱，刷新 / 断网后也能重播；最多 80 条 / 18MB。
     超限时优先丢「预取但没播放」的，再按最久未用丢已播放的；未播放最多 20 条 / 7 天过期，
     避免自动预取悄悄占满整条上限。新记录存二进制 ArrayBuffer（比 base64 dataURL 省 1/3），
     旧 dataURL 记录继续可读；同一句并发请求只发一次。 */
  const MM_CACHE_DB = 'yanio-voice', MM_CACHE_STORE = 'cache';
  const MM_CACHE_LIMIT = 80;
  const MM_CACHE_MAX_BYTES = 18 * 1024 * 1024;
  const MM_UNPLAYED_MAX = 20;
  const MM_UNPLAYED_TTL = 7 * 86400000;
  function mmCacheRevokeKey(key) {
    if (!key) return;
    const oldUrl = mmBlobUrls.get(key);
    mmBlobUrls.delete(key);
    if (oldUrl && oldUrl !== mmPlayingUrl && oldUrl.indexOf('blob:') === 0 && window.URL && URL.revokeObjectURL) {
      try { URL.revokeObjectURL(oldUrl); } catch (e) {}
    }
  }
  let mmCacheDbP = null;
  function mmCacheId(key) {
    const s = String(key || '');
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return 'v' + (h >>> 0).toString(36) + '-' + s.length.toString(36);
  }
  function mmCacheDb() {
    if (!window.indexedDB) return Promise.resolve(null);
    if (!mmCacheDbP) {
      mmCacheDbP = new Promise(function (resolve) {
        let req;
        try { req = indexedDB.open(MM_CACHE_DB, 1); } catch (e) { resolve(null); return; }
        let done = false;
        const fin = function (v) { if (!done) { done = true; resolve(v); } };
        req.onupgradeneeded = function () {
          try {
            const d = req.result;
            if (!d.objectStoreNames.contains(MM_CACHE_STORE)) d.createObjectStore(MM_CACHE_STORE);
          } catch (e) {}
        };
        req.onsuccess = function () { fin(req.result); };
        req.onerror = function () { fin(null); };
        req.onblocked = function () { fin(null); };
      });
    }
    return mmCacheDbP;
  }
  function mmCacheTextOfKey(key) {
    const s = String(key || '');
    const i = s.indexOf('|');
    return i >= 0 ? s.slice(0, i) : s;
  }
  function mmDataUrlToBuf(url) {
    const s = String(url || '');
    const i = s.indexOf(',');
    if (i < 0) return null;
    try {
      const bin = atob(s.slice(i + 1));
      const bytes = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      return bytes.buffer;
    } catch (e) { return null; }
  }
  function mmCacheMemSet(key, url, model, played) {
    if (mmCache.has(key)) mmCache.delete(key);
    mmCache.set(key, { url: url, model: model || '', played: played !== false });
    while (mmCache.size > 16) mmCache.delete(mmCache.keys().next().value);
  }
  function mmCacheMemTouch(key) {
    if (!mmCache.has(key)) return;
    const v = mmCache.get(key);
    mmCache.delete(key);
    mmCache.set(key, v);
  }
  function mmCacheGet(key) {
    return mmCacheDb().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(MM_CACHE_STORE, 'readonly');
          const rq = tx.objectStore(MM_CACHE_STORE).get(mmCacheId(key));
          rq.onsuccess = function () {
            const v = rq.result;
            if (!v || v.k !== key) { resolve(null); return; }
            const played = v.played !== false;
            const text = v.text || mmCacheTextOfKey(key);
            if (typeof v.data === 'string' && v.data) {
              resolve({ url: v.data, model: v.model || '', legacy: true, played: played, text: text });
              return;
            }
            if (v.buf) {
              let url = mmBlobUrls.get(key);
              if (!url) {
                url = mmBufToUrl(v.buf, v.mime || 'audio/mpeg');
                if (url.indexOf('blob:') === 0) mmBlobUrls.set(key, url);
              }
              resolve({ url: url, model: v.model || '', legacy: false, played: played, text: text });
              return;
            }
            resolve(null);
          };
          rq.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    });
  }
  function mmCacheTouch(key) {
    mmCacheDb().then(function (db) {
      if (!db) return;
      try {
        const tx = db.transaction(MM_CACHE_STORE, 'readwrite');
        const st = tx.objectStore(MM_CACHE_STORE);
        const id = mmCacheId(key);
        const rq = st.get('__index');
        rq.onsuccess = function () {
          const idx = Array.isArray(rq.result) ? rq.result : [];
          let hit = false;
          idx.forEach(function (x) { if (x && x.k === id) { x.t = Date.now(); hit = true; } });
          if (hit) st.put(idx, '__index');
        };
      } catch (e) {}
    }).catch(function () {});
  }
  function mmCachePut(key, buf, mime, model, text) {
    const epoch = mmCacheEpoch;
    return mmCacheDb().then(function (db) {
      if (!db || !buf || epoch !== mmCacheEpoch) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(MM_CACHE_STORE, 'readwrite');
          const st = tx.objectStore(MM_CACHE_STORE);
          const id = mmCacheId(key);
          const bytes = buf.byteLength || 0;
          const now = Date.now();
          const txText = text || mmCacheTextOfKey(key);
          st.put({
            k: key, buf: buf, mime: mime || 'audio/mpeg', model: model || '',
            text: txText, played: false, playedAt: 0, at: now
          }, id);
          const rq = st.get('__index');
          rq.onsuccess = function () {
            let idx = Array.isArray(rq.result) ? rq.result.filter(function (x) { return x && x.k; }) : [];
            idx = idx.filter(function (x) { return x.k !== id; });
            idx.push({ k: id, n: bytes, t: now, key: key, text: txText, played: false, at: now, model: model || '' });
            let total = idx.reduce(function (a, x) { return a + (Number(x.n) || 0); }, 0);
            const dropAt = function (pos) {
              const old = idx[pos];
              idx.splice(pos, 1);
              total -= Number(old.n) || 0;
              try { st.delete(old.k); } catch (e) {}
              mmCacheRevokeKey(old.key);
            };
            const dropUnplayed = function (fn) {
              for (let i = idx.length - 1; i >= 0; i--) {
                const x = idx[i];
                if (x && x.k !== id && x.played === false && fn(x)) dropAt(i);
              }
            };
            /* 预取但从未播放的：7 天后过期，且最多保留 20 条 */
            dropUnplayed(function (x) {
              return (now - (Number(x.at) || Number(x.t) || 0)) > MM_UNPLAYED_TTL;
            });
            const unplayed = [];
            idx.forEach(function (x, i) { if (x && x.k !== id && x.played === false) unplayed.push(i); });
            if (unplayed.length > MM_UNPLAYED_MAX) {
              unplayed.sort(function (a, b) {
                return (Number(idx[a].t) || Number(idx[a].at) || 0) - (Number(idx[b].t) || Number(idx[b].at) || 0);
              });
              unplayed.slice(0, unplayed.length - MM_UNPLAYED_MAX).sort(function (a, b) { return b - a; })
                .forEach(function (i) { dropAt(i); });
            }
            /* 总条数 / 总字节超限：优先丢未播放的，再丢最久未用的已播放项；保留刚写入的一条 */
            while (idx.length > MM_CACHE_LIMIT || total > MM_CACHE_MAX_BYTES) {
              if (idx.length <= 1) break;
              let victim = -1, victimUnplayed = false, victimT = Infinity;
              idx.forEach(function (x, i) {
                if (!x || x.k === id) return;
                const un = x.played === false;
                const t = Number(x.t) || Number(x.at) || 0;
                if (un && !victimUnplayed) { victim = i; victimUnplayed = true; victimT = t; return; }
                if (un === victimUnplayed && t < victimT) { victim = i; victimT = t; }
              });
              if (victim < 0) break;
              dropAt(victim);
            }
            st.put(idx, '__index');
          };
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    });
  }
  /* 播放真正开始时才把这条缓存标成「已播放」；预取但没点播的不算 */
  function mmCacheMarkPlayed(key) {
    if (!key) return Promise.resolve(false);
    const mem = mmCache.get(key);
    if (mem) mem.played = true;
    const doIt = function () {
      return mmCacheDb().then(function (db) {
        if (!db) return false;
        return new Promise(function (resolve) {
          try {
            const tx = db.transaction(MM_CACHE_STORE, 'readwrite');
            const st = tx.objectStore(MM_CACHE_STORE);
            const id = mmCacheId(key);
            const rq = st.get(id);
            rq.onsuccess = function () {
              const v = rq.result;
              const stamp = Date.now();
              if (v && v.k === key && v.played !== true) {
                v.played = true;
                v.playedAt = stamp;
                if (!v.text) v.text = mmCacheTextOfKey(key);
                st.put(v, id);
              }
              const iq = st.get('__index');
              iq.onsuccess = function () {
                const idx = Array.isArray(iq.result) ? iq.result : [];
                let hit = false;
                idx.forEach(function (x) {
                  if (x && x.k === id) { x.played = true; x.playedAt = stamp; hit = true; }
                });
                if (hit) st.put(idx, '__index');
              };
            };
            tx.oncomplete = function () { resolve(true); };
            tx.onerror = function () { resolve(false); };
            tx.onabort = function () { resolve(false); };
          } catch (e) { resolve(false); }
        });
      });
    };
    const w = mmCacheWrites.get(key);
    return w ? w.then(doIt, doIt) : doIt();
  }
  function mmCacheClearPersist() {
    mmCacheEpoch++;
    mmCache.clear();
    mmCacheWrites.clear();
    mmBlobUrls.forEach(function (url) {
      if (url && url !== mmPlayingUrl && url.indexOf('blob:') === 0 && window.URL && URL.revokeObjectURL) {
        try { URL.revokeObjectURL(url); } catch (e) {}
      }
    });
    mmBlobUrls.clear();
    return mmCacheDb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(MM_CACHE_STORE, 'readwrite');
          tx.objectStore(MM_CACHE_STORE).clear();
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    });
  }
  function mmCacheInfo() {
    return mmCacheDb().then(function (db) {
      if (!db) return { n: 0, bytes: 0, played: 0 };
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(MM_CACHE_STORE, 'readonly');
          const rq = tx.objectStore(MM_CACHE_STORE).get('__index');
          rq.onsuccess = function () {
            const idx = Array.isArray(rq.result) ? rq.result : [];
            const bytes = idx.reduce(function (a, x) { return a + (Number(x && x.n) || 0); }, 0);
            const played = idx.filter(function (x) { return x && x.played !== false; }).length;
            resolve({ n: idx.length, bytes: bytes, played: played });
          };
          rq.onerror = function () { resolve({ n: 0, bytes: 0, played: 0 }); };
        } catch (e) { resolve({ n: 0, bytes: 0, played: 0 }); }
      });
    });
  }
  /* 只清「预取但没播放」的语音缓存；已播放的保留 */
  function mmCacheClearUnplayed() {
    return mmCacheDb().then(function (db) {
      if (!db) return { ok: false, removed: 0, bytes: 0 };
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(MM_CACHE_STORE, 'readwrite');
          const st = tx.objectStore(MM_CACHE_STORE);
          const rq = st.get('__index');
          rq.onsuccess = function () {
            const idx = Array.isArray(rq.result) ? rq.result : [];
            const keep = [];
            let removed = 0, bytes = 0;
            idx.forEach(function (x) {
              if (!x || !x.k) return;
              if (x.played === false) {
                removed++;
                bytes += Number(x.n) || 0;
                try { st.delete(x.k); } catch (e) {}
                const ck = x.key || '';
                if (ck) { mmCache.delete(ck); mmCacheWrites.delete(ck); }
                mmCacheRevokeKey(ck);
              } else keep.push(x);
            });
            if (removed) st.put(keep, '__index');
            tx.oncomplete = function () { resolve({ ok: true, removed: removed, bytes: bytes }); };
            tx.onerror = function () { resolve({ ok: false, removed: removed, bytes: bytes }); };
            tx.onabort = function () { resolve({ ok: false, removed: removed, bytes: bytes }); };
          };
          rq.onerror = function () { resolve({ ok: false, removed: 0, bytes: 0 }); };
        } catch (e) { resolve({ ok: false, removed: 0, bytes: 0 }); }
      });
    });
  }
  /* 读取缓存里的全部语音记录（旧 dataURL 记录也转成 ArrayBuffer） */
  function mmCacheList(onlyPlayed) {
    return mmCacheDb().then(function (db) {
      if (!db) return [];
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(MM_CACHE_STORE, 'readonly');
          const rq = tx.objectStore(MM_CACHE_STORE).openCursor();
          const out = [];
          rq.onsuccess = function () {
            const cur = rq.result;
            if (!cur) { resolve(out); return; }
            const v = cur.value;
            if (cur.key !== '__index' && v && v.k) {
              const played = v.played !== false;
              if (!onlyPlayed || played) {
                let buf = null;
                if (v.buf) buf = v.buf;
                else if (typeof v.data === 'string' && v.data) buf = mmDataUrlToBuf(v.data);
                if (buf) {
                  out.push({
                    key: v.k,
                    text: v.text || mmCacheTextOfKey(v.k),
                    mime: v.mime || 'audio/mpeg',
                    model: v.model || '',
                    played: played,
                    at: Number(v.at) || 0,
                    playedAt: Number(v.playedAt) || 0,
                    buf: buf
                  });
                }
              }
            }
            cur.continue();
          };
          rq.onerror = function () { resolve(out); };
        } catch (e) { resolve([]); }
      });
    });
  }
  /* ---------- 语音批量下载：文件名就是朗读内容，多条打成一个 ZIP ---------- */
  function mmExtOfMime(mime) {
    const m = String(mime || '').toLowerCase();
    if (m.indexOf('wav') >= 0) return '.wav';
    if (m.indexOf('ogg') >= 0) return '.ogg';
    if (m.indexOf('m4a') >= 0 || m.indexOf('mp4') >= 0) return '.m4a';
    if (m.indexOf('aac') >= 0) return '.aac';
    return '.mp3';
  }
  function mmSafeStem(text) {
    let s = String(text || '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[. ]+|[. ]+$/g, '');
    const arr = Array.from(s);
    if (arr.length > 72) s = arr.slice(0, 72).join('').trim().replace(/^[. ]+|[. ]+$/g, '');
    if (!s) s = '语音';
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(s)) s += '_';
    return s;
  }
  function mmAssignFilenames(list) {
    const used = Object.create(null);
    list.forEach(function (it) {
      const ext = mmExtOfMime(it.mime);
      const stem = mmSafeStem(it.text);
      let name = stem + ext;
      let n = 1;
      while (used[name]) { n++; name = stem + ' (' + n + ')' + ext; }
      used[name] = true;
      it.filename = name;
    });
  }
  const MM_CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function mmCrc32(u8) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = MM_CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function mmZipBlob(files) {
    const enc = new TextEncoder();
    const now = new Date();
    const time = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((Math.floor(now.getSeconds() / 2)) & 31);
    const date = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
    const parts = [], central = [];
    let offset = 0;
    files.forEach(function (f) {
      const nameBytes = enc.encode(f.name);
      const data = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data);
      const crc = mmCrc32(data);
      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, time, true);
      lv.setUint16(12, date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);
      parts.push(lh, data);
      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, time, true);
      cv.setUint16(14, date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      central.push(ch);
      offset += lh.length + data.length;
    });
    let csize = 0;
    central.forEach(function (c) { csize += c.length; });
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, csize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    return new Blob(parts.concat(central, [eocd]), { type: 'application/zip' });
  }
  function mmSaveBlob(name, blob) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    try { a.click(); } catch (e) {}
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} a.remove(); }, 1600);
  }
  async function mmCacheDownload(onlyPlayed) {
    const list = await mmCacheList(onlyPlayed);
    if (!list.length) return { ok: false, n: 0, msg: onlyPlayed ? '还没有已播放的语音' : '还没有缓存的语音' };
    list.sort(function (a, b) { return ((b.playedAt || b.at || 0) - (a.playedAt || a.at || 0)); });
    mmAssignFilenames(list);
    if (list.length === 1) {
      const it = list[0];
      mmSaveBlob(it.filename, new Blob([it.buf], { type: it.mime || 'audio/mpeg' }));
      return { ok: true, n: 1, zip: false, name: it.filename };
    }
    const d = new Date();
    const stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const zipName = 'yanio-语音-' + (onlyPlayed ? '已播放' : '全部') + '-' + stamp + '.zip';
    mmSaveBlob(zipName, mmZipBlob(list.map(function (it) { return { name: it.filename, data: it.buf }; })));
    return { ok: true, n: list.length, zip: true, name: zipName };
  }
  /* 当前朗读联系人的音色配置：默认联系人 ta 用全局字段，其他联系人走自己的 byContact（缺省官方默认） */
  function mmCidOf(cid) {
    const raw = String(cid || '').trim();
    if (raw) return raw;
    try {
      const C = contactsLink();
      if (C && typeof C.activeId === 'function') return String(C.activeId() || '') || 'ta';
    } catch (e) {}
    return 'ta';
  }
  function mmVoiceCfg(cid) {
    const v = S.voice;
    const base = {
      voice: String(v.voice || ''),
      speed: Number(v.speed) || 1,
      pitch: Number(v.pitch) || 0,
      q: v.q === 'lite' ? 'lite' : 'hd',
      emotion: !!v.emotion,
      emo: MM_EMOS.some(function (x) { return x[0] === v.emo; }) ? v.emo : 'auto'
    };
    const id = String(cid || '');
    if (!id || id === 'ta') return base;
    /* 其他联系人各自独立：没设过的项走官方默认，不再继承默认联系人的音色 */
    const map = v.byContact && typeof v.byContact === 'object' ? v.byContact : null;
    const ov = map && map[id] && typeof map[id] === 'object' ? map[id] : null;
    if (!ov) return { voice: '', speed: 1, pitch: 0, q: 'hd', emotion: false, emo: 'auto' };
    return {
      voice: ov.voice !== undefined ? String(ov.voice || '') : '',
      speed: ov.speed !== undefined ? Math.max(0.5, Math.min(2, Number(ov.speed) || 1)) : 1,
      pitch: ov.pitch !== undefined ? Math.max(-12, Math.min(12, Math.round(Number(ov.pitch) || 0))) : 0,
      q: ov.q === 'lite' || ov.q === 'hd' ? ov.q : 'hd',
      emotion: ov.emotion !== undefined ? !!ov.emotion : false,
      emo: MM_EMOS.some(function (x) { return x[0] === ov.emo; }) ? ov.emo : 'auto'
    };
  }
  /* 合成一小段（≤500 字）：缓存 / 并发去重 / 语言检测 / 情绪 / 模型回退都在这里 */
  async function mmSynthChunk(chunk, gen, opts) {
    const text = chunk.text;
    const raw = chunk.raw || text;
    const v = S.voice;
    if (!v.on) throw new Error('MiniMax 语音还没启用');
    if (!mmKey()) throw new Error('先填 MiniMax API Key');
    const cfg = mmVoiceCfg(mmCidOf(opts && (opts.contactId || opts.cid)));
    const voiceId = (cfg.voice || '').trim() || MM_DEF_VOICE;
    const lite = cfg.q === 'lite';
    const emo = mmEmotion(raw, cfg);
    const lang = mmLangBoost(raw);
    const modelPref = String(v.model || '').trim();
    const cacheKey = [text, voiceId, lite ? 'lite' : 'hd', cfg.speed,
      cfg.pitch || 0, emo || '0', lang, modelPref].join('|');
    const mem = mmCache.get(cacheKey);
    if (mem && (!modelPref || !mem.model || mem.model === modelPref)) {
      mmCacheMemTouch(cacheKey);
      return { url: mem.url, model: mem.model || '', cached: true, played: !!mem.played, cacheKey: cacheKey };
    }
    let p = mmInflight.get(cacheKey);
    if (!p) {
      const track = !(opts && opts.prefetch);
      p = (async function () {
        try {
          const saved = await mmCacheGet(cacheKey);
          if (saved && saved.url && (!modelPref || !saved.model || saved.model === modelPref)) {
            mmCacheMemSet(cacheKey, saved.url, saved.model || '', saved.played);
            mmCacheTouch(cacheKey);
            return { url: saved.url, model: saved.model || '', cached: true, played: !!saved.played, cacheKey: cacheKey };
          }
        } catch (e) {}
        const hosts = mmHosts();
        const base = lite ? MM_LITE : MM_TRY;
        const models = [];
        const pushModel = function (m) {
          const x = String(m || '').trim();
          if (x && models.indexOf(x) < 0) models.push(x);
        };
        /* 填了模型就先试填的那枚；上次成功的模型 / 地址排在最前，失败再按官方清单回退 */
        if (modelPref) pushModel(modelPref);
        if (mmRoute && mmRoute.q === (lite ? 'lite' : 'hd')) pushModel(mmRoute.model);
        base.forEach(pushModel);
        let lastErr = null;
        const badModels = Object.create(null);
        const deadline = Date.now() + 25000;
        outer: for (let i = 0; i < hosts.length; i++) {
          const host = hosts[i];
          for (let j = 0; j < models.length; j++) {
            if (badModels[models[j]]) continue;
            const left = deadline - Date.now();
            if (left < 1200) {
              lastErr = lastErr || Object.assign(new Error('等 MiniMax 回话超时了，换个网络或稍后再试'), { timeout: true });
              break outer;
            }
            try {
              const body = {
                model: models[j],
                text: text,
                stream: false,
                voice_setting: { voice_id: voiceId, speed: cfg.speed, vol: 1, pitch: cfg.pitch || 0 },
                /* 高清 44.1kHz/256k 保细节；省流 32kHz/128k 换速度与额度 */
                audio_setting: lite
                  ? { sample_rate: 32000, bitrate: 128000, format: 'mp3', channel: 1 }
                  : { sample_rate: 44100, bitrate: 256000, format: 'mp3', channel: 1 },
                language_boost: lang
              };
              if (emo && /speech-2\.8/.test(models[j])) body.voice_setting.emotion = emo;
              const jr = await mmFetchJSON(host, '/v1/t2a_v2', body, Math.min(8000, left), track);
              const buf = mmHexToBuf(jr && jr.data && jr.data.audio);
              if (!buf) throw Object.assign(new Error('MiniMax 连上了，但这次没传回来声音'), { noAudio: true });
              const mime = 'audio/mpeg';
              const url = mmBufToUrl(buf, mime);
              if (url.indexOf('blob:') === 0) mmBlobUrls.set(cacheKey, url);
              mmRoute = { host: host.host, model: models[j], q: lite ? 'lite' : 'hd' };
              mmRouteSave();
              mmCacheMemSet(cacheKey, url, models[j], false);
              let putP;
              try { putP = mmCachePut(cacheKey, buf, mime, models[j], text); } catch (e) { putP = Promise.resolve(false); }
              if (putP && typeof putP.then === 'function') {
                mmCacheWrites.set(cacheKey, putP);
                putP.then(function () {
                  if (mmCacheWrites.get(cacheKey) === putP) mmCacheWrites.delete(cacheKey);
                }, function () {
                  if (mmCacheWrites.get(cacheKey) === putP) mmCacheWrites.delete(cacheKey);
                });
              }
              return { url: url, model: models[j], cached: false, played: false, cacheKey: cacheKey };
            } catch (e) {
              if (e && e.cancelled) throw e;
              lastErr = e;
              const msg = String((e && e.message) || '');
              if (e && e.noAudio) break outer;
              /* 地址不通 / 超时：换下一个地址，别在同一地址上把每个模型都撞一遍 */
              if (mmNetErr(e)) break;
              /* 鉴权失败：换地址试（同组 / 区域问题），同一地址上不再轮模型 */
              if (mmAuthErr(e)) break;
              /* 音色 / 参数错：换模型也没用，直接停 */
              if (/voice|音色/i.test(msg) && !/model|模型/i.test(msg)) break outer;
              if (/model|模型|not\s*found|unsupported|不存在|invalid/i.test(msg)) badModels[models[j]] = 1;
            }
          }
        }
        throw new Error(mmWhy(lastErr));
      })();
      mmInflight.set(cacheKey, p);
      p.then(function () {
        if (mmInflight.get(cacheKey) === p) mmInflight.delete(cacheKey);
      }, function () {
        if (mmInflight.get(cacheKey) === p) mmInflight.delete(cacheKey);
      });
    }
    const res = await p;
    if (gen !== undefined && gen !== mmGen) throw mmCancelled();
    return res;
  }
  /* 预取：只合成最前面 1~2 段写进缓存，用户点播放时直接命中 */
  async function mmPrefetch(rawText, opts) {
    try {
      if (!S.voice.on || !mmKey()) return false;
      const chunks = mmChunkText(mmReadMapText(rawText));
      if (!chunks.length) return false;
      const cid = mmCidOf(opts && (opts.contactId || opts.cid));
      const n = Math.min(chunks.length, 2);
      for (let i = 0; i < n; i++) await mmSynthChunk(chunks[i], undefined, { prefetch: true, contactId: cid });
      return true;
    } catch (e) { return false; }
  }
  function mmPlayURL(url, gen, onEnd, onProgress, onStart) {
    return new Promise(function (resolve, reject) {
      if (gen !== undefined && gen !== mmGen) { reject(mmCancelled()); return; }
      const el = mmAudioEl();
      if (!el) { reject(new Error('这个浏览器不支持音频播放')); return; }
      let settled = false, ended = false;
      const cleanup = function () {
        try { el.onended = null; el.onerror = null; el.ontimeupdate = null; el.onloadedmetadata = null; } catch (e) {}
      };
      const setVol = function () {
        try {
          const pct = S.voice.vol == null ? 100 : Number(S.voice.vol);
          el.volume = Math.max(0, Math.min(1, (isFinite(pct) ? pct : 100) / 100));
        } catch (e) {}
      };
      const fireEnd = function (natural) {
        if (ended) return; ended = true;
        cleanup();
        if (gen === mmGen) mmAudioBusy = false;
        if (mmPlayingUrl === url) mmPlayingUrl = '';
        if (mmEndCb === fireEnd) mmEndCb = null;
        if (onProgress) { try { onProgress(1); } catch (e) {} }
        if (onEnd) { try { onEnd({ natural: !!natural }); } catch (e) {} }
        resolve({ natural: !!natural });
      };
      const failStart = function (e) {
        if (settled) return; settled = true;
        cleanup();
        mmAudioBusy = false;
        if (mmPlayingUrl === url) mmPlayingUrl = '';
        if (gen !== undefined && gen !== mmGen) { reject(mmCancelled()); return; }
        const blocked = !!(e && e.name === 'NotAllowedError');
        const err = new Error(blocked
          ? '这一声被系统拦住了（切出去 / 锁屏之后常见）：点一下屏幕就接着放'
          : '这段语音播放不了（音频数据或格式不支持）');
        err.blocked = blocked; err.cause = e;
        reject(err);
      };
      el.onended = function () { fireEnd(true); };
      el.onerror = function () {
        if (!settled) { failStart(new Error('decode')); return; }
        fireEnd(false);
      };
      el.ontimeupdate = function () {
        if (!onProgress) return;
        const d = el.duration;
        if (d && isFinite(d) && d > 0) {
          try { onProgress(Math.max(0, Math.min(1, el.currentTime / d))); } catch (e) {}
        }
      };
      el.onloadedmetadata = setVol;
      setVol();
      try { el.pause(); el.src = url; } catch (e) { failStart(e); return; }
      mmPlayingUrl = url;
      let p = null;
      try { p = el.play(); } catch (e) { failStart(e); return; }
      const started = function () {
        if (settled) return;
        if (gen !== undefined && gen !== mmGen) {
          settled = true; cleanup();
          try { el.pause(); } catch (e) {}
          if (mmPlayingUrl === url) mmPlayingUrl = '';
          reject(mmCancelled());
          return;
        }
        settled = true;
        mmAudioBusy = true;
        mmEndCb = fireEnd;
        if (onProgress) { try { onProgress(0); } catch (e) {} }
        if (onStart) { try { onStart(); } catch (e) {} }
      };
      if (p && p.then) p.then(started, failStart);
      else started();
    });
  }
  async function mmPlay(text, opts) {
    mmStop();
    const gen = mmGen;
    const onEnd = opts && typeof opts.onEnd === 'function' ? opts.onEnd : null;
    const onProgress = opts && typeof opts.onProgress === 'function' ? opts.onProgress : null;
    const cid = mmCidOf(opts && (opts.contactId || opts.cid));
    /* 仍在用户手势里：先预热一次隐藏 audio，随后网络回来才更容易被放行 */
    mmWarm();
    const mapped = mmReadMapText(text);
    const chunks = mmChunkText(mapped);
    if (!chunks.length) throw new Error('这条消息里只有表情，没有可念的文字');
    const totalChars = chunks.reduce(function (a, c) { return a + Array.from(c.text).length; }, 0) || 1;
    let started = false, resolveStart, rejectStart;
    const startedP = new Promise(function (res, rej) { resolveStart = res; rejectStart = rej; });
    const fail = function (e) {
      if (!started) { started = true; rejectStart(e); return; }
      if (e && e.cancelled) return;
      try { toast((e && e.message) || '朗读失败'); } catch (err) {}
      if (onEnd) { try { onEnd({ natural: false, error: true }); } catch (err) {} }
    };
    (async function () {
      let doneChars = 0, nextP = null;
      for (let i = 0; i < chunks.length; i++) {
        if (gen !== mmGen) throw mmCancelled();
        let cur;
        if (i === 0) cur = await mmSynthChunk(chunks[i], gen, { prefetch: false, contactId: cid });
        else {
          cur = await nextP;
          if (cur && cur.error) throw cur.error;
        }
        if (gen !== mmGen) throw mmCancelled();
        /* 下一段边播边合成，长消息首段先出声、后段不干等 */
        if (i + 1 < chunks.length) {
          nextP = mmSynthChunk(chunks[i + 1], gen, { prefetch: false, contactId: cid }).catch(function (err) { return { error: err }; });
        }
        const chunkLen = Array.from(chunks[i].text).length;
        const base = doneChars;
        const isLast = i === chunks.length - 1;
        const prog = onProgress ? function (frac) {
          try { onProgress(Math.max(0, Math.min(1, (base + frac * chunkLen) / totalChars))); } catch (e) {}
        } : null;
        try {
          const endInfo = await mmPlayURL(cur.url, gen, isLast ? onEnd : null, prog, function () {
            if (cur.cacheKey) { try { mmCacheMarkPlayed(cur.cacheKey); } catch (e) {} }
            if (!started) { started = true; resolveStart(true); }
          });
          if (!endInfo || !endInfo.natural) {
            if (gen !== mmGen) throw mmCancelled();
            throw new Error('这段语音播放中断了');
          }
        } catch (e) {
          if (e && e.blocked && gen === mmGen) {
            const restRaw = chunks.slice(i).map(function (c) { return c.raw || c.text; }).join('');
            mmPending = { text: restRaw, gen: gen, onEnd: onEnd, onProgress: onProgress, contactId: cid };
            mmEndCb = null;
            mmHoldArm();
            mmHint();
          }
          throw e;
        }
        doneChars += chunkLen;
      }
    })().catch(fail);
    return startedP;
  }
  async function mmSpeak(text, opts) {
    try {
      await mmPlay(text, opts);
      return { ok: true };
    } catch (e) {
      if (e && e.cancelled) return { ok: false, cancelled: true };
      const msg = e && e.message ? e.message : '朗读失败';
      toast(msg);
      return { ok: false, msg: msg };
    }
  }
  function mmEntryList(j) {
    const out = [], seen = Object.create(null);
    (function walk(o) {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) { o.forEach(walk); return; }
      const id = o.voice_id || o.voiceId || o.voiceID;
      if (typeof id === 'string' && id.trim() && !seen[id]) {
        seen[id] = 1;
        out.push({ id: id.trim(), name: String(o.voice_name || o.voiceName || o.name || id).trim() });
      }
      Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') walk(o[k]); });
    })(j);
    return out;
  }
  async function mmPullModels() {
    if (!mmKey()) throw new Error('先填 MiniMax API Key');
    const hosts = mmHosts();
    const pulled = [];
    let lastErr = null, answered = false;
    const deadline = Date.now() + 20000;
    const pushId = function (x) {
      const id = String(x || '').trim();
      if (!id || pulled.indexOf(id) >= 0) return;
      if (!/^(minimax[-/\s]?)?(speech|t2a|audio|voice)/i.test(id)) return;
      pulled.push(id);
    };
    for (let i = 0; i < hosts.length && !pulled.length; i++) {
      const paths = ['/v1/models', '/v1/model/list'];
      for (let p = 0; p < paths.length && !pulled.length; p++) {
        const left = deadline - Date.now();
        if (left < 1200) break;
        try {
          const j = await mmFetchJSON(hosts[i], paths[p], null, Math.min(8000, left), false);
          answered = true;
          const arr = (j && (j.data || j.models || j.model_list || j.modelList)) || [];
          if (Array.isArray(arr)) {
            arr.forEach(function (x) {
              pushId(typeof x === 'string' ? x : (x && (x.id || x.model || x.model_id || x.name)));
            });
          }
        } catch (e) {
          lastErr = e;
          if (mmNetErr(e) || mmAuthErr(e)) break;
        }
      }
      if (lastErr && (mmNetErr(lastErr) || mmAuthErr(lastErr))) break;
      if (answered && !pulled.length) break;
    }
    const out = [];
    const add = function (m) { const x = String(m || '').trim(); if (x && out.indexOf(x) < 0) out.push(x); };
    pulled.forEach(add);
    MM_TRY.forEach(add);
    (S.voice.models || []).forEach(add);
    if (S.voice.model && String(S.voice.model).trim()) add(S.voice.model);
    return { models: out, pulled: pulled.length, answered: answered, why: lastErr ? mmWhy(lastErr) : '' };
  }
  async function mmVoices() {
    if (!mmKey()) throw new Error('先填 MiniMax API Key');
    const hosts = mmHosts();
    let lastErr = null;
    const deadline = Date.now() + 20000;
    for (let i = 0; i < hosts.length; i++) {
      const got = [];
      const types = ['voice_cloning', 'system'];
      for (let t = 0; t < types.length; t++) {
        const left = deadline - Date.now();
        if (left < 1200) break;
        try {
          const j = await mmFetchJSON(hosts[i], '/v1/get_voice', { voice_type: types[t] }, Math.min(8000, left), false);
          mmEntryList(j).forEach(function (x) {
            if (!got.some(function (y) { return y.id === x.id; })) got.push(x);
          });
        } catch (e) { lastErr = e; if (mmNetErr(e)) break; }
      }
      if (got.length) return got;
    }
    throw new Error(mmWhy(lastErr));
  }

  /* ================= 控制中心（首屏快捷控制 + 格子） ================= */
  const TILES = [
    { id: 'sound', name: '音效', icon: '<path d="M4.5 9.5h3l4-3.2v11.4l-4-3.2h-3z"/><path d="M15 9.2a4 4 0 0 1 0 5.6"/><path d="M17.7 6.7a7.6 7.6 0 0 1 0 10.6"/>' },
    { id: 'ring', name: '来电铃声', icon: '<path d="M6.2 16.5h11.6c-1.1-1.3-1.6-3-1.6-5.2a4.2 4.2 0 0 0-8.4 0c0 2.2-.5 3.9-1.6 5.2z"/><path d="M10.4 19a1.8 1.8 0 0 0 3.2 0"/>' },
    { id: 'keep', name: '后台保活', icon: '<path d="M3.8 12h4l1.8-4.6 3.6 9.4 1.8-4.8h5.2"/>' },
    { id: 'notify', name: '通知弹窗', icon: '<path d="M5 5.2h14v10.4H9.2L5 18.8z"/><circle cx="12" cy="10.4" r="1"/>' },
    { id: 'voice', name: 'MiniMax 语音', icon: '<rect x="9" y="3.4" width="6" height="10.2" rx="3"/><path d="M6.2 11.4a5.8 5.8 0 0 0 11.6 0M12 17.2v3.2M9.6 20.4h4.8"/>' },
    { id: 'decor', name: '桌面美化', icon: '<path d="M10 2.8c.7 4.2 2.9 6.4 7.2 7.2-4.3.8-6.5 3-7.2 7.2-.7-4.2-2.9-6.4-7.2-7.2 4.3-.8 6.5-3 7.2-7.2z"/><path d="M18.4 3.4v3.6M16.6 5.2h3.6"/><path d="M17.6 14.4v2.8M16.2 15.8h2.8"/>' },
    { id: 'lock', name: '手机锁屏', icon: '<rect x="7" y="2.6" width="10" height="18.8" rx="2.6"/><path d="M10.4 5.4h3.2M10.6 18.6h2.8"/>' },
    { id: 'diag', name: '信息诊断', icon: '<path d="M4 13h3l1.6-3.4 2.6 7 1.8-4.6 1.4 2h5.6"/><circle cx="12" cy="12" r="8.2"/>' },
    { id: 'night', name: '夜间模式', icon: '<path d="M19.2 14.2A7.4 7.4 0 0 1 9.8 4.8a7.6 7.6 0 1 0 9.4 9.4z"/>' },
    { id: 'full', name: '全屏模式', icon: '<path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/>' },
    { id: 'dnd', name: '免打扰', icon: '<path d="M6.2 16.5h11.6c-1.1-1.3-1.6-3-1.6-5.2a4.2 4.2 0 0 0-8.4 0c0 2.2-.5 3.9-1.6 5.2z"/><path d="M10.4 19a1.8 1.8 0 0 0 3.2 0"/><path d="M4 4l16 16"/>' },
    { id: 'data', name: '数据', icon: '<ellipse cx="12" cy="6.2" rx="6.6" ry="2.8"/><path d="M5.4 6.2v11.6c0 1.6 3 2.8 6.6 2.8s6.6-1.2 6.6-2.8V6.2"/><path d="M5.4 12c0 1.6 3 2.8 6.6 2.8s6.6-1.2 6.6-2.8"/>' }
  ];
  const TILE_BY_ID = {};
  TILES.forEach(function (t) { TILE_BY_ID[t.id] = t; });
  const TOGGLE_TILES = { sound: true, night: true, dnd: true };
  const LONG_DETAIL = { sound: 'sound', night: 'night', dnd: 'dnd', lock: 'lockscreen' };
  const MUSIC_KEY = 'yanio.music.v1';
  const BACKUP_KEY = 'yanio.backup.v1';

  let openOn = false;
  let openedAt = 0;
  let fullTileShown = false;
  let swipeCloseAt = 0;
  let editOn = false;
  let lpSuppressUntil = 0;
  let playerTimer = 0;
  const layer = document.createElement('div');
  layer.className = 'ctrl-layer';
  layer.hidden = true;
  layer.innerHTML =
    '<div class="ctrl-scrim" data-ctrl-close></div>' +
    '<section class="ctrl" role="dialog" aria-modal="true" aria-label="控制中心">' +
      '<div class="ctrl-grip" aria-hidden="true"></div>' +
      '<header class="ctrl-head">' +
        '<div class="ctrl-head-tx"><b>控制中心</b><span id="ctrl-sub"></span></div>' +
        '<div class="ctrl-head-acts">' +
          '<button class="ctrl-edit" type="button" id="ctrl-edit" data-ctrl-edit aria-pressed="false">编辑</button>' +
          '<button class="ctrl-done" type="button" data-ctrl-close>完成</button>' +
        '</div>' +
      '</header>' +
      '<button class="ctrl-update" type="button" id="ctrl-update" data-ctrl-update hidden>' +
        '<span class="cu-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 4.2v10.4"/><path d="M8.2 8 12 4.2 15.8 8"/><path d="M5 14.2v3.6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3.6"/></svg></span>' +
        '<span class="cu-tx"><b data-ctrl-up-ver>发现新版本</b><em>点按下载并刷新到新版</em></span>' +
        '<span class="cu-go">刷新</span>' +
      '</button>' +
      '<div class="ctrl-tools">' +
        '<div class="ctrl-player" id="ctrl-player" hidden>' +
          '<button class="cp-open" type="button" data-ctrl-music="open" aria-label="打开音乐">' +
            '<span class="cp-cover">' +
              '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6.5l10-2v11.2"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15.7" r="2.5"/></svg>' +
              '<img id="ctrl-player-img" alt="" hidden>' +
            '</span>' +
            '<span class="cp-tx"><b id="ctrl-player-title"></b><em id="ctrl-player-artist"></em></span>' +
          '</button>' +
          '<span class="cp-ctls">' +
            '<button class="cp-btn" type="button" data-ctrl-music="prev" aria-label="上一首"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6h2v12H7zM18.5 6v12l-8.2-6z"/></svg></button>' +
            '<button class="cp-btn cp-play" type="button" data-ctrl-music="toggle" aria-label="播放">' +
              '<svg class="cp-ic-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.6v12.8l9.4-6.4z"/></svg>' +
              '<svg class="cp-ic-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="5.5" width="3.2" height="13" rx="1"/><rect x="13.8" y="5.5" width="3.2" height="13" rx="1"/></svg>' +
            '</button>' +
            '<button class="cp-btn" type="button" data-ctrl-music="next" aria-label="下一首"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6h2v12h-2zM5.5 6v12l8.2-6z"/></svg></button>' +
          '</span>' +
        '</div>' +
        '<div class="ctrl-vol" id="ctrl-vol-row">' +
          '<span class="cv-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4.5 9.5h3l4-3.2v11.4l-4-3.2h-3z"/><path d="M15 9.2a4 4 0 0 1 0 5.6"/><path d="M17.7 6.7a7.6 7.6 0 0 1 0 10.6"/></svg></span>' +
          '<input class="cv-range" id="ctrl-vol" type="range" min="0" max="100" step="1" aria-label="音量">' +
          '<span class="cv-val" id="ctrl-vol-val">55%</span>' +
        '</div>' +
      '</div>' +
      '<div class="ctrl-quick">' +
        '<button class="ctrl-quick-btn ctrl-quick-perf" type="button" id="ctrl-perf" data-ctrl-perf role="switch" aria-checked="true">' +
          '<span class="cq-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M13 3.5 6.5 13h4.6L10 20.5 17.5 11h-4.7z"/></svg></span>' +
          '<span class="cq-tx"><b>流畅模式</b><em data-ctrl-perf-text>已开启</em></span>' +
          '<span class="cq-sw" aria-hidden="true"><i></i></span>' +
        '</button>' +
        '<button class="ctrl-quick-btn ctrl-quick-fix" type="button" id="ctrl-fix" data-ctrl-fix>' +
          '<span class="cq-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M14.8 6.2a4 4 0 0 0-5.3 5.3L4.8 16.2a1.6 1.6 0 0 0 0 2.3l.7.7a1.6 1.6 0 0 0 2.3 0l4.7-4.7a4 4 0 0 0 5.3-5.3l-2.6 2.6-1.9-1.9z"/></svg></span>' +
          '<span class="cq-tx"><b>一键修复</b><em data-ctrl-fix-text>清理缓存 · 解开卡顿</em></span>' +
        '</button>' +
      '</div>' +
      '<div class="ctrl-grid" id="ctrl-grid"></div>' +
      '<div class="ctrl-edit-list" id="ctrl-edit-list" hidden></div>' +
      '<div class="ctrl-foot"><span class="ctrl-dot"></span><span>点按切换 / 打开 · 长按进设置 · 上滑收起</span></div>' +
    '</section>';
  HOME.appendChild(layer);

  const grid = layer.querySelector('#ctrl-grid');
  const editList = layer.querySelector('#ctrl-edit-list');
  const editBtn = layer.querySelector('#ctrl-edit');
  const sub = layer.querySelector('#ctrl-sub');
  const perfBtn = layer.querySelector('#ctrl-perf');
  const perfText = layer.querySelector('[data-ctrl-perf-text]');
  const fixBtn = layer.querySelector('#ctrl-fix');
  const fixText = layer.querySelector('[data-ctrl-fix-text]');
  const volRow = layer.querySelector('#ctrl-vol-row');
  const volRange = layer.querySelector('#ctrl-vol');
  const volVal = layer.querySelector('#ctrl-vol-val');
  const playerEl = layer.querySelector('#ctrl-player');
  const playerTitle = layer.querySelector('#ctrl-player-title');
  const playerArtist = layer.querySelector('#ctrl-player-artist');
  const playerImg = layer.querySelector('#ctrl-player-img');
  const playerPlay = layer.querySelector('[data-ctrl-music="toggle"]');
  const updateBtn = layer.querySelector('#ctrl-update');
  const updateVer = layer.querySelector('[data-ctrl-up-ver]');
  function perfQuickText() {
    const on = perfOn(), tier = perfDeviceTier();
    if (on) return tier === 'low' ? '已开启 · 旧设备建议保持' : (tier === 'mid' ? '已开启 · 中档精简' : '已开启 · 可关闭');
    return tier === 'low' ? '已关闭 · 旧设备可能更卡' : (tier === 'mid' ? '已关闭 · 中配可能更卡' : '已关闭');
  }
  function fixQuickText() {
    let hs = null;
    try {
      hs = window.YanioStorage && typeof window.YanioStorage.health === 'function' ? window.YanioStorage.health() : null;
    } catch (e) {}
    if (hs && hs.mode === 'native') return '大容量存储不可用 · 点按修复';
    if (hs && (!hs.ok || hs.retryCount > 0)) return '有保存待重试 · 点按修复';
    return '清理缓存 · 解开卡顿';
  }
  function paintQuick() {
    if (perfBtn) {
      const on = perfOn();
      perfBtn.classList.toggle('on', on);
      perfBtn.setAttribute('aria-checked', on ? 'true' : 'false');
      const txt = perfQuickText();
      perfBtn.setAttribute('aria-label', '流畅模式，' + txt + '，点按切换');
      if (perfText && perfText.textContent !== txt) perfText.textContent = txt;
    }
    if (fixText) {
      const ftxt = fixQuickText();
      if (fixText.textContent !== ftxt) fixText.textContent = ftxt;
    }
    if (fixBtn) fixBtn.setAttribute('aria-label', '一键修复，' + fixQuickText());
  }
  try {
    window.addEventListener('yanio-storage-state', function () {
      try { paintQuick(); } catch (e) {}
    });
  } catch (e) {}

  function tileStatus(id) {
    switch (id) {
      case 'sound': return S.sound.on ? ('音量 ' + S.sound.vol + '%') : '已关闭';
      case 'ring': {
        const a = evCfg('call'), b = evCfg('callVideo');
        return (a.custom === b.custom && a.preset === b.preset) ? ringShort() : '语音·视频分开';
      }
      case 'keep': {
        if (!S.keep.on) return '未开启';
        return '今日 ' + keepTodayShort();
      }
      case 'notify': {
        if (!S.notify.on && !S.notify.banner) return '未开启';
        if (!S.notify.on) return '仅前台';
        const s = notifyBgShort();
        if (!S.notify.banner) return s;
        return s === '后台已就绪' ? '前台 + 后台' : ('前台 + ' + s.replace(/^后台/, ''));
      }
      case 'voice': return (S.voice.on && S.voice.key) ? ('音色 ' + voiceShort(mmVoiceCfg(mmCidOf()).voice)) : '未配置';
      case 'decor': return '长按桌面继续';
      case 'lock': return '点按锁屏';
      case 'diag': return S.diag.errors.length ? (S.diag.errors.length + ' 条记录') : '全部正常';
      case 'night': return nightLabel();
      case 'full': return isFull() ? '已全屏' : '窗口';
      case 'dnd': return dndLabel();
      case 'data': return backupInfo().text;
    }
    return '';
  }

  /* ---------------- 格子顺序 / 隐藏 ---------------- */
  function tileIds() { return TILES.map(function (t) { return t.id; }); }
  function tileOrder() {
    const ids = tileIds(), seen = [], out = [];
    (Array.isArray(S.ctrl.order) ? S.ctrl.order : []).forEach(function (id) {
      if (ids.indexOf(id) >= 0 && seen.indexOf(id) < 0) { seen.push(id); out.push(id); }
    });
    ids.forEach(function (id) { if (seen.indexOf(id) < 0) { seen.push(id); out.push(id); } });
    return out;
  }
  function tileIsHidden(id) {
    return (Array.isArray(S.ctrl.hidden) ? S.ctrl.hidden : []).indexOf(id) >= 0;
  }
  function visibleTiles() {
    return tileOrder().map(function (id) { return TILE_BY_ID[id]; }).filter(function (t) {
      return t && !tileIsHidden(t.id);
    });
  }
  function ensureTileOrder() {
    const ids = tileIds(), seen = [], out = [];
    (Array.isArray(S.ctrl.order) ? S.ctrl.order : []).forEach(function (id) {
      if (ids.indexOf(id) >= 0 && seen.indexOf(id) < 0) { seen.push(id); out.push(id); }
    });
    ids.forEach(function (id) { if (seen.indexOf(id) < 0) { seen.push(id); out.push(id); } });
    S.ctrl.order = out;
    S.ctrl.hidden = (Array.isArray(S.ctrl.hidden) ? S.ctrl.hidden : []).filter(function (id, i, arr) {
      return ids.indexOf(id) >= 0 && arr.indexOf(id) === i;
    });
  }
  function tileOn(id) {
    if (id === 'sound') return !!S.sound.on;
    if (id === 'night') return !!S.night.on;
    if (id === 'dnd') return !!(S.dnd.on || S.dnd.nightOn);
    if (id === 'full') return isFull();
    return false;
  }

  /* ---------------- 上次备份时间（数据格状态） ---------------- */
  function backupInfo() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null'); } catch (e) {}
    const at = o && Number(o.at) > 0 ? Number(o.at) : 0;
    if (!at) return { text: '还没备份过', warn: false };
    const age = Date.now() - at;
    const days = Math.floor(age / 86400000);
    const warn = age > 7 * 86400000;
    if (age < 3600000) return { text: '刚备份', warn: false };
    if (days === 0) return { text: '今天已备份', warn: warn };
    if (warn) return { text: days + ' 天未备份', warn: true };
    return { text: days + ' 天前备份', warn: false };
  }

  /* ---------------- 音量滑条 ---------------- */
  function paintVol() {
    if (!volRange) return;
    const v = Math.max(0, Math.min(100, Math.round(Number(S.sound.vol) || 0)));
    if (document.activeElement !== volRange) volRange.value = String(v);
    volRange.style.setProperty('--fill', v + '%');
    if (volVal) volVal.textContent = v + '%';
    if (volRow) volRow.classList.toggle('muted', !S.sound.on);
    volRange.setAttribute('aria-valuetext', (S.sound.on ? '' : '静音，') + v + '%');
  }
  if (volRange) {
    volRange.addEventListener('input', function () {
      const v = Math.max(0, Math.min(100, Math.round(Number(volRange.value) || 0)));
      S.sound.vol = v;
      if (v > 0 && !S.sound.on) S.sound.on = true;
      paintVol();
      setTileStatus('sound', tileStatus('sound'));
      save();
    });
    volRange.addEventListener('change', function () {
      S.sound.vol = Math.max(0, Math.min(100, Math.round(Number(volRange.value) || 0)));
      if (S.sound.vol > 0 && !S.sound.on) S.sound.on = true;
      saveNow();
      paintGrid();
    });
  }

  /* ---------------- 正在播放（复用音乐后台模块） ---------------- */
  const playerCoverCache = Object.create(null);
  const playerCoverPending = Object.create(null);
  const playerCoverErr = Object.create(null);
  let playerCoverKey = '';
  let musicBusy = false;

  function readMusicDoc() {
    try {
      const o = JSON.parse(localStorage.getItem(MUSIC_KEY) || 'null');
      return o && typeof o === 'object' ? o : {};
    } catch (e) { return {}; }
  }
  function loadPlayerCover(key) {
    if (playerCoverPending[key]) return playerCoverPending[key];
    const p = new Promise(function (resolve) {
      if (!window.indexedDB) return resolve('');
      let rq;
      try { rq = indexedDB.open('yanio-music', 1); } catch (e) { return resolve(''); }
      rq.onupgradeneeded = function () {
        try {
          if (!rq.result.objectStoreNames.contains('audio')) rq.result.createObjectStore('audio');
          if (!rq.result.objectStoreNames.contains('covers')) rq.result.createObjectStore('covers');
        } catch (e) {}
      };
      rq.onerror = function () { resolve(''); };
      rq.onblocked = function () { resolve(''); };
      rq.onsuccess = function () {
        const db = rq.result;
        try {
          const tx = db.transaction('covers', 'readonly');
          const g = tx.objectStore('covers').get(key);
          g.onsuccess = function () { resolve(typeof g.result === 'string' ? g.result : ''); };
          g.onerror = function () { resolve(''); };
        } catch (e) { resolve(''); }
      };
    }).then(function (src) {
      playerCoverCache[key] = src || '';
      delete playerCoverPending[key];
      return playerCoverCache[key];
    });
    playerCoverPending[key] = p;
    return p;
  }
  function paintPlayerCover(raw) {
    if (!playerImg) return;
    const ref = String(raw || '');
    if (ref === playerCoverKey) return;
    playerCoverKey = ref;
    const setSrc = function (src) {
      if (!src || playerCoverErr[src]) {
        playerImg.hidden = true;
        playerImg.removeAttribute('src');
        return;
      }
      if (playerImg.getAttribute('src') !== src) playerImg.src = src;
      playerImg.hidden = false;
    };
    if (!ref) { setSrc(''); return; }
    if (ref.indexOf('idb:') === 0) {
      const key = ref.slice(4);
      if (playerCoverCache[key]) setSrc(playerCoverCache[key]);
      else {
        playerImg.hidden = true;
        if (!playerCoverPending[key]) {
          loadPlayerCover(key).then(function (src) {
            if (playerCoverKey !== ref) return;
            setSrc(src);
          });
        }
      }
    } else setSrc(ref);
  }
  if (playerImg) {
    playerImg.addEventListener('error', function () {
      const s = playerImg.getAttribute('src') || '';
      if (s) playerCoverErr[s] = 1;
      playerImg.hidden = true;
    });
  }
  function readPlayerInfo() {
    const doc = readMusicDoc();
    const tracks = Array.isArray(doc.tracks) ? doc.tracks : [];
    let track = null, hasCurrent = false;
    const curId = String(doc.currentId || '');
    if (curId) {
      for (let i = 0; i < tracks.length; i++) {
        if (tracks[i] && String(tracks[i].id) === curId) { track = tracks[i]; hasCurrent = true; break; }
      }
    }
    if (!track && tracks.length) track = tracks[0];
    let playing = false, loading = false;
    const api = window.YanioMusic;
    if (api && typeof api.state === 'function') {
      let st = null;
      try { st = api.state(); } catch (e) {}
      if (st && st.ready) {
        playing = !!st.playing;
        loading = !!st.loading;
        if (st.hasTrack) {
          hasCurrent = true;
          let same = null;
          for (let j = 0; j < tracks.length; j++) {
            if (tracks[j] && String(tracks[j].id) === String(st.id)) { same = tracks[j]; break; }
          }
          track = same || { id: st.id, title: st.title, artist: st.artist, cover: st.cover, source: st.source };
        }
      }
    }
    if (!track) return null;
    const SRC = { ncm: '网易云', local: '本机文件', url: '直链' };
    return {
      track: track,
      title: String(track.title || '未命名'),
      artist: String(track.artist || SRC[track.source] || '未知歌手'),
      cover: track.cover || track.origCover || '',
      playing: playing,
      loading: loading,
      hasCurrent: hasCurrent
    };
  }
  function paintPlayer() {
    if (!playerEl) return;
    const blocked = !!(H.appInstalled && !H.appInstalled('music'));
    const info = blocked ? null : readPlayerInfo();
    if (!info) {
      playerEl.hidden = true;
      playerEl.classList.remove('is-playing', 'is-loading');
      return;
    }
    playerEl.hidden = false;
    if (playerTitle) playerTitle.textContent = info.title;
    if (playerArtist) playerArtist.textContent = info.artist + (info.loading ? ' · 加载中' : '');
    playerEl.classList.toggle('is-playing', info.playing);
    playerEl.classList.toggle('is-loading', info.loading);
    if (playerPlay) playerPlay.setAttribute('aria-label', info.playing ? '暂停' : '播放');
    paintPlayerCover(info.cover);
  }
  function schedulePlayerPaint(ms) {
    setTimeout(function () { if (openOn) paintPlayer(); }, ms || 80);
  }
  function callMusicApi(kind) {
    const api = window.YanioMusic;
    if (!api || typeof api.toggle !== 'function') return false;
    try {
      if (kind === 'next' && typeof api.next === 'function') api.next();
      else if (kind === 'prev' && typeof api.prev === 'function') api.prev();
      else api.toggle();
      return true;
    } catch (e) { return false; }
  }
  function musicControl(kind) {
    const doc = readMusicDoc();
    const tracks = Array.isArray(doc.tracks) ? doc.tracks : [];
    let liveTrack = false;
    try {
      if (window.YanioMusic && typeof window.YanioMusic.state === 'function') {
        const st = window.YanioMusic.state();
        liveTrack = !!(st && st.ready && st.hasTrack);
      }
    } catch (e) {}
    if (!tracks.length && !liveTrack) {
      close();
      setTimeout(function () { H.openApp('music'); }, 170);
      return;
    }
    if (window.YanioMusic && typeof window.YanioMusic.toggle === 'function') {
      if (!callMusicApi(kind)) return;
      schedulePlayerPaint(40);
      return;
    }
    if (musicBusy) return;
    const L = window.YanioLazy;
    if (!L || typeof L.load !== 'function' || typeof L.has !== 'function' || !L.has('music')) {
      close();
      setTimeout(function () { H.openApp('music'); }, 170);
      return;
    }
    musicBusy = true;
    L.load('music').then(function () {
      musicBusy = false;
      if (!window.YanioMusic || typeof window.YanioMusic.toggle !== 'function') {
        toast('音乐没加载成功，稍后再试');
        return;
      }
      callMusicApi(kind);
      schedulePlayerPaint(40);
      schedulePlayerPaint(400);
    }, function () {
      musicBusy = false;
      toast('音乐没加载成功，稍后再试');
    });
  }
  function startPlayerTick() {
    if (playerTimer) clearInterval(playerTimer);
    playerTimer = setInterval(function () {
      if (!openOn) return;
      paintPlayer();
    }, 1000);
  }
  function stopPlayerTick() {
    if (playerTimer) { clearInterval(playerTimer); playerTimer = 0; }
  }
  window.addEventListener('yanio:music', function () {
    if (openOn) paintPlayer();
  });

  /* ---------------- 新版提示条 ---------------- */
  function updateInfo() {
    try {
      const b = window.YanioBeta;
      if (!b || !b.hasUpdate || !b.latest) return null;
      return { version: String(b.latest.version || ''), build: String(b.latest.build || '') };
    } catch (e) { return null; }
  }
  function paintUpdateBanner() {
    if (!updateBtn) return;
    const info = updateInfo();
    if (!info) { updateBtn.hidden = true; return; }
    updateBtn.hidden = false;
    if (updateVer) updateVer.textContent = '发现新版本 v' + (info.version || info.build || '');
    updateBtn.setAttribute('aria-label', '发现新版本 v' + (info.version || '') + '，点按刷新到新版');
  }
  window.addEventListener('yanio:version', function () {
    if (openOn) paintUpdateBanner();
  });
  function doUpdateNow() {
    const b = window.YanioBeta;
    close();
    setTimeout(function () {
      try {
        if (b && b.hasUpdate && typeof b.applyUpdate === 'function') b.applyUpdate();
        else if (b && typeof b.open === 'function') b.open();
        else location.reload();
      } catch (e) {}
    }, 200);
  }

  /* ---------------- 点按切换 / 立刻锁屏 / 编辑布局 ---------------- */
  function toggleSound() {
    S.sound.on = !S.sound.on;
    saveNow();
    paintGrid();
    toast(S.sound.on ? '音效已开启' : '音效已关闭');
  }
  function toggleNight() {
    S.night.on = !S.night.on;
    applyNight();
    saveNow();
    paintGrid();
    toast(S.night.on ? '夜间模式已开启' : '夜间模式已关闭');
  }
  function toggleDnd() {
    if (S.dnd.on || S.dnd.nightOn) {
      S.dnd.on = false;
      S.dnd.nightOn = false;
      S.dnd.by = '';
      S.dnd.askedDay = nightKey();
      toast('免打扰已关闭');
    } else {
      S.dnd.on = true;
      toast('免打扰已开启');
    }
    saveNow();
    paintGrid();
  }
  function openDetail(app) {
    close();
    setTimeout(function () { H.openApp(app); }, 170);
  }
  function lockNow() {
    close();
    setTimeout(function () {
      try {
        if (window.YanioLock && typeof window.YanioLock.lock === 'function') window.YanioLock.lock();
        else H.openApp('lockscreen');
      } catch (e) { H.openApp('lockscreen'); }
    }, 170);
  }
  function paintEditHead() {
    if (editBtn) {
      editBtn.textContent = editOn ? '完成编辑' : '编辑';
      editBtn.setAttribute('aria-pressed', editOn ? 'true' : 'false');
      editBtn.classList.toggle('on', editOn);
    }
    layer.classList.toggle('ctrl-editing', editOn);
  }
  function subText() {
    if (editOn) return '编辑控制中心 · 上下调整顺序 · 点按钮隐藏 / 显示';
    return dateLine() + ' · 点按切换 · 长按进设置';
  }
  function paintSub() {
    if (!sub) return;
    const t = subText();
    if (sub.textContent !== t) sub.textContent = t;
  }
  function editRowHtml(t, idx, all) {
    const hid = tileIsHidden(t.id);
    return '<div class="ce-row' + (hid ? ' off' : '') + '" data-edit-row="' + t.id + '">' +
      '<span class="ce-ic" aria-hidden="true"><svg viewBox="0 0 24 24">' + t.icon + '</svg></span>' +
      '<span class="ce-tx"><b>' + esc(t.name) + '</b><em>' + (hid ? '已隐藏 · 不在主面板出现' : tileStatus(t.id)) + '</em></span>' +
      '<span class="ce-acts">' +
        '<button class="ce-btn" type="button" data-edit-act="up" data-edit-id="' + t.id + '" aria-label="上移 ' + esc(t.name) + '"' + (idx === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button class="ce-btn" type="button" data-edit-act="down" data-edit-id="' + t.id + '" aria-label="下移 ' + esc(t.name) + '"' + (idx === all.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button class="ce-btn eye' + (hid ? ' off' : '') + '" type="button" data-edit-act="hide" data-edit-id="' + t.id + '" aria-pressed="' + (hid ? 'false' : 'true') + '">' + (hid ? '显示' : '隐藏') + '</button>' +
      '</span></div>';
  }
  function renderEditList() {
    if (!editList) return;
    const order = tileOrder();
    editList.innerHTML = '<p class="ce-hint">点 ↑ ↓ 调整顺序，点「隐藏」收起不常用的格子；改动立刻保存，主面板只显示未隐藏的格子。</p>' +
      order.map(function (id, i) { return editRowHtml(TILE_BY_ID[id], i, order); }).join('') +
      '<button class="ce-reset" type="button" data-edit-act="reset">恢复默认布局</button>';
  }
  function handleEditAction(act, id) {
    if (!act) return;
    ensureTileOrder();
    if (act === 'reset') {
      S.ctrl.order = [];
      S.ctrl.hidden = [];
      saveNow();
      paintGrid();
      paintSub();
      toast('已恢复默认布局');
      return;
    }
    if (!id || tileIds().indexOf(id) < 0) return;
    if (act === 'hide') {
      const hid = tileIsHidden(id);
      if (hid) S.ctrl.hidden = S.ctrl.hidden.filter(function (x) { return x !== id; });
      else S.ctrl.hidden = S.ctrl.hidden.concat(id);
      saveNow();
      paintGrid();
      toast(hid ? ('已显示「' + TILE_BY_ID[id].name + '」') : ('已隐藏「' + TILE_BY_ID[id].name + '」'));
      return;
    }
    const order = S.ctrl.order.slice();
    const idx = order.indexOf(id);
    if (act === 'up' && idx > 0) {
      order[idx] = order[idx - 1];
      order[idx - 1] = id;
    } else if (act === 'down' && idx >= 0 && idx < order.length - 1) {
      order[idx] = order[idx + 1];
      order[idx + 1] = id;
    } else return;
    S.ctrl.order = order;
    saveNow();
    paintGrid();
    paintSub();
  }

  function paintGrid() {
    paintQuick();
    paintVol();
    paintEditHead();
    if (editOn) {
      grid.hidden = true;
      if (editList) { editList.hidden = false; renderEditList(); }
      return;
    }
    if (editList) editList.hidden = true;
    grid.hidden = false;
    grid.innerHTML = visibleTiles().map(function (t) {
      const st = tileStatus(t.id);
      const isTog = !!TOGGLE_TILES[t.id];
      const on = tileOn(t.id);
      const warn = t.id === 'data' && backupInfo().warn;
      const cls = 'ctrl-tile' + (isTog ? ' is-toggle' : '') + (on ? ' on' : '') + (warn ? ' warn' : '');
      const title = isTog ? (t.name + '：点按切换，长按进设置')
        : (t.id === 'lock' ? '点按立刻锁屏，长按进设置'
          : (LONG_DETAIL[t.id] ? (t.name + '：长按进设置') : t.name));
      return '<button class="' + cls + '" type="button" data-ctrl="' + t.id + '"' +
        (isTog ? ' role="switch" aria-checked="' + (on ? 'true' : 'false') + '"' : '') +
        ' aria-label="' + esc(t.name + '，' + st) + '" title="' + esc(title) + '">' +
        '<span class="ct-ic"><svg viewBox="0 0 24 24">' + t.icon + '</svg></span>' +
        '<span class="ct-tx"><b>' + esc(t.name) + '</b><em>' + esc(st) + '</em></span>' +
      '</button>';
    }).join('');
  }
  function tileVisual(id) {
    const tile = grid.querySelector('[data-ctrl="' + id + '"]');
    if (!tile) return;
    const on = tileOn(id);
    tile.classList.toggle('on', on);
    if (TOGGLE_TILES[id]) tile.setAttribute('aria-checked', on ? 'true' : 'false');
    if (id === 'data') tile.classList.toggle('warn', backupInfo().warn);
  }
  function setTileStatus(id, text) {
    const em = grid.querySelector('[data-ctrl="' + id + '"] em');
    if (em && em.textContent !== text) em.textContent = text;
    const tile = grid.querySelector('[data-ctrl="' + id + '"]');
    if (tile) {
      const def = TILE_BY_ID[id];
      const name = def ? def.name : '';
      const label = name + '，' + text;
      if (name && tile.getAttribute('aria-label') !== label) tile.setAttribute('aria-label', label);
    }
    tileVisual(id);
  }
  function refreshKeepTile() {
    if (S.keep.on) setTileStatus('keep', tileStatus('keep'));
  }
  function refreshOpenTiles() {
    if (editOn) return;
    TILES.forEach(function (t) {
      const id = t.id;
      if (id === 'keep') { if (S.keep.on) setTileStatus('keep', tileStatus('keep')); return; }
      if (id === 'dnd') { if (S.dnd.on || S.dnd.nightOn || S.dnd.mode === 'auto') setTileStatus('dnd', tileStatus('dnd')); return; }
      if (id === 'full') { if (isFull() !== fullTileShown) { fullTileShown = isFull(); setTileStatus('full', tileStatus('full')); } return; }
      setTileStatus(id, tileStatus(id));
    });
  }

  function dateLine() {
    const d = new Date();
    const wd = '日一二三四五六'[d.getDay()];
    return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · 周' + wd;
  }

  let lastFocusEl = null, openDateText = '', ctrlPushed = false, ctrlPopIgnoreUntil = 0;
  function setBgInert(on) {
    const ui = HOME.querySelector('.home-ui');
    if (!ui) return;
    try { ui.inert = !!on; } catch (e) {}
    if (on) ui.setAttribute('aria-hidden', 'true');
    else ui.removeAttribute('aria-hidden');
  }
  function open() {
    if (openOn) return;
    openOn = true;
    openedAt = Date.now();
    editOn = false;
    lastFocusEl = document.activeElement && document.activeElement !== document.body ? document.activeElement : brandBtn;
    fullTileShown = isFull();
    paintGrid();
    paintPlayer();
    paintUpdateBanner();
    openDateText = dateLine();
    paintSub();
    layer.hidden = false;
    setBgInert(true);
    void layer.offsetWidth;
    layer.classList.add('on');
    startPlayerTick();
    maybePerfTip();
    /* 顺手查一次版号：有新构建时顶部出现「发现新版本」提示条 */
    try { if (window.YanioBeta && typeof window.YanioBeta.check === 'function') window.YanioBeta.check(false); } catch (e) {}
    /* 安卓返回键：推一条历史，按返回时收起控制中心而不是离开站点（通话中不抢历史） */
    const callEl = document.getElementById('call');
    if (!callEl || callEl.hidden) {
      try { history.pushState({ yanioCtrl: 1 }, '', location.href); ctrlPushed = true; } catch (e) { ctrlPushed = false; }
    }
    const done = layer.querySelector('.ctrl-done');
    if (done) setTimeout(function () { try { done.focus({ preventScroll: true }); } catch (e) {} }, 30);
  }
  /* 首次打开控制中心：旧 iOS / 低配 + 开着后台保活时轻提示一次（按用户存档记 tipShown） */
  function maybePerfTip() {
    try {
      if (!perfDeviceLow() || !S.keep.on || S.perf.tipShown) return;
      S.perf.tipShown = true;
      if (Y.util && Y.util.quiet) Y.util.quiet(saveNow); else saveNow();
      setTimeout(function () {
        if (openOn) toast('旧设备建议保持流畅模式；不需要锁屏保活可关掉保活', 4800);
      }, 260);
    } catch (e) {}
  }
  function close(fromPop) {
    if (!openOn) return;
    openOn = false;
    editOn = false;
    stopPlayerTick();
    cancelLp();
    layer.classList.remove('on');
    layer.classList.remove('ctrl-editing');
    setBgInert(false);
    const ae = document.activeElement;
    if (ae && layer.contains(ae)) {
      const backTo = (lastFocusEl && document.contains(lastFocusEl)) ? lastFocusEl : brandBtn;
      try { if (backTo && backTo.focus) backTo.focus({ preventScroll: true }); } catch (e) {}
    }
    lastFocusEl = null;
    if (ctrlPushed && !fromPop) {
      ctrlPushed = false;
      ctrlPopIgnoreUntil = Date.now() + 600;
      try { history.back(); } catch (e) { ctrlPopIgnoreUntil = 0; }
    } else if (fromPop) {
      ctrlPushed = false;
    }
    setTimeout(function () { if (!openOn) layer.hidden = true; }, 360);
  }
  function toggle() { openOn ? close() : open(); }
  window.addEventListener('popstate', function () {
    if (!openOn || !ctrlPushed) return;
    if (Date.now() < ctrlPopIgnoreUntil) return;
    ctrlPushed = false;
    close(true);
  });

  /* 兜底入口：点左上角「yanio」字标直接拉控制中心。
     顶部下滑在某些手机浏览器上会被页面滚动 / 手势冲突吃掉，点字标一定能开。 */
  const brandBtn = document.getElementById('home-brand');
  if (brandBtn) {
    let lastBrand = 0;
    let brandTimer = 0;
    let brandTouchAt = 0;
    let swallowTimer = 0;
    let swallowBound = false;
    const cancelBrandTimer = function () {
      if (brandTimer) { clearTimeout(brandTimer); brandTimer = 0; }
    };
    /* 触屏按下就开面板时，浏览器仍会在松手后补发一次 click；此时面板还在下滑，
       同一个坐标可能正好落在格子/遮罩上，触发选中或收起。把这次合成 click 吃掉。 */
    const disarmSwallow = function () {
      if (swallowTimer) { clearTimeout(swallowTimer); swallowTimer = 0; }
      if (swallowBound) { swallowBound = false; window.removeEventListener('click', stopOneClick, true); }
    };
    const stopOneClick = function (e) {
      disarmSwallow();
      if (e && e.cancelable) { try { e.preventDefault(); } catch (err) {} }
      try { e.stopPropagation(); } catch (err) {}
      try { e.stopImmediatePropagation(); } catch (err) {}
    };
    const armSwallow = function (ms) {
      swallowBound = true;
      window.addEventListener('click', stopOneClick, true);
      if (swallowTimer) clearTimeout(swallowTimer);
      swallowTimer = setTimeout(disarmSwallow, ms);
    };
    const openByBrand = function (e) {
      cancelBrandTimer();
      if (e && e.cancelable) {
        /* 触屏上点按也可能被浏览器当成页面手势，拦住默认行为免得只闪一下 */
        try { e.preventDefault(); } catch (err) {}
      }
      const now = Date.now();
      if (!openOn && now - lastBrand < 450) return;
      lastBrand = now;
      open();
    };
    /* 触屏直接用 touchstart 开：部分安卓 Chrome 上点按的合成 click 会延迟到
       320ms 兜底之后才补发，正好落在刚弹出的面板上把控制中心又关掉。
       touchstart 里拦掉默认行为（不滚动、不补 click），面板按下去就开。
       鼠标 / 键盘仍走 click。 */
    brandBtn.addEventListener('touchstart', function (e) {
      if (e.cancelable) { try { e.preventDefault(); } catch (err) {} }
      brandTouchAt = Date.now();
      armSwallow(900);
      openByBrand(e);
    }, { passive: false });
    brandBtn.addEventListener('touchend', function () { armSwallow(500); }, { passive: true });
    brandBtn.addEventListener('click', function (e) {
      if (Date.now() - brandTouchAt < 700) {
        if (e.cancelable) { try { e.preventDefault(); } catch (err) {} }
        return;
      }
      openByBrand(e);
    });
    /* 别让桌面「长按进入装修」接住按住 yanio 的手势 */
    brandBtn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    brandBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); });
    /* 兜底：不补 touchstart 的旧 WebView 在 pointerup / touchend 后延迟开 */
    const fallbackByBrand = function () {
      cancelBrandTimer();
      brandTimer = setTimeout(function () {
        brandTimer = 0;
        openByBrand();
      }, 140);
    };
    brandBtn.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') fallbackByBrand(); });
    brandBtn.addEventListener('touchend', fallbackByBrand, { passive: true });
    brandBtn.addEventListener('pointercancel', cancelBrandTimer);
    brandBtn.addEventListener('touchcancel', cancelBrandTimer);
  }

  /* 长按格子（约 0.52 秒）：
     · 音效 / 夜间模式 / 免打扰 / 手机锁屏：进对应设置页（点按分别是切换 / 立刻锁屏）；
     · 全屏模式：再看一次浏览器全屏限制提示。 */
  let lpTimer = 0, lpPoint = null, lpId = '';
  function cancelLp() {
    if (lpTimer) { clearTimeout(lpTimer); lpTimer = 0; }
    lpPoint = null;
    lpId = '';
  }
  function fireLp(suppress) {
    const id = lpId;
    lpTimer = 0;
    lpPoint = null;
    lpId = '';
    if (!id) return;
    if (suppress !== false) lpSuppressUntil = Date.now() + 1200;
    if (id === 'full') {
      close();
      setTimeout(function () { showFullTip(true); }, 190);
      return;
    }
    if (id === 'lock') { openDetail('lockscreen'); return; }
    if (LONG_DETAIL[id]) openDetail(LONG_DETAIL[id]);
  }
  layer.addEventListener('pointerdown', function (e) {
    if (!openOn || editOn || e.button) return;
    const tile = e.target.closest && e.target.closest('.ctrl-tile[data-ctrl]');
    if (!tile) return;
    const id = tile.dataset.ctrl;
    if (!(LONG_DETAIL[id] || id === 'full')) return;
    cancelLp();
    lpPoint = { x: e.clientX, y: e.clientY };
    lpId = id;
    lpTimer = setTimeout(fireLp, 520);
  }, true);
  layer.addEventListener('pointermove', function (e) {
    if (!lpTimer || !lpPoint) return;
    if (Math.abs(e.clientX - lpPoint.x) > 10 || Math.abs(e.clientY - lpPoint.y) > 10) cancelLp();
  }, { passive: true });
  layer.addEventListener('pointerup', cancelLp, { passive: true });
  layer.addEventListener('pointercancel', cancelLp, { passive: true });
  /* 长按后松手的那一下 click 不要误触（触屏浏览器还会补发一次 click） */
  window.addEventListener('click', function (e) {
    if (!lpSuppressUntil) return;
    const age = Date.now() - lpSuppressUntil;
    lpSuppressUntil = 0;
    if (age <= 0) {
      try { e.preventDefault(); } catch (err) {}
      try { e.stopPropagation(); } catch (err) {}
      try { e.stopImmediatePropagation(); } catch (err) {}
    }
  }, true);
  layer.addEventListener('contextmenu', function (e) {
    if (!openOn || editOn) return;
    const tile = e.target.closest && e.target.closest('.ctrl-tile[data-ctrl]');
    if (!tile) return;
    const id = tile.dataset.ctrl;
    if (!(LONG_DETAIL[id] || id === 'full')) return;
    e.preventDefault();
    cancelLp();
    if (!lpSuppressUntil || lpSuppressUntil < Date.now()) {
      lpId = id;
      fireLp(false);
    }
  });

  layer.addEventListener('click', function (e) {
    /* 上滑收起后浏览器补发的 click 别误落到格子上 */
    if (swipeCloseAt && Date.now() - swipeCloseAt < 450) {
      swipeCloseAt = 0;
      try { e.preventDefault(); e.stopPropagation(); } catch (err) {}
      return;
    }
    if (e.target.closest('[data-ctrl-close]')) {
      /* 面板刚弹出的 450ms 内忽略关闭点击，挡住迟到的合成 click 落到遮罩/完成键 */
      if (Date.now() - openedAt < 450) return;
      close();
      return;
    }
    const editToggle = e.target.closest('[data-ctrl-edit]');
    if (editToggle) {
      e.preventDefault();
      editOn = !editOn;
      paintGrid();
      paintSub();
      return;
    }
    const editAct = e.target.closest('[data-edit-act]');
    if (editAct) {
      e.preventDefault();
      handleEditAction(editAct.dataset.editAct, editAct.dataset.editId);
      return;
    }
    const updBtn = e.target.closest('[data-ctrl-update]');
    if (updBtn) {
      e.preventDefault();
      doUpdateNow();
      return;
    }
    const musicBtn = e.target.closest('[data-ctrl-music]');
    if (musicBtn) {
      e.preventDefault();
      const act = musicBtn.dataset.ctrlMusic;
      if (act === 'open') { close(); setTimeout(function () { H.openApp('music'); }, 170); }
      else musicControl(act);
      return;
    }
    const perfToggle = e.target.closest('[data-ctrl-perf]');
    if (perfToggle) {
      const v = !perfOn();
      S.perf.on = v;
      applyPerfMode();
      watchPerfAdaptive();
      saveNow();
      paintGrid();
      const tier = perfDeviceTier();
      toast(v
        ? (tier === 'low' ? '流畅模式已开启：旧设备建议保持' : (tier === 'mid' ? '流畅模式已开启：已启用中档精简' : '流畅模式已开启：可随时关闭'))
        : (tier === 'low' ? '已关闭流畅模式：旧设备可能更卡' : (tier === 'mid' ? '已关闭流畅模式：中配可能更卡' : '已关闭流畅模式：恢复全部页面绘制')));
      return;
    }
    const fixQuick = e.target.closest('[data-ctrl-fix]');
    if (fixQuick) {
      e.preventDefault();
      if (fixQuick.classList.contains('busy')) return;
      const R = window.YanioRepair;
      if (!R || typeof R.run !== 'function') { toast('修复模块还没准备好，请稍后再试'); return; }
      fixQuick.classList.add('busy');
      const doFix = function () {
        toast('正在修复存储与缓存…', 2600);
        R.run({
          trigger: 'control-quick',
          reload: true,
          onStep: function (text) { try { toast(text, 2600); } catch (err) {} }
        }).then(function (res) {
          fixQuick.classList.remove('busy');
          if (res && res.ok && res.reload) return;
          toast((res && res.warn) || '修复没有完成，可进入「数据」页查看', 3600);
        }, function () {
          fixQuick.classList.remove('busy');
          toast('修复没有完成，可进入「数据」页查看', 3600);
        });
      };
      close();
      setTimeout(doFix, 240);
      return;
    }
    const tile = e.target.closest('[data-ctrl]');
    if (!tile) return;
    const id = tile.dataset.ctrl;
    if (id === 'sound') { toggleSound(); return; }
    if (id === 'night') { toggleNight(); return; }
    if (id === 'dnd') { toggleDnd(); return; }
    if (id === 'decor') {
      close();
      setTimeout(function () { if (H.decor && H.decor.open) H.decor.open(); }, 220);
      return;
    }
    if (id === 'lock') { lockNow(); return; }
    if (id === 'full') {
      /* 快捷开关：直接切全屏，不再跳设置页。先在点击手势内发起全屏，
         再收控制中心，避免延迟后手势失效被浏览器拦。 */
      toggleFullscreen().then(function () { if (isFull()) showFullTip(); });
      close();
      return;
    }
    openDetail(id === 'data' ? 'storage' : id);
  });

  /* 上滑收起：从格子 / 按钮上起手也算，拖过阈值就收起并吃掉随后那次 click */
  let upId = null, upY = 0, upX = 0, upMoved = false;
  const ctrlEl = layer.querySelector('.ctrl');
  ctrlEl.addEventListener('pointerdown', function (e) {
    if (e.isPrimary === false) return;
    upId = e.pointerId;
    upY = e.clientY;
    upX = e.clientX;
    upMoved = false;
  });
  ctrlEl.addEventListener('pointermove', function (e) {
    if (upId == null || e.pointerId !== upId) return;
    if (Math.abs(e.clientY - upY) > 8 || Math.abs(e.clientX - upX) > 8) upMoved = true;
  }, { passive: true });
  ctrlEl.addEventListener('pointerup', function (e) {
    if (upId == null || (e.pointerId != null && e.pointerId !== upId)) { upId = null; return; }
    const dy = upY - e.clientY;
    const dx = Math.abs(e.clientX - upX);
    if (upMoved && dy > 40 && dy > dx) {
      swipeCloseAt = Date.now();
      close();
    }
    upId = null;
  });
  ctrlEl.addEventListener('pointercancel', function () { upId = null; });

  /* 打开时锁住底层桌面滚动（滚轮 / 遮罩上的触摸），矮屏下 .ctrl 自己可滚 */
  layer.addEventListener('wheel', function (e) {
    if (openOn && e.cancelable) { try { e.preventDefault(); } catch (err) {} }
  }, { passive: false });
  layer.addEventListener('touchmove', function (e) {
    if (!openOn) return;
    if (e.target && e.target.closest && e.target.closest('.ctrl')) return;
    if (e.cancelable) { try { e.preventDefault(); } catch (err) {} }
  }, { passive: false });

  /* 键盘焦点圈在控制中心里，Tab 不跑到背后的桌面 */
  layer.addEventListener('keydown', function (e) {
    if (!openOn || e.key !== 'Tab') return;
    const list = Array.prototype.slice.call(layer.querySelectorAll(
      'button:not([disabled]),[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])'
    )).filter(function (el) { return el.offsetParent !== null; });
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    const ae = document.activeElement;
    if (!layer.contains(ae)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
      return;
    }
    if (e.shiftKey && ae === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && ae === last) { e.preventDefault(); first.focus(); }
  });

  /* 桌面下滑：顶部 170px 内向下拖 56px 打开 */
  let pull = null, pulledAt = 0, swallowClick = false, touchPull = null;
  function blocked(t) {
    return !!(t && t.closest && t.closest('.panel,.view-frame,.ctrl-layer,.ctrl-banner,.ctrl-ask,.call-layer,.decor-bar,.dc-layer,.dc-mini-layer,.w-sheet,.toast,input,textarea,select,.post-note,.beta-gate,.notice-layer,.nv-layer'));
  }
  function canPull(target, y) {
    if (openOn || HOME.classList.contains('decor-on')) return false;
    if (blocked(target)) return false;
    if (y > 170) return false;
    /* 矮屏桌面可以纵向滚动：已经滚下去时向下拖是在回看内容，不抢成控制中心 */
    var ui = document.querySelector('.home-ui');
    if (ui && ui.scrollTop > 2) return false;
    return true;
  }
  function firePull() {
    pull = null;
    touchPull = null;
    pulledAt = Date.now();
    swallowClick = true;
    open();
  }
  HOME.addEventListener('pointerdown', function (e) {
    swallowClick = false;
    if (e.isPrimary === false || e.button === 2) return;
    if (!canPull(e.target, e.clientY)) return;
    pull = { x: e.clientX, y: e.clientY };
  }, true);
  HOME.addEventListener('pointermove', function (e) {
    if (!pull) return;
    const dy = e.clientY - pull.y;
    const dx = e.clientX - pull.x;
    if (dy > 56 && dy > Math.abs(dx) * 1.25) firePull();
  }, { passive: true });
  HOME.addEventListener('pointerup', function () { pull = null; }, { passive: true });
  HOME.addEventListener('pointercancel', function () { pull = null; }, { passive: true });

  /* 触屏兜底：部分安卓 Chrome / iOS WebView 向下拖时会先发 pointercancel，
     改用 touchmove 接管（过阈值后 preventDefault，别让浏览器滚动 / 回弹抢手势）。 */
  function onPullTouchMove(e) {
    if (!touchPull) return;
    const t = e.touches && e.touches[0];
    if (!t) return;
    const dy = t.clientY - touchPull.y;
    const dx = t.clientX - touchPull.x;
    if (dy > 10 && dy > Math.abs(dx) * 1.1) {
      if (e.cancelable) { try { e.preventDefault(); } catch (err) {} }
      if (dy > 56 && dy > Math.abs(dx) * 1.25) firePull();
    }
  }
  HOME.addEventListener('touchmove', onPullTouchMove, { passive: false });
  HOME.addEventListener('touchend', function () { touchPull = null; }, { passive: true });
  HOME.addEventListener('touchcancel', function () { touchPull = null; }, { passive: true });
  HOME.addEventListener('touchstart', function (e) {
    if (touchPull) return;
    if (!e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!canPull(e.target, t.clientY)) return;
    touchPull = { x: t.clientX, y: t.clientY };
  }, { passive: true });

  HOME.addEventListener('click', function (e) {
    if (swallowClick && Date.now() - pulledAt < 450) {
      swallowClick = false;
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (screenTestEl) { screenTestEl.click(); return; }
    const ask = document.querySelector('.ctrl-ask');
    if (ask) {
      const dismiss = ask.querySelector('[data-ask="later"],[data-kask="later"],[data-fask="ok"]');
      if (dismiss) { try { dismiss.click(); } catch (err) {} }
      return;
    }
    if (openOn) close();
  });

  /* 界面点按音：全局委托。以前只挂在 #apps / #dock / 控制中心格子上，
     面板按钮、顶栏和聊天/手机两个内部视图点起来都没声。 */
  const TAP_PICK = 'button,a[href],input,select,textarea,[role="button"],[tabindex],' +
    '[data-app],[data-ctrl],[data-act],[data-sys-act],[data-ddp-v],[data-tab],[data-no-tap]';
  /* 这些点按本身已有专属声音（试听 / 拨号双音 / 发送消息），不再叠点按声 */
  const TAP_SKIP = '[data-no-tap],[data-sys-act^="prev:"],[data-sys-act^="preset:"],' +
    '[data-sys-act^="dial-prev:"],[data-sys-act^="ring-prev:"],[data-sys-act="ring-stop"],[data-key],' +
    '[data-send],.sms-send,.x-dm-send,.psms-send,#wc-send,[data-share-send]';
  let lastTapAt = 0;
  /* 所有游戏面板都有自己独立的一套游戏音效与音效开关（含点按、走格、结算等），
     游戏内完全不走页面点按音，避免两种音效叠在一起。 */
  const GAME_PANEL_APPS = { merge: 1, g2048: 1, pop: 1, link: 1, ddz: 1, monopoly: 1, flychess: 1, maze: 1 };
  function tapOnClick(e) {
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest(TAP_SKIP)) return;
    const el = t.closest(TAP_PICK);
    if (!el) return;
    /* 打字不响；button / 勾选 / 滑块这类控件算点按 */
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (tag === 'INPUT' && !/^(button|submit|reset|checkbox|radio|range|color|file|image)$/i.test(el.type)) return;
    const body = t.closest('#panel-body');
    const panel = body && body.closest('#panel');
    const appId = panel ? (panel.dataset.app || panel.getAttribute('data-app')) : '';
    if (appId && GAME_PANEL_APPS[appId]) return;
    const now = Date.now();
    if (now - lastTapAt < 45) return;
    lastTapAt = now;
    playEvent('tap');
  }
  document.addEventListener('click', tapOnClick, true);

  /* 聊天 / 手机是同源 iframe，点按不会冒泡到顶层；给它们的文档挂同一委托。
     同步调顶层 playEvent 仍在用户手势栈内，音频上下文可正常解锁。 */
  function bindFrameTap(frame) {
    let doc = null;
    try { doc = frame.contentDocument; } catch (e) { return; }
    if (!doc || doc.__yanioTap) return;
    doc.__yanioTap = 1;
    doc.addEventListener('click', tapOnClick, true);
  }
  document.addEventListener('load', function (e) {
    if (e.target && e.target.tagName === 'IFRAME') bindFrameTap(e.target);
  }, true);

  /* 1s 一拍只做真正需要秒级的焦点轮询 / 已读同步；通知体检会重算 UA 与多项权限，
     没必要每秒跑，降到 10 秒一次（状态变化处另有即时刷新）。 */
  let notifyChipTick = 0;
  /* 旧 iOS / 低配 + 流畅模式：焦点 / 已读巡检降到 2 秒一拍，通知体检仍保持约 10 秒一次 */
  const ctrlPerfLite = document.documentElement.classList.contains('perf-lite');
  const ctrlNotifyEvery = ctrlPerfLite ? 5 : 10;
  setInterval(function () {
    tickFocusBg();
    if (openOn) {
      const dt = dateLine();
      if (dt !== openDateText) {
        openDateText = dt;
        paintSub();
      }
      refreshOpenTiles();
    }
    sweepReadNotify();
    if (++notifyChipTick >= ctrlNotifyEvery) {
      notifyChipTick = 0;
      refreshHomeNotifyChip();
    }
  }, ctrlPerfLite ? 2000 : 1000);
  setInterval(dndTick, 30000);
  setTimeout(dndTick, 800);

  document.addEventListener('fullscreenchange', function () {
    syncRealFs();
    paintGrid();
    if (H.current === 'fullscreen') H.openApp('fullscreen');
  });
  document.addEventListener('webkitfullscreenchange', syncRealFs);
  applyNight();
  applyPerfMode();

  /* ================= 对外接口 ================= */
  Y.system = Y.system || {};
  Y.system.ringStart = ringStart;
  Y.system.ringStop = function () { stopRing(true); };
  Y.system.play = playEvent;
  /* 全站共用一个 AudioContext：游戏音效等也复用它，避免新建上下文抢音频通道把音乐顶停 */
  Y.system.audioCtx = acGet;
  Y.system.settings = function () { return JSON.parse(JSON.stringify(S)); };
  Y.system.get = function () { return JSON.parse(JSON.stringify(S)); };
  Y.system.isDnd = dndActive;
  Y.system.isNight = function () { return !!S.night.on; };
  Y.system.keepState = keepState;
  /* 动态 / 通话这类「不是聊天消息」的事件也走同一套通知开关。
     前台横幅自己会判断页面在不在后台；后台那一发由 systemNotify 交给系统通知。 */
  Y.system.notify = function (kind, title, body, opts) {
    const hiddenNow = bgActive();
    const stamp = Number(opts && opts.at) || Date.now();
    const route = (opts && opts.route) || (kind === 'social' ? 'moments' : kind === 'sms' ? 'sms' : kind === 'dm' ? 'dm' : 'chat');
    if (notifyRouteOff(route)) return false;
    const isMsgKind = !kind || kind === 'msg' || kind === 'sms' || kind === 'dm';
    if (isMsgKind && !(opts && opts.noDigest) &&
        (hiddenNow || dndActive() || (!hiddenNow && visSince > 0 && stamp < visSince) || justReturned())) {
      const dcid = opts && (opts.contactId || opts.cid) ? String(opts.contactId || opts.cid) : '';
      addDigest(route, dcid, stamp, title, body, opts && opts.count);
    }
    /* 页面已经回到前台，却才处理到后台积压的旧事件（比如动态排期 due 很久以前）：
       不补提示音 / 横幅 / 通知，免得一切回来就弹一串旧提醒 */
    if (!hiddenNow && visSince > 0 && stamp < visSince) {
      notifySuppress('页面在前台（收到后台积压旧事件，已忽略）', '', true);
      return false;
    }
    const soundMode = kind === 'social' ? bgSoundMode('social', route) : 'none';
    if (kind === 'social' && soundMode !== 'system') playEvent('socialMsg');
    if (dndActive()) { notifySuppress('免打扰中', '', false); return false; }
    if ((!kind || kind === 'msg' || kind === 'sms' || kind === 'dm') && S.notify.msg === false) { notifySuppress('消息类后台通知已关闭', '', false); return false; }
    if (kind === 'social' && S.notify.social === false) { notifySuppress('动态通知已关闭', '', false); return false; }
    if (kind === 'call' && S.notify.call === false) { notifySuppress('来电通知已关闭', '', false); return false; }
    const action = opts && typeof opts.action === 'function' ? opts.action : null;
    const icon = opts && opts.icon ? opts.icon : (kind === 'social' ? 'social' : kind === 'sms' ? 'sms' : 'msg');
    /* 手机 / 聊天两个全屏 iframe 在位时，点横幅先回到桌面，免得面板开在 iframe 后面 */
    const bannerAct = action ? function () {
      try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
      try { action(); } catch (e) {}
    } : null;
    const cid = opts && (opts.contactId || opts.cid) ? String(opts.contactId || opts.cid) : '';
    const ava = opts && opts.avatar !== undefined ? resolveAvaSrc(opts.avatar) : notifyAvatar(kind, title, cid);
    const titleText = notifyTitle(title, kind, route);
    if (S.notify.banner) showBanner(titleText, body, bannerAct, icon, opts && (opts.thumb || opts.image || opts.img), ava);
    systemNotify(title, body, 'yanio-' + (kind || 'event'), {
      call: kind === 'call', route: route, dmId: opts && opts.dmId, kind: kind, avatar: ava,
      at: stamp, valid: opts && opts.valid, contactId: cid || undefined,
      postId: opts && opts.postId ? String(opts.postId) : '',
      pageSound: soundMode === 'page+silent',
      count: opts && opts.count
    });
    return true;
  };
  Y.system.speak = mmSpeak;
  Y.system.stopSpeak = mmStop;
  Y.system.speakable = mmSpeakable;
  Y.system.prefetch = mmPrefetch;
  Y.system.mmCacheInfo = mmCacheInfo;
  Y.system.mmCacheDownload = mmCacheDownload;
  Y.system.clearVoiceCache = mmCacheClearPersist;
  Y.system.clearUnplayedVoiceCache = mmCacheClearUnplayed;
  Y.system.mmRoute = function () { return mmRoute ? { host: mmRoute.host, model: mmRoute.model, q: mmRoute.q } : null; };
  Y.system.mmTest = async function (text, cid) {
    try {
      await mmPlay(text || '我在。今天也想和你说一会儿话。', { contactId: cid });
      return { ok: true, model: mmRoute ? mmRoute.model : '' };
    } catch (e) {
      if (e && e.cancelled) return { ok: false, msg: '已停止' };
      return { ok: false, msg: mmWhy(e) };
    }
  };
  Y.system.mmVoices = mmVoices;
  Y.system.update = function (key, val) {
    if (!key) return;
    S[key] = val;
    saveNow();
    if (key === 'night') applyNight();
    if (key === 'sound' || key === 'notify') { /* 只改显示 */ }
    paintGrid();
  };
  window.YanioSystem = Y.system;

  /* ================= 功能页：沿用设置页的纸卡排版 ================= */
  const hero = H.hero || function (kicker, title, desc) {
    return '<div class="rp-hero">' +
      '<span class="rp-hero-k">' + kicker + '</span>' +
      '<h3 class="rp-hero-t">' + title + '</h3>' +
      '<p class="rp-hero-p">' + desc + '</p></div>';
  };
  function group(key, no, title, inner) {
    return '<div class="rp-group" data-sys-group="' + key + '">' +
      '<h4 class="rp-gt"><span>' + no + '</span>' + title + '</h4>' + inner + '</div>';
  }
  /* 长功能页顶部分类页签：tabs = [id, 短标签, 完整名, [该页签显示的分组 key...]] */
  function bindSysTabs(root, tabs, active, onChange) {
    const map = {};
    tabs.forEach(function (t) {
      (t[3] || []).forEach(function (g) { map[g] = t[0]; });
    });
    root.querySelectorAll('[data-sys-group]').forEach(function (g) {
      if (map[g.dataset.sysGroup]) g.setAttribute('data-utab-sec', map[g.dataset.sysGroup]);
    });
    return Y.util.bindTabs(root, tabs, active, onChange);
  }
  function sysSw(path, on) {
    return '<button type="button" class="rp-switch' + (on ? ' on' : '') + '" role="switch" aria-checked="' +
      (on ? 'true' : 'false') + '" data-sys-switch="' + path + '"><i></i></button>';
  }
  function sysNum(path, val, min, max, step) {
    return '<input class="rp-input" type="number" inputmode="decimal" min="' + min + '" max="' + max +
      '" step="' + (step || 1) + '" value="' + val + '" data-sys-num="' + path + '">';
  }
  function tile(label, ctrl) {
    return '<div class="rp-tile"><span class="rp-tile-k">' + label + '</span>' +
      '<div class="rp-num">' + ctrl + '</div></div>';
  }
  function line(label, hint, ctrl, col) {
    return '<div class="rp-line' + (col ? ' col' : '') + '"><span class="rp-k">' + label +
      (hint ? '<small>' + hint + '</small>' : '') + '</span>' + ctrl + '</div>';
  }
  function card(title, badge, onPath, inner) {
    return '<div class="rp-card"' + (onPath ? ' data-sys-on="' + onPath + '"' : '') + '>' +
      '<div class="rp-top"><span class="rp-name">' + title + '</span>' +
        (badge ? '<span class="rp-badge"' + (badge.key ? ' data-sys-badge="' + badge.key + '"' : '') + '>' +
          esc(badge.text || '') + '</span>' : '') +
        (onPath ? sysSw(onPath, !!getP(onPath)) : '') +
      '</div>' +
      (inner ? '<div class="rp-fields">' + inner + '</div>' : '') +
    '</div>';
  }
  function page(el) {
    el.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'yg-page';
    el.appendChild(root);
    return root;
  }
  /* 重建功能页时保留滚动位置：选预设 / 点音色芯片 / 清空后别弹回顶部 */
  function rerender(el, fn) {
    const sc = (H.panelBody && document.contains(H.panelBody)) ? H.panelBody : el;
    const top = sc ? sc.scrollTop : 0;
    fn(el);
    if (!sc) return;
    try { sc.scrollTop = top; } catch (e) {}
    setTimeout(function () {
      try { if (Math.abs(sc.scrollTop - top) > 1) sc.scrollTop = top; } catch (e) {}
    }, 0);
  }
  function badgeText(key) {
    if (key === 'ring') return ringShort();
    if (key === 'keep') {
      if (!S.keep.on) return '未开启';
      const st = keepState();
      return st.audio ? '保活中' : (st.fgSilent ? '省电待命' : '待命');
    }
    if (key === 'keepmode') return keepModeName();
    if (key === 'perm') return permText();
    if (key === 'fg') return notifyFgText();
    if (key === 'bg') return notifyBgText();
    if (key === 'screen') return screenBadge;
    if (key === 'diagck') return diagBadge;
    if (key === 'night') return nightLabel();
    if (key === 'dnd') return dndLabel();
    if (key === 'full') return isFull() ? '已全屏' : '窗口';
    if (key === 'perf') return perfOn() ? (perfDeviceTier() === 'low' ? '已开启 · 建议保持' : (perfDeviceTier() === 'mid' ? '已开启 · 中档精简' : '已开启 · 可关闭')) : '已关闭';
    if (key === 'voice') return (S.voice.on && S.voice.key) ? '已配置' : '未配置';
    if (key === 'mm') return S.voice.key ? '已填 Key' : '未填 Key';
    return null;
  }
  function syncSys(root) {
    root.querySelectorAll('[data-sys-switch]').forEach(function (b) {
      const on = !!getP(b.dataset.sysSwitch);
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    root.querySelectorAll('[data-sys-num]').forEach(function (i) {
      if (document.activeElement === i) return;
      const v = getP(i.dataset.sysNum);
      if (v != null && String(i.value) !== String(v)) i.value = v;
    });
    root.querySelectorAll('[data-sys-on]').forEach(function (c) {
      c.classList.toggle('off', !getP(c.dataset.sysOn));
    });
    root.querySelectorAll('[data-sys-badge]').forEach(function (b) {
      const t = badgeText(b.dataset.sysBadge);
      if (t != null) b.textContent = t;
    });
    root.querySelectorAll('[data-sys-seg]').forEach(function (seg) {
      const v = String(getP(seg.dataset.sysSeg));
      seg.querySelectorAll('[data-v]').forEach(function (b) {
        b.classList.toggle('on', b.dataset.v === v);
      });
    });
    root.querySelectorAll('[data-notify-hint]').forEach(function (el) {
      el.textContent = notifyHintText();
    });
    root.querySelectorAll('[data-notify-why]').forEach(function (el) {
      el.textContent = lastNotifySuppress
        ? (lastNotifySuppress.reason + (lastNotifySuppress.detail ? ' · ' + lastNotifySuppress.detail : '') + ' · ' + new Date(lastNotifySuppress.at).toLocaleTimeString('zh-CN'))
        : '暂无未弹记录（或最近一次已成功发送）';
    });
    root.querySelectorAll('[data-keep-audio-text]').forEach(function (el) {
      el.textContent = keepAudioText();
    });
    root.querySelectorAll('[data-keep-mode-text]').forEach(function (el) {
      el.textContent = keepModeDesc();
    });
    root.querySelectorAll('[data-sw-channel]').forEach(function (el) {
      el.textContent = swChannelText();
    });
    root.querySelectorAll('[data-perf-hint]').forEach(function (el) {
      el.textContent = perfHintText();
    });
    root.querySelectorAll('[data-keep-advice]').forEach(function (el) {
      const t = keepAdviceText();
      el.textContent = t;
      el.hidden = !t;
    });
  }
  function mount(root, act) {
    root.addEventListener('click', function (e) {
      const sw = e.target.closest('[data-sys-switch]');
      if (sw) {
        e.preventDefault();
        const p = sw.dataset.sysSwitch;
        const v = !getP(p);
        setP(p, v);
        if (p === 'keep.on') keepToggle(v);
        if (p === 'night.on') applyNight();
        if (p === 'dnd.on') {
          if (!v) S.dnd.askedDay = nightKey();
          toast(v ? '免打扰已开启' : '免打扰已关闭');
        }
        if (p === 'notify.on' && v) {
          const pr = deviceProfile();
          if (deviceHardBlock(pr)) {
            /* 硬件/环境根本不可能弹系统通知：开关不要停在「开」，免得看起来像已生效 */
            setP(p, false);
            syncSys(root);
            paintGrid();
            toast(deviceStatusHint(pr), 4500);
            saveNow();
            return;
          }
          requestPersistStorage();
          ensureSW();
          requestNotify().then(function (res) {
            if (res === 'granted' || res === 'denied') { S.notify.asked = true; save(); }
            if (res === 'granted') {
              ensureSW();
              syncSys(root);
              paintGrid();
              announceNotifyHealth();
              showKeepGuide();
              toast('后台通知已开启');
            } else {
              syncSys(root);
              paintGrid();
              toast('后台通知要允许通知权限才会弹');
            }
          });
        }
        if (p === 'notify.banner') toast(v ? '前台横幅已开启' : '前台横幅已关闭');
        if (p === 'full.auto') {
          if (v) {
            autoFsHold = false;
            armAutoFs();
            toast(fsTouchDevice() ? '已开启：下次点按屏幕自动进全屏' : '已开启（触屏设备生效，鼠标设备不自动进）');
          } else {
            if (isFull() && !document.hidden) {
              try { if (document.exitFullscreen) document.exitFullscreen(); else if (document.webkitExitFullscreen) document.webkitExitFullscreen(); } catch (e) {}
            }
            autoFsHold = true;
            toast('已关闭自动全屏');
          }
        }
        if (p === 'notify.unfocused') {
          lastFocusedAt = pageHasFocus() ? Date.now() : 0;
          toast(v ? '已开启：桌面窗口失焦时也走系统通知' : '已关闭：只在页面隐藏时走系统通知');
        }
        if (p === 'notify.on' && !v) toast('后台通知已关闭，前台横幅不受影响');
        if (p === 'perf.on') {
          applyPerfMode();
          watchPerfAdaptive();
          const tier = perfDeviceTier();
          toast(v
            ? (tier === 'low' ? '流畅模式已开启：已精简重特效与离屏页面绘制' : (tier === 'mid' ? '流畅模式已开启：已启用中档精简' : '流畅模式已开启：离屏优化与缓存生效'))
            : (tier === 'low' ? '已关闭流畅模式：恢复完整效果，旧设备可能更卡' : (tier === 'mid' ? '已关闭流畅模式：恢复完整效果，中配可能更卡' : '已关闭流畅模式：恢复完整绘制与效果')));
        }
        saveNow();
        syncSys(root);
        paintGrid();
        return;
      }
      const seg = e.target.closest('[data-sys-seg] button');
      if (seg) {
        const box = seg.parentElement;
        const path = box.dataset.sysSeg;
        let v = seg.dataset.v;
        if (path.indexOf('voice.speed') === 0) v = Number(v);
        setP(path, v);
        saveNow();
        syncSys(root);
        if (path.indexOf('night.') === 0) applyNight();
        if (path === 'keep.mode') {
          S.keep.modeSet = true;
          if (S.keep.on) kaSync();
          toast(v === 'bg'
            ? '已切到后台优先：锁屏更稳，但会暂停其他 App 的声音'
            : v === 'auto'
              ? '已切到自动：平时混音优先，后台被挂起时临时切到后台优先'
              : '已切到混音优先：不抢其他 App 的声音');
        }
        paintGrid();
        return;
      }
      const b = e.target.closest('[data-sys-act]');
      if (b && act) act(b.dataset.sysAct, b, root);
    });
    root.addEventListener('input', function (e) {
      const i = e.target.closest('[data-sys-num]');
      if (!i) return;
      setP(i.dataset.sysNum, num(i.value, getP(i.dataset.sysNum), +i.min || 0, +i.max || 100));
      if (i.dataset.sysNum === 'keep.vol') { try { kaApplyToneVolume(); } catch (err) {} }
      save();
    });
    root.addEventListener('change', function (e) {
      const i = e.target.closest('[data-sys-num]');
      if (!i) return;
      setP(i.dataset.sysNum, num(i.value, getP(i.dataset.sysNum), +i.min || 0, +i.max || 100));
      if (i.dataset.sysNum === 'keep.vol') { try { kaApplyToneVolume(); } catch (err) {} }
      saveNow();
      syncSys(root);
      paintGrid();
    });
  }

  /* 事件音卡：开关 + 预设 + 试听 / 上传 / 用回内置 */
  function evCard(key, presets, title, sub) {
    const c = evCfg(key);
    const pills = presets.map(function (p) {
      return '<button type="button" data-sys-act="preset:' + key + ':' + p + '"' +
        (c.preset === p ? ' class="on"' : '') + '>' + esc(presetName(p)) + '</button>';
    }).join('');
    return card(title, null, 'sound.ev.' + key + '.on',
      '<p class="rp-hint" style="margin:-2px 0 8px">' + esc(sub) + '</p>' +
      '<div class="rp-syms">' + pills + '</div>' +
      '<div class="id-acts">' +
        '<button class="id-btn" type="button" data-sys-act="prev:' + key + '">试听</button>' +
        '<button class="id-btn ghost" type="button" data-sys-act="upload:' + key + '">上传音频</button>' +
        (c.custom ? '<button class="id-btn ghost" type="button" data-sys-act="clear:' + key + '">用回内置</button>' : '') +
      '</div>' +
      '<p class="rp-hint">' + (c.custom ? '当前：自定义音频（按原音量循环 / 播放）' : '当前：' + esc(presetName(c.preset))) + '</p>' +
      '<input type="file" accept="audio/*" data-ev-file="' + key + '" class="x-file-off" tabindex="-1" aria-hidden="true">');
  }
  function bindEvFiles(root) {
    root.querySelectorAll('[data-ev-file]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const key = inp.dataset.evFile;
        const f = inp.files && inp.files[0];
        inp.value = '';
        if (!f) return;
        if (f.size > 6 * 1024 * 1024) { toast('音频太大了，换一首 6MB 以内的'); return; }
        const reader = new FileReader();
        reader.onload = function () {
          const M = media();
          if (!M) { toast('本机存储不可用'); return; }
          M.put('sound-' + key + '-' + Date.now(), String(reader.result || '')).then(function (ref) {
            const old = S.sound.ev[key].custom;
            S.sound.ev[key].custom = ref;
            if (old && old !== ref) pruneEvCustom(old);
            saveNow();
            paintGrid();
            const pb = H.panelBody;
            const keepTop = pb ? pb.scrollTop : 0;
            if (H.current === 'sound') H.openApp('sound');
            if (H.current === 'ring') H.openApp('ring');
            if (pb) pb.scrollTop = keepTop;
            toast('已换成你上传的音频');
          }, function () { toast('这段音频存不下，换短一点的'); });
        };
        reader.onerror = function () { toast('这个音频文件读不出来'); };
        reader.readAsDataURL(f);
      });
    });
  }

  /* ---------------- 01 音效设置 ---------------- */
  let soundTab = 'vol';
  function buildSound(el) {
    const root = page(el);
    const tabs = [
      ['vol', '音量', '总开关与音量', ['g-snd']],
      ['in', '收到', '对方发来', ['g-snd-in']],
      ['out', '发出', '我发出 / 操作', ['g-snd-out']],
      ['quick', '批量', '快捷操作', ['g-snd-quick']]
    ];
    const incomingCards = INCOMING_EV.map(function (k) {
      const m = EV_BY_KEY[k];
      return evCard(k, MSG_PRESETS, m.name, m.sub);
    }).join('');
    const actionCards = ['myMsg', 'tap'].map(function (k) {
      const m = EV_BY_KEY[k];
      return evCard(k, MSG_PRESETS, m.name, m.sub);
    }).join('');
    root.innerHTML = '<div class="rp-sec yg-sec">' +
      hero('SOUND', '声音', '聊天、短信、动态私信、动态互动各有各的提示音（默认就分开），我发出、界面点按、拨号键盘也分开。每一声都能换内置音或上传自己的音频；点按时才出声，后台不空响。') +
      Y.util.tabBarHtml(tabs, soundTab) +
      group('g-snd', '01', '总开关与音量',
        card('整体音效', null, 'sound.on',
          '<div class="rp-grid one">' + tile('音量', sysNum('sound.vol', S.sound.vol, 0, 100) + '<em>%</em>') + '</div>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="prev:chatMsg">试听 · 聊天</button>' +
          '<button class="id-btn" type="button" data-sys-act="prev:tap">试听 · 点按</button></div>' +
          '<p class="rp-hint">关掉整体音效等于全部静音，下面每个事件的开关会保留。试听不受总开关影响。</p>')) +
      group('g-snd-in', '02', '对方发来', incomingCards) +
      group('g-snd-out', '03', '我发出 / 操作',
        actionCards +
        card('拨号按键', null, 'sound.ev.dial.on',
          '<p class="rp-hint" style="margin:-2px 0 8px">通话拨号键盘的 iOS 双音按键音，音量跟随上面的总音量；和「界面点按」分开开关，试听不受总开关影响。</p>' +
          '<div class="id-acts">' +
            '<button class="id-btn" type="button" data-sys-act="dial-prev:1">试听 · 1</button>' +
            '<button class="id-btn ghost" type="button" data-sys-act="dial-prev:5">试听 · 5</button>' +
            '<button class="id-btn ghost" type="button" data-sys-act="dial-prev:0">试听 · 0</button>' +
          '</div>')) +
      group('g-snd-quick', '04', '快捷操作',
        card('批量设置', null, null,
          '<div class="id-acts">' +
            '<button class="id-btn" type="button" data-sys-act="copy-chat-sound">复制聊天音色到其他</button>' +
            '<button class="id-btn ghost" type="button" data-sys-act="reset-sound">全部恢复默认</button>' +
          '</div>' +
          '<p class="rp-hint">复制会把聊天的开关、内置音 / 自定义音频一起给短信、动态私信、动态互动；恢复默认只重置提示音，不改总开关和音量。</p>')) +
    '</div>';
    bindSysTabs(root, tabs, soundTab, function (k) { soundTab = k; });
    bindEvFiles(root);
    mount(root, function (act) {
      if (act.indexOf('prev:') === 0) { previewEvent(act.slice(5)); return; }
      if (act.indexOf('dial-prev:') === 0) { previewDial(act.slice(10)); return; }
      if (act.indexOf('preset:') === 0) {
        const rest = act.slice(7);
        const k = rest.slice(0, rest.lastIndexOf(':'));
        const p = rest.slice(rest.lastIndexOf(':') + 1);
        dropEvCustom(k);
        S.sound.ev[k].preset = p;
        saveNow();
        paintGrid();
        rerender(el, buildSound);
        previewEvent(k);
        return;
      }
      if (act.indexOf('upload:') === 0) {
        const inp = root.querySelector('[data-ev-file="' + act.slice(7) + '"]');
        if (inp) inp.click();
        return;
      }
      if (act.indexOf('clear:') === 0) {
        dropEvCustom(act.slice(6));
        saveNow();
        paintGrid();
        rerender(el, buildSound);
        toast('已用回内置音');
        return;
      }
      if (act === 'copy-chat-sound') {
        copyChatSoundEv();
        saveNow();
        paintGrid();
        rerender(el, buildSound);
        toast('已把聊天音色复制给短信、动态私信、动态互动');
        return;
      }
      if (act === 'reset-sound') {
        resetSoundEv();
        saveNow();
        paintGrid();
        rerender(el, buildSound);
        toast('提示音已恢复默认');
      }
    });
  }

  /* ---------------- 02 来电铃声 ---------------- */
  function buildRing(el) {
    const root = page(el);
    const a = evCfg('call'), b = evCfg('callVideo');
    root.innerHTML = '<div class="rp-sec yg-sec">' +
      hero('RING', '来电铃声', '语音与视频分开设。呼出或接听时循环响，接通即停；内置铃声本机合成，上传的音频只存在本机。') +
      group('g-ring', '01', '铃声',
        evCard('call', RING_PRESETS, '语音来电铃声', '语音通话循环响，接通才停') +
        evCard('callVideo', RING_PRESETS, '视频来电铃声', '视频通话循环响，接通才停')) +
      group('g-ring-prev', '02', '试听',
        card('试听当前铃声', { key: 'ring', text: ringShort() }, null,
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="ring-prev:voice">试听 · 语音</button>' +
          '<button class="id-btn ghost" type="button" data-sys-act="ring-prev:video">试听 · 视频</button>' +
          '<button class="id-btn ghost" type="button" data-sys-act="ring-stop">停止</button></div>' +
          '<p class="rp-hint">试听最多响 6 秒；接通电话时会自动停。上传的音频会按原音量循环。</p>')) +
    '</div>';
    bindEvFiles(root);
    mount(root, function (act) {
      if (act.indexOf('prev:') === 0) {
        const k = act.slice(5);
        if (k === 'call') previewRing(false);
        else if (k === 'callVideo') previewRing(true);
        else previewEvent(k);
        return;
      }
      if (act.indexOf('preset:') === 0) {
        const rest = act.slice(7);
        const k = rest.slice(0, rest.lastIndexOf(':'));
        const p = rest.slice(rest.lastIndexOf(':') + 1);
        dropEvCustom(k);
        S.sound.ev[k].preset = p;
        saveNow();
        paintGrid();
        rerender(el, buildRing);
        previewEvent(k);
        return;
      }
      if (act.indexOf('upload:') === 0) {
        const inp = root.querySelector('[data-ev-file="' + act.slice(7) + '"]');
        if (inp) inp.click();
        return;
      }
      if (act.indexOf('clear:') === 0) {
        dropEvCustom(act.slice(6));
        saveNow();
        paintGrid();
        rerender(el, buildRing);
        toast('已用回内置铃声');
        return;
      }
      if (act === 'ring-prev:voice') previewRing(false);
      if (act === 'ring-prev:video') previewRing(true);
      if (act === 'ring-stop') { stopRing(true); stopPreviewAudio(); toast('铃声已停'); }
    });
  }

  /* ---------------- 03 后台保活 ---------------- */
  let keepTicker = null;
  function kaDropAudio() { kaDropEl(); }
  function copyPlainText(text, done) {
    const fallback = function () {
      let ok = false;
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e) { ok = false; }
      done(!!ok);
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
      } else fallback();
    } catch (e) { fallback(); }
  }
  function keepResetToday() {
    const now = Date.now();
    const today = keepDayStart(now);
    const segs = Array.isArray(S.keep.segs) ? S.keep.segs : [];
    /* 只丢弃今天（含进行中）的时段；昨天及更早、保活开关、本次计时都不动 */
    S.keep.segs = segs.filter(function (g) {
      if (!g) return false;
      const end = g.o ? now : Number(g.e) || 0;
      return end <= today;
    });
    if (Number(S.keep.lastBreakAt) && keepDayStart(S.keep.lastBreakAt) === today) {
      S.keep.lastBreakAt = 0;
      S.keep.lastBreakReason = '';
    }
    kaSegAt = 0;
    kaSegForceStartAt = 0;
    saveNow();
    logKeepEvent('清零今日保活统计');
  }
  function updateKeepTimelineLive(root) {
    const box = root.querySelector('[data-keep-timeline]');
    if (!box) return;
    const now = Date.now();
    const ds = keepDayStart(now);
    const de = keepDayEnd(ds);
    const info = keepRangeInfo(ds, de, now);
    const live = keepLiveSeg(info);
    const setTxt = function (sel, txt) {
      const el = box.querySelector(sel);
      if (el && el.textContent !== txt) el.textContent = txt;
    };
    setTxt('[data-keep-stat="total"]', keepDurText(info.total));
    setTxt('[data-keep-stat="bg"]', keepDurText(info.bg));
    setTxt('[data-keep-stat="fg"]', keepDurText(info.fg));
    setTxt('[data-keep-stat="longest"]', keepDurText(info.longest));
    setTxt('[data-keep-stat="runs"]', info.runs.length + ' 段');
    setTxt('[data-keep-stat="breaks"]', info.breaks + ' 次');
    setTxt('[data-keep-stat="pct"]', Math.round(Math.max(0, Math.min(1, info.total / Math.max(1, now - ds))) * 100) + '%');
    const modesEl = box.querySelector('[data-keep-modes]');
    if (modesEl) {
      const parts = [];
      ['mix', 'bg', 'auto'].forEach(function (k) {
        if (info.modes[k] > 0) parts.push(keepModeShort(k) + ' ' + keepDurText(info.modes[k]));
      });
      const mt = parts.length ? ('模式：' + parts.join(' · ')) : '模式：—';
      if (modesEl.textContent !== mt) modesEl.textContent = mt;
    }
    const nowEl = box.querySelector('[data-keep-now]');
    if (nowEl) {
      const nt = keepNowStateHtml(info, now);
      if (nowEl.textContent !== nt) nowEl.textContent = nt;
      const on = !!live;
      if (nowEl.classList.contains('on') !== on) nowEl.classList.toggle('on', on);
    }
    setTxt('[data-keep-daystate]', live ? '保活中' : '今日统计');
    const nl = box.querySelector('[data-keep-nowline]');
    if (nl) nl.style.left = Math.max(0, Math.min(100, (now - ds) / Math.max(1, de - ds) * 100)).toFixed(3) + '%';
    if (live) {
      const row = box.querySelector('.keep-tl-row.live');
      if (row) {
        const tm = row.querySelector('[data-keep-live-range]');
        if (tm) tm.textContent = keepRangeLabel(live, true, true);
        const du = row.querySelector('[data-keep-live-dur]');
        if (du) du.textContent = keepDurText(now - live.s);
        row.setAttribute('title', keepSegDetail(live, true));
      }
      const seg = box.querySelector('.keep-tl-seg.live');
      if (seg) {
        const dayMs = Math.max(1, de - ds);
        const left = Math.max(0, Math.min(100, (live.s - ds) / dayMs * 100));
        const width = Math.max(0.35, Math.min(100 - left, (now - live.s) / dayMs * 100));
        seg.style.left = left.toFixed(3) + '%';
        seg.style.width = width.toFixed(3) + '%';
      }
    }
  }
  function paintKeepTimeline(root) {
    const box = root.querySelector('[data-keep-timeline]');
    if (!box) return;
    const sig = keepTimelineSig();
    if (box.__yanioKeepSig !== sig) {
      box.__yanioKeepSig = sig;
      box.__yanioKeepHtml = keepTimelineHtml(Date.now());
      box.innerHTML = box.__yanioKeepHtml;
      return;
    }
    updateKeepTimelineLive(root);
  }
  function paintKeepPanel(root) {
    const kst = keepState();
    const badge = root.querySelector('[data-sys-badge="keep"]');
    if (badge) badge.textContent = S.keep.on ? (kst.audio ? '保活中' : (kst.fgSilent ? '省电待命' : '待命')) : '未开启';
    const el2 = root.querySelector('[data-keep-elapsed]');
    if (el2) el2.textContent = keepElapsed() || '—';
    const td = root.querySelector('[data-keep-today]');
    if (td) td.textContent = keepTodayBadge();
    const fh = root.querySelector('[data-keep-fail-hint]');
    if (fh) fh.hidden = !(S.keep.on && kst.elFail);
    paintKeepTimeline(root);
  }
  let keepTab = 'ctrl';
  function buildKeep(el) {
    const root = page(el);
    const tabs = [
      ['ctrl', '保活', '保活开关与状态', ['g-keep']],
      ['day', '今日', '今日保活统计', ['g-keep-day']],
      ['help', '说明', '模式与设备限制', ['g-keep-help']]
    ];
    const st = keepState();
    root.innerHTML = '<div class="rp-sec yg-sec">' +
      hero('KEEP', '后台保活', '循环播放一段近乎无声的音频保持音频通道，让 TA 的回复链尽量继续走。默认混音优先，不抢其他 App 的声音；想要 iPhone 锁屏后更稳，可切到后台优先或自动（后台被挂起时临时切到后台优先）。手机和浏览器仍可能为省电截断后台，保活只能提高存活几率，不能保证一直不被中断——这是设备限制。') +
      Y.util.tabBarHtml(tabs, keepTab) +
      group('g-keep', '01', '保活',
        card('后台保活', { key: 'keep', text: S.keep.on ? (st.audio ? '保活中' : (st.fgSilent ? '省电待命' : '待命')) : '未开启' }, 'keep.on',
          line('保活音频', '<span data-keep-audio-text>' + keepAudioText() + '</span>',
            '<span class="rp-badge">' + (S.keep.custom ? '自定义' : '默认') + '</span>') +
          line('自定义音量', '只作用于上传的保活音频；默认静音音频不会被调大',
            sysNum('keep.vol', S.keep.vol, 0, 100) + '<em>%</em>', true) +
          line('当前策略', '<span data-keep-mode-text>' + keepModeDesc() + '</span>',
            '<span class="rp-badge" data-sys-badge="keepmode">' + keepModeName() + '</span>') +
          '<div class="rp-seg" data-sys-seg="keep.mode">' +
            '<button type="button" data-v="auto"' + (S.keep.mode === 'auto' ? ' class="on"' : '') + '>自动</button>' +
            '<button type="button" data-v="mix"' + (S.keep.mode !== 'bg' && S.keep.mode !== 'auto' ? ' class="on"' : '') + '>混音优先</button>' +
            '<button type="button" data-v="bg"' + (S.keep.mode === 'bg' ? ' class="on"' : '') + '>后台优先</button>' +
          '</div>' +
          line('当前状态', S.keep.on
            ? (st.hidden ? (st.autoBg ? '后台（自动已切后台优先）' : '已切到后台')
              : (st.fgSilent ? '前台省电待命（切后台自动起播）' : '前台（保持音频通道）'))
            : '后台保活未开启',
            '<span class="rp-badge">' + (S.keep.on ? (st.audio ? '播放中' : (st.fgSilent ? '省电待命' : '待命')) : '未开启') + '</span>') +
          line('本次保活', '本次开启后检测到保活音频仍在运行的时间；页面被系统挂起、冻结、杀掉或前台省电待命期间不计入',
            '<span class="rp-badge" data-keep-elapsed>' + (keepElapsed() || '—') + '</span>') +
          line('安装为应用', '从主屏幕 / 独立窗口打开，后台存活与通知通道更稳',
            '<span class="rp-badge">' + (isStandalone() ? '已安装' : '未安装') + '</span>', true) +
          '<p class="rp-hint" data-pwa-hint>' + esc(pwaInstallHintText()) + '</p>' +
          '<p class="rp-hint" data-keep-advice' + (keepAdviceText() ? '' : ' hidden') + '>' + esc(keepAdviceText()) + '</p>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="keep-test">立即检查</button>' +
          '<button class="id-btn ghost" type="button" data-sys-act="keep-upload">上传保活音频</button>' +
          (S.keep.custom ? '<button class="id-btn ghost" type="button" data-sys-act="keep-clear">用回静音</button>' : '') +
          '</div>' +
          '<p class="rp-hint" data-keep-fail-hint hidden>后台优先的 &lt;audio&gt; 起播被浏览器自动播放策略拦下，已退回混音兜底；点一下页面就能恢复后台优先。</p>' +
          '<input type="file" accept="audio/*" data-keep-file class="x-file-off" tabindex="-1" aria-hidden="true">')) +
      group('g-keep-day', '02', '今日统计',
        card('今日保活', null, null,
          line('今日保活',
            '只统计当天保活音频真正在运行的时间段（桌面纯前台省电待命不计）；按后台 / 前台与策略分项，跨午夜按自然日拆分；挂起 / 冻结 / 关闭后另起一段',
            '<span class="rp-badge" data-keep-today>' + esc(keepTodayBadge()) + '</span>') +
          '<div class="keep-tl-wrap" data-keep-timeline>' + keepTimelineHtml(Date.now()) + '</div>' +
          '<p class="rp-hint">时间轴与列表可以逐段查看，长按某一段可看完整秒数和策略；明细只保留今天和昨天，页面只聚焦今天的统计与时段。</p>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="keep-copy-today">复制今日统计</button>' +
          '<button class="id-btn ghost" type="button" data-sys-act="keep-reset-today">清零今日统计</button></div>')) +
      group('g-keep-help', '03', '说明',
        card('模式与设备限制', null, null,
          '<p class="rp-hint">混音优先：默认，不抢其他 App 的音频焦点，可边保活边播视频；iPhone 锁屏后 WebAudio 可能被系统挂起。后台优先：使用 playback 音频会话和媒体卡，锁屏后更稳，但会暂停其他 App 的视频 / 音乐。自动：平时混音优先，后台被系统挂起时临时切到后台优先，回到前台再降回混音优先。自定义音频在三种模式下都会占用手机音频通道。</p>' +
          '<div class="rp-note">' +
            '<b>关于保活时间与设备限制</b>' +
            '<p>「本次保活」只累计本次开启后检测到保活音频仍在运行的时间；手机或浏览器把页面挂起、冻结、杀掉，或者音频通道被系统收回时，那段时间不会计入；重新打开页面后会接着之前已确认的时间继续累计，关闭保活再打开则重新计时。</p>' +
            '<p>「今日保活」按本机时钟记录当天真实在跑的保活时段（如 10:20–12:35），并可查看后台 / 前台拆分、最长连续、连续段与中断次数；下方时间轴与列表可以逐段查看，长按某一段可看完整秒数和策略；跨午夜会自动拆到两天并提示统计已重置；关闭保活、页面被冻结 / 关闭或系统挂起时当前时段封口并记下中断原因，恢复后再另起一段。明细只保留今天和昨天，页面只聚焦今天的统计与时段。</p>' +
            '<p><b>后台保活没有固定的最长时限</b>：只要系统不中断、页面和音频一直在跑，就会一直累计下去（不设上限，也不会到点自动关闭）。桌面端浏览器标签开着通常可以持续很久；手机端能撑多久取决于系统与浏览器是否在锁屏 / 切后台 / 省电模式下挂起或回收页面，可能几分钟、几小时，也可能撑到关屏结束，这不是代码能设定的固定值。</p>' +
            '<p>桌面端页面在前台时采用「省电待命」：只保留音频解锁，不持续播放保活音频，因此「本次保活」和「今日保活」在纯前台期间都会暂停计时；切到后台后会自动起播并继续累计。手机端为避免切后台时无手势起播被系统拦截，前台也会持续保持保活音频（音量归零），切后台无需重新起播。</p>' +
            '<p>手机系统（iOS / Android）和浏览器为了省电，会在锁屏、切到后台、开启省电模式或内存不足时限制网页后台运行，甚至直接回收页面进程。这是设备和浏览器的限制，网页无法绕过；被截断期间音频会停止，保活时间不再增长，TA 也不会在后台继续生成新消息，直到重新打开页面才恢复。</p>' +
          '</div>')) +
    '</div>';
    bindSysTabs(root, tabs, keepTab, function (k) { keepTab = k; });
    const tlBox = root.querySelector('[data-keep-timeline]');
    if (tlBox) tlBox.__yanioKeepSig = keepTimelineSig();
    const file = root.querySelector('[data-keep-file]');
    if (file) file.addEventListener('change', function () {
      const f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      if (f.size > 6 * 1024 * 1024) { toast('音频太大了，换一个 6MB 以内的'); return; }
      const reader = new FileReader();
      reader.onload = function () {
        const M = media();
        if (!M) { toast('本机存储不可用'); return; }
        M.put('keep-' + Date.now(), String(reader.result || '')).then(function (ref) {
          const old = S.keep.custom;
          kaDropAudio();
          S.keep.custom = ref;
          if (old && old !== ref && M.remove) {
            try { M.remove(M.nameFrom ? M.nameFrom(old) : old); } catch (e) {}
          }
          saveNow();
          if (S.keep.on) kaSync();
          paintGrid();
          if (!root.isConnected) return;
          rerender(el, buildKeep);
          toast('已换成自定义保活音频');
        }, function () { toast('这段音频存不下，换短一点的'); });
      };
      reader.onerror = function () { toast('这个音频文件读不出来'); };
      reader.readAsDataURL(f);
    });
    let keepPressTimer = 0, keepPressRow = null, keepPressX = 0, keepPressY = 0;
    const cancelKeepPress = function () {
      if (keepPressTimer) { clearTimeout(keepPressTimer); keepPressTimer = 0; }
      keepPressRow = null;
    };
    root.addEventListener('pointerdown', function (e) {
      const row = e.target && e.target.closest ? e.target.closest('.keep-tl-row') : null;
      if (!row || !root.contains(row)) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      cancelKeepPress();
      keepPressRow = row;
      keepPressX = e.clientX;
      keepPressY = e.clientY;
      keepPressTimer = setTimeout(function () {
        keepPressTimer = 0;
        if (!root.contains(row)) return;
        const s0 = Number(row.dataset.s) || 0;
        const isLive = row.classList.contains('live');
        const e0 = isLive ? Date.now() : (Number(row.dataset.e) || Date.now());
        toast(keepSegDetail({ s: s0, e: e0, b: row.dataset.b === '1' ? 1 : 0, m: row.dataset.m || 'mix' }, false) + (isLive ? '（进行中）' : ''));
      }, 550);
    });
    root.addEventListener('pointermove', function (e) {
      if (!keepPressRow) return;
      if (Math.abs(e.clientX - keepPressX) > 10 || Math.abs(e.clientY - keepPressY) > 10) cancelKeepPress();
    }, { passive: true });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      root.addEventListener(ev, cancelKeepPress, { passive: true });
    });
    mount(root, function (act) {
      if (act === 'keep-test') {
        if (S.keep.on) kaSync();
        const s = keepState();
        paintKeepPanel(root);
        if (!S.keep.on) toast('后台保活未开启，请先打开开关');
        else if (s.fgSilent) toast('前台省电待命 · 切到后台后自动开始播放');
        else toast(s.audio ? '保活正常 · 音频在播' : '保活已就绪 · 点一下页面或切到后台后开始播放');
        paintGrid();
      }
      if (act === 'keep-copy-today') {
        copyPlainText(keepTodayReport(), function (ok) {
          toast(ok ? '已复制今日保活统计' : '复制失败，请换浏览器再试');
        });
      }
      if (act === 'keep-reset-today') {
        keepResetToday();
        paintKeepPanel(root);
        paintGrid();
        toast('已清零今日保活统计（保活开关与本次计时不变）');
      }
      if (act === 'keep-upload' && file) file.click();
      if (act === 'keep-clear') {
        const old = S.keep.custom;
        S.keep.custom = '';
        kaDropAudio();
        saveNow();
        if (old) { try { const M = media(); if (M && M.remove) M.remove(M.nameFrom ? M.nameFrom(old) : old); } catch (e) {} }
        if (S.keep.on) kaSync();
        rerender(el, buildKeep);
        paintGrid();
        toast('已用回默认静音音频');
      }
    });
    if (keepTicker) clearInterval(keepTicker);
    keepTicker = setInterval(function () {
      if (!document.contains(root)) { clearInterval(keepTicker); keepTicker = null; return; }
      paintKeepPanel(root);
    }, 1000);
  }

  /* ---------------- 04 通知弹窗 ---------------- */
  let notifyTab = 'check';
  function buildNotify(el) {
    const root = page(el);
    const tabs = [
      ['check', '检查', '通知检查', ['g-notify-check']],
      ['fg', '前台', '前台弹窗', ['g-notify-fg']],
      ['bg', '后台', '后台通知', ['g-notify-bg']],
      ['ev', '事件', '哪些事件', ['g-notify-ev']],
      ['test', '测试', '通知测试', ['g-notify-test']]
    ];
    const prof = deviceProfile();
    const adaptSteps = deviceAdaptSteps(prof);
    const adaptNote = '<div class="rp-note" data-device-steps><b>本机适配建议 · ' + esc(prof.label) + '</b>' +
      adaptSteps.map(function (s) { return '<p>' + esc(s) + '</p>'; }).join('') + '</div>';
    const recommendKeep = prof.keepModeRecommended === 'auto'
      ? (isPhoneUA() ? '自动（手机端持续保持后台音频，切后台无需重新起播）' : '自动（平时混音，后台被挂起时临时切后台优先）')
      : '混音优先（桌面后台 AudioContext 持续运行）';
    const probeRow = line('通知实测',
      lastNotifyProbe
        ? ((lastNotifyProbe.ok ? '上次测试成功' : '上次测试失败') +
          (lastNotifyProbe.via ? ' · ' + lastNotifyProbe.via : '') +
          ' · ' + new Date(lastNotifyProbe.at).toLocaleTimeString('zh-CN'))
        : '尚未实测，可点下方「后台通知测试」确认本机能否弹系统通知',
      lastNotifyProbe && lastNotifyProbe.ok
        ? '<span class="rp-badge">已实测可用</span>'
        : '<span class="rp-badge">未测 / 失败</span>', true);
    const probeWarn = lastNotifyProbe && !lastNotifyProbe.ok
      ? '<div class="rp-note"><b>上次通知实测失败</b><p>请按上面的本机适配建议检查系统通知权限 / 浏览器网站设置 / 电池优化，或换系统浏览器 / 添加到主屏幕后再点「后台通知测试」。</p></div>'
      : '';
    const suppressText = lastNotifySuppress
      ? (lastNotifySuppress.reason +
        (lastNotifySuppress.detail ? ' · ' + lastNotifySuppress.detail : '') +
        ' · ' + new Date(lastNotifySuppress.at).toLocaleTimeString('zh-CN'))
      : '暂无未弹记录（或最近一次已成功发送）';
    const suppressRow = line('上次未弹原因',
      '<span data-notify-why>' + esc(suppressText) + '</span>',
      lastNotifySuppress && Date.now() - lastNotifySuppress.at < 10 * 60 * 1000
        ? '<span class="rp-badge">最近拦截</span>'
        : '<span class="rp-badge">正常</span>', true);
    const checkGroup = group('g-notify-check', '00', '通知检查',
      card('本机通知检查清单', { key: 'check', text: notifyHealthIssues().length ? (notifyHealthIssues().length + ' 项待处理') : '全部正常' }, null,
        '<div class="diag-checks hk-list">' + notifyChecklistHtml() + '</div>' +
        '<div class="id-acts">' +
          ((('Notification' in window) && Notification.permission !== 'granted' && !deviceHardBlock(prof))
            ? '<button class="id-btn" type="button" data-sys-act="perm">申请通知权限</button>' : '') +
          ((isPhoneUA() && !S.keep.on) ? '<button class="id-btn" type="button" data-sys-act="notify-keep">开启后台保活</button>' : '') +
          '<button class="id-btn ghost" type="button" data-sys-act="notify-test-bg">后台通知测试 / 强制尝试</button>' +
        '</div>' +
        '<p class="rp-hint">首页顶栏的「通知检查」胶囊和这里同步；处理完权限 / 保活 / 浏览器环境后自动变为全部正常。</p>'));
    const keepRow = isPhoneUA()
      ? line('后台保活',
          S.keep.on ? '已开启（尽量保持页面活跃；系统省电或内存不足时仍可能被截断，这是设备限制）' : '未开启（手机锁屏后通常需要它才能继续收消息）',
          S.keep.on ? '<span class="rp-badge">已开启</span>'
            : '<button class="id-btn" type="button" data-sys-act="notify-keep">开启保活</button>', true)
      : '';
    root.innerHTML = '<div class="rp-sec yg-sec">' +
      hero('NOTIFY', '通知弹窗', '前台在桌面顶部弹横幅；切到后台或锁屏后改走系统通知。两边可以分开开关，免打扰期间一律不弹。') +
      Y.util.tabBarHtml(tabs, notifyTab) +
      checkGroup +
      group('g-notify-fg', '01', '前台弹窗',
        card('桌面前台弹窗', { key: 'fg', text: notifyFgText() }, 'notify.banner',
          line('提示音', '聊天 / 短信 / 动态私信 / 动态互动各有各的声音，在音效设置里分开调',
            '<button class="id-btn ghost" type="button" data-sys-act="sound-open">音效设置</button>') +
          line('横幅停留', '秒', sysNum('notify.dur', S.notify.dur, 2, 12) + '<em>秒</em>', true) +
          '<p class="rp-hint">页面亮着、人还在别处时用这一条；正在聊天页里看时不重复弹。默认开启。</p>')) +
      group('g-notify-bg', '02', '后台通知',
        card('后台系统通知', { key: 'bg', text: notifyBgText() }, 'notify.on',
          line('通知权限', permText(), '<button class="id-btn ghost" type="button" data-sys-act="perm">申请权限</button>', true) +
          line('后台通道', '<span data-sw-channel>' + esc(swChannelText()) + '</span>', '<span class="rp-badge">Service Worker</span>', true) +
          line('设备 / 浏览器', prof.label, '<span class="rp-badge">' + esc(deviceStatusShort(prof)) + '</span>', true) +
          '<p class="rp-hint" data-device-caps>' + esc(deviceCapabilityText(prof)) + '</p>' +
          line('推荐保活策略', recommendKeep,
            (S.keep.mode === prof.keepModeRecommended
              ? '<span class="rp-badge">已使用</span>'
              : '<button class="id-btn ghost" type="button" data-sys-act="keep-adapt">使用推荐</button>'), true) +
          probeRow +
          suppressRow +
          line('失焦也算后台', '桌面窗口只是被别的窗口挡住、或切到别的应用时，也改走系统通知', sysSw('notify.unfocused', S.notify.unfocused)) +
          keepRow +
          line('安装为应用', '从主屏幕 / 独立窗口打开，后台存活、系统通知与应用角标更稳',
            '<span class="rp-badge">' + (prof.standalone ? '已安装' : '未安装') + '</span>', true) +
          '<p class="rp-hint" data-pwa-hint>' + esc(pwaInstallHintText()) + '</p>' +
          '<p class="rp-hint" data-notify-hint>' + esc(notifyHintText()) + '</p>' +
          adaptNote +
          probeWarn +
          '<div class="id-acts"><button class="id-btn ghost" type="button" data-sys-act="device-refresh">重新检测设备 / 浏览器</button></div>' +
          '<div class="rp-note">' +
            '<b>关于后台通知与设备限制</b>' +
            '<p>后台通知依赖页面在后台仍能运行：TA 的新消息由页面在本地生成，再通过系统通知弹出来；这是纯本地站点，没有服务器推送，所以页面被彻底回收后就不会弹出。</p>' +
            '<p>手机和浏览器为了省电，会在锁屏、切后台、开启省电模式或内存不足时挂起、冻结或杀掉网页。这是设备和浏览器的限制，网页无法绕过。</p>' +
            '<p>即使开了「后台保活」，也<b>不保证一直不被中断</b>。一旦后台保活被系统截断，页面就无法在后台生成消息并调用系统通知弹窗——<b>这不是网站开关或权限失效，而是设备与浏览器的限制</b>。重新打开页面后页面会恢复运行，但被截断期间错过的后台通知无法补弹。</p>' +
          '</div>')) +
      group('g-notify-ev', '03', '哪些事件',
        card('事件', null, null,
          line('聊天消息', 'TA 发来的新消息', sysSw('notify.msg', S.notify.msg)) +
          line('动态', 'TA 发圈 / 点赞 / 评论', sysSw('notify.social', S.notify.social)) +
          line('来电', 'TA 打来语音 / 视频通话', sysSw('notify.call', S.notify.call)) +
          '<p class="rp-hint">触碰、雪迹、状态变化共用「聊天消息 / 动态」开关。</p>')) +
      group('g-notify-test', '04', '测试',
        card('通知测试', null, null,
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="notify-test">前台横幅测试</button>' +
          '<button class="id-btn ghost" type="button" data-sys-act="notify-test-bg">后台通知测试 / 强制尝试</button></div>' +
          '<p class="rp-hint">后台测试会先发一条系统通知，再在切到后台 / 锁屏时补发一条后台通知；不用抢时间，切出去就会弹。应用内浏览器 / WebView 等受限环境也会强制尝试一次，结果写入「通知实测」和诊断。只看通知栏小图标不算，要看屏幕上方弹窗。</p>')) +
    '</div>';
    bindSysTabs(root, tabs, notifyTab, function (k) { notifyTab = k; });
    mount(root, function (act) {
      if (act === 'sound-open') { H.openApp('sound'); return; }
      if (act === 'perm') {
        const pr = deviceProfile();
        if (deviceHardBlock(pr)) { toast(deviceStatusHint(pr), 4500); return; }
        requestPersistStorage();
        requestNotify().then(function (res) {
          if (res === 'granted' || res === 'denied') { S.notify.asked = true; saveNow(); }
          ensureSW();
          syncSys(root);
          paintGrid();
          announceNotifyHealth();
          if (res === 'granted') showKeepGuide();
          if (!root.isConnected) return;
          rerender(el, buildNotify);
          toast('系统通知权限：' + permText());
        });
      }
      if (act === 'keep-adapt') {
        S.keep.mode = prof.keepModeRecommended;
        S.keep.modeSet = true;
        saveNow();
        if (S.keep.on) kaSync();
        paintGrid();
        rerender(el, buildNotify);
        toast('已切到推荐策略：' + (prof.keepModeRecommended === 'auto' ? '自动' : '混音优先'));
      }
      if (act === 'device-refresh') {
        refreshDeviceProfile();
        rerender(el, buildNotify);
        paintGrid();
        toast('已重新检测本机设备与浏览器');
      }
      if (act === 'notify-keep') {
        if (!S.keep.on) keepToggle(true);
        paintGrid();
        rerender(el, buildNotify);
        toast('已开启后台保活，锁屏后也能收通知');
      }
      if (act === 'notify-test') {
        const pr = deviceProfile();
        const showFg = function () {
          syncSys(root);
          paintGrid();
          if (S.notify.banner) showBanner('yanio', '通知测试 · 桌面前台横幅也能看到。');
          else toast('前台弹窗是关的，先打开「桌面前台弹窗」');
        };
        if (pr.status !== 'ok') { showFg(); return; }
        requestNotify().then(function (res) {
          if (res === 'granted' || res === 'denied') { S.notify.asked = true; saveNow(); }
          showFg();
        });
      }
      if (act === 'notify-test-bg') {
        if (!S.notify.on) { toast('先打开「后台系统通知」开关'); return; }
        const pr = deviceProfile();
        if (deviceHardBlock(pr)) { toast(deviceStatusHint(pr), 4500); return; }
        requestNotify().then(function (res) {
          if (res === 'granted' || res === 'denied') { S.notify.asked = true; saveNow(); }
          syncSys(root);
          paintGrid();
          if (res !== 'granted') { toast('系统通知权限没开，先在浏览器里允许通知'); return; }
          ensureSW().then(function (reg) {
            if (!reg) { toast('后台通知通道没就绪，刷新后再试'); return; }
            bgTestPending = true;
            bgTestSince = Date.now();
            /* 备用兜底：万一后台没触发 visibilitychange，12 秒后再检查；
               人在前台就一直顺延，避免前台硬塞一条重复测试通知；超过 60 秒自动作废 */
            const bgTestFallback = function () {
              bgTestTimer = null;
              if (!bgTestPending) return;
              if (bgActive()) { fireBgTestNow(); return; }
              if (Date.now() - bgTestSince > 60000) { bgTestPending = false; bgTestSince = 0; return; }
              bgTestTimer = setTimeout(bgTestFallback, 12000);
            };
            if (bgTestTimer) clearTimeout(bgTestTimer);
            bgTestTimer = setTimeout(bgTestFallback, 12000);
            /* 先立刻发一条验证权限与系统通道，再等切后台发第二条 */
            systemNotify('yanio · 通知测试', '系统通知通道是通的；切到后台或锁屏后会再弹一条后台通知。', 'yanio-test-now', { force: true, probe: true }).then(function (ok) {
              if (!root.isConnected) { announceNotifyHealth(); return; }
              if (!ok) toast('系统通知没发出去，检查通知权限或系统通知开关');
              else { try { rerender(el, buildNotify); paintGrid(); } catch (e) {} }
              announceNotifyHealth();
            });
            if (document.hidden) fireBgTestNow();
            else toast('先发了一条系统通知，切到后台或锁屏还会再弹一条');
          });
        });
      }
    });
    /* 进页时再确认一次通道：SW 刚注册完也能把「准备中」刷成「已就绪」 */
    ensureSW().then(function () { syncSys(root); paintGrid(); });
  }

  /* ---------------- 05 MiniMax 语音 ----------------
     只留「填 Key」这条主路：音色、模型都不再摆一排预设按钮。
     音色留空走官方默认；要用自己克隆的音色才填 voice_id / 点「读取我的音色」。 */
  let mmVoiceNote = '', mmModelNote = '';
  let mmVoiceCidSel = '';
  window.addEventListener('yanio:contact-switched', function () { mmVoiceCidSel = ''; });
  function mmVoiceContacts() {
    try {
      const C = contactsLink();
      if (C && typeof C.list === 'function') return C.list() || [];
    } catch (e) {}
    return [];
  }
  function mmVoiceTargetCid(list) {
    const arr = list || mmVoiceContacts();
    if (arr.length) {
      if (mmVoiceCidSel && arr.some(function (c) { return c && c.id === mmVoiceCidSel; })) return mmVoiceCidSel;
      try {
        const C = contactsLink();
        const cur = C && typeof C.activeId === 'function' ? String(C.activeId() || '') : '';
        if (cur && arr.some(function (c) { return c && c.id === cur; })) return cur;
      } catch (e) {}
      if (arr[0] && arr[0].id) return arr[0].id;
    }
    try {
      const C = contactsLink();
      if (C && typeof C.activeId === 'function') return String(C.activeId() || '') || 'ta';
    } catch (e) {}
    return 'ta';
  }
  function mmVoiceHasOverride(cid) {
    return !!(cid && cid !== 'ta' && S.voice.byContact && typeof S.voice.byContact === 'object' &&
      S.voice.byContact[cid] && typeof S.voice.byContact[cid] === 'object');
  }
  function mmSetVoiceField(cid, field, val) {
    const allowed = ['voice', 'speed', 'pitch', 'q', 'emotion', 'emo'];
    if (allowed.indexOf(field) < 0) return;
    if (!cid || cid === 'ta') {
      if (field === 'voice') S.voice.voice = String(val == null ? '' : val);
      else if (field === 'speed') S.voice.speed = dec(val, DEF.voice.speed, 0.5, 2);
      else if (field === 'pitch') S.voice.pitch = num(val, DEF.voice.pitch, -12, 12);
      else if (field === 'q') S.voice.q = val === 'lite' ? 'lite' : 'hd';
      else if (field === 'emotion') S.voice.emotion = !!val;
      else if (field === 'emo') S.voice.emo = MM_EMOS.some(function (x) { return x[0] === val; }) ? val : DEF.voice.emo;
      return;
    }
    if (!S.voice.byContact || typeof S.voice.byContact !== 'object') S.voice.byContact = {};
    let ent = S.voice.byContact[cid];
    if (!ent || typeof ent !== 'object') ent = S.voice.byContact[cid] = {};
    if (field === 'voice') ent.voice = String(val == null ? '' : val);
    else if (field === 'speed') ent.speed = dec(val, DEF.voice.speed, 0.5, 2);
    else if (field === 'pitch') ent.pitch = num(val, DEF.voice.pitch, -12, 12);
    else if (field === 'q') ent.q = val === 'lite' ? 'lite' : 'hd';
    else if (field === 'emotion') ent.emotion = !!val;
    else if (field === 'emo') ent.emo = MM_EMOS.some(function (x) { return x[0] === val; }) ? val : DEF.voice.emo;
    S.voice.byContact[cid] = ent;
  }
  let voiceTab = 'acct';
  function buildVoice(el) {
    const root = page(el);
    const tabs = [
      ['acct', '账号', '账号', ['g-voice']],
      ['model', '音色', '音色与微调', ['g-voice-model']],
      ['test', '试听', '试听', ['g-voice-test']],
      ['adv', '高级', '高级', ['g-voice-adv']]
    ];
    const vContacts = mmVoiceContacts();
    const vcid = mmVoiceTargetCid(vContacts);
    mmVoiceCidSel = vcid;
    const vcfg = mmVoiceCfg(vcid);
    const vContact = vContacts.filter(function (c) { return c && c.id === vcid; })[0] || null;
    const vContactName = vContact ? (String(vContact.name || '').trim() || vcid) : (vcid === 'ta' ? '默认联系人' : vcid);
    const speedVal = Number(vcfg.speed) || 1;
    const volVal = Number(S.voice.vol == null ? 100 : Number(S.voice.vol));
    const fmtSpeed = function (v) { return (Math.round(Number(v) * 100) / 100).toString() + '×'; };
    const owned = (S.voice.voices && S.voice.voices.length)
      ? '<div class="rp-syms" style="margin-top:8px">' + S.voice.voices.map(function (v) {
          return '<button type="button" data-sys-act="pickvoice:' + esc(v.id) + '">' + esc(v.name || v.id) + '</button>';
        }).join('') + '</div>'
      : '';
    const modelList = [];
    const addModel = function (m) {
      const x = String(m || '').trim();
      if (x && modelList.indexOf(x) < 0) modelList.push(x);
    };
    (S.voice.models || []).forEach(addModel);
    MM_TRY.forEach(addModel);
    if (String(S.voice.model || '').trim()) addModel(S.voice.model);
    const modelChips = '<div class="rp-syms" data-mm-models style="margin-top:8px">' + modelList.map(function (m) {
      const on = String(S.voice.model || '').trim() === m;
      return '<button type="button"' + (on ? ' class="on"' : '') + ' data-sys-act="pickmodel:' + esc(m) + '">' + esc(m) + '</button>';
    }).join('') + '</div>';
    const qSeg = [['hd', '高清'], ['lite', '省流']].map(function (x) {
      return '<button type="button"' + (vcfg.q === x[0] ? ' class="on"' : '') + ' data-sys-act="vcq:' + x[0] + '">' + x[1] + '</button>';
    }).join('');
    const emoSeg = MM_EMOS.map(function (x) {
      return '<button type="button"' + (vcfg.emo === x[0] ? ' class="on"' : '') + ' data-sys-act="vcemo:' + x[0] + '">' + x[1] + '</button>';
    }).join('');
    const pitch = Number(vcfg.pitch) || 0;
    const pitchTxt = (pitch > 0 ? '+' : '') + pitch;
    const hasVo = mmVoiceHasOverride(vcid);
    const vcHintText = function () {
      if (vcid === 'ta') return '默认联系人使用全局音色；其他联系人各自独立，默认官方默认音色，互不影响。';
      return mmVoiceHasOverride(vcid)
        ? ('「' + vContactName + '」正在使用单独音色 / 参数，只影响与 TA 相关的朗读。')
        : ('「' + vContactName + '」当前使用官方默认音色；改动任意一项就会为 TA 单独保存。');
    };
    const contactChips = vContacts.length > 1 ? vContacts.map(function (c) {
      const nm = (c && (c.name || c.id)) || '联系人';
      return '<button type="button" class="set-contact-chip' + (c.id === vcid ? ' on' : '') +
        '" data-sys-act="vc-cid:' + esc(c.id) + '">' + esc(nm) + '</button>';
    }).join('') : '';
    const contactBar = contactChips
      ? '<div class="set-contact-bar"><span class="set-contact-k">正在设置音色</span><div class="set-contact-chips">' + contactChips + '</div></div>'
      : '';
    const emoSwitch = '<button type="button" class="rp-switch' + (vcfg.emotion ? ' on' : '') +
      '" role="switch" aria-checked="' + (vcfg.emotion ? 'true' : 'false') +
      '" data-sys-act="vctg:emotion"><i></i></button>';
    const resetBtn = '<button class="id-btn ghost" type="button" data-sys-act="vc-reset" data-vc-reset' +
      (hasVo ? '' : ' style="display:none"') + '>恢复默认音色</button>';
    const noteText = mmVoiceNote || 'Key 只在本机；合成失败时会显示官方返回的原因。';
    const modelNote = mmModelNote || '内置官方在售的语音模型已铺在下面；点一枚优先使用，留空则自动轮询。官方名单接口若返回对话模型，会自动筛掉。';
    root.innerHTML = '<div class="rp-sec yg-sec">' +
      hero('VOICE', 'MiniMax 语音', '填一个 Key 就能用：浏览器直连 MiniMax 官方 t2a_v2。音色按联系人分开存：上方切换联系人，各自设置 voice_id / 语速 / 音高 / 情绪。Key 只存在本机；点读一句会把这句话的文字发给 MiniMax 合成。') +
      Y.util.tabBarHtml(tabs, voiceTab) +
      group('g-voice', '01', '账号',
        card('MiniMax 语音', { key: 'mm', text: badgeText('mm') }, 'voice.on',
          '<label class="id-field"><span>API Key<small>只存在本机，不上传</small></span>' +
          '<input class="id-input" type="search" data-mask autocomplete="off" data-sys-text="voice.key" value="' +
          esc(S.voice.key) + '" placeholder="粘贴 Key"></label>' +
          '<p class="rp-hint">只填 Key 就能朗读，音色不用挑。</p>' +
          '<div class="id-field" style="margin-top:12px"><span>消息旁常驻播放键<small>TA 的文字消息气泡右下角常驻一枚矢量播放 / 停止键；关掉后仍可长按消息 → 朗读</small></span>' +
          '<div style="display:flex;justify-content:flex-end">' + sysSw('voice.btn', S.voice.btn !== false) + '</div></div>' +
          '<div class="id-field" style="margin-top:12px"><span>自动预取最新一条<small>打开聊天 / TA 发来新消息时预先合成最新一条，点播放不用等；会多用一次额度</small></span>' +
          '<div style="display:flex;justify-content:flex-end">' + sysSw('voice.prefetch', S.voice.prefetch !== false) + '</div></div>' +
          '<div class="id-field" style="margin-top:12px"><span>播完自动接下一条<small>一条读完自动播下一条 TA 消息；点停止 / 切走即停</small></span>' +
          '<div style="display:flex;justify-content:flex-end">' + sysSw('voice.autoplay', !!S.voice.autoplay) + '</div></div>' +
          '<div class="id-field" style="margin-top:12px"><span>朗读我发的消息<small>默认只读 TA 的消息；打开后我发的文字气泡也有播放键</small></span>' +
          '<div style="display:flex;justify-content:flex-end">' + sysSw('voice.readMine', !!S.voice.readMine) + '</div></div>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="voice-play">念一句听听</button>' +
          '<button class="id-btn ghost" type="button" data-sys-act="voice-clear">清空 Key</button></div>')) +
      group('g-voice-model', '02', '音色与微调',
        contactBar +
        card('音色' + (vContacts.length > 1 ? ' · ' + esc(vContactName) : ''), null, null,
          '<p class="rp-hint" data-vc-state>' + esc(vcHintText()) + '</p>' +
          '<label class="id-field"><span>voice_id<small>留空＝官方默认 ' + MM_DEF_VOICE + '；只有自己克隆 / 购买的音色才要填</small></span>' +
          '<input class="id-input" type="search" autocomplete="off" data-vc-text="voice" value="' +
          esc(vcfg.voice) + '" placeholder="留空即可"></label>' +
          owned +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="mm-voices">读取我的音色</button>' + resetBtn + '</div>' +
          '<div class="id-field" style="margin-top:12px"><span>音质<small>高清多留共鸣与齿音；省流更快、更省额度</small></span>' +
          '<div class="rp-seg">' + qSeg + '</div></div>' +
          '<div class="id-field" style="margin-top:12px"><span>语速<small>0.5×–2.0×，默认 1.0×</small></span>' +
          '<div class="mm-slider"><input type="range" min="0.5" max="2" step="0.05" value="' + esc(String(speedVal)) +
          '" data-vc-range="speed" aria-label="语速"><em data-mm-speed>' + fmtSpeed(speedVal) + '</em></div></div>' +
          '<div class="id-field" style="margin-top:12px"><span>音量<small>只影响本机朗读播放，不重新合成、不扣额度</small></span>' +
          '<div class="mm-slider"><input type="range" min="0" max="100" step="1" value="' + esc(String(volVal)) +
          '" data-mm-range="voice.vol" aria-label="朗读音量"><em data-mm-vol>' + Math.round(volVal) + '%</em></div></div>' +
          '<div class="id-field" style="margin-top:12px"><span>音高<small>−12 ~ +12 半音；比原声沉就往上调，点中间数字归零</small></span>' +
          '<div class="rp-seg"><button type="button" data-sys-act="mmpitch:-1" aria-label="降半音">−</button>' +
          '<button type="button" data-sys-act="mmpitch:0" data-mm-pitch>' + pitchTxt + '</button>' +
          '<button type="button" data-sys-act="mmpitch:+1" aria-label="升半音">+</button></div></div>' +
          '<div class="id-field" style="margin-top:12px"><span>情绪<small>关掉最贴原音色；开着会改写语气</small></span>' +
          '<div style="display:flex;justify-content:flex-end">' + emoSwitch + '</div></div>' +
          '<div class="id-field" style="margin-top:12px"><span>情绪方式<small>开关打开、且模型是 2.8 才生效；自动档会认否定句</small></span>' +
          '<div class="rp-syms">' + emoSeg + '</div></div>' +
          '<p class="rp-hint">想更像 voice_id：音质高清、音高 0、语速 1、情绪关掉。默认联系人用全局设置；其他联系人的 voice_id / 语速 / 音高 / 音质 / 情绪各自独立，没设过就走官方默认音色，不会沿用第一位联系人的音色；朗读时按当前联系人生效。音量与 Key 全局共用。</p>')) +
      group('g-voice-test', '03', '试听',
        card('念一句', null, null,
          '<textarea class="id-input" rows="3" data-sys-text="voice.test" placeholder="我在。今天也想和你说一会儿话。">' +
          '我在。今天也想和你说一会儿话。</textarea>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="voice-play">朗读这句</button>' +
          '<button class="id-btn ghost" type="button" data-sys-act="voice-stop">停止</button></div>' +
          '<p class="rp-hint" data-mm-note>' + esc(noteText) + '</p>')) +
      group('g-voice-adv', '04', '高级',
        card('模型', null, null,
          '<label class="id-field"><span>模型<small>留空＝自动轮询官方模型；填了就优先用这一枚（失败自动回退）</small></span>' +
          '<input class="id-input" type="search" autocomplete="off" data-sys-text="voice.model" value="' +
          esc(S.voice.model) + '" placeholder="留空即可"></label>' +
          modelChips +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="mm-models">拉取可用模型</button></div>' +
          '<p class="rp-hint" data-mm-model-note>' + esc(modelNote) + '</p>') +
        card('老控制台 / 自建地址', null, null,
          '<label class="id-field"><span>GroupId<small>只有老控制台 Key 才要，新版平台留空</small></span>' +
          '<input class="id-input" type="search" autocomplete="off" data-sys-text="voice.group" value="' +
          esc(S.voice.group) + '" placeholder="留空即可"></label>' +
          '<label class="id-field" style="margin-top:11px"><span>接口地址<small>留空＝自动轮询官方地址</small></span>' +
          '<input class="id-input" type="search" autocomplete="off" data-sys-text="voice.host" value="' +
          esc(S.voice.host) + '" placeholder="https://api.minimaxi.com"></label>' +
          '<p class="rp-hint">这几项留空就是最省事的用法；填错反而会连不上。</p>') +
        card('自定义读法', null, null,
          '<label class="id-field"><span>原文=读法<small>每行一条，只影响朗读不改消息；例：银行=银航</small></span>' +
          '<textarea class="id-input" rows="2" data-sys-text="voice.readMap" placeholder="银行=银航">' +
          esc(S.voice.readMap || '') + '</textarea></label>' +
          '<p class="rp-hint">清洗后的文字会按这里的替换送进 MiniMax；留空不启用。</p>') +
        card('语音缓存', null, null,
          '<p class="rp-hint" data-mm-cache>读取中…</p>' +
          '<div class="id-acts">' +
            '<button class="id-btn" type="button" data-sys-act="mm-dl-played">下载已播放</button>' +
            '<button class="id-btn" type="button" data-sys-act="mm-dl-all">下载全部</button>' +
            '<button class="id-btn ghost" type="button" data-sys-act="mm-cache-clear">清空语音缓存</button>' +
          '</div>' +
          '<p class="rp-hint">下载为 ZIP（只有一条时直接下 MP3），音频文件名就是朗读的文字内容；「已播放」只算点播过的，预取但没听的不算。同句同音色同参数第二次直接播缓存、不扣额度；最多 80 条 / 约 18MB，超出先丢最旧。</p>')) +
    '</div>';
    bindSysTabs(root, tabs, voiceTab, function (k) { voiceTab = k; });

    const updateVcHint = function () {
      const st = root.querySelector('[data-vc-state]');
      if (st) st.textContent = vcHintText();
      const rb = root.querySelector('[data-vc-reset]');
      if (rb) rb.style.display = mmVoiceHasOverride(vcid) ? '' : 'none';
    };
    root.querySelectorAll('[data-sys-text]').forEach(function (inp) {
      /* 输入即写入内存并防抖落盘：粘完 Key 直接返回关面板也不丢；失焦时再清洗 / 去空白 */
      inp.addEventListener('input', function () {
        const path = inp.dataset.sysText;
        if (path === 'voice.test') return;
        setP(path, inp.value);
        save();
      });
      inp.addEventListener('change', function () {
        const path = inp.dataset.sysText;
        if (path === 'voice.test') return;
        if (path === 'voice.key') { inp.value = mmCleanKey(inp.value); setP(path, inp.value); }
        else setP(path, inp.value.trim());
        saveNow();
        paintGrid();
        syncSys(root);
      });
    });
    root.querySelectorAll('[data-vc-text]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        mmSetVoiceField(vcid, inp.dataset.vcText, inp.value);
        save();
      });
      inp.addEventListener('change', function () {
        inp.value = inp.value.trim();
        mmSetVoiceField(vcid, inp.dataset.vcText, inp.value);
        saveNow();
        paintGrid();
        updateVcHint();
      });
    });
    root.querySelectorAll('[data-mm-range],[data-vc-range]').forEach(function (inp) {
      const vcField = inp.dataset.vcRange || '';
      const path = inp.dataset.mmRange || '';
      const apply = function (commit) {
        if (vcField) {
          const cur = Number(mmVoiceCfg(vcid)[vcField]);
          const raw = dec(inp.value, cur, Number(inp.min), Number(inp.max));
          const v = Math.round(raw * 100) / 100;
          mmSetVoiceField(vcid, vcField, v);
          const o = root.querySelector('[data-mm-speed]');
          if (o) o.textContent = fmtSpeed(v);
          if (commit) { saveNow(); paintGrid(); updateVcHint(); } else save();
          return;
        }
        const raw = dec(inp.value, getP(path), Number(inp.min), Number(inp.max));
        const v = path === 'voice.speed' ? Math.round(raw * 100) / 100 : Math.round(raw);
        setP(path, v);
        if (path === 'voice.speed') {
          const o = root.querySelector('[data-mm-speed]');
          if (o) o.textContent = fmtSpeed(v);
        } else {
          const o = root.querySelector('[data-mm-vol]');
          if (o) o.textContent = Math.round(v) + '%';
          if (mmAudio) { try { mmAudio.volume = Math.max(0, Math.min(1, Number(v) / 100)); } catch (e) {} }
        }
        if (commit) { saveNow(); paintGrid(); syncSys(root); } else save();
      };
      inp.addEventListener('input', function () { apply(false); });
      inp.addEventListener('change', function () { apply(true); });
    });

    function note(msg) {
      mmVoiceNote = String(msg || '');
      const n = root.querySelector('[data-mm-note]');
      if (n) n.textContent = msg;
    }
    const paintCache = function () {
      const elc = root.querySelector('[data-mm-cache]');
      if (!elc) return;
      mmCacheInfo().then(function (info) {
        if (!elc.isConnected) return;
        elc.textContent = info.n
          ? ('已缓存 ' + info.n + ' 条（已播放 ' + (info.played || 0) + ' 条）· ' + (info.bytes > 1048576 ? (info.bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(info.bytes / 1024)) + ' KB'))
          : '还没有缓存；朗读过的句子会自动存在这里。';
      });
    };
    paintCache();

    let mmDlBusy = false;
    mount(root, async function (act) {
      if (act.indexOf('vc-cid:') === 0) {
        saveNow();
        mmVoiceCidSel = act.slice(7);
        rerender(el, buildVoice);
        return;
      }
      if (act.indexOf('vcq:') === 0) {
        mmSetVoiceField(vcid, 'q', act.slice(4));
        saveNow();
        rerender(el, buildVoice);
        return;
      }
      if (act.indexOf('vcemo:') === 0) {
        mmSetVoiceField(vcid, 'emo', act.slice(6));
        saveNow();
        rerender(el, buildVoice);
        return;
      }
      if (act.indexOf('vctg:') === 0) {
        const fld = act.slice(5);
        if (fld === 'emotion') {
          mmSetVoiceField(vcid, 'emotion', !mmVoiceCfg(vcid).emotion);
          saveNow();
          rerender(el, buildVoice);
        }
        return;
      }
      if (act === 'vc-reset') {
        if (vcid !== 'ta' && S.voice.byContact && S.voice.byContact[vcid]) {
          delete S.voice.byContact[vcid];
          saveNow();
          rerender(el, buildVoice);
          toast('已恢复默认音色');
        }
        return;
      }
      if (act.indexOf('mmpitch:') === 0) {
        const d = act.slice(8);
        const cur = Number(mmVoiceCfg(vcid).pitch) || 0;
        const next = d === '0' ? 0 : Math.max(-12, Math.min(12, cur + (d === '+1' ? 1 : -1)));
        mmSetVoiceField(vcid, 'pitch', next);
        saveNow();
        const val = root.querySelector('[data-mm-pitch]');
        if (val) val.textContent = (next > 0 ? '+' : '') + next;
        updateVcHint();
        return;
      }
      if (act.indexOf('pickvoice:') === 0) {
        mmSetVoiceField(vcid, 'voice', act.slice(9));
        saveNow();
        rerender(el, buildVoice);
        return;
      }
      if (act.indexOf('pickmodel:') === 0) {
        S.voice.model = act.slice(10);
        saveNow();
        mmVoiceNote = S.voice.model ? ('已优先使用 ' + S.voice.model + '；换模型只影响之后新合成的句子。') : '';
        rerender(el, buildVoice);
        return;
      }
      if (act === 'voice-clear') {
        mmStop();
        mmRoute = null;
        try { sessionStorage.removeItem(MM_ROUTE_KEY); } catch (e) {}
        mmVoiceNote = '';
        S.voice.key = '';
        saveNow();
        paintGrid();
        rerender(el, buildVoice);
        toast('Key 已清空（语音缓存不受影响）');
        return;
      }
      if (act === 'voice-stop') { mmStop(); toast('已停止'); return; }
      if (act === 'voice-play') {
        const ta = root.querySelector('[data-sys-text="voice.test"]');
        const text = ta && ta.value.trim() ? ta.value.trim() : '我在。今天也想和你说一会儿话。';
        note('正在合成…');
        YanioSystem.mmTest(text, vcid).then(function (r) {
          const m = r && r.model ? ('（' + r.model + '）') : '';
          note(r.ok ? ('正在播放' + m + '。') : ('合成失败：' + r.msg));
        });
        return;
      }
      if (act === 'mm-voices') {
        note('正在读取音色名单…');
        mmVoices().then(function (list) {
          S.voice.voices = list.slice(0, 30);
          mmVoiceNote = '读到 ' + list.length + ' 个音色，点一枚就能填进 voice_id；不点就保持当前音色。';
          saveNow();
          if (!root.isConnected) return;
          rerender(el, buildVoice);
        }, function (e) {
          note('读取失败：' + (e && e.message ? e.message : e));
        });
        return;
      }
      if (act === 'mm-models') {
        mmModelNote = '正在向 MiniMax 读取模型名单…';
        const mn = root.querySelector('[data-mm-model-note]');
        if (mn) mn.textContent = mmModelNote;
        mmPullModels().then(function (res) {
          if (res.models && res.models.length) S.voice.models = res.models.slice(0, 40);
          saveNow();
          mmModelNote = res.pulled
            ? ('从官方名单拉到 ' + res.pulled + ' 个语音模型，内置候选仍保留。')
            : ('官方名单接口没有返回语音模型' + (res.why ? '（' + res.why + '）' : '') + '，已铺上内置官方候选。');
          if (!root.isConnected) return;
          rerender(el, buildVoice);
        }, function (e) {
          mmModelNote = '读取模型失败：' + (e && e.message ? e.message : e);
          const m = root.querySelector('[data-mm-model-note]');
          if (m) m.textContent = mmModelNote;
        });
        return;
      }
      if (act === 'mm-dl-played' || act === 'mm-dl-all') {
        if (mmDlBusy) return;
        mmDlBusy = true;
        const only = act === 'mm-dl-played';
        note('正在打包语音…');
        try {
          await new Promise(function (r) { setTimeout(r, 30); });
          const res = await mmCacheDownload(only);
          if (!res.ok) {
            note(res.msg || '没有可下载的语音');
            toast(res.msg || '没有可下载的语音');
          } else {
            const msg = res.zip
              ? ('已打包下载 ' + res.n + ' 条语音（ZIP，文件名即朗读内容）')
              : ('已下载语音：' + (res.name || (res.n + ' 条')));
            note(msg);
            toast(msg);
          }
        } catch (e) {
          const msg = '下载失败：' + (e && e.message ? e.message : e);
          note(msg);
          toast('下载失败，再试一次');
        }
        mmDlBusy = false;
        return;
      }
      if (act === 'mm-cache-clear') {
        mmCacheClearPersist().then(function (ok) {
          mmVoiceNote = ok ? '语音缓存已清空。' : '语音缓存清空失败。';
          if (!root.isConnected) return;
          rerender(el, buildVoice);
          toast(ok ? '语音缓存已清空' : '语音缓存清空失败');
        });
      }
    });
  }

  /* ---------------- 06 信息诊断 ----------------
     屏幕诊断只读现成读数：屏幕 / 视口 / 安全区 / 视口单位 / 横向溢出 /
     键盘让位 / 页面模式。报修时复制这一份就能分清是「页面画歪了」
     还是「浏览器 / 系统把窗口压小了」。 */
  let screenBadge = '读取中';
  let diagBadge = '读取中';
  let screenRefresh = null;
  let kbTrack = { max: 0, w: 0, at: 0, typing: false, open: false, height: 0, gap: 0 };

  function screenSafeArea() {
    const out = { top: '0px', right: '0px', bottom: '0px', left: '0px' };
    try {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;left:-9999px;top:0;width:0;height:0;visibility:hidden;' +
        'padding-top:env(safe-area-inset-top,0px);padding-right:env(safe-area-inset-right,0px);' +
        'padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px)';
      document.body.appendChild(d);
      const cs = getComputedStyle(d);
      out.top = cs.paddingTop; out.right = cs.paddingRight;
      out.bottom = cs.paddingBottom; out.left = cs.paddingLeft;
      d.remove();
    } catch (e) {}
    return out;
  }
  function screenUnit(unit) {
    try {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;left:-9999px;top:0;width:0;height:' + unit + ';visibility:hidden';
      document.body.appendChild(d);
      const h = Math.round(parseFloat(getComputedStyle(d).height) || 0);
      d.remove();
      return h;
    } catch (e) { return 0; }
  }
  function screenPageMode() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return 'PWA 主屏应用';
      if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return '全屏应用';
      if (window.matchMedia && window.matchMedia('(display-mode: minimal-ui)').matches) return 'minimal-ui';
    } catch (e) {}
    if (window.navigator.standalone === true) return 'iOS 主屏应用';
    return '普通网页';
  }
  function screenOverflow() {
    const vw = Math.round(window.innerWidth || 0);
    const out = { docW: 0, over: 0, list: [] };
    try { out.docW = Math.max(document.documentElement.scrollWidth || 0, (document.body && document.body.scrollWidth) || 0); } catch (e) {}
    out.over = Math.max(0, out.docW - vw);
    try {
      const all = document.body ? document.body.querySelectorAll('*') : [];
      for (let i = 0; i < all.length && out.list.length < 5; i++) {
        const el = all[i];
        if (!el || (el.closest && el.closest('.screen-test'))) continue;
        /* 桌面横向翻页轨道里的离屏页是故意停在视口外、被父级裁切的，不算布局溢出 */
        if (el.closest && el.closest('.apps-track')) continue;
        if (el.getClientRects().length === 0) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
        if (r.bottom < 0 || r.top > window.innerHeight) continue;
        if (r.right > vw + 1.5 || r.left < -1.5) {
          const tag = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
            (el.className && typeof el.className === 'string'
              ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
          out.list.push({ tag: tag, left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) });
        }
      }
    } catch (e) {}
    return out;
  }
  function kbProbe() {
    const vv = window.visualViewport;
    if (!vv) return;
    const h = Math.round(vv.height || 0);
    const full = Math.round(window.innerHeight || 0);
    const w = Math.round(window.innerWidth || 0);
    const ae = document.activeElement;
    const typing = !!(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable));
    const rotated = !!(kbTrack.w && Math.abs(w - kbTrack.w) > 4);
    /* 没在输入，或转了屏 / 窗口宽度变了：基准重取当前高度。
       旧写法只增不减，竖屏转过横屏后会把 844-390 误当成键盘高度。 */
    if (!typing || rotated) kbTrack.max = Math.max(h, full);
    else if (h > (kbTrack.max || 0)) kbTrack.max = h;   /* 键盘收起 / 地址栏让出高度 */
    const max = Math.max(kbTrack.max || 0, full, h);
    const height = Math.max(0, max - h);
    const open = typing && height > 60;
    let gap = 0;
    if (typing && ae && ae.getBoundingClientRect) {
      const r = ae.getBoundingClientRect();
      gap = Math.round(r.bottom - (Math.round(vv.offsetTop || 0) + h));
    }
    /* 区分「浏览器自己让位」与「页面补 --kb」，报修时能一眼看出是不是重复补偿 */
    let pad = 0;
    try { pad = Math.round(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kb')) || 0) || 0; } catch (e) {}
    const mode = open ? (pad > 4 ? ('JS 补位 ' + pad + 'px') : '浏览器自让位') : '-';
    kbTrack = { max: max, w: w, at: Date.now(), typing: typing, open: open, height: height, gap: gap, pad: pad, mode: mode };
  }
  function kbSnap() {
    return { typing: kbTrack.typing, open: kbTrack.open, height: kbTrack.height, gap: kbTrack.gap, pad: kbTrack.pad, mode: kbTrack.mode, at: kbTrack.at };
  }
  function screenRead() {
    const vv = window.visualViewport;
    const safe = screenSafeArea();
    const overflow = screenOverflow();
    return {
      at: Date.now(),
      sw: screen.width, sh: screen.height,
      avw: screen.availWidth, avh: screen.availHeight,
      ow: window.outerWidth, oh: window.outerHeight,
      depth: screen.colorDepth,
      dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
      iw: window.innerWidth, ih: window.innerHeight,
      vw: vv ? Math.round(vv.width) : 0,
      vh: vv ? Math.round(vv.height) : 0,
      vtop: vv ? Math.round(vv.offsetTop || 0) : 0,
      vleft: vv ? Math.round(vv.offsetLeft || 0) : 0,
      vscale: vv ? Math.round((vv.scale || 1) * 100) / 100 : 1,
      vvok: !!vv,
      safe: safe,
      units: { vh: screenUnit('100vh'), dvh: screenUnit('100dvh'), svh: screenUnit('100svh'), lvh: screenUnit('100lvh') },
      mode: screenPageMode(),
      ios: /iPad|iPhone|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
      standalone: (function () {
        if (window.navigator.standalone === true) return true;
        try { return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); } catch (e) { return false; }
      })(),
      orientation: (function () {
        try { return (screen.orientation && screen.orientation.type) || (window.innerWidth > window.innerHeight ? 'landscape' : 'portrait'); }
        catch (e) { return '未知'; }
      })(),
      angle: (function () { try { return (screen.orientation && screen.orientation.angle) || 0; } catch (e) { return 0; } })(),
      touch: navigator.maxTouchPoints || 0,
      pointer: (function () {
        try { return matchMedia('(pointer: coarse)').matches ? 'coarse' : (matchMedia('(pointer: fine)').matches ? 'fine' : 'none'); }
        catch (e) { return '未知'; }
      })(),
      hover: (function () { try { return matchMedia('(hover: hover)').matches ? 'hover' : 'none'; } catch (e) { return '未知'; } })(),
      docW: overflow.docW,
      docH: (function () { try { return document.documentElement.scrollHeight || 0; } catch (e) { return 0; } })(),
      overflow: overflow,
      scrollX: Math.round(window.scrollX || 0),
      scrollY: Math.round(window.scrollY || 0),
      focus: (function () {
        try {
          const a = document.activeElement;
          if (!a || a === document.body) return '（无）';
          return a.tagName.toLowerCase() + (a.id ? '#' + a.id : '');
        } catch (e) { return '读不到'; }
      })(),
      kb: kbSnap()
    };
  }
  function screenChecksOf(r) {
    const out = [];
    function add(name, state, detail) {
      out.push({ name: name, state: state, ok: state === 'ok', detail: String(detail == null ? '' : detail) });
    }
    add('屏幕', 'ok', r.sw + ' × ' + r.sh + ' @' + r.dpr + 'x');
    add('布局视口', r.iw <= r.sw + 2 ? 'ok' : 'warn', r.iw + ' × ' + r.ih);
    add('视觉视口', r.vvok ? 'ok' : 'bad', r.vvok
      ? (r.vw + ' × ' + r.vh + ' · 偏移 ' + r.vleft + ',' + r.vtop)
      : '浏览器不支持 visualViewport');
    const ov = r.overflow;
    if (ov.over <= 1 && !ov.list.length) add('横向溢出', 'ok', '没有横向溢出（文档 ' + ov.docW + 'px）');
    else if (ov.over > 1) add('横向溢出', 'bad', '文档比屏幕宽 ' + ov.over + 'px' + (ov.list.length ? ' · ' + ov.list.length + ' 个元素超出' : ''));
    else add('横向溢出', 'warn', '有 ' + ov.list.length + ' 个元素超出屏幕（被父级裁切）');
    add('安全区', 'ok', '上 ' + r.safe.top + ' · 右 ' + r.safe.right + ' · 下 ' + r.safe.bottom + ' · 左 ' + r.safe.left);
    add('视口单位', r.units.dvh > 0 && r.units.svh > 0 ? 'ok' : 'bad',
      '100vh ' + r.units.vh + ' · dvh ' + r.units.dvh + ' · svh ' + r.units.svh + ' · lvh ' + r.units.lvh);
    const iosTab = r.ios && !r.standalone;
    add('页面模式', iosTab ? 'warn' : 'ok', r.mode + (iosTab ? ' · iPhone 需「添加到主屏幕」才能后台通知' : ''));
    add('屏幕方向', 'ok', r.orientation + ' · ' + r.angle + '°');
    add('页面缩放', r.vscale > 1.05 ? 'warn' : 'ok', r.vscale + '×' + (r.vscale > 1.05 ? ' · 页面被放大' : ''));
    add('触摸', 'ok', r.touch ? (r.touch + ' 点 · ' + r.pointer) : '鼠标设备（无触摸）');
    add('键盘让位', r.kb.open ? (r.kb.gap <= 12 ? 'ok' : 'bad') : 'ok',
      r.kb.open
        ? ('键盘 ' + r.kb.height + 'px · ' + r.kb.mode + ' · ' + (r.kb.gap <= 12 ? '输入框在可视区内' : '输入框被盖住 ' + r.kb.gap + 'px'))
        : (r.kb.typing ? '有输入焦点，未检测到软键盘' : '未检测（点下方输入框试试）'));
    return out;
  }
  function screenReport(r) {
    const L = [];
    function add(k, v) { L.push(k + '：' + v); }
    L.push('=== yanio · 屏幕诊断 ===');
    add('生成时间', new Date(r.at).toLocaleString('zh-CN'));
    add('页面', location.href);
    add('UA', navigator.userAgent);
    L.push('');
    L.push('--- 屏幕与视口 ---');
    add('屏幕分辨率', r.sw + ' × ' + r.sh);
    add('可用屏幕', r.avw + ' × ' + r.avh);
    add('outer 尺寸', r.ow + ' × ' + r.oh);
    add('屏幕色深', r.depth + 'bit');
    add('设备像素比', r.dpr);
    add('布局视口', r.iw + ' × ' + r.ih);
    add('视觉视口', r.vvok
      ? (r.vw + ' × ' + r.vh + ' · offset ' + r.vleft + ',' + r.vtop + ' · scale ' + r.vscale)
      : '不支持');
    add('根字号', (function () { try { return getComputedStyle(document.documentElement).fontSize; } catch (e) { return '-'; } })());
    add('安全区(env)', '上 ' + r.safe.top + ' / 右 ' + r.safe.right + ' / 下 ' + r.safe.bottom + ' / 左 ' + r.safe.left);
    add('视口单位', '100vh ' + r.units.vh + ' · 100dvh ' + r.units.dvh + ' · 100svh ' + r.units.svh + ' · 100lvh ' + r.units.lvh);
    add('页面模式', r.mode + (r.ios ? ' · iOS' : '') + (r.standalone ? ' · standalone' : ''));
    add('屏幕方向', r.orientation + ' (' + r.angle + '°)');
    add('页面缩放', r.vscale);
    add('滚动位置', 'x=' + r.scrollX + ' y=' + r.scrollY);
    L.push('');
    L.push('--- 布局体检 ---');
    add('文档宽 / 高', r.docW + 'px / ' + r.docH + 'px');
    add('横向溢出', r.overflow.over <= 1 && !r.overflow.list.length ? '无'
      : (r.overflow.over > 1 ? ('+' + r.overflow.over + 'px')
        : ('有 ' + r.overflow.list.length + ' 个元素超出屏幕（被父级裁切）')));
    if (r.overflow.list.length) {
      L.push('· 超出屏幕的元素：');
      r.overflow.list.forEach(function (x) {
        L.push('  ' + x.tag + ' · left ' + x.left + ' / right ' + x.right + ' / 宽 ' + x.w);
      });
    }
    L.push('');
    L.push('--- 键盘与触控 ---');
    add('触摸点数', r.touch);
    add('pointer / hover', r.pointer + ' / ' + r.hover);
    add('当前焦点', r.focus);
    add('键盘', r.kb.open ? ('已弹出 ' + r.kb.height + 'px · ' + r.kb.mode) : (r.kb.typing ? '有焦点但未检测到' : '未检测'));
    add('输入框到可视带底', r.kb.open ? (r.kb.gap + 'px（>12px 表示被挡住）') : '-');
    L.push('');
    L.push('--- 结论 ---');
    screenChecksOf(r).forEach(function (c) {
      L.push((c.state === 'ok' ? '✓ ' : c.state === 'warn' ? '! ' : '✗ ') + c.name + '：' + c.detail);
    });
    return L.join('\n');
  }
  /* 屏幕测试图：四边贴红框 + 网格 + 色带，专门看裁切 / 坏点 / 色偏。
     点任意处退出，不写存档、不挡后续操作。 */
  let screenTestEl = null;
  function showScreenTest() {
    if (screenTestEl) { screenTestEl.remove(); screenTestEl = null; return; }
    const el = document.createElement('div');
    el.className = 'screen-test';
    el.innerHTML =
      '<span class="st-corner tl">左上</span><span class="st-corner tr">右上</span>' +
      '<span class="st-corner bl">左下</span><span class="st-corner br">右下</span>' +
      '<div class="st-center"><b>屏幕测试图</b><span>看四边是否被裁切、有没有坏点 / 色带</span></div>' +
      '<div class="st-bars">' + ['#e5484d', '#f2a93b', '#f7e15a', '#3ddc84', '#3aa0f5', '#8b5cf6', '#ffffff', '#000000']
        .map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</div>' +
      '<span class="st-close">点任意处退出</span>';
    el.addEventListener('click', function () { el.remove(); screenTestEl = null; });
    document.body.appendChild(el);
    screenTestEl = el;
  }
  /* 键盘 / 旋转 / 缩放一有变化就重读，屏幕诊断页开着时直接刷那一块 */
  (function watchScreen() {
    kbTrack.max = Math.round(window.innerHeight || 0);
    const vv = window.visualViewport;
    let t = null;
    const ping = function () {
      clearTimeout(t);
      t = setTimeout(function () {
        kbProbe();
        if (screenRefresh) screenRefresh();
      }, 140);
    };
    try {
      if (vv) {
        vv.addEventListener('resize', ping);
        vv.addEventListener('scroll', ping);
      }
    } catch (e) {}
    document.addEventListener('focusin', ping, true);
    document.addEventListener('focusout', ping, true);
    window.addEventListener('resize', ping);
  })();

  async function diagChecks() {
    const out = [];
    function add(name, ok, detail, state) { out.push({ name: name, ok: !!ok, detail: String(detail == null ? '' : detail), state: state || '' }); }
    try {
      localStorage.setItem('yanio.diag.probe', '1');
      const v = localStorage.getItem('yanio.diag.probe');
      localStorage.removeItem('yanio.diag.probe');
      add('本地存储', v === '1', v === '1' ? '可读写' : '写入后读不回来');
    } catch (e) { add('本地存储', false, '被浏览器禁用或已满'); }
    try {
      const M = media();
      const st = M && M.stats ? await M.stats() : null;
      add('IndexedDB 媒体', st && st.ok, st && st.ok ? (st.count + ' 个 / ' + fmtBytes(st.bytes)) : '不可用');
    } catch (e) { add('IndexedDB 媒体', false, '读取失败'); }
    const granted = ('Notification' in window) && Notification.permission === 'granted';
    add('通知权限', granted, granted ? '已允许' : (permText() + '（通知弹窗 → 申请权限）'));
    let reg = null;
    try { reg = await ensureSW(); } catch (e) {}
    add('后台通知通道', !!(reg && reg.active), swChannelText() + (swErr ? ' · ' + swErr : ''));
    add('音频上下文', !!acGet(), acGet() ? '可用' : '不可用');
    add('本机语音', 'speechSynthesis' in window, ('speechSynthesis' in window) ? '可用（MiniMax 之外的兜底）' : '不可用');
    const fsApi = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
    const iosUA = /iPad|iPhone|iPod/.test(navigator.userAgent || '') ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (fsApi) add('全屏', true, '可由点击触发');
    else if (iosUA) add('全屏', true, isStandalone()
      ? 'iOS 不支持网页全屏；已从主屏幕打开（全屏显示）'
      : 'iOS 不支持网页全屏；添加到主屏幕打开即全屏显示', 'warn');
    else add('全屏', false, '这个浏览器不支持，可添加到主屏幕');
    add('剪贴板', !!(navigator.clipboard && navigator.clipboard.writeText), (navigator.clipboard && navigator.clipboard.writeText) ? '可写' : '只能手动选中复制');
    add('网络', navigator.onLine, navigator.onLine ? '在线' : '离线');
    add('屏幕常亮', 'wakeLock' in navigator, ('wakeLock' in navigator) ? '支持' : '不支持');
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        add('存储配额', true, fmtBytes(est.usage) + ' / ' + fmtBytes(est.quota));
      } catch (e) { add('存储配额', false, '读取失败'); }
    }
    try {
      if (window.caches && typeof caches.keys === 'function') {
        const names = (await caches.keys()).filter(function (n) { return /^yanio-offline/.test(String(n)); });
        let n = 0, bytes = 0;
        for (let i = 0; i < names.length; i++) {
          const c = await caches.open(names[i]);
          const reqs = await c.keys();
          n += reqs.length;
          for (let j = 0; j < reqs.length; j++) {
            const res = await c.match(reqs[j]);
            if (!res) continue;
            const cl = Number(res.headers && res.headers.get ? (res.headers.get('content-length') || 0) : 0);
            if (cl > 0) { bytes += cl; continue; }
            try { const b = await res.clone().blob(); bytes += b.size || 0; } catch (e2) {}
          }
        }
        add('离线缓存', true, n ? (n + ' 项 / ' + fmtBytes(bytes)) : '暂无');
      } else add('离线缓存', false, '这台浏览器不支持');
    } catch (e) { add('离线缓存', false, '读取失败'); }
    try {
      const ws = window.YanioStorage && typeof window.YanioStorage.walStats === 'function' ? window.YanioStorage.walStats() : null;
      if (ws) add('写入保护日志', true, ws.count ? (ws.count + ' 项 / ' + fmtBytes(ws.bytes)) : '0 项');
    } catch (e) {}
    return out;
  }
  async function diagText(checks) {
    const L = [];
    function add(k, v) { L.push(k + '：' + v); }
    add('应用', 'yanio · 控制中心信息诊断');
    add('时间', new Date().toLocaleString('zh-CN'));
    add('地址', location.href);
    add('UA', navigator.userAgent);
    add('视口', window.innerWidth + '×' + window.innerHeight + ' @' + (Math.round((window.devicePixelRatio || 1) * 100) / 100) + 'x');
    add('语言', navigator.language || '-');
    add('安全上下文', window.isSecureContext ? '是' : '否');
    add('运行时长', elapsedText(performance.now()));

    let total = 0;
    const rows = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const v = localStorage.getItem(k) || '';
        const b = (v.length + String(k).length) * 2;
        total += b;
        rows.push([k, b]);
      }
    } catch (e) {}
    rows.sort(function (a, b) { return b[1] - a[1]; });
    add('localStorage', rows.length + ' 项 / ' + fmtBytes(total));
    rows.slice(0, 10).forEach(function (r) { L.push('  · ' + r[0] + ' — ' + fmtBytes(r[1])); });

    L.push('');
    L.push('—— 自检 ——');
    (checks || []).forEach(function (c) {
      L.push((c.state === 'warn' ? '! ' : (c.ok ? '✓ ' : '✗ ')) + c.name + (c.detail ? '：' + c.detail : ''));
    });

    try {
      const d = Y.store ? Y.store.chat() : null;
      add('聊天消息', ((d && d.messages) || []).length + ' 条');
      if (Y.chatStore && Y.chatStore.overflow) add('聊天存储', 'IndexedDB 兜底（localStorage 已满时自动启用）');
    } catch (e) { add('聊天消息', '读取失败'); }
    const HS = H.S || {};
    add('桌面数据', [(HS.cards || []).length + ' 字卡',
      (HS.photos || []).length + ' 照片',
      (HS.moments || []).length + ' 动态'].join(' / '));
    add('流畅模式', (perfOn() ? '开' : '关') + '（' + (perfDeviceTier() === 'low' ? '低配 / 旧系统 · 精简档' : (perfDeviceTier() === 'mid' ? 'iOS / 中配 · 中档精简' : '高性能 · 完整档')) + (perfOn() ? '' : ' · 关闭时不生效') + '）');
    add('控制中心', '音效' + (S.sound.on ? '开' : '关') + ' · 音量' + S.sound.vol +
      ' · 铃声' + ringShort() + ' · 保活' + (S.keep.on ? '开' : '关') +
      ' · 前台弹窗' + (S.notify.banner ? '开' : '关') +
      ' · 后台通知' + (S.notify.on ? '开' : '关') + '/' + permText() +
      ' · MiniMax' + (S.voice.on ? '开' : '关'));
    try {
      const dp = deviceProfile();
      add('设备 / 浏览器', dp.label + ' · ' + deviceStatusShort(dp));
      add('通知适配能力', deviceCapabilityText(dp));
      add('通知实测', lastNotifyProbe
        ? ((lastNotifyProbe.ok ? '成功' : '失败') + (lastNotifyProbe.via ? ' · ' + lastNotifyProbe.via : '') + ' · ' + new Date(lastNotifyProbe.at).toLocaleString('zh-CN'))
        : '尚未实测');
    } catch (e) {}
    try {
      const ks = keepState();
      add('后台保活', (ks.on ? '开' : '关') + ' · 策略' + keepModeName(ks.mode) +
        (ks.mode === 'auto' ? ('（实际' + (ks.effective === 'bg' ? '后台优先' : '混音优先') + '）') : '') +
        ' · 实际保活=' + elapsedText(ks.ms || 0) +
        ' · 今日保活=' + keepDurText(keepTodayInfo().total) + '（' + keepTodaySegsText(keepTodayInfo()) + '）' +
        ' · 播放' + (ks.audio ? '是' : '否') + ' · ctx=' + ks.ctx +
        ' · audio=' + (ks.el ? (ks.el.state + '@' + ks.el.volume) : '无') +
        ' · session=' + (ks.session || '不支持') +
        ' · 最近起播=' + (ks.lastOk ? new Date(ks.lastOk).toLocaleTimeString('zh-CN') : '—'));
      keepEvents.slice(0, 3).forEach(function (ev) {
        L.push('  · ' + new Date(ev.at).toLocaleTimeString('zh-CN') + ' ' + ev.msg);
      });
    } catch (e) {}
    add('最近通知', notifyEvents.length ? notifyEvents[0].msg : '暂无发送记录');
    notifyEvents.slice(0, 3).forEach(function (ev) {
      L.push('  · ' + new Date(ev.at).toLocaleTimeString('zh-CN') + ' ' + ev.msg);
    });
    if (lastNotifySuppress) {
      add('上次未弹原因', lastNotifySuppress.reason +
        (lastNotifySuppress.detail ? ' · ' + lastNotifySuppress.detail : '') +
        ' · ' + new Date(lastNotifySuppress.at).toLocaleString('zh-CN'));
    }
    add('错误记录', (S.diag.errors || []).length + ' 条');
    (S.diag.errors || []).slice(0, 5).forEach(function (e) {
      L.push('  · ' + new Date(e.at).toLocaleTimeString('zh-CN') + ' [' + e.kind + '] ' + e.msg);
    });
    try {
      const sr = screenRead();
      L.push('');
      L.push(screenReport(sr).split('\n').slice(5).join('\n'));
    } catch (e) { add('屏幕诊断', '生成失败：' + (e && e.message ? e.message : e)); }
    return L.join('\n');
  }

  let diagCache = '';
  let screenCache = '';
  let diagTab = 'check';
  function buildDiag(el) {
    const root = page(el);
    const tabs = [
      ['perf', '流畅', '流畅模式'],
      ['check', '自检', '能力自检'],
      ['screen', '屏幕', '屏幕诊断'],
      ['keep', '保活', '后台保活'],
      ['notify', '通知', '后台通知'],
      ['report', '报告', '现场报告']
    ];
    const tabSecs = { perf: 'g-perf', check: 'g-diag-check', screen: 'g-screen', keep: 'g-keep-diag', notify: 'g-notify-diag', report: 'g-diag' };
    root.innerHTML = '<div class="rp-sec yg-sec">' +
      hero('DIAG', '信息诊断', '本机的环境、存储、能力自检、屏幕诊断与最近错误。整段可以复制或导出留档。') +
      Y.util.tabBarHtml(tabs, diagTab) +
      group('g-perf', '00', '流畅模式',
        card('流畅模式', { key: 'perf', text: perfOn() ? (perfDeviceTier() === 'low' ? '已开启 · 建议保持' : (perfDeviceTier() === 'mid' ? '已开启 · 中档精简' : '已开启 · 可关闭')) : '已关闭' }, 'perf.on',
          '<p class="rp-hint" data-perf-hint>' + esc(perfHintText()) + '</p>' +
          '<div class="rp-note">' +
            '<b>开启流畅模式会关闭 / 精简什么</b>' +
            '<p>1. 桌面离屏页：只绘制当前页与相邻页，另外两页暂不绘制并暂停内部动画；图标、数据、点击和翻页都还在，翻过去立即显示，装修模式下全部显示。</p>' +
            '<p>2. 精简档（旧 iOS / 低配 / 省流量 / 减少动效，或运行掉帧、低电量）：关闭纸面颗粒、实时毛玻璃、卡片重阴影 / 渐变与装饰性持续动画；雪迹改用轻量画布，聊天 / 手机 iframe 同步精简，长列表按需绘制。</p>' +
            '<p>3. 中档（iOS 16+ / 中配安卓）：只关闭最贵的合成开销——纸面颗粒、雪迹 SVG 滤镜、毛玻璃、阴影 / 滤镜动画与 will-change，保留常规动效与外观；长列表按需绘制，雪迹 / 触碰大存档稍后解析。</p>' +
            '<p>4. 启动与后台：精简档雪迹 / 触碰大存档推迟约 1.5 秒解析，缩小空闲预热范围，UI 轮询在不看或切后台时跳过。</p>' +
            '<p>5. 运行时掉帧采样：首屏后与点击 / 滚动 / 翻页时各抽测 30 帧，并监听长任务与 iframe 内掉帧；明显掉帧才按低档处理并记住，下次启动首帧直接生效；关闭流畅模式则全部恢复。</p>' +
          '</div>')) +
      group('g-diag-check', '01', '自检',
        card('能力检查', { key: 'diagck', text: '读取中' }, null,
          '<div class="diag-checks" data-diag-checks>正在检查…</div>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="diag-run">重新自检</button>' +
          '<button class="id-btn dark" type="button" data-sys-act="diag-repair">一键修复</button></div>' +
          '<p class="rp-hint">保存失败、空间不足或页面卡顿时可一键修复：重试写盘、清理旧缓存与无引用图片、释放内存缓存、开启流畅模式并刷新页面（不删聊天 / 字卡 / 照片 / 设置）。</p>')) +
      group('g-screen', '02', '屏幕诊断',
        card('屏幕诊断', { key: 'screen', text: '读取中' }, null,
          '<div class="diag-checks" data-screen-checks>正在检测…</div>' +
          '<label class="id-field st-kb"><span>键盘测试<small>点输入框弹出键盘，看「键盘让位」是否 ✓</small></span>' +
          '<input class="id-input" type="search" data-kb-test autocomplete="off" placeholder="点这里，再切到键盘"></label>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="screen-run">重新检测</button>' +
          '<button class="id-btn" type="button" data-sys-act="screen-copy">复制屏幕报告</button>' +
          '<button class="id-btn ghost" type="button" data-sys-act="screen-save">导出 .txt</button>' +
          '<button class="id-btn ghost" type="button" data-sys-act="screen-test">屏幕测试图</button></div>' +
          '<p class="rp-hint">报修屏幕问题时把这一份复制给对方：屏幕 / 视口 / 安全区 / 横向溢出 / 键盘让位一次带全。屏幕测试图会铺满四边与色带，用来看裁切和坏点。</p>')) +
      group('g-keep-diag', '03', '后台保活',
        card('保活状态', { text: '实时' }, null,
          '<div class="diag-checks" data-keep-diag>正在读取…</div>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="keepdiag-run">刷新保活状态</button></div>' +
          '<p class="rp-hint" data-keep-advice' + (keepAdviceText() ? '' : ' hidden') + '>' + esc(keepAdviceText()) + '</p>' +
          '<p class="rp-hint">查手机锁屏后收不到消息时看这里：保活策略、AudioContext、音频元素、audioSession、隐藏补播与最近中断 / 恢复事件。</p>')) +
      group('g-notify-diag', '04', '通知',
        card('后台通知状态', { text: '实时' }, null,
          '<div class="diag-checks" data-notify-diag>正在读取…</div>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="notifydiag-run">刷新通知状态</button></div>' +
          '<p class="rp-hint">通知权限、Service Worker 通道，以及最近 5 次发送走的是哪条降级链（完整字段 / renotify 降级 / 裸字段 / 页面兜底）或失败。</p>')) +
      group('g-diag', '05', '现场报告',
        card('现场报告', { text: '本机生成' }, null,
          '<pre class="yg-report" data-diag-out>正在读取…</pre>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="diag-copy">复制报告</button>' +
          '<button class="id-btn ghost" type="button" data-sys-act="diag-save">导出 .txt</button>' +
          '<button class="id-btn ghost" type="button" data-sys-act="diag-clear">清空错误</button></div>' +
          '<p class="rp-hint">报告只在本机生成，不会自动上传。遇到异常时整段复制留档即可。</p>')) +
    '</div>';

    const out = root.querySelector('[data-diag-out]');
    /* 顶部分类页签：只显示当前一组，吸顶；其余分组留在 DOM 里，实时刷新照常走 */
    Object.keys(tabSecs).forEach(function (k) {
      const g = root.querySelector('[data-sys-group="' + tabSecs[k] + '"]');
      if (g) g.setAttribute('data-utab-sec', k);
    });
    Y.util.bindTabs(root, tabs, diagTab, function (k) { diagTab = k; });
    const checksEl = root.querySelector('[data-diag-checks]');
    const screenEl = root.querySelector('[data-screen-checks]');
    const keepDiagEl = root.querySelector('[data-keep-diag]');
    const notifyDiagEl = root.querySelector('[data-notify-diag]');

    function renderChecks(list) {
      return list.map(function (c) {
        const cls = c.state === 'warn' ? ' warn' : (c.state === 'bad' || !c.ok ? ' bad' : ' ok');
        return '<div class="diag-row"><span class="diag-dot' + cls + '"></span>' +
          '<b>' + esc(c.name) + '</b><em>' + esc(c.detail) + '</em></div>';
      }).join('') || '<p class="rp-hint">没有可检查的项目。</p>';
    }
    function refreshScreen() {
      if (!document.contains(root)) { screenRefresh = null; return; }
      kbProbe();   /* 先把焦点 / 键盘那一拍现读一次，别等事件 */
      let r = null;
      try { r = screenRead(); } catch (e) { return; }
      const list = screenChecksOf(r);
      screenCache = screenReport(r);
      if (screenEl) screenEl.innerHTML = renderChecks(list);
      const bad = list.filter(function (c) { return c.state !== 'ok'; }).length;
      screenBadge = bad ? (bad + ' 项留意') : '全部正常';
      const sb = root.querySelector('[data-sys-badge="screen"]');
      if (sb) sb.textContent = screenBadge;
    }
    screenRefresh = refreshScreen;

    function setDiagHtml(el, html) {
      if (!el) return;
      if (el.__yanioHtml === html) return;
      el.__yanioHtml = html;
      el.innerHTML = html;
    }
    function refreshNotifyDiag() {
      if (!document.contains(root)) return false;
      setDiagHtml(notifyDiagEl, renderChecks(notifyDiagRows()));
      return true;
    }
    function refreshKeepDiag() {
      if (!document.contains(root)) return false;
      setDiagHtml(keepDiagEl, renderChecks(keepDiagRows()));
      refreshNotifyDiag();
      return true;
    }
    refreshKeepDiag();
    const keepDiagTimer = setInterval(function () {
      if (!refreshKeepDiag()) clearInterval(keepDiagTimer);
    }, 1200);

    async function refresh() {
      let checks = [];
      try { checks = await diagChecks(); } catch (e) {}
      if (checksEl) checksEl.innerHTML = renderChecks(checks);
      diagBadge = (S.diag.errors || []).length ? ((S.diag.errors || []).length + ' 条错误') : '全部正常';
      const cb = root.querySelector('[data-sys-badge="diagck"]');
      if (cb) cb.textContent = diagBadge;
      refreshScreen();
      refreshKeepDiag();
      try {
        diagCache = await diagText(checks);
      } catch (e) {
        diagCache = '报告生成失败：' + (e && e.message ? e.message : e);
      }
      if (out) out.textContent = diagCache;
    }
    refresh();

    const kbInput = root.querySelector('[data-kb-test]');
    if (kbInput) {
      kbInput.addEventListener('focus', function () {
        setTimeout(function () { kbProbe(); refreshScreen(); }, 500);
      });
      kbInput.addEventListener('blur', function () {
        setTimeout(function () { kbProbe(); refreshScreen(); }, 220);
      });
    }

    mount(root, function (act) {
      if (act === 'diag-run') { refresh(); toast('已重新自检'); }
      if (act === 'diag-repair') {
        const R = window.YanioRepair;
        if (!R || typeof R.run !== 'function') { toast('修复模块还没准备好，请稍后再试'); return; }
        toast('正在修复存储与缓存…', 2600);
        R.run({
          trigger: 'diag',
          reload: true,
          onStep: function (text) { try { toast(text, 2600); } catch (e) {} }
        }).then(function (res) {
          if (res && res.ok && res.reload) return;
          toast((res && res.warn) || '修复没有完成', 3600);
        }, function () { toast('修复没有完成', 3600); });
      }
      if (act === 'keepdiag-run') { refreshKeepDiag(); toast('保活状态已刷新'); }
      if (act === 'notifydiag-run') { refreshNotifyDiag(); toast('通知状态已刷新'); }
      if (act === 'screen-run') { refreshScreen(); toast('屏幕诊断已刷新'); }
      if (act === 'screen-copy') {
        if (!screenCache) refreshScreen();
        copyText(screenCache).then(function () { toast('屏幕报告已复制'); }, function () { toast('复制失败，可以导出 .txt'); });
      }
      if (act === 'screen-save') {
        if (!screenCache) refreshScreen();
        const dd = new Date();
        downloadText('yanio-屏幕诊断-' + dd.getFullYear() + '-' + String(dd.getMonth() + 1).padStart(2, '0') + '-' + String(dd.getDate()).padStart(2, '0') + '.txt', screenCache);
        toast('屏幕报告已导出');
      }
      if (act === 'screen-test') showScreenTest();
      if (act === 'diag-copy') {
        copyText(diagCache).then(function () { toast('报告已复制'); }, function () { toast('复制失败，可以导出 .txt'); });
      }
      if (act === 'diag-save') {
        const dd = new Date();
        downloadText('yanio-诊断-' + dd.getFullYear() + '-' + String(dd.getMonth() + 1).padStart(2, '0') + '-' + String(dd.getDate()).padStart(2, '0') + '.txt', diagCache);
        toast('报告已导出');
      }
      if (act === 'diag-clear') {
        S.diag.errors = [];
        saveNow();
        paintGrid();
        refresh();
        toast('错误记录已清空');
      }
    });
  }

  function copyText(text) {
    text = String(text || '');
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        ok ? resolve() : reject(new Error('copy'));
      } catch (e) { reject(e); }
    });
  }
  function downloadText(name, text) {
    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    } catch (e) { toast('导出失败'); }
  }

  /* ---------------- 07 夜间模式 ---------------- */
  function buildNight(el) {
    const root = page(el);
    const lv = String(S.night.level);
    const levels = [['22', '轻'], ['34', '中'], ['48', '深']].map(function (x) {
      return '<button type="button" data-v="' + x[0] + '"' + (lv === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>';
    }).join('');
    root.innerHTML = '<div class="rp-sec yg-sec">' +
      hero('NIGHT', '夜间模式', '整站换成深色：桌面、纸卡、聊天与 TA 的手机一起变暗。三档深度，改了即时看到，刷新后保留。') +
      group('g-night', '01', '夜间',
        card('夜间模式', { key: 'night', text: nightLabel() }, 'night.on',
          '<div class="rp-seg" data-sys-seg="night.level">' + levels + '</div>' +
          '<p class="rp-hint">深色是真正换色，不是盖一层黑：白卡、输入框、聊天气泡都会跟着变。切到控制中心或任意页面也一起变；关掉立刻恢复。</p>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="night-preview">' +
            (S.night.on ? '关闭夜间模式 · 恢复浅色' : '预览深色 · 立即生效') + '</button></div>')) +
    '</div>';
    mount(root, function (act) {
      if (act === 'night-preview') {
        S.night.on = !S.night.on;
        saveNow();
        applyNight();
        syncSys(root);
        paintGrid();
        toast(S.night.on ? '夜间模式已开启' : '夜间模式已关闭');
        rerender(el, buildNight);
      }
    });
  }

  /* ---------------- 08 全屏模式 ---------------- */
  async function toggleFullscreen() {
    try {
      if (isFull()) {
        autoFsHold = true;   /* 手动退出：本次进站不再自动进，免得一点按又被拉回全屏 */
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } else {
        const el = document.documentElement;
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
        else { toast('这个浏览器不支持全屏'); return; }
      }
    } catch (e) { toast('全屏被浏览器拦住了'); }
    paintGrid();
  }

  /* ===== 自动全屏（触屏设备通用，不分机型写死） =====
     浏览器要求用户手势才能进全屏，打开网页的瞬间没法直接全屏；
     这里在进入页面后的第一次点按自动进真全屏，切后台回来（浏览器会自动退出全屏）
     后也是下一次点按自动恢复。只对触屏（coarse pointer）设备生效：鼠标设备不自动进，
     避免盖住任务栏。全屏模式面板里可以关（full.auto）；手动退出全屏后本次进站不再自动进。 */
  let autoFsHold = false;
  function fsSupported() {
    const el = document.documentElement;
    return !!(el && (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  function fsTouchDevice() {
    try { return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (e) { return false; }
  }
  async function fsEnterAuto() {
    const el = document.documentElement;
    try {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } catch (e) {}
  }
  function armAutoFs() {
    if (autoFsHold || !S.full.auto || !fsSupported() || !fsTouchDevice()) return;
    if (isFull() || isRealFs()) return;
    const fire = function () {
      window.removeEventListener('pointerdown', fire, true);
      window.removeEventListener('touchend', fire, true);
      if (autoFsHold || !S.full.auto || isFull() || isRealFs()) return;
      fsEnterAuto();
    };
    window.addEventListener('pointerdown', fire, { capture: true, once: true });
    window.addEventListener('touchend', fire, { capture: true, once: true });
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) armAutoFs();
  });
  document.addEventListener('fullscreenchange', function () {
    /* 自动进全屏成功后解除手动退出的冻结；被系统（返回手势 / 切后台）退出时不管，
       下一次点按会再自动进——手动退出走 toggleFullscreen 里的 autoFsHold */
    if (!isFull()) return;
    autoFsHold = false;
  });
  document.addEventListener('webkitfullscreenchange', function () {
    if (isFull()) autoFsHold = false;
  });

  function fsAutoLabel() {
    if (!fsSupported()) return '本浏览器不支持';
    if (!fsTouchDevice()) return '鼠标设备不用';
    return S.full.auto ? '点按自动进' : '不自动进';
  }
  function buildFullscreen(el) {
    const root = page(el);
    const full = isFull();
    root.innerHTML = '<div class="rp-sec yg-sec">' +
      hero('FULL', '全屏模式', '铺满整块屏幕，少一层浏览器边框。控制中心的「全屏模式」格子点一下就能直接开关。') +
      group('g-full', '01', '全屏',
        card('全屏模式', { text: full ? '已全屏' : '窗口' }, null,
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="fs-toggle">' +
          (full ? '退出全屏' : '进入全屏') + '</button></div>' +
          '<p class="rp-hint">浏览器要求点一下才能进入；按 Esc 或再点一次退出。长按控制中心的「全屏模式」格子可随时再看本提示。</p>' +
          '<p class="rp-hint">把浏览器切到后台会<span style="color:#e5484d">自动退出全屏</span>，手机系统自带的顶部栏也会跟着回来——这是<span style="color:#e5484d">浏览器的限制</span>而非网站的问题。</p>')) +
      group('g-full-auto', '02', '自动全屏',
        card('自动全屏', { text: fsAutoLabel() }, 'full.auto',
          '<p class="rp-hint">开启后（触屏设备）：打开网页或从后台回来后，<b>第一次点按屏幕就自动进真全屏</b>，不用再手动去控制中心开。桌面鼠标设备不自动进，不影响电脑使用。</p>' +
          '<p class="rp-hint">自己在控制中心退出全屏后，本次进站不再自动进，避免点哪里都被拉回全屏；重新进入或刷新页面即恢复。把网页「添加到主屏幕」后从桌面图标打开，配合自动全屏最接近原生 App。</p>')) +
    '</div>';
    mount(root, function (act) {
      if (act === 'fs-toggle') toggleFullscreen().then(function () { H.openApp('fullscreen'); });
    });
  }

  /* ---------------- 09 免打扰 ---------------- */
  function buildDnd(el) {
    const root = page(el);
    const modes = [['ask', '每晚问我'], ['auto', '到点自动开'], ['off', '不用了']].map(function (x) {
      return '<button type="button" data-v="' + x[0] + '"' + (S.dnd.mode === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>';
    }).join('');
    root.innerHTML = '<div class="rp-sec yg-sec">' +
      hero('DND', '免打扰', 'TA 主动发消息、发圈、来电会在这段时间让位；消息照收，只是不主动冒出来。手动开关立即生效，夜里那一档 23:00–07:00。') +
      group('g-dnd', '01', '现在',
        card('免打扰模式', { key: 'dnd', text: dndLabel() }, 'dnd.on',
          '<p class="rp-hint">手动打开会一直生效，直到你自己关掉；白天开也算。</p>')) +
      group('g-dnd-night', '02', '夜里那一档',
        card('每晚策略', { text: nightModeText() }, null,
          '<div class="rp-seg" data-sys-seg="dnd.mode">' + modes + '</div>' +
          '<p class="rp-hint">23:00–07:00 之间，TA 不会主动发消息、不会主动发动态。选「每晚问我」只在 23:00–01:00 问一次，答过 / 关掉都算问过，同一晚不再问；「到点自动开」早上 7 点自动解除。</p>' +
          '<div class="id-acts"><button class="id-btn" type="button" data-sys-act="dnd-ask">现在问一次</button></div>')) +
    '</div>';
    mount(root, function (act) {
      if (act === 'dnd-ask') showDndAsk();
    });
  }

  /* ---------------- 注册功能页 ---------------- */
  H.register('sound', { title: '音效设置', build: buildSound });
  H.register('ring', { title: '来电铃声', build: buildRing });
  H.register('keep', { title: '后台保活', build: buildKeep });
  H.register('notify', { title: '通知弹窗', build: buildNotify });
  H.register('voice', { title: 'MiniMax 语音', build: buildVoice });
  H.register('diag', { title: '信息诊断', build: buildDiag });
  H.register('night', { title: '夜间模式', build: buildNight });
  H.register('fullscreen', { title: '全屏模式', build: buildFullscreen });
  H.register('dnd', { title: '免打扰', build: buildDnd });

  /* 启动时恢复保活 / 免打扰 / 夜间（只按用户手动存下的 S.keep.on，不自动开启） */
  if (S.keep.on) {
    if (!S.keep.at) {
      const write = function () { S.keep.at = Date.now(); save(); };
      if (Y.util && Y.util.quiet) Y.util.quiet(write); else write();
    }
    setTimeout(function () { kaSync(); }, 1200);
  }
  applyNight();
  applyPerfMode();
  watchPerfRuntime();
  watchPerfAdaptive();
  setTimeout(dndTick, 1500);
  armAutoFs();

  window.YanioControl = {
    open: open,
    close: close,
    isOpen: function () { return openOn; },
    settings: function () { return S; },
    perfOn: perfOn,
    perfLow: perfDeviceLow,
    perfMid: perfDeviceMid,
    perfTier: perfEffectiveTier,
    applyPerfMode: applyPerfMode,
    banner: showBanner,
    routeNotify: routeNotify,
    clearNotify: function (route, dmId, before, cid) {
      clearSystemNotify(route, dmId, before == null ? Date.now() : before, cid);
    }
  };
})();
