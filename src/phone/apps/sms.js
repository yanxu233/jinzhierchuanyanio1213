/* yanio · 梦角的手机应用：短信（直接复用桌面原生短信页，联系人视角）
   桌面 src/home/sms.js 由 src/phone/home-host.js 注入宿主后在这里原样运行：
   顶栏按联系人视角显示对面（用户）的昵称，下面就是桌面同一套 iMessage UI
   （表情面板 / 字卡 / 拍一拍 / 链接卡 / 已送达）。 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const PHS = Y.phoneAppsShared;

  function otherName() {
    try {
      const ID = Y.store && Y.store.identity;
      const v = ID && typeof ID.get === 'function' ? ID.get('sms') : null;
      if (v && v.me) return String(v.me);
    } catch (e) {}
    return PHS.meName();
  }

  Y.phoneApps.register('sms', {
    render() {
      return {
        bare: true,
        title: '短信',
        body: '<div class="phone-sms-native">' +
          '<header class="psms-top">' +
            '<button class="psms-back" type="button" data-app-back aria-label="返回">‹</button>' +
            '<span class="psms-nav" id="psms-nav"><b class="sms-nav-name">' + PHS.esc(otherName()) + '</b></span>' +
          '</header>' +
          '<div class="phone-native phone-native-sms" id="phone-sms-root"></div>' +
        '</div>'
      };
    },

    bind(ctx, root) {
      const el = root.querySelector('#phone-sms-root');
      const H = window.YanioPhoneHome || window.Home;
      if (!el || !H || typeof H.openPanel !== 'function') {
        if (root) root.innerHTML = '<div class="app-empty"><b>短信还没准备好</b></div>';
        return;
      }
      H.openPanel('sms', el);
    },

    stop() {
      try { if (window.YanioPhoneHome && window.YanioPhoneHome.unmount) window.YanioPhoneHome.unmount(); } catch (e) {}
    }
  });
})();
