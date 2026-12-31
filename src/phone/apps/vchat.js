/* yanio · 梦角手机应用：vchat（直接复用桌面原生 vchat 页，联系人视角）
   桌面 src/home/vchat.js 由 src/phone/home-host.js 注入宿主后在这里原样运行：
   读写同一份 yanio.vchat.v1，POV 由原生页按 H.pov='ta' 镜像，直接打开当前联系人的聊天页。 */
(function () {
  const Y = window.Y;
  const PHS = Y.phoneAppsShared;
  PHS.nativeBoxApp('vchat', { account: 'vchat', label: 'vchat', title: 'vchat' });
})();
