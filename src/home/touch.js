/* yanio · 桌面：触碰
   桌面第二页的轻互动应用：联系人会随机来碰你，或向你申请一次触碰；
   你也可以挑动作和一张留言字卡向联系人申请，由联系人决定同意或婉拒。
   动作字卡放在字卡库「触碰动作」独立分类里，可单独开关 / 自行添加；
   一次触碰可混合多个动作字卡。留言字卡只读字卡库文字卡（不含图片 / 表情包 / 语音），
   不调用 AI、不生成库外内容；数据写 yanio.touch.v1。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  function appOff(id) {
    try { return !!(window.Home && typeof window.Home.appInstalled === 'function' && !window.Home.appInstalled(id)); } catch (e) { return false; }
  }
  const esc = H.esc;
  const uid = H.uid;
  const baseDayLabel = typeof H.dayLabel === 'function'
    ? H.dayLabel
    : function (ts) { const d = new Date(ts); return (d.getMonth() + 1) + '月' + d.getDate() + '日'; };
  function dayLabel(ts) {
    const d = new Date(Number(ts) || 0), now = new Date();
    if (d.getFullYear() !== now.getFullYear()) return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
    return baseDayLabel(ts);
  }
  const Y = window.Y || {};
  const RK = Y.recordkit || {};
  const KEY = 'yanio.touch.v1';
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

  const MAX_RECORDS = 300;
  const CARD_MAX = 180;
  const MAX_ACTIONS = 5;
  const MAX_PENDING_IN = 8;
  /* 聊天页快捷触碰创建的申请：到点由触碰模块统一把同意 / 婉拒 / 反撩结果回投到来源聊天框；
     viaBox 持久化在记录上，刷新 / 重开后仍能补发 */
  const quickRecordIds = Object.create(null);
  const QUICK_BOXES = ['chat', 'sms', 'dm', 'qchat', 'vchat', 'tchat', 'music'];
  function validQuickBox(box) {
    box = String(box || '');
    return QUICK_BOXES.indexOf(box) >= 0 ? box : '';
  }

  const TOUCH_ACT_PATH = 'import.触碰动作';
  const TOUCH_MSG_PATH = 'import.触碰留言';
  const REPLY_CHAT_PATHS = ['import.主字卡', 'import.颜文字', 'import.emoji'];

  /* 内置动作：都是公开场合也自然的亲近动作，不含越界内容。
     对应字卡库系统预设「触碰动作」分类（import.触碰动作），可单独开关。 */
  const ACTIONS = [
    { id: 'pat', label: '摸摸头', touchToUser: '轻轻摸了摸你的头', touchToPeer: '轻轻摸了摸{peer}的头', ask: '可以摸摸你的头吗？', askCore: '摸摸你的头' },
    { id: 'hand', label: '牵牵手', touchToUser: '牵了牵你的手', touchToPeer: '牵了牵{peer}的手', ask: '可以牵一下你的手吗？', askCore: '牵一下你的手' },
    { id: 'hug', label: '抱一下', touchToUser: '轻轻抱了你一下', touchToPeer: '轻轻抱了抱{peer}', ask: '可以抱你一下吗？', askCore: '抱你一下' },
    { id: 'cheek', label: '戳脸颊', touchToUser: '轻轻戳了戳你的脸颊', touchToPeer: '轻轻戳了戳{peer}的脸颊', ask: '可以戳一下你的脸颊吗？', askCore: '戳一下你的脸颊' },
    { id: 'shoulder', label: '拍拍肩', touchToUser: '拍了拍你的肩膀', touchToPeer: '拍了拍{peer}的肩膀', ask: '可以拍拍你的肩吗？', askCore: '拍拍你的肩' },
    { id: 'lean', label: '靠肩膀', touchToUser: '靠了靠你的肩膀', touchToPeer: '靠了靠{peer}的肩膀', ask: '可以靠一下你的肩膀吗？', askCore: '靠一下你的肩膀' },
    { id: 'hair', label: '揉头发', touchToUser: '揉了揉你的头发', touchToPeer: '揉了揉{peer}的头发', ask: '可以揉揉你的头发吗？', askCore: '揉揉你的头发' },
    { id: 'fingertip', label: '碰指尖', touchToUser: '碰了碰你的指尖', touchToPeer: '碰了碰{peer}的指尖', ask: '可以碰一下你的指尖吗？', askCore: '碰一下你的指尖' },
    { id: 'collar', label: '理衣领', touchToUser: '帮你理了理衣领', touchToPeer: '帮{peer}理了理衣领', ask: '可以帮你理一下衣领吗？', askCore: '帮你理一下衣领' },
    { id: 'coat', label: '披外套', touchToUser: '给你披上了外套', touchToPeer: '给{peer}披上了外套', ask: '可以给你披件外套吗？', askCore: '给你披件外套' },
    { id: 'tea', label: '递热饮', touchToUser: '递给你一杯热饮', touchToPeer: '递给{peer}一杯热饮', ask: '可以递给你一杯热饮吗？', askCore: '递给你一杯热饮' },
    { id: 'pinky', label: '拉勾', touchToUser: '和你拉了拉勾', touchToPeer: '和{peer}拉了拉勾', ask: '可以和你拉勾吗？', askCore: '和你拉勾' },
    /* 扩展预设 24 张：小互动 / 亲近 / 照顾，全部是温和、日常可发生的动作 */
    { id: 'wave', label: '挥挥手', touchToUser: '朝你挥了挥手', touchToPeer: '朝{peer}挥了挥手', ask: '可以朝你挥挥手吗？', askCore: '朝你挥挥手' },
    { id: 'highfive', label: '击个掌', touchToUser: '和你击了个掌', touchToPeer: '和{peer}击了个掌', ask: '可以和你击个掌吗？', askCore: '和你击个掌' },
    { id: 'fistbump', label: '碰碰拳', touchToUser: '和你轻轻碰了碰拳', touchToPeer: '和{peer}轻轻碰了碰拳', ask: '可以和你碰个拳吗？', askCore: '和你碰个拳' },
    { id: 'bonk', label: '弹脑门', touchToUser: '轻轻弹了一下你的脑门', touchToPeer: '轻轻弹了一下{peer}的脑门', ask: '可以弹一下你的脑门吗？', askCore: '弹一下你的脑门' },
    { id: 'nose', label: '刮鼻子', touchToUser: '轻轻刮了一下你的鼻尖', touchToPeer: '轻轻刮了一下{peer}的鼻尖', ask: '可以刮一下你的鼻子吗？', askCore: '刮一下你的鼻子' },
    { id: 'photo', label: '拍合照', touchToUser: '举起手机和你拍了张合照', touchToPeer: '举起手机和{peer}拍了张合照', ask: '可以一起拍张照吗？', askCore: '一起拍张照' },
    { id: 'whisper', label: '说悄悄话', touchToUser: '凑到你耳边说了句悄悄话', touchToPeer: '凑到{peer}耳边说了句悄悄话', ask: '可以和你说句悄悄话吗？', askCore: '和你说句悄悄话' },
    { id: 'thumb', label: '竖拇指', touchToUser: '朝你竖了个大拇指', touchToPeer: '朝{peer}竖了个大拇指', ask: '可以朝你竖个大拇指吗？', askCore: '朝你竖个大拇指' },
    { id: 'sleeve', label: '拽袖口', touchToUser: '轻轻拽了拽你的袖口', touchToPeer: '轻轻拽了拽{peer}的袖口', ask: '可以拽一下你的袖口吗？', askCore: '拽一下你的袖口' },
    { id: 'hairpin', label: '别头发', touchToUser: '帮你把碎发别到了耳后', touchToPeer: '帮{peer}把碎发别到了耳后', ask: '可以帮你把碎发别到耳后吗？', askCore: '帮你把碎发别到耳后' },
    { id: 'ear', label: '揉耳朵', touchToUser: '轻轻揉了揉你的耳朵', touchToPeer: '轻轻揉了揉{peer}的耳朵', ask: '可以揉揉你的耳朵吗？', askCore: '揉揉你的耳朵' },
    { id: 'face', label: '捧捧脸', touchToUser: '轻轻捧了捧你的脸', touchToPeer: '轻轻捧了捧{peer}的脸', ask: '可以捧一下你的脸吗？', askCore: '捧一下你的脸' },
    { id: 'back', label: '拍拍背', touchToUser: '轻轻拍了拍你的背', touchToPeer: '轻轻拍了拍{peer}的背', ask: '可以拍拍你的背吗？', askCore: '拍拍你的背' },
    { id: 'arm', label: '挽手臂', touchToUser: '轻轻挽住了你的手臂', touchToPeer: '轻轻挽住了{peer}的手臂', ask: '可以挽一下你的手臂吗？', askCore: '挽一下你的手臂' },
    { id: 'blanket', label: '盖毯子', touchToUser: '给你披上了一条毯子', touchToPeer: '给{peer}披上了一条毯子', ask: '可以给你盖条毯子吗？', askCore: '给你盖条毯子' },
    { id: 'scarf', label: '围围巾', touchToUser: '帮你把围巾拢好了', touchToPeer: '帮{peer}把围巾拢好了', ask: '可以帮你把围巾拢好吗？', askCore: '帮你把围巾拢好' },
    { id: 'umbrella', label: '撑伞', touchToUser: '把伞往你那边倾了倾', touchToPeer: '把伞往{peer}那边倾了倾', ask: '可以替你撑一会儿伞吗？', askCore: '替你撑一会儿伞' },
    { id: 'candy', label: '递颗糖', touchToUser: '往你手心里放了一颗糖', touchToPeer: '往{peer}手心里放了一颗糖', ask: '可以给你一颗糖吗？', askCore: '给你一颗糖' },
    { id: 'water', label: '递温水', touchToUser: '给你递了一杯温水', touchToPeer: '给{peer}递了一杯温水', ask: '可以给你递杯温水吗？', askCore: '给你递杯温水' },
    { id: 'snack', label: '分零食', touchToUser: '把零食分了你一半', touchToPeer: '把零食分了{peer}一半', ask: '可以分你一半零食吗？', askCore: '分你一半零食' },
    { id: 'earphone', label: '分耳机', touchToUser: '分了一只耳机给你', touchToPeer: '分了{peer}一只耳机', ask: '可以分你一只耳机吗？', askCore: '分你一只耳机' },
    { id: 'note', label: '递纸条', touchToUser: '悄悄递给你一张小纸条', touchToPeer: '悄悄递给{peer}一张小纸条', ask: '可以递给你一张小纸条吗？', askCore: '递给你一张小纸条' },
    { id: 'flower', label: '递束花', touchToUser: '递给你一小束花', touchToPeer: '递给{peer}一小束花', ask: '可以送你一小束花吗？', askCore: '送你一小束花' },
    { id: 'forehead', label: '试额头', touchToUser: '伸手试了试你额头的温度', touchToPeer: '伸手试了试{peer}额头的温度', ask: '可以摸摸你的额头吗？', askCore: '试试你额头的温度' },
    /* 情侣亲密动作 40 张：真实的肢体触碰（亲吻 / 拥抱 / 牵手 / 抚摸），适合恋爱关系 */
    { id: 'kissforehead', label: '亲额头', touchToUser: '低头亲了亲你的额头', touchToPeer: '低头亲了亲{peer}的额头', ask: '可以亲一下你的额头吗？', askCore: '亲一下你的额头' },
    { id: 'kisscheek', label: '亲脸颊', touchToUser: '低头亲了亲你的脸颊', touchToPeer: '低头亲了亲{peer}的脸颊', ask: '可以亲一下你的脸颊吗？', askCore: '亲一下你的脸颊' },
    { id: 'kisscorner', label: '亲嘴角', touchToUser: '捧起你的脸，轻轻亲了亲你的嘴角', touchToPeer: '捧起{peer}的脸，轻轻亲了亲{peer}的嘴角', ask: '可以亲一下你的嘴角吗？', askCore: '亲一下你的嘴角' },
    { id: 'kisshair', label: '亲发顶', touchToUser: '低头亲了亲你的发顶', touchToPeer: '低头亲了亲{peer}的发顶', ask: '可以亲一下你的发顶吗？', askCore: '亲一下你的发顶' },
    { id: 'kisshand', label: '吻手背', touchToUser: '执起你的手，低头吻了吻你的手背', touchToPeer: '执起{peer}的手，低头吻了吻{peer}的手背', ask: '可以吻一下你的手背吗？', askCore: '吻一下你的手背' },
    { id: 'kissfinger', label: '吻指尖', touchToUser: '握着你的手，低头吻了吻你的指尖', touchToPeer: '握着{peer}的手，低头吻了吻{peer}的指尖', ask: '可以吻一下你的指尖吗？', askCore: '吻一下你的指尖' },
    { id: 'kisswrist', label: '吻手腕', touchToUser: '低头轻轻吻了吻你的手腕', touchToPeer: '低头轻轻吻了吻{peer}的手腕', ask: '可以吻一下你的手腕吗？', askCore: '吻一下你的手腕' },
    { id: 'kisspalm', label: '吻掌心', touchToUser: '摊开你的手，低头吻了吻你的掌心', touchToPeer: '摊开{peer}的手，低头吻了吻{peer}的掌心', ask: '可以吻一下你的掌心吗？', askCore: '吻一下你的掌心' },
    { id: 'kissshoulder', label: '亲肩膀', touchToUser: '低头亲了亲你的肩膀', touchToPeer: '低头亲了亲{peer}的肩膀', ask: '可以亲一下你的肩膀吗？', askCore: '亲一下你的肩膀' },
    { id: 'interlock', label: '十指相扣', touchToUser: '和你十指相扣，握紧了你的手', touchToPeer: '和{peer}十指相扣，握紧了{peer}的手', ask: '可以和你十指相扣吗？', askCore: '和你十指相扣' },
    { id: 'tighten', label: '抱紧', touchToUser: '伸手把你紧紧抱进了怀里', touchToPeer: '伸手把{peer}紧紧抱进了怀里', ask: '可以抱紧你吗？', askCore: '抱紧你' },
    { id: 'backhug', label: '从背后抱', touchToUser: '从背后轻轻抱住了你', touchToPeer: '从背后轻轻抱住了{peer}', ask: '可以从背后抱你吗？', askCore: '从背后抱你' },
    { id: 'waistside', label: '搂腰', touchToUser: '伸手轻轻搂住了你的腰', touchToPeer: '伸手轻轻搂住了{peer}的腰', ask: '可以搂一下你的腰吗？', askCore: '搂一下你的腰' },
    { id: 'shoulderhold', label: '搂肩', touchToUser: '伸手把你揽进怀里，搂住了你的肩', touchToPeer: '伸手把{peer}揽进怀里，搂住了{peer}的肩', ask: '可以搂一下你的肩吗？', askCore: '搂一下你的肩' },
    { id: 'bosom', label: '靠怀里', touchToUser: '把你轻轻揽进了怀里', touchToPeer: '把{peer}轻轻揽进了怀里', ask: '可以靠进你怀里吗？', askCore: '靠进你怀里' },
    { id: 'pullhug', label: '拉进怀里', touchToUser: '握住你的手腕，把你拉进了怀里', touchToPeer: '握住{peer}的手腕，把{peer}拉进了怀里', ask: '可以把你拉进怀里吗？', askCore: '把你拉进怀里' },
    { id: 'holdlong', label: '不撒手', touchToUser: '抱着你，好一会儿都没撒手', touchToPeer: '抱着{peer}，好一会儿都没撒手', ask: '可以多抱你一会儿吗？', askCore: '多抱你一会儿' },
    { id: 'hugsway', label: '抱着晃', touchToUser: '抱着你轻轻晃了晃', touchToPeer: '抱着{peer}轻轻晃了晃', ask: '可以抱着你轻轻晃一下吗？', askCore: '抱着你轻轻晃一下' },
    { id: 'lap', label: '枕腿上', touchToUser: '拍了拍腿，让你枕在了腿上', touchToPeer: '拍了拍腿，让{peer}枕在了腿上', ask: '可以枕一下你的腿吗？', askCore: '枕一下你的腿' },
    { id: 'carry', label: '抱起来', touchToUser: '伸手把你抱了起来', touchToPeer: '伸手把{peer}抱了起来', ask: '可以把你抱起来吗？', askCore: '把你抱起来' },
    { id: 'piggyback', label: '背一下', touchToUser: '在你面前蹲下身，把你背了起来', touchToPeer: '在{peer}面前蹲下身，把{peer}背了起来', ask: '可以背你一下吗？', askCore: '背你一下' },
    { id: 'neckhug', label: '搂脖子', touchToUser: '伸手搂住了你的脖子', touchToPeer: '伸手搂住了{peer}的脖子', ask: '可以搂一下你的脖子吗？', askCore: '搂一下你的脖子' },
    { id: 'foreheadtouch', label: '抵额头', touchToUser: '低下头，和你额头抵着额头', touchToPeer: '低下头，和{peer}额头抵着额头', ask: '可以和你额头抵着额头吗？', askCore: '和你额头抵着额头' },
    { id: 'nosenose', label: '碰鼻尖', touchToUser: '凑近了和你碰了碰鼻尖', touchToPeer: '凑近了和{peer}碰了碰鼻尖', ask: '可以和你碰碰鼻尖吗？', askCore: '和你碰碰鼻尖' },
    { id: 'nuzzle', label: '蹭蹭脸', touchToUser: '偏过头轻轻蹭了蹭你的脸', touchToPeer: '偏过头轻轻蹭了蹭{peer}的脸', ask: '可以蹭蹭你的脸吗？', askCore: '蹭蹭你的脸' },
    { id: 'thumbcheek', label: '蹭脸颊', touchToUser: '用拇指轻轻蹭了蹭你的脸颊', touchToPeer: '用拇指轻轻蹭了蹭{peer}的脸颊', ask: '可以用拇指蹭蹭你的脸颊吗？', askCore: '蹭蹭你的脸颊' },
    { id: 'pinchcheek', label: '捏脸', touchToUser: '伸手轻轻捏了捏你的脸', touchToPeer: '伸手轻轻捏了捏{peer}的脸', ask: '可以捏一下你的脸吗？', askCore: '捏一下你的脸' },
    { id: 'brush', label: '拨刘海', touchToUser: '伸手拨开落在你眼前的刘海', touchToPeer: '伸手拨开落在{peer}眼前的刘海', ask: '可以帮你拨一下刘海吗？', askCore: '帮你拨一下刘海' },
    { id: 'nape', label: '摸后颈', touchToUser: '手掌轻轻贴上了你的后颈', touchToPeer: '手掌轻轻贴上了{peer}的后颈', ask: '可以摸摸你的后颈吗？', askCore: '摸摸你的后颈' },
    { id: 'necknuzzle', label: '蹭颈窝', touchToUser: '低头把脸埋进你的颈窝蹭了蹭', touchToPeer: '低头把脸埋进{peer}的颈窝蹭了蹭', ask: '可以靠一下你的颈窝吗？', askCore: '靠一下你的颈窝' },
    { id: 'palmplay', label: '挠手心', touchToUser: '指尖轻轻挠了挠你的手心', touchToPeer: '指尖轻轻挠了挠{peer}的手心', ask: '可以挠挠你的手心吗？', askCore: '挠挠你的手心' },
    { id: 'fingerplay', label: '玩手指', touchToUser: '低头捏着你的手指轻轻把玩', touchToPeer: '低头捏着{peer}的手指轻轻把玩', ask: '可以玩玩你的手指吗？', askCore: '玩玩你的手指' },
    { id: 'hairplay', label: '绕发梢', touchToUser: '低头绕了绕你的发梢', touchToPeer: '低头绕了绕{peer}的发梢', ask: '可以绕绕你的发梢吗？', askCore: '绕绕你的发梢' },
    { id: 'soothehair', label: '顺头发', touchToUser: '顺着你的头发轻轻摸了摸', touchToPeer: '顺着{peer}的头发轻轻摸了摸', ask: '可以顺顺你的头发吗？', askCore: '顺顺你的头发' },
    { id: 'handback', label: '摸手背', touchToUser: '用指腹轻轻摩挲你的手背', touchToPeer: '用指腹轻轻摩挲{peer}的手背', ask: '可以摸摸你的手背吗？', askCore: '摸摸你的手背' },
    { id: 'wrist', label: '握手腕', touchToUser: '伸手握住了你的手腕', touchToPeer: '伸手握住了{peer}的手腕', ask: '可以握一下你的手腕吗？', askCore: '握一下你的手腕' },
    { id: 'shoulderpress', label: '按肩膀', touchToUser: '双手搭在你肩上，轻轻按了按', touchToPeer: '双手搭在{peer}肩上，轻轻按了按', ask: '可以帮你按按肩膀吗？', askCore: '帮你按按肩膀' },
    { id: 'earlobe', label: '摸耳垂', touchToUser: '低头轻轻捏了捏你的耳垂', touchToPeer: '低头轻轻捏了捏{peer}的耳垂', ask: '可以捏一下你的耳垂吗？', askCore: '捏一下你的耳垂' },
    { id: 'kneetouch', label: '碰膝盖', touchToUser: '坐下时膝盖轻轻碰了碰你的膝盖', touchToPeer: '坐下时膝盖轻轻碰了碰{peer}的膝盖', ask: '可以碰碰你的膝盖吗？', askCore: '碰碰你的膝盖' },
    { id: 'backrub', label: '揉腰', touchToUser: '伸手轻轻揉了揉你的腰侧', touchToPeer: '伸手轻轻揉了揉{peer}的腰侧', ask: '可以揉揉你的腰吗？', askCore: '揉揉你的腰' }
  ];
  const ACCEPT_REPLIES = ['好呀。', '嗯，可以。', '来吧。', '就一下哦。', '可以。'];
  const REJECT_REPLIES = ['这次先不要啦。', '等会儿再说吧。', '现在不太方便。', '下次吧。', '先不了。'];
  /* 动作轻动效图标：所有类别统一用同一颗爱心，不再手画各类小图标 */
  const HEART_GLYPH = '<path d="M12 20.2c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z"/>';
  function actionKind(id) {
    if (['pat', 'shoulder', 'hair', 'cheek', 'ear', 'bonk', 'nose', 'face', 'back', 'hairpin', 'forehead',
      'kissforehead', 'kisscheek', 'kisscorner', 'kisshair', 'foreheadtouch', 'nosenose', 'nuzzle', 'thumbcheek',
      'pinchcheek', 'brush', 'nape', 'necknuzzle', 'hairplay', 'soothehair', 'earlobe'].indexOf(id) >= 0) return 'pat';
    if (['hand', 'hug', 'lean', 'fingertip', 'pinky', 'wave', 'highfive', 'fistbump', 'sleeve', 'arm', 'thumb', 'whisper',
      'kisshand', 'kissfinger', 'kisswrist', 'kisspalm', 'kissshoulder', 'interlock', 'tighten', 'backhug', 'waistside',
      'shoulderhold', 'bosom', 'pullhug', 'holdlong', 'hugsway', 'lap', 'carry', 'piggyback', 'neckhug', 'palmplay',
      'fingerplay', 'handback', 'wrist', 'shoulderpress', 'kneetouch', 'backrub'].indexOf(id) >= 0) return 'hold';
    if (['collar', 'coat', 'tea', 'blanket', 'scarf', 'umbrella', 'candy', 'water', 'snack', 'earphone', 'note', 'flower', 'photo'].indexOf(id) >= 0) return 'care';
    return 'touch';
  }
  function actionKindOf(a) {
    if (!a) return 'touch';
    const k = actionKind(a.id);
    if (a.custom && !a.overridden && k === 'touch') {
      const g = String(a.group || '');
      if (g.indexOf('照顾') >= 0) return 'care';
      if (g.indexOf('亲密') >= 0 || g.indexOf('情侣') >= 0 || g.indexOf('恋人') >= 0) return 'hold';
      if (g.indexOf('亲近') >= 0 || g.indexOf('小互动') >= 0) return 'hold';
      if (g.indexOf('拍抚') >= 0) return 'pat';
    }
    return k;
  }

  function defaults() {
    return {
      v: 1,
      settings: {
        activeOn: true,
        activeCool: 30,
        activeCoolUnit: 'min',
        activePct: 100,
        acceptPct: 75,
        requestPct: 45,
        manualCool: 1,
        manualCoolUnit: 'min',
        manualPct: 80,
        replyPct: 80,
        reqMin: 1,
        reqMax: 3,
        touchMin: 1,
        touchMax: 3,
        cards: { preset: true, custom: true }
      },
      records: [],
      state: { lastActiveAt: 0, lastManualAt: 0 }
    };
  }
  function clampNum(v, def, min, max) {
    const n = Number(v);
    if (!isFinite(n)) return def;
    return Math.max(min, Math.min(max, n));
  }
  function deriveAskCore(v) {
    let t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    t = t.replace(/[。.!！?？]+$/g, '').trim();
    t = t.replace(/^(能不能|可不可以|可以|能让我|让我|我想|能|想)\s*/, '');
    t = t.replace(/(好不好|行不行|可不可以|可以吗|行吗|好吗|要不要)[?？]?$/, '').trim();
    t = t.replace(/吗[?？]?$/, '').trim();
    return t;
  }
  function actionGroupOf(id) {
    if (['kissforehead', 'kisscheek', 'kisscorner', 'kisshair', 'kisshand', 'kissfinger', 'kisswrist', 'kisspalm',
      'kissshoulder', 'interlock', 'tighten', 'backhug', 'waistside', 'shoulderhold', 'bosom', 'pullhug', 'holdlong',
      'hugsway', 'lap', 'carry', 'piggyback', 'neckhug', 'foreheadtouch', 'nosenose', 'nuzzle', 'thumbcheek',
      'pinchcheek', 'brush', 'nape', 'necknuzzle', 'palmplay', 'fingerplay', 'hairplay', 'soothehair', 'handback',
      'wrist', 'shoulderpress', 'earlobe', 'kneetouch', 'backrub'].indexOf(id) >= 0) return '亲密';
    if (['wave', 'highfive', 'fistbump', 'bonk', 'nose', 'photo', 'whisper', 'thumb'].indexOf(id) >= 0) return '小互动';
    if (['sleeve', 'hairpin', 'ear', 'face', 'back', 'arm'].indexOf(id) >= 0) return '亲近';
    if (['blanket', 'scarf', 'umbrella', 'candy', 'water', 'snack', 'earphone', 'note', 'flower', 'forehead'].indexOf(id) >= 0) return '照顾';
    return '常用';
  }
  function actionGroupOrder(actions) {
    const order = ['亲密', '常用', '小互动', '亲近', '照顾', '自行添加'];
    const present = {};
    (actions || []).forEach(function (a) {
      const g = (a && a.group) ? String(a.group) : '常用';
      present[g] = 1;
    });
    const out = order.filter(function (g) { return present[g]; });
    Object.keys(present).forEach(function (g) { if (out.indexOf(g) < 0) out.push(g); });
    return out;
  }
  const ACTION_BY_ID = {};
  ACTIONS.forEach(function (a) { ACTION_BY_ID[a.id] = a; });
  /* 自行添加动作字卡按联系人 id 缓存：每次抽卡 / 渲染都遍历 M.imported 会让
     素材库缓存来回切换（public ↔ 当前联系人），大库时整份反复解析深拷贝很卡 */
  let touchItemsCache = {};
  function touchActItems(id) {
    id = id || materialId();
    let c = touchItemsCache[id];
    if (c) return c;
    const M = Y.materials;
    let list = [];
    if (M && typeof M.imported === 'function') {
      try { list = M.imported(id, TOUCH_ACT_PATH) || []; } catch (e) { list = []; }
    }
    const map = {};
    list.forEach(function (it) {
      const key = validCardText(cardTextOf(it));
      if (key && !Object.prototype.hasOwnProperty.call(map, key)) map[key] = it;
    });
    c = { list: list, map: map };
    touchItemsCache[id] = c;
    return c;
  }
  function findCustomItem(text) {
    const M = Y.materials;
    if (!M || typeof M.imported !== 'function') return null;
    const target = validCardText(text);
    if (!target) return null;
    const map = touchActItems(materialId()).map;
    return Object.prototype.hasOwnProperty.call(map, target) ? map[target] : null;
  }
  function actionOf(id) {
    const key = String(id == null ? '' : id);
    const base = ACTION_BY_ID[key];
    if (base) {
      const it = findCustomItem(base.label);
      if (it && !touchActionDisabled(it)) {
        const ov = customActionFromItem(it, base);
        if (ov) return ov;
      }
      return base;
    }
    if (key.indexOf('t:') === 0) {
      const text = key.slice(2);
      const it = findCustomItem(text);
      if (it) {
        const a = customActionFromItem(it);
        if (a) return a;
      }
      const a = customActionFromText(text);
      if (a) return a;
    }
    return ACTIONS[0];
  }
  function fillPeer(text, peer) {
    return String(text || '').replace(/\{peer\}/g, peer || 'TA');
  }
  function stripAskCore(a) {
    if (a && a.askCore) return a.askCore;
    return deriveAskCore((a && a.ask) || (a && a.label) || '') || ((a && a.label) || '');
  }
  function actionTemplateText(v) {
    const t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    if (!t || t.length > 120) return '';
    if (/^(mref:|data:image\/|blob:|https?:\/\/)/i.test(t)) return '';
    return t;
  }
  /* 自行添加的动作字卡：可带 touchToUser / touchToPeer / ask 模板字段；
     没填模板时退回用卡面文字本身拼句（同样可混合） */
  function customActionFromItem(item, base) {
    const obj = (item && typeof item === 'object') ? item : {};
    const rawText = base ? base.label : validCardText(cardTextOf(item));
    if (!rawText) return null;
    const label = base ? base.label : (rawText.length > 14 ? rawText.slice(0, 14) + '…' : rawText);
    const toUser = actionTemplateText(obj.touchToUser) || (base ? base.touchToUser : rawText);
    const toPeer = actionTemplateText(obj.touchToPeer) || (base ? base.touchToPeer : toUser.replace(/你/g, '{peer}'));
    const givenAsk = actionTemplateText(obj.ask) || (base ? base.ask : '');
    let core = actionTemplateText(obj.askCore) || (base ? base.askCore : '');
    if (!core) core = deriveAskCore(givenAsk || rawText);
    if (!core) core = base ? base.askCore : rawText;
    const ask = givenAsk || ('可以' + core + '吗？');
    const out = {
      id: base ? base.id : 't:' + rawText,
      label: label,
      touchToUser: toUser,
      touchToPeer: toPeer,
      ask: ask,
      askCore: core,
      custom: true
    };
    if (base) {
      out.group = base.group || actionGroupOf(base.id);
      out.overridden = true;
    }
    return out;
  }
  function customActionFromText(text) {
    return customActionFromItem({ text: text }, null);
  }
  function touchPublicMatId() {
    const M = Y.materials;
    return (M && M.PUBLIC_ID) ? M.PUBLIC_ID : 'public';
  }
  function touchCardInRaw(id, item) {
    const M = Y.materials;
    if (!M) return false;
    const target = validCardText(cardTextOf(item));
    if (!target) return false;
    let list = [];
    try {
      if (typeof M.importedRaw === 'function') list = M.importedRaw(id, TOUCH_ACT_PATH) || [];
      else if (typeof M.load === 'function') {
        const d = M.load(id);
        list = d && d.text && Array.isArray(d.text[TOUCH_ACT_PATH]) ? d.text[TOUCH_ACT_PATH] : [];
      }
    } catch (e) { list = []; }
    for (let i = 0; i < list.length; i++) {
      if (validCardText(cardTextOf(list[i])) === target) return true;
    }
    return false;
  }
  /* 动作字卡是否停用：系统预设 / 公用自行添加存在公用池 public，
     专属自行添加存在当前联系人自己的库，两边各看各自的停用状态。
     scope 可显式传 'preset'（系统预设）或 'added'（自行添加）；不传则按实际所在池判断。 */
  function touchActionDisabled(item, scope) {
    const M = Y.materials;
    if (!M || typeof M.isCardDisabled !== 'function') return false;
    const disabledIn = function (id) {
      try { return !!M.isCardDisabled(id, TOUCH_ACT_PATH, item); } catch (e) { return false; }
    };
    const pub = touchPublicMatId();
    const own = materialId();
    if (scope === 'preset' || scope === 'public') return disabledIn(pub);
    if (scope === 'exclusive' || scope === 'own') return disabledIn(own);
    let present = false;
    if (touchCardInRaw(pub, item)) {
      present = true;
      if (!disabledIn(pub)) return false;
    }
    if (own && own !== pub && touchCardInRaw(own, item)) {
      present = true;
      if (!disabledIn(own)) return false;
    }
    return present ? true : false;
  }
  /* 动作字卡目录：内置动作字卡（跟随字卡库开关）+ 自行添加到「触碰动作」分类的卡 */
  function actionCatalog() {
    if (actionCache) return actionCache;
    const M = Y.materials;
    const out = [];
    let builtinLib = [];
    if (M && typeof M.builtin === 'function') {
      try { builtinLib = M.builtin(TOUCH_ACT_PATH) || []; } catch (e) { builtinLib = []; }
    }
    const libById = {}, libByLabel = {};
    builtinLib.forEach(function (it) {
      if (!it) return;
      const txt = cardTextOf(it);
      if (it.actionId && !libById[it.actionId]) libById[it.actionId] = it;
      if (txt && !libByLabel[txt]) libByLabel[txt] = it;
    });
    ACTIONS.forEach(function (a) {
      const libItem = libById[a.id] || libByLabel[a.label] || null;
      const enabled = libItem ? !touchActionDisabled(libItem, 'preset') : true;
      out.push(Object.assign({}, a, { enabled: enabled, from: 'preset', group: actionGroupOf(a.id) }));
    });
    if (M && typeof M.imported === 'function') {
      let added = [];
      try { added = touchActItems(materialId()).list; } catch (e) { added = []; }
      const seen = {};
      added.forEach(function (it) {
        const text = validCardText(cardTextOf(it));
        if (!text || seen[text]) return;
        seen[text] = 1;
        const customEnabled = !touchActionDisabled(it, 'added');
        /* 与系统预设同名：视为用自行添加的模板覆盖同名动作 */
        let idx = -1;
        for (let j = 0; j < out.length; j++) {
          if (out[j].label === text) { idx = j; break; }
        }
        if (idx >= 0) {
          if (customEnabled) {
            const base = out[idx];
            const ov = customActionFromItem(it, base);
            if (ov) {
              out[idx] = Object.assign({}, base, {
                touchToUser: ov.touchToUser,
                touchToPeer: ov.touchToPeer,
                ask: ov.ask,
                askCore: ov.askCore,
                custom: true,
                from: 'custom',
                overridden: true,
                enabled: true
              });
            }
          }
          return;
        }
        const a = customActionFromItem(it);
        if (!a) return;
        a.enabled = customEnabled;
        a.from = 'custom';
        a.group = actionTemplateText(it.group) || '自行添加';
        out.push(a);
      });
    }
    actionCache = out;
    actionMapCache = null;
    return out;
  }
  function actionCatalogMap() {
    if (actionMapCache) return actionMapCache;
    const map = {};
    actionCatalog().forEach(function (a) { map[a.id] = a; });
    actionMapCache = map;
    return map;
  }
  function enabledActions() {
    return actionCatalog().filter(function (a) { return a.enabled !== false; });
  }
  function canonicalActionId(key) {
    const raw = String(key == null ? '' : key).trim();
    if (!raw) return '';
    if (raw.indexOf('t:') === 0) {
      const t = validCardText(raw.slice(2));
      return t ? 't:' + t : '';
    }
    if (ACTION_BY_ID[raw]) return raw;
    return actionOf(raw).id;
  }
  function actionsOf(r) {
    let list = [];
    if (r && Array.isArray(r.actions) && r.actions.length) list = r.actions;
    else if (r && r.action) list = [r.action];
    const out = [];
    list.forEach(function (x) {
      const id = canonicalActionId(x);
      if (id && out.indexOf(id) < 0) out.push(id);
    });
    if (!out.length) out.push(ACTIONS[0].id);
    return out;
  }
  function actionSnapshots(actions) {
    const out = {};
    (actions || []).forEach(function (a) {
      if (!a || !a.custom) return;
      const snap = {
        label: a.label,
        touchToUser: a.touchToUser,
        touchToPeer: a.touchToPeer,
        ask: a.ask,
        askCore: a.askCore,
        group: a.group || ''
      };
      if (a.overridden) snap.overridden = true;
      out[a.id] = snap;
    });
    return Object.keys(out).length ? out : null;
  }
  function actionFromSnapshot(id, snap) {
    if (!snap || typeof snap !== 'object') return null;
    const fallback = String(id || '').replace(/^t:/, '');
    const label = actionTemplateText(snap.label) || fallback;
    const core = actionTemplateText(snap.askCore) || deriveAskCore(actionTemplateText(snap.ask) || label) || label;
    const out = {
      id: id,
      label: label.length > 14 ? label.slice(0, 14) + '…' : label,
      touchToUser: actionTemplateText(snap.touchToUser) || label,
      touchToPeer: actionTemplateText(snap.touchToPeer) || label.replace(/你/g, '{peer}'),
      ask: actionTemplateText(snap.ask) || ('可以' + core + '吗？'),
      askCore: core,
      custom: true,
      group: actionTemplateText(snap.group) || '自行添加'
    };
    if (snap.overridden) out.overridden = true;
    return out;
  }
  function recActions(r) {
    const snaps = r && r.actionSnaps && typeof r.actionSnaps === 'object' && !Array.isArray(r.actionSnaps) ? r.actionSnaps : null;
    const map = actionCatalogMap();
    return actionsOf(r).map(function (id) {
      if (snaps && Object.prototype.hasOwnProperty.call(snaps, id)) {
        const a = actionFromSnapshot(id, snaps[id]);
        if (a) return a;
      }
      return map[id] || actionOf(id);
    });
  }
  /* 多个动作混合：触碰句用「，又」连接，申请句合成一句「可以……、……吗？」 */
  function touchLine(actions, key, peer) {
    const list = actions && actions.length ? actions : [ACTIONS[0]];
    const parts = list.map(function (a) {
      const v = a && a[key] != null ? String(a[key]) : '';
      return key === 'touchToPeer' ? fillPeer(v, peer) : v;
    }).filter(Boolean);
    if (parts.length) return parts.join('，又');
    const fb = ACTIONS[0][key] || '';
    return key === 'touchToPeer' ? fillPeer(fb, peer) : fb;
  }
  function askLine(actions) {
    const list = actions && actions.length ? actions : [ACTIONS[0]];
    if (list.length === 1 && list[0].ask) return list[0].ask;
    return '可以' + list.map(stripAskCore).join('、') + '吗？';
  }
  function pickActionSet(list, minN, maxN) {
    const pool = shuffle((list || []).slice());
    if (!pool.length) return [];
    if (minN == null && maxN == null) {
      const r = Math.random();
      const n = r < 0.55 ? 1 : (r < 0.9 ? 2 : 3);
      return pool.slice(0, Math.max(1, Math.min(pool.length, n)));
    }
    const lo = Math.max(1, Math.min(MAX_ACTIONS, Math.round(Number(minN) || 1)));
    const hi = Math.max(lo, Math.min(MAX_ACTIONS, Math.round(Number(maxN) || lo)));
    const n = rint(lo, hi);
    return pool.slice(0, Math.max(1, Math.min(pool.length, n)));
  }
  function pick(arr) {
    if (!arr || !arr.length) return null;
    return arr[Math.floor(Math.random() * arr.length)];
  }
  function rint(min, max) {
    return Math.floor(min + Math.random() * (max - min + 1));
  }
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function normalize(raw) {
    const def = defaults();
    const d = raw && typeof raw === 'object' ? raw : {};
    const out = def;
    const s = d.settings && typeof d.settings === 'object' ? d.settings : {};
    out.settings.activeOn = s.activeOn !== false;
    const acU = (window.Y && Y.util && Y.util.timeUnitOf) ? Y.util.timeUnitOf(s.activeCoolUnit) : 'min';
    out.settings.activeCoolUnit = acU;
    out.settings.activeCool = (window.Y && Y.util && Y.util.timeNorm) ? Y.util.timeNorm(s.activeCool, acU, 30, 'min') : Math.round(clampNum(s.activeCool, 30, 1, 1440));
    out.settings.activePct = Math.round(clampNum(s.activePct, 100, 0, 100));
    out.settings.acceptPct = Math.round(clampNum(s.acceptPct, 75, 0, 100));
    out.settings.requestPct = Math.round(clampNum(s.requestPct, 45, 0, 100));
    const mcU = (window.Y && Y.util && Y.util.timeUnitOf) ? Y.util.timeUnitOf(s.manualCoolUnit) : 'min';
    out.settings.manualCoolUnit = mcU;
    out.settings.manualCool = (window.Y && Y.util && Y.util.timeNorm) ? Y.util.timeNorm(s.manualCool, mcU, 1, 'min', true) : Math.round(clampNum(s.manualCool, 1, 0, 1440));
    out.settings.manualPct = Math.round(clampNum(s.manualPct, 80, 0, 100));
    out.settings.replyPct = Math.round(clampNum(s.replyPct, 80, 0, 100));
    out.settings.reqMin = Math.round(clampNum(s.reqMin, 1, 1, MAX_ACTIONS));
    out.settings.reqMax = Math.round(clampNum(s.reqMax, 3, 1, MAX_ACTIONS));
    if (out.settings.reqMax < out.settings.reqMin) out.settings.reqMax = out.settings.reqMin;
    out.settings.touchMin = Math.round(clampNum(s.touchMin, 1, 1, MAX_ACTIONS));
    out.settings.touchMax = Math.round(clampNum(s.touchMax, 3, 1, MAX_ACTIONS));
    if (out.settings.touchMax < out.settings.touchMin) out.settings.touchMax = out.settings.touchMin;
    const cs = s.cards && typeof s.cards === 'object' ? s.cards : {};
    out.settings.cards = { preset: cs.preset !== false, custom: cs.custom !== false };
    if (Array.isArray(d.records)) {
      const seen = {};
      d.records.forEach(function (r, i) {
        if (!r || typeof r !== 'object') return;
        const id = String(r.id || ('tc-' + i + '-' + Math.random().toString(36).slice(2, 6)));
        if (seen[id]) return;
        seen[id] = 1;
        const kind = r.kind === 'request' ? 'request' : 'touch';
        const from = r.from === 'user' ? 'user' : 'contact';
        let status;
        if (kind === 'touch') status = 'done';
        else status = (r.status === 'accepted' || r.status === 'rejected' || r.status === 'pending') ? r.status : 'pending';
        const rawActs = Array.isArray(r.actions) && r.actions.length ? r.actions : (r.action != null ? [r.action] : []);
        const acts = [];
        rawActs.forEach(function (x) {
          const key = String(x == null ? '' : x).trim();
          if (!key) return;
          const aid = canonicalActionId(key);
          if (aid && acts.indexOf(aid) < 0) acts.push(aid);
        });
        if (!acts.length) acts.push(ACTIONS[0].id);
        const card = String(r.card == null ? (r.text || '') : r.card).trim().slice(0, 180);
        let snaps = null;
        if (r.actionSnaps && typeof r.actionSnaps === 'object' && !Array.isArray(r.actionSnaps)) {
          const src = r.actionSnaps;
          const keys = Object.keys(src);
          if (keys.length) {
            snaps = {};
            keys.forEach(function (k) {
              const v = src[k];
              if (!v || typeof v !== 'object') return;
              const snap = {
                label: String(v.label || '').slice(0, 180),
                touchToUser: String(v.touchToUser || '').slice(0, 120),
                touchToPeer: String(v.touchToPeer || '').slice(0, 120),
                ask: String(v.ask || '').slice(0, 120),
                askCore: String(v.askCore || '').slice(0, 120),
                group: String(v.group || '').slice(0, 24)
              };
              if (v.overridden) snap.overridden = true;
              snaps[String(k).slice(0, 220)] = snap;
            });
            if (!Object.keys(snaps).length) snaps = null;
          }
        }
        const thread = normalizeCardThread(r);
        const recOut = {
          id: id, kind: kind, from: from, action: acts[0], actions: acts,
          card: card,
          cardSource: r.cardSource === 'custom' ? 'custom' : 'preset',
          status: status,
          at: Number(r.at) || Date.now(),
          decidedAt: Number(r.decidedAt) || 0,
          due: Number(r.due) || 0,
          read: typeof r.read === 'boolean' ? r.read : from === 'user',
          reply: String(r.reply || '').slice(0, 80)
        };
        if (thread.length) recOut.cardThread = thread;
        if (snaps) recOut.actionSnaps = snaps;
        if (r.backfill) recOut.backfill = true;
        const vb = validQuickBox(r.viaBox);
        if (vb && kind === 'request' && from === 'user') recOut.viaBox = vb;
        out.records.push(recOut);
      });
      out.records.sort(function (a, b) { return b.at - a.at; });
      if (out.records.length > MAX_RECORDS) out.records.length = MAX_RECORDS;
    }
    if (d.state && typeof d.state === 'object') {
      out.state.lastActiveAt = Number(d.state.lastActiveAt) || 0;
      out.state.lastManualAt = Number(d.state.lastManualAt) || 0;
    }
    return out;
  }

  /* ---------------- 数据读写 ---------------- */
  let normCache = null;
  function readTouchRaw() {
    try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; }
  }
  function parseTouchDoc(raw) {
    if (!raw) return null;
    try {
      const doc = JSON.parse(raw);
      return doc && typeof doc === 'object' ? doc : null;
    } catch (e) { return null; }
  }
  /* 同一份原始串只解析 / normalize 一次：定时补算每 12 秒会遍历每个联系人，
     原来每次都整份 JSON.parse 再把最多 300 条记录逐条 actionOf（会反复读素材库） */
  function loadDataFor(cid) {
    const raw = readTouchRaw();
    if (!normCache || normCache.raw !== raw) {
      normCache = { raw: raw, doc: parseTouchDoc(raw), byCid: Object.create(null) };
    }
    if (Object.prototype.hasOwnProperty.call(normCache.byCid, cid)) return normCache.byCid[cid];
    let data;
    const doc = normCache.doc;
    if (!doc) data = defaults();
    else if (cid === 'ta') data = normalize(doc);
    else {
      const map = doc.byContact && typeof doc.byContact === 'object' ? doc.byContact : null;
      data = normalize(map && map[cid] ? map[cid] : null);
    }
    normCache.byCid[cid] = data;
    return data;
  }
  let dataCid = activeCid();
  /* 低配 + 流畅模式时，启动阶段先不解析触碰存档，首屏出来后的空闲时段再加载 */
  let DATA = null;
  function ensureData() {
    if (!DATA) DATA = loadDataFor(dataCid);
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
  /* 暂时切到某位联系人的数据里跑同步逻辑，结束后恢复当前正在看的联系人 */
  function withContactData(cid, fn) {
    const prevCid = dataCid, prevData = DATA;
    if (!DATA || cid !== dataCid) { dataCid = cid; DATA = loadDataFor(cid); }
    try { return fn(); }
    finally { dataCid = prevCid; DATA = prevData; }
  }
  function save() {
    try {
      const cid = dataCid;
      const curRaw = readTouchRaw();
      let doc = {};
      if (normCache && normCache.raw === curRaw && normCache.doc) {
        doc = JSON.parse(JSON.stringify(normCache.doc));
      } else {
        const parsed = parseTouchDoc(curRaw);
        if (parsed) doc = parsed;
      }
      const out = JSON.parse(JSON.stringify(DATA));
      delete out.byContact;
      if (cid === 'ta') {
        Object.keys(doc).forEach(function (k) { if (k !== 'byContact') delete doc[k]; });
        Object.keys(out).forEach(function (k) { doc[k] = out[k]; });
      } else {
        if (!doc.byContact || typeof doc.byContact !== 'object') doc.byContact = {};
        doc.byContact[cid] = out;
      }
      const nextRaw = JSON.stringify(doc);
      let ok = true;
      if (Y.store && Y.store.saveRaw) ok = Y.store.saveRaw(KEY, nextRaw) !== false;
      else localStorage.setItem(KEY, nextRaw);
      if (ok) {
        if (!normCache) normCache = { raw: nextRaw, doc: doc, byCid: Object.create(null) };
        else { normCache.raw = nextRaw; normCache.doc = doc; }
        normCache.byCid[cid] = DATA;
      }
    } catch (e) {}
  }
  function trimRecords() {
    if (DATA.records.length > MAX_RECORDS) DATA.records.length = MAX_RECORDS;
  }

  /* 聊天档案只解析一次；身份与素材库 id 都从这里取，
     避免每次渲染 / 字卡池都反复 JSON.parse 整份聊天记录 */
  let profileCache = null;
  let identityCache = null;
  let identityCid = '';
  let libCache = { preset: null, custom: null };
  let actionCache = null;
  let actionMapCache = null;
  function chatProfile() {
    if (profileCache) return profileCache;
    let p = { id: 'ta', name: '', me: '' };
    try {
      const c = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      if (c && c.profile) {
        p = {
          id: c.profile.id || 'ta',
          name: c.profile.name ? String(c.profile.name) : '',
          me: String(c.profile.me == null ? '' : c.profile.me)
        };
      }
    } catch (e) {}
    profileCache = p;
    return p;
  }
  function invalidateIdentity() {
    profileCache = null;
    identityCache = null;
    identityCid = '';
    actionCache = null;
    actionMapCache = null;
    libCache = { preset: null, custom: null };
    touchItemsCache = {};
  }
  function invalidateLibCache() {
    libCache = { preset: null, custom: null };
    actionCache = null;
    actionMapCache = null;
    touchItemsCache = {};
  }
  function materialId() {
    return dataCid || activeCid() || 'ta';
  }
  /* 头像可能是 IndexedDB 的 mref 引用：读出来统一换成可直接给 img 的地址 */
  function resolveAvatar(v) {
    if (!v) return '';
    const s = String(v);
    if (s.indexOf('mref:') === 0) {
      try {
        const m = Y.store && Y.store.media;
        return m && m.src ? (m.src(s) || '') : '';
      } catch (e) { return ''; }
    }
    return /^(data:image\/|blob:|https?:\/\/)/i.test(s) ? s : '';
  }
  function identity() {
    const cid = dataCid || activeCid();
    if (identityCache && identityCid === cid) return identityCache;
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
      if (!meAv || (cid === 'ta' && !peerAv)) {
        /* 顶层 peerAvatar 只是默认联系人 ta 的兼容镜像，不能补给其它联系人 */
        const raw = JSON.parse(localStorage.getItem('yanio.chat.style.v1') || 'null');
        if (raw) {
          if (!meAv && raw.meAvatar) meAv = raw.meAvatar;
          if (cid === 'ta' && !peerAv && raw.peerAvatar) peerAv = raw.peerAvatar;
        }
      }
    } catch (e) {}
    try {
      if (window.Y && Y.contacts && Y.contacts.name) {
        const nm = Y.contacts.name(cid, 'chat');
        if (nm && (!peer || peer === '联系人')) peer = nm;
      }
    } catch (e) {}
    identityCache = {
      me: me, peer: peer,
      meAv: resolveAvatar(meAv),
      peerAv: resolveAvatar(peerAv)
    };
    identityCid = cid;
    return identityCache;
  }
  function identitySig(idn) {
    idn = idn || identity();
    return String(idn.me || '') + '\u0001' + String(idn.peer || '') + '\u0001' +
      String(idn.meAv || '') + '\u0001' + String(idn.peerAv || '');
  }
  /* 改名 / 头像等事件只在当前联系人身份真的变了才重绘，避免每次聊天落盘都卡一下 */
  function refreshIdentityIfChanged() {
    const cid = dataCid || activeCid();
    const prev = identityCache && identityCid === cid ? identitySig(identityCache) : '';
    invalidateIdentity();
    const next = identitySig(identity());
    if (prev !== next) refreshIfVisible();
  }
  function defaultAvaSvg() {
    try {
      if (Y.util && typeof Y.util.personIcon === 'function') return Y.util.personIcon();
    } catch (e) {}
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>';
  }
  function avaHtml(idn, fromContact) {
    const img = fromContact ? idn.peerAv : idn.meAv;
    const cls = fromContact ? 'peer' : 'me';
    if (img) return '<span class="tc-ava tc-ava-' + cls + ' tc-ava-img"><img src="' + esc(img) + '" alt=""></span>';
    return '<span class="tc-ava tc-ava-' + cls + ' tc-ava-def" aria-hidden="true">' + defaultAvaSvg() + '</span>';
  }

  /* ---------------- 字卡池 ----------------
     两个来源：字卡库 · 系统预设字卡 / 字卡库 · 自行添加字卡（只取文字卡） */
  function libraryMsgPaths() {
    return [TOUCH_MSG_PATH];
  }
  function cardTextOf(item) {
    if (item == null) return '';
    if (typeof item === 'string') return item.trim();
    return String(item.text || item.title || item.name || '').trim();
  }
  function validCardText(text) {
    const t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!t || t.length > CARD_MAX) return '';
    /* 图片地址 / 媒体引用不当文字字卡抽出来 */
    if (/^(mref:|data:image\/|blob:|https?:\/\/)/i.test(t)) return '';
    return t;
  }
  function libraryPresetCards() {
    if (libCache.preset) return libCache.preset;
    const M = Y.materials;
    if (!M || !M.pool) return [];
    const id = materialId();
    const out = [];
    const seen = {};
    libraryMsgPaths().forEach(function (path) {
      let list = [];
      try { list = M.pool(id, path, 'preset') || []; } catch (e) { list = []; }
      list.forEach(function (item, i) {
        const text = validCardText(cardTextOf(item));
        if (!text || seen[text]) return;
        seen[text] = 1;
        out.push({
          id: 'touch:preset:' + path + '#b' + i + ':' + (item && item.id ? item.id : ''),
          text: text,
          from: 'preset'
        });
      });
    });
    libCache.preset = out;
    return out;
  }
  function libraryCustomCards() {
    if (libCache.custom) return libCache.custom;
    const M = Y.materials;
    if (!M || !M.pool) return [];
    const id = materialId();
    const out = [];
    const seen = {};
    libraryMsgPaths().forEach(function (path) {
      let list = [];
      try { list = M.pool(id, path, 'added') || []; } catch (e) { list = []; }
      list.forEach(function (item, i) {
        const text = validCardText(cardTextOf(item));
        if (!text || seen[text]) return;
        seen[text] = 1;
        out.push({
          id: 'touch:custom:' + path + '#i' + i + ':' + (item && item.id ? item.id : ''),
          text: text,
          from: 'custom'
        });
      });
    });
    libCache.custom = out;
    return out;
  }
  function poolCards(source) {
    const cs = DATA.settings.cards || { preset: true, custom: true };
    const out = [];
    const seen = {};
    const add = function (list) {
      list.forEach(function (c) {
        if (seen[c.text]) return;
        seen[c.text] = 1;
        out.push(c);
      });
    };
    if ((!source || source === 'all' || source === 'preset') && cs.preset !== false) add(libraryPresetCards());
    if ((!source || source === 'all' || source === 'custom') && cs.custom !== false) add(libraryCustomCards());
    return out;
  }
  /* TA 对留言卡的回复：触碰留言字卡 + 字卡库「聊天」里的主字卡 / 颜文字 / emoji，
     全部走当前开启的字卡并遵守各分类 / 单卡开关 */
  function replyPoolCards() {
    const out = [];
    const seen = {};
    const addText = function (t) {
      const s = validCardText(t);
      if (!s || seen[s]) return;
      seen[s] = 1;
      out.push(s);
    };
    poolCards('all').forEach(function (c) { addText(c && c.text); });
    const M = Y.materials;
    if (M && typeof M.pool === 'function') {
      const id = materialId();
      REPLY_CHAT_PATHS.forEach(function (path) {
        let list = [];
        try { list = M.pool(id, path) || []; } catch (e) { list = []; }
        list.forEach(function (item) { addText(cardTextOf(item)); });
      });
    }
    return out;
  }
  function pickCardReplyText(pool) {
    return pick(pool) || '';
  }
  function sourceEnabled(source) {
    const cs = DATA.settings.cards || { preset: true, custom: true };
    return source === 'custom' ? cs.custom !== false : cs.preset !== false;
  }
  function legacyMsgPaths() {
    const M = Y.materials;
    const out = [];
    if (M && M.categories) {
      try {
        M.categories('chat').forEach(function (c) {
          if (c && c.path && out.indexOf(c.path) < 0) out.push(c.path);
        });
      } catch (e) {}
    }
    ['import.主字卡', 'import.颜文字', 'import.emoji', 'import.拍一拍'].forEach(function (p) {
      if (out.indexOf(p) < 0) out.push(p);
    });
    return out;
  }
  function legacyMsgCards() {
    const M = Y.materials;
    if (!M || typeof M.imported !== 'function') return [];
    const id = materialId();
    const existing = {};
    try {
      (M.imported(id, TOUCH_MSG_PATH) || []).forEach(function (it) {
        const t = validCardText(cardTextOf(it));
        if (t) existing[t] = 1;
      });
    } catch (e) {}
    const out = [];
    const seen = {};
    legacyMsgPaths().forEach(function (path) {
      let list = [];
      try { list = M.imported(id, path) || []; } catch (e) { list = []; }
      list.forEach(function (it) {
        const t = validCardText(cardTextOf(it));
        if (!t || existing[t] || seen[t]) return;
        seen[t] = 1;
        const g = (it && typeof it === 'object' && it.group) ? String(it.group).slice(0, 20) : '旧留言';
        out.push({ path: path, item: { text: t, group: g } });
      });
    });
    return out;
  }
  /* ---------------- 未读 / 角标 ---------------- */
  function badgeCount(data) {
    data = data || DATA;
    let n = 0;
    data.records.forEach(function (r) {
      if (r.from === 'contact') {
        if (!r.read) n++;
        else if (r.kind === 'request' && r.status === 'pending') n++;
      }
      if (Array.isArray(r.cardThread)) {
        r.cardThread.forEach(function (m) { if (m && m.unread) n++; });
      }
    });
    return n;
  }
  let badgeHost = null;
  let badgeEl = null;
  function updateBadge() {
    if (!badgeHost || !badgeHost.isConnected) {
      const appEl = document.querySelector('.app[data-app="touch"], .dock-app[data-app="touch"]');
      if (!appEl) { badgeHost = null; badgeEl = null; return; }
      badgeHost = appEl.querySelector('.app-ic') || appEl;
      badgeEl = badgeHost.querySelector('.app-badge');
      if (!badgeEl) {
        badgeEl = document.createElement('b');
        badgeEl.className = 'app-badge';
        badgeEl.hidden = true;
        badgeHost.appendChild(badgeEl);
      }
    }
    const activeData = (dataCid === activeCid() && DATA) ? DATA : loadDataFor(activeCid());
    const n = badgeCount(activeData);
    const hide = n === 0;
    const text = hide ? '' : (n > 99 ? '99+' : String(n));
    if (badgeEl.hidden !== hide) badgeEl.hidden = hide;
    if (badgeEl.textContent !== text) badgeEl.textContent = text;
  }
  function isVisible() {
    if (!H.panel || H.panel.hidden || H.current !== 'touch' || document.hidden) return false;
    const vc = document.getElementById('view-chat');
    const vp = document.getElementById('view-phone');
    if ((vc && !vc.hidden) || (vp && !vp.hidden)) return false;
    return true;
  }
  function markRead() {
    if (!isVisible()) return;
    let changed = false;
    DATA.records.forEach(function (r) {
      if (r.from === 'contact' && !r.read) { r.read = true; changed = true; }
      if (Array.isArray(r.cardThread)) {
        r.cardThread.forEach(function (m) {
          if (m && m.unread) { m.unread = false; changed = true; }
        });
      }
    });
    if (changed) { save(); updateBadge(); }
  }

  /* ---------------- 通知 / 路由 ---------------- */
  function notifyUser(rec, body, toastMsg) {
    const idn = identity();
    const targetCid = dataCid || activeCid();
    const visibleNow = dataCid === activeCid() && isVisible();
    if (visibleNow) {
      if (H.toast) H.toast(toastMsg || body);
      return;
    }
    const sys = Y.system;
    if (sys && typeof sys.notify === 'function') {
      try {
        sys.notify('msg', idn.peer || '联系人', String(body || '').slice(0, 160), {
          route: 'touch',
          contactId: targetCid,
          dmId: rec.id,
          action: function () {
            try {
              if (targetCid && window.Y && Y.contacts && Y.contacts.switchTo && String(Y.contacts.activeId() || '') !== String(targetCid)) {
                Y.contacts.switchTo(targetCid);
              }
            } catch (e) {}
            openRecord(rec.id);
          }
        });
        return;
      } catch (e) {}
    }
    if (H.toast) H.toast(toastMsg || body);
  }
  function notifyContact(rec) {
    const idn = identity();
    const acts = recActions(rec);
    const who = idn.peer || '联系人';
    const card = rec.card ? '：“' + rec.card + '”' : '';
    if (rec.kind === 'request') {
      notifyUser(rec,
        who + ' 想问问：' + askLine(acts) + card,
        who + ' 想申请触碰你');
    } else {
      notifyUser(rec,
        who + ' ' + touchLine(acts, 'touchToUser') + card,
        who + ' 轻轻碰了碰你');
    }
  }
  function notifyDecision(rec) {
    const idn = identity();
    const who = idn.peer || '联系人';
    const ok = rec.status === 'accepted';
    const card = rec.card ? '：“' + rec.card + '”' : '';
    if (ok) {
      notifyUser(rec,
        who + ' 同意了你的触碰申请' + card,
        who + ' 同意了你的触碰申请');
    } else {
      notifyUser(rec,
        who + ' 婉拒了这次触碰申请' + (rec.reply ? '：“' + rec.reply + '”' : '。'),
        who + ' 婉拒了这次触碰申请');
    }
  }
  function patchNotifyRoute() {
    const ctl = window.YanioControl;
    if (!ctl || typeof ctl.routeNotify !== 'function' || ctl.routeNotify.__tcTouch) return;
    const orig = ctl.routeNotify;
    const wrapped = function (route, dmId, action, cid) {
      if (route === 'touch') {
        try { if (ctl.clearNotify) ctl.clearNotify(route, dmId, Date.now()); } catch (e) {}
        try { if (window.YanioShell) window.YanioShell.home(); } catch (e) {}
        try {
          /* 系统通知来自别的联系人：先切到那位联系人的触碰数据再找记录 */
          if (cid && window.Y && Y.contacts && Y.contacts.switchTo && String(Y.contacts.activeId() || '') !== String(cid)) {
            Y.contacts.switchTo(cid);
            dataCid = activeCid();
            DATA = loadDataFor(dataCid);
          }
          openRecord(dmId);
        } catch (e) {}
        return;
      }
      return orig.apply(this, arguments);
    };
    wrapped.__tcTouch = true;
    ctl.routeNotify = wrapped;
  }

  /* ---------------- 随机主动 / 申请回应 ---------------- */
  function createContactRecord(isReq, now, actPool) {
    const actions = actPool || enabledActions();
    if (!actions.length) return null;
    const cards = poolCards('all');
    const chosen = isReq
      ? pickActionSet(actions, DATA.settings.reqMin, DATA.settings.reqMax)
      : pickActionSet(actions, DATA.settings.touchMin, DATA.settings.touchMax);
    if (!chosen.length) return null;
    const card = cards.length ? pick(cards) : null;
    const snaps = actionSnapshots(chosen);
    const rec = {
      id: uid('tc'), kind: isReq ? 'request' : 'touch', from: 'contact',
      action: chosen[0].id, actions: chosen.map(function (a) { return a.id; }),
      card: card ? card.text.slice(0, 180) : '',
      cardSource: card ? card.from : 'preset',
      status: isReq ? 'pending' : 'done',
      at: now, decidedAt: 0, due: 0, read: false, reply: ''
    };
    if (snaps) rec.actionSnaps = snaps;
    DATA.records.unshift(rec);
    trimRecords();
    if (ui && dataCid === activeCid()) {
      ui.newId = rec.id;
      if (rec.kind === 'touch') ui.stageId = rec.id;
      else if (rec.kind === 'request') { ui.pendingId = rec.id; ui.pendingReply = ''; }
      setTimeout(function () { if (ui && ui.newId === rec.id) ui.newId = ''; }, 1500);
    }
    return rec;
  }
  /* 主页面「让 TA 碰碰我」：立刻让联系人直接碰你一次，不受冷却与概率限制 */
  function touchUnitSeg(attr, key, unit) {
    if (window.Y && Y.util && Y.util.unitSegHTML) return Y.util.unitSegHTML(attr, key, unit);
    const u = (window.Y && Y.util && Y.util.timeUnitOf) ? Y.util.timeUnitOf(unit) : 'min';
    const L = { s: '秒', min: '分钟', h: '小时' };
    return '<select class="unit-seg-sel" ' + attr + '="' + key + '" aria-label="时间单位">' +
      ['s', 'min', 'h'].map(function (k) {
        return '<option value="' + k + '"' + (u === k ? ' selected' : '') + '>' + L[k] + '</option>';
      }).join('') + '</select>';
  }
  function syncUnitSeg(sel) {
    if (window.Y && Y.util && Y.util.syncUnitSeg) Y.util.syncUnitSeg(sel);
  }
  function touchTimeMs(v, unit, def, allowZero) {
    try { if (window.Y && Y.util && Y.util.timeMs) return Y.util.timeMs(v, unit, def, 'min', allowZero); } catch (e) {}
    return Math.max(0, Number(v) || 0) * 60000;
  }
  function manualCooldownLeft(now) {
    const cool = touchTimeMs(DATA.settings.manualCool, DATA.settings.manualCoolUnit, 1, true);
    if (!cool) return 0;
    const last = Number(DATA.state.lastManualAt) || 0;
    if (!last) return 0;
    const left = cool - ((now || Date.now()) - last);
    return left > 0 ? left : 0;
  }
  function manualHintText() {
    const left = manualCooldownLeft(Date.now());
    const pct = Math.round(clampNum(DATA.settings.manualPct, 80, 0, 100));
    if (left > 0) {
      const sec = Math.ceil(left / 1000);
      const mm = Math.floor(sec / 60), ss = sec % 60;
      return '冷却中 · ' + (mm > 0 ? mm + ' 分 ' : '') + ss + ' 秒后可再试';
    }
    const coolMs = touchTimeMs(DATA.settings.manualCool, DATA.settings.manualCoolUnit, 1, true);
    if (!coolMs) return '成功概率 ' + pct + '% · 不限冷却间隔';
    const lab = (window.Y && Y.util && Y.util.timeText) ? Y.util.timeText(DATA.settings.manualCool, DATA.settings.manualCoolUnit, 1, 'min', true) : Math.round(coolMs / 60000) + ' 分钟';
    return '成功概率 ' + pct + '% · 点击后进入 ' + lab + '间隔';
  }
  function updateManualCta() {
    if (!appRoot || !ui) return;
    const btn = appRoot.querySelector('[data-tc-touchnow]');
    if (!btn) return;
    const hint = btn.querySelector('em');
    const left = manualCooldownLeft(Date.now());
    const cooling = left > 0;
    const hintText = manualHintText();
    if (hint && hint.textContent !== hintText) hint.textContent = hintText;
    if (btn.classList.contains('cooling') !== cooling) btn.classList.toggle('cooling', cooling);
    const dis = cooling ? 'true' : 'false';
    if (btn.getAttribute('aria-disabled') !== dis) btn.setAttribute('aria-disabled', dis);
  }
  /* 主页面「让 TA 碰碰我」：按用户设置的间隔与随机概率触发 */
  function contactTouchNow() {
    const actions = enabledActions();
    if (!actions.length) {
      if (H.toast) H.toast('没有可用的动作字卡，去字卡库开启或添加');
      return;
    }
    const now = Date.now();
    const left = manualCooldownLeft(now);
    if (left > 0) {
      const sec = Math.ceil(left / 1000);
      const mm = Math.floor(sec / 60), ss = sec % 60;
      if (H.toast) H.toast('还没到时间，' + (mm > 0 ? mm + ' 分 ' : '') + ss + ' 秒后再试');
      return;
    }
    DATA.state.lastManualAt = now;
    const pct = clampNum(DATA.settings.manualPct, 80, 0, 100);
    const ok = pct >= 100 ? true : (pct <= 0 ? false : Math.random() * 100 < pct);
    if (!ok) {
      save();
      if (H.toast) H.toast('TA 这次没过来，等会儿再试试');
      updateManualCta();
      return;
    }
    const rec = createContactRecord(false, now, actions);
    if (!rec) return;
    DATA.state.lastActiveAt = now;
    save();
    updateBadge();
    if (H.toast) H.toast('TA 碰了碰你');
    if (ui) ui.stageId = rec.id;
    openLive(rec.id);
  }
  const lastActiveTickAt = {};
  function activeTick() {
    if (appOff('touch')) return false;
    if (!DATA.settings.activeOn) return false;
    const now = Date.now();
    const tickCid = dataCid || activeCid();
    const liveTick = (lastActiveTickAt[tickCid] || 0) > 0;
    lastActiveTickAt[tickCid] = now;
    const cool = touchTimeMs(DATA.settings.activeCool, DATA.settings.activeCoolUnit, 30);
    const activePct = clampNum(DATA.settings.activePct, 100, 0, 100);
    const actions = enabledActions();
    if (!actions.length) {
      if (liveTick) DATA.state.lastActiveAt = now;
      return false;
    }
    const pendingInN = DATA.records.filter(function (r) {
      return r.kind === 'request' && r.from === 'contact' && r.status === 'pending';
    }).length;
    if (pendingInN >= MAX_PENDING_IN) {
      DATA.state.lastActiveAt = now;
      return false;
    }
    const last = Number(DATA.state.lastActiveAt) || 0;
    if (last && now - last >= cool) {
      const missed = Math.floor((now - last) / cool);
      if (missed > 1) {
        /* 补算离线期间错过的主动触碰：最多 8 次；历史补算标为已读，仅最新一条未读；
           最新一次可按「先申请再碰」概率成为待回应申请；可同时存在多份待回应申请 */
        const cap = 8;
        const count = Math.min(missed, cap);
        const base = missed > cap ? now - (count - 1) * cool : last;
        const pct = clampNum(DATA.settings.requestPct, 45, 0, 100);
        let latest = null;
        for (let i = 0; i < count; i++) {
          const ts = missed > cap ? base + i * cool : base + (i + 1) * cool;
          const isLast = i === count - 1;
          const hit = activePct >= 100 ? true : (activePct <= 0 ? false : Math.random() * 100 < activePct);
          if (!hit) continue;
          const makeReq = isLast && Math.random() * 100 < pct;
          const rec = createContactRecord(makeReq, Math.min(ts, now), actions);
          if (rec) {
            rec.backfill = true;
            if (!isLast) rec.read = true;
            latest = rec;
          }
        }
        DATA.state.lastActiveAt = missed > cap ? now : last + missed * cool;
        save();
        updateBadge();
        if (latest) notifyContact(latest);
        return true;
      }
    }
    if (now - last < cool) return false;
    DATA.state.lastActiveAt = now;
    const hit = activePct >= 100 ? true : (activePct <= 0 ? false : Math.random() * 100 < activePct);
    if (!hit) { save(); return false; }
    const isReq = Math.random() * 100 < clampNum(DATA.settings.requestPct, 45, 0, 100);
    const rec = createContactRecord(isReq, now, actions);
    if (!rec) return false;
    save();
    updateBadge();
    notifyContact(rec);
    return true;
  }
  function schedulePendingTimers() {
    const now = Date.now();
    const cid = dataCid;
    DATA.records.forEach(function (r) {
      if (r.kind !== 'request' || r.from !== 'user' || r.status !== 'pending') return;
      const wait = Math.max(200, Math.min(30000, (Number(r.due) || now + 4000) - now + 120));
      setTimeout(function () { processDecisionsFor(cid); }, wait);
    });
  }
  function quickReplyAllowed(box, cid) {
    try {
      const P = window.YanioChatPerm || (window.Y && Y.chatPerm);
      if (P && typeof P.can === 'function' && !P.can('reply', box, cid)) return false;
    } catch (e) {}
    if (box === 'qchat') {
      try {
        const raw = localStorage.getItem('yanio.qchat.v1');
        const doc = raw ? JSON.parse(raw) : null;
        if (doc && doc.prefs && doc.prefs.autoReply === false) return false;
      } catch (e) {}
    }
    return true;
  }
  /* 在当前 DATA（withContactData 已切到目标联系人）里生成一条联系人反撩记录 */
  function backTouchInData(note) {
    const actions = enabledActions();
    if (!actions.length) return null;
    const chosen = pickActionSet(actions, DATA.settings.touchMin, DATA.settings.touchMax);
    if (!chosen.length) return null;
    const snaps = actionSnapshots(chosen);
    const now = Date.now();
    const rec = {
      id: uid('tc'), kind: 'touch', from: 'contact',
      action: chosen[0].id, actions: chosen.map(function (a) { return a.id; }),
      card: String(note == null ? '' : note).trim().slice(0, 180),
      cardSource: 'preset', status: 'done', at: now, decidedAt: now, due: 0,
      read: false, reply: ''
    };
    if (snaps) rec.actionSnaps = snaps;
    DATA.records.unshift(rec);
    trimRecords();
    save();
    return {
      id: rec.id,
      labels: chosen.map(function (a) { return String((a && a.label) || '').trim(); }).filter(Boolean)
    };
  }
  /* 把聊天页快捷触碰的判定结果投回来源聊天框：同意 -> 反撩触碰卡，婉拒 -> 婉拒文案；
     该框关了自动回复或投递失败时退回触碰应用自己的通知 */
  function deliverQuickOutcome(cid, rec) {
    if (!rec) return false;
    const box = validQuickBox(rec && rec.viaBox);
    if (!box) return false;
    if (!quickReplyAllowed(box, cid)) { notifyDecision(rec); return false; }
    let payload = null;
    if (rec.status === 'accepted') {
      const reply = String(rec.reply || '').trim();
      const back = backTouchInData(reply);
      const acts = back && Array.isArray(back.labels) ? back.labels.filter(function (x) { return String(x || '').trim(); }).slice(0, 5) : [];
      if (acts.length) {
        payload = {
          kind: 'touch',
          text: '[触碰] ' + acts.join('、') + (reply ? '：' + reply : ''),
          touch: { actions: acts, note: reply }
        };
      } else {
        payload = { kind: 'text', text: reply || '好呀。' };
      }
    } else {
      payload = { kind: 'text', text: String(rec.reply || '这次先不要啦。').trim() };
    }
    let ok = false;
    if (H.chatBox && typeof H.chatBox.deliver === 'function') {
      try { ok = !!H.chatBox.deliver(box, cid, payload, { from: 'ta' }); } catch (e) { ok = false; }
    }
    if (!ok) notifyDecision(rec);
    return ok;
  }
  function processDecisions() {
    if (appOff('touch')) return false;
    const now = Date.now();
    let changed = false;
    let notifyList = [];
    DATA.records.forEach(function (r) {
      if (r.kind !== 'request' || r.from !== 'user' || r.status !== 'pending') return;
      if (!r.due) {
        r.due = now + rint(4000, 9000);
        changed = true;
        return;
      }
      if (now < r.due) return;
      const ok = Math.random() * 100 < clampNum(DATA.settings.acceptPct, 75, 0, 100);
      r.status = ok ? 'accepted' : 'rejected';
      r.decidedAt = now;
      r.reply = pick(ok ? ACCEPT_REPLIES : REJECT_REPLIES);
      changed = true;
      notifyList.push(r);
    });
    if (!changed) return false;
    save();
    const cidNow = dataCid;
    notifyList.forEach(function (r) {
      if (r.viaBox) {
        deliverQuickOutcome(cidNow, r);
      } else if (!quickRecordIds[r.id]) {
        notifyDecision(r);
      }
      delete quickRecordIds[r.id];
    });
    updateBadge();
    if (!notifyList.length) schedulePendingTimers();
    return true;
  }
  function scheduleCardReplyTimers() {
    const now = Date.now();
    const cid = dataCid;
    DATA.records.forEach(function (r) {
      if (!Array.isArray(r.cardThread)) return;
      r.cardThread.forEach(function (m) {
        if (!m || m.from !== 'user') return;
        const due = Number(m.replyDue) || 0;
        if (!due) return;
        const wait = Math.max(200, Math.min(30000, due - now + 120));
        setTimeout(function () { processCardRepliesFor(cid); }, wait);
      });
    });
  }
  /* 用户每发一条留言回复，稍后按「回复留言概率」决定联系人回一句还是显示「TA 这次没回复」；
     未读结果计入角标，不在触碰页时通知 */
  function processCardReplies() {
    if (appOff('touch')) return false;
    const now = Date.now();
    const pct = clampNum(DATA.settings.replyPct, 80, 0, 100);
    const visible = dataCid === activeCid() && isVisible();
    let changed = false;
    let notifyList = [];
    DATA.records.forEach(function (r) {
      if (!Array.isArray(r.cardThread)) return;
      for (let i = 0; i < r.cardThread.length; i++) {
        const m = r.cardThread[i];
        if (!m || m.from !== 'user' || !(Number(m.replyDue) > 0)) continue;
        if (now < Number(m.replyDue)) continue;
        m.replyDue = 0;
        const pool = replyPoolCards();
        let outcome = 'none';
        let text = 'TA 这次没回复';
        if (!pool.length) {
          outcome = 'empty';
          text = '没有可用的回复字卡，请到字卡库添加或检查字卡开关';
        } else {
          const ok = pct >= 100 ? true : (pct <= 0 ? false : Math.random() * 100 < pct);
          if (ok) {
            outcome = 'contact';
            text = pickCardReplyText(pool);
          }
        }
        if (outcome === 'contact' && !text) {
          outcome = 'empty';
          text = '没有可用的回复字卡，请到字卡库添加或检查字卡开关';
        }
        const item = {
          id: uid('tm'),
          from: outcome === 'contact' ? 'contact' : 'note',
          text: text,
          at: now,
          unread: !visible
        };
        r.cardThread.push(item);
        changed = true;
        notifyList.push({ rec: r, item: item, outcome: outcome });
      }
    });
    if (!changed) return false;
    save();
    updateBadge();
    notifyList.forEach(function (ev) {
      if (ev.outcome === 'contact') {
        if (visible) {
          if (H.toast) H.toast('TA 回复：“' + ev.item.text + '”');
        } else {
          const idn = identity();
          const who = idn.peer || '联系人';
          notifyUser(ev.rec, who + ' 回复了你的留言：“' + ev.item.text + '”', who + ' 回复了你的留言');
        }
      } else if (ev.outcome === 'empty') {
        const msg = '没有可用的回复字卡，请到字卡库添加或检查字卡开关';
        if (visible) {
          if (H.toast) H.toast(msg);
        } else {
          notifyUser(ev.rec, msg, msg);
        }
      } else if (visible) {
        if (H.toast) H.toast('TA 这次没回复');
      }
    });
    return true;
  }
  function processDecisionsFor(cid) {
    const changed = withContactData(cid, processDecisions);
    if (changed) refreshIfVisible();
    return changed;
  }
  function processCardRepliesFor(cid) {
    const changed = withContactData(cid, processCardReplies);
    if (changed) refreshIfVisible();
    return changed;
  }
  function activeTickFor(cid) {
    const changed = withContactData(cid, activeTick);
    if (changed) refreshIfVisible();
    return changed;
  }
  function scheduleAllTimers() {
    allContactIds().forEach(function (cid) {
      try { withContactData(cid, function () { schedulePendingTimers(); scheduleCardReplyTimers(); }); } catch (e) {}
    });
  }
  function tickAllContacts() {
    if (appOff('touch')) return;
    const active = activeCid();
    let changedAny = false;
    let changedActive = false;
    allContactIds().forEach(function (cid) {
      try {
        withContactData(cid, function () {
          let changed = false;
          try { if (processDecisions()) changed = true; } catch (e) {}
          try { if (processCardReplies()) changed = true; } catch (e) {}
          try { if (activeTick()) changed = true; } catch (e) {}
          if (changed) {
            changedAny = true;
            if (cid === active) changedActive = true;
          }
        });
      } catch (e) {}
    });
    /* 定时补算没有新记录 / 回应时不再整页重绘：以前每 12 秒无脑 innerHTML
       会把正在滚动 / 点按的页面重建一次，手机上是肉眼可见的周期性卡顿 */
    if (changedAny) updateBadge();
    if (changedActive) refreshIfVisible();
  }

  function decideIncoming(id, status) {
    const rec = DATA.records.filter(function (r) { return r.id === id; })[0];
    if (!rec || rec.kind !== 'request' || rec.from !== 'contact' || rec.status !== 'pending') return;
    rec.status = status === 'accepted' ? 'accepted' : 'rejected';
    rec.decidedAt = Date.now();
    rec.read = true;
    DATA.state.lastActiveAt = Date.now();
    save();
    const idn = identity();
    const acts = recActions(rec);
    if (status === 'accepted') {
      if (H.toast) H.toast('已同意 · ' + (idn.peer || '联系人') + ' ' + touchLine(acts, 'touchToUser'));
    } else if (H.toast) H.toast('已婉拒这次触碰');
    if (ui) {
      if (ui.pendingReply === id) ui.pendingReply = '';
      if (ui.pendingId === id) {
        const rest = DATA.records.filter(function (r) {
          return r.kind === 'request' && r.from === 'contact' && r.status === 'pending';
        }).sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
        ui.pendingId = rest[0] ? rest[0].id : '';
      }
      if (status === 'accepted') ui.stageId = id;
    }
    updateBadge();
    if (status === 'accepted') { openLive(id); return; }
    renderApp({ keepScroll: true });
  }
  function submitRequest() {
    if (!ui || !ui.sheetOpen) return;
    const anyCards = poolCards('all').length > 0;
    if (anyCards && !sourceEnabled(ui.sheetSource)) {
      if (H.toast) H.toast('这个字卡来源已在设置里关闭');
      return;
    }
    const sourceCards = anyCards ? poolCards(ui.sheetSource) : [];
    const actions = enabledActions();
    const chosen = (ui.sheetActions || []).filter(function (id) {
      return actions.some(function (a) { return a.id === id; });
    }).map(actionOf);
    if (!chosen.length) {
      if (H.toast) H.toast('先选一个触碰动作吧');
      return;
    }
    const card = anyCards ? String(ui.sheetCard || '').trim() : '';
    if (!card && anyCards) {
      if (H.toast) H.toast('先选一张留言字卡吧');
      return;
    }
    if (card && !sourceCards.some(function (c) { return c.text === card; })) {
      if (H.toast) H.toast('这张留言字卡已经不可用了，请重新选一张');
      return;
    }
    const now = Date.now();
    const snaps = actionSnapshots(chosen);
    const editId = ui.sheetEditId || '';
    const editRec = editId ? DATA.records.filter(function (r) {
      return r.id === editId && r.kind === 'request' && r.from === 'user' && r.status === 'pending';
    })[0] : null;
    if (editId && !editRec) {
      if (H.toast) H.toast('这份申请已经回应过了');
      ui.sheetOpen = false;
      ui.sheetEditId = '';
      updateBadge();
      renderApp({ keepScroll: true });
      restoreOverlayFocus();
      return;
    }
    if (editRec) {
      editRec.action = chosen[0].id;
      editRec.actions = chosen.map(function (a) { return a.id; });
      if (snaps) editRec.actionSnaps = snaps; else delete editRec.actionSnaps;
      editRec.card = card.slice(0, 180);
      editRec.cardSource = ui.sheetSource === 'custom' ? 'custom' : 'preset';
      editRec.at = now;
      editRec.status = 'pending';
      editRec.decidedAt = 0;
      editRec.due = now + rint(4000, 9000);
      editRec.read = true;
      editRec.reply = '';
      DATA.records.sort(function (a, b) { return b.at - a.at; });
      save();
      ui.sheetOpen = false;
      ui.sheetEditId = '';
      if (H.toast) H.toast('已更新申请');
      updateBadge();
      renderApp({ keepScroll: true });
      restoreOverlayFocus();
      const ewait = Math.max(200, editRec.due - Date.now() + 120);
      const waitCid = dataCid;
      setTimeout(function () { processDecisionsFor(waitCid); }, Math.min(30000, ewait));
      return;
    }
    const rec = {
      id: uid('tc'), kind: 'request', from: 'user',
      action: chosen[0].id, actions: chosen.map(function (a) { return a.id; }),
      card: card.slice(0, 180), cardSource: ui.sheetSource === 'custom' ? 'custom' : 'preset',
      status: 'pending', at: now, decidedAt: 0,
      due: now + rint(4000, 9000), read: true, reply: ''
    };
    if (snaps) rec.actionSnaps = snaps;
    DATA.records.unshift(rec);
    trimRecords();
    save();
    ui.sheetOpen = false;
    if (H.toast) H.toast('已向联系人提出申请');
    updateBadge();
    renderApp();
    restoreOverlayFocus();
    const wait = Math.max(200, rec.due - Date.now() + 120);
    const waitCid = dataCid;
    setTimeout(function () { processDecisionsFor(waitCid); }, Math.min(30000, wait));
  }
  function withdrawRequest(id) {
    const rec = DATA.records.filter(function (r) { return r.id === String(id); })[0];
    if (!rec || rec.kind !== 'request' || rec.from !== 'user' || rec.status !== 'pending') return;
    DATA.records = DATA.records.filter(function (r) { return r.id !== rec.id; });
    delete quickRecordIds[rec.id];
    save();
    if (H.toast) H.toast('已撤回这份申请');
    if (ui && ui.sheetEditId === rec.id) { ui.sheetOpen = false; ui.sheetEditId = ''; }
    updateBadge();
    renderApp({ keepScroll: true });
    restoreOverlayFocus();
  }

  /* ---------------- 界面 ---------------- */
  let appRoot = null;
  let ui = null;
  let overlayReturnFocus = null;
  let replyDrafts = {};
  let replyComposing = false;
  let replyActiveAt = 0;
  /* iOS Safari 上中文输入法每次上屏都会走 compositionend，紧接着整页重绘 +
     focus 会把滚动容器拽一下，输入框一跳一跳。打字窗口内一律不重建整页。 */
  function isReplyTyping() {
    const ae = document.activeElement;
    return !!(ae && ae.matches && ae.matches('[data-tc-reply-input]') &&
      (replyComposing || Date.now() - replyActiveAt < 1800));
  }
  function focusNoScroll(el) {
    if (!el || typeof el.focus !== 'function') return;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
  }
  let liveTimers = [];
  function freshUI() {
    return {
      screen: 'home', filter: 'all',
      sheetOpen: false, sheetEditId: '', sheetActions: [], sheetSource: 'preset',
      sheetCard: '', sheetBatch: [], sheetAll: false,
      viewer: null, newId: '', stageId: '', cardFilter: 'all',
      cardGroup: 'all', sheetActGroup: '常用',
      pendingId: '', pendingReply: '', recReply: '', outOpen: false, live: null,
      tlLimit: 8, recLimit: 60, recStateKey: '',
      tlState: RK.createState(), recState: RK.createState()
    };
  }
  function clearLiveTimers() {
    liveTimers.forEach(function (t) { clearTimeout(t); });
    liveTimers = [];
  }
  function resetBatch(source, chooseNew, keepText) {
    const all = poolCards(source);
    const shuffled = shuffle(all.slice());
    ui.sheetAll = false;
    if (keepText) {
      const keep = all.filter(function (c) { return c.text === keepText; })[0];
      if (keep) {
        ui.sheetBatch = [keep].concat(shuffled.filter(function (c) { return c.text !== keepText; }).slice(0, 11));
        ui.sheetCard = keep.text;
        return;
      }
    }
    ui.sheetBatch = shuffled.slice(0, 12);
    if (chooseNew || !ui.sheetCard || !all.some(function (c) { return c.text === ui.sheetCard; })) {
      const it = pick(ui.sheetBatch);
      ui.sheetCard = it ? it.text : '';
    }
  }
  function focusSelectorOf(el) {
    if (!el || !el.tagName) return '';
    if (el.id) return '#' + el.id;
    const attrs = ['data-tcreq', 'data-tc-touchnow', 'data-tc-live-open', 'data-tc-actview', 'data-tc-stage-pick', 'data-tc-stage', 'data-tc-goto', 'data-tcnav', 'data-tc-card-filter', 'data-tc-card-group', 'data-tc-pend-next', 'data-tc-pend-prev', 'data-tc-pend-jump', 'data-tc-pend-reply', 'data-tc-rec-reply', 'data-tc-accept', 'data-tc-reject'];
    const tag = el.tagName.toLowerCase();
    const firstClass = (el.classList && el.classList.length) ? '.' + el.classList[0] : '';
    if (el.hasAttribute('data-tc-editreq')) attrs.unshift('data-tc-editreq');
    for (let i = 0; i < attrs.length; i++) {
      if (!el.hasAttribute(attrs[i])) continue;
      const v = el.getAttribute(attrs[i]);
      const safeVal = String(v || '').replace(/[^A-Za-z0-9_:-]/g, '');
      return tag + firstClass + '[' + attrs[i] + (safeVal ? '="' + safeVal + '"' : '') + ']';
    }
    return '';
  }
  function rememberOverlayFocus() {
    if (overlayReturnFocus) return;
    const ae = document.activeElement;
    if (!ae || ae === document.body || typeof ae.focus !== 'function') return;
    overlayReturnFocus = { el: ae, selector: focusSelectorOf(ae) };
  }
  function restoreOverlayFocus() {
    const rec = overlayReturnFocus;
    overlayReturnFocus = null;
    if (!rec) return;
    setTimeout(function () {
      let el = rec.el;
      if (!el || !el.isConnected) el = rec.selector && appRoot ? appRoot.querySelector(rec.selector) : null;
      if ((!el || !el.isConnected) && appRoot) el = appRoot.querySelector('.tc-live-entry[data-tc-live-open], .tc-live[data-tc-live-open], [data-tc-touchnow]');
      focusNoScroll(el);
    }, 0);
  }
  function forgetOverlayFocus() { overlayReturnFocus = null; }
  function focusModal(selector) {
    setTimeout(function () {
      const host = appRoot && appRoot.querySelector('#tc-overlay');
      const modal = host && host.querySelector(selector);
      if (!modal) return;
      const first = modal.querySelector('[data-tc-live-close], [data-tc-view-close], [data-tc-sheet-close], button:not([disabled]), input:not([disabled])');
      try { (first || modal).focus(); } catch (e) {}
    }, 0);
  }
  function openSheet(editId) {
    rememberOverlayFocus();
    ui.sheetOpen = true;
    ui.viewer = null;
    ui.sheetEditId = '';
    const actions = enabledActions();
    const editRec = editId ? DATA.records.filter(function (r) {
      return r.id === String(editId) && r.kind === 'request' && r.from === 'user' && r.status === 'pending';
    })[0] : null;
    const groupList0 = actionGroupOrder(actions);
    const common = actions.filter(function (a) { return (a.group || '常用') === '常用'; });
    const firstGroup = (groupList0.indexOf('常用') >= 0 ? '常用' : (groupList0[0] || '常用'));
    const firstGroupActs = actions.filter(function (a) { return (a.group || '常用') === firstGroup; });
    const first = pick(common.length ? common : (firstGroupActs.length ? firstGroupActs : actions));
    ui.sheetActGroup = firstGroupActs.length ? firstGroup : (common.length ? '常用' : (first ? (first.group || 'all') : '常用'));
    ui.sheetActions = first ? [first.id] : [];
    const cs = DATA.settings.cards || { preset: true, custom: true };
    let source = cs.preset !== false ? 'preset' : 'custom';
    if (source === 'preset' && !libraryPresetCards().length && cs.custom !== false && libraryCustomCards().length) source = 'custom';
    else if (source === 'custom' && !libraryCustomCards().length && cs.preset !== false && libraryPresetCards().length) source = 'preset';
    if (editRec) {
      ui.sheetEditId = editRec.id;
      const chosenIds = actionsOf(editRec).filter(function (id) {
        return actions.some(function (a) { return a.id === id; });
      });
      ui.sheetActions = chosenIds.length ? chosenIds : (first ? [first.id] : []);
      const chosenActs = ui.sheetActions.map(actionOf);
      const g0 = chosenActs[0] ? (chosenActs[0].group || '常用') : '常用';
      const groupList = actionGroupOrder(actions);
      ui.sheetActGroup = groupList.indexOf(g0) >= 0 ? g0 : (groupList[0] || '常用');
      let es = editRec.cardSource === 'custom' ? 'custom' : 'preset';
      if (es === 'preset' && (cs.preset === false || !libraryPresetCards().length) && cs.custom !== false && libraryCustomCards().length) es = 'custom';
      else if (es === 'custom' && (cs.custom === false || !libraryCustomCards().length) && cs.preset !== false && libraryPresetCards().length) es = 'preset';
      ui.sheetSource = es;
      ui.sheetCard = editRec.card || '';
      resetBatch(ui.sheetSource, false, editRec.card || '');
    } else {
      ui.sheetSource = source;
      ui.sheetCard = '';
      resetBatch(ui.sheetSource, true);
    }
    renderOverlay();
    focusModal('.tc-sheet');
  }
  function closeSheet() {
    if (!ui) return;
    ui.sheetOpen = false;
    ui.sheetEditId = '';
    renderApp({ keepScroll: true });
    restoreOverlayFocus();
  }
  function toggleSheetAction(id) {
    const actions = enabledActions();
    if (!actions.some(function (a) { return a.id === id; })) return;
    const cur = (ui.sheetActions || []).slice();
    const idx = cur.indexOf(id);
    if (idx >= 0) {
      if (cur.length <= 1) {
        if (H.toast) H.toast('至少保留一个触碰动作');
        return;
      }
      cur.splice(idx, 1);
    } else {
      if (cur.length >= MAX_ACTIONS) {
        if (H.toast) H.toast('最多混合 ' + MAX_ACTIONS + ' 个动作');
        return;
      }
      cur.push(id);
    }
    ui.sheetActions = cur;
  }
  function openActionViewer(recId) {
    if (!ui) ui = freshUI();
    rememberOverlayFocus();
    ui.viewer = { recId: recId == null ? '' : String(recId) };
    renderOverlay();
    focusModal('.tc-actview');
  }
  function closeActionViewer() {
    if (!ui) return;
    ui.viewer = null;
    renderApp({ keepScroll: true });
    restoreOverlayFocus();
  }
  function refreshSheet() {
    if (!appRoot) return;
    const host = appRoot.querySelector('#tc-overlay');
    const sheet = host && host.querySelector('.tc-sheet');
    if (!sheet) { renderOverlay(); return; }
    const top = sheet.scrollTop;
    const ae = document.activeElement;
    let focusKey = '';
    let focusVal = '';
    if (ae && sheet.contains(ae) && ae.dataset) {
      const keys = ['tcAction', 'tcActgroup', 'tcActremove', 'tcSource', 'tcShuffle', 'tcViewall', 'tcCardText', 'tcSubmit', 'tcSheetClose'];
      for (let i = 0; i < keys.length; i++) {
        if (ae.dataset[keys[i]] !== undefined) { focusKey = keys[i]; focusVal = String(ae.dataset[keys[i]]); break; }
      }
    }
    sheet.innerHTML = sheetInnerHtml();
    try { sheet.scrollTop = top; } catch (e) {}
    let restored = false;
    if (focusKey) {
      const attr = 'data-' + focusKey.replace(/[A-Z]/g, function (m) { return '-' + m.toLowerCase(); });
      const all = sheet.querySelectorAll('[' + attr + ']');
      for (let i = 0; i < all.length; i++) {
        if (String(all[i].dataset[focusKey]) === focusVal) {
          try { all[i].focus(); restored = true; } catch (e) {}
          break;
        }
      }
      if (!restored) {
        const fb = sheet.querySelector('.tc-sheet-x, button:not([disabled])');
        if (fb) { try { fb.focus(); } catch (e) {} }
      }
    }
  }

  function headHtml(kicker, title, desc) {
    return '<div class="tc-head"><div class="tc-head-copy">' +
      '<span class="tc-kicker">' + esc(kicker) + '</span>' +
      '<h2>' + esc(title) + '</h2>' +
      '<p>' + esc(desc) + '</p></div>' +
      '<span class="tc-head-art" aria-hidden="true"><i></i>' +
        '<svg viewBox="0 0 24 24"><use href="#i-touch"/></svg></span></div>';
  }
  function viewRecord(r, idn) {
    const actions = recActions(r);
    const peer = idn.peer || '联系人';
    const fromContact = r.from === 'contact';
    const toUser = touchLine(actions, 'touchToUser');
    const toPeer = touchLine(actions, 'touchToPeer', peer);
    const ask = askLine(actions);
    let title = '', tag = '', tone = 'touch';
    if (r.kind === 'touch') {
      title = fromContact ? (peer + ' ' + toUser) : ('你' + toPeer);
      tag = '主动触碰';
      tone = 'touch';
    } else if (fromContact) {
      if (r.status === 'pending') {
        title = peer + ' 想问问：' + ask;
        tag = '等你回应'; tone = 'wait';
      } else if (r.status === 'accepted') {
        title = '你同意了 · ' + peer + ' ' + toUser;
        tag = '已同意'; tone = 'ok';
      } else {
        title = '你婉拒了 ' + peer + ' 的触碰申请';
        tag = '已婉拒'; tone = 'no';
      }
    } else {
      if (r.status === 'pending') {
        title = '你申请：' + ask;
        tag = '等待回应'; tone = 'wait';
      } else if (r.status === 'accepted') {
        title = peer + ' 同意了 · 你' + toPeer;
        tag = '已同意'; tone = 'ok';
      } else {
        title = peer + ' 这次没有答应你的触碰申请';
        tag = '已婉拒'; tone = 'no';
      }
    }
    return { a: actions[0], actions: actions, peer: peer, fromContact: fromContact, title: title, tag: tag, tone: tone };
  }
  function cardQuoteHtml(r, parsed) {
    if (!r.card) return '';
    const txt = parsed ? RK.highlight(r.card, parsed) : esc(r.card);
    return '<div class="tc-card-quote"><span>' + (r.from === 'contact' ? '联系人选的卡' : '我选的卡') +
      ' · ' + (r.cardSource === 'custom' ? '自行添加' : '系统预设') + '</span>' +
      '<p>' + txt + '</p></div>';
  }
  function replyHtml(r, parsed) {
    if (!r.reply) return '';
    return '<p class="tc-reply">“' + (parsed ? RK.highlight(r.reply, parsed) : esc(r.reply)) + '”</p>';
  }
  function validReplyText(v) {
    const t = String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
    return t ? t.slice(0, 1000) : '';
  }
  /* 旧版单条 userReply / taReply 字段迁移成 cardThread 对话记录 */
  function normalizeCardThread(r) {
    const out = [];
    const seen = {};
    const push = function (m, idx) {
      if (!m || typeof m !== 'object') return;
      const from = m.from === 'user' ? 'user' : (m.from === 'contact' ? 'contact' : (m.from === 'note' ? 'note' : ''));
      if (!from) return;
      const text = from === 'note' ? (validReplyText(m.text) || 'TA 这次没回复') : validReplyText(m.text);
      if (!text) return;
      let id = String(m.id || '').trim().slice(0, 120);
      if (!id || seen[id]) id = 'tm-legacy-' + idx + '-' + out.length + '-' + Math.random().toString(36).slice(2, 6);
      seen[id] = 1;
      const item = { id: id, from: from, text: text, at: Number(m.at) || 0, unread: from !== 'user' && !!m.unread };
      const due = from === 'user' ? (Number(m.replyDue) || 0) : 0;
      if (due > 0) item.replyDue = due;
      out.push(item);
    };
    if (Array.isArray(r.cardThread)) {
      r.cardThread.forEach(function (m, i) { push(m, i); });
    } else if (r.userReply || r.taReply) {
      const at = Number(r.userReplyAt) || Number(r.at) || 0;
      if (r.userReply) push({ id: 'tm-legacy-' + (r.id || '') + '-u', from: 'user', text: r.userReply, at: at, unread: false }, 0);
      if (r.taReply) push({ id: 'tm-legacy-' + (r.id || '') + '-t', from: 'contact', text: r.taReply, at: Number(r.taReplyAt) || at, unread: false }, 1);
    }
    return out;
  }
  function threadSearchText(r) {
    if (!Array.isArray(r.cardThread)) return '';
    return r.cardThread.map(function (m) { return m && m.text ? m.text : ''; }).join(' ');
  }
  function autosizeReplyInput(el) {
    if (!el || !el.style) return;
    const prev = el.style.height;
    el.style.height = 'auto';
    const h = Math.min(96, Math.max(32, Math.ceil(el.scrollHeight || 32))) + 'px';
    /* 高度没变就写回原值，避免逐字输入时反复触发无谓重排 */
    el.style.height = (prev === h) ? prev : h;
  }
  function resizeReplyInputs() {
    if (!appRoot) return;
    const list = appRoot.querySelectorAll('[data-tc-reply-input]');
    for (let i = 0; i < list.length; i++) autosizeReplyInput(list[i]);
  }
  function focusReplyInput(id) {
    if (!appRoot) return;
    setTimeout(function () {
      if (!appRoot) return;
      const list = appRoot.querySelectorAll('[data-tc-reply-input]');
      for (let i = 0; i < list.length; i++) {
        if (list[i].dataset.tcReplyInput === String(id)) {
          autosizeReplyInput(list[i]);
          focusNoScroll(list[i]);
          break;
        }
      }
    }, 0);
  }
  /* 联系人的留言卡：可连续多轮回复；每条回复稍后按设置概率触发联系人回一句或未回复提示 */
  function cardReplyHtml(r, parsed) {
    if (!r || r.from !== 'contact' || !r.card) return '';
    const thread = Array.isArray(r.cardThread) ? r.cardThread : [];
    let msgs = '';
    let waiting = false;
    const hi = function (v) { return parsed ? RK.highlight(validReplyText(v), parsed) : esc(validReplyText(v)); };
    thread.forEach(function (m) {
      if (!m) return;
      if (m.from === 'user') {
        if (Number(m.replyDue) > 0) waiting = true;
        msgs += '<div class="tc-reply-msg me"><span>我</span><b>' + hi(m.text) + '</b></div>';
      } else if (m.from === 'contact') {
        msgs += '<div class="tc-reply-msg peer"><span>TA 回复</span><b>' + hi(m.text) + '</b></div>';
      } else if (m.from === 'note') {
        msgs += '<div class="tc-reply-note">' + (parsed ? RK.highlight(validReplyText(m.text) || 'TA 这次没回复', parsed) : esc(validReplyText(m.text) || 'TA 这次没回复')) + '</div>';
      }
    });
    if (waiting) msgs += '<div class="tc-reply-wait">等 TA 回应…</div>';
    const draft = replyDrafts[r.id] || '';
    const placeholder = thread.length ? '继续回复这张留言卡…' : '回复这张留言卡…';
    return '<div class="tc-card-reply">' +
      (msgs ? '<div class="tc-reply-thread">' + msgs + '</div>' : '') +
      '<div class="tc-reply-form">' +
        '<textarea rows="1" maxlength="1000" autocomplete="off" enterkeyhint="send" data-tc-reply-input="' + esc(r.id) + '" placeholder="' + placeholder + '" aria-label="回复联系人留言卡">' + esc(draft) + '</textarea>' +
        '<button type="button" data-tc-reply-send="' + esc(r.id) + '">发送</button>' +
      '</div>' +
    '</div>';
  }
  function sendCardReply(id) {
    const rec = DATA.records.filter(function (r) { return r.id === String(id); })[0];
    if (!rec || rec.from !== 'contact' || !rec.card) return;
    let input = null;
    if (appRoot) {
      const list = appRoot.querySelectorAll('[data-tc-reply-input]');
      for (let i = 0; i < list.length; i++) {
        if (list[i].dataset.tcReplyInput === String(id)) { input = list[i]; break; }
      }
    }
    const text = validReplyText(input ? input.value : (replyDrafts[id] || ''));
    if (!text) {
      if (H.toast) H.toast('先写一句回复吧');
      focusNoScroll(input);
      return;
    }
    if (!Array.isArray(rec.cardThread)) rec.cardThread = [];
    const now = Date.now();
    rec.cardThread.push({
      id: uid('tm'), from: 'user', text: text, at: now, unread: false,
      replyDue: now + rint(3000, 8000)
    });
    delete replyDrafts[id];
    save();
    scheduleCardReplyTimers();
    if (H.toast) H.toast('已发送，等 TA 回应');
    renderApp({ keepScroll: true });
    focusReplyInput(id);
  }
  function recordHtml(r, opts) {
    const idn = opts.idn;
    const parsed = opts.parsed;
    const v = viewRecord(r, idn);
    const pendingIn = r.kind === 'request' && r.from === 'contact' && r.status === 'pending';
    const pendingOut = r.kind === 'request' && r.from === 'user' && r.status === 'pending';
    const unread = r.from === 'contact' && !r.read;
    const thread = Array.isArray(r.cardThread) ? r.cardThread : [];
    let unreadN = 0;
    thread.forEach(function (m) { if (m && m.unread) unreadN++; });
    const replyOpen = !!(r.from === 'contact' && r.card && ui && ui.recReply === r.id);
    const replyBlock = (r.from === 'contact' && r.card)
      ? '<div class="tc-pend-replybar tc-rec-replybar"><button type="button" class="tc-pend-replytoggle' + (replyOpen ? ' on' : '') + '" data-tc-rec-reply="' + esc(r.id) + '" aria-expanded="' + (replyOpen ? 'true' : 'false') + '">' +
          (replyOpen ? '收起留言回复' : (thread.length ? '查看 / 回复留言卡（' + thread.length + ' 条）' : '回复这张留言卡')) +
          (unreadN ? '<i>' + unreadN + '</i>' : '') +
        '</button></div>' + (replyOpen ? cardReplyHtml(r, parsed) : '')
      : '';
    const acts = pendingIn
      ? '<div class="tc-rec-acts"><button type="button" class="tc-btn pri" data-tc-accept="' + esc(r.id) + '">同意</button>' +
        '<button type="button" class="tc-btn ghost" data-tc-reject="' + esc(r.id) + '">婉拒</button></div>'
      : (pendingOut
        ? '<div class="tc-rec-acts"><button type="button" class="tc-btn ghost" data-tc-editreq="' + esc(r.id) + '">修改</button>' +
          '<button type="button" class="tc-btn ghost" data-tc-withdraw="' + esc(r.id) + '">撤回</button></div>'
        : '');
    return '<article class="tc-rec' + (unread ? ' unread' : '') + (pendingIn ? ' is-pending' : '') +
      (ui && ui.newId === r.id ? ' is-new' : '') + '" data-rec-id="' + esc(r.id) + '">' +
      '<div class="tc-rec-top">' + avaHtml(idn, r.from === 'contact') +
        '<div class="tc-rec-heading"><b>' + (parsed ? RK.highlight(v.title, parsed) : esc(v.title)) + '</b>' +
          '<div class="tc-meta"><i class="tc-tag ' + v.tone + '">' + (parsed ? RK.highlight(v.tag, parsed) : esc(v.tag)) + '</i>' +
            (r.backfill ? '<i class="tc-tag bt">离线补算</i>' : '') +
            (pendingOut ? '<span>联系人稍后回应</span>' : '') +
            '<span>' + esc(dayLabel(r.at)) + '</span>' +
            '<button type="button" class="tc-meta-btn" data-tc-actview="' + esc(r.id) + '">动作字卡</button></div>' +
        '</div>' +
      '</div>' +
      cardQuoteHtml(r, parsed) + replyBlock + replyHtml(r, parsed) + acts +
    '</article>';
  }

  /* RecordKit 局部重绘：只换列表与计数，保住搜索框焦点 */
  function refreshTouchLists() {
    if (!ui || !appRoot) return;
    if (ui.screen === 'records') {
      const key = String(ui.recState.query || '') + '|' + String(ui.recState.from || '') + '|' + String(ui.recState.to || '');
      if (key !== ui.recStateKey) { ui.recStateKey = key; ui.recLimit = 60; }
      const list = recordsFilteredList();
      const box = appRoot.querySelector('#tc-rec-list');
      if (box) box.innerHTML = recordsListHtml(list, identity());
      resizeReplyInputs();
      const cnt = appRoot.querySelector('.tc-records [data-rk-count]');
      if (cnt) cnt.textContent = RK.countText(list.length, DATA.records.length, RK.stateHasFilter(ui.recState) || ui.filter !== 'all');
    }
  }

  function contactTouchList() {
    return DATA.records.filter(function (r) {
      return r.from === 'contact' && (r.kind === 'touch' || (r.kind === 'request' && r.status === 'accepted'));
    });
  }

  /* ---------------- 最近一次 TA 在怎么碰我（记录查看） ----------------
     最近一次联系人碰我的记录；没有时间窗口 / 等待，也不依赖申请与冷却。 */
  function latestContactTouch() {
    return contactTouchList()[0] || null;
  }
  function stageDeckHtml(r) {
    const acts = recActions(r);
    return '<button type="button" class="tc-stage-deck" data-tc-actview="' + esc(r.id) + '" aria-label="查看全部动作字卡">' +
      '<span class="tc-stage-deck-cards">' + acts.map(function (a) {
        return '<span class="tc-stage-card"><i>动作字卡</i><b>' + esc(a.label) + '</b></span>';
      }).join('') + '</span>' +
      '<span class="tc-stage-deck-more">查看全部动作 →</span>' +
    '</button>';
  }
  function stageVisualHtml(idn, acts) {
    const who = idn || identity();
    const list = Array.isArray(acts) ? acts : [];
    const kind = actionKindOf(list[0]);
    return '<div class="tc-stage-visual tc-kind-' + kind + '" aria-hidden="true">' +
      '<span class="tc-stage-pair">' + avaHtml(who, true) + avaHtml(who, false) + '</span>' +
      '<span class="tc-stage-heart"><svg viewBox="0 0 24 24">' + HEART_GLYPH + '</svg></span>' +
    '</div>';
  }
  function stageHtml(r, idn, list, idx) {
    const acts = recActions(r);
    const line = touchLine(acts, 'touchToUser');
    const acceptedReq = r.kind === 'request';
    const latest = list[0] || null;
    const isLatest = !!latest && latest.id === r.id;
    const kicker = isLatest
      ? '最近一次触碰'
      : '第 ' + (idx + 1) + ' / ' + list.length + ' 次触碰';
    const backBar = !isLatest && latest
      ? '<div class="tc-stage-back"><span>正在看较早的一次</span>' +
        '<button type="button" data-tc-current-go>回到当前 →</button></div>'
      : '';
    return '<section class="tc-stage' + (ui.newId === r.id ? ' is-new' : '') + '">' +
      '<div class="tc-stage-top"><span class="tc-stage-kicker">' + esc(kicker) + (r.backfill ? ' · 离线补算' : '') + '</span>' +
        '<em>' + esc(dayLabel(r.at)) + '</em></div>' +
      backBar +
      '<div class="tc-stage-hero">' +
        stageVisualHtml(idn, acts) +
        '<div class="tc-stage-copy">' +
          '<span class="tc-stage-from">' + esc(idn.peer || '联系人') + ' · ' + (acceptedReq ? '你同意了申请' : '主动触碰') + '</span>' +
          '<h3>' + esc(line) + '</h3>' +
        '</div>' +
      '</div>' +
      stageDeckHtml(r) +
      (r.card ? '<div class="tc-stage-quote"><span>TA 选的留言卡</span><p>“' + esc(r.card) + '”</p></div>' : '') +
      cardReplyHtml(r) +
      (r.reply ? replyHtml(r) : '') +
      (list.length > 1
        ? '<div class="tc-stage-foot"><span class="tc-stage-arrows">' +
            '<button type="button" data-tc-stage="older"' + (idx >= list.length - 1 ? ' disabled' : '') + '>← 更早</button>' +
            '<em>' + (idx + 1) + ' / ' + list.length + '</em>' +
            '<button type="button" data-tc-stage="newer"' + (idx <= 0 ? ' disabled' : '') + '>更近 →</button>' +
          '</span></div>'
        : '') +
    '</section>';
  }
  /* ---------------- 「TA 正在碰我」实时现场 ----------------
     独立功能：不读也不写触碰记录，从当前开启的动作字卡里抽动作展示
     TA 此刻怎么碰你；只在点「换一组动作」时重抽，不自动循环，关掉 / 切页 / 切联系人即停。 */
  function livePool() {
    return enabledActions();
  }
  function livePickIds() {
    const pool = livePool();
    if (!pool.length) return [];
    const st = DATA.settings || {};
    const prevIds = ui && ui.live && Array.isArray(ui.live.acts) ? ui.live.acts.slice() : [];
    const prev = prevIds.slice().sort().join('|');
    let picked = pickActionSet(pool, st.touchMin, st.touchMax);
    for (let i = 0; i < 8 && picked.map(function (a) { return a.id; }).slice().sort().join('|') === prev && pool.length > picked.length; i++) {
      picked = pickActionSet(pool, st.touchMin, st.touchMax);
    }
    let ids = picked.map(function (a) { return a.id; });
    /* 极小概率连续抽到同一组：兜底换掉至少一个动作，保证点「换一组」有变化 */
    if (prev && ids.slice().sort().join('|') === prev && pool.length > 1) {
      const prevSet = {};
      prevIds.forEach(function (id) { prevSet[id] = 1; });
      const outside = pool.filter(function (a) { return !prevSet[a.id]; });
      if (outside.length) {
        const n = Math.max(1, Math.min(pool.length, ids.length));
        const pick0 = outside[0];
        const rest = shuffle(pool.filter(function (a) { return a.id !== pick0.id; })).slice(0, Math.max(0, n - 1));
        ids = [pick0].concat(rest).map(function (a) { return a.id; });
      }
    }
    return ids;
  }
  function liveOnlyOneSet() {
    const pool = livePool();
    if (pool.length <= 1) return true;
    const st = DATA.settings || {};
    const lo = Math.max(1, Math.min(MAX_ACTIONS, Math.round(Number(st.touchMin) || 1)));
    return pool.length <= lo;
  }
  function liveActs() {
    if (!ui || !ui.live) return [];
    if (Array.isArray(ui.live.actList) && ui.live.actList.length) return ui.live.actList;
    return (ui.live.acts || []).map(actionOf).filter(Boolean);
  }
  function liveOverlayHtml() {
    if (!ui || !ui.live) return '';
    const idn = identity();
    const who = idn.peer || '联系人';
    const acts = liveActs();
    const kind = actionKindOf(acts[0]);
    const groupLabel = ui.live.actList ? '这次触碰' : '第 ' + Math.max(1, Number(ui.live.round) || 1) + ' 组';
    const head = '<div class="tc-live-top">' +
        '<span class="tc-live-kicker"><i class="tc-live-pulse" aria-hidden="true"></i>LIVE · 此刻</span>' +
        '<button type="button" class="tc-live-x" data-tc-live-close aria-label="关闭">×</button></div>' +
      '<div class="tc-live-meta"><em>实时现场 · 不计入触碰记录</em><span>' + (acts.length ? groupLabel : '实时现场') + '</span></div>';
    if (!acts.length) {
      return '<div class="tc-live-mask" data-tc-live-mask>' +
        '<section class="tc-live-view" role="dialog" aria-modal="true" aria-label="TA 正在碰我" tabindex="-1">' +
          head +
          '<div class="tc-live-empty">' +
            '<span>动作字卡都关掉了</span>' +
            '<em>到字卡库开启至少一张动作字卡，就能实时看 TA 此刻怎么碰你。</em>' +
            '<button type="button" class="tc-btn pri" data-tc-live-tocards>去动作页</button>' +
          '</div>' +
          '<div class="tc-live-btns single"><button type="button" class="tc-btn ghost" data-tc-live-close>关闭</button></div>' +
        '</section>' +
      '</div>';
    }
    const quotes = (ui.live.card ? '<div class="tc-live-quote"><span>TA 选的留言卡</span><p>“' + esc(ui.live.card) + '”</p></div>' : '') +
      (ui.live.reply ? '<div class="tc-live-quote"><span>TA 说</span><p>“' + esc(ui.live.reply) + '”</p></div>' : '');
    return '<div class="tc-live-mask" data-tc-live-mask>' +
      '<section class="tc-live-view' + (ui.live.swapped ? ' is-swap' : '') + '" role="dialog" aria-modal="true" aria-label="TA 正在碰我" tabindex="-1">' +
        head +
        '<div class="tc-live-scene tc-kind-' + kind + '" data-tc-live-scene>' +
          '<span class="tc-live-ripple" aria-hidden="true"></span>' +
          '<span class="tc-live-bubble" data-tc-live-bubble>' + esc(who + ' 正在碰你 · ' + (acts.length > 1 ? '共 ' + acts.length + ' 个动作' : acts[0].label)) + '</span>' +
          '<span class="tc-live-actors">' + avaHtml(idn, true) + avaHtml(idn, false) + '</span>' +
          '<span class="tc-live-heart" aria-hidden="true"><svg viewBox="0 0 24 24">' + HEART_GLYPH + '</svg></span>' +
        '</div>' +
        '<div class="tc-live-now" data-tc-live-now>' + esc(touchLine(acts, 'touchToUser')) + '</div>' +
        '<div class="tc-live-steps">' + acts.map(function (a, i) {
          return '<span class="tc-live-step" data-tc-live-step="' + i + '"><i>' + (i + 1) + '</i>' + esc(a.label) + '</span>';
        }).join('') + '</div>' +
        quotes +
        '<p class="tc-live-note">从已开启的动作字卡里抽取 · 点「换一组动作」才换</p>' +
        '<div class="tc-live-btns">' +
          '<button type="button" class="tc-btn pri tc-live-shuffle" data-tc-live-next>' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3.5c4.5 0 4.5 10 9 10H20"/><path d="M17 14l3 3-3 3"/><path d="M4 17h3.5c1.6 0 2.7-1.2 3.7-2.8"/><path d="M17 4l3 3-3 3"/><path d="M13.8 9.8C14.7 8.2 15.7 7 17.2 7H20"/></svg>' +
            '<span>换一组动作</span></button>' +
          '<button type="button" class="tc-btn ghost" data-tc-live-close>先看到这</button>' +
        '</div>' +
      '</section>' +
    '</div>';
  }
  /* 只触发一次入场动画；动作保持不动，不自动换组、不循环计时 */
  function scheduleLivePlay() {
    clearLiveTimers();
    if (!ui || !ui.live || !appRoot) return;
    const scene = appRoot.querySelector('.tc-live-view [data-tc-live-scene]');
    if (!scene) return;
    const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduced) return;
    scene.classList.add('touching');
  }
  function restoreLiveFocus(wasIn) {
    if (!wasIn || !appRoot) return;
    const host = appRoot.querySelector('.tc-live-view');
    if (!host) return;
    let sel = '';
    if (wasIn.hasAttribute && wasIn.hasAttribute('data-tc-live-next')) sel = '[data-tc-live-next]';
    else if (wasIn.hasAttribute && wasIn.hasAttribute('data-tc-live-close')) sel = '[data-tc-live-close]';
    else if (wasIn.hasAttribute && wasIn.hasAttribute('data-tc-live-tocards')) sel = '[data-tc-live-tocards]';
    const target = sel ? host.querySelector(sel) : host;
    try { (target || host).focus({ preventScroll: true }); } catch (e) { try { (target || host).focus(); } catch (e2) {} }
  }
  function liveNextRound() {
    if (!ui || !ui.live) return;
    clearLiveTimers();
    if (liveOnlyOneSet()) {
      if (H.toast) H.toast('只有这一组可换');
      return;
    }
    const ae = document.activeElement;
    const host = appRoot && appRoot.querySelector('.tc-live-view');
    const wasIn = ae && host && host.contains(ae) ? ae : null;
    ui.live.actList = null;
    ui.live.card = '';
    ui.live.reply = '';
    const ids = livePickIds();
    ui.live.acts = ids;
    if (!ids.length) {
      renderOverlay();
      return;
    }
    ui.live.swapped = true;
    ui.live.round = (Number(ui.live.round) || 0) + 1;
    renderOverlay();
    restoreLiveFocus(wasIn);
    scheduleLivePlay();
  }
  function openLive(recId) {
    if (!ui) ui = freshUI();
    rememberOverlayFocus();
    clearLiveTimers();
    ui.sheetOpen = false;
    ui.viewer = null;
    ui.live = { acts: [], actList: null, round: 0, step: 0, card: '', reply: '', swapped: false };
    /* 从记录 / 同意申请进入时，直接展示那一次触碰的动作与留言，不另抽一组 */
    const rec = recId ? DATA.records.filter(function (r) { return r.id === recId; })[0] : null;
    const recActs = rec ? recActions(rec) : null;
    if (recActs && recActs.length) {
      ui.live.actList = recActs;
      ui.live.acts = recActs.map(function (a) { return a.id; });
      ui.live.card = rec.card || '';
      ui.live.reply = rec.reply || '';
      ui.live.round = 0;
    } else {
      ui.live.acts = livePickIds();
      ui.live.round = 1;
    }
    renderOverlay();
    focusModal('.tc-live-view');
    scheduleLivePlay();
  }
  function closeLive() {
    if (!ui || !ui.live) return;
    clearLiveTimers();
    ui.live = null;
    renderOverlay();
    restoreOverlayFocus();
  }

  function dayGroupLabel(ts) {
    const d = new Date(ts), t = new Date(), y = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1);
    if (d.toDateString() === t.toDateString()) return '今天';
    if (d.toDateString() === y.toDateString()) return '昨天';
    if (d.getFullYear() !== t.getFullYear()) return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function hmLabel(ts) {
    const d = new Date(ts);
    return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
  }
  function tlStatusWords(r) {
    const side = r.from === 'contact' ? '联系人 对我 碰我' : '我对联系人 我的申请';
    if (r.kind === 'touch') return side + ' 主动触碰 直接';
    if (r.status === 'pending') return side + ' 待回应 等你回应 等待回应 申请';
    if (r.status === 'accepted') return side + ' 已同意 同意 接受';
    if (r.status === 'rejected') return side + ' 已婉拒 婉拒 拒绝';
    return side;
  }
  function touchFields(r) {
    const acts = recActions(r);
    return [
      dayLabel(r.at), RK.dayLabel ? RK.dayLabel(r.at) : '', hmLabel(r.at),
      r.card || '', r.reply || '', threadSearchText(r), askLine(acts), tlStatusWords(r),
      touchLine(acts, 'touchToUser'), touchLine(acts, 'touchToPeer', 'TA')
    ].concat(acts.map(function (a) { return a.label + ' ' + (a.touchToUser || ''); }));
  }
  function liveEntryHtml() {
    const idn = identity();
    const pool = livePool();
    const n = pool.length;
    const preview = n
      ? '实时现场 · 随机抽一组，不计入记录'
      : '动作字卡都关掉了，先去动作页开启';
    return '<button type="button" class="tc-live-entry" data-tc-live-open aria-label="实时看 ' + esc(idn.peer || '联系人') + ' 此刻怎么碰我">' +
      '<span class="tc-live-entry-art" aria-hidden="true"><i class="tc-live-pulse"></i><svg viewBox="0 0 24 24"><use href="#i-touch"/></svg></span>' +
      '<span class="tc-live-entry-main">' +
        '<b>看 TA 此刻怎么碰我</b>' +
        '<em>' + esc(preview) + '</em>' +
      '</span>' +
      '<span class="tc-live-entry-go" aria-hidden="true">看现场 ▶</span>' +
    '</button>';
  }
  function homeHtml() {
    const idn = identity();
    const incomingList = DATA.records.filter(function (r) {
      return r.kind === 'request' && r.from === 'contact' && r.status === 'pending';
    });
    const outgoingList = DATA.records.filter(function (r) {
      return r.kind === 'request' && r.from === 'user' && r.status === 'pending';
    });
    const touches = contactTouchList();
    let current = null;
    if (ui.stageId) current = touches.filter(function (r) { return r.id === ui.stageId; })[0];
    if (!current) {
      current = touches[0] || null;
      ui.stageId = current ? current.id : '';
    }
    const idx = current ? touches.indexOf(current) : -1;
    let pendingHtml = '';
    if (incomingList.length) {
      incomingList.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
      let pIdx = 0;
      if (ui.pendingId) {
        for (let i = 0; i < incomingList.length; i++) {
          if (incomingList[i].id === ui.pendingId) { pIdx = i; break; }
        }
      }
      const incoming = incomingList[pIdx];
      ui.pendingId = incoming.id;
      const v = viewRecord(incoming, idn);
      const incActs = recActions(incoming);
      const thread = Array.isArray(incoming.cardThread) ? incoming.cardThread : [];
      let unreadN = 0;
      thread.forEach(function (m) { if (m && m.unread) unreadN++; });
      const replyOpen = ui.pendingReply === incoming.id;
      pendingHtml =
        '<section class="tc-pend" aria-label="等你回应的申请">' +
          '<div class="tc-pend-head">' +
            '<div class="tc-pend-title"><i class="tc-pend-dot" aria-hidden="true"></i><h4>等你回应的申请</h4><em>共 ' + incomingList.length + ' 份</em></div>' +
            (incomingList.length > 1
              ? '<div class="tc-pend-nav">' +
                  '<button type="button" data-tc-pend-prev aria-label="上一份申请">‹</button>' +
                  '<span>' + (pIdx + 1) + ' / ' + incomingList.length + '</span>' +
                  '<button type="button" data-tc-pend-next aria-label="下一份申请">›</button>' +
                '</div>'
              : '') +
          '</div>' +
          (incomingList.length > 1
            ? '<div class="tc-pend-dots" role="tablist" aria-label="切换待回应的申请">' + incomingList.map(function (x, i) {
                const hasUnread = !x.read || (Array.isArray(x.cardThread) && x.cardThread.some(function (m) { return m && m.unread; }));
                return '<button type="button" role="tab" aria-selected="' + (i === pIdx ? 'true' : 'false') + '" class="tc-pend-dotbtn' + (i === pIdx ? ' on' : '') + (hasUnread && i !== pIdx ? ' unread' : '') + '" data-tc-pend-go="' + esc(x.id) + '" aria-label="第 ' + (i + 1) + ' 份申请">' + (i + 1) + '</button>';
              }).join('') + '</div>'
            : '') +
          '<div class="tc-now pending' + (ui.newId === incoming.id ? ' is-new' : '') + '" data-tc-pending="' + esc(incoming.id) + '">' +
            '<div class="tc-now-k"><span>想碰碰你</span><em>' + esc(dayLabel(incoming.at)) + '</em></div>' +
            '<div class="tc-now-body">' + avaHtml(idn, true) +
              '<div class="tc-now-txt"><b>' + esc(v.title) + '</b>' +
                '<div class="tc-now-actions">' + incActs.map(function (a) { return '<span>' + esc(a.label) + '</span>'; }).join('') + '</div>' +
                (incoming.card ? '<div class="tc-now-card"><span>TA 选的留言卡</span><p>' + esc(incoming.card) + '</p></div>' : '') +
              '</div>' +
            '</div>' +
            (incoming.card
              ? '<div class="tc-pend-replybar"><button type="button" class="tc-pend-replytoggle' + (replyOpen ? ' on' : '') + '" data-tc-pend-reply="' + esc(incoming.id) + '" aria-expanded="' + (replyOpen ? 'true' : 'false') + '">' +
                  (replyOpen ? '收起留言回复' : (thread.length ? '查看 / 回复留言卡（' + thread.length + ' 条）' : '回复这张留言卡')) +
                  (unreadN ? '<i>' + unreadN + '</i>' : '') +
                '</button></div>' + (replyOpen ? cardReplyHtml(incoming) : '')
              : '') +
            '<div class="tc-now-acts"><button type="button" class="tc-btn pri" data-tc-accept="' + esc(incoming.id) + '">同意</button>' +
              '<button type="button" class="tc-btn ghost" data-tc-reject="' + esc(incoming.id) + '">婉拒</button></div>' +
            '<div class="tc-now-foot"><span>' + incActs.length + ' 张动作字卡 · TA 在等你回应</span>' +
              '<span class="tc-now-links"><button type="button" data-tc-actview="' + esc(incoming.id) + '">动作字卡 →</button></span></div>' +
          '</div>' +
        '</section>';
    }
    let waitingHtml = '';
    if (outgoingList.length) {
      const OUT_CAP = 3;
      const outShown = ui.outOpen ? outgoingList : outgoingList.slice(0, OUT_CAP);
      waitingHtml = '<div class="tc-sec-head"><h4>我的申请</h4><span class="tc-sec-note">共 ' + outgoingList.length + ' 份待回应</span></div>' +
        outShown.map(function (outgoing) {
          return '<div class="tc-waiting" data-tc-waiting="' + esc(outgoing.id) + '">' +
            '<span>已申请 · ' + esc(askLine(recActions(outgoing))) + '</span>' +
            '<em>' + esc(dayLabel(outgoing.at)) + ' · 等联系人回应</em>' +
            '<div class="tc-waiting-btns">' +
              '<button type="button" data-tc-editreq="' + esc(outgoing.id) + '">修改</button>' +
              '<button type="button" data-tc-withdraw="' + esc(outgoing.id) + '">撤回</button>' +
            '</div>' +
          '</div>';
        }).join('');
      if (outgoingList.length > OUT_CAP) {
        waitingHtml += '<button type="button" class="tc-tl-more" data-tc-out-toggle>' + (ui.outOpen ? '收起我的申请' : '展开其余 ' + (outgoingList.length - OUT_CAP) + ' 份申请') + '</button>';
      }
    }
    const stage = current
      ? stageHtml(current, idn, touches, idx)
      : '<div class="tc-stage tc-stage-empty">' +
          stageVisualHtml(idn, []) +
          '<span class="tc-stage-empty-k">TA 还没碰过你</span>' +
          '<em>用上面的「让 TA 碰碰我」叫 TA 来碰你，或向 TA 申请一次触碰；每次的动作和留言都会留在这里。</em>' +
        '</div>';
    return '<div class="tc-home tc-me">' +
      headHtml('TOUCH', '触碰', '看看 TA 最近怎么碰你，也可以主动碰 TA 一次。') +
      '<div class="tc-home-actions">' +
        '<button type="button" class="tc-apply tc-home-touch' + (manualCooldownLeft(Date.now()) > 0 ? ' cooling' : '') + '" data-tc-touchnow aria-disabled="' + (manualCooldownLeft(Date.now()) > 0 ? 'true' : 'false') + '">' +
          '<span><b>让 TA 碰碰我</b><em>' + esc(manualHintText()) + '</em></span><i>→</i>' +
        '</button>' +
        '<button type="button" class="tc-libb pri tc-home-req" data-tcreq>' +
          '<span><b>向 TA 申请触碰</b><em>挑动作和一张留言字卡</em></span><i>→</i>' +
        '</button>' +
      '</div>' +
      pendingHtml +
      stage +
      liveEntryHtml() +
      waitingHtml +
      (DATA.records.length
        ? '<button type="button" class="tc-all-link" data-tc-goto="records"><span>查看全部触碰记录</span><em>共 ' + DATA.records.length + ' 条</em><i>→</i></button>'
        : '') +
    '</div>';
  }

  function recordSearchFields(r) {
    const acts = recActions(r);
    return [
      r.card || '', r.reply || '', threadSearchText(r), askLine(acts),
      touchLine(acts, 'touchToUser'), touchLine(acts, 'touchToPeer', 'TA'),
      tlStatusWords(r), dayLabel(r.at), RK.dayLabel ? RK.dayLabel(r.at) : '', hmLabel(r.at)
    ].concat(acts.map(function (a) { return a.label; }));
  }
  function recordsFilteredList() {
    const base = DATA.records.filter(function (r) {
      if (ui.filter === 'toMe') return r.from === 'contact';
      if (ui.filter === 'toPeer') return r.from === 'user';
      if (ui.filter === 'pending') return r.kind === 'request' && r.status === 'pending';
      return true;
    }).slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    return RK.filter(base, { state: ui.recState, ts: function (r) { return r.at; }, fields: recordSearchFields }).list;
  }
  function recordsListHtml(list, idn) {
    if (!list.length) {
      return '<div class="tc-empty">' + (RK.stateHasFilter(ui.recState) || ui.filter !== 'all' ? '没有找到匹配的记录。' : '这里还没有记录。') + '</div>';
    }
    /* 记录页一次只画最近 60 条（最多 300 条全画会在手机上明显拖慢进出与搜索），
       其余用「显示更早」按钮继续展开，搜索 / 筛选仍覆盖全部记录 */
    const REC_PAGE = 60;
    const limit = Math.max(20, Number(ui.recLimit) || REC_PAGE);
    const shown = list.length > limit ? list.slice(0, limit) : list;
    const rest = list.length - shown.length;
    const parsed = RK.parseQuery(ui.recState.query);
    const groups = RK.groups(shown, { ts: function (r) { return r.at; }, state: ui.recState });
    let html = RK.groupsHtml(groups, {
      state: ui.recState,
      forceOpen: true,
      dayItemsClass: 'tc-list',
      renderItem: function (r) {
        let h = recordHtml(r, { idn: idn, parsed: parsed });
        return h;
      }
    });
    if (rest > 0) {
      html += '<button type="button" class="tc-tl-more" data-tc-rec-more>显示更早的 ' + Math.min(REC_PAGE, rest) + ' 条 · 还有 ' + rest + ' 条</button>';
    }
    return html;
  }
  function recordsHtml() {
    const idn = identity();
    const tabs = [['all', '全部'], ['toMe', '联系人对我'], ['toPeer', '我对联系人'], ['pending', '待回应']];
    const list = recordsFilteredList();
    const total = DATA.records.length;
    return '<div class="tc-records">' +
      headHtml('RECORDS', '触碰记录', '每一次触碰和申请都按时间留在这里。') +
      '<div class="tc-seg tc-filter">' + tabs.map(function (t) {
        return '<button type="button" data-tc-filter="' + t[0] + '"' + (ui.filter === t[0] ? ' class="on"' : '') + '>' + t[1] + '</button>';
      }).join('') + '</div>' +
      RK.barHtml({
        id: 'tc-rec-q',
        state: ui.recState,
        total: total,
        shown: list.length,
        extraActive: ui.filter !== 'all',
        dateRange: false,
        placeholder: '搜动作、留言或状态…'
      }) +
      '<div id="tc-rec-list">' + recordsListHtml(list, idn) + '</div>' +
    '</div>';
  }

  /* ---------------- 动作字卡：触碰自己的字卡查看页（不翻字卡库） ---------------- */
  function actionUsageMap() {
    const map = {};
    DATA.records.forEach(function (r) {
      const touchToMe = r.from === 'contact' && (r.kind === 'touch' || (r.kind === 'request' && r.status === 'accepted'));
      if (r.from === 'contact' && !touchToMe) return;
      actionsOf(r).forEach(function (id) {
        let u = map[id];
        if (!u) u = map[id] = { ta: 0, me: 0, lastContact: null, lastMe: null };
        if (r.from === 'contact') {
          u.ta++;
          if (!u.lastContact || r.at > u.lastContact.at) u.lastContact = r;
        } else {
          u.me++;
          if (!u.lastMe || r.at > u.lastMe.at) u.lastMe = r;
        }
      });
    });
    return map;
  }
  function actionGridHtml(catalog, usage, highlight) {
    const hi = highlight || [];
    if (!catalog.length) return '<div class="tc-empty">字卡库里还没有动作字卡。</div>';
    return '<div class="tc-actcards">' + catalog.map(function (a) {
      const u = usage[a.id] || { ta: 0, me: 0 };
      const isHi = hi.indexOf(a.id) >= 0;
      const marks = (u.ta || u.me)
        ? '<span class="tc-lib-marks">' +
          (u.ta ? '<i class="ta">TA 用过' + (u.ta > 1 ? ' ×' + u.ta : '') + '</i>' : '') +
          (u.me ? '<i class="me">我选过' + (u.me > 1 ? ' ×' + u.me : '') + '</i>' : '') +
        '</span>'
        : '';
      const tag = isHi
        ? '<em class="tc-actcard-now">这次</em>'
        : (a.enabled === false ? '<em class="tc-actcard-off">字卡库已关闭</em>' : '');
      return '<article class="tc-actcard' + (isHi ? ' used-now' : '') +
        (a.enabled === false ? ' off' : '') + (u.ta ? ' ta-used' : '') + '">' +
        '<div class="tc-actcard-top"><span class="tc-lib-k">' +
          esc(a.from === 'custom'
            ? ('自行添加' + (a.overridden ? ' · 覆盖' : (a.group && a.group !== '自行添加' ? ' · ' + a.group : '')))
            : (a.group || '动作字卡')) +
        '</span>' + tag + '</div>' +
        '<b class="tc-actcard-name">' + esc(a.label) + '</b>' +
        '<p class="tc-actcard-desc">' + esc(a.touchToUser) + '</p>' + marks +
      '</article>';
    }).join('') + '</div>';
  }
  function cardsHtml() {
    const catalog = actionCatalog();
    const enabledN = catalog.filter(function (a) { return a.enabled !== false; }).length;
    const usage = actionUsageMap();
    const contactUsed = catalog.filter(function (a) { return usage[a.id] && usage[a.id].ta > 0; }).length;
    const meUsed = catalog.filter(function (a) { return usage[a.id] && usage[a.id].me > 0; }).length;
    const offN = catalog.filter(function (a) { return a.enabled === false; }).length;
    const filter = ['ta', 'me', 'off'].indexOf(ui.cardFilter) >= 0 ? ui.cardFilter : 'all';
    const groupList = actionGroupOrder(catalog);
    const gFilter = (ui.cardGroup && ui.cardGroup !== 'all' && groupList.indexOf(ui.cardGroup) >= 0) ? ui.cardGroup : 'all';
    const shown = catalog.filter(function (a) {
      if (gFilter !== 'all' && (a.group || '常用') !== gFilter) return false;
      if (filter === 'ta') return usage[a.id] && usage[a.id].ta > 0;
      if (filter === 'me') return usage[a.id] && usage[a.id].me > 0;
      if (filter === 'off') return a.enabled === false;
      return true;
    });
    const groupTabs = '<div class="tc-lib-tabs tc-card-groups" role="tablist" aria-label="动作分组">' +
      '<button type="button" data-tc-card-group="all"' + (gFilter === 'all' ? ' class="on"' : '') + '>全部 <em>' + catalog.length + '</em></button>' +
      groupList.map(function (g) {
        const n = catalog.filter(function (a) { return (a.group || '常用') === g; }).length;
        return '<button type="button" data-tc-card-group="' + esc(g) + '"' + (gFilter === g ? ' class="on"' : '') + '>' + esc(g) + ' <em>' + n + '</em></button>';
      }).join('') +
    '</div>';
    return '<div class="tc-cards">' +
      headHtml('ACTIONS', '动作库', '共 ' + catalog.length + ' 张动作字卡 · 已开启 ' + enabledN + ' 张；在字卡库「触碰动作」里开关或添加。') +
      groupTabs +
      '<div class="tc-lib-tabs tc-card-filters" role="tablist" aria-label="按使用情况筛选">' +
        '<button type="button" data-tc-card-filter="all"' + (filter === 'all' ? ' class="on"' : '') + '>全部</button>' +
        '<button type="button" data-tc-card-filter="ta"' + (filter === 'ta' ? ' class="on"' : '') + '>TA 用过 <em>' + contactUsed + '</em></button>' +
        '<button type="button" data-tc-card-filter="me"' + (filter === 'me' ? ' class="on"' : '') + '>我选过 <em>' + meUsed + '</em></button>' +
        (offN ? '<button type="button" data-tc-card-filter="off"' + (filter === 'off' ? ' class="on"' : '') + '>已关闭 <em>' + offN + '</em></button>' : '') +
      '</div>' +
      (shown.length ? actionGridHtml(shown, usage, [])
        : '<div class="tc-empty">没有符合条件的动作字卡。<br>' +
          '<button type="button" class="tc-link-btn" data-tc-card-reset>看全部动作字卡</button></div>') +
      '<p class="tc-lib-off tc-act-note">字卡库 → 系统预设字卡 → 聊天 → 触碰动作 可单独开关；自行添加字卡里也能新增动作卡。</p>' +
    '</div>';
  }
  function actionViewerHtml() {
    if (!ui || !ui.viewer) return '';
    const recId = ui.viewer.recId || '';
    const rec = recId ? DATA.records.filter(function (r) { return r.id === recId; })[0] : null;
    const used = rec ? actionsOf(rec) : [];
    const catalog = actionCatalog();
    const usage = actionUsageMap();
    const usedActs = rec ? recActions(rec) : used.map(actionOf);
    const extraActs = usedActs.filter(function (a) {
      return !catalog.some(function (c) { return c.id === a.id; });
    }).map(function (a) {
      return Object.assign({}, a, {
        enabled: true,
        detached: true,
        from: a.custom ? 'custom' : 'preset',
        group: a.group || '已删除'
      });
    });
    let cap = '触碰的全部动作字卡都在这里，只用于查看；一次触碰可以混合多个动作。';
    if (used.length) {
      const names = usedActs.map(function (a) { return a.label; }).join(' + ');
      const pending = rec && rec.kind === 'request' && rec.status === 'pending';
      const rejected = rec && rec.kind === 'request' && rec.status === 'rejected';
      const acceptedReq = rec && rec.kind === 'request' && rec.status === 'accepted';
      if (rejected) {
        cap = '这次申请没有发生，原本选的是：' + names + '。下面是全部动作字卡，高亮的是那次选过的动作。';
      } else if (pending) {
        cap = (rec.from === 'contact' ? '联系人想用：' : '你申请用：') + names +
          '（还在等回应）。下面是全部动作字卡，高亮的是这次选的动作。';
      } else {
        const label = rec.from === 'contact' ? '联系人这次用了：' : (acceptedReq ? 'TA 同意后你用了：' : '这次用了：');
        cap = label + names + '。下面是全部动作字卡，本次用到的排在前面并高亮。';
      }
    }
    const ordered = used.length
      ? catalog.concat(extraActs).sort(function (a, b) {
          return (used.indexOf(a.id) >= 0 ? 0 : 1) - (used.indexOf(b.id) >= 0 ? 0 : 1);
        })
      : catalog;
    return '<div class="tc-detail-mask tc-actview-mask">' +
      '<div class="tc-detail tc-actview" role="dialog" aria-modal="true" aria-label="全部动作字卡" tabindex="-1">' +
        '<div class="tc-detail-top"><span>触碰 · 全部动作字卡</span>' +
          '<button type="button" class="tc-sheet-x" data-tc-view-close aria-label="关闭">×</button></div>' +
        '<p class="tc-actview-cap">' + esc(cap) + '</p>' +
        actionGridHtml(ordered, usage, used) +
        '<div class="tc-detail-btns">' +
          '<button type="button" class="tc-btn ghost" data-tc-view-close>关闭</button>' +
          '<button type="button" class="tc-btn pri" data-tc-goto="cards">看动作卡页 →</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function settingsHtml() {
    const st = DATA.settings;
    const cs = st.cards || { preset: true, custom: true };
    const presetCount = libraryPresetCards().length;
    const customCount = libraryCustomCards().length;
    const total = poolCards('all').length;
    const actCatalog = actionCatalog();
    const actOn = actCatalog.filter(function (a) { return a.enabled !== false; }).length;
    const legacyMsgs = legacyMsgCards();
    const sw = function (key, on, label) {
      return '<button type="button" class="rp-switch' + (on ? ' on' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label || key) + '" data-tc-switch="' + key + '"><i></i></button>';
    };
    return '<div class="tc-settings">' +
      headHtml('SETTINGS', '触碰设置', '调整 TA 主动碰你的节奏、概率和留言来源。') +
      '<div class="tc-group"><h4 class="rp-gt"><span>01</span>联系人的主动</h4>' +
        '<div class="rp-card tc-set">' +
          '<div class="tc-set-row"><span><b>允许联系人主动</b><em>到点后随机来碰你，或向你申请一次触碰</em></span>' + sw('activeOn', st.activeOn, '允许联系人主动') + '</div>' +
          '<div class="tc-set-grid">' +
            '<label class="tc-field tc-field-wide"><span>主动间隔</span><span class="tc-time"><input class="id-input" type="number" inputmode="decimal" step="any" data-tcnum="activeCool" value="' + st.activeCool + '">' + touchUnitSeg('data-tcunit', 'activeCoolUnit', st.activeCoolUnit) + '</span></label>' +
            '<label class="tc-field"><span>主动触发概率（%）</span><input class="id-input" type="search" inputmode="numeric" data-tcnum="activePct" value="' + st.activePct + '"></label>' +
            '<label class="tc-field"><span>先申请再碰（%）</span><input class="id-input" type="search" inputmode="numeric" data-tcnum="requestPct" value="' + st.requestPct + '"></label>' +
            '<label class="tc-field"><span>同意我的申请（%）</span><input class="id-input" type="search" inputmode="numeric" data-tcnum="acceptPct" value="' + st.acceptPct + '"></label>' +
          '</div>' +
          '<p class="tc-note">到点按「主动触发概率」掷一次；命中后约 <span data-tcbind="requestPct">' + st.requestPct + '</span>% 先向你申请，其余直接碰你。你的申请约 <span data-tcbind="acceptPct">' + st.acceptPct + '</span>% 会被同意。</p>' +
        '</div></div>' +
      '<div class="tc-group"><h4 class="rp-gt"><span>02</span>动作数量</h4>' +
        '<div class="rp-card tc-set">' +
          '<div class="tc-range-row"><span>直接触碰</span><span class="tc-range">最少 <input class="id-input" type="search" inputmode="numeric" data-tcnum="touchMin" value="' + st.touchMin + '" aria-label="直接触碰最少动作数"> 个 <em>～</em> 最多 <input class="id-input" type="search" inputmode="numeric" data-tcnum="touchMax" value="' + st.touchMax + '" aria-label="直接触碰最多动作数"> 个</span></div>' +
          '<div class="tc-range-row"><span>向你申请</span><span class="tc-range">最少 <input class="id-input" type="search" inputmode="numeric" data-tcnum="reqMin" value="' + st.reqMin + '" aria-label="申请最少动作数"> 个 <em>～</em> 最多 <input class="id-input" type="search" inputmode="numeric" data-tcnum="reqMax" value="' + st.reqMax + '" aria-label="申请最多动作数"> 个</span></div>' +
          '<p class="tc-note">每次从开启的动作字卡里随机抽 <span data-tcbind="touchMin">' + st.touchMin + '</span>～<span data-tcbind="touchMax">' + st.touchMax + '</span> 个混合；范围 1～' + MAX_ACTIONS + '，最少和最多都设 1 就是单个动作。</p>' +
        '</div></div>' +
      '<div class="tc-group"><h4 class="rp-gt"><span>03</span>我来触碰</h4>' +
        '<div class="rp-card tc-set">' +
          '<div class="tc-set-grid">' +
            '<label class="tc-field tc-field-wide"><span>按钮间隔</span><span class="tc-time"><input class="id-input" type="number" inputmode="decimal" step="any" data-tcnum="manualCool" value="' + st.manualCool + '">' + touchUnitSeg('data-tcunit', 'manualCoolUnit', st.manualCoolUnit) + '</span></label>' +
            '<label class="tc-field"><span>按钮成功概率（%）</span><input class="id-input" type="search" inputmode="numeric" data-tcnum="manualPct" value="' + st.manualPct + '"></label>' +
            '<label class="tc-field"><span>回复留言概率（%）</span><input class="id-input" type="search" inputmode="numeric" data-tcnum="replyPct" value="' + st.replyPct + '"></label>' +
          '</div>' +
          '<p class="tc-note">「让 TA 碰碰我」按按钮间隔和成功概率触发，间隔 0 为不限；回复留言卡约 <span data-tcbind="replyPct">' + st.replyPct + '</span>% 会得到 TA 回应。</p>' +
        '</div></div>' +
      '<div class="tc-group"><h4 class="rp-gt"><span>04</span>留言字卡来源</h4>' +
        '<div class="rp-card tc-set">' +
          '<div class="tc-set-row"><span><b>系统预设留言字卡</b><em>「触碰留言」· ' + presetCount + ' 张</em></span>' + sw('cards.preset', cs.preset !== false, '系统预设留言字卡') + '</div>' +
          '<div class="tc-set-row"><span><b>自行添加留言字卡</b><em>「触碰留言」· ' + customCount + ' 张</em></span>' + sw('cards.custom', cs.custom !== false, '自行添加留言字卡') + '</div>' +
          (legacyMsgs.length ? '<div class="tc-set-row"><span><b>旧留言字卡迁移</b><em>其它分类还有 ' + legacyMsgs.length + ' 张自行添加文字卡</em></span><button type="button" class="id-btn" data-tc-mig-msg>导入 ' + legacyMsgs.length + ' 张</button></div>' : '') +
          '<p class="tc-note">当前可用留言字卡 <span data-tcbind="cardTotal">' + total + '</span> 张；全部关闭或为空时仍会生成不带留言的触碰。动作字卡当前开启 ' + actOn + ' / ' + actCatalog.length + ' 张。</p>' +
        '</div></div>' +
      '<details class="tc-more"><summary>完整规则说明</summary>' +
        '<p class="tc-note">冷却到点后先按「主动触发概率」掷一次，概率未命中则等待下一个冷却；命中后联系人主动时有 <span data-tcbind="requestPct">' + st.requestPct + '</span>% 会先向你申请，其余时候会直接轻轻碰你。向你申请会随机抽 <span data-tcbind="reqMin">' + st.reqMin + '</span>～<span data-tcbind="reqMax">' + st.reqMax + '</span> 个动作混合。主页面「让 TA 碰碰我」按「按钮间隔 / 按钮成功概率」触发：间隔 0 为不限冷却，概率未命中会提示这次没过来并进入间隔；成功后同时刷新主动冷却。联系人的待回应申请最多同时保留 ' + MAX_PENDING_IN + ' 份，达到上限后联系人的新主动会暂停，回应后恢复；你提交的申请可以同时有多份等回应，也能在主页或记录里随时修改 / 撤回。回复联系人的留言卡可连续回复多次，每条回复约 <span data-tcbind="replyPct">' + st.replyPct + '</span>% 会得到联系人回应，其余时候会显示未回复提示；联系人回复从「触碰留言」和字卡库「聊天」的主字卡 / 颜文字 / emoji 里随机抽取当前开启的字卡。</p>' +
        '<p class="tc-note tc-prob-note">联系人未回复留言概率 <span data-tcbind="replyPctRest">' + (100 - st.replyPct) + '</span>%（概率未命中时明确显示「TA 这次没回复」）</p>' +
      '</details>' +
      '<div class="tc-group"><h4 class="rp-gt"><span>05</span>记录</h4>' +
        '<div class="rp-card tc-set">' +
          '<p class="tc-note">共 ' + DATA.records.length + ' 条触碰与申请记录，存在浏览器本地；可在控制中心「数据」里导出备份。</p>' +
          '<div class="tc-acts"><button type="button" class="id-btn danger" data-tc-clear>清空触碰记录</button></div>' +
        '</div></div>' +
    '</div>';
  }

  function sheetInnerHtml() {
    const sourceOn = sourceEnabled(ui.sheetSource);
    const cards = sourceOn ? poolCards(ui.sheetSource) : [];
    const anyCards = poolCards('all').length > 0;
    const actions = enabledActions();
    const groupList = actionGroupOrder(actions);
    let actGroup = ui.sheetActGroup || 'all';
      if (actGroup !== 'all' && groupList.indexOf(actGroup) < 0) {
        actGroup = groupList[0] || 'all';
        ui.sheetActGroup = actGroup;
      }
    const groupActions = actGroup === 'all' ? actions : actions.filter(function (a) {
      return (a.group || '常用') === actGroup;
    });
    const chosenIds = (ui.sheetActions || []).filter(function (id) {
      return actions.some(function (a) { return a.id === id; });
    });
    if (!chosenIds.length && actions.length) chosenIds.push(pick(actions).id);
    if (chosenIds.join('|') !== (ui.sheetActions || []).join('|')) ui.sheetActions = chosenIds.slice();
    const chosenActs = chosenIds.map(actionOf);
    const batch = ui.sheetBatch || [];
    const shownCards = ui.sheetAll ? cards : batch;
    const editRec = ui.sheetEditId ? DATA.records.filter(function (r) {
      return r.id === ui.sheetEditId && r.kind === 'request' && r.from === 'user' && r.status === 'pending';
    })[0] : null;
    const pendingOutN = DATA.records.filter(function (r) {
      return r.kind === 'request' && r.from === 'user' && r.status === 'pending';
    }).length;
    const otherPendingOutN = Math.max(0, pendingOutN - (editRec ? 1 : 0));
    const actionChips = !actions.length
      ? '<div class="tc-sheet-empty">没有可用的动作字卡：到字卡库 → 系统预设字卡 → 触碰动作 里开启。</div>'
      : (!groupActions.length
        ? '<div class="tc-sheet-empty">这个分组里没有开启的动作字卡。</div>'
        : groupActions.map(function (a) {
            const on = chosenIds.indexOf(a.id) >= 0;
            return '<button type="button" class="tc-act-chip' + (on ? ' on' : '') +
              '" aria-pressed="' + (on ? 'true' : 'false') + '" data-tc-action="' + esc(a.id) + '">' + esc(a.label) + '</button>';
          }).join(''));
    const actionGroups = actions.length
      ? '<div class="tc-lib-tabs tc-act-groups">' +
          '<button type="button" data-tc-actgroup="all"' + (actGroup === 'all' ? ' class="on"' : '') + '>全部 <em>' + actions.length + '</em></button>' +
          groupList.map(function (g) {
            const n = actions.filter(function (a) { return (a.group || '常用') === g; }).length;
            return '<button type="button" data-tc-actgroup="' + esc(g) + '"' + (actGroup === g ? ' class="on"' : '') + '>' + esc(g) + ' <em>' + n + '</em></button>';
          }).join('') +
        '</div>'
      : '';
    let cardArea;
    if (!anyCards) {
      cardArea = '<div class="tc-sheet-empty">字卡库「触碰留言」里没有可用的留言字卡，这次申请只包含动作。</div>';
    } else if (!sourceOn) {
      cardArea = '<div class="tc-sheet-empty">这个字卡来源已在设置里关闭，去「设置 → 字卡来源」开启后再选。</div>';
    } else if (!cards.length) {
      cardArea = '<div class="tc-sheet-empty">「触碰留言」这个来源里还没有字卡，可以到字卡库的「触碰留言」分类自行添加。</div>';
    } else {
      const cardList = shownCards.map(function (c) {
        return '<button type="button" class="tc-card-opt' + (c.text === ui.sheetCard ? ' on' : '') + '" data-tc-card-text="' + esc(c.text) + '">' + esc(c.text) + '</button>';
      }).join('');
      cardArea = '<div class="tc-card-tools"><span>点一张作为这次触碰的留言 · 共 ' + cards.length + ' 张' +
        (ui.sheetAll ? ' · 显示全部' : '') + '</span>' +
        '<span class="tc-mini-btns"><button type="button" data-tc-shuffle>换一批</button>' +
        '<button type="button" data-tc-viewall>' + (ui.sheetAll ? '收起' : '看全部') + '</button></span></div>' +
        '<div class="tc-card-opts' + (ui.sheetAll ? ' all' : '') + '">' + cardList + '</div>';
    }
    const ask = chosenActs.length ? askLine(chosenActs) : '先选一个触碰动作';
    return '<div class="tc-sheet-top"><div><span>' + (editRec ? 'EDIT REQUEST' : 'TOUCH REQUEST') + '</span><h3>' + (editRec ? '修改申请' : '申请一次触碰') + '</h3></div>' +
        '<button type="button" class="tc-sheet-x" data-tc-sheet-close aria-label="关闭">×</button></div>' +
      '<div class="tc-sheet-preview">' +
        '<span class="tc-prev-k">这次想对 TA 说</span>' +
        '<b>' + esc(ask) + '</b>' +
        '<p>' + (ui.sheetCard ? '“' + esc(ui.sheetCard) + '”' : (anyCards ? '还没有选留言字卡' : '这次不加留言卡')) + '</p>' +
      '</div>' +
      '<div class="tc-sheet-sec"><span class="tc-sheet-label">1 · 选动作（已选 ' + chosenIds.length + ' / ' + MAX_ACTIONS + '，可多选）</span>' +
        '<div class="tc-chosen-row">' + chosenActs.map(function (a) {
          return '<button type="button" class="tc-chosen-chip" data-tc-actremove="' + esc(a.id) + '">' + esc(a.label) + '<i aria-hidden="true">×</i></button>';
        }).join('') + '</div>' +
        actionGroups +
        '<div class="tc-act-grid">' + actionChips + '</div></div>' +
      '<div class="tc-sheet-sec"><span class="tc-sheet-label">2 · 选留言字卡</span>' +
        '<div class="tc-src-tabs">' +
          '<button type="button" data-tc-source="preset"' + (ui.sheetSource === 'preset' ? ' class="on"' : '') + ' aria-label="触碰留言预设 ' + libraryPresetCards().length + ' 张">预设 <em>' + libraryPresetCards().length + '</em></button>' +
          '<button type="button" data-tc-source="custom"' + (ui.sheetSource === 'custom' ? ' class="on"' : '') + ' aria-label="触碰留言自建 ' + libraryCustomCards().length + ' 张">自建 <em>' + libraryCustomCards().length + '</em></button>' +
        '</div>' + cardArea +
      '</div>' +
      '<div class="tc-sheet-foot">' +
        '<span>' + (editRec ? '保存后按新内容重新等 TA 回应' + (otherPendingOutN ? '（另有 ' + otherPendingOutN + ' 份等回应）' : '') : (otherPendingOutN ? '已有 ' + otherPendingOutN + ' 份在等回应，仍可继续提交' : '提交后 TA 会在稍后同意或婉拒')) + '</span>' +
        '<div class="tc-sheet-btns">' +
          '<button type="button" class="tc-btn ghost" data-tc-sheet-close>取消</button>' +
          '<button type="button" class="tc-btn pri" data-tc-submit>' + (editRec ? '保存修改' : '提交申请') + '</button>' +
        '</div>' +
      '</div>';
  }
  function sheetHtml() {
    if (!ui || !ui.sheetOpen) return '';
    return '<div class="tc-sheet-mask"><div class="tc-sheet" role="dialog" aria-modal="true" aria-label="申请触碰" tabindex="-1">' +
      sheetInnerHtml() + '</div></div>';
  }
  function syncModalA11y() {
    if (!appRoot) return;
    const open = !!(ui && (ui.viewer || ui.sheetOpen || ui.live));
    const nodes = [appRoot.querySelector('.tc-main'), appRoot.querySelector('.tc-nav'), document.querySelector('.panel-bar')];
    nodes.forEach(function (el) {
      if (!el) return;
      if (open) {
        if (el.getAttribute('aria-hidden') !== 'true') el.setAttribute('aria-hidden', 'true');
        if ('inert' in el && !el.inert) el.inert = true;
      } else {
        if (el.hasAttribute('aria-hidden')) el.removeAttribute('aria-hidden');
        if ('inert' in el && el.inert) el.inert = false;
      }
    });
  }
  let lastOverlayHtml = null;
  function renderOverlay() {
    const host = appRoot && appRoot.querySelector('#tc-overlay');
    if (!host) { lastOverlayHtml = null; return; }
    const html = liveOverlayHtml() + actionViewerHtml() + sheetHtml();
    if (html !== lastOverlayHtml) {
      host.innerHTML = html;
      lastOverlayHtml = html;
    }
    syncModalA11y();
  }

  function navHtml() {
    const un = badgeCount();
    return '<nav class="tc-nav" aria-label="触碰导航">' +
      '<button type="button" data-tcnav="home"' + (ui.screen === 'home' ? ' class="on"' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-touch"/></svg><span>触碰</span>' +
        (un ? '<b class="tc-nav-dot"></b>' : '') + '</button>' +
      '<button type="button" data-tcnav="cards"' + (ui.screen === 'cards' ? ' class="on"' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-cards"/></svg><span>动作</span></button>' +
      '<button type="button" data-tcnav="records"' + (ui.screen === 'records' ? ' class="on"' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-history"/></svg><span>记录</span></button>' +
      '<button type="button" data-tcnav="settings"' + (ui.screen === 'settings' ? ' class="on"' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-settings"/></svg><span>设置</span></button>' +
    '</nav>';
  }

  function renderApp(opts) {
    if (!appRoot) return;
    let replyFocus = null;
    const ae0 = document.activeElement;
    if (opts && opts.keepReplyFocus && ae0 && ae0.matches && ae0.matches('[data-tc-reply-input]') && appRoot.contains(ae0)) {
      replyFocus = { id: ae0.dataset.tcReplyInput, start: ae0.selectionStart, end: ae0.selectionEnd };
    }
    markRead();
    const oldMain = opts && opts.keepScroll ? appRoot.querySelector('.tc-main') : null;
    const keepTop = oldMain ? oldMain.scrollTop : 0;
    let body;
    if (ui.screen === 'records') body = recordsHtml();
    else if (ui.screen === 'settings') body = settingsHtml();
    else if (ui.screen === 'cards') body = cardsHtml();
    else body = homeHtml();
    appRoot.innerHTML = '<div class="tc-main">' + contactBarHtml('tc-cid') + body + '</div>' + navHtml() + '<div id="tc-overlay"></div>';
    lastOverlayHtml = null;
    if (ui && ui.screen === 'records' && RK.bind) {
      RK.bind(appRoot, {
        state: ui.recState,
        onChange: refreshTouchLists
      });
    }
    if (oldMain) {
      const nextMain = appRoot.querySelector('.tc-main');
      if (nextMain) nextMain.scrollTop = keepTop;
    }
    resizeReplyInputs();
    if (replyFocus) {
      const list = appRoot.querySelectorAll('[data-tc-reply-input]');
      for (let i = 0; i < list.length; i++) {
        if (list[i].dataset.tcReplyInput !== replyFocus.id) continue;
        const el = list[i];
        autosizeReplyInput(el);
        focusNoScroll(el);
        try {
          const len = el.value.length;
          el.setSelectionRange(Math.min(replyFocus.start, len), Math.min(replyFocus.end, len));
        } catch (e) {}
        break;
      }
    }
    renderOverlay();
    updateManualCta();
  }
  function refreshIfVisible() {
    if (dataCid !== activeCid()) return;
    if (!isVisible() || !appRoot || !appRoot.isConnected) return;
    if (ui && (ui.sheetOpen || ui.viewer || ui.live)) return;
    const ae = document.activeElement;
    if (ae && appRoot.contains(ae) && /INPUT|TEXTAREA/.test(ae.tagName)) {
      if (!(ae.matches && ae.matches('[data-tc-reply-input]'))) return;
      if (isReplyTyping()) return;
    }
    renderApp({ keepScroll: true, keepReplyFocus: true });
  }

  function toggleSetting(key) {
    if (key === 'activeOn') {
      DATA.settings.activeOn = !DATA.settings.activeOn;
      if (DATA.settings.activeOn) DATA.state.lastActiveAt = Date.now();
    }
    else if (key === 'cards.preset') DATA.settings.cards.preset = !DATA.settings.cards.preset;
    else if (key === 'cards.custom') DATA.settings.cards.custom = !DATA.settings.cards.custom;
    else return;
    save();
    if (H.toast) H.toast('已保存');
    /* 只在原地更新开关，不整页重绘：重绘会把 .tc-main 滚回顶部、还会打断键盘 */
    if (appRoot) {
      const cs = DATA.settings.cards || { preset: true, custom: true };
      const on = key === 'activeOn' ? !!DATA.settings.activeOn
        : key === 'cards.preset' ? cs.preset !== false : cs.custom !== false;
      const btns = appRoot.querySelectorAll('[data-tc-switch]');
      for (let i = 0; i < btns.length; i++) {
        if (btns[i].dataset.tcSwitch !== key) continue;
        btns[i].classList.toggle('on', on);
        btns[i].setAttribute('aria-checked', on ? 'true' : 'false');
      }
    }
    syncSettingsUi();
  }
  /* 数字输入框改完后原地同步数值与下方说明，不重建整页（保滚动、保焦点、不闪键盘） */
  function syncSettingsUi() {
    if (!appRoot) return;
    const st = DATA.settings;
    const inputs = appRoot.querySelectorAll('[data-tcnum]');
    for (let i = 0; i < inputs.length; i++) {
      const k = inputs[i].dataset.tcnum;
      if (document.activeElement === inputs[i]) continue;
      if (Object.prototype.hasOwnProperty.call(st, k)) inputs[i].value = String(st[k]);
    }
    const units = appRoot.querySelectorAll('[data-tcunit]');
    for (let k = 0; k < units.length; k++) {
      const uk = units[k].dataset.tcunit;
      const u = (window.Y && Y.util && Y.util.timeUnitOf) ? Y.util.timeUnitOf(st[uk]) : 'min';
      if (units[k].value !== u) units[k].value = u;
      syncUnitSeg(units[k]);
    }
    const binds = appRoot.querySelectorAll('[data-tcbind]');
    for (let j = 0; j < binds.length; j++) {
      const k = binds[j].dataset.tcbind;
      if (k === 'replyPctRest') binds[j].textContent = String(100 - Number(st.replyPct));
      else if (k === 'cardTotal') binds[j].textContent = String(poolCards('all').length);
      else if (Object.prototype.hasOwnProperty.call(st, k)) binds[j].textContent = String(st[k]);
    }
  }
  function clearRecords() {
    const targetCid = dataCid || activeCid();
    const go = function () {
      /* 选着确认弹窗时切了联系人：只清弹窗打开那一刻的那位联系人 */
      if (dataCid !== targetCid) {
        withContactData(targetCid, function () {
          DATA.records = [];
          DATA.state.lastActiveAt = Date.now();
          DATA.state.lastManualAt = 0;
          save();
          updateBadge();
        });
        if (H.toast) H.toast('触碰记录已清空');
        return;
      }
      DATA.records = [];
      DATA.state.lastActiveAt = Date.now();
      DATA.state.lastManualAt = 0;
      replyDrafts = {};
      if (ui) {
        ui.stageId = '';
        ui.pendingId = '';
        ui.pendingReply = '';
        ui.recReply = '';
        ui.outOpen = false;
        clearLiveTimers();
        ui.live = null;
        ui.tlState = RK.createState();
        ui.recState = RK.createState();
        ui.tlLimit = 8;
        ui.recLimit = 60;
        ui.recStateKey = '';
        ui.cardFilter = 'all';
        ui.cardGroup = 'all';
      }
      save();
      updateBadge();
      if (H.toast) H.toast('触碰记录已清空');
      renderApp({ keepScroll: true });
    };
    if (H.confirm) {
      H.confirm('清空触碰记录', '会清空所有触碰与申请记录，设置和字卡来源会保留。', '清空')
        .then(function (ok) { if (ok) go(); }, function () {});
    } else go();
  }

  function bindRoot(root) {
    root.addEventListener('click', function (e) {
      const t = e.target;
      if (!t || !t.closest) return;
      let el;
      if ((el = t.closest('[data-tc-cid]'))) {
        if (switchContact(el.dataset.tcCid)) {
          dataCid = activeCid();
          DATA = loadDataFor(dataCid);
          invalidateIdentity();
          invalidateLibCache();
          if (ui && ui.live) { clearLiveTimers(); ui.live = null; }
          ui = freshUI();
          updateBadge();
          scheduleAllTimers();
          renderApp();
        }
        return;
      }
      if (t.matches && t.matches('.tc-live-mask')) { closeLive(); return; }
      if (t.matches && t.matches('.tc-detail-mask')) { closeActionViewer(); return; }
      if (t.matches && t.matches('.tc-sheet-mask')) { closeSheet(); return; }
      if ((el = t.closest('[data-tcnav]'))) {
        forgetOverlayFocus();
        clearLiveTimers();
        ui.sheetOpen = false;
        ui.sheetEditId = '';
        ui.viewer = null;
        ui.live = null;
        ui.screen = el.dataset.tcnav;
        if (ui.screen === 'records') {
          ui.recLimit = 60;
          ui.recStateKey = String(ui.recState.query || '') + '|' + String(ui.recState.from || '') + '|' + String(ui.recState.to || '');
        }
        renderApp();
        return;
      }
      if ((el = t.closest('[data-tc-live-close]'))) { closeLive(); return; }
      if ((el = t.closest('[data-tc-live-next]'))) { liveNextRound(); return; }
      if ((el = t.closest('[data-tc-live-tocards]'))) {
        forgetOverlayFocus();
        clearLiveTimers();
        if (ui) { ui.live = null; ui.screen = 'cards'; }
        renderApp();
        return;
      }
      if ((el = t.closest('[data-tc-live-open]'))) { openLive(); return; }
      if ((el = t.closest('[data-tc-pend-jump]'))) {
        const main = appRoot && appRoot.querySelector('.tc-main');
        const sec = appRoot && appRoot.querySelector('.tc-pend');
        if (main && sec) {
          const top = sec.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop - 8;
          const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          try {
            if (main.scrollTo) main.scrollTo({ top: Math.max(0, top), behavior: calm ? 'auto' : 'smooth' });
            else main.scrollTop = Math.max(0, top);
          } catch (e) { main.scrollTop = Math.max(0, top); }
        }
        return;
      }
      if ((el = t.closest('[data-tc-pend-prev]'))) {
        const list = DATA.records.filter(function (r) { return r.kind === 'request' && r.from === 'contact' && r.status === 'pending'; }).sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
        if (list.length > 1) {
          let i = -1; for (let k = 0; k < list.length; k++) if (list[k].id === ui.pendingId) { i = k; break; }
          if (i < 0) i = 0;
          ui.pendingId = list[(i - 1 + list.length) % list.length].id;
          ui.pendingReply = '';
          renderApp({ keepScroll: true });
        }
        return;
      }
      if ((el = t.closest('[data-tc-pend-next]'))) {
        const list = DATA.records.filter(function (r) { return r.kind === 'request' && r.from === 'contact' && r.status === 'pending'; }).sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
        if (list.length > 1) {
          let i = -1; for (let k = 0; k < list.length; k++) if (list[k].id === ui.pendingId) { i = k; break; }
          if (i < 0) i = 0;
          ui.pendingId = list[(i + 1) % list.length].id;
          ui.pendingReply = '';
          renderApp({ keepScroll: true });
        }
        return;
      }
      if ((el = t.closest('[data-tc-pend-go]'))) {
        ui.pendingId = el.dataset.tcPendGo || '';
        ui.pendingReply = '';
        renderApp({ keepScroll: true });
        return;
      }
      if ((el = t.closest('[data-tc-pend-reply]'))) {
        const id = el.dataset.tcPendReply || '';
        const open = ui.pendingReply !== id;
        ui.pendingReply = open ? id : '';
        renderApp({ keepScroll: true, keepReplyFocus: true });
        if (open) focusReplyInput(id);
        return;
      }
      if ((el = t.closest('[data-tc-out-toggle]'))) {
        ui.outOpen = !ui.outOpen;
        renderApp({ keepScroll: true });
        return;
      }
      if ((el = t.closest('[data-tc-view-close]'))) { closeActionViewer(); return; }
      if ((el = t.closest('[data-tc-sheet-close]'))) { closeSheet(); return; }
      if ((el = t.closest('[data-tc-actview]'))) {
        openActionViewer(el.dataset.tcActview);
        return;
      }
      if ((el = t.closest('[data-tc-editreq]'))) { openSheet(el.dataset.tcEditreq); return; }
      if ((el = t.closest('[data-tc-withdraw]'))) { withdrawRequest(el.dataset.tcWithdraw); return; }
      if ((el = t.closest('[data-tcreq]'))) { openSheet(); return; }
      if ((el = t.closest('[data-tc-current-go]'))) {
        const cur = latestContactTouch();
        forgetOverlayFocus();
        ui.sheetOpen = false;
        ui.viewer = null;
        ui.screen = 'home';
        if (cur) ui.stageId = cur.id;
        renderApp();
        return;
      }
      if ((el = t.closest('[data-tc-touchnow]'))) { contactTouchNow(); return; }
      if ((el = t.closest('[data-tc-tl-more]'))) {
        ui.tlLimit = Math.max(8, Number(ui.tlLimit) || 8) + 8;
        renderApp({ keepScroll: true });
        return;
      }
      if ((el = t.closest('[data-tc-rec-more]'))) {
        ui.recLimit = Math.max(60, Number(ui.recLimit) || 60) + 60;
        renderApp({ keepScroll: true });
        return;
      }
      if ((el = t.closest('[data-tc-goto]'))) {
        forgetOverlayFocus();
        ui.sheetOpen = false;
        ui.sheetEditId = '';
        ui.viewer = null;
        ui.screen = el.dataset.tcGoto;
        renderApp();
        return;
      }
      if ((el = t.closest('[data-tc-stage]'))) {
        const touches = contactTouchList();
        if (touches.length) {
          let idx = -1;
          for (let i = 0; i < touches.length; i++) if (touches[i].id === ui.stageId) { idx = i; break; }
          if (idx < 0) idx = 0;
          const next = el.dataset.tcStage === 'older' ? idx + 1 : idx - 1;
          if (next >= 0 && next < touches.length) {
            ui.stageId = touches[next].id;
            renderApp({ keepScroll: true });
          }
        }
        return;
      }
      if ((el = t.closest('[data-tc-stage-pick]'))) {
        ui.stageId = el.dataset.tcStagePick;
        renderApp({ keepScroll: true });
        return;
      }
      if ((el = t.closest('[data-tc-card-filter]'))) {
        ui.cardFilter = el.dataset.tcCardFilter;
        renderApp({ keepScroll: true });
        return;
      }
      if ((el = t.closest('[data-tc-card-group]'))) {
        ui.cardGroup = el.dataset.tcCardGroup || 'all';
        renderApp({ keepScroll: true });
        return;
      }
      if ((el = t.closest('[data-tc-card-reset]'))) {
        ui.cardFilter = 'all';
        ui.cardGroup = 'all';
        renderApp({ keepScroll: true });
        return;
      }
      if ((el = t.closest('[data-tc-actgroup]'))) {
        ui.sheetActGroup = el.dataset.tcActgroup || 'all';
        refreshSheet();
        return;
      }
      if ((el = t.closest('[data-tc-action]'))) {
        toggleSheetAction(el.dataset.tcAction);
        refreshSheet();
        return;
      }
      if ((el = t.closest('[data-tc-actremove]'))) {
        toggleSheetAction(el.dataset.tcActremove);
        refreshSheet();
        return;
      }
      if ((el = t.closest('[data-tc-source]'))) {
        const s = el.dataset.tcSource === 'custom' ? 'custom' : 'preset';
        if (ui.sheetSource !== s) {
          ui.sheetSource = s;
          ui.sheetCard = '';
          resetBatch(ui.sheetSource, true);
          refreshSheet();
        }
        return;
      }
      if ((el = t.closest('[data-tc-shuffle]'))) {
        resetBatch(ui.sheetSource, true);
        refreshSheet();
        return;
      }
      if ((el = t.closest('[data-tc-viewall]'))) {
        ui.sheetAll = !ui.sheetAll;
        refreshSheet();
        return;
      }
      if ((el = t.closest('[data-tc-card-text]'))) {
        ui.sheetCard = el.dataset.tcCardText;
        refreshSheet();
        return;
      }
      if ((el = t.closest('[data-tc-submit]'))) { submitRequest(); return; }
      if ((el = t.closest('[data-tc-rec-reply]'))) {
        const id = el.dataset.tcRecReply || '';
        const willOpen = !(ui && ui.recReply === id);
        ui.recReply = willOpen ? id : '';
        renderApp({ keepScroll: true, keepReplyFocus: true });
        if (willOpen) focusReplyInput(id);
        return;
      }
      if ((el = t.closest('[data-tc-reply-send]'))) { sendCardReply(el.dataset.tcReplySend); return; }
      if ((el = t.closest('[data-tc-accept]'))) { decideIncoming(el.dataset.tcAccept, 'accepted'); return; }
      if ((el = t.closest('[data-tc-reject]'))) { decideIncoming(el.dataset.tcReject, 'rejected'); return; }
      if ((el = t.closest('[data-tc-filter]'))) {
        ui.filter = el.dataset.tcFilter;
        ui.recLimit = 60;
        ui.recStateKey = String(ui.recState.query || '') + '|' + String(ui.recState.from || '') + '|' + String(ui.recState.to || '');
        renderApp();
        return;
      }
      if ((el = t.closest('[data-tc-switch]'))) { toggleSetting(el.dataset.tcSwitch); return; }
      if ((el = t.closest('[data-tc-clear]'))) { clearRecords(); return; }
      if ((el = t.closest('[data-tc-mig-msg]'))) {
        const list = legacyMsgCards();
        if (!list.length) { if (H.toast) H.toast('没有可迁移的旧留言字卡'); return; }
        const migCid = materialId();
        const doMig = function () {
          const M = Y.materials;
          if (!M || typeof M.addTextBatch !== 'function') return;
          const batch = list.map(function (x) { return { path: TOUCH_MSG_PATH, item: x.item }; });
          const wr = M.addTextBatch(migCid, batch);
          invalidateLibCache();
          if (wr && !wr.saved) {
            if (H.toast) H.toast('导入没有保存，请稍后再试');
          } else if (H.toast) {
            H.toast(wr && wr.added ? ('已导入 ' + wr.added + ' 张到「触碰留言」') : '没有可导入的旧留言字卡');
          }
          renderApp({ keepScroll: true });
        };
        if (H.confirm) {
          H.confirm('迁移旧留言字卡', '会把其它分类里自行添加的 ' + list.length + ' 张文字卡复制到字卡库「触碰留言」分类，原卡保留。', '导入')
            .then(function (ok) { if (ok) doMig(); }, function () {});
        } else doMig();
        return;
      }
    });
    root.addEventListener('input', function (e) {
      if (!e.target) return;
      if (e.target.matches && e.target.matches('[data-tc-reply-input]')) {
        const rid = e.target.dataset.tcReplyInput;
        replyActiveAt = Date.now();
        if (rid) replyDrafts[rid] = e.target.value;
        autosizeReplyInput(e.target);
        return;
      }
    });
    root.addEventListener('change', function (e) {
      const usel = e.target && e.target.closest ? e.target.closest('[data-tcunit]') : null;
      if (usel) {
        const uk = usel.dataset.tcunit;
        const field = uk.replace(/Unit$/, '');
        const next = (window.Y && Y.util && Y.util.timeUnitOf) ? Y.util.timeUnitOf(usel.value) : 'min';
        const oldUnit = (window.Y && Y.util && Y.util.timeUnitOf) ? Y.util.timeUnitOf(DATA.settings[uk]) : 'min';
        if (next !== oldUnit) {
          const allowZero = field === 'manualCool';
          DATA.settings[field] = (window.Y && Y.util && Y.util.timeConvert)
            ? Y.util.timeConvert(DATA.settings[field], oldUnit, next, allowZero)
            : DATA.settings[field];
          DATA.settings[uk] = next;
          save();
          if (H.toast) H.toast('已保存');
        }
        syncSettingsUi();
        updateManualCta();
        return;
      }
      const el = e.target && e.target.closest ? e.target.closest('[data-tcnum]') : null;
      if (!el) return;
      const key = el.dataset.tcnum;
      const def = defaults().settings[key];
      let v = Number(String(el.value || '').trim());
      if (!isFinite(v)) v = def;
      if (key === 'activeCool') v = (window.Y && Y.util && Y.util.timeNorm) ? Y.util.timeNorm(el.value, DATA.settings.activeCoolUnit, 30, 'min') : Math.round(clampNum(v, 30, 1, 1440));
      else if (key === 'manualCool') v = (window.Y && Y.util && Y.util.timeNorm) ? Y.util.timeNorm(el.value, DATA.settings.manualCoolUnit, 1, 'min', true) : Math.round(clampNum(v, 1, 0, 1440));
      else if (key === 'reqMin' || key === 'reqMax' || key === 'touchMin' || key === 'touchMax') v = Math.round(clampNum(v, def || 1, 1, MAX_ACTIONS));
      else v = Math.round(clampNum(v, def == null ? 75 : def, 0, 100));
      DATA.settings[key] = v;
      if (key === 'reqMin' && DATA.settings.reqMax < v) DATA.settings.reqMax = v;
      if (key === 'reqMax' && DATA.settings.reqMin > v) DATA.settings.reqMin = v;
      if (key === 'touchMin' && DATA.settings.touchMax < v) DATA.settings.touchMax = v;
      if (key === 'touchMax' && DATA.settings.touchMin > v) DATA.settings.touchMin = v;
      el.value = String(v);
      save();
      if (H.toast) H.toast('已保存');
      syncSettingsUi();
    });
    root.addEventListener('compositionstart', function (e) {
      if (e.target && e.target.matches && e.target.matches('[data-tc-reply-input]')) {
        replyComposing = true;
        replyActiveAt = Date.now();
      }
    });
    root.addEventListener('compositionend', function (e) {
      if (!(e.target && e.target.matches && e.target.matches('[data-tc-reply-input]'))) return;
      replyComposing = false;
      replyActiveAt = Date.now();
      /* 留言卡回复框绝不因上屏重绘整页：只留草稿与自适应高度，
         否则 iOS Safari 上每上一个字页面就跳一下 */
    });
    root.addEventListener('focusout', function (e) {
      if (e.target && e.target.matches && e.target.matches('[data-tc-reply-input]')) {
        replyComposing = false;
        replyActiveAt = 0;
      }
    });
    root.addEventListener('keydown', function (e) {
      if (!ui) return;
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && e.target && e.target.matches && e.target.matches('[data-tc-reply-input]')) {
        e.preventDefault();
        sendCardReply(e.target.dataset.tcReplyInput);
        return;
      }
      if (e.key === 'Tab' && (ui.viewer || ui.sheetOpen || ui.live)) {
        const host = appRoot && appRoot.querySelector('#tc-overlay');
        const modal = host && host.querySelector(ui.live ? '.tc-live-view' : (ui.viewer ? '.tc-actview' : '.tc-sheet'));
        if (modal) {
          const nodes = Array.prototype.filter.call(
            modal.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'),
            function (el) { return el.offsetParent !== null || el === document.activeElement; }
          );
          if (!nodes.length) { e.preventDefault(); return; }
          const first = nodes[0], last = nodes[nodes.length - 1];
          const active = document.activeElement;
          if (!modal.contains(active)) { e.preventDefault(); first.focus(); return; }
          if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); return; }
          if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); return; }
        }
      }
      if (e.key !== 'Escape') return;
      if (ui.live) { e.preventDefault(); e.stopPropagation(); closeLive(); }
      else if (ui.viewer) { e.preventDefault(); e.stopPropagation(); closeActionViewer(); }
      else if (ui.sheetOpen) { e.preventDefault(); e.stopPropagation(); closeSheet(); }
    });
  }

  /* ---------------- 打开 / 记录跳转 ---------------- */
  function openRecord(id) {
    ensureData();
    if (H.current !== 'touch' || !H.panel || H.panel.hidden) H.openApp('touch');
    if (!ui) ui = freshUI();
    forgetOverlayFocus();
    clearLiveTimers();
    ui.sheetOpen = false;
    ui.viewer = null;
    ui.live = null;
    ui.filter = 'all';
    const rec = id ? DATA.records.filter(function (r) { return r.id === String(id); })[0] : null;
    if (rec && rec.from === 'contact' && (rec.kind === 'touch' || (rec.kind === 'request' && rec.status === 'accepted'))) {
      ui.screen = 'home';
      ui.stageId = rec.id;
      renderApp();
      return;
    }
    if (rec && rec.kind === 'request' && rec.from === 'contact' && rec.status === 'pending') {
      ui.screen = 'home';
      ui.pendingId = rec.id;
      ui.pendingReply = '';
      renderApp();
      setTimeout(function () {
        if (!appRoot) return;
        const cards = appRoot.querySelectorAll('[data-tc-pending]');
        for (let i = 0; i < cards.length; i++) {
          if (cards[i].dataset.tcPending === String(id)) {
            try { cards[i].scrollIntoView({ block: 'center' }); } catch (e) {}
            break;
          }
        }
      }, 80);
      return;
    }
    ui.screen = 'records';
    renderApp();
    if (id) {
      setTimeout(function () {
        if (!appRoot) return;
        const list = appRoot.querySelectorAll('[data-rec-id]');
        for (let i = 0; i < list.length; i++) {
          if (list[i].dataset.recId === String(id)) {
            try { list[i].scrollIntoView({ block: 'center' }); } catch (e) {}
            break;
          }
        }
      }, 80);
    }
  }

  function build(el) {
    dataCid = activeCid();
    DATA = loadDataFor(dataCid);
    invalidateIdentity();
    invalidateLibCache();
    el.innerHTML = '<div class="pg-touch tc-touch-app" id="tc-root"></div>';
    appRoot = el.querySelector('#tc-root');
    ui = freshUI();
    bindRoot(appRoot);
    renderApp();
    updateBadge();
    setTimeout(tickAllContacts, 420);
  }
  H.register('touch', { title: '触碰', build: build });

  window.YanioTouch = {
    open: function () { H.openApp('touch'); },
    openRecord: openRecord,
    openFromNotice: function (id) { openRecord(id); },
    data: function () { return ensureData(); },
    pool: function (source) { ensureData(); return poolCards(source || 'all'); },
    quickActions: function (cid) {
      if (appOff('touch')) return [];
      const cidArg = String(cid || activeCid() || 'ta');
      return withContactData(cidArg, function () {
        return enabledActions().map(function (a) {
          return { id: a.id, label: a.label, group: a.group || actionGroupOf(a.id) };
        });
      });
    },
    quickRecord: function (cid, actIds, note, box) {
      if (appOff('touch')) return false;
      const cidArg = String(cid || activeCid() || 'ta');
      const qbox = validQuickBox(box);
      let out = null;
      const ok = withContactData(cidArg, function () {
        const list = (Array.isArray(actIds) ? actIds : []).slice(0, MAX_ACTIONS).map(function (id) {
          return actionOf(canonicalActionId(id) || id);
        }).filter(Boolean);
        if (!list.length) return false;
        const snaps = actionSnapshots(list);
        const now = Date.now();
        const due = now + rint(3500, 7000);
        const rec = {
          id: uid('tc'), kind: 'request', from: 'user',
          action: list[0].id, actions: list.map(function (a) { return a.id; }),
          card: String(note == null ? '' : note).trim().slice(0, 180),
          cardSource: 'preset', status: 'pending', at: now, decidedAt: 0, due: due,
          read: true, reply: ''
        };
        if (snaps) rec.actionSnaps = snaps;
        if (qbox) rec.viaBox = qbox;
        quickRecordIds[rec.id] = 1;
        DATA.records.unshift(rec);
        trimRecords();
        save();
        out = { id: rec.id, cid: cidArg, due: due };
        return true;
      });
      if (!ok || !out) return false;
      updateBadge();
      try { if (dataCid === activeCid() && appRoot && appRoot.isConnected) renderApp({ keepScroll: true }); } catch (e) {}
      const waitCid = cidArg;
      const wait = Math.max(200, Math.min(30000, out.due - Date.now() + 120));
      setTimeout(function () { processDecisionsFor(waitCid); }, wait);
      return out;
    },
    /* 取回聊天页快捷触碰的结果；到点仍未判定则在这里直接判定（同意 / 婉拒按触碰设置的概率） */
    quickResolve: function (cid, id) {
      if (appOff('touch')) return null;
      const cidArg = String(cid || activeCid() || 'ta');
      const recId = String(id || '');
      let out = null;
      const changed = withContactData(cidArg, function () {
        const rec = DATA.records.filter(function (r) { return r.id === recId; })[0];
        if (!rec) return false;
        let ch = false;
        let justDecided = false;
        if (rec.kind === 'request' && rec.from === 'user' && rec.status === 'pending') {
          const now = Date.now();
          let due = Number(rec.due) || 0;
          if (!due) {
            rec.due = now + rint(2500, 5500);
            due = rec.due;
            ch = true;
          }
          if (now >= due - 80) {
            const ok = Math.random() * 100 < clampNum(DATA.settings.acceptPct, 75, 0, 100);
            rec.status = ok ? 'accepted' : 'rejected';
            rec.decidedAt = now;
            rec.reply = pick(ok ? ACCEPT_REPLIES : REJECT_REPLIES);
            ch = true;
            justDecided = true;
          }
        }
        if (ch) {
          save();
          if (rec.status !== 'pending') delete quickRecordIds[rec.id];
        }
        out = { id: rec.id, status: rec.status, reply: rec.reply || '', accepted: rec.status === 'accepted' };
        if (justDecided) {
          if (rec.viaBox) deliverQuickOutcome(cidArg, rec);
          else notifyDecision(rec);
        }
        return ch;
      });
      if (changed) {
        updateBadge();
        refreshIfVisible();
      }
      return out;
    },
    /* 聊天框没发出去 / 该框关了自动回复时，把触碰申请结果按触碰应用自己的通知提醒一次 */
    quickNotify: function (cid, id) {
      if (appOff('touch')) return false;
      const cidArg = String(cid || activeCid() || 'ta');
      const recId = String(id || '');
      return withContactData(cidArg, function () {
        const rec = DATA.records.filter(function (r) { return r.id === recId; })[0];
        if (!rec) return false;
        if (rec.kind === 'request' && rec.from === 'user' && (rec.status === 'accepted' || rec.status === 'rejected')) {
          notifyDecision(rec);
          return true;
        }
        return false;
      });
    },
    /* 快捷触碰消息没发出去时撤回刚建的待回应申请，不留下一条永远等回应 / 静默判定的记录 */
    quickCancel: function (cid, id) {
      if (appOff('touch')) return false;
      const cidArg = String(cid || activeCid() || 'ta');
      const recId = String(id || '');
      let ok = false;
      withContactData(cidArg, function () {
        const before = DATA.records.length;
        DATA.records = DATA.records.filter(function (r) { return r.id !== recId; });
        if (DATA.records.length !== before) {
          delete quickRecordIds[recId];
          save();
          ok = true;
        }
      });
      if (ok) updateBadge();
      return ok;
    },
    /* TA 同意后反撩：用当前开启的动作生成一条联系人触碰记录，并把动作标签返回给聊天框 */
    quickBackTouch: function (cid, note) {
      if (appOff('touch')) return null;
      const cidArg = String(cid || activeCid() || 'ta');
      const out = withContactData(cidArg, function () { return backTouchInData(note); });
      if (!out) return null;
      updateBadge();
      try { if (dataCid === activeCid() && appRoot && appRoot.isConnected) renderApp({ keepScroll: true }); } catch (e) {}
      return out;
    },
    checkActive: function () {
      ensureData();
      const changed = activeTick();
      if (changed) refreshIfVisible();
      return changed;
    }
  };

  /* 面板关闭或切去别的应用时，把触碰弹层加在共享返回栏上的 inert 清掉 */
  function resetPanelA11y() {
    forgetOverlayFocus();
    clearLiveTimers();
    if (ui) { ui.sheetOpen = false; ui.viewer = null; ui.live = null; }
    const bar = document.querySelector('.panel-bar');
    if (bar) {
      bar.removeAttribute('aria-hidden');
      if ('inert' in bar) bar.inert = false;
    }
    const main = appRoot && appRoot.isConnected ? appRoot : null;
    if (main) {
      [main.querySelector('.tc-main'), main.querySelector('.tc-nav')].forEach(function (el) {
        if (!el) return;
        el.removeAttribute('aria-hidden');
        if ('inert' in el) el.inert = false;
      });
    }
  }
  /* ---------------- 启动 ---------------- */
  function boot() {
    try { patchNotifyRoute(); } catch (e) {}
    setTimeout(function () { try { patchNotifyRoute(); } catch (e) {} }, 300);
    window.addEventListener('yanio:panel-close', resetPanelA11y);
    window.addEventListener('yanio:quick-app-close', function (e) {
      if (e && e.detail && e.detail.app === 'touch') resetPanelA11y();
    });
    try {
      const pbody = document.getElementById('panel-body');
      if (pbody && window.MutationObserver) {
        new MutationObserver(function () {
          if (appRoot && !appRoot.isConnected) resetPanelA11y();
        }).observe(pbody, { childList: true });
      }
    } catch (e) {}
    updateBadge();
    scheduleAllTimers();
    setTimeout(tickAllContacts, 2400);
    /* 主循环：可见时 12 秒补算一次；隐藏时降为 30 秒（仍保留后台主动触碰与补算） */
    setInterval(function () { if (!document.hidden) tickAllContacts(); }, 12000);
    setInterval(function () { if (document.hidden) tickAllContacts(); }, 30000);
    setInterval(function () { if (!document.hidden) updateBadge(); }, 5000);
    /* 冷却倒计时只更新当前可见的按钮文案，面板不可见 / 页面隐藏时完全不跑 */
    /* 旧 iOS / 低配 + 流畅模式：冷却文案降到 2 秒刷新一次 */
    setInterval(function () { if (isVisible()) updateManualCta(); }, document.documentElement.classList.contains('perf-lite') ? 2000 : 1000);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      updateBadge();
      if (isVisible()) updateManualCta();
    });
    window.addEventListener('yanio-materials-updated', invalidateLibCache);
    window.addEventListener('yanio-material-ready', invalidateLibCache);
    ['yanio:identity', 'yanio-media-ready', 'yanio-chat-hydrated'].forEach(function (name) {
      window.addEventListener(name, function () {
        refreshIdentityIfChanged();
      });
    });
    window.addEventListener('storage', function (e) {
      if (!e || !e.key) return;
      if (e.key === 'yanio.contacts.v1') {
        dataCid = activeCid();
        DATA = loadDataFor(dataCid);
        invalidateIdentity();
        invalidateLibCache();
        if (ui && ui.live) { clearLiveTimers(); ui.live = null; }
        ui = freshUI();
        updateBadge();
        scheduleAllTimers();
        refreshIfVisible();
        return;
      }
      if (e.key !== KEY) {
        if (e.key.indexOf('yanio.materials.v1.') === 0) {
          invalidateLibCache();
          try { if (Y.materials && Y.materials.invalidate) Y.materials.invalidate(); } catch (err) {}
          refreshIfVisible();
        } else if (e.key === 'yanio.chat.v1' || e.key === 'yanio.chat.style.v1' || e.key === 'yanio.x.ui.v1') {
          refreshIdentityIfChanged();
        }
        return;
      }
      if (!e.newValue) return;
      try {
        dataCid = activeCid();
        DATA = loadDataFor(dataCid);
        updateBadge();
        scheduleAllTimers();
        refreshIfVisible();
      } catch (err) {}
    });
    window.addEventListener('yanio:contact-switched', function () {
      dataCid = activeCid();
      DATA = loadDataFor(dataCid);
      invalidateIdentity();
      invalidateLibCache();
      if (ui && ui.live) { clearLiveTimers(); ui.live = null; }
      ui = freshUI();
      updateBadge();
      scheduleAllTimers();
      refreshIfVisible();
    });
    window.addEventListener('focus', function () {
      tickAllContacts();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      tickAllContacts();
    });
  }
  /* 低配 + 流畅模式：先让首屏出来，触碰存档解析 / 角标 / 后台补算推迟到空闲时段；
     期间点开触碰或外部接口会立即按需解析。高配 / 关闭流畅模式保持原启动节奏。 */
  try {
    if (document.documentElement.classList.contains('perf-lite') || window.__yanioPerfLite === true) {
      setTimeout(function () { try { boot(); } catch (e) {} }, 1500);
    } else boot();
  } catch (e) { boot(); }
})();
