/* yanio · 桌面：雪迹
   在雪地上写字、画画；联系人只从已有字卡 / 预设图案里按代码随机抽取，
   不调用 AI、不生成库外内容。数据写 yanio.snow.v1。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const $ = H.$;
  const esc = H.esc;
  const uid = H.uid;
  const dayLabel = H.dayLabel;
  const Y = window.Y || {};
  const RK = Y.recordkit || {};
  const KEY = 'yanio.snow.v1';
  /* 流畅模式档位（与 control.js / YanioPerfDetect 同一个口径）：low / mid / high。
       · low  旧 iOS（<16）/ 低配 / 省流量 / 减少动效 / 运行掉帧：重滤镜、飘雪动画、分帧挂载全精简；
       · mid  iOS 16+ 与中配安卓：只去 SVG 重滤镜（压痕 / 模糊 / 雪面颗粒）并改用轻量场景，保留常规动效；
       · high 高配设备：完整雪迹效果。
     window.__yanioPerfLite 显式覆盖；当前生效档也可从 window.__yanioPerfTier 读。 */
  let _perfTier = null;
  function perfModeOn() {
    try {
      if (typeof window.__yanioPerfOn === 'boolean') return window.__yanioPerfOn;
      const ctl = window.YanioControl;
      if (ctl && typeof ctl.perfOn === 'function') return ctl.perfOn();
      const raw = localStorage.getItem('yanio.system.v1') || '';
      if (raw) {
        const o = JSON.parse(raw);
        return !(o && o.perf && o.perf.on === false);
      }
    } catch (e) {}
    return true;
  }
  function perfTier() {
    try {
      if (window.__yanioPerfLite === true) return 'low';
      if (window.__yanioPerfLite === false) return 'high';
      if (window.__yanioPerfTier === 'low' || window.__yanioPerfTier === 'mid' || window.__yanioPerfTier === 'high') return window.__yanioPerfTier;
    } catch (e) {}
    if (!perfModeOn()) return 'high';
    if (_perfTier) return _perfTier;
    let tier = 'high';
    try {
      const ctl = window.YanioControl;
      if (ctl && typeof ctl.perfTier === 'function') tier = ctl.perfTier();
      else if (ctl && typeof ctl.perfLow === 'function') tier = ctl.perfLow() ? 'low' : 'high';
      else {
        const D = window.YanioPerfDetect;
        if (D && typeof D.deviceTier === 'function') tier = D.deviceTier();
        else if (D && typeof D.deviceLow === 'function') tier = D.deviceLow() ? 'low' : 'high';
        else {
          const ua = String(navigator.userAgent || '');
          const ios = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && Number(navigator.maxTouchPoints) > 1);
          if (ios) {
            const m = /OS (\d+)[_.](\d+)/.exec(ua);
            const vm = /Version\/(\d+)/.exec(ua);
            const maj = m ? Number(m[1]) : (vm ? Number(vm[1]) : 0);
            tier = (maj && maj < 16) ? 'low' : 'mid';
          } else {
            const hc = Number(navigator.hardwareConcurrency) || 0;
            const dm = Number(navigator.deviceMemory) || 0;
            const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
            if ((hc && hc <= 2) || (dm && dm <= 2) || (c && (c.saveData || /^(slow-2g|2g)$/.test(String(c.effectiveType || ''))))) tier = 'low';
            else if (/Android|HarmonyOS|Mobile/i.test(ua) && ((hc && hc <= 4) || (dm && dm <= 4))) tier = 'mid';
          }
        }
      }
    } catch (e) {}
    _perfTier = tier;
    return tier;
  }
  function perfLite() { return perfTier() === 'low'; }
  function perfMid() { const t = perfTier(); return t === 'low' || t === 'mid'; }
  try {
    document.documentElement.classList.toggle('perf-lite', perfLite());
    document.documentElement.classList.toggle('perf-mid', perfMid());
  } catch (e) {}
  function appOff(id) {
    try { return !!(window.Home && typeof window.Home.appInstalled === 'function' && !window.Home.appInstalled(id)); } catch (e) { return false; }
  }
  function activeCid() {
    try {
      if (window.Y && window.Y.contacts && window.Y.contacts.activeId) return String(window.Y.contacts.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function contactList() {
    try { return (window.Y && window.Y.contacts && window.Y.contacts.list) ? (window.Y.contacts.list() || []) : []; } catch (e) { return []; }
  }
  function contactBarHtml(attr) {
    const list = contactList();
    if (list.length < 2) return '';
    const cur = activeCid();
    const chips = list.map(function (c) {
      let nm = c.name || c.id || '联系人';
      try { if (window.Y && window.Y.contacts && window.Y.contacts.name) nm = window.Y.contacts.name(c.id, 'sms') || nm; } catch (e) {}
      return '<button type="button" class="contact-switch-chip' + (c.id === cur ? ' on' : '') + '" data-' + attr + '="' + esc(c.id) + '">' + esc(nm) + '</button>';
    }).join('');
    return '<div class="contact-switch-bar" role="group" aria-label="切换联系人"><span class="contact-switch-k">联系人</span>' + chips + '</div>';
  }
  function switchContact(id) {
    if (!id) return false;
    try {
      if (!(window.Y && window.Y.contacts && window.Y.contacts.switchTo)) return false;
      if (String(window.Y.contacts.activeId() || '') === String(id)) return false;
      return !!window.Y.contacts.switchTo(String(id));
    } catch (e) { return false; }
  }

  const W = 360, HGT = 520;
  /* 画板比例与画板大小：每块雪地独立保存；联系人新作品按内容自动裁出合适的小画布 */
  const BOARD_RATIOS = [
    { id: '9:13', label: '竖幅', w: 360, h: 520 },
    { id: '3:4', label: '3:4', w: 360, h: 480 },
    { id: '1:1', label: '1:1', w: 360, h: 360 },
    { id: '4:3', label: '4:3', w: 480, h: 360 },
    { id: '16:9', label: '16:9', w: 480, h: 270 },
    { id: '9:16', label: '9:16', w: 360, h: 640 }
  ];
  const BOARD_RATIO_MAP = {};
  BOARD_RATIOS.forEach(function (r) { BOARD_RATIO_MAP[r.id] = r; });
  const BOARD_SIZES = [
    { id: 'small', label: '小', scale: 0.74, px: 540 },
    { id: 'medium', label: '中', scale: 0.88, px: 720 },
    { id: 'large', label: '大', scale: 1, px: 1080 }
  ];
  const BOARD_SIZE_MAP = {};
  BOARD_SIZES.forEach(function (s) { BOARD_SIZE_MAP[s.id] = s; });
  function normRatio(id) { return BOARD_RATIO_MAP[id] ? id : '9:13'; }
  function normSize(id) { return BOARD_SIZE_MAP[id] ? id : 'medium'; }
  function ratioCfg(id) { return BOARD_RATIO_MAP[normRatio(id)] || BOARD_RATIOS[0]; }
  function sizeCfg(id) { return BOARD_SIZE_MAP[normSize(id)] || BOARD_SIZES[1]; }
  /* 画板主题：外观可随时切换，作品与存储结构不变；主题是全局的（yanio.snow.v1 根 theme 优先，settings.theme 兼容） */
  const BOARD_THEMES = [
    { id: 'snow', name: '雪地', app: '雪迹', board: '雪地', work: '雪迹', kicker: 'SNOW TRACE',
      desc: '在雪地上写字、画画，联系人也会来留作品。',
      note: '雪面纹理、雪丘雪光与飘雪，字迹带压痕',
      cardPool: '雪地短句' },
    { id: 'paper', name: '白纸', app: '画板', board: '画板', work: '作品', kicker: 'PAPER BOARD',
      desc: '白纸画板，写字、画画都干净清爽。',
      note: '米白纸面与细方格纹，默认笔迹是平涂墨色',
      cardPool: '日常短句' },
    { id: 'kraft', name: '牛皮纸', app: '画板', board: '画板', work: '作品', kicker: 'KRAFT BOARD',
      desc: '牛皮纸画板，像一本旧手账。',
      note: '牛皮纸底色与纤维纹，默认笔迹平涂深褐墨色',
      cardPool: '日常短句' },
    { id: 'night', name: '夜墨', app: '画板', board: '画板', work: '作品', kicker: 'NIGHT BOARD',
      desc: '深色画板，浅色笔迹像夜里的粉笔字。',
      note: '深蓝墨色底，默认笔迹是浅色粉笔',
      cardPool: '日常短句' }
  ];
  const BOARD_THEME_MAP = {};
  BOARD_THEMES.forEach(function (t) { BOARD_THEME_MAP[t.id] = t; });
  function normTheme(id) { return (id && BOARD_THEME_MAP[id]) ? id : 'snow'; }
  function curTheme() {
    try { if (DATA && DATA.settings) return normTheme(DATA.settings.theme); } catch (e) {}
    return 'snow';
  }
  function T() { return BOARD_THEME_MAP[curTheme()] || BOARD_THEMES[0]; }
  function dimsFromRatio(id) {
    const r = ratioCfg(id);
    return { w: r.w, h: r.h, ratio: r.id };
  }
  function canvasOf(canvasId) {
    for (let i = 0; i < DATA.canvases.length; i++) if (DATA.canvases[i].id === canvasId) return DATA.canvases[i];
    return null;
  }
  function canvasDims(canvasId) {
    const c = canvasOf(canvasId);
    return dimsFromRatio(c ? c.ratio : '9:13');
  }
  function canvasSize(canvasId) {
    const c = canvasOf(canvasId);
    return normSize(c ? c.size : 'medium');
  }
  function workDims(w) {
    const cw = w && Number(w.cw), ch = w && Number(w.ch);
    if (cw > 0 && ch > 0) return { w: cw, h: ch };
    if (w && w.canvasId) {
      const c = canvasOf(w.canvasId);
      if (c) return dimsFromRatio(c.ratio);
    }
    return { w: W, h: HGT };
  }
  function workPixelSize(w) {
    const d = workDims(w);
    const cs = sizeCfg(w && w.canvasId ? canvasSize(w.canvasId) : 'medium');
    const k = Math.min(cs.px / d.w, 1600 / d.h);
    return { w: Math.max(1, Math.round(d.w * k)), h: Math.max(1, Math.round(d.h * k)) };
  }
  const LINE = '#8298aa';
  /* 手写感字体栈：优先系统里真正的手写/楷体字，避免一律退成宋体印刷体 */
  const HAND_FONT = '"HanziPen SC","Hannotate SC","Klee","Kaiti SC","STKaiti","KaiTi","楷体","LXGW WenKai","AR PL UKai CN",serif';
  const LINE_H = 1.36;
  const COLORS = [
    { id: 'snow', label: '压痕', value: '#8298aa' },
    { id: 'ink', label: '暮蓝', value: '#516779' },
    { id: 'warm', label: '暖棕', value: '#9c7560' },
    { id: 'rose', label: '淡粉', value: '#a87e88' }
  ];
  const SIZE_LABEL = { small: '小', medium: '中', large: '大' };
  const TYPE_LABEL = { text: '写字', drawing: '画画', mixed: '混合' };
  const CHANNEL_LABEL = { chat: '聊天', sms: '短信', dm: '私信', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: '音乐私信', moment: '动态', vchatPost: 'vchat 朋友圈', qchatPost: 'qchat 动态' };
  /* 主动创作 / 回应作品的触发概率可在设置里调整（触发后写字 / 画画各半） */
  /* 联系人「画画」里代码随机线条的占比（其余抽预设图案） */
  const LINE_DOODLE_PCT = 40;

  /* ---------------- 内置雪迹字卡 ---------------- */
  const BUILTIN_CARDS = [
    { id: 'b01', cat: '日常分享', text: '今天的雪很安静。' },
    { id: 'b02', cat: '日常分享', text: '窗外飘了一点雪。' },
    { id: 'b03', cat: '日常分享', text: '刚喝完一杯热的。' },
    { id: 'b04', cat: '日常分享', text: '路过一棵挂满雪的树。' },
    { id: 'b05', cat: '日常分享', text: '今天风有点凉。' },
    { id: 'b06', cat: '日常分享', text: '晚饭吃得很暖。' },
    { id: 'b07', cat: '问候', text: '最近还好吗？' },
    { id: 'b08', cat: '问候', text: '今天有好好吃饭吗？' },
    { id: 'b09', cat: '问候', text: '出门记得多穿一点。' },
    { id: 'b10', cat: '问候', text: '晚上好，冷不冷？' },
    { id: 'b11', cat: '想念', text: '有点想你了。' },
    { id: 'b12', cat: '想念', text: '下雪的时候总会想到你。' },
    { id: 'b13', cat: '想念', text: '想和你一起看雪。' },
    { id: 'b14', cat: '想念', text: '今天也想起你了。' },
    { id: 'b15', cat: '想念', text: '要是你在旁边就好了。' },
    { id: 'b16', cat: '喜欢与亲近', text: '喜欢你。' },
    { id: 'b17', cat: '喜欢与亲近', text: '和你待在一起很安心。' },
    { id: 'b18', cat: '喜欢与亲近', text: '想牵你的手。' },
    { id: 'b19', cat: '喜欢与亲近', text: '有你在就很好。' },
    { id: 'b20', cat: '喜欢与亲近', text: '悄悄靠近一点。' },
    { id: 'b21', cat: '玩笑与可爱表达', text: '雪地里的猫爪印是我留的。' },
    { id: 'b22', cat: '玩笑与可爱表达', text: '给你堆一个小雪人。' },
    { id: 'b23', cat: '玩笑与可爱表达', text: '不要踩我的雪人！' },
    { id: 'b24', cat: '玩笑与可爱表达', text: '把雪塞进你领子里。' },
    { id: 'b25', cat: '玩笑与可爱表达', text: '嘿嘿，被我画到了吧。' },
    { id: 'b26', cat: '邀请与约定', text: '下次一起看雪吧。' },
    { id: 'b27', cat: '邀请与约定', text: '等雪停了去散步吧。' },
    { id: 'b28', cat: '邀请与约定', text: '周末一起堆雪人？' },
    { id: 'b29', cat: '邀请与约定', text: '有空来雪地找我。' },
    { id: 'b30', cat: '邀请与约定', text: '说好了，明年也一起。' },
    { id: 'b31', cat: '简短回应', text: '嗯，我在。' },
    { id: 'b32', cat: '简短回应', text: '好呀。' },
    { id: 'b33', cat: '简短回应', text: '看见啦。' },
    { id: 'b34', cat: '简短回应', text: '晚安。' },
    { id: 'b35', cat: '简短回应', text: '早安。' },
    { id: 'b36', cat: '其他', text: '雪会记得每个脚印。' },
    { id: 'b37', cat: '其他', text: '慢慢走，不着急。' },
    { id: 'b38', cat: '其他', text: '今天也辛苦了。' },
    { id: 'b39', cat: '其他', text: '留一片雪给你。' }
  ];
  /* 非雪地主题使用的通用短句池（不写入存储，数量与雪地池一致，方便设置页直接展示） */
  const GENERAL_CARDS = [
    { id: 'g01', cat: '日常分享', text: '今天的光很温柔。' },
    { id: 'g02', cat: '日常分享', text: '刚喝完一杯热的。' },
    { id: 'g03', cat: '日常分享', text: '路过一棵开满花的树。' },
    { id: 'g04', cat: '日常分享', text: '窗外起风了。' },
    { id: 'g05', cat: '日常分享', text: '今天的云很好看。' },
    { id: 'g06', cat: '日常分享', text: '晚饭吃得很暖。' },
    { id: 'g07', cat: '问候', text: '最近还好吗？' },
    { id: 'g08', cat: '问候', text: '今天有好好吃饭吗？' },
    { id: 'g09', cat: '问候', text: '出门记得带伞。' },
    { id: 'g10', cat: '问候', text: '晚上好，今天累不累？' },
    { id: 'g11', cat: '想念', text: '有点想你了。' },
    { id: 'g12', cat: '想念', text: '今天也想起你了。' },
    { id: 'g13', cat: '想念', text: '要是你在旁边就好了。' },
    { id: 'g14', cat: '想念', text: '想和你一起散步。' },
    { id: 'g15', cat: '想念', text: '把今天留给你。' },
    { id: 'g16', cat: '喜欢与亲近', text: '喜欢你。' },
    { id: 'g17', cat: '喜欢与亲近', text: '和你待在一起很安心。' },
    { id: 'g18', cat: '喜欢与亲近', text: '想牵你的手。' },
    { id: 'g19', cat: '喜欢与亲近', text: '有你在就很好。' },
    { id: 'g20', cat: '喜欢与亲近', text: '悄悄靠近一点。' },
    { id: 'g21', cat: '玩笑与可爱表达', text: '嘿嘿，被我画到了吧。' },
    { id: 'g22', cat: '玩笑与可爱表达', text: '抓住你了。' },
    { id: 'g23', cat: '玩笑与可爱表达', text: '给你留了一个小记号。' },
    { id: 'g24', cat: '玩笑与可爱表达', text: '不许擦掉哦。' },
    { id: 'g25', cat: '邀请与约定', text: '下次一起去散步吧。' },
    { id: 'g26', cat: '邀请与约定', text: '周末一起出去玩？' },
    { id: 'g27', cat: '邀请与约定', text: '有空来画板找我。' },
    { id: 'g28', cat: '邀请与约定', text: '说好了，不见不散。' },
    { id: 'g29', cat: '简短回应', text: '嗯，我在。' },
    { id: 'g30', cat: '简短回应', text: '好呀。' },
    { id: 'g31', cat: '简短回应', text: '看见啦。' },
    { id: 'g32', cat: '简短回应', text: '晚安。' },
    { id: 'g33', cat: '简短回应', text: '早安。' },
    { id: 'g34', cat: '其他', text: '慢慢走，不着急。' },
    { id: 'g35', cat: '其他', text: '今天也辛苦了。' },
    { id: 'g36', cat: '其他', text: '留一份好心情给你。' },
    { id: 'g37', cat: '其他', text: '把这一刻记下来。' },
    { id: 'g38', cat: '其他', text: '这样就很好了。' },
    { id: 'g39', cat: '其他', text: '下次见。' }
  ];
  function builtinCards() { return curTheme() === 'snow' ? BUILTIN_CARDS : GENERAL_CARDS; }

  /* ---------------- 预设图案（SVG 路径） ---------------- */
  function PL(d) { return '<path class="xj-line" pathLength="1" d="' + d + '"/>'; }
  function PC(cx, cy, r) { return '<circle class="xj-line" pathLength="1" cx="' + cx + '" cy="' + cy + '" r="' + r + '"/>'; }
  function PE(cx, cy, rx, ry) { return '<ellipse class="xj-line" pathLength="1" cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '"/>'; }
  function snowflakeSvg() {
    const arm = PL('M50 12 L50 88 M50 28 L42 20 M50 28 L58 20 M50 72 L42 80 M50 72 L58 80');
    return '<g transform="rotate(0 50 50)">' + arm + '</g>' +
      '<g transform="rotate(60 50 50)">' + arm + '</g>' +
      '<g transform="rotate(120 50 50)">' + arm + '</g>' +
      PC(50, 50, 4);
  }
  const PATTERNS = [
    /* 可爱图案 */
    { id: 'cat', label: '猫脸', cat: '可爱', svg:
      PL('M24 48 C24 34 36 28 50 28 C64 28 76 34 76 48 C76 72 64 86 50 86 C36 86 24 72 24 48 Z') +
      PL('M26 40 C22 28 25 20 34 18 C40 22 44 28 45 34') +
      PL('M74 40 C78 28 75 20 66 18 C60 22 56 28 55 34') +
      PC(40, 52, 2.2) + PC(60, 52, 2.2) +
      PL('M47 60 Q50 57 53 60 Q52 64 50 64 Q48 64 47 60 Z') +
      PL('M50 64 Q50 70 44 70 M50 64 Q50 70 56 70') +
      PL('M30 58 L16 55 M30 64 L17 67 M70 58 L84 55 M70 64 L83 67') },
    { id: 'rabbit', label: '兔子', cat: '可爱', svg:
      PL('M38 40 C30 22 28 8 36 7 C44 7 46 22 45 40') +
      PL('M62 40 C70 22 72 8 64 7 C56 7 54 22 55 40') +
      PL('M26 52 C26 38 37 32 50 32 C63 32 74 38 74 52 C74 74 63 88 50 88 C37 88 26 74 26 52 Z') +
      PC(40, 54, 2.2) + PC(60, 54, 2.2) +
      PL('M47 60 Q50 57 53 60 Q50 65 47 60 Z') +
      PL('M50 65 Q50 71 44 71 M50 65 Q50 71 56 71') },
    { id: 'bear', label: '小熊', cat: '可爱', svg:
      PC(50, 52, 28) + PC(27, 29, 11) + PC(73, 29, 11) +
      PC(27, 29, 4.5) + PC(73, 29, 4.5) +
      PC(40, 50, 2.2) + PC(60, 50, 2.2) +
      PE(50, 64, 11, 8.5) +
      PL('M47 59 Q50 56 53 59 Q50 64 47 59 Z') +
      PL('M50 64 Q50 70 45 69 M50 64 Q50 70 55 69') },
    { id: 'smile', label: '笑脸', cat: '可爱', svg:
      PC(50, 50, 32) + PC(38, 43, 2.2) + PC(62, 43, 2.2) +
      PL('M32 58 Q50 78 68 58') },
    /* 自然图案 */
    { id: 'flower', label: '小花', cat: '自然', svg:
      PL('M50 53 C48 66 52 76 50 90') +
      PL('M50 68 Q34 60 30 72 Q42 80 50 68') +
      PL('M50 76 Q66 68 70 80 Q58 86 50 76') +
      '<g>' + PL('M50 45 C41 32 43 18 50 12 C57 18 59 32 50 45 Z') +
      '<path class="xj-line" pathLength="1" transform="rotate(72 50 45)" d="M50 45 C41 32 43 18 50 12 C57 18 59 32 50 45 Z"/>' +
      '<path class="xj-line" pathLength="1" transform="rotate(144 50 45)" d="M50 45 C41 32 43 18 50 12 C57 18 59 32 50 45 Z"/>' +
      '<path class="xj-line" pathLength="1" transform="rotate(216 50 45)" d="M50 45 C41 32 43 18 50 12 C57 18 59 32 50 45 Z"/>' +
      '<path class="xj-line" pathLength="1" transform="rotate(288 50 45)" d="M50 45 C41 32 43 18 50 12 C57 18 59 32 50 45 Z"/>' +
      '</g>' + PC(50, 45, 7) },
    { id: 'tree', label: '树', cat: '自然', svg:
      PL('M47 88 L47 60 M53 88 L53 60') +
      PL('M50 10 L32 38 L42 38 L26 62 L74 62 L58 38 L68 38 Z') +
      PL('M24 88 Q50 80 76 88') },
    { id: 'sun', label: '太阳', cat: '自然', svg:
      PC(50, 48, 17) +
      PL('M50 16 L50 8 M50 88 L50 80 M18 48 L10 48 M90 48 L82 48 M27 25 L21 19 M73 71 L79 77 M73 25 L79 19 M27 71 L21 77') },
    { id: 'moon', label: '月亮', cat: '自然', svg:
      PL('M62 16 C38 14 20 34 22 56 C24 78 46 90 66 82 C48 76 38 58 42 42 C45 30 52 22 62 16 Z') +
      PL('M74 26 L74 34 M70 30 L78 30 M82 50 L82 56 M79 53 L85 53') },
    { id: 'cloud', label: '云朵', cat: '自然', svg:
      PL('M24 66 C12 66 10 50 22 46 C22 30 40 22 54 30 C64 18 86 26 84 44 C94 48 92 66 78 66 Z') },
    /* 冬日图案 */
    { id: 'snowman', label: '雪人', cat: '冬日', svg:
      PC(50, 74, 20) + PC(50, 50, 14) + PC(50, 28, 10) +
      PC(46, 26, 1.2) + PC(54, 26, 1.2) +
      PL('M50 29 L58 31 L50 33') +
      PC(50, 46, 1.5) + PC(50, 54, 1.5) + PC(50, 64, 1.5) +
      PL('M36 48 L20 40 L14 44 M64 48 L80 40 L86 44') +
      PL('M41 20 L59 20 M43 20 L44 10 L56 10 L57 20') +
      PL('M42 37 Q50 41 58 37') },
    { id: 'snowflake', label: '雪花', cat: '冬日', svg: snowflakeSvg() },
    { id: 'snowhouse', label: '雪屋', cat: '冬日', svg:
      PL('M24 86 L24 48 L50 26 L76 48 L76 86 Z') +
      PL('M20 50 L50 24 L80 50') +
      PL('M42 86 L42 66 Q50 60 58 66 L58 86') +
      PL('M56 56 L66 56 L66 66 L56 66 Z') +
      PL('M66 36 L66 24 L72 24 L72 40') +
      PL('M16 88 Q50 80 84 88') },
    { id: 'gloves', label: '手套', cat: '冬日', svg:
      PL('M30 86 L30 54 C18 50 18 36 28 30 C28 20 42 18 42 28 C50 32 50 48 40 54 L40 86 Z') +
      PL('M20 46 C16 48 16 54 22 56') +
      PL('M26 82 L38 82 M26 88 L38 88') +
      '<g><path class="xj-line" pathLength="1" transform="translate(16 4) rotate(-14 50 60)" d="M30 86 L30 54 C18 50 18 36 28 30 C28 20 42 18 42 28 C50 32 50 48 40 54 L40 86 Z"/>' +
      '<path class="xj-line" pathLength="1" transform="translate(16 4) rotate(-14 50 60)" d="M26 82 L38 82"/></g>' },
    { id: 'scarf', label: '围巾', cat: '冬日', svg:
      PL('M20 28 Q50 46 80 28 L80 48 Q50 66 20 48 Z') +
      PL('M32 34 L32 54 M46 41 L46 61 M60 41 L60 61') +
      PL('M26 52 L22 86 L34 82 L36 58') +
      PL('M64 56 L68 84 L78 78 L74 48') },
    /* 简单图形 */
    { id: 'heart', label: '爱心', cat: '简单', svg:
      PL('M50 84 C22 62 18 42 34 32 C44 26 50 36 50 42 C50 36 56 26 66 32 C82 42 78 62 50 84 Z') },
    { id: 'star', label: '星星', cat: '简单', svg:
      PL('M50 14 L60 39 L87 41 L66 58 L73 84 L50 69 L27 84 L34 58 L13 41 L40 39 Z') },
    { id: 'circle', label: '圆圈', cat: '简单', svg: PC(50, 50, 32) },
    { id: 'wave', label: '波浪线', cat: '简单', svg:
      PL('M14 52 Q26 32 38 52 Q50 72 62 52 Q74 32 86 52') },
    { id: 'arrow', label: '小箭头', cat: '简单', svg:
      PL('M18 66 L78 34 M78 34 L60 34 M78 34 L70 52') },
    /* ---- 扩展图案（可爱 / 自然 / 冬日 / 简单） ---- */
    { id: 'paw', label: '爪印', cat: '可爱', svg:
      PE(25, 32, 7, 9) + PE(41, 21, 7.5, 9.5) + PE(59, 21, 7.5, 9.5) + PE(75, 32, 7, 9) +
      PL('M50 50 C36 48 22 64 31 77 C39 85 46 75 50 65 C54 75 61 85 69 77 C78 64 64 48 50 50 Z') },
    { id: 'fish', label: '小鱼', cat: '可爱', svg:
      PL('M16 50 C28 33 56 33 70 50 C56 67 28 67 16 50 Z') +
      PL('M70 50 L89 35 L85 50 L89 65 Z') +
      PC(32, 45, 2.2) + PC(52, 40, 1.8) + PC(55, 46, 1.8) +
      PL('M38 55 Q44 60 50 55') },
    { id: 'butterfly', label: '蝴蝶', cat: '可爱', svg:
      PL('M50 28 L50 72') + PC(50, 23, 4) +
      PL('M48 20 Q42 11 35 11 M52 20 Q58 11 65 11') +
      PL('M48 36 C28 18 14 28 20 44 C24 54 38 54 48 44 Z') +
      PL('M52 36 C72 18 86 28 80 44 C76 54 62 54 52 44 Z') +
      PL('M48 50 C30 48 24 64 30 72 C38 78 48 68 50 56 Z') +
      PL('M52 50 C70 48 76 64 70 72 C62 78 52 68 50 56 Z') },
    { id: 'penguin', label: '企鹅', cat: '可爱', svg:
      PL('M50 16 C34 16 24 34 24 54 C24 76 36 88 50 88 C64 88 76 76 76 54 C76 34 66 16 50 16 Z') +
      PL('M50 42 C37 42 32 60 34 72 C38 85 62 85 66 72 C68 60 63 42 50 42 Z') +
      PC(41, 42, 2.2) + PC(59, 42, 2.2) +
      PL('M44 50 L56 50 L50 58 Z') +
      PL('M24 54 C14 58 16 72 28 74 M76 54 C86 58 84 72 72 74') +
      PL('M38 88 L31 93 L45 90 M62 88 L69 93 L55 90') },
    { id: 'ghost', label: '小幽灵', cat: '可爱', svg:
      PL('M28 86 L28 38 C28 20 72 20 72 38 L72 86 L64 78 L56 86 L48 78 L40 86 Z') +
      PC(42, 46, 2.6) + PC(58, 46, 2.6) + PE(50, 57, 4, 3) },
    { id: 'mountain', label: '小山', cat: '自然', svg:
      PL('M8 78 L34 36 L48 56 L60 30 L92 78 Z') +
      PL('M24 52 L34 36 L42 48 M52 42 L60 30 L68 42') +
      PC(78, 22, 7) + PL('M4 78 L96 78') },
    { id: 'leaf', label: '叶子', cat: '自然', svg:
      PL('M20 80 C18 44 42 22 82 18 C82 56 58 82 20 80 Z') +
      PL('M20 80 L44 56 M44 56 L62 36 M44 56 L40 42 M44 56 L58 62') },
    { id: 'rain', label: '雨滴', cat: '自然', svg:
      PL('M50 12 C40 28 30 42 30 54 C30 66 40 74 50 74 C60 74 70 66 70 54 C70 42 60 28 50 12 Z') +
      PL('M40 52 Q40 60 46 64') +
      PL('M23 30 L18 40 M78 32 L73 43 M21 58 L15 68 M79 62 L73 72') },
    { id: 'rainbow', label: '彩虹', cat: '自然', svg:
      PL('M10 78 C10 28 90 28 90 78') +
      PL('M23 78 C23 43 77 43 77 78') +
      PL('M36 78 C36 58 64 58 64 78') +
      PC(10, 80, 5) + PC(90, 80, 5) },
    { id: 'mushroom', label: '蘑菇', cat: '自然', svg:
      PL('M20 52 C20 26 80 26 80 52 Z') +
      PL('M40 52 L40 78 C40 86 60 86 60 78 L60 52') +
      PC(38, 42, 3.5) + PC(56, 36, 3) + PC(64, 46, 2.5) +
      PL('M32 82 Q50 86 68 82') },
    { id: 'clover', label: '四叶草', cat: '自然', svg:
      '<g>' +
      '<path class="xj-line" pathLength="1" d="M50 50 C36 36 28 20 42 18 C50 18 50 30 50 38 C50 30 50 18 58 18 C72 20 64 36 50 50 Z"/>' +
      '<path class="xj-line" pathLength="1" transform="rotate(90 50 50)" d="M50 50 C36 36 28 20 42 18 C50 18 50 30 50 38 C50 30 50 18 58 18 C72 20 64 36 50 50 Z"/>' +
      '<path class="xj-line" pathLength="1" transform="rotate(180 50 50)" d="M50 50 C36 36 28 20 42 18 C50 18 50 30 50 38 C50 30 50 18 58 18 C72 20 64 36 50 50 Z"/>' +
      '<path class="xj-line" pathLength="1" transform="rotate(270 50 50)" d="M50 50 C36 36 28 20 42 18 C50 18 50 30 50 38 C50 30 50 18 58 18 C72 20 64 36 50 50 Z"/>' +
      '</g>' + PL('M50 50 Q47 70 40 88') },
    { id: 'cup', label: '热饮', cat: '冬日', svg:
      PL('M26 44 L34 84 L66 84 L74 44 Z') + PL('M24 44 L76 44') +
      PL('M74 54 C90 52 92 72 72 74') +
      PL('M42 32 Q36 24 44 16 M54 32 Q48 24 56 14 M64 34 Q58 26 64 18') },
    { id: 'candle', label: '蜡烛', cat: '冬日', svg:
      PL('M38 44 L38 82 L62 82 L62 44 Z') +
      PL('M38 44 Q46 52 50 46 Q54 54 62 44') +
      PL('M50 44 L50 36') +
      PL('M50 16 C42 26 42 34 50 36 C58 34 58 26 50 16 Z') +
      PL('M30 82 L70 82 M26 88 L74 88') },
    { id: 'gift', label: '礼物', cat: '冬日', svg:
      PL('M24 42 L76 42 L76 84 L24 84 Z') +
      PL('M20 34 L80 34 L80 46 L20 46 Z') +
      PL('M50 34 L50 84') +
      PL('M50 34 C32 34 30 18 42 16 C48 16 50 26 50 34 Z') +
      PL('M50 34 C68 34 70 18 58 16 C52 16 50 26 50 34 Z') },
    { id: 'pine', label: '松树', cat: '冬日', svg:
      PL('M50 10 L34 34 L42 34 L28 54 L38 54 L22 74 L78 74 L62 54 L72 54 L58 34 L66 34 Z') +
      PL('M46 74 L46 88 L54 88 L54 74') +
      PL('M18 88 Q50 82 82 88') },
    { id: 'square', label: '方块', cat: '简单', svg:
      PL('M28 28 L72 28 L72 72 L28 72 Z') },
    { id: 'triangle', label: '三角', cat: '简单', svg:
      PL('M50 22 L80 74 L20 74 Z') },
    { id: 'diamond', label: '菱形', cat: '简单', svg:
      PL('M50 16 L80 50 L50 84 L20 50 Z') },
    { id: 'lightning', label: '闪电', cat: '简单', svg:
      PL('M56 10 L28 52 L48 52 L40 90 L74 44 L54 44 Z') },
    { id: 'spiral', label: '螺旋', cat: '简单', svg:
      PL('M52 50 C52 44 44 44 44 50 C44 60 58 62 62 50 C66 36 48 28 38 38 C26 50 32 72 50 76 C72 80 84 60 80 42 C76 22 52 14 34 20') },
    { id: 'music', label: '音符', cat: '简单', svg:
      PL('M40 66 L40 24 L74 16 L74 56') +
      PE(32, 69, 10, 7) + PE(66, 59, 10, 7) +
      PL('M40 32 L74 24') }
  ];
  const PATTERN_MAP = {};
  PATTERNS.forEach(function (p) { PATTERN_MAP[p.id] = p; });
  const PAT_CATS = [
    { key: 'cute', label: '可爱' },
    { key: 'nature', label: '自然' },
    { key: 'winter', label: '冬日' },
    { key: 'simple', label: '简单' }
  ];
  const CAT_KEY = { '可爱': 'cute', '自然': 'nature', '冬日': 'winter', '简单': 'simple' };

  const DECOS = {
    snowflake: PL('M12 3 L12 21 M4 7 L20 17 M20 7 L4 17'),
    star: PL('M12 2.6 L14.8 8.6 L21.4 9.5 L16.6 14 L17.8 20.6 L12 17.4 L6.2 20.6 L7.4 14 L2.6 9.5 L9.2 8.6 Z'),
    heart: PL('M12 20.5 C5 15.5 3 11 7 8.2 C10 6.2 12 9 12 10.6 C12 9 14 6.2 17 8.2 C21 11 19 15.5 12 20.5 Z'),
    dot: PC(12, 12, 2.6),
    footprint: PL('M8 4 C11 4 12 7 11 10 C10 13 9 14 9 17 C9 19 6 19 6 17 C6 14 5 12 5 9 C5 6 6 4 8 4 Z') +
      PL('M16 9 C19 9 20 12 19 15 C18 18 17 19 17 21 C17 23 14 23 14 21 C14 18 13 17 13 14 C13 11 14 9 16 9 Z')
  };
  const DECO_IDS = ['snowflake', 'star', 'heart', 'dot', 'footprint'];

  /* ---------------- 状态与存储 ---------------- */
  function defaults() {
    return {
      v: 1,
      settings: {
        activeOn: true, replyOn: true, animOn: true, snowBg: true, theme: 'snow',
        activeCool: 45, activeCoolUnit: 'min', replyCool: 10, replyCoolUnit: 'min', maxLen: 40,
        activePct: 70, replyPct: 80,
        /* 三类字卡来源：字卡库·系统预设聊天 / 字卡库·自行添加聊天 / 雪迹单独文字库 */
        cardSources: { preset: true, custom: true, snow: true },
        art: {
          linePct: 40,
          cats: { cute: true, nature: true, winter: true, simple: true },
          selfPick: false,
          recent: { pats: [], fams: [], cards: [] }
        },
        /* 雪迹发送：联系人留下作品时按概率再发到聊天框 / 发动态；一次发 2~3 个框进入查岗 */
        ext: { sendPct: 30, twoPct: 20, threePct: 5, momentOn: true, momentPct: 20, vchatOn: false, vchatPct: 20, qchatOn: false, qchatPct: 20, remindPct: 60, syncReply: false, migratedSyncReplyV2: true, nudgeCool: 15, nudgeCoolUnit: 'min', stealMomentPct: 45 }
      },
      customCards: [],
      canvases: [{ id: 'c1', createdAt: Date.now(), ratio: '9:13', size: 'medium' }],
      currentCanvasId: 'c1',
      works: [],
      messages: [],
      events: [],
      state: { lastActiveAt: 0, lastReplyAt: 0 }
    };
  }
  function timeMsOf(v, unit, def) {
    try { if (window.Y && Y.util && Y.util.timeMs) return Y.util.timeMs(v, unit, def, 'min'); } catch (e) {}
    return Math.max(1, Number(v) || def) * 60e3;
  }
  function timeUnitOf(u) {
    try { if (window.Y && Y.util && Y.util.timeUnitOf) return Y.util.timeUnitOf(u); } catch (e) {}
    return (u === 's' || u === 'h') ? u : 'min';
  }
  function timeNorm(v, unit, def) {
    try { if (window.Y && Y.util && Y.util.timeNorm) return window.Y.util.timeNorm(v, unit, def, 'min'); } catch (e) {}
    return Math.max(1, Math.min(720, Math.round(Number(v) || def)));
  }
  function timeConvert(v, from, to) {
    try { if (window.Y && Y.util && Y.util.timeConvert) return window.Y.util.timeConvert(v, from, to); } catch (e) {}
    return Math.round(Number(v) * 1000) / 1000;
  }
  function unitSeg(attr, key, unit) {
    if (window.Y && Y.util && Y.util.unitSegHTML) return Y.util.unitSegHTML(attr, key, unit);
    const u = timeUnitOf(unit);
    const L = { s: '秒', min: '分钟', h: '小时' };
    return '<select class="unit-seg-sel" ' + attr + '="' + key + '" aria-label="时间单位">' +
      ['s', 'min', 'h'].map(function (k) {
        return '<option value="' + k + '"' + (u === k ? ' selected' : '') + '>' + L[k] + '</option>';
      }).join('') + '</select>';
  }
  function syncUnitSeg(sel) {
    if (window.Y && Y.util && Y.util.syncUnitSeg) Y.util.syncUnitSeg(sel);
  }
  function clampNum(v, def, min, max) {
    const n = Number(v);
    if (!isFinite(n)) return def;
    return Math.max(min, Math.min(max, n));
  }
  /* 查岗记录里「TA 看过的我的最近动静」：只保留计数与最近时间，存档归一化用 */
  function normCheckProbe(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const n = function (v) { const x = Number(v); return isFinite(x) ? Math.max(0, Math.min(9999, Math.round(x))) : 0; };
    const p = {
      chat: n(raw.chat), sms: n(raw.sms), dm: n(raw.dm), moments: n(raw.moments),
      lastAt: Math.max(0, Number(raw.lastAt) || 0)
    };
    if (raw.lastCh) p.lastCh = String(raw.lastCh).slice(0, 12);
    if (raw.lastText) p.lastText = String(raw.lastText).slice(0, 80);
    return (p.chat || p.sms || p.dm || p.moments || p.lastAt) ? p : null;
  }
  function normalize(raw) {
    const def = defaults();
    const d = raw && typeof raw === 'object' ? raw : {};
    const out = def;
    const s = d.settings && typeof d.settings === 'object' ? d.settings : {};
    out.settings.activeOn = s.activeOn !== false;
    out.settings.replyOn = s.replyOn !== false;
    out.settings.animOn = s.animOn !== false;
    out.settings.snowBg = s.snowBg !== false;
    /* 主题：新档直接读 theme；旧档把「关闭雪花背景」迁移为白纸画板 */
    out.settings.theme = (s.theme && BOARD_THEME_MAP[s.theme]) ? s.theme : (s.snowBg === false ? 'paper' : 'snow');
    const acu = (window.Y && Y.util && Y.util.timeUnitOf) ? Y.util.timeUnitOf(s.activeCoolUnit) : 'min';
    const rcu = (window.Y && Y.util && Y.util.timeUnitOf) ? Y.util.timeUnitOf(s.replyCoolUnit) : 'min';
    out.settings.activeCoolUnit = acu;
    out.settings.replyCoolUnit = rcu;
    out.settings.activeCool = (window.Y && Y.util && Y.util.timeNorm) ? Y.util.timeNorm(s.activeCool, acu, 45, 'min') : Math.round(clampNum(s.activeCool, 45, 1, 1440));
    out.settings.replyCool = (window.Y && Y.util && Y.util.timeNorm) ? Y.util.timeNorm(s.replyCool, rcu, 10, 'min') : Math.round(clampNum(s.replyCool, 10, 1, 1440));
    out.settings.activePct = Math.round(clampNum(s.activePct, 70, 0, 100));
    out.settings.replyPct = Math.round(clampNum(s.replyPct, 80, 0, 100));
    out.settings.maxLen = Math.round(clampNum(s.maxLen, 40, 2, 120));
    const cs = s.cardSources && typeof s.cardSources === 'object' ? s.cardSources : null;
    if (cs) {
      out.settings.cardSources = { preset: cs.preset !== false, custom: cs.custom !== false, snow: cs.snow !== false };
    } else {
      /* 旧档迁移：旧「内置字卡」= 雪迹文字库；旧「用户自定义」= 字卡库自行添加；「两者」三类全开 */
      const old = s.cardSource === 'builtin' ? 'builtin' : (s.cardSource === 'custom' ? 'custom' : 'both');
      out.settings.cardSources = old === 'builtin'
        ? { preset: false, custom: false, snow: true }
        : (old === 'custom' ? { preset: false, custom: true, snow: false } : { preset: true, custom: true, snow: true });
    }
    const artRaw = s.art && typeof s.art === 'object' ? s.art : {};
    const artCatsRaw = artRaw.cats && typeof artRaw.cats === 'object' ? artRaw.cats : {};
    const cleanRecent = function (v, max) {
      if (!Array.isArray(v)) return [];
      const arr = [];
      v.forEach(function (x) {
        const t = String(x == null ? '' : x).slice(0, 90);
        if (t && arr.indexOf(t) < 0) arr.push(t);
      });
      return arr.slice(-max);
    };
    const artRecentRaw = artRaw.recent && typeof artRaw.recent === 'object' ? artRaw.recent : {};
    out.settings.art = {
      linePct: Math.round(clampNum(artRaw.linePct, 40, 0, 100)),
      cats: {
        cute: artCatsRaw.cute !== false,
        nature: artCatsRaw.nature !== false,
        winter: artCatsRaw.winter !== false,
        simple: artCatsRaw.simple !== false
      },
      selfPick: artRaw.selfPick === true,
      recent: {
        pats: cleanRecent(artRecentRaw.pats, 12),
        fams: cleanRecent(artRecentRaw.fams, 12),
        cards: cleanRecent(artRecentRaw.cards, 12)
      }
    };
    const extRaw = s.ext && typeof s.ext === 'object' ? s.ext : {};
    const coolUnit = (window.Y && Y.util && Y.util.timeUnitOf) ? Y.util.timeUnitOf(extRaw.nudgeCoolUnit) : 'min';
    const extLegacy = extRaw.migratedSyncReplyV2 !== true;
    out.settings.ext = {
      sendPct: Math.round(clampNum(extRaw.sendPct, 30, 0, 100)),
      twoPct: Math.round(clampNum(extRaw.twoPct, 20, 0, 100)),
      threePct: Math.round(clampNum(extRaw.threePct, 5, 0, 100)),
      momentOn: extRaw.momentOn !== false,
      momentPct: Math.round(clampNum(extRaw.momentPct, 20, 0, 100)),
      vchatOn: extRaw.vchatOn === true,
      vchatPct: Math.round(clampNum(extRaw.vchatPct, 20, 0, 100)),
      qchatOn: extRaw.qchatOn === true,
      qchatPct: Math.round(clampNum(extRaw.qchatPct, 20, 0, 100)),
      remindPct: Math.round(clampNum(extRaw.remindPct, 60, 0, 100)),
      /* 旧默认会把我的首次回复复制到其他查岗框；迁移后默认关闭，可在设置里重新打开 */
      syncReply: extLegacy ? false : extRaw.syncReply !== false,
      migratedSyncReplyV2: true,
      nudgeCool: (window.Y && Y.util && Y.util.timeNorm) ? Y.util.timeNorm(extRaw.nudgeCool, coolUnit, 15, 'min') : Math.round(clampNum(extRaw.nudgeCool, 15, 1, 720)),
      nudgeCoolUnit: coolUnit,
      stealMomentPct: Math.round(clampNum(extRaw.stealMomentPct, 45, 0, 100))
    };
    if (Array.isArray(d.customCards)) {
      const seen = {};
      d.customCards.forEach(function (c, i) {
        if (!c) return;
        const text = String(typeof c === 'string' ? c : (c.text || '')).trim().slice(0, 120);
        if (!text || seen[text]) return;
        seen[text] = 1;
        out.customCards.push({ id: String(c.id || ('cc-' + i + '-' + Math.random().toString(36).slice(2, 5))), text: text, enabled: c.enabled !== false });
      });
    }
    if (!Array.isArray(d.canvases) || !d.canvases.length) d.canvases = out.canvases;
    d.canvases.forEach(function (c, i) {
      if (!c) return;
      const id = String(c.id || ('c' + (i + 1)));
      if (out.canvases.some(function (x) { return x.id === id; })) return;
      out.canvases.push({ id: id, createdAt: Number(c.createdAt) || Date.now(), ratio: normRatio(c.ratio), size: normSize(c.size) });
    });
    const validCanvas = function (id) { return out.canvases.some(function (c) { return c.id === id; }); };
    if (Array.isArray(d.works)) {
      d.works.forEach(function (w) {
        if (!w || !w.id || !Array.isArray(w.objects)) return;
        const creator = w.creator === 'contact' ? 'contact' : 'user';
        const type = (w.type === 'drawing' || w.type === 'mixed' || w.type === 'text') ? w.type : 'text';
        const canvasId = validCanvas(w.canvasId) ? w.canvasId : out.canvases[0].id;
        const to = Array.isArray(w.to) ? w.to.filter(function (x, i, arr) {
          return typeof x === 'string' && x in CHANNEL_LABEL && arr.indexOf(x) === i;
        }) : [];
        let ci = null;
        if (w.checkInfo && typeof w.checkInfo === 'object') {
          const rawCi = w.checkInfo;
          const chs = Array.isArray(rawCi.channels) ? rawCi.channels.filter(function (x, i, arr) {
            return typeof x === 'string' && (x === 'chat' || x === 'sms' || x === 'dm' || x === 'qchat' || x === 'vchat' || x === 'tchat' || x === 'music') && arr.indexOf(x) === i;
          }) : [];
          const keepCi = chs.length > 1 || (w.trigger === 'check' && chs.length > 0);
          if (keepCi) {
            const primary = chs.indexOf(rawCi.primary) >= 0 ? rawCi.primary : chs[0];
            const src = String(rawCi.source || '');
            ci = {
              at: Number(rawCi.at) || Number(w.createdAt) || Date.now(),
              primary: primary,
              channels: chs,
              state: (rawCi.state === 'replied' || rawCi.state === 'closed') ? rawCi.state : 'pending',
              repliedIn: chs.indexOf(rawCi.repliedIn) >= 0 ? rawCi.repliedIn : '',
              repliedAt: Number(rawCi.repliedAt) || 0,
              nudged: !!rawCi.nudged,
              nudgedAt: Number(rawCi.nudgedAt) || 0,
              steal: String(rawCi.steal || ''),
              statusAction: String(rawCi.statusAction || ''),
              feedbackAt: Number(rawCi.feedbackAt) || 0,
              source: (src === 'manual' || src === 'auto' || src === 'proactive' || src === 'snow') ? src : '',
              probe: normCheckProbe(rawCi.probe),
              replyText: String(rawCi.replyText || '').slice(0, 240),
              nudgeText: String(rawCi.nudgeText || '').slice(0, 240),
              feedbackText: String(rawCi.feedbackText || '').slice(0, 240)
            };
          }
        }
        const cobj = out.canvases.filter(function (c) { return c.id === canvasId; })[0];
        const cdims = dimsFromRatio(cobj ? cobj.ratio : '9:13');
        const wcw = Number(w.cw) > 0 ? Number(w.cw) : cdims.w;
        const wch = Number(w.ch) > 0 ? Number(w.ch) : cdims.h;
        const wox = isFinite(Number(w.ox)) ? Number(w.ox) : 0;
        const woy = isFinite(Number(w.oy)) ? Number(w.oy) : 0;
        const pushed = {
          id: String(w.id), creator: creator, type: type,
          createdAt: Number(w.createdAt) || Date.now(),
          sent: w.sent !== false, read: w.read !== false ? true : (creator === 'user' ? true : !!w.read),
          canvasId: canvasId, cw: wcw, ch: wch, ox: wox, oy: woy,
          objects: w.objects.filter(function (o) { return o && (o.kind === 'text' || o.kind === 'stroke' || o.kind === 'pattern'); }),
          fav: !!w.fav, trigger: w.trigger || '', to: to, check: !!w.check || !!ci
        };
        if (ci) pushed.checkInfo = ci;
        out.works.push(pushed);
      });
    }
    if (Array.isArray(d.messages)) {
      d.messages.forEach(function (m) {
        if (!m || !m.id) return;
        out.messages.push({
          id: String(m.id), workId: String(m.workId || ''),
          from: m.from === 'user' ? 'user' : 'contact',
          createdAt: Number(m.createdAt) || Date.now(), read: !!m.read
        });
      });
    }
    /* 已读状态对齐：作品与对应消息任一边已读就算已读，避免记录里显示「已读」、
       桌面角标却还把它算成未读；作品已不存在的旧消息也不再挂在未读数上 */
    const workById = {};
    out.works.forEach(function (w) { workById[w.id] = w; });
    out.messages.forEach(function (m) {
      if (m.from !== 'contact') return;
      const w = workById[m.workId];
      if (!w) { m.read = true; return; }
      if (w.read || m.read) { w.read = true; m.read = true; }
    });
    if (Array.isArray(d.events)) {
      d.events.forEach(function (e) {
        if (!e || !e.id) return;
        out.events.push({
          id: String(e.id), kind: e.kind === 'reply' ? 'reply' : 'active',
          status: String(e.status || 'pending'), workId: e.workId ? String(e.workId) : '',
          baseWorkId: e.baseWorkId ? String(e.baseWorkId) : '',
          createdAt: Number(e.createdAt) || Date.now(),
          due: Number(e.due) || 0, type: e.type || ''
        });
      });
    }
    out.currentCanvasId = validCanvas(d.currentCanvasId) ? d.currentCanvasId : out.canvases[0].id;
    if (d.state && typeof d.state === 'object') {
      out.state.lastActiveAt = Number(d.state.lastActiveAt) || 0;
      out.state.lastReplyAt = Number(d.state.lastReplyAt) || 0;
    }
    return out;
  }
  /* 与 touch 同一套原始串缓存：角标 5s 一拍 / 定时补算 / 切联系人反复读同一份雪迹存档时
     不再重复 JSON.parse + normalize 整份作品与事件。写入后同步换缓存。 */
  let normCache = null;
  function readSnowRaw() {
    try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; }
  }
  function parseSnowDoc(raw) {
    if (!raw) return null;
    try {
      const doc = JSON.parse(raw);
      return doc && typeof doc === 'object' ? doc : null;
    } catch (e) { return null; }
  }
  function loadFor(cid) {
    const id = String(cid || 'ta');
    const raw = readSnowRaw();
    if (!normCache || normCache.raw !== raw) {
      normCache = { raw: raw, doc: parseSnowDoc(raw), byCid: Object.create(null) };
    }
    if (Object.prototype.hasOwnProperty.call(normCache.byCid, id)) return normCache.byCid[id];
    let data;
    const doc = normCache.doc;
    if (!doc) data = normalize(null);
    else if (id === 'ta') data = normalize(doc);
    else {
      const map = doc.byContact && typeof doc.byContact === 'object' ? doc.byContact : null;
      data = normalize(map && map[id] ? map[id] : null);
    }
    if (doc) {
      /* 主题跨联系人共用：优先看根级 theme；旧档没有时以默认联系人的设置迁移一次，避免切联系人外观跳变 */
      const dt = (doc.theme && BOARD_THEME_MAP[doc.theme]) ? doc.theme
        : (doc.settings && doc.settings.theme && BOARD_THEME_MAP[doc.settings.theme] ? doc.settings.theme
          : (doc.settings && doc.settings.snowBg === false ? 'paper' : 'snow'));
      data.settings.theme = dt;
    }
    normCache.byCid[id] = data;
    return data;
  }
  let dataCid = activeCid();
  /* 低配 + 流畅模式时，启动阶段先不解析整份雪迹存档（作品多时 200KB+），
     等首屏放出来后的空闲时段再由 boot() / 打开应用 / 外部接口按需加载 */
  let DATA = null;
  /* 本次运行时用户已经点开 / 回复 / 看过的作品 id：仅内存，用于判断延迟回调（650ms 入库、
     图片导出后外发失败）到达时作品是否已被读过，避免把已读翻回未读；不写入存储。 */
  const userReadIds = new Set();
  function ensureData() {
    if (!DATA) DATA = loadFor(dataCid);
    return DATA;
  }
  function allContactIds() {
    try {
      const C = window.Y && window.Y.contacts;
      if (C && C.list) {
        const ids = C.list().map(function (c) { return c && c.id; }).filter(Boolean);
        if (ids.length) return ids;
      }
    } catch (e) {}
    return [activeCid()];
  }
  function withContactData(cid, fn) {
    const prevCid = dataCid, prevData = DATA;
    if (!DATA || cid !== dataCid) { dataCid = cid; DATA = loadFor(cid); }
    try { return fn(); }
    finally { dataCid = prevCid; DATA = prevData; }
  }

  /* 每位联系人最多保留最近 200 份雪迹作品；更早的只从雪迹记录里移除（联动消息 / 事件一起清），
     已经发到聊天 / 动态的内容不在这里删除，避免误删用户对话。 */
  const MAX_WORKS = 200;
  function trimSnowWorks() {
    if (!DATA || !Array.isArray(DATA.works) || DATA.works.length <= MAX_WORKS) return false;
    const sorted = DATA.works.slice().sort(function (a, b) {
      return (Number(a && a.createdAt) || 0) - (Number(b && b.createdAt) || 0);
    });
    const drop = new Set();
    let over = DATA.works.length - MAX_WORKS;
    /* 带查岗记录的旧作品保留下来，避免雪迹查岗的历史随着裁剪消失 */
    for (let i = 0; i < sorted.length && over > 0; i++) {
      const w = sorted[i];
      if (!w || !w.id || w.checkInfo) continue;
      drop.add(w.id);
      over--;
    }
    if (!drop.size) return false;
    DATA.works = DATA.works.filter(function (w) { return !w || !drop.has(w.id); });
    if (Array.isArray(DATA.messages)) DATA.messages = DATA.messages.filter(function (m) { return !m || !drop.has(m.workId); });
    if (Array.isArray(DATA.events)) DATA.events = DATA.events.filter(function (e) { return !e || !drop.has(e.workId); });
    return true;
  }

  function save(fields) {
    try {
      const cid = dataCid;
      /* 只改动指定顶层字段时走局部改写：不把整份雪迹（作品 / 消息 / 事件 / 其它联系人）重新序列化。
         多位联系人（byContact 结构）或局部改写失败时回退整份保存。 */
      if (cid === 'ta' && Array.isArray(fields) && fields.length &&
          window.Y && window.Y.store && typeof window.Y.store.patchJsonFields === 'function') {
        const curRaw = readSnowRaw();
        if (curRaw) {
          const themeNow = normTheme(DATA.settings && DATA.settings.theme);
          if (DATA.settings) DATA.settings.theme = themeNow;
          const changes = {};
          fields.forEach(function (k) {
            if (k === 'theme') changes.theme = themeNow;
            else changes[k] = DATA[k];
          });
          if (fields.indexOf('settings') >= 0) changes.theme = themeNow;
          if (window.Y.store.patchJsonFields(KEY, changes)) {
            const nextRaw = localStorage.getItem(KEY) || '';
            if (normCache && normCache.doc) {
              fields.forEach(function (k) { if (k !== 'theme') normCache.doc[k] = clone(DATA[k]); });
              normCache.doc.theme = themeNow;
              normCache.raw = nextRaw;
              normCache.byCid[cid] = DATA;
              Object.keys(normCache.byCid).forEach(function (k) {
                const one = normCache.byCid[k];
                if (one && one.settings) one.settings.theme = themeNow;
              });
            }
            updateBadge();
            return;
          }
        }
      }
    } catch (e) {}
    try {
      const cid = dataCid;
      const curRaw = readSnowRaw();
      let doc = {};
      if (normCache && normCache.raw === curRaw && normCache.doc) doc = clone(normCache.doc);
      else {
        const parsed = parseSnowDoc(curRaw);
        if (parsed) doc = parsed;
      }
      const out = clone(DATA);
      delete out.byContact;
      if (cid === 'ta') {
        Object.keys(doc).forEach(function (k) { if (k !== 'byContact') delete doc[k]; });
        Object.keys(out).forEach(function (k) { doc[k] = out[k]; });
      } else {
        if (!doc.byContact || typeof doc.byContact !== 'object') doc.byContact = {};
        doc.byContact[cid] = out;
      }
      /* 主题是画板外观，跨联系人共用：写在根级 theme，settings.theme 保持镜像 */
      const themeNow = normTheme(out.settings && out.settings.theme);
      if (out.settings) out.settings.theme = themeNow;
      doc.theme = themeNow;
      const nextRaw = JSON.stringify(doc);
      localStorage.setItem(KEY, nextRaw);
      if (normCache) {
        normCache.raw = nextRaw;
        normCache.doc = doc;
        normCache.byCid[cid] = DATA;
        Object.keys(normCache.byCid).forEach(function (k) {
          const one = normCache.byCid[k];
          if (one && one.settings) one.settings.theme = themeNow;
        });
      } else {
        normCache = { raw: nextRaw, doc: doc, byCid: Object.create(null) };
        normCache.byCid[cid] = DATA;
      }
    } catch (e) {}
    updateBadge();
  }

  /* ---------------- 小工具 ---------------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rint(a, b) { return Math.floor(rnd(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function snap() { return JSON.stringify(ui.draft); }
  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }
  function findWork(id) {
    for (let i = 0; i < DATA.works.length; i++) if (DATA.works[i].id === id) return DATA.works[i];
    return null;
  }
  function findEvent(id) {
    for (let i = 0; i < DATA.events.length; i++) if (DATA.events[i].id === id) return DATA.events[i];
    return null;
  }
  function materialId() {
    return dataCid || activeCid() || 'ta';
  }
  function identity() {
    const cid = dataCid || activeCid();
    let me = '用户', peer = '联系人', meAv = '', peerAv = '';
    try {
      const ID = Y.store && Y.store.identity;
      const v = ID && ID.get ? ID.get('chat', cid) : null;
      if (v) {
        if (v.me) me = String(v.me);
        if (v.peer) peer = String(v.peer);
        meAv = v.meAvatar || '';
        peerAv = v.peerAvatar || '';
      }
    } catch (e) {}
    try {
      if (window.Y && Y.contacts && Y.contacts.name) {
        const nm = Y.contacts.name(cid, 'chat');
        if (nm && (!peer || peer === '联系人')) peer = nm;
      }
    } catch (e) {}
    return { me: me, peer: peer, meAv: meAv, peerAv: peerAv };
  }

  /* ---------------- 字卡池 ----------------
     三类来源：
     1) 字卡库·系统预设字卡·聊天（文字类，不含图片 / 表情包 / 语音）
     2) 字卡库·自行添加字卡·聊天（同上排除媒体）
     3) 雪迹单独文字库（内置 39 张雪地短句 + 雪迹设置里自增的字卡） */
  function cardTextOf(item) {
    if (item == null) return '';
    if (typeof item === 'string') return item.trim();
    return String(item.text || item.title || item.name || '').trim();
  }
  function pushCard(out, seen, c, maxLen) {
    const text = cardTextOf(c);
    if (!text || text.length > maxLen || seen[text]) return;
    /* 防御：混入的图片地址 / 媒体引用不当文字写进雪地 */
    if (/^(mref:|data:image\/|blob:|https?:\/\/)/i.test(text)) return;
    seen[text] = 1;
    out.push({
      id: c.id || '', text: text, source: c.source || 'builtin_card',
      category: c.category || '', from: c.from || ''
    });
  }
  const CHAT_TEXT_PATHS = ['import.主字卡', 'import.颜文字', 'import.emoji', 'import.拍一拍'];
  function libraryChatPaths() {
    const M = Y.materials;
    const out = [];
    if (M && M.categories) {
      try {
        M.categories('chat').forEach(function (c) {
          if (c && c.path && out.indexOf(c.path) < 0) out.push(c.path);
        });
      } catch (e) {}
    }
    CHAT_TEXT_PATHS.forEach(function (p) { if (out.indexOf(p) < 0) out.push(p); });
    return out;
  }
  function snowCustomCards() {
    return DATA.customCards.filter(function (c) { return c.enabled !== false && String(c.text || '').trim(); });
  }
  function snowLibraryCards(maxLen) {
    const out = [];
    const seen = {};
    builtinCards().forEach(function (c) {
      pushCard(out, seen, { id: 'snow:' + c.id, text: c.text, source: 'builtin_card', category: c.cat || '雪迹文字库', from: 'snow' }, maxLen);
    });
    snowCustomCards().forEach(function (c) {
      pushCard(out, seen, { id: 'snowc:' + c.id, text: c.text, source: 'custom_card', category: '雪迹自定义字卡', from: 'snow' }, maxLen);
    });
    return out;
  }
  function libraryPresetCards(maxLen) {
    const M = Y.materials;
    if (!M || !M.pool) return [];
    const id = materialId();
    const out = [];
    const seen = {};
    libraryChatPaths().forEach(function (path) {
      if (/^import\.(图片|表情包|语音)$/.test(path)) return;
      let list = [];
      try { list = M.pool(id, path, 'preset') || []; } catch (e) { list = []; }
      list.forEach(function (item, i) {
        pushCard(out, seen, {
          id: 'preset:' + path + '#b' + i, text: cardTextOf(item),
          source: 'builtin_card', category: '系统预设字卡', from: 'preset'
        }, maxLen);
      });
    });
    return out;
  }
  function libraryCustomCards(maxLen) {
    const M = Y.materials;
    if (!M || !M.pool) return [];
    const id = materialId();
    const out = [];
    const seen = {};
    CHAT_TEXT_PATHS.forEach(function (path) {
      let list = [];
      try { list = M.pool(id, path, 'added') || []; } catch (e) { list = []; }
      list.forEach(function (item, i) {
        const text = cardTextOf(item);
        if (!text) return;
        /* 自行添加的聊天字卡里也可能混进图片卡（主字卡/emoji 导入），按内容再挡一层 */
        if (/^(mref:|data:image\/|blob:|https?:\/\/)/i.test(text)) return;
        pushCard(out, seen, {
          id: 'custom:' + path + '#i' + i, text: text,
          source: 'custom_card', category: '自行添加字卡', from: 'custom'
        }, maxLen);
      });
    });
    return out;
  }
  function poolCards() {
    const maxLen = DATA.settings.maxLen;
    const cs = DATA.settings.cardSources || { preset: true, custom: true, snow: true };
    const out = [];
    const seen = {};
    const add = function (list) {
      list.forEach(function (c) { pushCard(out, seen, c, maxLen); });
    };
    if (cs.preset !== false) add(libraryPresetCards(maxLen));
    if (cs.custom !== false) add(libraryCustomCards(maxLen));
    if (cs.snow !== false) add(snowLibraryCards(maxLen));
    return out;
  }

  /* ---------------- 几何 / 布局 ---------------- */
  let graphemeSeg = null;
  try {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) graphemeSeg = new Intl.Segmenter('zh', { granularity: 'grapheme' });
  } catch (e) { graphemeSeg = null; }
  /* 按「看起来的一个字」切分：emoji 组合（ZWJ / 变体符）不会被拆成好几截 */
  function splitChars(str) {
    const s = String(str == null ? '' : str);
    if (!graphemeSeg) return Array.from(s);
    const out = [];
    try {
      const it = graphemeSeg.segment(s);
      for (const part of it) out.push(part.segment);
    } catch (e) { return Array.from(s); }
    return out;
  }
  function textLines(text, size) {
    const raw = String(text == null ? '' : text).replace(/\r/g, '').split('\n');
    const maxCh = size === 'large' ? 8 : (size === 'medium' ? 11 : 14);
    const lines = [];
    raw.forEach(function (seg) {
      seg = seg.trim();
      if (!seg) { lines.push(''); return; }
      const chars = splitChars(seg);
      for (let i = 0; i < chars.length; i += maxCh) lines.push(chars.slice(i, i + maxCh).join(''));
    });
    if (!lines.length) lines.push('');
    return lines.slice(0, 10);
  }
  function fontPx(size) { return size === 'large' ? 30 : (size === 'medium' ? 22 : 17); }
  function isEmojiChar(ch) {
    if (!ch) return false;
    const cp = ch.codePointAt(0) || 0;
    return cp >= 0x1F000 || (cp >= 0x2600 && cp <= 0x27BF) || ch.indexOf('\u200d') >= 0 || ch.indexOf('\ufe0f') >= 0;
  }
  function isPunctChar(ch) {
    return !!ch && /^[\u3001\u3002\uff0c\uff0e\uff1f\uff01,.?!;:\u2026\u2014]$/.test(ch);
  }
  function charAdvance(ch, fs) {
    if (ch === ' ') return fs * 0.4;
    if (isPunctChar(ch)) return fs * 0.58;
    if (isEmojiChar(ch)) return fs * 0.96;
    if (/[\u2e80-\u9fff\uff00-\uffef\u3000-\u303f]/.test(ch)) return fs * 0.98;
    return fs * 0.56;
  }
  function hash01(n) {
    const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }
  function isDefaultColor(c) {
    const raw = String(c == null ? '' : c);
    return !raw || raw === 'snow' || raw === LINE || raw.toLowerCase() === '#8298aa';
  }
  function paintColor(c, theme) {
    const th = normTheme(theme || curTheme());
    if (th === 'snow') return isDefaultColor(c) ? 'url(#xjInk)' : String(c);
    const raw = String(c == null ? '' : c).toLowerCase();
    if (isDefaultColor(c)) return th === 'paper' ? 'url(#xjInkPaper)' : (th === 'kraft' ? 'url(#xjInkKraft)' : 'url(#xjInkNight)');
    if (th === 'paper') {
      if (raw === '#516779') return '#31485a';
      if (raw === '#9c7560') return '#8f5d42';
      if (raw === '#a87e88') return '#9e5f70';
    } else if (th === 'kraft') {
      if (raw === '#516779') return '#334453';
      if (raw === '#9c7560') return '#7a492c';
      if (raw === '#a87e88') return '#8c5660';
    } else {
      if (raw === '#516779') return '#a6c8e2';
      if (raw === '#9c7560') return '#e5c19b';
      if (raw === '#a87e88') return '#e8b6c2';
    }
    return String(c);
  }
  function colorLabel(c, theme) {
    const th = normTheme(theme || curTheme());
    if (th === 'snow') return c.label;
    if (c.id === 'snow') return th === 'night' ? '粉笔' : '墨色';
    return c.label;
  }
  function colorCss(c, theme) {
    const th = normTheme(theme || curTheme());
    if (isDefaultColor(c.value)) return th === 'snow' ? '#8298aa' : (th === 'paper' ? '#2c3b48' : (th === 'kraft' ? '#3b2a1b' : '#eef3f8'));
    return paintColor(c.value, th);
  }
  function textSeed(raw, id) {
    const str = String(raw == null ? '' : raw) + '\u0001' + String(id || '');
    let n = 2166136261;
    for (let i = 0; i < str.length; i++) n = Math.imul(n ^ str.charCodeAt(i), 16777619) >>> 0;
    return n % 100000;
  }
  function textMetrics(o) {
    const scale = clampNum(o.scale, 1, 0.4, 4);
    const fs = fontPx(o.size || 'medium') * scale;
    const lines = textLines(o.text, o.size || 'medium');
    let maxW = fs * 0.6;
    lines.forEach(function (l) {
      let w = 0;
      splitChars(l).forEach(function (ch) { w += charAdvance(ch, fs); });
      if (w > maxW) maxW = w;
    });
    /* 手写会有倾斜、缩放与抖动，留够包围盒余量以免被裁切或点选不到 */
    const w = Math.max(fs * 1.1, maxW + fs * 0.42);
    const h = Math.max(fs, lines.length * fs * LINE_H + fs * 0.16);
    return { fs: fs, lines: lines, w: w, h: h };
  }
  function aabb(cx, cy, w, h, deg) {
    const r = (Number(deg) || 0) * Math.PI / 180;
    const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
    const rw = w * c + h * s, rh = w * s + h * c;
    return { x: cx - rw / 2, y: cy - rh / 2, w: rw, h: rh };
  }
  function unionRect(a, b) {
    if (!a) return b;
    if (!b) return a;
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x: x, y: y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }
  function overlap(a, b, pad) {
    pad = pad || 0;
    return !(a.x + a.w + pad <= b.x || b.x + b.w + pad <= a.x || a.y + a.h + pad <= b.y || b.y + b.h + pad <= a.y);
  }
  function objRect(o) {
    if (!o) return null;
    if (o.kind === 'text') {
      const m = textMetrics(o);
      return aabb(o.x, o.y, m.w, m.h, o.rotation);
    }
    if (o.kind === 'stroke') {
      if (o.bbox) return { x: o.bbox.x, y: o.bbox.y, w: o.bbox.w, h: o.bbox.h };
      return null;
    }
    if (o.kind === 'pattern') {
      let r = aabb(o.x, o.y, o.width || 60, o.height || 60, o.rotation);
      (o.aux || []).forEach(function (a) {
        r = unionRect(r, aabb(a.x, a.y, a.width || 36, a.height || 36, a.rotation));
      });
      return r;
    }
    return null;
  }
  function circleRect(a) { return a; }
  function canvasRects(canvasId) {
    const out = [];
    DATA.works.forEach(function (w) {
      if (w.canvasId !== canvasId) return;
      (w.objects || []).forEach(function (o) {
        const r = objRect(o);
        if (r) out.push(r);
      });
    });
    return out;
  }
  function canvasDensity(canvasId) {
    const d = canvasDims(canvasId);
    const W = d.w, HGT = d.h;
    let area = 0;
    canvasRects(canvasId).forEach(function (r) {
      const x1 = clamp(r.x, 0, W), y1 = clamp(r.y, 0, HGT);
      const x2 = clamp(r.x + r.w, 0, W), y2 = clamp(r.y + r.h, 0, HGT);
      if (x2 > x1 && y2 > y1) area += (x2 - x1) * (y2 - y1);
    });
    return Math.min(1, area / (W * HGT));
  }
  function findSpot(w, h, canvasId, extraRects) {
    const d = canvasDims(canvasId);
    const W = d.w, HGT = d.h;
    const existing = canvasRects(canvasId).concat(extraRects || []);
    const hw = Math.min(w, W - 12) / 2, hh = Math.min(h, HGT - 12) / 2;
    for (let i = 0; i < 40; i++) {
      const cx = rnd(hw + 10, W - hw - 10), cy = rnd(hh + 10, HGT - hh - 10);
      const r = { x: cx - w / 2, y: cy - h / 2, w: w, h: h };
      let bad = false;
      for (let j = 0; j < existing.length; j++) {
        if (overlap(r, existing[j], 6)) { bad = true; break; }
      }
      if (!bad) return { x: cx, y: cy };
    }
    /* 随机找不到空位时按网格扫一遍，返回重叠面积最小的位置 */
    let best = null, minArea = Infinity;
    const spanX = Math.max(0, W - 2 * hw - 16), spanY = Math.max(0, HGT - 2 * hh - 16);
    for (let gy = 0; gy <= 12; gy++) {
      for (let gx = 0; gx <= 8; gx++) {
        const cx = clamp(hw + 8 + spanX * (gx / 8), hw + 6, W - hw - 6);
        const cy = clamp(hh + 8 + spanY * (gy / 12), hh + 6, HGT - hh - 6);
        const r = { x: cx - w / 2, y: cy - h / 2, w: w, h: h };
        let area = 0;
        for (let j = 0; j < existing.length; j++) {
          const e = existing[j];
          const ox = Math.max(0, Math.min(r.x + r.w, e.x + e.w) - Math.max(r.x, e.x));
          const oy = Math.max(0, Math.min(r.y + r.h, e.y + e.h) - Math.max(r.y, e.y));
          area += ox * oy;
        }
        if (area <= 0) return { x: cx, y: cy };
        if (area < minArea) { minArea = area; best = { x: cx, y: cy }; }
      }
    }
    return best || { x: W / 2, y: HGT / 2 };
  }
  function colorVal(id) {
    for (let i = 0; i < COLORS.length; i++) if (COLORS[i].id === id) return COLORS[i].value;
    return LINE;
  }
  function brushWidth(id) { return id === 2 ? 2.8 : (id === 7 ? 7.5 : 4.8); }
  /* 兜底：缩放 / 旋转之后也保证作品完整落在画布内，不被屏幕裁掉 */
  function fitObject(o, dims) {
    if (!o) return;
    const d = dims || canvasDims(ui ? ui.canvasId : DATA.currentCanvasId);
    const W = d.w, HGT = d.h;
    if (o.kind === 'text') {
      let m = textMetrics(o);
      let ab = aabb(0, 0, m.w, m.h, o.rotation);
      const f = Math.min(1, (W - 6) / Math.max(1, ab.w), (HGT - 6) / Math.max(1, ab.h));
      if (f < 1) {
        o.scale = clamp((Number(o.scale) || 1) * f, 0.4, 3);
        m = textMetrics(o);
        ab = aabb(0, 0, m.w, m.h, o.rotation);
      }
      const rw = Math.min(ab.w, W - 6), rh = Math.min(ab.h, HGT - 6);
      o.x = clamp(o.x, rw / 2 + 3, W - rw / 2 - 3);
      o.y = clamp(o.y, rh / 2 + 3, HGT - rh / 2 - 3);
    } else if (o.kind === 'pattern') {
      let w = Number(o.width) || 60, h = Number(o.height) || 60;
      let ab = aabb(0, 0, w, h, o.rotation);
      const f = Math.min(1, (W - 6) / Math.max(1, ab.w), (HGT - 6) / Math.max(1, ab.h));
      if (f < 1) {
        o.width = clamp(w * f, 28, 220);
        o.height = clamp(h * f, 28, 220);
        ab = aabb(0, 0, o.width, o.height, o.rotation);
      }
      const rw = Math.min(ab.w, W - 6), rh = Math.min(ab.h, HGT - 6);
      o.x = clamp(o.x, rw / 2 + 3, W - rw / 2 - 3);
      o.y = clamp(o.y, rh / 2 + 3, HGT - rh / 2 - 3);
    }
  }

  /* ---------------- 渲染 ---------------- */
  function stagger(markup) {
    let i = 0;
    return String(markup).replace(/class="xj-line"/g, function () {
      const delay = Math.min(i++ * 0.06, 0.78);
      return 'class="xj-line" style="--d:' + delay.toFixed(3) + 's"';
    });
  }
  function patternInner(assetId, animate) {
    const p = PATTERN_MAP[assetId];
    if (!p) return '';
    return animate ? stagger(p.svg) : p.svg;
  }
  function decoMarkup(deco, animate) {
    const id = deco && (deco.assetId || deco.id);
    const body = DECOS[id] || DECOS.snowflake;
    const x = Number(deco.x) || 0, y = Number(deco.y) || 0;
    const size = Number(deco.size) || 14, rot = Number(deco.rotation) || 0;
    return '<g class="xj-deco' + (animate ? ' xj-anim' : '') + '" transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + rot.toFixed(1) + ') scale(' + (size / 24).toFixed(3) + ') translate(-12 -12)">' +
      (animate ? stagger(body) : body) + '</g>';
  }
  /* 嵌入雪面效果的全局 defs：放在面板根里，画布、缩略图、首页预览共用同一组滤镜 */
  function globalDefsMarkup() {
    return '<svg class="xj-defs" width="0" height="0" aria-hidden="true" focusable="false">' +
      '<defs>' +
        '<linearGradient id="xjInk" gradientUnits="objectBoundingBox" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#5f7b92"/><stop offset=".45" stop-color="#9db5c7"/><stop offset="1" stop-color="#6d879c"/>' +
        '</linearGradient>' +
        '<linearGradient id="xjSnowGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#ffffff"/><stop offset=".46" stop-color="#f6fafd"/><stop offset="1" stop-color="#dfe9f1"/>' +
        '</linearGradient>' +
        '<radialGradient id="xjSparkGrad">' +
          '<stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".35" stop-color="#ffffff" stop-opacity=".65"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<pattern id="xjTex" width="58" height="58" patternUnits="userSpaceOnUse">' +
          '<circle cx="7" cy="11" r="1.3" fill="#c9dbe7"/><circle cx="21" cy="34" r=".9" fill="#d3e2ec"/>' +
          '<circle cx="44" cy="18" r="1.1" fill="#ffffff"/><circle cx="37" cy="47" r="1.4" fill="#d7e6ef"/>' +
          '<circle cx="52" cy="35" r=".8" fill="#c3d7e4"/><circle cx="14" cy="50" r=".7" fill="#ffffff"/>' +
        '</pattern>' +
        '<filter id="xjSnowBlur" filterUnits="userSpaceOnUse" x="-80" y="-80" width="660" height="820">' +
          '<feGaussianBlur stdDeviation="17"/>' +
        '</filter>' +
        '<filter id="xjGroove" x="-120%" y="-120%" width="340%" height="340%" color-interpolation-filters="sRGB">' +
          /* 低频形变：让笔画不再是标准字形，低频摆动 + 高频毛边 */
          '<feTurbulence type="fractalNoise" baseFrequency=".035 .07" numOctaves="2" seed="11" result="warpNoise"/>' +
          '<feDisplacementMap in="SourceAlpha" in2="warpNoise" scale="2.4" xChannelSelector="R" yChannelSelector="G" result="a0"/>' +
          '<feDisplacementMap in="SourceGraphic" in2="warpNoise" scale="2.4" xChannelSelector="R" yChannelSelector="G" result="g0"/>' +
          '<feTurbulence type="fractalNoise" baseFrequency=".62 .88" numOctaves="2" seed="9" result="edgeNoise"/>' +
          '<feDisplacementMap in="a0" in2="edgeNoise" scale="1.15" xChannelSelector="R" yChannelSelector="G" result="aRough"/>' +
          '<feDisplacementMap in="g0" in2="edgeNoise" scale="1.15" xChannelSelector="R" yChannelSelector="G" result="roughRaw"/>' +
          '<feGaussianBlur in="roughRaw" stdDeviation=".3" result="softBlur"/>' +
          '<feComponentTransfer in="softBlur" result="soft"><feFuncA type="linear" slope=".84"/></feComponentTransfer>' +
          /* 槽外一圈被压暗的雪，以及左上内壁的深影 */
          '<feGaussianBlur in="aRough" stdDeviation="2.9" result="ambBlur"/>' +
          '<feFlood flood-color="#567994" flood-opacity=".28" result="ambCol"/>' +
          '<feComposite in="ambCol" in2="ambBlur" operator="in" result="ambient"/>' +
          '<feGaussianBlur in="aRough" stdDeviation="1.35" result="shBlur"/>' +
          '<feOffset in="shBlur" dx="-2.1" dy="-2.7" result="shOff"/>' +
          '<feFlood flood-color="#294a63" flood-opacity=".6" result="shCol"/>' +
          '<feComposite in="shCol" in2="shOff" operator="in" result="shadow"/>' +
          /* 右下雪壁反光 */
          '<feOffset in="shBlur" dx="1.8" dy="2.3" result="hiOff"/>' +
          '<feFlood flood-color="#ffffff" flood-opacity=".86" result="hiCol"/>' +
          '<feComposite in="hiCol" in2="hiOff" operator="in" result="hi"/>' +
          /* 槽底露出的细碎雪粒：直接复用高频噪声，省一层 turbulence */
          '<feColorMatrix in="edgeNoise" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .55 .55 0 0 -.55" result="grainAlpha"/>' +
          '<feComposite in="grainAlpha" in2="aRough" operator="in" result="grainIn"/>' +
          '<feMerge><feMergeNode in="ambient"/><feMergeNode in="hi"/><feMergeNode in="shadow"/><feMergeNode in="soft"/><feMergeNode in="grainIn"/></feMerge>' +
        '</filter>' +
        '<filter id="xjSnowGrain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
          '<feTurbulence type="fractalNoise" baseFrequency=".68" numOctaves="3" seed="5" result="n"/>' +
          '<feColorMatrix in="n" type="matrix" values="0 0 0 0 .42  0 0 0 0 .56  0 0 0 0 .68  .55 .35 .2 0 -.46"/>' +
        '</filter>' +
        /* 主题画板：白纸 / 牛皮纸 / 夜墨的背景与墨色 */
        '<linearGradient id="xjInkPaper" gradientUnits="objectBoundingBox" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#24313c"/><stop offset=".5" stop-color="#3b4c59"/><stop offset="1" stop-color="#2b3844"/>' +
        '</linearGradient>' +
        '<linearGradient id="xjInkKraft" gradientUnits="objectBoundingBox" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#3a2a1b"/><stop offset=".5" stop-color="#5a4029"/><stop offset="1" stop-color="#3d2c1d"/>' +
        '</linearGradient>' +
        '<linearGradient id="xjInkNight" gradientUnits="objectBoundingBox" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#f7fafc"/><stop offset=".5" stop-color="#d5e0e9"/><stop offset="1" stop-color="#eef4f8"/>' +
        '</linearGradient>' +
        '<linearGradient id="xjPaperGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#fffefb"/><stop offset=".55" stop-color="#fbf8f0"/><stop offset="1" stop-color="#f1ebdd"/>' +
        '</linearGradient>' +
        '<linearGradient id="xjKraftGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#e6cfa9"/><stop offset=".55" stop-color="#d8bc91"/><stop offset="1" stop-color="#c5a171"/>' +
        '</linearGradient>' +
        '<linearGradient id="xjNightGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#242c39"/><stop offset=".55" stop-color="#1b212c"/><stop offset="1" stop-color="#131820"/>' +
        '</linearGradient>' +
        '<pattern id="xjPaperTex" width="48" height="48" patternUnits="userSpaceOnUse">' +
          '<path d="M0 24 H48 M24 0 V48" stroke="#e6dcc8" stroke-width=".6" opacity=".55"/>' +
          '<circle cx="8" cy="10" r=".8" fill="#d8ccb6" opacity=".5"/><circle cx="35" cy="39" r=".7" fill="#d2c5ad" opacity=".45"/>' +
        '</pattern>' +
        '<pattern id="xjKraftTex" width="46" height="46" patternUnits="userSpaceOnUse">' +
          '<path d="M4 9 H19 M27 14 H42 M9 29 H24 M28 36 H40" stroke="#f1dfc0" stroke-width=".7" opacity=".35"/>' +
          '<path d="M3 38 H16 M30 6 H44 M20 22 H33" stroke="#a98659" stroke-width=".6" opacity=".28"/>' +
          '<circle cx="11" cy="20" r=".8" fill="#a98658" opacity=".35"/><circle cx="38" cy="26" r=".7" fill="#f3e4c8" opacity=".35"/>' +
        '</pattern>' +
        '<pattern id="xjNightTex" width="52" height="52" patternUnits="userSpaceOnUse">' +
          '<path d="M0 26 H52 M26 0 V52" stroke="#8fa4b8" stroke-width=".5" opacity=".12"/>' +
          '<circle cx="9" cy="12" r=".8" fill="#cfdae4" opacity=".35"/><circle cx="41" cy="37" r=".7" fill="#b9c9d8" opacity=".28"/>' +
        '</pattern>' +
      '</defs></svg>';
  }
  function renderObject(o, opts) {
    opts = opts || {};
    const anim = !!opts.animate;
    const lite = !!opts.lite;
    const th = normTheme(opts.theme || curTheme());
    const groove = (!lite && !opts.live && th === 'snow' && !perfMid()) ? ' filter="url(#xjGroove)"' : '';
    if (!o) return '';
    const draftAttr = opts.draft ? ' data-obj="' + esc(o.id) + '" data-draft="1"' : '';
    if (o.kind === 'text') {
      const m = textMetrics(o);
      const fs = m.fs;
      const lineH = fs * LINE_H;
      const startY = -(m.lines.length - 1) * lineH / 2 + fs * 0.34;
      const raw = String(o.text == null ? '' : o.text);
      const seed = textSeed(raw, o.id);
      let texts = '';
      let writeT = 0;
      m.lines.forEach(function (line, li) {
        const arr = splitChars(line);
        const widths = arr.map(function (ch) { return charAdvance(ch, fs); });
        let total = 0;
        widths.forEach(function (w) { total += w; });
        const lineShiftX = (hash01(seed + li * 131 + 2) - 0.5) * fs * 0.1;
        const lineShiftY = (hash01(seed + li * 173 + 5) - 0.5) * fs * 0.07;
        const lineTilt = (hash01(seed + li * 211 + 9) - 0.5) * fs * 0.13;
        let cur = -total / 2 + lineShiftX;
        const baseY = startY + li * lineH + lineShiftY;
        let drift = 0;
        arr.forEach(function (ch, i) {
          const cw = widths[i];
          if (!ch || /^\s$/.test(ch)) {
            writeT += 0.06;
            cur += cw;
            return;
          }
          const cx = cur + cw / 2;
          const frac = total > 0 ? clamp((cx + total / 2) / total, 0, 1) : 0.5;
          const emoji = isEmojiChar(ch);
          const punct = isPunctChar(ch);
          const rv = function (k) { return hash01(seed + li * 977 + i * 131 + k * 17); };
          /* 基线轻微游走：不是尺子量出来的直线 */
          drift = clamp(drift * 0.82 + (rv(1) - 0.5) * fs * 0.06, -fs * 0.11, fs * 0.11);
          const tx = cx + (rv(2) - 0.5) * fs * (punct ? 0.05 : 0.075);
          const ty = baseY + (frac - 0.5) * lineTilt + drift + (rv(3) - 0.5) * fs * 0.09 + (punct ? fs * 0.1 : 0);
          const rot = (rv(4) - 0.5) * (emoji ? 4 : 13);
          const skew = emoji ? 0 : -(2.5 + rv(5) * 6.5);
          const sx = emoji ? 1 : 0.9 + rv(6) * 0.18;
          const sy = emoji ? 1 : 0.92 + rv(7) * 0.16;
          const delay = Math.min(writeT, 1.9);
          texts += '<g transform="translate(' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ') rotate(' + rot.toFixed(2) + ') skewX(' + skew.toFixed(2) + ') scale(' + sx.toFixed(3) + ' ' + sy.toFixed(3) + ')">' +
            '<text x="0" y="0" text-anchor="middle" font-size="' + fs.toFixed(1) +
            '" class="xj-txt' + (anim ? ' xj-ch-anim' : '') + '" fill="' + esc(paintColor(o.color, th)) + '"' +
            (anim ? ' style="animation-delay:' + delay.toFixed(3) + 's"' : '') + '>' + esc(ch) + '</text></g>';
          /* 按字宽和标点停顿推进落笔节奏 */
          writeT += 0.06 + (cw / fs) * 0.03 + (punct ? 0.11 : 0);
          cur += cw;
        });
      });
      let decos = '';
      (o.decorations || []).forEach(function (d) { decos += decoMarkup(d, anim); });
      return '<g class="xj-obj xj-obj-text"' + draftAttr + groove + '>' +
        '<g transform="translate(' + Number(o.x).toFixed(1) + ' ' + Number(o.y).toFixed(1) + ') rotate(' + Number(o.rotation || 0).toFixed(1) + ')">' +
        texts + '</g>' + decos + '</g>';
    }
    if (o.kind === 'stroke') {
      const geom = strokeGeom(o);
      if (!geom.d) return '';
      let decos = '';
      (o.decorations || []).forEach(function (d0) { decos += decoMarkup(d0, anim); });
      const paint = paintColor(o.color, th);
      const swTxt = Number(o.strokeWidth || 3.6).toFixed(1);
      const live = !!opts.live;
      if (th !== 'snow') {
        const geo = geom.ribbon
          ? 'class="xj-strk' + (anim ? ' xj-strk-anim' : '') + '"' + (anim ? ' pathLength="1"' : '') +
            ' data-xj-geo="1" d="' + esc(geom.d) + '" style="fill:' + esc(paint) + ';stroke:none" opacity=".96"'
          : 'class="xj-strk' + (anim ? ' xj-strk-anim' : '') + '"' + (anim ? ' pathLength="1"' : '') +
            ' data-xj-geo="1" d="' + esc(geom.d) + '" fill="none" stroke="' + esc(paint) + '" stroke-width="' + swTxt +
            '" stroke-linecap="round" stroke-linejoin="round"';
        return '<g class="xj-obj xj-obj-stroke"' + draftAttr + '><path ' + geo + '/>' + decos + '</g>';
      }
      /* 雪地：暗壁 / 亮沿 / 压痕主体 三层雪槽，按同一光源（左上暗、右下亮）摆 */
      const defInk = isDefaultColor(o.color);
      const filt = (!lite && !live && !perfMid()) ? ' filter="url(#xjGroove)"' : '';
      const mainOp = defInk ? 0.82 : 0.92;
      const wallOp = defInk ? 0.34 : 0.26;
      const rimOp = defInk ? 0.8 : 0.66;
      const geoPath = function (cls, fillCol, strokeCol, op, tx, ty, extra) {
        let p = 'class="' + cls + '" data-xj-geo="1" d="' + esc(geom.d) + '"';
        if (geom.ribbon) p += ' style="fill:' + esc(fillCol) + ';stroke:none' + (extra || '') + '"';
        else {
          p += ' fill="none" stroke="' + esc(strokeCol) + '" stroke-width="' + swTxt +
            '" stroke-linecap="round" stroke-linejoin="round"' + (extra || '');
        }
        if (tx || ty) p += ' transform="translate(' + tx + ' ' + ty + ')"';
        p += ' opacity="' + op + '"';
        return '<path ' + p + '/>';
      };
      const wall = geoPath('xj-strk-wall', '#2f5069', '#2f5069', wallOp, -1.15, -1.45, '');
      const rim = geoPath('xj-strk-rim', '#ffffff', '#ffffff', rimOp, 1.05, 1.35, '');
      const mix = defInk ? ';mix-blend-mode:multiply' : '';
      let main = '';
      if (geom.ribbon) {
        main = '<path class="xj-strk" data-xj-geo="1" d="' + esc(geom.d) + '" style="fill:' + esc(paint) +
          ';stroke:none;opacity:' + mainOp + mix + '"' + filt + '/>';
      } else {
        main = '<path class="xj-strk' + (anim ? ' xj-strk-anim' : '') + '"' + (anim ? ' pathLength="1"' : '') +
          ' data-xj-geo="1" d="' + esc(geom.d) + '" fill="none" stroke="' + esc(paint) + '" stroke-width="' + swTxt +
          '" stroke-linecap="round" stroke-linejoin="round" style="opacity:' + mainOp + mix + '"' + filt + '/>';
      }
      const crumbs = (!live && !lite && !perfLite()) ? strokeCrumbsMarkup(o, geom) : '';
      return '<g class="xj-obj xj-obj-stroke"' + draftAttr + '>' + wall + rim + main + crumbs + decos + '</g>';
    }
    if (o.kind === 'pattern') {
      const w = Number(o.width) || 60, h = Number(o.height) || 60;
      let body = '';
      body += '<g class="xj-pat' + (anim ? ' xj-anim' : '') + '" transform="translate(' + Number(o.x).toFixed(1) + ' ' + Number(o.y).toFixed(1) +
        ') rotate(' + Number(o.rotation || 0).toFixed(1) + ') scale(' + (w / 100).toFixed(3) + ' ' + (h / 100).toFixed(3) + ') translate(-50 -50)">' +
        patternInner(o.assetId, anim) + '</g>';
      (o.aux || []).forEach(function (a) {
        const aw = Number(a.width) || 36, ah = Number(a.height) || 36;
        body += '<g class="xj-pat' + (anim ? ' xj-anim' : '') + '" transform="translate(' + Number(a.x).toFixed(1) + ' ' + Number(a.y).toFixed(1) +
          ') rotate(' + Number(a.rotation || 0).toFixed(1) + ') scale(' + (aw / 100).toFixed(3) + ' ' + (ah / 100).toFixed(3) + ') translate(-50 -50)">' +
          patternInner(a.assetId, anim) + '</g>';
      });
      (o.decorations || []).forEach(function (d) { body += decoMarkup(d, anim); });
      return '<g class="xj-obj xj-obj-pattern"' + draftAttr + groove + '>' + body + '</g>';
    }
    return '';
  }
  /* 单份作品 / 单个旧对象坏掉时只跳过它，不让整个雪迹打不开（多机型反馈过旧笔画让面板报错） */
  function safeRenderObject(o, opts) {
    try { return renderObject(o, opts); } catch (e) {
      try { console.warn('[yanio] 雪迹对象渲染失败', e); } catch (e2) {}
      return '';
    }
  }
  function renderWork(w, opts) {
    opts = opts || {};
    const anim = !!opts.animate;
    const lite = !!opts.lite;
    const th = normTheme(opts.theme || curTheme());
    const key = (dataCid || '') + '|' + th + '|' + (lite ? '1' : '0') + '|' + (anim ? '1' : '0') + '|' + (perfMid() ? '1' : '0') + '|' +
      (w && w.id) + '|' + (w && w.cw) + 'x' + (w && w.ch) + '|' + (w && w.ox || 0) + ',' + (w && w.oy || 0);
    const hit = workCache.get(key);
    if (hit) return hit;
    let html = '<g class="xj-work" data-work="' + esc(w.id) + '" data-creator="' + esc(w.creator) + '">';
    (w.objects || []).forEach(function (o) { html += safeRenderObject(o, { animate: anim, lite: lite, theme: th }); });
    html += '</g>';
    if (workCache.size > 240) workCache.clear();
    workCache.set(key, html);
    return html;
  }
  function unionWorkRect(w) {
    let r = null;
    (w.objects || []).forEach(function (o) {
      const x = objRect(o);
      if (x) r = unionRect(r, x);
    });
    return r;
  }
  function snowSparklesMarkup(dims) {
    const d = dims || { w: W, h: HGT };
    const W = d.w, HGT = d.h;
    let out = '';
    for (let i = 0; i < 18; i++) {
      const x = 10 + hash01(i * 3.17 + 1.3) * (W - 20);
      const y = 12 + hash01(i * 5.71 + 4.1) * (HGT - 24);
      const r = 1.2 + hash01(i * 9.31 + 2.7) * 1.8;
      const dur = 2.8 + hash01(i * 2.33 + 5.4) * 3.6;
      const del = hash01(i * 7.73 + 3.2) * 6;
      out += '<circle class="xj-spark" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r.toFixed(2) +
        '" fill="url(#xjSparkGrad)" style="animation-duration:' + dur.toFixed(2) + 's;animation-delay:-' + del.toFixed(2) + 's"/>';
    }
    return out;
  }
  function snowFlakesMarkup(dims) {
    const d = dims || { w: W, h: HGT };
    const W = d.w;
    let out = '';
    for (let i = 0; i < 14; i++) {
      const x = hash01(i * 4.19 + 2.6) * W;
      const r = 1 + hash01(i * 6.37 + 7.2) * 1.9;
      const dur = 12 + hash01(i * 2.91 + 1.8) * 13;
      const del = hash01(i * 8.17 + 6.5) * 24;
      const dx = (hash01(i * 3.73 + 9.1) - 0.5) * 52;
      out += '<circle class="xj-flake" cx="' + x.toFixed(1) + '" cy="0" r="' + r.toFixed(2) +
        '" fill="#ffffff" style="--dx:' + dx.toFixed(1) + 'px;animation-duration:' + dur.toFixed(1) + 's;animation-delay:-' + del.toFixed(1) + 's"/>';
    }
    return out;
  }
  function snowSceneMarkup(lite, opts, dims) {
    opts = opts || {};
    const d = dims || { w: W, h: HGT };
    const W = d.w, HGT = d.h;
    const p = function (x, y) { return (W * x).toFixed(1) + ' ' + (HGT * y).toFixed(1); };
    if (lite) {
      return '<rect x="0" y="0" width="' + W + '" height="' + HGT + '" fill="url(#xjSnowGrad)"/>' +
        '<ellipse cx="' + (W * 0.18) + '" cy="' + (HGT * 0.91) + '" rx="' + (W * 0.56) + '" ry="' + (HGT * 0.17) + '" fill="#d3e3ee" opacity=".42"/>' +
        '<ellipse cx="' + (W * 0.85) + '" cy="' + (HGT * 0.18) + '" rx="' + (W * 0.43) + '" ry="' + (HGT * 0.13) + '" fill="#ffffff" opacity=".55"/>' +
        '<path d="M0 ' + (HGT * 0.754) + ' Q' + p(0.2, 0.704) + ' ' + p(0.41, 0.742) + ' Q' + p(0.62, 0.781) + ' ' + p(0.83, 0.731) +
          ' Q' + p(0.93, 0.71) + ' ' + W + ' ' + (HGT * 0.731) + ' L' + W + ' ' + HGT + ' L0 ' + HGT + ' Z" fill="#dce8f1" opacity=".42"/>' +
        '<rect class="xj-snow-tex" x="0" y="0" width="' + W + '" height="' + HGT + '" fill="url(#xjTex)"/>';
    }
    return '<rect x="0" y="0" width="' + W + '" height="' + HGT + '" fill="url(#xjSnowGrad)"/>' +
      '<g class="xj-snow-drift" aria-hidden="true">' +
        '<g filter="url(#xjSnowBlur)">' +
          '<ellipse cx="' + (W * 0.16) + '" cy="' + (HGT * 0.91) + '" rx="' + (W * 0.55) + '" ry="' + (HGT * 0.162) + '" fill="#cfe0ec" opacity=".55"/>' +
          '<ellipse cx="' + (W * 0.84) + '" cy="' + (HGT * 0.2) + '" rx="' + (W * 0.44) + '" ry="' + (HGT * 0.135) + '" fill="#ffffff" opacity=".62"/>' +
          '<ellipse cx="' + (W * 0.58) + '" cy="' + (HGT * 0.57) + '" rx="' + (W * 0.32) + '" ry="' + (HGT * 0.138) + '" fill="#ffffff" opacity=".26"/>' +
          '<ellipse cx="' + (W * 0.29) + '" cy="' + (HGT * 0.28) + '" rx="' + (W * 0.344) + '" ry="' + (HGT * 0.12) + '" fill="#d8e6f0" opacity=".32"/>' +
        '</g>' +
        '<path d="M0 ' + (HGT * 0.754) + ' Q' + p(0.2, 0.704) + ' ' + p(0.41, 0.742) + ' Q' + p(0.62, 0.781) + ' ' + p(0.83, 0.731) +
          ' Q' + p(0.93, 0.71) + ' ' + W + ' ' + (HGT * 0.731) + ' L' + W + ' ' + HGT + ' L0 ' + HGT + ' Z" fill="#dce8f1" opacity=".55"/>' +
        '<path d="M0 ' + (HGT * 0.842) + ' Q' + p(0.25, 0.8) + ' ' + p(0.51, 0.831) + ' Q' + p(0.76, 0.862) + ' ' + W + ' ' + (HGT * 0.819) +
          ' L' + W + ' ' + HGT + ' L0 ' + HGT + ' Z" fill="#e7f0f6" opacity=".62"/>' +
        '<path d="M0 ' + (HGT * 0.12) + ' Q' + p(0.24, 0.065) + ' ' + p(0.47, 0.1) + ' Q' + p(0.72, 0.138) + ' ' + W + ' ' + (HGT * 0.085) +
          ' L' + W + ' 0 L0 0 Z" fill="#ffffff" opacity=".5"/>' +
      '</g>' +
      '<g class="xj-snow-sparkles" aria-hidden="true">' + snowSparklesMarkup(d) + '</g>' +
      '<rect class="xj-snow-grain" x="0" y="0" width="' + W + '" height="' + HGT + '" fill="#fff" filter="url(#xjSnowGrain)" opacity=".42"/>' +
      '<rect class="xj-snow-tex" x="0" y="0" width="' + W + '" height="' + HGT + '" fill="url(#xjTex)"/>' +
      (opts.animate ? '<g class="xj-snowfall" aria-hidden="true">' + snowFlakesMarkup(d) + '</g>' : '');
  }
  function paperSceneMarkup(lite, dims) {
    const d = dims || { w: W, h: HGT };
    const W = d.w, H = d.h;
    let out = '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#xjPaperGrad)"/>';
    if (!lite) out += '<ellipse cx="' + (W * 0.82).toFixed(1) + '" cy="' + (H * 0.12).toFixed(1) + '" rx="' + (W * 0.46).toFixed(1) + '" ry="' + (H * 0.2).toFixed(1) + '" fill="#ffffff" opacity=".55"/>';
    out += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#xjPaperTex)" opacity="' + (lite ? '.62' : '.8') + '"/>';
    return out;
  }
  function kraftSceneMarkup(lite, dims) {
    const d = dims || { w: W, h: HGT };
    const W = d.w, H = d.h;
    let out = '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#xjKraftGrad)"/>';
    if (!lite) out += '<ellipse cx="' + (W * 0.2).toFixed(1) + '" cy="' + (H * 0.14).toFixed(1) + '" rx="' + (W * 0.5).toFixed(1) + '" ry="' + (H * 0.22).toFixed(1) + '" fill="#f7e7c8" opacity=".22"/>' +
      '<ellipse cx="' + (W * 0.82).toFixed(1) + '" cy="' + (H * 0.88).toFixed(1) + '" rx="' + (W * 0.48).toFixed(1) + '" ry="' + (H * 0.2).toFixed(1) + '" fill="#9c7748" opacity=".18"/>';
    out += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#xjKraftTex)" opacity="' + (lite ? '.65' : '.85') + '"/>';
    return out;
  }
  function nightSceneMarkup(lite, dims) {
    const d = dims || { w: W, h: HGT };
    const W = d.w, H = d.h;
    let out = '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#xjNightGrad)"/>';
    if (!lite) {
      out += '<ellipse cx="' + (W * 0.24).toFixed(1) + '" cy="' + (H * 0.16).toFixed(1) + '" rx="' + (W * 0.5).toFixed(1) + '" ry="' + (H * 0.22).toFixed(1) + '" fill="#4d6380" opacity=".18"/>';
      let stars = '';
      for (let i = 0; i < 16; i++) {
        const x = 12 + hash01(i * 3.31 + 2.1) * (W - 24);
        const y = 12 + hash01(i * 5.17 + 1.7) * (H - 24);
        const r = 0.8 + hash01(i * 7.13 + 4.4) * 1.1;
        stars += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r.toFixed(2) + '" fill="#e7eef5" opacity="' + (0.18 + hash01(i * 2.9 + 6.1) * 0.3).toFixed(2) + '"/>';
      }
      out += '<g aria-hidden="true">' + stars + '</g>';
    }
    out += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#xjNightTex)" opacity="' + (lite ? '.35' : '.55') + '"/>';
    return out;
  }
  function sceneMarkup(lite, opts, dims, theme) {
    const th = normTheme(theme || curTheme());
    if (th === 'snow') return snowSceneMarkup(lite || perfMid(), opts, dims);
    if (th === 'paper') return paperSceneMarkup(lite, dims);
    if (th === 'kraft') return kraftSceneMarkup(lite, dims);
    return nightSceneMarkup(lite, dims);
  }
  /* 缩略图 / 首页预览缓存：已保存的作品对象不可变，切页 / 翻记录 / 搜索时不用重新拼整份 SVG；
     改画板比例（会重排作品对象）时统一清空。 */
  const thumbCache = new Map();
  const previewCache = new Map();
  const workCache = new Map();
  function clearXjRenderCache() {
    thumbCache.clear();
    previewCache.clear();
    workCache.clear();
  }
  function thumbSvg(w) {
    const key = (dataCid || '') + '|' + curTheme() + '|' + (w && w.id) + '|' + (w && w.cw) + 'x' + (w && w.ch) + '|' + (w && w.ox || 0) + ',' + (w && w.oy || 0);
    const hit = thumbCache.get(key);
    if (hit) return hit;
    const d = workDims(w);
    const W = d.w, HGT = d.h;
    const ox = Number(w && w.ox) || 0, oy = Number(w && w.oy) || 0;
    const r = unionWorkRect(w);
    let vb = '0 0 ' + W + ' ' + HGT;
    if (r) {
      const pad = Math.max(26, Math.max(r.w, r.h) * 0.22);
      const rx = r.x - ox, ry = r.y - oy;
      const x = clamp(rx - pad, 0, W - 20), y = clamp(ry - pad, 0, HGT - 20);
      const x2 = clamp(rx + r.w + pad, 20, W), y2 = clamp(ry + r.h + pad, 20, HGT);
      vb = x.toFixed(1) + ' ' + y.toFixed(1) + ' ' + Math.max(40, x2 - x).toFixed(1) + ' ' + Math.max(40, y2 - y).toFixed(1);
    }
    const inner = (w.objects || []).map(function (o) { return safeRenderObject(o, { animate: false, lite: true }); }).join('');
    const body = (ox || oy) ? '<g transform="translate(' + (-ox).toFixed(1) + ' ' + (-oy).toFixed(1) + ')">' + inner + '</g>' : inner;
    const out = '<svg class="xj-thumb xj-theme-' + curTheme() + '" viewBox="' + vb + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      sceneMarkup(true, {}, d) + body + '</svg>';
    if (thumbCache.size > 120) thumbCache.clear();
    thumbCache.set(key, out);
    return out;
  }
  function canvasPreviewSvg(canvasId) {
    const d = canvasDims(canvasId);
    const ws = DATA.works.filter(function (w) { return w.canvasId === canvasId; });
    const sig = ws.map(function (w) { return (w && w.id) + ':' + (w && w.cw) + 'x' + (w && w.ch) + ':' + (w && w.ox || 0) + ',' + (w && w.oy || 0); }).join(',');
    const key = (dataCid || '') + '|' + canvasId + '|' + curTheme() + '|' + (perfMid() ? '1' : '0') + '|' + sig;
    const hit = previewCache.get(key);
    if (hit) return hit;
    /* 精简 / 中档：首页预览只画最近 40 份作品，避免单块雪地作品很多时一次拼出上百份 SVG */
    const list = (perfMid() && ws.length > 40) ? ws.slice(-40) : ws;
    const out = '<svg class="xj-preview xj-theme-' + curTheme() + '" viewBox="0 0 ' + d.w + ' ' + d.h + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      sceneMarkup(true, {}, d) +
      list.map(function (w) {
        try { return renderWork(w, { animate: false, lite: true }); } catch (e) { return ''; }
      }).join('') + '</svg>';
    if (previewCache.size > 8) previewCache.clear();
    previewCache.set(key, out);
    return out;
  }
  function avaHtml(src, name, which) {
    if (src) return '<span class="xj-ava xj-ava-img"><img src="' + esc(src) + '" alt=""></span>';
    return '<span class="xj-ava xj-ava-' + which + '">' + esc((String(name || '雪').trim().slice(0, 1)) || '雪') + '</span>';
  }
  function unreadCount(data) {
    data = data || DATA;
    let n = 0;
    data.messages.forEach(function (m) { if (m.from === 'contact' && !m.read) n++; });
    return n;
  }
  function updateBadge() {
    const appEl = document.querySelector('.app[data-app="xueji"], .dock-app[data-app="xueji"]');
    if (!appEl) return;
    const host = appEl.querySelector('.app-ic') || appEl;
    let b = host.querySelector('.app-badge');
    if (!b) { b = document.createElement('b'); b.className = 'app-badge'; b.hidden = true; host.appendChild(b); }
    const activeData = (dataCid === activeCid() && DATA) ? DATA : loadFor(activeCid());
    const n = unreadCount(activeData);
    const hide = n === 0;
    const text = hide ? '' : (n > 99 ? '99+' : String(n));
    if (b.hidden !== hide) b.hidden = hide;
    if (b.textContent !== text) b.textContent = text;
  }

  /* ---------------- 联系人随机创作 ---------------- */
  const animIds = {};
  /* 完全由代码生成的随机线条（不接 AI）：几类基础线型 + 随机旋转/缩放/笔触/位置 */
  const LINE_FAMILIES = ['wave', 'squiggle', 'loop', 'spiral', 'zigzag', 'scribble', 'blob', 'scallop', 'meander'];
  function artCfg() { return DATA.settings.art; }
  function noteRecent(kind, value, max) {
    const rec = artCfg().recent;
    let arr = Array.isArray(rec[kind]) ? rec[kind] : [];
    arr = arr.filter(function (x) { return x !== value; });
    arr.push(value);
    while (arr.length > max) arr.shift();
    rec[kind] = arr;
  }
  function themePatterns() {
    if (curTheme() === 'snow') return PATTERNS.slice();
    const list = PATTERNS.filter(function (p) { return p.cat !== '冬日'; });
    return list.length ? list : PATTERNS.slice();
  }
  function allowedPatterns() {
    const art = artCfg();
    const base = themePatterns();
    if (art.selfPick) return base;
    const list = base.filter(function (p) {
      const k = CAT_KEY[p.cat];
      return !k || art.cats[k] !== false;
    });
    return list.length ? list : base;
  }
  function pickDeco(list) {
    const pool = curTheme() === 'snow' ? list : list.filter(function (x) { return x !== 'snowflake'; });
    return pick(pool.length ? pool : list);
  }
  function pickPatternForArt() {
    const allowed = allowedPatterns();
    const rec = artCfg().recent.pats;
    let pool = allowed.filter(function (p) { return rec.indexOf(p.id) < 0; });
    if (!pool.length) pool = allowed;
    const p = pick(pool);
    noteRecent('pats', p.id, 6);
    return p;
  }
  function pickOtherPattern(excludeIds) {
    let list = allowedPatterns().filter(function (p) { return excludeIds.indexOf(p.id) < 0; });
    if (!list.length) list = allowedPatterns();
    const rec = artCfg().recent.pats;
    const fresh = list.filter(function (p) { return rec.indexOf(p.id) < 0; });
    return pick(fresh.length ? fresh : list);
  }
  function cardKey(c) { return String(c.id || c.text || ''); }
  function pickCardForArt(cards) {
    const rec = artCfg().recent.cards;
    let pool = cards.filter(function (c) { return rec.indexOf(cardKey(c)) < 0; });
    if (!pool.length) pool = cards;
    const c = pick(pool);
    noteRecent('cards', cardKey(c), 5);
    return c;
  }
  function randomLinePoints() {
    const recFams = artCfg().recent.fams;
    let famPool = LINE_FAMILIES.filter(function (f) { return recFams.indexOf(f) < 0; });
    if (!famPool.length) famPool = LINE_FAMILIES;
    const fam = pick(famPool);
    noteRecent('fams', fam, 4);
    const pts = [];
    const rot = rnd(-Math.PI, Math.PI);
    if (fam === 'wave' || fam === 'squiggle') {
      const len = rnd(50, 96), amp = rnd(6, 15), cycles = rnd(1.5, 3.2), phase = rnd(0, Math.PI * 2);
      const second = fam === 'squiggle' ? rnd(0.25, 0.55) : 0;
      for (let i = 0; i <= 38; i++) {
        const t = i / 38;
        const taper = Math.sin(Math.PI * t);
        const x = (t - 0.5) * len;
        const y = Math.sin(t * Math.PI * 2 * cycles + phase) * amp * taper +
          (second ? Math.sin(t * Math.PI * 4 * cycles + phase * 0.7) * amp * second * taper : 0);
        pts.push([x, y]);
      }
    } else if (fam === 'loop') {
      const turns = rnd(1.1, 2.6), r = rnd(14, 30), squish = rnd(0.7, 1.15), phase = rnd(0, Math.PI * 2);
      for (let i = 0; i <= 64; i++) {
        const t = i / 64;
        const ang = t * Math.PI * 2 * turns + phase;
        const rad = r * (0.72 + 0.28 * Math.min(1, t * 2));
        pts.push([Math.cos(ang) * rad, Math.sin(ang) * rad * squish]);
      }
    } else if (fam === 'spiral') {
      const turns = rnd(1.8, 3.4), r = rnd(16, 32), phase = rnd(0, Math.PI * 2);
      for (let i = 0; i <= 72; i++) {
        const t = i / 72;
        const ang = t * Math.PI * 2 * turns + phase;
        const rad = r * (0.12 + 0.88 * t);
        pts.push([Math.cos(ang) * rad, Math.sin(ang) * rad * 0.92]);
      }
    } else if (fam === 'zigzag') {
      const n = rint(3, 6), len = rnd(48, 92), amp = rnd(8, 20);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const y = (i === 0 || i === n) ? 0 : (i % 2 ? 1 : -1) * amp * rnd(0.75, 1.15) + rnd(-3, 3);
        pts.push([(t - 0.5) * len, y]);
      }
    } else if (fam === 'blob') {
      const r0 = rnd(16, 30), wob = rnd(2.5, 7), p1 = rnd(0, Math.PI * 2), p2 = rnd(0, Math.PI * 2), waves = rint(2, 4);
      for (let i = 0; i <= 52; i++) {
        const ang = (i / 52) * Math.PI * 2;
        const rad = r0 + Math.sin(ang * waves + p1) * wob + Math.sin(ang * 5 + p2) * wob * 0.42;
        pts.push([Math.cos(ang) * rad, Math.sin(ang) * rad * 0.88]);
      }
    } else if (fam === 'scallop') {
      const arches = rint(2, 4), len = rnd(52, 90), amp = rnd(9, 22);
      for (let i = 0; i <= arches * 14; i++) {
        const t = i / (arches * 14);
        const x = (t - 0.5) * len;
        const y = -Math.abs(Math.sin(t * Math.PI * arches)) * amp;
        pts.push([x, y]);
      }
    } else if (fam === 'meander') {
      const steps = rint(4, 7), step = rnd(9, 15), amp = rnd(10, 22);
      let x = -steps * step / 2;
      pts.push([x, 0]);
      for (let i = 0; i < steps; i++) {
        const nx = x + step;
        const y = (i % 2 === 0) ? -amp : 0;
        pts.push([nx, y]);
        if (i < steps - 1) pts.push([nx, y]);
        x = nx;
      }
    } else {
      const loops = rint(2, 4), r1 = rnd(17, 32), r2 = rnd(14, 27), p1 = rnd(0, Math.PI * 2), p2 = rnd(0, Math.PI * 2);
      for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        const x = Math.sin(t * Math.PI * 2 * loops + p1) * r1 + Math.sin(t * Math.PI * 6 * loops + p2) * 3;
        const y = Math.sin(t * Math.PI * 2 * loops * 1.35 + p2) * r2 + Math.cos(t * Math.PI * 4 * loops + p1) * 3;
        pts.push([x, y]);
      }
    }
    const c = Math.cos(rot), sn = Math.sin(rot);
    return { fam: fam, pts: pts.map(function (pt) { return [pt[0] * c - pt[1] * sn, pt[0] * sn + pt[1] * c]; }) };
  }
  function makeLineStroke(canvasId, extraRects, scale) {
    const d = canvasDims(canvasId);
    const W = d.w, HGT = d.h;
    const gen = randomLinePoints();
    if (!gen.pts.length) return null;
    const sc = Number(scale) || 1;
    const pts0 = gen.pts.map(function (pt) { return [pt[0] * sc, pt[1] * sc]; });
    const sw = rnd(3.2, 5.2);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    pts0.forEach(function (p) {
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    });
    const bw = Math.min(W - 18, maxX - minX + sw + 8);
    const bh = Math.min(HGT - 18, maxY - minY + sw + 8);
    const pos = findSpot(bw, bh, canvasId, extraRects);
    const shiftX = pos.x - (minX + maxX) / 2;
    const shiftY = pos.y - (minY + maxY) / 2;
    const s = {
      id: uid('o'), kind: 'stroke',
      points: pts0.map(function (p) {
        return [clamp(p[0] + shiftX, 8, W - 8), clamp(p[1] + shiftY, 8, HGT - 8)];
      }),
      color: LINE, strokeWidth: sw, decorations: []
    };
    finalizeStroke(s);
    return s;
  }
  function makeRandomLineObjects(canvasId) {
    const dims = canvasDims(canvasId);
    const W = dims.w, HGT = dims.h;
    const out = [];
    const dense = canvasDensity(canvasId);
    const sc = dense > 0.6 ? 0.72 : (dense > 0.35 ? 0.86 : 1);
    const first = makeLineStroke(canvasId, null, sc);
    if (!first) return out;
    if (Math.random() < 0.45) {
      const d = makeDecoration(pickDeco(['snowflake', 'star', 'heart', 'dot']), dims);
      if (d) {
        d.x = clamp(first.bbox.x + (Math.random() < 0.5 ? 0 : first.bbox.w) + rnd(-8, 8), 12, W - 12);
        d.y = clamp(first.bbox.y + (Math.random() < 0.5 ? 0 : first.bbox.h) + rnd(-8, 8), 12, HGT - 12);
        d.size = rint(10, 16);
        first.decorations = [d];
      }
    }
    out.push(first);
    if (Math.random() < 0.4) {
      const second = makeLineStroke(canvasId, first.bbox ? [first.bbox] : null, sc * 0.78);
      if (second) out.push(second);
    }
    return out;
  }
  function makeDecoration(assetId, dims) {
    if (!DECOS[assetId]) return null;
    const d = dims || { w: W, h: HGT };
    return { assetId: assetId, x: d.w / 2, y: d.h / 2, size: 14, rotation: rnd(-22, 22) };
  }
  /* 联系人作品自己的画布：按内容取包围盒，再在合理比例里随机挑一块，
     这样发到聊天 / 私信 / 动态的作品不会是一整块大片空雪地。 */
  function workContentRect(objs) {
    let r = null;
    (objs || []).forEach(function (o) {
      const b = objRect(o);
      if (b) r = unionRect(r, b);
      (o.decorations || []).forEach(function (d) {
        if (!d) return;
        const ds = Number(d.size) || 14;
        r = unionRect(r, aabb(Number(d.x) || 0, Number(d.y) || 0, ds, ds, Number(d.rotation) || 0));
      });
    });
    return r;
  }
  function pickContactFrame(objs, dims) {
    const r = workContentRect(objs);
    if (!r) return { ox: 0, oy: 0, cw: dims.w, ch: dims.h };
    const pad = clamp(Math.sqrt(Math.max(1, r.w * r.h)) * rnd(0.3, 0.42), 16, 46);
    const fitW = r.w + pad * 2, fitH = r.h + pad * 2;
    const fitAr = fitW / Math.max(1, fitH);
    const candidates = [];
    BOARD_RATIOS.forEach(function (c) {
      const ar = c.w / c.h;
      const blank = ar > fitAr ? (ar / fitAr) : (fitAr / ar);
      /* 只保留不会在内容四周多出一大圈空白的比例，在其中随机挑一块 */
      if (blank <= 1.35) candidates.push({ ratio: ar });
    });
    let cw, ch;
    if (candidates.length) {
      const ratio = pick(candidates).ratio;
      if (fitAr > ratio) { cw = fitW; ch = fitW / ratio; }
      else { ch = fitH; cw = fitH * ratio; }
    } else {
      /* 内容特别细长（比如一行短句）时，直接用贴合内容的画布，不硬套比例 */
      cw = fitW; ch = fitH;
    }
    if (cw < 80 || ch < 80) {
      const k = Math.max(80 / cw, 80 / ch);
      cw *= k; ch *= k;
    }
    cw = Math.round(cw);
    ch = Math.round(ch);
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    return { ox: Math.round((cx - cw / 2) * 10) / 10, oy: Math.round((cy - ch / 2) * 10) / 10, cw: cw, ch: ch };
  }
  /* 联系人选画板：不再一直往当前画板追加。
     - 回应我的作品：留在原画板；
     - 当前画板还是空的：第一笔落在当前画板；
     - 当前画板较满：优先换到另一块没满的画板，否则新开一块；
     - 其余时候按概率新开一块 / 换到别的已有画板 / 留在当前画板。 */
  function pickContactCanvas(kind, baseWork) {
    if (!DATA.canvases.length) {
      DATA.canvases = [{ id: 'c1', createdAt: Date.now(), ratio: '9:13', size: 'medium' }];
      DATA.currentCanvasId = 'c1';
    }
    if (kind === 'reply' && baseWork && canvasOf(baseWork.canvasId)) return baseWork.canvasId;
    if (!canvasOf(DATA.currentCanvasId)) DATA.currentCanvasId = DATA.canvases[0].id;
    const curId = DATA.currentCanvasId;
    const cur = canvasOf(curId) || DATA.canvases[0];
    if (!canvasHasWorks(curId)) return curId;
    const others = DATA.canvases.filter(function (c) {
      return c.id !== curId && canvasHasWorks(c.id) && canvasDensity(c.id) < 0.55;
    });
    const dense = canvasDensity(curId);
    if (dense >= 0.5) {
      if (others.length && Math.random() < 0.5) {
        const picked = pick(others);
        DATA.currentCanvasId = picked.id;
        return picked.id;
      }
      return pushCanvas(cur.ratio, cur.size);
    }
    const roll = Math.random();
    if (roll < 0.28) return pushCanvas(cur.ratio, cur.size);
    if (roll < 0.56 && others.length) {
      const picked = pick(others);
      DATA.currentCanvasId = picked.id;
      return picked.id;
    }
    return curId;
  }
  function createContactWork(type, kind, baseWork) {
    const canBuild = type === 'text' ? poolCards().length > 0 : !!(PATTERNS.length || artCfg().linePct);
    if (!canBuild) return null;
    const beforeCount = DATA.canvases.length;
    const prevCanvasId = DATA.currentCanvasId;
    let canvasId = pickContactCanvas(kind, baseWork);
    if (!DATA.canvases.some(function (c) { return c.id === canvasId; })) canvasId = DATA.currentCanvasId;
    /* 选中的画板已经较满时联系人自动新开一块，不再把新作品硬叠在旧作品上 */
    if (canvasDensity(canvasId) >= 0.62) {
      const src = canvasOf(canvasId) || { ratio: '9:13', size: 'medium' };
      canvasId = pushCanvas(src.ratio, src.size);
    }
    const openedNew = DATA.canvases.length > beforeCount;
    if (canvasId !== prevCanvasId) {
      DATA.currentCanvasId = canvasId;
      /* 正停在画布页且没有未保存草稿时，跟着切过去，让新作品直接可见 */
      if (ui && ui.screen === 'canvas' && ui.canvasId !== canvasId && !ui.draft.length && !ui.liveStroke) {
        ui.canvasId = canvasId;
        ui.undo = []; ui.redo = []; ui.selectedId = null; ui.focusWorkId = null; ui.crowdAsked = '';
      }
      H.toast(openedNew ? ('联系人开启了新' + T().board) : ('联系人换到了' + T().board + ' ' + canvasNo(canvasId)));
    }
    const dims = canvasDims(canvasId);
    const W = dims.w, HGT = dims.h;
    const objs = [];
    if (type === 'text') {
      const cards = poolCards();
      if (!cards.length) return null;
      const card = pickCardForArt(cards);
      const size = pick(['small', 'medium', 'large']);
      const o = {
        id: uid('o'), kind: 'text', text: card.text,
        source: card.source || 'builtin_card', cardId: card.id || '',
        x: W / 2, y: HGT / 2, size: size, scale: 1,
        rotation: rnd(-7, 7), style: 'snow', color: LINE, decorations: []
      };
      const m = textMetrics(o);
      const pos = findSpot(m.w + 8, m.h + 8, canvasId);
      o.x = pos.x; o.y = pos.y;
      if (Math.random() < 0.26) {
        const d = makeDecoration(pickDeco(['snowflake', 'star', 'heart']), dims);
        if (d) {
          d.x = clamp(o.x + (Math.random() < 0.5 ? -1 : 1) * (m.w / 2 + rnd(10, 20)), 12, W - 12);
          d.y = clamp(o.y + (Math.random() < 0.5 ? -1 : 1) * (m.h / 2 + rnd(8, 18)), 12, HGT - 12);
          d.size = rint(11, 17);
          o.decorations.push(d);
        }
      }
      objs.push(o);
    } else {
      const art = artCfg();
      if (!PATTERNS.length && !art.linePct) return null;
      const useLines = art.selfPick ? (Math.random() < 0.5) : (Math.random() * 100 < Number(art.linePct));
      if (useLines) {
        const lines = makeRandomLineObjects(canvasId);
        lines.forEach(function (lo) { objs.push(lo); });
      }
      if (!objs.length) {
      const main = pickPatternForArt();
      const dense = canvasDensity(canvasId);
      const size = dense > 0.55 ? rint(40, 68) : (dense > 0.3 ? rint(48, 80) : rint(56, 96));
      const pos = findSpot(size + 10, size + 10, canvasId);
      const o = {
        id: uid('o'), kind: 'pattern', assetId: main.id,
        x: pos.x, y: pos.y, width: size, height: size,
        rotation: rnd(-12, 12), decorations: [], aux: []
      };
      const baseRects = canvasRects(canvasId);
      const auxRoll = Math.random();
      let auxCount = auxRoll < 0.45 ? 0 : (auxRoll < 0.82 ? 1 : 2);
      if (dense > 0.6) auxCount = Math.min(auxCount, 1);
      for (let i = 0; i < auxCount; i++) {
        const others = PATTERNS.filter(function (p) { return p.id !== main.id && !o.aux.some(function (a) { return a.assetId === p.id; }); });
        if (!others.length) break;
        const ap = pickOtherPattern([main.id].concat(o.aux.map(function (a) { return a.assetId; })));
        const ast = rint(28, 46);
        let placed = null;
        for (let t = 0; t < 22; t++) {
          const ang = rnd(0, Math.PI * 2);
          const dist = rnd(size * 0.5 + ast * 0.5 + 8, size * 0.5 + ast * 0.5 + 30);
          const ax = o.x + Math.cos(ang) * dist, ay = o.y + Math.sin(ang) * dist;
          if (ax - ast / 2 < 6 || ax + ast / 2 > W - 6 || ay - ast / 2 < 6 || ay + ast / 2 > HGT - 6) continue;
          const r = { x: ax - ast / 2, y: ay - ast / 2, w: ast, h: ast };
          const used = [aabb(o.x, o.y, o.width, o.height, o.rotation)]
            .concat(o.aux.map(function (a) { return aabb(a.x, a.y, a.width, a.height, a.rotation); }))
            .concat(baseRects);
          let bad = false;
          for (let j = 0; j < used.length; j++) if (overlap(r, used[j], 4)) { bad = true; break; }
          if (bad) continue;
          placed = { x: ax, y: ay };
          break;
        }
        if (placed) o.aux.push({ assetId: ap.id, x: placed.x, y: placed.y, width: ast, height: ast, rotation: rnd(-10, 10) });
      }
      const dcRoll = Math.random();
      const dcCount = dcRoll < 0.3 ? 0 : (dcRoll < 0.62 ? 1 : (dcRoll < 0.86 ? 2 : 3));
      for (let i = 0; i < dcCount; i++) {
        const d = makeDecoration(pickDeco(DECO_IDS), dims);
        if (!d) continue;
        const ang = rnd(0, Math.PI * 2), dist = size * 0.55 + rnd(7, 26);
        d.x = clamp(o.x + Math.cos(ang) * dist, 10, W - 10);
        d.y = clamp(o.y + Math.sin(ang) * dist, 10, HGT - 10);
        d.size = rint(10, 17);
        o.decorations.push(d);
      }
      objs.push(o);
      }
    }
    const typeFinal = (objs.some(function (o) { return o.kind === 'text'; }) && objs.some(function (o) { return o.kind !== 'text'; })) ? 'mixed' : type;
    const frame = pickContactFrame(objs, dims);
    return {
      id: uid('w'), creator: 'contact', type: typeFinal,
      createdAt: Date.now(), sent: true, read: false,
      canvasId: canvasId, cw: frame.cw, ch: frame.ch, ox: frame.ox, oy: frame.oy,
      objects: objs, fav: false, trigger: kind || ''
    };
  }
  function runEvent(evId) {
    const ev = findEvent(evId);
    if (!ev || ev.status !== 'pending') return;
    let type = null;
    if (ev.kind === 'active' || ev.kind === 'reply') {
      const trigPct = ev.kind === 'reply'
        ? clampNum(DATA.settings.replyPct, 80, 0, 100)
        : clampNum(DATA.settings.activePct, 70, 0, 100);
      const hit = trigPct >= 100 ? true : (trigPct <= 0 ? false : Math.random() * 100 < trigPct);
      if (hit) type = Math.random() < 0.5 ? 'text' : 'drawing';
    }
    if (!type) {
      ev.status = 'done'; save(); return;
    }
    const cards = poolCards();
    if (type === 'text' && !cards.length) type = PATTERNS.length ? 'drawing' : '';
    if (type === 'drawing' && !PATTERNS.length) type = cards.length ? 'text' : '';
    if (!type) { ev.status = 'failed'; save(); return; }
    const baseWork = (ev.kind === 'reply' && ev.baseWorkId) ? findWork(ev.baseWorkId) : null;
    const work = createContactWork(type, ev.kind, baseWork);
    if (!work) { ev.status = 'failed'; save(); return; }
    DATA.works.push(work);
    trimSnowWorks();
    ev.workId = work.id; ev.type = type; ev.status = 'creating';
    save(['works','messages','events','canvases','currentCanvasId']);
    const cid = dataCid;
    setTimeout(function () { finalizeEventFor(cid, ev.id); }, 650);
  }
  function runEventFor(cid, evId) { return withContactData(cid, function () { runEvent(evId); }); }
  function finalizeEventFor(cid, evId) { return withContactData(cid, function () { finalizeEvent(evId); }); }
  function finalizeEvent(evId) {
    const ev = findEvent(evId);
    if (!ev || ev.status !== 'creating') return;
    const work = findWork(ev.workId);
    if (!work) { ev.status = 'failed'; save(); return; }
    let exists = false;
    DATA.messages.forEach(function (m) { if (m.workId === work.id && m.from === 'contact') exists = true; });
    /* 去向和提醒先判定：外发到聊天框 / 动态的作品不进雪迹未读角标，但记录照常保留；
       只留在雪迹里的作品按「提醒查看概率」决定亮未读 + 弹通知，否则安静入库。 */
    const plan = deliveryPlan('contact');
    const external = plan.channels.length > 0 || plan.moment || plan.vchat || plan.qchat;
    const extCfg = DATA.settings.ext || defaults().settings.ext;
    const remind = !external && (Math.random() * 100 < Number(extCfg.remindPct || 0));
    const quiet = external || !remind;
    /* 生成作品到入库有 650ms；这期间用户可能已经点开 / 回了这份作品并标了已读，
       别在入库时又把已读改回未读，否则已阅已回复后角标/记录仍反复显示未读 */
    const wasRead = !!work.read;
    const settle = settleWorkRead(wasRead, quiet);
    let msg = null;
    if (!exists) {
      msg = { id: uid('m'), workId: work.id, from: 'contact', createdAt: Date.now(), read: settle.read };
      DATA.messages.push(msg);
    } else {
      DATA.messages.forEach(function (m) { if (m.workId === work.id && m.from === 'contact' && settle.read) m.read = true; });
    }
    work.read = settle.read;
    ev.status = 'sent'; save(['messages','works','events','canvases','currentCanvasId']);
    if (DATA.settings.animOn) animIds[work.id] = 1;
    if (external) {
      const cid = dataCid;
      deliverWork(work, 'contact', function (res) {
        if ((!res || !res.channels.length) && !(res && (res.moment || res.vchat || res.qchat))) {
          /* 外发全部失败：退回雪迹提醒，别让作品彻底悄无声息；用户已读过就不再翻回未读 */
          withContactData(cid, function () {
            const w = findWork(work.id) || work;
            /* 外发失败回调可能晚于 650ms（导出图片 / 写媒体库在手机上更慢）：
               这期间用户可能已经点开甚至回复了这份作品，按最新已读态处理，不再翻回未读 */
            const touched = wasRead || (userReadIds.has(work.id) || userReadIds.has(w.id));
            userReadIds.delete(work.id);
            userReadIds.delete(w.id);
            if (touched) {
              w.read = true;
              DATA.messages.forEach(function (m) { if (m.workId === w.id && m.from === 'contact') m.read = true; });
              return;
            }
            w.read = false;
            DATA.messages.forEach(function (m) { if (m.workId === w.id && m.from === 'contact') m.read = false; });
            save(['messages','works','events']);
            notifyContact(w, null);
            refreshIfVisible();
          });
        }
      }, plan);
    } else if (remind && settle.notify) {
      notifyContact(work, msg);
    }
    refreshIfVisible();
  }
  function activeTick() {
    if (!DATA.settings.activeOn) return;
    const now = Date.now();
    const cool = timeMsOf(DATA.settings.activeCool, DATA.settings.activeCoolUnit, 45);
    if (now - (Number(DATA.state.lastActiveAt) || 0) < cool) return;
    if (DATA.events.some(function (e) { return e.kind === 'active' && (e.status === 'pending' || e.status === 'creating'); })) return;
    DATA.state.lastActiveAt = now;
    const ev = { id: uid('e'), kind: 'active', status: 'pending', workId: '', baseWorkId: '', createdAt: now, due: 0, type: '' };
    DATA.events.push(ev);
    save(['events','state']);
    const cid = dataCid;
    setTimeout(function () { runEventFor(cid, ev.id); }, 500);
  }
  function queueReply(baseWorkId) {
    if (!DATA.settings.replyOn) return;
    const now = Date.now();
    const pending = DATA.events.filter(function (e) { return e.kind === 'reply' && e.status === 'pending'; })[0];
    if (pending) {
      /* 连续发送多份：合并成同一次回应判定，稍后统一判断 */
      pending.baseWorkId = baseWorkId || pending.baseWorkId;
      pending.due = now + 1800;
      save(['events','state']);
      return;
    }
    const cool = timeMsOf(DATA.settings.replyCool, DATA.settings.replyCoolUnit, 10);
    if (now - (Number(DATA.state.lastReplyAt) || 0) < cool) return;
    DATA.state.lastReplyAt = now;
    const ev = {
      id: uid('e'), kind: 'reply', status: 'pending', workId: '',
      baseWorkId: baseWorkId || '', createdAt: now, due: now + 1800, type: ''
    };
    DATA.events.push(ev);
    save(['events','state']);
    const cid = dataCid;
    setTimeout(function () { runEventFor(cid, ev.id); }, 1800);
  }
  function recoverEvents() {
    allContactIds().forEach(function (cid) {
      try {
        withContactData(cid, function () {
          const now = Date.now();
          DATA.events.forEach(function (ev) {
            if (ev.status === 'creating') {
              setTimeout(function () { finalizeEventFor(cid, ev.id); }, 100);
            } else if (ev.status === 'pending') {
              if (ev.kind === 'reply') {
                const wait = Math.max(0, (Number(ev.due) || 0) - now);
                setTimeout(function () { runEventFor(cid, ev.id); }, Math.min(wait, 3000));
              } else if (ev.kind === 'active') {
                setTimeout(function () { runEventFor(cid, ev.id); }, 300);
              }
            }
          });
        });
      } catch (e) {}
    });
  }
  function notifyContact(work, msg) {
    const id = identity();
    const targetCid = dataCid || activeCid();
    const sys = Y.system;
    if (sys && typeof sys.notify === 'function') {
      try {
        sys.notify('msg', id.peer || '联系人', '留下了一份新的' + T().work, {
          route: 'xueji',
          contactId: targetCid,
          dmId: work.id,
          action: function () {
            try {
              if (targetCid && window.Y && Y.contacts && Y.contacts.switchTo && String(Y.contacts.activeId() || '') !== String(targetCid)) {
                Y.contacts.switchTo(targetCid);
              }
            } catch (e) {}
            openFromNotice(work.id);
          }
        });
      } catch (e) {}
    } else if (H.toast) H.toast('收到一份新的' + T().work);
  }
  /* 控制中心默认只认识聊天/短信/动态等路由：包一层，让后台系统通知点进来也落到雪迹对应作品 */
  function patchNotifyRoute() {
    const ctl = window.YanioControl;
    if (!ctl || typeof ctl.routeNotify !== 'function' || ctl.routeNotify.__xjSnow) return;
    const orig = ctl.routeNotify;
    const wrapped = function (route, dmId, action, cid) {
      if (route === 'xueji') {
        try { if (ctl.clearNotify) ctl.clearNotify(route, dmId, Date.now()); } catch (e) {}
        try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
        try {
          /* 系统通知来自别的联系人：先切到那位联系人的雪迹数据再找作品 */
          if (cid && window.Y && Y.contacts && Y.contacts.switchTo && String(Y.contacts.activeId() || '') !== String(cid)) {
            Y.contacts.switchTo(cid);
            dataCid = activeCid();
            DATA = loadFor(dataCid);
          }
          if (H.current !== 'xueji' || !H.panel || H.panel.hidden) H.openApp('xueji');
          if (dmId && window.YanioSnow && window.YanioSnow.openWork) window.YanioSnow.openWork(dmId);
        } catch (e) {}
        return;
      }
      return orig.apply(this, arguments);
    };
    wrapped.__xjSnow = true;
    ctl.routeNotify = wrapped;
  }
  function openFromNotice(workId) {
    if (H.current !== 'xueji' || !H.panel || H.panel.hidden) H.openApp('xueji');
    if (window.YanioSnow && window.YanioSnow.openWork) window.YanioSnow.openWork(workId);
  }

  /* ---------------- 作品发到聊天框 / 动态 ----------------
     用户点「发送」或联系人留下作品时：
     随机挑聊天 / 短信 / 动态私信里的 1 个框；有概率一次发 2 个或 3 个框。
     多于 1 个框 = 进入查岗：第一个框照常通知，其余框标 fwd 查岗转发、不重复弹通知。
     另外按概率把作品发成一条动态。 */
  function toLabels(w) {
    const arr = (w && Array.isArray(w.to)) ? w.to : [];
    return arr.map(function (k) { return CHANNEL_LABEL[k] || ''; }).filter(Boolean).join(' / ');
  }
  function checkTrail(w) {
    const ci = w && w.checkInfo;
    if (!ci) return '';
    const parts = (ci.channels || []).map(function (ch) {
      return (ch === ci.primary ? '主框 ' : '查岗 ') + (CHANNEL_LABEL[ch] || ch);
    });
    let t = '查岗：' + parts.join(' / ');
    if (ci.state === 'pending') t += ci.nudged ? ' · 等回复（已追问）' : ' · 等回复';
    else t += ' · 已收网：在' + (CHANNEL_LABEL[ci.repliedIn] || '消息') + '首次回复';
    const ext = DATA.settings.ext || {};
    if (ci.state !== 'pending' && ext.syncReply !== false) t += ' · 回复已同步';
    const stealMap = { chat: '聊天偷发', sms: '短信偷发', dm: '私信偷发', like: '偷赞', comment: '偷评', repost: '偷转', post: '偷发动态' };
    if (ci.steal) t += ' · 偷拿手机：' + (stealMap[ci.steal] || ci.steal);
    const stMap = { direct: '直接更换', request: '提出申请', 'request-direct': '申请已同意', 'request-declined': '申请被拒' };
    if (ci.statusAction) t += ' · 换状态：' + (stMap[ci.statusAction] || ci.statusAction);
    return t;
  }
  function workCaption(w) {
    const tn = T();
    if (!w) return tn.work;
    const t = workTextOf(w).trim();
    if (t) return t.slice(0, 120);
    return '在' + tn.board + '上留了一份' + tn.work + ' · ' + (TYPE_LABEL[w.type] || '作品');
  }
  function fireChatStorage(raw) {
    try {
      let ev = null;
      try {
        ev = new StorageEvent('storage', { key: 'yanio.chat.v1', newValue: raw, oldValue: null, storageArea: localStorage, url: location.href });
      } catch (e) { ev = null; }
      if (!ev) {
        ev = document.createEvent('Event');
        ev.initEvent('storage', false, false);
        ev.key = 'yanio.chat.v1';
        ev.newValue = raw;
      }
      window.dispatchEvent(ev);
    } catch (e) {}
  }
  function contactsApi() { try { return window.Y && Y.contacts ? Y.contacts : null; } catch (e) { return null; } }
  function chatForDeliver(cidArg) {
    const cid = cidArg || dataCid || activeCid();
    const C = contactsApi();
    let d = null;
    if (C && C.chatDoc) { try { d = C.chatDoc(cid); } catch (e) { d = null; } }
    if (!d || typeof d !== 'object') {
      try {
        if (window.Y && window.Y.store && window.Y.store.chat) d = window.Y.store.chat();
      } catch (e) {}
    }
    if (!d || typeof d !== 'object') d = {};
    if (!Array.isArray(d.messages)) d.messages = [];
    const id = identity();
    if (!d.profile) d.profile = { id: cid, name: id.peer || '联系人', me: id.me || '用户', status: 'yanio · 在线' };
    if (!d.profile.id) d.profile.id = cid;
    if (!d.meta) d.meta = {};
    if (!d.v) d.v = 1;
    return d;
  }
  function saveChatForDeliver(d, cidArg) {
    try {
      const cid = cidArg || dataCid || activeCid();
      const C = contactsApi();
      if (C && C.saveChatDoc) return C.saveChatDoc(cid, d) !== false;
      if (window.Y && window.Y.store && window.Y.store.saveChat) return window.Y.store.saveChat(d) !== false;
      localStorage.setItem('yanio.chat.v1', JSON.stringify(d));
      return true;
    } catch (e) { return false; }
  }
  function emitContactMessage(t, m, fwd) {
    try {
      window.dispatchEvent(new CustomEvent('yanio:contact-message', {
        detail: {
          id: t.id, name: t.name, at: m.at,
          kind: m.kind || '', sticker: 0,
          img: String(m.img || m.src || '').trim(),
          text: m.text || (m.kind === 'image' ? '[图片]' : ''),
          fwd: fwd || undefined
        }
      }));
    } catch (e) {}
  }
  function pushChannelMessage(channel, who, ref, caption, opts) {
    opts = opts || {};
    const contact = who === 'contact';
    const fwd = opts.fwd || '';
    const at = Date.now();
    if (channel === 'qchat' || channel === 'vchat' || channel === 'tchat' || channel === 'music') {
      if (!H.chatBox || typeof H.chatBox.deliver !== 'function') return false;
      /* 普通雪迹只靠 snow 标记防转发；fwd 只留给查岗副本，否则会被当成转发回显吞掉未读 / 通知 */
      return !!H.chatBox.deliver(channel, dataCid || activeCid(), {
        img: ref, caption: caption, text: caption, snow: 1, fwd: fwd, at: at
      }, { from: contact ? 'ta' : 'me', fwd: fwd });
    }
    if (channel === 'chat') {
      const cid = dataCid || activeCid();
      const d = chatForDeliver(cid);
      const m = {
        id: uid('snow-'), from: contact ? 'ta' : 'me', kind: 'image',
        img: ref, text: caption, at: at, fav: false, taFav: 0, snow: 1
      };
      /* 只有查岗副本写 fwd；普通雪迹靠 snow:1（旧数据里的 fwd:'雪迹' 仍按内部标记兼容） */
      if (fwd) m.fwd = fwd;
      d.messages.push(m);
      const ok = saveChatForDeliver(d, cid);
      if (ok && contact && !fwd && cid === activeCid()) fireChatStorage(JSON.stringify(d));
      if (ok && !contact && ref && H.msgActions && H.msgActions.autoSaveToAlbum) {
        try { H.msgActions.autoSaveToAlbum(ref, caption || '雪迹'); } catch (e) {}
      }
      return ok;
    }
    if (channel === 'sms' || channel === 'dm') {
      const cid = dataCid || activeCid();
      const t = channel === 'dm'
        ? (typeof H.ensureDmThread === 'function' ? H.ensureDmThread(cid) : null)
        : (typeof H.ensureContactThread === 'function' ? H.ensureContactThread(cid) : null);
      if (!t || !Array.isArray(t.msgs)) return false;
      const m = {
        from: contact ? 'them' : 'me', kind: 'image', img: ref,
        text: caption, at: at, snow: 1
      };
      if (fwd) m.fwd = fwd;
      t.msgs.push(m);
      H.save();
      if (!contact && ref && H.msgActions && H.msgActions.autoSaveToAlbum) {
        try { H.msgActions.autoSaveToAlbum(ref, caption || '雪迹'); } catch (e) {}
      }
      if (contact) emitContactMessage(t, m, !!fwd);
      return true;
    }
    return false;
  }
  function pushChannelText(channel, who, text, opts) {
    opts = opts || {};
    const contact = who === 'contact';
    const fwd = opts.fwd || '';
    const at = Date.now();
    const body = opts.raw ? String(text == null ? '' : text) : (T().app + ' · ' + text);
    if (channel === 'qchat' || channel === 'vchat' || channel === 'tchat' || channel === 'music') {
      if (!H.chatBox || typeof H.chatBox.deliver !== 'function') return false;
      return !!H.chatBox.deliver(channel, dataCid || activeCid(), {
        text: body, snow: 1, fwd: fwd, at: at
      }, { from: contact ? 'ta' : 'me', fwd: fwd });
    }
    const tag = function (m) {
      if (opts.snowCheck) m.snowCheck = String(opts.snowCheck);
      if (opts.checkFeedback) m.checkFeedback = 1;
      if (opts.checkNudge) m.checkNudge = 1;
      return m;
    };
    if (channel === 'chat') {
      const cid = dataCid || activeCid();
      const d = chatForDeliver(cid);
      const m = tag({ id: uid('snow-'), from: contact ? 'ta' : 'me', kind: 'text', text: body, at: at, fav: false, taFav: 0, snow: 1 });
      /* 只有查岗副本写 fwd；普通雪迹靠 snow:1（旧数据里的 fwd:'雪迹' 仍按内部标记兼容） */
      if (fwd) m.fwd = fwd;
      d.messages.push(m);
      const ok = saveChatForDeliver(d, cid);
      if (ok && contact && !fwd && cid === activeCid()) fireChatStorage(JSON.stringify(d));
      return ok;
    }
    if (channel === 'sms' || channel === 'dm') {
      const cid = dataCid || activeCid();
      const t = channel === 'dm'
        ? (typeof H.ensureDmThread === 'function' ? H.ensureDmThread(cid) : null)
        : (typeof H.ensureContactThread === 'function' ? H.ensureContactThread(cid) : null);
      if (!t || !Array.isArray(t.msgs)) return false;
      const m = tag({ from: contact ? 'them' : 'me', kind: 'text', text: body, at: at, snow: 1 });
      if (fwd) m.fwd = fwd;
      t.msgs.push(m);
      H.save();
      if (contact) emitContactMessage(t, m, !!fwd);
      return true;
    }
    return false;
  }
  function openMomentsForSnow() {
    try {
      if (H.openApp) H.openApp('moments');
      else if (window.YanioShell && window.YanioShell.open) window.YanioShell.open('moments');
    } catch (e) {}
  }
  function pushMomentPost(who, ref, caption, work) {
    if (!H.S) return false;
    if (!Array.isArray(H.S.moments)) H.S.moments = [];
    const contact = who === 'contact';
    const idn = identity();
    const postCid = String(dataCid || activeCid() || 'ta');
    const text = String(caption || T().work).slice(0, 160);
    const post = { id: uid('m'), text: text, at: Date.now(), snow: 1, snowWorkId: work && work.id || '' };
    if (ref) post.photo = ref;
    if (contact) {
      post.by = idn.peer || '联系人';
      post.byId = postCid;
    }
    H.S.moments.unshift(post);
    if (typeof H.saveFields === 'function') H.saveFields(['moments']);
    else if (typeof H.save === 'function') H.save();
    try { window.dispatchEvent(new CustomEvent('yanio:social', { detail: { at: Date.now(), snow: 1 } })); } catch (e) {}
    if (contact) {
      const sys = window.Y && window.Y.system;
      if (sys && typeof sys.notify === 'function') {
        try {
          sys.notify('social', post.by, '发了新动态：' + text.slice(0, 60), {
            action: openMomentsForSnow, contactId: post.byId, route: 'moments'
          });
        } catch (e) {}
      }
    } else if (H.social && typeof H.social.onMyPost === 'function') {
      try { H.social.onMyPost(post); } catch (e) {}
    }
    return true;
  }
  function workImageDataUrl(w, cb, opts) {
    let done = false;
    const finish = function (data) {
      if (done) return;
      done = true;
      cb(data || '');
    };
    const fallback = function () {
      try { finish('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(workSvgString(w, opts))); }
      catch (e) { finish(''); }
    };
    try {
      workPngDataUrl(w, function (data) {
        if (data) finish(data);
        else fallback();
      }, opts);
    } catch (e) { fallback(); }
    setTimeout(function () { if (!done) fallback(); }, 2600);
  }
  function persistWorkImage(w, cb) {
    workImageDataUrl(w, function (data) {
      if (!data) { cb(''); return; }
      const M = window.Y && window.Y.store && window.Y.store.media;
      if (!M) { cb(data); return; }
      const name = 'snow-' + w.id + '-' + Date.now().toString(36);
      let p;
      try {
        if (typeof M.put === 'function') p = M.put(name, data, true);
        else if (typeof M.hold === 'function') p = Promise.resolve(M.hold(data, 'snow'));
        else p = Promise.resolve(data);
      } catch (e) { p = Promise.resolve(''); }
      Promise.resolve(p).then(function (ref) {
        if (ref) { cb(ref); return; }
        try { cb(typeof M.hold === 'function' ? M.hold(data, 'snow') : data); }
        catch (e) { cb(data); }
      }, function () {
        try { cb(typeof M.hold === 'function' ? M.hold(data, 'snow') : data); }
        catch (e) { cb(data); }
      });
    });
  }
  /* 雪迹也可以触发查岗（与独立查岗同一流程，没有模式之分）：
     - 总开关 check.on 关掉时，雪迹不再进入多框查岗，也不触发偷拿手机 / 换状态联动；
     - check.on 打开时，联系人留下的雪迹一次外发到 2~3 个聊天框就进入查岗。 */
  function checkCfgFor(cid) {
    try {
      const o = (H.relay && typeof H.relay.load === 'function') ? H.relay.load(cid || dataCid || activeCid()) : null;
      return (o && o.check && typeof o.check === 'object') ? o.check : {};
    } catch (e) { return {}; }
  }
  function snowCheckActive(cid) {
    if (appOff('checkin')) return false;
    const c = checkCfgFor(cid);
    return c.on !== false;
  }
  function checkContactName(cid) {
    try { if (window.Y && Y.contacts && Y.contacts.contactName) return Y.contacts.contactName(cid) || '联系人'; } catch (e) {}
    try { return (window.Y && Y.contacts && Y.contacts.name && Y.contacts.name(cid, 'sms')) || '联系人'; } catch (e) {}
    return '联系人';
  }

  /* 联系人雪迹发送目标：桌面设置 → 聊天框 → 「雪迹发送」权限；默认只发桌面「聊天」 */
  function snowAllowed(cid) {
    try {
      const P = window.YanioChatPerm || (Y && Y.chatPerm);
      if (P && typeof P.allowed === 'function') return P.allowed('snow', cid || dataCid || activeCid()) || [];
    } catch (e) {}
    return ['chat'];
  }
  function deliveryPlan(who) {
    const ext = DATA.settings.ext || defaults().settings.ext;
    const channels = [];
    const isContact = who === 'contact';
    const ck = checkCfgFor(dataCid);
    const canCheck = !isContact || snowCheckActive(dataCid);
    const doChannels = who === 'user' ? true : (Math.random() * 100 < Number(ext.sendPct || 0));
    if (doChannels) {
      const r = Math.random() * 100;
      const p3 = Number(ext.threePct) || 0;
      const p2 = Number(ext.twoPct) || 0;
      let count = 1;
      if (canCheck) {
        if (r < p3) count = 3;
        else if (r < p3 + p2) count = 2;
      }
      let pool = ['chat', 'sms', 'dm'];
      if (isContact) {
        const allowed = snowAllowed(dataCid);
        const legacy = allowed.filter(function (ch) { return ch === 'chat' || ch === 'sms' || ch === 'dm'; });
        if (canCheck && legacy.length > 1) {
          /* 雪迹触发查岗与独立查岗共用渠道权重 */
          pool = legacy.slice();
          const w = {
            chat: ck.chatPct == null ? 100 : Number(ck.chatPct) || 0,
            sms: ck.smsPct == null ? 100 : Number(ck.smsPct) || 0,
            dm: ck.dmPct == null ? 100 : Number(ck.dmPct) || 0
          };
          const weighted = pool.filter(function (ch) { return w[ch] > 0; });
          if (weighted.length) {
            pool = weighted.sort(function (a, b) { return (w[b] - w[a]) || (Math.random() - 0.5); });
          }
          count = Math.min(count, pool.length);
          if (count > 1 && pool.indexOf('chat') >= 0) {
            pool.splice(pool.indexOf('chat'), 1);
            pool.unshift('chat');
          }
        } else if (allowed.length) {
          /* 普通雪迹分享：在权限勾选的框里随机挑 1 个；默认只勾了聊天 */
          pool = allowed.slice();
          count = 1;
        } else {
          pool = [];
          count = 0;
        }
        for (let k = 0; k < count && k < pool.length; k++) channels.push(pool[k]);
      } else {
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
        }
        for (let k = 0; k < count && k < pool.length; k++) channels.push(pool[k]);
      }
    }
    const moment = ext.momentOn !== false && Math.random() * 100 < Number(ext.momentPct || 0);
    const vchat = ext.vchatOn === true && Math.random() * 100 < Number(ext.vchatPct || 0);
    const qchat = ext.qchatOn === true && Math.random() * 100 < Number(ext.qchatPct || 0);
    return { channels: channels, moment: moment, vchat: vchat, qchat: qchat, check: canCheck && channels.length > 1 };
  }
  function deliverWork(work, who, cb, presetPlan) {
    if (!work) { if (cb) cb({ channels: [], moment: false, vchat: false, qchat: false, check: false }); return; }
    const plan = presetPlan || deliveryPlan(who);
    const plannedTo = plan.channels.slice();
    if (plan.moment) plannedTo.push('moment');
    if (plan.vchat) plannedTo.push('vchatPost');
    if (plan.qchat) plannedTo.push('qchatPost');
    if (!plannedTo.length) {
      if (cb) cb({ channels: [], moment: false, vchat: false, qchat: false, check: false });
      return;
    }
    work.to = plannedTo;
    work.check = !!plan.check;
    save(['works']);
    const cid = dataCid;
    persistWorkImage(work, function (ref) {
      withContactData(cid, function () {
      const curWork = findWork(work.id);
      if (curWork) work = curWork;
      const caption = workCaption(work);
      const sent = [];
      const sendStart = Date.now();
      plan.channels.forEach(function (ch, i) {
        const fwd = plan.check && i > 0 ? '查岗' : '';
        try {
          const ok = ref
            ? pushChannelMessage(ch, who, ref, caption, { fwd: fwd })
            : pushChannelText(ch, who, caption, { fwd: fwd });
          if (ok) sent.push(ch);
        } catch (e) {}
      });
      let momentOk = false;
      if (plan.moment) {
        try { momentOk = pushMomentPost(who, ref, caption, work); } catch (e) {}
      }
      let vchatOk = false;
      let qchatOk = false;
      const isContact = who === 'contact';
      const extPostOpts = {
        byId: cid, asMe: !isContact, text: caption, images: ref ? [ref] : [], at: Date.now(),
        flags: { snow: 1, snowWorkId: work.id }, notify: isContact, react: !isContact,
        selfComment: isContact
      };
      if (plan.vchat && H.social && typeof H.social.pushExternalPost === 'function') {
        try { vchatOk = !!H.social.pushExternalPost('vchat', extPostOpts); } catch (e) {}
      }
      if (plan.qchat && H.social && typeof H.social.pushExternalPost === 'function') {
        try { qchatOk = !!H.social.pushExternalPost('qchat', extPostOpts); } catch (e) {}
      }
      work.to = sent.slice();
      if (momentOk) work.to.push('moment');
      if (vchatOk) work.to.push('vchatPost');
      if (qchatOk) work.to.push('qchatPost');
      const enterSnowCheck = who === 'contact' && sent.length > 1 && snowCheckActive(cid);
      work.check = who === 'user' ? sent.length > 1 : enterSnowCheck;
      let isNewCheck = false;
      if (enterSnowCheck && !work.checkInfo) {
        let probe = null;
        try { probe = (window.YanioCheck && window.YanioCheck.probeOf) ? window.YanioCheck.probeOf(cid) : null; } catch (e) {}
        work.checkInfo = {
          at: sendStart, primary: sent[0], channels: sent.slice(), state: 'pending',
          repliedIn: '', repliedAt: 0, nudged: false, nudgedAt: 0,
          steal: '', statusAction: '', feedbackAt: 0,
          source: 'proactive', probe: probe,
          replyText: '', nudgeText: '', feedbackText: ''
        };
        isNewCheck = true;
      }
      save();
      if (isNewCheck) {
        try { triggerCheckLinkage(work); } catch (e) {}
        try { scanChecksSoon(); } catch (e) {}
      }
      try { refreshIfVisible(); } catch (e) {}
      if (cb) cb({ channels: sent, moment: momentOk, vchat: vchatOk, qchat: qchatOk, check: work.check });
      });
    });
  }

  /* ---------------- 多框查岗生命周期 ----------------
     联系人一次发到 >1 个聊天框即进入查岗：
     追踪用户首次在哪个框回复 → 可选把回复以「查岗」副本同步到其他框 →
     首次回复触发一次收网反馈；未回按设置→查岗里跨页转发的冷却追问一次；
     查岗触发时按设置→查岗的概率各掷一次偷拿手机 / 换我的状态。 */
  let checkScanTimer = 0;
  function dndOnSnow() {
    try { return !!(window.Y && window.Y.system && window.Y.system.isDnd && window.Y.system.isDnd()); }
    catch (e) { return false; }
  }
  function checkThread(ch, cidArg) {
    if (!H.S || !Array.isArray(H.S.sms)) return null;
    const cid = cidArg || dataCid || activeCid();
    const wantId = (ch === 'dm' ? 'dm-' : 'sms-') + cid;
    let t = H.S.sms.filter(function (x) { return x && x.id === wantId; })[0];
    if (t) return t;
    return H.S.sms.filter(function (x) {
      if (!x) return false;
      const isDm = x.ch === 'dm' || String(x.id || '').indexOf('dm-') === 0;
      if (ch === 'dm') return isDm;
      return !isDm && (x.ch === 'sms' || String(x.id || '').indexOf('sms-') === 0);
    })[0] || null;
  }
  function checkChannelMessages(ch) {
    if (ch === 'chat') {
      const d = chatForDeliver();
      return Array.isArray(d.messages) ? d.messages : [];
    }
    const t = checkThread(ch);
    return t && Array.isArray(t.msgs) ? t.msgs : [];
  }
  function isCheckReplyMsg(m, ci) {
    if (!m || m.from !== 'me') return false;
    if (m.viaPhone || m.fwd || m.snow || m.checkReply) return false;
    if (m.kind === 'poke') return false;
    return (Number(m.at) || 0) > (Number(ci.at) || 0);
  }
  function findCheckReply(ci) {
    let best = null;
    (ci.channels || []).forEach(function (ch) {
      const list = checkChannelMessages(ch);
      list.forEach(function (m) {
        if (!isCheckReplyMsg(m, ci)) return;
        const at = Number(m.at) || 0;
        if (!best || at < best.at) best = { channel: ch, at: at, m: m };
      });
    });
    return best;
  }
  function checkReplyPayload(m) {
    const kind = m.kind || 'text';
    if (kind === 'image' || kind === 'pic' || kind === 'gif') {
      const out = { kind: 'image', img: String(m.img || m.src || ''), text: String(m.text || '') };
      if (m.sticker) out.sticker = 1;
      return out;
    }
    if (kind === 'sticker') {
      if (m.img || m.src) return { kind: 'image', img: String(m.img || m.src), text: '', sticker: 1 };
      return { kind: 'sticker', text: String(m.text || '') };
    }
    if (kind === 'voice') return { kind: 'voice', dur: Number(m.dur) || 4, audio: String(m.audio || '') };
    if (kind === 'emoji') {
      const out = { kind: 'emoji', text: String(m.text || '') };
      if (m.big) out.big = 1;
      return out;
    }
    if (kind === 'card') return { kind: 'text', text: String(m.text || (m.card && m.card.quote) || m.url || '') };
    return { kind: 'text', text: String(m.text || '') };
  }
  function pushSyncedCheckReply(ch, item, work, at) {
    const base = { fwd: '查岗', snowCheck: work.id, checkReply: 1, at: at };
    if (ch === 'chat') {
      const d = chatForDeliver();
      const m = Object.assign({ id: uid('snowchk-'), from: 'me', fav: false, taFav: 0 }, base, item);
      d.messages.push(m);
      return saveChatForDeliver(d);
    }
    const t = checkThread(ch);
    if (!t || !Array.isArray(t.msgs)) return false;
    const m = Object.assign({ from: 'me' }, base, item);
    t.msgs.push(m);
    H.saveFields(['sms']);
    return true;
  }
  function checkCloseLine() {
    const ck = checkCfgFor(dataCid);
    if (window.YanioCheck && typeof window.YanioCheck.pickLine === 'function') {
      return window.YanioCheck.pickLine('close', dataCid, ck) || '';
    }
    const P = window.YanioCheck && window.YanioCheck.pools ? window.YanioCheck.pools(dataCid) : null;
    const pool = (P && Array.isArray(P.close)) ? P.close : [];
    return pool.length ? pick(pool) : '';
  }
  function checkReplyText(m) {
    if (!m) return '';
    const p = checkReplyPayload(m);
    const kind = p.kind || 'text';
    if (kind === 'image') return p.text || (p.sticker ? '[表情包]' : '[图片]');
    if (kind === 'sticker') return p.text || (p.img ? '[表情包]' : '[表情]');
    if (kind === 'voice') return '[语音]';
    if (kind === 'emoji') return String(p.text || '[表情]').slice(0, 40);
    return String(p.text || '').slice(0, 80);
  }
  function completeCheckReply(work, ci, found) {
    ci.state = 'replied';
    ci.repliedIn = found.channel;
    ci.repliedAt = Number(found.at) || Date.now();
    ci.replyText = checkReplyText(found.m);
    save();
    const ext = DATA.settings.ext || defaults().settings.ext;
    const targets = (ci.channels || []).filter(function (ch) { return ch !== found.channel; });
    if (ext.syncReply !== false) {
      const item = checkReplyPayload(found.m);
      targets.forEach(function (ch) {
        try { pushSyncedCheckReply(ch, item, work, Date.now()); } catch (e) {}
      });
    }
    const line = checkCloseLine();
    if (line) {
      targets.forEach(function (ch) {
        try {
          pushChannelText(ch, 'contact', line, {
            raw: true, fwd: '查岗', snowCheck: work.id, checkFeedback: 1
          });
        } catch (e) {}
      });
      ci.feedbackText = line;
      ci.feedbackAt = Date.now();
    }
    save();
  }
  function processCheckNudge(work, ci) {
    if (ci.nudged || ci.state !== 'pending') return false;
    if (dndOnSnow()) return false;
    const ext = DATA.settings.ext || defaults().settings.ext;
    const coolMs = timeMsOf(ext.nudgeCool, ext.nudgeCoolUnit, 15);
    const due = (Number(ci.at) || 0) + coolMs;
    if (Date.now() < due) return false;
    let text = '';
    if (window.YanioCheck && typeof window.YanioCheck.pickLine === 'function') {
      text = window.YanioCheck.pickLine('nudge', dataCid, checkCfgFor(dataCid)) || '';
    } else {
      const P = window.YanioCheck && window.YanioCheck.pools ? window.YanioCheck.pools(dataCid) : null;
      const nudgePool = (P && Array.isArray(P.nudge)) ? P.nudge : [];
      if (nudgePool.length) text = pick(nudgePool);
    }
    if (!text) return false;
    const pool = (ci.channels || []).slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    for (let k = 0; k < pool.length; k++) {
      try {
        if (pushChannelText(pool[k], 'contact', text, { raw: true, snowCheck: work.id, checkNudge: 1 })) {
          ci.nudged = true;
          ci.nudgedAt = Date.now();
          ci.nudgeText = String(text);
          save();
          return true;
        }
      } catch (e) {}
    }
    return false;
  }
  function scanChecks() {
    if (appOff('checkin')) return;
    const ck = checkCfgFor(dataCid);
    if (!ck || ck.on === false) return;   /* 总开关关闭：暂停待回复雪迹查岗的追问 / 收网 */
    let changed = false;
    DATA.works.forEach(function (w) {
      const ci = w && w.checkInfo;
      if (!ci || ci.state !== 'pending') return;
      const found = findCheckReply(ci);
      if (found) {
        completeCheckReply(w, ci, found);
        changed = true;
        return;
      }
      if (processCheckNudge(w, ci)) changed = true;
    });
    if (changed) {
      try { refreshIfVisible(); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('yanio:check-updated')); } catch (e) {}
    }
  }
  function scanAllChecks() {
    if (appOff('xueji')) return;
    /* 没有任何待回复雪迹查岗时直接跳过：别为了一次聊天消息把每个联系人的雪迹数据都解析一遍 */
    try {
      const raw = localStorage.getItem(KEY) || '';
      if (raw.indexOf('"pending"') < 0) return;
    } catch (e) {}
    allContactIds().forEach(function (cid) {
      try { withContactData(cid, scanChecks); } catch (e) {}
    });
  }
  function tickAllContacts() {
    if (appOff('xueji')) return;
    allContactIds().forEach(function (cid) {
      try {
        withContactData(cid, function () {
          try { activeTick(); } catch (e) {}
          try { scanChecks(); } catch (e) {}
        });
      } catch (e) {}
    });
    updateBadge();
    refreshIfVisible();
  }
  function scanChecksSoon() {
    if (checkScanTimer) return;
    checkScanTimer = setTimeout(function () {
      checkScanTimer = 0;
      try { scanAllChecks(); } catch (e) {}
    }, 60);
  }
  /* 偷拿手机：按设置→查岗的概率与冷却掷一次，落在查岗框或动态互动 */
  function stealFromChatBox() {
    try {
      const R = window.Y && window.Y.reply;
      const cfg = R && R.load ? R.load(dataCid) : null;
      if (!R || !R.pickSteal || !R.makeStealRecord || !cfg) return '';
      const doc = chatForDeliver();
      const picked = R.pickSteal(doc, cfg);
      if (!picked || !picked.item) return '';
      const rec = R.makeStealRecord(picked.item) || null;
      if (!rec) return '';
      rec.from = 'me';
      rec.viaPhone = 1;
      const cid = String((doc.profile && doc.profile.id) || '');
      rec.viaSender = 'contact';
      rec.viaSenderId = cid;
      try { rec.viaSenderName = (window.Y && Y.contacts && cid && Y.contacts.contactName(cid)) || (doc.profile && doc.profile.name) || '联系人'; } catch (e) { rec.viaSenderName = '联系人'; }
      rec.at = Date.now();
      doc.messages.push(rec);
      if (!doc.meta) doc.meta = {};
      doc.meta.lastStealAt = rec.at;
      if (!saveChatForDeliver(doc)) return '';
      return 'chat';
    } catch (e) { return ''; }
  }
  function rollCheckSteal(work, ci) {
    try {
      if (dndOnSnow()) return;
      const R = window.Y && window.Y.reply;
      const cfg = R && R.load ? R.load(dataCid) : null;
      const s = (cfg && cfg.steal) || {};
      if (!s.on) return;
      const doc = chatForDeliver();
      const last = Number(doc.meta && doc.meta.lastStealAt) || 0;
      const cool = timeMsOf(s.cool, s.coolUnit, 20);
      if (last && Date.now() - last < cool) return;
      if (!(Math.random() * 100 < (Number(s.pct) || 0))) return;
      const cid = String((doc.profile && doc.profile.id) || '');
      const canMoment = typeof H.stealMomentReady === 'function' && H.stealMomentReady(cid);
      let done = '';
      /* 查岗共用「偷拿手机 → 优先去动动态」概率（reply.steal.momentPct） */
      const momentPct = isFinite(Number(s.momentPct)) ? Number(s.momentPct) : 50;
      if (canMoment && momentPct > 0 && Math.random() * 100 < momentPct) {
        done = typeof H.stealMomentFromPhone === 'function' ? H.stealMomentFromPhone({ contactId: cid }) : '';
      }
      if (!done) {
        const pool = (ci.channels || []).slice();
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
        }
        for (let k = 0; k < pool.length && !done; k++) {
          const ch = pool[k];
          if (ch === 'chat') done = stealFromChatBox();
          else if (typeof H.stealMessageNow === 'function') {
            const res = H.stealMessageNow(ch, { contactId: cid });
            if (res && res.ok) done = ch;
          }
        }
      }
      if (!done && canMoment && typeof H.stealMomentFromPhone === 'function') {
        done = H.stealMomentFromPhone({ contactId: cid });
      }
      if (done) {
        ci.steal = String(done);
        save();
      }
    } catch (e) {}
  }
  function statusStateRead() {
    try { const o = JSON.parse(localStorage.getItem('yanio.status.state.v1') || '{}'); return o && typeof o === 'object' ? o : {}; }
    catch (e) { return {}; }
  }
  function statusStateWrite(all) {
    try { localStorage.setItem('yanio.status.state.v1', JSON.stringify(all)); return true; }
    catch (e) { return false; }
  }
  function fallbackStatusDirect(targetCid) {
    if (appOff('chat')) return;
    const all = statusStateRead();
    const SS = window.Y && window.Y.statusState;
    const cid = targetCid || dataCid || (SS ? SS.activeId() : 'ta');
    const chatPool = [['在线', 'online'], ['刚刚在线', 'justnow'], ['忙碌', 'busy'], ['请勿打扰', 'dnd'], ['暂时离开', 'away'], ['休息中', 'rest'], ['隐身', 'invisible']];
    const moodPool = [['😊', '开心'], ['😌', '平静'], ['💭', '想念'], ['🌷', '安心'], ['😏', '调皮'], ['😴', '疲惫'], ['🤍', '宁静']];
    const cp = pick(chatPool), mp = pick(moodPool);
    const now = Date.now();
    const me = SS ? SS.state(all, cid, 'me', true) : (all.me && typeof all.me === 'object' ? all.me : {});
    const oldChat = me.chat && typeof me.chat === 'object' ? me.chat : null;
    const oldMood = me.mood && typeof me.mood === 'object' ? me.mood : null;
    const nextChat = { id: 'chk-chat-' + cp[1], text: cp[0], tone: cp[1], at: now, until: 0, by: 'ta' };
    const nextMood = { id: 'chk-mood-' + mp[1], text: mp[1], emoji: mp[0], at: now, until: 0, by: 'ta' };
    function snapChat(x) { return { id: String(x.id || ''), text: String(x.text || '在线').slice(0, 24), tone: x.tone || 'online', at: Number(x.at) || now, by: x.by || '' }; }
    function snapMood(x) { return { id: String(x.id || ''), text: String(x.text || '').slice(0, 24), emoji: Array.from(String(x.emoji || '💬')).slice(0, 8).join(''), at: Number(x.at) || now, by: x.by || '' }; }
    function push(type, oldE, newE) {
      let arr;
      if (SS) arr = SS.history(all, cid, 'me', type, true);
      else {
        const hist = all.history && typeof all.history === 'object' ? all.history : (all.history = {});
        const hm = hist.me && typeof hist.me === 'object' ? hist.me : (hist.me = {});
        arr = Array.isArray(hm[type]) ? hm[type] : (hm[type] = []);
      }
      if (oldE && !arr.length) arr.push(type === 'chat' ? snapChat(oldE) : snapMood(oldE));
      const key = function (x) {
        return type === 'chat' ? [x.id, x.text, x.tone].join('|') : [x.id, x.text, x.emoji].join('|');
      };
      if (!oldE || key(oldE) !== key(newE)) arr.push(newE);
      if (arr.length > 60) arr.splice(0, arr.length - 60);
    }
    push('chat', oldChat, snapChat(nextChat));
    push('mood', oldMood, snapMood(nextMood));
    me.chat = nextChat;
    me.mood = nextMood;
    if (!SS) all.me = me;
    const note = { text: '梦角把你的状态改成了：' + cp[0] + ' · ' + mp[0] + mp[1], at: now };
    if (SS) SS.setNote(all, cid, note); else all.statusNote = note;
    statusStateWrite(all);
    try {
      var sc = window.Y && window.Y.statusConfig;
      if (sc && typeof sc.notifyChange === 'function') {
        sc.notifyChange('', '把你的状态改成了：' + cp[0] + ' · ' + mp[0] + mp[1], now, cid);
      }
    } catch (e) {}
  }
  function statusDirectNow(targetCid) {
    if (appOff('chat')) return;
    const cid = targetCid || dataCid || activeCid();
    if (cid === activeCid()) {
      const cf = document.getElementById('chat-frame');
      let st = null;
      try { st = cf && cf.contentWindow && cf.contentWindow.YanioStatus; } catch (e) {}
      if (st && typeof st.direct === 'function') {
        try { st.direct(); return; } catch (e) {}
      }
    }
    fallbackStatusDirect(cid);
  }
  function statusRequestNow(ci, targetCid) {
    if (appOff('chat')) return;
    const cid = targetCid || dataCid || activeCid();
    const chatView = document.getElementById('view-chat');
    const visible = cid === activeCid() && !!(chatView && !chatView.hidden && !document.hidden);
    if (visible) {
      const cf = document.getElementById('chat-frame');
      let st = null;
      try { st = cf && cf.contentWindow && cf.contentWindow.YanioStatus; } catch (e) {}
      if (st && typeof st.request === 'function') {
        try { st.request(); return; } catch (e) {}
      }
    }
    const finish = function (action) {
      /* 弹窗期间若切换了联系人：找回原联系人 DATA 里的那条状态请求再落结果 */
      if (dataCid !== cid) {
        withContactData(cid, function () {
          if (ci) ci.statusAction = action;
          save();
        });
        return;
      }
      if (ci) ci.statusAction = action;
      save();
    };
    if (H.confirm) {
      H.confirm('TA 想换你的状态', 'TA 想把你现在的在线状态 / 心情换掉，同意吗？', '同意').then(function (ok) {
        if (ok) {
          statusDirectNow(cid);
          finish('request-direct');
        } else {
          finish('request-declined');
        }
      }, function () {
        finish('request-declined');
      });
    } else {
      statusDirectNow(cid);
      finish('request-direct');
    }
  }
  function rollCheckStatus(work, ci) {
    if (appOff('chat')) return;
    try {
      const S = window.Y && window.Y.statusConfig;
      if (!S) return;
      const cid = dataCid || activeCid();
      const c = S.load(cid);
      if (!c || !c.enabled) return;
      const all = statusStateRead();
      const SS = window.Y && window.Y.statusState;
      const now = Date.now();
      const cool = timeMsOf(c.cooldownMin, c.cooldownMinUnit, 30);
      const autoAt = SS ? Number(SS.getAutoAt(all, cid)) || 0 : Number(all.autoAt) || 0;
      if (autoAt && now - autoAt < cool) return;
      const direct = Number(c.directProb) || 0;
      const req = Number(c.requestProb) || 0;
      const r = Math.random() * 100;
      const action = r < direct ? 'direct' : (r < direct + req ? 'request' : '');
      if (!action) return;
      if (SS) SS.setAutoAt(all, cid, now); else all.autoAt = now;
      statusStateWrite(all);
      if (action === 'direct') {
        ci.statusAction = 'direct';
        statusDirectNow(cid);
      } else {
        ci.statusAction = 'request';
        statusRequestNow(ci, cid);
      }
      save();
    } catch (e) {}
  }
  function triggerCheckLinkage(work) {
    const ci = work && work.checkInfo;
    if (!ci) return;
    const cid = dataCid || activeCid();
    const c = checkCfgFor(cid);
    const stealPct = isFinite(Number(c.linkStealPct)) ? Number(c.linkStealPct) : 100;
    const statusPct = isFinite(Number(c.linkStatusPct)) ? Number(c.linkStatusPct) : 100;
    if (stealPct > 0 && Math.random() * 100 < stealPct) {
      try { rollCheckSteal(work, ci); } catch (e) {}
    }
    if (statusPct > 0 && Math.random() * 100 < statusPct) {
      try { rollCheckStatus(work, ci); } catch (e) {}
    }
  }
  /* ---------------- 查岗：由雪迹作品发起 / 待回复 / 记录 ---------------- */
  function checkPending(cid) {
    const id = cid || activeCid();
    try {
      const d = loadFor(id);
      return (d.works || []).some(function (w) { return !!(w && w.checkInfo && w.checkInfo.state === 'pending'); });
    } catch (e) { return false; }
  }
  function checkStart(opts) {
    opts = opts || {};
    if (appOff('xueji')) return { ok: false, reason: 'off' };
    const cid = opts.contactId || activeCid();
    if (!snowCheckActive(cid)) return { ok: false, reason: 'off' };
    const allowedSnow = snowAllowed(cid);
    const channels = [];
    (Array.isArray(opts.channels) ? opts.channels : ['chat', 'sms', 'dm']).forEach(function (ch) {
      if ((ch === 'chat' || ch === 'sms' || ch === 'dm') && channels.indexOf(ch) < 0 && allowedSnow.indexOf(ch) >= 0 &&
        !appOff(ch === 'dm' ? 'moments' : ch)) channels.push(ch);
    });
    if (!channels.length) return { ok: false, reason: 'perm' };
    let out = { ok: false, reason: 'empty' };
    withContactData(cid, function () {
      const canText = poolCards().length > 0;
      const canDraw = !!(PATTERNS.length || artCfg().linePct);
      if (!canText && !canDraw) { out = { ok: false, reason: 'empty' }; return; }
      const type = (canText && canDraw) ? (Math.random() < 0.58 ? 'text' : 'drawing') : (canText ? 'text' : 'drawing');
      const work = createContactWork(type, 'check', null);
      if (!work) { out = { ok: false, reason: 'empty' }; return; }
      const now = Date.now();
      const srcVal = opts.source === 'proactive' ? 'proactive' : (opts.manual ? 'manual' : 'auto');
      const probeVal = normCheckProbe(opts.probe);
      work.trigger = 'check';
      work.read = true;
      work.sent = true;
      work.check = true;
      work.to = channels.slice();
      work.checkInfo = {
        at: now, primary: channels[0], channels: channels.slice(), state: 'pending',
        repliedIn: '', repliedAt: 0, nudged: false, nudgedAt: 0,
        steal: '', statusAction: '', feedbackAt: 0,
        source: srcVal,
        probe: probeVal,
        replyText: '', nudgeText: '', feedbackText: ''
      };
      DATA.works.push(work);
      trimSnowWorks();
      DATA.messages.push({ id: uid('m'), workId: work.id, from: 'contact', createdAt: now, read: true });
      save();
      const workId = work.id;
      const caption = workCaption(work) || T().work;
      out = {
        ok: true,
        record: {
          id: workId, workId: workId, mode: 'snow', at: now, text: caption,
          primary: channels[0], channels: channels.slice(), state: 'pending',
          contactId: cid, contactName: checkContactName(cid),
          source: work.checkInfo.source, probe: work.checkInfo.probe
        }
      };
      persistWorkImage(work, function (ref) {
        withContactData(cid, function () {
          const cur = findWork(workId);
          if (!cur) return;
          const sent = [];
          channels.forEach(function (ch, i) {
            const fwd = i > 0 ? '查岗' : '';
            try {
              const ok = ref
                ? pushChannelMessage(ch, 'contact', ref, caption, { fwd: fwd })
                : pushChannelText(ch, 'contact', caption, { fwd: fwd });
              if (ok) sent.push(ch);
            } catch (e) {}
          });
          if (!sent.length) {
            cur.check = false;
            cur.read = false;
            cur.sent = false;
            cur.to = [];
            cur.checkInfo = null;
            DATA.messages.forEach(function (m) { if (m && m.workId === workId && m.from === 'contact') m.read = false; });
            save();
            try { refreshIfVisible(); } catch (e) {}
            try { window.dispatchEvent(new CustomEvent('yanio:check-updated')); } catch (e) {}
            return;
          }
          cur.check = true;
          cur.to = sent.slice();
          cur.checkInfo = {
            at: now, primary: sent[0], channels: sent.slice(), state: 'pending',
            repliedIn: '', repliedAt: 0, nudged: false, nudgedAt: 0,
            steal: '', statusAction: '', feedbackAt: 0,
            source: srcVal,
            probe: probeVal,
            replyText: '', nudgeText: '', feedbackText: ''
          };
          save();
          try { triggerCheckLinkage(cur); } catch (e) {}
          try { scanChecksSoon(); } catch (e) {}
          try { refreshIfVisible(); } catch (e) {}
          try { window.dispatchEvent(new CustomEvent('yanio:check-updated')); } catch (e) {}
        });
      });
    });
    return out;
  }
  function checkRecords() {
    const out = [];
    allContactIds().forEach(function (cid) {
      let d = null;
      try { d = loadFor(cid); } catch (e) { d = null; }
      if (!d || !Array.isArray(d.works)) return;
      const cname = checkContactName(cid);
      d.works.forEach(function (w) {
        const ci = w && w.checkInfo;
        if (!ci) return;
        out.push({
          id: String(w.id || ''),
          workId: String(w.id || ''),
          mode: 'snow',
          contactId: String(cid || ''),
          contactName: cname,
          at: Number(ci.at || w.createdAt) || 0,
          text: workCaption(w) || (T().app + '作品'),
          primary: ci.primary || ((ci.channels && ci.channels[0]) || ''),
          channels: Array.isArray(ci.channels) ? ci.channels.slice() : [],
          state: ci.state === 'replied' ? 'replied' : (ci.state === 'closed' ? 'closed' : 'pending'),
          repliedIn: ci.repliedIn || '',
          repliedAt: Number(ci.repliedAt) || 0,
          nudged: !!ci.nudged,
          nudgedAt: Number(ci.nudgedAt) || 0,
          feedbackAt: Number(ci.feedbackAt) || 0,
          steal: String(ci.steal || ''),
          statusAction: String(ci.statusAction || ''),
          source: String(ci.source || ''),
          probe: normCheckProbe(ci.probe),
          replyText: String(ci.replyText || ''),
          nudgeText: String(ci.nudgeText || ''),
          feedbackText: String(ci.feedbackText || '')
        });
      });
    });
    out.sort(function (a, b) { return b.at - a.at; });
    return out.slice(0, 50);
  }
  function installCheckWatchers() {
    try {
      if (H && typeof H.save === 'function' && !H.save.__xjCheckWrap) {
        const raw = H.save;
        const wrapped = function () {
          const r = raw.apply(this, arguments);
          try { scanChecksSoon(); } catch (e) {}
          return r;
        };
        wrapped.__xjCheckWrap = true;
        H.save = wrapped;
      }
    } catch (e) {}
  }

  /* ---------------- 界面状态 ---------------- */
  let appRoot = null;
  let ui = null;
  let svgEl = null, layerEl = null;
  let ptr = null;
  function freshUI() {
    return {
      screen: 'home', canvasId: DATA.currentCanvasId, canvasReturn: 'home',
      filter: 'all', recCanvas: '', recState: RK.createState(), recLimit: 20, crowdAsked: '',
      draft: [], undo: [], redo: [], selectedId: null,
      tool: 'select', eraser: false, brush: 4, drawColor: 'snow',
      sheetOpen: false, boardOpen: false, focusWorkId: null, liveStroke: null,
      editingTextId: null, editSlidePushed: false, editSlideRaf: 0, editSlidePending: null,
      editingWorkId: null, editBarFold: false
    };
  }
  function findDraft(id) {
    if (!id) return null;
    for (let i = 0; i < ui.draft.length; i++) if (ui.draft[i].id === id) return ui.draft[i];
    return null;
  }

  /* ---------------- 首页 / 记录 / 设置 ---------------- */
  function xjIcon(name) {
    const paths = {
      pen: '<path d="M4.5 19.5l1-4 10.2-10.2a2.1 2.1 0 0 1 3 3L8.5 18.5l-4 1Z"/><path d="M14 6.5l3.5 3.5"/>',
      brush: '<path d="M5 19.5c2.3-.7 4-1.8 5.4-3.6"/><path d="M14.7 4.8c1.8-.9 3.3-.5 4 .8.8 1.4.3 3.2-1 4.6l-6.4 7-4.1 1 1-4.1 6.5-9.3Z"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      layers: '<path d="M12 4l8.5 4.7L12 13.4 3.5 8.7 12 4Z"/><path d="M4 13l8 4.4 8-4.4"/>',
      note: '<rect x="5" y="4" width="14" height="16" rx="3"/><path d="M8.5 9.5h7M8.5 13h7M8.5 16.5h4"/>',
      arrow: '<path d="M9 6l6 6-6 6"/>',
      check: '<path d="M5 12.5l4.2 4.2L19 7"/>'
    };
    return '<svg class="xj-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || '') + '</svg>';
  }
  function homeHtml() {
    const id = identity();
    const t = T();
    const un = unreadCount();
    const ws = DATA.works;
    const myCount = ws.filter(function (w) { return w.creator === 'user'; }).length;
    const taCount = ws.filter(function (w) { return w.creator === 'contact'; }).length;
    const curWorks = ws.filter(function (w) { return w.canvasId === DATA.currentCanvasId; }).sort(function (a, b) { return b.createdAt - a.createdAt; });
    const curCanvasIdx = Math.max(0, DATA.canvases.findIndex(function (c) { return c.id === DATA.currentCanvasId; }));
    const curCv = canvasOf(DATA.currentCanvasId) || { ratio: '9:13', size: 'medium' };
    const curBoardLabel = ratioCfg(curCv.ratio).label + ' · ' + sizeCfg(curCv.size).label;
    const hint = un > 0 ? '这里有新的' + t.work : (curWorks.length ? '这块' + t.board + '上有 ' + curWorks.length + ' 份作品' : t.board + '还是空的，留第一笔吧');
    const msgs = DATA.messages.slice().sort(function (a, b) { return b.createdAt - a.createdAt; }).slice(0, 3);
    let msgHtml = '';
    if (msgs.length) {
      msgHtml = '<div class="xj-group"><h4 class="rp-gt"><span>消息</span>最新' + esc(t.work) + '消息' + (un ? ' · ' + un + ' 条未读' : '') + '</h4><div class="xj-msgs">' +
        msgs.map(function (m) {
          const w = findWork(m.workId);
          const fromContact = m.from === 'contact';
          const name = fromContact ? id.peer : id.me;
          const src = fromContact ? id.peerAv : id.meAv;
          const dest = w ? toLabels(w) : '';
          const body = (fromContact ? '留下了一份新的' + t.work : '你发送了一份' + t.work) +
            (dest ? ' · ' + (w && w.check ? '查岗转发 ' : '发到 ') + dest : '');
          const thumb = w ? '<span class="xj-msg-thumb">' + thumbSvg(w) + '</span>' : '<span class="xj-msg-thumb xj-msg-gone">这份' + esc(t.work) + '已被清理</span>';
          return '<button type="button" class="xj-msg' + (!m.read ? ' unread' : '') + '" data-open-msg="' + esc(m.id) + '">' +
            avaHtml(src, name, fromContact ? 'peer' : 'me') +
            '<span class="xj-msg-info"><span class="xj-msg-name">' + esc(name) + (m.read ? '' : '<i class="xj-unread-dot"></i>') + '</span>' +
            '<span class="xj-msg-body">' + esc(body) + '</span>' +
            '<span class="xj-msg-time">' + esc(dayLabel(m.createdAt)) + '</span></span>' +
            thumb +
            (w ? '<span class="xj-msg-go">查看' + esc(t.work) + '</span>' : '') +
            '</button>';
        }).join('') + '</div></div>';
    }
    return '<div class="xj-home">' +
      '<div class="xj-head"><span class="xj-kicker">' + esc(t.kicker) + '</span><h2>' + esc(t.app) + '</h2>' +
      '<p>' + esc(t.desc) + '</p></div>' +
      '<button type="button" class="xj-current" data-open-canvas>' +
        '<span class="xj-current-preview">' + canvasPreviewSvg(DATA.currentCanvasId) +
          (curWorks.length ? '' : '<span class="xj-empty-snow">' + esc(t.board) + '还是空的<br><em>写字或画画，留下第一笔</em></span>') +
        '</span>' +
        '<span class="xj-current-info">' +
          '<span class="xj-current-k">当前' + esc(t.board) + ' · 第 ' + (curCanvasIdx + 1) + ' / ' + DATA.canvases.length + ' 块' + (un ? ' <i class="xj-unread-dot"></i>' : '') + '</span>' +
          '<b>' + esc(hint) + '</b>' +
          '<span class="xj-current-sub">' + esc(t.name) + ' · ' + esc(curBoardLabel) + '</span>' +
          '<span class="xj-current-go">进入' + esc(t.board) + xjIcon('arrow') + '</span>' +
        '</span>' +
      '</button>' +
      '<div class="xj-create">' +
        '<button type="button" class="xj-create-btn xj-create-write" data-new-text>' +
          '<span class="xj-create-ico">' + xjIcon('pen') + '</span>' +
          '<span class="xj-create-body"><span>写字</span><em>在当前' + esc(t.board) + '写一句话</em></span>' +
        '</button>' +
        '<button type="button" class="xj-create-btn xj-create-draw" data-new-draw>' +
          '<span class="xj-create-ico">' + xjIcon('brush') + '</span>' +
          '<span class="xj-create-body"><span>画画</span><em>在当前' + esc(t.board) + '随手画</em></span>' +
        '</button>' +
      '</div>' +
      '<div class="xj-new-pair">' +
        '<button type="button" class="xj-home-new" data-home-new>' +
          '<span class="xj-home-new-ico">' + xjIcon('plus') + '</span>' +
          '<span class="xj-home-new-body"><span>新' + esc(t.board) + '</span><em>从空白开始</em></span>' +
        '</button>' +
        '<button type="button" class="xj-home-new" data-open-canvases>' +
          '<span class="xj-home-new-ico">' + xjIcon('layers') + '</span>' +
          '<span class="xj-home-new-body"><span>切换' + esc(t.board) + '</span><em>共 ' + DATA.canvases.length + ' 块</em></span>' +
        '</button>' +
      '</div>' +
      '<button type="button" class="xj-canvbar" data-open-records="all">' +
        '<span class="xj-canvbar-ico">' + xjIcon('note') + '</span>' +
        '<span class="xj-canvbar-body"><span class="xj-canvbar-title">' + esc(t.work) + '记录</span><span class="xj-canvbar-sub">共 ' + ws.length + ' 份 · 我的 ' + myCount + ' · 联系人 ' + taCount + '</span></span>' +
        '<i aria-hidden="true">' + xjIcon('arrow') + '</i>' +
      '</button>' +
      msgHtml +
    '</div>';
  }
  function canvasesHtml() {
    const curId = DATA.currentCanvasId;
    const t = T();
    const rows = DATA.canvases.map(function (c, idx) {
      const ws = DATA.works.filter(function (w) { return w.canvasId === c.id; });
      const latest = ws.slice().sort(function (a, b) { return b.createdAt - a.createdAt; })[0];
      const dens = canvasDensity(c.id);
      const canDel = !ws.length && DATA.canvases.length > 1;
      return '<div class="xj-cvitem' + (c.id === curId ? ' current' : '') + '">' +
        '<button type="button" class="xj-cvopen" data-switch-canvas="' + esc(c.id) + '">' +
          '<span class="xj-cvprev">' + canvasPreviewSvg(c.id) + '</span>' +
          '<span class="xj-cvinfo">' +
            '<span class="xj-cvrow"><b>' + esc(t.board) + ' ' + (idx + 1) + '</b>' +
              (c.id === curId ? '<em class="xj-tag">当前</em>' : '') +
              (dens >= 0.62 ? '<em class="xj-tag fav">较满</em>' : '') +
            '</span>' +
            '<span class="xj-cvsub">' + ws.length + ' 份作品 · 画板 ' + esc(ratioCfg(c.ratio).label + ' ' + dimsFromRatio(c.ratio).w + '×' + dimsFromRatio(c.ratio).h + ' · ' + sizeCfg(c.size).label) + (latest ? ' · ' + esc(dayLabel(latest.createdAt)) : ' · 空' + esc(t.board)) + '</span>' +
            '<span class="xj-cvsub">' + (c.id === curId ? '正在使用，点开继续追加' : '点一下切为当前' + esc(t.board) + '并进入') + '</span>' +
          '</span>' +
        '</button>' +
        (canDel ? '<button type="button" class="xj-cvdel" data-del-canvas="' + esc(c.id) + '">删除空' + esc(t.board) + '</button>' : '') +
      '</div>';
    }).reverse().join('');
    return '<div class="xj-canvases">' +
      '<div class="xj-head"><span class="xj-kicker">' + (curTheme() === 'snow' ? 'SNOWFIELDS' : 'BOARDS') + '</span><h2>' + esc(t.board) + '列表</h2>' +
      '<p>点一块切换并进入；空的' + esc(t.board) + '可以删除。</p></div>' +
      '<div class="xj-canvases-top"><button type="button" class="xj-new-board-btn" data-home-new>' + xjIcon('plus') + '<span>新' + esc(t.board) + '</span></button></div>' +
      '<div class="xj-cvlist">' + rows + '</div>' +
    '</div>';
  }
  function canvasNo(canvasId) {
    const i = DATA.canvases.findIndex(function (c) { return c.id === canvasId; });
    return i >= 0 ? i + 1 : 1;
  }
  function workTextOf(w) {
    return (w.objects || []).filter(function (o) { return o && o.kind === 'text'; })
      .map(function (o) { return String(o.text || ''); }).join(' ');
  }
  function recFields(w, id) {
    const who = w.creator === 'user' ? id.me : id.peer;
    return [
      workTextOf(w), TYPE_LABEL[w.type] || '写字', who, dayLabel(w.createdAt),
      RK.dayLabel ? RK.dayLabel(w.createdAt) : '', canvasNo(w.canvasId),
      toLabels(w), checkTrail(w), w.creator === 'user' ? '我的' + T().work + ' 我' : '联系人的' + T().work + ' 联系人'
    ];
  }
  function recordsListHtml() {
    const id = identity();
    const t = T();
    const all = DATA.works.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    let base = all.filter(function (w) {
      if (ui.filter === 'mine') return w.creator === 'user';
      if (ui.filter === 'ta') return w.creator === 'contact';
      return true;
    });
    if (ui.recCanvas) base = base.filter(function (w) { return w.canvasId === ui.recCanvas; });
    const list = RK.filter(base, {
      state: ui.recState,
      ts: function (w) { return w.createdAt; },
      fields: function (w) { return recFields(w, id); }
    }).list;
    const hasFilter = RK.stateHasFilter(ui.recState) || !!ui.recCanvas || ui.filter !== 'all';
    if (!list.length) {
      if (hasFilter) {
        return '<div class="xj-empty">没有符合条件的' + esc(t.work) + '。<br>换个关键词或筛选试试。</div>';
      }
      return '<div class="xj-empty">' + esc(t.work) + '记录还是空的。<br>去' + esc(t.board) + '留下第一份作品吧。</div>';
    }
    const parsed = RK.parseQuery(ui.recState.query);
    /* 记录多时先画前 20 份（每份缩略图都是完整 SVG），其余点「再看」分批追加；
       旧设备打开记录页不再一次性生成上百份 SVG 缩略图 */
    const limit = Math.max(20, Number(ui.recLimit) || 20);
    const shownList = list.length > limit ? list.slice(0, limit) : list;
    const groups = RK.groups(shownList, { ts: function (w) { return w.createdAt; }, state: ui.recState });
    const html = RK.groupsHtml(groups, {
      state: ui.recState,
      dayItemsClass: 'xj-recs',
      renderItem: function (w) {
        const who = w.creator === 'user' ? id.me : id.peer;
        const typeLabel = TYPE_LABEL[w.type] || '写字';
        const dest = toLabels(w);
        const trail = checkTrail(w);
        const sentLabel = w.creator === 'user'
          ? (w.sent ? ('已发送' + (dest ? ' · ' + (w.check ? '查岗 · ' : '') + dest : '')) : '未发送')
          : ('已收到' + (dest ? ' · 发到 ' + dest : ''));
        return '<div class="xj-rec' + (w.creator === 'contact' && !w.read ? ' unread' : '') + '">' +
          '<button type="button" class="xj-rec-thumb" data-open-work="' + esc(w.id) + '"><span class="xj-thumb-slot" data-thumb-id="' + esc(w.id) + '"></span></button>' +
          '<div class="xj-rec-info">' +
            '<button type="button" class="xj-rec-main" data-open-work="' + esc(w.id) + '">' +
              '<span class="xj-rec-top"><b>' + RK.highlight(who, parsed) + '</b><em class="xj-tag">' + RK.highlight(typeLabel, parsed) + '</em>' +
                (w.creator === 'contact' ? (w.read ? '<em class="xj-tag">已读</em>' : '<em class="xj-tag new">未读</em>') : '') +
                (w.fav ? '<em class="xj-tag fav">收藏</em>' : '') + '</span>' +
              '<span class="xj-rec-sub">' + esc(dayLabel(w.createdAt)) + ' · ' + esc(sentLabel) + ' · ' + esc(t.board) + ' ' + esc(canvasNo(w.canvasId)) + '</span>' +
              (trail ? '<span class="xj-rec-sub">' + RK.highlight(trail, parsed) + '</span>' : '') +
              (workTextOf(w) ? '<span class="xj-rec-sub xj-rec-text">' + RK.highlight(workTextOf(w).slice(0, 60), parsed) + '</span>' : '') +
            '</button>' +
            '<div class="xj-rec-acts">' +
              (w.creator === 'user' ? '<button type="button" data-edit-work="' + esc(w.id) + '">编辑</button>' : '') +
              '<button type="button" data-open-work="' + esc(w.id) + '">查看</button>' +
              (w.creator === 'user' && !w.sent ? '<button type="button" class="pri" data-send-work="' + esc(w.id) + '">发送</button>' : '') +
              '<button type="button" data-fav-work="' + esc(w.id) + '">' + (w.fav ? '取消收藏' : '收藏') + '</button>' +
              '<button type="button" data-export-svg="' + esc(w.id) + '" title="导出 SVG">SVG</button>' +
              '<button type="button" data-export-png="' + esc(w.id) + '" title="导出 PNG">PNG</button>' +
              '<button type="button" data-save-album="' + esc(w.id) + '">存相册</button>' +
              '<button type="button" class="danger" data-del-work="' + esc(w.id) + '">删除</button>' +
            '</div>' +
          '</div>' +
        '</div>';
      }
    });
    if (list.length <= limit) return html;
    const rest = list.length - limit;
    const step = Math.min(20, rest);
    return html + '<div class="xj-rec-more"><button type="button" class="xj-home-new" data-rec-more>再看 ' + step + ' 份（还有 ' + rest + ' 份）</button></div>';
  }
  function recordsHtml() {
    const id = identity();
    const t = T();
    const tabs = [['all', '全部'], ['mine', '我的' + t.work], ['ta', '联系人的' + t.work]];
    const all = DATA.works.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    let base = all.filter(function (w) {
      if (ui.filter === 'mine') return w.creator === 'user';
      if (ui.filter === 'ta') return w.creator === 'contact';
      return true;
    });
    if (ui.recCanvas) base = base.filter(function (w) { return w.canvasId === ui.recCanvas; });
    const shown = RK.filter(base, {
      state: ui.recState,
      ts: function (w) { return w.createdAt; },
      fields: function (w) { return recFields(w, id); }
    }).list;
    const curCanIdx = DATA.canvases.findIndex(function (c) { return c.id === ui.recCanvas; });
    const curCanLabel = curCanIdx >= 0
      ? t.board + ' ' + (curCanIdx + 1) + '（' + DATA.works.filter(function (w) { return w.canvasId === ui.recCanvas; }).length + ' 份）'
      : '全部' + t.board;
    return '<div class="xj-records">' +
      '<div class="xj-head"><span class="xj-kicker">RECORDS</span><h2>' + esc(t.work) + '记录</h2>' +
      '<p>每一份作品都保存为可还原的结构，点开可以重新回到那片' + esc(t.board) + '，也可以导出或存进相册。</p></div>' +
      '<div class="xj-seg xj-filter" data-record-filter>' +
        tabs.map(function (t) { return '<button type="button" data-v="' + t[0] + '"' + (ui.filter === t[0] ? ' class="on"' : '') + '>' + t[1] + '</button>'; }).join('') +
      '</div>' +
      RK.barHtml({
        id: 'xj-rec-search',
        state: ui.recState,
        total: all.length,
        shown: shown.length,
        extraActive: !!ui.recCanvas || ui.filter !== 'all',
        placeholder: '搜索文字 / 类型 / 人 / 日期… 多词/“短语”/-排除'
      }) +
      '<div class="xj-rec-tools">' +
        '<button type="button" id="xj-rec-canvas" class="xj-rec-sel" data-v="' + esc(ui.recCanvas || '') + '" aria-label="按' + esc(t.board) + '筛选" aria-haspopup="listbox">' +
          '<span>' + esc(curCanLabel) + '</span><i aria-hidden="true"></i></button>' +
      '</div>' +
      '<div id="xj-rec-list">' + recordsListHtml() + '</div>' +
    '</div>';
  }
  /* 记录列表缩略图按视口懒渲染：只给接近屏幕的条目生成 SVG，滚动到哪画到哪
     （用 rect 判断而不是 IntersectionObserver，兼容旧内核 / 内置浏览器 / IAB） */
  let recThumbRaf = 0;
  function renderRecordThumb(slot) {
    if (!slot || slot.dataset.done) return;
    const w = findWork(slot.dataset.thumbId);
    if (!w) return;
    slot.dataset.done = '1';
    slot.innerHTML = thumbSvg(w);
  }
  function renderVisibleRecordThumbs() {
    if (!appRoot || ui.screen !== 'records') return;
    const slots = appRoot.querySelectorAll('[data-thumb-id]:not([data-done])');
    if (!slots.length) return;
    const main = appRoot.querySelector('.xj-main');
    const vr = main ? main.getBoundingClientRect() : { top: 0, bottom: window.innerHeight || 800 };
    for (let i = 0; i < slots.length; i++) {
      const r = slots[i].getBoundingClientRect();
      if (r.bottom >= vr.top - 300 && r.top <= vr.bottom + 300) renderRecordThumb(slots[i]);
    }
  }
  function observeRecordThumbs() {
    if (!appRoot || ui.screen !== 'records') return;
    const main = appRoot.querySelector('.xj-main');
    if (main && !main.__xjThumbScroll) {
      main.__xjThumbScroll = true;
      main.addEventListener('scroll', function () {
        if (recThumbRaf) return;
        recThumbRaf = requestAnimationFrame(function () { recThumbRaf = 0; renderVisibleRecordThumbs(); });
      }, { passive: true });
    }
    renderVisibleRecordThumbs();
    requestAnimationFrame(renderVisibleRecordThumbs);
  }
  function refreshRecordsList() {
    if (!appRoot || ui.screen !== 'records') return;
    const wrap = appRoot.querySelector('#xj-rec-list');
    if (!wrap) { renderApp(); return; }
    wrap.innerHTML = recordsListHtml();
    observeRecordThumbs();
    const cnt = appRoot.querySelector('.xj-records [data-rk-count]');
    if (cnt) {
      const id = identity();
      const all = DATA.works.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
      let base = all.filter(function (w) {
        if (ui.filter === 'mine') return w.creator === 'user';
        if (ui.filter === 'ta') return w.creator === 'contact';
        return true;
      });
      if (ui.recCanvas) base = base.filter(function (w) { return w.canvasId === ui.recCanvas; });
      const n = RK.filter(base, {
        state: ui.recState,
        ts: function (w) { return w.createdAt; },
        fields: function (w) { return recFields(w, id); }
      }).list.length;
      cnt.textContent = RK.countText(n, all.length, RK.stateHasFilter(ui.recState) || !!ui.recCanvas || ui.filter !== 'all');
    }
  }
  function swHtml(key, on) {
    return '<button type="button" class="rp-switch' + (on ? ' on' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-xjset="' + key + '"><i></i></button>';
  }
  function settingsHtml() {
    const st = DATA.settings;
    const t = T();
    const cards = builtinCards();
    const cs = st.cardSources || { preset: true, custom: true, snow: true };
    const presetCount = libraryPresetCards(st.maxLen).length;
    const customCount = libraryCustomCards(st.maxLen).length;
    const snowCount = snowLibraryCards(st.maxLen).length;
    const snowPool = poolCards();
    const curCanvasIdx = Math.max(0, DATA.canvases.findIndex(function (c) { return c.id === DATA.currentCanvasId; }));
    const curWorks = DATA.works.filter(function (w) { return w.canvasId === DATA.currentCanvasId; }).length;
    const art = artCfg();
    const pats = themePatterns();
    const catCounts = {};
    PATTERNS.forEach(function (p) { const k = CAT_KEY[p.cat]; if (k) catCounts[k] = (catCounts[k] || 0) + 1; });
    return '<div class="xj-settings">' +
      H.hero('SETTINGS', t.app + '设置', '外观、联系人创作、文字库与画板记录都在这里；默认设置就能直接玩。') +
      '<div class="xj-group"><h4 class="rp-gt"><span>01</span>外观</h4>' +
        '<div class="rp-card xj-set">' +
          '<p class="xj-note">当前主题「' + esc(t.name) + '」：' + esc(t.note) + '。换主题只换外观，作品和记录不变。</p>' +
          '<div class="xj-themes" role="group" aria-label="画板主题">' +
            BOARD_THEMES.map(function (th) {
              const on = th.id === curTheme();
              return '<button type="button" class="xj-theme-opt' + (on ? ' on' : '') + '" data-xjtheme="' + th.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
                '<span class="xj-theme-swatch xj-sw-' + th.id + '"><i></i><i></i></span>' +
                '<span class="xj-theme-meta"><b>' + esc(th.name) + '</b><em>' + esc(th.id === 'snow' ? '雪迹' : '画板') + '</em></span>' +
                '<span class="xj-theme-check">' + xjIcon('check') + '</span>' +
              '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="xj-group"><h4 class="rp-gt"><span>02</span>联系人创作</h4>' +
        '<div class="rp-card xj-set">' +
        '<div class="xj-set-row"><span><b>允许联系人主动创作</b><em>会自己来' + esc(t.board) + '留一份作品</em></span>' + swHtml('activeOn', st.activeOn) + '</div>' +
        '<div class="xj-set-row"><span><b>允许联系人回应我的作品</b><em>我发送后可能写字或画画回应</em></span>' + swHtml('replyOn', st.replyOn) + '</div>' +
        '<div class="xj-set-row"><span><b>播放创作动画</b><em>逐字显现与描线动画</em></span>' + swHtml('animOn', st.animOn) + '</div>' +
        '<div class="xj-set-grid">' +
          '<label class="xj-field"><span>主动创作冷却</span><span class="xj-time"><input class="id-input" type="number" inputmode="decimal" step="any" data-xjnum="activeCool" value="' + st.activeCool + '">' + unitSeg('data-xjnumunit', 'activeCoolUnit', st.activeCoolUnit) + '</span></label>' +
          '<label class="xj-field"><span>回应冷却</span><span class="xj-time"><input class="id-input" type="number" inputmode="decimal" step="any" data-xjnum="replyCool" value="' + st.replyCool + '">' + unitSeg('data-xjnumunit', 'replyCoolUnit', st.replyCoolUnit) + '</span></label>' +
          '<label class="xj-field"><span>主动创作概率（0–100%）</span><input class="id-input" type="search" inputmode="numeric" data-xjnum="activePct" value="' + st.activePct + '"></label>' +
          '<label class="xj-field"><span>回应作品概率（0–100%）</span><input class="id-input" type="search" inputmode="numeric" data-xjnum="replyPct" value="' + st.replyPct + '"></label>' +
          '<label class="xj-field"><span>字卡字数上限</span><input class="id-input" type="search" inputmode="numeric" data-xjnum="maxLen" value="' + st.maxLen + '"></label>' +
        '</div>' +
        '<div class="xj-src-title">字卡来源</div>' +
        '<div class="xj-set-row"><span><b>系统预设字卡</b><em>聊天字卡（不含图片 / 表情包 / 语音）· <span data-xjbind="presetCount">' + presetCount + '</span> 张</em></span>' + swHtml('cardSources.preset', cs.preset !== false) + '</div>' +
        '<div class="xj-set-row"><span><b>自行添加字卡</b><em>字卡库「聊天」里自己加的 · <span data-xjbind="customCount">' + customCount + '</span> 张</em></span>' + swHtml('cardSources.custom', cs.custom !== false) + '</div>' +
        '<div class="xj-set-row"><span><b>' + esc(t.app) + '文字库</b><em>下面单独维护的文字库 · <span data-xjbind="snowCount">' + snowCount + '</span> 张</em></span>' + swHtml('cardSources.snow', cs.snow !== false) + '</div>' +
        '<p class="xj-note">当前可用 <span data-xjbind="poolCount">' + snowPool.length + '</span> 张字卡；触发后写字 / 画画各半。联系人新作品会自动挑画板：有时新开一块，有时换到另一块。</p>' +
        '<details class="xj-lib-fold"><summary>高级 · 画画随机机制</summary>' +
          '<div class="xj-set-row"><span><b>让联系人自己选</b><em>由联系人随机决定画线条还是图案</em></span>' + swHtml('art.selfPick', art.selfPick) + '</div>' +
          '<div class="xj-set-grid">' +
            '<label class="xj-field"><span>随机线条占比（0–100%）</span><input class="id-input" type="search" inputmode="numeric" data-xjartnum="linePct" value="' + art.linePct + '"></label>' +
          '</div>' +
          '<div class="xj-art-cats" role="group" aria-label="图案类别">' +
            PAT_CATS.map(function (c) {
              const on = art.cats[c.key] !== false;
              return '<button type="button" class="xj-art-cat' + (on ? ' on' : '') + '" data-xjartcat="' + c.key + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + c.label + '<em>' + (catCounts[c.key] || 0) + '</em></button>';
            }).join('') +
          '</div>' +
          '<p class="xj-note">其余抽 ' + pats.length + ' 种当前可用预设图案' + (curTheme() === 'snow' ? '' : '（非雪地主题不抽「冬日」）') + '；连续创作会避开最近用过的图案、线型和字卡。</p>' +
        '</details>' +
      '</div></div>' +
      '<div class="xj-group"><h4 class="rp-gt"><span>03</span>' + esc(t.board) + '与记录</h4>' +
        '<div class="rp-card xj-set">' +
          '<p class="xj-note">当前第 ' + (curCanvasIdx + 1) + ' 块' + esc(t.board) + '（共 ' + DATA.canvases.length + ' 块），上面有 ' + curWorks + ' 份作品。画布右上角「画板」可切换主题、比例与大小；首页可新开或切换' + esc(t.board) + '。</p>' +
          '<div class="xj-acts">' +
            '<button type="button" class="id-btn" data-board-from-settings>调整画板比例与大小</button>' +
            '<button type="button" class="id-btn" data-open-canvases>' + esc(t.board) + '列表（' + DATA.canvases.length + ' 块）</button>' +
            '<button type="button" class="id-btn" data-clear-canvas>新开' + esc(t.board) + '</button>' +
            '<button type="button" class="id-btn danger" data-clear-records>清理作品记录</button>' +
          '</div>' +
          '<p class="xj-note">作品存在浏览器本地；重要作品可在控制中心「数据」里导出备份。</p>' +
        '</div>' +
      '</div>' +
      '<div class="xj-group"><h4 class="rp-gt"><span>04</span>' + esc(t.app) + '文字库</h4>' +
        '<div class="rp-card xj-set">' +
          '<p class="xj-note">单独的文字库，与字卡库互不写入。内置 ' + cards.length + ' 张' + esc(t.cardPool) + (DATA.customCards.length ? '，自己添加了 ' + DATA.customCards.length + ' 张' : '') + '。</p>' +
          '<details class="xj-lib-fold"><summary>查看内置文字库（' + cards.length + ' 张）</summary><div class="xj-cardlist xj-builtin-list">' +
            cards.map(function (c) { return '<span class="xj-builtin-chip">' + esc(c.text) + '</span>'; }).join('') +
          '</div></details>' +
          '<div class="xj-add-row"><input class="id-input" id="xj-card-input" type="search" maxlength="80" placeholder="写一张' + esc(t.app) + '字卡…" autocomplete="off"><button type="button" class="id-btn" data-add-card>添加</button></div>' +
          (DATA.customCards.length ? '<div class="xj-cardlist">' + DATA.customCards.map(function (c) {
            return '<span class="xj-custom-card' + (c.enabled === false ? ' off' : '') + '">' +
              '<button type="button" data-toggle-card="' + esc(c.id) + '" title="启用 / 停用">' + esc(c.text) + '</button>' +
              '<button type="button" class="xj-card-x" data-del-card="' + esc(c.id) + '" aria-label="删除">×</button></span>';
          }).join('') + '</div>' : '<p class="xj-note">还没有单独添加的' + esc(t.app) + '字卡。</p>') +
        '</div></div>' +
      '<div class="xj-group"><h4 class="rp-gt"><span>05</span>发送与查岗</h4>' +
        '<div class="rp-card xj-set">' +
          '<p class="xj-note">作品发到哪些聊天框 / 动态、一次发几个框、未回追问与查岗联动，都在桌面第三页「被查岗」里统一设置。</p>' +
          '<div class="xj-acts"><button type="button" class="id-btn" data-open-check>打开「被查岗」</button></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* ---------------- 画布界面 ---------------- */
  function renderCanvasView() {
    if (!appRoot) return;
    cancelEditSlide();
    const t = T();
    const th = curTheme();
    const works = DATA.works.filter(function (w) { return w.canvasId === ui.canvasId; });
    const idx = DATA.canvases.findIndex(function (c) { return c.id === ui.canvasId; });
    const name = t.board + ' ' + (idx >= 0 ? idx + 1 : 1);
    const editingWork = ui.editingWorkId ? findWork(ui.editingWorkId) : null;
    const focusWork = (!editingWork && ui.focusWorkId) ? findWork(ui.focusWorkId) : null;
    const curCv = canvasOf(ui.canvasId) || { ratio: '9:13', size: 'medium' };
    const curRatio = normRatio(curCv.ratio);
    const curSize = normSize(curCv.size);
    const curDims = dimsFromRatio(curRatio);
    const curRatioLabel = ratioCfg(curRatio).label;
    const curSizeLabel = sizeCfg(curSize).label;
    const isDraw = ui.tool === 'draw';
    const brushBtns = [2, 4, 7].map(function (b) {
      return '<button type="button" data-brush="' + b + '"' + (ui.brush === b ? ' class="on"' : '') + '>' + (b === 2 ? '细' : (b === 7 ? '粗' : '中')) + '</button>';
    }).join('');
    const sheet = '<div class="xj-sheet-mask" id="xj-sheet"' + (ui.sheetOpen ? '' : ' hidden') + '>' +
      '<div class="xj-sheet">' +
        '<div class="xj-sheet-t" id="xj-sheet-t">写在' + esc(t.board) + '上</div>' +
        '<textarea class="xj-textarea" id="xj-text-input" maxlength="120" placeholder="写点什么…"></textarea>' +
        '<div class="xj-sheet-row"><span>大小</span><div class="xj-seg" data-sheet-size>' +
          '<button type="button" data-v="small">小</button><button type="button" data-v="medium" class="on">中</button><button type="button" data-v="large">大</button>' +
        '</div></div>' +
        '<div class="xj-sheet-row"><span>颜色</span><div class="xj-colors" data-sheet-color>' +
          COLORS.map(function (c, i) {
            return '<button type="button" data-v="' + c.id + '"' + (i === 0 ? ' class="on"' : '') + ' style="--c:' + colorCss(c, th) + '"><i></i>' + esc(colorLabel(c, th)) + '</button>';
          }).join('') +
        '</div></div>' +
        '<div class="xj-sheet-btns"><button type="button" class="ghost" data-sheet-close>取消</button><button type="button" class="pri" data-sheet-ok id="xj-sheet-ok">写在' + esc(t.board) + '上</button></div>' +
      '</div>' +
    '</div>';
    const boardSheet = '<div class="xj-sheet-mask" id="xj-board-sheet"' + (ui.boardOpen ? '' : ' hidden') + '>' +
      '<div class="xj-sheet xj-board-sheet">' +
        '<div class="xj-sheet-t">画板主题、比例与大小</div>' +
        '<div class="xj-sheet-row"><span>主题</span><div class="xj-seg xj-board-seg xj-board-themes">' +
          BOARD_THEMES.map(function (b) {
            return '<button type="button" data-xjtheme="' + b.id + '"' + (b.id === th ? ' class="on"' : '') + '>' + esc(b.name) + '</button>';
          }).join('') +
        '</div></div>' +
        '<div class="xj-sheet-row"><span>比例</span><div class="xj-seg xj-board-seg" data-board-ratio>' +
          BOARD_RATIOS.map(function (r) {
            return '<button type="button" data-v="' + r.id + '"' + (r.id === curRatio ? ' class="on"' : '') + '>' + r.label + '</button>';
          }).join('') +
        '</div></div>' +
        '<div class="xj-sheet-row"><span>大小</span><div class="xj-seg xj-board-seg" data-board-size>' +
          BOARD_SIZES.map(function (s) {
            return '<button type="button" data-v="' + s.id + '"' + (s.id === curSize ? ' class="on"' : '') + '>' + s.label + '</button>';
          }).join('') +
        '</div></div>' +
        '<p class="xj-board-note">当前主题「' + esc(t.name) + '」：' + esc(t.note) + '。当前画板 ' + curDims.w + '×' + curDims.h + '（' + esc(curRatioLabel) + ' · ' + esc(curSizeLabel) + '）。换主题只换外观；切换比例会把已有作品等比排好。</p>' +
        '<div class="xj-sheet-btns"><button type="button" class="pri" data-board-close>完成</button></div>' +
      '</div>' +
    '</div>';
    appRoot.innerHTML = '<div class="xj-cv">' +
      contactBarHtml('xj-cid') +
      '<div class="xj-cv-bar">' +
        '<button type="button" class="xj-back" data-cv-back>‹ ' + (ui.canvasReturn === 'records' ? '记录' : (ui.canvasReturn === 'canvases' ? '列表' : t.board)) + '</button>' +
        '<span class="xj-cv-title">' + esc(name) + (editingWork ? ' · 编辑中' : (works.length ? ' · ' + works.length + ' 份' : '')) + '</span>' +
        (focusWork && focusWork.creator === 'user' ? '<button type="button" class="xj-mini" data-edit-focus-work>编辑</button>' : '') +
        '<button type="button" class="xj-mini" data-open-board>画板 · ' + esc(curRatioLabel) + '</button>' +
        '<button type="button" class="xj-mini" data-cv-new>新' + esc(t.board) + '</button>' +
      '</div>' +
      '<div class="xj-stage-wrap">' +
        '<svg class="xj-canvas xj-theme-' + th + ' xj-size-' + curSize + (th === 'snow' ? ' xj-snowbg' : '') + (DATA.settings.animOn && !perfLite() ? ' xj-anim-bg' : '') + '" viewBox="0 0 ' + curDims.w + ' ' + curDims.h + '" style="--xj-ar:' + (curDims.w / curDims.h).toFixed(4) + ';--xj-scale:' + sizeCfg(curSize).scale + ';aspect-ratio:' + curDims.w + ' / ' + curDims.h + '" role="img" aria-label="' + esc(t.board) + '画布">' +
          sceneMarkup(false, { animate: !!DATA.settings.animOn }, curDims) +
          '<g id="xj-layer"></g>' +
        '</svg>' +
        '<div class="xj-hint" id="xj-hint">' + esc(t.board) + '还是空的，先写一句话，或画一笔吧</div>' +
      '</div>' +
      '<div class="xj-editbar" id="xj-editbar" hidden></div>' +
      (isDraw ?
        '<div class="xj-drawbar">' +
          '<div class="xj-brushes"><span>笔触</span>' + brushBtns +
          '<button type="button" data-eraser class="xj-eraser' + (ui.eraser ? ' on' : '') + '">橡皮</button></div>' +
          '<span class="xj-drawhint">' + (ui.eraser ? '点按或划过笔迹把它擦掉' : '在' + esc(t.board) + '上按住拖动就能画') + '</span>' +
        '</div>' : '') +
      '<div class="xj-opbar">' +
        '<button type="button" data-act="text">写字</button>' +
        '<button type="button" data-act="draw"' + (isDraw ? ' class="on"' : '') + '>画画</button>' +
        '<button type="button" data-act="undo">撤销</button>' +
        '<button type="button" data-act="redo">重做</button>' +
        '<button type="button" data-act="clear">清空</button>' +
        '<button type="button" data-act="save">' + (editingWork ? '保存修改' : '保存') + '</button>' +
        '<button type="button" data-act="send" class="pri">发送</button>' +
      '</div>' +
      sheet +
      boardSheet +
    '</div>';
    svgEl = appRoot.querySelector('.xj-canvas');
    layerEl = appRoot.querySelector('#xj-layer');
    if (ui.sheetOpen && ui.editingTextId) {
      const editO = findDraft(ui.editingTextId);
      if (!editO || editO.kind !== 'text') ui.editingTextId = null;
    }
    syncSheetFields(ui.editingTextId ? findDraft(ui.editingTextId) : null);
    bindCanvasPointer();
    paintCanvas();
    syncOpButtons();
    syncEditBar();
    if (ui.sheetOpen) setTimeout(function () { const ta = appRoot && appRoot.querySelector('#xj-text-input'); if (ta) ta.focus(); }, 30);
  }
  function renderSelection(o) {
    if (!o) return '';
    if (o.kind === 'text') {
      const m = textMetrics(o);
      const w = m.w + 10, h = m.h + 10;
      const hr = 10, hs = 20;
      return '<g class="xj-sel" transform="translate(' + Number(o.x).toFixed(1) + ' ' + Number(o.y).toFixed(1) + ') rotate(' + Number(o.rotation || 0).toFixed(1) + ')">' +
        '<rect x="' + (-w / 2).toFixed(1) + '" y="' + (-h / 2).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="7"/>' +
        '<line x1="0" y1="' + (-h / 2).toFixed(1) + '" x2="0" y2="' + (-h / 2 - 22).toFixed(1) + '"/>' +
        '<circle class="xj-handle" data-xj-handle="rotate" cx="0" cy="' + (-h / 2 - 26).toFixed(1) + '" r="' + hr + '"/>' +
        '<rect class="xj-handle" data-xj-handle="scale" x="' + (w / 2 - hs / 2).toFixed(1) + '" y="' + (h / 2 - hs / 2).toFixed(1) + '" width="' + hs + '" height="' + hs + '" rx="5"/>' +
        '</g>';
    }
    if (o.kind === 'pattern') {
      const w = (Number(o.width) || 60) + 8, h = (Number(o.height) || 60) + 8;
      const hr = 10, hs = 20;
      return '<g class="xj-sel" transform="translate(' + Number(o.x).toFixed(1) + ' ' + Number(o.y).toFixed(1) + ') rotate(' + Number(o.rotation || 0).toFixed(1) + ')">' +
        '<rect x="' + (-w / 2).toFixed(1) + '" y="' + (-h / 2).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="7"/>' +
        '<line x1="0" y1="' + (-h / 2).toFixed(1) + '" x2="0" y2="' + (-h / 2 - 22).toFixed(1) + '"/>' +
        '<circle class="xj-handle" data-xj-handle="rotate" cx="0" cy="' + (-h / 2 - 26).toFixed(1) + '" r="' + hr + '"/>' +
        '<rect class="xj-handle" data-xj-handle="scale" x="' + (w / 2 - hs / 2).toFixed(1) + '" y="' + (h / 2 - hs / 2).toFixed(1) + '" width="' + hs + '" height="' + hs + '" rx="5"/>' +
        '</g>';
    }
    if (o.kind === 'stroke' && o.bbox) {
      const b = o.bbox;
      return '<g class="xj-sel"><rect x="' + (b.x - 4).toFixed(1) + '" y="' + (b.y - 4).toFixed(1) + '" width="' + (b.w + 8).toFixed(1) + '" height="' + (b.h + 8).toFixed(1) + '" rx="7"/></g>';
    }
    return '';
  }
  /* 选中草稿对象后的编辑条：滑杆 + 步进微调、颜色点、改字 / 复制 / 置顶置底 / 删除 / 完成 */
  function selectedDraft() {
    return ui && ui.selectedId ? findDraft(ui.selectedId) : null;
  }
  function textColorId(o) {
    const val = o && o.color;
    for (let i = 0; i < COLORS.length; i++) if (COLORS[i].value === val) return COLORS[i].id;
    return 'snow';
  }
  function editRowHtml(prop, label, min, max, step, val, unit, stepDelta) {
    return '<div class="xj-editrow"><span>' + label + '</span>' +
      '<button type="button" class="xj-step" data-xjedit-step="' + prop + ':' + (-stepDelta) + '" aria-label="减少' + label + '">−</button>' +
      '<input type="range" data-xjedit-range="' + prop + '" data-unit="' + unit + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" aria-label="' + label + '">' +
      '<button type="button" class="xj-step" data-xjedit-step="' + prop + ':' + stepDelta + '" aria-label="增加' + label + '">＋</button>' +
      '<em data-xjedit-val="' + prop + '">' + val + unit + '</em></div>';
  }
  function editColorDotsHtml(o) {
    if (!o || o.kind !== 'text') return '';
    const active = textColorId(o);
    return '<div class="xj-editbar-colors" role="group" aria-label="文字颜色">' + COLORS.map(function (c) {
      return '<button type="button" data-xjedit-color="' + c.id + '"' + (c.id === active ? ' class="on"' : '') +
        ' style="--c:' + colorCss(c, curTheme()) + '" aria-label="' + esc(colorLabel(c, curTheme())) + '"><i></i></button>';
    }).join('') + '</div>';
  }
  function editBarHtml(o) {
    if (!o) return '';
    const title = o.kind === 'text' ? '文字' : (o.kind === 'pattern' ? '图案' : '笔画');
    let rows = '';
    if (o.kind === 'text') {
      const sc = Math.round(clampNum(o.scale, 1, 0.4, 4) * 100);
      rows += editRowHtml('size', '大小', 45, 300, 5, sc, '%', 5);
      rows += editRowHtml('rotate', '旋转', -180, 180, 1, Math.round(Number(o.rotation) || 0), '°', 5);
    } else if (o.kind === 'pattern') {
      rows += editRowHtml('size', '大小', 20, 240, 2, Math.round(Number(o.width) || 60), '', 4);
      rows += editRowHtml('rotate', '旋转', -180, 180, 1, Math.round(Number(o.rotation) || 0), '°', 5);
    } else if (o.kind === 'stroke') {
      rows += editRowHtml('width', '粗细', 1, 18, 0.5, Math.round((Number(o.strokeWidth) || 3.6) * 10) / 10, '', 0.5);
    }
    const acts = (o.kind === 'text' ? '<button type="button" data-xjedit="text">改字</button>' : '') +
      '<button type="button" data-xjedit="duplicate">复制</button>' +
      '<button type="button" data-xjedit="front">置顶</button>' +
      '<button type="button" data-xjedit="back">置底</button>' +
      '<button type="button" data-xjedit="delete" class="danger">删除</button>' +
      '<button type="button" data-xjedit="done" class="pri">完成</button>';
    return '<div class="xj-editbar-head"><b>编辑' + title + '</b>' + editColorDotsHtml(o) +
        '<button type="button" class="xj-editbar-fold" data-xjedit="fold">' + (ui && ui.editBarFold ? '展开' : '收起') + '</button></div>' +
      '<div class="xj-editbar-acts">' + acts + '</div>' +
      '<div class="xj-editbar-rows">' + rows + '</div>';
  }
  function syncEditBarValues(o) {
    const bar = appRoot && appRoot.querySelector('#xj-editbar');
    if (!bar || !o || bar.hidden || bar.getAttribute('data-oid') !== o.id) return;
    const set = function (prop, val, unit) {
      const inp = bar.querySelector('[data-xjedit-range="' + prop + '"]');
      const em = bar.querySelector('[data-xjedit-val="' + prop + '"]');
      if (inp) inp.value = String(val);
      if (em) em.textContent = String(val) + (unit || '');
    };
    if (o.kind === 'text') {
      set('size', Math.round(clampNum(o.scale, 1, 0.4, 4) * 100), '%');
      set('rotate', Math.round(Number(o.rotation) || 0), '°');
      const cid = textColorId(o);
      bar.querySelectorAll('[data-xjedit-color]').forEach(function (b) {
        b.classList.toggle('on', b.dataset.xjeditColor === cid);
      });
    } else if (o.kind === 'pattern') {
      set('size', Math.round(Number(o.width) || 60), '');
      set('rotate', Math.round(Number(o.rotation) || 0), '°');
    } else if (o.kind === 'stroke') {
      set('width', Math.round((Number(o.strokeWidth) || 3.6) * 10) / 10, '');
    }
  }
  function syncEditBar() {
    const bar = appRoot && appRoot.querySelector('#xj-editbar');
    if (!bar) return;
    const o = (ui && ui.screen === 'canvas' && ui.tool !== 'draw' && ui.selectedId) ? findDraft(ui.selectedId) : null;
    if (!o) {
      bar.hidden = true;
      bar.innerHTML = '';
      bar.classList.remove('folded');
      bar.removeAttribute('data-oid');
      bar.removeAttribute('data-kind');
      return;
    }
    if (bar.getAttribute('data-oid') !== o.id || bar.getAttribute('data-kind') !== o.kind) {
      ui.editBarFold = !!(typeof window !== 'undefined' && (window.innerHeight || 0) > 0 && (window.innerHeight || 0) <= 640);
      bar.innerHTML = editBarHtml(o);
      bar.setAttribute('data-oid', o.id);
      bar.setAttribute('data-kind', o.kind);
    }
    bar.classList.toggle('folded', !!ui.editBarFold);
    const foldBtn = bar.querySelector('[data-xjedit="fold"]');
    if (foldBtn) foldBtn.textContent = ui.editBarFold ? '展开' : '收起';
    bar.hidden = false;
    syncEditBarValues(o);
  }
  let lastCanvasSig = '';
  let liveStrokeEl = null, livePathEl = null;
  let ptrMap = null, moveRaf = 0, pendingMove = null;
  function canvasStateSig() {
    const ws = [];
    for (let i = 0; i < DATA.works.length; i++) {
      const w = DATA.works[i];
      if (w && w.canvasId === ui.canvasId) ws.push(w.id + ':' + (w.read ? 1 : 0) + ':' + (w.fav ? 1 : 0));
    }
    const ds = ui.draft.map(function (o) { return o && o.id; }).join(',');
    return [ui.canvasId, curTheme(), ws.join('|'), ds, ui.selectedId || '', ui.focusWorkId || '', ui.liveStroke ? 'L' : ''].join('#');
  }
  function layerWorks() {
    return DATA.works.filter(function (w) {
      return w && w.canvasId === ui.canvasId && w.id !== ui.editingWorkId;
    });
  }
  function updateCanvasHint() {
    const hint = appRoot && appRoot.querySelector('#xj-hint');
    if (hint) hint.hidden = !!(layerWorks().length || ui.draft.length || ui.liveStroke);
  }
  function refreshSelection() {
    if (!layerEl) return;
    const old = layerEl.querySelector('.xj-sel');
    if (old) old.remove();
    if (!ui.selectedId) return;
    const sel = findDraft(ui.selectedId);
    if (!sel) return;
    const html = renderSelection(sel);
    if (html) layerEl.insertAdjacentHTML('beforeend', html);
  }
  let paintToken = 0;
  function paintCanvas() {
    if (!layerEl) return;
    const token = ++paintToken;
    const works = layerWorks();
    /* 作品层与草稿层分开：作品多时（旧 iOS / 低配 >20 份、其它 >120 份）
       先画第一批，其余分帧追加，避免打开画布 / 撤销时一次把上百份 SVG 同步塞进 DOM */
    layerEl.innerHTML = '<g id="xj-works-layer"></g><g id="xj-draft-layer"></g>';
    const worksLayer = layerEl.querySelector('#xj-works-layer');
    const draftLayer = layerEl.querySelector('#xj-draft-layer');
    liveStrokeEl = null;
    livePathEl = null;
    const low = perfLite();
    const mid = perfMid();
    const chunkSize = mid ? 20 : 40;
    const first = mid ? Math.min(works.length, 20) : (works.length > 40 ? 32 : works.length);
    const appendWork = function (w) {
      if (!w || !worksLayer.isConnected) return;
      const animate = !!animIds[w.id] && !!DATA.settings.animOn && !low;
      try { worksLayer.insertAdjacentHTML('beforeend', renderWork(w, { animate: animate })); } catch (e) {}
      if (ui.focusWorkId === w.id) {
        const r = unionWorkRect(w);
        if (r) {
          draftLayer.insertAdjacentHTML('beforeend', '<rect class="xj-focus-rect" x="' + (r.x - 8).toFixed(1) + '" y="' + (r.y - 8).toFixed(1) + '" width="' + (r.w + 16).toFixed(1) + '" height="' + (r.h + 16).toFixed(1) + '" rx="10"/>');
        }
      }
      delete animIds[w.id];
    };
    for (let i = 0; i < first; i++) appendWork(works[i]);
    ui.draft.forEach(function (o) {
      const animate = !!animIds[o.id] && !!DATA.settings.animOn && !low;
      const html = safeRenderObject(o, { animate: animate, draft: true });
      if (html) draftLayer.insertAdjacentHTML('beforeend', html);
      delete animIds[o.id];
    });
    if (ui.liveStroke) {
      const liveHtml = safeRenderObject(ui.liveStroke, { animate: false, live: true });
      if (liveHtml) {
        draftLayer.insertAdjacentHTML('beforeend', liveHtml);
        liveStrokeEl = draftLayer.lastElementChild;
        livePathEl = liveStrokeEl ? liveStrokeEl.querySelector('path.xj-strk') : null;
      }
    }
    if (ui.selectedId) {
      const sel = findDraft(ui.selectedId);
      if (sel) {
        const sh = renderSelection(sel);
        if (sh) layerEl.insertAdjacentHTML('beforeend', sh);
      }
    }
    let idx = first;
    if (idx < works.length) {
      const more = function () {
        if (token !== paintToken || !layerEl || !worksLayer.isConnected) return;
        const end = Math.min(works.length, idx + chunkSize);
        for (; idx < end; idx++) appendWork(works[idx]);
        if (idx < works.length) setTimeout(more, 16);
      };
      setTimeout(more, 16);
    }
    lastCanvasSig = canvasStateSig();
    updateCanvasHint();
    syncOpButtons();
  }
  function draftElOf(id) {
    if (!layerEl || !id) return null;
    return layerEl.querySelector('[data-obj="' + String(id).replace(/"/g, '\\"') + '"]');
  }
  /* 只更新发生变化的草稿对象，不重建整层 SVG（旧设备上整层重建会逐帧重算所有滤镜） */
  function syncDraftEl(o, rerender) {
    if (!layerEl || !o) return;
    const el = draftElOf(o.id);
    if (!el) return;
    if (o.kind === 'stroke') {
      applyStrokeEl(el, o);
      return;
    }
    if (o.kind === 'text') {
      if (rerender) { el.outerHTML = renderObject(o, { animate: false, draft: true }); return; }
      const g = el.firstElementChild;
      if (g) g.setAttribute('transform', 'translate(' + Number(o.x).toFixed(1) + ' ' + Number(o.y).toFixed(1) + ') rotate(' + Number(o.rotation || 0).toFixed(1) + ')');
      return;
    }
    if (o.kind === 'pattern') {
      const pat = el.querySelector('.xj-pat');
      if (pat) {
        const w = Number(o.width) || 60, h = Number(o.height) || 60;
        pat.setAttribute('transform', 'translate(' + Number(o.x).toFixed(1) + ' ' + Number(o.y).toFixed(1) + ') rotate(' + Number(o.rotation || 0).toFixed(1) + ') scale(' + (w / 100).toFixed(3) + ' ' + (h / 100).toFixed(3) + ') translate(-50 -50)');
      }
    }
  }
  function syncOpButtons() {
    if (!appRoot) return;
    const u = appRoot.querySelector('[data-act="undo"]');
    const r = appRoot.querySelector('[data-act="redo"]');
    if (u) u.disabled = !ui.undo.length;
    if (r) r.disabled = !ui.redo.length;
  }

  /* ---------------- 画布交互 ---------------- */
  function mapPt(e) {
    const d = canvasDims(ui.canvasId);
    const W = d.w, HGT = d.h;
    try {
      const m = svgEl.getScreenCTM && svgEl.getScreenCTM();
      if (m && svgEl.createSVGPoint) {
        const p = svgEl.createSVGPoint();
        p.x = e.clientX; p.y = e.clientY;
        const q = p.matrixTransform(m.inverse());
        return { x: clamp(q.x, 0, W), y: clamp(q.y, 0, HGT) };
      }
    } catch (err) {}
    const r = svgEl.getBoundingClientRect();
    return {
      x: clamp((e.clientX - r.left) / Math.max(1, r.width) * W, 0, W),
      y: clamp((e.clientY - r.top) / Math.max(1, r.height) * HGT, 0, HGT)
    };
  }
  function mapPtFast(e) {
    if (ptrMap && ptrMap.rect && ptrMap.dims) {
      const r = ptrMap.rect, d = ptrMap.dims;
      return {
        x: clamp((e.clientX - r.left) / Math.max(1, r.width) * d.w, 0, d.w),
        y: clamp((e.clientY - r.top) / Math.max(1, r.height) * d.h, 0, d.h)
      };
    }
    return mapPt(e);
  }
  function rememberPtrMap() {
    try { ptrMap = { rect: svgEl.getBoundingClientRect(), dims: canvasDims(ui.canvasId) }; }
    catch (e) { ptrMap = null; }
  }
  function pushSnapshot(s) {
    if (s == null) s = snap();
    ui.undo.push(s);
    if (ui.undo.length > 80) ui.undo.shift();
    ui.redo = [];
    syncOpButtons();
  }
  function applyDraftSnapshot(s) {
    cancelEditSlide();
    try { ui.draft = JSON.parse(s); } catch (e) { ui.draft = []; }
    if (!Array.isArray(ui.draft)) ui.draft = [];
    ui.selectedId = null;
    ui.liveStroke = null;
    ui.editSlidePushed = false;
    paintCanvas();
    syncEditBar();
  }
  function strokePath(points) {
    if (!points || !points.length) return '';
    let d = 'M' + points[0][0].toFixed(1) + ' ' + points[0][1].toFixed(1);
    if (points.length === 1) d += ' L' + (points[0][0] + 0.1).toFixed(1) + ' ' + points[0][1].toFixed(1);
    else for (let i = 1; i < points.length; i++) d += ' L' + points[i][0].toFixed(1) + ' ' + points[i][1].toFixed(1);
    return d;
  }
  /* 每点宽度（压感 / 速度反推）存在 stroke.ws；旧笔画没有 ws 时按等宽渲染 */
  function hasStrokeWs(o) {
    return !!(o && Array.isArray(o.ws) && o.ws.length);
  }
  function strokeWidths(o) {
    const pts = (o && o.points) || [];
    const n = pts.length;
    const base = Number(o && o.strokeWidth) || 3.6;
    const raw = hasStrokeWs(o) ? o.ws : null;
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const v = raw ? Number(raw[i]) : base;
      out[i] = (isFinite(v) && v > 0) ? clamp(v, 0.8, 30) : base;
    }
    return out;
  }
  function strokeMaxWidth(o) {
    const base = Number(o && o.strokeWidth) || 3.6;
    if (!hasStrokeWs(o)) return base;
    let m = base;
    for (let i = 0; i < o.ws.length; i++) {
      const v = Number(o.ws[i]);
      if (isFinite(v) && v > m) m = v;
    }
    return m;
  }
  /* 变宽笔迹的填充轮廓（沿折线两侧取半宽，端点带圆头）；返回 d 与逐点有效宽度供雪粒复用 */
  function strokeGeom(o) {
    const pts = (o && o.points) || [];
    const n = pts.length;
    if (!n) return { d: '', ribbon: false };
    if (!hasStrokeWs(o)) return { d: o.pathData || strokePath(pts), ribbon: false };
    const ws = strokeWidths(o);
    const base = Number(o.strokeWidth) || 3.6;
    const cum = new Array(n);
    cum[0] = 0;
    for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const total = cum[n - 1];
    /* 起收笔收尖：按弧长把两端 36% 渐细，短笔画也留一点尖头而不是断头 */
    const tp = Math.min(total * 0.42, Math.max(7, base * 2.6));
    const ease = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
    const eff = new Array(n);
    for (let i = 0; i < n; i++) {
      let f = 1;
      if (total > 0.01 && tp > 0.01) {
        f = Math.min(0.36 + 0.64 * ease(cum[i] / tp), 0.36 + 0.64 * ease((total - cum[i]) / tp));
      }
      eff[i] = Math.max(0.7, ws[i] * f);
    }
    if (n === 1) {
      const r = eff[0] / 2, x = pts[0][0], y = pts[0][1];
      const d1 = 'M' + (x - r).toFixed(1) + ' ' + y.toFixed(1) +
        'A' + r.toFixed(1) + ' ' + r.toFixed(1) + ' 0 1 0 ' + (x + r).toFixed(1) + ' ' + y.toFixed(1) +
        'A' + r.toFixed(1) + ' ' + r.toFixed(1) + ' 0 1 0 ' + (x - r).toFixed(1) + ' ' + y.toFixed(1) + 'Z';
      return { d: d1, ribbon: true, eff: eff, cum: cum, total: total };
    }
    const nx = new Array(n), ny = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1];
      let len = Math.hypot(dx, dy);
      if (len < 1e-4 && i > 0) { dx = pts[i][0] - pts[i - 1][0]; dy = pts[i][1] - pts[i - 1][1]; len = Math.hypot(dx, dy); }
      if (len < 1e-4) { nx[i] = 0; ny[i] = 1; }
      else { nx[i] = -dy / len; ny[i] = dx / len; }
    }
    const L = new Array(n), R = new Array(n);
    for (let i = 0; i < n; i++) {
      const r = eff[i] / 2;
      L[i] = [pts[i][0] + nx[i] * r, pts[i][1] + ny[i] * r];
      R[i] = [pts[i][0] - nx[i] * r, pts[i][1] - ny[i] * r];
    }
    let d = 'M' + L[0][0].toFixed(1) + ' ' + L[0][1].toFixed(1);
    for (let i = 1; i < n; i++) d += 'L' + L[i][0].toFixed(1) + ' ' + L[i][1].toFixed(1);
    const rn = eff[n - 1] / 2;
    d += 'A' + rn.toFixed(1) + ' ' + rn.toFixed(1) + ' 0 0 0 ' + R[n - 1][0].toFixed(1) + ' ' + R[n - 1][1].toFixed(1);
    for (let i = n - 2; i >= 0; i--) d += 'L' + R[i][0].toFixed(1) + ' ' + R[i][1].toFixed(1);
    const r0 = eff[0] / 2;
    d += 'A' + r0.toFixed(1) + ' ' + r0.toFixed(1) + ' 0 0 0 ' + L[0][0].toFixed(1) + ' ' + L[0][1].toFixed(1) + 'Z';
    return { d: d, ribbon: true, eff: eff, cum: cum, total: total, nx: nx, ny: ny };
  }
  /* 沿笔迹两侧派生碎雪粒：只由 id 与几何决定，不落库，移动 / 重绘后位置跟着走 */
  function strokeCrumbsMarkup(o, geom) {
    if (!o || !o.points || o.points.length < 2) return '';
    const pts = o.points, n = pts.length;
    const g = geom || strokeGeom(o);
    if (!g || !g.ribbon || !g.cum || !g.eff) return '';
    const total = g.total || 0;
    if (total < 10) return '';
    let h = 2166136261;
    const seedStr = String(o.id || '') + '|' + n;
    for (let i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 16777619) >>> 0;
    h = h || 7;
    const rnd01 = function () {
      h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h >>>= 0;
      return h / 4294967296;
    };
    const maxN = 54;
    const gap = Math.max(5.5, total / maxN);
    let next = gap * (0.35 + rnd01() * 0.4);
    let side = 1;
    let out = '', count = 0;
    for (let i = 1; i < n && count < maxN; i++) {
      const c0 = g.cum[i - 1], c1 = g.cum[i];
      if (c1 <= next) continue;
      while (next <= c1 && count < maxN) {
        const t = (next - c0) / Math.max(0.001, c1 - c0);
        const x0 = pts[i - 1][0], y0 = pts[i - 1][1], x1 = pts[i][0], y1 = pts[i][1];
        const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        const dx = x1 - x0, dy = y1 - y0;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const r = (g.eff[i - 1] + (g.eff[i] - g.eff[i - 1]) * t) / 2;
        const off = r + 1 + rnd01() * (1.6 + r * 0.55);
        const sgn = rnd01() < 0.72 ? side : -side;
        const cx = x + nx * off * sgn + (rnd01() - 0.5) * 1.6;
        const cy = y + ny * off * sgn + (rnd01() - 0.5) * 1.6;
        const cr = 0.45 + rnd01() * (0.4 + r * 0.12);
        const white = rnd01() < 0.66;
        out += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + cr.toFixed(2) +
          '" fill="' + (white ? '#ffffff' : '#9db6c9') + '" opacity="' +
          (white ? (0.55 + rnd01() * 0.35) : (0.3 + rnd01() * 0.3)).toFixed(2) + '"/>';
        count++;
        next += gap * (0.65 + rnd01() * 0.8);
        side = -side;
      }
    }
    return out ? '<g class="xj-strk-crumbs" aria-hidden="true">' + out + '</g>' : '';
  }
  /* 画线过程 / 拖动 / 改粗细时只更新路径与雪粒，不重建整条 SVG */
  function applyStrokeEl(el, o) {
    if (!el || !o) return;
    const geom = strokeGeom(o);
    if (!geom.d) return;
    const list = el.querySelectorAll('[data-xj-geo]');
    for (let i = 0; i < list.length; i++) list[i].setAttribute('d', geom.d);
    if (!geom.ribbon) {
      const w = Number(o.strokeWidth || 3.6).toFixed(1);
      for (let i = 0; i < list.length; i++) list[i].setAttribute('stroke-width', w);
    }
    const crumbs = el.querySelector('.xj-strk-crumbs');
    if (crumbs) crumbs.innerHTML = strokeCrumbsMarkup(o, geom);
  }
  function finalizeStroke(s) {
    if (!s) return;
    if (!s.points || !s.points.length) s.points = [[s.x || 0, s.y || 0]];
    const base = Number(s.strokeWidth) || 3.6;
    if (Array.isArray(s.ws)) {
      if (s.ws.length > s.points.length) s.ws.length = s.points.length;
      while (s.ws.length < s.points.length) s.ws.push(base);
      for (let i = 0; i < s.ws.length; i++) {
        const v = Number(s.ws[i]);
        s.ws[i] = Math.round(clamp((isFinite(v) && v > 0) ? v : base, 1, 30) * 10) / 10;
      }
      if (!s.ws.length) delete s.ws;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    s.points.forEach(function (p) {
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    });
    const half = strokeMaxWidth(s) / 2 + 5;
    s.pathData = strokePath(s.points);
    s.bbox = {
      x: minX - half, y: minY - half,
      w: Math.max(4, maxX - minX + half * 2), h: Math.max(4, maxY - minY + half * 2)
    };
  }
  function pointNearStroke(o, pt, tol) {
    const pts = o.points || [];
    if (!pts.length) return false;
    const limit = (tol || 9) + strokeMaxWidth(o) / 2;
    if (pts.length === 1) return Math.hypot(pts[0][0] - pt.x, pts[0][1] - pt.y) <= limit;
    for (let i = 1; i < pts.length; i++) {
      const ax = pts[i - 1][0], ay = pts[i - 1][1], bx = pts[i][0], by = pts[i][1];
      const dx = bx - ax, dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      const t = clamp(((pt.x - ax) * dx + (pt.y - ay) * dy) / len2, 0, 1);
      const d = Math.hypot(pt.x - (ax + dx * t), pt.y - (ay + dy * t));
      if (d <= limit) return true;
    }
    return false;
  }
  function moveStrokeTo(orig, o, dx, dy) {
    const d = canvasDims(ui.canvasId);
    const W = d.w, HGT = d.h;
    const b = orig.bbox || { x: 0, y: 0, w: 0, h: 0 };
    dx = clamp(dx, -b.x + 2, W - (b.x + b.w) - 2);
    dy = clamp(dy, -b.y + 2, HGT - (b.y + b.h) - 2);
    o.points = (orig.points || []).map(function (p) { return [clamp(p[0] + dx, 0, W), clamp(p[1] + dy, 0, HGT)]; });
    finalizeStroke(o);
  }
  function bindCanvasPointer() {
    if (!svgEl) return;
    svgEl.addEventListener('pointerdown', onPointerDown);
    svgEl.addEventListener('pointermove', onPointerMove);
    svgEl.addEventListener('pointerup', onPointerUp);
    svgEl.addEventListener('pointercancel', onPointerUp);
  }
  function onPointerDown(e) {
    if (!svgEl) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelEditSlide();
    const pt = mapPt(e);
    rememberPtrMap();
    const handle = e.target.closest && e.target.closest('[data-xj-handle]');
    if (ui.tool !== 'draw') {
      if (handle) {
        const o = findDraft(ui.selectedId);
        if (o) {
          const orig = clone(o);
          ptr = {
            mode: handle.dataset.xjHandle, id: o.id, start: pt, orig: orig, before: snap(), pushed: false,
            startAngle: Math.atan2(pt.y - orig.y, pt.x - orig.x) * 180 / Math.PI,
            startDist: Math.max(1, Math.hypot(pt.x - orig.x, pt.y - orig.y))
          };
          try { svgEl.setPointerCapture(e.pointerId); } catch (err) {}
          e.preventDefault();
          return;
        }
      }
      const objEl = e.target.closest && e.target.closest('[data-obj][data-draft="1"]');
      if (objEl) {
        const o = findDraft(objEl.dataset.obj);
        if (o) {
          ui.selectedId = o.id;
          ui.editSlidePushed = false;
          ptr = { mode: 'move', id: o.id, start: pt, orig: clone(o), before: snap(), pushed: false };
          try { svgEl.setPointerCapture(e.pointerId); } catch (err) {}
          refreshSelection();
          syncEditBar();
          lastCanvasSig = canvasStateSig();
          e.preventDefault();
          return;
        }
      }
      if (ui.selectedId || ui.focusWorkId) {
        const hadFocus = !!ui.focusWorkId;
        ui.selectedId = null; ui.focusWorkId = null; ui.editSlidePushed = false;
        if (hadFocus) paintCanvas(); else { refreshSelection(); lastCanvasSig = canvasStateSig(); }
        syncEditBar();
      }
      return;
    }
    if (ui.eraser) {
      ptr = { mode: 'erase', before: snap(), pushed: false };
      eraseAt(pt, ptr);
      try { svgEl.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
      return;
    }
    pushSnapshot();
    const baseW = brushWidth(ui.brush);
    const nowT = (typeof e.timeStamp === 'number' && e.timeStamp > 0) ? e.timeStamp : (window.performance && performance.now ? performance.now() : Date.now());
    const stroke = {
      id: uid('o'), kind: 'stroke', points: [[pt.x, pt.y]],
      ws: [Math.round(baseW * 10) / 10],
      pathData: strokePath([[pt.x, pt.y]]), color: colorVal(ui.drawColor), strokeWidth: baseW,
      bbox: { x: pt.x, y: pt.y, w: baseW + 8, h: baseW + 8 }, decorations: []
    };
    ui.liveStroke = stroke;
    ptr = { mode: 'draw', lastT: nowT, wFactor: 1, pen: e.pointerType === 'pen' };
    try { svgEl.setPointerCapture(e.pointerId); } catch (err) {}
    /* 只在末尾挂一条临时描边（不带滤镜），落笔过程中不再重绘整层 */
    if (layerEl) {
      const markup = renderObject(stroke, { animate: false, live: true });
      const selEl = layerEl.querySelector('.xj-sel');
      if (selEl) { selEl.insertAdjacentHTML('beforebegin', markup); liveStrokeEl = selEl.previousElementSibling; }
      else { layerEl.insertAdjacentHTML('beforeend', markup); liveStrokeEl = layerEl.lastElementChild; }
      livePathEl = liveStrokeEl ? liveStrokeEl.querySelector('path.xj-strk') : null;
      updateCanvasHint();
    } else {
      paintCanvas();
    }
    e.preventDefault();
  }
  function eraseAt(pt, p) {
    let removed = false;
    const removedIds = [];
    for (let i = ui.draft.length - 1; i >= 0; i--) {
      const o = ui.draft[i];
      if (o.kind !== 'stroke') continue;
      if (pointNearStroke(o, pt, 9)) {
        if (!p.pushed) { pushSnapshot(p.before); p.pushed = true; }
        removedIds.push(o.id);
        ui.draft.splice(i, 1);
        removed = true;
      }
    }
    if (removed) {
      removedIds.forEach(function (id) {
        const el = draftElOf(id);
        if (el) el.remove();
      });
      ui.selectedId = null;
      ui.editSlidePushed = false;
      refreshSelection();
      syncEditBar();
      lastCanvasSig = canvasStateSig();
      updateCanvasHint();
    }
  }
  function processMove(e) {
    if (!ptr || !svgEl) return;
    const pt = mapPtFast(e);
    if (ptr.mode === 'draw') {
      const s = ui.liveStroke;
      if (!s) return;
      const last = s.points[s.points.length - 1];
      const dist = Math.hypot(pt.x - last[0], pt.y - last[1]);
      if (dist < 1.2) return;
      const baseW = Number(s.strokeWidth) || 3.6;
      let factor = 1;
      if (ptr.pen && typeof e.pressure === 'number' && isFinite(e.pressure)) {
        factor = 0.5 + clamp(e.pressure, 0, 1);
      } else {
        /* 慢 → 压得宽深，快 → 擦得细浅；按事件间隔算速度并平滑，避免宽度跳变 */
        const nowT = (typeof e.timeStamp === 'number' && e.timeStamp > 0) ? e.timeStamp : (window.performance && performance.now ? performance.now() : Date.now());
        const dt = Math.max(4, nowT - (ptr.lastT || nowT));
        ptr.lastT = nowT;
        const speed = dist / dt;
        const target = clamp(1.18 - speed * 0.42, 0.52, 1.16);
        ptr.wFactor = clamp((ptr.wFactor == null ? 1 : ptr.wFactor) * 0.72 + target * 0.28, 0.48, 1.25);
        factor = ptr.wFactor;
      }
      if (!Array.isArray(s.ws) || !s.ws.length) {
        s.ws = [];
        for (let i = 0; i < s.points.length; i++) s.ws.push(baseW);
      }
      s.points.push([pt.x, pt.y]);
      s.ws.push(Math.round(clamp(baseW * factor, 1, 30) * 10) / 10);
      /* 实时只更新变宽轮廓；bbox 与雪地压痕等松手后再统一算 */
      const seg = ' L' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1);
      s.pathData = (s.pathData || strokePath([[s.points[0][0], s.points[0][1]]])) + seg;
      if (liveStrokeEl) applyStrokeEl(liveStrokeEl, s);
      else if (livePathEl) livePathEl.setAttribute('d', s.pathData);
      return;
    }
    if (ptr.mode === 'erase') { eraseAt(pt, ptr); return; }
    const o = findDraft(ptr.id);
    if (!o) return;
    const curDims = canvasDims(ui.canvasId);
    const W = curDims.w, HGT = curDims.h;
    let changed = false, rerender = false;
    if (ptr.mode === 'move') {
      const dx = pt.x - ptr.start.x, dy = pt.y - ptr.start.y;
      if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
      if (o.kind === 'stroke') moveStrokeTo(ptr.orig, o, dx, dy);
      else {
        let nx = ptr.orig.x + dx, ny = ptr.orig.y + dy;
        const m = o.kind === 'text' ? textMetrics(o) : { w: o.width || 60, h: o.height || 60 };
        const ab = aabb(nx, ny, m.w, m.h, o.rotation);
        if (ab.x < 3) nx += 3 - ab.x;
        if (ab.y < 3) ny += 3 - ab.y;
        if (ab.x + ab.w > W - 3) nx -= ab.x + ab.w - (W - 3);
        if (ab.y + ab.h > HGT - 3) ny -= ab.y + ab.h - (HGT - 3);
        o.x = nx; o.y = ny;
      }
      changed = true;
    } else if (ptr.mode === 'scale') {
      const dist = Math.max(1, Math.hypot(pt.x - o.x, pt.y - o.y));
      const f = dist / ptr.startDist;
      if (o.kind === 'text') {
        o.scale = clamp((Number(ptr.orig.scale) || 1) * f, 0.45, 3);
        rerender = true;
      } else {
        o.width = clamp((ptr.orig.width || 60) * f, 28, 220);
        o.height = clamp((ptr.orig.height || 60) * f, 28, 220);
      }
      changed = true;
    } else if (ptr.mode === 'rotate') {
      const ang = Math.atan2(pt.y - o.y, pt.x - o.x) * 180 / Math.PI;
      let rot = (Number(ptr.orig.rotation) || 0) + ang - ptr.startAngle;
      while (rot > 180) rot -= 360;
      while (rot < -180) rot += 360;
      o.rotation = rot;
      changed = true;
    }
    if (changed) {
      fitObject(o);
      /* 兜底：对象太大被 fitObject 压小字号时，文字要重排而不是只改位移 */
      if (o.kind === 'text' && Math.abs(Number(o.scale || 1) - Number(ptr.orig.scale || 1)) > 1e-4) rerender = true;
      if (!ptr.pushed) { pushSnapshot(ptr.before); ptr.pushed = true; }
      syncDraftEl(o, rerender);
      refreshSelection();
      syncEditBarValues(o);
      lastCanvasSig = canvasStateSig();
    }
  }
  function onPointerMove(e) {
    if (!ptr || !svgEl) return;
    if (e.cancelable) { try { e.preventDefault(); } catch (err) {} }
    /* 画线 / 橡皮要保留每一个经过点，直接处理（只改一条 path 的 d 或删一个节点，开销很小）；
       拖动 / 缩放 / 旋转只关心最新位置，合并到 rAF 里更新 */
    if (ptr.mode === 'draw' || ptr.mode === 'erase') {
      processMove(e);
      return;
    }
    pendingMove = { clientX: e.clientX, clientY: e.clientY };
    if (moveRaf) return;
    moveRaf = requestAnimationFrame(function () {
      moveRaf = 0;
      const p = pendingMove;
      pendingMove = null;
      if (p && ptr) processMove(p);
    });
  }
  function flushPendingMove() {
    if (moveRaf) { cancelAnimationFrame(moveRaf); moveRaf = 0; }
    const p = pendingMove;
    pendingMove = null;
    if (p && ptr) processMove(p);
  }
  function onPointerUp() {
    if (!ptr) return;
    flushPendingMove();
    if (ptr && ptr.mode === 'draw' && ui.liveStroke) {
      const s = ui.liveStroke;
      finalizeStroke(s);
      ui.liveStroke = null;
      ui.draft.push(s);
      if (liveStrokeEl && liveStrokeEl.parentNode) {
        /* 松手时把临时描边换成带完整雪地效果的对象（只光栅化这一次） */
        liveStrokeEl.outerHTML = renderObject(s, { animate: false, draft: true });
      } else {
        paintCanvas();
      }
      liveStrokeEl = null; livePathEl = null;
      lastCanvasSig = canvasStateSig();
      updateCanvasHint();
    }
    ptr = null; ptrMap = null;
  }

  /* ---------------- 用户操作 ---------------- */
  function syncSheetFields(o) {
    if (!appRoot) return;
    const title = appRoot.querySelector('#xj-sheet-t');
    const ok = appRoot.querySelector('#xj-sheet-ok');
    const ta = appRoot.querySelector('#xj-text-input');
    const sizeWrap = appRoot.querySelector('[data-sheet-size]');
    const colorWrap = appRoot.querySelector('[data-sheet-color]');
    const th = curTheme();
    const board = T().board;
    if (o && o.kind === 'text') {
      if (title) title.textContent = '编辑文字';
      if (ok) ok.textContent = '保存修改';
      if (ta) ta.value = String(o.text || '');
      const wantSize = (o.size === 'small' || o.size === 'large') ? o.size : 'medium';
      if (sizeWrap) sizeWrap.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === wantSize); });
      let wantColor = 'snow';
      for (let i = 0; i < COLORS.length; i++) { if (COLORS[i].value === o.color) { wantColor = COLORS[i].id; break; } }
      if (colorWrap) {
        colorWrap.querySelectorAll('button').forEach(function (b) {
          b.classList.toggle('on', b.dataset.v === wantColor);
          const c = COLORS.filter(function (x) { return x.id === b.dataset.v; })[0];
          if (c) b.style.setProperty('--c', colorCss(c, th));
        });
      }
    } else {
      if (title) title.textContent = '写在' + board + '上';
      if (ok) ok.textContent = '写在' + board + '上';
      if (ta) ta.value = '';
      if (sizeWrap) sizeWrap.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === 'medium'); });
      if (colorWrap) colorWrap.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === 'snow'); });
    }
  }
  function openSheet(targetId) {
    const target = targetId ? findDraft(targetId) : null;
    ui.editingTextId = (target && target.kind === 'text') ? target.id : null;
    syncSheetFields(target || null);
    ui.sheetOpen = true;
    ui.boardOpen = false;
    if (appRoot) {
      const bm = appRoot.querySelector('#xj-board-sheet');
      if (bm) bm.hidden = true;
      const mask = appRoot.querySelector('#xj-sheet');
      if (mask) {
        mask.hidden = false;
        const ta = appRoot.querySelector('#xj-text-input');
        if (ta) setTimeout(function () { ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {} }, 30);
      }
    }
  }
  function closeSheet() {
    ui.sheetOpen = false;
    ui.editingTextId = null;
    const mask = appRoot && appRoot.querySelector('#xj-sheet');
    if (mask) mask.hidden = true;
  }
  function addUserText() {
    const ta = appRoot && appRoot.querySelector('#xj-text-input');
    const raw = ta ? String(ta.value || '').trim() : '';
    if (!raw) { H.toast('先写点什么吧'); if (ta) ta.focus(); return; }
    const text = raw.slice(0, 120);
    const sizeWrap = appRoot.querySelector('[data-sheet-size]');
    const colorWrap = appRoot.querySelector('[data-sheet-color]');
    const sizeBtn = sizeWrap && sizeWrap.querySelector('.on');
    const colorBtn = colorWrap && colorWrap.querySelector('.on');
    const size = sizeBtn ? sizeBtn.dataset.v : 'medium';
    const colorId = colorBtn ? colorBtn.dataset.v : 'snow';
    /* 改字：保留对象原来的位置、缩放与旋转，只更新文案 / 字号档 / 颜色 */
    if (ui.editingTextId) {
      const editO = findDraft(ui.editingTextId);
      if (editO && editO.kind === 'text') {
        pushSnapshot();
        editO.text = text;
        editO.size = size;
        editO.color = colorVal(colorId);
        fitObject(editO);
        closeSheet();
        syncDraftEl(editO, true);
        refreshSelection();
        syncEditBar();
        lastCanvasSig = canvasStateSig();
        updateCanvasHint();
        return;
      }
    }
    const d = canvasDims(ui.canvasId);
    const W = d.w, HGT = d.h;
    pushSnapshot();
    const o = {
      id: uid('o'), kind: 'text', text: text, source: 'user_input', cardId: '',
      x: W / 2, y: HGT / 2 - 10, size: size, scale: 1,
      rotation: rnd(-4, 4), style: 'snow', color: colorVal(colorId), decorations: []
    };
    const m = textMetrics(o);
    /* 先避开已有作品，落在空一点的地方 */
    const pos = findSpot(Math.min(m.w + 8, W - 16), Math.min(m.h + 8, HGT - 16), ui.canvasId);
    o.x = pos.x; o.y = pos.y;
    ui.draft.push(o);
    ui.selectedId = o.id;
    ui.editingTextId = null;
    ui.editSlidePushed = false;
    ui.tool = 'select';
    if (DATA.settings.animOn) animIds[o.id] = 1;
    if (ta) ta.value = '';
    closeSheet();
    /* 增量：只把新文字挂到画布末尾并更新选框，不重画已有作品 */
    if (layerEl) {
      const animate = !!animIds[o.id] && !!DATA.settings.animOn && !perfLite();
      const target = layerEl.querySelector('#xj-draft-layer') || layerEl;
      target.insertAdjacentHTML('beforeend', renderObject(o, { animate: animate, draft: true }));
      delete animIds[o.id];
      refreshSelection();
      syncEditBar();
      lastCanvasSig = canvasStateSig();
      updateCanvasHint();
    } else {
      paintCanvas();
      syncEditBar();
    }
  }
  /* 滑杆高频 input 合并到下一帧再改 DOM：低配机拖大小 / 旋转时不必每个事件都重绘整段文字 */
  function cancelEditSlide() {
    if (!ui) return;
    if (ui.editSlideRaf) { cancelAnimationFrame(ui.editSlideRaf); ui.editSlideRaf = 0; }
    ui.editSlidePending = null;
  }
  function scheduleEditSlide(prop, val) {
    if (!ui) return;
    ui.editSlidePending = { prop: prop, val: val, oid: ui.selectedId };
    if (ui.editSlideRaf) return;
    ui.editSlideRaf = requestAnimationFrame(function () {
      if (!ui) return;
      ui.editSlideRaf = 0;
      const p = ui.editSlidePending;
      ui.editSlidePending = null;
      if (!p || !ui.selectedId || ui.selectedId !== p.oid) return;
      applyEditSlider(p.prop, p.val);
    });
  }
  function flushEditSlide(val) {
    if (!ui) return;
    if (ui.editSlideRaf) { cancelAnimationFrame(ui.editSlideRaf); ui.editSlideRaf = 0; }
    const p = ui.editSlidePending;
    ui.editSlidePending = null;
    if (p && ui.selectedId && ui.selectedId === p.oid) applyEditSlider(p.prop, val != null ? val : p.val);
  }
  function deleteSelectedDraft() {
    const id = ui && ui.selectedId;
    if (!id) return false;
    const idx = ui.draft.findIndex(function (o) { return o && o.id === id; });
    if (idx < 0) { ui.selectedId = null; syncEditBar(); return false; }
    cancelEditSlide();
    pushSnapshot();
    ui.draft.splice(idx, 1);
    const el = draftElOf(id);
    if (el) el.remove();
    ui.selectedId = null;
    ui.editSlidePushed = false;
    refreshSelection();
    syncEditBar();
    lastCanvasSig = canvasStateSig();
    updateCanvasHint();
    H.toast('已删除选中的内容');
    return true;
  }
  function duplicateSelectedDraft() {
    const src = selectedDraft();
    if (!src) return false;
    cancelEditSlide();
    pushSnapshot();
    const d = canvasDims(ui.canvasId);
    const copy = clone(src);
    copy.id = uid('o');
    if (copy.kind === 'stroke') {
      const dx = 16, dy = 16;
      copy.points = (copy.points || []).map(function (p) {
        return [clamp(p[0] + dx, 0, d.w), clamp(p[1] + dy, 0, d.h)];
      });
      finalizeStroke(copy);
    } else {
      copy.x = Number(copy.x || 0) + 16;
      copy.y = Number(copy.y || 0) + 16;
      fitObject(copy, d);
    }
    ui.draft.push(copy);
    ui.selectedId = copy.id;
    ui.editSlidePushed = false;
    if (layerEl) {
      const target = layerEl.querySelector('#xj-draft-layer') || layerEl;
      target.insertAdjacentHTML('beforeend', renderObject(copy, { animate: false, draft: true }));
      refreshSelection();
    } else {
      paintCanvas();
    }
    syncEditBar();
    lastCanvasSig = canvasStateSig();
    updateCanvasHint();
    H.toast('已复制');
    return true;
  }
  function moveSelectedDraft(toFront) {
    const o = selectedDraft();
    if (!o) return false;
    const idx = ui.draft.indexOf(o);
    if (idx < 0) return false;
    const last = ui.draft.length - 1;
    if ((toFront && idx >= last) || (!toFront && idx <= 0)) return false;
    cancelEditSlide();
    pushSnapshot();
    ui.draft.splice(idx, 1);
    if (toFront) ui.draft.push(o); else ui.draft.unshift(o);
    paintCanvas();
    syncEditBar();
    lastCanvasSig = canvasStateSig();
    updateCanvasHint();
    H.toast(toFront ? '已置顶' : '已置底');
    return true;
  }
  function applyEditSlider(prop, rawVal) {
    const o = selectedDraft();
    if (!o) return;
    if (!ui.editSlidePushed) { pushSnapshot(); ui.editSlidePushed = true; }
    const v = Number(rawVal);
    if (!isFinite(v)) return;
    if (o.kind === 'text') {
      if (prop === 'size') o.scale = clamp(v / 100, 0.45, 3);
      else if (prop === 'rotate') o.rotation = v;
    } else if (o.kind === 'pattern') {
      if (prop === 'size') {
        const w0 = Math.max(1, Number(o.width) || 60), h0 = Math.max(1, Number(o.height) || 60);
        const ratio = h0 / w0;
        const nw = clamp(v, 20, 240);
        o.width = clamp(nw, 28, 220);
        o.height = clamp(nw * ratio, 28, 220);
      } else if (prop === 'rotate') o.rotation = v;
    } else if (o.kind === 'stroke') {
      if (prop === 'width') {
        const oldW = Number(o.strokeWidth) || 3.6;
        const nw = clamp(v, 1, 18);
        o.strokeWidth = nw;
        if (Array.isArray(o.ws) && o.ws.length) {
          const k = nw / oldW;
          o.ws = o.ws.map(function (x) {
            const n = Number(x);
            return (isFinite(n) && n > 0) ? Math.round(clamp(n * k, 0.8, 30) * 10) / 10 : nw;
          });
        }
        finalizeStroke(o);
      }
    }
    fitObject(o);
    if (o.kind === 'text') syncDraftEl(o, true);
    else syncDraftEl(o, false);
    refreshSelection();
    syncEditBarValues(o);
    lastCanvasSig = canvasStateSig();
    updateCanvasHint();
  }
  function saveDraft(send) {
    if (!ui.draft.length) {
      if (send) {
        /* 草稿为空时，「发送」尝试把这块雪地上最近一份未发送的用户作品发出去 */
        const unsent = DATA.works.filter(function (w) {
          return w.creator === 'user' && !w.sent && w.canvasId === ui.canvasId;
        }).sort(function (a, b) { return b.createdAt - a.createdAt; })[0];
        if (unsent) { sendSavedWork(unsent.id); return; }
      }
      H.toast(T().board + '上还没有新作品');
      return;
    }
    const objs = ui.draft.filter(function (o) { return o && (o.kind === 'text' || o.kind === 'stroke' || o.kind === 'pattern'); });
    if (!objs.length) { H.toast(T().board + '上还没有新作品'); return; }
    const curDims = canvasDims(ui.canvasId);
    objs.forEach(function (o) { fitObject(o, curDims); });
    const hasText = objs.some(function (o) { return o.kind === 'text'; });
    const hasDrawing = objs.some(function (o) { return o.kind === 'stroke' || o.kind === 'pattern'; });
    const type = hasText && hasDrawing ? 'mixed' : (hasText ? 'text' : 'drawing');
    const storedObjects = clone(objs).map(function (o) {
      /* 只保留数据结构字段，运行时字段不落库 */
      return {
        id: o.id, kind: o.kind,
        text: o.text, source: o.source || 'user_input', cardId: o.cardId || '',
        x: o.x, y: o.y, size: o.size, scale: o.scale, rotation: o.rotation, style: o.style || 'snow', color: o.color || LINE,
        points: o.points, ws: o.ws, pathData: o.pathData, strokeWidth: o.strokeWidth,
        assetId: o.assetId, width: o.width, height: o.height,
        decorations: o.decorations || [], aux: o.aux || []
      };
    });
    const editTarget = ui.editingWorkId ? findWork(ui.editingWorkId) : null;
    let work;
    if (editTarget) {
      editTarget.type = type;
      editTarget.canvasId = ui.canvasId;
      editTarget.cw = curDims.w;
      editTarget.ch = curDims.h;
      editTarget.objects = storedObjects;
      work = editTarget;
      if (send) {
        work.sent = true;
        DATA.messages.push({ id: uid('m'), workId: work.id, from: 'user', createdAt: Date.now(), read: true });
      }
    } else {
      work = {
        id: uid('w'), creator: 'user', type: type, createdAt: Date.now(),
        sent: !!send, read: true, canvasId: ui.canvasId, cw: curDims.w, ch: curDims.h,
        objects: storedObjects,
        fav: false, trigger: ''
      };
      DATA.works.push(work);
      if (send) DATA.messages.push({ id: uid('m'), workId: work.id, from: 'user', createdAt: work.createdAt, read: true });
    }
    if (!editTarget) trimSnowWorks();
    /* 我写了 / 回了作品：此前留在雪迹里的未读一并收掉，已阅已回复后不再亮未读 */
    const cleared = clearUnread();
    save(cleared ? ['works','messages','events'] : ['works','messages']);
    ui.draft = []; ui.undo = []; ui.redo = []; ui.selectedId = null; ui.liveStroke = null; ui.tool = 'select';
    ui.editingTextId = null; ui.editSlidePushed = false;
    ui.editingWorkId = null; ui.focusWorkId = null;
    H.toast(editTarget ? (send ? '已更新并发送给联系人' : '已更新' + T().work) : (send ? '已发送给联系人' : '已保存到' + T().work + '记录'));
    renderCanvasView();
    if (send) {
      queueReply(work.id);
      deliverWork(work, 'user', function (res) {
        const labels = toLabels(work);
        if (labels) H.toast((res && res.check ? '查岗 · 已发到 ' : '已发到 ') + labels);
      });
    }
    if (!editTarget) maybeSuggestNewCanvas();
  }
  function sendSavedWork(id) {
    const w = findWork(id);
    if (!w || w.creator !== 'user') return;
    if (w.sent) { H.toast('这份' + T().work + '已经发送过了'); return; }
    w.sent = true;
    DATA.messages.push({ id: uid('m'), workId: w.id, from: 'user', createdAt: Date.now(), read: true });
    const cleared = clearUnread();
    save(cleared ? ['messages','works','events'] : ['messages']);
    H.toast('已发送给联系人');
    if (ui.screen === 'records') renderApp();
    else if (appRoot && ui.screen === 'canvas') paintCanvas();
    queueReply(w.id);
    deliverWork(w, 'user', function (res) {
      const labels = toLabels(w);
      if (labels) H.toast((res && res.check ? '查岗 · 已发到 ' : '已发到 ') + labels);
    });
  }
  /* 新作品入库时最终已读态：入库前已被用户点开/回复过就保持已读，不再弹未读通知 */
  function settleWorkRead(alreadyRead, quiet) {
    const read = !!(alreadyRead || quiet);
    return { read: read, notify: !read };
  }
  /* 统一收未读：打开雪迹板块 / 打开雪地 / 我发送或保存作品时，把对应的联系人未读作品与消息标已读。
     scope.canvasId 只收当前雪地；不传收该联系人全部。只改内存并返回是否变化，由调用方落盘。 */
  function clearUnread(scope) {
    if (!DATA) return false;
    const canvasId = scope && scope.canvasId ? String(scope.canvasId) : '';
    const inScope = function (w) { return !!w && (!canvasId || w.canvasId === canvasId); };
    let changed = false;
    if (Array.isArray(DATA.messages)) DATA.messages.forEach(function (m) {
      if (!m || m.from !== 'contact') return;
      if (canvasId) {
        const w0 = findWork(m.workId);
        if (!w0 || w0.canvasId !== canvasId) return;
      }
      if (m.workId) userReadIds.add(String(m.workId));
      if (m.read) return;
      m.read = true; changed = true;
    });
    if (Array.isArray(DATA.works)) DATA.works.forEach(function (w) {
      if (!w || w.creator !== 'contact' || !inScope(w)) return;
      if (w.id) userReadIds.add(String(w.id));
      if (w.read) return;
      w.read = true; changed = true;
    });
    if (Array.isArray(DATA.events)) DATA.events.forEach(function (ev) {
      if (!ev || ev.status !== 'sent' || !ev.workId) return;
      const w = findWork(ev.workId);
      if (!w || w.creator !== 'contact' || !inScope(w)) return;
      ev.status = 'read'; changed = true;
    });
    return changed;
  }
  function markAllRead() {
    if (clearUnread()) save();
  }
  function markCanvasRead(canvasId) {
    if (!canvasId) return;
    if (clearUnread({ canvasId: canvasId })) save();
  }
  function markReadForWork(workId) {
    if (workId) userReadIds.add(String(workId));
    let changed = false;
    DATA.messages.forEach(function (m) {
      if (m.workId === workId && !m.read) { m.read = true; changed = true; }
    });
    const w = findWork(workId);
    if (w && w.creator === 'contact' && !w.read) { w.read = true; changed = true; }
    DATA.events.forEach(function (ev) {
      if (ev.workId === workId && ev.status === 'sent') { ev.status = 'read'; changed = true; }
    });
    if (changed) save();
  }
  function markMessageRead(m) {
    if (!m) return;
    if (m.workId) userReadIds.add(String(m.workId));
    if (m.read) return;
    m.read = true;
    const w = findWork(m.workId);
    if (w && w.creator === 'contact') w.read = true;
    const ev = DATA.events.filter(function (e) { return e.workId === m.workId && e.status === 'sent'; })[0];
    if (ev) ev.status = 'read';
    save();
  }
  function newCanvasId() {
    let id;
    do { id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
    while (DATA.canvases.some(function (c) { return c.id === id; }));
    return id;
  }
  function canvasHasWorks(canvasId) {
    return DATA.works.some(function (w) { return w.canvasId === canvasId; });
  }
  function pushCanvas(ratio, size) {
    const id = newCanvasId();
    const cur = canvasOf(DATA.currentCanvasId) || { ratio: '9:13', size: 'medium' };
    DATA.canvases.push({
      id: id, createdAt: Date.now(),
      ratio: normRatio(ratio != null ? ratio : cur.ratio),
      size: normSize(size != null ? size : cur.size)
    });
    DATA.currentCanvasId = id;
    return id;
  }
  function scaleCanvasObjects(objs, sx, sy) {
    const su = Math.sqrt(Math.max(0.01, sx * sy));
    (objs || []).forEach(function (o) {
      if (!o) return;
      if (o.kind === 'stroke') {
        o.points = (o.points || []).map(function (p) { return [p[0] * sx, p[1] * sy]; });
        o.strokeWidth = Math.max(1.2, (Number(o.strokeWidth) || 3.6) * su);
        if (Array.isArray(o.ws) && o.ws.length) {
          o.ws = o.ws.map(function (x) {
            const n = Number(x);
            return (isFinite(n) && n > 0) ? Math.round(Math.max(0.8, n * su) * 10) / 10 : Math.round(o.strokeWidth * 10) / 10;
          });
        }
        finalizeStroke(o);
      } else if (o.kind === 'text') {
        o.x = Number(o.x) * sx; o.y = Number(o.y) * sy;
        o.scale = clamp((Number(o.scale) || 1) * su, 0.4, 4);
      } else if (o.kind === 'pattern') {
        o.x = Number(o.x) * sx; o.y = Number(o.y) * sy;
        o.width = Math.max(16, (Number(o.width) || 60) * su);
        o.height = Math.max(16, (Number(o.height) || 60) * su);
        (o.aux || []).forEach(function (a) {
          if (!a) return;
          a.x = Number(a.x) * sx; a.y = Number(a.y) * sy;
          a.width = Math.max(12, (Number(a.width) || 36) * su);
          a.height = Math.max(12, (Number(a.height) || 36) * su);
        });
      }
      (o.decorations || []).forEach(function (d) {
        if (!d) return;
        d.x = Number(d.x) * sx; d.y = Number(d.y) * sy;
        d.size = Math.max(6, (Number(d.size) || 14) * su);
      });
    });
  }
  function setCanvasBoard(canvasId, patch) {
    const c = canvasOf(canvasId);
    if (!c) return;
    patch = patch || {};
    const oldRatio = normRatio(c.ratio);
    const newRatio = patch.ratio != null ? normRatio(patch.ratio) : oldRatio;
    const newSize = patch.size != null ? normSize(patch.size) : normSize(c.size);
    if (oldRatio !== newRatio) {
      const oldD = dimsFromRatio(oldRatio);
      const newD = dimsFromRatio(newRatio);
      const sx = newD.w / oldD.w, sy = newD.h / oldD.h;
      DATA.works.forEach(function (w) {
        if (w.canvasId !== canvasId) return;
        scaleCanvasObjects(w.objects, sx, sy);
        const oldW = Number(w.cw) > 0 ? Number(w.cw) : oldD.w;
        const oldH = Number(w.ch) > 0 ? Number(w.ch) : oldD.h;
        const ox = Number(w.ox) || 0, oy = Number(w.oy) || 0;
        const custom = Math.abs(oldW - oldD.w) > 0.5 || Math.abs(oldH - oldD.h) > 0.5 || ox !== 0 || oy !== 0;
        if (custom) {
          w.cw = Math.round(oldW * sx * 100) / 100;
          w.ch = Math.round(oldH * sy * 100) / 100;
          w.ox = Math.round(ox * sx * 100) / 100;
          w.oy = Math.round(oy * sy * 100) / 100;
        } else {
          w.cw = newD.w; w.ch = newD.h;
        }
      });
      if (ui && ui.canvasId === canvasId) {
        scaleCanvasObjects(ui.draft, sx, sy);
        ui.undo = []; ui.redo = [];
        if (ui.liveStroke) { ui.liveStroke = null; ptr = null; }
      }
      c.ratio = newRatio;
    }
    c.size = newSize;
    clearXjRenderCache();
    save();
    H.toast('画板已切换为 ' + ratioCfg(c.ratio).label + ' · ' + sizeCfg(c.size).label);
    if (ui && ui.screen === 'canvas') renderCanvasView(); else if (appRoot) renderApp();
  }
  /* 首页「新雪地写字 / 画画」：当前雪地有作品时新开空白雪地，旧作品保留；空雪地直接复用 */
  function openFreshCanvas(tool) {
    let cid = DATA.currentCanvasId;
    if (canvasHasWorks(cid)) { cid = pushCanvas(); save(); H.toast('已开启一块新' + T().board); }
    openCanvas(cid, tool ? { tool: tool } : {});
  }
  function switchCanvas(id) {
    const idx = DATA.canvases.findIndex(function (c) { return c.id === id; });
    if (idx < 0) return;
    if (DATA.currentCanvasId !== id) {
      DATA.currentCanvasId = id;
      save();
      H.toast('已切换到' + T().board + ' ' + (idx + 1));
    }
    openCanvas(id, {});
  }
  function removeEmptyCanvas(id) {
    const idx = DATA.canvases.findIndex(function (c) { return c.id === id; });
    if (idx < 0) return;
    if (DATA.canvases.length <= 1) { H.toast('至少保留一块' + T().board); return; }
    if (canvasHasWorks(id)) { H.toast('这块' + T().board + '还有作品，不能删除'); return; }
    const go = function () {
      DATA.canvases = DATA.canvases.filter(function (c) { return c.id !== id; });
      if (DATA.currentCanvasId === id) DATA.currentCanvasId = DATA.canvases[DATA.canvases.length - 1].id;
      if (ui.canvasId === id) ui.canvasId = DATA.currentCanvasId;
      save();
      H.toast('已删除空' + T().board);
      renderApp();
    };
    const ctxCid = dataCid;
    if (H.confirm) H.confirm('删除空' + T().board, '这块' + T().board + '还没有作品，确定删除吗？', '删除').then(function (ok) { if (ok && dataCid === ctxCid) go(); }, function () {});
    else go();
  }
  function maybeSuggestNewCanvas() {
    if (!H.confirm || !appRoot) return;
    const cid = ui.canvasId;
    if (ui.crowdAsked === cid) return;
    if (canvasDensity(cid) < 0.62) return;
    const ctxCid = dataCid;
    ui.crowdAsked = cid;
    H.confirm(T().board + '快满了', '这块' + T().board + '作品有点多，要新开一块' + T().board + '吗？旧作品会留在记录里。', '新开').then(function (ok) {
      if (!ok || dataCid !== ctxCid) return;
      const id = pushCanvas();
      save();
      ui.canvasId = id;
      ui.draft = []; ui.undo = []; ui.redo = []; ui.selectedId = null; ui.liveStroke = null;
      ui.focusWorkId = null; ui.editingWorkId = null; ui.tool = 'select'; ui.eraser = false; ui.sheetOpen = false; ui.boardOpen = false; ui.crowdAsked = '';
      H.toast('已开启一块新' + T().board);
      if (ui.screen === 'canvas') renderCanvasView(); else renderApp();
    }, function () {});
  }
  function openCanvas(canvasId, opts) {
    opts = opts || {};
    const cid = DATA.canvases.some(function (c) { return c.id === canvasId; }) ? canvasId : DATA.currentCanvasId;
    if (ui.canvasId !== cid) {
      ui.draft = []; ui.undo = []; ui.redo = []; ui.selectedId = null; ui.liveStroke = null;
      ui.crowdAsked = '';
    }
    ui.canvasId = cid;
    ui.canvasReturn = ui.screen === 'records' ? 'records' : (ui.screen === 'canvases' ? 'canvases' : 'home');
    ui.focusWorkId = null;
    ui.editingTextId = null;
    ui.editSlidePushed = false;
    ui.editingWorkId = null;
    ui.tool = opts.tool === 'draw' ? 'draw' : 'select';
    ui.eraser = false;
    ui.sheetOpen = opts.tool === 'text';
    ui.boardOpen = false;
    ui.screen = 'canvas';
    try { markCanvasRead(cid); } catch (e) {}
    renderApp();
  }
  function editSavedWork(id) {
    const w = findWork(id);
    if (!w) { H.toast('这份' + T().work + '已被清理'); return; }
    if (w.creator !== 'user') { H.toast('只能编辑自己的' + T().work); return; }
    cancelEditSlide();
    const c = canvasOf(w.canvasId);
    ui.canvasId = c ? w.canvasId : (canvasOf(DATA.currentCanvasId) ? DATA.currentCanvasId : (DATA.canvases[0] && DATA.canvases[0].id) || ui.canvasId);
    ui.canvasReturn = ui.screen === 'records' ? 'records' : (ui.screen === 'canvases' ? 'canvases' : (ui.screen === 'canvas' ? ui.canvasReturn : 'home'));
    ui.focusWorkId = null;
    ui.editingWorkId = w.id;
    const curC = canvasOf(ui.canvasId) || { ratio: '9:13', size: 'medium' };
    ui.draft = normDraftObjects({ ratio: curC.ratio, objects: clone(w.objects || []) });
    if (!ui.draft.length) {
      ui.editingWorkId = null;
      H.toast('这份' + T().work + '没有可编辑的内容');
      return;
    }
    ui.undo = []; ui.redo = []; ui.selectedId = null; ui.liveStroke = null;
    ui.editingTextId = null; ui.editSlidePushed = false; ui.editBarFold = false;
    ui.tool = 'select'; ui.sheetOpen = false; ui.boardOpen = false; ui.eraser = false;
    ui.screen = 'canvas';
    H.toast('已载入' + T().work + '，改完点「保存修改」');
    renderApp();
  }
  function openWork(id) {
    const w = findWork(id);
    if (!w) { H.toast('这份' + T().work + '已被清理'); return; }
    markReadForWork(w.id);
    cancelEditSlide();
    ui.canvasId = w.canvasId;
    ui.canvasReturn = ui.screen === 'records' ? 'records' : 'home';
    ui.focusWorkId = w.id;
    ui.editingWorkId = null;
    ui.draft = []; ui.undo = []; ui.redo = []; ui.selectedId = null; ui.liveStroke = null;
    ui.editingTextId = null; ui.editSlidePushed = false;
    ui.tool = 'select'; ui.sheetOpen = false; ui.boardOpen = false; ui.eraser = false;
    if (DATA.settings.animOn && w.creator === 'contact') animIds[w.id] = 1;
    ui.screen = 'canvas';
    renderApp();
  }
  function leaveCanvas() {
    const doLeave = function () {
      ui.screen = ui.canvasReturn === 'records' ? 'records' : (ui.canvasReturn === 'canvases' ? 'canvases' : 'home');
      ui.sheetOpen = false; ui.boardOpen = false; ui.draft = []; ui.undo = []; ui.redo = [];
      ui.selectedId = null; ui.liveStroke = null; ui.focusWorkId = null;
      ui.editingWorkId = null; ui.editingTextId = null; ui.editSlidePushed = false;
      renderApp();
    };
    const ctxCid = dataCid;
    if (ui.draft.length && H.confirm) {
      H.confirm('离开' + T().board, '还没保存的' + T().work + '不会保留，确定离开吗？', '离开').then(function (ok) { if (ok && dataCid === ctxCid) doLeave(); }, function () {});
    } else if (ui.draft.length) {
      doLeave();
    } else doLeave();
  }
  function createCanvasConfirm() {
    const create = function () {
      const id = pushCanvas();
      ui.canvasId = id;
      ui.draft = []; ui.undo = []; ui.redo = []; ui.selectedId = null; ui.liveStroke = null;
      ui.focusWorkId = null; ui.editingWorkId = null; ui.tool = 'select'; ui.eraser = false; ui.sheetOpen = false; ui.boardOpen = false;
      save();
      H.toast('已开启一块新' + T().board);
      if (ui.screen === 'canvas') renderCanvasView(); else renderApp();
    };
    const ctxCid = dataCid;
    if (ui.draft.length && H.confirm) {
      H.confirm('开启新' + T().board, '当前未保存的' + T().work + '不会保留，确定开启新' + T().board + '吗？', '开启').then(function (ok) { if (ok && dataCid === ctxCid) create(); }, function () {});
    } else create();
  }
  /* ---------------- 导出 / 存相册 ---------------- */
  function workSvgString(w, opts) {
    opts = opts || {};
    const lite = !!opts.lite;
    const defs = globalDefsMarkup().replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    const themeNow = normTheme(opts.theme || curTheme());
    const inkRef = themeNow === 'paper' ? 'url(#xjInkPaper)' : (themeNow === 'kraft' ? 'url(#xjInkKraft)' : (themeNow === 'night' ? 'url(#xjInkNight)' : 'url(#xjInk)'));
    const style = '<style>' +
      '.xj-line{fill:none;stroke:' + inkRef + ';stroke-width:3;stroke-linecap:round;stroke-linejoin:round}' +
      '.xj-strk{fill:none;stroke-linecap:round;stroke-linejoin:round;opacity:.96}' +
      '.xj-deco .xj-line{stroke-width:3.1}' +
      '.xj-txt{font-family:' + HAND_FONT + ';font-weight:400}' +
      '.xj-obj{overflow:visible}' +
      '</style>';
    const inner = (w.objects || []).map(function (o) { return renderObject(o, { animate: false, lite: lite, theme: themeNow }); }).join('');
    const ox = Number(w && w.ox) || 0, oy = Number(w && w.oy) || 0;
    const objs = (ox || oy) ? '<g transform="translate(' + (-ox).toFixed(1) + ' ' + (-oy).toFixed(1) + ')">' + inner + '</g>' : inner;
    const d = workDims(w);
    const px = opts.px || workPixelSize(w);
    return '<?xml version="1.0" encoding="UTF-8"?>' +
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + d.w + ' ' + d.h + '" width="' + px.w + '" height="' + px.h + '">' +
      defs + style + sceneMarkup(lite, {}, d, themeNow) + objs + '</svg>';
  }
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    try { a.click(); } catch (e) {}
    setTimeout(function () {
      try { a.remove(); } catch (e) {}
      try { URL.revokeObjectURL(url); } catch (e) {}
    }, 1200);
  }
  function exportWorkSvg(id) {
    const w = findWork(id);
    if (!w) { H.toast('这份' + T().work + '已被清理'); return; }
    const svg = workSvgString(w);
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'yanio-snow-' + w.id + '.svg');
    H.toast('已导出 SVG');
  }
  function workPngDataUrl(w, cb, opts) {
    opts = opts || {};
    /* 旧 iOS / 低配 + 流畅模式：生成 PNG（聊天发送 / 存相册 / 导出）也用轻量场景，
       跳过逐对象滤镜与重模糊，避免光栅化卡住主线程 */
    const svg = workSvgString(w, { lite: perfMid(), theme: opts.theme, px: opts.px });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = function () {
      try {
        const c = document.createElement('canvas');
        const px = opts.px || workPixelSize(w);
        c.width = px.w;
        c.height = px.h;
        const ctx = c.getContext('2d');
        if (!ctx) { URL.revokeObjectURL(url); cb(''); return; }
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const data = c.toDataURL('image/png');
        URL.revokeObjectURL(url);
        cb(data);
      } catch (e) {
        URL.revokeObjectURL(url);
        cb('');
      }
    };
    img.onerror = function () { URL.revokeObjectURL(url); cb(''); };
    img.src = url;
  }
  function exportWorkPng(id) {
    const w = findWork(id);
    if (!w) { H.toast('这份' + T().work + '已被清理'); return; }
    H.toast('正在生成 PNG…');
    workPngDataUrl(w, function (data) {
      if (!data) { H.toast('导出失败，请重试'); return; }
      const bin = atob(data.split(',')[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      downloadBlob(new Blob([arr], { type: 'image/png' }), 'yanio-snow-' + w.id + '.png');
      H.toast('已导出 PNG');
    });
  }
  function saveWorkToAlbum(id) {
    const w = findWork(id);
    if (!w) { H.toast('这份' + T().work + '已被清理'); return; }
    H.toast('正在存入桌面相册…');
    workPngDataUrl(w, function (data) {
      if (!data) { H.toast('保存失败，请重试'); return; }
      try {
        const M = window.Y && window.Y.store && window.Y.store.media;
        const src = (M && typeof M.hold === 'function') ? M.hold(data, 'snow') : data;
        const S = H.S;
        if (!Array.isArray(S.photos)) S.photos = [];
        S.photos.unshift({ id: uid('p'), src: src, cap: T().app + ' · ' + (TYPE_LABEL[w.type] || '作品'), cat: '', at: Date.now() });
        if (typeof H.save === 'function') H.save();
        H.toast('已存入桌面相册');
      } catch (e) {
        H.toast('保存失败，请重试');
      }
    });
  }
  function deleteWork(id) {
    const w = findWork(id);
    if (!w) return;
    const go = function () {
      DATA.works = DATA.works.filter(function (x) { return x.id !== id; });
      /* 连带清掉这份作品的消息，否则未读的旧消息会变成孤儿把桌面角标一直挂着 */
      DATA.messages = DATA.messages.filter(function (m) { return m.workId !== id; });
      save();
      H.toast('已删除这份' + T().work);
      renderApp({ keepScroll: true });
    };
    const ctxCid = dataCid;
    if (H.confirm) H.confirm('删除' + T().work, '只删除这份作品记录，不会清空整块画布。', '删除').then(function (ok) { if (ok && dataCid === ctxCid) go(); }, function () {});
    else go();
  }

  /* ---------------- 事件委托 ---------------- */
  /* 定时补扫 / 跨页写入触发的自动刷新先比对签名：数据没变就不重建整页（含全部预览 SVG） */
  let lastRenderSig = '';
  function appRenderSig() {
    const ws = DATA.works || [];
    const msgs = DATA.messages || [];
    let unread = 0, unreadW = 0;
    for (let i = 0; i < ws.length; i++) if (ws[i] && ws[i].creator === 'contact' && !ws[i].read) unreadW++;
    for (let i = 0; i < msgs.length; i++) if (msgs[i] && msgs[i].from === 'contact' && !msgs[i].read) unread++;
    const lastW = ws.length ? ws[ws.length - 1] : null;
    const lastM = msgs.length ? msgs[msgs.length - 1] : null;
    let recSig = '';
    try { recSig = JSON.stringify(ui.recState || {}); } catch (e) {}
    let setSig = '';
    try { setSig = JSON.stringify(DATA.settings || {}); } catch (e) {}
    return [ui.screen, ui.filter || '', ui.recCanvas || '', ui.recLimit || '', recSig, setSig,
      dataCid, curTheme(), (DATA.canvases || []).length, DATA.currentCanvasId || '',
      ws.length, unreadW, lastW ? (lastW.id + '|' + lastW.createdAt + '|' + (lastW.fav ? 1 : 0)) : '',
      msgs.length, unread, lastM ? (lastM.id + '|' + (lastM.read ? 1 : 0)) : '',
      (DATA.customCards || []).length].join('#');
  }
  function appOnScreen() {
    try {
      if (document.hidden) return false;
      const p = H.panel;
      if (p && p.hidden) return false;
      return !!(appRoot && appRoot.isConnected);
    } catch (e) { return false; }
  }
  function refreshIfVisible() {
    if (dataCid !== activeCid()) return;
    if (!appRoot || !appRoot.isConnected) return;
    if (ui.screen === 'canvas') {
      /* 正在看雪地时新到的联系人作品 / 回复一出现就算已阅，避免已阅已回复后角标还亮着；
         即使文字面板 / 选板面打开或手指正在画也照样收未读（只改数据不重绘画布） */
      try { if (appOnScreen()) markCanvasRead(ui.canvasId); } catch (e) {}
      if (!ptr && !ui.sheetOpen && !ui.boardOpen) {
        if (canvasStateSig() !== lastCanvasSig) paintCanvas();
      }
      else if (ui.boardOpen) renderCanvasView();
      return;
    }
    if (ui.screen === 'home' || ui.screen === 'records' || ui.screen === 'canvases') {
      const ae = document.activeElement;
      if (ae && appRoot.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return;
      if (appRenderSig() === lastRenderSig) return;
      renderApp({ keepScroll: true });
    }
  }
  function addCustomCard() {
    const input = appRoot && appRoot.querySelector('#xj-card-input');
    const text = input ? String(input.value || '').trim() : '';
    if (!text) { H.toast('先写一张字卡'); if (input) input.focus(); return; }
    if (text.length > DATA.settings.maxLen) { H.toast('超过字数上限（' + DATA.settings.maxLen + ' 字）'); return; }
    if (DATA.customCards.some(function (c) { return c.text === text; })) { H.toast('这张字卡已经有了'); return; }
    DATA.customCards.push({ id: uid('cc'), text: text, enabled: true });
    save();
    H.toast('已添加字卡');
    renderApp({ keepScroll: true });
    const next = appRoot && appRoot.querySelector('#xj-card-input');
    if (next) { try { next.focus({ preventScroll: true }); } catch (e) { try { next.focus(); } catch (err) {} } }
  }
  function bindRoot(root) {
    root.addEventListener('click', function (e) {
      const t = e.target;
      if (!t || !t.closest) return;
      let el;
      if ((el = t.closest('[data-xj-cid]'))) {
        if (switchContact(el.dataset.xjCid)) {
          DATA = loadFor(activeCid());
          ui = freshUI();
          try { markAllRead(); } catch (e) {}
          updateBadge();
          renderApp();
        }
        return;
      }
      if ((el = t.closest('[data-open-check]'))) {
        try { if (H && typeof H.openApp === 'function') H.openApp('checkin'); } catch (e) {}
        return;
      }
      if ((el = t.closest('[data-xjtab]'))) {
        ui.screen = el.dataset.xjtab;
        renderApp();
        return;
      }
      if ((el = t.closest('[data-open-records]'))) {
        ui.filter = el.dataset.openRecords || 'all';
        ui.recLimit = 20;
        ui.screen = 'records';
        renderApp();
        return;
      }
      if ((el = t.closest('[data-open-canvas]'))) {
        openCanvas(DATA.currentCanvasId, {});
        return;
      }
      if ((el = t.closest('[data-open-canvases]'))) {
        ui.screen = 'canvases';
        renderApp();
        return;
      }
      if ((el = t.closest('[data-canvases-back]'))) {
        ui.screen = 'home';
        renderApp();
        return;
      }
      if ((el = t.closest('[data-switch-canvas]'))) {
        switchCanvas(el.dataset.switchCanvas);
        return;
      }
      if ((el = t.closest('[data-del-canvas]'))) {
        removeEmptyCanvas(el.dataset.delCanvas);
        return;
      }
      if ((el = t.closest('[data-new-text]'))) {
        openCanvas(DATA.currentCanvasId, { tool: 'text' });
        return;
      }
      if ((el = t.closest('[data-new-draw]'))) {
        openCanvas(DATA.currentCanvasId, { tool: 'draw' });
        return;
      }
      if ((el = t.closest('[data-home-new-text]'))) {
        openFreshCanvas('text');
        return;
      }
      if ((el = t.closest('[data-home-new-draw]'))) {
        openFreshCanvas('draw');
        return;
      }
      if ((el = t.closest('[data-home-new]'))) {
        openFreshCanvas('');
        return;
      }
      if ((el = t.closest('[data-open-msg]'))) {
        const msg = DATA.messages.filter(function (m) { return m.id === el.dataset.openMsg; })[0];
        if (!msg) return;
        markMessageRead(msg);
        const w = findWork(msg.workId);
        if (w) openWork(w.id);
        else { H.toast('这份' + T().work + '已被清理'); renderApp({ keepScroll: true }); }
        return;
      }
      if ((el = t.closest('[data-rec-more]'))) {
        ui.recLimit = Math.max(20, Number(ui.recLimit) || 20) + 20;
        refreshRecordsList();
        return;
      }
      if ((el = t.closest('[data-open-work]'))) {
        openWork(el.dataset.openWork);
        return;
      }
      if ((el = t.closest('[data-edit-work]'))) {
        editSavedWork(el.dataset.editWork);
        return;
      }
      if ((el = t.closest('[data-edit-focus-work]'))) {
        if (ui.focusWorkId) editSavedWork(ui.focusWorkId);
        return;
      }
      if ((el = t.closest('[data-del-work]'))) {
        deleteWork(el.dataset.delWork);
        return;
      }
      if ((el = t.closest('[data-send-work]'))) {
        sendSavedWork(el.dataset.sendWork);
        return;
      }
      if ((el = t.closest('[data-fav-work]'))) {
        const w = findWork(el.dataset.favWork);
        if (w) { w.fav = !w.fav; save(); H.toast(w.fav ? '已收藏' : '已取消收藏'); renderApp({ keepScroll: true }); }
        return;
      }
      if ((el = t.closest('[data-export-svg]'))) {
        exportWorkSvg(el.dataset.exportSvg);
        return;
      }
      if ((el = t.closest('[data-export-png]'))) {
        exportWorkPng(el.dataset.exportPng);
        return;
      }
      if ((el = t.closest('[data-save-album]'))) {
        saveWorkToAlbum(el.dataset.saveAlbum);
        return;
      }
      if ((el = t.closest('[data-record-filter] button'))) {
        ui.filter = el.dataset.v || 'all';
        ui.recLimit = 20;
        renderApp();
        return;
      }
      if ((el = t.closest('#xj-rec-canvas'))) {
        if (!H.dropPick) return;
        const items = [{ value: '', label: '全部' + T().board }].concat(DATA.canvases.map(function (c, i) {
          const n = DATA.works.filter(function (w) { return w.canvasId === c.id; }).length;
          return { value: c.id, label: T().board + ' ' + (i + 1) + '（' + n + ' 份）' };
        }));
        H.dropPick({ anchor: el, items: items, current: ui.recCanvas || '' }).then(function (v) {
          if (v === null || (v || '') === (ui.recCanvas || '')) return;
          ui.recCanvas = v || '';
          const idx = DATA.canvases.findIndex(function (c) { return c.id === ui.recCanvas; });
          const lab = idx >= 0
            ? T().board + ' ' + (idx + 1) + '（' + DATA.works.filter(function (w) { return w.canvasId === ui.recCanvas; }).length + ' 份）'
            : '全部' + T().board;
          el.dataset.v = ui.recCanvas;
          const sp = el.querySelector('span');
          if (sp) sp.textContent = lab;
          refreshRecordsList();
        });
        return;
      }
      if ((el = t.closest('[data-xjartcat]'))) {
        const key = el.dataset.xjartcat;
        const art = artCfg();
        if (key && art.cats && key in art.cats) {
          art.cats[key] = art.cats[key] === false;
          save();
          syncSettingsUi();
        }
        return;
      }
      if ((el = t.closest('[data-xjtheme]'))) {
        setTheme(el.dataset.xjtheme);
        return;
      }
      if ((el = t.closest('[data-xjset]'))) {
        const key = el.dataset.xjset;
        const parts = key.split('.');
        let target = DATA.settings;
        let okPath = true;
        for (let i = 0; i < parts.length - 1; i++) {
          target = target[parts[i]];
          if (!target || typeof target !== 'object') { okPath = false; break; }
        }
        const last = parts[parts.length - 1];
        if (okPath && target && (last in target)) {
          target[last] = !target[last];
          save();
          syncSettingsUi();
        }
        return;
      }
      if ((el = t.closest('[data-add-card]'))) { addCustomCard(); return; }
      if ((el = t.closest('[data-toggle-card]'))) {
        const c = DATA.customCards.filter(function (x) { return x.id === el.dataset.toggleCard; })[0];
        if (c) { c.enabled = c.enabled === false; save(); renderApp({ keepScroll: true }); }
        return;
      }
      if ((el = t.closest('[data-del-card]'))) {
        DATA.customCards = DATA.customCards.filter(function (x) { return x.id !== el.dataset.delCard; });
        save();
        renderApp({ keepScroll: true });
        return;
      }
      if ((el = t.closest('[data-clear-canvas]'))) { createCanvasConfirm(); return; }
      if ((el = t.closest('[data-clear-records]'))) {
        const go = function () {
          DATA.works = [];
          DATA.messages = [];
          DATA.events = [];
          save();
          H.toast('作品记录已清理');
          renderApp({ keepScroll: true });
        };
        const ctxCid = dataCid;
        if (H.confirm) H.confirm('清理作品记录', '会清空所有' + T().work + '作品与消息记录，设置会保留。', '清理').then(function (ok) { if (ok && dataCid === ctxCid) go(); }, function () {});
        else go();
        return;
      }
      /* 画布 */
      if ((el = t.closest('[data-cv-back]'))) { leaveCanvas(); return; }
      if ((el = t.closest('[data-cv-new]'))) { createCanvasConfirm(); return; }
      if ((el = t.closest('[data-open-board]'))) { ui.boardOpen = true; ui.sheetOpen = false; renderCanvasView(); return; }
      if ((el = t.closest('[data-board-close]'))) { ui.boardOpen = false; renderCanvasView(); return; }
      if ((el = t.closest('[data-board-ratio] button'))) { setCanvasBoard(ui.canvasId, { ratio: el.dataset.v }); return; }
      if ((el = t.closest('[data-board-size] button'))) { setCanvasBoard(ui.canvasId, { size: el.dataset.v }); return; }
      if ((el = t.closest('[data-board-from-settings]'))) {
        openCanvas(DATA.currentCanvasId, {});
        ui.boardOpen = true;
        renderCanvasView();
        return;
      }
      if ((el = t.closest('[data-xjedit-step]'))) {
        const o = selectedDraft();
        if (!o) return;
        const parts = String(el.dataset.xjeditStep || '').split(':');
        const prop = parts[0];
        const delta = Number(parts[1]) || 0;
        let cur = 0, min = 0, max = 0;
        if (o.kind === 'text') {
          if (prop === 'size') { cur = Math.round(clampNum(o.scale, 1, 0.4, 4) * 100); min = 45; max = 300; }
          else if (prop === 'rotate') { cur = Math.round(Number(o.rotation) || 0); min = -180; max = 180; }
        } else if (o.kind === 'pattern') {
          if (prop === 'size') { cur = Math.round(Number(o.width) || 60); min = 20; max = 240; }
          else if (prop === 'rotate') { cur = Math.round(Number(o.rotation) || 0); min = -180; max = 180; }
        } else if (o.kind === 'stroke') {
          if (prop === 'width') { cur = Math.round((Number(o.strokeWidth) || 3.6) * 10) / 10; min = 1; max = 18; }
        }
        const next = Math.round(clamp(cur + delta, min, max) * 10) / 10;
        cancelEditSlide();
        ui.editSlidePushed = false;
        applyEditSlider(prop, next);
        ui.editSlidePushed = false;
        return;
      }
      if ((el = t.closest('[data-xjedit-color]'))) {
        const o = selectedDraft();
        if (!o || o.kind !== 'text') return;
        const cid = el.dataset.xjeditColor;
        const c = COLORS.filter(function (x) { return x.id === cid; })[0];
        if (!c || o.color === c.value) return;
        cancelEditSlide();
        pushSnapshot();
        o.color = c.value;
        syncDraftEl(o, true);
        refreshSelection();
        syncEditBarValues(o);
        lastCanvasSig = canvasStateSig();
        updateCanvasHint();
        ui.editSlidePushed = false;
        return;
      }
      if ((el = t.closest('[data-xjedit]'))) {
        const act = el.dataset.xjedit;
        if (act === 'done') {
          ui.selectedId = null; ui.editSlidePushed = false;
          refreshSelection(); syncEditBar(); lastCanvasSig = canvasStateSig();
        } else if (act === 'delete') {
          deleteSelectedDraft();
        } else if (act === 'duplicate') {
          duplicateSelectedDraft();
        } else if (act === 'front') {
          moveSelectedDraft(true);
        } else if (act === 'back') {
          moveSelectedDraft(false);
        } else if (act === 'fold') {
          ui.editBarFold = !ui.editBarFold;
          syncEditBar();
        } else if (act === 'text') {
          const o = selectedDraft();
          if (o && o.kind === 'text') openSheet(o.id);
        }
        return;
      }
      if ((el = t.closest('[data-act]'))) {
        const act = el.dataset.act;
        if (act === 'text') { ui.tool = 'select'; ui.selectedId = null; ui.editSlidePushed = false; refreshSelection(); syncEditBar(); openSheet(); return; }
        if (act === 'draw') {
          ui.tool = ui.tool === 'draw' ? 'select' : 'draw';
          if (ui.tool === 'select') ui.eraser = false;
          ui.selectedId = null;
          renderCanvasView();
          return;
        }
        if (act === 'undo') {
          if (!ui.undo.length) return;
          ui.redo.push(snap());
          const s = ui.undo.pop();
          applyDraftSnapshot(s);
          return;
        }
        if (act === 'redo') {
          if (!ui.redo.length) return;
          ui.undo.push(snap());
          const s = ui.redo.pop();
          applyDraftSnapshot(s);
          return;
        }
        if (act === 'clear') {
          if (!ui.draft.length) { H.toast('没有未保存的内容'); return; }
          const go = function () {
            ui.draft = []; ui.undo = []; ui.redo = []; ui.selectedId = null; ui.liveStroke = null;
            ui.editSlidePushed = false;
            paintCanvas();
            syncEditBar();
            H.toast('已清空未保存的内容');
          };
          const ctxCid = dataCid;
          if (H.confirm) H.confirm('清空未保存内容', '只清空这次还没保存的笔画和文字，已保存的作品不受影响。', '清空').then(function (ok) { if (ok && dataCid === ctxCid) go(); }, function () {});
          else go();
          return;
        }
        if (act === 'save') { saveDraft(false); return; }
        if (act === 'send') { saveDraft(true); return; }
        return;
      }
      if ((el = t.closest('[data-brush]'))) {
        ui.brush = Number(el.dataset.brush) || 4;
        ui.eraser = false;
        renderCanvasView();
        return;
      }
      if ((el = t.closest('[data-eraser]'))) {
        ui.eraser = !ui.eraser;
        ui.tool = 'draw';
        renderCanvasView();
        return;
      }
      if ((el = t.closest('[data-sheet-close]'))) { closeSheet(); return; }
      if ((el = t.closest('[data-sheet-ok]'))) { addUserText(); return; }
      if ((el = t.closest('[data-sheet-size] button'))) {
        const wrap = el.closest('[data-sheet-size]');
        wrap.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b === el); });
        return;
      }
      if ((el = t.closest('[data-sheet-color] button'))) {
        const wrap = el.closest('[data-sheet-color]');
        wrap.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b === el); });
        return;
      }
    });
    root.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.closest && e.target.closest('[data-xjedit-range]')) {
        cancelEditSlide();
        ui.editSlidePushed = false;
      }
    });
    root.addEventListener('input', function (e) {
      const range = e.target && e.target.closest ? e.target.closest('[data-xjedit-range]') : null;
      if (range) {
        scheduleEditSlide(range.dataset.xjeditRange, range.value);
        return;
      }
    });
    root.addEventListener('change', function (e) {
      const rangeEl = e.target && e.target.closest ? e.target.closest('[data-xjedit-range]') : null;
      if (rangeEl) {
        flushEditSlide(rangeEl.value);
        ui.editSlidePushed = false;
        return;
      }
      const artEl = e.target && e.target.closest ? e.target.closest('[data-xjartnum]') : null;
      if (artEl) {
        const art = artCfg();
        let av = Number(String(artEl.value || '').trim());
        if (!isFinite(av)) av = 40;
        av = Math.round(clamp(av, 0, 100));
        art.linePct = av;
        artEl.value = String(av);
        save();
        H.toast('已保存');
        syncSettingsUi();
        return;
      }
      const extUnitEl = e.target && e.target.closest ? e.target.closest('[data-xjextunit]') : null;
      if (extUnitEl) {
        if (!DATA.settings.ext) DATA.settings.ext = defaults().settings.ext;
        const ext = DATA.settings.ext;
        const next = timeUnitOf(extUnitEl.value);
        const oldUnit = timeUnitOf(ext.nudgeCoolUnit);
        if (next !== oldUnit) {
          ext.nudgeCool = timeConvert(ext.nudgeCool, oldUnit, next);
          ext.nudgeCoolUnit = next;
          save();
          H.toast('已保存');
        }
        syncSettingsUi();
        return;
      }
      const extEl = e.target && e.target.closest ? e.target.closest('[data-xjext]') : null;
      if (extEl) {
        if (!DATA.settings.ext) DATA.settings.ext = defaults().settings.ext;
        const key = extEl.dataset.xjext;
        const rawExt = String(extEl.value == null ? '' : extEl.value).trim();
        const defExt = defaults().settings.ext;
        let ev = rawExt === '' ? defExt[key] : Number(rawExt);
        if (!isFinite(ev)) ev = defExt[key];
        if (key === 'nudgeCool') ev = timeNorm(rawExt, DATA.settings.ext.nudgeCoolUnit, defExt.nudgeCool);
        else ev = Math.round(clamp(ev, 0, 100));
        DATA.settings.ext[key] = ev;
        extEl.value = String(ev);
        save();
        H.toast('已保存');
        return;
      }
      const numUnitEl = e.target && e.target.closest ? e.target.closest('[data-xjnumunit]') : null;
      if (numUnitEl) {
        const uk = numUnitEl.dataset.xjnumunit;
        const field = uk.replace(/Unit$/, '');
        const next = timeUnitOf(numUnitEl.value);
        const oldUnit = timeUnitOf(DATA.settings[uk]);
        if (next !== oldUnit) {
          DATA.settings[field] = timeConvert(DATA.settings[field], oldUnit, next);
          DATA.settings[uk] = next;
          save();
          H.toast('已保存');
        }
        syncSettingsUi();
        return;
      }
      const el = e.target && e.target.closest ? e.target.closest('[data-xjnum]') : null;
      if (!el) return;
      const key = el.dataset.xjnum;
      let v = Number(String(el.value || '').trim());
      const defMap = { maxLen: 40, activeCool: 45, replyCool: 10, activePct: 70, replyPct: 80 };
      if (!isFinite(v)) v = defMap[key] != null ? defMap[key] : 10;
      if (key === 'maxLen') v = Math.round(clamp(v, 2, 120));
      else if (key === 'activePct' || key === 'replyPct') v = Math.round(clamp(v, 0, 100));
      else if (key === 'activeCool' || key === 'replyCool') {
        const ukey = key + 'Unit';
        v = timeNorm(el.value, DATA.settings[ukey], defMap[key]);
      } else v = Math.round(clamp(v, 1, 1440));
      DATA.settings[key] = v;
      el.value = String(v);
      save();
      H.toast('已保存');
      syncSettingsUi();
    });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (ui.screen === 'canvas' && ui.selectedId && ui.tool !== 'draw') {
          const ae = document.activeElement;
          const tag = ae && ae.tagName ? String(ae.tagName).toLowerCase() : '';
          if (tag !== 'input' && tag !== 'textarea' && !(ae && ae.isContentEditable)) {
            e.preventDefault();
            deleteSelectedDraft();
            return;
          }
        }
      }
      if (e.key !== 'Enter') return;
      if (e.target && e.target.id === 'xj-card-input') {
        e.preventDefault();
        addCustomCard();
      } else if (e.target && e.target.id === 'xj-text-input') {
        if (!e.shiftKey) { e.preventDefault(); addUserText(); }
      }
    });
  }
  function renderApp(opts) {
    if (!appRoot) return;
    if (ui.screen === 'canvas') { renderCanvasView(); return; }
    let body = '';
    try {
      if (ui.screen === 'records') body = recordsHtml();
      else if (ui.screen === 'settings') body = settingsHtml();
      else if (ui.screen === 'canvases') body = canvasesHtml();
      else body = homeHtml();
    } catch (err) {
      /* 任何一份旧数据 / 坏对象都不该让整个雪迹变成「打开时出错了」 */
      try { console.error('[yanio] 雪迹渲染失败', err); } catch (e) {}
      const tf = (function () { try { return T(); } catch (e) { return BOARD_THEMES[0]; } })();
      body = '<div class="xj-home"><div class="xj-head"><span class="xj-kicker">' + esc(tf.kicker) + '</span><h2>' + esc(tf.app) + '</h2>' +
        '<p>这份' + esc(tf.app === '雪迹' ? '雪迹' : '画板') + '数据里有一项暂时没能显示，其余内容仍可继续使用；也可以刷新页面或到控制中心「数据」导出备份。</p></div></div>';
    }
    const un = unreadCount();
    const tn = T();
    const oldMain = opts && opts.keepScroll ? appRoot.querySelector('.xj-main') : null;
    const keepTop = oldMain ? oldMain.scrollTop : 0;
    lastRenderSig = appRenderSig();
    appRoot.innerHTML = '<div class="xj-main">' + contactBarHtml('xj-cid') + body + '</div>' +
      '<nav class="xj-nav" aria-label="' + esc(tn.app) + '导航">' +
        '<button type="button" data-xjtab="home"' + (ui.screen === 'home' || ui.screen === 'canvases' ? ' class="on"' : '') + '><i></i>' + esc(tn.board) + (un ? '<b class="xj-nav-dot"></b>' : '') + '</button>' +
        '<button type="button" data-xjtab="records"' + (ui.screen === 'records' ? ' class="on"' : '') + '><i></i>记录</button>' +
        '<button type="button" data-xjtab="settings"' + (ui.screen === 'settings' ? ' class="on"' : '') + '><i></i>设置</button>' +
      '</nav>';
    if (oldMain) {
      const nextMain = appRoot.querySelector('.xj-main');
      if (nextMain) nextMain.scrollTop = keepTop;
    }
    if (ui.screen === 'records' && RK.bind) {
      RK.bind(appRoot, { state: ui.recState, onChange: refreshRecordsList });
    }
    if (ui.screen === 'records') observeRecordThumbs();
  }
  /* 设置页原地同步：改数字/切开关不再重建整页，保留滚动、焦点和键盘 */
  function settingPath(path) {
    const parts = String(path || '').split('.');
    let t = DATA.settings;
    for (let i = 0; i < parts.length - 1; i++) {
      t = t && t[parts[i]];
      if (!t || typeof t !== 'object') return undefined;
    }
    return t ? t[parts[parts.length - 1]] : undefined;
  }
  function syncSettingsUi() {
    if (!appRoot || !ui || ui.screen !== 'settings') return;
    const st = DATA.settings;
    const ext = st.ext || {};
    const art = artCfg();
    appRoot.querySelectorAll('[data-xjnum]').forEach(function (i) {
      if (document.activeElement === i) return;
      const v = st[i.dataset.xjnum];
      if (v != null) i.value = String(v);
    });
    appRoot.querySelectorAll('[data-xjext]').forEach(function (i) {
      if (document.activeElement === i) return;
      const v = ext[i.dataset.xjext];
      if (v != null) i.value = String(v);
    });
    appRoot.querySelectorAll('[data-xjextunit]').forEach(function (sel) {
      const u = timeUnitOf(ext[sel.dataset.xjextunit]);
      if (sel.value !== u) sel.value = u;
      syncUnitSeg(sel);
    });
    appRoot.querySelectorAll('[data-xjnumunit]').forEach(function (sel) {
      const u = timeUnitOf(st[sel.dataset.xjnumunit]);
      if (sel.value !== u) sel.value = u;
      syncUnitSeg(sel);
    });
    appRoot.querySelectorAll('[data-xjartnum]').forEach(function (i) {
      if (document.activeElement === i) return;
      const v = art[i.dataset.xjartnum];
      if (v != null) i.value = String(v);
    });
    appRoot.querySelectorAll('[data-xjset]').forEach(function (b) {
      const on = !!settingPath(b.dataset.xjset);
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    appRoot.querySelectorAll('[data-xjartcat]').forEach(function (b) {
      const on = art.cats[b.dataset.xjartcat] !== false;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const counts = {};
    appRoot.querySelectorAll('[data-xjbind]').forEach(function (el) {
      const k = el.dataset.xjbind;
      let v;
      if (k === 'presetCount') v = libraryPresetCards(st.maxLen).length;
      else if (k === 'customCount') v = libraryCustomCards(st.maxLen).length;
      else if (k === 'snowCount') v = snowLibraryCards(st.maxLen).length;
      else if (k === 'poolCount') v = (counts.pool != null ? counts.pool : (counts.pool = poolCards().length));
      else if (k === 'activePct') v = st.activePct;
      else if (k === 'replyPct') v = st.replyPct;
      else if (k === 'linePct') v = art.linePct;
      if (v != null) el.textContent = String(v);
    });
  }

  /* ---------------- 入口 ---------------- */
  function syncThemeChrome() {
    try {
      let t = BOARD_THEMES[0];
      if (DATA && DATA.settings) t = BOARD_THEME_MAP[normTheme(DATA.settings.theme)] || t;
      else {
        const m = /"theme"\s*:\s*"([^"]+)"/.exec(readSnowRaw() || '');
        if (m && BOARD_THEME_MAP[m[1]]) t = BOARD_THEME_MAP[m[1]];
      }
      document.querySelectorAll('.app[data-app="xueji"], .dock-app[data-app="xueji"]').forEach(function (btn) {
        const nm = btn.querySelector('.app-name') || btn.querySelector('span');
        if (nm) nm.textContent = t.app;
        btn.setAttribute('aria-label', '打开' + t.app);
      });
      const mini = document.getElementById('p3-snow');
      if (mini) {
        const k = mini.querySelector('.p3-mini-kicker');
        if (k) k.textContent = t.app;
        mini.setAttribute('aria-label', '打开' + t.app);
      }
      const room = document.querySelector('.p3-room');
      if (room) room.textContent = '统计 · ' + t.app + ' · 问心 · 触碰';
      document.querySelectorAll('[data-home-page="2"]').forEach(function (b) {
        b.setAttribute('aria-label', '第三页（统计、' + t.app + '、问心、触碰）');
      });
      const panelEl = document.getElementById('panel');
      const pt = document.getElementById('panel-title');
      if (pt && panelEl && panelEl.dataset.app === 'xueji') pt.textContent = t.app;
    } catch (e) {}
  }
  function setTheme(id) {
    const th = normTheme(id);
    if (curTheme() === th) return;
    DATA.settings.theme = th;
    save();
    syncThemeChrome();
    if (ui && ui.screen === 'canvas') renderCanvasView();
    else if (appRoot) renderApp({ keepScroll: true });
    H.toast('已切换到「' + BOARD_THEME_MAP[th].name + '」主题');
  }
  function build(el) {
    dataCid = activeCid();
    try {
      DATA = loadFor(dataCid);
    } catch (err) {
      try { console.warn('[yanio] 雪迹数据解析失败，先用空画板打开', err); } catch (e) {}
      try { DATA = normalize(null); } catch (e2) { DATA = defaults(); }
    }
    el.innerHTML = globalDefsMarkup() + '<div class="pg-xueji xj-app" id="xj-root"></div>';
    appRoot = el.querySelector('#xj-root');
    ui = freshUI();
    ptr = null; svgEl = null; layerEl = null;
    bindRoot(appRoot);
    syncThemeChrome();
    /* 点开雪迹板块即视为看过当前联系人的未读作品 / 消息，清掉角标与记录里的未读 */
    try { markAllRead(); } catch (e) {}
    try { renderApp(); } catch (err) {
      try { console.error('[yanio] 雪迹打开渲染失败', err); } catch (e) {}
      try {
        appRoot.innerHTML = '<div class="xj-main"><div class="xj-home"><div class="xj-head"><h2>雪迹</h2>' +
          '<p>刚才没能渲染这份雪迹，请点返回后再试；数据仍在本地，可在控制中心「数据」导出备份。</p></div></div></div>';
      } catch (e2) {}
    }
    try { updateBadge(); } catch (e) {}
    setTimeout(function () { try { tickAllContacts(); } catch (e) {} }, 400);
  }
  H.register('xueji', { title: '雪迹', build: build });
  try { syncThemeChrome(); } catch (e) {}

  /* 聊天页快捷雪迹：聊天里的小画板（写字 / 涂鸦 / 选画板与字号）保存成雪迹作品并返回图片消息内容 */
  function workPixelSizeFor(dims, bsize) {
    const cs = sizeCfg(bsize);
    const k = Math.min(cs.px / Math.max(1, dims.w), 1600 / Math.max(1, dims.h));
    return { w: Math.max(1, Math.round(dims.w * k)), h: Math.max(1, Math.round(dims.h * k)) };
  }
  function quickColors(theme) {
    const th = normTheme(theme);
    return COLORS.map(function (c) {
      return { id: c.id, label: colorLabel(c, th), value: c.value, css: colorCss(c, th) };
    });
  }
  function quickPaintColor(color, theme) {
    return paintColor(color, theme);
  }
  function quickInfo(cid) {
    const cidArg = String(cid || activeCid() || 'ta');
    return withContactData(cidArg, function () {
      const canvases = Array.isArray(DATA.canvases) ? DATA.canvases : [];
      const c = canvasOf(DATA.currentCanvasId) || canvases[0] || { ratio: '9:13', size: 'medium' };
      const counts = {};
      (DATA.works || []).forEach(function (w) {
        if (w && w.canvasId) counts[w.canvasId] = (counts[w.canvasId] || 0) + 1;
      });
      return {
        canvasId: (c && c.id) ? String(c.id) : '',
        theme: curTheme(),
        ratio: normRatio(c.ratio),
        boardSize: normSize(c.size),
        canvases: canvases.map(function (cv) {
          return {
            id: cv.id,
            ratio: normRatio(cv.ratio),
            size: normSize(cv.size),
            ratioLabel: ratioCfg(cv.ratio).label,
            sizeLabel: sizeCfg(cv.size).label,
            works: counts[cv.id] || 0
          };
        }),
        themes: BOARD_THEMES.map(function (t) { return { id: t.id, name: t.name, note: t.note }; }),
        ratios: BOARD_RATIOS.map(function (r) { return { id: r.id, label: r.label, w: r.w, h: r.h }; }),
        sizes: BOARD_SIZES.map(function (sz) { return { id: sz.id, label: sz.label }; })
      };
    });
  }
  function normDraftObjects(draft) {
    const dims = dimsFromRatio(normRatio(draft && draft.ratio));
    const rawList = Array.isArray(draft && draft.objects) ? draft.objects : [];
    const out = [];
    rawList.forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      const o = clone(raw);
      if (o.kind === 'text') {
        const text = String(o.text == null ? '' : o.text).replace(/\r/g, '').trim();
        if (!text) return;
        o.id = o.id ? String(o.id) : uid('o');
        o.kind = 'text';
        o.text = text.slice(0, 120);
        o.source = o.source || 'user_input';
        o.cardId = o.cardId || '';
        o.size = (o.size === 'small' || o.size === 'large') ? o.size : 'medium';
        o.scale = clampNum(o.scale, 1, 0.4, 4);
        o.rotation = isFinite(Number(o.rotation)) ? Number(o.rotation) : 0;
        o.x = isFinite(Number(o.x)) ? Number(o.x) : dims.w / 2;
        o.y = isFinite(Number(o.y)) ? Number(o.y) : dims.h / 2;
        o.style = o.style || 'snow';
        o.color = o.color || LINE;
        o.decorations = Array.isArray(o.decorations) ? o.decorations : [];
        fitObject(o, dims);
        out.push(o);
      } else if (o.kind === 'stroke') {
        const pts = Array.isArray(o.points) ? o.points.filter(function (pt) {
          return Array.isArray(pt) && isFinite(Number(pt[0])) && isFinite(Number(pt[1]));
        }).map(function (pt) {
          return [clamp(Number(pt[0]), 0, dims.w), clamp(Number(pt[1]), 0, dims.h)];
        }) : [];
        if (!pts.length) return;
        o.id = o.id ? String(o.id) : uid('o');
        o.kind = 'stroke';
        o.points = pts;
        o.strokeWidth = clampNum(o.strokeWidth, 4.8, 1, 18);
        o.color = o.color || LINE;
        o.decorations = Array.isArray(o.decorations) ? o.decorations : [];
        finalizeStroke(o);
        out.push(o);
      } else if (o.kind === 'pattern') {
        o.id = o.id ? String(o.id) : uid('o');
        o.width = clampNum(o.width, 60, 20, 240);
        o.height = clampNum(o.height, 60, 20, 240);
        o.rotation = isFinite(Number(o.rotation)) ? Number(o.rotation) : 0;
        o.x = isFinite(Number(o.x)) ? Number(o.x) : dims.w / 2;
        o.y = isFinite(Number(o.y)) ? Number(o.y) : dims.h / 2;
        o.aux = Array.isArray(o.aux) ? o.aux : [];
        o.decorations = Array.isArray(o.decorations) ? o.decorations : [];
        fitObject(o, dims);
        out.push(o);
      }
    });
    return out;
  }
  function quickAddText(draft, opts) {
    opts = opts || {};
    draft = draft || {};
    const text = String(opts.text == null ? '' : opts.text).replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, 120);
    if (!text) return null;
    const dims = dimsFromRatio(normRatio(draft.ratio));
    const size = (opts.size === 'small' || opts.size === 'large') ? opts.size : 'medium';
    const color = opts.color || colorVal('snow');
    const prevTexts = (Array.isArray(draft.objects) ? draft.objects : []).filter(function (x) { return x && x.kind === 'text'; });
    const o = {
      id: uid('o'), kind: 'text', text: text, source: 'user_input', cardId: '',
      x: dims.w / 2, y: dims.h / 2, size: size, scale: 1,
      rotation: rnd(-4, 4), style: 'snow', color: color, decorations: []
    };
    const m = textMetrics(o);
    const maxW = Math.max(48, dims.w - 36);
    if (m.w > maxW) o.scale = Math.max(0.45, maxW / m.w);
    if (prevTexts.length) {
      const step = Math.min(Math.max(40, dims.h * 0.14), 86);
      const k = prevTexts.length;
      o.y = clamp(dims.h / 2 + ((k % 2) ? 1 : -1) * Math.ceil(k / 2) * step, 24, dims.h - 24);
    }
    if (opts.at && isFinite(Number(opts.at.x)) && isFinite(Number(opts.at.y))) {
      o.x = Number(opts.at.x);
      o.y = Number(opts.at.y);
    }
    fitObject(o, dims);
    return o;
  }
  function quickFitObjects(draft) {
    return normDraftObjects(draft);
  }
  function quickHitText(draft, x, y) {
    const list = Array.isArray(draft && draft.objects) ? draft.objects : [];
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i];
      if (!o || o.kind !== 'text') continue;
      const r = objRect(o);
      if (r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
    }
    return -1;
  }
  function quickPreviewSvg(draft) {
    draft = draft || {};
    const dims = dimsFromRatio(normRatio(draft.ratio));
    const th = normTheme(draft.theme);
    const lite = perfMid();
    const objs = normDraftObjects(draft);
    const defs = globalDefsMarkup().replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    const inkRef = th === 'paper' ? 'url(#xjInkPaper)' : (th === 'kraft' ? 'url(#xjInkKraft)' : (th === 'night' ? 'url(#xjInkNight)' : 'url(#xjInk)'));
    const style = '<style>' +
      '.cq-xj-svg .xj-line{fill:none;stroke:' + inkRef + ';stroke-width:3;stroke-linecap:round;stroke-linejoin:round}' +
      '.cq-xj-svg .xj-strk{fill:none;stroke-linecap:round;stroke-linejoin:round;opacity:.96}' +
      '.cq-xj-svg .xj-deco .xj-line{stroke-width:3.1}' +
      '.cq-xj-svg .xj-txt{font-family:' + HAND_FONT + ';font-weight:400}' +
      '.cq-xj-svg .xj-obj{overflow:visible}' +
      '</style>';
    const selId = draft.selectedId ? String(draft.selectedId) : '';
    const body = objs.map(function (o) {
      let html = '<g data-cq-oid="' + esc(o.id) + '">' + renderObject(o, { animate: false, lite: lite, theme: th }) + '</g>';
      if (selId && o.id === selId && o.kind === 'text') {
        const r = objRect(o);
        if (r) {
          html += '<rect class="cq-xj-selbox" x="' + (r.x - 4).toFixed(1) + '" y="' + (r.y - 4).toFixed(1) +
            '" width="' + (r.w + 8).toFixed(1) + '" height="' + (r.h + 8).toFixed(1) + '" rx="7"/>';
        }
      }
      return html;
    }).join('');
    return '<svg class="cq-xj-svg xj-theme-' + th + '" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + dims.w + ' ' + dims.h + '" width="' + dims.w + '" height="' + dims.h + '" preserveAspectRatio="xMidYMid meet" aria-label="雪迹画板">' +
      defs + style + sceneMarkup(lite, {}, dims, th) + body + '</svg>';
  }
  function quickPayload(input, cid, cb, opts) {
    opts = opts || {};
    const defer = !!opts.deferCommit;
    const isDraft = !!(input && typeof input === 'object');
    const cidArg = String(cid || activeCid() || 'ta');
    let work = null, cap = '', outOpts = null, commit = null;
    if (isDraft) {
      const theme = normTheme(input.theme);
      withContactData(cidArg, function () {
        const ratio = normRatio(input.ratio);
        const bsize = normSize(input.boardSize);
        const objs = normDraftObjects(input);
        if (!objs.length) return;
        const canvases = Array.isArray(DATA.canvases) ? DATA.canvases : [];
        const reqId = String(input.canvasId || '');
        const forceNew = reqId === '__new';
        let targetId = '';
        let createNew = forceNew;
        if (!forceNew && reqId) {
          const picked = canvases.filter(function (c) { return c && c.id === reqId; })[0];
          if (picked && normRatio(picked.ratio) === ratio && normSize(picked.size) === bsize) targetId = picked.id;
        }
        if (!createNew && !targetId) {
          const curId = String(DATA.currentCanvasId || '');
          const cur = canvases.filter(function (c) { return c && c.id === curId; })[0];
          if (cur && normRatio(cur.ratio) === ratio && normSize(cur.size) === bsize) targetId = cur.id;
          else {
            let match = null;
            for (let i = canvases.length - 1; i >= 0; i--) {
              const c = canvases[i];
              if (c && normRatio(c.ratio) === ratio && normSize(c.size) === bsize) { match = c; break; }
            }
            if (match) targetId = match.id; else createNew = true;
          }
        }
        const d = dimsFromRatio(ratio);
        const hasText = objs.some(function (o) { return o.kind === 'text'; });
        const hasDrawing = objs.some(function (o) { return o.kind === 'stroke' || o.kind === 'pattern'; });
        const type = hasText && hasDrawing ? 'mixed' : (hasText ? 'text' : 'drawing');
        const now = Date.now();
        work = {
          id: uid('w'), creator: 'user', type: type, createdAt: now,
          sent: true, read: true, canvasId: targetId || '', cw: d.w, ch: d.h,
          objects: objs.map(function (o) {
            return {
              id: o.id, kind: o.kind,
              text: o.text, source: o.source || 'user_input', cardId: o.cardId || '',
              x: o.x, y: o.y, size: o.size, scale: o.scale, rotation: o.rotation, style: o.style || 'snow', color: o.color || LINE,
              points: o.points, ws: o.ws, pathData: o.pathData, strokeWidth: o.strokeWidth,
              assetId: o.assetId, width: o.width, height: o.height,
              decorations: o.decorations || [], aux: o.aux || []
            };
          }),
          fav: false, trigger: ''
        };
        const texts = [];
        objs.forEach(function (o) {
          if (o.kind !== 'text') return;
          const t = String(o.text || '').replace(/\s+/g, ' ').trim();
          if (t && texts.indexOf(t) < 0) texts.push(t);
        });
        const thCfg = BOARD_THEME_MAP[theme] || BOARD_THEMES[0];
        cap = texts.join(' / ').slice(0, 60) || ('在' + thCfg.board + '上留了一份' + thCfg.work);
        outOpts = { theme: theme, px: workPixelSizeFor(d, bsize) };
        let committed = false;
        const commitWork = function () {
          if (committed) return true;
          let ok = false;
          withContactData(cidArg, function () {
            if (!Array.isArray(DATA.canvases) || !DATA.canvases.length) {
              DATA.canvases = [{ id: 'c1', createdAt: Date.now(), ratio: '9:13', size: 'medium' }];
            }
            if (DATA.settings) DATA.settings.theme = theme;
            let finalId = '';
            if (!forceNew && targetId) {
              const picked = canvasOf(targetId);
              if (picked && normRatio(picked.ratio) === ratio && normSize(picked.size) === bsize) finalId = picked.id;
            }
            if (!finalId && !forceNew) {
              let match = null;
              for (let i = DATA.canvases.length - 1; i >= 0; i--) {
                const c = DATA.canvases[i];
                if (c && normRatio(c.ratio) === ratio && normSize(c.size) === bsize) { match = c; break; }
              }
              if (match) finalId = match.id;
            }
            if (!finalId) {
              const nc = { id: newCanvasId(), createdAt: Date.now(), ratio: ratio, size: bsize };
              DATA.canvases.push(nc);
              finalId = nc.id;
            }
            if (DATA.currentCanvasId !== finalId) DATA.currentCanvasId = finalId;
            work.canvasId = finalId;
            DATA.works.push(work);
            trimSnowWorks();
            DATA.messages.push({ id: uid('m'), workId: work.id, from: 'user', createdAt: work.createdAt, read: true });
            save(['works', 'messages', 'canvases', 'settings']);
            committed = true;
            ok = true;
          });
          return ok;
        };
        commit = commitWork;
        if (!defer) commitWork();
      });
    } else {
      const text = String(input == null ? '' : input).replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!text) { if (cb) cb(null); return; }
      cap = text;
      withContactData(cidArg, function () {
        if (!Array.isArray(DATA.canvases) || !DATA.canvases.length) {
          DATA.canvases = [{ id: 'c1', createdAt: Date.now(), ratio: '9:13', size: 'medium' }];
        }
        let canvasId = DATA.currentCanvasId;
        if (!canvasOf(canvasId)) { canvasId = DATA.canvases[0].id; DATA.currentCanvasId = canvasId; }
        const d = canvasDims(canvasId);
        const o = {
          id: uid('o'), kind: 'text', text: text, source: 'user_input', cardId: '',
          x: d.w / 2, y: d.h / 2, size: 'medium', scale: 1,
          rotation: rnd(-4, 4), style: 'snow', color: colorVal('snow'), decorations: []
        };
        const m = textMetrics(o);
        const maxW = Math.max(48, d.w - 36);
        if (m.w > maxW) o.scale = Math.max(0.45, maxW / m.w);
        const now = Date.now();
        work = {
          id: uid('w'), creator: 'user', type: 'text', createdAt: now,
          sent: true, read: true, canvasId: canvasId, cw: d.w, ch: d.h,
          objects: [o], fav: false, trigger: ''
        };
        DATA.works.push(work);
        trimSnowWorks();
        DATA.messages.push({ id: uid('m'), workId: work.id, from: 'user', createdAt: now, read: true });
        save();
      });
      commit = function () { return true; };
    }
    if (!work) { if (cb) cb(null); return; }
    workImageDataUrl(work, function (dataUrl) {
      if (cb) cb(dataUrl ? { kind: 'image', src: dataUrl, text: cap, snow: 1 } : null, commit);
    }, outOpts);
  }

  window.YanioSnow = {
    openWork: function (id) { ensureData(); openWork(id); },
    openCanvas: function (id, opts) { H.openApp('xueji'); if (id) openCanvas(id, opts || {}); },
    quickPayload: quickPayload,
    quickInfo: quickInfo,
    quickPreview: quickPreviewSvg,
    quickAddText: quickAddText,
    quickFitObjects: quickFitObjects,
    quickHitText: quickHitText,
    quickColors: quickColors,
    quickPaintColor: quickPaintColor,
    data: function () { return ensureData(); },
    pool: function (cid) {
      const c = String(cid || '');
      if (c && c !== dataCid) return withContactData(c, function () { return poolCards(); });
      ensureData();
      return poolCards();
    },
    checkActive: function () { ensureData(); return activeTick(); },
    checkStart: checkStart,
    checkPending: checkPending,
    checkRecords: checkRecords
  };

  /* 启动：恢复未完成事件、检查主动创作、刷新角标 */
  function boot() {
    try { recoverEvents(); } catch (e) {}
    try { patchNotifyRoute(); } catch (e) {}
    setTimeout(function () { try { patchNotifyRoute(); } catch (e) {} }, 300);
    try { installCheckWatchers(); } catch (e) {}
    updateBadge();
    setTimeout(function () { try { tickAllContacts(); } catch (e) {} }, 2400);
    /* 可见时按原节奏；页面隐藏时降频，切回可见 / 聚焦时补扫 */
    setInterval(function () { if (!document.hidden) { try { tickAllContacts(); } catch (e) {} } }, 60000);
    setInterval(function () { if (document.hidden) { try { tickAllContacts(); } catch (e) {} } }, 120000);
    setInterval(function () { if (!document.hidden) updateBadge(); }, 5000);
    /* 查岗：启动补扫一次回复 / 追问；之后定时扫，避免错过跨 iframe 写入 */
    setTimeout(function () { try { scanAllChecks(); } catch (e) {} }, 1600);
    setInterval(function () { if (!document.hidden) { try { scanAllChecks(); } catch (e) {} } }, 20000);
    setInterval(function () { if (document.hidden) { try { scanAllChecks(); } catch (e) {} } }, 60000);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      updateBadge();
      try { scanAllChecks(); } catch (e) {}
    });
    window.addEventListener('storage', function (e) {
      if (e.key === 'yanio.chat.v1') {
        try { scanChecksSoon(); } catch (err) {}
        return;
      }
      if (e.key === 'yanio.contacts.v1') {
        dataCid = activeCid();
        DATA = loadFor(dataCid);
        if (ui) ui = freshUI();
        if (H.current === 'xueji' && H.panel && !H.panel.hidden) { try { markAllRead(); } catch (err) {} }
        updateBadge();
        syncThemeChrome();
        if (appRoot && appRoot.isConnected) refreshIfVisible();
        return;
      }
      if (e.key !== KEY || !e.newValue) return;
      try {
        const prevTheme = DATA && DATA.settings ? DATA.settings.theme : '';
        dataCid = activeCid();
        DATA = loadFor(dataCid);
        updateBadge();
        syncThemeChrome();
        const nextTheme = DATA && DATA.settings ? DATA.settings.theme : '';
        if (prevTheme !== nextTheme && ui) {
          /* 别的标签页换了画板主题：当前画布背景/标题跟着换，而不是只重画笔迹 */
          if (ui.screen === 'canvas') renderCanvasView();
          else if (appRoot && appRoot.isConnected) renderApp({ keepScroll: true });
        } else if (appRoot && appRoot.isConnected) refreshIfVisible();
      } catch (err) {}
    });
    window.addEventListener('yanio:contact-switched', function () {
      dataCid = activeCid();
      DATA = loadFor(dataCid);
      if (ui) ui = freshUI();
      updateBadge();
      syncThemeChrome();
      if (appRoot && appRoot.isConnected) refreshIfVisible();
    });
    window.addEventListener('focus', function () {
      updateBadge();
      try { scanAllChecks(); } catch (e) {}
      try { tickAllContacts(); } catch (e) {}
    });
  }
  /* 低配 + 流畅模式：先让首屏出来，雪迹存档解析 / 恢复事件 / 角标与补扫推迟到空闲时段；
     期间点开雪迹、外部接口或快捷面板会立即按需解析。高配 / 关闭流畅模式保持原启动节奏。 */
  try {
    window.addEventListener('yanio:perf-changed', function () {
      _perfTier = null;
      try {
        document.documentElement.classList.toggle('perf-lite', perfLite());
        document.documentElement.classList.toggle('perf-mid', perfMid());
      } catch (e) {}
      clearXjRenderCache();
      if (!appRoot || !appRoot.isConnected || !ui) return;
      if (ui.screen === 'canvas') renderCanvasView();
      else renderApp({ keepScroll: true });
    });
  } catch (e) {}
  try {
    if (perfMid()) setTimeout(function () { try { boot(); } catch (e) {} }, 1500);
    else boot();
  } catch (e) { boot(); }
})();
