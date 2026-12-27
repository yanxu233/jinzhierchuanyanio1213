/* yanio · vchat「设个状态」预设列表（vchat 设置页、联系人自动状态、状态渲染共用）
   每条 {id, label, ic}：id 为状态标识，label 为显示名称，ic 为 vchat.js 里的图标键。 */
(function () {
  'use strict';
  const GROUPS = [
  { title: '心情想法', items: [
    { id: 'happy', label: '美滋滋', ic: 'smile' },
    { id: 'broken', label: '裂开', ic: 'broken' },
    { id: 'lucky', label: '求锦鲤', ic: 'fish' },
    { id: 'sunny', label: '等天晴', ic: 'sun' },
    { id: 'tired', label: '疲惫', ic: 'battery' },
    { id: 'daze', label: '发呆', ic: 'daze' },
    { id: 'rush', label: '冲', ic: 'bolt' },
    { id: 'emo', label: 'emo', ic: 'sad' },
    { id: 'wander', label: '胡思乱想', ic: 'cloud' },
    { id: 'energy', label: '元气满满', ic: 'sparkle' },
    { id: 'bot', label: 'bot', ic: 'robot' }
  ] },
  { title: '工作学习', items: [
    { id: 'work', label: '搬砖', ic: 'briefcase' },
    { id: 'study', label: '沉迷学习', ic: 'book' },
    { id: 'busy', label: '忙', ic: 'clock' },
    { id: 'slack', label: '摸鱼', ic: 'fish' },
    { id: 'trip', label: '出差', ic: 'plane' },
    { id: 'gohome', label: '飞奔回家', ic: 'home' },
    { id: 'dnd', label: '勿扰模式', ic: 'moon' }
  ] },
  { title: '活动', items: [
    { id: 'wave', label: '浪', ic: 'wave' },
    { id: 'checkin', label: '打卡', ic: 'check' },
    { id: 'sport', label: '运动', ic: 'run' },
    { id: 'coffee', label: '喝咖啡', ic: 'coffee' },
    { id: 'milktea', label: '喝奶茶', ic: 'drink' },
    { id: 'eat', label: '干饭', ic: 'bowl' },
    { id: 'selfie', label: '自拍', ic: 'camera' }
  ] },
  { title: '休息', items: [
    { id: 'zen', label: '闭关', ic: 'zen' },
    { id: 'stay', label: '宅', ic: 'home' },
    { id: 'sleep', label: '睡觉', ic: 'moon' },
    { id: 'cat', label: '吸猫', ic: 'cat' },
    { id: 'dog', label: '遛狗', ic: 'paw' },
    { id: 'game', label: '玩游戏', ic: 'game' },
    { id: 'music', label: '听歌', ic: 'headphones' }
  ] },
  { title: '更多', items: [
    { id: 'unknown', label: '未知', ic: 'person' }
  ] }
];
  function list() {
    const out = [];
    GROUPS.forEach(function (g) {
      (g && Array.isArray(g.items) ? g.items : []).forEach(function (it) {
        if (it && it.id && it.label) out.push({ id: String(it.id), label: String(it.label), ic: String(it.ic || '') });
      });
    });
    return out;
  }
  function find(id, label) {
    const arr = list();
    if (id) {
      for (let i = 0; i < arr.length; i++) if (arr[i].id === String(id)) return arr[i];
    }
    if (label) {
      for (let i = 0; i < arr.length; i++) if (arr[i].label === String(label)) return arr[i];
    }
    return null;
  }
  const API = { GROUPS: GROUPS, list: list, find: find };
  if (typeof window !== 'undefined') {
    window.Y = window.Y || {};
    window.Y.vchatStatus = API;
  }
  if (typeof module === 'object' && module.exports) module.exports = API;
})();
