/* ============================================================
   联系人状态：聊天状态 + 心情状态（两张独立字卡库）
   - 系统预设字卡 + 自行添加字卡一起参与随机
   - 状态按联系人独立保存，不随页面刷新重置
   - 只有超过持续时间后才重新抽取
   ============================================================ */
(function(){
  "use strict";

  var CONTACT_ID = 'ta';
  var CHAT_KEY = 'yanio.status.chat.cards.v1';
  var MOOD_KEY = 'yanio.status.mood.cards.v1';
  var STATE_KEY = 'yanio.status.state.v1';
  var SS = window.Y && window.Y.statusState;
  var STATUS_DISABLED_KEY = 'yanio.status.disabled.v1';
  var HISTORY_LIMIT = 60;

  /* ---------- 系统预设：聊天状态 ---------- */
  var CHAT_PRESETS = [
    { text: '在线', tone: 'online', weight: 50 },
    { text: '刚刚在线', tone: 'justnow', weight: 5 },
    { text: '正在上线', tone: 'connecting', weight: 0 },
    { text: '重新连接中', tone: 'connecting', weight: 0 },
    { text: '忙碌', tone: 'busy', weight: 10 },
    { text: '请勿打扰', tone: 'dnd', weight: 5 },
    { text: '暂时离开', tone: 'away', weight: 10 },
    { text: '稍后回复', tone: 'later', weight: 5 },
    { text: '休息中', tone: 'rest', weight: 8 },
    { text: '隐身', tone: 'invisible', weight: 3 },
    { text: '离线', tone: 'offline', weight: 4 }
  ].map(function(c, i){
    c.id = 'sys-chat-' + i;
    c.system = true;
    return c;
  });

  /* ---------- 系统预设：心情状态 ---------- */
  var MOOD_GROUPS = [
    ['开心愉快', [['😊','开心'], ['😄','高兴'], ['🥰','愉快'], ['🤩','兴奋'], ['😆','快乐'], ['💕','满足'], ['🎉','惊喜'], ['☀️','幸福']]],
    ['甜蜜心动', [['💗','心动'], ['🥰','甜蜜'], ['☺️','害羞'], ['💭','想念'], ['💓','期待'], ['💞','温柔'], ['❤️','眷恋'], ['💘','爱意满满']]],
    ['平静放松', [['😌','平静'], ['🌷','安心'], ['🍃','放松'], ['☕','悠闲'], ['💤','慵懒'], ['🌤️','惬意'], ['🤍','宁静'], ['🌙','安稳']]],
    ['活泼有趣', [['😏','调皮'], ['⚡','活跃'], ['🤔','好奇'], ['✨','兴致勃勃'], ['😜','淘气'], ['😎','得意'], ['🐾','俏皮'], ['🌟','精神不错']]],
    ['低落情绪', [['😔','失落'], ['😢','难过'], ['🥺','委屈'], ['🌧️','低落'], ['😕','郁闷'], ['🌫️','惆怅'], ['💧','伤心'], ['🫥','孤单']]],
    ['疲惫状态', [['😴','疲惫'], ['🥱','困倦'], ['💤','想睡'], ['😪','没精神'], ['🛌','懒洋洋'], ['😵','迷迷糊糊'], ['🌙','有些累']]],
    ['其他情绪', [['😳','紧张'], ['🙈','害羞'], ['🤷','犹豫'], ['😮','惊讶'], ['😑','无聊'], ['🫧','发呆'], ['😣','烦躁'], ['📖','专注']]]
  ];

  var MOOD_PRESETS = [];
  MOOD_GROUPS.forEach(function(group, gi){
    group[1].forEach(function(m, mi){
      MOOD_PRESETS.push({
        id: 'sys-mood-' + gi + '-' + mi,
        text: m[1],
        emoji: m[0],
        group: group[0],
        system: true
      });
    });
  });

  var status = document.getElementById('status');
  var sheet = null;
  var meSheet = null;
  var requestSheet = null;
  var historySheet = null;
  var historyWho = 'ta';
  var historyType = 'all';
  var RK = (window.Y && window.Y.recordkit) || {};
  var historyState = RK.createState();
  var lastAutoId = '';
  var noteShown = '';
  var POV = /(?:^|[?&])pov=ta(?:&|$)/.test(location.search);
  var ME_ID = 'me';
  /* 真实预览：照常渲染当前状态，但绝不改写状态存储 */
  var PREVIEW = !!window.YANIO_PREVIEW;
  /* 桌面应用中心卸载「聊天」后：停止联系人到期换状态、换我的状态与申请弹窗 */
  function appOffChat(){
    try {
      var top = window.top || window.parent || window;
      var H = top && top.Home;
      return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('chat'));
    } catch(e) { return false; }
  }

  function readJSON(key, fallback){
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch(e) { return fallback; }
  }
  function writeJSON(key, value){
    if(PREVIEW) return false;
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch(e){
      try { console.warn('[yanio] 状态写入失败', key, e); } catch(err) {}
      return false;
    }
  }
  /* 多联系人状态读写：默认联系人 ta 沿用旧顶层结构，其他联系人走 statusState 分桶；
     优先用当前聊天档案里的联系人 id，避开通讯录先切、聊天档案后切的短暂错位 */
  function chatDocCid(){
    try { var d = readChatDoc(); if(d && d.profile && d.profile.id) return String(d.profile.id); } catch(e) {}
    return '';
  }
  function stateCid(){ return SS ? (chatDocCid() || SS.activeId()) : CONTACT_ID; }
  function stateOf(all, who, create){
    if(SS) return SS.state(all, stateCid(), who, create);
    if(create && (!all[who] || typeof all[who] !== 'object')) all[who] = {};
    return all[who] && typeof all[who] === 'object' ? all[who] : {};
  }
  function histArr(all, who, type, create){
    if(SS) return SS.history(all, stateCid(), who, type, create);
    return historyList(all, who, type, create);
  }
  function noteOf(all){ return SS ? SS.getNote(all, stateCid()) : (all && all.statusNote); }
  function setNoteOf(all, note){ if(SS) SS.setNote(all, stateCid(), note); else all.statusNote = note; }
  function clearNoteOf(all){ if(SS) SS.clearNote(all, stateCid()); else delete all.statusNote; }
  function autoAtOf(all){ return SS ? SS.getAutoAt(all, stateCid()) : (Number(all && all.autoAt) || 0); }
  function setAutoAtOf(all, ts){ if(SS) SS.setAutoAt(all, stateCid(), ts); else all.autoAt = ts; }
  function weightNum(v, def){
    var n = Number(v);
    var fallback = def == null ? 1 : def;
    if(!isFinite(n)) return fallback;
    return Math.max(0, Math.min(100, Math.round(n)));
  }
  function activeContactId(){
    var dc = chatDocCid();
    if(dc) return dc;
    try { if(window.Y && Y.contacts && Y.contacts.activeId) return Y.contacts.activeId() || 'ta'; } catch(e) {}
    return 'ta';
  }
  /* 自行添加的状态 / 心情字卡分公用与专属：公用存原键，专属存 <键>.<联系人id>。
     抽卡时两边一起合并；按 id 或内容去重，专属在前（同名时专属优先）。 */
  function customList(key){
    var out = [], seen = {};
    function push(arr){
      if(!Array.isArray(arr)) return;
      arr.forEach(function(c){
        if(!c || typeof c.text !== 'string' || !c.text.trim()) return;
        var k = String(c.id || '') + '|' + c.emoji + '|' + c.text;
        var k2 = String(c.emoji || '') + '|' + String(c.text).trim();
        if(seen[k] || seen[k2]) return;
        seen[k] = 1; seen[k2] = 1;
        out.push(c);
      });
    }
    var cid = activeContactId();
    if(cid && cid !== 'public') push(readJSON(key + '.' + cid, []));
    push(readJSON(key, []));
    return out;
  }

  /* ---------- 合并系统预设与自定义字卡 ---------- */
  function statusDisabled(){
    var d = readJSON(STATUS_DISABLED_KEY, {});
    return d && typeof d === 'object' ? d : {};
  }
  /* 整组关闭时看例外启用白名单；预设与自定义同规则（与桌面字卡库一致） */
  function cardOff(dis, gKey, mapKey, onKey, c){
    if(dis[gKey]) return !(dis[onKey] && dis[onKey][c.id]);
    return !!(dis[mapKey] && dis[mapKey][c.id]);
  }

  function allChatCards(){
    var dis = statusDisabled();
    var out = CHAT_PRESETS.filter(function(c){ return !cardOff(dis, 'chatGroup', 'chatCards', 'chatOn', c); }).map(function(c){
      var map = (dis.chatWeights && typeof dis.chatWeights === 'object') ? dis.chatWeights : {};
      var w = Object.prototype.hasOwnProperty.call(map, String(c.id)) ? weightNum(map[String(c.id)], weightNum(c.weight, 5)) : weightNum(c.weight, 5);
      return Object.assign({}, c, { weight: w });
    });
    var seen = {};
    out.forEach(function(c){ seen[c.text] = 1; });
    customList(CHAT_KEY).forEach(function(c, i){
      var text = String(c.text).trim().slice(0, 12);
      if(!text || seen[text]) return;
      var card = {
        id: String(c.id || ('cus-chat-' + i)),
        text: text,
        tone: c.tone || 'online',
        weight: weightNum(c.weight, 5),
        custom: true
      };
      if(cardOff(dis, 'chatGroup', 'chatCards', 'chatOn', card)) return;
      seen[text] = 1;
      out.push(card);
    });
    return out;
  }
  function allMoodCards(){
    var dis = statusDisabled();
    var out = MOOD_PRESETS.filter(function(c){ return !cardOff(dis, 'moodGroup', 'moodCards', 'moodOn', c); }).map(function(c){
      var map = (dis.moodWeights && typeof dis.moodWeights === 'object') ? dis.moodWeights : {};
      var w = Object.prototype.hasOwnProperty.call(map, String(c.id)) ? weightNum(map[String(c.id)], 1) : 1;
      return Object.assign({}, c, { weight: w });
    });
    var seen = {};
    out.forEach(function(c){ seen[c.emoji + '|' + c.text] = 1; });
    customList(MOOD_KEY).forEach(function(c, i){
      var text = String(c.text).trim().slice(0, 8);
      var emoji = String(c.emoji || '💬').trim().slice(0, 4) || '💬';
      if(!text || seen[emoji + '|' + text]) return;
      var card = {
        id: String(c.id || ('cus-mood-' + i)),
        text: text,
        emoji: emoji,
        group: c.group || '自定义',
        weight: weightNum(c.weight, 1),
        custom: true
      };
      if(cardOff(dis, 'moodGroup', 'moodCards', 'moodOn', card)) return;
      seen[emoji + '|' + text] = 1;
      out.push(card);
    });
    return out;
  }

  function findCard(list, id){
    if(id == null || id === '') return null;
    var key = String(id);
    for(var i = 0; i < list.length; i++){ if(String(list[i].id) === key) return list[i]; }
    return null;
  }
  function pickChat(list){
    var pool = list.filter(function(c){ return Number(c.weight) > 0; });
    if(!pool.length) return { id: 'fallback-chat', text: '在线', tone: 'online', weight: 1 };
    var total = pool.reduce(function(n, c){ return n + Number(c.weight); }, 0);
    var r = Math.random() * total;
    for(var i = 0; i < pool.length; i++){
      r -= Number(pool[i].weight);
      if(r < 0) return pool[i];
    }
    return pool[pool.length - 1];
  }
  function pickMood(list){
    if(!list.length) return { id: 'fallback-mood', text: '平静', emoji: '😌', group: '', system: true };
    var pool = list.filter(function(c){ return Number(c.weight == null ? 1 : c.weight) > 0; });
    if(!pool.length) return { id: 'fallback-mood', text: '平静', emoji: '😌', group: '', system: true };
    var total = pool.reduce(function(n, c){ return n + Number(c.weight == null ? 1 : c.weight); }, 0);
    var r = Math.random() * total;
    for(var i = 0; i < pool.length; i++){
      r -= Number(pool[i].weight == null ? 1 : pool[i].weight);
      if(r < 0) return pool[i];
    }
    return pool[pool.length - 1];
  }
  function randInt(min, max){
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  /* ---------- 我的状态（梦女） ---------- */
  function readChatDoc(){
    try {
      var d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      return d && Array.isArray(d.messages) ? d : null;
    } catch(e) { return null; }
  }
  function notifyMe(){
    try { document.dispatchEvent(new CustomEvent('yanio-status-me')); } catch(e) {}
  }
  function cleanEmoji(v){
    return Array.from(String(v || '💬')).slice(0, 8).join('');
  }

  /* ---------- 状态历史记录 ----------
     存在 yanio.status.state.v1 的 history：{ ta:{chat,mood}, me:{chat,mood} }，
     每条保存当时的值快照，字卡后来改名 / 删除也能正常回看。 */
  function chatKey(c){
    return String((c && c.id) || '') + '\u0001' + String((c && c.text) || '') + '\u0001' + String((c && c.tone) || '');
  }
  function moodKey(m){
    return String((m && m.id) || '') + '\u0001' + String((m && m.text) || '') + '\u0001' + String((m && m.emoji) || '');
  }
  function chatEntry(c, at, by){
    return {
      id: String((c && c.id) || ''),
      text: String((c && c.text) || '在线').slice(0, 24),
      tone: (c && c.tone) || 'online',
      at: Number(at) || Date.now(),
      by: by || ''
    };
  }
  function moodEntry(m, at, by){
    return {
      id: String((m && m.id) || ''),
      text: String((m && m.text) || '').slice(0, 24),
      emoji: cleanEmoji(m && m.emoji),
      at: Number(at) || Date.now(),
      by: by || ''
    };
  }
  function historyList(all, who, type, create){
    if(!all || typeof all !== 'object') return [];
    var h = all.history;
    if(!h || typeof h !== 'object'){
      if(!create) return [];
      h = all.history = {};
    }
    var w = h[who];
    if(!w || typeof w !== 'object'){
      if(!create) return [];
      w = h[who] = {};
    }
    var arr = w[type];
    if(!Array.isArray(arr)){
      if(!create) return [];
      arr = w[type] = [];
    }
    return arr;
  }
  function historySeed(all, who, type, entry){
    if(!entry) return false;
    var arr = histArr(all, who, type, true);
    if(arr.length) return false;
    arr.push(entry);
    return true;
  }
  function historyPush(all, who, type, entry){
    if(!entry) return false;
    var arr = histArr(all, who, type, true);
    arr.push(entry);
    if(arr.length > HISTORY_LIMIT) arr.splice(0, arr.length - HISTORY_LIMIT);
    return true;
  }

  function meInfo(){
    var all = readJSON(STATE_KEY, {});
    if(!all || typeof all !== 'object') all = {};
    var me = stateOf(all, ME_ID, true);
    var dirty = false;
    if(!me.chat || !me.chat.text){
      var c = pickChat(allChatCards());
      me.chat = { id: c.id, text: c.text, tone: c.tone, at: Date.now(), until: 0, by: 'default' };
      dirty = true;
    }
    if(!me.mood || !me.mood.text){
      var m = pickMood(allMoodCards());
      me.mood = { id: m.id, text: m.text, emoji: m.emoji, at: Date.now(), until: 0, by: 'default' };
      dirty = true;
    }
    if(historySeed(all, ME_ID, 'chat', chatEntry(me.chat, me.chat.at, me.chat.by))) dirty = true;
    if(historySeed(all, ME_ID, 'mood', moodEntry(me.mood, me.mood.at, me.mood.by))) dirty = true;
    if(dirty){ writeJSON(STATE_KEY, all); }
    return { chat: me.chat, mood: me.mood, state: me };
  }
  function setMeChat(card){
    var all = readJSON(STATE_KEY, {}) || {};
    var me = stateOf(all, ME_ID, true);
    var old = me.chat && typeof me.chat === 'object' ? me.chat : null;
    var next = {
      id: String(card.id || ''),
      text: String(card.text || '在线').slice(0, 24),
      tone: card.tone || 'online',
      at: Date.now(), until: 0, by: card.by || 'me'
    };
    if(old) historySeed(all, ME_ID, 'chat', chatEntry(old, old.at, old.by));
    if(!old || chatKey(old) !== chatKey(next)) historyPush(all, ME_ID, 'chat', chatEntry(next, next.at, next.by));
    me.chat = next;
    var ok = writeJSON(STATE_KEY, all);
    notifyMe();
    return ok;
  }
  function setMeMood(card){
    var all = readJSON(STATE_KEY, {}) || {};
    var me = stateOf(all, ME_ID, true);
    var old = me.mood && typeof me.mood === 'object' ? me.mood : null;
    var next = {
      id: String(card.id || ''),
      text: String(card.text || '').slice(0, 24),
      emoji: cleanEmoji(card.emoji),
      at: Date.now(), until: 0, by: card.by || 'me'
    };
    if(old) historySeed(all, ME_ID, 'mood', moodEntry(old, old.at, old.by));
    if(!old || moodKey(old) !== moodKey(next)) historyPush(all, ME_ID, 'mood', moodEntry(next, next.at, next.by));
    me.mood = next;
    var ok = writeJSON(STATE_KEY, all);
    notifyMe();
    return ok;
  }
  function setMe(chat, mood){
    var all = readJSON(STATE_KEY, {}) || {};
    var me = stateOf(all, ME_ID, true);
    if(chat){
      var oldChat = me.chat && typeof me.chat === 'object' ? me.chat : null;
      var nextChat = {
        id: chat.id || '',
        text: String(chat.text || '在线').slice(0, 24),
        tone: chat.tone || 'online',
        at: Date.now(), until: 0, by: chat.by || 'me'
      };
      if(oldChat) historySeed(all, ME_ID, 'chat', chatEntry(oldChat, oldChat.at, oldChat.by));
      if(!oldChat || chatKey(oldChat) !== chatKey(nextChat)) historyPush(all, ME_ID, 'chat', chatEntry(nextChat, nextChat.at, nextChat.by));
      me.chat = nextChat;
    }
    if(mood){
      var oldMood = me.mood && typeof me.mood === 'object' ? me.mood : null;
      var nextMood = {
        id: mood.id || '',
        text: String(mood.text || '').slice(0, 24),
        emoji: cleanEmoji(mood.emoji),
        at: Date.now(), until: 0, by: mood.by || 'me'
      };
      if(oldMood) historySeed(all, ME_ID, 'mood', moodEntry(oldMood, oldMood.at, oldMood.by));
      if(!oldMood || moodKey(oldMood) !== moodKey(nextMood)) historyPush(all, ME_ID, 'mood', moodEntry(nextMood, nextMood.at, nextMood.by));
      me.mood = nextMood;
    }
    writeJSON(STATE_KEY, all);
    notifyMe();
  }
  function renderMe(el){
    if(!el) return;
    var info = meInfo();
    el.innerHTML = '';
    el.appendChild(dotFor(info.chat.tone));
    var t = document.createElement('span');
    t.className = 'st-chat';
    t.textContent = info.chat.text;
    el.appendChild(t);
    el.appendChild(document.createTextNode(' '));
    var mood = document.createElement('span');
    mood.className = 'st-mood';
    var emoji = document.createElement('span');
    emoji.className = 'st-emoji';
    emoji.textContent = info.mood.emoji;
    var mt = document.createElement('span');
    mt.className = 'st-mood-text';
    mt.textContent = info.mood.text;
    mood.appendChild(emoji);
    mood.appendChild(mt);
    el.appendChild(mood);
  }

  /* ---------- 梦角主动换我的状态 ---------- */
  function autoCfg(){
    return (window.Y && window.Y.statusConfig) ? window.Y.statusConfig.load()
      : { enabled: true, directProb: 15, requestProb: 25, cooldownMin: 30, cooldownMinUnit: 'min' };
  }
  function cfgCoolMs(cfg){
    try { if(window.Y && window.Y.util && window.Y.util.timeMs) return window.Y.util.timeMs(cfg.cooldownMin, cfg.cooldownMinUnit, 30, 'min'); } catch(e){}
    return Math.max(1, Number(cfg.cooldownMin) || 30) * 60000;
  }
  /* 状态变化通知：前台桌面横幅 + 后台系统通知都交给顶层 Y.system.notify */
  function notifyStatusChange(body, at){
    if(PREVIEW || appOffChat() || !body) return;
    try {
      var sc = window.Y && window.Y.statusConfig;
      if(sc && typeof sc.notifyChange === 'function'){
        sc.notifyChange(displayNames().peer, body, at || Date.now(), stateCid());
      }
    } catch(e) {}
  }
  function directChange(){
    if(appOffChat()) return;
    var c = pickChat(allChatCards());
    var m = pickMood(allMoodCards());
    setMe(Object.assign({}, c, { by: 'ta' }), Object.assign({}, m, { by: 'ta' }));
    var names = displayNames();
    var statusText = c.text + ' · ' + m.emoji + m.text;
    showStatusNote(names.peer + '把你的状态改成了：' + statusText);
    notifyStatusChange('把你的状态改成了：' + statusText);
  }
  /* 状态变化提示：未读聊天时也记在 statusNote 里，刷新 / 之后打开聊天仍在。
     传 at 用于刷新后按同一时刻去重；不传则用当前时间。 */
  function noteDay(ts){
    var d = new Date(Number(ts) || 0);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  /* 提示按发生时间落回聊天记录里，不能一律插在最末尾：
     否则刷新 / 切换联系人 / 重新铺开消息后，旧提示会跑到最新一条消息下面。 */
  function statusNoteRef(chatEl, typing, ts, skip){
    if(ts){
      var nodes = chatEl.children;
      for(var i = 0; i < nodes.length; i++){
        var n = nodes[i];
        if(n === typing || n === skip || !n.classList) continue;
        var t = n.dataset ? Number(n.dataset.at) || 0 : 0;
        if(!t || t <= ts) continue;
        /* 同一个日期头下的提示放在日期头后面，不抢在日期头上面 */
        if(n.classList.contains('date-chip') && noteDay(t) === noteDay(ts)){
          var next = n.nextElementSibling;
          while(next && next.classList && next.classList.contains('date-chip')) next = next.nextElementSibling;
          return next || typing || null;
        }
        return n;
      }
    }
    return typing || null;
  }
  function placeStatusNote(line, at){
    var chatEl = document.getElementById('chat');
    if(!chatEl) return false;
    var typing = document.getElementById('typing');
    var ref = statusNoteRef(chatEl, typing, Number(at) || 0, line);
    if(line.parentNode === chatEl && line.nextElementSibling === ref) return true;
    chatEl.insertBefore(line, ref);
    return true;
  }
  function makeStatusNote(text, at){
    var line = document.createElement('div');
    line.className = 'sys-line status-note';
    var key = String(Number(at) || Date.now());
    line.dataset.statusNote = key;
    line.dataset.at = key;
    var span = document.createElement('span');
    span.textContent = text;
    line.appendChild(span);
    return line;
  }
  function appendStatusNote(text, at){
    var chatEl = document.getElementById('chat');
    if(!chatEl) return false;
    var ts = Number(at) || Date.now();
    var key = String(ts);
    var line = chatEl.querySelector('.sys-line.status-note[data-status-note="' + key + '"]');
    if(line){
      var span = line.querySelector('span');
      if(span && span.textContent !== text) span.textContent = text;
    }else{
      line = makeStatusNote(text, ts);
    }
    return placeStatusNote(line, ts);
  }
  function showStatusNote(text, at){
    if(appOffChat() || !text) return;
    var ts = Number(at) || Date.now();
    if(!PREVIEW){
      try {
        var all = readJSON(STATE_KEY, {}) || {};
        setNoteOf(all, { text: text, at: ts });
        writeJSON(STATE_KEY, all);
      } catch(e) {}
      noteShown = String(ts);
    }
    if(PREVIEW || POV) return;
    appendStatusNote(text, ts);
  }
  function renderStatusNote(){
    if(POV || PREVIEW || appOffChat()) return;
    var all = readJSON(STATE_KEY, {});
    var note = noteOf(all);
    if(!note || !note.text) return;
    if(Date.now() - (Number(note.at) || 0) > 24 * 3600e3){
      clearNoteOf(all);
      writeJSON(STATE_KEY, all);
      return;
    }
    var key = String(note.at);
    var chatEl = document.getElementById('chat');
    if(!chatEl) return;
    /* 聊天记录异步 hydrate 会重铺 #chat，节点被清掉时要再补回来 */
    if(noteShown === key && chatEl.querySelector('.sys-line.status-note[data-status-note="' + key + '"]')) return;
    if(appendStatusNote(note.text, note.at)) noteShown = key;
  }
  function showRequest(){
    if(PREVIEW || appOffChat()) return;
    if(!requestSheet) requestSheet = buildRequest();
    requestSheet.hidden = false;
  }
  function chatVisible(){
    try {
      var fe = window.frameElement;
      if(fe && (fe.offsetParent === null || fe.getBoundingClientRect().width === 0)) return false;
    } catch(e) {}
    var chatEl = document.getElementById('chat');
    return !!(chatEl && chatEl.getBoundingClientRect().width > 0 && !document.hidden);
  }
  function checkAuto(){
    if(POV || appOffChat()) return;
    if(!chatVisible()) return;
    var cfg = autoCfg();
    if(!cfg.enabled) return;
    var doc = readChatDoc();
    if(!doc) return;
    var list = doc.messages || [];
    var last = list[list.length - 1];
    if(!last || last.from !== 'ta' || last.viaPhone || last.id === lastAutoId) return;
    lastAutoId = last.id;
    var all = readJSON(STATE_KEY, {}) || {};
    var now = Date.now();
    var autoAt = autoAtOf(all);
    if(autoAt && now - autoAt < cfgCoolMs(cfg)) return;
    setAutoAtOf(all, now);
    writeJSON(STATE_KEY, all);
    var r = Math.random() * 100;
    if(r < cfg.directProb) directChange();
    else if(r < cfg.directProb + cfg.requestProb) showRequest();
  }

  /* ---------- 读取 / 续期状态 ---------- */
  function ensure(){
    var now = Date.now();
    var all = readJSON(STATE_KEY, {});
    if(!all || typeof all !== 'object') all = {};
    var cur = stateOf(all, CONTACT_ID, true);
    var dirty = false;
    var hadOldChat = !!(cur.chat && (cur.chat.id || cur.chat.until));
    var hadOldMood = !!(cur.mood && (cur.mood.id || cur.mood.until));

    var chats = allChatCards();
    var moods = allMoodCards();
    var oldChatCard = cur.chat ? findCard(chats, cur.chat.id) : null;
    var oldMoodCard = cur.mood ? findCard(moods, cur.mood.id) : null;
    var chat = oldChatCard;
    var mood = oldMoodCard;
    var chatChanged = false;
    var moodChanged = false;

    if(!chat || !cur.chat || !cur.chat.until || cur.chat.until <= now){
      chat = pickChat(chats);
      chatChanged = !hadOldChat || !oldChatCard || chatKey(oldChatCard) !== chatKey(chat);
      cur.chat = { id: chat.id, at: now, until: now + randInt(10, 60) * 60000 };
      dirty = true;
    }
    if(chatChanged){
      historyPush(all, CONTACT_ID, 'chat', chatEntry(chat, cur.chat.at, 'auto'));
    }else if(chat && historySeed(all, CONTACT_ID, 'chat', chatEntry(chat, cur.chat.at, 'auto'))){
      dirty = true;
    }

    if(!mood || !cur.mood || !cur.mood.until || cur.mood.until <= now){
      mood = pickMood(moods);
      moodChanged = !hadOldMood || !oldMoodCard || moodKey(oldMoodCard) !== moodKey(mood);
      cur.mood = { id: mood.id, at: now, until: now + randInt(20, 120) * 60000 };
      dirty = true;
    }
    if(moodChanged){
      historyPush(all, CONTACT_ID, 'mood', moodEntry(mood, cur.mood.at, 'auto'));
    }else if(mood && historySeed(all, CONTACT_ID, 'mood', moodEntry(mood, cur.mood.at, 'auto'))){
      dirty = true;
    }

    if(dirty){
      writeJSON(STATE_KEY, all);
    }
    /* 联系人自己到期换状态：和「梦角把你的状态改成了」同一颗系统提示胶囊 */
    if((chatChanged || moodChanged) && (hadOldChat || hadOldMood) && !PREVIEW){
      var names = displayNames();
      var statusText = (chat.text || '') + ' · ' + (mood.emoji || '') + (mood.text || '');
      showStatusNote(names.peer + '把自己的状态改成了：' + statusText);
      notifyStatusChange('把自己的状态改成了：' + statusText);
    }
    return { state: cur, chat: chat, mood: mood };
  }

  function hm(ts){
    var d = new Date(ts || Date.now());
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  /* 联系人昵称 / 我的昵称：以聊天档案为准，回退到外观里的昵称。
     默认昵称（联系人 / 用户 及旧版 言 / 序 / 我）不算改过，直接显示 梦角 / 我。 */
  function isDefaultPeerName(n){
    return !n || n === '联系人' || n === 'TA' || n === 'ta' || n === '梦角' || n === '言';
  }
  function isDefaultMeName(n){
    return !n || n === '用户' || n === '我' || n === '你' || n === '序';
  }
  function displayNames(){
    var d = null, st = null;
    try { d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null'); } catch(e) {}
    try { st = JSON.parse(localStorage.getItem('yanio.chat.style.v1') || 'null'); } catch(e) {}
    var p = (d && d.profile) || {};
    var s = (st && typeof st === 'object') ? st : {};
    var peer = String(p.name || s.peer || '').trim();
    var me = String(p.me || s.me || '').trim();
    return {
      peer: isDefaultPeerName(peer) ? '梦角' : peer,
      me: isDefaultMeName(me) ? '我' : me
    };
  }
  /* 我的状态是谁换的：梦角换的 / 自己换的 */
  function byLine(by, names){
    if(by === 'ta') return names.peer + '为' + names.me + '更换的状态';
    if(by === 'me') return names.me + '更换了状态';
    return '';
  }
  function setByLine(el, text){
    if(!el) return;
    el.textContent = text;
    el.style.display = text ? '' : 'none';
  }

  function dotFor(tone){
    var i = document.createElement('i');
    i.className = 'st-dot tone-' + (tone || 'online');
    return i;
  }

  /* 卸载「聊天」后收起可能还开着的弹层 */
  function closeSheets(){
    [sheet, meSheet, requestSheet, historySheet].forEach(function(el){ if(el) el.hidden = true; });
  }
  /* ---------- 顶栏渲染 ---------- */
  function render(){
    if(!status) return;
    if(appOffChat()){ closeSheets(); return; }
    if(status.classList.contains('st-typing')) return;
    var info = ensure();
    status.innerHTML = '';
    status.appendChild(dotFor(info.chat.tone));

    var chatText = document.createElement('span');
    chatText.className = 'st-chat';
    chatText.textContent = info.chat.text;
    status.appendChild(chatText);

    status.appendChild(document.createTextNode(' '));

    var mood = document.createElement('span');
    mood.className = 'st-mood';
    var emoji = document.createElement('span');
    emoji.className = 'st-emoji';
    emoji.textContent = info.mood.emoji;
    var moodText = document.createElement('span');
    moodText.className = 'st-mood-text';
    moodText.textContent = info.mood.text;
    mood.appendChild(emoji);
    mood.appendChild(moodText);
    status.appendChild(mood);

    status.setAttribute('aria-label', '联系人状态：' + info.chat.text + '，' + info.mood.emoji + info.mood.text + '。点击查看详情');
  }

  /* ---------- 状态详情 ---------- */
  function escHtml(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function buildSheet(){
    var el = document.createElement('div');
    el.className = 'st-sheet';
    el.hidden = true;
    el.innerHTML =
      '<div class="st-backdrop" data-st-close></div>' +
      '<div class="st-panel" role="dialog" aria-modal="true" aria-label="状态">' +
        '<div class="st-head"><b>状态</b><button class="st-close" type="button" data-st-close aria-label="关闭">×</button></div>' +
        '<div class="st-sec-t">梦角的在线状态</div>' +
        '<div class="st-row"><span class="st-k">聊天状态</span><span class="st-v" id="st-v-chat"></span></div>' +
        '<div class="st-row"><span class="st-k">心情状态</span><span class="st-v" id="st-v-mood"></span></div>' +
        '<div class="st-row"><span class="st-k">聊天状态更新</span><span class="st-v" id="st-v-chat-time"></span></div>' +
        '<div class="st-row"><span class="st-k">心情状态更新</span><span class="st-v" id="st-v-mood-time"></span></div>' +
        '<button class="st-hist-link" type="button" data-st-hist="ta">查看梦角的状态历史</button>' +
        '<div class="st-sec-t">我的在线状态</div>' +
        '<div class="st-row"><span class="st-k">聊天状态</span><span class="st-v" id="st-me-chat"></span></div>' +
        '<div class="st-row"><span class="st-k">心情状态</span><span class="st-v" id="st-me-mood"></span></div>' +
        '<div class="st-row"><span class="st-k">聊天状态更新</span><span class="st-vwrap"><span class="st-v" id="st-me-chat-time"></span><span class="st-by" id="st-me-chat-by"></span></span></div>' +
        '<div class="st-row"><span class="st-k">心情状态更新</span><span class="st-vwrap"><span class="st-v" id="st-me-mood-time"></span><span class="st-by" id="st-me-mood-by"></span></span></div>' +
        '<button class="st-hist-link" type="button" data-st-hist="me">查看我的状态历史</button>' +
        '<div class="st-note" id="st-note"></div>' +
        '<button class="st-go st-go-me" type="button" id="st-me-edit">更换我的状态</button>' +
        '<button class="st-go ghost" type="button" id="st-go">去字卡库添加 / 管理</button>' +
      '</div>';
    el.addEventListener('click', function(e){
      if(e.target.closest('[data-st-close]')){ closeSheet(); return; }
      var histBtn = e.target.closest('[data-st-hist]');
      if(histBtn){ openHistory(histBtn.dataset.stHist, 'all'); }
    });
    el.querySelector('#st-me-edit').addEventListener('click', function(){
      closeSheet();
      openMeSheet();
    });
    var go = el.querySelector('#st-go');
    go.addEventListener('click', function(){
      closeSheet();
      if(window.parent && window.parent !== window){
        try { window.parent.postMessage('yanio:cards', '*'); } catch(e) {}
      } else {
        location.href = 'index.html';
      }
    });
    (document.getElementById('app') || document.body).appendChild(el);
    return el;
  }

  function openSheet(){
    if(PREVIEW || appOffChat()) return;
    if(!sheet) sheet = buildSheet();
    var info = ensure();
    var vChat = sheet.querySelector('#st-v-chat');
    var vMood = sheet.querySelector('#st-v-mood');
    vChat.innerHTML = '';
    vChat.appendChild(dotFor(info.chat.tone));
    vChat.appendChild(document.createTextNode(info.chat.text));
    vMood.textContent = info.mood.emoji + ' ' + info.mood.text;
    sheet.querySelector('#st-v-chat-time').textContent = hm(info.state.chat.at);
    sheet.querySelector('#st-v-mood-time').textContent = hm(info.state.mood.at);

    var me = meInfo();
    var vMeChat = sheet.querySelector('#st-me-chat');
    var vMeMood = sheet.querySelector('#st-me-mood');
    vMeChat.innerHTML = '';
    vMeChat.appendChild(dotFor(me.chat.tone));
    vMeChat.appendChild(document.createTextNode(me.chat.text));
    vMeMood.textContent = me.mood.emoji + ' ' + me.mood.text;

    var names = displayNames();
    sheet.querySelector('#st-me-chat-time').textContent = hm(me.chat.at);
    sheet.querySelector('#st-me-mood-time').textContent = hm(me.mood.at);
    setByLine(sheet.querySelector('#st-me-chat-by'), byLine(me.chat.by, names));
    setByLine(sheet.querySelector('#st-me-mood-by'), byLine(me.mood.by, names));

    var chatCustom = customList(CHAT_KEY).length;
    var moodCustom = customList(MOOD_KEY).length;
    sheet.querySelector('#st-note').textContent =
      '字卡库：聊天状态 ' + allChatCards().length + ' 张 · 心情 ' + allMoodCards().length +
      ' 张，其中自定义 ' + (chatCustom + moodCustom) + ' 张。系统预设和自行添加的字卡一起随机。';
    sheet.hidden = false;
  }
  function closeSheet(){
    if(sheet) sheet.hidden = true;
  }

  /* ---------- 状态历史记录面板 ---------- */
  function fmtHistTime(ts){
    var d = new Date(Number(ts) || Date.now());
    var n = new Date();
    var t = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if(d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()) return '今天 ' + t;
    if(d.getFullYear() === n.getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + t;
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + t;
  }
  function histByLabel(by, who, names){
    if(who === 'ta') return by === 'auto' ? '自动更换' : '';
    if(by === 'ta') return names.peer + '更换';
    if(by === 'me') return names.me + '更换';
    if(by === 'default') return '初始状态';
    return '';
  }
  function buildHistorySheet(){
    var el = document.createElement('div');
    el.className = 'st-sheet st-sheet-hist';
    el.hidden = true;
    el.innerHTML =
      '<div class="st-backdrop" data-st-hist-close></div>' +
      '<div class="st-panel st-panel-hist" role="dialog" aria-modal="true" aria-label="状态历史记录">' +
        '<div class="st-head"><b>状态历史记录</b><button class="st-close" type="button" data-st-hist-close aria-label="关闭">×</button></div>' +
        '<div class="st-hist-tabs" id="st-hist-who">' +
          '<button type="button" data-st-hist-who="ta">梦角</button>' +
          '<button type="button" data-st-hist-who="me">我</button>' +
        '</div>' +
        '<div class="st-hist-tabs st-hist-types" id="st-hist-type">' +
          '<button type="button" data-st-hist-type="all">全部</button>' +
          '<button type="button" data-st-hist-type="chat">在线状态</button>' +
          '<button type="button" data-st-hist-type="mood">心情状态</button>' +
        '</div>' +
        '<div class="st-hist-count" id="st-hist-count"></div>' +
        '<div id="st-hist-bar">' + RK.barHtml({
          id: 'st-hist-q',
          state: historyState,
          total: 0,
          shown: 0,
          dateRange: false,
          placeholder: '搜状态、来源或日期… 多词/“短语”/-排除'
        }) + '</div>' +
        '<div class="st-hist-list" id="st-hist-list"></div>' +
      '</div>';
    el.addEventListener('click', function(e){
      if(e.target.closest('[data-st-hist-close]')){ closeHistory(); return; }
      var wb = e.target.closest('[data-st-hist-who]');
      if(wb){ historyWho = wb.dataset.stHistWho === 'me' ? 'me' : 'ta'; renderHistory(); return; }
      var tb = e.target.closest('[data-st-hist-type]');
      if(tb){
        var t = tb.dataset.stHistType;
        historyType = (t === 'chat' || t === 'mood') ? t : 'all';
        renderHistory();
      }
    });
    if (RK.bind) RK.bind(el, { state: historyState, onChange: renderHistory });
    (document.getElementById('app') || document.body).appendChild(el);
    return el;
  }
  function historyItems(who, type){
    var all = readJSON(STATE_KEY, {}) || {};
    var types = type === 'all' ? ['chat', 'mood'] : [type];
    var out = [];
    types.forEach(function(t){
      var arr = histArr(all, who, t, false);
      arr.forEach(function(entry){
        if(entry && typeof entry === 'object') out.push({ type: t, entry: entry });
      });
    });
    out.sort(function(a, b){ return (Number(b.entry.at) || 0) - (Number(a.entry.at) || 0); });
    return out;
  }
  function histFields(it, names) {
    var e = it.entry || {};
    var kindLabel = it.type === 'chat' ? '在线状态 在线' : '心情状态 心情';
    return [
      e.text || '', e.emoji || '', e.tone || '', kindLabel,
      histByLabel(e.by, historyWho, names), fmtHistTime(e.at),
      RK.dayLabel ? RK.dayLabel(e.at) : ''
    ];
  }
  function renderHistory(){
    if(!historySheet) return;
    var wbs = historySheet.querySelectorAll('[data-st-hist-who]');
    for(var i = 0; i < wbs.length; i++){
      wbs[i].classList.toggle('on', wbs[i].dataset.stHistWho === historyWho);
    }
    var tbs = historySheet.querySelectorAll('[data-st-hist-type]');
    for(var j = 0; j < tbs.length; j++){
      tbs[j].classList.toggle('on', tbs[j].dataset.stHistType === historyType);
    }
    var list = historySheet.querySelector('#st-hist-list');
    var count = historySheet.querySelector('#st-hist-count');
    var items = historyItems(historyWho, historyType);
    var names = displayNames();
    var filtered = RK.filter(items, {
      state: historyState,
      ts: function (it) { return it.entry && it.entry.at; },
      fields: function (it) { return histFields(it, names); }
    }).list;
    if(count){
      count.textContent = (historyWho === 'me' ? names.me : names.peer) + ' · ' +
        (historyType === 'all' ? '全部状态' : (historyType === 'chat' ? '在线状态' : '心情状态')) +
        ' · 共 ' + items.length + ' 条';
    }
    var barCnt = historySheet.querySelector('.st-panel-hist [data-rk-count]');
    if (barCnt) barCnt.textContent = RK.countText(filtered.length, items.length, RK.stateHasFilter(historyState));
    if(!list) return;
    if(!items.length){
      list.innerHTML = '<p class="st-hist-empty">暂无历史记录</p>';
      return;
    }
    if(!filtered.length){
      list.innerHTML = '<p class="st-hist-empty">没有找到匹配的状态记录。</p>';
      return;
    }
    var parsed = RK.parseQuery(historyState.query);
    var groups = RK.groups(filtered, { ts: function (it) { return it.entry && it.entry.at; }, state: historyState });
    list.innerHTML = RK.groupsHtml(groups, {
      state: historyState,
      dayItemsClass: 'st-hist-items',
      renderItem: function (it) {
        var e = it.entry;
        var kindLabel = it.type === 'chat' ? '在线' : '心情';
        var hi = function (v) { return parsed ? RK.highlight(v || '', parsed) : escHtml(v || ''); };
        var value = it.type === 'chat'
          ? '<span class="st-v"><i class="st-dot tone-' + escHtml(e.tone || 'online') + '"></i>' + hi(e.text) + '</span>'
          : '<span class="st-v"><span class="st-chip-emoji">' + hi(e.emoji) + '</span>' + hi(e.text) + '</span>';
        var by = histByLabel(e.by, historyWho, names);
        return '<div class="st-hist-item">' +
          '<div class="st-hist-main"><span class="st-hist-kind">' + kindLabel + '</span>' + value + '</div>' +
          '<div class="st-hist-side"><time>' + escHtml(fmtHistTime(e.at)) + '</time>' +
            (by ? '<span class="st-by">' + hi(by) + '</span>' : '') + '</div>' +
        '</div>';
      }
    });
  }
  function openHistory(who, type){
    if(PREVIEW) return;
    if(!historySheet) historySheet = buildHistorySheet();
    historyWho = who === 'me' ? 'me' : 'ta';
    historyType = (type === 'chat' || type === 'mood') ? type : 'all';
    renderHistory();
    historySheet.hidden = false;
  }
  function closeHistory(){
    if(historySheet) historySheet.hidden = true;
  }

  /* ---------- 更换我的状态 ---------- */
  function buildMeSheet(){
    var el = document.createElement('div');
    el.className = 'st-sheet';
    el.hidden = true;
    el.innerHTML =
      '<div class="st-backdrop" data-st-me-close></div>' +
      '<div class="st-panel st-panel-me" role="dialog" aria-modal="true" aria-label="更换我的状态">' +
        '<div class="st-head"><b>更换我的状态</b><button class="st-close" type="button" data-st-me-close aria-label="关闭">×</button></div>' +
        '<div class="st-me-preview" id="st-me-preview"></div>' +
        '<div class="st-gt">用梦角的字卡换</div>' +
        '<div class="st-lab">在线状态</div><div class="st-chips" id="st-chat-chips"></div>' +
        '<div class="st-lab">心情</div><div class="st-chips" id="st-mood-chips"></div>' +
        '<div class="st-gt">手动输入</div>' +
        '<div class="st-me-fields">' +
          '<input type="search" class="st-input" id="st-me-chat-in" maxlength="24" placeholder="在线状态，例如：在忙">' +
          '<input type="search" class="st-input" id="st-me-mood-in" maxlength="24" placeholder="心情文字，例如：有点累">' +
          '<input type="search" class="st-input st-emoji-in" id="st-me-emoji-in" maxlength="12" placeholder="表情">' +
        '</div>' +
        '<button class="st-go" type="button" id="st-me-save">保存我的状态</button>' +
      '</div>';
    el.addEventListener('click', function(e){
      if(e.target.closest('[data-st-me-close]')){ closeMeSheet(); return; }
      var cb = e.target.closest('[data-st-chat-card]');
      if(cb){
        var card = findCard(allChatCards(), cb.dataset.stChatCard);
        if(card){ setMeChat(card); renderMeSheet(); }
        return;
      }
      var mb = e.target.closest('[data-st-mood-card]');
      if(mb){
        var mood = findCard(allMoodCards(), mb.dataset.stMoodCard);
        if(mood){ setMeMood(mood); renderMeSheet(); }
        return;
      }
      if(e.target.closest('#st-me-save')){
        var ct = el.querySelector('#st-me-chat-in').value.trim();
        var mt = el.querySelector('#st-me-mood-in').value.trim();
        var em = el.querySelector('#st-me-emoji-in').value.trim() || '💬';
        if(ct) setMeChat({ text: ct, tone: 'online' });
        if(mt) setMeMood({ text: mt, emoji: em });
        closeMeSheet();
      }
    });
    (document.getElementById('app') || document.body).appendChild(el);
    return el;
  }

  function renderMeSheet(){
    if(!meSheet) return;
    var info = meInfo();
    var preview = meSheet.querySelector('#st-me-preview');
    if(preview) renderMe(preview);

    var chatChips = meSheet.querySelector('#st-chat-chips');
    if(chatChips){
      chatChips.innerHTML = allChatCards().map(function(c){
        return '<button class="st-chip' + (String(info.chat.id) === String(c.id) ? ' on' : '') + '" type="button" data-st-chat-card="' + escHtml(c.id) + '">' +
          '<i class="st-dot tone-' + escHtml(c.tone || 'online') + '"></i><span>' + escHtml(c.text) + '</span></button>';
      }).join('');
    }
    var moodChips = meSheet.querySelector('#st-mood-chips');
    if(moodChips){
      moodChips.innerHTML = allMoodCards().map(function(m){
        return '<button class="st-chip mood' + (String(info.mood.id) === String(m.id) ? ' on' : '') + '" type="button" data-st-mood-card="' + escHtml(m.id) + '">' +
          '<span class="st-chip-emoji">' + escHtml(m.emoji) + '</span><span>' + escHtml(m.text) + '</span></button>';
      }).join('');
    }
    var chatIn = meSheet.querySelector('#st-me-chat-in');
    var moodIn = meSheet.querySelector('#st-me-mood-in');
    var emojiIn = meSheet.querySelector('#st-me-emoji-in');
    if(chatIn) chatIn.value = info.chat.text;
    if(moodIn) moodIn.value = info.mood.text;
    if(emojiIn) emojiIn.value = info.mood.emoji;
  }

  function openMeSheet(){
    if(PREVIEW || appOffChat()) return;
    if(!meSheet) meSheet = buildMeSheet();
    renderMeSheet();
    meSheet.hidden = false;
  }
  function closeMeSheet(){
    if(meSheet) meSheet.hidden = true;
  }

  /* ---------- 梦角申请我换状态 ---------- */
  function buildRequest(){
    var el = document.createElement('div');
    el.className = 'st-sheet';
    el.hidden = true;
    el.innerHTML =
      '<div class="st-backdrop" data-st-req-close></div>' +
      '<div class="st-panel st-panel-req" role="dialog" aria-modal="true" aria-label="梦角想让你换个状态">' +
        '<div class="st-head"><b>梦角想让你换个状态</b><button class="st-close" type="button" data-st-req-close aria-label="关闭">×</button></div>' +
        '<p class="st-req-p">“换一个嘛，我想知道你现在怎么样。”</p>' +
        '<div class="st-req-actions">' +
          '<button class="st-go ghost" type="button" data-st-req-no>先不用</button>' +
          '<button class="st-go" type="button" data-st-req-yes>好啊，我来换</button>' +
        '</div>' +
      '</div>';
    el.addEventListener('click', function(e){
      if(e.target.closest('[data-st-req-close],[data-st-req-no]')){ el.hidden = true; return; }
      if(e.target.closest('[data-st-req-yes]')){ el.hidden = true; openMeSheet(); }
    });
    (document.getElementById('app') || document.body).appendChild(el);
    return el;
  }

  if(status && !PREVIEW){
    status.addEventListener('click', openSheet);
    status.addEventListener('keydown', function(e){
      if(e.key === 'Enter' || e.key === ' '){
        e.preventDefault();
        openSheet();
      }
    });
  }
  /* 点击顶栏联系人头像：查看梦角状态 / 更换我的状态 */
  (function bindPeerAvatar(){
    if(PREVIEW) return;
    var ava = document.querySelector('.topbar .peer .avatar');
    if(!ava) return;
    ava.setAttribute('role', 'button');
    ava.setAttribute('tabindex', '0');
    ava.setAttribute('aria-label', '查看联系人和我的状态');
    ava.style.cursor = 'pointer';
    ava.addEventListener('click', function(e){
      e.stopPropagation();
      openSheet();
    });
    ava.addEventListener('keydown', function(e){
      if(e.key === 'Enter' || e.key === ' '){
        e.preventDefault();
        openSheet();
      }
    });
  })();
  document.addEventListener('keydown', function(e){
    if(e.key !== 'Escape') return;
    if(requestSheet && !requestSheet.hidden){
      e.stopPropagation();
      requestSheet.hidden = true;
      return;
    }
    if(historySheet && !historySheet.hidden){
      e.stopPropagation();
      closeHistory();
      return;
    }
    if(meSheet && !meSheet.hidden){
      e.stopPropagation();
      closeMeSheet();
      return;
    }
    if(sheet && !sheet.hidden){
      e.stopPropagation();
      closeSheet();
    }
  }, true);

  /* 到期自动换一次；未到期不动（预览里不换，避免看到状态自己跳）；藏在后台预热时不跑 */
  if(!PREVIEW) setInterval(function(){
    if(document.hidden) return;
    if(document.documentElement.classList.contains('yanio-view-idle')) return;
    if(status && status.classList.contains('st-typing')) return;
    var all = readJSON(STATE_KEY, {});
    var cur = all && stateOf(all, CONTACT_ID, false);
    var now = Date.now();
    if(!cur || !cur.chat || !cur.mood || cur.chat.until <= now || cur.mood.until <= now){
      render();
    }
  }, 30000);
  if(!PREVIEW) document.addEventListener('visibilitychange', function(){
    if(!document.hidden) render();
  });
  if(!PREVIEW) window.addEventListener('message', function(e){
    if(e && e.data === 'yanio:shown'){ try { render(); } catch(err) {} }
  });

  /* 梦角每回一条消息后，按设置里的概率直接换我的状态 / 申请我换 */
  document.addEventListener('yanio-chat-persisted', function(){
    if(!PREVIEW) setTimeout(checkAuto, 180);
  });

  window.YanioStatus = {
    render: render,
    ensure: ensure,
    open: openSheet,
    me: meInfo,
    renderMe: renderMe,
    openMe: openMeSheet,
    setMeChat: setMeChat,
    setMeMood: setMeMood,
    direct: directChange,
    request: showRequest,
    history: openHistory
  };
  window.addEventListener('yanio:contact-switched', function(){ try { render(); renderStatusNote(); } catch(e) {} });
  window.addEventListener('yanio:contacts-changed', function(){ try { render(); } catch(e) {} });
  window.addEventListener('storage', function(e){
    var ek = e && e.key || '';
    var cardKey = ek === CHAT_KEY || ek === MOOD_KEY ||
      ek.indexOf(CHAT_KEY + '.') === 0 || ek.indexOf(MOOD_KEY + '.') === 0;
    if(cardKey || ek === STATUS_DISABLED_KEY){
      var all = readJSON(STATE_KEY, {});
      if(all){
        var stCur = stateOf(all, CONTACT_ID, true);
        if(stCur && (stCur.chat || stCur.mood)){ delete stCur.chat; delete stCur.mood; writeJSON(STATE_KEY, all); }
      }
      render();
    }
    if(e.key === STATE_KEY){
      if(sheet && !sheet.hidden) openSheet();
      if(historySheet && !historySheet.hidden) renderHistory();
      renderStatusNote();
    }
  });
  /* 聊天记录从 IndexedDB 兜底读回后重画一次（昵称以聊天档案为准） */
  window.addEventListener('yanio-chat-hydrated', function(){
    try { render(); renderStatusNote(); } catch(e) {}
  });
  /* 首屏 hydrate / 切联系人 / 清空后会整块清掉 #chat 子节点（包括状态提示）：
     各设备上这几步和 statusNote 渲染的先后顺序不稳，光靠上面两个事件会漏补。
     这里只盯节点是否还在，缺了按原时间补回，不重复写存储。 */
  if(!PREVIEW && !POV && window.MutationObserver){
    var noteFixQueued = false;
    var chatWatch = document.getElementById('chat');
    if(chatWatch){
      new MutationObserver(function(){
        if(noteFixQueued) return;
        noteFixQueued = true;
        setTimeout(function(){
          noteFixQueued = false;
          try {
            var chatEl = document.getElementById('chat');
            if(!chatEl || chatEl.querySelector('.sys-line.status-note')) return;
            renderStatusNote();
          } catch(e) {}
        }, 0);
      }).observe(chatWatch, { childList: true });
    }
  }
  render();
  renderStatusNote();

  /* 兼容旧的在线文案：输入状态结束后回到双状态 */
  window.addEventListener('load', function(){
    if(!status.classList.contains('st-typing')) render();
    renderStatusNote();
  });
})();
