#!/usr/bin/env node
/* QChat 纯规则单测：node tools/test-qchat.js（不依赖浏览器 / 第三方包） */
'use strict';
const Q = require('../src/home/qchat-rules.js');
let failed = 0;
function ok(name, cond) {
  if (cond) { console.log('  ✓ ' + name); return; }
  console.log('  ✗ ' + name);
  failed++;
}
function seqRng(values) {
  let i = 0;
  return function () { return values[Math.min(i++, values.length - 1)]; };
}

console.log('确定性资料');
const a1 = Q.contactMeta('ta');
const a2 = Q.contactMeta('ta');
const b = Q.contactMeta('c_other');
ok('同一联系人资料稳定', a1.qq === a2.qq && a1.sign === a2.sign && a1.level === a2.level && a1.presence === a2.presence);
ok('QQ 号为 9 位数字且不以 0 开头', /^[1-9]\d{8}$/.test(a1.qq) && /^[1-9]\d{8}$/.test(b.qq));
ok('不同联系人资料不同', a1.qq !== b.qq || a1.sign !== b.sign);
ok('我的 QQ 号 10 位数字', /^[1-9]\d{9}$/.test(Q.qqOfMe('me')));
ok('等级范围 1~64', a1.level >= 1 && a1.level <= 64 && b.level >= 1 && b.level <= 64);
ok('QQ 等级换算 16/4/1', JSON.stringify(Q.levelParts(29)) === JSON.stringify({ level: 29, sun: 1, moon: 3, star: 1 }));
ok('等级 0 与超界钳制', Q.levelParts(0).sun === 0 && Q.levelParts(999).sun === 6);
ok('在线状态标签', Q.presenceLabel('online') === '在线' && Q.presenceLabel('offline') === '离线' && Q.presenceLabel('dnd') === '请勿打扰' && Q.presenceLabel('bad') === '在线');

console.log('归一化');
const db = Q.normDb({
  profile: { nick: '  ', qq: 'bad', sign: 'hi' },
  prefs: { speed: 'warp', autoReply: 0, special: ['a', 'a', 'b'], pinned: ['p'] },
  threads: {
    c1: {
      msgs: [
        { from: 'me', kind: 'text', text: '你好', at: 100 },
        { from: 'ta', kind: 'image', src: '', at: 101 },
        { from: 'ta', kind: 'voice', dur: 999, at: 102 },
        { from: 'me', kind: 'packet', at: 103, packet: { amount: -5 } },
        'junk'
      ],
      pending: [{ kind: 'reply', due: 200, items: [{ kind: 'text', text: '在' }] }],
      unread: -3,
      draft: '草稿',
      updatedAt: 50
    },
    empty: { msgs: [] }
  }
});
ok('默认昵称与我的 QQ 号', db.profile.nick === '我' && /^\d{10}$/.test(db.profile.qq));
ok('默认在线状态 online / 默认心情我的电量', db.profile.presence === 'online' && db.profile.mood && db.profile.mood.id === 'battery');
ok('显式清空心情保留 null', Q.normProfile({ mood: null }, 'me').mood === null);
ok('在线状态与心情状态保留', (() => {
  const d = Q.normDb({ profile: { presence: 'offline', mood: { id: 'battery' } } });
  return d.profile.presence === 'offline' && d.profile.mood && d.profile.mood.id === 'battery';
})());
ok('自定义心情状态归一', (() => {
  const m = Q.normProfile({ mood: { id: 'custom', text: ' 想吃火锅 ', emoji: '🍜' } }, 'me').mood;
  return m && m.id === 'custom' && m.text === '想吃火锅' && m.emoji === '🍜';
})());
ok('非法状态与心情回退', (() => {
  const p = Q.normProfile({ presence: 'warp', mood: { id: 'nope' } }, 'me');
  return p.presence === 'online' && p.mood === null;
})());
ok('心情状态目录 3 页 × 12 项，Q我吧页为第一页', Q.MOOD_PAGES.length === 3 && Q.MOOD_PAGES.every(p => p.length === 12) && Q.MOOD_PAGES[0][0].id === 'custom' && Q.MOOD_PAGES[0][1].id === 'qme' && Q.MOOD_PAGES[0][2].id === 'battery');
ok('非法速度回默认', db.prefs.speed === 'normal' && db.prefs.autoReply === false);
ok('special 去重 / pinned 保留', db.prefs.special.length === 2 && db.prefs.pinned[0] === 'p');
ok('muted 归一', Q.normPrefs({ muted: ['x', 'x', 'y'] }).muted.join(',') === 'x,y' && Q.normPrefs({}).muted.length === 0);
const th = db.threads.c1;
ok('无效消息被丢弃', th.msgs.length === 3);
ok('语音时长夹取 1~60', th.msgs[1].kind === 'voice' && th.msgs[1].dur === 60);
ok('红包负数金额钳到 1 分', th.msgs[2].packet.amount === 1);
ok('时间排序与 updatedAt 取消息时间', th.msgs[0].at === 100 && th.updatedAt === 103);
ok('未读负数归零 / 草稿保留', th.unread === 0 && th.draft === '草稿');
ok('空会话不写入', !db.threads.empty);
ok('pending 归一保留', th.pending.length === 1 && th.pending[0].items[0].text === '在');
ok('消息超过上限会裁掉旧的', Q.normThread({ msgs: Array.from({ length: 300 }, (_, i) => ({ from: 'me', kind: 'text', text: 'x' + i, at: i + 1 })) }).msgs.length === Q.MAX_MSGS);
ok('贴表情 emoji / 图片归一保留', Q.normMsg({ from: 'me', kind: 'text', text: 'hi', react: { emoji: '❤️', at: 5 } }).react.emoji === '❤️' && Q.normMsg({ from: 'ta', kind: 'text', text: 'hi', react: { img: 'mref:x', from: 'ta' } }).react.img === 'mref:x' && !Q.normMsg({ from: 'me', kind: 'text', text: 'hi', react: {} }).react);
ok('贴表情最近使用去重保留', Q.normPrefs({ reactRecent: ['e:❤️', 'e:❤️', 'i:mref:x', 12, 'e:👍'] }).reactRecent.join(',') === 'e:❤️,i:mref:x,e:👍');

console.log('预览 / 时间 / 金额');
ok('文本预览压缩空白', Q.previewOf({ kind: 'text', text: ' 你  好\n呀 ' }) === '你 好 呀');
ok('图片 / 表情 / 语音预览', Q.previewOf({ kind: 'image' }) === '[图片]' && Q.previewOf({ kind: 'image', sticker: 1 }) === '[表情]' && Q.previewOf({ kind: 'voice' }) === '[语音]');
ok('红包预览带祝福语', Q.previewOf({ kind: 'packet', packet: { bless: '天天开心' } }) === '[QQ红包] 天天开心');
ok('转账预览带金额', Q.previewOf({ kind: 'transfer', transfer: { amount: 520 } }) === '[转账] ¥5.20');
ok('戳一戳预览', Q.previewOf({ kind: 'poke', from: 'me', text: '拍了拍你的肩膀' }) === '[戳一戳] 拍了拍你的肩膀' && Q.previewOf({ kind: 'poke', from: 'ta', text: '' }) === '[戳一戳] 戳了戳你');
ok('撤回预览', Q.previewOf({ kind: 'text', text: '秘密', recalled: true }) === '消息已撤回');
ok('金额格式两位小数', Q.formatAmount(520) === '5.20' && Q.formatAmount(1) === '0.01' && Q.formatAmount('bad') === '0.00');
const now = new Date(2026, 11, 25, 15, 30, 0).getTime();
const today = new Date(2026, 11, 25, 9, 5, 0).getTime();
const yest = new Date(2026, 11, 24, 23, 0, 0).getTime();
const week = new Date(2026, 11, 22, 8, 0, 0).getTime();
const old = new Date(2025, 4, 3, 8, 0, 0).getTime();
ok('列表时间今天 HH:mm', Q.fmtListTime(today, now) === '09:05');
ok('列表时间昨天带时间', Q.fmtListTime(yest, now) === '昨天 23:00');
ok('列表时间本周显示月/日', Q.fmtListTime(week, now) === '12/22');
ok('列表时间跨年', Q.fmtListTime(old, now) === '2025/5/3');
ok('聊天时间带上午下午 / 昨天 / 跨年', Q.fmtChatTime(today, now) === '上午 9:05' && Q.fmtChatTime(yest, now) === '昨天 下午 11:00' && Q.fmtChatTime(old, now).indexOf('2025年5月3日 上午 8:00') === 0);
ok('时间间隔 5 分钟', Q.timeGapNeeded(0, now) === true && Q.timeGapNeeded(now - 60000, now) === false && Q.timeGapNeeded(now - 6 * 60000, now) === true);

console.log('关键词与回复计划');
ok('关键词命中晚安 / 吃饭 / 疑问', Q.keywordPath('晚安啦') === 'reply.晚安' && Q.keywordPath('吃饭了吗') === 'reply.吃饭' && Q.keywordPath('为什么呀？') === 'reply.疑问');
ok('无关键词返回空串', Q.keywordPath('') === '' && Q.keywordPath('真正在') === '');
ok('空池兜底也能回一句', (() => {
  const p = Q.planReply({ text: '你好', pools: {}, rng: seqRng([0.2, 0.7, 0.5, 0.5, 0.5]) });
  return p.items.length >= 1 && p.items[0].kind === 'text' && !!p.items[0].text && p.delayMs >= 650;
})());
ok('快速 / 慢速延迟区间', (() => {
  const q = Q.planReply({ text: 'hi', pools: { main: ['在的'] }, prefs: { speed: 'quick' }, rng: seqRng([0.99, 0.1, 0.5, 0.5, 0.5]) });
  const s = Q.planReply({ text: 'hi', pools: { main: ['在的'] }, prefs: { speed: 'slow' }, rng: seqRng([0.99, 0.1, 0.5, 0.5, 0.5]) });
  return q.delayMs >= 320 && q.delayMs <= 902 && s.delayMs >= 1300 && s.delayMs > q.delayMs;
})());
const plan = Q.planReply({
  text: '晚安', pools: { focus: ['晚安呀'], main: ['早点睡', '好梦'], emoji: ['😴'], kao: ['(｡•ᴗ•｡)'], sticker: [{ src: 'mref:s1', text: '晚安' }], voice: [{ audio: 'mref:v1', dur: 3 }] },
  prefs: { speed: 'normal' }, rng: seqRng([0.1, 0.99, 0.99, 0.1, 0.1, 0.1])
});
ok('计划返回 items 与延迟', Array.isArray(plan.items) && plan.items.length >= 1 && plan.items[0].text === '晚安呀' && plan.delayMs > 0 && plan.gapMs >= 320);
ok('计划中的媒体项合法', plan.items.every(it => it && (it.kind === 'text' ? !!it.text : true)));
ok('回复节奏覆盖等待与一轮条数', (() => {
  const p = Q.planReply({ text: 'hi', pools: { main: ['在的', '好呀'], emoji: ['😀'] }, pace: { min: 5, max: 6, bubbles: 1 }, rng: seqRng([0, 0.99, 0.99, 0.5, 0.5]) });
  return p.delayMs === 5500 && p.items.length === 1;
})());
const qplan = Q.planReply({
  text: '在吗', quoteText: '在吗', pools: { main: ['在的'] }, rng: seqRng([0.1, 0.1, 0.1, 0.1, 0.1, 0.1])
});
ok('引用按概率带上原句', qplan.items[0].quote && qplan.items[0].quote.text === '在吗');
ok('戳回去概率判定', Q.planPokeBack(seqRng([0.4]), 55) === true && Q.planPokeBack(seqRng([0.6]), 55) === false);
ok('红包 / 转账延迟区间', Q.packetOpenDelay(seqRng([0.5])) >= 1200 && Q.transferAcceptDelay(seqRng([0.5])) >= 1500);
ok('祝福语从池里取', Q.PACKET_BLESS.indexOf(Q.pickBlessing(seqRng([0.2]))) >= 0);
ok('速度循环 / 标签', Q.cycleSpeed('quick') === 'normal' && Q.cycleSpeed('normal') === 'slow' && Q.cycleSpeed('slow') === 'quick' && Q.speedLabel('quick') === '快速');
ok('emoji-only 判定', Q.isEmojiOnly('😀😀') === true && Q.isEmojiOnly('😀a') === false && Q.isEmojiOnly('') === false);

console.log('空间动态');
ok('不再提供预设历史动态生成器', typeof Q.zoneFeed === 'undefined');
ok('zoneLikes 归一去重并保留', Q.normDb({ zoneLikes: ['a', 'a', 3, 'b'] }).zoneLikes.join(',') === 'a,3,b');
ok('说说归一化：丢弃空内容并按时间排序', (() => {
  const d = Q.normDb({ zonePosts: [{ text: ' ', img: '' }, { text: ' 你好 ', img: 'mref:a', at: 300 }, { text: '旧', at: 100 }] });
  return d.zonePosts.length === 2 && d.zonePosts[0].at === 100 && d.zonePosts[1].text === '你好' && d.zonePosts[1].img === 'mref:a';
})());
ok('评论归一化：保留有效评论并去空', (() => {
  const d = Q.normDb({ zoneComments: { p1: [{ text: ' 好看 ', at: 10 }, { text: '  ' }], p2: [] } });
  return d.zoneComments.p1.length === 1 && d.zoneComments.p1[0].text === '好看' && !d.zoneComments.p2;
})());
ok('装扮 look 归一化：默认与非法颜色回退', (() => {
  const d = Q.normDb({ look: { navColor: 'red', bubbleColor: '#ABCDEF', navIcons: { msg: 'mref:nav', bad: 'x' }, theme: 'bad', colors: { accent: 'blue' }, callRing: { on: false, list: [] } } });
  return d.look.navColor === '' && d.look.bubbleColor === '#abcdef' && d.look.navIcons.msg === 'mref:nav' && !d.look.navIcons.bad && d.look.theme === 'blue' && d.look.colors.accent === '' && d.look.callRing.on === false;
})());
ok('装扮 look 保留选中关闭/挂件/背景/多首铃声/主页图', (() => {
  const d = Q.normDb({ look: { navColor: 'off', avatarFrame: 'mref:fr', theme: 'brown', colors: { accent: '#8A5F3C', bg: '#F5F1EA' }, homeBg: 'mref:home', zoneBg: 'mref:zone', chatBg: 'mref:bg', chatBgBy: { ta: 'mref:b2', bad: '' }, callRing: { on: true, activeId: 'r1', list: [{ id: 'r1', name: '铃一', ref: 'mref:r1', at: 10 }, { id: 'r2', name: '铃二', ref: 'mref:r2', at: 20 }, { id: 'bad', name: 'x', ref: '' }] } } });
  return d.look.navColor === 'off' && d.look.avatarFrame === 'mref:fr' && d.look.theme === 'brown' && d.look.colors.accent === '#8a5f3c' && d.look.colors.bg === '#f5f1ea' && d.look.homeBg === 'mref:home' && d.look.zoneBg === 'mref:zone' && d.look.chatBg === 'mref:bg' && d.look.chatBgBy.ta === 'mref:b2' && !d.look.chatBgBy.bad && d.look.callRing.on === true && d.look.callRing.activeId === 'r1' && d.look.callRing.list.length === 2;
})());
ok('空间背景默认留空（纯白）可上传图片', (() => {
  const d = Q.normDb({ look: {} });
  return d.look.zoneBg === '';
})());
ok('旧版单首铃声自动迁入多首列表', (() => {
  const d = Q.normDb({ look: { ringtone: { mode: 'custom', ref: 'mref:old', name: '旧铃声' } } });
  return d.look.callRing.list.length === 1 && d.look.callRing.list[0].ref === 'mref:old' && d.look.callRing.activeId === 'rtlegacy';
})());
ok('说说多图归一化：每帖最多 9 张且保留 img 首图', (() => {
  const d = Q.normDb({ zonePosts: [{ text: '多图', imgs: ['mref:a', 'mref:b', 'mref:a', '', 'mref:c'] }] });
  return d.zonePosts[0].imgs.length === 3 && d.zonePosts[0].img === 'mref:a';
})());
ok('联系人说说 zoneFeedPosts 归一化并保留标记', (() => {
  const d = Q.normDb({ zoneFeedPosts: [{ id: 'f1', cid: 'ta', text: ' 雪迹 ', imgs: ['mref:s1'], at: 20, shot: 1, snow: 1 }, { cid: '', text: '鬼' }, { cid: 'c2', text: 'x', likes: 3, at: 10 }] });
  return d.zoneFeedPosts.length === 2 && d.zoneFeedPosts[0].cid === 'c2' && d.zoneFeedPosts[0].likes === 3 && d.zoneFeedPosts[1].shot === 1 && d.zoneFeedPosts[1].imgs[0] === 'mref:s1';
})());
ok('说说点赞人 likers 与截图快照保留', (() => {
  const d = Q.normDb({
    zonePosts: [{ id: 'p1', text: '', at: 1, likers: ['ta', 'ta', 'c2'], shot: { source: 'qchat', at: 1, msgs: [{ from: 'me', kind: 'text', text: 'hi' }] } }],
    zoneFeedPosts: [{ id: 'fp1', cid: 'ta', text: 'x', at: 2, likers: ['c2'], shots: [{ source: 'vchat', at: 2, msgs: [{ from: 'me', kind: 'text', text: 'h' }] }] }]
  });
  return d.zonePosts.length === 1 && d.zonePosts[0].likers.join(',') === 'ta,c2' && d.zonePosts[0].shot.source === 'qchat' && d.zoneFeedPosts[0].likers[0] === 'c2' && d.zoneFeedPosts[0].shot.source === 'vchat';
})());
ok('说说评论保留作者 cid 与我的说说点赞数', (() => {
  const d = Q.normDb({ zonePosts: [{ id: 'p1', text: 'hi', at: 1, likes: 4 }], zoneComments: { p1: [{ id: 'c1', cid: 'ta', text: ' 回复 ', at: 2 }] } });
  return d.zonePosts[0].likes === 4 && d.zoneComments.p1[0].cid === 'ta' && d.zoneComments.p1[0].text === '回复';
})());
ok('动态时间今天 / 昨天 / 跨年', Q.fmtZoneTime(today, now) === '今天 09:05' && Q.fmtZoneTime(yest, now) === '昨天 23:00' && Q.fmtZoneTime(old, now) === '2025年5月3日 08:00');

console.log('空间消息提醒');
const nDoc = Q.normDb({
  zonePosts: [
    { id: 'p1', text: '第一条说说', at: 1000, likes: 2, likers: ['ta', 'me', 'c2'] },
    { id: 'p2', text: '', img: 'mref:a', at: 2000, likes: 1, likers: ['ta'] }
  ],
  zoneComments: {
    p1: [{ id: 'c1', cid: 'ta', text: '好看', at: 1200 }, { id: 'c2', cid: 'me', text: '自己评', at: 1300 }, { id: 'c3', cid: 'c2', text: '   ', at: 1400 }],
    p2: [{ id: 'c4', cid: 'ta', text: '这张图不错', at: 2300 }],
    ghost: [{ id: 'c5', cid: 'ta', text: '不属于我的', at: 2400 }]
  },
  zoneReadAt: 1250
});
const nList = Q.zoneNotices(nDoc);
ok('消息提醒只汇总我的说说下的联系人的赞与评论', nList.length === 5 && nList.every(n => n.pid !== 'ghost' && n.cid !== 'me'));
ok('消息提醒按时间倒序且带摘要', nList[0].type === 'comment' && nList[0].text === '这张图不错' && nList[0].excerpt === '[图片]' && nList[0].at === 2300 && nList[1].pid === 'p2' && nList[1].type === 'like');
ok('消息免打扰已读水位判定未读', Q.zoneNoticeUnread(nList, 1250) === 2 && Q.zoneNoticeUnread(nList, 2300) === 0 && Q.zoneNoticeUnread(nList, 0) === 5);
ok('zoneReadAt 归一化默认 0 并保留时间戳', Q.normDb({}).zoneReadAt === 0 && Q.normDb({ zoneReadAt: 'x' }).zoneReadAt === 0 && Q.normDb({ zoneReadAt: 456 }).zoneReadAt === 456);
const vMsg = Q.normMsg({ from: 'me', kind: 'video', src: 'mref:v1', poster: 'mref:p1', dur: 12.5, at: 3000 });
ok('视频消息归一化保留 src / 封面 / 时长', !!vMsg && vMsg.kind === 'video' && vMsg.src === 'mref:v1' && vMsg.poster === 'mref:p1' && vMsg.dur === 12.5 && vMsg.text === '视频');
ok('视频消息没有 src 会被丢弃', Q.normMsg({ from: 'me', kind: 'video', poster: 'mref:p1' }) === null);

console.log('偷拿手机（via 字段保留）');
const stealMsg = Q.normMsg({ from: 'me', kind: 'text', text: '代发', viaPhone: 1, viaSender: 'contact', viaSenderId: 'ta', viaSenderName: 'TA' });
ok('消息保留真实按键人', !!stealMsg && stealMsg.viaPhone === 1 && stealMsg.viaSender === 'contact' && stealMsg.viaSenderId === 'ta' && stealMsg.viaSenderName === 'TA');
const sz = Q.normDb({
  zonePosts: [{ id: 'p1', text: '代发动态', at: 10, viaPhone: 1, viaSender: 'contact', viaSenderId: 'ta', viaSenderName: 'TA' }],
  zoneFeedPosts: [{ id: 'f1', cid: 'ta', text: 'TA 动态', at: 5 }],
  zoneLikes: ['f1'],
  zoneLikeVia: { f1: { at: 11, viaPhone: 1, viaSender: 'contact', viaSenderId: 'ta', viaSenderName: 'TA' } },
  zoneComments: { f1: [{ id: 'c1', cid: 'me', text: '评', at: 12, viaPhone: 1, viaSender: 'contact', viaSenderId: 'ta', viaSenderName: 'TA' }] }
});
ok('说说代发保留 via 字段', sz.zonePosts[0].viaPhone === 1 && sz.zonePosts[0].viaSenderId === 'ta' && sz.zonePosts[0].viaSenderName === 'TA');
ok('偷赞按键人 zoneLikeVia 归一化保留', !!sz.zoneLikeVia.f1 && sz.zoneLikeVia.f1.viaPhone === 1 && sz.zoneLikeVia.f1.viaSender === 'contact' && sz.zoneLikeVia.f1.viaSenderName === 'TA');
ok('评论保留 via 字段', sz.zoneComments.f1[0].viaPhone === 1 && sz.zoneComments.f1[0].viaSenderId === 'ta' && sz.zoneComments.f1[0].viaSenderName === 'TA');
ok('非法 zoneLikeVia 被丢弃', Object.keys(Q.normDb({ zoneLikeVia: { bad: {} } }).zoneLikeVia).length === 0);

if (failed) {
  console.log('\nQChat 规则单测失败：' + failed + ' 项');
  process.exit(1);
}
console.log('\nQChat 规则单测全部通过');
