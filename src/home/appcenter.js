/* yanio · 桌面第二页：应用中心
   - 真正卸载 / 重新下载桌面功能：卸载后图标、底栏与相关小组件隐藏，
     打开入口被拦截，联系人侧的主动触发也会按 Home.appInstalled(id) 暂停；
   - 不删除应用数据，重新下载回来即可继续使用；
   - 安装状态存 yanio.appcenter.v1（removed.<appId>.{at}）。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const esc = H.esc;
  const KEY = 'yanio.appcenter.v1';

  /* 应用目录：与桌面 icon / 底栏 / 小组件里出现的功能一一对应 */
  const CATALOG = [
    { id: 'chat', name: '聊天', icon: 'i-chat', sec: 'p1', desc: '和联系人发消息、红包、语音与收藏' },
    { id: 'moments', name: 'xchat', icon: 'i-moments', sec: 'p1', desc: '黑X 风格动态、私信与通知' },
    { id: 'qchat', name: 'qchat', icon: 'i-qchat', sec: 'p1', desc: 'QQ 风格聊天、空间动态与红包' },
    { id: 'vchat', name: 'vchat', icon: 'i-vchat', sec: 'p1', desc: '微信风格聊天、朋友圈、红包礼物' },
    { id: 'camera', name: '相机', icon: 'i-camera', sec: 'p1', desc: '拍照与合照贴纸' },
    { id: 'browser', name: '浏览器', icon: 'i-browser', sec: 'p1', desc: '站内浏览器与一起看视频' },
    { id: 'music', name: '音乐', icon: 'i-music', sec: 'p1', desc: '网易云曲库、一起听与私信' },
    { id: 'tchat', name: 'tchat', icon: 'i-tchat', sec: 'p1', desc: '字卡聊天的浅蓝灰气泡样式，共用联系人和消息' },

    { id: 'appcenter', name: '应用中心', icon: 'i-appcenter', sec: 'p2', desc: '卸载与重新下载桌面功能', lock: true },
    { id: 'contacts', name: '联系人', icon: 'i-contacts', sec: 'p2', desc: '通讯录、名片与话费管理' },
    { id: 'checkin', name: '被查岗', icon: 'i-checkin', sec: 'p2', desc: '查岗、偷拿手机与换状态设置' },
    { id: 'phone', name: '查手机', icon: 'i-phone', sec: 'p2', desc: 'TA 的手机、相册与聊天草稿' },
    { id: 'compass', name: '指南针', icon: 'i-compass', sec: 'p2', desc: 'TA 的方位感知与磁北罗盘' },
    { id: 'mailbox', name: '信箱', icon: 'i-mailbox', sec: 'p2', desc: '纸白封信、收件与联系人来信' },
    { id: 'reading', name: '阅读', icon: 'i-reading', sec: 'p2', desc: '本地书库、阅读进度与一起看' },
    { id: 'calendar', name: '日历', icon: 'i-calendar', sec: 'p2', desc: '月历、日程与纪念日' },

    { id: 'divine', name: '占卜', icon: 'i-divine', sec: 'p3', desc: '抽一张塔罗或雷诺曼，只看牌面意思' },
    { id: 'data', name: '统计', icon: 'i-data', sec: 'p3', desc: '相处天数、消息与互动统计' },
    { id: 'favorites', name: '收藏', icon: 'i-star', sec: 'p3', desc: '聊天、动态与信件收藏' },
    { id: 'gift', name: '商城', icon: 'i-gift', sec: 'p3', desc: '商城、手作礼物与礼物册' },
    { id: 'weather', name: '天气', icon: 'i-weather', sec: 'p3', desc: '实时天气、逐时与 7 日预报' },
    { id: 'xueji', name: '雪迹', icon: 'i-xueji', sec: 'p3', desc: '雪地画板、主题画板与作品外发' },
    { id: 'wenxin', name: '问心', icon: 'i-wenxin', sec: 'p3', desc: '互动问答、投票与接龙' },
    { id: 'touch', name: '触碰', icon: 'i-touch', sec: 'p3', desc: '触碰动作、留言卡与回应' },

    { id: 'maze', name: '迷宫', icon: 'i-maze', sec: 'p4', desc: '和联系人合作找路逃出' },
    { id: 'ddz', name: '斗地主', icon: 'i-ddz', sec: 'p4', desc: '纸白牌桌、欢乐豆与战绩' },
    { id: 'monopoly', name: '大富翁', icon: 'i-monopoly', sec: 'p4', desc: '掷骰买地、随机事件与拍卖' },
    { id: 'flychess', name: '飞行棋', icon: 'i-flychess', sec: 'p4', desc: '四方飞机、撞回与聊天战报' },
    { id: 'merge', name: '合成', icon: 'i-merge', sec: 'p4', desc: '拖动合成水果，合出大西瓜' },
    { id: 'g2048', name: '2048', icon: 'i-2048', sec: 'p4', desc: '滑动合并数字，冲击 2048' },
    { id: 'pop', name: '消灭星星', icon: 'i-pop', sec: 'p4', desc: '连片消除，闯关得分' },
    { id: 'link', name: '连连看', icon: 'i-link', sec: 'p4', desc: '同牌两折内连线配对' },


    { id: 'calls', name: '通话', icon: 'i-call', sec: 'dock', desc: '语音视频通话与模拟话费' },
    { id: 'sms', name: '短信', icon: 'i-sms', sec: 'dock', desc: 'iMessage 风格短信与贴纸' },
    { id: 'cards', name: '字卡库', icon: 'i-cards', sec: 'dock', desc: '字卡、素材与回复语料' },
    { id: 'settings', name: '回复设置', icon: 'i-settings', sec: 'dock', desc: '回复、主动、动态与聊天框权限' },

    { id: 'heartbeat', name: '心跳', icon: 'i-heartbeat', sec: 'extra', desc: 'TA 的实时心率、峰值与曲线' }
  ];
  const BY_ID = {};
  CATALOG.forEach(function (a) { BY_ID[a.id] = a; });

  const SECTIONS = [
    { id: 'p1', name: '第一页' },
    { id: 'p2', name: '第二页' },
    { id: 'p3', name: '第三页' },
    { id: 'p4', name: '第四页' },
    { id: 'dock', name: '底栏' },
    { id: 'extra', name: '桌面小组件' }
  ];

  /* 与某个应用绑定的桌面小组件：应用卸载后一并不再显示 */
  const DEPENDENT = {
    heartbeat: ['#p3-heart'],
    xueji: ['#p3-snow', '[data-p34-open="xueji"]'],
    moments: ['#p2-xprof'],
    music: ['#p2-music'],
    mailbox: ['#p4-mail'],
    ddz: ['[data-p34-open="ddz"]'],
    monopoly: ['[data-p34-open="monopoly"]'],
    flychess: ['[data-p34-open="flychess"]']
  };
  /* 装修里自选、点了要打开对应应用的小组件：随应用一起隐藏 */
  const CW_DEPENDENT = {
    compass: 'compass',
    heart: 'heartbeat',
    reading: 'reading'
  };

  let ST = { v: 1, removed: {} };
  let rootEl = null;
  let ui = { q: '', filter: 'all' };

  function read() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    const out = { v: 1, removed: {} };
    if (raw && typeof raw === 'object' && raw.removed && typeof raw.removed === 'object') {
      Object.keys(raw.removed).forEach(function (id) {
        if (!BY_ID[id] || BY_ID[id].lock) return;
        const row = raw.removed[id];
        out.removed[id] = { at: Number(row && row.at) || Date.now() };
      });
    }
    return out;
  }
  function write() {
    try {
      localStorage.setItem(KEY, JSON.stringify(ST));
      try { window.dispatchEvent(new CustomEvent('yanio-state-write', { detail: { key: KEY } })); } catch (e) {}
      return true;
    } catch (e) { return false; }
  }
  ST = read();

  function installed(id) {
    id = String(id || '');
    if (!id) return true;
    if (id === 'appcenter') return true;
    return !ST.removed[id];
  }
  function appName(id) {
    const a = BY_ID[String(id || '')];
    return a ? a.name : String(id || '应用');
  }
  function toast(msg) {
    try { if (typeof H.toast === 'function') H.toast(msg); } catch (e) {}
  }

  /* 桌面 DOM：图标、底栏、绑定小组件统一显示 / 隐藏 */
  function mark(el, off) {
    if (!el) return;
    if (off) {
      if (el.getAttribute('data-uninstalled') !== '1') el.setAttribute('data-uninstalled', '1');
    } else if (el.hasAttribute('data-uninstalled')) {
      el.removeAttribute('data-uninstalled');
    }
  }
  function applyDom() {
    document.querySelectorAll('#apps [data-app], #dock [data-app]').forEach(function (el) {
      const id = String(el.getAttribute('data-app') || '');
      if (!id || !BY_ID[id]) return;
      mark(el, !installed(id));
    });
    Object.keys(DEPENDENT).forEach(function (id) {
      const off = !installed(id);
      DEPENDENT[id].forEach(function (sel) {
        document.querySelectorAll(sel).forEach(function (el) { mark(el, off); });
      });
    });
    /* 装修自选小组件（指南针 / 心跳 / 阅读）：对应应用卸载后一并收起，组内全空就收起整组 */
    Object.keys(CW_DEPENDENT).forEach(function (type) {
      const off = !installed(CW_DEPENDENT[type]);
      document.querySelectorAll('.cw-card.cw-type-' + type).forEach(function (el) { mark(el, off); });
    });
    document.querySelectorAll('.cw-host').forEach(function (host) {
      const cards = host.querySelectorAll('.cw-card');
      if (!cards.length) { mark(host, false); return; }
      let anyOn = false;
      cards.forEach(function (c) { if (c.getAttribute('data-uninstalled') !== '1') anyOn = true; });
      mark(host, !anyOn);
    });
    /* 整组小组件都卸载时收起整张卡，不留空壳；只留一张时改成单列铺满 */
    const p3w = document.querySelector('.p3-widgets');
    if (p3w) {
      const p3On = (installed('heartbeat') ? 1 : 0) + (installed('xueji') ? 1 : 0);
      mark(p3w, p3On === 0);
      if (p3On === 1) p3w.setAttribute('data-single', '1'); else p3w.removeAttribute('data-single');
    }
  }

  function notify(id, on, all) {
    try { window.dispatchEvent(new CustomEvent('yanio:apps-changed', { detail: { id: id || '', installed: on !== false, all: !!all } })); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('yanio:badges')); } catch (e) {}
  }
  function setInstalled(id, on) {
    id = String(id || '');
    const app = BY_ID[id];
    if (!app || app.lock) return false;
    if (on) delete ST.removed[id];
    else ST.removed[id] = { at: Date.now() };
    ST.v = 1;
    write();
    applyDom();
    if (!on) {
      /* 正在看它 / 正开着它的 iframe 视图时一并退回桌面 */
      try { if (H.current === id) H.closePanel(); } catch (e) {}
      try {
        /* 音乐在退出面板后会继续播：卸载时停掉，免得只剩后台声音没有入口 */
        if (id === 'music' && window.YanioMusic && typeof window.YanioMusic.toggle === 'function' &&
            typeof window.YanioMusic.state === 'function' && window.YanioMusic.state().playing) {
          window.YanioMusic.toggle();
        }
      } catch (e) {}
      try {
        /* 卸载「通话」或通话来源应用时，一并收掉全屏来电页 / 独立挂机小框 */
        const cc = window.YanioChatCall;
        if (cc && typeof cc.end === 'function') {
          const live = typeof cc.active === 'function' ? cc.active() : null;
          const src = live && (live.app === 'dm' ? 'moments' : live.app);
          if (id === 'calls' || (live && src === id)) cc.end();
        }
      } catch (e) {}
      try {
        if (id === 'chat') {
          const vc = document.getElementById('view-chat');
          if (vc && !vc.hidden && window.YanioShell && typeof window.YanioShell.home === 'function') window.YanioShell.home();
        }
        if (id === 'phone') {
          const vp = document.getElementById('view-phone');
          if (vp && !vp.hidden && window.YanioShell && typeof window.YanioShell.home === 'function') window.YanioShell.home();
        }
      } catch (e) {}
    }
    notify(id, on, false);
    return true;
  }

  /* ---------------- 应用中心面板 ---------------- */
  function paintList() {
    if (!rootEl) return;
    const box = rootEl.querySelector('#ap-list');
    if (!box) return;
    const q = String(ui.q || '').trim().toLowerCase();
    const f = ui.filter;
    const hit = function (a) {
      const off = !installed(a.id);
      if (f === 'on' && off) return false;
      if (f === 'off' && !off) return false;
      if (!q) return true;
      return (a.name + ' ' + a.desc + ' ' + a.id).toLowerCase().indexOf(q) >= 0;
    };
    let html = '';
    let total = 0;
    SECTIONS.forEach(function (sec) {
      const list = CATALOG.filter(function (a) { return a.sec === sec.id && hit(a); });
      if (!list.length) return;
      total += list.length;
      html += '<section class="ap-sec"><h4 class="ap-sec-t">' + esc(sec.name) + '<span>' + list.length + '</span></h4><div class="ap-grid">' +
        list.map(function (a) {
          const off = !installed(a.id);
          const locked = !!a.lock;
          return '<article class="ap-item' + (off ? ' is-off' : '') + '" data-ap-id="' + esc(a.id) + '">' +
            '<span class="ap-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#' + esc(a.icon) + '"/></svg></span>' +
            '<span class="ap-main"><b>' + esc(a.name) + '</b><em>' + esc(a.desc) + '</em></span>' +
            '<span class="ap-side">' +
              (locked ? '<span class="ap-lock">系统保留</span>' : off
                ? '<button type="button" class="ap-btn dl" data-ap-act="install" data-ap-id="' + esc(a.id) + '" aria-label="重新下载' + esc(a.name) + '">下载</button>'
                : '<button type="button" class="ap-btn un" data-ap-act="uninstall" data-ap-id="' + esc(a.id) + '" aria-label="卸载' + esc(a.name) + '">卸载</button>') +
            '</span>' +
          '</article>';
        }).join('') + '</div></section>';
    });
    box.innerHTML = total ? html : '<div class="ap-empty"><b>没有找到匹配的应用</b><span>换个关键词，或切回「全部」看看。</span></div>';
  }
  function paint() {
    if (!rootEl) return;
    const removedN = Object.keys(ST.removed).length;
    const onN = CATALOG.filter(function (a) { return installed(a.id); }).length;
    rootEl.innerHTML =
      H.hero('APP CENTER · 应用中心', '应用中心',
        '卸载不需要的功能。卸载后桌面与底栏不再显示，无法打开，联系人也不会再触发；应用数据会保留，重新下载就能回来。') +
      '<div class="ap-bar">' +
        '<div class="ap-count"><b>' + onN + '</b><span>已安装</span><em>' + removedN + ' 个已卸载</em></div>' +
        (removedN ? '<button type="button" class="ap-restore" data-ap-act="restore">全部恢复</button>' : '') +
      '</div>' +
      '<div class="ap-tools">' +
        '<input class="ap-search" id="ap-q" type="search" maxlength="24" placeholder="搜索应用名称或功能" autocomplete="off" aria-label="搜索应用" value="' + esc(ui.q) + '">' +
        '<div class="ap-filters" role="group" aria-label="筛选应用">' +
          [['all', '全部'], ['on', '已安装'], ['off', '可下载']].map(function (x) {
            return '<button type="button" class="ap-filter' + (ui.filter === x[0] ? ' on' : '') + '" data-ap-filter="' + x[0] + '" aria-pressed="' + (ui.filter === x[0] ? 'true' : 'false') + '">' + x[1] + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="ap-list" id="ap-list"></div>';
    paintList();
  }
  function ask(title, text, ok) {
    if (typeof H.confirm === 'function') return H.confirm(title, text, ok || '确定');
    return Promise.resolve(window.confirm(title + '\n\n' + text));
  }
  function bind(root) {
    ui.q = '';
    ui.filter = 'all';
    root.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'ap-app';
    root.appendChild(wrap);
    rootEl = wrap;
    paint();
    wrap.onclick = function (e) {
      const t = e.target.closest ? e.target.closest('[data-ap-act],[data-ap-filter]') : null;
      if (!t) return;
      const flt = t.getAttribute('data-ap-filter');
      if (flt) {
        ui.filter = flt;
        wrap.querySelectorAll('[data-ap-filter]').forEach(function (b) {
          const on = b === t;
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        paintList();
        return;
      }
      const act = t.getAttribute('data-ap-act');
      const id = t.getAttribute('data-ap-id') || '';
      if (act === 'uninstall') {
        const app = BY_ID[id];
        if (!app || app.lock) return;
        ask('卸载「' + app.name + '」？', '卸载后桌面图标、底栏入口与相关小组件都会隐藏；你无法打开它，联系人也不会再触发这个功能。\n\n应用数据会保留，重新下载即可恢复。', '卸载').then(function (ok) {
          if (!ok) return;
          setInstalled(id, false);
          toast('已卸载「' + app.name + '」');
          paint();
        });
      } else if (act === 'install') {
        const app = BY_ID[id];
        if (!app) return;
        setInstalled(id, true);
        toast('「' + app.name + '」已重新下载');
        paint();
      } else if (act === 'restore') {
        if (!Object.keys(ST.removed).length) return;
        ask('恢复全部应用', '把所有已卸载的应用重新下载回来？', '全部恢复').then(function (ok) {
          if (!ok) return;
          ST.removed = {};
          write();
          applyDom();
          notify('', true, true);
          toast('已恢复全部应用');
          paint();
        });
      }
    };
    wrap.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'ap-q') {
        ui.q = e.target.value || '';
        paintList();
      }
    });
    /* 聚焦搜索框后重绘列表不重画输入框，保持光标位置 */
  }

  H.register('appcenter', { title: '应用中心', build: bind });

  /* 对外只读接口：所有模块统一用它判断功能是否还在 */
  H.appInstalled = installed;
  H.appOn = installed;
  H.appName = appName;
  H.appCatalog = CATALOG.map(function (a) {
    const o = {};
    Object.keys(a).forEach(function (k) { o[k] = a[k]; });
    return o;
  });
  H.appsCenter = {
    installed: installed,
    setInstalled: function (id, on) {
      const ok = setInstalled(id, on);
      if (ok && H.current === 'appcenter' && rootEl && rootEl.isConnected) paint();
      return ok;
    },
    refresh: applyDom,
    state: function () { return { v: 1, removed: Object.assign({}, ST.removed) }; }
  };

  /* 启动：先按已卸载状态收好图标；装修重排 DOM 后自动补上隐藏标记 */
  applyDom();
  try {
    if (window.MutationObserver) {
      const obs = new MutationObserver(function () { applyDom(); });
      ['apps', 'dock'].forEach(function (id) {
        const el = document.getElementById(id);
        if (el) obs.observe(el, { childList: true, subtree: true });
      });
    }
  } catch (e) {}
  ['yanio:panel-close', 'yanio:home-page', 'yanio:widgets', 'yanio:contacts-changed'].forEach(function (ev) {
    window.addEventListener(ev, applyDom);
  });
  window.addEventListener('storage', function (e) {
    if (!e || e.key !== KEY) return;
    ST = read();
    applyDom();
    notify('', true, true);
    if (H.current === 'appcenter' && rootEl && rootEl.isConnected) paint();
  });
  window.addEventListener('yanio:apps-changed', applyDom);
})();
