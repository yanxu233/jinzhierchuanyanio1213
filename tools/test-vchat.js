#!/usr/bin/env node
/* vchat 纯规则单测：node tools/test-vchat.js（不依赖浏览器 / 第三方包） */
'use strict';
const V = require('../src/home/vchat.js');
const VST = require('../src/shared/vchat-status.js');
ok('vchat 状态预设来自共享列表', VST.list().length >= 30 && VST.find('coffee', '') && VST.find('coffee', '').label === '喝咖啡' && VST.find('', '摸鱼').id === 'slack');
let failed = 0;
function ok(name, cond) {
  if (cond) { console.log('  ✓ ' + name); return; }
  console.log('  ✗ ' + name);
  failed++;
}

console.log('空状态与归一化');
const blank = V.blankState();
ok('blankState 字段完整', blank.v === V.VERSION && blank.profile.name === '我' && blank.profile.handle && blank.settings.enterSend === true);
ok('blankState 亲属卡与账单字段', blank.settings.days3 === true && Array.isArray(blank.paySlips) && blank.cards && blank.payUnread === 0);
ok('unreadTotalOf 负数与字符串', V.unreadTotalOf({ unread: { a: 2, b: -1, c: '3' } }) === 5);
ok('unreadTotalOf 含微信支付未读', V.unreadTotalOf({ unread: { a: 2 }, payUnread: 2 }) === 4);
ok('unreadTotalOf 缺省安全', V.unreadTotalOf(null) === 0);
const d = V.normalize({
  v: 1,
  profile: { name: '  ', handle: ' ', tone: 'old' },
  contacts: [{ id: 'old' }],
  chats: {
    ta: [{ text: 'hi', at: 5 }, { kind: 'img', img: 'data:image/png;base64,xx', at: 6 }, { text: '  ', at: 7 }],
    ghost: [{ text: 'x', at: 8 }]
  },
  unread: { ta: 3.9, ghost: 9, bad: -2 },
  posts: [{ id: 'p1', cid: 'me', text: 'hello', at: 10, likes: ['me', 'ta', 'ghost', 'ta'], liked: true }],
  settings: { enterSend: 'yes' }
}, ['ta']);
ok('更新版本并清理旧字段', d.v === V.VERSION && !d.contacts && !('tone' in d.profile));
ok('空资料回落默认', d.profile.name === '我' && d.profile.handle === 'vchat_me');
const ds = V.normalize({ profile: { name: 'A', status: '喝咖啡', statusId: 'coffee' } }, []);
ok('状态保留图标 id', ds.profile.status === '喝咖啡' && ds.profile.statusId === 'coffee');
const ds2 = V.normalize({ profile: { name: 'A', status: '', statusId: 'coffee' } }, []);
ok('清空状态时清掉图标 id', ds2.profile.statusId === '');
ok('只保留通讯录联系人的会话', Object.keys(d.chats).join(',') === 'ta');
ok('会话消息字段归一', d.chats.ta.length === 3 && d.chats.ta[0].from === 'them' && d.chats.ta[1].kind === 'img' && d.chats.ta[1].img.indexOf('data:image/') === 0);
ok('未读只留联系人并取整', d.unread.ta === 3 && !('ghost' in d.unread) && !('bad' in d.unread));
ok('动态点赞清掉陌生人并补回 me', d.posts.length === 1 && d.posts[0].liked === true && d.posts[0].likes.indexOf('me') >= 0 && d.posts[0].likes.indexOf('ghost') < 0 && d.posts[0].likes.indexOf('ta') >= 0);
ok('设置回落默认', d.settings.enterSend === true && d.settings.days3 === true);
const d2 = V.normalize({ chats: { ta: 'bad' }, unread: {}, posts: [{ id: 'x', cid: 'ghost', text: 't' }] }, { ta: 1 });
ok('坏会话变空数组 / 陌生人动态丢弃', Array.isArray(d2.chats.ta) && d2.chats.ta.length === 0 && d2.posts.length === 0);
ok('坏输入不抛错', !!V.normalize(null, ['ta']).profile.name);

console.log('联系人状态记录');
const stDoc = V.normalize({
  statusLog: [
    { id: 's1', cid: 'ta', text: ' 美滋滋 ', emoji: '😊', at: 1000, until: 2000, auto: 1 },
    { id: 's2', cid: 'ta', text: '已结束', at: 500, until: 900 },
    { id: 's3', cid: 'ghost', text: '陌生人', at: 1000, until: 9999999999999 },
    { id: 's4', cid: 'me', text: '我的状态', statusId: 'coffee', at: 1200 },
    { id: 's5', cid: 'ta', text: '   ', at: 1300 }
  ]
}, ['ta']);
ok('blankState 带状态记录数组', Array.isArray(V.blankState().statusLog) && V.blankState().statusLog.length === 0);
ok('状态记录过滤陌生人与空文本并归一', stDoc.statusLog.length === 3 && stDoc.statusLog[0].text === '美滋滋' && stDoc.statusLog[0].emoji === '😊' && stDoc.statusLog[0].auto === 1);
ok('状态缺省有效期补 24 小时', stDoc.statusLog[2].cid === 'me' && stDoc.statusLog[2].statusId === 'coffee' && stDoc.statusLog[2].until === 1200 + 24 * 3600e3);
ok('当前状态取未过期最新一条', V.activeStatusOf(stDoc, 'ta', 1500) && V.activeStatusOf(stDoc, 'ta', 1500).id === 's1');
ok('状态过期后当前为空但历史保留', V.activeStatusOf(stDoc, 'ta', 2500) === null && stDoc.statusLog.some(function (x) { return x.id === 's1'; }));
ok('我的状态独立于联系人', V.activeStatusOf(stDoc, 'me', 1500).text === '我的状态' && V.activeStatusOf(stDoc, 'ta', 1500).cid === 'ta');

console.log('状态文字与朋友圈同步');
ok('状态标签清理并限制 20 字', V.cleanStatusLabel('  美 滋滋 \n ') === '美 滋滋' && V.cleanStatusLabel('一二三四五六七八九十一二三四五六七八九十多余') === '一二三四五六七八九十一二三四五六七八九十');
ok('状态文字保留换行并压空白', V.cleanStatusCaption('  第一行\n\n\n  第二行  多个   空格  ') === '第一行\n\n第二行 多个 空格');
ok('状态文字长度上限', V.cleanStatusCaption('a'.repeat(200)).length === V.STATUS_TEXT_MAX && V.STATUS_TEXT_MAX === 80);
const stRich = V.normalize({
  profile: { name: '我', status: ' 喝咖啡 ', statusId: 'coffee', statusCaption: ' 今天\n  咖啡有点甜 ' },
  statusLog: [{ id: 'sm1', cid: 'me', text: '喝咖啡', statusId: 'coffee', caption: ' 今天\n 咖啡有点甜 ', postId: 'p1', at: 1200 }],
  posts: [{ id: 'p1', cid: 'me', text: '今天\n咖啡有点甜', statusId: 'coffee', statusText: '喝咖啡', at: 1200 }]
}, []);
ok('资料保留状态文字', stRich.profile.status === '喝咖啡' && stRich.profile.statusCaption === '今天\n咖啡有点甜');
ok('状态记录保留文字与关联动态', stRich.statusLog[0].caption === '今天\n咖啡有点甜' && stRich.statusLog[0].postId === 'p1');
ok('朋友圈动态保留状态图标与名称', stRich.posts[0].statusId === 'coffee' && stRich.posts[0].statusText === '喝咖啡');
const stNo = V.normalize({ profile: { status: '', statusCaption: '残留文字' }, statusLog: [{ id: 'x', cid: 'me', text: '美滋滋', caption: '文字', at: 1 }] }, []);
ok('清空状态不带残留文字且记录保留文字', stNo.profile.statusCaption === '' && stNo.statusLog[0].caption === '文字');

console.log('红包 / 转账 / 亲属卡 / 礼物');
const now = Date.now();
const rich = V.normalize({
  chats: {
    ta: [
      { from: 'me', kind: 'packet', at: 1, packet: { amount: 8.888, bless: '好运', opened: false, fromCard: '', cardId: '', openedBy: '' } },
      { from: 'them', kind: 'packet', at: 2, packet: { amount: 52, bless: '请收下', opened: true, openedAt: 3, fromCard: 'fc1', cardId: 'fc1', openedBy: 'me' } },
      { from: 'me', kind: 'packet', at: 4, packet: { amount: 0 } },
      { from: 'me', kind: 'transfer', at: 5, transfer: { amount: 12.345, note: '  ', accepted: true } },
      { from: 'me', kind: 'transfer', at: 6, transfer: { amount: -1 } },
      { from: 'me', kind: 'family', at: 7, family: { cardId: 'fc1', limit: 3000, claimed: true, claimedAt: 8 } },
      { from: 'them', kind: 'gift', at: 9, gift: { note: '小礼物' } }
    ]
  },
  cards: {
    ta: { id: 'fc1', cid: 'ta', limit: 3000, used: 52, state: 'active', createdAt: now - 100, acceptedAt: now - 90 },
    ghost: { id: 'fc2', limit: 100, state: 'active' },
    bad: { limit: 0 }
  },
  paySlips: [
    { id: 's1', at: 10, amount: 52, scene: '红包', user: 'TA', cid: 'ta', cardId: 'fc1', read: false },
    { id: 's2', at: 11, amount: 1, cid: 'ghost' },
    { id: 's3', at: 12, amount: 0, cid: 'ta' }
  ],
  payUnread: 5
}, ['ta']);
ok('消息只保留有效红包/转账/亲属卡/礼物', rich.chats.ta.length === 5);
ok('红包金额保留两位且字段干净', rich.chats.ta[0].packet.amount === 8.89 && rich.chats.ta[0].packet.bless === '好运' && rich.chats.ta[0].packet.opened === false);
ok('亲属卡支付红包保留来源', rich.chats.ta[1].packet.fromCard === 'fc1' && rich.chats.ta[1].packet.openedBy === 'me');
ok('转账保留说明与收款状态', rich.chats.ta[2].transfer.amount === 12.35 && rich.chats.ta[2].transfer.accepted === true);
ok('亲属卡消息与礼物消息归一', rich.chats.ta[3].family.limit === 3000 && rich.chats.ta[3].family.cardId === 'fc1' && rich.chats.ta[4].gift.note === '小礼物');
ok('亲属卡只留联系人并限制已用额度', rich.cards.ta && rich.cards.ta.used === 52 && !rich.cards.ghost && !rich.cards.bad);
ok('微信支付凭证过滤陌生人与坏金额并补未读封顶', rich.paySlips.length === 1 && rich.paySlips[0].id === 's1' && rich.payUnread === 1);
ok('亲属卡剩余额度计算', V.cardRemaining(rich.cards.ta) === 2948 && V.cardRemaining(null) === 0);
ok('坏消息丢弃不抛错', V.normMessage({ kind: 'packet', packet: {} }) === null && V.normMessage({ kind: 'family', family: { limit: 0 } }) === null && V.normMessage({ kind: 'gift' }).gift.note.length > 0);
const richGift = V.normMessage({
  from: 'me', kind: 'gift', at: 11,
  gift: { name: '草莓蛋糕', emoji: '🍰', fen: 2800, gid: 'g_strawberry_cake', cat: '甜一口', wish: '奶油不多', note: '甜的归你', recordId: 'gfr1', shop: 1, needReply: 1, img: 'javascript:alert(1)' }
});
ok('礼物消息保留商城真实礼物信息并过滤坏图', richGift.gift.name === '草莓蛋糕' && richGift.gift.emoji === '🍰' && richGift.gift.fen === 2800 && richGift.gift.gid === 'g_strawberry_cake' && richGift.gift.cat === '甜一口' && richGift.gift.recordId === 'gfr1' && richGift.gift.shop === 1 && richGift.gift.needReply === 1 && !richGift.gift.img);
ok('礼物预览优先显示礼物名', V.previewOf(richGift) === '[礼物] 草莓蛋糕');
const fm = V.normMessage({ kind: 'file', file: { name: '  方案  终稿.docx ', size: 11264 } });
ok('文件消息归一名称与大小', fm.kind === 'file' && fm.file.name === '方案 终稿.docx' && fm.file.size === 11264 && V.normMessage({ kind: 'file', file: { name: ' ' } }) === null);
ok('语音消息时长限制 1–60 秒', V.normMessage({ kind: 'voice', voice: { dur: 3.4 } }).voice.dur === 3 && V.normMessage({ kind: 'voice', voice: { dur: 999 } }).voice.dur === 60 && V.normMessage({ kind: 'voice', voice: { dur: 0 } }).voice.dur === 1);
const d6 = V.normMessage({ id: 'dz1', from: 'me', kind: 'dice', dice: { value: 6 } });
const d9 = V.normMessage({ id: 'dz2', from: 'them', kind: 'dice', dice: { value: 9 } });
const d0 = V.normMessage({ id: 'dz3', from: 'me', kind: 'dice' });
ok('骰子消息保留 1–6 点并夹紧坏值', d6.kind === 'dice' && d6.dice.value === 6 && d9.dice.value === 6 && d0.dice.value === 1);
ok('骰子消息预览与转发文案', V.previewOf(d6) === '[骰子]' && V.previewOf(d9) === '[骰子]');
const em1 = V.normMessage({ id: 'em1', from: 'me', kind: 'emoji', text: '😀', big: 1 });
const em0 = V.normMessage({ id: 'em2', from: 'them', kind: 'emoji', text: ' ' });
ok('表情消息归一并保留大表情标记', em1.kind === 'emoji' && em1.text === '😀' && em1.big === 1 && em0 === null);
ok('表情消息预览', V.previewOf(em1) === '[表情]');
const mrefDoc = V.normalize({ profile: { cover: 'mref:img-cover', avatar: 'mref:img-ava' }, look: { chatBg: 'mref:img-bg', chatBgBy: { ta: 'mref:img-bg2' } } }, ['ta']);
ok('封面、头像与聊天背景接受 mref 引用', mrefDoc.profile.cover === 'mref:img-cover' && mrefDoc.profile.avatar === 'mref:img-ava' && mrefDoc.look.chatBg === 'mref:img-bg' && mrefDoc.look.chatBgBy.ta === 'mref:img-bg2');
ok('文件大小格式化', V.formatSize(512) === '512 B' && V.formatSize(11264) === '11.0 KB' && V.formatSize(2097152) === '2.0 MB');
const d3 = V.normalize({ cards: { ta: { limit: 500, state: 'pending', createdAt: now - 60000 } } }, ['ta']);
ok('超时待领取亲属卡自动生效', d3.cards.ta.state === 'active');
const d4 = V.normalize({ cards: { ta: { limit: 500, state: 'pending', createdAt: now } } }, ['ta']);
ok('新待领取亲属卡保持待领取', d4.cards.ta.state === 'pending');

console.log('金额 / 字母索引');
ok('parseYuan 支持两位小数与符号', V.parseYuan('¥1,234.56') === 1234.56 && V.parseYuan(' 8.8 ') === 8.8);
ok('parseYuan 拒绝非法金额', V.parseYuan('') === 0 && V.parseYuan('0') === 0 && V.parseYuan('-2') === 0 && V.parseYuan('1.234') === 0 && V.parseYuan('abc') === 0);
ok('formatMoney 固定两位', V.formatMoney(52) === '¥52.00' && V.formatMoney(8.888) === '¥8.89' && V.formatMoney('x') === '¥0.00');
ok('pinyinLetter 中文与英文', V.pinyinLetter('安安') === 'A' && V.pinyinLetter('小落') === 'X' && V.pinyinLetter('张三') === 'Z' && V.pinyinLetter('b') === 'B' && V.pinyinLetter('1号') === '#' && V.pinyinLetter('') === '#');

console.log('预览与时间');
ok('图片消息预览', V.previewOf({ kind: 'img' }) === '[图片]');
ok('红包预览含祝福语', V.previewOf({ kind: 'packet', packet: { bless: '好运连连' } }) === '[微信红包] 好运连连');
ok('转账预览含金额', V.previewOf({ kind: 'transfer', transfer: { amount: 9 } }) === '[转账] ¥9.00');
ok('亲属卡与礼物预览', V.previewOf({ kind: 'family' }) === '[亲属卡]' && V.previewOf({ kind: 'gift', gift: { note: '小礼物' } }) === '[礼物] 小礼物');
ok('文件与语音预览', V.previewOf({ kind: 'file', file: { name: 'a.txt' } }) === '[文件] a.txt' && V.previewOf({ kind: 'voice', voice: { dur: 5 } }) === '[语音] 5″');
ok('文字预览压空白', V.previewOf({ kind: 'text', text: '  a  b\n c ' }) === 'a b c');
ok('空消息预览为空', V.previewOf(null) === '' && V.previewOf({}) === '');
const ip = V.normalize({ posts: [{ id: 'pi', cid: 'me', text: '', imgs: ['data:image/png;base64,aa', 'javascript:x', 'data:image/png;base64,bb'], at: 1 }] }, ['ta']);
ok('动态支持 1–9 张图片且过滤非法项', ip.posts.length === 1 && ip.posts[0].imgs.length === 2 && ip.posts[0].imgs[0].indexOf('data:image/') === 0);
ok('无文字无图片的动态被丢弃', V.normalize({ posts: [{ id: 'px', cid: 'me', text: '', imgs: [] }] }, []).posts.length === 0);
const mp = V.normalize({ posts: [
  { id: 'm1', cid: 'ta', text: '截图', imgs: ['mref:shot-1', 'data:image/png;base64,aa'], at: 5, shot: 1, likes: ['ta'], comments: [{ id: 'c1', cid: 'ta', text: '好', at: 6 }] },
  { id: 'm2', cid: 'me', text: '', imgs: ['mref:shot-2'], at: 7, snow: 1, snowWorkId: 'w1' }
] }, ['ta']);
ok('联系人动态支持 mref 配图与截图 / 雪迹标记', mp.posts.length === 2 && mp.posts[1].imgs[0] === 'mref:shot-2' && mp.posts[1].snow === 1 && mp.posts[1].snowWorkId === 'w1' && mp.posts[0].shot === 1);
ok('联系人动态保留联系人点赞与评论', mp.posts[0].likes.indexOf('ta') >= 0 && mp.posts[0].comments[0].cid === 'ta');
const rp = V.normalize({ posts: [{ id: 'r1', cid: 'ta', text: '问答', at: 5, comments: [
  { id: 'c1', cid: 'me', text: '回复你', replyTo: 'ta', at: 6 },
  { id: 'c2', cid: 'me', text: '回复陌生人', replyTo: 'ghost', at: 7 }
] }] }, ['ta']);
ok('评论回复目标保留有效联系人并过滤陌生人', rp.posts[0].comments[0].replyTo === 'ta' && !('replyTo' in rp.posts[0].comments[1]));
const vsp = V.normalize({ posts: [{ id: 'vs1', cid: 'ta', text: '', shots: [{ source: 'vchat', at: 10, msgs: [{ from: 'me', kind: 'text', text: '在吗' }] }], at: 10 }] }, ['ta']);
ok('截图动态允许无文字并保留 shot 快照', vsp.posts.length === 1 && vsp.posts[0].shot && vsp.posts[0].shot.source === 'vchat' && vsp.posts[0].shot.msgs.length === 1);

console.log('字卡库回话');
const vcp = {
  text: ['早上好', '吃了吗'], kao: ['(｡･ω･｡)'], emoji: ['😊'],
  sticker: [{ src: 'data:image/png;base64,aa', text: '猫猫' }], image: [], voice: [{ audio: 'mref:voice-1', dur: 3.6 }]
};
const vr = function (v) { return function () { return v; }; };
const rText = V.planCardReply(vcp, { count: 1, rng: vr(0.5) });
ok('文字字卡直接回复', rText.length === 1 && rText[0].kind === 'text' && rText[0].text === '吃了吗');
const rEmoji = V.planCardReply(vcp, { count: 1, rng: vr(0) });
ok('小概率替换为 emoji 字卡', rEmoji.length === 1 && rEmoji[0].kind === 'text' && rEmoji[0].text === '😊');
const rKao = V.planCardReply(vcp, { count: 1, rng: vr(0.15) });
ok('小概率替换为颜文字字卡', rKao.length === 1 && rKao[0].kind === 'text' && rKao[0].text === '(｡･ω･｡)');
const rPic = V.planCardReply(vcp, { count: 1, rng: vr(0.25) });
ok('小概率发出表情包 / 图片卡', rPic.length === 1 && rPic[0].kind === 'img' && rPic[0].img === 'data:image/png;base64,aa');
const rVoice = V.planCardReply(vcp, { count: 1, rng: vr(0.33) });
ok('小概率发出语音卡（带音频与时长）', rVoice.length === 1 && rVoice[0].kind === 'voice' && rVoice[0].voice.audio === 'mref:voice-1' && rVoice[0].voice.dur === 4);
let vi = 0; const vseq = [0, 0, 0.5, 0.5];
const rMulti = V.planCardReply(vcp, { count: 2, rng: function () { return vseq[Math.min(vi++, vseq.length - 1)]; } });
ok('多条回复不重复且不超一轮条数', rMulti.length === 2 && rMulti[0].text === '早上好' && rMulti[1].text === '吃了吗');
ok('空字卡池返回空计划', V.planCardReply({}, { count: 2 }).length === 0);
const rOnlyPic = V.planCardReply({ sticker: vcp.sticker }, { count: 2, rng: vr(0.5) });
ok('只有图片卡也能回话', rOnlyPic.length === 1 && rOnlyPic[0].kind === 'img');
const vAm = V.normMessage({ kind: 'voice', voice: { dur: 2, audio: 'mref:voice-1' } });
ok('语音消息保留音频引用', vAm.kind === 'voice' && vAm.voice.audio === 'mref:voice-1');
ok('语音消息拒绝非音频地址', !V.normMessage({ kind: 'voice', voice: { dur: 2, audio: 'javascript:alert(1)' } }).voice.audio);

ok('时间标签有值', typeof V.timeLabel(Date.now()) === 'string' && V.msgTimeLabel(Date.now()).length >= 4);
ok('uid 不重复', V.uid('m') !== V.uid('m'));

console.log('外观与资料');
const lk = V.blankState();
ok('默认外观字段', lk.look.dark === 'auto' && lk.look.fontScale === 1 && lk.look.chatBg === '' && !!lk.look.chatBgBy);
const nl = V.normalize({ profile: { name: 'A', avatar: 'data:image/png;base64,xx' }, look: { dark: 'on', fontScale: 2, chatBg: 'javascript:x', chatBgBy: { ta: 'data:image/png;base64,aa', ghost: 'data:image/png;base64,bb', bad: 'no' } } }, ['ta']);
ok('外观与头像归一', nl.look.dark === 'on' && nl.look.fontScale === 1.3 && nl.look.chatBg === '' && Object.keys(nl.look.chatBgBy).join(',') === 'ta' && !('momentsSeenAt' in nl.look) && nl.profile.avatar.indexOf('data:image/') === 0);
const nl2 = V.normalize({ look: { dark: 'x', fontScale: 'bad', chatBg: 'data:image/png;base64,aa' } }, []);
ok('外观坏值回落', nl2.look.dark === 'auto' && nl2.look.fontScale === 1 && nl2.look.chatBg.indexOf('data:image/') === 0);

console.log('朋友圈发布设置与草稿');
const ext = V.normalize({ posts: [{ id: 'e1', cid: 'me', text: 'hello', at: 1, loc: ' 在家 ', remind: ['ta', 'ghost', 'ta'], vis: 'only', visIds: ['ta', 'ghost'] }] }, ['ta']);
ok('动态保留位置/提醒/可见范围', ext.posts[0].loc === '在家' && ext.posts[0].remind.join(',') === 'ta' && ext.posts[0].vis === 'only' && ext.posts[0].visIds.join(',') === 'ta');
const ext2 = V.normalize({ posts: [{ id: 'e2', cid: 'me', text: 'x', at: 1, vis: 'exclude', visIds: ['ghost'] }] }, ['ta']);
ok('可见范围过滤陌生人且无效回落公开', !ext2.posts[0].vis && !ext2.posts[0].visIds);
const ext3 = V.normalize({ posts: [{ id: 'e3', cid: 'me', text: 'x', at: 1, vis: 'private' }] }, ['ta']);
ok('私密动态保留可见范围', ext3.posts[0].vis === 'private' && !ext3.posts[0].visIds);
const df = V.normalize({ postDraft: { text: '草稿', imgs: ['data:image/png;base64,aa', 'bad'], loc: '公司', remind: ['ta', 'ghost'], vis: 'exclude', visIds: ['ta'], at: 5 } }, ['ta']);
ok('草稿归一保留文字图片与设置', df.postDraft && df.postDraft.text === '草稿' && df.postDraft.imgs.length === 1 && df.postDraft.loc === '公司' && df.postDraft.remind.join(',') === 'ta' && df.postDraft.vis === 'exclude' && df.postDraft.visIds.join(',') === 'ta');
ok('空草稿丢弃', !V.normalize({ postDraft: { text: '  ', imgs: [] } }, []).postDraft);
ok('草稿可见范围非法回落公开', V.normalize({ postDraft: { text: 'x', vis: 'bad', visIds: ['ta'] } }, ['ta']).postDraft.vis === 'public');
ok('blankState 带空草稿位', V.blankState().postDraft === null);

console.log('加号面板分页');
const pg = V.paginate([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 8);
ok('每页 8 个（2 行 × 4 列）', pg.length === 2 && pg[0].length === 8 && pg[1].length === 2);
ok('空列表与单页安全', V.paginate([], 8).length === 1 && V.paginate([], 8)[0].length === 0 && V.paginate([1, 2], 8).length === 1);

console.log('偷拿手机（via 字段保留）');
const vm = V.normMessage({ id: 'm9', from: 'me', kind: 'text', text: '代发', at: 20, viaPhone: 1, viaSender: 'contact', viaSenderId: 'ta', viaSenderName: 'TA' });
ok('消息保留真实按键人', !!vm && vm.viaPhone === 1 && vm.viaSender === 'contact' && vm.viaSenderId === 'ta' && vm.viaSenderName === 'TA');
const vst = V.normalize({ posts: [
  { id: 'p1', cid: 'ta', text: 'TA 动态', at: 1, liked: true, likes: ['ta', 'me'], likeVia: { at: 2, viaPhone: 1, viaSender: 'contact', viaSenderId: 'ta', viaSenderName: 'TA' }, comments: [{ id: 'c1', cid: 'me', text: '评', at: 3, viaPhone: 1, viaSender: 'contact', viaSenderId: 'ta', viaSenderName: 'TA' }] },
  { id: 'p2', cid: 'me', text: '代发动态', at: 4, viaPhone: 1, viaSender: 'contact', viaSenderId: 'ta', viaSenderName: 'TA' }
] }, ['ta']);
ok('偷赞 likeVia 归一化保留', !!vst.posts[0].likeVia && vst.posts[0].likeVia.viaPhone === 1 && vst.posts[0].likeVia.viaSender === 'contact' && vst.posts[0].likeVia.viaSenderName === 'TA');
ok('评论保留 via 字段', vst.posts[0].comments[0].viaPhone === 1 && vst.posts[0].comments[0].viaSenderId === 'ta' && vst.posts[0].comments[0].viaSenderName === 'TA');
ok('动态保留 via 字段', vst.posts[1].viaPhone === 1 && vst.posts[1].viaSender === 'contact' && vst.posts[1].viaSenderId === 'ta' && vst.posts[1].viaSenderName === 'TA');
ok('非法 likeVia 被丢弃', !V.normalize({ posts: [{ id: 'p3', cid: 'me', text: 'x', at: 5, likeVia: { foo: 1 } }] }, []).posts[0].likeVia);

console.log(failed ? 'vchat 规则单测失败 ' + failed + ' 项' : 'vchat 规则单测全部通过');
process.exit(failed ? 1 : 0);
