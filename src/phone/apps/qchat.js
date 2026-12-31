/* yanio · 梦角手机应用：qchat（直接复用桌面原生 qchat 页，联系人视角）
   桌面 src/home/qchat.js 由 src/phone/home-host.js 注入宿主后在这里原样运行：
   读写同一份 yanio.qchat.v1，POV 由原生页按 H.pov='ta' 镜像，直接打开当前联系人的会话。 */
(function () {
  const Y = window.Y;
  const PHS = Y.phoneAppsShared;
  PHS.nativeBoxApp('qchat', { account: 'qchat', label: 'qchat', title: 'qchat' });
})();
