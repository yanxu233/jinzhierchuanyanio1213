#!/usr/bin/env node
/* 音乐纯规则单测：node tools/test-music.js（不依赖浏览器 / 第三方包） */
'use strict';
const M = require('../src/home/music-rules.js');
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

console.log('时间格式');
ok('formatTime 分秒', M.formatTime(0) === '0:00' && M.formatTime(65) === '1:05' && M.formatTime(60) === '1:00');
ok('formatTime 小时', M.formatTime(3725) === '1:02:05');
ok('formatTime 非法值归零', M.formatTime(-3) === '0:00' && M.formatTime('x') === '0:00');

console.log('设置归一');
const s = M.normSettings({ invitePct: 150, coolMin: 0, acceptPct: 90, laterPct: 30, lyricMax: 9, autoChat: 1, nextPct: 'bad' });
ok('百分比夹取 0~100', s.invitePct === 100 && s.acceptPct === 90);
ok('accept+later 不超过 100', s.acceptPct + s.laterPct <= 100 && s.laterPct === 10);
ok('冷却夹取至少 1 分钟', s.coolMin === 1);
ok('歌词句数 1~4', s.lyricMax === 4);
ok('非法概率回默认', s.nextPct === M.DEFAULT_SETTINGS.nextPct);
ok('布尔字段归一', s.autoChat === true);
ok('空值全默认', JSON.stringify(M.normSettings(null)) === JSON.stringify(M.DEFAULT_SETTINGS));

console.log('LRC 解析');
const lrc = '[ti:测试]\n[offset:500]\n[00:01.00]第一句\n[00:02.50][00:04.5]重复句\n[00:03:000]分隔符毫秒\n';
const parsed = M.parseLrc(lrc);
ok('有标签判定为同步歌词', parsed.synced === true);
ok('offset 生效', Math.abs(parsed.lines[0].time - 0.5) < 0.001);
ok('一行多时间展开', parsed.lines.filter(x => x.text === '重复句').length === 2);
ok('冒号毫秒支持', parsed.lines.some(x => x.text === '分隔符毫秒' && Math.abs(x.time - 2.5) < 0.001));
ok('按时间排序', parsed.lines.every((x, i, a) => i === 0 || a[i - 1].time <= x.time));
const plain = M.parseLrc('第一行\n\n第二行\n[某标签]第三行');
ok('无时间标签退回纯文本', plain.synced === false && plain.lines.length === 3 && plain.lines[1].text === '第二行');
ok('空文本返回空列表', M.parseLrc('').lines.length === 0 && M.parseLrc(null).lines.length === 0);

console.log('歌词响应校验');
const badJson = '{"message":"\\u8bf7\\u6c42\\u6b21\\u6570\\u5df2\\u8fbe\\u4e0a\\u9650\\uff0c\\u8bf7\\u660e\\u5929\\u518d\\u8bd5"}';
ok('限流 JSON 不当歌词', M.parseLyricResponse(badJson) === null);
ok('普通错误文本不当歌词', M.parseLyricResponse('请求次数已达上限，请明天再试') === null);
ok('HTML 错误页不当歌词', M.parseLyricResponse('<!DOCTYPE html><html>502</html>') === null);
ok('转义 unicode 乱码不当歌词', M.parseLyricResponse('\\u8bf7\\u6c42\\u6b21\\u6570\\u5df2\\u8fbe\\u4e0a\\u9650') === null);
ok('正常同步歌词通过', M.parseLyricResponse('[00:01.00]第一句\n[00:02.00]第二句').synced === true);
ok('正常纯文本歌词通过', M.parseLyricResponse('第一句\n第二句').lines.length === 2);
ok('JSON 歌词包装也能取正文', M.parseLyricResponse('{"lrc":{"lyric":"[00:01.00]第一句"}}').lines[0].text === '第一句');
ok('isBadLyricPayload 识别错误体', M.isBadLyricPayload(badJson) === true && M.isBadLyricPayload('[00:01.00]第一句') === false);

console.log('歌词定位与摘句');
const lines = parsed.lines;
ok('lyricAt 命中当前行', M.lyricAt(lines, 2.1) >= 0 && lines[M.lyricAt(lines, 2.1)].text === '重复句');
ok('lyricAt 太早返回 -1', M.lyricAt(lines, 0.1) === -1);
const excerpt = M.pickExcerpt([{ text: '甲' }, { text: '乙' }, { text: '丙' }, { text: '丁' }], 1, 2, seqRng([0, 0]));
ok('摘句数量受 lyricMax 限制', excerpt.length === 1 && excerpt[0] === '乙');
const excerpt2 = M.pickExcerpt([{ text: '甲' }, { text: '乙' }, { text: '丙' }], 0, 3, seqRng([0.99, 0.99]));
ok('摘句按上限展开并去重', excerpt2.length === 3 && excerpt2.join('') === '甲乙丙');
ok('空歌词摘不出', M.pickExcerpt([], 0, 4).length === 0);

console.log('播放顺序');
ok('顺序下一首循环', M.nextIndex('order', 3, 2, true) === 0 && M.nextIndex('order', 3, 0, false) === 1);
ok('单曲循环自然播完回到自身', M.nextIndex('one', 3, 1, true) === 1);
ok('单曲循环手动下一首切走', M.nextIndex('one', 3, 1, false) === 2);
ok('随机不会选到自己', M.nextIndex('shuffle', 5, 2, true, seqRng([0.5])) !== 2 && M.nextIndex('shuffle', 1, 0, true, seqRng([0.5])) === 0);
ok('上一首逆序与随机', M.prevIndex('order', 3, 0) === 2 && M.prevIndex('shuffle', 4, 1, seqRng([0])) === 0);
ok('空列表返回 -1', M.nextIndex('order', 0, 0, true) === -1);
ok('模式轮换', M.cycleMode('order') === 'one' && M.cycleMode('one') === 'shuffle' && M.cycleMode('shuffle') === 'order');

console.log('一起听概率');
ok('resolveInvite 答应/等一会/拒绝', M.resolveInvite(seqRng([0.1]), 72, 18) === 'accepted' && M.resolveInvite(seqRng([0.8]), 72, 18) === 'later' && M.resolveInvite(seqRng([0.95]), 72, 18) === 'rejected');
const cfg = M.normSettings({ invitePct: 10 });
ok('冷却未到不能邀请', M.canInvite(cfg, 5000, 4000) === false);
ok('冷却到了可邀请', M.canInvite(cfg, 13 * 60000, 0) === true);
ok('邀请概率边界', M.rollInvite(cfg, seqRng([0.05])) === true && M.rollInvite(cfg, seqRng([0.5])) === false);
ok('单格概率判定', M.rollChance(cfg, 'lyricPct', seqRng([0.1])) === true && M.rollChance(cfg, 'lyricPct', seqRng([0.99])) === false);
const endCfg = M.normSettings({ pausePct: 10, randomPct: 20, modePct: 10, reservePct: 10, nextPct: 10 });
ok('曲终无事发生', M.rollTrackEnd(endCfg, seqRng([0.95])) === '');
ok('曲终按权重段命中随机挑歌', M.rollTrackEnd(endCfg, seqRng([0.15])) === 'random');
ok('曲终命中换模式', M.rollTrackEnd(endCfg, seqRng([0.35])) === 'mode');
ok('曲终全部为 0 不触发', M.rollTrackEnd({ pausePct: 0, randomPct: 0, modePct: 0, reservePct: 0, nextPct: 0 }, seqRng([0])) === '');

console.log('网易云 URL 与搜索解析');
ok('metingUrl 拼地址', M.metingUrl('https://api.injahow.cn/meting/', 'url', '186016') === 'https://api.injahow.cn/meting/?server=netease&type=url&id=186016');
ok('metingUrl 无尾斜杠', M.metingUrl('https://api.qijieya.cn/meting', 'lrc', 42) === 'https://api.qijieya.cn/meting/?server=netease&type=lrc&id=42');
ok('官方免费外链拼地址', M.ncmOuterUrl('3472139655') === 'https://music.163.com/song/media/outer/url?id=3472139655.mp3');
ok('官方外链只接受数字 id', M.ncmOuterUrl('abc') === '' && M.ncmOuterUrl(null) === '' && M.ncmOuterUrl(' 186016 ') === 'https://music.163.com/song/media/outer/url?id=186016.mp3');
ok('自建接口取播放地址路径', M.ncmSongUrlPath('1901371647', 'exhigh') === '/song/url/v1?id=1901371647&level=exhigh' && M.ncmSongUrlPath(' 186016 ') === '/song/url/v1?id=186016&level=exhigh' && M.ncmSongUrlPath('abc') === '');
ok('旧接口兜底路径', M.ncmSongUrlLegacyPath('1901371647') === '/song/url?id=1901371647&br=320000' && M.ncmSongUrlLegacyPath(null) === '');
ok('播放地址升级 https 与协议相对', M.audioHttpsUrl('http://m701.music.126.net/a.mp3') === 'https://m701.music.126.net/a.mp3' && M.audioHttpsUrl('//m8.music.126.net/b.mp3') === 'https://m8.music.126.net/b.mp3' && M.audioHttpsUrl('javascript:alert(1)') === '');
const urlVip = M.parseNcmSongUrl(JSON.stringify({ data: [{ id: 1901371647, url: 'http://m701.music.126.net/vip.mp3', br: 320000, code: 200, expi: 1200, freeTrialInfo: null }] }));
ok('接口回包：VIP 完整地址可用并升级 https', urlVip.url === 'https://m701.music.126.net/vip.mp3' && urlVip.trial === false && urlVip.expi === 1200 && urlVip.br === 320000);
const urlTrial = M.parseNcmSongUrl(JSON.stringify({ data: [{ id: 1, url: 'http://m701.music.126.net/trial.mp3', code: 200, freeTrialInfo: { start: 0, end: 30 } }] }));
ok('接口回包：试听片段不当作完整播放', urlTrial.url === '' && urlTrial.trial === true);
ok('接口回包：空 url / 非 200 / 坏数据都不可用', M.parseNcmSongUrl(JSON.stringify({ data: [{ url: null, code: 404 }] })).url === '' && M.parseNcmSongUrl(JSON.stringify({ data: [{ url: 'https://x/a.mp3', code: 404 }] })).url === '' && M.parseNcmSongUrl('not json').url === '' && M.parseNcmSongUrl('').url === '');
ok('接口回包：data 单对象与 songs 兼容', M.parseNcmSongUrl(JSON.stringify({ data: { url: 'https://x/single.mp3', code: 200 } })).url === 'https://x/single.mp3' && M.parseNcmSongUrl(JSON.stringify({ songs: [{ url: 'https://x/song.mp3' }] })).url === 'https://x/song.mp3');
ok('会员探测地址走 injahow', M.ncmProbeUrl('1901371647') === 'https://api.injahow.cn/meting/?server=netease&type=url&id=1901371647' && M.ncmProbeUrl('abc') === '');
ok('字节判定：整曲=free', M.classifyNcmHead(200, 6802605) === 'free' && M.classifyNcmHead(206, 800000) === 'free');
ok('字节判定：30/45 秒试听=会员', M.classifyNcmHead(200, 480813) === 'vip' && M.classifyNcmHead(200, 720813) === 'vip' && M.classifyNcmHead(200, 0) === 'vip');
ok('字节判定：非 2xx / 无长度=判不出', M.classifyNcmHead(404, 0) === 'unknown' && M.classifyNcmHead(0, 0) === 'unknown' && M.classifyNcmHead(200, null) === 'unknown');
ok('fixPic 升级 https', M.fixPic('http://p3.music.126.net/a.jpg') === 'https://p3.music.126.net/a.jpg' && M.fixPic('//p4.music.126.net/b.jpg') === 'https://p4.music.126.net/b.jpg');

const vk = JSON.stringify({ code: 200, data: [{ id: 186016, song: '晴天', singer: '周杰伦', album: '叶惠美', cover: 'http://p3.music.126.net/x.jpg' }] });
const vkRows = M.parseVkeysSearch(vk);
ok('vkeys 搜索结果解析', vkRows.length === 1 && vkRows[0].nid === '186016' && vkRows[0].name === '晴天' && vkRows[0].artist === '周杰伦' && vkRows[0].pic.indexOf('https://') === 0);
ok('vkeys 非 200 返回空', M.parseVkeysSearch('{"code":500,"data":[]}').length === 0 && M.parseVkeysSearch('bad').length === 0);

const meto = JSON.stringify([{ title: '七里香', author: '周杰伦', url: 'https://api.i-meto.com/meting/api?server=netease&type=url&id=186001&auth=x', pic: 'http://p4.music.126.net/y.jpg' }]);
const metoRows = M.parseMetoSearch(meto);
ok('i-meto 搜索解析歌号与字段', metoRows.length === 1 && metoRows[0].nid === '186001' && metoRows[0].name === '七里香' && metoRows[0].artist === '周杰伦');

const pl = JSON.stringify([
  { name: 'A', artist: '歌手1', url: 'https://api.qijieya.cn/meting/?server=netease&type=url&id=10001', pic: 'http://p1.music.126.net/a.jpg' },
  { name: 'B', artist: '歌手2', url: 'https://api.qijieya.cn/meting/?server=netease&type=url&id=10002', pic: '//p2.music.126.net/b.jpg' },
  { name: '回包单对象', artist: 'C', url: '?id=10003' }
]);
const plRows = M.parseMetingList(pl);
ok('playlist 解析多条与封面 https', plRows.length === 3 && plRows[0].nid === '10001' && plRows[1].pic.indexOf('https://') === 0);
ok('playlist 单对象也支持', M.parseMetingList(JSON.stringify(JSON.parse(pl)[0])).length === 1);
ok('playlist 坏数据返回空', M.parseMetingList('not json').length === 0 && M.parseMetingList('[]').length === 0);

const own = M.parseOwnSongs(JSON.stringify({ result: { songs: [{ id: 333, name: '稻香', artists: [{ name: '周杰伦' }], album: { name: '魔杰座', picUrl: 'http://p3.music.126.net/z.jpg' }, duration: 223000 }] } }));
ok('自建接口 /search 解析', own.length === 1 && own[0].nid === '333' && own[0].dur === 223 && own[0].artist === '周杰伦' && own[0].album === '魔杰座');
const daily = M.parseOwnSongs(JSON.stringify({ data: { dailySongs: [{ id: 444, name: '晴天', ar: [{ name: '周杰伦' }], al: { name: '叶惠美', picUrl: '' }, dt: 269000 }] } }));
ok('自建接口 /recommend/songs 解析', daily.length === 1 && daily[0].nid === '444' && daily[0].dur === 269);
ok('自建歌单解析', M.parseOwnPlaylists(JSON.stringify({ playlist: [{ id: 99, name: '我喜欢的音乐', coverImgUrl: 'http://x/y.jpg', trackCount: 12 }] }))[0].id === '99');
ok('自建歌单封面 https', M.parseOwnPlaylists(JSON.stringify({ playlist: [{ id: 99, name: 'x', coverImgUrl: 'http://x/y.jpg', trackCount: 1 }] }))[0].cover.indexOf('https://') === 0);

console.log('粘贴文本识别');
const ex1 = M.extractNcmInput('2064961530');
ok('纯数字识别为歌曲', ex1.songs.length === 1 && ex1.songs[0] === '2064961530');
const ex2 = M.extractNcmInput('https://music.163.com/song?id=186016\nhttps://music.163.com/#/song?id=186016');
ok('歌曲链接去重', ex2.songs.length === 1 && ex2.songs[0] === '186016');
const ex3 = M.extractNcmInput('https://music.163.com/playlist?id=3778678\nhttps://y.music.163.com/m/playlist?id=3778678&userid=1');
ok('歌单链接识别并去重', ex3.playlists.length === 1 && ex3.playlists[0] === '3778678' && ex3.songs.length === 0);
const ex4 = M.extractNcmInput('https://music.163.com/song/media/outer/url?id=2064961530.mp3');
ok('outer/url 识别为歌曲', ex4.songs.length === 1 && ex4.songs[0] === '2064961530');
const ex5 = M.extractNcmInput('https://example.com/a.mp3\nhttp://example.com/b.m4a');
ok('音频直链识别并升级 https', ex5.urls.length === 2 && ex5.urls.every(u => u.indexOf('https://') === 0));
const ex6 = M.extractNcmInput('分享 https://163cn.tv/abc123 给你');
ok('163 短链单独列出', ex6.shorts.length === 1 && ex6.songs.length === 0);
const ex7 = M.extractNcmInput('186016\nhttps://music.163.com/playlist?id=123456\nhttps://example.com/c.ogg');
ok('混合输入逐类识别', ex7.songs.length === 1 && ex7.playlists.length === 1 && ex7.urls.length === 1);

console.log('播客 / 电台解析');
const progObj = {
  id: 1367665101, name: 'Visual Studio Code - 吕鹏', duration: 3626266,
  coverUrl: 'http://p2.music.126.net/cover.jpg',
  mainSong: { id: 530692704, name: 'Visual Studio Code - 吕鹏', duration: 3626266, album: { picUrl: 'http://p1.music.126.net/p.jpg' } },
  dj: { nickname: '代码时间' },
  radio: { id: 336355127, name: '代码时间' }
};
const pd = M.parseProgramDetail(JSON.stringify({ program: progObj }));
ok('节目详情解析节目名/DJ/电台/封面', pd && pd.nid === '530692704' && pd.name === 'Visual Studio Code - 吕鹏' && pd.artist === '代码时间' && pd.album === '代码时间' && pd.pic.indexOf('https://') === 0);
ok('节目详情标 podcast 与 programId/时长', pd && pd.kind === 'podcast' && pd.programId === '1367665101' && pd.dur === 3626);
ok('节目详情坏包返回 null', M.parseProgramDetail('bad') === null && M.parseProgramDetail('{"code":404}') === null);
const prog2 = Object.assign({}, progObj, { id: 1367665102, name: '第二期', mainSong: { id: 530692705, name: '第二期', duration: 1000 } });
const rp = M.parseRadioPrograms(JSON.stringify({ programs: [progObj, progObj, prog2] }));
ok('电台节目列表解析并去重', rp.length === 2 && rp[0].nid === '530692704' && rp[1].name === '第二期');
ok('电台节目列表空包返回空', M.parseRadioPrograms('{"programs":[]}').length === 0 && M.parseRadioPrograms('bad').length === 0);
const NL = String.fromCharCode(10);
const ex8 = M.extractNcmInput(['https://music.163.com/#/program?id=1367665101','https://y.music.163.com/m/program?id=1367665101','https://music.163.com/program/1367665102'].join(NL));
ok('节目链接识别并去重', ex8.programs.length === 2 && ex8.programs[0] === '1367665101' && ex8.programs[1] === '1367665102' && ex8.songs.length === 0 && ex8.radios.length === 0);
const ex9 = M.extractNcmInput(['https://music.163.com/#/djradio?id=336355127','https://music.163.com/djradio/336355128','http://music.163.com/radio?id=1222636489&userid=13195783330&app_version=9.6.40'].join(NL));
ok('电台链接识别（含 /radio?id=）', ex9.radios.length === 3 && ex9.radios[0] === '336355127' && ex9.radios[2] === '1222636489' && ex9.songs.length === 0);
const ex10 = M.extractNcmInput(['186016','https://music.163.com/#/program?id=1367665101','https://music.163.com/#/djradio?id=336355127'].join(NL));
ok('歌曲/节目/电台混合识别', ex10.songs.length === 1 && ex10.programs.length === 1 && ex10.radios.length === 1);

if (failed) {
  console.log('\n失败 ' + failed + ' 项');
  process.exit(1);
}
console.log('\n音乐规则单测全部通过');
