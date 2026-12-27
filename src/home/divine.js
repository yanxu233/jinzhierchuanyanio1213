/* yanio · 桌面：占卜
   - 塔罗 78 张（支持正逆位）与雷诺曼 40 张，纯本地随机抽一张；
   - 抽牌人可选「我来抽 / 联系人抽」，只显示这一张的牌面意思（关键词 + 一句核心），
     不做合读、不接 AI、不联网；
   - 不保存抽牌历史，不新增存储键。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const esc = H.esc;
  const DECKS = [
    { id: 'tarot', name: '塔罗', sub: '78 张 · 分正逆' },
    { id: 'lenormand', name: '雷诺曼', sub: '40 张 · 不分正逆' }
  ];
  const WHO = [
    { id: 'me', name: '我来抽' },
    { id: 'ta', name: '联系人抽' }
  ];
  let rootEl = null;
  let state = { deck: 'tarot', who: 'me', card: null, rev: false, n: 0 };

  function data() {
    const D = window.YanioDivineData || {};
    return {
      tarot: Array.isArray(D.tarot) ? D.tarot : [],
      lenormand: Array.isArray(D.lenormand) ? D.lenormand : []
    };
  }
  function deckName(id) {
    const d = DECKS.filter(function (x) { return x.id === id; })[0];
    return d ? d.name : id;
  }
  function whoName(id) {
    return id === 'ta' ? '联系人抽' : '我抽';
  }
  function draw(n) {
    const pile = data()[state.deck] || [];
    if (!pile.length) return false;
    let idx = Math.floor(Math.random() * pile.length);
    /* 同一副牌里避免连着抽到同一张，其余位置仍等概率 */
    if (pile.length > 1 && state.card && state.card.i === pile[idx].i) {
      idx = (idx + 1 + Math.floor(Math.random() * (pile.length - 1))) % pile.length;
    }
    state.card = pile[idx];
    state.rev = state.deck === 'tarot' && Math.random() < 0.5;
    state.n = Math.max(0, Math.floor(Number(n) || 0)) + 1;
    return true;
  }
  function faceHtml() {
    const c = state.card;
    if (!c) {
      return '<div class="dvn-empty" aria-live="polite">' +
        '<span class="dvn-backstack" aria-hidden="true">' +
          '<svg viewBox="0 0 104 108">' +
            '<g class="dvn-bk" transform="rotate(-13 52 52)">' +
              '<rect class="dvn-bk-card" x="30" y="12" width="44" height="80" rx="7"/>' +
              '<path class="dvn-bk-star" d="M52 42l2.5 7.5L62 52l-7.5 2.5L52 62l-2.5-7.5L42 52l7.5-2.5z"/>' +
            '</g>' +
            '<g class="dvn-bk" transform="rotate(12 52 52)">' +
              '<rect class="dvn-bk-card" x="30" y="12" width="44" height="80" rx="7"/>' +
              '<path class="dvn-bk-star" d="M52 42l2.5 7.5L62 52l-7.5 2.5L52 62l-2.5-7.5L42 52l7.5-2.5z"/>' +
            '</g>' +
            '<g class="dvn-bk">' +
              '<rect class="dvn-bk-card" x="30" y="12" width="44" height="80" rx="7"/>' +
              '<path class="dvn-bk-star" d="M52 42l2.5 7.5L62 52l-7.5 2.5L52 62l-2.5-7.5L42 52l7.5-2.5z"/>' +
            '</g>' +
          '</svg>' +
        '</span>' +
        '<b>还没有抽牌</b>' +
        '<span>选好牌副与谁来抽，点下面的按钮随机看一张牌面意思。</span>' +
      '</div>';
    }
    const rev = !!state.rev;
    const kw = rev ? (c.rvKw || c.kw || '') : (c.kw || '');
    const core = rev ? (c.rv || c.core || '') : (c.core || '');
    return '<article class="dvn-card' + (rev ? ' is-rev' : '') + '" aria-live="polite">' +
      '<div class="dvn-card-top">' +
        '<span class="dvn-card-deck">' + esc(deckName(state.deck)) + ' · ' + whoName(state.who) + '</span>' +
        '<span class="dvn-pill' + (rev ? ' rev' : '') + '">' + (rev ? '逆位' : '正位') + '</span>' +
      '</div>' +
      '<div class="dvn-card-main">' +
        '<span class="dvn-mark" aria-hidden="true">' +
          '<svg viewBox="0 0 48 48">' +
            '<rect x="10.5" y="4.5" width="27" height="39" rx="5.5"/>' +
            '<path class="dvn-mark-moon" transform="translate(23.2 25) scale(.58) translate(-12 -12)" d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>' +
            '<path class="dvn-mark-star" d="M31.2 13l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z"/>' +
          '</svg>' +
        '</span>' +
        '<h4 class="dvn-card-name">' + esc(c.name || '未知牌') + '</h4>' +
        '<span class="dvn-card-en">' + esc(c.en || '') + '</span>' +
        '<div class="dvn-divider" aria-hidden="true"></div>' +
        '<span class="dvn-label">牌面意思</span>' +
        '<p class="dvn-kw">' + esc(kw) + '</p>' +
        (core ? '<p class="dvn-core">' + esc(core) + '</p>' : '') +
      '</div>' +
      '<div class="dvn-card-foot">第 ' + state.n + ' 次抽牌 · 只看这一张的意思</div>' +
    '</article>';
  }
  function paint() {
    if (!rootEl) return;
    const hasCard = !!state.card;
    rootEl.innerHTML =
      H.hero('DIVINATION · 占卜', '抽一张牌', '塔罗七十八张与雷诺曼四十张，纯本地随机抽取；只显示这一张的牌面意思，不做解读、不联网。') +
      '<div class="dvn-decks" role="group" aria-label="选择牌副">' +
        DECKS.map(function (d) {
          const on = state.deck === d.id;
          return '<button type="button" class="dvn-deck' + (on ? ' on' : '') + '" data-dvn-deck="' + d.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
            '<b>' + d.name + '</b><span>' + d.sub + '</span></button>';
        }).join('') +
      '</div>' +
      '<div class="dvn-modebar">' +
        '<span class="dvn-modebar-k">谁来抽</span>' +
        '<div class="dvn-modes" role="group" aria-label="谁来抽牌">' +
          WHO.map(function (w) {
            const on = state.who === w.id;
            return '<button type="button" class="dvn-mode' + (on ? ' on' : '') + '" data-dvn-who="' + w.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + w.name + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="dvn-stage">' + faceHtml() + '</div>' +
      '<button type="button" class="dvn-draw" data-dvn-draw>' +
        (state.who === 'ta'
          ? (hasCard ? '再让联系人抽一张' : '让联系人抽一张')
          : (hasCard ? '再抽一张' : '抽一张')) +
      '</button>' +
      '<p class="dvn-note">每次由选中的抽牌人从当前牌副随机抽一张，塔罗随机正位或逆位；不记录抽牌历史，也不会上传。</p>';
  }

  function build(root) {
    state = { deck: 'tarot', who: 'me', card: null, rev: false, n: 0 };
    root.innerHTML = '<div class="pg-divine dvn-app"></div>';
    rootEl = root.querySelector('.dvn-app');
    paint();
    rootEl.onclick = function (e) {
      const deckBtn = e.target.closest ? e.target.closest('[data-dvn-deck]') : null;
      if (deckBtn) {
        const next = deckBtn.getAttribute('data-dvn-deck') || 'tarot';
        if (next !== state.deck) {
          state.deck = next;
          state.card = null;
          state.rev = false;
          state.n = 0;
          paint();
        }
        return;
      }
      const whoBtn = e.target.closest ? e.target.closest('[data-dvn-who]') : null;
      if (whoBtn) {
        const nextWho = whoBtn.getAttribute('data-dvn-who') || 'me';
        if (nextWho !== state.who) {
          state.who = nextWho;
          state.card = null;
          state.rev = false;
          state.n = 0;
          paint();
        }
        return;
      }
      if (e.target.closest && e.target.closest('[data-dvn-draw]')) {
        if (draw(state.n)) {
          paint();
          try { if (H.panelBody) H.panelBody.scrollTop = 0; } catch (err) {}
        }
      }
    };
  }

  H.register('divine', { title: '占卜', build: build });
})();
