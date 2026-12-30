/* yanio · 桌面第三页音乐：纯规则 (LRC 解析 / 播放顺序 / 一起听概率 / 网易云接口解析)
   浏览器挂在 window.MusicCore；Node 测试用 module.exports。无 DOM、无存储、无网络依赖。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MusicCore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  const MODES = ['order', 'one', 'shuffle'];
  const MODE_LABEL = { order: '顺序播放', one: '单曲循环', shuffle: '随机播放' };
  const SOURCE_LABEL = { ncm: '网易云', local: '本机文件', url: '直链' };

  /* 每个联系人的「一起听」概率，默认值可在设置里恢复 */
  const DEFAULT_SETTINGS = {
    invitePct: 5,
    coolMin: 12,
    acceptPct: 72,
    laterPct: 18,
    nextPct: 15,
    randomPct: 10,
    modePct: 5,
    pausePct: 3,
    reservePct: 6,
    favPct: 20,
    lyricPct: 35,
    lyricMax: 4,
    autoChat: false
  };

  /* 公开 meting 接口用于搜索 / 歌单 / 歌词等元数据与会员歌字节探测；qijieya 会把部分会员歌解析成完整版，不用于播放与探测。
     播放：未登录或未填自建接口时走网易云官方免费外链（会员 / 付费歌曲 302 到错误页）；
     填了自己的 NeteaseCloudMusicApi 与 MUSIC_U 后，先经 /song/url/v1 取账号权益内的完整地址，
     无权益（freeTrialInfo / 非 200 / 空 url）或接口失败时回退官方免费外链，不绕过会员付费。
     会员探测只用 injahow：它对会员歌只给 30/45 秒试听（约 480~721KB），整曲远大于该阈值 */
  const METING_BASES = ['https://api.qijieya.cn/meting/', 'https://api.injahow.cn/meting/'];
  const NCM_PROBE_BASE = 'https://api.injahow.cn/meting/';
  const NCM_FULL_MIN = 800000;
  const NCM_OUTER = 'https://music.163.com/song/media/outer/url?id=';
  const SEARCH_VKEYS = 'https://api.vkeys.cn/v2/music/netease';
  const SEARCH_METO = 'https://api.i-meto.com/meting/api';
  const HOT_PLAYLISTS = [
    { id: '3778678', name: '热歌榜' },
    { id: '3779629', name: '新歌榜' },
    { id: '19723756', name: '飙升榜' },
    { id: '2884035', name: '原创榜' }
  ];

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function pct(v, def) {
    let n = Number(v);
    if (!isFinite(n)) n = def;
    return Math.round(clamp(n, 0, 100));
  }

  function normSettings(raw) {
    const s = (raw && typeof raw === 'object') ? raw : {};
    const out = {};
    out.invitePct = pct(s.invitePct, DEFAULT_SETTINGS.invitePct);
    let cool = Number(s.coolMin);
    if (!isFinite(cool)) cool = DEFAULT_SETTINGS.coolMin;
    out.coolMin = Math.round(clamp(cool, 1, 720) * 10) / 10;
    out.acceptPct = pct(s.acceptPct, DEFAULT_SETTINGS.acceptPct);
    out.laterPct = pct(s.laterPct, DEFAULT_SETTINGS.laterPct);
    if (out.acceptPct + out.laterPct > 100) out.laterPct = Math.max(0, 100 - out.acceptPct);
    out.nextPct = pct(s.nextPct, DEFAULT_SETTINGS.nextPct);
    out.randomPct = pct(s.randomPct, DEFAULT_SETTINGS.randomPct);
    out.modePct = pct(s.modePct, DEFAULT_SETTINGS.modePct);
    out.pausePct = pct(s.pausePct, DEFAULT_SETTINGS.pausePct);
    out.reservePct = pct(s.reservePct, DEFAULT_SETTINGS.reservePct);
    out.favPct = pct(s.favPct, DEFAULT_SETTINGS.favPct);
    out.lyricPct = pct(s.lyricPct, DEFAULT_SETTINGS.lyricPct);
    let lm = Number(s.lyricMax);
    if (!isFinite(lm)) lm = DEFAULT_SETTINGS.lyricMax;
    out.lyricMax = Math.round(clamp(lm, 1, 4));
    out.autoChat = !!s.autoChat;
    return out;
  }

  function modeLabel(m) { return MODE_LABEL[m] || MODE_LABEL.order; }

  function formatTime(sec) {
    let n = Number(sec);
    if (!isFinite(n) || n < 0) n = 0;
    const total = Math.floor(n);
    const m = Math.floor(total / 60);
    const s = total % 60;
    if (m >= 60) {
      const h = Math.floor(m / 60);
      const mm = m % 60;
      return h + ':' + (mm < 10 ? '0' : '') + mm + ':' + (s < 10 ? '0' : '') + s;
    }
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* ---------------- LRC 解析 ---------------- */
  const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
  const META_TAG = /^\[(ti|ar|al|by|offset|length|re|ve):([^\]]*)\]$/i;

  function parseLrc(text) {
    const raw = String(text == null ? '' : text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const offsetMatch = raw.match(/\[offset:\s*([+-]?\d+)\s*\]/i);
    const offset = offsetMatch ? (Number(offsetMatch[1]) || 0) / 1000 : 0;
    const rawLines = raw.split('\n');
    const timed = [];
    const plain = [];
    let anyTag = false;
    for (let i = 0; i < rawLines.length && rawLines.length <= 3000; i++) {
      let line = rawLines[i].trim();
      if (!line) continue;
      const meta = line.match(META_TAG);
      if (meta) { line = line.replace(META_TAG, '').trim(); if (!line) continue; }
      const times = [];
      TIME_TAG.lastIndex = 0;
      let m;
      while ((m = TIME_TAG.exec(line))) {
        const min = Number(m[1]) || 0;
        const sec = Number(m[2]) || 0;
        let frac = 0;
        if (m[3] != null) {
          const f = String(m[3]);
          frac = Number(f) / Math.pow(10, f.length);
        }
        times.push(min * 60 + sec + frac - offset);
      }
      if (times.length) {
        anyTag = true;
        const body = line.replace(TIME_TAG, '').trim();
        if (!body) continue;
        for (let k = 0; k < times.length; k++) {
          timed.push({ time: Math.max(0, Math.round(times[k] * 1000) / 1000), text: body.slice(0, 200) });
        }
      } else if (line) {
        plain.push(line.replace(/\[[^\]]*\]/g, '').trim());
      }
    }
    if (anyTag && timed.length) {
      timed.sort(function (a, b) { return a.time - b.time || a.text.localeCompare(b.text); });
      return { synced: true, lines: timed.slice(0, 500), offset: offset };
    }
    const lines = plain.filter(Boolean).slice(0, 500).map(function (t) { return { time: 0, text: t.slice(0, 200) }; });
    return { synced: false, lines: lines, offset: offset };
  }

  /* 接口返回的限流 JSON / 错误页 / 转义乱码不能当歌词显示（不同网络 / 设备上 meting 会返回这些） */
  const LYRIC_ERR_RE = /(?:请求次数已达上限|请明天再试|请求过于频繁|访问过于频繁|接口繁忙|系统运行错误|rate\s*limit|too\s+many\s+requests|service\s+unavailable|bad\s+gateway|internal\s+server\s+error|gateway\s+timeout|(?:400|401|403|404|429|500|502|503|504)\s*[:：-]?\s*(?:bad\s+request|unauthorized|forbidden|not\s+found|too\s+many\s+requests|internal\s+server\s+error|bad\s+gateway|service\s+unavailable|gateway\s+timeout))/i;
  const LYRIC_ERR_LINE_RE = /^(?:bad\s+request|unauthorized|forbidden|not\s+found|rate\s*limit|too\s+many\s+requests|service\s+unavailable|bad\s+gateway|gateway\s+timeout|internal\s+server\s+error)$/i;

  function lyricJsonInner(j) {
    if (!j || typeof j !== 'object') return '';
    if (typeof j.lrc === 'string') return j.lrc;
    if (j.lrc && typeof j.lrc === 'object' && typeof j.lrc.lyric === 'string') return j.lrc.lyric;
    if (typeof j.lyric === 'string') return j.lyric;
    if (j.data && typeof j.data === 'object') {
      if (typeof j.data.lyric === 'string') return j.data.lyric;
      if (j.data.lrc && typeof j.data.lrc.lyric === 'string') return j.data.lrc.lyric;
    }
    return '';
  }

  /* 判断一段文本是不是错误 / 非歌词内容：JSON 错误体、HTML 错误页、网关 / 限流提示、转义 unicode 堆叠、大量解码失败字符 */
  function isBadLyricPayload(text) {
    const raw = String(text == null ? '' : text).replace(/^\uFEFF/, '').trim();
    if (!raw) return true;
    const head = raw.charAt(0);
    if (head === '{' || head === '[') {
      let j = null;
      try { j = JSON.parse(raw); } catch (e) { j = null; }
      if (j && typeof j === 'object') return !lyricJsonInner(j);
      if (head === '{') return true;
    }
    if (/^<(?:!doctype|html|head|body|script|title|div|p|pre)\b/i.test(raw)) return true;
    if (raw.length <= 400 && LYRIC_ERR_RE.test(raw)) return true;
    if (raw.length <= 120 && !/\n/.test(raw) && LYRIC_ERR_LINE_RE.test(raw)) return true;
    if ((raw.match(/\\u[0-9a-fA-F]{4}/g) || []).length >= 3) return true;
    const bad = (raw.match(/\uFFFD/g) || []).length;
    if (bad >= 3 && bad / raw.length > 0.05) return true;
    return false;
  }

  /* 解析歌词接口响应：先剔除非歌词错误体，再交给 parseLrc；支持 {lrc:{lyric}} / {lrc:"..."} 包装 */
  function parseLyricResponse(text) {
    const raw = String(text == null ? '' : text).replace(/^\uFEFF/, '').trim();
    if (!raw) return null;
    const head = raw.charAt(0);
    if (head === '{' || head === '[') {
      let j = null;
      try { j = JSON.parse(raw); } catch (e) { j = null; }
      if (j && typeof j === 'object') {
        const inner = lyricJsonInner(j);
        if (!inner) return null;
        return parseLyricResponse(inner);
      }
      if (head === '{') return null;
    }
    if (isBadLyricPayload(raw)) return null;
    const parsed = parseLrc(raw);
    if (!parsed.lines || !parsed.lines.length) return null;
    if (!parsed.synced && (/[<>]/.test(raw) || raw.length >= 4000)) return null;
    return parsed;
  }

  function lyricAt(lines, t) {
    if (!Array.isArray(lines) || !lines.length) return -1;
    const now = Number(t) || 0;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line && typeof line.time === 'number') {
        if (line.time <= now + 0.05) idx = i;
        else break;
      }
    }
    return idx;
  }

  function pickExcerpt(lines, curIdx, max, rng) {
    const R = typeof rng === 'function' ? rng : Math.random;
    if (!Array.isArray(lines) || !lines.length) return [];
    const pool = lines.filter(function (l) { return l && String(l.text || '').trim(); });
    if (!pool.length) return [];
    let lim = Math.round(clamp(Number(max) || 1, 1, 4));
    lim = Math.min(lim, pool.length);
    const start = clamp(Number(curIdx) >= 0 ? Number(curIdx) : Math.floor(R() * pool.length), 0, pool.length - 1);
    const count = 1 + Math.floor(R() * lim);
    const out = [];
    for (let i = 0; i < count; i++) {
      const txt = String((pool[(start + i) % pool.length] || {}).text || '').trim();
      if (txt && out.indexOf(txt) < 0) out.push(txt);
    }
    return out;
  }

  /* ---------------- 播放顺序 ---------------- */
  function nextIndex(mode, len, cur, ended, rng) {
    const R = typeof rng === 'function' ? rng : Math.random;
    len = Math.max(0, Math.floor(Number(len) || 0));
    if (!len) return -1;
    cur = clamp(Math.floor(Number(cur) || 0), 0, len - 1);
    if (mode === 'one' && ended) return cur;
    if (mode === 'shuffle' && len > 1) {
      let n = Math.floor(R() * (len - 1));
      if (n >= cur) n += 1;
      return clamp(n, 0, len - 1);
    }
    return (cur + 1) % len;
  }

  function prevIndex(mode, len, cur, rng) {
    const R = typeof rng === 'function' ? rng : Math.random;
    len = Math.max(0, Math.floor(Number(len) || 0));
    if (!len) return -1;
    cur = clamp(Math.floor(Number(cur) || 0), 0, len - 1);
    if (mode === 'shuffle' && len > 1) {
      let n = Math.floor(R() * (len - 1));
      if (n >= cur) n += 1;
      return clamp(n, 0, len - 1);
    }
    return (cur - 1 + len) % len;
  }

  function cycleMode(mode) {
    const i = MODES.indexOf(mode);
    return MODES[(i + 1) % MODES.length];
  }

  /* ---------------- 一起听概率 ---------------- */
  function resolveInvite(rng, acceptPct, laterPct) {
    const r = (typeof rng === 'function' ? rng() : Math.random()) * 100;
    const a = clamp(Number(acceptPct) || 0, 0, 100);
    const l = clamp(Number(laterPct) || 0, 0, 100);
    if (r < a) return 'accepted';
    if (r < Math.min(100, a + l)) return 'later';
    return 'rejected';
  }

  function canInvite(cfg, now, lastInviteAt) {
    const s = normSettings(cfg);
    const gap = s.coolMin * 60000;
    return !lastInviteAt || (Number(now) || Date.now()) - Number(lastInviteAt) >= gap;
  }

  function rollInvite(cfg, rng) {
    const s = normSettings(cfg);
    return (typeof rng === 'function' ? rng() : Math.random()) * 100 < s.invitePct;
  }

  function rollChance(cfg, key, rng) {
    const s = normSettings(cfg);
    const v = Number(s[key]) || 0;
    return (typeof rng === 'function' ? rng() : Math.random()) * 100 < v;
  }

  function rollTrackEnd(cfg, rng) {
    const s = normSettings(cfg);
    const seq = [
      ['pause', s.pausePct],
      ['random', s.randomPct],
      ['mode', s.modePct],
      ['reserve', s.reservePct],
      ['next', s.nextPct]
    ];
    const r = (typeof rng === 'function' ? rng() : Math.random()) * 100;
    let acc = 0;
    for (let i = 0; i < seq.length; i++) {
      acc += seq[i][1];
      if (r < acc && r < 100) return seq[i][0];
    }
    return '';
  }

  /* ---------------- 网易云接口解析 ---------------- */
  function metingUrl(base, type, id) {
    return String(base || '').replace(/\/+$/, '') + '/?server=netease&type=' + encodeURIComponent(type) + '&id=' + encodeURIComponent(String(id));
  }

  /* 网易云官方免费外链：免费 / 低音质免费曲返回音频，会员 / 付费 / 下架曲返回错误页 */
  function ncmOuterUrl(nid) {
    const id = String(nid == null ? '' : nid).trim();
    if (!/^\d+$/.test(id)) return '';
    return NCM_OUTER + id + '.mp3';
  }

  /* 自建接口取播放地址（带 MUSIC_U 时由网易云按账号权益返回；VIP 给完整音频，非 VIP 只给试听 / 空） */
  function ncmSongUrlPath(nid, level) {
    const id = String(nid == null ? '' : nid).trim();
    if (!/^\d+$/.test(id)) return '';
    const lv = String(level == null ? '' : level).trim() || 'exhigh';
    return '/song/url/v1?id=' + id + '&level=' + encodeURIComponent(lv);
  }
  function ncmSongUrlLegacyPath(nid) {
    const id = String(nid == null ? '' : nid).trim();
    if (!/^\d+$/.test(id)) return '';
    return '/song/url?id=' + id + '&br=320000';
  }
  function audioHttpsUrl(raw) {
    let s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    if (s.indexOf('//') === 0) s = 'https:' + s;
    if (!/^https?:\/\//i.test(s)) return '';
    return s.replace(/^http:\/\//i, 'https://');
  }
  /* /song/url/v1 回包：data[0] 或 data 单对象；只接受完整音源，
     freeTrialInfo 非空（试听片段）/ code 非 200 / 空 url 都归为不可用，交给官方外链兜底 */
  function parseNcmSongUrl(text) {
    const empty = { url: '', trial: false, code: 0, expi: 0, br: 0, size: 0 };
    let j = null;
    try { j = JSON.parse(String(text == null ? '' : text)); } catch (e) { return empty; }
    if (!j || typeof j !== 'object') return empty;
    let row = null;
    if (Array.isArray(j.data)) row = j.data[0] || null;
    else if (j.data && typeof j.data === 'object') row = j.data;
    else if (Array.isArray(j.songs)) row = j.songs[0] || null;
    else if (j.url || j.freeTrialInfo) row = j;
    if (!row || typeof row !== 'object') return empty;
    const trial = !!row.freeTrialInfo;
    const code = Number(row.code);
    const hasCode = isFinite(code) && code !== 0;
    let url = audioHttpsUrl(row.url);
    if (trial || (hasCode && code !== 200)) url = '';
    return {
      url: url,
      trial: trial,
      code: isFinite(code) ? code : 0,
      expi: Math.max(0, Number(row.expi) || 0),
      br: Math.max(0, Number(row.br) || 0),
      size: Math.max(0, Number(row.size) || 0)
    };
  }

  /* 会员歌探测地址（浏览器 HEAD 跟 302 后读 content-length，只有 injahow 不绕过会员） */
  function ncmProbeUrl(nid) {
    const id = String(nid == null ? '' : nid).trim();
    if (!/^\d+$/.test(id)) return '';
    return metingUrl(NCM_PROBE_BASE, 'url', id);
  }

  /* 按 HEAD 结果判定：200/206 且整曲字节 ≥ 阈值 = free（免费可播）；
     200/206 但只有试听片段（< 阈值，含 0 字节空音频）= vip（会员 / 无法免费播放）；
     非 2xx、超时、无 content-length = unknown（判不出，保留不乱删） */
  function classifyNcmHead(status, bytes) {
    const st = Number(status) || 0;
    if (st !== 200 && st !== 206) return 'unknown';
    if (bytes == null || bytes === '') return 'unknown';
    const b = Number(bytes);
    if (!isFinite(b) || b < 0) return 'unknown';
    return b >= NCM_FULL_MIN ? 'free' : 'vip';
  }

  function fixPic(url) {
    let s = String(url || '').trim();
    if (!s) return '';
    if (s.indexOf('//') === 0) s = 'https:' + s;
    s = s.replace(/^http:\/\//i, 'https://');
    return s;
  }

  /* 公开 meting 的清单：数组或单对象，字段 name/title、artist/author、url（带 id）、pic/cover */
  function parseMetingList(text) {
    let j = null;
    try { j = JSON.parse(String(text == null ? '' : text)); } catch (e) { return []; }
    if (!Array.isArray(j)) j = (j && typeof j === 'object') ? [j] : [];
    const out = [];
    const seen = {};
    for (let i = 0; i < j.length; i++) {
      const t = j[i];
      if (!t || typeof t !== 'object') continue;
      const m = String(t.url || '').match(/[?&]id=(\d{4,})/);
      const nid = m ? m[1] : String(t.id || '');
      if (!/^\d+$/.test(nid) || seen[nid]) continue;
      seen[nid] = 1;
      out.push({
        nid: nid,
        name: String(t.name || t.title || '').trim() || ('网易云音乐-' + nid),
        artist: String(t.artist || t.author || '').trim(),
        album: String(t.album || '').trim(),
        pic: fixPic(t.pic || t.cover || ''),
        lrc: String(t.lrc || '').trim(),
        dur: 0
      });
    }
    return out;
  }

  /* vkeys 搜索：{code:200,data:[{id,song,singer,album,cover}]} */
  function parseVkeysSearch(text) {
    let j = null;
    try { j = JSON.parse(String(text == null ? '' : text)); } catch (e) { return []; }
    if (!j || typeof j !== 'object' || Number(j.code) !== 200) return [];
    const arr = Array.isArray(j.data) ? j.data : [];
    const out = [];
    const seen = {};
    for (let i = 0; i < arr.length; i++) {
      const x = arr[i];
      if (!x || typeof x !== 'object') continue;
      const nid = String(x.id || x.song_id || '').trim();
      if (!/^\d+$/.test(nid) || seen[nid]) continue;
      seen[nid] = 1;
      const artist = String(x.singer || x.artist || '').split(/[\/、,，]/).map(function (s) { return s.trim(); }).filter(Boolean).join(' / ');
      out.push({
        nid: nid,
        name: String(x.song || x.name || '').trim() || ('网易云音乐-' + nid),
        artist: artist,
        album: String(x.album || '').trim(),
        pic: fixPic(x.cover || x.pic || ''),
        lrc: '',
        dur: 0
      });
    }
    return out;
  }

  /* i-meto 搜索：与 meting 相同的 [{title,author,url,pic}] */
  function parseMetoSearch(text) {
    const s = String(text == null ? '' : text).trim();
    if (!s) return [];
    try {
      const j = JSON.parse(s);
      if (j && typeof j === 'object' && !Array.isArray(j) && j.error) return [];
    } catch (e) { return []; }
    return parseMetingList(s);
  }

  /* 自填 NeteaseCloudMusicApi 的 /search 或 /recommend/songs 歌曲行 */
  function parseOwnSongs(text) {
    let j = null;
    try { j = JSON.parse(String(text == null ? '' : text)); } catch (e) { return []; }
    if (!j || typeof j !== 'object') return [];
    let arr = null;
    if (j.result && Array.isArray(j.result.songs)) arr = j.result.songs;
    else if (j.data && Array.isArray(j.data.dailySongs)) arr = j.data.dailySongs;
    else if (Array.isArray(j.songs)) arr = j.songs;
    else if (Array.isArray(j.recommend)) arr = j.recommend;
    else if (j.data && Array.isArray(j.data.songs)) arr = j.data.songs;
    if (!arr) return [];
    const out = [];
    const seen = {};
    for (let i = 0; i < arr.length; i++) {
      const x = arr[i];
      if (!x || !x.id) continue;
      const nid = String(x.id);
      if (seen[nid]) continue;
      seen[nid] = 1;
      const artists = Array.isArray(x.artists) ? x.artists : (Array.isArray(x.ar) ? x.ar : []);
      const alb = x.album || x.al || {};
      out.push({
        nid: nid,
        name: String(x.name || '').trim() || ('网易云音乐-' + nid),
        artist: artists.map(function (a) { return a && a.name; }).filter(Boolean).join(' / '),
        album: String(alb.name || '').trim(),
        pic: fixPic(alb.picUrl || alb.blurPicUrl || ''),
        lrc: '',
        dur: Math.round(Number(x.duration || x.dt || 0) / 1000) || 0
      });
    }
    return out;
  }

  function parseOwnPlaylists(text) {
    let j = null;
    try { j = JSON.parse(String(text == null ? '' : text)); } catch (e) { return []; }
    if (!j || typeof j !== 'object') return [];
    const arr = Array.isArray(j.playlist) ? j.playlist : (j.data && Array.isArray(j.data.playlist) ? j.data.playlist : []);
    return arr.filter(function (p) { return p && p.id; }).map(function (p) {
      return {
        id: String(p.id),
        name: String(p.name || '歌单').trim().slice(0, 40),
        cover: fixPic(p.coverImgUrl || p.picUrl || ''),
        count: Math.max(0, Number(p.trackCount) || 0)
      };
    });
  }

  /* 播客 / 电台节目详情对象 → 曲目行（mainSong.id 可直接用 meting type=url 播放） */
  function parseProgramObj(p) {
    if (!p || typeof p !== 'object') return null;
    const ms = p.mainSong || p.mainTrack || {};
    const nid = String(ms.id || p.mainTrackId || p.mainSongId || '').trim();
    if (!/^\d+$/.test(nid)) return null;
    const radio = p.radio || {};
    const dj = p.dj || {};
    const alb = ms.album || ms.al || {};
    const pic = fixPic(p.coverUrl || radio.picUrl || alb.picUrl || alb.blurPicUrl || ms.pic || '');
    let dur = Number(p.duration || ms.duration || ms.dt || 0);
    if (dur > 10000) dur = Math.round(dur / 1000);
    return {
      nid: nid,
      name: String(p.name || ms.name || ('网易云播客-' + (p.id || nid))).trim(),
      artist: String(dj.nickname || radio.name || ms.artist || '网易云播客').trim(),
      album: String(radio.name || '').trim() || '网易云播客',
      pic: pic,
      dur: Math.max(0, dur),
      lrc: '',
      kind: 'podcast',
      programId: String(p.id || '')
    };
  }

  /* /dj/program/detail 回包：{program:{...}}（也兼容 {data:{program}} 与自建接口回包） */
  function parseProgramDetail(text) {
    let j = null;
    try { j = JSON.parse(String(text == null ? '' : text)); } catch (e) { return null; }
    if (!j || typeof j !== 'object') return null;
    const p = j.program || (j.data && j.data.program) || (j.data && j.data.programDetail) || null;
    if (!p) return null;
    return parseProgramObj(p);
  }

  /* /dj/program/byradio 回包：{programs:[...]} 或 [{...}] */
  function parseRadioPrograms(text) {
    let j = null;
    try { j = JSON.parse(String(text == null ? '' : text)); } catch (e) { return []; }
    if (!j || typeof j !== 'object') return [];
    let arr = null;
    if (Array.isArray(j.programs)) arr = j.programs;
    else if (j.data && Array.isArray(j.data.programs)) arr = j.data.programs;
    else if (Array.isArray(j.data)) arr = j.data;
    else if (Array.isArray(j)) arr = j;
    if (!arr) return [];
    const out = [];
    const seen = {};
    for (let i = 0; i < arr.length; i++) {
      const row = parseProgramObj(arr[i]);
      if (!row || seen[row.nid]) continue;
      seen[row.nid] = 1;
      out.push(row);
    }
    return out;
  }

  /* 从粘贴文本里认出网易云歌曲 ID / 歌单 / 播客节目 / 电台链接 / 直链；短链单列交回界面提示 */
  function extractNcmInput(text) {
    const songs = [];
    const playlists = [];
    const programs = [];
    const radios = [];
    const urls = [];
    const shorts = [];
    const seenS = {};
    const seenP = {};
    const seenPr = {};
    const seenR = {};
    const seenU = {};
    function addS(id) { id = String(id); if (/^\d+$/.test(id) && !seenS[id]) { seenS[id] = 1; songs.push(id); } }
    function addP(id) { id = String(id); if (/^\d+$/.test(id) && !seenP[id]) { seenP[id] = 1; playlists.push(id); } }
    function addPr(id) { id = String(id); if (/^\d+$/.test(id) && !seenPr[id]) { seenPr[id] = 1; programs.push(id); } }
    function addR(id) { id = String(id); if (/^\d+$/.test(id) && !seenR[id]) { seenR[id] = 1; radios.push(id); } }
    const lines = String(text == null ? '' : text).split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (/(?:^|[\s/])163cn\.tv\/[\w-]+/i.test(line)) {
        const m = line.match(/(?:https?:\/\/)?163cn\.tv\/[\w-]+/i);
        if (m && shorts.indexOf(m[0]) < 0) shorts.push(m[0]);
        continue;
      }
      let m = line.match(/[\/#]program\?(?:[^\s#]*?&)?id=(\d+)/i) || line.match(/\/program\/(\d+)/i) || line.match(/(?:^|\s)program[:：]?\s*(\d{5,})/i);
      if (m) { addPr(m[1]); continue; }
      m = line.match(/[\/#]djradio\?(?:[^\s#]*?&)?id=(\d+)/i) || line.match(/\/djradio\/(\d+)/i) || line.match(/[\/#]radio\?[^\s#]*?id=(\d+)/i) || line.match(/(?:^|\s)(?:dj)?radio[:：]?\s*(\d{5,})/i);
      if (m) { addR(m[1]); continue; }
      m = line.match(/\/playlist[^\s]*?[?&#]id=(\d+)/i) || line.match(/(?:^|\s)playlist[:：]?\s*(\d{5,})/i);
      if (m) { addP(m[1]); continue; }
      m = line.match(/\/song[^\s]*?[?&#]id=(\d+)/i) || line.match(/[?&]id=(\d+)[^\s]*\.mp3/i) || line.match(/\/song\/(\d{4,})/i);
      if (m) { addS(m[1]); continue; }
      if (/^\d{5,}$/.test(line)) { addS(line); continue; }
      if (/^https?:\/\/\S+\.(?:mp3|m4a|flac|wav|aac|ogg|oga|opus)(?:\?[^\s]*)?$/i.test(line)) {
        const u = line.replace(/^http:\/\//i, 'https://');
        if (!seenU[u]) { seenU[u] = 1; urls.push(u); }
        continue;
      }
      m = line.match(/(?:music\.163\.com|y\.music\.163\.com)[^\s]*/i);
      if (m) {
        const tail = m[0].match(/[?&#]id=(\d+)/);
        if (tail) {
          if (/djradio|radio/i.test(m[0])) addR(tail[1]);
          else if (/program/i.test(m[0])) addPr(tail[1]);
          else if (/playlist/i.test(m[0])) addP(tail[1]);
          else addS(tail[1]);
        }
      }
    }
    return { songs: songs, playlists: playlists, programs: programs, radios: radios, urls: urls, shorts: shorts };
  }

  /* 程序化封面配色（没有封面图时使用） */
  const PALETTES = [
    ['#5a4338', '#bf9c84', '#faf3ea'],
    ['#4a574e', '#9fae9f', '#f5f6f1'],
    ['#46545c', '#97a8b0', '#f2f5f5'],
    ['#5b5145', '#b5a58f', '#f8f4ec'],
    ['#5c4848', '#c0a19d', '#faf3f1'],
    ['#3f3b38', '#a69d93', '#f6f4f0']
  ];
  function hashString(s) {
    const str = String(s == null ? '' : s);
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function paletteFor(id) {
    const p = PALETTES[hashString(id) % PALETTES.length];
    return { a: p[0], b: p[1], ink: p[2], seed: hashString(id) };
  }

  return {
    MODES: MODES,
    MODE_LABEL: MODE_LABEL,
    SOURCE_LABEL: SOURCE_LABEL,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    METING_BASES: METING_BASES,
    SEARCH_VKEYS: SEARCH_VKEYS,
    SEARCH_METO: SEARCH_METO,
    HOT_PLAYLISTS: HOT_PLAYLISTS,
    clamp: clamp,
    normSettings: normSettings,
    modeLabel: modeLabel,
    formatTime: formatTime,
    parseLrc: parseLrc,
    parseLyricResponse: parseLyricResponse,
    isBadLyricPayload: isBadLyricPayload,
    lyricAt: lyricAt,
    pickExcerpt: pickExcerpt,
    nextIndex: nextIndex,
    prevIndex: prevIndex,
    cycleMode: cycleMode,
    resolveInvite: resolveInvite,
    canInvite: canInvite,
    rollInvite: rollInvite,
    rollChance: rollChance,
    rollTrackEnd: rollTrackEnd,
    metingUrl: metingUrl,
    ncmOuterUrl: ncmOuterUrl,
    ncmSongUrlPath: ncmSongUrlPath,
    ncmSongUrlLegacyPath: ncmSongUrlLegacyPath,
    audioHttpsUrl: audioHttpsUrl,
    parseNcmSongUrl: parseNcmSongUrl,
    ncmProbeUrl: ncmProbeUrl,
    classifyNcmHead: classifyNcmHead,
    NCM_FULL_MIN: NCM_FULL_MIN,
    fixPic: fixPic,
    parseMetingList: parseMetingList,
    parseVkeysSearch: parseVkeysSearch,
    parseMetoSearch: parseMetoSearch,
    parseOwnSongs: parseOwnSongs,
    parseOwnPlaylists: parseOwnPlaylists,
    parseProgramObj: parseProgramObj,
    parseProgramDetail: parseProgramDetail,
    parseRadioPrograms: parseRadioPrograms,
    extractNcmInput: extractNcmInput,
    hashString: hashString,
    paletteFor: paletteFor
  };
});
