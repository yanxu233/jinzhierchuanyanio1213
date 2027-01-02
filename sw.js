/* yanio · Service Worker（后台通知 + 弱网离线兜底）
   1. 后台通知：接住系统通知的点击，把用户送回站内（优先复用已开的窗口，没有就开 index.html#chat）；
      页面切到后台 / 锁屏后也靠它把 TA 的消息交给系统通知。
   2. 弱网兜底：手机上走流量时 GitHub Pages 经常直接「响应时间过长」，连 HTML 都回不来。
      这里把首页和同源静态资源存一份：正常打开有缓存时立刻给上次能用的那份，
      同时在后台悄悄拉新版更新缓存（stale-while-revalidate），不再每次先等网络超时；
      首次进站或带 fresh=（自动拉新版 / 强制拉取 / 重试）时走网络，15 秒 / 25 秒没回音才回落缓存。
      资源 URL 的 ?v= 是文件内容哈希：内容没改跨版本 URL 不变，缓存直接命中；
      改过的文件换新 hash，若同路径旧缓存还在会带 ETag/Last-Modified 条件校验（304 复用、200 才重下）。
      缓存按路径最多保留最近 2 个变体，避免无限膨胀；天气 / MiniMax 等第三方一律不接管。
   本机调试（localhost / 127.0.0.1）默认不接管，地址带 ?sw=1 才开启离线缓存（注册时带 local=1），
   免得本地改完文件刷新还是旧的一份。 */
var CACHE = 'yanio-offline-v3';
var NAV_TIMEOUT = 15000;         // 首次进站等待网络的时限（弱网也能等到响应，而不是立刻判死）
var FRESH_TIMEOUT = 25000;       // 带 fresh= 的拉新请求（自动更新 / 强制拉取 / 重试）给足时间
var PRECACHE = ['./', 'manifest.webmanifest'];

var SELF_URL = new URL(self.location.href);
var SCOPE = self.registration.scope;
var ROOT_PATH = new URL('./', SCOPE).pathname;
var SHELL = new URL('./', SCOPE).href;
var BUILD = SELF_URL.searchParams.get('v') || '';
var LOCAL = /^(localhost|127\.0\.0\.1|::1|\[::1\])$/.test(SELF_URL.hostname) || /\.local$/.test(SELF_URL.hostname);
var FORCE_LOCAL = SELF_URL.searchParams.get('local') === '1';
var OFFLINE_OK = !LOCAL || FORCE_LOCAL;
/* 根文档的缓存键带构建号：升级后旧壳（无 v 或旧 v）自然命中不到，
   activate 时也会被清掉，避免手机上一直拿到上一版的 index.html */
function rootKey() {
  return SHELL + (BUILD ? '?v=' + encodeURIComponent(BUILD) : '');
}

self.addEventListener('install', function (event) {
  var job = OFFLINE_OK ? caches.open(CACHE).then(function (cache) {
    /* 预缓存失败不算安装失败：GitHub 抽风时也要能装上，之后访问时再自动补 */
    return Promise.all(PRECACHE.map(function (url) {
      var key = url === './' ? rootKey() : url;
      return cache.add(new Request(key, { cache: 'no-cache' })).catch(function () {});
    }));
  }) : Promise.resolve();
  event.waitUntil(job.then(function () { return self.skipWaiting(); }));
});

/* 缓存代际清理：资源 URL 带文件内容哈希（内容没改跨版本复用），不再按构建号删；
   改成每个路径最多保留最近 2 个带 ?v= 的变体（当前 + 上一版；根文档同样只留最近 2 个构建） */
function pruneOldEntries() {
  return caches.open(CACHE).then(function (cache) {
    return cache.keys().then(function (keys) {
      var groups = Object.create(null);
      keys.forEach(function (req) {
        var u;
        try { u = new URL(req.url); } catch (e) { return; }
        if (u.origin !== SELF_URL.origin) return;
        if (u.pathname === SELF_URL.pathname) return;
        var v = u.searchParams.get('v');
        if (!v && !isRootPath(u.pathname)) return;
        (groups[u.pathname] || (groups[u.pathname] = [])).push(req);
      });
      var dels = [];
      Object.keys(groups).forEach(function (path) {
        var arr = groups[path];
        if (arr.length <= 2) return;
        var keep = arr.slice(-2);
        arr.forEach(function (req) {
          if (keep.indexOf(req) < 0) dels.push(cache.delete(req).catch(function () {}));
        });
      });
      return Promise.all(dels);
    });
  }).catch(function () {});
}

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (key) {
      /* 只清自己以前版本留下的缓存，不碰同域其它应用的 */
      if (key !== CACHE && /^yanio-offline-/.test(key)) return caches.delete(key);
    }));
  }).then(pruneOldEntries).then(function () {
    return self.clients.claim();
  }));
});

/* ---------- 工具 ---------- */

function put(key, res) {
  return caches.open(CACHE).then(function (cache) {
    return cache.put(key, res).catch(function () {});
  }).catch(function () {});
}

function isRootPath(pathname) {
  return pathname === ROOT_PATH || pathname === ROOT_PATH + 'index.html' || pathname + '/' === ROOT_PATH;
}

function networkFirst(req, timeout) {
  return new Promise(function (resolve, reject) {
    var settled = false;
    var timer = setTimeout(function () {
      settled = true;
      reject(new Error('nav-timeout'));
    }, timeout || NAV_TIMEOUT);
    fetch(req, { cache: 'reload' }).then(function (res) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    }, function (err) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
  });
}

/* 导航文档的稳定缓存键：
   首页只存一份 SHELL（?v= / ?fresh= 每次都不一样，存了也命中不了）；
   内部视图按「路径 + ?v=构建号」存（去掉 fresh= 时间戳），
   既让重试后的同一版命中，又不会把旧版聊天页当成新版用。 */
function docKey(req) {
  var url;
  try { url = new URL(req.url); } catch (e) { return ''; }
  if (isRootPath(url.pathname)) return rootKey();
  var v = url.searchParams.get('v');
  return url.origin + url.pathname + (v ? '?v=' + v : '');
}

function rememberDoc(req, res) {
  if (!res || !res.ok || res.type !== 'basic') return Promise.resolve();
  var key = docKey(req);
  if (!key) return Promise.resolve();
  var url = null;
  try { url = new URL(req.url); } catch (e) {}
  return verifyHash(url, res).then(function (ok) {
    if (!ok) return null;
    return caches.open(CACHE).then(function (cache) {
      return cache.put(key, res).catch(function () {});
    }).catch(function () {});
  }).catch(function () {});
}

function offlinePage() {
  var html = '<!doctype html><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>yanio</title><body style="margin:0;min-height:100vh;display:flex;align-items:center;' +
    'justify-content:center;background:#f0f0f0;color:#2b2925;' +
    'font:400 13px/1.9 -apple-system,\'PingFang SC\',\'Microsoft YaHei\',sans-serif;text-align:center">' +
    '<div><div style="font:600 20px/1 Georgia,serif;letter-spacing:.42em;text-indent:.42em;margin-bottom:18px">YANIO</div>' +
    '<p style="margin:0 0 16px;color:#9a968e">网络还没回来</p>' +
    '<button onclick="location.reload()" style="font:inherit;color:#2b2925;background:none;border:0;' +
    'border-bottom:1px solid currentColor;padding:0 0 2px">重新加载</button></div>' +
    '<script>addEventListener("online",function(){location.reload()})<\/script>';
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

function blankFrame() {
  return new Response('<!doctype html><meta charset="utf-8">' +
    '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;' +
    'background:transparent;color:#9a968e;font:400 12px/1.8 -apple-system,\'PingFang SC\',sans-serif">' +
    '这里还没下载好，连上网再打开试试</body>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

/* ---------- 请求 ---------- */

/* 内容哈希自证：入口里的资源 URL 带 ?v=<文件内容 SHA-1 前 10 位>。
   只把哈希真正对得上的响应写进缓存，避免「入口 URL 盖错章 / 覆盖回退」时把旧内容
   永久缓存到新 URL 下（0.4.32–0.4.33 的雪迹脚本就因此让部分设备一直打不开）。
   root 文档的 ?v= 是构建号不是内容哈希，跳过校验；不支持 WebCrypto 的环境放行。 */
function hashTokenFor(url) {
  if (!url) return '';
  try { if (isRootPath(url.pathname)) return ''; } catch (e) {}
  var m = /[?&]v=([0-9a-f]{10})(?:&|$)/.exec(url.search || '');
  return m ? m[1] : '';
}
function verifyHash(url, res) {
  var token = hashTokenFor(url);
  if (!token) return Promise.resolve(true);
  try {
    if (!self.crypto || !self.crypto.subtle || !res || typeof res.clone !== 'function') return Promise.resolve(true);
    return res.clone().arrayBuffer().then(function (buf) {
      return self.crypto.subtle.digest('SHA-1', buf);
    }).then(function (digest) {
      var bytes = new Uint8Array(digest), hex = '';
      for (var i = 0; i < bytes.length; i++) hex += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
      return hex.slice(0, 10) === token;
    }).catch(function () { return true; });
  } catch (e) { return Promise.resolve(true); }
}
function putStatic(cache, req, res, event) {
  var url = null;
  try { url = new URL(req.url); } catch (e) {}
  var p = verifyHash(url, res).then(function (ok) {
    if (!ok) return cache.delete(req).catch(function () {});
    return cache.put(req, res).catch(function () {});
  }).catch(function () {});
  try { event.waitUntil(p); } catch (e) {}
  return p;
}
function staticFetch(cache, req, event, old) {
  var urlObj = null;
  try { urlObj = new URL(req.url); } catch (e) {}
  var headers = null;
  if (old) {
    var etag = '', lm = '';
    try { etag = old.headers.get('ETag') || ''; lm = old.headers.get('Last-Modified') || ''; } catch (e) {}
    if (etag || lm) {
      try {
        headers = new Headers();
        if (etag) headers.set('If-None-Match', etag);
        if (lm) headers.set('If-Modified-Since', lm);
      } catch (e) { headers = null; }
    }
  }
  var fetchReq = req;
  if (headers) {
    try {
      fetchReq = new Request(req.url, {
        method: 'GET', headers: headers, cache: 'no-store',
        credentials: req.credentials || 'same-origin',
        redirect: req.redirect || 'follow'
      });
    } catch (e) { fetchReq = req; }
  }
  return fetch(fetchReq).then(function (res) {
    if (old && res && res.status === 304) {
      return verifyHash(urlObj, old).then(function (ok) {
        if (ok) {
          var copy = old.clone();
          try { putStatic(cache, req, old.clone(), event); } catch (e) {}
          return copy;
        }
        /* 旧缓存内容与当前 URL 的哈希不一致：不能拿它冒充新 URL 的副本，重新完整拉一次；
           仍对不上哈希就只返回不写缓存，避免继续污染缓存。 */
        var fullReq;
        try {
          fullReq = new Request(req.url, {
            method: 'GET', cache: 'reload',
            credentials: req.credentials || 'same-origin',
            redirect: req.redirect || 'follow'
          });
        } catch (e) { fullReq = req; }
        return fetch(fullReq).then(function (fresh) {
          if (fresh && fresh.ok && fresh.type === 'basic') {
            try { putStatic(cache, req, fresh.clone(), event); } catch (e) {}
          }
          return fresh;
        }).catch(function () { return old.clone(); });
      });
    }
    if (res && res.ok && res.type === 'basic') {
      try { putStatic(cache, req, res.clone(), event); } catch (e) {}
    }
    return res;
  }).catch(function (err) {
    if (old && (req.destination === 'image' || req.destination === 'font')) return old.clone();
    return Promise.reject(err);
  });
}

self.addEventListener('fetch', function (event) {
  if (!OFFLINE_OK) return;
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== SELF_URL.origin) return;                  // 天气 / MiniMax 等第三方不接管
  if (/\/version\.json$/.test(url.pathname)) return;            // 版号自检必须实时
  if (url.pathname === SELF_URL.pathname) return;               // sw.js 自己不缓存
  if (req.headers.get('range')) return;                         // 音频分段不缓存

  var isDoc = req.mode === 'navigate' || req.destination === 'document';
  if (isDoc) {
    var isRoot = isRootPath(url.pathname);
    var fresh = /[?&]fresh=/.test(url.search);
    var timeout = fresh ? FRESH_TIMEOUT : NAV_TIMEOUT;
    var key = docKey(req);
    var missPage = function () { return isRoot ? offlinePage() : blankFrame(); };
    event.respondWith(caches.open(CACHE).then(function (cache) {
      return cache.match(key).then(function (hit) {
        /* 正常打开：有上次能用的文档就立刻给，后台再悄悄拉最新的一份更新缓存。
           弱网下用户不用每次都先等网络超时，也不会看到「网络还没回来」的假离线页。 */
        if (hit && !fresh) {
          var bg = networkFirst(req, timeout).then(function (res) {
            if (res && res.ok && res.type === 'basic') return rememberDoc(req, res.clone());
          }).catch(function () {});
          try { event.waitUntil(bg); } catch (e) {}
          return hit;
        }
        /* 首次打开 / fresh= 拉新：走网络，给足 15s / 25s 时间 */
        return networkFirst(req, timeout).then(function (res) {
          if (res && res.ok && res.type === 'basic') {
            var saving = rememberDoc(req, res.clone());
            try { event.waitUntil(saving); } catch (e) {}
            return res;
          }
          /* 5xx / 404（GitHub Pages 发版空窗）也别把人挡在错误页，先给上次能用的 */
          return hit || res || missPage();
        }).catch(function () {
          return hit || missPage();
        });
      });
    }).catch(function () {
      return networkFirst(req, timeout).then(function (res) {
        return (res && res.ok) ? res : missPage();
      }).catch(missPage);
    }));
    return;
  }

  /* 静态资源：当前 URL（内容哈希）缓存有就直接给；改过的文件换了 hash 未命中时，
     找同路径旧缓存带 ETag/Last-Modified 条件校验，304 复用旧内容，只有真改过的才重新下载 */
  event.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(req).then(function (hit) {
      if (hit) return hit;
      return cache.match(req, { ignoreSearch: true }).then(function (old) {
        return staticFetch(cache, req, event, old || null).catch(function (err) {
          if (req.destination === 'image' || req.destination === 'font') {
            return old ? old.clone() : Promise.reject(err);
          }
          return Promise.reject(err);
        });
      });
    });
  }));
});

/* ---------- 页面回填缓存 ----------
   SW 常常是在首屏资源已经开始下载之后才接管（install → claim），
   首屏那几十个文件不会被 fetch 事件碰到。页面 load 后把本次真正用到的同源资源列一遍发过来，
   这里补存一份（基本都还在浏览器 HTTP 缓存里，不额外吃多少流量）。
   不补这一份的话，第一次（最慢的那次）进来的人，第二次断网仍然会缺 JS / CSS。 */
self.addEventListener('message', function (event) {
  var data = event.data;
  if (!data) return;
  /* 页面点「刷新页面 / 强制拉取」时先清离线缓存，确保能甩掉之前写坏的旧副本 */
  if (data.type === 'yanio:cache-purge') {
    event.waitUntil(caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (/^yanio-offline-/.test(key)) return caches.delete(key);
        return null;
      }));
    }).catch(function () {}));
    return;
  }
  /* 页面读完了 / 点开了某个会话：把对应路由里不超过时间水位的系统通知从通知栏收掉
     （before 防止清理途中刚弹的新通知被误关） */
  if (data.type === 'yanio:notify-clear') {
    var route = String(data.route || '');
    var dmId = String(data.dmId || '');
    var cid = String(data.cid || '');
    var before = Math.max(0, Number(data.before) || 0);
    event.waitUntil(Promise.resolve().then(function () {
      return self.registration.getNotifications();
    }).then(function (list) {
      return Promise.all((list || []).map(function (n) {
        var nd = (n && n.data) || {};
        if (route && String(nd.route || '') !== route) return null;
        if (dmId && String(nd.dmId || '') !== dmId) return null;
        if (cid && String(nd.cid || '') !== cid) return null;
        if (before > 0) {
          var at = Number(nd.at) || Number(n && n.timestamp) || 0;
          if (at > before) return null;
        }
        try { n.close(); } catch (e) {}
        return null;
      }));
    }).catch(function () {}));
    return;
  }
  /* 页面按已读水位扫通知栏：刷新 / 重开后内存记录清空，也能把已读会话的旧通知收掉 */
  if (data.type === 'yanio:notify-sweep') {
    var marks = Array.isArray(data.list) ? data.list : [];
    event.waitUntil(Promise.resolve().then(function () {
      return self.registration.getNotifications();
    }).then(function (list) {
      return Promise.all((list || []).map(function (n) {
        var nd = (n && n.data) || {};
        var route = String(nd.route || '');
        var dmId = String(nd.dmId || '');
        var cid = String(nd.cid || '');
        var at = Number(nd.at) || Number(n && n.timestamp) || 0;
        if (!route || !at) return null;
        var readAt = 0;
        for (var i = 0; i < marks.length; i++) {
          var m = marks[i] || {};
          if (String(m.route || '') !== route) continue;
          if (route === 'dm' && String(m.dmId || '') !== dmId) continue;
          /* 聊天 / 短信按联系人配水位：每条通知只跟自己那一位比，不拿别人的水位误清 */
          if (route !== 'dm' && String(m.cid || '') !== cid) continue;
          var v = Number(m.readAt) || 0;
          if (v > readAt) readAt = v;
        }
        if (readAt > 0 && at <= readAt) {
          try { n.close(); } catch (e) {}
        }
        return null;
      }));
    }).catch(function () {}));
    return;
  }
  if (data.type !== 'yanio:cache' || !data.urls || !data.urls.length) return;
  var origin = SELF_URL.origin;
  var jobs = data.urls.slice(0, 300).map(function (raw) {
    var href;
    try {
      var u = new URL(raw, SCOPE);
      if (u.origin !== origin) return null;               // 外部资源不接管
      if (/\/version\.json$/.test(u.pathname)) return null; // 版号不存
      href = u.href;
    } catch (e) { return null; }
    return caches.open(CACHE).then(function (cache) {
      return cache.match(href).then(function (hit) {
        if (hit) return;
        var rq;
        try { rq = new Request(href, { method: 'GET' }); } catch (e) { return; }
        return cache.match(rq, { ignoreSearch: true }).then(function (old) {
          return staticFetch(cache, rq, event, old || null).catch(function () {});
        });
      });
    }).catch(function () {});
  });
  event.waitUntil(Promise.all(jobs));
});

/* ---------- 通知点击 ---------- */
/* 「标记已读」在站内没有窗口时由 SW 直接写 IndexedDB 的已读水位（yanio.x.ui.v1），
   不再为了标已读把整页拉起来；站内有窗口时只发消息、不抢焦点。 */
function swMarkRead(route, dmId, at, cid) {
  route = String(route || '');
  dmId = String(dmId || '');
  cid = String(cid || '');
  var ts = Math.max(0, Number(at) || Date.now());
  if (route !== 'chat' && route !== 'sms' && route !== 'dm') return Promise.resolve(false);
  return new Promise(function (resolve) {
    try {
      if (!self.indexedDB) { resolve(false); return; }
      var req = indexedDB.open('yanio-state', 1);
      req.onupgradeneeded = function () {
        try {
          var d = req.result;
          if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        } catch (e) {}
      };
      req.onerror = function () { resolve(false); };
      req.onblocked = function () { resolve(false); };
      req.onsuccess = function () {
        var db = req.result;
        try {
          var tx = db.transaction('kv', 'readwrite');
          var st = tx.objectStore('kv');
          var g = st.get('yanio.x.ui.v1');
          g.onsuccess = function () {
            var ui = {};
            try { ui = JSON.parse(String(g.result || '{}')) || {}; } catch (e) { ui = {}; }
            if (typeof ui !== 'object' || Array.isArray(ui)) ui = {};
            /* 多联系人：带 cid 时只推进这一位的独立水位（chatReadBy / smsReadBy），
               不动全局旧水位，免得把别的联系人的未读也一起抹掉；没带 cid 的老通知才写旧全局水位 */
            if (route === 'chat' || route === 'sms') {
              var mapKey = route === 'sms' ? 'smsReadBy' : 'chatReadBy';
              if (cid) {
                var map = (ui[mapKey] && typeof ui[mapKey] === 'object' && !Array.isArray(ui[mapKey])) ? ui[mapKey] : {};
                map[cid] = Math.max(Number(map[cid]) || 0, ts);
                ui[mapKey] = map;
              } else if (route === 'chat') {
                ui.chatReadAt = Math.max(Number(ui.chatReadAt) || 0, ts);
              } else {
                ui.smsReadAt = Math.max(Number(ui.smsReadAt) || 0, ts);
              }
            } else if (route === 'dm' && dmId) {
              var dmRead = (ui.dmRead && typeof ui.dmRead === 'object' && !Array.isArray(ui.dmRead)) ? ui.dmRead : {};
              dmRead[dmId] = Math.max(Number(dmRead[dmId]) || 0, ts);
              ui.dmRead = dmRead;
            }
            try { st.put(JSON.stringify(ui), 'yanio.x.ui.v1'); } catch (e) {}
          };
          tx.oncomplete = function () { try { db.close(); } catch (e) {} resolve(true); };
          tx.onerror = function () { try { db.close(); } catch (e) {} resolve(false); };
          tx.onabort = function () { try { db.close(); } catch (e) {} resolve(false); };
        } catch (e) { try { db.close(); } catch (er) {} resolve(false); }
      };
    } catch (e) { resolve(false); }
  });
}
function swCloseConvNotifications(route, dmId, before, cid) {
  route = String(route || '');
  dmId = String(dmId || '');
  cid = String(cid || '');
  var cap = Math.max(0, Number(before) || 0);
  return Promise.resolve().then(function () {
    return self.registration.getNotifications();
  }).then(function (list) {
    return Promise.all((list || []).map(function (n) {
      var nd = (n && n.data) || {};
      if (route && String(nd.route || '') !== route) return null;
      if (route === 'dm' && dmId && String(nd.dmId || '') !== dmId) return null;
      if (cid && String(nd.cid || '') !== cid) return null;
      if (cap > 0) {
        var at = Number(nd.at) || 0;
        if (at > cap) return null;
      }
      try { n.close(); } catch (e) {}
      return null;
    }));
  }).catch(function () {});
}
/* 只认顶层页面：clients.matchAll 也会返回同源 iframe（聊天 / 手机视图），
   把 notify-click 发给 iframe 没人接收，用户点了通知就只是「弹窗消失了」。
   找不到顶层页面时才新开窗口，让 index.html 的 hash 路由接手。 */
function isTopWindowClient(c) {
  if (!c) return false;
  if (c.frameType && c.frameType !== 'top-level') return false;
  try {
    var u = new URL(c.url);
    if (!u.href || u.href === 'about:blank') return false;
    if (u.origin !== SELF_URL.origin) return false;
    if (/\/views\/(?:chat|phone)\//.test(u.pathname)) return false;
    return true;
  } catch (e) { return false; }
}
function pickTopClient(list) {
  var top = (list || []).filter(isTopWindowClient);
  if (!top.length) return null;
  for (var i = 0; i < top.length; i++) if (top[i].focused) return top[i];
  for (var j = 0; j < top.length; j++) if (top[j].visibilityState === 'visible') return top[j];
  return top[0];
}
self.addEventListener('notificationclick', function (event) {
  var note = event.notification;
  var tag = (note && note.tag) || '';
  var data = (note && note.data) || {};
  var route = String(data.route || '');
  var dmId = String(data.dmId || '');
  var cid = String(data.cid || '');
  var postId = String(data.postId || '');
  var action = String(event.action || '');
  var markOnly = action === 'read';
  try { note.close(); } catch (e) {}

  event.waitUntil((function () {
    if (markOnly) {
      /* 标记已读：有顶层页面就让它走本地存储同步；没窗口就直接写 IndexedDB 并收掉同会话通知 */
      return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
        var client = pickTopClient(list);
        if (client) {
          try {
            client.postMessage({ type: 'yanio:notify-click', tag: tag, route: route, dmId: dmId, cid: cid, postId: postId, action: action });
          } catch (e) {}
          return null;
        }
        var now = Date.now();
        return swMarkRead(route, dmId, now, cid).then(function () {
          return swCloseConvNotifications(route, dmId, now, cid);
        });
      });
    }
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      var client = pickTopClient(list);
      if (client) {
        return Promise.resolve(client.focus()).catch(function () {}).then(function () {
          try {
            client.postMessage({ type: 'yanio:notify-click', tag: tag, route: route, dmId: dmId, cid: cid, postId: postId, action: action });
          } catch (e) {}
        });
      }
      /* 站内没有顶层窗口：新开一页，把来源路由 / 联系人 / 动作带在 hash 里交给 index.html 认 */
      if ((!route || route === 'chat') && !cid && !action) return self.clients.openWindow('./#chat');
      var hash = '#notify=' + encodeURIComponent(route || 'chat') +
        (dmId ? '&dm=' + encodeURIComponent(dmId) : '') +
        (cid ? '&cid=' + encodeURIComponent(cid) : '') +
        (postId ? '&post=' + encodeURIComponent(postId) : '') +
        (action ? '&action=' + encodeURIComponent(action) : '');
      return self.clients.openWindow('./' + hash);
    });
  })());
});

/* 用户手动划掉 / 关闭了通知：告诉页面清掉本地同会话计数并刷新汇总 */
self.addEventListener('notificationclose', function (event) {
  var note = event.notification;
  var data = (note && note.data) || {};
  var route = String(data.route || '');
  if (!route) return;
  var msg = {
    type: 'yanio:notify-closed',
    route: route,
    dmId: String(data.dmId || ''),
    cid: String(data.cid || ''),
    at: Number(data.at) || 0,
    tag: (note && note.tag) || ''
  };
  event.waitUntil(Promise.resolve().then(function () {
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  }).then(function (list) {
    (list || []).forEach(function (c) {
      try { c.postMessage(msg); } catch (e) {}
    });
  }).catch(function () {}));
});
