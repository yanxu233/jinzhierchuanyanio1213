/* yanio · 梦角手机应用：tchat（直接复用桌面原生 tchat 页，联系人视角）
   桌面 src/home/tchat.js 由 src/phone/home-host.js 注入宿主后在这里原样运行：
   读写同一份 yanio.tchat.v1，POV 由原生页自己按 H.pov='ta' 镜像。 */
(function () {
  const Y = window.Y;
  const PHS = Y.phoneAppsShared;
  PHS.nativeBoxApp('tchat', { account: 'tchat', label: 'tchat', title: 'tchat' });
})();
