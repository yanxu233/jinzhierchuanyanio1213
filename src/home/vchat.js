/* yanio · 桌面第一页：vchat
   原生微信视觉的本地聊天小应用：微信 / 通讯录 / 发现 / 我 四栏 + 聊天详情 + 朋友圈。
   支持文字 / 表情 / 图片 / 微信红包 / 转账 / 礼物 / 亲属卡，亲属卡消费会生成微信支付扣款凭证。
   联系人与头像只读桌面通讯录（Y.contacts），不内置任何示例联系人；应用名 vchat，不使用微信 logo。
   会话 / 动态 / 资料 / 亲属卡 / 扣款凭证独立存 yanio.vchat.v1，不读写站内聊天。 */
(function () {
  'use strict';
  const H = (typeof window !== 'undefined' && window.Home) || null;
  const esc = H && typeof H.esc === 'function' ? H.esc : function (v) { return String(v == null ? '' : v); };
  const KEY = 'yanio.vchat.v1';
  const VERSION = 4;
  function appOff(id) {
    try { return !!(window.Home && typeof window.Home.appInstalled === 'function' && !window.Home.appInstalled(id)); } catch (e) { return false; }
  }

  /* ---------------- 小图标（内联 SVG，统一描边） ---------------- */
  const ICO = {
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5"/></svg>',
    dots: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.6 12h.01M12 12h.01M18.4 12h.01" stroke-width="2.8"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M15.6 15.6 20 20"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M12 8.2v7.6M8.2 12h7.6"/></svg>',
    plusSmall: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke-width="2"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    smile: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2c.8 1.4 2 2.1 3.5 2.1s2.7-.7 3.5-2.1"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.4"/></svg>',
    image: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.8" y="5" width="16.4" height="14" rx="2.6"/><circle cx="8.7" cy="9.7" r="1.3"/><path d="M5.2 17l4.6-4.5 3.1 3 2.4-2.3 4 3.8"/></svg>',
    camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.8h3.6L9 5.5h6l1.4 2.3H20v11.2H4z"/><circle cx="12" cy="13.2" r="3.2"/></svg>',
    video: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.2" y="6.5" width="12.2" height="11" rx="3"/><path d="M15.4 10.6 20.8 7.6v8.8l-5.4-3z"/></svg>',
    moments: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.4v4.8l3.1 1.8"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.2l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 9.9l5.4-.8z"/></svg>',
    starFill: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.2l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 9.9l5.4-.8z"/></svg>',
    settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3.2v2.2M12 18.6v2.2M3.2 12h2.2M18.6 12h2.2M5.8 5.8l1.5 1.5M16.7 16.7l1.5 1.5M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5"/></svg>',
    pay: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M8.2 12.4l2.6 2.6 5-5.4"/></svg>',
    payBig: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 8.2c0-1.2 1-2.2 2.2-2.2h10.6c1.2 0 2.2 1 2.2 2.2v7.6c0 1.2-1 2.2-2.2 2.2H6.7c-1.2 0-2.2-1-2.2-2.2z"/><path d="M4.5 10h15"/><path d="M8 14.3h3.4"/></svg>',
    works: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5 4.5 8.8 12 13l7.5-4.2z"/><path d="M5.5 12.6 12 16.3l6.5-3.7"/><path d="M5.5 16 12 19.7l6.5-3.7"/></svg>',
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 8.5h13l1.2 10.8H4.3z"/><path d="M9 9V7.2a3 3 0 0 1 6 0V9"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19.2S4.6 14.7 4.6 9.6a3.7 3.7 0 0 1 6.6-2.2L12 8.3l.8-.9a3.7 3.7 0 0 1 6.6 2.2c0 5.1-7.4 9.6-7.4 9.6z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 7.5h13M9.2 7.5V5.8h5.6v1.7M7.5 7.5l.8 11h7.4l.8-11"/></svg>',
    status: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8l7 3.8v8.8l-7 3.8-7-3.8V7.6z"/><path d="M5.2 7.8 12 11.6l6.8-3.8M12 11.6v8.4"/></svg>',
    gift: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.2" y="9.2" width="15.6" height="10.6" rx="1.8"/><path d="M3.4 9.2h17.2M12 9.2v10.6"/><path d="M12 9.2C10.2 6 8.8 4.8 7.5 5.5 6.2 6.2 7.4 8.4 12 9.2zM12 9.2c1.8-3.2 3.2-4.4 4.5-3.7 1.3.7.1 2.9-4.5 3.7z"/></svg>',
    transfer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8.5h9.4l-2.6-2.6M17 15.5H7.6l2.6 2.6"/></svg>',
    packet: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.2" y="3.5" width="11.6" height="17" rx="2.2"/><path d="M6.4 7.2c2.2 1.5 3.8 2.2 5.6 2.2s3.4-.7 5.6-2.2"/><circle cx="12" cy="10.8" r="2.4"/></svg>',
    familyCard: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="6" width="17" height="12" rx="2.4"/><path d="M3.5 10h17"/><path d="M7 14.2h4"/></svg>',
    voice: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.8 13.4v-2.8M11.2 15V9M13.6 14v-4M16 13.2v-2.4" stroke-width="1.9"/></svg>',
    wave: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h1.1M8.5 9.2v5.6M12 6.6v10.8M15.5 9.2v5.6M19 11v2"/></svg>',
    keyboard: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.2" y="6.4" width="17.6" height="11.2" rx="2.4"/><path d="M7 10.2h.01M10.3 10.2h.01M13.7 10.2h.01M17 10.2h.01M8.2 14h7.6" stroke-width="1.9"/></svg>',
    file: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.8h7.2l3.8 3.8v12.6H6.5z"/><path d="M13.5 3.8v4h4"/><path d="M9.2 12.2h5.6M9.2 15.4h5.6"/></svg>',
    music: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 17.4V6.8l8.2-2v10.6"/><ellipse cx="7.4" cy="17.6" rx="2.4" ry="1.9"/><ellipse cx="15.6" cy="15.4" rx="2.4" ry="1.9"/></svg>',
    snow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4v17.2M4.6 7.6l14.8 8.8M19.4 7.6 4.6 16.4"/><path d="m9.6 5.2 2.4 1.9 2.4-1.9M9.6 18.8l2.4-1.9 2.4 1.9"/></svg>',
    wenxin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.2h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6.4l-4.6 3.2v-3.2H5a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z"/><path d="M10.3 9.7a2 2 0 1 1 2.9 1.8c-.8.4-1.2.9-1.2 1.7"/><circle cx="12" cy="15.4" r=".8" fill="currentColor" stroke="none"/></svg>',
    touch: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 11.2V5.6a1.6 1.6 0 0 1 3.2 0v4.6"/><path d="M12.4 9.8a1.5 1.5 0 0 1 3 0v1.6"/><path d="M15.4 11a1.5 1.5 0 0 1 3 0v3.2c0 3.8-2.4 6.2-5.8 6.2h-1.2c-2 0-3.5-1-4.7-2.8l-2.5-4.2a1.5 1.5 0 0 1 2.5-1.7l1.9 2"/></svg>',
    poke: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 11V5.8a1.5 1.5 0 0 1 3 0V10"/><path d="M12.2 9.8a1.4 1.4 0 0 1 2.8 0v1.4"/><path d="M15 11a1.4 1.4 0 0 1 2.8 0v2.8c0 3.6-2.2 5.8-5.6 5.8h-1.1c-1.9 0-3.4-.9-4.5-2.6l-2.4-3.9a1.5 1.5 0 0 1 2.4-1.7l1.6 1.5"/></svg>',
    face: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="M9 10.1h.01M15 10.1h.01" stroke-width="2.2"/><path d="M8.8 14.2c.9 1.2 2 1.8 3.2 1.8s2.3-.6 3.2-1.8"/></svg>',
    dice: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.2" y="4.2" width="15.6" height="15.6" rx="4"/><circle cx="9" cy="9" r="1.25" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none"/><circle cx="15" cy="15" r="1.25" fill="currentColor" stroke="none"/></svg>',
    cube: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6 4.6 7.6v8.8L12 20.4l7.4-4V7.6z"/><path d="M4.8 7.8 12 11.8l7.2-4M12 11.8v8.4"/></svg>',
    friends: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="8.2" r="3"/><path d="M4.6 19c.4-3.2 2.3-5 5.4-5 2.2 0 3.8.8 4.8 2.4"/><path d="M18.4 7.2v5.2M15.8 9.8H21"/></svg>',
    group: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.4" r="2.8"/><circle cx="16.6" cy="9.4" r="2.2"/><path d="M4.2 19c.4-3.2 2.2-5 4.8-5s4.4 1.8 4.8 5M14.8 19c.2-2.5 1.5-4 3.8-4 1.4 0 2.5.6 3.2 1.8"/></svg>',
    tag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 5.2h7.6l8 8-6.6 6.6-8-8z"/><circle cx="8.6" cy="9.4" r="1.1"/></svg>',
    official: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.2h5.2c1 0 1.8.8 1.8 1.8v12.2H6.8A1.8 1.8 0 0 1 5 17.4z"/><path d="M19 5.2h-5.2c-1 0-1.8.8-1.8 1.8v12.2h5.2c1 0 1.8-.8 1.8-1.8z"/></svg>',
    service: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8 6.2 10 12 16.2 17.8 10z"/><path d="M12 16.2v4"/></svg>',
    comment: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.2A2.2 2.2 0 0 1 6.7 4h10.6a2.2 2.2 0 0 1 2.2 2.2v7.2a2.2 2.2 0 0 1-2.2 2.2h-4.6L8.4 19.4v-3.8H6.7a2.2 2.2 0 0 1-2.2-2.2z"/></svg>',
    chatTab: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 4.5c-3.1 0-5.6 2.1-5.6 4.7 0 1.2.5 2.2 1.3 3l-.7 2.3 2.6-.9c.8.3 1.6.4 2.4.4 3.1 0 5.6-2.1 5.6-4.8S12.3 4.5 9.2 4.5z"/><path d="M15.1 8.9c2.7.2 4.9 2.1 4.9 4.5 0 1-.4 1.9-1.1 2.7l.8 2.3-2.7-.9c-.7.2-1.4.3-2.1.3-2.4 0-4.4-1.2-5-3"/></svg>',
    contactsTab: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3"/><path d="M3.8 19.5c.5-3.2 2.6-5 5.2-5s4.7 1.8 5.2 5"/><circle cx="17" cy="9.8" r="2.2"/><path d="M16.2 14.9c2.2.2 3.7 1.6 4.3 4.2"/></svg>',
    meTab: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.4"/><path d="M5 20c.7-3.8 3.3-6 7-6s6.3 2.2 7 6"/></svg>'
  };

  /* 底栏激活态：微信式实心图标 */
  const TAB_FILL = {
    chats: '<svg viewBox="0 0 24 24" aria-hidden="true" class="vc-fill-svg"><path d="M9.3 4.4c-3.2 0-5.8 2.1-5.8 4.8 0 1.3.6 2.4 1.6 3.3l-.8 2.5 2.9-1.1c.6.1 1.3.2 2.1.2 3.2 0 5.8-2.2 5.8-4.9S12.5 4.4 9.3 4.4z"/><path class="vc-fill-gap" d="M15.8 10.4c-2.5 0-4.5 1.8-4.5 4.1 0 1.1.5 2 1.3 2.7l-.6 2.1 2.4-.9c.4.1.9.1 1.4.1 2.5 0 4.5-1.8 4.5-4s-2-4.1-4.5-4.1z"/></svg>',
    contacts: '<svg viewBox="0 0 24 24" aria-hidden="true" class="vc-fill-svg"><path d="M9 5.2a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4zM3.6 19.6c.3-3.4 2.4-5.6 5.4-5.6s5.1 2.2 5.4 5.6z"/><path d="M16.8 8.4a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8zM14.4 14.6c.7-.4 1.5-.6 2.4-.6 2.2 0 3.7 1.6 4.1 4.3z"/></svg>',
    moments: '<svg viewBox="0 0 24 24" aria-hidden="true" class="vc-fill-svg"><rect x="3.2" y="4.8" width="17.6" height="14.4" rx="3.2"/><circle class="vc-fill-cut" cx="8.7" cy="9.6" r="1.6"/><path class="vc-fill-cut" d="M5.1 17.5l4.7-4.6 3.1 3 2.4-2.3 4 3.8z"/></svg>',
    me: '<svg viewBox="0 0 24 24" aria-hidden="true" class="vc-fill-svg"><circle cx="12" cy="8.4" r="3.6"/><path d="M4.8 20c.6-4 3.2-6.2 7.2-6.2s6.6 2.2 7.2 6.2z"/></svg>'
  };

  const EMOJI_GROUPS = [
    { id: 'smile', label: '表情', icon: '😊', list: [
      '😀', '😄', '😁', '😂', '🤣', '😊', '😍', '🥰',
      '😘', '😎', '🤔', '😅', '🥹', '😭', '😡', '🙃',
      '🥺', '😴', '🤗', '😇'
    ] },
    { id: 'gesture', label: '手势', icon: '👍', list: ['👍', '👌', '🙏', '👏', '🫶'] },
    { id: 'heart', label: '爱心', icon: '❤️', list: ['❤️', '💔', '✨', '🎉'] },
    { id: 'life', label: '生活', icon: '🍰', list: ['🌙', '☀️', '🌸', '🍰', '☕', '🍜', '🔥', '💤'] },
    { id: 'animal', label: '动物', icon: '🐱', list: ['🐱', '🐶', '🌿'] }
  ];
  const EMOJIS = EMOJI_GROUPS.reduce(function (all, g) { return all.concat(g.list); }, []);

  const BLESSINGS = [
    '恭喜发财', '万事顺意', '平安喜乐', '天天开心', '好运连连', '一切都好'
  ];

  /* 微信式「设个状态」图标与分类 */
  const STATUS_ICONS = {
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2c.8 1.3 2 2 3.5 2s2.7-.7 3.5-2"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.4"/>',
    broken: '<circle cx="12" cy="12" r="8.5"/><path d="M9 9.6h.01M15 9.6h.01" stroke-width="2.2"/><path d="M8.6 15.6c1 .7 2.1 1 3.4 1s2.4-.3 3.4-1"/><path d="M12.4 3.6l.8 3-2 2 2 2.1-1 2.8"/>',
    fish: '<path d="M4 12c2.6-3.4 5.5-5 8.8-5 2.6 0 4.7 1.4 6.2 4-1.5 2.6-3.6 4-6.2 4-3.3 0-6.2-1.6-8.8-3z"/><circle cx="15.6" cy="10.8" r=".9" fill="currentColor" stroke="none"/><path d="M4 12 2.2 9.8M4 12l-1.8 2.2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18"/>',
    battery: '<rect x="4.5" y="8" width="12.5" height="8" rx="2"/><path d="M19.5 10.5v3"/><path d="M8 11v2M11 11v2"/>',
    daze: '<path d="M5 10.5c1.6-3.5 4-5.3 7-5.3s5.4 1.8 7 5.3"/><circle cx="8" cy="15.2" r="1.2"/><circle cx="12" cy="16.2" r="1.2"/><circle cx="16" cy="15.2" r="1.2"/>',
    bolt: '<path d="M13.5 3.5 6.5 13h5l-1 7.5L17.5 11h-5z"/>',
    sad: '<path d="M7 16.5h9.5a3.2 3.2 0 0 0 .4-6.4A5 5 0 0 0 7.2 9 3.8 3.8 0 0 0 7 16.5z"/><path d="M9.5 19.2v1.6M13 19.2v1.6M16.5 19.2v1.6"/>',
    cloud: '<path d="M7 17h9.5a3.4 3.4 0 0 0 .4-6.8A5.2 5.2 0 0 0 7.2 9 4 4 0 0 0 7 17z"/><path d="M9 5.5h.01M12.5 4.5h.01" stroke-width="2"/>',
    sparkle: '<path d="M12 3.5 13.6 9l5.5 1.8-5.5 1.8L12 18l-1.6-5.4L4.9 10.8 10.4 9z"/><path d="M18.5 4.2v2.6M17.2 5.5h2.6"/>',
    robot: '<rect x="5" y="8" width="14" height="10" rx="2.4"/><path d="M12 4.5V8M9 12.8h.01M15 12.8h.01" stroke-width="2.2"/><path d="M9.5 15.4h5"/>',
    briefcase: '<rect x="3.5" y="7.5" width="17" height="11.5" rx="2.2"/><path d="M9 7.5V5.8A1.8 1.8 0 0 1 10.8 4h2.4A1.8 1.8 0 0 1 15 5.8v1.7"/><path d="M3.5 12.6h17"/>',
    book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 1 4 17.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 0 1.5-1.5z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 1.8"/>',
    plane: '<path d="M21 4 3.5 10.5l6 2.2 2.2 5.8 2.6-4.4L19 8.2z"/><path d="M9.5 12.7 21 4"/>',
    home: '<path d="M4 11.2 12 4.5l8 6.7"/><path d="M6 9.8V19h12V9.8"/><path d="M10 19v-5h4v5"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
    wave: '<path d="M3.5 9.2c2 0 2.5 2 4.5 2s2.5-2 4.5-2 2.5 2 4.5 2 2.4-2 4-2M3.5 13.2c2 0 2.5 2 4.5 2s2.5-2 4.5-2 2.5 2 4.5 2 2.4-2 4-2"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="m8 12.2 2.7 2.7L16.3 9"/>',
    run: '<circle cx="14.5" cy="5.4" r="2"/><path d="M8 21l2.8-5.5L8.5 13l2-4.5 3.5 2 2.5 3h3M10.8 15.5 14 13l2.5 4.5"/>',
    coffee: '<path d="M4.5 8.5h11V14a4 4 0 0 1-4 4h-3a4 4 0 0 1-4-4z"/><path d="M15.5 10h1.8a2.4 2.4 0 0 1 0 4.8h-1.8"/><path d="M8 3.8c-.8 1.2.8 2.2 0 3.4M11.5 3.8c-.8 1.2.8 2.2 0 3.4"/>',
    drink: '<path d="M7 7h10l-1.2 12.5a1.5 1.5 0 0 1-1.5 1.3h-4.6a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M6.2 7h11.6M13.5 3.5 12 7"/><circle cx="10" cy="14.8" r=".9" fill="currentColor" stroke="none"/><circle cx="13.5" cy="13.4" r=".9" fill="currentColor" stroke="none"/><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none"/>',
    bowl: '<path d="M4 11.5h16a8 8 0 0 1-16 0z"/><path d="M8 20h8M9 8.5c0-1.8.8-3.5 2.3-4.5M14 9.2c.2-1.5.8-2.8 1.8-3.8"/>',
    camera: '<path d="M4 7.8h3.6L9 5.5h6l1.4 2.3H20v11.2H4z"/><circle cx="12" cy="13.2" r="3.2"/>',
    zen: '<circle cx="12" cy="6" r="2"/><path d="M7 20c0-3 2-5 5-5s5 2 5 5M7 13.5 12 11l5 2.5"/>',
    cat: '<path d="M5.5 9.5 4.5 4.5l4 2.2a7 7 0 0 1 7 0l4-2.2-1 5"/><path d="M5.5 9.5a7 7 0 0 0 13 0v4.8a6.5 6.5 0 0 1-13 0z"/><path d="M9.5 12h.01M14.5 12h.01M10.5 15c.9.8 2.1.8 3 0"/>',
    paw: '<circle cx="7" cy="9" r="2"/><circle cx="12" cy="6.4" r="2"/><circle cx="17" cy="9" r="2"/><path d="M7.5 15.5c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5c0 2-1.8 3.5-4.5 3.5s-4.5-1.5-4.5-3.5z"/>',
    game: '<rect x="3.5" y="8" width="17" height="9" rx="4.5"/><path d="M8 10.5v4M6 12.5h4M15.5 11.5h.01M17.8 13.5h.01" stroke-width="2"/>',
    headphones: '<path d="M4.5 14v-2a7.5 7.5 0 0 1 15 0v2"/><rect x="3.5" y="13.5" width="4" height="6.5" rx="1.6"/><rect x="16.5" y="13.5" width="4" height="6.5" rx="1.6"/>',
    person: '<circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c.5-3.8 2.9-6 6.5-6s6 2.2 6.5 6"/>',
    poke: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 11V5.8a1.5 1.5 0 0 1 3 0V10"/><path d="M12.2 9.8a1.4 1.4 0 0 1 2.8 0v1.4"/><path d="M15 11a1.4 1.4 0 0 1 2.8 0v2.8c0 3.6-2.2 5.8-5.6 5.8h-1.1c-1.9 0-3.4-.9-4.5-2.6l-2.4-3.9a1.5 1.5 0 0 1 2.4-1.7l1.6 1.5"/></svg>'
  };
  const VST = (typeof window !== 'undefined' && window.Y && window.Y.vchatStatus) ||
    (typeof require === 'function' ? (function () { try { return require('../shared/vchat-status.js'); } catch (e) { return null; } })() : null);
  const STATUS_GROUPS = (VST && Array.isArray(VST.GROUPS)) ? VST.GROUPS : [];
  function statusIcon(ic) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (STATUS_ICONS[ic] || STATUS_ICONS.smile) + '</svg>';
  }
  function findStatusDef(id, label) {
    if (id) {
      for (let i = 0; i < STATUS_GROUPS.length; i++) {
        const items = STATUS_GROUPS[i].items;
        for (let j = 0; j < items.length; j++) {
          if (items[j].id === id) return items[j];
        }
      }
    }
    if (label) {
      for (let i = 0; i < STATUS_GROUPS.length; i++) {
        const items = STATUS_GROUPS[i].items;
        for (let j = 0; j < items.length; j++) {
          if (items[j].label === label) return items[j];
        }
      }
    }
    return null;
  }
  /* 状态短标签（≤20 字）与状态文字（可多行，≤80 字）；文字会同步到我的朋友圈 */
  const STATUS_TEXT_MAX = 80;
  function cleanStatusLabel(v) {
    return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 20);
  }
  function cleanStatusCaption(v) {
    return String(v == null ? '' : v)
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim().slice(0, STATUS_TEXT_MAX);
  }

  /* ---------------- 时间 ---------------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ts) {
    const d = new Date(Number(ts) || 0);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function dayKey(ts) {
    const d = new Date(Number(ts) || 0);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function localDayStart(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function dayDiffFromToday(d, now) {
    return Math.round((localDayStart(now || new Date()) - localDayStart(d)) / 86400000);
  }
  function timeLabel(ts) {
    const t = Number(ts) || 0;
    if (!t) return '';
    const d = new Date(t);
    const now = new Date();
    const today = localDayStart(now);
    if (t >= today) return hm(t);
    const diff = dayDiffFromToday(d, now);
    if (diff === 1) return '昨天';
    if (diff > 0 && diff < 6) return '周' + '日一二三四五六'.charAt(d.getDay());
    if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + '/' + d.getDate();
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
  }
  function msgTimeLabel(ts) {
    const t = Number(ts) || 0;
    const now = new Date();
    const today = localDayStart(now);
    if (t >= today) return hm(t);
    const d = new Date(t);
    if (dayDiffFromToday(d, now) === 1) return '昨天 ' + hm(t);
    if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm(t);
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm(t);
  }
  /* 朋友圈相对时间：刚刚 / x分钟前 / x小时前 / 昨天 / 前天 / M月D日 */
  function postTimeLabel(ts) {
    const t = Number(ts) || 0;
    if (!t) return '';
    const now = Date.now();
    const diff = now - t;
    if (diff < 0) return '刚刚';
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return Math.max(1, Math.floor(diff / 60000)) + '分钟前';
    if (diff < 86400000) return Math.floor(diff / 3600000) + '小时前';
    const d = new Date(t);
    const n = new Date(now);
    const dd = dayDiffFromToday(d, n);
    if (dd === 1) return '昨天';
    if (dd === 2) return '前天';
    if (d.getFullYear() === n.getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日';
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  /* 朋友圈长文折叠估算：按约 17 字/行粗算超过 6 行可折叠 */
  function postTextFoldable(text) {
    const s = String(text == null ? '' : text);
    if (!s.trim()) return false;
    if (s.length > 126) return true;
    let lines = 0;
    s.split(/\r?\n/).forEach(function (ln) {
      lines += Math.max(1, Math.ceil(ln.length / 17));
    });
    return lines > 6;
  }
  function uid(prefix) {
    return (prefix || 'm') + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  }
  function isCoarse() {
    try { if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true; } catch (e) {}
    return (navigator.maxTouchPoints || 0) > 0;
  }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  /* ---------------- 金额 / 字母索引 ---------------- */
  function round2(n) {
    const v = Number(n);
    if (!isFinite(v)) return 0;
    return Math.round(v * 100) / 100;
  }
  function formatMoney(n) {
    const v = round2(n);
    return '¥' + v.toFixed(2);
  }
  function formatSize(n) {
    const v = Math.max(0, Number(n) || 0);
    if (v < 1024) return Math.round(v) + ' B';
    if (v < 1024 * 1024) return (v / 1024).toFixed(1) + ' KB';
    return (v / 1024 / 1024).toFixed(1) + ' MB';
  }
  function parseYuan(input) {
    const s = String(input == null ? '' : input).trim().replace(/[¥￥,，\s]/g, '');
    if (!/^\d+(\.\d{0,2})?$/.test(s)) return 0;
    const n = round2(parseFloat(s));
    return (isFinite(n) && n > 0) ? n : 0;
  }
  const COLLATOR = (function () {
    try { return new Intl.Collator('zh-Hans-CN'); } catch (e) { return null; }
  })();
  const PY_BOUND = [
    ['A', '阿'], ['B', '八'], ['C', '嚓'], ['D', '哒'], ['E', '妸'], ['F', '发'],
    ['G', '旮'], ['H', '哈'], ['J', '讥'], ['K', '咔'], ['L', '垃'], ['M', '妈'],
    ['N', '拿'], ['O', '哦'], ['P', '啪'], ['Q', '七'], ['R', '然'], ['S', '撒'],
    ['T', '塌'], ['W', '挖'], ['X', '昔'], ['Y', '压'], ['Z', '匝']
  ];
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('');
  function pinyinLetter(name) {
    const s = String(name == null ? '' : name).trim();
    if (!s) return '#';
    const ch = s.charAt(0);
    if (/[A-Za-z]/.test(ch)) return ch.toUpperCase();
    if (!/[\u3400-\u9fff]/.test(ch) || !COLLATOR) return '#';
    for (let i = PY_BOUND.length - 1; i >= 0; i--) {
      if (COLLATOR.compare(ch, PY_BOUND[i][1]) >= 0) return PY_BOUND[i][0];
    }
    return '#';
  }
  function cardRemaining(card) {
    if (!card) return 0;
    return Math.max(0, round2((Number(card.limit) || 0) - (Number(card.used) || 0)));
  }

  /* 联系人手机视角（src/phone/home-host.js 声明 H.pov='ta'）：
     读写同一份 yanio.vchat.v1，只在读写边界把「手机机主（联系人）」摆成 me、
     「对面（用户）」摆成 them；私信草稿 / 联系人手机收藏存进 TA 手机数据，不覆盖桌面用户那份。 */
  const POV = !!(H && H.pov === 'ta');
  function povSwap(from) {
    if (from === 'me') return 'them';
    if (from === 'them') return 'me';
    if (from === 'ta') return 'me';
    return from;
  }
  function povCid() {
    try {
      const C = window.Y && window.Y.contacts;
      if (C && typeof C.activeId === 'function') {
        const id = String(C.activeId() || '');
        if (id) return id;
      }
    } catch (e) {}
    return 'ta';
  }
  function povUserName() {
    try {
      const ID = window.Y && window.Y.store && window.Y.store.identity;
      const v = ID && typeof ID.get === 'function' ? ID.get('chat') : null;
      let n = v && v.me ? String(v.me).trim() : '';
      if (n && n !== '我' && n !== '序') return n.slice(0, 24);
    } catch (e) {}
    try {
      const p = Y.chat && typeof Y.chat.profile === 'function' ? Y.chat.profile() : null;
      let n = p && p.me ? String(p.me).trim() : '';
      if (n && n !== '我' && n !== '序') return n.slice(0, 24);
    } catch (e) {}
    return '用户';
  }
  function povUserAvatar() {
    try {
      const ID = window.Y && window.Y.store && window.Y.store.identity;
      const v = ID && typeof ID.get === 'function' ? ID.get('chat') : null;
      if (v) return String(v.meAvatar || v.meAvatarRef || '');
    } catch (e) {}
    return '';
  }
  function povOwnerName(cid) {
    try {
      const C = window.Y && window.Y.contacts;
      const n = C && typeof C.name === 'function' ? C.name(cid || povCid(), 'chat') : '';
      if (n) return String(n);
    } catch (e) {}
    return '联系人';
  }
  function povOwnerAvatar(cid) {
    const id = cid || povCid();
    try {
      const C = window.Y && window.Y.contacts;
      if (C && typeof C.avatarSrc === 'function') { const u = C.avatarSrc(id); if (u) return String(u); }
    } catch (e) {}
    try {
      const ID = identityApi();
      const v = ID && typeof ID.get === 'function' ? ID.get('chat', id) : null;
      if (v && v.peerAvatar) return String(v.peerAvatar);
    } catch (e) {}
    return '';
  }
  function povPhoneDoc() {
    try { return window.Y && window.Y.phoneData && typeof window.Y.phoneData.get === 'function' ? window.Y.phoneData.get() : null; } catch (e) { return null; }
  }
  function povFavKey(cid, id) { return 'vchat:' + String(cid) + ':' + String(id); }
  function povFavs() {
    const d = povPhoneDoc();
    if (!d) return null;
    if (!d.boxFavs || typeof d.boxFavs !== 'object' || Array.isArray(d.boxFavs)) d.boxFavs = {};
    return d.boxFavs;
  }
  function povReadDraft(cid) {
    const d = povPhoneDoc();
    if (!d || !d.boxDrafts || typeof d.boxDrafts !== 'object') return '';
    return String(d.boxDrafts['vchat:' + cid] || '');
  }
  function povWriteDraft(cid, val) {
    const d = povPhoneDoc();
    if (!d) return;
    if (!d.boxDrafts || typeof d.boxDrafts !== 'object' || Array.isArray(d.boxDrafts)) d.boxDrafts = {};
    const key = 'vchat:' + cid;
    const next = String(val || '').slice(0, 2000);
    const cur = String(d.boxDrafts[key] || '');
    if (cur === next) return;
    if (next) d.boxDrafts[key] = next; else delete d.boxDrafts[key];
    try { if (Y.phoneData && typeof Y.phoneData.save === 'function') Y.phoneData.save(); } catch (e) {}
  }
  function povMaybeCaught() {
    if (!POV) return;
    if (Math.random() > 0.28) return;
    const lines = ['梦角好像看到了…', '手机被拿走了？', '锁屏亮了一下', '有人往这边看了一眼'];
    try { safeToast(lines[Math.floor(Math.random() * lines.length)]); } catch (e) {}
    try { if (window.Y && Y.phoneData && typeof Y.phoneData.catchUsingPhone === 'function') Y.phoneData.catchUsingPhone('有人用你的手机发了消息'); } catch (e) {}
  }
  function povApplyView() {
    if (!POV || !DB) return;
    const cid = povCid();
    const arr = DB.chats && DB.chats[cid];
    const favs = povFavs() || {};
    if (Array.isArray(arr)) {
      DB.chats[cid] = arr.map(function (m) {
        if (!m || typeof m !== 'object') return m;
        const o = Object.assign({}, m);
        o.from = povSwap(o.from);
        if (o.quote && o.quote.from) o.quote = Object.assign({}, o.quote, { from: povSwap(o.quote.from) });
        if (o.packet && o.packet.openedBy) o.packet = Object.assign({}, o.packet, { openedBy: povSwap(o.packet.openedBy) });
        const fe = o.id ? favs[povFavKey(cid, o.id)] : null;
        if (fe && fe.at) o.fav = fe.at; else delete o.fav;
        return o;
      });
    }
    if (!DB.drafts || typeof DB.drafts !== 'object') DB.drafts = {};
    DB.drafts[cid] = povReadDraft(cid);
    if (DB.unread && typeof DB.unread === 'object') delete DB.unread[cid];
    if (DB.pending && typeof DB.pending === 'object') DB.pending[cid] = [];
  }
  function povBuildOut() {
    if (!POV || !DB) return DB;
    const cid = povCid();
    let raw = null;
    try { const r = localStorage.getItem(KEY); raw = r ? JSON.parse(r) : null; } catch (e) { raw = null; }
    const rawArr = raw && raw.chats && Array.isArray(raw.chats[cid]) ? raw.chats[cid] : [];
    const origMsgs = {};
    rawArr.forEach(function (m) { if (m && m.id) origMsgs[String(m.id)] = m; });
    const out = Object.assign({}, DB);
    const outChats = Object.assign({}, DB.chats || {});
    const arr = DB.chats && DB.chats[cid];
    if (Array.isArray(arr)) {
      const favs = povFavs();
      let favChanged = false;
      outChats[cid] = arr.map(function (v) {
        if (!v || typeof v !== 'object') return v;
        const o = Object.assign({}, v);
        const orig = v.id ? origMsgs[String(v.id)] : null;
        const storedFrom = povSwap(v.from);
        o.from = storedFrom;
        if (v.quote && v.quote.from) o.quote = Object.assign({}, v.quote, { from: povSwap(v.quote.from) });
        if (v.packet && v.packet.openedBy) o.packet = Object.assign({}, v.packet, { openedBy: povSwap(v.packet.openedBy) });
        if (orig && orig.fav) o.fav = orig.fav; else delete o.fav;
        if (storedFrom === 'them') {
          if (orig) { if (orig.viaPhone) o.viaPhone = 1; else delete o.viaPhone; }
          else o.viaPhone = 1;
        } else if (orig && orig.viaPhone) o.viaPhone = 1;
        else if (!orig) delete o.viaPhone;
        if (favs && v.id) {
          const key = povFavKey(cid, v.id);
          const cur = favs[key];
          const viewFav = v.fav ? (Number(v.fav) || Date.now()) : 0;
          if (viewFav && (!cur || Number(cur.at) !== viewFav)) {
            let pv = '';
            try { pv = previewOf(Object.assign({}, v, { from: 'me' })) || ''; } catch (e) { pv = v.text || ''; }
            favs[key] = {
              box: 'vchat', cid: String(cid), id: String(v.id), at: viewFav,
              msgAt: Number(v.at) || Date.now(), mine: storedFrom === 'them',
              viaPhone: !!o.viaPhone,
              text: String(pv || v.text || '[消息]').slice(0, 160)
            };
            favChanged = true;
          } else if (!viewFav && cur) {
            delete favs[key];
            favChanged = true;
          }
        }
        return o;
      });
      if (favChanged) {
        try { if (Y.phoneData && typeof Y.phoneData.save === 'function') Y.phoneData.save(); } catch (e) {}
      }
    }
    out.chats = outChats;
    const rawDrafts = raw && raw.drafts && typeof raw.drafts === 'object' ? raw.drafts : {};
    const outDrafts = Object.assign({}, DB.drafts || {});
    if (DB.drafts && typeof DB.drafts === 'object') {
      povWriteDraft(cid, DB.drafts[cid]);
      if (rawDrafts[cid]) outDrafts[cid] = String(rawDrafts[cid]); else delete outDrafts[cid];
    }
    out.drafts = outDrafts;
    const outUnread = Object.assign({}, DB.unread || {});
    if (raw && raw.unread && raw.unread[cid]) outUnread[cid] = raw.unread[cid]; else delete outUnread[cid];
    out.unread = outUnread;
    const outPending = Object.assign({}, DB.pending || {});
    if (raw && raw.pending && Array.isArray(raw.pending[cid])) outPending[cid] = raw.pending[cid].slice(); else delete outPending[cid];
    out.pending = outPending;
    return out;
  }

  /* ---------------- 桌面通讯录（唯一联系人来源） ---------------- */
  let CONTACTS = [];
  let ME_AVATAR = '';
  function identityApi() {
    try { return (window.Y && window.Y.store && window.Y.store.identity) || null; } catch (e) { return null; }
  }
  function identityMe() {
    const ID = identityApi();
    if (!ID || typeof ID.get !== 'function') return null;
    try { return ID.get('chat') || null; } catch (e) { return null; }
  }
  function refreshContacts() {
    CONTACTS = [];
    ME_AVATAR = '';
    if (POV) {
      ME_AVATAR = povOwnerAvatar();
      CONTACTS = [{ id: povCid(), name: povUserName(), avatarSrc: povUserAvatar() }];
      return;
    }
    try {
      const iv = identityMe();
      if (iv && (iv.meAvatar || iv.meAvatarRef)) ME_AVATAR = String(iv.meAvatar || iv.meAvatarRef);
    } catch (e) {}
    try {
      const C = window.Y && window.Y.contacts;
      if (!C || typeof C.list !== 'function') return;
      const list = C.list() || [];
      CONTACTS = list.filter(function (c) {
        return c && c.id && (typeof C.accountOn !== 'function' || C.accountOn(c.id, 'vchat'));
      }).map(function (c) {
        let src = '';
        try { if (typeof C.avatarSrc === 'function') src = C.avatarSrc(c.id) || ''; } catch (e) {}
        if (!src) {
          try {
            const ID = window.Y && window.Y.store && window.Y.store.identity;
            if (ID && typeof ID.get === 'function') {
              const v = ID.get('chat', c.id);
              if (v && v.peerAvatar) src = String(v.peerAvatar);
            }
          } catch (e) {}
        }
        if (!src && typeof c.avatar === 'string' && /^(data:image\/|blob:|https?:\/\/)/i.test(c.avatar)) src = c.avatar;
        return { id: String(c.id), name: String(c.name || '联系人'), avatarSrc: src };
      });
    } catch (e) { CONTACTS = []; }
  }
  function findContact(id) {
    if (!id) return null;
    for (let i = 0; i < CONTACTS.length; i++) {
      if (CONTACTS[i].id === String(id)) return CONTACTS[i];
    }
    return null;
  }

  /* ---------------- 本地存储（独立键，不碰站内聊天） ---------------- */
  let DB = null;
  let saveTimer = 0;

  /* ---------------- 状态展示（联系人 + 我） ---------------- */
  function statusHistoryOf(cid) {
    const who = String(cid || '');
    return (Array.isArray(DB && DB.statusLog) ? DB.statusLog : []).filter(function (x) {
      return x && String(x.cid || '') === who;
    }).slice().sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
  }
  function contactStatusOf(cid) {
    if (cid === 'me') {
      if (!DB || !DB.profile || !(DB.profile.status || DB.profile.statusCaption)) return null;
      return { id: 'me-profile', cid: 'me', text: DB.profile.status || DB.profile.statusCaption, statusId: DB.profile.statusId || '', caption: DB.profile.statusCaption || '', emoji: '', at: 0, until: 0 };
    }
    return activeStatusOfDoc(DB, cid, Date.now());
  }
  /* 只显示这条状态真实带的图标/emoji（字卡 emoji、选中的预设 id、或文本恰好匹配预设名称），没有就不显示，不套默认笑脸 */
  function statusVisual(s) {
    if (!s) return null;
    const emoji = String(s.emoji || '').trim();
    if (emoji) return { kind: 'emoji', value: emoji };
    const def = findStatusDef(String(s.statusId || ''), String(s.text || ''));
    if (def) return { kind: 'icon', ic: def.ic };
    return null;
  }
  function statusEmojiOrIcon(s) {
    const v = statusVisual(s);
    if (!v) return '';
    if (v.kind === 'emoji') return '<span class="vc-st-emoji" aria-hidden="true">' + esc(v.value) + '</span>';
    return '<span class="vc-st-ic" aria-hidden="true">' + statusIcon(v.ic) + '</span>';
  }
  function statusIsActive(rec, cid) {
    if (!rec) return false;
    if (cid === 'me') {
      return !!(DB && DB.profile && DB.profile.status &&
        String(DB.profile.status) === String(rec.text) &&
        String(DB.profile.statusCaption || '') === String(rec.caption || ''));
    }
    const cur = contactStatusOf(cid);
    return !!(cur && cur.id && String(cur.id) === String(rec.id));
  }
  function findStatusRecord(cid, sid) {
    if (!sid) return contactStatusOf(cid);
    const list = statusHistoryOf(cid);
    for (let i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(sid)) return list[i];
    }
    return null;
  }

  /* 桌面设置 → 聊天框：统一权限（缺省放行，老数据不变） */
  function chatPermCan(cap, box, cid) {
    try {
      const P = window.YanioChatPerm || (window.Y && window.Y.chatPerm);
      if (!P || typeof P.can !== 'function') return true;
      return !!P.can(cap, box, cid || undefined);
    } catch (e) { return true; }
  }
  function relayPayloadOf(m) {
    if (!m) return null;
    if (m.kind === 'img') return { kind: 'image', img: m.img || '', text: '[图片]' };
    if (m.kind === 'voice') return { kind: 'text', text: '[语音]' };
    if (m.kind === 'dice') return { kind: 'text', text: '[骰子] ' + diceValueOf(m) + '点' };
    if (m.kind === 'emoji') return { kind: 'text', text: '[表情] ' + String(m.text || '').slice(0, 40) };
    if (m.kind === 'file') return { kind: 'text', text: '[文件]' + ((m.file && m.file.name) ? ' ' + m.file.name : '') };
    if (m.kind === 'packet') return { kind: 'text', text: '[微信红包]' };
    if (m.kind === 'transfer') return { kind: 'text', text: '[转账]' };
    if (m.kind === 'family') return { kind: 'text', text: '[亲属卡]' };
    if (m.kind === 'gift') return { kind: 'text', text: '[礼物] ' + giftPreviewText(m.gift) };
    return { kind: 'text', text: String(m.text || '') };
  }
  function markVchatActive(cid) {
    if (POV) return;
    try {
      if (!cid) return;
      const R = window.Y && window.Y.reply;
      if (R && typeof R.markActiveBox === 'function') R.markActiveBox('vchat', cid);
    } catch (e) {}
  }
  function clearVchatNotify(cid) {
    try {
      if (window.YanioControl && typeof window.YanioControl.clearNotify === 'function') {
        window.YanioControl.clearNotify('vchat-chat', '', Date.now(), cid);
      }
    } catch (e) {}
  }
  function relayOutgoing(cid, m) {
    if (POV) return;
    if (!m || m.from !== 'me') return;
    try {
      if (H && H.relay && typeof H.relay.outgoing === 'function') {
        const p = relayPayloadOf(m);
        if (p) H.relay.outgoing('vchat', cid, p);
      }
    } catch (e) {}
  }

  function blankState() {
    return {
      v: VERSION,
      profile: { name: '我', handle: 'vchat_me', sign: '', status: '', statusId: '', statusCaption: '', cover: '', avatar: '' },
      chats: {},
      unread: {},
      posts: [],
      statusLog: [],
      cards: {},
      peerCovers: {},
      paySlips: [],
      payUnread: 0,
      settings: { enterSend: true, days3: true },
      look: { dark: 'auto', fontScale: 1, chatBg: '', chatBgBy: {} },
      postDraft: null,
      pending: {},
      seededAt: Date.now()
    };
  }

  function blankCompose() {
    return { text: '', imgs: [], video: '', vposter: '', vdur: 0, loc: '', remind: [], vis: 'public', visIds: [] };
  }
  function normCompose(raw) {
    const c = (raw && typeof raw === 'object') ? raw : {};
    return {
      text: String(c.text == null ? '' : c.text).slice(0, 280),
      imgs: Array.isArray(c.imgs) ? c.imgs.filter(function (x) {
        return typeof x === 'string' && /^(data:image\/|mref:)/i.test(x);
      }).slice(0, 9) : [],
      loc: String(c.loc == null ? '' : c.loc).replace(/\s+/g, ' ').trim().slice(0, 40),
      remind: Array.isArray(c.remind) ? c.remind.map(String).filter(Boolean).slice(0, 10) : [],
      video: (typeof c.video === 'string' && /^(data:video\/|mref:)/i.test(c.video)) ? c.video : '',
      vposter: (typeof c.vposter === 'string' && /^(data:image\/|mref:)/i.test(c.vposter)) ? c.vposter : '',
      vdur: Number(c.vdur) || 0,
      vis: ['private', 'only', 'exclude'].indexOf(c.vis) >= 0 ? c.vis : 'public',
      visIds: Array.isArray(c.visIds) ? c.visIds.map(String).filter(Boolean).slice(0, 100) : []
    };
  }
  function composeVisLabel(comp) {
    const c = comp || {};
    if (c.vis === 'private') return '私密';
    if (c.vis === 'only') return '部分可见';
    if (c.vis === 'exclude') return '不给谁看';
    return '公开';
  }
  const LOCATIONS = ['在家', '公司', '学校', '咖啡馆', '餐厅', '商场', '公园', '车站', '旅行途中'];

  function normMessageBase(m) {
    if (!m || typeof m !== 'object') return null;
    const id = String(m.id || uid('m'));
    const from = m.from === 'me' ? 'me' : 'them';
    const at = Number(m.at) || Date.now();
    const kind = m.kind;
    if (kind === 'sys') {
      const t = String(m.text == null ? '' : m.text).trim();
      if (!t) return null;
      /* 旧版开通联系人时写入的欢迎系统提示：不再保留 */
      if (/^你已添加了.+，现在可以开始聊天了。$/.test(t)) return null;
      return { id: id, from: 'them', kind: 'sys', text: t.slice(0, 200), img: '', at: at };
    }
    if (kind === 'img') {
      if (!m.img) return null;
      const o = { id: id, from: from, kind: 'img', text: '', img: String(m.img), at: at };
      if (m.sticker) o.sticker = 1;
      if (m.snow) o.snow = 1;
      return o;
    }
    if (kind === 'music') {
      const mu = (m.music && typeof m.music === 'object') ? m.music : {};
      const music = {
        id: String(mu.id == null ? '' : mu.id).slice(0, 60),
        title: String(mu.title == null ? '' : mu.title).slice(0, 120),
        artist: String(mu.artist == null ? '' : mu.artist).slice(0, 80),
        dur: Math.max(0, Math.round(Number(mu.dur) || 0))
      };
      if (mu.invite || mu.inviteId) {
        music.invite = 1;
        music.inviteId = String(mu.inviteId == null ? '' : mu.inviteId).slice(0, 60);
        music.inviteState = String(mu.inviteState == null ? '' : mu.inviteState).slice(0, 20) || 'pending';
        music.inviteBy = mu.inviteBy === 'ta' ? 'ta' : 'me';
      }
      return {
        id: id, from: from, kind: 'music', text: String(m.text == null ? '' : m.text).slice(0, 200), img: '', at: at,
        music: music
      };
    }
    if (kind === 'wenxin') {
      const wq = (m.wenxin && typeof m.wenxin === 'object') ? m.wenxin : {};
      const opts = (Array.isArray(wq.options) ? wq.options : []).slice(0, 12).map(function (x) { return String(x == null ? '' : x).slice(0, 60).trim(); }).filter(Boolean);
      const wx = {
        id: String(wq.id == null ? '' : wq.id).slice(0, 60),
        qtype: String(wq.qtype == null ? '' : wq.qtype).slice(0, 20),
        qtext: String(wq.qtext == null ? '' : wq.qtext).slice(0, 200),
        options: opts
      };
      if (wq.config && typeof wq.config === 'object') wx.config = wq.config;
      if (wq.answer && typeof wq.answer === 'object') wx.answer = wq.answer;
      if (wq.sentAt) wx.sentAt = Number(wq.sentAt) || 0;
      return {
        id: id, from: from, kind: 'wenxin', text: String(m.text == null ? '' : m.text).slice(0, 300), img: '', at: at,
        wenxin: wx
      };
    }
    if (kind === 'touch') {
      const tc = (m.touch && typeof m.touch === 'object') ? m.touch : {};
      const acts = (Array.isArray(tc.actions) ? tc.actions : []).slice(0, 5).map(function (x) { return String(x == null ? '' : x).slice(0, 60).trim(); }).filter(Boolean);
      return {
        id: id, from: from, kind: 'touch', text: String(m.text == null ? '' : m.text).slice(0, 300), img: '', at: at,
        touch: { actions: acts, note: String(tc.note == null ? '' : tc.note).slice(0, 120) }
      };
    }
    if (kind === 'packet') {
      const p = m.packet || {};
      const amount = round2(p.amount);
      if (!(amount > 0)) return null;
      return {
        id: id, from: from, kind: 'packet', text: '', img: '', at: at,
        packet: {
          amount: amount,
          bless: String(p.bless == null ? '' : p.bless).slice(0, 30) || '恭喜发财',
          opened: !!p.opened,
          openedAt: Number(p.openedAt) || 0,
          fromCard: p.fromCard ? String(p.fromCard) : '',
          cardId: p.cardId ? String(p.cardId) : '',
          openedBy: p.openedBy === 'me' || p.openedBy === 'them' ? p.openedBy : ''
        }
      };
    }
    if (kind === 'transfer') {
      const t = m.transfer || {};
      const amount = round2(t.amount);
      if (!(amount > 0)) return null;
      return {
        id: id, from: from, kind: 'transfer', text: '', img: '', at: at,
        transfer: {
          amount: amount,
          note: String(t.note == null ? '' : t.note).slice(0, 40),
          accepted: !!t.accepted,
          acceptedAt: Number(t.acceptedAt) || 0
        }
      };
    }
    if (kind === 'family') {
      const f = m.family || {};
      const limit = round2(f.limit);
      if (!(limit > 0)) return null;
      return {
        id: id, from: from, kind: 'family', text: '', img: '', at: at,
        family: {
          cardId: f.cardId ? String(f.cardId) : '',
          limit: limit,
          claimed: !!f.claimed,
          claimedAt: Number(f.claimedAt) || 0
        }
      };
    }
    if (kind === 'gift') {
      const g = m.gift || {};
      const gift = { note: String(g.note == null ? '' : g.note).slice(0, 120) || '一份小礼物' };
      const name = String(g.name == null ? '' : g.name).replace(/\s+/g, ' ').trim().slice(0, 20);
      if (name) {
        gift.name = name;
        const gid = String(g.gid == null ? '' : g.gid).trim().slice(0, 40);
        if (gid) gift.gid = gid;
        const emoji = String(g.emoji == null ? '' : g.emoji).trim().slice(0, 8);
        if (emoji) gift.emoji = emoji;
        if (typeof g.img === 'string' && /^(?:data:image\/|mref:)/i.test(g.img) && (g.img.indexOf('mref:') === 0 || g.img.length <= 400000)) gift.img = g.img;
        gift.fen = Math.max(0, Math.round(Number(g.fen) || 0));
        const cat = String(g.cat == null ? '' : g.cat).trim().slice(0, 8);
        if (cat) gift.cat = cat;
        const wish = String(g.wish == null ? '' : g.wish).trim().slice(0, 60);
        if (wish) gift.wish = wish;
        const recordId = String(g.recordId == null ? '' : g.recordId).trim().slice(0, 40);
        if (recordId) gift.recordId = recordId;
        if (g.shop) gift.shop = 1;
      }
      if (g.needReply) gift.needReply = 1;
      return { id: id, from: from, kind: 'gift', text: '', img: '', at: at, gift: gift };
    }
    if (kind === 'file') {
      const f = m.file || {};
      const name = String(f.name == null ? '' : f.name).replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!name) return null;
      return {
        id: id, from: from, kind: 'file', text: '', img: '', at: at,
        file: { name: name, size: Math.max(0, Math.min(1024 * 1024 * 1024, Math.round(Number(f.size) || 0))) }
      };
    }
    if (kind === 'voice') {
      const v = m.voice || {};
      const dur = Math.min(60, Math.max(1, Math.round(Number(v.dur) || 1)));
      const audio = String(v.audio == null ? '' : v.audio).trim();
      const out = { id: id, from: from, kind: 'voice', text: '', img: '', at: at, voice: { dur: dur } };
      if (audio && /^(data:audio\/|blob:|https?:\/\/|mref:)/i.test(audio)) out.voice.audio = audio.slice(0, 4000000);
      return out;
    }
    if (kind === 'dice') {
      return { id: id, from: from, kind: 'dice', text: '', img: '', at: at, dice: { value: diceValueOf(m) } };
    }
    if (kind === 'emoji') {
      const txt = String(m.text == null ? '' : m.text).trim();
      if (!txt) return null;
      const out = { id: id, from: from, kind: 'emoji', text: txt.slice(0, 80), img: '', at: at };
      if (m.big) out.big = 1;
      return out;
    }
    if (m.text == null) return null;
    return { id: id, from: from, kind: 'text', text: String(m.text), img: '', at: at };
  }

  /* 消息附加字段（引用 / 收藏 / 撤回 / 转发来源）：旧数据缺省不影响 */
  function normMessage(m) {
    const o = normMessageBase(m);
    if (!o) return null;
    if (m && m.quote && typeof m.quote === 'object' && (m.quote.text || m.quote.img)) {
      const q = { from: m.quote.from === 'me' ? 'me' : 'them', text: String(m.quote.text || '').slice(0, 200) };
      if (m.quote.kind === 'img') q.kind = 'img';
      if (m.quote.img) q.img = String(m.quote.img);
      o.quote = q;
    }
    if (m && m.fav) o.fav = Number(m.fav) || 1;
    if (m && m.recalled) {
      o.recalled = 1;
      if (m.recalledAt) o.recalledAt = Number(m.recalledAt) || 0;
    }
    if (m && m.fwd) o.fwd = String(m.fwd).slice(0, 20);
    if (m && m.viaPhone) o.viaPhone = 1;
    if (m && m.viaSender) o.viaSender = String(m.viaSender).slice(0, 20);
    if (m && m.viaSenderId) o.viaSenderId = String(m.viaSenderId).slice(0, 64);
    if (m && m.viaSenderName) o.viaSenderName = String(m.viaSenderName).slice(0, 80);
    if (m && m.fwdVia) o.fwdVia = String(m.fwdVia).slice(0, 12);
    if (m && m.fwdCard && typeof m.fwdCard === 'object') {
      const ft = String(m.fwdCard.title || '').slice(0, 40);
      if (ft) o.fwdCard = { kind: String(m.fwdCard.kind || '').slice(0, 20), title: ft, sub: String(m.fwdCard.sub || '').slice(0, 160) };
    }
    return o;
  }

  function normCard(raw, cid) {
    if (!raw || typeof raw !== 'object') return null;
    const limit = round2(raw.limit);
    if (!(limit > 0)) return null;
    const createdAt = Number(raw.createdAt) || Date.now();
    let state = raw.state === 'active' ? 'active' : 'pending';
    /* 关闭应用后丢掉领取定时器时，待领取的亲属卡自动补为已生效，避免卡死 */
    if (state === 'pending' && Date.now() - createdAt > 15000) state = 'active';
    const used = Math.min(limit, Math.max(0, round2(raw.used) || 0));
    return {
      id: String(raw.id || uid('fc')),
      cid: cid,
      limit: limit,
      used: used,
      state: state,
      createdAt: createdAt,
      acceptedAt: Number(raw.acceptedAt) || (state === 'active' ? createdAt : 0)
    };
  }

  function normPostShot(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.msgs) || !s.msgs.length) return null;
    const msgs = s.msgs.slice(0, 6).map(function (x) {
      return (x && typeof x === 'object') ? x : null;
    }).filter(Boolean);
    if (!msgs.length) return null;
    const out = {
      source: s.source === 'sms' ? 'sms' : s.source === 'dm' ? 'dm' : s.source === 'vchat' ? 'vchat' : s.source === 'qchat' ? 'qchat' : 'chat',
      at: Number(s.at) || Date.now(),
      msgs: msgs
    };
    if (s.look && typeof s.look === 'object') out.look = s.look;
    if (s.contactId) out.contactId = String(s.contactId).slice(0, 64);
    return out;
  }
  function postShotsOf(p) {
    if (!p) return [];
    const raw = Array.isArray(p.shots) && p.shots.length ? p.shots : (p.shot && typeof p.shot === 'object' ? [p.shot] : []);
    return raw.map(normPostShot).filter(Boolean).slice(0, 6);
  }

  function normalize(raw, contacts) {
    const out = (raw && typeof raw === 'object') ? raw : blankState();
    function known(id) {
      if (Array.isArray(contacts)) return contacts.indexOf(String(id)) >= 0;
      if (contacts && typeof contacts === 'object') return !!contacts[String(id)];
      /* 数据保留按通讯录真实存在判断；vchat 账号关闭只是不显示，不能把聊天 / 动态删掉 */
      try {
        const CA = window.Y && window.Y.contacts;
        if (CA && typeof CA.get === 'function') return !!CA.get(id);
      } catch (e) {}
      return !!findContact(id);
    }
    out.v = VERSION;
    delete out.contacts;
    if (!out.profile || typeof out.profile !== 'object') out.profile = {};
    if (!String(out.profile.name || '').trim()) out.profile.name = '我';
    if (!String(out.profile.handle || '').trim()) out.profile.handle = 'vchat_me';
    out.profile.sign = String(out.profile.sign == null ? '' : out.profile.sign).slice(0, 30);
    out.profile.status = cleanStatusLabel(out.profile.status);
    out.profile.statusCaption = out.profile.status ? cleanStatusCaption(out.profile.statusCaption) : '';
    out.profile.statusId = out.profile.status ? String(out.profile.statusId == null ? '' : out.profile.statusId).slice(0, 24) : '';
    out.profile.cover = (typeof out.profile.cover === 'string' && /^(data:image\/|blob:|https?:\/\/|mref:)/i.test(out.profile.cover)) ? out.profile.cover : '';
    out.profile.avatar = (typeof out.profile.avatar === 'string' && /^(data:image\/|mref:)/i.test(out.profile.avatar)) ? out.profile.avatar : '';
    /* 每位联系人自己的朋友圈封面（只属于 vchat，不动通讯录结构） */
    if (!out.peerCovers || typeof out.peerCovers !== 'object' || Array.isArray(out.peerCovers)) out.peerCovers = {};
    Object.keys(out.peerCovers).forEach(function (k) {
      const v = out.peerCovers[k];
      if (!known(k) || typeof v !== 'string' || !/^(data:image\/|mref:)/i.test(v)) delete out.peerCovers[k];
    });
    delete out.profile.tone;

    /* 联系人状态记录：只保留当前通讯录联系人 / 我的记录，每条 24 小时可见，过期仍留档 */
    if (!Array.isArray(out.statusLog)) out.statusLog = [];
    out.statusLog = out.statusLog.filter(function (x) {
      return x && typeof x === 'object' && x.text && (String(x.cid || '') === 'me' || known(x.cid));
    }).map(function (x) {
      const text = cleanStatusLabel(x.text);
      if (!text) return null;
      const at = Number(x.at) || Date.now();
      const rec = {
        id: String(x.id || uid('vs')),
        cid: String(x.cid),
        text: text,
        at: at,
        until: Number(x.until) > 0 ? Number(x.until) : at + 24 * 3600e3
      };
      const emoji = String(x.emoji == null ? '' : x.emoji).trim().slice(0, 8);
      if (emoji) rec.emoji = emoji;
      const sid = String(x.statusId == null ? '' : x.statusId).trim().slice(0, 24);
      if (sid) rec.statusId = sid;
      const cap = cleanStatusCaption(x.caption);
      if (cap) rec.caption = cap;
      const postId = String(x.postId == null ? '' : x.postId).trim().slice(0, 80);
      if (postId) rec.postId = postId;
      if (x.auto) rec.auto = 1;
      if (x.test) rec.test = 1;
      return rec;
    }).filter(Boolean).slice(-200);

    if (!out.chats || typeof out.chats !== 'object') out.chats = {};
    Object.keys(out.chats).forEach(function (cid) {
      /* 只保留桌面通讯录里还存在的联系人；旧版示例会话自动清掉 */
      if (!known(cid)) { delete out.chats[cid]; return; }
      if (!Array.isArray(out.chats[cid])) { out.chats[cid] = []; return; }
      out.chats[cid] = out.chats[cid].map(normMessage).filter(Boolean);
    });

    if (!out.unread || typeof out.unread !== 'object') out.unread = {};
    Object.keys(out.unread).forEach(function (k) {
      if (!known(k)) { delete out.unread[k]; return; }
      const n = Number(out.unread[k]);
      if (isFinite(n) && n > 0) out.unread[k] = Math.floor(n);
      else delete out.unread[k];
    });
    /* 每个联系人的输入草稿：跟对话一起存，刷新/重开不丢 */
    if (!out.drafts || typeof out.drafts !== 'object' || Array.isArray(out.drafts)) out.drafts = {};
    Object.keys(out.drafts).forEach(function (k) {
      if (!known(k) || typeof out.drafts[k] !== 'string' || !out.drafts[k].trim()) delete out.drafts[k];
      else out.drafts[k] = String(out.drafts[k]).slice(0, 2000);
    });

    /* 待发回复 / 红包领取 / 转账收款 / 亲属卡领取持久队列：面板关掉或刷新后仍能到点落消息 */
    if (!out.pending || typeof out.pending !== 'object' || Array.isArray(out.pending)) out.pending = {};
    Object.keys(out.pending).forEach(function (cid) {
      if (!known(cid)) { delete out.pending[cid]; return; }
      const arr = Array.isArray(out.pending[cid]) ? out.pending[cid] : [];
      const clean = [];
      arr.forEach(function (p) {
        if (!p || typeof p !== 'object') return;
        const type = p.type === 'ack' ? 'ack' : (p.type === 'cardPacket' ? 'cardPacket' : (p.type === 'wenxin' ? 'wenxin' : 'reply'));
        const due = Number(p.due) || 0;
        if (!(due > 0)) return;
        const item = { id: String(p.id || uid('vp')).slice(0, 60), type: type, due: due };
        if (type === 'reply' || type === 'wenxin') {
          if (!p.msg || typeof p.msg !== 'object') return;
          const m = normMessage(p.msg);
          if (!m) return;
          item.msg = m;
          if (type === 'wenxin') {
            if (p.wxqid) item.wxqid = String(p.wxqid).slice(0, 80);
            if (p.wxans && typeof p.wxans === 'object') item.wxans = p.wxans;
            if (p.wxwq && typeof p.wxwq === 'object') item.wxwq = p.wxwq;
          }
        } else if (type === 'ack') {
          item.mid = String(p.mid || '').slice(0, 80);
          if (!item.mid) return;
        }
        clean.push(item);
      });
      clean.sort(function (a, b) { return a.due - b.due; });
      if (clean.length) out.pending[cid] = clean.slice(0, 20);
      else delete out.pending[cid];
    });

    if (!Array.isArray(out.posts)) out.posts = [];
    out.posts = out.posts.filter(function (p) {
      const hasImgs = p && Array.isArray(p.imgs) && p.imgs.some(function (x) { return typeof x === 'string' && /^(data:image\/|mref:)/i.test(x); });
      const hasShots = p && postShotsOf(p).length > 0;
      const hasVideo = p && typeof p.video === 'string' && /^(data:video\/|mref:)/i.test(p.video);
      return p && p.id && (p.text || hasImgs || hasShots || hasVideo) && (p.cid === 'me' || known(p.cid));
    }).map(function (p) {
      const imgs = Array.isArray(p.imgs) ? p.imgs.filter(function (x) {
        return typeof x === 'string' && /^(data:image\/|mref:)/i.test(x);
      }).slice(0, 9) : [];
      let likes = Array.isArray(p.likes) ? p.likes.map(String) : [];
      const hadMe = likes.indexOf('me') >= 0;
      likes = likes.filter(function (x) { return x === 'me' || known(x); });
      likes = likes.filter(function (x) { return x !== 'me'; });
      const liked = !!p.liked || hadMe;
      if (liked) likes.push('me');
      const comments = Array.isArray(p.comments) ? p.comments.filter(function (c) {
        return c && c.text && (c.cid === 'me' || known(c.cid));
      }).map(function (c) {
        const cm = {
          id: String(c.id || uid('c')),
          cid: String(c.cid || 'me'),
          text: String(c.text).slice(0, 120),
          at: Number(c.at) || Date.now()
        };
        if (c.replyTo && (c.replyTo === 'me' || known(c.replyTo))) cm.replyTo = String(c.replyTo);
        if (c.viaPhone) {
          cm.viaPhone = 1;
          cm.viaSender = String(c.viaSender || '').slice(0, 20);
          cm.viaSenderId = String(c.viaSenderId || '').slice(0, 64);
          cm.viaSenderName = String(c.viaSenderName || '').slice(0, 80);
        }
        return cm;
      }) : [];
      const post = {
        id: String(p.id),
        cid: String(p.cid || 'me'),
        text: String(p.text == null ? '' : p.text).slice(0, 280),
        imgs: imgs,
        at: Number(p.at) || Date.now(),
        likes: likes,
        liked: liked,
        comments: comments
      };
      if (typeof p.video === 'string' && /^(data:video\/|mref:)/i.test(p.video)) {
        post.video = String(p.video);
        const vposter = (typeof p.vposter === 'string' && /^(data:image\/|mref:)/i.test(p.vposter)) ? p.vposter : '';
        if (vposter) post.vposter = vposter;
        const vdur = Number(p.vdur) || 0;
        if (vdur) post.vdur = vdur;
      }
      const shots = postShotsOf(p);
      if (shots.length) {
        post.shot = shots[0];
        if (shots.length > 1) post.shots = shots;
      } else if (p.shot) post.shot = 1;
      if (p.snow) post.snow = 1;
      if (p.snowWorkId) post.snowWorkId = String(p.snowWorkId).slice(0, 60);
      if (p.viaPhone) {
        post.viaPhone = 1;
        post.viaSender = String(p.viaSender || '').slice(0, 20);
        post.viaSenderId = String(p.viaSenderId || '').slice(0, 64);
        post.viaSenderName = String(p.viaSenderName || '').slice(0, 80);
      }
      if (p.likeVia && typeof p.likeVia === 'object' && p.likeVia.viaPhone) {
        post.likeVia = {
          at: Number(p.likeVia.at) || 0,
          viaPhone: 1,
          viaSender: String(p.likeVia.viaSender || 'contact').slice(0, 20),
          viaSenderId: String(p.likeVia.viaSenderId || '').slice(0, 64),
          viaSenderName: String(p.likeVia.viaSenderName || '').slice(0, 80)
        };
      }
      const statusId = String(p.statusId == null ? '' : p.statusId).trim().slice(0, 24);
      const statusText = cleanStatusLabel(p.statusText);
      if (statusId || statusText) {
        if (statusId) post.statusId = statusId;
        if (statusText) post.statusText = statusText;
      }
      const loc = String(p.loc == null ? '' : p.loc).replace(/\s+/g, ' ').trim().slice(0, 40);
      if (loc) post.loc = loc;
      const remind = Array.isArray(p.remind) ? p.remind.map(String).filter(function (x, i, arr) {
        return x && known(x) && arr.indexOf(x) === i;
      }).slice(0, 10) : [];
      if (remind.length) post.remind = remind;
      const vis = ['private', 'only', 'exclude'].indexOf(p.vis) >= 0 ? p.vis : '';
      if (vis === 'private') post.vis = 'private';
      else if (vis === 'only' || vis === 'exclude') {
        const visIds = Array.isArray(p.visIds) ? p.visIds.map(String).filter(function (x, i, arr) {
          return x && known(x) && arr.indexOf(x) === i;
        }).slice(0, 100) : [];
        if (visIds.length) {
          post.vis = vis;
          post.visIds = visIds;
        }
      }
      return post;
    });

    if (!out.cards || typeof out.cards !== 'object') out.cards = {};
    Object.keys(out.cards).forEach(function (k) {
      if (!known(k)) { delete out.cards[k]; return; }
      const card = normCard(out.cards[k], k);
      if (card) out.cards[k] = card;
      else delete out.cards[k];
    });

    if (!Array.isArray(out.paySlips)) out.paySlips = [];
    out.paySlips = out.paySlips.filter(function (s) {
      return s && round2(s.amount) > 0 && s.cid && known(s.cid);
    }).map(function (s) {
      return {
        id: String(s.id || uid('s')),
        at: Number(s.at) || Date.now(),
        amount: round2(s.amount),
        scene: String(s.scene || '红包').slice(0, 12),
        user: String(s.user || '联系人').slice(0, 20),
        cid: String(s.cid),
        cardId: String(s.cardId || ''),
        read: !!s.read
      };
    }).slice(0, 100);
    let pu = Math.floor(Number(out.payUnread) || 0);
    out.payUnread = (pu > 0 && out.paySlips.length) ? Math.min(pu, out.paySlips.length) : 0;

    out.settings = out.settings && typeof out.settings === 'object' ? out.settings : {};
    if (typeof out.settings.enterSend !== 'boolean') out.settings.enterSend = true;
    if (typeof out.settings.days3 !== 'boolean') out.settings.days3 = true;
    if (!out.look || typeof out.look !== 'object') out.look = {};
    if (['auto', 'on', 'off'].indexOf(out.look.dark) < 0) out.look.dark = 'auto';
    const fs = Number(out.look.fontScale);
    out.look.fontScale = isFinite(fs) ? Math.min(1.3, Math.max(0.9, Math.round(fs * 100) / 100)) : 1;
    function validBg(v) {
      return typeof v === 'string' && /^(data:image\/|mref:)/i.test(v) && v.length <= 4000000;
    }
    out.look.chatBg = validBg(out.look.chatBg) ? out.look.chatBg : '';
    const bgBy = {};
    if (out.look.chatBgBy && typeof out.look.chatBgBy === 'object') {
      Object.keys(out.look.chatBgBy).forEach(function (k) {
        if (known(k) && validBg(out.look.chatBgBy[k])) bgBy[k] = out.look.chatBgBy[k];
      });
    }
    out.look.chatBgBy = bgBy;
    function cleanDraft(d) {
      if (!d || typeof d !== 'object') return null;
      const text = String(d.text == null ? '' : d.text).slice(0, 280);
      const video = (typeof d.video === 'string' && /^(data:video\/|mref:)/i.test(d.video)) ? d.video : '';
      const imgs = video ? [] : (Array.isArray(d.imgs) ? d.imgs.filter(function (x) {
        return typeof x === 'string' && /^(data:image\/|mref:)/i.test(x);
      }).slice(0, 9) : []);
      const vposter = (video && typeof d.vposter === 'string' && /^(data:image\/|mref:)/i.test(d.vposter)) ? d.vposter : '';
      const vdur = video ? (Number(d.vdur) || 0) : 0;
      if (!text.trim() && !imgs.length && !video) return null;
      const loc = String(d.loc == null ? '' : d.loc).replace(/\s+/g, ' ').trim().slice(0, 40);
      const remind = Array.isArray(d.remind) ? d.remind.map(String).filter(function (x, i, arr) {
        return x && known(x) && arr.indexOf(x) === i;
      }).slice(0, 10) : [];
      let vis = ['private', 'only', 'exclude'].indexOf(d.vis) >= 0 ? d.vis : 'public';
      let visIds = (vis === 'only' || vis === 'exclude') && Array.isArray(d.visIds)
        ? d.visIds.map(String).filter(function (x, i, arr) {
            return x && known(x) && arr.indexOf(x) === i;
          }).slice(0, 100)
        : [];
      if ((vis === 'only' || vis === 'exclude') && !visIds.length) { vis = 'public'; visIds = []; }
      return { text: text, imgs: imgs, video: video, vposter: vposter, vdur: vdur, loc: loc, remind: remind, vis: vis, visIds: visIds, at: Number(d.at) || Date.now() };
    }
    const pd = cleanDraft(out.postDraft);
    if (pd) out.postDraft = pd; else delete out.postDraft;
    return out;
  }

  function syncIdentityProfile() {
    if (POV) return false;
    const ID = identityApi();
    if (!ID || !DB || !DB.profile) return false;
    const v = identityMe() || {};
    let dirty = false;
    if (DB.profile.avatar) {
      if (!v.meAvatarRef && typeof ID.setAvatar === 'function') {
        try { if (ID.setAvatar('chat', 'me', DB.profile.avatar, { silent: true })) { DB.profile.avatar = ''; dirty = true; } } catch (e) {}
      } else if (v.meAvatarRef) {
        DB.profile.avatar = '';
        dirty = true;
      }
    }
    const pn = String(DB.profile.name || '').trim();
    const vName = String(v.me || '').trim();
    const isDef = function (n) { return !n || n === '用户' || n === '我' || n === '序'; };
    if (!isDef(pn)) {
      /* 旧版 vchat 自己的名字只迁一次到全局名片；之后设置里恢复默认不再被本地副本顶回来 */
      if (isDef(vName) && typeof ID.setName === 'function') {
        try { ID.setName('chat', 'me', pn, { remember: true, silent: true }); } catch (e) {}
      }
      DB.profile.name = '我';
      dirty = true;
    }
    return dirty;
  }
  function loadDb() {
    refreshContacts();
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    let parsed = null;
    if (raw) { try { parsed = JSON.parse(raw); } catch (e) { parsed = null; } }
    DB = normalize(parsed);
    if (POV) {
      refreshContacts();
      povApplyView();
      return;
    }
    if (syncIdentityProfile()) saveNow();
    refreshContacts();
    if (!raw || !parsed || parsed.v !== VERSION) saveNow();
  }
  function saveNow() {
    if (!DB) return false;
    try {
      const data = POV ? povBuildOut() : DB;
      data.v = VERSION;
      if (window.Y && window.Y.store && typeof window.Y.store.saveRaw === 'function') {
        return window.Y.store.saveRaw(KEY, data) !== false;
      }
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) { return false; }
  }
  function saveSoon() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = 0; saveNow(); }, 140);
  }

  /* 待发回复 / 领取状态持久队列的读写 */
  function pendingMap() {
    if (!DB) return null;
    if (!DB.pending || typeof DB.pending !== 'object' || Array.isArray(DB.pending)) DB.pending = {};
    return DB.pending;
  }
  function pendingOf(cid) {
    const map = pendingMap();
    if (!map || !cid) return [];
    const arr = map[String(cid)];
    return Array.isArray(arr) ? arr : [];
  }
  function hasPendingReply(cid) {
    return pendingOf(cid).some(function (p) { return p && p.type === 'reply'; });
  }
  function hasPendingTyping(cid) {
    return pendingOf(cid).some(function (p) { return p && (p.type === 'reply' || p.type === 'cardPacket'); });
  }
  function pushPending(cid, items) {
    const map = pendingMap();
    if (!map || !cid || !items || !items.length) return;
    const key = String(cid);
    const arr = Array.isArray(map[key]) ? map[key] : [];
    items.forEach(function (x) { if (x && x.id) arr.push(x); });
    arr.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
    if (arr.length > 20) arr.length = 20;
    map[key] = arr;
  }

  /* ---------------- 工具 ---------------- */
  function meName() {
    if (POV) return povOwnerName();
    const v = identityMe();
    const n = v && v.me ? String(v.me).trim() : '';
    if (n && n !== '用户' && n !== '我' && n !== '序') return n;
    return (DB && DB.profile && DB.profile.name) || '我';
  }
  function contactName(id) {
    if (id === 'me') return meName();
    const c = findContact(id);
    return c ? c.name : '联系人';
  }
  function avatarHtml(who, cls) {
    const w = who || {};
    const isMe = w === DB.profile || (!w.id && w.handle === DB.profile.handle);
    const raw = w.avatarSrc ? String(w.avatarSrc) : (isMe ? (ME_AVATAR || (POV ? '' : DB.profile.avatar) || '') : '');
    const klass = 'vc-ava ' + (raw ? 'has-img ' : '') + (cls ? cls + ' ' : '');
    if (raw) {
      const direct = resolveMediaRef(raw);
      const img = direct
        ? '<img src="' + esc(direct) + '" alt="">'
        : (raw.indexOf('mref:') === 0 ? '<img data-vc-mref="' + esc(raw) + '" alt="">' : '<img src="' + esc(raw) + '" alt="">');
      return '<span class="' + klass + '" aria-hidden="true">' + img + '</span>';
    }
    return '<span class="' + klass + '" aria-hidden="true">' +
      '<svg class="vc-ava-def" viewBox="0 0 48 48"><rect width="48" height="48" fill="#c8c8c8"/><circle cx="24" cy="18" r="8" fill="#fff"/><path d="M5 48c1-10.5 8-16 19-16s18 5.5 19 16z" fill="#fff"/></svg>' +
    '</span>';
  }
  function unreadTotalOf(doc) {
    let n = 0;
    Object.keys((doc && doc.unread) || {}).forEach(function (k) {
      if (typeof window !== 'undefined' && window.Y && window.Y.contacts && window.Y.contacts.list && !findContact(k)) return;
      n += Math.max(0, Math.floor(Number(doc.unread[k]) || 0));
    });
    n += Math.max(0, Math.floor(Number(doc && doc.payUnread) || 0));
    return n;
  }
  function unreadTotal() { return unreadTotalOf(DB); }
  function diceValueOf(m) {
    const raw = m && m.dice ? m.dice.value : (typeof m === 'object' ? m.value : m);
    const n = Math.round(Number(raw));
    if (!isFinite(n)) return 1;
    return Math.min(6, Math.max(1, n));
  }
  function previewOf(m) {
    if (!m) return '';
    if (m.kind === 'img') return m.sticker ? '[表情]' : (m.snow ? '[雪迹]' : '[图片]');
    if (m.kind === 'dice') return '[骰子]';
    if (m.kind === 'emoji') return '[表情]';
    if (m.kind === 'packet') {
      const bless = String((m.packet && m.packet.bless) || '').trim();
      return '[微信红包]' + (bless ? ' ' + bless : '');
    }
    if (m.kind === 'transfer') {
      const amt = round2(m.transfer && m.transfer.amount);
      return '[转账] ' + (amt > 0 ? formatMoney(amt) : '');
    }
    if (m.kind === 'family') return '[亲属卡]';
    if (m.kind === 'gift') {
      const text = giftPreviewText(m.gift);
      return '[礼物]' + (text ? ' ' + text : '');
    }
    if (m.kind === 'file') {
      const name = String((m.file && m.file.name) || '').trim();
      return '[文件]' + (name ? ' ' + name : '');
    }
    if (m.kind === 'voice') {
      const dur = Math.max(1, Math.round(Number(m.voice && m.voice.dur) || 1));
      return '[语音] ' + dur + '″';
    }
    if (m.kind === 'music') {
      const mu = m.music || {};
      return '[音乐] ' + [mu.title || '分享音乐', mu.artist || ''].filter(Boolean).join(' - ');
    }
    if (m.kind === 'wenxin') {
      const wq = m.wenxin || {};
      return '[问心] ' + (wq.qtext || String(m.text || '').replace(/^\[问心\]\s*/, '') || '题卡');
    }
    if (m.kind === 'touch') {
      const tc = m.touch || {};
      const acts = Array.isArray(tc.actions) && tc.actions.length ? tc.actions.join('、') : '触碰';
      return '[触碰] ' + acts + (tc.note ? '：' + tc.note : '');
    }
    return String(m.text || '').replace(/\s+/g, ' ').trim();
  }

  /* 字卡库回话计划（纯逻辑，供单测）：联系人在 vchat 里也从字卡库抽卡回复。
     pools 由页面从 Y.materials.pool 收集：text 主字卡 / 内置回话，kao 颜文字，emoji，
     sticker / image 表情包图片，voice 语音字卡。一轮最多追加一种媒体卡，替换最后一条文字气泡。 */
  function planCardReply(pools, opts) {
    pools = pools || {};
    opts = opts || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const count = Math.max(1, Math.min(5, Math.round(Number(opts.count) || 1)));
    const clean = function (arr) {
      return (Array.isArray(arr) ? arr : []).map(function (x) {
        return typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : '';
      }).filter(Boolean);
    };
    const text = clean(pools.text);
    const kao = clean(pools.kao);
    const emoji = clean(pools.emoji);
    const pics = (Array.isArray(pools.sticker) ? pools.sticker : [])
      .concat(Array.isArray(pools.image) ? pools.image : [])
      .filter(function (x) { return x && x.src; });
    const voices = (Array.isArray(pools.voice) ? pools.voice : [])
      .filter(function (x) { return x && (x.audio || x.src); });
    if (!text.length && !kao.length && !emoji.length && !pics.length && !voices.length) return [];
    const rand = function (arr) {
      const i = Math.floor(Math.min(0.999999, Math.max(0, rng())) * arr.length);
      return arr[Math.max(0, Math.min(arr.length - 1, i))];
    };
    const used = {};
    const pickText = function (arr) {
      if (!arr || !arr.length) return '';
      for (let i = 0; i < 8; i++) {
        const v = rand(arr);
        if (!used[v]) { used[v] = 1; return v; }
      }
      return rand(arr);
    };
    const mediaVoice = function (v) {
      return {
        from: 'them', kind: 'voice',
        voice: {
          dur: Math.max(1, Math.min(60, Math.round(Number(v.dur) || 3))),
          audio: String(v.audio || v.src || '')
        }
      };
    };
    const items = [];
    const textPool = text.length ? text : kao.concat(emoji);
    for (let i = 0; i < count; i++) {
      const t = pickText(textPool);
      if (!t) break;
      items.push({ from: 'them', kind: 'text', text: t });
    }
    if (!items.length) {
      if (pics.length) {
        const p = rand(pics);
        items.push({ from: 'them', kind: 'img', img: String(p.src) });
      } else if (voices.length) {
        items.push(mediaVoice(rand(voices)));
      }
      return items;
    }
    const roll = rng() * 100;
    let media = null;
    if (roll < 12 && emoji.length) media = { from: 'them', kind: 'text', text: pickText(emoji) };
    else if (roll < 21 && kao.length) media = { from: 'them', kind: 'text', text: pickText(kao) };
    else if (roll < 29 && pics.length) { const p = rand(pics); media = { from: 'them', kind: 'img', img: String(p.src) }; }
    else if (roll < 36 && voices.length) media = mediaVoice(rand(voices));
    if (media) items[items.length - 1] = media;
    return items;
  }

  /* 取某联系人当前生效状态（未过期的最新一条，供纯逻辑单测与页面共用） */
  function activeStatusOfDoc(doc, cid, now) {
    const list = doc && Array.isArray(doc.statusLog) ? doc.statusLog : [];
    const who = String(cid || '');
    const t = Number(now) || Date.now();
    let best = null;
    for (let i = 0; i < list.length; i++) {
      const x = list[i];
      if (!x || String(x.cid || '') !== who) continue;
      if (!(Number(x.until) > t)) continue;
      if (!best || Number(x.at) >= Number(best.at)) best = x;
    }
    return best ? Object.assign({}, best) : null;
  }

  /* 加号面板按 2 行 × 4 列分页（微信式）；纯逻辑，供单测 */
  function paginate(list, size) {
    const arr = Array.isArray(list) ? list : [];
    const n = Math.max(1, Math.floor(Number(size) || 1));
    const pages = [];
    for (let i = 0; i < arr.length; i += n) pages.push(arr.slice(i, i + n));
    return pages.length ? pages : [[]];
  }

  const VChatCore = {
    KEY: KEY, VERSION: VERSION, blankState: blankState, normalize: normalize,
    unreadTotalOf: unreadTotalOf, previewOf: previewOf, normMessage: normMessage,
    planCardReply: planCardReply, activeStatusOf: activeStatusOfDoc, paginate: paginate,
    uid: uid, pad2: pad2, timeLabel: timeLabel, msgTimeLabel: msgTimeLabel,
    round2: round2, formatMoney: formatMoney, formatSize: formatSize, parseYuan: parseYuan,
    pinyinLetter: pinyinLetter, cardRemaining: cardRemaining,
    STATUS_TEXT_MAX: STATUS_TEXT_MAX, cleanStatusLabel: cleanStatusLabel, cleanStatusCaption: cleanStatusCaption
  };
  if (typeof module === 'object' && module.exports) module.exports = VChatCore;
  if (typeof window !== 'undefined') window.VChatCore = VChatCore;
  function safeToast(msg, ms) {
    try { if (H.toast) H.toast(msg, ms); } catch (e) {}
  }

  /* ---------------- 视图状态 ---------------- */
  const UI = {
    root: null, app: null,
    tab: 'chats', view: 'chats', cid: '',
    stack: [],
    subTitle: '',
    search: '', draft: {}, panel: '',
    msgSearch: '', msgFromCid: '', msgFrom: null, loadingOlder: false,
    plusPage: 0, favQuery: '', favItems: [], favShown: [],
    chatSearch: false,
    voiceMode: false, holdStart: 0, holdEl: null, expandStack: '',
    authorCid: '', authorTab: 'posts',
    quote: null, selectCtl: null, lpDetach: null,
    postMenu: '', plusMenu: false,
    sheet: '', preview: '', slipId: '', statusCid: '', statusSid: '', statusDraft: null,
    previewList: [], previewIdx: 0, pvStart: null, pvSwipedAt: 0,
    expandedPosts: {}, commentFor: '', commentReply: null, commentDraft: '', commentFocus: false,
    momentSeenAt: 0, newPosts: 0,
    compose: blankCompose(), composeDrag: null, composeEmojiOpen: false, locQuery: '', visPickType: '', visPickIds: [],
    statusBusy: false,
    lastView: '', prevView: '', navAnim: '',
    recentEmojis: [], lastAvaTap: null,
    ep: { tab: 'emoji', src: 'all', group: 'all', flat: [], scroll: {}, cats: null, _cid: '' },
    camOpen: false, camShot: '', camFacing: 'environment', camError: '', camMode: 'chat',
    bgScope: 'global', fileHost: null, peerCoverCid: '',
    modal: null,
    pending: {}, timers: []
  };

  /* ---------------- 模板：顶栏 / 底栏 ---------------- */
  function topTemplate() {
    if (UI.view === 'chat') {
      const c = findContact(UI.cid);
      const st = c ? contactStatusOf(UI.cid) : null;
      const nameHtml = c
        ? '<button type="button" class="vc-top-title vc-top-name-btn" data-vc="open-author" data-cid="' + esc(UI.cid) + '" aria-label="查看 ' + esc(c.name) + ' 的朋友圈与状态">' + esc(c.name) + '</button>'
        : '<b class="vc-top-title">聊天</b>';
      return '<header class="vc-top vc-top-chat">' +
        '<button type="button" class="vc-top-backtext vc-top-backicon" data-vc="back" aria-label="返回">' + ICO.back + '</button>' +
        '<div class="vc-top-center">' +
          '<span class="vc-top-name">' + nameHtml +
            (st ? (function () {
              const vis = statusEmojiOrIcon(st);
              return '<button type="button" class="vc-top-status' + (vis ? '' : ' vc-top-status-text') + '" data-vc="open-status" data-cid="' + esc(UI.cid) + '" aria-label="查看状态：' + esc(st.text) + '">' + (vis || esc(st.text)) + '</button>';
            })() : '') +
            '</span>' +
          '<span class="vc-top-sub" data-vc-typing' + (hasPendingTyping(UI.cid) ? '' : ' hidden') + '>对方正在输入…</span>' +
        '</div>' +
        '<button type="button" class="vc-top-btn vc-top-more" data-vc="chat-more" aria-label="聊天设置">' + ICO.dots + '</button>' +
      '</header>';
    }
    if (UI.view === 'moments') {
      return '<header class="vc-top vc-top-cover">' +
        '<span class="vc-top-sp" aria-hidden="true"></span>' +
        '<b class="vc-top-title vc-top-cover-title">朋友圈</b>' +
        '<button type="button" class="vc-top-btn" data-vc="new-post" aria-label="发布动态">' + ICO.camera + '</button>' +
      '</header>';
    }
    if (UI.view === 'author') {
      const isMe = UI.authorCid === 'me';
      const aw = isMe ? DB.profile : (findContact(UI.authorCid) || { name: '朋友圈' });
      return '<header class="vc-top vc-top-cover">' +
        '<button type="button" class="vc-top-backtext vc-top-backicon" data-vc="back" aria-label="返回">' + ICO.back + '</button>' +
        '<b class="vc-top-title vc-top-cover-title">' + esc(aw && aw.name || '朋友圈') + '</b>' +
        (isMe ? '<button type="button" class="vc-top-btn" data-vc="new-post" aria-label="发布动态">' + ICO.camera + '</button>' : '<span class="vc-top-sp" aria-hidden="true"></span>') +
      '</header>';
    }
    if (UI.view === 'me') return '';
    if (UI.view === 'status') return '';
    if (UI.view === 'chats') {
      if (UI.chatSearch) {
        return '<header class="vc-top vc-top-search">' +
          '<button type="button" class="vc-top-icon" data-vc="close-chat-search" aria-label="返回">' + ICO.back + '</button>' +
          '<div class="vc-searchbar">' + ICO.search +
            '<input type="search" data-vc-search placeholder="搜索聊天记录" value="' + esc(UI.search) + '" autocomplete="off" enterkeyhint="search" aria-label="搜索聊天记录">' +
          '</div>' +
          '<button type="button" class="vc-search-cancel" data-vc="close-chat-search">取消</button>' +
        '</header>';
      }
      return '<header class="vc-top vc-top-chats">' +
        '<b class="vc-top-title vc-top-left">微信</b>' +
        '<div class="vc-top-actions">' +
          '<button type="button" class="vc-top-icon" data-vc="toggle-plus-menu" aria-label="更多">' + ICO.plus + '</button>' +
        '</div>' +
      '</header>';
    }
    if (UI.view === 'contacts') {
      return '<header class="vc-top vc-top-main">' +
        '<span class="vc-top-sp" aria-hidden="true"></span>' +
        '<b class="vc-top-title">通讯录</b>' +
        '<button type="button" class="vc-top-icon" data-vc="contacts-info" aria-label="添加朋友">' + ICO.plus + '</button>' +
      '</header>';
    }
    const titles = {
      collection: '收藏', settings: '设置', profile: '个人资料',
      pay: '微信支付', cards: '亲属卡', works: '作品', emojis: '表情',
      newfriends: '新的朋友', groups: '群聊', tags: '标签',
      slip: '账单详情', chatbg: '聊天背景', darkmode: '深色模式',
      fontsize: '字体大小', about: '关于 vchat'
    };
    let title = titles[UI.view] || '';
    if (UI.view === 'official' || UI.view === 'service') title = UI.subTitle || '公众号';
    const right = UI.view === 'cards'
      ? '<button type="button" class="vc-top-btn" data-vc="open-family" aria-label="赠送亲属卡">' + ICO.plus + '</button>'
      : '<span class="vc-top-sp" aria-hidden="true"></span>';
    return '<header class="vc-top vc-top-subpage">' +
      '<button type="button" class="vc-top-btn" data-vc="back" aria-label="返回">' + ICO.back + '</button>' +
      '<div class="vc-top-center"><b class="vc-top-title">' + esc(title) + '</b></div>' +
      right +
    '</header>';
  }

  function tabsTemplate() {
    const unread = unreadTotal();
    const list = [
      { id: 'chats', label: '微信', line: ICO.chatTab, fill: TAB_FILL.chats, badge: unread },
      { id: 'contacts', label: '通讯录', line: ICO.contactsTab, fill: TAB_FILL.contacts },
      { id: 'moments', label: '朋友圈', line: ICO.image, fill: TAB_FILL.moments },
      { id: 'me', label: '我', line: ICO.meTab, fill: TAB_FILL.me }
    ];
    return '<nav class="vc-tabs" aria-label="vchat 导航">' + list.map(function (t) {
      const on = UI.view === t.id;
      return '<button type="button" class="vc-tab' + (on ? ' on' : '') + '" data-vc="tab" data-tab="' + t.id + '" aria-selected="' + (on ? 'true' : 'false') + '">' +
        '<span class="vc-tab-ic"><span class="vc-tab-line">' + t.line + '</span><span class="vc-tab-fill">' + t.fill + '</span></span>' +
        '<span>' + t.label + '</span>' +
        (t.badge ? '<i class="vc-tab-badge">' + (t.badge > 99 ? '99+' : t.badge) + '</i>' : '') +
      '</button>';
    }).join('') + '</nav>';
  }

  /* ---------------- 模板：消息 / 通讯录 / 发现 / 我 ---------------- */
  function searchbarHtml(placeholder) {
    return '<div class="vc-searchbar">' + ICO.search +
      '<input type="search" data-vc-search placeholder="' + esc(placeholder) + '" value="' + esc(UI.search) + '" autocomplete="off" enterkeyhint="search" aria-label="' + esc(placeholder) + '"></div>';
  }
  function searchWrapHtml() {
    return '<div class="vc-search-wrap">' + searchbarHtml('搜索') + '</div>';
  }

  function previewText(cid, last) {
    if (hasPendingTyping(cid)) return '对方正在输入…';
    return previewOf(last) || '';
  }
  function previewRowHtml(cid, last) {
    if (hasPendingTyping(cid)) {
      return '<span class="vc-preview typing"><span class="vc-prev-txt">对方正在输入</span><span class="vc-typing-dots" aria-hidden="true"><i></i><i></i><i></i></span></span>';
    }
    const raw = previewOf(last) || '';
    if (!last || last.kind === 'text' || !raw) {
      return '<span class="vc-preview"><span class="vc-prev-txt">' + esc(raw) + '</span></span>';
    }
    let ic = '', body = raw;
    if (last.kind === 'img') { ic = ICO.image; body = '图片'; }
    else if (last.kind === 'file') { ic = ICO.file; body = String((last.file && last.file.name) || '文件'); }
    else if (last.kind === 'voice') { ic = ICO.wave; body = Math.max(1, Math.round(Number(last.voice && last.voice.dur) || 1)) + '″'; }
    else if (last.kind === 'dice') { ic = ICO.dice; body = diceValueOf(last) + '点'; }
    else if (last.kind === 'packet') { ic = ICO.packet; body = String((last.packet && last.packet.bless) || '红包'); }
    else if (last.kind === 'transfer') { ic = ICO.transfer; body = formatMoney(last.transfer && last.transfer.amount); }
    else if (last.kind === 'family') { ic = ICO.familyCard; body = '亲属卡'; }
    else if (last.kind === 'gift') { ic = ICO.gift; body = giftPreviewText(last.gift); }
    if (!ic) return '<span class="vc-preview"><span class="vc-prev-txt">' + esc(raw) + '</span></span>';
    return '<span class="vc-preview"><span class="vc-prev-ic" aria-hidden="true">' + ic + '</span><span class="vc-prev-txt">' + esc(body) + '</span></span>';
  }

  function payRowHtml() {
    const slips = (DB.paySlips || []).slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    if (!slips.length) return '';
    const last = slips[0];
    const un = Number(DB.payUnread) || 0;
    const preview = '亲属卡扣款凭证';
    return '<button type="button" class="vc-conv vc-conv-pay" data-vc="go" data-go="pay" data-search="' + esc('微信支付 ' + preview) + '">' +
      '<span class="vc-conv-ava"><span class="vc-ava vc-ava-pay" aria-hidden="true">' + ICO.payBig + '</span></span>' +
      '<span class="vc-conv-main">' +
        '<span class="vc-conv-top"><b>微信支付</b><em>' + esc(timeLabel(last.at)) + '</em></span>' +
        '<span class="vc-conv-bot"><span class="vc-preview">' + esc(preview) + '</span>' +
          (un ? '<i class="vc-badge" aria-label="' + un + ' 条未读">' + (un > 99 ? '99+' : un) + '</i>' : '') +
        '</span>' +
      '</span>' +
    '</button>';
  }

  function chatsTemplate() {
    const rows = [];
    CONTACTS.forEach(function (c) {
      const msgs = DB.chats[c.id] || [];
      if (!msgs.length) return;
      rows.push({ c: c, last: msgs[msgs.length - 1] });
    });
    rows.sort(function (a, b) { return (b.last.at || 0) - (a.last.at || 0); });
    const list = payRowHtml() + rows.map(function (r) {
      const c = r.c, last = r.last;
      const unread = Number(DB.unread[c.id]) || 0;
      const preview = previewText(c.id, last);
      const search = [c.name, preview].join(' ');
      const st = contactStatusOf(c.id);
      return '<button type="button" class="vc-conv" data-vc="open-chat" data-cid="' + esc(c.id) + '" data-from="chats" data-search="' + esc(search) + '">' +
        '<span class="vc-conv-ava">' + avatarHtml(c) + '</span>' +
        '<span class="vc-conv-main">' +
          '<span class="vc-conv-top"><span class="vc-name-wrap"><b>' + esc(c.name) + '</b>' +
            (st ? '<span class="vc-mini-status" title="' + esc(st.text) + '">' + statusEmojiOrIcon(st) + '<span>' + esc(st.text) + '</span></span>' : '') +
          '</span><em>' + esc(timeLabel(last.at)) + '</em></span>' +
          '<span class="vc-conv-bot">' + previewRowHtml(c.id, last) +
            (unread ? '<i class="vc-badge" aria-label="' + unread + ' 条未读">' + (unread > 99 ? '99+' : unread) + '</i>' : '') +
          '</span>' +
        '</span>' +
      '</button>';
    }).join('');
    let empty = '';
    if (!list) {
      if (!CONTACTS.length) {
        empty = '<div class="vc-empty vc-empty-tall"><b>还没有聊天</b><span>桌面通讯录里还没有联系人，先去添加联系人吧。</span></div>';
      } else {
        empty = '<div class="vc-empty vc-empty-tall"><b>还没有聊天</b><span>去通讯录找个人说句话吧。</span>' +
          '<button type="button" class="vc-link-btn" data-vc="tab" data-tab="contacts">打开通讯录</button></div>';
      }
    }
    const searchBtn = UI.chatSearch ? '' :
      '<div class="vc-search-wrap vc-chats-searchwrap">' +
        '<button type="button" class="vc-searchbar vc-chats-searchbtn" data-vc="open-chat-search">' + ICO.search + '<span>搜索</span></button>' +
      '</div>';
    return '<div class="vc-body vc-chats-body">' +
      searchBtn +
      (list ? '<div class="vc-list vc-conv-list">' + list + '</div>' : empty) +
      '<div class="vc-empty vc-empty-tall" data-vc-search-empty hidden><b>没有找到相关聊天</b><span>换个关键词试试。</span></div>' +
    '</div>';
  }

  function tileHtml(go, title, ic, cls) {
    return '<button type="button" class="vc-tile" data-vc="go" data-go="' + esc(go) + '" data-title="' + esc(title) + '">' +
      '<span class="vc-tile-ic ' + cls + '">' + ic + '</span><b>' + esc(title) + '</b></button>';
  }

  function contactsTemplate() {
    const sorted = CONTACTS.slice().sort(function (a, b) {
      if (COLLATOR) { try { return COLLATOR.compare(a.name, b.name); } catch (e) {} }
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    const groups = {};
    sorted.forEach(function (c) {
      const L = pinyinLetter(c.name);
      if (!groups[L]) groups[L] = [];
      groups[L].push(c);
    });
    const letters = Object.keys(groups).sort(function (a, b) {
      const ia = ALPHABET.indexOf(a), ib = ALPHABET.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    const tiles = '<div class="vc-tiles" data-vc-tiles>' +
      tileHtml('newfriends', '新的朋友', ICO.friends, 'orange') +
      tileHtml('groups', '群聊', ICO.group, 'green') +
      tileHtml('tags', '标签', ICO.tag, 'blue') +
      tileHtml('official', '公众号', ICO.official, 'indigo') +
      tileHtml('service', '服务号', ICO.service, 'cyan') +
    '</div>';
    const groupsHtml = letters.map(function (L) {
      const rows = groups[L].map(function (c) {
        const st = contactStatusOf(c.id);
        return '<button type="button" class="vc-conv vc-contact" data-vc="open-chat" data-cid="' + esc(c.id) + '" data-from="contacts" data-search="' + esc(c.name) + '">' +
          avatarHtml(c) +
          '<span class="vc-conv-main"><span class="vc-conv-top"><span class="vc-name-wrap"><b>' + esc(c.name) + '</b>' +
            (st ? '<span class="vc-mini-status">' + statusEmojiOrIcon(st) + '<span>' + esc(st.text) + '</span></span>' : '') +
          '</span></span></span>' +
        '</button>';
      }).join('');
      return '<section class="vc-group" data-vc-group="' + esc(L) + '">' +
        '<div class="vc-group-head" data-group-letter="' + esc(L) + '">' + esc(L) + '</div>' +
        '<div class="vc-list vc-contact-list">' + rows + '</div>' +
      '</section>';
    }).join('');
    const index = '<div class="vc-index" aria-label="字母索引">' + ALPHABET.map(function (L) {
      const has = !!groups[L];
      return '<button type="button" class="vc-index-btn' + (has ? '' : ' dim') + '" data-vc="jump" data-letter="' + L + '" aria-label="跳转到 ' + L + '">' + L + '</button>';
    }).join('') + '</div>';
    const empty = !CONTACTS.length
      ? '<div class="vc-empty vc-empty-tall"><b>桌面通讯录还是空的</b><span>先在桌面通讯录里添加联系人，这里会自动同步。</span></div>'
      : '<div class="vc-empty vc-empty-tall" data-vc-search-empty hidden><b>没有找到联系人</b><span>换个关键词试试。</span></div>';
    return '<div class="vc-body vc-contacts-body">' +
      '<div class="vc-contacts-scroll" data-vc-contacts-scroll>' +
        searchWrapHtml() + tiles + groupsHtml + empty +
      '</div>' +
      (CONTACTS.length ? index : '') +
    '</div>';
  }

  function meRow(go, title, icon, cls) {
    return '<button type="button" class="vc-row vc-me-row" data-vc="go" data-go="' + esc(go) + '">' +
      '<span class="vc-me-ic ' + cls + '">' + icon + '</span>' +
      '<span class="vc-row-main"><b>' + esc(title) + '</b></span>' +
      '<span class="vc-chev">' + ICO.chev + '</span>' +
    '</button>';
  }

  function meTemplate() {
    const meStVis = DB.profile.status ? statusEmojiOrIcon({ text: DB.profile.status, statusId: DB.profile.statusId }) : '';
    const status = DB.profile.status
      ? '<span class="vc-status-pill on">' + (meStVis ? '<span class="vc-pill-ic" aria-hidden="true">' + meStVis + '</span>' : '') + esc(DB.profile.status) + '</span>'
      : '<span class="vc-status-pill"><b>＋</b> 状态</span>';
    return '<div class="vc-body vc-me-body">' +
      '<div class="vc-me-head">' +
        '<button type="button" class="vc-me-ava-btn" data-vc="go" data-go="profile" aria-label="个人资料">' + avatarHtml(DB.profile, 'xl') + '<span class="vc-me-online" aria-hidden="true"></span></button>' +
        '<div class="vc-me-info">' +
          '<button type="button" class="vc-me-namebtn" data-vc="go" data-go="profile">' +
            '<b>' + esc(meName()) + '</b>' +
            '<small>微信号：' + esc(DB.profile.handle) + '</small>' +
          '</button>' +
          '<div class="vc-me-statusrow">' +
            '<button type="button" class="vc-me-statusbtn" data-vc="set-status">' + status + '</button>' +
            '<button type="button" class="vc-status-round" data-vc="set-status" aria-label="设置状态">' + ICO.face + '</button>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="vc-me-chev" data-vc="go" data-go="profile" aria-label="个人资料">' + ICO.chev + '</button>' +
      '</div>' +
      '<div class="vc-me-group">' +
        meRow('pay', '服务', ICO.pay, 'ic-pay') +
      '</div>' +
      '<div class="vc-me-group">' +
        meRow('collection', '收藏', ICO.cube, 'ic-fav') +
        meRow('moments', '朋友圈', ICO.image, 'ic-moments') +
        meRow('works', '作品', ICO.works, 'ic-works') +
        meRow('cards', '小店与卡包', ICO.bag, 'ic-bag') +
        meRow('emojis', '表情', ICO.smile, 'ic-emoji') +
      '</div>' +
      '<div class="vc-me-group">' +
        meRow('settings', '设置', ICO.settings, 'ic-settings') +
      '</div>' +
      '<div class="vc-me-group vc-me-exit-group">' +
        '<button type="button" class="vc-me-row vc-me-exit" data-vc="exit" aria-label="退出 vchat">退出 vchat</button>' +
      '</div>' +
    '</div>';
  }

  function statusDraftOf() {
    if (!UI.statusDraft) UI.statusDraft = { id: '', label: '', text: '' };
    return UI.statusDraft;
  }
  function syncStatusDraftFromUi() {
    const d = statusDraftOf();
    const ta = UI.root && UI.root.querySelector('#vc-status-text');
    if (ta) d.text = String(ta.value || '');
    return d;
  }
  function statusTemplate() {
    const curLabel = DB.profile.status || '';
    const curCaption = DB.profile.statusCaption || '';
    const curVis = curLabel ? statusEmojiOrIcon({ text: curLabel, statusId: DB.profile.statusId || '', emoji: '' }) : '';
    const current = curLabel
      ? '<div class="vc-status-current">' +
          (curVis ? '<span class="vc-sp-ic" aria-hidden="true">' + curVis + '</span>' : '') +
          '<span class="vc-status-cur-main"><b>' + esc(curLabel) + '</b>' +
            (curCaption ? '<small>' + esc(curCaption) + '</small>' : '') +
          '</span>' +
          '<button type="button" data-vc="status-clear">清除状态</button>' +
        '</div>'
      : '';
    const draft = statusDraftOf();
    const dLabel = cleanStatusLabel(draft.label);
    const dId = String(draft.id || '');
    const dText = String(draft.text || '');
    const dVis = dLabel ? statusEmojiOrIcon({ text: dLabel, statusId: dId }) : '';
    const picked = dLabel
      ? (dVis ? '<span class="vc-sp-picked-ic" aria-hidden="true">' + dVis + '</span>' : '') +
        '<span class="vc-sp-picked-label">' + esc(dLabel) + '</span>'
      : '<span class="vc-sp-picked-hint">选一个状态图标，文字会同步到我的朋友圈</span>';
    const canPub = !!(dLabel || cleanStatusCaption(dText));
    const groups = STATUS_GROUPS.map(function (g) {
      const items = g.items.map(function (it) {
        const on = !!dLabel && ((dId && it.id === dId) || (!dId && it.label === dLabel));
        return '<button type="button" class="vc-sp-item' + (on ? ' on' : '') + '" data-vc="status-pick" data-id="' + esc(it.id) + '" data-label="' + esc(it.label) + '">' +
          '<span class="vc-sp-ic" aria-hidden="true">' + statusIcon(it.ic) + '</span>' +
          '<span>' + esc(it.label) + '</span>' +
        '</button>';
      }).join('');
      return '<section class="vc-sp-card">' +
        '<h4>' + esc(g.title) + '</h4>' +
        '<div class="vc-sp-grid">' + items + '</div>' +
      '</section>';
    }).join('');
    return '<div class="vc-status-page">' +
      '<header class="vc-sp-head">' +
        '<button type="button" class="vc-sp-close" data-vc="status-close" aria-label="关闭">' + ICO.close + '</button>' +
        '<div class="vc-sp-title"><b>设个状态</b><small>朋友 24 小时内可见</small></div>' +
        '<button type="button" class="vc-sp-pub" id="vc-status-pub" data-vc="status-publish"' + (canPub ? '' : ' disabled') + '>发表</button>' +
      '</header>' +
      '<div class="vc-sp-scroll">' +
        current +
        '<section class="vc-sp-card vc-sp-compose">' +
          '<div class="vc-sp-compose-row">' +
            '<span class="vc-sp-me" aria-hidden="true">' + avatarHtml(DB.profile, 'sp-ava') + '</span>' +
            '<textarea id="vc-status-text" class="vc-sp-text" rows="2" maxlength="80" placeholder="说点什么…" aria-label="状态文字">' + esc(dText) + '</textarea>' +
          '</div>' +
          '<div class="vc-sp-picked' + (dLabel ? ' on' : '') + '">' + picked + '</div>' +
        '</section>' +
        groups +
      '</div>' +
    '</div>';
  }

  /* ---------------- 模板：朋友圈 / 收藏 / 作品 / 表情 ---------------- */
  function resolveMediaRef(ref) {
    const r = String(ref || '');
    if (!r) return '';
    if (r.indexOf('mref:') !== 0) return r;
    try {
      const m = window.Y && window.Y.store && window.Y.store.media;
      if (m && typeof m.src === 'function') return m.src(r) || '';
    } catch (e) {}
    return '';
  }
  function resolveMediaRefAsync(ref) {
    const r = String(ref || '');
    if (!r) return Promise.resolve('');
    if (r.indexOf('mref:') !== 0) return Promise.resolve(r);
    const direct = resolveMediaRef(r);
    if (direct) return Promise.resolve(direct);
    const m = window.Y && window.Y.store && window.Y.store.media;
    if (m && m.getRaw && m.nameFrom) {
      return m.getRaw(m.nameFrom(r)).then(function (v) {
        if (!v) return '';
        if (typeof v === 'string') return v;
        if (window.URL && v instanceof Blob) return URL.createObjectURL(v);
        return '';
      }).catch(function () { return ''; });
    }
    return Promise.resolve('');
  }
  function vcHoldMedia(dataUrl, prefix) {
    const s = String(dataUrl || '');
    if (!s || s.indexOf('data:') !== 0) return s;
    try {
      const m = window.Y && window.Y.store && window.Y.store.media;
      if (m && typeof m.hold === 'function') {
        const ref = String(m.hold(s, prefix || 'img') || '');
        if (ref) return ref;
      }
    } catch (e) {}
    return s;
  }
  /* 按住说话：真实录音（MediaRecorder），音频存进媒体库（mref），消息里带 voice.audio */
  let vcRec = null;
  function vcBlobToDataURL(blob) {
    return new Promise(function (resolve) {
      if (!blob) return resolve('');
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { resolve(''); };
      r.readAsDataURL(blob);
    });
  }
  function vcPickAudioMime() {
    if (typeof window.MediaRecorder === 'undefined' || !window.MediaRecorder.isTypeSupported) return '';
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (let i = 0; i < list.length; i++) {
      try { if (window.MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    }
    return '';
  }
  function vcStopStream(stream) {
    if (!stream) return;
    try { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
  }
  function vcMicErrorText(err) {
    const name = (err && err.name) || '';
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')
      return '麦克风权限被拒绝，请在浏览器允许麦克风后重试';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError')
      return '没有找到可用的麦克风';
    if (name === 'NotReadableError' || name === 'TrackStartError')
      return '麦克风被其它应用占用，请稍后再试';
    return '无法打开麦克风，请检查浏览器权限';
  }
  function vcRecSupportError() {
    if (window.isSecureContext === false) return '当前页面不是安全连接，无法录音（请用 HTTPS 或 localhost 打开）';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof window.MediaRecorder === 'undefined')
      return '这个浏览器不支持录音';
    return '';
  }
  function vcStartHold(e, hold) {
    if (vcRec) return;
    const bad = vcRecSupportError();
    if (bad) { safeToast(bad); return; }
    const st = {
      cid: UI.cid,
      startedAt: Date.now(), recStartAt: 0,
      y: e ? Number(e.clientY) || 0 : 0,
      hold: hold, stream: null, recorder: null, chunks: [], timer: 0,
      cancelled: false, cancelSlide: false
    };
    vcRec = st;
    if (hold) {
      hold.classList.add('rec');
      hold.textContent = '正在准备…';
    }
    st.timer = setInterval(function () {
      if (vcRec !== st) return;
      if (st.recStartAt && (Date.now() - st.recStartAt) / 1000 >= 60) vcFinishHold(false);
    }, 120);
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (vcRec !== st) { vcStopStream(stream); return; }
      st.stream = stream;
      if (st.cancelled || st.cancelSlide) { vcFinishHold(false); return; }
      try {
        const mime = vcPickAudioMime();
        const rec = mime ? new window.MediaRecorder(stream, { mimeType: mime }) : new window.MediaRecorder(stream);
        rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) st.chunks.push(ev.data); };
        rec.start();
        st.recorder = rec;
        st.recStartAt = Date.now();
        if (hold) hold.textContent = st.cancelSlide ? '松开 取消' : '松开 发送';
      } catch (err) {
        vcFinishHold(false);
        safeToast('录音没有启动成功，请重试');
      }
    }, function (err) {
      if (vcRec !== st) return;
      vcFinishHold(false);
      safeToast(vcMicErrorText(err));
    });
  }
  function vcFinishHold(send) {
    const st = vcRec;
    if (!st) return;
    vcRec = null;
    if (st.timer) { clearInterval(st.timer); st.timer = 0; }
    const hold = st.hold;
    if (hold && hold.classList) {
      hold.classList.remove('rec');
      hold.textContent = '按住 说话';
    }
    const elapsed = st.recStartAt ? (Date.now() - st.recStartAt) / 1000 : 0;
    const cancelled = !send || st.cancelled || st.cancelSlide;
    const rec = st.recorder && st.recorder.state !== 'inactive' ? st.recorder : null;
    if (cancelled || elapsed < 0.6 || !rec) {
      if (rec) { try { rec.onstop = null; rec.stop(); } catch (err) {} }
      vcStopStream(st.stream);
      if (!cancelled && !rec) safeToast('正在打开麦克风，请按住说话再松开');
      else if (!cancelled && elapsed < 0.6) safeToast('按住说话，松开发送');
      return;
    }
    const sec = Math.min(60, Math.max(1, Math.round(elapsed)));
    const cid = st.cid;
    const stopped = new Promise(function (resolve) {
      rec.onstop = function () {
        const chunks = st.chunks.slice();
        const mime = rec.mimeType || 'audio/webm';
        vcStopStream(st.stream);
        resolve(chunks.length ? new Blob(chunks, { type: mime }) : null);
      };
      try { rec.stop(); } catch (err) { vcStopStream(st.stream); resolve(null); }
    });
    stopped.then(function (blob) {
      if (!blob || !blob.size) { safeToast('没录到声音，请重试'); return; }
      return vcBlobToDataURL(blob).then(function (data) {
        if (!data) { safeToast('语音保存失败，请重试'); return; }
        const ref = vcHoldMedia(data, 'chat');
        if (!ref) { safeToast('语音保存失败，请重试'); return; }
        if (!UI.root || UI.view !== 'chat' || UI.cid !== cid || !cid) return;
        appendMsg(cid, { from: 'me', kind: 'voice', voice: { dur: sec, audio: ref } });
        paint({ scrollBottom: true });
        scheduleReply(cid);
      });
    });
  }

  /* 字卡库语音卡的真实音频播放（mref / dataURL / 链接） */
  let vcVoiceAudio = null;
  let vcVoiceBtn = null;
  function stopChatVoice() {
    if (vcVoiceAudio) { try { vcVoiceAudio.pause(); } catch (e) {} vcVoiceAudio = null; }
    if (vcVoiceBtn) { try { vcVoiceBtn.classList.remove('playing'); } catch (e) {} vcVoiceBtn = null; }
  }
  function playChatVoice(m, btn) {
    const raw = String((m && m.voice && m.voice.audio) || '').trim();
    if (!raw) return;
    if (vcVoiceAudio && vcVoiceBtn === btn && !vcVoiceAudio.paused) { stopChatVoice(); return; }
    stopChatVoice();
    resolveMediaRefAsync(raw).then(function (src) {
      if (!src) { safeToast('语音播放失败'); return; }
      try {
        const audio = new Audio(src);
        vcVoiceAudio = audio;
        vcVoiceBtn = btn;
        if (btn && btn.isConnected) btn.classList.add('playing');
        const done = function () { if (vcVoiceAudio === audio) stopChatVoice(); };
        audio.onended = done;
        audio.onerror = function () { done(); safeToast('语音播放失败'); };
        const pr = audio.play();
        if (pr && pr.catch) pr.catch(function () { done(); });
      } catch (e) { safeToast('语音播放失败'); }
    });
  }
  /* 视频标签：src / 封面是 mref 时先空着，交给 hydratePostMedia 异步补 */
  function vcVideoTag(comp) {
    const v = String((comp && comp.video) || '');
    const vp = String((comp && comp.vposter) || '');
    const srcAttr = /^mref:/i.test(v) ? ' data-vc-mref="' + esc(v) + '"' : ' src="' + esc(v) + '"';
    const posAttr = !vp ? '' : (/^mref:/i.test(vp) ? ' data-vc-poster="' + esc(vp) + '"' : ' poster="' + esc(vp) + '"');
    return '<video controls playsinline preload="metadata" muted' + srcAttr + posAttr + '></video>';
  }
  function vcPostVideoHtml(p) {
    const v = String((p && p.video) || '');
    const vp = String((p && p.vposter) || '');
    const dur = Number((p && p.vdur) || 0);
    const durTxt = dur > 0 ? (Math.floor(dur / 60) + ':' + ('0' + Math.round(dur % 60)).slice(-2)) : '';
    const srcAttr = /^mref:/i.test(v) ? ' data-vc-mref="' + esc(v) + '"' : ' src="' + esc(v) + '"';
    const posAttr = !vp ? '' : (/^mref:/i.test(vp) ? ' data-vc-poster="' + esc(vp) + '"' : ' poster="' + esc(vp) + '"');
    return '<div class="vc-post-video">' +
      '<video controls playsinline preload="metadata"' + srcAttr + posAttr + '></video>' +
      (durTxt ? '<span class="vc-post-video-dur">' + esc(durTxt) + '</span>' : '') +
    '</div>';
  }
  function postImgTag(src) {
    const r = String(src || '');
    const direct = resolveMediaRef(r);
    if (direct) return '<img src="' + esc(direct) + '" alt="">';
    if (r.indexOf('mref:') === 0) return '<img data-vc-mref="' + esc(r) + '" alt="">';
    return '';
  }
  function hydratePostMedia(root) {
    if (!root || !root.querySelectorAll) return;
    const m = window.Y && window.Y.store && window.Y.store.media;
    Array.prototype.forEach.call(root.querySelectorAll('img[data-vc-mref], video[data-vc-mref]'), function (el) {
      if (el.dataset.vcHydrated === '1') return;
      const ref = el.getAttribute('data-vc-mref') || '';
      let s = '';
      try { s = m && m.src ? (m.src(ref) || '') : ''; } catch (e) {}
      if (s) { el.src = s; el.dataset.vcHydrated = '1'; }
      else if (m && m.getRaw && m.nameFrom && ref.indexOf('mref:') === 0) {
        m.getRaw(m.nameFrom(ref)).then(function (v) {
          if (!v || !el.isConnected) return;
          let url = '';
          if (typeof v === 'string') url = v;
          else if (window.URL && v instanceof Blob) url = URL.createObjectURL(v);
          if (url) { el.src = url; el.dataset.vcHydrated = '1'; }
        }).catch(function () {});
      }
    });
    Array.prototype.forEach.call(root.querySelectorAll('video[data-vc-poster]'), function (vid) {
      if (vid.dataset.vcPosterDone === '1') return;
      const ref = vid.getAttribute('data-vc-poster') || '';
      resolveMediaRefAsync(ref).then(function (url) {
        if (!url || !vid.isConnected) return;
        vid.setAttribute('poster', url);
        vid.dataset.vcPosterDone = '1';
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-vc-bgref]'), function (el) {
      if (el.dataset.vcBgHydrated === '1') return;
      const ref = el.getAttribute('data-vc-bgref') || '';
      resolveMediaRefAsync(ref).then(function (url) {
        if (!url || !el.isConnected) return;
        el.style.backgroundImage = 'url("' + url.replace(/"/g, '\\"') + '")';
        el.dataset.vcBgHydrated = '1';
      });
    });
  }
  function postNames(list) {
    return (Array.isArray(list) ? list : [])
      .filter(function (x) { return x === 'me' || (!!x && !!findContact(x)); })
      .map(contactName).filter(Boolean);
  }
  function postHtml(p) {
    const who = p.cid === 'me' ? DB.profile : (findContact(p.cid) || { name: '联系人' });
    const likes = postNames(p.likes);
    const liked = !!p.liked;
    const comments = (Array.isArray(p.comments) ? p.comments : []).filter(function (c) {
      return c && (c.cid === 'me' || !!findContact(c.cid));
    });
    const menuOpen = UI.postMenu === p.id;
    const postVia = (p.viaPhone && window.Y && Y.util && Y.util.viaMarkHtml)
      ? Y.util.viaMarkHtml(p, contactName(p.cid), 'vc-via') : '';
    const likeVia = (p.likeVia && p.likeVia.viaPhone && window.Y && Y.util && Y.util.viaMarkHtml)
      ? Y.util.viaMarkHtml(p.likeVia, contactName(p.cid), 'vc-via') : '';
    const box = (likes.length || comments.length)
      ? '<div class="vc-post-box">' +
          (likes.length ? '<div class="vc-post-likes">' + ICO.heart + '<span>' + esc(likes.slice(0, 8).join('，')) + '</span>' + likeVia + '</div>' : '') +
          (comments.length ? '<div class="vc-post-comments">' + comments.map(function (c) {
            const cname = contactName(c.cid);
            const rname = (c.replyTo && (c.replyTo === 'me' || findContact(c.replyTo))) ? contactName(c.replyTo) : '';
            const cVia = (c.viaPhone && window.Y && Y.util && Y.util.viaMarkHtml)
              ? Y.util.viaMarkHtml(c, contactName(p.cid), 'vc-via') : '';
            return '<p><button type="button" class="vc-cmt-name" data-vc="reply-comment" data-pid="' + esc(p.id) + '" data-cid="' + esc(c.cid) + '">' + esc(cname) + '</button>' + cVia +
              (rname ? ' 回复 <button type="button" class="vc-cmt-name" data-vc="reply-comment" data-pid="' + esc(p.id) + '" data-cid="' + esc(c.replyTo) + '">' + esc(rname) + '</button>' : '') +
              '：' + esc(c.text) + '</p>';
          }).join('') + '</div>' : '') +
        '</div>'
      : '';
    const imgs = Array.isArray(p.imgs) ? p.imgs.filter(function (x) { return typeof x === 'string' && /^(data:image\/|mref:)/i.test(x); }).slice(0, 9) : [];
    const grid = imgs.length
      ? '<div class="vc-post-grid n' + imgs.length + '">' + imgs.map(function (src, i) {
          return '<button type="button" class="vc-post-pic" data-vc="preview-post" data-pid="' + esc(p.id) + '" data-i="' + i + '" aria-label="查看图片">' + postImgTag(src) + '</button>';
        }).join('') + '</div>'
      : '';
    const shotList = postShotsOf(p);
    const shotsHtml = shotList.length && H && typeof H.shotCardHtml === 'function'
      ? '<div class="vc-post-shots">' + shotList.map(function (sh, i) {
          return H.shotCardHtml(sh, shotList[0].look || null, 'vc-' + p.id + '|' + i, p.cid);
        }).join('') + '</div>'
      : '';
    const videoHtml = (typeof p.video === 'string' && /^(data:video\/|mref:)/i.test(p.video)) ? vcPostVideoHtml(p) : '';
    const foldable = p.text ? postTextFoldable(p.text) : false;
    const expanded = !!UI.expandedPosts[p.id];
    const textCls = 'vc-post-text' + (foldable && !expanded ? ' is-fold' : '');
    const unfold = foldable
      ? '<button type="button" class="vc-post-unfold" data-vc="toggle-post-text" data-pid="' + esc(p.id) + '">' + (expanded ? '收起' : '全文') + '</button>'
      : '';
    const pop = menuOpen
      ? '<div class="vc-post-pop" role="menu">' +
          '<button type="button" class="' + (liked ? 'on' : '') + '" data-vc="like" data-pid="' + esc(p.id) + '" role="menuitem">' +
            '<span class="vc-pop-ico' + (liked ? ' is-liked' : '') + '">' + ICO.heart + '</span><span>' + (liked ? '取消' : '赞') + '</span></button>' +
          '<button type="button" data-vc="post-comment" data-pid="' + esc(p.id) + '" role="menuitem">' +
            '<span class="vc-pop-ico">' + ICO.comment + '</span><span>评论</span></button>' +
        '</div>'
      : '';
    const visLabel = p.vis === 'private' ? '仅自己可见' : p.vis === 'only' ? '部分可见' : p.vis === 'exclude' ? '不给谁看' : '';
    const locHtml = p.loc
      ? '<div class="vc-post-loc"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s6.5-5.7 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.3 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/></svg><span>' + esc(p.loc) + '</span></div>'
      : '';
    return '<article class="vc-post" data-pid="' + esc(p.id) + '">' +
      '<button type="button" class="vc-post-ava-btn" data-vc="open-author" data-cid="' + esc(p.cid) + '" aria-label="查看 ' + esc(who.name || '联系人') + ' 的朋友圈">' + avatarHtml(who, 'post-ava') + '</button>' +
      '<div class="vc-post-main">' +
        '<button type="button" class="vc-post-name" data-vc="open-author" data-cid="' + esc(p.cid) + '">' + esc(who.name || '联系人') + '</button>' + postVia +
        (function () {
          if (!p.statusId && !p.statusText) return '';
          const sdef = p.statusId ? findStatusDef(p.statusId, p.statusText || '') : null;
          const stLabel = p.statusText || (sdef && sdef.label) || '状态';
          const stVis = statusEmojiOrIcon({ text: stLabel, statusId: p.statusId || '', emoji: '' });
          return '<div class="vc-post-status">' + (stVis ? '<span class="vc-post-status-ic" aria-hidden="true">' + stVis + '</span>' : '') +
            '<span>' + esc(stLabel) + '</span></div>';
        })() +
        (p.text ? '<p class="' + textCls + '">' + esc(p.text) + '</p>' : '') +
        unfold +
        shotsHtml +
        videoHtml +
        grid +
        locHtml +
        '<div class="vc-post-meta">' +
          '<span class="vc-post-time"><em>' + esc(postTimeLabel(p.at)) + '</em>' +
            (visLabel ? '<span class="vc-post-vis">' + esc(visLabel) + '</span>' : '') +
            (p.cid === 'me' ? '<button type="button" class="vc-post-del" data-vc="delete-post" data-pid="' + esc(p.id) + '">删除</button>' : '') +
          '</span>' +
          '<span class="vc-post-more-wrap">' +
            '<button type="button" class="vc-post-more' + (menuOpen ? ' on' : '') + '" data-vc="post-menu" data-pid="' + esc(p.id) + '" aria-label="赞或评论" aria-expanded="' + (menuOpen ? 'true' : 'false') + '">' + ICO.dots + '</button>' +
            pop +
          '</span>' +
        '</div>' +
        box +
      '</div>' +
    '</article>';
  }
  function commentBarHtml() {
    if (!UI.commentFor) return '';
    const replyWho = UI.commentReply && UI.commentReply.cid ? contactName(UI.commentReply.cid) : '';
    const epOn = UI.panel === 'emoji';
    return '<div class="vc-comment-bar">' +
      '<button type="button" class="vc-comment-emoji-btn' + (epOn ? ' on' : '') + '" data-vc="comment-toggle-emoji" aria-label="' + (epOn ? '切换键盘' : '表情') + '" aria-expanded="' + (epOn ? 'true' : 'false') + '" aria-pressed="' + (epOn ? 'true' : 'false') + '">' + (epOn ? ICO.keyboard : ICO.smile) + '</button>' +
      (replyWho ? '<span class="vc-comment-rep">回复 ' + esc(replyWho) +
        '<button type="button" data-vc="comment-cancel-reply" aria-label="取消回复">×</button></span>' : '') +
      '<input id="vc-comment-input" class="vc-comment-input" type="text" maxlength="120" data-vc-comment value="' + esc(UI.commentDraft || '') + '" placeholder="' + esc(replyWho ? '回复 ' + replyWho : '评论') + '" aria-label="评论" autocomplete="off" enterkeyhint="send">' +
      '<button type="button" class="vc-comment-send" data-vc="post-comment-send" data-pid="' + esc(UI.commentFor) + '">发送</button>' +
    '</div>' +
    (epOn ? '<div class="vc-panel vc-emoji-panel vc-comment-emoji-panel" data-vc-panel="emoji">' + epPanelHtml() + '</div>' : '');
  }
  function visiblePosts(list) {
    const arr = (list || []).filter(function (p) {
      if (!p || !p.cid || p.cid === 'me') return !!p;
      return !!findContact(p.cid);
    }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    if (DB.settings.days3) {
      const cutoff = Date.now() - 3 * 86400000;
      return arr.filter(function (p) { return (Number(p.at) || 0) >= cutoff; });
    }
    return arr;
  }
  function peerCoverOf(cid) {
    if (!cid || !DB || !DB.peerCovers) return '';
    const v = DB.peerCovers[cid];
    return (typeof v === 'string' && /^(data:image\/|mref:)/i.test(v)) ? v : '';
  }
  function coverHtml() {
    const src = DB.profile.cover || '';
    return '<button type="button" class="vc-moment-cover' + (src ? ' has-img' : '') + '" data-vc="pick-cover" aria-label="更换朋友圈封面">' +
      (src ? (postImgTag(src) || '<img src="' + esc(src) + '" alt="">') : '') +
    '</button>';
  }
  function momentsTemplate() {
    const posts = visiblePosts(DB.posts);
    const sign = DB.profile.sign
      ? '<button type="button" class="vc-moment-sign" data-vc="go" data-go="profile">' + esc(DB.profile.sign) + '</button>'
      : '<button type="button" class="vc-moment-sign muted" data-vc="go" data-go="profile">写一句个性签名</button>';
    const fresh = UI.newPosts > 0
      ? '<button type="button" class="vc-new-posts" data-vc="refresh-moments">有 ' + UI.newPosts + ' 条新动态</button>'
      : '';
    const draft = DB.postDraft;
    const draftPreview = draft ? String(draft.text || '').replace(/\s+/g, ' ').trim() : '';
    const draftCount = draft && Array.isArray(draft.imgs) ? draft.imgs.length : 0;
    const draftHtml = draft
      ? '<div class="vc-draft-row">' +
          '<button type="button" class="vc-draft-main" data-vc="draft-open">' +
            '<span class="vc-draft-badge">草稿</span>' +
            '<span class="vc-draft-text">' + esc(draftPreview || (draftCount ? '图片草稿' : '未发表的朋友圈')) + '</span>' +
            (draftCount ? '<span class="vc-draft-count">' + draftCount + ' 张图片</span>' : '') +
          '</button>' +
          '<button type="button" class="vc-draft-del" data-vc="draft-discard" aria-label="删除草稿">' + ICO.trash + '</button>' +
        '</div>'
      : '';
    return '<div class="vc-body vc-moments">' + fresh +
      '<div class="vc-moment-head">' +
        coverHtml() +
        '<div class="vc-moment-me">' +
          avatarHtml(DB.profile, 'moment-ava') +
          '<span>' + esc(meName()) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="vc-moment-signrow">' + sign + '</div>' +
      draftHtml +
      (posts.length ? posts.map(postHtml).join('')
        : '<div class="vc-empty vc-empty-tall"><b>还没有动态</b><span>点右上角相机写一条。</span></div>') +
      (DB.settings.days3 && posts.length ? '<div class="vc-foot-note">仅展示最近三天的朋友圈</div>' : '') +
    '</div>';
  }

  function authorTemplate() {
    const cid = UI.authorCid || '';
    const isMe = cid === 'me';
    const who = isMe ? DB.profile : (findContact(cid) || { name: '联系人' });
    const posts = visiblePosts((DB.posts || []).filter(function (p) { return p.cid === cid; }));
    const tab = UI.authorTab === 'status' ? 'status' : 'posts';
    const stNow = contactStatusOf(cid);
    const hist = statusHistoryOf(cid);
    const peerCover = isMe ? '' : peerCoverOf(cid);
    const cover = isMe
      ? coverHtml()
      : '<button type="button" class="vc-moment-cover' + (peerCover ? ' has-img' : '') + '" data-vc="pick-peer-cover" data-cid="' + esc(cid) + '" aria-label="更换' + esc(who.name || '联系人') + '的朋友圈封面">' +
          (peerCover ? (postImgTag(peerCover) || '<img src="' + esc(peerCover) + '" alt="">') : '') +
        '</button>';
    const peerCoverClear = (!isMe && peerCover)
      ? '<button type="button" class="vc-cover-clear" data-vc="clear-peer-cover" data-cid="' + esc(cid) + '" aria-label="恢复默认封面">恢复默认封面</button>'
      : '';
    const sign = isMe
      ? (DB.profile.sign
          ? '<button type="button" class="vc-moment-sign" data-vc="go" data-go="profile">' + esc(DB.profile.sign) + '</button>'
          : '<button type="button" class="vc-moment-sign muted" data-vc="go" data-go="profile">写一句个性签名</button>')
      : '';
    const stSid = stNow && stNow.id !== 'me-profile' ? String(stNow.id) : '';
    const nowBtn = stNow
      ? '<button type="button" class="vc-author-status-now" data-vc="open-status" data-cid="' + esc(cid) + '" data-sid="' + esc(stSid) + '">' +
          statusEmojiOrIcon(stNow) +
          '<span class="vc-author-status-main"><span class="vc-author-status-label">' + esc(stNow.text) + '</span>' +
            (stNow.caption ? '<small>' + esc(stNow.caption) + '</small>' : '') +
          '</span><em>24 小时内可见</em>' +
        '</button>'
      : '<span class="vc-author-status-none">' + (isMe ? '还没有设置状态' : '当前没有设置状态') + '</span>';
    const tabs = '<div class="vc-author-tabs" role="tablist" aria-label="朋友圈与状态记录">' +
      '<button type="button" class="vc-author-tab' + (tab === 'posts' ? ' on' : '') + '" data-vc="author-tab" data-tab="posts" role="tab" aria-selected="' + (tab === 'posts' ? 'true' : 'false') + '">朋友圈' + (posts.length ? '<i>' + posts.length + '</i>' : '') + '</button>' +
      '<button type="button" class="vc-author-tab' + (tab === 'status' ? ' on' : '') + '" data-vc="author-tab" data-tab="status" role="tab" aria-selected="' + (tab === 'status' ? 'true' : 'false') + '">状态记录' + (hist.length ? '<i>' + hist.length + '</i>' : '') + '</button>' +
    '</div>';
    let body = '';
    if (tab === 'status') {
      const rows = hist.map(function (rec) {
        const active = statusIsActive(rec, cid);
        const recVis = statusEmojiOrIcon(rec);
        return '<button type="button" class="vc-st-log-item' + (active ? ' is-active' : '') + '" data-vc="open-status" data-cid="' + esc(cid) + '" data-sid="' + esc(rec.id) + '">' +
          (recVis ? '<span class="vc-st-log-ic">' + recVis + '</span>' : '') +
          '<span class="vc-st-log-main"><b>' + esc(rec.text) + '</b>' +
            (rec.caption ? '<span class="vc-st-caption">' + esc(rec.caption) + '</span>' : '') +
            '<small>' + esc(postTimeLabel(rec.at)) + ' · ' + (active ? '生效中' : '已结束') + '</small></span>' +
          '<span class="vc-chev">' + ICO.chev + '</span>' +
        '</button>';
      }).join('');
      body = '<section class="vc-author-status">' +
        '<div class="vc-author-status-head"><b>当前状态</b></div>' +
        nowBtn +
        '<div class="vc-author-status-head"><b>状态记录</b><small>' + (hist.length ? '共 ' + hist.length + ' 条' : '') + '</small></div>' +
        (rows || '<div class="vc-st-empty"><b>还没有状态记录</b><span>' + (isMe ? '设置过的状态会记录在这里。' : 'TA 设置过状态后会记录在这里，过期也会保留。') + '</span></div>') +
      '</section>';
    } else {
      body = '<section class="vc-author-status vc-author-status-mini">' + nowBtn + '</section>' +
        (posts.length ? posts.map(postHtml).join('')
          : (isMe ? '<div class="vc-empty vc-empty-tall"><b>还没有动态</b><span>点右上角相机写一条。</span></div>'
                  : '<div class="vc-empty vc-empty-tall"><b>还没有朋友圈动态</b><span>TA 发过的动态会出现在这里。</span></div>'));
    }
    return '<div class="vc-body vc-moments vc-author-moments" data-author="' + esc(cid) + '">' +
      '<div class="vc-moment-head">' +
        cover + peerCoverClear +
        '<div class="vc-moment-me">' +
          avatarHtml(who, 'moment-ava') +
          '<span>' + esc(who.name || '联系人') + '</span>' +
        '</div>' +
      '</div>' +
      (sign ? '<div class="vc-moment-signrow">' + sign + '</div>' : '') +
      tabs + body +
      (DB.settings.days3 && tab === 'posts' && posts.length ? '<div class="vc-foot-note">仅展示最近三天的朋友圈</div>' : '') +
    '</div>';
  }

  /* ---------------- 加号「收藏」：收集各聊天框收藏的内容，选中后发到当前聊天 ---------------- */
  function vcFavReadJson(key) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function vcFavSafeImg(v) {
    const s = String(v == null ? '' : v);
    return /^(?:data:image\/|mref:|https?:\/\/)/i.test(s) ? s : '';
  }
  function vcFavText(m, store) {
    if (!m) return '';
    if (store === 'vchat') return vcMsgPreview(m) || String(m.text || '');
    if (store === 'qchat') {
      if (m.kind === 'video') return '[视频]';
      if (m.kind === 'image') return m.text ? '[图片] ' + m.text : '[图片]';
      if (m.kind === 'voice') return '[语音 ' + (m.dur || 4) + '″]';
      if (m.kind === 'poke') return '[拍一拍] ' + (m.text || '');
      if (m.kind === 'packet') return '[红包] ' + ((m.packet && (m.packet.bless || m.packet.amount)) || m.text || '');
      if (m.kind === 'transfer') return '[转账] ' + ((m.transfer && m.transfer.amount) || m.text || '');
      return String(m.text || '').trim() || '[消息]';
    }
    if (store === 'music') {
      if (m.type === 'track') return '[分享歌曲] ' + (m.trackTitle || m.text || '');
      if (m.type === 'invite') return '[一起听] ' + (m.trackTitle || m.text || '');
      if (m.type === 'video') return '[视频]';
      if (m.type === 'img') return m.text ? '[图片] ' + m.text : '[图片]';
      return String(m.text || '').trim() || '[消息]';
    }
    /* 站内聊天 / 短信 / 私信 / 动态 */
    if (m.kind === 'video') return '[视频]';
    if (m.kind === 'poke') return '[拍一拍] ' + (m.text || '');
    if (m.kind === 'image' || m.kind === 'pic') return m.text ? '[图片] ' + m.text : '[图片]';
    if (m.kind === 'gif') return '[GIF]' + (m.text && m.text !== '[GIF]' ? ' ' + m.text : '');
    if (m.kind === 'voice') return '[语音 ' + (m.dur || 4) + '″]' + (m.text && m.text !== '（语音）' ? ' ' + m.text : '');
    if (m.kind === 'sticker') return '[表情] ' + (m.text || '');
    if (m.kind === 'card') return String((m.card && m.card.quote) || m.text || '').replace(/\n/g, ' ').trim() || '[字卡]';
    const t = String(m.text == null ? '' : m.text).replace(/\s+/g, ' ').trim();
    return t || '[消息]';
  }
  function vcFavImg(m, store) {
    if (!m) return '';
    if (store === 'vchat') return (m.kind === 'img' && m.img) ? vcFavSafeImg(m.img) : '';
    if (store === 'qchat') {
      if (m.kind === 'video') return vcFavSafeImg(m.poster || m.src || '');
      return (m.kind === 'image') ? vcFavSafeImg(m.src || m.img) : '';
    }
    if (store === 'music') {
      if (m.type === 'video') return vcFavSafeImg(m.poster || m.img || m.src);
      return (m.type === 'img') ? vcFavSafeImg(m.img || m.src) : '';
    }
    if (m.kind === 'video') return vcFavSafeImg(m.poster || m.img);
    if (m.kind === 'image' || m.kind === 'pic' || m.kind === 'gif' || m.kind === 'sticker') return vcFavSafeImg(m.img || m.src);
    return '';
  }
  function vcFavContactName(cid, fallback) {
    try {
      if (cid && window.Y && Y.contacts && typeof Y.contacts.name === 'function') {
        const n = Y.contacts.name(cid, 'sms') || Y.contacts.name(cid, 'chat');
        if (n) return String(n);
      }
    } catch (e) {}
    return String(fallback || '联系人');
  }
  function vcCollectFavorites() {
    const out = [];
    const push = function (item) {
      if (!item || (!item.img && !item.sendText && !item.preview)) return;
      out.push(item);
    };
    const favAtOf = function (m) {
      const f = Number(m && m.fav) || 0;
      return f > 100000 ? f : (Number(m && m.at) || 0);
    };
    const giftOf = function (m) {
      if (!m || !(m.kind === 'gift' || m.type === 'gift')) return null;
      const g = (m.gift && typeof m.gift === 'object') ? m.gift : null;
      if (!g) return null;
      const img = vcFavSafeImg(g.img);
      const out = {
        gid: String(g.gid || '').slice(0, 40), name: String(g.name || '').slice(0, 20),
        emoji: String(g.emoji || '🎁').slice(0, 8) || '🎁', fen: Math.max(0, Math.round(Number(g.fen) || 0)),
        cat: String(g.cat || '').slice(0, 12), wish: String(g.wish || '').slice(0, 60),
        note: String(g.note || '').slice(0, 120), recordId: String(g.recordId || '').slice(0, 40)
      };
      if (img) out.img = img;
      return out;
    };
    /* vchat 里收藏的消息 */
    Object.keys((DB && DB.chats) || {}).forEach(function (cid) {
      const arr = DB.chats[cid];
      if (!Array.isArray(arr)) return;
      arr.forEach(function (m) {
        if (!m || m.kind === 'sys' || m.recalled || !m.fav) return;
        const preview = m.kind === 'emoji' ? String(m.text || '😊') : (vcMsgPreview(m) || String(m.text || '[消息]'));
        const isText = m.kind === 'text' || m.kind === 'emoji';
        const img = vcFavImg(m, 'vchat');
        push({
          group: 'vchat', groupLabel: 'vchat 收藏', sourceLabel: 'vchat', who: contactName(cid),
          cid: cid, at: favAtOf(m), preview: preview,
          sendText: isText ? String(m.text || '') : preview,
          kindSend: m.kind === 'emoji' ? 'emoji' : (img ? 'img' : 'text'),
          emojiBig: !!m.big, img: img, sticker: m.sticker ? 1 : 0, gift: giftOf(m)
        });
      });
    });
    /* vchat 朋友圈里点过赞的（vchat 收藏页同款） */
    (DB && Array.isArray(DB.posts) ? DB.posts : []).forEach(function (p) {
      if (!p || !p.liked) return;
      const postText = String(p.text || '').trim();
      const firstImg = Array.isArray(p.imgs) && p.imgs.length ? vcFavSafeImg(p.imgs[0]) : (p.img ? vcFavSafeImg(p.img) : '');
      const author = p.cid === 'me' ? meName() : contactName(p.cid);
      const preview = (postText || (firstImg ? '[图片]' : '[动态]')).slice(0, 120);
      push({
        group: 'vchat', groupLabel: 'vchat 收藏', sourceLabel: '朋友圈', who: author,
        cid: p.cid, at: Number(p.at) || 0, preview: preview,
        sendText: postText || preview, kindSend: !postText && firstImg ? 'img' : 'text',
        emojiBig: false, img: !postText ? firstImg : '', sticker: 0
      });
    });
    /* 其他聊天框：聊天 / 短信 / 私信 / qchat / 音乐私信 / 动态 */
    try {
      const keys = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k === 'yanio.chat.v1' || (k && k.indexOf('yanio.chat.v1.archive.') === 0)) keys.push(k);
        }
      } catch (e) {}
      keys.forEach(function (key) {
        const doc = vcFavReadJson(key);
        if (!doc || !Array.isArray(doc.messages)) return;
        const cid = key === 'yanio.chat.v1'
          ? String((doc.profile && doc.profile.id) || '')
          : key.slice('yanio.chat.v1.archive.'.length);
        const who = vcFavContactName(cid, doc.profile && doc.profile.name);
        doc.messages.forEach(function (m) {
          if (!m || !m.fav || m.kind === 'sys' || m.recalled) return;
          const preview = vcFavText(m, 'chat');
          const img = vcFavImg(m, 'chat');
          const isText = m.kind === 'text' || m.kind === 'emoji' || m.kind === 'sticker' || !m.kind;
          push({
            group: 'other', groupLabel: '其他收藏', sourceLabel: '聊天', who: who, cid: cid,
            at: favAtOf(m), preview: preview,
            sendText: isText ? String(m.text || preview) : preview,
            kindSend: img ? 'img' : 'text', emojiBig: false, img: img,
            sticker: (m.sticker || m.kind === 'sticker') ? 1 : 0, gift: giftOf(m)
          });
        });
      });
    } catch (e) {}
    const home = vcFavReadJson('yanio.glass.home.v1');
    if (home) {
      (Array.isArray(home.sms) ? home.sms : []).forEach(function (t) {
        if (!t || !Array.isArray(t.msgs)) return;
        const m2 = /^(sms|dm)-(.+)$/.exec(String(t.id || ''));
        if (!m2) return;
        const isDm = m2[1] === 'dm' || t.ch === 'dm';
        const who = vcFavContactName(m2[2], t.name);
        t.msgs.forEach(function (m) {
          if (!m || !m.fav) return;
          const preview = vcFavText(m, isDm ? 'dm' : 'sms');
          const img = vcFavImg(m, isDm ? 'dm' : 'sms');
          const isText = m.kind === 'text' || m.kind === 'emoji' || m.kind === 'sticker' || !m.kind;
          push({
            group: 'other', groupLabel: '其他收藏', sourceLabel: isDm ? '私信' : '短信', who: who, cid: m2[2],
            at: favAtOf(m), preview: preview,
            sendText: isText ? String(m.text || preview) : preview,
            kindSend: img ? 'img' : 'text', emojiBig: false, img: img,
            sticker: (m.sticker || m.kind === 'sticker') ? 1 : 0, gift: giftOf(m)
          });
        });
      });
      (Array.isArray(home.moments) ? home.moments : []).forEach(function (m) {
        if (!m || !m.fav) return;
        const preview = vcFavText(m, 'moment');
        push({
          group: 'other', groupLabel: '其他收藏', sourceLabel: '动态',
          who: m.by ? vcFavContactName(m.byId, m.by) : meName(),
          cid: m.byId || '', at: favAtOf(m), preview: preview, sendText: preview,
          kindSend: 'text', emojiBig: false, img: '', sticker: 0
        });
      });
    }
    const q = vcFavReadJson('yanio.qchat.v1');
    const qThreads = q && q.threads && typeof q.threads === 'object' ? q.threads : {};
    Object.keys(qThreads).forEach(function (cid) {
      const th = qThreads[cid];
      if (!th || !Array.isArray(th.msgs)) return;
      const remark = q.contacts && q.contacts[cid] && q.contacts[cid].remark;
      th.msgs.forEach(function (m) {
        if (!m || !m.fav || m.recalled) return;
        const preview = vcFavText(m, 'qchat');
        const img = vcFavImg(m, 'qchat');
        const isText = m.kind === 'text' || m.kind === 'emoji';
        push({
          group: 'other', groupLabel: '其他收藏', sourceLabel: 'qchat', who: vcFavContactName(cid, remark), cid: cid,
          at: favAtOf(m), preview: preview,
          sendText: isText ? String(m.text || preview) : preview,
          kindSend: img ? 'img' : 'text', emojiBig: false, img: img, sticker: m.sticker ? 1 : 0, gift: giftOf(m)
        });
      });
    });
    const u = vcFavReadJson('yanio.music.v1');
    const dms = u && u.dms && typeof u.dms === 'object' ? u.dms : {};
    Object.keys(dms).forEach(function (cid) {
      const th = dms[cid];
      if (!th || !Array.isArray(th.messages)) return;
      th.messages.forEach(function (m) {
        if (!m || !m.fav || m.from === 'sys' || m.type === 'sys' || m.recalled) return;
        const preview = vcFavText(m, 'music');
        const img = vcFavImg(m, 'music');
        const isText = !m.type || m.type === 'text';
        push({
          group: 'other', groupLabel: '其他收藏', sourceLabel: '音乐私信', who: vcFavContactName(cid), cid: cid,
          at: favAtOf(m), preview: preview,
          sendText: isText ? String(m.text || preview) : preview,
          kindSend: img ? 'img' : 'text', emojiBig: false, img: img, sticker: 0, gift: giftOf(m)
        });
      });
    });
    out.sort(function (a, b) {
      if (a.group !== b.group) return a.group === 'vchat' ? -1 : 1;
      return (Number(b.at) || 0) - (Number(a.at) || 0);
    });
    return out;
  }
  function vcFavListHtml() {
    const q = String(UI.favQuery || '').trim().toLowerCase();
    const all = Array.isArray(UI.favItems) ? UI.favItems : [];
    const shown = all.filter(function (it) {
      if (!q) return true;
      return ((it.preview || '') + ' ' + (it.who || '') + ' ' + (it.sourceLabel || '') + ' ' + (it.sendText || '')).toLowerCase().indexOf(q) >= 0;
    });
    UI.favShown = shown;
    if (!shown.length) {
      if (all.length && q) return '<div class="vc-picker-empty">没有匹配的收藏内容</div>';
      return '<div class="vc-picker-empty">还没有收藏的内容<br><small>长按消息 → 多选 → 收藏，或给朋友圈点赞后也会出现在这里。</small></div>';
    }
    let out = '';
    let group = '';
    shown.forEach(function (it, i) {
      if (it.group !== group) {
        group = it.group;
        out += '<div class="vc-fav-group">' + esc(it.groupLabel || '收藏') + '</div>';
      }
      const thumb = it.img
        ? '<span class="vc-fav-thumb">' + (postImgTag(it.img) || '<img src="' + esc(it.img) + '" alt="">') + '</span>'
        : (it.kindSend === 'emoji'
          ? '<span class="vc-fav-thumb is-emoji">' + esc(it.preview) + '</span>'
          : '');
      out += '<button type="button" class="vc-fav-item" data-vc="fav-send" data-i="' + i + '">' +
        thumb +
        '<span class="vc-fav-main">' +
          '<span class="vc-fav-meta"><em>' + esc(it.sourceLabel || '') + ' · ' + esc(it.who || '') + '</em>' +
            (it.at ? '<time>' + esc(timeLabel(it.at)) + '</time>' : '') + '</span>' +
          '<b class="vc-fav-preview">' + esc(String(it.preview || '').slice(0, 160)) + '</b>' +
        '</span>' +
        '<span class="vc-fav-go">发送</span>' +
      '</button>';
    });
    return out;
  }
  function vcSendFavorite(it) {
    if (!it || !UI.cid) return;
    const cid = UI.cid;
    let payload = null;
    if (it.gift) {
      const gg = it.gift;
      const gift = {
        gid: String(gg.gid || '').slice(0, 40), name: String(gg.name || '').slice(0, 20),
        emoji: String(gg.emoji || '🎁').slice(0, 8) || '🎁', fen: Math.max(0, Math.round(Number(gg.fen) || 0)),
        cat: String(gg.cat || '').slice(0, 12), wish: String(gg.wish || '').slice(0, 60),
        note: String(gg.note || '').slice(0, 120), recordId: String(gg.recordId || '').slice(0, 40)
      };
      if (gg.img && /^(?:mref:|data:image\/)/i.test(gg.img)) gift.img = gg.img;
      payload = { from: 'me', kind: 'gift', text: '', gift: gift };
    } else if (it.img) payload = { from: 'me', kind: 'img', img: it.img, sticker: it.sticker ? 1 : 0 };
    else if (it.kindSend === 'emoji') payload = { from: 'me', kind: 'emoji', text: String(it.sendText || it.preview || '😊'), big: it.emojiBig ? 1 : 0 };
    else {
      const text = String(it.sendText || it.preview || '').trim();
      if (!text) { safeToast('这条收藏没有可发送的内容'); return; }
      payload = { from: 'me', kind: 'text', text: text.slice(0, 1000) };
    }
    const sent = appendMsg(cid, payload);
    if (!sent) { safeToast('发送失败'); return; }
    try {
      if (H && H.social && typeof H.social.onUserMessage === 'function') {
        H.social.onUserMessage('vchat', sent, (DB.chats[cid] || []).slice(), cid);
      }
    } catch (e) {}
    UI.sheet = '';
    UI.panel = '';
    paint({ scrollBottom: true });
    scheduleReply(cid);
    safeToast('已发送收藏内容');
  }

  function collectionTemplate() {
    const liked = DB.posts.filter(function (p) { return p.liked; }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    return '<div class="vc-body">' +
      (liked.length ? liked.map(postHtml).join('')
        : '<div class="vc-empty vc-empty-tall"><b>收藏还是空的</b><span>在朋友圈给喜欢的动态点个赞，就会出现在这里。</span></div>') +
    '</div>';
  }

  function worksTemplate() {
    const mine = DB.posts.filter(function (p) { return p.cid === 'me'; }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    return '<div class="vc-body">' +
      (mine.length ? mine.map(postHtml).join('')
        : '<div class="vc-empty vc-empty-tall"><b>还没有作品</b><span>去朋友圈发一条动态吧。</span></div>') +
    '</div>';
  }

  function emojisTemplate() {
    return '<div class="vc-body vc-emoji-page">' +
      '<div class="vc-emojis-grid">' + EMOJIS.map(function (e) {
        return '<button type="button" class="vc-emoji-cell" data-vc="copy-emoji" data-emoji="' + esc(e) + '" aria-label="复制表情 ' + esc(e) + '">' + e + '</button>';
      }).join('') + '</div>' +
      '<div class="vc-foot-note">点一下复制表情</div>' +
    '</div>';
  }

  /* ---------------- 模板：亲属卡 / 微信支付 / 子页 ---------------- */
  function officialTemplate() {
    return '<div class="vc-body">' +
      '<div class="vc-card-list">' +
        '<button type="button" class="vc-row" data-vc="go" data-go="pay">' +
          '<span class="vc-me-ic ic-pay">' + ICO.payBig + '</span>' +
          '<span class="vc-row-main"><b>微信支付</b><small>亲属卡扣款凭证与账单</small></span>' +
          '<span class="vc-chev">' + ICO.chev + '</span>' +
        '</button>' +
      '</div>' +
      '<div class="vc-foot-note">' + esc(UI.subTitle || '公众号') + '内容来自本机模拟</div>' +
    '</div>';
  }

  function newfriendsTemplate() {
    if (!CONTACTS.length) {
      return '<div class="vc-body"><div class="vc-empty vc-empty-tall"><b>还没有联系人</b><span>先在桌面通讯录里添加联系人，这里会自动同步。</span></div></div>';
    }
    const rows = CONTACTS.map(function (c) {
      return '<button type="button" class="vc-conv vc-contact" data-vc="open-chat" data-cid="' + esc(c.id) + '" data-from="newfriends" data-search="' + esc(c.name) + '">' +
        avatarHtml(c) +
        '<span class="vc-conv-main"><span class="vc-conv-top"><b>' + esc(c.name) + '</b></span><span class="vc-conv-bot"><span class="vc-preview">点击发消息</span></span></span>' +
        '<span class="vc-chev">' + ICO.chev + '</span>' +
      '</button>';
    }).join('');
    return '<div class="vc-body">' +
      '<div class="vc-group-title">全部联系人 (' + CONTACTS.length + ')</div>' +
      '<div class="vc-list vc-contact-list">' + rows + '</div>' +
      '<div class="vc-foot-note">联系人跟随桌面通讯录</div>' +
    '</div>';
  }
  function emptySubTemplate(title, desc) {
    return '<div class="vc-body"><div class="vc-empty vc-empty-tall"><b>' + esc(title) + '</b><span>' + esc(desc) + '</span></div></div>';
  }

  function cardsTemplate() {
    const ids = Object.keys(DB.cards || {});
    const cardsHtml = ids.map(function (cid) {
      const c = findContact(cid);
      const card = DB.cards[cid];
      if (!c || !card) return '';
      const remain = cardRemaining(card);
      const pct = card.limit > 0 ? Math.min(100, Math.round(card.used / card.limit * 100)) : 0;
      const active = card.state === 'active';
      return '<div class="vc-fcard">' +
        '<div class="vc-fcard-top">' +
          avatarHtml(c) +
          '<div class="vc-fcard-who"><b>' + esc(c.name) + '</b><small>' + (active ? '已绑定亲属卡' : '等待对方领取') + '</small></div>' +
          '<span class="vc-fcard-state' + (active ? ' on' : '') + '">' + (active ? '已生效' : '待领取') + '</span>' +
        '</div>' +
        '<div class="vc-fcard-nums">' +
          '<span>总额度 <b>' + esc(formatMoney(card.limit)) + '</b></span>' +
          '<span>已用 <b>' + esc(formatMoney(card.used)) + '</b></span>' +
          '<span>剩余 <b>' + esc(formatMoney(remain)) + '</b></span>' +
        '</div>' +
        '<div class="vc-fcard-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="vc-fcard-btns">' +
          '<button type="button" class="vc-fcard-primary" data-vc="card-spend" data-cid="' + esc(c.id) + '"' + (!active || remain <= 0 ? ' disabled' : '') + '>用亲属卡发红包</button>' +
          '<button type="button" class="vc-fcard-danger" data-vc="card-unbind" data-cid="' + esc(c.id) + '">解绑</button>' +
        '</div>' +
      '</div>';
    }).join('');
    return '<div class="vc-body vc-cards-body">' +
      '<div class="vc-cards-intro"><b>亲属卡</b><span>绑定联系人后，TA 用亲属卡发红包会从额度里扣款，并生成微信支付扣款凭证。也可以在聊天里说「发红包」触发。</span></div>' +
      (cardsHtml || '<div class="vc-empty"><b>还没有绑定亲属卡</b><span>点右上角加号，选择联系人赠送一张。</span></div>') +
      (cardsHtml ? '<button type="button" class="vc-primary" data-vc="open-family">再赠送一张亲属卡</button>' : '<button type="button" class="vc-primary" data-vc="open-family">赠送亲属卡</button>') +
    '</div>';
  }

  function markPayRead() {
    if (!DB) return;
    let changed = false;
    (DB.paySlips || []).forEach(function (s) { if (!s.read) { s.read = true; changed = true; } });
    if (Number(DB.payUnread) !== 0) { DB.payUnread = 0; changed = true; }
    if (changed) saveSoon();
  }
  function findSlip(id) {
    const arr = DB.paySlips || [];
    for (let i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }
  function payTemplate() {
    const slips = (DB.paySlips || []).slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    return '<div class="vc-body vc-pay-body">' +
      (slips.length
        ? '<div class="vc-group-title">亲属卡消费记录 (' + slips.length + ')</div>' +
          '<div class="vc-pay-list">' + slips.map(function (s) {
            return '<button type="button" class="vc-pay-row" data-vc="open-slip" data-sid="' + esc(s.id) + '">' +
              '<span class="vc-pay-ico">' + ICO.payBig + '</span>' +
              '<span class="vc-pay-main">' +
                '<span class="vc-pay-top"><b>亲属卡扣款凭证</b><em>' + esc(timeLabel(s.at)) + '</em></span>' +
                '<span class="vc-pay-sub">' + esc(s.user) + ' · ' + esc(s.scene) + ' · -' + esc(formatMoney(s.amount)) + '</span>' +
              '</span>' +
              '<span class="vc-chev">' + ICO.chev + '</span>' +
            '</button>';
          }).join('') + '</div>'
        : '<div class="vc-empty vc-empty-tall"><b>还没有扣款记录</b><span>绑定亲属卡后，联系人在聊天里用亲属卡发红包，就会在这里生成扣款凭证。</span>' +
          '<button type="button" class="vc-link-btn" data-vc="go" data-go="cards">打开亲属卡</button></div>') +
    '</div>';
  }
  function slipTemplate() {
    const s = findSlip(UI.slipId);
    if (!s) {
      return '<div class="vc-body"><div class="vc-empty vc-empty-tall"><b>记录不存在</b><span>这条扣款凭证已被删除。</span></div></div>';
    }
    return '<div class="vc-body vc-slip-body">' +
      '<div class="vc-slip-card">' +
        '<div class="vc-slip-head">亲属卡扣款凭证</div>' +
        '<div class="vc-slip-amt"><small>扣款金额</small><b>' + esc(formatMoney(s.amount)) + '</b></div>' +
        '<div class="vc-slip-rows">' +
          '<div><span>交易用户</span><b>' + esc(s.user) + '</b></div>' +
          '<div><span>支付场景</span><b>' + esc(s.scene) + '</b></div>' +
          '<div><span>支付方式</span><b>亲属卡</b></div>' +
          '<div><span>扣款时间</span><b>' + esc(msgTimeLabel(s.at)) + '</b></div>' +
        '</div>' +
        '<button type="button" class="vc-slip-link" data-vc="go" data-go="cards"><span>查看亲属卡</span><span class="vc-chev">' + ICO.chev + '</span></button>' +
      '</div>' +
    '</div>';
  }

  function darkModeLabel() {
    const v = DB.look && DB.look.dark;
    return v === 'on' ? '开启' : (v === 'off' ? '关闭' : '跟随全站');
  }
  function fontScaleValue() {
    const n = Number(DB.look && DB.look.fontScale);
    return isFinite(n) ? Math.min(1.3, Math.max(0.9, n)) : 1;
  }
  function fontScaleLabel(v) {
    const n = Number(v) || 1;
    if (n < 0.97) return '小';
    if (n <= 1.06) return '标准';
    if (n <= 1.18) return '大';
    return '超大';
  }
  function settingsSwitchRow(title, desc, act, on) {
    return '<div class="vc-set-row">' +
      '<span class="vc-set-main"><b>' + esc(title) + '</b><small>' + esc(desc) + '</small></span>' +
      '<button type="button" class="vc-switch' + (on ? ' on' : '') + '" data-vc="' + act + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(title) + '"><i></i></button>' +
    '</div>';
  }
  function settingsLinkRow(title, desc, go, value) {
    return '<button type="button" class="vc-set-row vc-set-btn" data-vc="go" data-go="' + esc(go) + '" data-title="' + esc(title) + '">' +
      '<span class="vc-set-main"><b>' + esc(title) + '</b>' + (desc ? '<small>' + esc(desc) + '</small>' : '') + '</span>' +
      (value ? '<span class="vc-set-val">' + esc(value) + '</span>' : '') +
      '<span class="vc-chev">' + ICO.chev + '</span>' +
    '</button>';
  }
  function settingsActionRow(title, desc, act) {
    return '<button type="button" class="vc-set-row vc-set-btn" data-vc="' + act + '">' +
      '<span class="vc-set-main"><b>' + esc(title) + '</b>' + (desc ? '<small>' + esc(desc) + '</small>' : '') + '</span>' +
      '<span class="vc-chev">' + ICO.chev + '</span>' +
    '</button>';
  }
  function settingsTemplate() {
    const enter = !!DB.settings.enterSend;
    const days3 = !!DB.settings.days3;
    const bgText = DB.look && DB.look.chatBg ? '已自定义' : '默认';
    return '<div class="vc-body vc-settings-body">' +
      '<div class="vc-card-list">' +
        settingsLinkRow('账号与安全', '', 'profile') +
      '</div>' +
      '<div class="vc-card-list">' +
        settingsLinkRow('聊天背景', '全部聊天使用的背景', 'chatbg', bgText) +
        settingsSwitchRow('回车发送消息', '关闭后按回车换行，用发送按钮发出', 'toggle-enter', enter) +
        settingsActionRow('清空全部聊天记录', '只删除 vchat 里的会话消息', 'clear-chats') +
      '</div>' +
      '<div class="vc-card-list">' +
        settingsLinkRow('深色模式', '跟随全站夜间模式，或单独开启 / 关闭', 'darkmode', darkModeLabel()) +
        settingsLinkRow('字体大小', '调整聊天文字与会话列表字号', 'fontsize', fontScaleLabel(fontScaleValue())) +
      '</div>' +
      '<div class="vc-card-list">' +
        settingsSwitchRow('仅展示最近三天的朋友圈', '超过三天的动态在朋友圈里隐藏', 'toggle-days3', days3) +
        (DB.profile.cover ? settingsActionRow('恢复默认朋友圈封面', '移除已上传的封面图片', 'clear-cover') : '') +
      '</div>' +
      '<div class="vc-card-list">' +
        settingsLinkRow('关于 vchat', '', 'about') +
        settingsActionRow('重置 vchat', '清空聊天、动态、亲属卡与个人资料', 'reset-vchat') +
      '</div>' +
      '<div class="vc-foot-note">vchat 是本站的独立本地小应用，与腾讯 / 微信官方无关。</div>' +
    '</div>';
  }

  function profileFieldRow(field, label, value) {
    return '<button type="button" class="vc-set-row vc-set-btn" data-vc="edit-profile" data-field="' + esc(field) + '">' +
      '<span class="vc-set-main"><b>' + esc(label) + '</b></span>' +
      '<span class="vc-set-val">' + esc(value || '') + '</span>' +
      '<span class="vc-chev">' + ICO.chev + '</span>' +
    '</button>';
  }
  function profileTemplate() {
    return '<div class="vc-body vc-profile-body">' +
      '<div class="vc-card-list">' +
        '<button type="button" class="vc-set-row vc-set-btn vc-profile-ava-row" data-vc="pick-profile-avatar">' +
          '<span class="vc-profile-ava">' + avatarHtml(DB.profile, 'sm') + '</span>' +
          '<span class="vc-set-main"><b>头像</b></span>' +
          '<span class="vc-chev">' + ICO.chev + '</span>' +
        '</button>' +
        profileFieldRow('name', '名字', meName()) +
        profileFieldRow('handle', '微信号', DB.profile.handle) +
        profileFieldRow('sign', '个性签名', DB.profile.sign || '未填写') +
        '<button type="button" class="vc-set-row vc-set-btn" data-vc="open-myqr">' +
          '<span class="vc-set-main"><b>我的二维码</b></span>' +
          '<span class="vc-chev">' + ICO.chev + '</span>' +
        '</button>' +
      '</div>' +
      '<div class="vc-foot-note">头像和名字与「回复设置 → 形象」同步，七个聊天框共用；其余资料只影响 vchat 里的「我」</div>' +
    '</div>';
  }

  function chatBgTemplate() {
    const rawBg = (DB.look && DB.look.chatBg) || '';
    const bg = resolveMediaRef(rawBg);
    const bgAttr = (rawBg && !bg) ? ' data-vc-bgref="' + esc(rawBg) + '"' : '';
    return '<div class="vc-body vc-look-body">' +
      '<div class="vc-chatbg-preview' + (rawBg ? ' has-bg' : '') + '"' + (bg ? ' style="background-image:url(' + esc(bg) + ')"' : '') + bgAttr + '>' +
        '<span class="vc-chatbg-demo-bubble them">今天天气不错</span>' +
        '<span class="vc-chatbg-demo-bubble me">是呀，出去走走？</span>' +
      '</div>' +
      '<div class="vc-card-list">' +
        '<button type="button" class="vc-set-row vc-set-btn" data-vc="pick-chat-bg" data-scope="global">' +
          '<span class="vc-set-main"><b>从相册选择</b><small>设为全部聊天的背景</small></span>' +
          '<span class="vc-chev">' + ICO.chev + '</span>' +
        '</button>' +
        (rawBg ? '<button type="button" class="vc-set-row vc-set-btn" data-vc="clear-chat-bg" data-scope="global">' +
          '<span class="vc-set-main"><b>恢复默认背景</b><small>使用微信默认的浅灰聊天底</small></span>' +
          '<span class="vc-chev">' + ICO.chev + '</span>' +
        '</button>' : '') +
      '</div>' +
      '<p class="vc-foot-note">进入某个聊天后，点右上角「···」→「设置聊天背景」可以单独设置这个聊天的背景。</p>' +
    '</div>';
  }
  function darkModeTemplate() {
    const cur = DB.look && DB.look.dark || 'auto';
    const opts = [
      { val: 'auto', title: '跟随全站', desc: '跟着控制中心的夜间模式一起切换' },
      { val: 'on', title: '深色', desc: 'vchat 始终保持深色外观' },
      { val: 'off', title: '浅色', desc: 'vchat 始终保持浅色外观' }
    ];
    return '<div class="vc-body vc-look-body">' +
      '<div class="vc-card-list">' + opts.map(function (o) {
        return '<button type="button" class="vc-set-row vc-set-btn vc-dark-row" data-vc="set-dark" data-val="' + o.val + '">' +
          '<span class="vc-set-main"><b>' + o.title + '</b><small>' + o.desc + '</small></span>' +
          '<span class="vc-check' + (cur === o.val ? ' on' : '') + '" aria-hidden="true">' + (cur === o.val ? ICO.pay : '') + '</span>' +
        '</button>';
      }).join('') + '</div>' +
      '<p class="vc-foot-note">深色模式只影响 vchat，不会改变桌面或其他应用的夜间模式。</p>' +
    '</div>';
  }
  function fontSizeTemplate() {
    const scale = fontScaleValue();
    return '<div class="vc-body vc-look-body">' +
      '<div class="vc-font-preview"><div class="vc-bubble vc-font-bubble">字体大小预览：晚上一起吃饭吗？</div></div>' +
      '<div class="vc-card-list vc-font-card">' +
        '<div class="vc-font-slider-row">' +
          '<span>小</span>' +
          '<input type="range" min="0.9" max="1.3" step="0.05" value="' + scale + '" data-vc-font-scale aria-label="字体大小">' +
          '<span>大</span>' +
        '</div>' +
        '<div class="vc-set-row"><span class="vc-set-main"><b>当前字号</b></span><span class="vc-set-val" data-vc-font-label>' + fontScaleLabel(scale) + '</span></div>' +
      '</div>' +
      '<p class="vc-foot-note">字体大小会同时调整聊天气泡、会话列表与输入框文字。</p>' +
    '</div>';
  }
  function aboutTemplate() {
    return '<div class="vc-body vc-about-body">' +
      '<div class="vc-about-card">' +
        '<b>关于 vchat</b>' +
        '<p>vchat 是本站的独立本地聊天小应用，联系人与头像直接读取桌面通讯录；与腾讯 / 微信官方无关。红包、转账与亲属卡均为本地界面模拟，不会产生真实交易，所有数据只保存在本机、不上传。</p>' +
      '</div>' +
      '<div class="vc-about-card">' +
        '<b>数据与隐私</b>' +
        '<p>聊天记录、朋友圈、亲属卡、聊天背景与个人资料独立保存在 yanio.vchat.v1，不读写站内聊天，也不会上传到服务器。</p>' +
      '</div>' +
    '</div>';
  }
  function pseudoQrSvg(text) {
    const n = 25;
    let h = 2166136261;
    const str = String(text || 'vchat');
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    function rand() {
      h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
      return h / 4294967296;
    }
    const grid = [];
    for (let y = 0; y < n; y++) {
      const row = [];
      for (let x = 0; x < n; x++) row.push(false);
      grid.push(row);
    }
    function finder(ox, oy) {
      for (let y = -1; y <= 7; y++) {
        for (let x = -1; x <= 7; x++) {
          const gx = ox + x, gy = oy + y;
          if (gx < 0 || gy < 0 || gx >= n || gy >= n) continue;
          if (x < 0 || x > 6 || y < 0 || y > 6) { grid[gy][gx] = false; continue; }
          const edge = x === 0 || x === 6 || y === 0 || y === 6;
          const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          grid[gy][gx] = edge || core;
        }
      }
    }
    finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if ((x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8)) continue;
        grid[y][x] = rand() > 0.52;
      }
    }
    let cells = '';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (grid[y][x]) cells += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
      }
    }
    return '<svg class="vc-qr-svg" viewBox="0 0 25 25" shape-rendering="crispEdges" aria-hidden="true">' +
      '<rect width="25" height="25" fill="#fff"/><g fill="#111">' + cells + '</g></svg>';
  }
  function editProfileField(field) {
    if (!UI.root) return;
    if (typeof H.ask !== 'function') { safeToast('当前版本不支持编辑资料'); return; }
    const map = {
      name: { title: '修改名字', placeholder: '给自己起个名字', maxLen: 12, value: meName() },
      handle: { title: '修改微信号', placeholder: 'vchat_me', maxLen: 20, value: DB.profile.handle },
      sign: { title: '修改个性签名', placeholder: '写一句个性签名', maxLen: 30, value: DB.profile.sign }
    };
    const cfg = map[field];
    if (!cfg) return;
    H.ask(cfg.title, { placeholder: cfg.placeholder, maxLen: cfg.maxLen, value: cfg.value, okLabel: '保存' }).then(function (val) {
      if (val == null || !UI.root) return;
      let v = String(val).replace(/\s+/g, ' ').trim();
      if (field === 'name') {
        v = v.slice(0, 12);
        if (!v) { safeToast('名字不能为空'); return; }
        const ID = identityApi();
        if (ID && typeof ID.setName === 'function') {
          if (!ID.setName('chat', 'me', v, { remember: true })) { safeToast('名字没保存上，请稍后再试'); return; }
          DB.profile.name = '我';
        } else {
          DB.profile.name = v;
        }
        refreshContacts();
      } else if (field === 'handle') {
        v = v.replace(/\s+/g, '').slice(0, 20) || 'vchat_me';
        DB.profile.handle = v;
      } else {
        DB.profile.sign = v.slice(0, 30);
      }
      saveNow();
      paint();
      safeToast('已保存');
    });
  }

  /* ---------------- 模板：聊天详情 ---------------- */
  function packetIcon() {
    return '<span class="vc-pkt-ico" aria-hidden="true"><svg viewBox="0 0 44 52"><rect x="2" y="2" width="40" height="48" rx="7" fill="#e9503f"/><path d="M2 16c8 6 14 8 20 8s12-2 20-8" fill="none" stroke="#f6c25c" stroke-width="2.2"/><circle cx="22" cy="25" r="9" fill="#f6c25c"/><path d="M18 21l4 5 4-5M18.5 25h7M18.5 28h7M22 26v6" stroke="#b8372a" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg></span>';
  }
  function transferIcon() {
    return '<span class="vc-tr-ico" aria-hidden="true">' + ICO.transfer + '</span>';
  }
  function giftPriceText(fen) {
    const n = Number(fen);
    if (!isFinite(n) || n < 0) return '';
    return n > 0 ? ('¥' + (Math.round(n) / 100).toFixed(2)) : '免费';
  }
  function giftPreviewText(g) {
    g = g || {};
    return String(g.name || '').trim() || String(g.note || '').trim() || '一份小礼物';
  }
  function giftNoteOf(g) {
    g = g || {};
    const name = String(g.name || '').trim();
    if (!name) return '';
    const note = String(g.note || '').trim();
    if (!note || note === name) return String(g.wish || '').trim();
    if (note === '一份小礼物') return String(g.wish || '').trim() || note;
    return note;
  }
  function giftArtHtml(g, cls) {
    g = g || {};
    const rawImg = (typeof g.img === 'string' && /^(?:data:image\/|mref:)/i.test(g.img)) ? g.img : '';
    const imgTag = rawImg ? (postImgTag(rawImg) || '<img src="' + esc(rawImg) + '" alt="">') : '';
    const emoji = String(g.emoji || '').trim();
    const inner = imgTag || (emoji ? esc(emoji) : ICO.gift);
    return '<span class="' + (cls || 'vc-gift-art') + (rawImg || emoji ? ' has-pic' : ' is-ico') + '" aria-hidden="true">' + inner + '</span>';
  }
  function fileIcon() {
    return '<span class="vc-file-ico" aria-hidden="true"><svg viewBox="0 0 44 54">' +
      '<rect x="2" y="2" width="40" height="50" rx="7"/>' +
      '<path d="M13 17h18M13 25h18M13 33h11"/>' +
    '</svg></span>';
  }
  function familyIcon() {
    return '<span class="vc-fam-ico" aria-hidden="true">' + ICO.familyCard + '</span>';
  }

  function cardMessageHtml(m, c) {
    const mine = m.from === 'me';
    const mid = esc(m.id || '');
    if (m.kind === 'packet') {
      const p = m.packet || {};
      const opened = !!p.opened;
      const em = opened ? '已领取' : (p.fromCard ? '亲属卡支付' : '微信红包');
      return '<button type="button" class="vc-card vc-card-packet' + (opened ? ' is-opened' : '') + '" data-vc="open-msg-card" data-mid="' + mid + '" aria-label="查看红包">' +
        packetIcon() +
        '<span class="vc-card-main"><b>' + esc(p.bless || '恭喜发财') + '</b><em>' + esc(em) + '</em></span>' +
        '<span class="vc-card-foot">红包</span>' +
      '</button>';
    }
    if (m.kind === 'transfer') {
      const t = m.transfer || {};
      const accepted = !!t.accepted;
      return '<button type="button" class="vc-card vc-card-transfer' + (accepted ? ' is-accepted' : '') + '" data-vc="open-msg-card" data-mid="' + mid + '" aria-label="查看转账">' +
        transferIcon() +
        '<span class="vc-card-main"><b>' + esc(formatMoney(t.amount)) + '</b><em>' + esc(t.note || (mine ? '转给 ' + (c ? c.name : '对方') : '转账')) + '</em></span>' +
        '<span class="vc-card-foot">' + (accepted ? '已收款' : (mine ? '待对方收款' : '待收款')) + ' · 转账</span>' +
      '</button>';
    }
    if (m.kind === 'family') {
      const f = m.family || {};
      return '<button type="button" class="vc-card vc-card-family' + (f.claimed ? ' is-claimed' : '') + '" data-vc="open-msg-card" data-mid="' + mid + '" aria-label="查看亲属卡">' +
        familyIcon() +
        '<span class="vc-card-main"><b>' + (mine ? '赠送一张亲属卡' : '收到一张亲属卡') + '</b><em>额度 ' + esc(formatMoney(f.limit)) + '</em></span>' +
        '<span class="vc-card-foot">' + (f.claimed ? '已领取' : '待领取') + ' · 亲属卡</span>' +
      '</button>';
    }
    if (m.kind === 'gift') {
      const g = m.gift || {};
      const title = giftPreviewText(g);
      const sub = giftNoteOf(g);
      const price = String(g.name || '').trim() && g.fen != null ? giftPriceText(g.fen) : '';
      return '<button type="button" class="vc-card vc-card-gift" data-vc="open-msg-card" data-mid="' + mid + '" aria-label="查看礼物 ' + esc(title) + '">' +
        giftArtHtml(g) +
        '<span class="vc-card-main"><b>' + esc(title) + '</b>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</span>' +
        '<span class="vc-card-foot">' + esc('礼物' + (price ? ' · ' + price : '')) + '</span>' +
      '</button>';
    }
    if (m.kind === 'file') {
      const f = m.file || {};
      return '<button type="button" class="vc-card vc-card-file" data-vc="open-msg-card" data-mid="' + mid + '" aria-label="查看文件">' +
        '<span class="vc-card-main"><b>' + esc(f.name || '未命名文件') + '</b><em>' + esc(formatSize(f.size)) + '</em></span>' +
        fileIcon() +
      '</button>';
    }
    if (m.kind === 'music') {
      if (H && H.chatBox && H.chatBox.music && typeof H.chatBox.music.cardHtml === 'function') {
        return H.chatBox.music.cardHtml(m);
      }
      const mu = m.music || {};
      return '<div class="vc-qk-card vc-qk-music">' +
        '<span class="vc-qk-ic">♪</span>' +
        '<span class="vc-qk-main"><b>' + esc(String(mu.title || '').trim() || '分享音乐') + '</b>' +
          (mu.artist ? '<em>' + esc(String(mu.artist)) + '</em>' : '') + '</span>' +
        '<span class="vc-qk-tag">音乐</span>' +
      '</div>';
    }
    if (m.kind === 'wenxin') {
      const wq = m.wenxin || {};
      const qtext = String(wq.qtext || m.text || '').trim().replace(/^\[问心\]\s*/, '');
      const qtype = String(wq.qtype || '');
      const qlabel = ({ single: '单选', multi: '多选', judge: '判断', vote: '投票', text: '文字', blank: '填空', rquestion: '反问', match: '连线', order: '排序', relay: '接龙' })[qtype] || '题卡';
      const opts = Array.isArray(wq.options) ? wq.options.slice(0, 12) : [];
      const wans = wq.answer && typeof wq.answer === 'object' ? wq.answer : null;
      const wpicks = wans && Array.isArray(wans.picks) ? wans.picks : [];
      return '<div class="vc-qk-card vc-qk-wenxin" data-wxqid="' + esc(String(wq.id || '')) + '" data-wxbox="vchat" data-wxcid="' + esc(String(c && c.id || '')) + '">' +
        '<span class="vc-qk-top"><span class="vc-qk-ic">?</span><b>问心 · ' + esc(qlabel) + '</b>' + (wans ? '<i class="wx-ans-tag">已答</i>' : '') + '</span>' +
        '<span class="vc-qk-q">' + esc(qtext) + '</span>' +
        (opts.length ? '<span class="vc-qk-opts">' + opts.map(function (o, oi) { return '<span' + (wpicks.indexOf(oi) >= 0 ? ' class="wx-picked"' : '') + '>' + esc(o) + '</span>'; }).join('') + '</span>' : '') +
        (wans ? '<span class="wx-answer">TA 回答：' + esc(String(wans.text || '')) + '</span>' : '') +
      '</div>';
    }
    if (m.kind === 'touch') {
      const tc = m.touch || {};
      const acts = Array.isArray(tc.actions) ? tc.actions.filter(function (x) { return String(x || '').trim(); }).slice(0, 5) : [];
      const note = String(tc.note || '').trim();
      return '<div class="vc-qk-card vc-qk-touch">' +
        '<span class="vc-qk-top"><span class="vc-qk-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z"/></svg></span><b>触碰</b></span>' +
        (acts.length ? '<span class="vc-qk-acts">' + acts.map(function (a) { return '<span>' + esc(a) + '</span>'; }).join('') + '</span>' : '') +
        (note ? '<span class="vc-qk-note">「' + esc(note) + '」</span>' : '') +
      '</div>';
    }
    return '';
  }

  function vcMsgPreview(m) {
    if (!m) return '';
    if (m.kind === 'img') return m.sticker ? '[表情]' : (m.snow ? '[雪迹]' : '[图片]');
    if (m.kind === 'voice') return '[语音 ' + Math.max(1, Math.round(Number(m.voice && m.voice.dur) || 1)) + '″]';
    if (m.kind === 'dice') return '[骰子] ' + diceValueOf(m) + '点';
    if (m.kind === 'emoji') return '[表情] ' + String(m.text || '');
    if (m.kind === 'packet') return '[红包] ' + ((m.packet && m.packet.bless) || '');
    if (m.kind === 'transfer') return '[转账]' + ((m.transfer && m.transfer.note) ? ' ' + m.transfer.note : '');
    if (m.kind === 'family') return '[亲属卡]';
    if (m.kind === 'gift') return '[礼物] ' + giftPreviewText(m.gift);
    if (m.kind === 'file') return '[文件] ' + ((m.file && m.file.name) || '');
    if (m.kind === 'music') {
      const mu = m.music || {};
      return '[音乐] ' + [mu.title || '分享音乐', mu.artist || ''].filter(Boolean).join(' - ');
    }
    if (m.kind === 'wenxin') {
      const wq = m.wenxin || {};
      return '[问心] ' + (wq.qtext || String(m.text || '').replace(/^\[问心\]\s*/, '') || '题卡');
    }
    if (m.kind === 'touch') {
      const tc = m.touch || {};
      const acts = Array.isArray(tc.actions) && tc.actions.length ? tc.actions.join('、') : '触碰';
      return '[触碰] ' + acts + (tc.note ? '：' + tc.note : '');
    }
    return String(m.text == null ? '' : m.text);
  }
  function vcMsgSearchHtml() {
    const q = String(UI.msgSearch || '').trim().toLowerCase();
    if (!q) return '<div class="vc-picker-empty">输入关键词搜索当前聊天的文字消息</div>';
    const arr = (DB && DB.chats && DB.chats[UI.cid]) || [];
    const hits = [];
    arr.forEach(function (m) {
      if (!m || m.kind === 'sys' || m.recalled) return;
      const txt = vcMsgPreview(m) || '';
      if (String(txt).toLowerCase().indexOf(q) < 0) return;
      hits.push(m);
    });
    if (!hits.length) return '<div class="vc-picker-empty">没有找到匹配的消息</div>';
    return hits.slice(-100).reverse().map(function (m) {
      const mine = m.from === 'me';
      return '<button type="button" class="vc-fav-item vc-msg-hit" data-vc="msg-jump" data-mid="' + esc(m.id || '') + '">' +
        '<span class="vc-fav-main">' +
          '<span class="vc-fav-meta"><em>' + esc(mine ? '我' : contactName(UI.cid)) + ' · ' + esc(timeLabel(m.at)) + '</em></span>' +
          '<b class="vc-fav-preview">' + esc(String(vcMsgPreview(m) || '[消息]').slice(0, 140)) + '</b>' +
        '</span>' +
      '</button>';
    }).join('');
  }
  function vcQuoteHtml(m, c) {
    if (!m || !m.quote) return '';
    const q = m.quote;
    const who = q.from === 'me' ? '我' : ((c && c.name) || '对方');
    return '<div class="vc-quote"><span class="vc-quote-in"><b>' + esc(who) + '：</b>' + esc(String(q.text || '').slice(0, 120)) + '</span></div>';
  }
  const DICE_PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function diceFaceHtml(v, cls) {
    const val = diceValueOf(v);
    const pips = DICE_PIPS[val] || DICE_PIPS[1];
    let cells = '';
    for (let i = 0; i < 9; i++) cells += '<i class="pip' + (pips.indexOf(i) >= 0 ? '' : ' off') + '"></i>';
    return '<span class="vc-dice' + (cls ? ' ' + cls : '') + '" data-val="' + val + '" role="img" aria-label="骰子 ' + val + '点">' + cells + '</span>';
  }
  function paintDiceFace(el, v) {
    if (!el) return;
    const val = diceValueOf(v);
    const pips = DICE_PIPS[val] || DICE_PIPS[1];
    for (let i = 0; i < el.children.length && i < 9; i++) {
      el.children[i].className = 'pip' + (pips.indexOf(i) >= 0 ? '' : ' off');
    }
    el.setAttribute('data-val', String(val));
    el.setAttribute('aria-label', '骰子 ' + val + '点');
  }
  function animateDiceRoll(el, target) {
    if (!el) return;
    el.classList.add('is-rolling');
    let n = 0;
    const total = 8;
    const step = function () {
      if (!el.isConnected) return;
      n++;
      if (n >= total) {
        paintDiceFace(el, target);
        el.classList.remove('is-rolling');
        return;
      }
      paintDiceFace(el, 1 + Math.floor(Math.random() * 6));
      UI.timers.push(setTimeout(step, 65));
    };
    UI.timers.push(setTimeout(step, 70));
  }
  /* 联系人消息旁的心跳（回复设置 → 聊天框 → 心跳显示 可关 / 可按联系人覆盖） */
  function vcHeartHtml(m, c) {
    if (POV || !m || m.from === 'me' || m.kind === 'sys' || m.recalled || m.viaPhone) return '';
    const Hrt = window.Y && window.Y.heart;
    if (!Hrt || typeof Hrt.forMessage !== 'function' || typeof Hrt.html !== 'function') return '';
    const cid = UI.cid || (c && c.id) || '';
    const hr = Hrt.forMessage('vchat', cid, {
      id: m.id, at: m.at, from: m.from, kind: m.kind || 'text',
      text: m.text || m.img || ''
    });
    return hr ? Hrt.html(hr, 'vc-hr') : '';
  }
  function msgRow(m, c, merged) {
    const mine = m.from === 'me';
    const who = mine ? DB.profile : c;
    const mid = esc(m.id || '');
    const isCard = m.kind === 'packet' || m.kind === 'transfer' || m.kind === 'family' || m.kind === 'gift' || m.kind === 'file' || m.kind === 'music' || m.kind === 'wenxin' || m.kind === 'touch' || m.kind === 'dice';
    const qHtml = vcQuoteHtml(m, c);
    let content;
    if (m.fwdCard) {
      const fcHtml = window.Y && Y.util && Y.util.fwdCardHtml ? Y.util.fwdCardHtml(m.fwdCard, m.fwd) : '';
      content = '<div class="vc-bubble vc-fwd-card">' + fcHtml + '</div>';
    } else if (m.kind === 'img' && m.img) {
      content = '<button type="button" class="vc-bubble-img' + (m.sticker ? ' sticker' : '') + '" data-vc="preview" data-mid="' + mid + '" aria-label="' + (m.sticker ? '查看表情包' : '查看图片') + '">' +
        (postImgTag(m.img) || '<img src="' + esc(m.img) + '" alt="聊天图片">') + '</button>';
    } else if (m.kind === 'dice') {
      content = '<div class="vc-dice-msg">' + diceFaceHtml(diceValueOf(m)) + '</div>';
    } else if (m.kind === 'emoji') {
      const et = String(m.text || '');
      content = m.big
        ? '<div class="vc-emoji-big">' + esc(et) + '</div>'
        : '<div class="vc-bubble vc-emoji-bubble">' + esc(et) + '</div>';
    } else if (m.kind === 'voice') {
      const dur = Math.max(1, Math.round(Number(m.voice && m.voice.dur) || 1));
      const inner = '<span class="vc-voice-wave" aria-hidden="true">' + ICO.wave + '</span><span>' + dur + '″</span>';
      const vw = Math.round(Math.min(204, 78 + Math.min(60, dur) * 2.1));
      const vstyle = ' style="min-width:' + vw + 'px"';
      content = (m.voice && m.voice.audio)
        ? '<button type="button" class="vc-bubble vc-voice-bubble vc-voice-play" style="min-width:' + vw + 'px" data-vc="play-voice" data-mid="' + mid + '" aria-label="播放语音 ' + dur + ' 秒">' + inner + '</button>'
        : '<div class="vc-bubble vc-voice-bubble"' + vstyle + '>' + inner + '</div>';
    } else if (isCard) {
      content = cardMessageHtml(m, c);
    } else {
      const text = String(m.text == null ? '' : m.text);
      const V = window.YanioVoiceUI;
      const speak = (V && typeof V.btnHTML === 'function' && (!mine || (V.allowMine && V.allowMine())))
        ? V.btnHTML(text, mine, UI.cid || (c && c.id) || '') : '';
      content = '<div class="vc-bubble">' + esc(text) + speak + '</div>';
    }
    const fwdMark = window.Y && Y.util && Y.util.fwdBadgeHtml ? Y.util.fwdBadgeHtml(m) : '';
    const viaMark = (m.viaPhone && window.Y && Y.util && Y.util.viaMarkHtml)
      ? Y.util.viaMarkHtml(m, mine ? contactName(UI.cid || (c && c.id) || '') : meName(), 'vc-via') : '';
    const favMark = fwdMark + (m.fav ? '<span class="vc-fav-star" title="已收藏" aria-label="已收藏">★</span>' : '');
    return '<div class="vc-msg ' + (mine ? 'me' : 'them') + (isCard ? ' kind-' + m.kind : '') + (merged ? ' merged' : '') + (qHtml ? ' has-quote' : '') + '" data-mid="' + mid + '">' +
      avatarHtml(who, 'sm') +
      '<div class="vc-msg-body">' + content + qHtml + favMark + viaMark + vcHeartHtml(m, c) + '</div>' +
    '</div>';
  }

  function imgStackRow(list, c, key) {
    const mine = list[0].from === 'me';
    const who = mine ? DB.profile : c;
    const idx = list.length - 1;
    const top = list[idx];
    const n = list.length;
    const kid = esc(key);
    return '<div class="vc-msg vc-msg-stack ' + (mine ? 'me' : 'them') + '" data-stack="' + kid + '">' +
      avatarHtml(who, 'sm') +
      '<div class="vc-msg-body vc-stack-body">' +
        '<button type="button" class="vc-img-stack" data-vc="expand-stack" data-key="' + kid + '" aria-label="展开 ' + n + ' 张图片">' +
          '<span class="vc-stack-sheet s3"></span><span class="vc-stack-sheet s2"></span>' +
          (postImgTag(top.img) || '<img src="' + esc(top.img) + '" alt="聊天图片">') +
        '</button>' +
        '<button type="button" class="vc-stack-pill" data-vc="expand-stack" data-key="' + kid + '">展开 ' + n + '</button>' +
        vcHeartHtml(top, c) +
      '</div>' +
    '</div>';
  }

  /* 加号面板：2 行 × 4 列一页，可左右滑或点圆点翻页（微信式）。
     底部栏已有的表情包（表情面板）和语音输入（左侧语音键）不再重复放进加号。 */
  const PLUS_PAGE_SIZE = 8;
  function plusPanelHtml() {
    const items = [
      { act: 'pick-img', label: '相册', ic: ICO.image },
      { act: 'pick-camera', label: '拍摄', ic: ICO.camera },
      { act: 'open-call', label: '视频通话', ic: ICO.video },
      { act: 'open-fav', label: '收藏', ic: ICO.star },
      { act: 'pick-file', label: '文件', ic: ICO.file },
      { act: 'open-packet', label: '红包', ic: ICO.packet },
      { act: 'open-transfer', label: '转账', ic: ICO.transfer },
      { act: 'open-music', label: '音乐', ic: ICO.music },
      { act: 'send-dice', label: '骰子', ic: ICO.dice },
      { act: 'poke-contact', label: '拍一拍', ic: ICO.poke },
      { act: 'open-family', label: '亲属卡', ic: ICO.familyCard },
      { act: 'open-gift', label: '礼物', ic: ICO.gift },
      { act: 'open-snow', label: '雪迹', ic: ICO.snow },
      { act: 'open-wenxin', label: '问心', ic: ICO.wenxin },
      { act: 'open-touch', label: '触碰', ic: ICO.touch }
    ];
    const POV_OK = { 'pick-img': 1, 'pick-camera': 1, 'open-call': 1, 'pick-file': 1, 'open-packet': 1, 'open-transfer': 1, 'send-dice': 1, 'poke-contact': 1 };
    const shownItems = POV ? items.filter(function (it) { return POV_OK[it.act]; }) : items;
    const pages = paginate(shownItems, PLUS_PAGE_SIZE);
    const cur = Math.max(0, Math.min(pages.length - 1, Number(UI.plusPage) || 0));
    const pageHtml = pages.map(function (list, pi) {
      return '<div class="vc-plus-page" data-page="' + pi + '">' +
        '<div class="vc-plus-grid">' + list.map(function (it) {
          return '<button type="button" class="vc-plus-item" data-vc="' + it.act + '">' +
            '<span class="vc-plus-ic">' + it.ic + '</span><span>' + it.label + '</span></button>';
        }).join('') + '</div>' +
      '</div>';
    }).join('');
    const dots = pages.length > 1
      ? '<div class="vc-plus-dots" aria-label="加号功能分页">' + pages.map(function (_, pi) {
          return '<button type="button" class="vc-plus-dot' + (pi === cur ? ' on' : '') + '" data-vc="plus-page" data-page="' + pi + '" aria-label="第 ' + (pi + 1) + ' 页" aria-pressed="' + (pi === cur ? 'true' : 'false') + '"></button>';
        }).join('') + '</div>'
      : '';
    return '<div class="vc-plus-pager" data-vc-plus-pager>' + pageHtml + '</div>' + dots;
  }

  /* 拍一拍动作（取字卡库「拍一拍」） */
  function vcPokeAction(cid) {
    const list = [];
    vcMaterialPool(cid, 'import.拍一拍').forEach(function (x) {
      const t = vcCardText(x);
      if (t && list.indexOf(t) < 0) list.push(t);
    });
    return list.length ? list[Math.floor(Math.random() * list.length)] : '拍了拍';
  }

  /* ---------------- 微信式表情 / 表情包面板 ---------------- */
  const EP_TABS = ['emoji', 'kao', 'sticker', 'image'];
  const EP_LABELS = { emoji: 'emoji', kao: '颜文字', sticker: '表情包', image: '图片' };
  const EP_SRCS = [
    { k: 'all', label: '全部' },
    { k: 'preset', label: '系统预设' },
    { k: 'public', label: '公用字卡' },
    { k: 'exclusive', label: '专属字卡' }
  ];
  function epS() {
    if (!UI.ep) UI.ep = { tab: 'emoji', src: 'all', group: 'all', flat: [], scroll: {}, cats: null, _cid: '' };
    return UI.ep;
  }
  function epMaterialCid() {
    if (UI.cid) return UI.cid;
    const c = CONTACTS[0];
    return (c && c.id) || 'ta';
  }
  function epBuildCats() {
    const s = epS();
    const cid = epMaterialCid();
    s._cid = cid;
    const M = window.Y && window.Y.materials;
    try { if (M && M.invalidate) M.invalidate(); } catch (e) {}
    const cards = function (path, book) {
      if (!M || typeof M.pool !== 'function') return [];
      try { return (M.pool(cid, path, book) || []).slice(); } catch (e) { return []; }
    };
    const pushItem = function (out, seen, x, kind, scope) {
      if (!x) return;
      if (kind === 'text') {
        const t = vcCardText(x);
        if (!t || seen['t:' + t]) return;
        seen['t:' + t] = 1;
        out.push({ type: 'text', text: t, src: '', group: String(x.group || '').trim() || '未分组', scope: scope });
        return;
      }
      const src = String(x.src || '').trim();
      if (!src || seen['s:' + src]) return;
      seen['s:' + src] = 1;
      out.push({ type: kind, src: src, text: String(x.text || (kind === 'sticker' ? '表情包' : '图片')), group: String(x.group || '').trim() || '未分组', scope: scope });
    };
    const read = function (path, kind, withBuiltin) {
      const out = [], seen = {};
      if (withBuiltin) {
        EMOJIS.forEach(function (e) {
          if (seen['t:' + e]) return;
          seen['t:' + e] = 1;
          out.push({ type: 'text', text: e, src: '', group: '微信表情', scope: 'preset' });
        });
      }
      cards(path, 'preset').forEach(function (x) { pushItem(out, seen, x, kind, 'preset'); });
      cards(path, 'added').forEach(function (x) { pushItem(out, seen, x, kind, x && x._scope === 'exclusive' ? 'exclusive' : 'public'); });
      return out;
    };
    const cats = {};
    cats.emoji = { key: 'emoji', items: read('import.emoji', 'text', true) };
    cats.kao = { key: 'kao', items: read('import.颜文字', 'text', false) };
    cats.sticker = { key: 'sticker', items: read('import.表情包', 'sticker', false) };
    cats.image = { key: 'image', items: read('import.图片', 'image', false) };
    s.cats = cats;
  }
  function epOpen(tab) {
    const s = epS();
    if (tab === 'smile') tab = 'emoji';
    s.cats = null;
    epBuildCats();
    s.tab = EP_TABS.indexOf(tab) >= 0 ? tab : 'emoji';
    s.src = 'all';
    s.group = 'all';
    s.flat = [];
  }
  function epTabIcon(key) {
    const s = epS();
    const cat = s.cats && s.cats[key];
    const first = cat && cat.items && cat.items[0];
    if (first && first.src) {
      const img = postImgTag(first.src) || '<img src="' + esc(first.src) + '" alt="">';
      return '<span class="vc-ep-ic is-img">' + img + '</span>';
    }
    if (first && first.text) {
      const chars = Array.from(String(first.text).trim());
      const glyph = key === 'kao' ? '颜' : (chars[0] || '😀');
      return '<span class="vc-ep-ic is-txt">' + esc(glyph) + '</span>';
    }
    if (key === 'image') return '<span class="vc-ep-ic is-svg">' + ICO.image + '</span>';
    if (key === 'sticker') return '<span class="vc-ep-ic is-svg">' + ICO.face + '</span>';
    return '<span class="vc-ep-ic is-svg">' + ICO.smile + '</span>';
  }
  function epCellHtml(it, i, key) {
    if (it.src) {
      const img = postImgTag(it.src) || '<img src="' + esc(it.src) + '" alt="">';
      return '<button type="button" class="vc-ep-cell is-sticker" data-vc="ep-send" data-i="' + i + '" aria-label="发送' + (key === 'image' ? '图片' : '表情包') + '">' + img + '</button>';
    }
    const txt = String(it.text || '');
    const cls = key === 'kao' ? ' is-kao' : (txt.length > 2 && !/^\p{Extended_Pictographic}/u.test(txt) ? ' is-small' : ' is-emoji');
    return '<button type="button" class="vc-ep-cell' + cls + '" data-vc="ep-text" data-i="' + i + '" aria-label="插入 ' + esc(txt.slice(0, 24)) + '">' + esc(txt) + '</button>';
  }
  function epGridClass(key) {
    if (key === 'sticker' || key === 'image') return 'is-sticker';
    if (key === 'kao') return 'is-kao';
    return 'is-emoji';
  }
  function epEmptyHtml(key) {
    if (key === 'sticker') return '<div class="vc-ep-empty"><b>还没有表情包</b><span>去桌面「字卡库 → 自行添加字卡」选「表情包」上传图片，这里就会出现。</span></div>';
    if (key === 'image') return '<div class="vc-ep-empty"><b>还没有图片</b><span>在字卡库「图片」分类里添加的字卡会出现在这里。</span></div>';
    if (key === 'kao') return '<div class="vc-ep-empty"><b>还没有颜文字</b><span>在字卡库「颜文字」分类里添加一张，就会出现在这里。</span></div>';
    return '<div class="vc-ep-empty"><b>还没有 emoji</b><span>在字卡库「emoji」分类里添加一个 emoji，就会出现在这里。</span></div>';
  }
  function epPanelHtml() {
    const s = epS();
    if (!s.cats || s._cid !== epMaterialCid()) epBuildCats();
    if (EP_TABS.indexOf(s.tab) < 0) s.tab = 'emoji';
    if (['all', 'preset', 'public', 'exclusive'].indexOf(s.src) < 0) s.src = 'all';
    const tab = s.tab;
    const cat = s.cats[tab] || { items: [] };
    const all = cat.items || [];
    const sourceItems = s.src === 'all' ? all.slice() : all.filter(function (it) { return it.scope === s.src; });
    const groups = [], gmap = {};
    sourceItems.forEach(function (it) {
      const g = it.group || '未分组';
      if (!gmap[g]) { gmap[g] = { name: g, count: 0 }; groups.push(gmap[g]); }
      gmap[g].count++;
    });
    let group = s.group || 'all';
    if (group !== 'all' && !gmap[group]) group = 'all';
    s.group = group;
    const items = group === 'all' ? sourceItems.slice() : sourceItems.filter(function (it) { return (it.group || '未分组') === group; });
    const order = [];
    let grid = '';
    if (!items.length) {
      const hadAny = s.src !== 'all' && all.length;
      grid = hadAny
        ? '<div class="vc-ep-empty"><b>当前来源还没有字卡</b><span>切回「全部」或去桌面「字卡库」添加。</span></div>'
        : epEmptyHtml(tab);
      s.flat = [];
    } else {
      const addCell = function (it) {
        const i = order.length;
        order.push(it);
        grid += epCellHtml(it, i, tab);
      };
      if (tab === 'emoji' && s.src === 'all' && group === 'all') {
        const rec = UI.recentEmojis || [];
        if (rec.length) {
          grid += '<div class="vc-ep-sec">最近使用</div>' + rec.map(function (e) {
            return '<button type="button" class="vc-ep-cell is-emoji" data-vc="ep-emoji" data-emoji="' + esc(e) + '" aria-label="表情 ' + esc(e) + '">' + esc(e) + '</button>';
          }).join('');
        }
      }
      if (group === 'all' && groups.length > 1) {
        groups.forEach(function (g) {
          grid += '<div class="vc-ep-sec">' + esc(g.name) + ' · ' + g.count + '</div>';
          items.forEach(function (it) {
            if ((it.group || '未分组') === g.name) addCell(it);
          });
        });
      } else {
        items.forEach(addCell);
      }
      s.flat = order;
    }
    const srcHtml = EP_SRCS.map(function (x) {
      const on = s.src === x.k;
      return '<button type="button" class="vc-ep-src' + (on ? ' on' : '') + '" data-vc="ep-src" data-src="' + x.k + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + x.label + '</button>';
    }).join('');
    const groupHtml = '<button type="button" class="vc-ep-gchip' + (group === 'all' ? ' on' : '') + '" data-vc="ep-group" data-g="all">全部 · ' + sourceItems.length + '</button>' + groups.map(function (g) {
      return '<button type="button" class="vc-ep-gchip' + (group === g.name ? ' on' : '') + '" data-vc="ep-group" data-g="' + esc(g.name) + '">' + esc(g.name) + ' · ' + g.count + '</button>';
    }).join('');
    const tabs = EP_TABS.map(function (key) {
      const on = key === s.tab;
      const label = EP_LABELS[key] || key;
      return '<button type="button" class="vc-ep-tab' + (on ? ' on' : '') + '" data-vc="ep-tab" data-tab="' + esc(key) + '" aria-label="' + esc(label) + '" aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(label) + '">' + epTabIcon(key) + '<span class="vc-ep-lab">' + esc(label) + '</span></button>';
    }).join('');
    return '<div class="vc-ep-head">' +
        '<div class="vc-ep-srcs" role="tablist" aria-label="字卡来源">' + srcHtml + '</div>' +
        '<div class="vc-ep-groups" role="tablist" aria-label="字卡分组">' + groupHtml + '</div>' +
      '</div>' +
      '<div class="vc-ep-scroll" data-vc-ep-scroll data-tab="' + esc(s.tab) + '">' +
        '<div class="vc-ep-grid ' + epGridClass(s.tab) + '">' + grid + '</div>' +
      '</div>' +
      '<div class="vc-ep-tabs" role="tablist" aria-label="表情分类">' + tabs + '</div>';
  }
  function refreshEmojiPanelDom() {
    if (!UI.root) return false;
    const panel = UI.composeEmojiOpen
      ? UI.root.querySelector('.vc-compose-emoji-panel')
      : UI.root.querySelector('.vc-emoji-panel');
    if (!panel) return false;
    const s = epS();
    const oldSc = panel.querySelector('.vc-ep-scroll');
    if (oldSc) {
      const oldTab = oldSc.getAttribute('data-tab') || s.tab;
      s.scroll[oldTab] = Math.max(0, Math.round(oldSc.scrollTop || 0));
    }
    panel.innerHTML = epPanelHtml();
    const sc = panel.querySelector('.vc-ep-scroll');
    if (sc) sc.scrollTop = Math.max(0, Number(s.scroll[s.tab]) || 0);
    return true;
  }

  function updateVcEmojiBtn(btn, on) {
    if (!btn) return;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? '切换键盘' : '表情');
    btn.innerHTML = on ? ICO.keyboard : ICO.smile;
  }

  function pinVcChatBottom(chat) {
    const msgs = chat && chat.querySelector('[data-vc-msgs]');
    if (!msgs) return;
    msgs.scrollTop = msgs.scrollHeight;
    try {
      requestAnimationFrame(function () { if (msgs.isConnected) msgs.scrollTop = msgs.scrollHeight; });
    } catch (e) {}
  }

  /* 只更新聊天底部的表情 / 加号面板与按钮状态，不整页重绘：
     切换分类不闪、快速连按跟着点击开合 */
  function syncChatPanelDom(opts) {
    opts = opts || {};
    if (!UI.root) return false;
    const chat = UI.root.querySelector('.vc-chat');
    if (!chat) return false;
    const wantEmoji = UI.panel === 'emoji';
    const wantPlus = UI.panel === 'plus';
    chat.classList.toggle('has-panel', !!(wantEmoji || wantPlus));
    let emojiPanel = chat.querySelector('.vc-emoji-panel');
    if (wantEmoji) {
      if (emojiPanel) emojiPanel.remove();
      emojiPanel = document.createElement('div');
      emojiPanel.className = 'vc-panel vc-emoji-panel';
      emojiPanel.setAttribute('data-vc-panel', 'emoji');
      emojiPanel.innerHTML = epPanelHtml();
      const plusPanel0 = chat.querySelector('.vc-plus');
      if (plusPanel0) chat.insertBefore(emojiPanel, plusPanel0);
      else chat.appendChild(emojiPanel);
    } else if (emojiPanel) {
      emojiPanel.remove();
    }
    const plusPanel = chat.querySelector('.vc-plus');
    if (plusPanel) {
      plusPanel.hidden = !wantPlus;
      if (wantPlus) {
        const pager = plusPanel.querySelector('.vc-plus-pager');
        if (pager) { try { pager.scrollLeft = 0; } catch (e) {} }
        plusPanel.querySelectorAll('.vc-plus-dot').forEach(function (d) {
          const on = Number(d.getAttribute('data-page')) === 0;
          d.classList.toggle('on', on);
          d.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
    }
    updateVcEmojiBtn(chat.querySelector('[data-vc="toggle-emoji"]'), wantEmoji);
    const plusBtn = chat.querySelector('[data-vc="toggle-plus"]');
    if (plusBtn) {
      plusBtn.classList.toggle('on', wantPlus);
      plusBtn.setAttribute('aria-expanded', wantPlus ? 'true' : 'false');
    }
    if (opts.scrollBottom) pinVcChatBottom(chat);
    const inp = chat.querySelector('[data-vc-input]');
    if (opts.focusInput && inp) {
      try {
        inp.focus({ preventScroll: true });
        const len = inp.value.length;
        inp.setSelectionRange(len, len);
      } catch (e) {}
    }
    if (opts.blurInput) {
      const ae = document.activeElement;
      if (ae && ae.matches && ae.matches('[data-vc-input]')) { try { ae.blur(); } catch (e) {} }
    }
    return true;
  }

  /* 评论输入框的表情面板同理：开关只增删面板，不重画整页 */
  function syncCommentEmojiDom(opts) {
    opts = opts || {};
    if (!UI.root) return false;
    const bar = UI.root.querySelector('.vc-comment-bar');
    if (!bar) return false;
    const want = UI.panel === 'emoji';
    const app = UI.root.querySelector('.vc-app');
    if (app) app.classList.toggle('is-comment-emoji', want);
    let panel = UI.root.querySelector('.vc-comment-emoji-panel');
    if (want) {
      if (panel) panel.remove();
      panel = document.createElement('div');
      panel.className = 'vc-panel vc-emoji-panel vc-comment-emoji-panel';
      panel.setAttribute('data-vc-panel', 'emoji');
      panel.innerHTML = epPanelHtml();
      try { bar.insertAdjacentElement('afterend', panel); } catch (e) { bar.parentNode.insertBefore(panel, bar.nextSibling); }
    } else if (panel) {
      panel.remove();
    }
    updateVcEmojiBtn(bar.querySelector('[data-vc="comment-toggle-emoji"]'), want);
    const ci = bar.querySelector('#vc-comment-input');
    if (opts.focusInput && ci) {
      try {
        ci.focus({ preventScroll: true });
        const len = ci.value.length;
        ci.setSelectionRange(len, len);
      } catch (e) {}
    }
    if (opts.blurInput && ci && document.activeElement === ci) { try { ci.blur(); } catch (e) {} }
    return true;
  }

  function composePickEmoji(it, key) {
    if (!it) return;
    if (!UI.compose) UI.compose = blankCompose();
    syncComposeFromUi();
    if (it.src) {
      const src = vcHoldMedia(it.src, 'moment');
      if (!src) return;
      if (!Array.isArray(UI.compose.imgs)) UI.compose.imgs = [];
      if (UI.compose.imgs.length >= 9) { safeToast('最多只能添加 9 张图片'); return; }
      UI.compose.imgs.push(src);
      paint();
      return;
    }
    const txt = String(it.text || '');
    if (!txt) return;
    const ta = UI.root && UI.root.querySelector('#vc-post-text');
    if (ta) {
      const focused = document.activeElement === ta;
      const start = focused && typeof ta.selectionStart === 'number' ? ta.selectionStart : ta.value.length;
      const end = focused && typeof ta.selectionEnd === 'number' ? ta.selectionEnd : ta.value.length;
      const next = (ta.value.slice(0, start) + txt + ta.value.slice(end)).slice(0, 280);
      ta.value = next;
      UI.compose.text = next;
      autoGrowCompose(ta);
      const pos = Math.min(next.length, start + txt.length);
      try { ta.focus({ preventScroll: true }); ta.setSelectionRange(pos, pos); } catch (e) {}
      const pub = UI.root && UI.root.querySelector('#vc-compose-pub');
      if (pub) pub.disabled = !(String(next).trim().length > 0 || (Array.isArray(UI.compose.imgs) && UI.compose.imgs.length > 0));
      return;
    }
    UI.compose.text = String((UI.compose.text || '') + txt).slice(0, 280);
    paint();
  }

  function epSendItem(it, key) {
    if (!it) return;
    if (UI.modal && UI.modal.type === 'new-post') {
      composePickEmoji(it, key);
      return;
    }
    if (UI.commentFor) {
      if (it.src) {
        insertTextAtCursor(key === 'image' ? '[图片]' : '[表情]');
        return;
      }
      if (!it.text) return;
      if (key === 'emoji') insertEmoji(it.text);
      else insertTextAtCursor(String(it.text).slice(0, 120));
      return;
    }
    const cid = UI.cid;
    if (!cid || UI.view !== 'chat') return;
    if (it.src) {
      const msg = appendMsg(cid, { from: 'me', kind: 'img', img: it.src, sticker: it.type === 'sticker' ? 1 : 0 });
      if (!msg) return;
      paint({ scrollBottom: true });
      scheduleReply(cid);
      return;
    }
    if (!it.text) return;
    if (key === 'emoji') insertEmoji(it.text);
    else insertTextAtCursor(String(it.text).slice(0, 1000));
  }

  const VC_MSG_PAGE = 40;
  function vcMsgStart(msgs) {
    if (UI.msgFromCid !== UI.cid) { UI.msgFromCid = UI.cid; UI.msgFrom = null; }
    let s = Math.max(0, msgs.length - VC_MSG_PAGE);
    if (UI.msgFrom != null) s = Math.max(0, Math.min(msgs.length, UI.msgFrom));
    if (msgs.length && s >= msgs.length) s = Math.max(0, msgs.length - VC_MSG_PAGE);
    return s;
  }
  function vcLoadOlder() {
    if (!UI.cid || UI.view !== 'chat' || UI.loadingOlder) return;
    const arr = (DB && DB.chats && DB.chats[UI.cid]) || [];
    const cur = vcMsgStart(arr);
    if (cur <= 0) return;
    const box = UI.root && UI.root.querySelector('[data-vc-msgs]');
    if (!box) return;
    const prevTop = box.scrollTop;
    const prevH = box.scrollHeight;
    UI.loadingOlder = true;
    UI.msgFrom = Math.max(0, cur - VC_MSG_PAGE);
    try { paint({ keepMsgScroll: true }); } finally { UI.loadingOlder = false; }
    const box2 = UI.root && UI.root.querySelector('[data-vc-msgs]');
    if (box2) box2.scrollTop = Math.max(0, prevTop + (box2.scrollHeight - prevH));
  }
  function bindVcMsgsScroll(box) {
    if (!box || box.getAttribute('data-vc-scroll-bind') === '1') return;
    box.setAttribute('data-vc-scroll-bind', '1');
    box.addEventListener('scroll', function () {
      if (!box.isConnected || !UI.root || UI.view !== 'chat') return;
      if (box.scrollTop > 72) return;
      const arr = (DB && DB.chats && DB.chats[UI.cid]) || [];
      if (vcMsgStart(arr) <= 0) return;
      vcLoadOlder();
    }, { passive: true });
  }

  function chatTemplate() {
    const c = findContact(UI.cid) || { id: UI.cid, name: '聊天' };
    const msgs = DB.chats[UI.cid] || [];
    const msgStart = vcMsgStart(msgs);
    let body = '';
    if (msgStart > 0) body += '<button type="button" class="vc-msgs-more" data-vc="load-more-msgs">上滑加载更早消息</button>';
    let prev = null;
    for (let i = msgStart; i < msgs.length; i++) {
      const m = msgs[i];
      if (m.kind === 'sys') {
        body += '<div class="vc-sys-line">' + esc(m.text || '') + '</div>';
        prev = null;
        continue;
      }
      if (m.recalled) {
        body += '<div class="vc-sys-line">' + (m.from === 'me' ? '你' : esc(c.name || '对方')) + '撤回了一条消息</div>';
        prev = null;
        continue;
      }
      let newSep = false;
      if (!prev || dayKey(m.at) !== dayKey(prev.at) || (m.at - prev.at) > 6 * 60000) {
        body += '<div class="vc-msgs-time">' + esc(msgTimeLabel(m.at)) + '</div>';
        newSep = true;
      }
      if (m.kind === 'img' && m.img) {
        let j = i + 1;
        while (j < msgs.length && msgs[j].kind === 'img' && msgs[j].img && msgs[j].from === m.from &&
          (Number(msgs[j].at) - Number(msgs[j - 1].at)) < 5 * 60000) j++;
        const count = j - i;
        if (count >= 2) {
          const key = m.id || ('stack' + i);
          if (UI.expandStack === key) {
            for (let k = i; k < j; k++) body += msgRow(msgs[k], c, false);
            body += '<div class="vc-stack-fold"><button type="button" data-vc="fold-stack" data-key="' + esc(key) + '">收起 ' + count + ' 张</button></div>';
          } else {
            body += imgStackRow(msgs.slice(i, j), c, key);
          }
          prev = msgs[j - 1];
          i = j - 1;
          continue;
        }
      }
      const merged = !newSep && !!prev && prev.from === m.from && (Number(m.at) - Number(prev.at)) < 120000;
      body += msgRow(m, c, merged);
      prev = m;
    }
    if (!msgs.length) {
      body = '<div class="vc-chat-empty"><span>你们还没有聊过天</span><b>发条消息打个招呼吧</b></div>';
    }
    const draft = UI.draft[UI.cid] || '';
    const canSend = draft.trim().length > 0 && !UI.voiceMode;
    const rawBg = (DB.look && DB.look.chatBgBy && DB.look.chatBgBy[UI.cid]) || (DB.look && DB.look.chatBg) || '';
    const bg = resolveMediaRef(rawBg);
    const chatStyle = bg ? ' style="background-image:url(' + esc(bg) + ')"' : '';
    const bgAttr = (rawBg && !bg) ? ' data-vc-bgref="' + esc(rawBg) + '"' : '';
    const q = UI.quote;
    const quoteBar = (q && q.text)
      ? '<div class="vc-quote-bar"><span class="vc-quote-label">引用 ' + esc(q.who || '') + '</span>' +
        '<span class="vc-quote-text">' + esc(String(q.text || '').slice(0, 120)) + '</span>' +
        '<button type="button" class="vc-quote-x" data-vc="quote-cancel" aria-label="取消引用">×</button></div>'
      : '';
    return '<div class="vc-chat' + (rawBg ? ' has-bg' : '') + (UI.panel ? ' has-panel' : '') + '"' + chatStyle + bgAttr + '>' +
      '<div class="vc-msgs" data-vc-msgs>' + body + '</div>' +
      quoteBar +
      '<div class="vc-inputbar' + (UI.voiceMode ? ' is-voice' : '') + '">' +
        '<button type="button" class="vc-inp-btn vc-inp-voice' + (UI.voiceMode ? ' on' : '') + '" data-vc="toggle-voice" aria-label="' + (UI.voiceMode ? '切换键盘输入' : '语音输入') + '" aria-pressed="' + (UI.voiceMode ? 'true' : 'false') + '">' + (UI.voiceMode ? ICO.keyboard : ICO.voice) + '</button>' +
        (UI.voiceMode
          ? '<button type="button" class="vc-hold" data-vc="hold-voice">按住 说话</button>'
          : '<div class="vc-inp-wrap"><textarea class="vc-inp" data-vc-input rows="1" maxlength="1000" aria-label="输入消息" placeholder="输入消息">' + esc(draft) + '</textarea></div>') +
        '<button type="button" class="vc-inp-btn' + (UI.panel === 'emoji' ? ' on' : '') + '" data-vc="toggle-emoji" aria-label="' + (UI.panel === 'emoji' ? '键盘' : '表情') + '" aria-expanded="' + (UI.panel === 'emoji' ? 'true' : 'false') + '">' + (UI.panel === 'emoji' ? ICO.keyboard : ICO.smile) + '</button>' +
        '<button type="button" class="vc-inp-btn' + (UI.panel === 'plus' ? ' on' : '') + '" data-vc="toggle-plus" aria-label="更多功能" aria-expanded="' + (UI.panel === 'plus' ? 'true' : 'false') + '"' + (canSend ? ' hidden' : '') + '>' + ICO.plus + '</button>' +
        '<button type="button" class="vc-send" data-vc="send"' + (canSend ? '' : ' hidden') + '>发送</button>' +
      '</div>' +
      (UI.panel === 'emoji' ? '<div class="vc-panel vc-emoji-panel" data-vc-panel="emoji">' + epPanelHtml() + '</div>' : '') +
      '<div class="vc-panel vc-plus" data-vc-panel="plus"' + (UI.panel === 'plus' ? '' : ' hidden') + '>' + plusPanelHtml() + '</div>' +
    '</div>';
  }

  /* ---------------- 模板：弹层 ---------------- */
  function modalHtml() {
    const m = UI.modal;
    if (!m) return '';
    let inner = '';
    const head = function (title) {
      return '<div class="vc-modal-head"><b>' + title + '</b><button type="button" class="vc-modal-x" data-vc="modal-close" aria-label="关闭">' + ICO.close + '</button></div>';
    };
    if (m.type === 'new-post') {
      const comp = UI.compose || blankCompose();
      if (!Array.isArray(comp.remind)) comp.remind = [];
      if (!Array.isArray(comp.visIds)) comp.visIds = [];
      const imgs = Array.isArray(comp.imgs) ? comp.imgs : [];
      const hasVideo = !!comp.video;
      const canPub = String(comp.text || '').trim().length > 0 || imgs.length > 0 || hasVideo;
      const videoCell = hasVideo
        ? '<span class="vc-compose-img vc-compose-video">' + vcVideoTag(comp) +
            '<button type="button" class="vc-compose-del" data-vc="compose-video-del" aria-label="移除视频">' + ICO.close + '</button></span>'
        : '';
      const cells = imgs.map(function (src, i) {
        const tag = postImgTag(src) || '<img src="' + esc(src) + '" alt="">';
        return '<span class="vc-compose-img" data-idx="' + i + '" title="按住拖动排序">' + tag +
          '<button type="button" class="vc-compose-del" data-vc="compose-del" data-i="' + i + '" aria-label="移除图片">' + ICO.close + '</button></span>';
      }).join('');
      const add = (!hasVideo && imgs.length < 9)
        ? '<button type="button" class="vc-compose-add" data-vc="compose-add" aria-label="添加图片">' + ICO.plusSmall + '</button>'
        : '';
      const remindNames = comp.remind.map(function (id) {
        const c = findContact(id);
        return c ? c.name : '';
      }).filter(Boolean);
      const remindText = !remindNames.length ? '' : (remindNames.length <= 2
        ? remindNames.join('、')
        : remindNames.slice(0, 2).join('、') + ' 等' + remindNames.length + '人');
      const locText = String(comp.loc || '').trim();
      const visText = composeVisLabel(comp);
      inner = '<div class="vc-compose-head">' +
          '<button type="button" class="vc-compose-cancel" data-vc="compose-cancel">取消</button>' +
          '<b class="vc-compose-title">发表朋友圈</b>' +
          '<button type="button" class="vc-compose-pub" id="vc-compose-pub" data-vc="post-publish"' + (canPub ? '' : ' disabled') + '>发表</button>' +
        '</div>' +
        '<div class="vc-compose-body">' +
          '<textarea id="vc-post-text" class="vc-post-input" rows="1" maxlength="280" placeholder="这一刻的想法..." aria-label="动态内容">' + esc(comp.text || '') + '</textarea>' +
          '<div class="vc-compose-tools">' +
            '<button type="button" class="vc-compose-tool' + (UI.composeEmojiOpen ? ' on' : '') + '" data-vc="compose-emoji" aria-label="表情" aria-expanded="' + (UI.composeEmojiOpen ? 'true' : 'false') + '">' + ICO.smile + '<span>表情</span></button>' +
            (!hasVideo ? '<button type="button" class="vc-compose-tool" data-vc="compose-video" aria-label="添加视频">' + ICO.video + '<span>视频</span></button>' : '') +
          '</div>' +
          (hasVideo ? '<div class="vc-compose-grid">' + videoCell + '</div>' : '<div class="vc-compose-grid">' + cells + add + '</div>') +
          (UI.composeEmojiOpen ? '<div class="vc-panel vc-emoji-panel vc-compose-emoji-panel" data-vc-panel="emoji">' + epPanelHtml() + '</div>' : '') +
          '<div class="vc-compose-opts">' +
            '<button type="button" class="vc-compose-opt" data-vc="compose-opt" data-opt="location"><span>所在位置</span><span class="vc-compose-opt-r">' + (locText ? '<em>' + esc(locText) + '</em>' : '') + ICO.chev + '</span></button>' +
            '<button type="button" class="vc-compose-opt" data-vc="compose-opt" data-opt="remind"><span>提醒谁看</span><span class="vc-compose-opt-r">' + (remindText ? '<em>' + esc(remindText) + '</em>' : '') + ICO.chev + '</span></button>' +
            '<button type="button" class="vc-compose-opt" data-vc="compose-opt" data-opt="vis"><span>谁可以看</span><span class="vc-compose-opt-r"><em>' + esc(visText) + '</em>' + ICO.chev + '</span></button>' +
          '</div>' +
        '</div>';
    } else if (m.type === 'packet') {
      inner = head('发红包') +
        '<div class="vc-modal-body">' +
          '<label class="vc-amt-row"><span>¥</span><input id="vc-packet-amount" type="text" inputmode="decimal" autocomplete="off" value="' + esc(m.amount || '') + '" placeholder="0.00"></label>' +
          '<div class="vc-quick-amts">' +
            ['6.66', '8.88', '18.88', '52.00'].map(function (a) {
              return '<button type="button" data-vc="quick-amt" data-amt="' + a + '" data-target="#vc-packet-amount">' + a + '</button>';
            }).join('') +
          '</div>' +
          '<label class="vc-field vc-field-block"><span>祝福语</span><input id="vc-packet-bless" type="text" maxlength="30" value="' + esc(m.bless != null ? m.bless : '恭喜发财') + '" placeholder="恭喜发财"></label>' +
          '<p class="vc-modal-hint">红包金额仅作本地界面模拟，不会产生真实交易</p>' +
        '</div>' +
        '<button type="button" class="vc-modal-ok" data-vc="packet-submit">发送红包</button>';
    } else if (m.type === 'transfer') {
      inner = head('转账') +
        '<div class="vc-modal-body">' +
          '<label class="vc-amt-row"><span>¥</span><input id="vc-transfer-amount" type="text" inputmode="decimal" autocomplete="off" value="' + esc(m.amount || '') + '" placeholder="0.00"></label>' +
          '<label class="vc-field vc-field-block"><span>转账说明</span><input id="vc-transfer-note" type="text" maxlength="40" value="' + esc(m.note || '') + '" placeholder="转账说明（选填）"></label>' +
          '<p class="vc-modal-hint">转账金额仅作本地界面模拟，不会产生真实交易</p>' +
        '</div>' +
        '<button type="button" class="vc-modal-ok" data-vc="transfer-submit">确认转账</button>';
    } else if (m.type === 'family') {
      const selected = m.cid || UI.cid || (CONTACTS[0] && CONTACTS[0].id) || '';
      const opts = CONTACTS.map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (c.id === selected ? ' selected' : '') + '>' + esc(c.name) + '</option>';
      }).join('');
      inner = head('赠送亲属卡') +
        '<div class="vc-modal-body">' +
          (CONTACTS.length
            ? '<label class="vc-field vc-field-block"><span>联系人</span><select id="vc-family-cid" class="vc-modal-select">' + opts + '</select></label>'
            : '<p class="vc-modal-hint">桌面通讯录里还没有联系人，先去添加联系人吧。</p>') +
          '<label class="vc-field vc-field-block"><span>额度</span><input id="vc-family-limit" type="text" inputmode="decimal" autocomplete="off" value="' + esc(m.limit || '3000.00') + '" placeholder="3000.00"></label>' +
          '<p class="vc-modal-hint">绑定后，TA 用亲属卡发红包会从该额度扣款，并生成微信支付扣款凭证</p>' +
        '</div>' +
        (CONTACTS.length ? '<button type="button" class="vc-modal-ok" data-vc="family-submit">赠送亲属卡</button>' : '');
    } else if (m.type === 'spend') {
      const card = DB.cards && DB.cards[m.cid];
      const c = findContact(m.cid);
      const remain = cardRemaining(card);
      inner = head('用亲属卡发红包') +
        '<div class="vc-modal-body">' +
          '<p class="vc-modal-hint">' + esc(c ? c.name : '联系人') + ' 将使用你的亲属卡发红包，可用额度 ' + esc(formatMoney(remain)) + '</p>' +
          '<label class="vc-amt-row"><span>¥</span><input id="vc-spend-amount" type="text" inputmode="decimal" autocomplete="off" value="' + esc(m.amount || '20.00') + '" placeholder="0.00"></label>' +
          '<label class="vc-field vc-field-block"><span>祝福语</span><input id="vc-spend-bless" type="text" maxlength="30" value="' + esc(m.bless || '') + '" placeholder="恭喜发财"></label>' +
        '</div>' +
        '<button type="button" class="vc-modal-ok" data-vc="spend-submit">发出红包</button>';
    } else if (m.type === 'packet-open') {
      const msgs = DB.chats[m.cid] || [];
      let msg = null;
      for (let i = 0; i < msgs.length; i++) if (msgs[i].id === m.mid) { msg = msgs[i]; break; }
      if (!msg || msg.kind !== 'packet') {
        inner = head('微信红包') + '<div class="vc-modal-body"><p class="vc-modal-hint">红包记录不存在。</p></div>';
      } else {
        const p = msg.packet || {};
        const fromMe = msg.from === 'me';
        const c = findContact(m.cid);
        if (fromMe) {
          inner = head('红包详情') +
            '<div class="vc-modal-body vc-modal-pkt">' +
              '<div class="vc-pkt-big">' + packetIcon() + '</div>' +
              '<b class="vc-modal-name">' + esc(p.bless || '恭喜发财') + '</b>' +
              '<div class="vc-modal-amount">' + esc(formatMoney(p.amount)) + '</div>' +
              '<p class="vc-modal-hint">' + (p.opened ? '对方已领取' : '等待对方领取') + '</p>' +
            '</div>' +
            '<button type="button" class="vc-modal-ok" data-vc="modal-close">知道了</button>';
        } else if (!p.opened && !m.revealed) {
          inner = head('微信红包') +
            '<div class="vc-modal-body vc-modal-pkt">' +
              '<div class="vc-pkt-big">' + packetIcon() + '</div>' +
              '<b class="vc-modal-name">' + esc(c ? c.name : '对方') + ' 发来的红包</b>' +
              '<p class="vc-modal-bless">' + esc(p.bless || '恭喜发财') + '</p>' +
            '</div>' +
            '<button type="button" class="vc-modal-ok" data-vc="packet-reveal" data-mid="' + esc(msg.id) + '">拆开红包</button>';
        } else {
          inner = head('微信红包') +
            '<div class="vc-modal-body vc-modal-pkt">' +
              '<div class="vc-pkt-big">' + packetIcon() + '</div>' +
              '<b class="vc-modal-name">' + esc(p.bless || '恭喜发财') + '</b>' +
              '<div class="vc-modal-amount">' + esc(formatMoney(p.amount)) + '</div>' +
              '<p class="vc-modal-hint">' + (p.fromCard ? '来自亲属卡支付' : '已收到红包') + '</p>' +
            '</div>' +
            '<button type="button" class="vc-modal-ok" data-vc="modal-close">完成</button>';
        }
      }
    } else if (m.type === 'transfer-detail') {
      const msgs = DB.chats[m.cid] || [];
      let msg = null;
      for (let i = 0; i < msgs.length; i++) if (msgs[i].id === m.mid) { msg = msgs[i]; break; }
      if (!msg || msg.kind !== 'transfer') {
        inner = head('转账') + '<div class="vc-modal-body"><p class="vc-modal-hint">转账记录不存在。</p></div>';
      } else {
        const t = msg.transfer || {};
        inner = head('转账详情') +
          '<div class="vc-modal-body vc-modal-pkt">' +
            '<div class="vc-tr-big">' + transferIcon() + '</div>' +
            '<div class="vc-modal-amount">' + esc(formatMoney(t.amount)) + '</div>' +
            (t.note ? '<b class="vc-modal-name">' + esc(t.note) + '</b>' : '') +
            '<p class="vc-modal-hint">' + (t.accepted ? '已收款' : (msg.from === 'me' ? '待对方收款' : '待收款')) + '</p>' +
          '</div>' +
          '<button type="button" class="vc-modal-ok" data-vc="modal-close">知道了</button>';
      }
    } else if (m.type === 'gift-detail') {
      const msgs = DB.chats[m.cid] || [];
      let msg = null;
      for (let i = 0; i < msgs.length; i++) if (msgs[i].id === m.mid) { msg = msgs[i]; break; }
      if (!msg || msg.kind !== 'gift') {
        inner = head('礼物') +
          '<div class="vc-modal-body"><p class="vc-modal-hint">礼物记录不存在。</p></div>' +
          '<button type="button" class="vc-modal-ok" data-vc="modal-close">知道了</button>';
      } else {
        const g = msg.gift || {};
        const rich = !!String(g.name || '').trim();
        const title = giftPreviewText(g);
        const sub = giftNoteOf(g);
        const price = rich && g.fen != null ? giftPriceText(g.fen) : '';
        inner = head('礼物') +
          '<div class="vc-modal-body vc-modal-pkt">' +
            giftArtHtml(g, 'vc-gift-art vc-gift-big') +
            '<b class="vc-modal-name">' + esc(title) + '</b>' +
            (sub ? '<p class="vc-modal-bless">' + esc(sub) + '</p>' : '') +
            (rich ? '<p class="vc-modal-hint">' + esc('来自商城' + (price ? ' · ' + price : '')) + '</p>'
                  : '<p class="vc-modal-hint">早期聊天里的礼物卡片</p>') +
          '</div>' +
          '<button type="button" class="vc-modal-ok" data-vc="gift-shop-open" data-cid="' + esc(m.cid || '') + '">去商城</button>' +
          '<button type="button" class="vc-modal-ok ghost" data-vc="modal-close">完成</button>';
      }
    } else if (m.type === 'file-detail') {
      const msgs = DB.chats[m.cid] || [];
      let msg = null;
      for (let i = 0; i < msgs.length; i++) if (msgs[i].id === m.mid) { msg = msgs[i]; break; }
      const f = msg && msg.file ? msg.file : { name: '未命名文件', size: 0 };
      inner = head('文件') +
        '<div class="vc-modal-body vc-modal-pkt">' +
          '<div class="vc-file-big">' + fileIcon() + '</div>' +
          '<b class="vc-modal-name">' + esc(f.name) + '</b>' +
          '<p class="vc-modal-bless">' + esc(formatSize(f.size)) + '</p>' +
          '<p class="vc-modal-hint">文件只作为本地卡片展示，不会上传或打开</p>' +
        '</div>' +
        '<button type="button" class="vc-modal-ok" data-vc="modal-close">知道了</button>';
    } else if (m.type === 'contact-edit') {
      const c = findContact(m.cid);
      if (!c) {
        inner = head('修改账号资料') + '<div class="vc-modal-body"><p class="vc-modal-hint">联系人不存在或已被删除。</p></div>';
      } else {
        let savedNick = '';
        try { const CA = window.Y && window.Y.contacts; if (CA && CA.accountNick) savedNick = CA.accountNick(c.id, 'vchat') || ''; } catch (e) {}
        const draftName = m.name != null ? m.name : (savedNick || c.name);
        inner = head('修改账号资料') +
          '<div class="vc-modal-body">' +
            '<div class="vc-peer-edit-ava">' +
              avatarHtml(c, 'xl') +
              '<div class="vc-peer-edit-btns">' +
                '<button type="button" class="vc-peer-btn" data-vc="peer-avatar-pick">更换头像</button>' +
                (c.avatarSrc ? '<button type="button" class="vc-peer-btn" data-vc="peer-avatar-reset">恢复默认</button>' : '') +
              '</div>' +
            '</div>' +
            '<label class="vc-field vc-field-block"><span>账号昵称</span><input id="vc-peer-name" type="text" maxlength="16" value="' + esc(draftName) + '" placeholder="' + esc(c.name) + '" autocomplete="off"></label>' +
            '<p class="vc-modal-hint">账号昵称只作 VChat 账号资料，好友列表与聊天仍显示通讯录固定昵称「' + esc(c.name) + '」；头像修改会同步桌面通讯录。</p>' +
          '</div>' +
          '<button type="button" class="vc-modal-ok" data-vc="peer-save">保存</button>';
      }
    } else if (m.type === 'myqr') {
      const handle = DB.profile.handle || 'vchat_me';
      inner = head('我的二维码') +
        '<div class="vc-modal-body">' +
          '<div class="vc-qr-card">' +
            '<span class="vc-qr-ava">' + avatarHtml(DB.profile, 'xl') + '</span>' +
            '<b>' + esc(meName()) + '</b>' +
            '<small>微信号：' + esc(handle) + '</small>' +
            '<div class="vc-qr-box">' + pseudoQrSvg(handle + '|' + meName()) + '</div>' +
            '<p>扫一扫上面的二维码图案，加我为朋友。</p>' +
            '<em>示意二维码，仅本地展示</em>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="vc-modal-ok" data-vc="modal-close">关闭</button>';
    }
    if (!inner) return '';
    const isCompose = m.type === 'new-post';
    return '<div class="vc-modal-mask' + (isCompose ? ' vc-compose-mask' : '') + '" data-vc="modal-mask"><div class="vc-modal' + (isCompose ? ' vc-compose-page' : '') + '" role="dialog" aria-modal="true">' + inner + '</div></div>';
  }

  function plusMenuHtml() {
    if (!UI.plusMenu) return '';
    return '<div class="vc-menu-mask" data-vc="close-plus-menu"></div>' +
      '<div class="vc-plus-menu" role="menu">' +
        '<button type="button" data-vc="menu-contacts">发起聊天</button>' +
        '<button type="button" data-vc="menu-post">发一条朋友圈</button>' +
        '<button type="button" data-vc="menu-status">设置状态</button>' +
      '</div>';
  }

  function pickerContactsHtml(action, selected) {
    const ids = Array.isArray(selected) ? selected.map(String) : [];
    if (!CONTACTS.length) return '<div class="vc-picker-empty">通讯录里还没有联系人</div>';
    return CONTACTS.map(function (c) {
      const on = ids.indexOf(String(c.id)) >= 0;
      return '<button type="button" class="vc-picker-item vc-pick-contact' + (on ? ' on' : '') + '" data-vc="' + action + '" data-cid="' + esc(c.id) + '">' +
        avatarHtml(c, 'pick-ava') +
        '<span class="vc-pick-name">' + esc(c.name) + '</span>' +
        '<span class="vc-pick-check" aria-hidden="true">' + (on ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>' : '') + '</span>' +
      '</button>';
    }).join('');
  }
  function sheetHtml() {
    if (UI.sheet === 'compose-photo') {
      return '<div class="vc-sheet vc-sheet-over" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel">' +
          '<button type="button" class="vc-sheet-btn" data-vc="compose-photo-camera">拍摄</button>' +
          '<button type="button" class="vc-sheet-btn" data-vc="compose-photo-album">从手机相册选择</button>' +
        '</div>' +
        '<button type="button" class="vc-sheet-cancel" data-vc="close-sheet">取消</button>' +
      '</div>';
    }
    if (UI.sheet === 'compose-cancel') {
      return '<div class="vc-sheet vc-sheet-over" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel">' +
          '<button type="button" class="vc-sheet-btn" data-vc="compose-cancel-save">保存草稿</button>' +
          '<button type="button" class="vc-sheet-btn danger" data-vc="compose-cancel-drop">不保存</button>' +
        '</div>' +
        '<button type="button" class="vc-sheet-cancel" data-vc="close-sheet">继续编辑</button>' +
      '</div>';
    }
    if (UI.sheet === 'compose-loc') {
      const q = String(UI.locQuery || '');
      const qTrim = q.replace(/\s+/g, ' ').trim();
      return '<div class="vc-sheet vc-sheet-over vc-picker-sheet" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel vc-picker-panel">' +
          '<div class="vc-picker-head"><b>所在位置</b></div>' +
          '<div class="vc-picker-search">' + ICO.search +
            '<input id="vc-loc-input" type="search" data-vc-loc-input value="' + esc(q) + '" placeholder="搜索或输入位置" maxlength="40" autocomplete="off" enterkeyhint="done" aria-label="搜索或输入位置">' +
          '</div>' +
          '<button type="button" class="vc-picker-custom" data-vc="compose-loc-custom"' + (qTrim ? '' : ' hidden') + '>使用「' + esc(qTrim) + '」</button>' +
          '<div class="vc-picker-list">' +
            LOCATIONS.map(function (x) {
              return '<button type="button" class="vc-picker-item" data-vc="compose-loc-use" data-loc="' + esc(x) + '"><span>' + esc(x) + '</span></button>';
            }).join('') +
          '</div>' +
          '<button type="button" class="vc-picker-item vc-picker-clear" data-vc="compose-loc-use" data-loc="">不显示位置</button>' +
        '</div>' +
        '<button type="button" class="vc-sheet-cancel" data-vc="close-sheet">取消</button>' +
      '</div>';
    }
    if (UI.sheet === 'compose-remind') {
      const comp = UI.compose || blankCompose();
      const ids = Array.isArray(comp.remind) ? comp.remind : [];
      return '<div class="vc-sheet vc-sheet-over vc-picker-sheet" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel vc-picker-panel">' +
          '<div class="vc-picker-head"><b>提醒谁看</b><span>最多提醒 10 位朋友</span></div>' +
          '<div class="vc-picker-list">' + pickerContactsHtml('compose-remind-toggle', ids) + '</div>' +
          '<button type="button" class="vc-sheet-btn vc-picker-done" data-vc="close-sheet">完成' + (ids.length ? '（' + ids.length + '）' : '') + '</button>' +
        '</div>' +
      '</div>';
    }
    if (UI.sheet === 'compose-vis') {
      const comp = UI.compose || blankCompose();
      const cur = comp.vis || 'public';
      const opts = [
        { v: 'public', label: '公开', desc: '所有人可见' },
        { v: 'private', label: '私密', desc: '仅自己可见' },
        { v: 'only', label: '部分可见', desc: '选中的朋友可以看' },
        { v: 'exclude', label: '不给谁看', desc: '选中的朋友不能看' }
      ];
      return '<div class="vc-sheet vc-sheet-over vc-picker-sheet" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel vc-picker-panel">' +
          '<div class="vc-picker-head"><b>谁可以看</b></div>' +
          '<div class="vc-picker-list">' + opts.map(function (o) {
            const on = cur === o.v;
            return '<button type="button" class="vc-picker-item vc-vis-item' + (on ? ' on' : '') + '" data-vc="compose-vis-pick" data-vis="' + o.v + '">' +
              '<span class="vc-pick-main"><b>' + o.label + '</b><small>' + o.desc + '</small></span>' +
              '<span class="vc-pick-check" aria-hidden="true">' + (on ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>' : '') + '</span>' +
            '</button>';
          }).join('') + '</div>' +
        '</div>' +
        '<button type="button" class="vc-sheet-cancel" data-vc="close-sheet">取消</button>' +
      '</div>';
    }
    if (UI.sheet === 'compose-vis-contacts') {
      const type = UI.visPickType === 'exclude' ? 'exclude' : 'only';
      const ids = Array.isArray(UI.visPickIds) ? UI.visPickIds : [];
      const title = type === 'exclude' ? '不给谁看' : '部分可见';
      const sub = type === 'exclude' ? '选中的朋友不能看' : '选中的朋友可以看';
      return '<div class="vc-sheet vc-sheet-over vc-picker-sheet" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel vc-picker-panel">' +
          '<div class="vc-picker-head"><b>' + title + '</b><span>' + sub + '</span></div>' +
          '<div class="vc-picker-list">' + pickerContactsHtml('compose-vis-contact-toggle', ids) + '</div>' +
          '<button type="button" class="vc-sheet-btn vc-picker-done" data-vc="compose-vis-done">完成' + (ids.length ? '（' + ids.length + '）' : '') + '</button>' +
        '</div>' +
        '<button type="button" class="vc-sheet-cancel" data-vc="compose-vis-back">返回</button>' +
      '</div>';
    }
    if (UI.sheet === 'call') {
      const c = findContact(UI.cid);
      return '<div class="vc-sheet" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel">' +
          '<div class="vc-call-head"><b>' + esc(c ? c.name : '联系人') + '</b><span>选择通话方式</span></div>' +
          '<button type="button" class="vc-sheet-btn" data-vc="start-call" data-mode="video">视频通话</button>' +
          '<button type="button" class="vc-sheet-btn" data-vc="start-call" data-mode="voice">语音通话</button>' +
          '<button type="button" class="vc-sheet-btn" data-vc="start-call" data-mode="hang">挂机通话（只挂小框）</button>' +
        '</div>' +
        '<button type="button" class="vc-sheet-cancel" data-vc="close-sheet">取消</button>' +
      '</div>';
    }
    if (UI.sheet === 'fav') {
      return '<div class="vc-sheet vc-sheet-over vc-picker-sheet" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel vc-picker-panel vc-fav-panel">' +
          '<div class="vc-picker-head"><b>收藏</b><span>选一条发送到当前聊天</span></div>' +
          '<div class="vc-picker-search">' + ICO.search +
            '<input type="search" data-vc-fav-q value="' + esc(UI.favQuery || '') + '" placeholder="搜索收藏内容" maxlength="60" autocomplete="off" enterkeyhint="search" aria-label="搜索收藏内容">' +
          '</div>' +
          '<div class="vc-picker-list vc-fav-list" data-vc-fav-list>' + vcFavListHtml() + '</div>' +
        '</div>' +
        '<button type="button" class="vc-sheet-cancel" data-vc="close-sheet">取消</button>' +
      '</div>';
    }
    if (UI.sheet === 'msg-search') {
      return '<div class="vc-sheet vc-sheet-over vc-picker-sheet" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel vc-picker-panel">' +
          '<div class="vc-picker-head"><b>搜索聊天记录</b><span>' + esc(contactName(UI.cid)) + '</span></div>' +
          '<div class="vc-picker-search">' + ICO.search +
            '<input type="search" data-vc-msg-q value="' + esc(UI.msgSearch || '') + '" placeholder="搜索当前聊天的消息" maxlength="60" autocomplete="off" enterkeyhint="search" aria-label="搜索聊天记录">' +
          '</div>' +
          '<div class="vc-picker-list" data-vc-msg-list>' + vcMsgSearchHtml() + '</div>' +
        '</div>' +
        '<button type="button" class="vc-sheet-cancel" data-vc="close-sheet">取消</button>' +
      '</div>';
    }
    if (UI.sheet === 'chat') {
      const card = DB.cards && DB.cards[UI.cid];
      return '<div class="vc-sheet" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel">' +
          '<button type="button" class="vc-sheet-btn" data-vc="sheet-act" data-act="msg-search">搜索聊天记录</button>' +
          '<button type="button" class="vc-sheet-btn" data-vc="sheet-act" data-act="open-author">查看 TA 的朋友圈与状态</button>' +
          '<button type="button" class="vc-sheet-btn" data-vc="sheet-act" data-act="edit-contact">修改账号昵称和头像</button>' +
          '<button type="button" class="vc-sheet-btn" data-vc="sheet-act" data-act="family">' + (card ? '重新设置亲属卡' : '赠送亲属卡') + '</button>' +
          '<button type="button" class="vc-sheet-btn" data-vc="sheet-act" data-act="chat-bg">设置聊天背景</button>' +
          '<button type="button" class="vc-sheet-btn danger" data-vc="sheet-act" data-act="clear-chat">清空聊天记录</button>' +
          (POV ? '<button type="button" class="vc-sheet-btn danger" data-vc="exit">退出 vchat</button>' : '') +
        '</div>' +
        '<button type="button" class="vc-sheet-cancel" data-vc="close-sheet">取消</button>' +
      '</div>';
    }
    if (UI.sheet === 'chatbg') {
      const own = !!(DB.look && DB.look.chatBgBy && DB.look.chatBgBy[UI.cid]);
      return '<div class="vc-sheet" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel">' +
          '<button type="button" class="vc-sheet-btn" data-vc="sheet-act" data-act="chat-bg-pick">从相册选择（仅当前聊天）</button>' +
          (own ? '<button type="button" class="vc-sheet-btn" data-vc="sheet-act" data-act="chat-bg-clear">恢复默认聊天背景</button>' : '') +
        '</div>' +
        '<button type="button" class="vc-sheet-cancel" data-vc="close-sheet">取消</button>' +
      '</div>';
    }
    if (UI.sheet === 'status') {
      const cid = UI.statusCid || UI.cid || 'me';
      const rec = findStatusRecord(cid, UI.statusSid || '');
      const whoName = cid === 'me' ? meName() : contactName(cid);
      if (!rec) {
        return '<div class="vc-sheet vc-status-sheet" data-vc="sheet-mask">' +
          '<div class="vc-sheet-panel"><div class="vc-status-detail vc-status-detail-empty"><b>没有状态</b><span>当前没有设置状态。</span></div></div>' +
          '<button type="button" class="vc-sheet-cancel" data-vc="close-sheet">关闭</button>' +
        '</div>';
      }
      const active = statusIsActive(rec, cid);
      const timeLine = rec.at
        ? (postTimeLabel(rec.at) + ' · ' + (active ? '生效中' : '已结束'))
        : '当前状态';
      const recVis = statusEmojiOrIcon(rec);
      return '<div class="vc-sheet vc-status-sheet" data-vc="sheet-mask">' +
        '<div class="vc-sheet-panel">' +
          '<div class="vc-status-detail">' +
            (recVis ? '<span class="vc-status-detail-ic">' + recVis + '</span>' : '') +
            '<b>' + esc(rec.text) + '</b>' +
            (rec.caption ? '<p class="vc-status-caption">' + esc(rec.caption) + '</p>' : '') +
            '<small>' + esc(whoName) + ' · ' + esc(timeLine) + '</small>' +
            '<em>' + (active ? '朋友 24 小时内可见' : '状态记录') + '</em>' +
          '</div>' +
          '<button type="button" class="vc-sheet-btn" data-vc="open-author" data-cid="' + esc(cid) + '">查看 ' + esc(whoName) + ' 的朋友圈与状态记录</button>' +
        '</div>' +
        '<button type="button" class="vc-sheet-cancel" data-vc="close-sheet">关闭</button>' +
      '</div>';
    }
    return '';
  }
  /* 浮层菜单单独挂在 .vc-sheet-host 里：打开 / 关闭「…」只更新这块覆盖层，
     不再整页重绘（顶栏 DOM 保持不动，键盘和输入焦点也不被拆掉）。 */
  function syncSheet() {
    if (!UI.app) return;
    const host = UI.app.querySelector('[data-vc-sheet-host]');
    if (!host) return;
    const html = sheetHtml();
    if (host._sheetHtml === html) return;
    host._sheetHtml = html;
    host.innerHTML = html;
  }

  function previewHtml() {
    const list = (Array.isArray(UI.previewList) && UI.previewList.length)
      ? UI.previewList
      : (UI.preview ? [UI.preview] : []);
    if (!list.length) return '';
    const idx = Math.max(0, Math.min(list.length - 1, Number(UI.previewIdx) || 0));
    const src = list[idx];
    const many = list.length > 1;
    return '<div class="vc-preview-layer" data-vc="close-preview" role="dialog" aria-modal="true" aria-label="图片预览">' +
      '<img src="' + esc(src) + '" alt="图片预览" draggable="false">' +
      '<span class="vc-preview-close" aria-hidden="true">' + ICO.close + '</span>' +
      (many
        ? '<button type="button" class="vc-preview-nav prev" data-vc="preview-step" data-step="-1" aria-label="上一张">' + ICO.back + '</button>' +
          '<button type="button" class="vc-preview-nav next" data-vc="preview-step" data-step="1" aria-label="下一张">' + ICO.chev + '</button>' +
          '<span class="vc-preview-count">' + (idx + 1) + ' / ' + list.length + '</span>'
        : '') +
    '</div>';
  }

  let vcCamStream = null;
  function cameraHtml() {
    if (!UI.camOpen) return '';
    const momentCam = UI.camMode === 'moment';
    const shot = UI.camShot || '';
    const err = UI.camError || '';
    const topRight = shot || err
      ? '<span class="vc-cam-sp" aria-hidden="true"></span>'
      : '<button type="button" class="vc-cam-btn" data-vc="cam-flip" aria-label="切换镜头">' + ICO.camera + '</button>';
    let body;
    if (shot) {
      body = '<div class="vc-cam-preview"><img src="' + esc(shot) + '" alt="拍摄预览"></div>' +
        '<div class="vc-cam-actions"><button type="button" class="vc-cam-act" data-vc="cam-retake">重拍</button><button type="button" class="vc-cam-act primary" data-vc="cam-send">' + (momentCam ? '使用' : '发送') + '</button></div>';
    } else if (err) {
      body = '<div class="vc-cam-view vc-cam-error">' +
          '<span class="vc-cam-err-ic" aria-hidden="true">' + ICO.camera + '</span>' +
          '<b>' + esc(err) + '</b>' +
          '<p>' + (momentCam ? '可以重新尝试打开相机，或直接从相册选一张图片添加。' : '可以重新尝试打开相机，或直接从相册选一张图片发送。') + '</p>' +
        '</div>' +
        '<div class="vc-cam-actions">' +
          '<button type="button" class="vc-cam-act" data-vc="cam-retry">重试</button>' +
          '<button type="button" class="vc-cam-act primary" data-vc="cam-pick-file">选择图片</button>' +
        '</div>';
    } else {
      body = '<div class="vc-cam-view"><video class="vc-cam-video' + (UI.camFacing === 'user' ? ' is-front' : '') + '" autoplay playsinline muted></video></div>' +
        '<div class="vc-cam-actions"><button type="button" class="vc-cam-shutter" data-vc="cam-shot" aria-label="拍照"><i></i></button></div>';
    }
    return '<div class="vc-cam" role="dialog" aria-modal="true" aria-label="拍摄">' +
      '<div class="vc-cam-top">' +
        '<button type="button" class="vc-cam-btn" data-vc="cam-close" aria-label="关闭相机">' + ICO.close + '</button>' +
        '<b>拍摄</b>' + topRight +
      '</div>' + body +
    '</div>';
  }

  function appHtml() {
    let content;
    switch (UI.view) {
      case 'chat': content = chatTemplate(); break;
      case 'chats': content = chatsTemplate(); break;
      case 'contacts': content = contactsTemplate(); break;
      case 'me': content = meTemplate(); break;
      case 'status': content = statusTemplate(); break;
      case 'moments': content = momentsTemplate(); break;
      case 'author': content = authorTemplate(); break;
      case 'collection': content = collectionTemplate(); break;
      case 'settings': content = settingsTemplate(); break;
      case 'profile': content = profileTemplate(); break;
      case 'chatbg': content = chatBgTemplate(); break;
      case 'darkmode': content = darkModeTemplate(); break;
      case 'fontsize': content = fontSizeTemplate(); break;
      case 'about': content = aboutTemplate(); break;
      case 'pay': content = payTemplate(); break;
      case 'cards': content = cardsTemplate(); break;
      case 'works': content = worksTemplate(); break;
      case 'emojis': content = emojisTemplate(); break;
      case 'newfriends': content = newfriendsTemplate(); break;
      case 'groups': content = emptySubTemplate('还没有群聊', 'vchat 目前只支持单聊，群聊暂未开放。'); break;
      case 'tags': content = emptySubTemplate('还没有标签', '标签功能暂未开放，联系人分组跟随桌面通讯录。'); break;
      case 'official':
      case 'service': content = officialTemplate(); break;
      case 'slip': content = slipTemplate(); break;
      default: content = chatsTemplate();
    }
    const isChat = UI.view === 'chat';
    const ROOTS = ['chats', 'contacts', 'moments', 'me'];
    const isRoot = ROOTS.indexOf(UI.view) >= 0;
    const look = DB.look || {};
    const darkCls = look.dark === 'on' ? ' is-dark' : (look.dark === 'off' ? ' is-light' : '');
    const animCls = UI.navAnim === 'push' ? ' vc-push' : (UI.navAnim === 'fade' ? ' vc-enter' : '');
    const commentEp = !!(UI.commentFor && UI.panel === 'emoji');
    const cls = 'vc-app' + (isChat ? ' is-chat' : '') + (isRoot ? '' : ' is-sub') + darkCls + animCls +
      (commentEp ? ' is-comment-emoji' : '') +
      ((UI.view === 'moments' || UI.view === 'author') ? ' is-moments' : '') + (UI.view === 'contacts' ? ' is-contacts' : '') +
      (UI.view === 'me' ? ' is-me' : '') + (UI.view === 'chats' ? ' is-chats' : '');
    const homebar = isRoot ? '<button type="button" class="vc-homebar" data-vc="exit" aria-label="返回桌面" title="返回桌面"><i></i></button>' : '';
    return '<div class="' + cls + '" data-vc-app style="--vc-scale:' + fontScaleValue() + '">' +
      topTemplate() + content + commentBarHtml() + (isRoot ? tabsTemplate() + homebar : '') +
      plusMenuHtml() + modalHtml() + '<div class="vc-sheet-host" data-vc-sheet-host></div>' + previewHtml() + cameraHtml() +
    '</div>';
  }

  function autoGrow(el) {
    if (!el) return;
    try {
      el.style.height = 'auto';
      const h = Math.min(88, Math.max(22, el.scrollHeight || 22));
      el.style.height = h + 'px';
    } catch (e) {}
  }

  function autoGrowCompose(el) {
    if (!el) return;
    try {
      el.style.height = 'auto';
      el.style.height = Math.max(118, el.scrollHeight || 118) + 'px';
    } catch (e) {}
  }

  function autoGrowStatus(el) {
    if (!el) return;
    try {
      el.style.height = 'auto';
      el.style.height = Math.min(132, Math.max(58, el.scrollHeight || 58)) + 'px';
    } catch (e) {}
  }

  function syncInputBar(ta) {
    if (!UI.root) return;
    const has = !!(ta && String(ta.value || '').trim());
    const send = UI.root.querySelector('[data-vc="send"]');
    const plus = UI.root.querySelector('[data-vc="toggle-plus"]');
    if (send) send.hidden = !has;
    if (plus) plus.hidden = has;
  }

  function filterRows() {
    if (!UI.root) return;
    const q = String(UI.search || '').trim().toLowerCase();
    const tiles = UI.root.querySelector('[data-vc-tiles]');
    if (tiles) tiles.hidden = !!q;
    let shown = 0;
    UI.root.querySelectorAll('[data-search]').forEach(function (row) {
      const hay = String(row.getAttribute('data-search') || '').toLowerCase();
      const ok = !q || hay.indexOf(q) >= 0;
      row.hidden = !ok;
      if (ok) shown++;
    });
    UI.root.querySelectorAll('[data-vc-group]').forEach(function (g) {
      let any = false;
      g.querySelectorAll('[data-search]').forEach(function (r) { if (!r.hidden) any = true; });
      g.hidden = !any;
    });
    const empty = UI.root.querySelector('[data-vc-search-empty]');
    if (empty) empty.hidden = !q || shown > 0;
  }

  function focusModal() {
    if (!UI.modal || !UI.root || isCoarse()) return;
    let el = null;
    if (UI.modal.type === 'new-post') el = UI.root.querySelector('#vc-post-text');
    else if (UI.modal.type === 'packet') el = UI.root.querySelector('#vc-packet-amount');
    else if (UI.modal.type === 'transfer') el = UI.root.querySelector('#vc-transfer-amount');
    else if (UI.modal.type === 'family') el = UI.root.querySelector('#vc-family-limit');
    else if (UI.modal.type === 'spend') el = UI.root.querySelector('#vc-spend-amount');
    else if (UI.modal.type === 'contact-edit') el = UI.root.querySelector('#vc-peer-name');
    if (el) { try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} } }
  }

  function syncMomentTopbar() {
    if (!UI.root) return;
    const app = UI.root.querySelector('[data-vc-app]');
    if (!app) return;
    if (UI.view !== 'moments' && UI.view !== 'author') {
      app.classList.remove('is-moment-scrolled');
      return;
    }
    const head = app.querySelector('.vc-moment-head');
    const top = app.querySelector('.vc-top-cover');
    if (!head || !top) return;
    const solid = head.getBoundingClientRect().bottom <= top.getBoundingClientRect().bottom + 1;
    app.classList.toggle('is-moment-scrolled', solid);
  }
  function onRootScroll(e) {
    if (!UI.root) return;
    const tgt = e && e.target;
    const epSc = tgt && tgt.closest && tgt.closest('.vc-ep-scroll');
    if (epSc) {
      epS().scroll[epSc.getAttribute('data-tab') || 'emoji'] = Math.max(0, Math.round(epSc.scrollTop || 0));
      return;
    }
    const pager = tgt && tgt.closest && tgt.closest('.vc-plus-pager');
    if (pager) {
      const w = pager.clientWidth || 1;
      const pages = pager.querySelectorAll('.vc-plus-page').length || 1;
      const page = Math.max(0, Math.min(pages - 1, Math.round((pager.scrollLeft || 0) / w)));
      if (page !== UI.plusPage) {
        UI.plusPage = page;
        UI.root.querySelectorAll('.vc-plus-dot').forEach(function (d) {
          const on = Number(d.getAttribute('data-page')) === page;
          d.classList.toggle('on', on);
          d.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      return;
    }
    syncMomentTopbar();
  }
  function onFocusIn(e) {
    const t = e && e.target;
    const isComment = !!(t && t.matches && t.matches('[data-vc-comment]'));
    if (!t || !t.matches || (!isComment && !t.matches('[data-vc-input]'))) return;
    if (UI.panel !== 'emoji' || !isCoarse() || !UI.root) return;
    UI.panel = '';
    const panel = UI.root.querySelector(isComment ? '.vc-comment-emoji-panel' : '.vc-emoji-panel');
    if (panel) panel.hidden = true;
    const btn = UI.root.querySelector(isComment ? '[data-vc="comment-toggle-emoji"]' : '[data-vc="toggle-emoji"]');
    if (btn) {
      btn.classList.remove('on');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', '表情');
      btn.innerHTML = ICO.smile;
    }
    if (isComment) {
      const app = UI.root.querySelector('.vc-app');
      if (app) app.classList.remove('is-comment-emoji');
    } else {
      const chat = UI.root.querySelector('.vc-chat');
      if (chat) chat.classList.remove('has-panel');
    }
  }

  function paint(opts) {
    if (!UI.root) return;
    if (window.YanioChatQuick && typeof window.YanioChatQuick.overlayActive === 'function' && window.YanioChatQuick.overlayActive()) return;
    opts = opts || {};
    if (UI.selectCtl) { const c = UI.selectCtl; UI.selectCtl = null; c.stop(); }
    const active = document.activeElement;
    let focusSel = '', selStart = null, selEnd = null;
    if (active && UI.root.contains(active) && active.matches) {
      if (active.matches('[data-vc-input]')) focusSel = '[data-vc-input]';
      else if (active.matches('[data-vc-search]')) focusSel = '[data-vc-search]';
      else if (active.matches('[data-vc-comment]')) focusSel = '[data-vc-comment]';
      else if (active.matches('[data-vc-fav-q]')) focusSel = '[data-vc-fav-q]';
      else if (active.matches('[data-vc-msg-q]')) focusSel = '[data-vc-msg-q]';
      else if (active.matches('#vc-status-text')) focusSel = '#vc-status-text';
      if (focusSel) {
        try { selStart = active.selectionStart; selEnd = active.selectionEnd; } catch (e) {}
      }
    }
    const bodyEl = UI.root.querySelector('.vc-body');
    const keepBody = bodyEl ? bodyEl.scrollTop : 0;
    const cScroll = UI.root.querySelector('[data-vc-contacts-scroll]');
    const keepC = cScroll ? cScroll.scrollTop : 0;
    const msgsEl = UI.root.querySelector('[data-vc-msgs]');
    const keepMsgs = msgsEl ? msgsEl.scrollTop : 0;
    const spScroll = UI.root.querySelector('.vc-sp-scroll');
    const keepSp = spScroll ? spScroll.scrollTop : 0;
    if (UI.panel === 'emoji') {
      const sc0 = UI.root.querySelector('.vc-ep-scroll');
      if (sc0) epS().scroll[sc0.getAttribute('data-tab') || epS().tab] = Math.max(0, Math.round(sc0.scrollTop || 0));
    }

    UI.prevView = UI.lastView;
    UI.lastView = UI.view;
    UI.root.innerHTML = appHtml();
    UI.navAnim = '';
    UI.app = UI.root.querySelector('[data-vc-app]');
    syncSheet();
    try { hydratePostMedia(UI.root); } catch (e) {}
    try { if (H && typeof H.hydrateShotCards === 'function') H.hydrateShotCards(UI.root); } catch (e) {}
    if (H.panel) {
      const lookDark = DB && DB.look ? DB.look.dark : 'auto';
      H.panel.classList.toggle('vchat-moments', UI.view === 'moments' || UI.view === 'author');
      H.panel.classList.toggle('vchat-me', UI.view === 'me');
      H.panel.classList.toggle('vchat-status', UI.view === 'status');
      H.panel.classList.toggle('vchat-dark', lookDark === 'on');
      H.panel.classList.toggle('vchat-light', lookDark === 'off');
    }
    if (UI.search) filterRows();
    const pagerEl = UI.root.querySelector('.vc-plus-pager');
    if (pagerEl) {
      const pgCount = pagerEl.querySelectorAll('.vc-plus-page').length || 1;
      const pg = Math.max(0, Math.min(pgCount - 1, Number(UI.plusPage) || 0));
      UI.plusPage = pg;
      const pinPager = function () {
        if (pagerEl.isConnected) pagerEl.scrollLeft = pg * (pagerEl.clientWidth || 1);
      };
      pinPager();
      try { requestAnimationFrame(pinPager); } catch (e) {}
    }

    if (focusSel) {
      const el = UI.root.querySelector(focusSel);
      if (el) {
        try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
        if (selStart != null) { try { el.setSelectionRange(selStart, selEnd); } catch (e) {} }
      }
    }
    if (opts.focusInput) {
      const inp = UI.root.querySelector('[data-vc-input]');
      if (inp) {
        try {
          inp.focus({ preventScroll: true });
          const len = inp.value.length;
          inp.setSelectionRange(len, len);
        } catch (e) {}
      }
    }
    const body2 = UI.root.querySelector('.vc-body');
    if (body2) body2.scrollTop = opts.scrollBody != null ? opts.scrollBody : keepBody;
    const cScroll2 = UI.root.querySelector('[data-vc-contacts-scroll]');
    if (cScroll2) cScroll2.scrollTop = opts.scrollContacts != null ? opts.scrollContacts : (UI.view === 'contacts' ? keepC : 0);
    const spScroll2 = UI.root.querySelector('.vc-sp-scroll');
    if (spScroll2) spScroll2.scrollTop = UI.view === 'status' ? keepSp : 0;
    const msgs2 = UI.root.querySelector('[data-vc-msgs]');
    if (msgs2) {
      if (opts.keepMsgScroll) {
        msgs2.scrollTop = keepMsgs;
      } else if (opts.scrollBottom || !keepMsgs) {
        msgs2.scrollTop = msgs2.scrollHeight;
        const pin = function () { if (msgs2.isConnected) msgs2.scrollTop = msgs2.scrollHeight; };
        try { requestAnimationFrame(pin); } catch (e) {}
        setTimeout(pin, 60);
        setTimeout(pin, 220);
        msgs2.querySelectorAll('img').forEach(function (img) {
          if (!img.complete) { try { img.addEventListener('load', pin, { once: true }); } catch (e) {} }
        });
      } else {
        msgs2.scrollTop = keepMsgs;
      }
      if (UI.view === 'chat') bindVcMsgsScroll(msgs2);
    }
    const inp2 = UI.root.querySelector('[data-vc-input]');
    if (inp2) autoGrow(inp2);
    const ct2 = UI.root.querySelector('#vc-post-text');
    if (ct2) autoGrowCompose(ct2);
    const st2 = UI.root.querySelector('#vc-status-text');
    if (st2) autoGrowStatus(st2);
    if (UI.commentFocus) {
      UI.commentFocus = false;
      const ci = UI.root.querySelector('#vc-comment-input');
      if (ci) {
        try {
          ci.focus({ preventScroll: true });
          const len = ci.value.length;
          ci.setSelectionRange(len, len);
        } catch (e) {}
      }
    }
    if (UI.panel === 'emoji') {
      const sc2 = UI.root.querySelector('.vc-ep-scroll');
      if (sc2) sc2.scrollTop = Math.max(0, Number(epS().scroll[epS().tab]) || 0);
    }
    if (UI.camOpen && !UI.camShot && vcCamStream) {
      const cv = UI.root.querySelector('.vc-cam-video');
      if (cv && !cv.srcObject) {
        try { cv.srcObject = vcCamStream; const pr = cv.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
      }
    }
    if (UI.modal) focusModal();
    syncMomentTopbar();
  }

  /* ---------------- 行为：消息 / 红包 / 转账 / 亲属卡 ---------------- */
  function appendMsg(cid, msg, opts) {
    const silent = !!(opts && opts.silent);
    if (!cid) return null;
    if (!DB.chats[cid]) DB.chats[cid] = [];
    const arr = DB.chats[cid];
    const m = normMessage(Object.assign({ id: uid('m'), at: Date.now() }, msg));
    if (!m) return null;
    if (m.kind === 'img' && m.img && String(m.img).indexOf('data:') === 0) m.img = vcHoldMedia(m.img, 'chat');
    if (m.kind === 'voice' && m.voice && m.voice.audio && String(m.voice.audio).indexOf('data:') === 0) m.voice.audio = vcHoldMedia(m.voice.audio, 'chat');
    if (m.quote && m.quote.img && String(m.quote.img).indexOf('data:') === 0) m.quote.img = vcHoldMedia(m.quote.img, 'chat');
    if (!POV && !silent && m.from === 'me' && m.kind === 'img' && m.img && H && H.msgActions && H.msgActions.autoSaveToAlbum) {
      try { H.msgActions.autoSaveToAlbum(m.img, m.text || '聊天图片'); } catch (e) {}
    }
    arr.push(m);
    if (arr.length > 400) arr.splice(0, arr.length - 400);
    saveSoon();
    if (POV) {
      if (m.from === 'me' && m.kind !== 'sys') povMaybeCaught();
      return m;
    }
    if (m.from === 'me' && !silent) {
      markVchatActive(cid);
      relayOutgoing(cid, m);
    } else if (m.from !== 'me' && m.kind !== 'sys' && !m.fwd && !m.recalled) {
      /* 聊天框来消息统一通知：桌面横幅 / 后台系统通知 / 未读角标 */
      try {
        window.dispatchEvent(new CustomEvent('yanio:chatbox-message', { detail: {
          box: 'vchat', cid: cid, contactId: cid, at: m.at,
          kind: m.kind, text: m.text || '', img: m.img || '', sticker: m.sticker ? 1 : 0,
          giftName: (m.gift && m.gift.name) || '', localApp: true
        } }));
      } catch (e) {}
    }
    return m;
  }

  function sendPacket(cid, amount, bless) {
    const amt = round2(amount);
    if (!cid || !(amt > 0)) return null;
    const m = appendMsg(cid, {
      from: 'me', kind: 'packet',
      packet: { amount: amt, bless: bless || pick(BLESSINGS), opened: false, openedAt: 0, fromCard: '', cardId: '', openedBy: '' }
    });
    if (m) { scheduleSpecialAck(cid, m.id); scheduleReply(cid); }
    return m;
  }
  function sendTransfer(cid, amount, note) {
    const amt = round2(amount);
    if (!cid || !(amt > 0)) return null;
    const m = appendMsg(cid, {
      from: 'me', kind: 'transfer',
      transfer: { amount: amt, note: note ? String(note).slice(0, 40) : '', accepted: false, acceptedAt: 0 }
    });
    if (m) { scheduleSpecialAck(cid, m.id); scheduleReply(cid); }
    return m;
  }
  function sendFamilyCard(cid, limit) {
    const c = findContact(cid);
    const lim = round2(limit);
    if (!c || !(lim > 0)) return null;
    const card = { id: uid('fc'), cid: cid, limit: lim, used: 0, state: 'pending', createdAt: Date.now(), acceptedAt: 0 };
    DB.cards[cid] = card;
    const m = appendMsg(cid, {
      from: 'me', kind: 'family',
      family: { cardId: card.id, limit: lim, claimed: false, claimedAt: 0 }
    });
    saveNow();
    if (m) { scheduleSpecialAck(cid, m.id); scheduleReply(cid); }
    return m;
  }
  function sendContactCardPacket(cid, amount, bless) {
    const card = DB.cards && DB.cards[cid];
    if (!card || card.state !== 'active') return null;
    const amt = round2(amount);
    const remain = cardRemaining(card);
    if (!(amt > 0) || amt > remain + 1e-9) return null;
    card.used = round2(card.used + amt);
    const m = appendMsg(cid, {
      from: 'them', kind: 'packet',
      packet: { amount: amt, bless: bless || pick(BLESSINGS), opened: false, openedAt: 0, fromCard: card.id, cardId: card.id, openedBy: '' }
    });
    const slip = {
      id: uid('s'), at: Date.now(), amount: amt, scene: '红包',
      user: contactName(cid), cid: cid, cardId: card.id, read: false
    };
    if (!Array.isArray(DB.paySlips)) DB.paySlips = [];
    DB.paySlips.unshift(slip);
    if (DB.paySlips.length > 100) DB.paySlips.length = 100;
    DB.payUnread = (Number(DB.payUnread) || 0) + 1;
    if (!(UI.view === 'chat' && UI.cid === cid)) DB.unread[cid] = (Number(DB.unread[cid]) || 0) + 1;
    saveNow();
    return m;
  }

  function scheduleSpecialAck(cid, msgId) {
    if (POV) return;
    if (appOff('vchat')) return;
    if (!chatPermCan('reply', 'vchat', cid)) return;
    if (pendingOf(cid).some(function (p) { return p && p.type === 'ack' && p.mid === msgId; })) return;
    pushPending(cid, [{
      id: uid('vp'), type: 'ack', mid: String(msgId || ''),
      due: Date.now() + 900 + Math.floor(Math.random() * 800)
    }]);
    saveSoon();
    scheduleVcBg();
  }

  function maybeTriggerCardPacket(cid, text) {
    const card = DB.cards && DB.cards[cid];
    if (!card || card.state !== 'active' || cardRemaining(card) < 1) return false;
    if (!/红包|亲属卡/.test(String(text || ''))) return false;
    return true;
  }
  function scheduleCardPacket(cid) {
    if (POV) return false;
    if (appOff('vchat')) return false;
    if (!chatPermCan('reply', 'vchat', cid)) return false;
    if (pendingOf(cid).some(function (p) { return p && p.type === 'cardPacket'; })) return false;
    pushPending(cid, [{
      id: uid('vp'), type: 'cardPacket',
      due: Date.now() + 1000 + Math.floor(Math.random() * 700)
    }]);
    showTyping(cid, true);
    saveSoon();
    scheduleVcBg();
    return true;
  }

  /* ---------------- 行为：导航 / 聊天状态 ---------------- */
  function clearTransient() {
    vcStopCam();
    UI.camOpen = false;
    UI.camShot = '';
    UI.search = '';
    UI.chatSearch = false;
    UI.panel = '';
    UI.voiceMode = false;
    UI.expandStack = '';
    UI.holdStart = 0;
    UI.holdEl = null;
    UI.quote = null;
    UI.postMenu = '';
    UI.plusMenu = false;
    UI.sheet = '';
    UI.preview = ''; UI.previewList = []; UI.previewIdx = 0;
    UI.previewList = [];
    UI.previewIdx = 0;
    UI.pvStart = null;
    UI.commentFor = '';
    UI.commentReply = null;
    UI.commentDraft = '';
    UI.commentFocus = false;
    UI.modal = null;
  }
  function postNewestAt() {
    let max = 0;
    (DB && Array.isArray(DB.posts) ? DB.posts : []).forEach(function (p) {
      if (p && Number(p.at) > max) max = Number(p.at) || 0;
    });
    return max;
  }
  function enterTab(tab) {
    if (['chats', 'contacts', 'moments', 'me'].indexOf(tab) < 0) tab = 'chats';
    UI.stack = [];
    UI.tab = tab;
    UI.view = tab;
    UI.cid = '';
    UI.authorCid = '';
    UI.authorTab = 'posts';
    UI.statusCid = '';
    UI.statusSid = '';
    UI.subTitle = '';
    UI.navAnim = tab === 'moments' ? 'fade' : '';
    clearTransient();
    if (tab === 'moments') {
      UI.momentSeenAt = postNewestAt();
      UI.newPosts = 0;
    }
  }
  function openChat(cid, from) {
    if (!findContact(cid)) return;
    UI.stack = [from || 'chats'];
    UI.view = 'chat';
    UI.cid = cid;
    UI.msgFromCid = cid;
    UI.msgFrom = null;
    UI.authorCid = '';
    UI.navAnim = 'push';
    markVchatActive(cid);
    clearTransient();
    clearVchatNotify(cid);
    if (DB.unread[cid]) {
      delete DB.unread[cid];
      saveSoon();
    }
    paint({ scrollBottom: true });
  }
  function openSub(view, title) {
    UI.stack.push(UI.view);
    UI.subTitle = title || '';
    UI.view = view;
    UI.navAnim = 'push';
    clearTransient();
    if (view === 'pay') markPayRead();
    paint({ scrollBody: 0 });
  }
  function openSlip(sid) {
    UI.stack.push(UI.view);
    UI.slipId = sid;
    UI.view = 'slip';
    UI.navAnim = 'push';
    clearTransient();
    paint({ scrollBody: 0 });
  }
  function openAuthor(cid) {
    if (!cid) return;
    if (cid !== 'me' && !findContact(cid)) return;
    if (UI.view === 'author') {
      if (UI.authorCid === cid) {
        if (UI.sheet) { UI.sheet = ''; syncSheet(); }
        return;
      }
      UI.authorCid = cid;
    } else {
      UI.stack.push(UI.view);
      UI.view = 'author';
      UI.authorCid = cid;
      UI.navAnim = 'push';
    }
    UI.authorTab = 'posts';
    UI.search = ''; UI.postMenu = ''; UI.panel = ''; UI.sheet = ''; UI.preview = ''; UI.previewList = []; UI.previewIdx = 0; UI.plusMenu = false; UI.modal = null;
    paint({ scrollBody: 0 });
  }
  function openPay() {
    openSub('pay');
  }

  /* 通知 / 外部入口直达 vchat 朋友圈（可带 postId 滚到对应动态，或 author 看某位联系人朋友圈） */
  function scrollVchatPost(pid) {
    pid = String(pid || '');
    if (!pid || !UI.root) return;
    setTimeout(function () {
      if (!UI.root) return;
      let el = null;
      const safePid = pid.replace(/[^A-Za-z0-9_-]/g, '');
      try { el = UI.root.querySelector('.vc-post[data-pid="' + safePid + '"]'); } catch (e) { el = null; }
      if (!el || typeof el.scrollIntoView !== 'function') return;
      try { el.scrollIntoView({ block: 'center' }); } catch (e) { try { el.scrollIntoView(); } catch (e2) {} }
    }, 60);
  }
  function applyVchatTargetState(t) {
    if (!t || typeof t !== 'object') return '';
    const at = Number(t.at) || 0;
    if (at && Date.now() - at > 60000) return '';
    if (H && H._chatboxTarget && Number(H._chatboxTarget.at) === at) H._chatboxTarget = null;
    const view = String(t.view || 'moments');
    const cid = String(t.cid || '');
    if (view === 'chat' && cid && findContact(cid)) {
      enterTab('chats');
      UI.view = 'chat';
      UI.cid = cid;
      UI.stack = ['chats'];
      UI.navAnim = '';
      markVchatActive(cid);
      if (DB.unread[cid]) { delete DB.unread[cid]; saveSoon(); }
      clearVchatNotify(cid);
      return '';
    }
    if (view === 'author' && cid && (cid === 'me' || findContact(cid))) {
      enterTab('moments');
      UI.view = 'author';
      UI.authorCid = cid;
      UI.authorTab = t.tab === 'status' ? 'status' : 'posts';
      UI.stack = ['moments'];
      UI.navAnim = '';
      return '';
    }
    if (view === 'chats') {
      enterTab('chats');
      return '';
    }
    enterTab('moments');
    return String(t.postId || '');
  }
  function applyVchatRouteTarget(t) {
    if (!UI.root || !DB || !t) return false;
    if (String(t.view || '') === 'chat') {
      const cid = String(t.cid || '');
      if (!cid || !findContact(cid)) return false;
      if (H && H._chatboxTarget && Number(H._chatboxTarget.at) === Number(t.at)) H._chatboxTarget = null;
      UI.modal = null; UI.sheet = ''; UI.preview = ''; UI.previewList = []; UI.previewIdx = 0;
      UI.plusMenu = false; UI.postMenu = '';
      openChat(cid, 'chats');
      return true;
    }
    const pid = applyVchatTargetState(t);
    paint({ scrollBody: 0 });
    if (pid) scrollVchatPost(pid);
    return true;
  }
  function goBack() {
    if (UI.modal) { UI.modal = null; paint(); return; }
    if (UI.sheet) { UI.sheet = ''; syncSheet(); return; }
    if (UI.preview || (Array.isArray(UI.previewList) && UI.previewList.length)) { UI.preview = ''; UI.previewList = []; UI.previewIdx = 0; paint(); return; }
    if (UI.plusMenu) { UI.plusMenu = false; paint(); return; }
    if (UI.panel) { UI.panel = ''; paint(); return; }
    UI.navAnim = '';
    if (!UI.stack.length) {
      if (['chats', 'contacts', 'moments', 'me'].indexOf(UI.view) >= 0) return;
      UI.view = UI.tab || 'chats';
      paint({ scrollBody: 0 });
      return;
    }
    const prev = UI.stack.pop();
    const wasChat = UI.view === 'chat';
    UI.view = prev || 'chats';
    UI.search = ''; UI.postMenu = ''; UI.panel = ''; UI.sheet = ''; UI.preview = ''; UI.previewList = []; UI.previewIdx = 0; UI.plusMenu = false; UI.modal = null;
    UI.voiceMode = false; UI.expandStack = ''; UI.holdStart = 0; UI.holdEl = null;
    if (UI.view !== 'author') UI.authorCid = '';
    if (wasChat) UI.cid = '';
    if (['chats', 'contacts', 'moments', 'me'].indexOf(UI.view) >= 0) UI.tab = UI.view;
    if (wasChat && UI.view === 'contacts') paint({ scrollBody: 0 });
    else if (UI.view === 'chat') paint({ scrollBottom: true });
    else paint({ scrollBody: 0 });
  }

  function showTyping(cid, on) {
    if (!UI.root || UI.view !== 'chat' || UI.cid !== cid) return;
    const el = UI.root.querySelector('[data-vc-typing]');
    if (el) el.hidden = !on;
  }

  const REPLY_IMG = ['这张图挺好看的。', '收到啦，这是哪儿？', '看起来不错，下次带我去。'];
  const REPLY_GENERIC = ['嗯嗯，我在听。', '好呀，听你的。', '哈哈，确实。', '然后呢？', '刚忙完，看到消息了。'];
  const REPLY_PACKET = ['谢谢，收到啦。', '这份心意我收下了～', '哇，谢谢你！'];
  const REPLY_TRANSFER = ['转账收到了，谢谢。', '已经收到啦。'];
  const REPLY_FAMILY = ['这张卡我收下啦，会好好用的。', '谢谢你，我会省着用的。'];
  const REPLY_GIFT = ['谢谢你的礼物！', '收到啦，很喜欢。'];
  const REPLY_MUSIC = ['这首歌好听。', '在听了，谢谢分享。', '是我也喜欢的歌。'];
  const REPLY_WENXIN = ['让我想想……我选这个。', '这个问题有点难，我认真答一下。', '好，我回答你。'];
  const REPLY_TOUCH = ['嗯，感觉到了。', '轻轻碰一下就好。', '收到啦。'];
  const REPLY_FILE = ['文件收到了，我晚点看。', '好，我打开看看。'];
  const REPLY_VOICE = ['听到啦。', '你的声音听着真舒服。', '嗯嗯，我在听。'];
  function makeReply(last) {
    if (!last) return '在的。';
    if (last.kind === 'img') return pick(REPLY_IMG);
    if (last.kind === 'packet') return pick(REPLY_PACKET);
    if (last.kind === 'transfer') return pick(REPLY_TRANSFER);
    if (last.kind === 'family') return pick(REPLY_FAMILY);
    if (last.kind === 'gift') return pick(REPLY_GIFT);
    if (last.kind === 'music') return pick(REPLY_MUSIC);
    if (last.kind === 'wenxin') return pick(REPLY_WENXIN);
    if (last.kind === 'touch') return pick(REPLY_TOUCH);
    if (last.kind === 'file') return pick(REPLY_FILE);
    if (last.kind === 'voice') return pick(REPLY_VOICE);
    if (last.kind === 'emoji') return pick(['哈哈', '可爱', '这个好', '嗯嗯']);
    if (last.kind === 'dice') {
      const dv = diceValueOf(last);
      if (dv >= 5) return pick(['手气不错！', '大点，赢了。']);
      if (dv <= 2) return pick(['哈哈，小了点。', '下次会更大。']);
      return pick(['刚刚好。', '再来一次？']);
    }
    const t = String(last.text || '').trim();
    if (/晚安/.test(t)) return '晚安，好梦。';
    if (/^(在吗|在不在|hi|hello|你好|嗨)[!！?？。.\s]*$/i.test(t)) return '在的，刚看到。';
    if (/[?？]$/.test(t)) return pick(['我想想…等下和你说。', '可以呀，你觉得呢？', '让我看看，晚点回你。']);
    if (/吃/.test(t)) return '我也有点饿了，一起去吃点？';
    if (/哈哈|hhh|笑死/i.test(t)) return '哈哈哈，确实。';
    if (/谢谢|感谢/.test(t)) return '客气什么。';
    return pick(REPLY_GENERIC);
  }

  /* 字卡库：联系人回话同样从字卡库抽卡（和短信 / qchat 同源） */
  function vcMaterialPool(cid, path) {
    const M = window.Y && window.Y.materials;
    if (!M || typeof M.pool !== 'function') return [];
    try {
      if (M.invalidate) M.invalidate();
      return M.pool(cid, path) || [];
    } catch (e) { return []; }
  }
  function vcCardText(x) {
    const t = String(x && (x.text || x.title || x.name) || '').replace(/\s+/g, ' ').trim();
    if (!t || /^(data:|mref:|https?:)/i.test(t)) return '';
    return t;
  }
  function buildCardReplyPools(cid) {
    const out = { text: [], kao: [], emoji: [], sticker: [], image: [], voice: [] };
    const addText = function (path, key, skipSystem) {
      vcMaterialPool(cid, path).forEach(function (x) {
        if (!x || (skipSystem && x.system)) return;
        const t = vcCardText(x);
        if (t && out[key].indexOf(t) < 0) out[key].push(t);
      });
    };
    /* 自行添加的主字卡优先；一张都没加（或全关了）时回落到内置 reply.* 回话卡 */
    addText('import.主字卡', 'text', true);
    if (!out.text.length) {
      const M = window.Y && window.Y.materials;
      const paths = ((M && M.PATHS) || []).filter(function (p) {
        return p && typeof p.path === 'string' && p.path.indexOf('reply.') === 0;
      }).map(function (p) { return p.path; });
      paths.forEach(function (path) { addText(path, 'text', false); });
    }
    addText('import.颜文字', 'kao', false);
    addText('import.emoji', 'emoji', false);
    const addMedia = function (path, key, voice) {
      const seen = {};
      vcMaterialPool(cid, path).forEach(function (x) {
        if (!x) return;
        const src = String((voice ? (x.audio || x.src) : x.src) || '').trim();
        if (!src || seen[src]) return;
        seen[src] = 1;
        if (voice) {
          out.voice.push({ audio: src, dur: Math.max(1, Math.min(60, Math.round(Number(x.dur) || 3))), text: String(x.text || '语音') });
        } else {
          out[key].push({ src: src, text: String(x.text || (path === 'import.表情包' ? '表情包' : '图片')) });
        }
      });
    };
    addMedia('import.表情包', 'sticker', false);
    addMedia('import.图片', 'image', false);
    addMedia('import.语音', 'voice', true);
    return out;
  }

  /* 桌面设置 → 回复节奏：vchat 渠道的等待区间与一轮条数 */
  function replyPace(cid) {
    try {
      const R = window.Y && window.Y.reply;
      if (R && R.paceFor) {
        const all = R.load ? R.load(cid) : null;
        return R.paceFor('vchat', all);
      }
    } catch (e) {}
    return null;
  }
  function scheduleVcWenxinAnswer(cid, wq) {
    if (POV) return;
    if (appOff('vchat')) return;
    if (!cid || !findContact(cid)) return;
    if (!chatPermCan('reply', 'vchat', cid)) return;
    const W = window.YanioWenxinAnswer;
    if (!W || !wq) return;
    const ans = W.pick(wq, cid, 'vchat');
    if (!ans) return;
    pushPending(cid, [{
      id: uid('vp'), type: 'wenxin', due: Math.round(W.dueOf(wq)),
      msg: { from: 'them', kind: 'text', text: ans.text || '' },
      wxqid: String(wq.id || ''), wxans: ans,
      wxwq: { id: wq.id, qtype: wq.qtype, qtext: wq.qtext, options: wq.options || [], config: wq.config || {}, sentAt: wq.sentAt || Date.now() }
    }]);
    saveNow();
    scheduleVcBg();
  }
  if (typeof window !== 'undefined') {
    window.YanioWenxinReschedule = window.YanioWenxinReschedule || {};
    window.YanioWenxinReschedule.vchat = {
      get: function (cid, qid) {
        const arr = DB && DB.pending && Array.isArray(DB.pending[cid]) ? DB.pending[cid] : [];
        for (let i = 0; i < arr.length; i++) {
          if (arr[i] && arr[i].type === 'wenxin' && String(arr[i].wxqid || '') === String(qid)) return Number(arr[i].due) || 0;
        }
        return null;
      },
      set: function (cid, qid, due) {
        const arr = DB && DB.pending && Array.isArray(DB.pending[cid]) ? DB.pending[cid] : [];
        for (let i = 0; i < arr.length; i++) {
          if (arr[i] && arr[i].type === 'wenxin' && String(arr[i].wxqid || '') === String(qid)) {
            arr[i].due = Math.round(due);
            arr.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
            saveNow();
            scheduleVcBg();
            return true;
          }
        }
        return false;
      }
    };
  }
  function scheduleReply(cid) {
    if (POV) return;
    if (appOff('vchat')) return;
    if (!cid || !findContact(cid)) return;
    if (hasPendingReply(cid)) return;
    if (!chatPermCan('reply', 'vchat', cid)) return;
    const pace = replyPace(cid);
    let baseWait = 900 + Math.floor(Math.random() * 1100);
    let maxB = 1;
    if (pace) {
      const mn = Math.max(1, Number(pace.min) || 1);
      const mx = Math.max(mn, Number(pace.max) || mn);
      baseWait = Math.max(300, Math.round((mn + Math.random() * (mx - mn)) * 1000));
      maxB = Math.max(1, Math.min(5, Number(pace.bubbles) || 1));
    }
    const total = 1 + Math.floor(Math.random() * maxB);
    let planned = null;
    const cannedKind = function (last) {
      return !!(last && (last.kind === 'packet' || last.kind === 'transfer' || last.kind === 'family' || last.kind === 'gift' || last.kind === 'file'));
    };
    function nextReply(last, left) {
      /* 红包 / 转账等卡片、骰子与表情先按消息内容回应；其余再从字卡库抽卡 */
      if (cannedKind(last)) return { from: 'them', kind: 'text', text: makeReply(last) };
      if (last && (last.kind === 'dice' || last.kind === 'emoji')) {
        return { from: 'them', kind: 'text', text: makeReply(last) };
      }
      if (!planned) planned = planCardReply(buildCardReplyPools(cid), { count: Math.max(1, left) });
      if (planned && planned.length) return planned.shift();
      return { from: 'them', kind: 'text', text: makeReply(last) };
    }
    const arr = DB.chats[cid] || [];
    let last = arr.length ? arr[arr.length - 1] : null;
    let due = Date.now() + baseWait;
    const items = [];
    for (let i = 0; i < total; i++) {
      const reply = nextReply(last, total - i);
      items.push({ id: uid('vp'), type: 'reply', due: Math.round(due), msg: reply });
      last = reply;
      due += 350 + Math.floor(Math.random() * 550);
    }
    pushPending(cid, items);
    showTyping(cid, true);
    /* 立刻落盘：发完消息马上关 app / 刷新也能继续等回复 */
    saveNow();
    scheduleVcBg();
  }

  /* ---------------- 后台收回复 / 卡片领取：不依赖面板打开 ----------------
     以前回复用内存 setTimeout，teardown 一关就把定时器与 pending 清掉，
     消息只能在面板里等到；现在队列存进 yanio.vchat.v1 的 pending，
     面板关闭、切后台、刷新或手机浏览器冻结定时器后回来都会按原定到点时间补上。 */
  let vcBgTimer = 0;
  function vcNextDue() {
    if (!DB || !DB.pending) return 0;
    let due = 0;
    Object.keys(DB.pending).forEach(function (cid) {
      const arr = DB.pending[cid];
      if (!Array.isArray(arr)) return;
      arr.forEach(function (p) {
        const t = p && Number(p.due);
        if (t > 0 && (!due || t < due)) due = t;
      });
    });
    return due;
  }
  function scheduleVcBg(soon) {
    if (POV) return;
    if (vcBgTimer) { clearTimeout(vcBgTimer); vcBgTimer = 0; }
    if (!DB && typeof window !== 'undefined') { try { loadDb(); } catch (e) {} }
    if (!DB) return;
    const due = vcNextDue();
    if (!due) return;
    const now = Date.now();
    let wait = Math.max(40, due - now);
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 60);
    vcBgTimer = setTimeout(function () {
      vcBgTimer = 0;
      vcFlushPending();
    }, wait);
  }
  function vcApplyAck(cid, p, now) {
    const arr = DB.chats[cid] || [];
    let m = null;
    for (let i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === p.mid) { m = arr[i]; break; }
    if (!m) return false;
    const at = Math.max(0, Math.min(now, Number(p.due) || now));
    if (m.kind === 'packet' && m.packet && !m.packet.opened) {
      m.packet.opened = true; m.packet.openedAt = at; m.packet.openedBy = 'them';
      return true;
    }
    if (m.kind === 'transfer' && m.transfer && !m.transfer.accepted) {
      m.transfer.accepted = true; m.transfer.acceptedAt = at;
      return true;
    }
    if (m.kind === 'family' && m.family && !m.family.claimed) {
      m.family.claimed = true; m.family.claimedAt = at;
      const card = DB.cards && DB.cards[cid];
      if (card && card.id === m.family.cardId) {
        card.state = 'active';
        if (!card.acceptedAt) card.acceptedAt = at;
      }
      return true;
    }
    return false;
  }
  function vcFlushPending() {
    if (POV) return;
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('vchat', vcFlushPendingLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleVcBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    vcFlushPendingLocked();
  }
  function vcFlushPendingLocked() {
    if (POV) return;
    if (!DB && typeof window !== 'undefined') { try { loadDb(); } catch (e) {} }
    if (!DB) return;
    const uiAlive = !!(UI.root && UI.root.isConnected && H.current === 'vchat' && (!H.panel || !H.panel.hidden));
    if (appOff('vchat')) {
      if (DB.pending && Object.keys(DB.pending).length) {
        DB.pending = {};
        if (uiAlive) saveSoon(); else saveNow();
      }
      return;
    }
    const now = Date.now();
    let changed = false;
    let incomingAny = false;
    let painted = false;
    const map = pendingMap() || {};
    Object.keys(map).forEach(function (cid) {
      if (!findContact(cid)) {
        /* 账号暂时关闭：待发队列留到重新开启；联系人真被删除才清掉 */
        if (!contactRecordExists(cid)) { delete map[cid]; changed = true; }
        return;
      }
      const arr = Array.isArray(map[cid]) ? map[cid] : [];
      const due = [];
      const rest = [];
      arr.forEach(function (p) {
        if (!p) return;
        if ((Number(p.due) || 0) <= now) due.push(p);
        else rest.push(p);
      });
      if (!due.length) return;
      due.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
      due.forEach(function (p) {
        if (p.type === 'reply' || p.type === 'wenxin') {
          if (!chatPermCan('reply', 'vchat', cid)) return;
          const baseAt = Math.max(0, Math.min(now, Number(p.due) || now));
          if (p.type === 'wenxin' && p.wxqid && p.wxans) {
            let target = null;
            const arrC = Array.isArray(DB.chats[cid]) ? DB.chats[cid] : [];
            for (let xi = arrC.length - 1; xi >= 0; xi--) {
              const mm = arrC[xi];
              if (mm && mm.kind === 'wenxin' && mm.wenxin && String(mm.wenxin.id || '') === String(p.wxqid)) { target = mm; break; }
            }
            if (target) {
              target.wenxin.answer = Object.assign({ at: baseAt }, p.wxans);
              target.wenxin.answeredAt = baseAt;
              if (!(uiAlive && UI.view === 'chat' && UI.cid === cid)) {
                DB.unread[cid] = Math.min(999, (Number(DB.unread[cid]) || 0) + 1);
              }
              try {
                const W = window.YanioWenxinAnswer;
                if (W && typeof W.record === 'function') W.record(cid, p.wxwq || target.wenxin || {}, p.wxans);
              } catch (e) {}
              try { window.dispatchEvent(new CustomEvent('yanio:contact-message', { detail: { id: 'vchat-' + cid, name: contactName(cid), text: String(p.wxans.text || ''), at: baseAt, from: 'them', kind: 'wenxin', sticker: 0, pokeFmt: '', pokeTpl: '', img: '' } })); } catch (e) {}
              changed = true; incomingAny = true; painted = true;
              return;
            }
          }
          const m = appendMsg(cid, Object.assign({}, p.msg || {}, { at: baseAt }));
          if (!m) return;
          if (!(uiAlive && UI.view === 'chat' && UI.cid === cid)) {
            DB.unread[cid] = Math.min(999, (Number(DB.unread[cid]) || 0) + 1);
          }
          changed = true; incomingAny = true; painted = true;
        } else if (p.type === 'ack') {
          if (vcApplyAck(cid, p, now)) { changed = true; painted = true; }
        } else if (p.type === 'cardPacket') {
          const card = DB.cards && DB.cards[cid];
          let m = null;
          if (card && card.state === 'active') {
            const remain = cardRemaining(card);
            const pool = [5.20, 8.88, 12.00, 20.00, 52.00];
            let amt = pick(pool);
            if (amt > remain) amt = remain;
            if (amt >= 0.01) m = sendContactCardPacket(cid, amt, pick(BLESSINGS));
          }
          if (m) { changed = true; painted = true; incomingAny = true; }
        }
      });
      changed = true;
      if (rest.length) map[cid] = rest; else delete map[cid];
    });
    if (changed) {
      if (uiAlive) saveSoon(); else saveNow();
      if (uiAlive) {
        Object.keys(map).forEach(function (cid) {
          if (UI.view === 'chat' && UI.cid === cid) showTyping(cid, hasPendingTyping(cid));
        });
        if (!UI.modal && painted) {
          if (UI.view === 'chat' && UI.cid) paint({ scrollBottom: incomingAny });
          else paint();
        }
      }
    }
    scheduleVcBg();
  }
  function vcBgKick() {
    if (POV || typeof window === 'undefined' || !H) return;
    if (!DB) { try { loadDb(); } catch (e) {} }
    try { vcFlushPending(); } catch (e) { try { scheduleVcBg(); } catch (e2) {} }
  }

  function sendPoke(cid) {
    if (!cid || !findContact(cid)) return null;
    const c = findContact(cid);
    const raw = vcPokeAction(cid) || '拍了拍';
    const name = '「' + ((c && c.name) || '对方') + '」';
    const action = raw.replace(/你(?!们)/g, name);
    const line = /^我/.test(action) ? action.replace(/^我/, '你') : ('你' + action);
    const m = appendMsg(cid, { kind: 'sys', text: line });
    if (m) {
      if (UI.view === 'chat' && UI.cid === cid) paint({ scrollBottom: true });
      scheduleReply(cid);
    }
    return m;
  }

  function sendDice(cid) {
    if (UI.view !== 'chat' || !cid || UI.cid !== cid || !findContact(cid)) return null;
    const val = 1 + Math.floor(Math.random() * 6);
    const sent = appendMsg(cid, { from: 'me', kind: 'dice', dice: { value: val } });
    if (!sent) return null;
    UI.panel = '';
    UI.plusMenu = false;
    paint({ scrollBottom: true });
    const list = UI.root ? UI.root.querySelectorAll('.vc-msg.kind-dice .vc-dice') : [];
    const die = list.length ? list[list.length - 1] : null;
    if (die) animateDiceRoll(die, val);
    scheduleReply(cid);
    return sent;
  }

  function vcStopCam() {
    if (vcCamStream) {
      try { vcCamStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      vcCamStream = null;
    }
  }
  function vcCamFallback() {
    vcStopCam();
    UI.camError = '无法打开相机';
    if (UI.root) paint();
  }
  function vcGum(constraints, ms) {
    return new Promise(function (resolve, reject) {
      let done = false;
      const timer = setTimeout(function () {
        if (done) return;
        done = true;
        reject(new Error('camera-timeout'));
      }, ms || 8000);
      try {
        navigator.mediaDevices.getUserMedia(constraints).then(function (stream) {
          if (done) {
            try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
            return;
          }
          done = true;
          clearTimeout(timer);
          resolve(stream);
        }, function (err) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          reject(err);
        });
      } catch (e) {
        if (!done) { done = true; clearTimeout(timer); reject(e); }
      }
    });
  }
  function vcStartCam() {
    vcStopCam();
    if (!UI.camOpen || UI.camShot || UI.camError || !UI.root) return;
    const video = UI.root.querySelector('.vc-cam-video');
    if (!video) return;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') { vcCamFallback(); return; }
    const want = UI.camFacing === 'user' ? 'user' : 'environment';
    const onOk = function (stream) {
      if (!UI.root || !UI.camOpen || UI.camShot) {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        return;
      }
      vcCamStream = stream;
      const v = UI.root.querySelector('.vc-cam-video');
      if (!v) return;
      try { v.srcObject = stream; } catch (e) {}
      try { const pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
    };
    const onErr = function () {
      if (want !== 'user') {
        vcGum({ video: true, audio: false }, 8000).then(onOk).catch(vcCamFallback);
        return;
      }
      vcCamFallback();
    };
    vcGum({ video: { facingMode: want }, audio: false }, 8000).then(onOk).catch(onErr);
  }
  function openCamera(mode) {
    const momentCam = mode === 'moment';
    if (momentCam) {
      if (!UI.modal || UI.modal.type !== 'new-post') return;
    } else if (UI.view !== 'chat' || !UI.cid) return;
    UI.panel = '';
    UI.plusMenu = false;
    UI.sheet = '';
    UI.camMode = momentCam ? 'moment' : 'chat';
    UI.camOpen = true;
    UI.camShot = '';
    UI.camError = '';
    UI.camFacing = 'environment';
    paint();
    vcStartCam();
  }
  function closeCamera() {
    vcStopCam();
    UI.camOpen = false;
    UI.camShot = '';
    UI.camError = '';
    UI.camMode = 'chat';
    if (UI.root) paint();
  }
  function vcTakeShot() {
    const video = UI.root && UI.root.querySelector('.vc-cam-video');
    if (!video || !video.videoWidth) { safeToast('相机还没准备好'); return; }
    const vw = video.videoWidth, vh = video.videoHeight;
    const max = 1280;
    const k = Math.min(1, max / Math.max(vw, vh));
    const w = Math.max(1, Math.round(vw * k));
    const h = Math.max(1, Math.round(vh * k));
    let data = '';
    try {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(video, 0, 0, w, h);
      data = cv.toDataURL('image/jpeg', 0.82);
    } catch (e) { data = ''; }
    if (!data || data.indexOf('data:image/') !== 0) { safeToast('拍照失败，请重试'); return; }
    vcStopCam();
    UI.camShot = data;
    paint();
  }
  function vcSendShot() {
    if (!UI.camShot) return;
    const shot = UI.camShot;
    if (UI.camMode === 'moment') {
      vcStopCam();
      UI.camOpen = false;
      UI.camShot = '';
      UI.camMode = 'chat';
      const comp = UI.compose || (UI.compose = blankCompose());
      if (!Array.isArray(comp.imgs)) comp.imgs = [];
      if (comp.video) { safeToast('一条朋友圈只能带一段视频，先移除视频再拍'); return; }
      if (comp.imgs.length >= 9) {
        safeToast('最多只能添加 9 张图片');
        paint();
        return;
      }
      comp.imgs.push(shot);
      UI.sheet = '';
      paint();
      return;
    }
    const cid = UI.cid;
    if (!cid) return;
    vcStopCam();
    UI.camOpen = false;
    UI.camShot = '';
    appendMsg(cid, { from: 'me', kind: 'img', img: shot });
    paint({ scrollBottom: true });
    scheduleReply(cid);
  }

  function sendText() {
    if (UI.view !== 'chat' || !UI.cid) return;
    const inp = UI.root && UI.root.querySelector('[data-vc-input]');
    const text = inp ? String(inp.value || '').trim() : '';
    if (!text) return;
    const cid = UI.cid;
    const q = UI.quote;
    const payload = { from: 'me', kind: 'text', text: text.slice(0, 1000) };
    if (q && q.text) {
      payload.quote = { from: q.from === 'me' ? 'me' : 'them', text: String(q.text).slice(0, 120) };
      if (q.kind === 'img' && q.img) { payload.quote.kind = 'img'; payload.quote.img = q.img; }
    }
    UI.quote = null;
    const sent = appendMsg(cid, payload);
    if (sent && !POV) {
      try {
        if (H && H.social && typeof H.social.onUserMessage === 'function') {
          H.social.onUserMessage('vchat', sent, (DB.chats[cid] || []).slice(), cid);
        }
      } catch (e) {}
    }
    setDraft(cid, '');
    if (inp) inp.value = '';
    UI.panel = '';
    paint({ scrollBottom: true, focusInput: true });
    if (maybeTriggerCardPacket(cid, text)) {
      if (!scheduleCardPacket(cid)) scheduleReply(cid);
      return;
    }
    scheduleReply(cid);
  }

  function readFileDataUrl(file) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
      r.readAsDataURL(file);
    });
  }

  /* 文件选择器常驻在面板外层：paint() 会整块替换 UI.root.innerHTML，
     选图 / 选文件期间只要后台回复到点或别的事件触发一次重绘，放在里面的 input
     就会被移出文档，change 事件不再冒泡，用户点了也发不出去。
     另外部分手机浏览器对 display:none 的 file input 不弹选择器，改成移出屏幕的
     1px 透明 input（与全站 .x-file-off 同一做法）。 */
  function mountFileHost() {
    unmountFileHost();
    const host = document.createElement('div');
    host.className = 'vc-file-host';
    host.setAttribute('data-vc-file-host', '');
    host.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0';
    host.innerHTML =
      '<input type="file" accept="image/*" data-vc-file tabindex="-1" aria-hidden="true">' +
      '<input type="file" accept="image/*" capture="environment" data-vc-camera tabindex="-1" aria-hidden="true">' +
      '<input type="file" data-vc-file-doc tabindex="-1" aria-hidden="true">' +
      '<input type="file" accept="image/*" multiple data-vc-post-imgs tabindex="-1" aria-hidden="true">' +
      '<input type="file" accept="video/*" data-vc-post-video tabindex="-1" aria-hidden="true">' +
      '<input type="file" accept="image/*" data-vc-cover tabindex="-1" aria-hidden="true">' +
      '<input type="file" accept="image/*" data-vc-peer-cover tabindex="-1" aria-hidden="true">' +
      '<input type="file" accept="image/*" data-vc-peer-avatar tabindex="-1" aria-hidden="true">' +
      '<input type="file" accept="image/*" data-vc-profile-avatar tabindex="-1" aria-hidden="true">' +
      '<input type="file" accept="image/*" data-vc-chatbg tabindex="-1" aria-hidden="true">';
    host.addEventListener('change', onFileChange);
    (document.body || document.documentElement).appendChild(host);
    UI.fileHost = host;
  }
  function unmountFileHost() {
    const host = UI.fileHost;
    UI.fileHost = null;
    if (!host) return;
    try { host.removeEventListener('change', onFileChange); } catch (e) {}
    try { host.remove(); } catch (e) {}
  }
  function fileInput(sel) {
    if (UI.fileHost) { const el = UI.fileHost.querySelector(sel); if (el) return el; }
    return UI.root ? UI.root.querySelector(sel) : null;
  }
  function pickFile(sel) {
    const f = fileInput(sel);
    if (!f) return;
    try { f.value = ''; } catch (e) {}
    try { f.click(); } catch (e) {}
  }
  function isImageFile(file) {
    const t = String((file && file.type) || '').toLowerCase();
    const n = String((file && file.name) || '');
    if (/^image\//.test(t)) return true;
    if (/\.(png|jpe?g|webp|gif|bmp|avif|heic|heif|svg)$/i.test(n)) return true;
    /* 部分安卓文件选择器 / 内容提供方不给 MIME 也不给扩展名，交给读图结果判断 */
    return !t;
  }
  /* 有的安卓机读出来是 data:application/octet-stream 或 data:;base64，按文件头补回图片 MIME */
  function normalizeImageSrc(src) {
    const s = String(src || '');
    if (s.indexOf('data:image/') === 0) return s;
    const m = /^data:([^;,]*)(;[^,]*)?,(.*)$/i.exec(s);
    if (!m) return '';
    const body = m[3] || '';
    let mime = '';
    if (/^\/9j\//.test(body)) mime = 'image/jpeg';
    else if (/^iVBOR/.test(body)) mime = 'image/png';
    else if (/^R0lGOD/.test(body)) mime = 'image/gif';
    else if (/^UklGR/.test(body)) mime = 'image/webp';
    else if (/^Qk/.test(body)) mime = 'image/bmp';
    if (!mime) return '';
    return 'data:' + mime + (m[2] || ';base64') + ',' + body;
  }
  /* 压缩图片加兜底超时：个别手机浏览器解码大图 / HEIC 会卡住不回调，超时改读原文件 */
  function vcCompress(file, max, quality) {
    const p = (window.Y && Y.util && typeof Y.util.compressImage === 'function')
      ? Y.util.compressImage(file, max, quality) : readFileDataUrl(file);
    return new Promise(function (resolve, reject) {
      let done = false;
      let soft = 0, hard = 0;
      const finish = function (v, err) {
        if (done) return;
        done = true;
        clearTimeout(soft);
        clearTimeout(hard);
        if (err) reject(err); else resolve(v);
      };
      soft = setTimeout(function () {
        readFileDataUrl(file).then(function (v) { finish(v); }, function (e) { finish(null, e || new Error('read-timeout')); });
      }, 12000);
      hard = setTimeout(function () { finish(null, new Error('read-timeout')); }, 30000);
      Promise.resolve(p).then(function (v) { finish(v); }, function (e) { finish(null, e); });
    });
  }

  /* 兼容安卓相册：压缩失败 / 超时 / HEIC 原样返回时再降一档重试；
     个别文件选择器返回的 MIME 不可靠，用文件头补回 data:image/… */
  function prepareImageFile(file, max, quality, maxChars) {
    const limit = Math.max(600000, Number(maxChars) || 2600000);
    const attempt = function (mx, q) {
      return vcCompress(file, mx, q).then(function (src) {
        const norm = normalizeImageSrc(src);
        if (!norm) throw new Error('bad-image');
        if (norm.length <= limit) return norm;
        if (mx > 520) return attempt(Math.round(mx * 0.62), Math.max(0.42, q - 0.14));
        if (q > 0.46) return attempt(mx, Math.max(0.4, q - 0.14));
        return norm;
      });
    };
    return attempt(max, quality).then(function (norm) {
      if (norm.length > limit) throw new Error('too-large');
      return norm;
    });
  }

  function onFileChange(e) {
    const input = e.target;
    const isPostVideo = input.matches && input.matches('[data-vc-post-video]');
    const isCover = input.matches && input.matches('[data-vc-cover]');
    const isPeerCover = input.matches && input.matches('[data-vc-peer-cover]');
    const isDoc = input.matches && input.matches('[data-vc-file-doc]');
    const isPostImgs = input.matches && input.matches('[data-vc-post-imgs]');
    const isPeerAvatar = input.matches && input.matches('[data-vc-peer-avatar]');
    const isProfileAvatar = input.matches && input.matches('[data-vc-profile-avatar]');
    const isChatBg = input.matches && input.matches('[data-vc-chatbg]');
    if (isPostVideo) {
      const file = input.files && input.files[0];
      try { input.value = ''; } catch (err) {}
      if (!file) return;
      const V = window.Y && window.Y.video;
      if (!V || !V.mimeOk(file)) { safeToast('请选择视频文件'); return; }
      safeToast('正在处理视频…', 1200);
      V.roomNote(file.size).then(function (note) {
        if (note) { safeToast(note); return null; }
        return V.peek(file).then(function (meta) {
          return V.save(file, meta && meta.poster, 'moment-video').then(function (saved) {
            if (!UI.root) return;
            const comp = UI.compose || (UI.compose = blankCompose());
            comp.video = saved.video;
            comp.vposter = saved.poster;
            comp.vdur = meta ? (Number(meta.dur) || 0) : 0;
            comp.imgs = [];
            if (UI.modal && UI.modal.type === 'new-post') paint();
            safeToast('视频已加上');
          });
        });
      }).catch(function () { safeToast('这段视频没读出来，换一段试试'); });
      return;
    }
    if (isPostImgs) {
      const files = Array.prototype.slice.call(input.files || []);
      try { input.value = ''; } catch (err) {}
      if (!files.length) return;
      const comp = UI.compose || (UI.compose = blankCompose());
      if (!Array.isArray(comp.imgs)) comp.imgs = [];
      if (comp.video) { safeToast('一条朋友圈只能带一段视频，先移除视频再选图'); return; }
      const remain = 9 - comp.imgs.length;
      const take = files.slice(0, Math.max(0, remain)).filter(isImageFile);
      if (!take.length) { safeToast(remain <= 0 ? '最多只能添加 9 张图片' : '请选择图片文件'); return; }
      if (files.length > take.length) safeToast('最多 9 张图片，已保留前面的');
      safeToast('正在处理图片…', 800);
      const tasks = take.map(function (f) {
        return vcCompress(f, 1000, 0.72).then(function (src) {
          const norm = normalizeImageSrc(src);
          if (norm && norm.length <= 1800000) return norm;
          return null;
        }).catch(function () { return null; });
      });
      Promise.all(tasks).then(function (list) {
        if (!UI.root) return;
        list.forEach(function (src) { if (src && comp.imgs.length < 9) comp.imgs.push(src); });
        if (UI.modal && UI.modal.type === 'new-post') paint();
        if (list.some(function (x) { return !x; })) safeToast('部分图片没读出来');
      });
      return;
    }
    const file = input && input.files && input.files[0];
    if (!file) return;
    try { input.value = ''; } catch (err) {}
    if (isChatBg) {
      if (!isImageFile(file)) { safeToast('请选择图片文件'); return; }
      const scope = UI.bgScope === 'chat' ? 'chat' : 'global';
      const targetCid = UI.cid;
      if (scope === 'chat' && (!targetCid || !findContact(targetCid))) { safeToast('联系人信息不可用'); return; }
      safeToast('正在处理图片…', 800);
      const compBg = vcCompress(file, 1400, 0.78);
      Promise.resolve(compBg).then(function (src) {
        const norm = normalizeImageSrc(src);
        if (!norm) throw new Error('bad image');
        if (norm.length > 3600000) throw new Error('too large');
        if (!UI.root || !DB) return;
        if (!DB.look) DB.look = {};
        if (scope === 'chat') {
          if (!DB.look.chatBgBy) DB.look.chatBgBy = {};
          if (!targetCid || !findContact(targetCid)) return;
          DB.look.chatBgBy[targetCid] = vcHoldMedia(norm, 'chat-bg');
        } else {
          DB.look.chatBg = vcHoldMedia(norm, 'chat-bg');
        }
        saveNow();
        paint();
        safeToast(scope === 'chat' ? '当前聊天背景已更新' : '聊天背景已更新');
      }).catch(function () {
        safeToast('这张图片没读出来，换一张试试');
      });
      return;
    }
    if (isProfileAvatar) {
      if (!isImageFile(file)) { safeToast('请选择图片文件'); return; }
      safeToast('正在处理图片…', 800);
      const compAva = vcCompress(file, 320, 0.86);
      Promise.resolve(compAva).then(function (src) {
        const norm = normalizeImageSrc(src);
        if (!norm) throw new Error('bad image');
        if (!UI.root || !DB) return;
        const ID = identityApi();
        if (ID && typeof ID.setAvatar === 'function') {
          if (!ID.setAvatar('chat', 'me', norm, {})) throw new Error('save fail');
          DB.profile.avatar = '';
        } else {
          DB.profile.avatar = vcHoldMedia(norm, 'img');
        }
        refreshContacts();
        saveNow();
        paint();
        safeToast('头像已更新');
      }).catch(function () {
        safeToast('这张图片没读出来，换一张试试');
      });
      return;
    }
    if (isPeerAvatar) {
      const cid = UI.modal && UI.modal.type === 'contact-edit' ? UI.modal.cid : '';
      const C = window.Y && window.Y.contacts;
      if (!cid || !findContact(cid) || !C || typeof C.setAvatar !== 'function') { safeToast('联系人信息不可用'); return; }
      const nameEl = UI.root.querySelector('#vc-peer-name');
      UI.modal.name = nameEl ? String(nameEl.value || '').slice(0, 16) : (UI.modal.name || '');
      if (!isImageFile(file)) { safeToast('请选择图片文件'); return; }
      safeToast('正在处理图片…', 800);
      const comp = vcCompress(file, 320, 0.86);
      Promise.resolve(comp).then(function (src) {
        const norm = normalizeImageSrc(src);
        if (!norm) throw new Error('bad image');
        if (!UI.root) return;
        const c2 = UI.modal && UI.modal.type === 'contact-edit' ? UI.modal.cid : '';
        if (!c2 || !findContact(c2)) return;
        if (!C.setAvatar(c2, norm)) throw new Error('save fail');
        if (UI.modal && UI.modal.type === 'contact-edit') paint();
        safeToast('联系人头像已更新');
      }).catch(function () {
        safeToast('这张图片没读出来，换一张试试');
      });
      return;
    }
    if (isDoc) {
      const cid = UI.cid;
      if (!cid || !findContact(cid)) return;
      appendMsg(cid, { from: 'me', kind: 'file', file: { name: file.name || '未命名文件', size: file.size || 0 } });
      paint({ scrollBottom: true, focusInput: true });
      scheduleReply(cid);
      safeToast('文件卡片已发送');
      return;
    }
    const isImg = isImageFile(file);
    if (!isImg) { safeToast('请选择图片文件'); return; }
    safeToast('正在处理图片…', 900);
    const targetCid = UI.cid;
    if (isPeerCover) {
      const coverCid = UI.peerCoverCid || UI.authorCid || '';
      if (!coverCid || !findContact(coverCid)) { safeToast('联系人信息不可用'); return; }
      prepareImageFile(file, 1400, 0.78, 3600000).then(function (norm) {
        if (!UI.root || !DB) return;
        if (!DB.peerCovers || typeof DB.peerCovers !== 'object') DB.peerCovers = {};
        DB.peerCovers[coverCid] = vcHoldMedia(norm, 'img');
        saveNow();
        paint();
        safeToast('联系人朋友圈封面已更新');
      }).catch(function () { safeToast('这张图片没读出来，换一张试试'); });
      return;
    }
    const maxChars = isCover ? 3600000 : 4000000;
    prepareImageFile(file, isCover ? 1400 : 1000, isCover ? 0.78 : 0.72, maxChars).then(function (norm) {
      if (!UI.root) return;
      if (isCover) {
        DB.profile.cover = vcHoldMedia(norm, 'img');
        saveNow();
        paint();
        safeToast('封面已更新');
        return;
      }
      /* 发送目标锁定在选图那一刻的联系人：压缩期间切聊天也不写到另一位会话里 */
      const cid = targetCid;
      if (!cid || !findContact(cid)) return;
      appendMsg(cid, { from: 'me', kind: 'img', img: norm });
      if (UI.cid === cid) paint({ scrollBottom: true, focusInput: true });
      else paint();
      scheduleReply(cid);
    }).catch(function () {
      safeToast('这张图片没读出来，换一张试试');
    });
  }

  function insertTextAtCursor(text) {
    if (!text) return;
    const ci = UI.commentFor && UI.root ? UI.root.querySelector('#vc-comment-input') : null;
    if (ci) {
      const focused = document.activeElement === ci;
      const start = focused && typeof ci.selectionStart === 'number' ? ci.selectionStart : ci.value.length;
      const end = focused && typeof ci.selectionEnd === 'number' ? ci.selectionEnd : ci.value.length;
      const v = ci.value;
      const next = (v.slice(0, start) + text + v.slice(end)).slice(0, 120);
      ci.value = next;
      UI.commentDraft = next;
      const pos = Math.min(next.length, start + text.length);
      if (!isCoarse()) {
        try {
          ci.focus({ preventScroll: true });
          ci.setSelectionRange(pos, pos);
        } catch (e) {}
      }
      return;
    }
    const ta = UI.root && UI.root.querySelector('[data-vc-input]');
    if (!ta) return;
    const focused = document.activeElement === ta;
    const start = focused && typeof ta.selectionStart === 'number' ? ta.selectionStart : ta.value.length;
    const end = focused && typeof ta.selectionEnd === 'number' ? ta.selectionEnd : ta.value.length;
    const v = ta.value;
    ta.value = v.slice(0, start) + text + v.slice(end);
    const pos = start + text.length;
    if (UI.cid) setDraft(UI.cid, ta.value);
    syncInputBar(ta);
    if (!isCoarse()) {
      try {
        ta.focus({ preventScroll: true });
        ta.setSelectionRange(pos, pos);
      } catch (e) {}
    }
    autoGrow(ta);
  }
  function insertEmoji(emoji) {
    if (!emoji) return;
    UI.recentEmojis = [emoji].concat((UI.recentEmojis || []).filter(function (x) { return x !== emoji; })).slice(0, 24);
    insertTextAtCursor(emoji);
  }

  /* ---------------- 行为：朋友圈 / 资料 / 设置 ---------------- */
  function toggleLike(pid) {
    let p = null;
    for (let i = 0; i < DB.posts.length; i++) {
      if (DB.posts[i].id === pid) { p = DB.posts[i]; break; }
    }
    if (!p) return;
    p.liked = !p.liked;
    p.likes = Array.isArray(p.likes) ? p.likes.filter(function (x) { return x !== 'me'; }) : [];
    if (p.liked) p.likes.push('me');
    delete p.likeVia;
    UI.postMenu = '';
    saveSoon();
    paint();
  }
  function findPost(pid) {
    for (let i = 0; i < DB.posts.length; i++) {
      if (DB.posts[i].id === pid) return DB.posts[i];
    }
    return null;
  }
  function openCommentBox(pid, reply) {
    if (!findPost(pid)) return;
    if (UI.commentFor !== pid) {
      UI.commentDraft = '';
      UI.commentReply = null;
    }
    UI.commentFor = pid;
    if (reply && reply.cid) UI.commentReply = { cid: String(reply.cid) };
    UI.postMenu = '';
    UI.panel = '';
    UI.commentFocus = true;
    paint();
  }
  function commentPost(pid) {
    openCommentBox(pid);
  }
  function submitComment(pid) {
    const p = findPost(pid);
    if (!p || !UI.root) return;
    const inp = UI.root.querySelector('#vc-comment-input');
    const s = String(inp ? inp.value : (UI.commentDraft || '')).trim();
    if (!s) {
      UI.commentFocus = true;
      paint();
      return;
    }
    if (!Array.isArray(p.comments)) p.comments = [];
    const cmt = { id: uid('c'), cid: 'me', text: s.slice(0, 120), at: Date.now() };
    if (UI.commentReply && UI.commentReply.cid) cmt.replyTo = String(UI.commentReply.cid);
    p.comments.push(cmt);
    UI.commentFor = '';
    UI.commentReply = null;
    UI.commentDraft = '';
    UI.commentFocus = false;
    UI.panel = '';
    saveNow();
    try {
      if (H && H.social && typeof H.social.onMyVchatComment === 'function') H.social.onMyVchatComment(p, cmt);
    } catch (e) {}
    paint();
    safeToast('已评论');
  }
  function openPostPreview(pid, idx) {
    const p = findPost(pid);
    if (!p) return;
    const raws = (Array.isArray(p.imgs) ? p.imgs : []).filter(function (x) {
      return typeof x === 'string' && /^(data:image\/|mref:)/i.test(x);
    }).slice(0, 9);
    if (!raws.length) return;
    const at = Math.max(0, Math.min(raws.length - 1, Number(idx) || 0));
    const want = raws[at];
    Promise.all(raws.map(function (raw) { return resolveMediaRefAsync(raw); })).then(function (list) {
      if (!UI.root) return;
      const ok = [];
      let target = 0;
      let found = false;
      raws.forEach(function (raw, i) {
        if (!list[i]) return;
        if (!found && raw === want) { target = ok.length; found = true; }
        ok.push(list[i]);
      });
      if (!ok.length) return;
      UI.preview = ''; UI.previewList = []; UI.previewIdx = 0;
      UI.previewList = ok;
      UI.previewIdx = Math.max(0, Math.min(ok.length - 1, target));
      paint();
    });
  }
  function previewStep(step) {
    const list = UI.previewList || [];
    if (list.length < 2) return;
    const n = ((Number(UI.previewIdx) || 0) + step + list.length) % list.length;
    UI.previewIdx = n;
    paint();
  }
  function closePreview() {
    if (Date.now() - (UI.pvSwipedAt || 0) < 280) return;
    UI.preview = ''; UI.previewList = []; UI.previewIdx = 0;
    UI.previewList = [];
    UI.previewIdx = 0;
    paint();
  }
  function deletePost(pid) {
    askConfirm('删除动态', '删除这条朋友圈动态？删除后不能恢复。', '删除').then(function (yes) {
      if (!yes || !UI.root) return;
      DB.posts = DB.posts.filter(function (p) { return p.id !== pid; });
      UI.postMenu = '';
      saveNow();
      paint();
      safeToast('已删除');
    });
  }
  function syncComposeFromUi() {
    if (!UI.compose) UI.compose = blankCompose();
    const ta = UI.root && UI.root.querySelector('#vc-post-text');
    if (ta) UI.compose.text = String(ta.value || '');
    return UI.compose;
  }
  function composeDirty() {
    const c = syncComposeFromUi();
    return String(c.text || '').trim().length > 0 || (Array.isArray(c.imgs) && c.imgs.length > 0) || !!c.video;
  }
  function resetComposeUi() {
    UI.compose = blankCompose();
    UI.composeEmojiOpen = false;
    UI.sheet = '';
    UI.locQuery = '';
    UI.visPickType = '';
    UI.visPickIds = [];
    UI.camMode = 'chat';
  }
  function requestComposeCancel() {
    if (!composeDirty()) {
      resetComposeUi();
      UI.modal = null;
      paint();
      return;
    }
    UI.sheet = 'compose-cancel';
    paint();
  }
  function saveComposeDraft() {
    const c = syncComposeFromUi();
    const imgs = Array.isArray(c.imgs) ? c.imgs.slice(0, 9).map(function (s) { return vcHoldMedia(s, 'moment'); }) : [];
    DB.postDraft = {
      text: String(c.text || '').slice(0, 280),
      imgs: c.video ? [] : imgs,
      video: c.video ? vcHoldMedia(c.video, 'moment-video') : '',
      vposter: c.vposter ? vcHoldMedia(c.vposter, 'moment-video') : '',
      vdur: Number(c.vdur) || 0,
      loc: String(c.loc || '').replace(/\s+/g, ' ').trim().slice(0, 40),
      remind: Array.isArray(c.remind) ? c.remind.slice(0, 10) : [],
      vis: ['private', 'only', 'exclude'].indexOf(c.vis) >= 0 ? c.vis : 'public',
      visIds: Array.isArray(c.visIds) ? c.visIds.slice(0, 100) : [],
      at: Date.now()
    };
    resetComposeUi();
    UI.modal = null;
    saveNow();
    paint();
    safeToast('已保存到草稿');
  }
  function dropCompose() {
    resetComposeUi();
    UI.modal = null;
    paint();
  }
  function openDraft() {
    const d = DB.postDraft;
    if (!d) return;
    UI.compose = normCompose(d);
    UI.composeEmojiOpen = false;
    UI.locQuery = '';
    UI.visPickType = '';
    UI.visPickIds = [];
    openModal({ type: 'new-post' });
  }
  function newPost() {
    resetComposeUi();
    openModal({ type: 'new-post' });
  }
  function publishPost() {
    if (!UI.root) return;
    const ta = UI.root.querySelector('#vc-post-text');
    const comp = syncComposeFromUi();
    const text = String(ta ? ta.value : (comp.text || ''))
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim().slice(0, 280);
    const imgs = Array.isArray(comp.imgs) ? comp.imgs.slice(0, 9).map(function (s) { return vcHoldMedia(s, 'moment'); }) : [];
    const video = comp.video ? vcHoldMedia(comp.video, 'moment-video') : '';
    if (!text && !imgs.length && !video) {
      safeToast('写点什么或加张图片吧');
      if (ta) { try { ta.focus(); } catch (e) {} }
      return;
    }
    const from = UI.view;
    const post = { id: uid('p'), cid: 'me', text: text, imgs: video ? [] : imgs, at: Date.now(), likes: [], liked: false, comments: [] };
    if (video) {
      post.video = video;
      const vp = comp.vposter ? vcHoldMedia(comp.vposter, 'moment-video') : '';
      if (vp) post.vposter = vp;
      if (comp.vdur) post.vdur = Number(comp.vdur) || 0;
    }
    const loc = String(comp.loc || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (loc) post.loc = loc;
    const remind = Array.isArray(comp.remind) ? comp.remind.filter(function (id) { return !!findContact(id); }).slice(0, 10) : [];
    if (remind.length) post.remind = remind;
    const vis = ['private', 'only', 'exclude'].indexOf(comp.vis) >= 0 ? comp.vis : '';
    if (vis) {
      const visIds = (vis === 'only' || vis === 'exclude') && Array.isArray(comp.visIds)
        ? comp.visIds.filter(function (id) { return !!findContact(id); }).slice(0, 100) : [];
      if (vis === 'private' || visIds.length) {
        post.vis = vis;
        if (visIds.length) post.visIds = visIds;
      }
    }
    DB.posts.unshift(post);
    DB.postDraft = null;
    saveNow();
    try {
      if (H && H.social && typeof H.social.onMyVchatPost === 'function') H.social.onMyVchatPost(post);
    } catch (e) {}
    resetComposeUi();
    UI.modal = null;
    UI.momentSeenAt = postNewestAt();
    UI.newPosts = 0;
    if (UI.view === from) paint({ scrollBody: 0 });
    safeToast(remind.length ? '已发布，已提醒 ' + remind.length + ' 位朋友' : '已发布');
  }
  function openStatusPage() {
    if (!UI.root || UI.view === 'status') return;
    UI.statusBusy = false;
    UI.statusDraft = { id: '', label: '', text: '' };
    UI.stack.push(UI.view);
    UI.view = 'status';
    UI.navAnim = 'fade';
    UI.search = ''; UI.postMenu = ''; UI.panel = ''; UI.plusMenu = false; UI.sheet = ''; UI.preview = ''; UI.previewList = []; UI.previewIdx = 0; UI.modal = null;
    paint({ scrollBody: 0 });
  }
  function setStatusValue(id, label, caption) {
    if (!UI.root) return;
    let s = cleanStatusLabel(label);
    let cap = cleanStatusCaption(caption);
    let sid = s ? String(id || '').slice(0, 24) : '';
    if (!s && cap) { s = cleanStatusLabel(cap); sid = 'custom'; }
    if (!s) { cap = ''; sid = ''; }
    const oldStatus = DB.profile.status || '';
    const oldCaption = DB.profile.statusCaption || '';
    const changed = s !== oldStatus || cap !== oldCaption || (!s && !!oldStatus);
    DB.profile.status = s;
    DB.profile.statusId = s ? sid : '';
    DB.profile.statusCaption = s ? cap : '';
    if (!Array.isArray(DB.statusLog)) DB.statusLog = [];
    const at = Date.now();
    if (changed) {
      DB.statusLog.forEach(function (x) {
        if (x && String(x.cid || '') === 'me') {
          const u = Number(x.until) || 0;
          if (u > at) x.until = at;
        }
      });
    }
    if (s && changed) {
      const rec = {
        id: uid('vs'), cid: 'me', text: s, statusId: DB.profile.statusId,
        at: at, until: at + 24 * 3600e3
      };
      if (cap) {
        rec.caption = cap;
        if (!Array.isArray(DB.posts)) DB.posts = [];
        const post = {
          id: uid('p'), cid: 'me', text: cap, imgs: [], at: at,
          likes: [], liked: false, comments: []
        };
        if (DB.profile.statusId && DB.profile.statusId !== 'custom') {
          post.statusId = DB.profile.statusId;
          if (s) post.statusText = s;
        }
        DB.posts.unshift(post);
        rec.postId = post.id;
        UI.momentSeenAt = Math.max(Number(UI.momentSeenAt) || 0, at);
        try {
          if (H && H.social && typeof H.social.onMyVchatPost === 'function') H.social.onMyVchatPost(post);
        } catch (e) {}
      }
      DB.statusLog.push(rec);
      if (DB.statusLog.length > 200) DB.statusLog.splice(0, DB.statusLog.length - 200);
    }
    saveNow();
    UI.statusDraft = null;
    let prev = UI.tab || 'me';
    if (UI.view === 'status') prev = UI.stack.pop() || prev;
    else prev = UI.view || prev;
    UI.view = prev;
    UI.navAnim = '';
    if (['chats', 'contacts', 'moments', 'me'].indexOf(UI.view) >= 0) UI.tab = UI.view;
    UI.search = ''; UI.postMenu = ''; UI.panel = ''; UI.sheet = ''; UI.preview = ''; UI.previewList = []; UI.previewIdx = 0; UI.plusMenu = false; UI.modal = null;
    UI.voiceMode = false; UI.expandStack = ''; UI.holdStart = 0; UI.holdEl = null;
    if (UI.view !== 'author') UI.authorCid = '';
    paint({ scrollBody: 0 });
    safeToast(s ? (changed && cap ? '状态已发表，并同步到朋友圈' : '状态已更新') : '已清除状态');
  }
  function publishStatus() {
    if (!UI.root) return;
    const d = syncStatusDraftFromUi();
    let label = cleanStatusLabel(d.label);
    let id = String(d.id || '');
    const cap = cleanStatusCaption(d.text);
    if (!label && !cap) {
      safeToast('先选个状态或写点什么吧');
      const ta = UI.root.querySelector('#vc-status-text');
      if (ta) { try { ta.focus(); } catch (e) {} }
      return;
    }
    if (!label) { label = cleanStatusLabel(cap); id = 'custom'; }
    else if (!id) id = 'custom';
    setStatusValue(id, label, cap);
  }
  function askConfirm(title, text, okLabel) {
    if (typeof H.confirm === 'function') return H.confirm(title, text, okLabel);
    return Promise.resolve(window.confirm ? window.confirm(title + '\n\n' + text) : false);
  }
  function setDraft(cid, val) {
    if (!cid || !DB) return;
    const v = String(val == null ? '' : val).slice(0, 2000);
    if (v.trim()) {
      UI.draft[cid] = v;
      if (!DB.drafts || typeof DB.drafts !== 'object') DB.drafts = {};
      DB.drafts[cid] = v;
    } else {
      delete UI.draft[cid];
      if (DB.drafts && typeof DB.drafts === 'object') delete DB.drafts[cid];
    }
    saveSoon();
  }
  function clearAllChats() {
    askConfirm('清空全部聊天记录', '所有联系人的聊天消息都会删掉，联系人仍跟随桌面通讯录。这个操作不能撤销。', '清空').then(function (yes) {
      if (!yes || !UI.root) return;
      DB.chats = {};
      DB.unread = {};
      DB.pending = {};
      DB.drafts = {};
      UI.draft = {};
      UI.pending = {};
      UI.timers.forEach(function (t) { clearTimeout(t); });
      UI.timers = [];
      saveNow();
      paint({ scrollBody: 0 });
      safeToast('已清空聊天记录');
    });
  }
  function resetVchat() {
    askConfirm('重置 vchat', '会清空 vchat 里的聊天记录、动态、亲属卡、扣款凭证与个人资料，恢复默认设置；联系人和头像仍跟随桌面通讯录。', '重置').then(function (yes) {
      if (!yes || !UI.root) return;
      DB = blankState();
      DB.pending = {};
      DB.drafts = {};
      UI.draft = {};
      UI.pending = {};
      UI.timers.forEach(function (t) { clearTimeout(t); });
      UI.timers = [];
      UI.stack = [];
      UI.tab = 'chats';
      UI.view = 'chats';
      UI.cid = '';
      UI.modal = null;
      clearTransient();
      saveNow();
      paint({ scrollBody: 0 });
      safeToast('已重置 vchat');
    });
  }
  function openModal(m) {
    UI.modal = m;
    UI.panel = '';
    UI.plusMenu = false;
    UI.sheet = '';
    UI.postMenu = '';
    paint();
    focusModal();
  }
  function openCardMessage(mid) {
    if (!UI.cid) return;
    const msgs = DB.chats[UI.cid] || [];
    let m = null;
    for (let i = 0; i < msgs.length; i++) if (msgs[i].id === mid) { m = msgs[i]; break; }
    if (!m) return;
    if (m.kind === 'packet') {
      const revealed = m.from === 'me' ? true : !!(m.packet && m.packet.opened);
      openModal({ type: 'packet-open', cid: UI.cid, mid: mid, revealed: revealed });
    } else if (m.kind === 'transfer') {
      openModal({ type: 'transfer-detail', cid: UI.cid, mid: mid });
    } else if (m.kind === 'gift') {
      openModal({ type: 'gift-detail', cid: UI.cid, mid: mid });
    } else if (m.kind === 'file') {
      openModal({ type: 'file-detail', cid: UI.cid, mid: mid });
    } else if (m.kind === 'family') {
      openSub('cards');
    }
  }
  function openGiftShop(cid) {
    if (!H || typeof H.openApp !== 'function') { safeToast('当前版本打不开商城'); return; }
    if (typeof H.appInstalled === 'function' && !H.appInstalled('gift')) { safeToast('商城应用已卸载，请到应用中心重新下载'); return; }
    const id = String(cid || UI.cid || '');
    saveNow();
    H._giftShopTarget = { cid: id, from: 'vchat', at: Date.now() };
    teardown();
    H.openApp('gift');
  }
  function flushGiftReplies() {
    if (!DB || !DB.chats) return;
    let changed = false;
    Object.keys(DB.chats).forEach(function (cid) {
      if (!findContact(cid)) return;
      const arr = DB.chats[cid];
      if (!Array.isArray(arr)) return;
      for (let i = arr.length - 1; i >= 0; i--) {
        const m = arr[i];
        if (!m || m.kind !== 'gift' || m.from !== 'me' || !m.gift || !m.gift.needReply) continue;
        delete m.gift.needReply;
        changed = true;
        if (chatPermCan('reply', 'vchat', cid)) scheduleReply(cid);
        break;
      }
    });
    if (changed) saveSoon();
  }
  function openPacketModal(mid) {
    const cid = UI.modal && UI.modal.cid || UI.cid;
    const msgs = DB.chats[cid] || [];
    let m = null;
    for (let i = 0; i < msgs.length; i++) if (msgs[i].id === mid) { m = msgs[i]; break; }
    if (!m || m.kind !== 'packet') return;
    if (!m.packet.opened && m.from === 'them') {
      m.packet.opened = true;
      m.packet.openedAt = Date.now();
      m.packet.openedBy = 'me';
      saveNow();
      if (UI.modal) UI.modal.revealed = true;
      else UI.modal = { type: 'packet-open', cid: cid, mid: mid, revealed: true };
      paint();
      return;
    }
    if (UI.modal) UI.modal.revealed = true;
    paint();
  }

  /* ---------------- 行为：亲属卡操作 ---------------- */
  function unbindCard(cid) {
    const c = findContact(cid);
    if (!c) return;
    askConfirm('解绑亲属卡', '解绑后「' + c.name + '」不能再使用这张亲属卡发红包，已有扣款凭证保留。', '解绑').then(function (yes) {
      if (!yes || !UI.root) return;
      delete DB.cards[cid];
      saveNow();
      paint();
      safeToast('已解绑亲属卡');
    });
  }

  /* ---------------- 事件 ---------------- */
  function submitPacket() {
    if (!UI.modal) return;
    const cid = UI.modal.cid || UI.cid;
    const amtEl = UI.root.querySelector('#vc-packet-amount');
    const bEl = UI.root.querySelector('#vc-packet-bless');
    const amt = parseYuan(amtEl && amtEl.value);
    if (!cid || !findContact(cid) || !(amt > 0)) {
      safeToast('请输入正确的红包金额');
      if (amtEl) { try { amtEl.focus(); } catch (e) {} }
      return;
    }
    if (amt > 200000) { safeToast('单个红包金额过大'); return; }
    const bless = String(bEl && bEl.value || '').trim().slice(0, 30) || '恭喜发财';
    UI.modal = null;
    sendPacket(cid, amt, bless);
    paint({ scrollBottom: true, focusInput: true });
    safeToast('红包已发出');
  }
  function submitTransfer() {
    if (!UI.modal) return;
    const cid = UI.modal.cid || UI.cid;
    const amtEl = UI.root.querySelector('#vc-transfer-amount');
    const nEl = UI.root.querySelector('#vc-transfer-note');
    const amt = parseYuan(amtEl && amtEl.value);
    if (!cid || !findContact(cid) || !(amt > 0)) {
      safeToast('请输入正确的转账金额');
      if (amtEl) { try { amtEl.focus(); } catch (e) {} }
      return;
    }
    if (amt > 200000) { safeToast('单笔转账金额过大'); return; }
    const note = String(nEl && nEl.value || '').trim().slice(0, 40);
    UI.modal = null;
    sendTransfer(cid, amt, note);
    paint({ scrollBottom: true, focusInput: true });
    safeToast('转账已发出');
  }
  function submitFamily() {
    if (!UI.modal) return;
    const cidEl = UI.root.querySelector('#vc-family-cid');
    const limEl = UI.root.querySelector('#vc-family-limit');
    const cid = String(cidEl && cidEl.value || UI.modal.cid || '');
    const lim = parseYuan(limEl && limEl.value);
    if (!cid || !findContact(cid)) { safeToast('请选择联系人'); return; }
    if (!(lim > 0)) {
      safeToast('请输入正确的额度');
      if (limEl) { try { limEl.focus(); } catch (e) {} }
      return;
    }
    if (lim > 1000000) { safeToast('额度不能超过 1,000,000'); return; }
    UI.modal = null;
    sendFamilyCard(cid, lim);
    if (UI.view === 'chat' && UI.cid === cid) paint({ scrollBottom: true, focusInput: true });
    else paint();
    safeToast('亲属卡已赠送');
  }
  function submitSpend() {
    if (!UI.modal) return;
    const cid = UI.modal.cid;
    const amtEl = UI.root.querySelector('#vc-spend-amount');
    const bEl = UI.root.querySelector('#vc-spend-bless');
    const amt = parseYuan(amtEl && amtEl.value);
    const card = DB.cards && DB.cards[cid];
    if (!card || card.state !== 'active') { safeToast('亲属卡还未生效'); return; }
    if (!(amt > 0)) {
      safeToast('请输入正确的红包金额');
      if (amtEl) { try { amtEl.focus(); } catch (e) {} }
      return;
    }
    if (amt > cardRemaining(card) + 1e-9) {
      safeToast('超出亲属卡可用额度');
      if (amtEl) { try { amtEl.focus(); } catch (e) {} }
      return;
    }
    const bless = String(bEl && bEl.value || '').trim().slice(0, 30) || pick(BLESSINGS);
    const m = sendContactCardPacket(cid, amt, bless);
    UI.modal = null;
    paint();
    safeToast(m ? '已用亲属卡发出红包' : '发送失败');
  }

  function contactRecordExists(cid) {
    try {
      const C = window.Y && window.Y.contacts;
      if (C && typeof C.get === 'function') return !!C.get(cid);
    } catch (e) {}
    return !!findContact(cid);
  }
  function onContactsChanged() {
    if (!UI.root || H.current !== 'vchat') return;
    refreshContacts();
    if (UI.view === 'chat' && !findContact(UI.cid)) {
      UI.stack = [];
      UI.view = 'chats';
      UI.tab = 'chats';
      UI.cid = '';
    }
    if (UI.view === 'author' && UI.authorCid !== 'me' && !findContact(UI.authorCid)) {
      UI.stack = [];
      UI.view = 'moments';
      UI.tab = 'moments';
      UI.authorCid = '';
    }
    if (DB) {
      let changed = false;
      Object.keys(DB.chats || {}).forEach(function (k) {
        if (!contactRecordExists(k)) { delete DB.chats[k]; changed = true; }
      });
      Object.keys(DB.unread || {}).forEach(function (k) {
        if (!contactRecordExists(k)) { delete DB.unread[k]; changed = true; }
      });
      Object.keys(DB.cards || {}).forEach(function (k) {
        if (!contactRecordExists(k)) { delete DB.cards[k]; changed = true; }
      });
      if (DB.look && DB.look.chatBgBy) {
        Object.keys(DB.look.chatBgBy).forEach(function (k) {
          if (!contactRecordExists(k)) { delete DB.look.chatBgBy[k]; changed = true; }
        });
      }
      if (Array.isArray(DB.paySlips)) {
        const before = DB.paySlips.length;
        DB.paySlips = DB.paySlips.filter(function (s) { return contactRecordExists(s.cid); });
        if (DB.paySlips.length !== before) {
          changed = true;
          DB.payUnread = Math.min(Number(DB.payUnread) || 0, DB.paySlips.length);
        }
      }
      if (Array.isArray(DB.posts)) {
        const beforePosts = DB.posts.length;
        DB.posts = DB.posts.filter(function (p) {
          return p && (p.cid === 'me' || contactRecordExists(p.cid));
        });
        if (DB.posts.length !== beforePosts) changed = true;
        DB.posts.forEach(function (p) {
          if (!p) return;
          if (Array.isArray(p.likes)) {
            const before = p.likes.length;
            p.likes = p.likes.filter(function (x) { return x === 'me' || contactRecordExists(x); });
            if (p.likes.length !== before) changed = true;
          }
          if (Array.isArray(p.comments)) {
            const beforeC = p.comments.length;
            p.comments = p.comments.filter(function (c) { return c && (c.cid === 'me' || contactRecordExists(c.cid)); });
            if (p.comments.length !== beforeC) changed = true;
          }
        });
      }
      if (changed) saveSoon();
    }
    paint();
  }
  function onIdentityChanged() {
    if (!UI.root || H.current !== 'vchat') { refreshContacts(); return; }
    refreshContacts();
    if (syncIdentityProfile()) saveSoon();
    refreshContacts();
    paint();
  }

  function jumpToLetter(letter) {
    if (!UI.root) return;
    const scroller = UI.root.querySelector('[data-vc-contacts-scroll]');
    const target = UI.root.querySelector('[data-group-letter="' + letter + '"]');
    if (!scroller || !target) return;
    const top = target.offsetTop - scroller.offsetTop;
    try { scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); }
    catch (e) { scroller.scrollTop = Math.max(0, top); }
  }

  function copyEmoji(emoji) {
    if (!emoji) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(emoji).then(function () { safeToast('已复制 ' + emoji); }, function () { safeToast('已复制 ' + emoji); });
      } else safeToast('已复制 ' + emoji);
    } catch (e) { safeToast('已复制 ' + emoji); }
  }

  /* 消息长按菜单 / 多选 / 撤回 / 删除 */
  function vcFindMsgById(id) {
    if (!DB || !DB.chats || !UI.cid || !id) return null;
    const arr = DB.chats[UI.cid] || [];
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i] && arr[i].id === id) return arr[i];
    }
    return null;
  }
  function vcStartSelect(startEl) {
    const md = H.msgActions;
    if (!md || !md.startSelect || !UI.root || !UI.cid) return;
    if (UI.selectCtl) { const old = UI.selectCtl; UI.selectCtl = null; old.stop(); }
    const box = UI.root.querySelector('[data-vc-msgs]');
    if (!box) return;
    const ctl = md.startSelect(box, {
      itemSelector: '.vc-msg[data-mid]',
      onForward: function (els) {
        const picked = [];
        els.forEach(function (el) {
          const m = vcFindMsgById(el.getAttribute('data-mid'));
          if (m && m.kind !== 'sys' && !m.recalled) picked.push(m);
        });
        if (!picked.length) return;
        if (md.pickForward) md.pickForward(picked, 'vchat');
        else {
          let ok = 0;
          picked.forEach(function (p) { if (H.forwardToChat && H.forwardToChat(p, 'vchat')) ok++; });
          safeToast(ok ? '已转发到聊天' : '这些内容转发不了');
        }
      },
      onFav: function (els) {
        const arr = DB && DB.chats ? DB.chats[UI.cid] || [] : [];
        const now = Date.now();
        els.forEach(function (el) {
          const mid = el.getAttribute('data-mid');
          for (let i = 0; i < arr.length; i++) {
            if (arr[i] && arr[i].id === mid) { arr[i].fav = now; break; }
          }
        });
        saveNow();
        paint();
        safeToast('已收藏');
      },
      onDelete: function (els) {
        const ids = {};
        els.forEach(function (el) {
          const mid = el.getAttribute('data-mid');
          if (mid) ids[mid] = 1;
        });
        if (DB && DB.chats && DB.chats[UI.cid]) {
          DB.chats[UI.cid] = (DB.chats[UI.cid] || []).filter(function (x) { return !x || !ids[x.id]; });
        }
        saveNow();
        paint();
        safeToast('已删除');
      },
      onExit: function () { if (UI.selectCtl === ctl) UI.selectCtl = null; }
    });
    if (!ctl) return;
    UI.selectCtl = ctl;
    ctl.start(startEl || null);
  }
  function vcOpenMsgMenu(el, x, y) {
    const md = H.msgActions;
    if (!md || !md.open) return;
    const m = vcFindMsgById(el.getAttribute('data-mid'));
    if (!m || m.kind === 'sys' || m.recalled) return;
    const mine = m.from === 'me';
    const c = findContact(UI.cid);
    const text = vcMsgPreview(m);
    const items = [];
    if (text) {
      items.push({ key: 'copy', icon: '⧉', label: '复制', onClick: function () { md.copy(text); } });
      items.push({
        key: 'quote', icon: '❝', label: '引用',
        onClick: function () {
          UI.quote = { from: mine ? 'me' : 'them', who: mine ? '我' : ((c && c.name) || '对方'), text: text.slice(0, 90) };
          if (m.kind === 'img' && m.img) { UI.quote.kind = 'img'; UI.quote.img = m.img; }
          paint({ scrollBottom: true, focusInput: true });
        }
      });
    }
    if (m.kind === 'text' && md.voiceAvailable && md.voiceAvailable(mine, m.text || '')) {
      items.push({ key: 'speak', icon: '♪', label: '朗读', onClick: function () { md.speak(m.text || '', UI.cid); } });
    }
    if (m.kind === 'img' && m.img) {
      items.push({ key: 'album', icon: '▣', label: '存相册', onClick: function () { md.saveToAlbum(m.img, m.text || '聊天图片'); } });
    }
    items.push({ key: 'select', icon: '☰', label: '多选', onClick: function () { vcStartSelect(el); } });
    if (mine) {
      items.push({
        key: 'recall', icon: '↺', label: '撤回', danger: true,
        onClick: function () {
          m.recalled = 1;
          m.recalledAt = Date.now();
          saveNow();
          paint();
          safeToast('已撤回');
        }
      });
    }
    items.push({
      key: 'del', icon: '⌫', label: '删除', danger: true,
      onClick: function () {
        const go = function () {
          if (DB && DB.chats && DB.chats[UI.cid]) {
            DB.chats[UI.cid] = (DB.chats[UI.cid] || []).filter(function (x) { return x !== m && (!x || x.id !== m.id); });
          }
          saveNow();
          paint();
          safeToast('已删除');
        };
        if (typeof askConfirm === 'function') {
          askConfirm('删除消息', '删除这条消息？', '删除').then(function (ok) { if (ok) go(); });
        } else if (H.util && typeof H.util.confirm === 'function') {
          H.util.confirm('删除消息', '删除这条消息？', '删除').then(function (ok) { if (ok) go(); });
        } else if (window.confirm && window.confirm('删除这条消息？')) go();
      }
    });
    const bubble = el.querySelector('.vc-bubble, .vc-card, .vc-bubble-img, .vc-emoji-big, .vc-dice-msg') || el.querySelector('.vc-msg-body') || el;
    md.open(bubble, items, { x: x, y: y, variant: 'wechat' });
  }

  function onClick(e) {
    if (!UI.root) return;
    const t = e.target;
    /* 微信式拍一拍：双击聊天里任意头像 */
    if (UI.view === 'chat' && UI.cid && t && t.closest) {
      const ava = t.closest('.vc-msg .vc-ava');
      if (ava) {
        const row = ava.closest('.vc-msg');
        const mid = row ? (row.getAttribute('data-mid') || '') : '';
        const now = Date.now();
        if (UI.lastAvaTap && UI.lastAvaTap.mid === mid && (now - UI.lastAvaTap.at) < 420) {
          UI.lastAvaTap = null;
          UI.panel = '';
          sendPoke(UI.cid);
          return;
        }
        UI.lastAvaTap = { mid: mid, at: now };
      }
    }
    if (UI.panel && t && t.closest && !t.closest('.vc-inputbar') && !t.closest('.vc-panel') && !t.closest('.vc-comment-bar')) {
      UI.panel = '';
      paint({ scrollBottom: true });
    }
    if (UI.postMenu && t && t.closest && !t.closest('.vc-post-pop') && !t.closest('.vc-post-more')) {
      UI.postMenu = '';
      const pop = UI.root.querySelector('.vc-post-pop');
      if (pop) pop.remove();
      const mb = UI.root.querySelector('.vc-post-more.on');
      if (mb) { mb.classList.remove('on'); mb.setAttribute('aria-expanded', 'false'); }
    }
    if (UI.commentFor && t && t.closest && !t.closest('.vc-comment-bar') && !t.closest('.vc-comment-emoji-panel') && !t.closest('[data-vc="post-comment"]') && !t.closest('[data-vc="reply-comment"]')) {
      UI.commentFor = '';
      UI.commentReply = null;
      UI.commentDraft = '';
      UI.commentFocus = false;
      UI.panel = '';
      const cb = UI.root.querySelector('.vc-comment-bar');
      if (cb) cb.remove();
      const cp = UI.root.querySelector('.vc-comment-emoji-panel');
      if (cp) cp.remove();
    }
    /* 朋友圈 / 作者页里的聊天截图卡：点开放大（独立 lightbox，多张可切换） */
    if (t && t.closest && t.closest('[data-shotview]')) {
      const svCard = t.closest('[data-shotview]');
      const svHost = svCard.closest('[data-pid]');
      const svPid = svHost ? svHost.getAttribute('data-pid') : '';
      const svPost = svPid && DB ? (DB.posts || []).filter(function (x) { return x && x.id === svPid; })[0] : null;
      const svList = svPost ? postShotsOf(svPost) : [];
      const svIdx = Number(String(svCard.getAttribute('data-shotview') || '').split('|')[1]) || 0;
      if (svList.length && H && typeof H.openShotViewer === 'function' && H.openShotViewer(svList, svIdx, svPost ? svPost.cid : '')) return;
    }
    const el = t && t.closest ? t.closest('[data-vc]') : null;
    if (!el) return;
    const act = el.getAttribute('data-vc');
    switch (act) {
      case 'load-more-msgs':
        vcLoadOlder();
        return;
      case 'exit':
        if (typeof H.closePanel === 'function') H.closePanel();
        return;
      case 'back':
        goBack();
        return;
      case 'tab': {
        const tab = el.getAttribute('data-tab');
        if (tab && ['chats', 'contacts', 'moments', 'me'].indexOf(tab) >= 0) {
          enterTab(tab);
          paint({ scrollBody: 0 });
        }
        return;
      }
      case 'open-chat':
        openChat(el.getAttribute('data-cid'), el.getAttribute('data-from'));
        return;
      case 'open-author':
        if (POV) { safeToast('请到桌面 vchat 里查看朋友圈与状态'); return; }
        openAuthor(el.getAttribute('data-cid'));
        return;
      case 'open-status': {
        const cid = el.getAttribute('data-cid') || UI.cid || '';
        if (!cid) return;
        UI.statusCid = cid;
        UI.statusSid = el.getAttribute('data-sid') || '';
        UI.sheet = 'status';
        UI.postMenu = ''; UI.plusMenu = false;
        paint();
        return;
      }
      case 'author-tab': {
        UI.authorTab = el.getAttribute('data-tab') === 'status' ? 'status' : 'posts';
        paint({ scrollBody: 0 });
        return;
      }
      case 'go': {
        const go = el.getAttribute('data-go');
        if (!go) return;
        const title = el.getAttribute('data-title') || '';
        UI.plusMenu = false;
        if (go === 'moments') {
          enterTab('moments');
          paint({ scrollBody: 0 });
          return;
        }
        openSub(go, title);
        return;
      }
      case 'open-slip':
        openSlip(el.getAttribute('data-sid'));
        return;
      case 'jump':
        jumpToLetter(el.getAttribute('data-letter'));
        return;
      case 'toggle-plus-menu':
        UI.plusMenu = !UI.plusMenu;
        paint();
        return;
      case 'close-plus-menu':
        UI.plusMenu = false;
        paint();
        return;
      case 'menu-contacts':
        UI.plusMenu = false;
        enterTab('contacts');
        paint({ scrollBody: 0 });
        return;
      case 'menu-post':
        UI.plusMenu = false;
        newPost();
        return;
      case 'menu-status':
        UI.plusMenu = false;
        openStatusPage();
        return;
      case 'open-chat-search':
        UI.chatSearch = true;
        UI.search = '';
        UI.plusMenu = false;
        paint({ scrollBody: 0 });
        {
          const si = UI.root.querySelector('[data-vc-search]');
          if (si) { try { si.focus(); } catch (err) {} }
        }
        return;
      case 'close-chat-search':
        UI.chatSearch = false;
        UI.search = '';
        paint({ scrollBody: 0 });
        return;
      case 'contacts-info':
        safeToast('联系人跟随桌面通讯录，请到桌面通讯录添加或修改');
        return;
      case 'chat-more':
        UI.sheet = 'chat';
        syncSheet();
        return;
      case 'msg-jump': {
        const mid = el.getAttribute('data-mid') || '';
        UI.sheet = '';
        paint({ scrollBottom: false });
        setTimeout(function () {
          if (!UI.root) return;
          let target = null;
          try { target = UI.root.querySelector('.vc-msg[data-mid="' + String(mid).replace(/"/g, '\\"') + '"]'); } catch (e) { target = null; }
          if (!target) return;
          try { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { try { target.scrollIntoView(); } catch (e2) {} }
          target.classList.remove('vc-msg-hit-flash');
          void target.offsetWidth;
          target.classList.add('vc-msg-hit-flash');
          setTimeout(function () { if (target) target.classList.remove('vc-msg-hit-flash'); }, 1800);
        }, 60);
        return;
      }
      case 'sheet-mask':
        if (t === el) { UI.sheet = ''; syncSheet(); }
        return;
      case 'close-sheet':
        UI.sheet = '';
        syncSheet();
        return;
      case 'sheet-act':
        if (el.getAttribute('data-act') === 'msg-search') {
          UI.sheet = 'msg-search';
          UI.msgSearch = '';
          paint();
          return;
        }
        if (el.getAttribute('data-act') === 'open-author') {
          UI.sheet = '';
          if (POV) { paint(); safeToast('请到桌面 vchat 里查看朋友圈与状态'); return; }
          openAuthor(UI.cid);
          return;
        }
        if (el.getAttribute('data-act') === 'edit-contact') {
          UI.sheet = '';
          if (POV) { paint(); safeToast('请到桌面 vchat 里修改账号资料'); return; }
          const ec = findContact(UI.cid);
          let saved = '';
          try { const CA = window.Y && window.Y.contacts; if (CA && CA.accountNick) saved = CA.accountNick(UI.cid, 'vchat') || ''; } catch (e) {}
          openModal({ type: 'contact-edit', cid: UI.cid, name: saved || (ec ? ec.name : '') });
          return;
        }
        if (el.getAttribute('data-act') === 'family') {
          UI.sheet = '';
          if (POV) { paint(); safeToast('请到桌面 vchat 里使用亲属卡'); return; }
          openModal({ type: 'family', cid: UI.cid, limit: '3000.00' });
          return;
        }
        if (el.getAttribute('data-act') === 'chat-bg') {
          UI.sheet = 'chatbg';
          paint();
          return;
        }
        if (el.getAttribute('data-act') === 'chat-bg-pick') {
          UI.sheet = '';
          UI.bgScope = 'chat';
          paint();
          pickFile('[data-vc-chatbg]');
          return;
        }
        if (el.getAttribute('data-act') === 'chat-bg-clear') {
          UI.sheet = '';
          if (DB.look && DB.look.chatBgBy && UI.cid) delete DB.look.chatBgBy[UI.cid];
          saveNow();
          paint();
          safeToast('已恢复默认聊天背景');
          return;
        }
        if (el.getAttribute('data-act') === 'clear-chat') {
          UI.sheet = '';
          paint({ scrollBottom: true });
          const cid = UI.cid;
          const c = findContact(cid);
          askConfirm('清空聊天记录', '和「' + (c ? c.name : '这位联系人') + '」的聊天消息会全部删除。', '清空').then(function (yes) {
            if (!yes || !UI.root) return;
            DB.chats[cid] = [];
            delete DB.unread[cid];
            if (DB.drafts) delete DB.drafts[cid];
            UI.draft[cid] = '';
            saveNow();
            paint({ scrollBottom: true, scrollBody: 0 });
            safeToast('聊天记录已清空');
          });
        }
        return;
      case 'toggle-emoji': {
        const wasPaint = UI.voiceMode || UI.plusMenu;
        if (UI.panel === 'emoji') {
          UI.panel = '';
          if (wasPaint || !syncChatPanelDom({ scrollBottom: true, focusInput: true })) {
            paint({ scrollBottom: true, focusInput: true });
          }
        } else {
          if (UI.voiceMode) UI.voiceMode = false;
          UI.plusMenu = false;
          UI.panel = 'emoji';
          epOpen('emoji');
          if (wasPaint || !syncChatPanelDom({ scrollBottom: true, focusInput: !isCoarse(), blurInput: isCoarse() })) {
            paint({ scrollBottom: true, focusInput: !isCoarse() });
            if (isCoarse()) {
              const inp = UI.root.querySelector('[data-vc-input]');
              if (inp) { try { inp.blur(); } catch (err) {} }
            }
          }
        }
        return;
      }
      case 'comment-toggle-emoji': {
        if (!UI.commentFor) return;
        if (UI.panel === 'emoji') {
          UI.panel = '';
          UI.commentFocus = true;
          if (!syncCommentEmojiDom({ focusInput: true })) paint();
        } else {
          UI.panel = 'emoji';
          UI.commentFocus = false;
          epOpen('emoji');
          if (!syncCommentEmojiDom()) paint();
          if (isCoarse()) {
            const ci = UI.root.querySelector('#vc-comment-input');
            if (ci) { try { ci.blur(); } catch (err) {} }
          }
        }
        return;
      }
      case 'ep-tab': {
        const tab = el.getAttribute('data-tab') || 'emoji';
        const s = epS();
        if (tab === s.tab && EP_TABS.indexOf(tab) >= 0) return;
        s.tab = EP_TABS.indexOf(tab) >= 0 ? tab : 'emoji';
        s.group = 'all';
        if (!refreshEmojiPanelDom()) paint({ scrollBottom: true });
        return;
      }
      case 'ep-src': {
        const s = epS();
        const nextSrc = el.getAttribute('data-src') || 'all';
        if (nextSrc === s.src) return;
        s.src = nextSrc;
        s.group = 'all';
        if (!refreshEmojiPanelDom()) paint({ scrollBottom: true });
        return;
      }
      case 'ep-group': {
        const s = epS();
        const nextGroup = el.getAttribute('data-g') || 'all';
        if (nextGroup === s.group) return;
        s.group = nextGroup;
        if (!refreshEmojiPanelDom()) paint({ scrollBottom: true });
        return;
      }
      case 'ep-emoji':
        insertEmoji(el.getAttribute('data-emoji'));
        return;
      case 'ep-text':
      case 'ep-send': {
        const s = epS();
        const it = s.flat && s.flat[Number(el.getAttribute('data-i'))];
        if (it) epSendItem(it, s.tab);
        return;
      }
      case 'toggle-plus': {
        const wasMenu = UI.plusMenu;
        UI.panel = UI.panel === 'plus' ? '' : 'plus';
        if (UI.panel === 'plus') { UI.plusPage = 0; }
        UI.plusMenu = false;
        if (wasMenu || !syncChatPanelDom({ scrollBottom: true, blurInput: isCoarse() })) {
          paint({ scrollBottom: true });
          if (UI.panel === 'plus' && isCoarse()) {
            const inp = UI.root.querySelector('[data-vc-input]');
            if (inp) { try { inp.blur(); } catch (err) {} }
          }
        }
        return;
      }
      case 'emoji':
        insertEmoji(el.getAttribute('data-emoji'));
        return;
      case 'panel-emoji':
        UI.panel = 'emoji';
        UI.voiceMode = false;
        epOpen('emoji');
        paint({ scrollBottom: true });
        return;
      case 'pick-img':
        pickFile('[data-vc-file]');
        return;
      case 'pick-file':
        pickFile('[data-vc-file-doc]');
        return;
      case 'plus-page': {
        const n = Math.max(0, Number(el.getAttribute('data-page')) || 0);
        UI.plusPage = n;
        const pager = UI.root.querySelector('.vc-plus-pager');
        if (pager) {
          const w = pager.clientWidth || 1;
          try { pager.scrollTo({ left: n * w, behavior: 'smooth' }); }
          catch (err) { pager.scrollLeft = n * w; }
          UI.root.querySelectorAll('.vc-plus-dot').forEach(function (d) {
            const on = Number(d.getAttribute('data-page')) === n;
            d.classList.toggle('on', on);
            d.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
        }
        return;
      }
      case 'open-call': {
        const callCid = UI.cid;
        UI.panel = '';
        UI.sheet = '';
        paint();
        if (window.YanioChatCall && typeof window.YanioChatCall.choose === 'function') {
          window.YanioChatCall.choose(null, { app: 'vchat', cid: callCid, name: contactName(callCid) });
        } else {
          UI.sheet = 'call';
          paint();
        }
        return;
      }
      case 'open-fav':
        if (POV) { UI.panel = ''; UI.plusMenu = false; paint(); safeToast('请到桌面 vchat 里使用收藏'); return; }
        UI.panel = '';
        UI.favItems = vcCollectFavorites();
        UI.favQuery = '';
        UI.favShown = [];
        UI.sheet = 'fav';
        paint();
        return;
      case 'start-call': {
        const modeAttr = el.getAttribute('data-mode') || 'voice';
        const mode = modeAttr === 'video' ? 'video' : 'voice';
        const callCid = UI.cid;
        UI.panel = '';
        UI.sheet = '';
        paint();
        if (window.YanioChatCall && typeof window.YanioChatCall.start === 'function') {
          window.YanioChatCall.start({ app: 'vchat', cid: callCid, name: contactName(callCid), mode: mode, hang: modeAttr === 'hang' });
        } else safeToast('通话功能还没准备好');
        return;
      }
      case 'fav-send': {
        const fi = Number(el.getAttribute('data-i'));
        const item = (UI.favShown || [])[fi];
        if (!item) return;
        vcSendFavorite(item);
        return;
      }
      case 'toggle-voice':
        if (UI.voiceMode) vcFinishHold(false);
        UI.voiceMode = !UI.voiceMode;
        UI.panel = '';
        paint({ scrollBottom: true });
        if (!UI.voiceMode && !isCoarse()) {
          const inp = UI.root.querySelector('[data-vc-input]');
          if (inp) { try { inp.focus({ preventScroll: true }); } catch (err) {} }
        }
        return;
      case 'expand-stack':
        UI.expandStack = el.getAttribute('data-key') || '';
        paint();
        return;
      case 'fold-stack':
        UI.expandStack = '';
        paint();
        return;
      case 'hold-voice':
        return;
      case 'open-packet':
        openModal({ type: 'packet', cid: UI.cid, amount: '', bless: '恭喜发财' });
        return;
      case 'open-transfer':
        openModal({ type: 'transfer', cid: UI.cid, amount: '', note: '' });
        return;
      case 'open-gift':
        if (POV) { UI.panel = ''; UI.plusMenu = false; paint(); safeToast('请到桌面 vchat 里使用礼物'); return; }
        if (window.YanioChatQuick) window.YanioChatQuick.open('gift', { box: 'vchat', cid: UI.cid });
        else openGiftShop(UI.cid);
        return;
      case 'open-music':
      case 'open-snow':
      case 'open-wenxin':
      case 'open-touch': {
        const tool = ({ 'open-music': 'music', 'open-snow': 'snow', 'open-wenxin': 'wenxin', 'open-touch': 'touch' })[el.getAttribute('data-vc')] || '';
        UI.panel = '';
        UI.plusMenu = false;
        paint();
        if (POV) {
          const names = { music: '音乐', snow: '雪迹', wenxin: '问心', touch: '触碰' };
          safeToast('请到桌面 vchat 里使用' + (names[tool] || ''));
          return;
        }
        if (tool && window.YanioChatQuick) {
          window.YanioChatQuick.open(tool, { box: 'vchat', cid: UI.cid, name: (findContact(UI.cid) || {}).name || '联系人' });
        }
        return;
      }
      case 'gift-shop-open': {
        const cid = el.getAttribute('data-cid') || (UI.modal && UI.modal.cid) || UI.cid;
        UI.modal = null;
        openGiftShop(cid);
        return;
      }
      case 'open-family':
        if (POV) { UI.panel = ''; UI.plusMenu = false; paint(); safeToast('请到桌面 vchat 里使用亲属卡'); return; }
        openModal({ type: 'family', cid: UI.view === 'chat' ? UI.cid : '', limit: '3000.00' });
        return;
      case 'open-msg-card':
        openCardMessage(el.getAttribute('data-mid'));
        return;
      case 'modal-mask':
        if (UI.modal && UI.modal.type === 'new-post') return;
        if (t === el) { UI.modal = null; paint(); }
        return;
      case 'modal-close':
        UI.modal = null;
        paint();
        return;
      case 'compose-cancel':
        requestComposeCancel();
        return;
      case 'compose-cancel-save':
        saveComposeDraft();
        return;
      case 'compose-cancel-drop':
        dropCompose();
        return;
      case 'draft-open':
        openDraft();
        return;
      case 'draft-discard':
        DB.postDraft = null;
        saveNow();
        paint();
        safeToast('已删除草稿');
        return;
      case 'peer-avatar-pick': {
        if (!UI.modal || UI.modal.type !== 'contact-edit') return;
        const pName = UI.root.querySelector('#vc-peer-name');
        if (pName) UI.modal.name = String(pName.value || '').slice(0, 16);
        pickFile('[data-vc-peer-avatar]');
        return;
      }
      case 'peer-avatar-reset': {
        if (!UI.modal || UI.modal.type !== 'contact-edit') return;
        const cid = UI.modal.cid;
        const C = window.Y && window.Y.contacts;
        if (!cid || !C || typeof C.setAvatar !== 'function') { safeToast('联系人信息不可用'); return; }
        const pName = UI.root.querySelector('#vc-peer-name');
        if (pName) UI.modal.name = String(pName.value || '').slice(0, 16);
        if (!C.setAvatar(cid, '')) { safeToast('头像没恢复上，请稍后再试'); return; }
        if (UI.modal && UI.modal.type === 'contact-edit') paint();
        safeToast('已恢复默认头像');
        return;
      }
      case 'peer-save': {
        if (!UI.modal || UI.modal.type !== 'contact-edit') return;
        const cid = UI.modal.cid;
        const C = window.Y && window.Y.contacts;
        if (!cid || !C || typeof C.setAccountNick !== 'function') { safeToast('联系人信息不可用'); return; }
        const inp = UI.root.querySelector('#vc-peer-name');
        const name = String(inp ? inp.value : '').trim().slice(0, 16);
        const canonical = (C.name && (C.name(cid, 'sms') || C.name(cid, 'chat'))) || '';
        UI.modal = null;
        if (!C.setAccountNick(cid, 'vchat', name === canonical ? '' : name)) { safeToast('账号昵称没保存上，请稍后再试'); paint(); return; }
        paint();
        safeToast(name && name !== canonical ? 'VChat 账号昵称已更新；仍显示通讯录昵称「' + canonical + '」' : '已恢复默认，仍显示通讯录昵称「' + canonical + '」');
        return;
      }
      case 'quick-amt': {
        const sel = el.getAttribute('data-target');
        const inp = UI.root.querySelector(sel);
        if (inp) { inp.value = el.getAttribute('data-amt') || ''; try { inp.focus(); } catch (err) {} }
        return;
      }
      case 'packet-submit':
        submitPacket();
        return;
      case 'transfer-submit':
        submitTransfer();
        return;
      case 'family-submit':
        submitFamily();
        return;
      case 'spend-submit':
        submitSpend();
        return;
      case 'packet-reveal':
        openPacketModal(el.getAttribute('data-mid'));
        return;
      case 'card-spend':
        openModal({ type: 'spend', cid: el.getAttribute('data-cid'), amount: '20.00', bless: '' });
        return;
      case 'card-unbind':
        unbindCard(el.getAttribute('data-cid'));
        return;
      case 'send':
        sendText();
        return;
      case 'quote-cancel':
        UI.quote = null;
        paint({ scrollBottom: true });
        return;
      case 'play-voice': {
        const mid = el.getAttribute('data-mid');
        const msgs = DB.chats[UI.cid] || [];
        for (let i = 0; i < msgs.length; i++) {
          if (msgs[i].id === mid && msgs[i].kind === 'voice') { playChatVoice(msgs[i], el); break; }
        }
        return;
      }
      case 'preview': {
        const mid = el.getAttribute('data-mid');
        const msgs = DB.chats[UI.cid] || [];
        for (let i = 0; i < msgs.length; i++) {
          if (msgs[i].id === mid && msgs[i].img) {
            const raw = String(msgs[i].img);
            const src = resolveMediaRef(raw);
            if (src) { UI.previewList = []; UI.previewIdx = 0; UI.preview = src; paint(); }
            else resolveMediaRefAsync(raw).then(function (u) {
              if (u && UI.root) { UI.previewList = []; UI.previewIdx = 0; UI.preview = u; paint(); }
            });
            break;
          }
        }
        return;
      }
      case 'preview-post': {
        openPostPreview(el.getAttribute('data-pid'), Number(el.getAttribute('data-i')) || 0);
        return;
      }
      case 'preview-step':
        previewStep(Number(el.getAttribute('data-step')) || 1);
        return;
      case 'compose-emoji': {
        syncComposeFromUi();
        UI.composeEmojiOpen = !UI.composeEmojiOpen;
        if (UI.composeEmojiOpen) epOpen('sticker');
        paint();
        return;
      }
      case 'compose-add': {
        syncComposeFromUi();
        if (UI.compose && UI.compose.video) { safeToast('一条朋友圈只能带一段视频，先移除视频再选图'); return; }
        if (UI.compose && Array.isArray(UI.compose.imgs) && UI.compose.imgs.length >= 9) {
          safeToast('最多只能添加 9 张图片');
          return;
        }
        UI.sheet = 'compose-photo';
        paint();
        return;
      }
      case 'compose-video': {
        syncComposeFromUi();
        pickFile('[data-vc-post-video]');
        return;
      }
      case 'compose-video-del': {
        syncComposeFromUi();
        if (UI.compose) { UI.compose.video = ''; UI.compose.vposter = ''; UI.compose.vdur = 0; }
        paint();
        return;
      }
      case 'compose-photo-camera':
        if (UI.compose && UI.compose.video) { safeToast('一条朋友圈只能带一段视频，先移除视频再拍'); return; }
        openCamera('moment');
        return;
      case 'compose-photo-album': {
        syncComposeFromUi();
        if (UI.compose && UI.compose.video) { safeToast('一条朋友圈只能带一段视频，先移除视频再选图'); return; }
        UI.sheet = '';
        paint();
        pickFile('[data-vc-post-imgs]');
        return;
      }
      case 'compose-loc-use': {
        syncComposeFromUi();
        if (!UI.compose) UI.compose = blankCompose();
        UI.compose.loc = String(el.getAttribute('data-loc') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
        UI.locQuery = '';
        UI.sheet = '';
        paint();
        return;
      }
      case 'compose-loc-custom': {
        syncComposeFromUi();
        const inp = UI.root && UI.root.querySelector('[data-vc-loc-input]');
        const v = String(inp ? inp.value : UI.locQuery || '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!v) { safeToast('输入一个位置名称'); return; }
        if (!UI.compose) UI.compose = blankCompose();
        UI.compose.loc = v;
        UI.locQuery = '';
        UI.sheet = '';
        paint();
        return;
      }
      case 'compose-remind-toggle': {
        if (!UI.compose) UI.compose = blankCompose();
        if (!Array.isArray(UI.compose.remind)) UI.compose.remind = [];
        const cid = String(el.getAttribute('data-cid') || '');
        if (!cid || !findContact(cid)) return;
        const i = UI.compose.remind.indexOf(cid);
        if (i >= 0) UI.compose.remind.splice(i, 1);
        else if (UI.compose.remind.length >= 10) { safeToast('最多提醒 10 位朋友'); return; }
        else UI.compose.remind.push(cid);
        paint();
        return;
      }
      case 'compose-vis-pick': {
        syncComposeFromUi();
        if (!UI.compose) UI.compose = blankCompose();
        const v = el.getAttribute('data-vis');
        if (v === 'public' || v === 'private') {
          UI.compose.vis = v;
          UI.compose.visIds = [];
          UI.visPickType = '';
          UI.visPickIds = [];
          UI.sheet = '';
          paint();
          return;
        }
        if (v === 'only' || v === 'exclude') {
          UI.visPickType = v;
          UI.visPickIds = (UI.compose.vis === v && Array.isArray(UI.compose.visIds)) ? UI.compose.visIds.slice() : [];
          UI.sheet = 'compose-vis-contacts';
          paint();
        }
        return;
      }
      case 'compose-vis-contact-toggle': {
        const cid = String(el.getAttribute('data-cid') || '');
        if (!cid || !findContact(cid)) return;
        if (!Array.isArray(UI.visPickIds)) UI.visPickIds = [];
        const i = UI.visPickIds.indexOf(cid);
        if (i >= 0) UI.visPickIds.splice(i, 1);
        else UI.visPickIds.push(cid);
        paint();
        return;
      }
      case 'compose-vis-done': {
        if (!UI.compose) UI.compose = blankCompose();
        if (!Array.isArray(UI.visPickIds) || !UI.visPickIds.length) { safeToast('请选择联系人'); return; }
        UI.compose.vis = UI.visPickType === 'exclude' ? 'exclude' : 'only';
        UI.compose.visIds = UI.visPickIds.slice();
        UI.visPickType = '';
        UI.visPickIds = [];
        UI.sheet = '';
        paint();
        return;
      }
      case 'compose-vis-back':
        UI.sheet = 'compose-vis';
        paint();
        return;
      case 'compose-del': {
        const idx = Number(el.getAttribute('data-i'));
        if (UI.compose && Array.isArray(UI.compose.imgs) && idx >= 0) {
          syncComposeFromUi();
          UI.compose.imgs.splice(idx, 1);
          paint();
          const inp = UI.root.querySelector('#vc-post-text');
          if (inp && !isCoarse()) { try { inp.focus({ preventScroll: true }); } catch (e) {} }
        }
        return;
      }
      case 'post-publish':
        publishPost();
        return;
      case 'close-preview':
        closePreview();
        return;
      case 'post-menu': {
        const pid = el.getAttribute('data-pid');
        UI.postMenu = UI.postMenu === pid ? '' : pid;
        paint();
        return;
      }
      case 'toggle-post-text': {
        const pid = el.getAttribute('data-pid');
        if (pid) UI.expandedPosts[pid] = !UI.expandedPosts[pid];
        paint();
        return;
      }
      case 'refresh-moments':
        UI.momentSeenAt = postNewestAt();
        UI.newPosts = 0;
        paint({ scrollBody: 0 });
        return;
      case 'like':
        toggleLike(el.getAttribute('data-pid'));
        return;
      case 'post-comment':
        UI.commentReply = null;
        openCommentBox(el.getAttribute('data-pid'));
        return;
      case 'reply-comment':
        openCommentBox(el.getAttribute('data-pid'), { cid: el.getAttribute('data-cid') });
        return;
      case 'comment-cancel-reply':
        UI.commentReply = null;
        UI.commentFocus = true;
        paint();
        return;
      case 'post-comment-send':
        submitComment(el.getAttribute('data-pid'));
        return;
      case 'delete-post':
        deletePost(el.getAttribute('data-pid'));
        return;
      case 'new-post':
        newPost();
        return;
      case 'compose-opt': {
        syncComposeFromUi();
        const opt = el.getAttribute('data-opt');
        if (opt === 'location') { UI.locQuery = ''; UI.sheet = 'compose-loc'; }
        else if (opt === 'remind') { UI.sheet = 'compose-remind'; }
        else { UI.sheet = 'compose-vis'; }
        paint();
        return;
      }
      case 'set-status':
        openStatusPage();
        return;
      case 'status-close':
        goBack();
        return;
      case 'status-pick': {
        syncStatusDraftFromUi();
        const d = statusDraftOf();
        d.id = el.getAttribute('data-id') || '';
        d.label = el.getAttribute('data-label') || '';
        UI.statusBusy = false;
        paint();
        return;
      }
      case 'status-publish':
        publishStatus();
        return;
      case 'status-clear':
        setStatusValue('', '');
        return;
      case 'pick-cover':
        pickFile('[data-vc-cover]');
        return;
      case 'pick-peer-cover': {
        const coverCid = el.getAttribute('data-cid') || UI.authorCid || '';
        if (!coverCid || !findContact(coverCid)) return;
        UI.peerCoverCid = coverCid;
        pickFile('[data-vc-peer-cover]');
        return;
      }
      case 'clear-peer-cover': {
        const coverCid = el.getAttribute('data-cid') || UI.authorCid || '';
        if (coverCid && DB.peerCovers) delete DB.peerCovers[coverCid];
        saveNow();
        paint();
        safeToast('已恢复默认封面');
        return;
      }
      case 'clear-cover':
        DB.profile.cover = '';
        saveNow();
        paint();
        safeToast('已恢复默认封面');
        return;
      case 'copy-emoji':
        copyEmoji(el.getAttribute('data-emoji'));
        return;
      case 'toggle-enter':
        DB.settings.enterSend = !DB.settings.enterSend;
        saveNow();
        paint();
        return;
      case 'toggle-days3':
        DB.settings.days3 = !DB.settings.days3;
        saveNow();
        paint();
        return;
      case 'clear-chats':
        clearAllChats();
        return;
      case 'reset-vchat':
        resetVchat();
        return;
      case 'edit-profile':
        editProfileField(el.getAttribute('data-field'));
        return;
      case 'pick-profile-avatar':
        pickFile('[data-vc-profile-avatar]');
        return;
      case 'open-myqr':
        openModal({ type: 'myqr' });
        return;
      case 'set-dark': {
        const val = el.getAttribute('data-val');
        if (['auto', 'on', 'off'].indexOf(val) < 0) return;
        if (!DB.look) DB.look = {};
        DB.look.dark = val;
        saveNow();
        paint();
        safeToast(val === 'on' ? '已开启深色模式' : (val === 'off' ? '已关闭深色模式' : '已跟随全站夜间模式'));
        return;
      }
      case 'pick-chat-bg': {
        UI.bgScope = el.getAttribute('data-scope') === 'chat' ? 'chat' : 'global';
        pickFile('[data-vc-chatbg]');
        return;
      }
      case 'clear-chat-bg': {
        const scope = el.getAttribute('data-scope') === 'chat' ? 'chat' : 'global';
        if (!DB.look) DB.look = {};
        if (scope === 'chat') {
          if (DB.look.chatBgBy && UI.cid) delete DB.look.chatBgBy[UI.cid];
        } else {
          DB.look.chatBg = '';
        }
        saveNow();
        paint();
        safeToast('已恢复默认聊天背景');
        return;
      }
      case 'pick-camera':
        UI.panel = '';
        UI.plusMenu = false;
        openCamera();
        return;
      case 'cam-close':
        closeCamera();
        return;
      case 'cam-retry':
        vcStopCam();
        UI.camError = '';
        UI.camShot = '';
        paint();
        vcStartCam();
        return;
      case 'cam-pick-file': {
        const momentCam = UI.camMode === 'moment';
        UI.camOpen = false;
        UI.camError = '';
        UI.camShot = '';
        UI.camMode = 'chat';
        vcStopCam();
        paint();
        pickFile(momentCam ? '[data-vc-post-imgs]' : '[data-vc-camera]');
        return;
      }
      case 'cam-flip':
        UI.camFacing = UI.camFacing === 'user' ? 'environment' : 'user';
        UI.camError = '';
        vcStopCam();
        UI.camShot = '';
        paint();
        vcStartCam();
        return;
      case 'cam-shot':
        vcTakeShot();
        return;
      case 'cam-retake':
        vcStopCam();
        UI.camShot = '';
        paint();
        vcStartCam();
        return;
      case 'cam-send':
        vcSendShot();
        return;
      case 'panel-voice':
        UI.panel = '';
        UI.voiceMode = true;
        paint({ scrollBottom: true });
        return;
      case 'open-sticker':
        UI.voiceMode = false;
        UI.plusMenu = false;
        UI.panel = 'emoji';
        epOpen('sticker');
        if (isCoarse()) {
          const inp = UI.root.querySelector('[data-vc-input]');
          if (inp) { try { inp.blur(); } catch (err) {} }
        }
        paint({ scrollBottom: true });
        return;
      case 'send-dice':
        sendDice(UI.cid);
        return;
      case 'poke-contact':
        UI.panel = '';
        UI.plusMenu = false;
        sendPoke(UI.cid);
        return;
      default:
        return;
    }
  }

  function onInput(e) {
    const t = e.target;
    if (!t || !t.matches) return;
    if (t.matches('[data-vc-font-scale]')) {
      const v = Math.min(1.3, Math.max(0.9, Math.round((parseFloat(t.value) || 1) * 100) / 100));
      if (!DB.look) DB.look = {};
      DB.look.fontScale = v;
      const app = UI.root && UI.root.querySelector('[data-vc-app]');
      if (app) app.style.setProperty('--vc-scale', String(v));
      const lbl = UI.root && UI.root.querySelector('[data-vc-font-label]');
      if (lbl) lbl.textContent = fontScaleLabel(v);
      saveSoon();
      return;
    }
    if (t.matches('#vc-post-text')) {
      if (UI.compose) UI.compose.text = t.value || '';
      autoGrowCompose(t);
      const pub = UI.root && UI.root.querySelector('#vc-compose-pub');
      if (pub) {
        const has = String(t.value || '').trim().length > 0 || (UI.compose && Array.isArray(UI.compose.imgs) && UI.compose.imgs.length > 0);
        pub.disabled = !has;
      }
      return;
    }
    if (t.matches('#vc-status-text')) {
      const d = statusDraftOf();
      d.text = t.value || '';
      autoGrowStatus(t);
      const pub = UI.root && UI.root.querySelector('#vc-status-pub');
      if (pub) pub.disabled = !(cleanStatusLabel(d.label) || cleanStatusCaption(d.text));
      return;
    }
    if (t.matches('[data-vc-loc-input]')) {
      UI.locQuery = t.value || '';
      const cb = UI.root && UI.root.querySelector('[data-vc="compose-loc-custom"]');
      if (cb) {
        const q = String(t.value || '').replace(/\s+/g, ' ').trim();
        cb.hidden = !q;
        cb.textContent = '使用「' + q + '」';
      }
      return;
    }
    if (t.matches('[data-vc-comment]')) {
      UI.commentDraft = t.value || '';
      return;
    }
    if (t.matches('#vc-peer-name')) {
      if (UI.modal && UI.modal.type === 'contact-edit') UI.modal.name = t.value || '';
      return;
    }
    if (t.matches('[data-vc-msg-q]')) {
      UI.msgSearch = t.value || '';
      const list = UI.root && UI.root.querySelector('[data-vc-msg-list]');
      if (list) list.innerHTML = vcMsgSearchHtml();
      return;
    }
    if (t.matches('[data-vc-fav-q]')) {
      UI.favQuery = t.value || '';
      const list = UI.root && UI.root.querySelector('[data-vc-fav-list]');
      if (list) {
        list.innerHTML = vcFavListHtml();
        try { hydratePostMedia(list); } catch (e) {}
      }
      return;
    }
    if (t.matches('[data-vc-search]')) {
      UI.search = t.value || '';
      filterRows();
      return;
    }
    if (t.matches('[data-vc-input]')) {
      if (UI.cid) setDraft(UI.cid, t.value || '');
      syncInputBar(t);
      autoGrow(t);
    }
  }

  function onChange(e) {
    const t = e.target;
    if (t && t.matches && t.matches('[data-vc-font-scale]')) { saveNow(); return; }
    if (t && t.matches && (t.matches('[data-vc-file]') || t.matches('[data-vc-camera]') || t.matches('[data-vc-file-doc]') || t.matches('[data-vc-post-imgs]') || t.matches('[data-vc-cover]') || t.matches('[data-vc-peer-cover]') || t.matches('[data-vc-peer-avatar]') || t.matches('[data-vc-profile-avatar]') || t.matches('[data-vc-chatbg]'))) onFileChange(e);
  }

  function onPointerDown(e) {
    const t = e.target;
    if (!t || !t.closest || !UI.root) return;
    if (UI.modal && UI.modal.type === 'new-post' && !UI.sheet && !UI.camOpen) {
      const cell = t.closest('.vc-compose-img');
      if (cell && !t.closest('.vc-compose-del') && cell.parentNode) {
        UI.composeDrag = {
          el: cell, grid: cell.parentNode,
          x: Number(e.clientX) || 0, y: Number(e.clientY) || 0,
          pointerId: e.pointerId, moved: false, changed: false
        };
        try { if (cell.setPointerCapture && e.pointerId != null) cell.setPointerCapture(e.pointerId); } catch (err) {}
        return;
      }
    }
    const pvOpen = !!UI.preview || (Array.isArray(UI.previewList) && UI.previewList.length > 0);
    if (pvOpen) {
      if (t.closest('.vc-preview-layer') && !t.closest('[data-vc="preview-step"]') && !t.closest('.vc-preview-close')) {
        UI.pvStart = { x: Number(e.clientX) || 0, y: Number(e.clientY) || 0 };
      }
      return;
    }
    if (UI.view !== 'chat') return;
    const hold = t.closest('[data-vc="hold-voice"]');
    if (!hold) return;
    e.preventDefault();
    try { if (hold.setPointerCapture) hold.setPointerCapture(e.pointerId); } catch (err) {}
    vcStartHold(e, hold);
  }
  function onPointerMove(e) {
    const rec = vcRec;
    if (rec) {
      const dy = (Number(e.clientY) || 0) - rec.y;
      const cancel = dy < -56;
      if (cancel !== rec.cancelSlide) {
        rec.cancelSlide = cancel;
        if (rec.hold) rec.hold.textContent = cancel ? '松开 取消' : '松开 发送';
      }
      return;
    }
    const d = UI.composeDrag;
    if (!d || !d.el || !d.el.isConnected) return;
    const x = Number(e.clientX) || 0;
    const y = Number(e.clientY) || 0;
    if (!d.moved) {
      if (Math.abs(x - d.x) < 6 && Math.abs(y - d.y) < 6) return;
      d.moved = true;
      d.el.classList.add('is-dragging');
    }
    if (e.cancelable) e.preventDefault();
    const hit = document.elementFromPoint(x, y);
    const over = hit && hit.closest ? hit.closest('.vc-compose-img') : null;
    if (!over || over === d.el || over.parentNode !== d.grid) return;
    const r = over.getBoundingClientRect();
    const after = x > r.left + r.width / 2;
    if (after) d.grid.insertBefore(d.el, over.nextSibling);
    else d.grid.insertBefore(d.el, over);
    d.changed = true;
  }
  function endComposeDrag(apply) {
    const d = UI.composeDrag;
    if (!d) return;
    UI.composeDrag = null;
    if (d.el && d.el.classList) d.el.classList.remove('is-dragging');
    if (!apply || !d.moved) return;
    if (!d.changed || !d.grid || !d.grid.isConnected) return;
    const cells = Array.prototype.slice.call(d.grid.querySelectorAll('.vc-compose-img'));
    const order = cells.map(function (x) { return Number(x.getAttribute('data-idx')); });
    const comp = UI.compose;
    if (!comp || !Array.isArray(comp.imgs) || order.length !== comp.imgs.length) return;
    for (let i = 0; i < order.length; i++) {
      if (!(order[i] >= 0 && order[i] < comp.imgs.length)) return;
    }
    const next = order.map(function (i) { return comp.imgs[i]; });
    comp.imgs.length = 0;
    Array.prototype.push.apply(comp.imgs, next);
    paint();
    safeToast('图片顺序已调整');
  }
  function releaseHold(send) {
    vcFinishHold(send);
  }
  function onPointerUp(e) {
    if (UI.composeDrag) {
      endComposeDrag(true);
      return;
    }
    if (UI.pvStart) {
      const s = UI.pvStart;
      UI.pvStart = null;
      const dx = (Number(e && e.clientX) || 0) - s.x;
      const dy = (Number(e && e.clientY) || 0) - s.y;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        UI.pvSwipedAt = Date.now();
        previewStep(dx < 0 ? 1 : -1);
        return;
      }
    }
    releaseHold(true);
  }
  function onPointerCancel() { endComposeDrag(false); UI.pvStart = null; releaseHold(false); }

  function onKeyDown(e) {
    const t = e.target;
    if (t && t.matches && t.matches('[data-vc-input]')) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && DB && DB.settings.enterSend) {
        e.preventDefault();
        sendText();
      }
      return;
    }
    if (t && t.matches && t.matches('[data-vc-loc-input]')) {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        const cb = UI.root && UI.root.querySelector('[data-vc="compose-loc-custom"]');
        if (cb) cb.click();
      }
      return;
    }
    if (t && t.matches && t.matches('[data-vc-comment]')) {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        submitComment(UI.commentFor);
      }
      return;
    }
    const pvOpen = !!UI.preview || (Array.isArray(UI.previewList) && UI.previewList.length > 0);
    if (pvOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      previewStep(e.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    if (e.key === 'Escape') {
      if (UI.chatSearch && UI.view === 'chats') { UI.chatSearch = false; UI.search = ''; paint({ scrollBody: 0 }); e.preventDefault(); return; }
      if (UI.camOpen) { closeCamera(); e.preventDefault(); return; }
      if (UI.sheet) { UI.sheet = ''; syncSheet(); e.preventDefault(); return; }
      if (UI.modal) {
        if (UI.modal.type === 'new-post') requestComposeCancel();
        else { UI.modal = null; paint(); }
        e.preventDefault(); return;
      }
      if (pvOpen) { closePreview(); e.preventDefault(); return; }
      if (UI.plusMenu) { UI.plusMenu = false; paint(); e.preventDefault(); return; }
      if (UI.postMenu) { UI.postMenu = ''; paint(); e.preventDefault(); return; }
      if (UI.commentFor && UI.panel === 'emoji') { UI.panel = ''; UI.commentFocus = false; paint(); e.preventDefault(); return; }
      if (UI.commentFor) { UI.commentFor = ''; UI.commentReply = null; UI.commentDraft = ''; UI.commentFocus = false; UI.panel = ''; paint(); e.preventDefault(); return; }
      if (UI.view === 'chat' && UI.panel) { UI.panel = ''; paint(); e.preventDefault(); }
      if (['chats', 'contacts', 'moments', 'me'].indexOf(UI.view) < 0) { goBack(); e.preventDefault(); }
    }
  }

  /* ---------------- 生命周期 ---------------- */
  function teardown() {
    vcFinishHold(false);
    stopChatVoice();
    vcStopCam();
    if (UI.selectCtl) { const c = UI.selectCtl; UI.selectCtl = null; c.stop(); }
    if (UI.lpDetach) { try { UI.lpDetach(); } catch (e) {} UI.lpDetach = null; }
    if (H.msgActions && H.msgActions.close) { try { H.msgActions.close(); } catch (e) {} }
    UI.quote = null;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
    if (UI.root && DB) saveNow();
    UI.timers.forEach(function (t) { clearTimeout(t); });
    UI.timers = [];
    UI.pending = {};
    if (UI.root) {
      try { UI.root.removeEventListener('scroll', onRootScroll, true); } catch (e) {}
      try { UI.root.removeEventListener('focusin', onFocusIn); } catch (e) {}
      UI.root.onclick = null;
      UI.root.oninput = null;
      UI.root.onchange = null;
      UI.root.onkeydown = null;
      UI.root.onpointerdown = null;
      UI.root.onpointermove = null;
      UI.root.onpointerup = null;
      UI.root.onpointercancel = null;
    }
    UI.holdStart = 0;
    UI.holdEl = null;
    UI.voiceMode = false;
    UI.expandStack = '';
    UI.chatSearch = false;
    UI.compose = blankCompose();
    UI.composeDrag = null;
    UI.statusBusy = false;
    unmountFileHost();
    UI.root = null;
    UI.app = null;
    try { scheduleVcBg(); } catch (e) {}
    if (H.panel) {
      H.panel.classList.remove('vchat-moments');
      H.panel.classList.remove('vchat-me');
      H.panel.classList.remove('vchat-status');
      H.panel.classList.remove('vchat-dark');
      H.panel.classList.remove('vchat-light');
    }
    UI.preview = ''; UI.previewList = []; UI.previewIdx = 0;
    UI.previewList = [];
    UI.previewIdx = 0;
    UI.pvStart = null;
    UI.commentFor = '';
    UI.commentReply = null;
    UI.commentDraft = '';
    UI.commentFocus = false;
    UI.expandedPosts = {};
    UI.newPosts = 0;
    UI.momentSeenAt = 0;
    UI.sheet = '';
    UI.panel = '';
    UI.plusPage = 0;
    UI.favQuery = ''; UI.favItems = []; UI.favShown = [];
    UI.modal = null;
    UI.plusMenu = false;
    UI.postMenu = '';
    UI.authorCid = '';
    UI.authorTab = 'posts';
    UI.statusCid = '';
    UI.statusSid = '';
    UI.ep = null;
    UI.camOpen = false;
    UI.camShot = '';
    UI.camFacing = 'environment';
  }

  function settlePendingCards() {
    if (!DB || !DB.cards) return;
    let changed = false;
    Object.keys(DB.cards).forEach(function (cid) {
      const card = DB.cards[cid];
      if (!card || card.state !== 'pending') return;
      card.state = 'active';
      if (!card.acceptedAt) card.acceptedAt = Date.now();
      const arr = DB.chats[cid] || [];
      for (let i = arr.length - 1; i >= 0; i--) {
        const m = arr[i];
        if (m && m.kind === 'family' && m.family && m.family.cardId === card.id && !m.family.claimed) {
          m.family.claimed = true;
          m.family.claimedAt = Date.now();
          break;
        }
      }
      changed = true;
    });
    if (changed) saveSoon();
  }

  function build(root) {
    teardown();
    loadDb();
    settlePendingCards();
    UI.root = root;
    mountFileHost();
    UI.stack = [];
    UI.tab = 'chats';
    UI.view = 'chats';
    UI.cid = '';
    UI.authorCid = '';
    UI.authorTab = 'posts';
    UI.statusCid = '';
    UI.statusSid = '';
    UI.subTitle = '';
    UI.search = '';
    UI.draft = Object.assign({}, (DB && DB.drafts) || {});
    UI.panel = '';
    UI.plusPage = 0;
    UI.favQuery = ''; UI.favItems = []; UI.favShown = [];
    UI.plusMenu = false;
    UI.postMenu = '';
    UI.sheet = '';
    UI.preview = ''; UI.previewList = []; UI.previewIdx = 0;
    UI.previewList = [];
    UI.previewIdx = 0;
    UI.pvStart = null;
    UI.commentFor = '';
    UI.commentReply = null;
    UI.commentDraft = '';
    UI.commentFocus = false;
    UI.expandedPosts = {};
    UI.momentSeenAt = 0;
    UI.newPosts = 0;
    UI.modal = null;
    UI.ep = null;
    UI.camOpen = false;
    UI.camShot = '';
    UI.camFacing = 'environment';
    UI.pending = {};
    UI.timers = [];
    UI.voiceMode = false;
    UI.holdStart = 0;
    UI.holdEl = null;
    UI.expandStack = '';
    UI.chatSearch = false;
    UI.compose = blankCompose();
    UI.composeDrag = null;
    UI.statusBusy = false;
    UI.prevView = '';
    UI.lastView = '';
    UI.navAnim = '';
    UI.recentEmojis = [];
    UI.bgScope = 'global';
    const hubT = !POV && H && H._hubAccountTarget;
    if (hubT && hubT.app === 'vchat') {
      H._hubAccountTarget = null;
      const wantCid = String(hubT.cid || '');
      if (Date.now() - (Number(hubT.at) || 0) < 30000 && wantCid && findContact(wantCid)) {
        UI.stack = ['chats'];
        UI.tab = 'chats';
        UI.view = 'chat';
        UI.cid = wantCid;
        markVchatActive(wantCid);
        if (DB.unread[wantCid]) { delete DB.unread[wantCid]; saveSoon(); }
      }
    }
    root.onclick = onClick;
    root.oninput = onInput;
    root.onchange = onChange;
    root.onkeydown = onKeyDown;
    root.onpointerdown = onPointerDown;
    root.onpointermove = onPointerMove;
    root.onpointerup = onPointerUp;
    root.onpointercancel = onPointerCancel;
    root.addEventListener('scroll', onRootScroll, true);
    root.addEventListener('focusin', onFocusIn);
    UI.quote = null;
    let routePostId = '';
    const routeT = !POV && H && H._chatboxTarget;
    if (routeT && routeT.box === 'vchat' && (!Number(routeT.at) || Date.now() - Number(routeT.at) <= 60000)) {
      H._chatboxTarget = null;
      routePostId = applyVchatTargetState(routeT);
    }
    if (H.msgActions && H.msgActions.bindLongPress) {
      UI.lpDetach = H.msgActions.bindLongPress(root, {
        itemSelector: '.vc-msg[data-mid]',
        ignoreSelector: '.sms-voice-btn',
        skip: function (el) {
          if (!UI.root || UI.view !== 'chat' || !UI.cid) return true;
          if (UI.selectCtl && UI.selectCtl.active()) return true;
          const m = vcFindMsgById(el.getAttribute('data-mid'));
          return !m || m.kind === 'sys' || !!m.recalled;
        },
        onOpen: function (el, x, y) { vcOpenMsgMenu(el, x, y); }
      });
    }
    paint({ scrollBody: 0 });
    if (routePostId) scrollVchatPost(routePostId);
    flushGiftReplies();
    try { scheduleVcBg(true); } catch (e) {}
  }

  /* 聊天页快捷功能（音乐 / 雪迹 / 问心 / 触碰）投递消息 */
  if (H && typeof window !== 'undefined') {
    window.addEventListener('yanio:vchat-quick-send', function (e) {
      if (!UI.root || !DB) return;
      const d = e && e.detail;
      if (!d || !d.payload) return;
      const cid = String(d.cid || UI.cid || '');
      if (!cid || !findContact(cid)) return;
      const from = d.from === 'ta' ? 'them' : 'me';
      const raw = d.payload || {};
      let payload;
      if (raw.kind === 'image') {
        payload = {
          from: from, kind: 'img',
          img: String(raw.src || raw.img || ''),
          sticker: raw.sticker ? 1 : 0,
          snow: raw.snow ? 1 : 0
        };
      } else {
        payload = Object.assign({}, raw, { from: from });
      }
      const sent = appendMsg(cid, payload);
      if (!sent) return;
      d.handled = true;
      if (from === 'them' && !(UI.view === 'chat' && UI.cid === cid)) {
        DB.unread[cid] = Math.min(999, (Number(DB.unread[cid]) || 0) + 1);
      }
      if (UI.view === 'chat' && UI.cid === cid) {
        saveSoon();
        paint({ scrollBottom: true });
      } else {
        saveSoon();
        paint();
      }
      if (from === 'me') {
        if (raw.kind === 'wenxin' && raw.wenxin) scheduleVcWenxinAnswer(cid, raw.wenxin);
        else if (raw.kind === 'music' && raw.music && (raw.music.invite || raw.music.inviteId)) { /* 一起听邀请由音乐模块答复 */ }
        else if (raw.kind !== 'touch' && raw.kind !== 'gift') scheduleReply(cid);
      }
    });
  }

  function syncFromExternal() {
    if (!UI.root || !DB || UI.root.isConnected === false) return;
    const seenAt = UI.momentSeenAt || 0;
    loadDb();
    if (UI.view === 'moments' && seenAt) {
      let n = 0;
      (DB.posts || []).forEach(function (p) { if (p && Number(p.at) > seenAt + 500) n++; });
      if (n > 0) UI.newPosts = Math.max(Number(UI.newPosts) || 0, n);
    }
    paint();
    flushGiftReplies();
  }

  if (H && typeof window !== 'undefined') {
    window.addEventListener('yanio:chatbox-route', function (e) {
      const d = e && e.detail;
      if (d && d.box === 'vchat') applyVchatRouteTarget(d);
    });
    window.addEventListener('yanio:panel-close', function () { if (UI.root) teardown(); });
    window.addEventListener('pagehide', function () { if (UI.root) teardown(); });
    window.addEventListener('yanio:contacts-changed', onContactsChanged);
    window.addEventListener('yanio:identity', onIdentityChanged);
    window.addEventListener('yanio:vchat-changed', syncFromExternal);
    document.addEventListener('visibilitychange', function () {
      if (!UI.camOpen || UI.camShot) return;
      if (document.hidden) vcStopCam();
      else if (!vcCamStream) vcStartCam();
    });
    window.addEventListener('storage', function (e) {
      if (!e || e.key !== KEY) return;
      if (!UI.root) { try { loadDb(); vcFlushPending(); } catch (err) {} return; }
      syncFromExternal();
    });
    /* 回复设置改了心跳显示权限：开着的 vchat 会话立即重画（增删心标） */
    let vcHeartRepaint = 0;
    function onVcHeartPerm() {
      if (POV || !UI.root || UI.view !== 'chat') return;
      const now = Date.now();
      if (now - vcHeartRepaint < 80) return;
      vcHeartRepaint = now;
      try { paint({ keepMsgScroll: true }); } catch (e) {}
    }
    window.addEventListener('storage', function (e) {
      if (e && e.key === 'yanio.chatperm.v1') onVcHeartPerm();
    });
    document.addEventListener('yanio:chatperm', onVcHeartPerm);
    window.addEventListener('yanio-media-updated', function () {
      if (UI.root) { try { hydratePostMedia(UI.root); if (H && H.hydrateShotCards) H.hydrateShotCards(UI.root); } catch (e) {} }
    });
    window.addEventListener('yanio-media-loaded', function () {
      if (UI.root) { try { hydratePostMedia(UI.root); if (H && H.hydrateShotCards) H.hydrateShotCards(UI.root); } catch (e) {} }
    });

    /* 后台收回复：脚本预热加载后就开始跑，不依赖面板打开；回前台 / 切页面 / 别的窗口写入立即补算 */
    try { if (!DB) loadDb(); scheduleVcBg(); } catch (e) {}
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) vcBgKick();
    });
    window.addEventListener('focus', function () { vcBgKick(); });
    window.addEventListener('pageshow', function () { vcBgKick(); });
    window.addEventListener('yanio:vchat-changed', function () {
      if (UI.root) return;
      try { loadDb(); flushGiftReplies(); vcBgKick(); } catch (e) { try { vcBgKick(); } catch (e2) {} }
    });
    window.addEventListener('yanio:panel-close', function () { if (!UI.root) vcBgKick(); });

    /* 偷拿手机桥接：vchat 会话与朋友圈转成通用口径，供桌面偷拿调度写入并标真实按键人 */
    function vcStealMsgs(cid) {
      try { if (!DB) loadDb(); } catch (e) {}
      const arr = DB && DB.chats && DB.chats[cid];
      if (!Array.isArray(arr) || !arr.length) return [];
      const out = [];
      arr.forEach(function (m) {
        if (!m || m.recalled || m.kind === 'sys') return;
        const g = { from: m.from === 'me' ? 'me' : 'ta', kind: 'text', text: String(m.text || '') };
        if (m.viaPhone) g.viaPhone = 1;
        if (m.kind === 'emoji') {
          g.kind = 'emoji';
          if (m.big) g.big = 1;
          if (!g.text) return;
        } else if (m.kind === 'img') {
          const src = String(m.img || '');
          if (!src) return;
          g.kind = m.sticker ? 'sticker' : 'image';
          g.src = src; g.img = src;
          if (m.sticker) g.sticker = 1;
          g.text = m.text || '';
        } else if (m.kind === 'voice') {
          const v = m.voice || {};
          g.kind = 'voice'; g.dur = Number(v.dur) || 3; g.audio = v.audio || ''; g.text = m.text || '语音';
        } else if (!m.kind || m.kind === 'text') {
          if (!g.text.trim()) return;
        } else return;
        out.push(g);
      });
      return out;
    }
    function vcStealInject(cid, item, via) {
      try { if (!DB) loadDb(); } catch (e) {}
      if (!cid || !item) return null;
      const k = item.kind || 'text';
      let payload = null;
      if (k === 'text' || k === 'card') {
        const t = String(item.text || '').trim();
        if (!t) return null;
        payload = { kind: 'text', text: t.slice(0, 1000) };
      } else if (k === 'emoji') {
        const t = String(item.text || '').trim();
        if (!t) return null;
        payload = { kind: 'emoji', text: t.slice(0, 60) };
        if (item.big) payload.big = 1;
      } else if (k === 'sticker' || k === 'image' || k === 'gif') {
        const src = String(item.src || item.img || '').trim();
        if (src) {
          payload = { kind: 'img', img: src, text: String(item.text || '图片').slice(0, 60) };
          if (item.sticker || k === 'sticker') payload.sticker = 1;
        } else if (item.text) payload = { kind: 'text', text: String(item.text).slice(0, 1000) };
        else return null;
      } else if (k === 'voice') {
        payload = { kind: 'voice', voice: { dur: Math.max(1, Math.min(60, Number(item.dur) || 3)), audio: String(item.audio || '').slice(0, 300000) }, text: '语音' };
      } else return null;
      const at = Date.now();
      const m = appendMsg(cid, Object.assign({
        from: 'me', at: at, viaPhone: 1, viaSender: 'contact',
        viaSenderId: String(cid), viaSenderName: (via && via.name) || contactName(cid)
      }, payload), { silent: true });
      if (!m) return null;
      saveNow();
      try {
        if (!POV && UI.root && UI.root.isConnected) paint({ scrollBottom: UI.view === 'chat' && String(UI.cid) === String(cid) });
        window.dispatchEvent(new CustomEvent('yanio:vchat-changed', { detail: { cid: cid, steal: true } }));
      } catch (e) {}
      return m;
    }
    function vcStealMomentPosts(cid) {
      try { if (!DB) loadDb(); } catch (e) {}
      const out = [];
      (DB && Array.isArray(DB.posts) ? DB.posts : []).forEach(function (p) {
        if (!p || String(p.cid) !== String(cid)) return;
        const likes = Array.isArray(p.likes) ? p.likes : [];
        const cmts = Array.isArray(p.comments) ? p.comments : [];
        out.push({
          id: p.id, text: p.text || '', at: Number(p.at) || 0,
          liked: !!p.liked || likes.indexOf('me') >= 0,
          stolenComment: cmts.some(function (c) { return c && c.viaPhone && c.viaSender === 'contact'; })
        });
      });
      out.sort(function (a, b) { return b.at - a.at; });
      return out;
    }
    function vcStealMomentRefresh() {
      try { if (!POV && UI.root && UI.root.isConnected) paint(); } catch (e) {}
    }
    H.stealBox = H.stealBox || {};
    H.stealBox.vchat = { list: vcStealMsgs, inject: vcStealInject };
    H.stealMomentBox = H.stealMomentBox || {};
    H.stealMomentBox.vchat = {
      posts: vcStealMomentPosts,
      like: function (cid, pid, via, force) {
        try { if (!DB) loadDb(); } catch (e) {}
        if (!DB) return false;
        let p = null;
        for (let i = 0; i < DB.posts.length; i++) if (DB.posts[i] && DB.posts[i].id === pid && String(DB.posts[i].cid) === String(cid)) { p = DB.posts[i]; break; }
        if (!p) return false;
        if (!Array.isArray(p.likes)) p.likes = [];
        const has = !!p.liked || p.likes.indexOf('me') >= 0;
        if (has && !force) return false;
        p.liked = true;
        p.likes = p.likes.map(String).filter(function (x) { return x !== 'me'; });
        p.likes.push('me');
        p.likeVia = {
          at: Date.now(), viaPhone: 1, viaSender: 'contact',
          viaSenderId: String(cid), viaSenderName: (via && via.name) || contactName(cid)
        };
        saveNow();
        vcStealMomentRefresh();
        return true;
      },
      comment: function (cid, pid, text, via) {
        try { if (!DB) loadDb(); } catch (e) {}
        if (!DB) return false;
        let p = null;
        for (let i = 0; i < DB.posts.length; i++) if (DB.posts[i] && DB.posts[i].id === pid && String(DB.posts[i].cid) === String(cid)) { p = DB.posts[i]; break; }
        if (!p) return false;
        const t = String(text || '').trim().slice(0, 120);
        if (!t) return false;
        if (!Array.isArray(p.comments)) p.comments = [];
        p.comments.push({
          id: uid('c'), cid: 'me', text: t, at: Date.now(),
          viaPhone: 1, viaSender: 'contact',
          viaSenderId: String(cid), viaSenderName: (via && via.name) || contactName(cid)
        });
        saveNow();
        vcStealMomentRefresh();
        return true;
      },
      post: function (cid, text, via) {
        try { if (!DB) loadDb(); } catch (e) {}
        if (!DB) return null;
        const t = String(text || '').trim().slice(0, 280);
        if (!t) return null;
        if (!Array.isArray(DB.posts)) DB.posts = [];
        const post = {
          id: uid('p'), cid: 'me', text: t, imgs: [], at: Date.now(),
          likes: [], liked: false, comments: [],
          viaPhone: 1, viaSender: 'contact',
          viaSenderId: String(cid), viaSenderName: (via && via.name) || contactName(cid)
        };
        DB.posts.unshift(post);
        saveNow();
        vcStealMomentRefresh();
        return post;
      },
      refresh: vcStealMomentRefresh
    };

    H.chatboxView = H.chatboxView || {};
    H.chatboxView.vchat = function (cid) {
      return !!(UI.root && UI.root.isConnected && H.current === 'vchat' && UI.view === 'chat' &&
        UI.cid && String(UI.cid) === String(cid) && (!H.panel || !H.panel.hidden));
    };
    H.chatboxMarkRead = H.chatboxMarkRead || {};
    H.chatboxMarkRead.vchat = function (cid) {
      if (!DB) return;
      if (DB.unread && DB.unread[cid]) { delete DB.unread[cid]; saveSoon(); }
    };
    H.register('vchat', { title: 'vchat', build: build });
  }
  /* 七聊天框通话结束：往对应 vchat 会话补一条居中系统行 */
  function appendCallSysLine(cid, text, at) {
    if (!cid) return;
    if (!DB) { try { loadDb(); } catch (e) {} }
    if (!DB) return;
    const m = appendMsg(cid, { kind: 'sys', text: String(text || ''), at: Number(at) || Date.now() });
    if (m && UI.view === 'chat' && UI.cid === cid) {
      try { paint({ scrollBottom: true }); } catch (e) {}
    }
  }
  if (H && !H.pov && window.YanioChatCall && typeof window.YanioChatCall.registerLogger === 'function') {
    window.YanioChatCall.registerLogger('vchat', function (info) {
      if (info && info.cid) appendCallSysLine(info.cid, info.text, info.at);
    });
  }
})();
