/* yanio · 桌面：相机（实时取景 + 模拟取景 + 和 TA 合照） */
(function () {
  const H = window.Home;
  const $ = H.$;
  const uid = H.uid;
  const KEY_CHAT = 'yanio.chat.v1';
  const KEY_CAM = 'yanio.camera.v1';

  /* ---------------- 图标 ---------------- */
  const ICON = {
    flash: '<path d="M13.2 2.6 6.4 13.1h4.4l-1 8.3 7.4-11.5h-4.5z"/>',
    flashOff: '<path d="M13.2 2.6 6.4 13.1h4.4l-1 8.3 7.4-11.5h-4.5z"/><path d="M3.6 3.6 20.4 20.4"/>',
    timer: '<circle cx="12" cy="13.2" r="7.2"/><path d="M12 9.6v3.6l2.5 1.5M9.7 3.2h4.6"/>',
    grid: '<rect x="4" y="4" width="16" height="16" rx="1.6"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/>',
    image: '<rect x="3.6" y="4.6" width="16.8" height="14.8" rx="2.4"/><circle cx="9" cy="10" r="1.5"/><path d="M5.4 17.6l4.8-4.8 3.1 3.1 2.1-2.1 3.4 3.4"/>',
    flip: '<path d="M5.4 9.2a7 7 0 0 1 11.9-2.7l1.9 1.9"/><path d="M19.6 4.6v4.2h-4.2"/><path d="M18.6 14.8a7 7 0 0 1-11.9 2.7l-1.9-1.9"/><path d="M4.4 19.4v-4.2h4.2"/>',
    check: '<path d="M5 12.6 9.6 17 19 7.4"/>',
    gallery: '<rect x="3.6" y="4.6" width="16.8" height="14.8" rx="2.4"/><circle cx="9" cy="10" r="1.4"/><path d="M5.4 17.6l4.8-4.8 3.1 3.1 2.1-2.1 3.4 3.4"/>',
    people: '<circle cx="9" cy="8.2" r="2.7"/><path d="M4.2 19c.4-3.5 2.4-5.5 4.8-5.5s4.4 2 4.8 5.5"/><circle cx="16.9" cy="9" r="2.1"/><path d="M15.4 14.2c2.6-.2 4.3 1.7 4.7 4.8"/>',
    gear: '<circle cx="12" cy="12" r="3.1"/><path d="M12 2.9v2.4M12 18.7v2.4M4.6 4.6l1.7 1.7M17.7 17.7l1.7 1.7M2.9 12h2.4M18.7 12h2.4M4.6 19.4l1.7-1.7M17.7 6.3l1.7-1.7"/>',
    lock: '<rect x="5.6" y="10.6" width="12.8" height="9.8" rx="2.2"/><path d="M8.6 10.6V7.9a3.4 3.4 0 0 1 6.8 0v2.7"/>'
  };
  function icon(name){
    return '<svg class="cam-i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + ICON[name] + '</svg>';
  }

  /* ---------------- 模拟取景素材 ---------------- */
  /* 一张程序生成的房间：白墙、窗、绿植和一把椅子，给没有摄像头的设备用 */
  function roomScene(){
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800">' +
        '<defs>' +
          '<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f8f5ef"/><stop offset="1" stop-color="#ece6da"/></linearGradient>' +
          '<linearGradient id="win" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fdfcf8"/><stop offset="1" stop-color="#eef0ec"/></linearGradient>' +
          '<linearGradient id="pot" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#a8793f"/><stop offset=".5" stop-color="#c9a066"/><stop offset="1" stop-color="#8d6330"/></linearGradient>' +
          '<filter id="grain" x="0" y="0" width="100%" height="100%">' +
            '<feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="2" stitchTiles="stitch"/>' +
            '<feColorMatrix type="saturate" values="0"/>' +
            '<feComponentTransfer><feFuncA type="linear" slope=".07"/></feComponentTransfer>' +
          '</filter>' +
        '</defs>' +
        '<rect width="600" height="800" fill="url(#wall)"/>' +
        '<rect y="560" width="600" height="240" fill="#e7e1d4"/>' +
        '<rect y="556" width="600" height="4" fill="#d9d1c1"/>' +
        '<path d="M0 646 H600 M0 728 H600" stroke="#ded6c7" stroke-width="1.2" opacity=".65"/>' +
        /* 窗与窗外 */
        '<rect x="46" y="86" width="204" height="300" fill="#e3dccd"/>' +
        '<rect x="58" y="98" width="180" height="276" fill="url(#win)"/>' +
        '<path d="M58 344 C104 312 136 330 168 306 S214 288 238 308 V374 H58Z" fill="#fff" opacity=".8"/>' +
        '<circle cx="112" cy="168" r="2" fill="#fff" opacity=".9"/>' +
        '<circle cx="176" cy="138" r="1.6" fill="#fff" opacity=".75"/>' +
        '<circle cx="206" cy="196" r="2.2" fill="#fff" opacity=".7"/>' +
        '<circle cx="142" cy="224" r="1.5" fill="#fff" opacity=".6"/>' +
        '<path d="M148 98 V374 M58 238 H238" stroke="#d4ccbc" stroke-width="7"/>' +
        '<rect x="52" y="368" width="192" height="13" fill="#e8e1d2"/>' +
        /* 地板上的阳光 */
        '<path d="M58 381 H242 L438 800 H0 Z" fill="#fff8e6" opacity=".3"/>' +
        /* 墙上的空画框 */
        '<rect x="368" y="118" width="152" height="192" fill="#efe9dc"/>' +
        '<rect x="376" y="126" width="136" height="176" fill="#fbf9f3"/>' +
        /* 绿植 */
        '<ellipse cx="300" cy="676" rx="92" ry="14" fill="#8b7f6c" opacity=".16"/>' +
        '<path d="M299 486 C270 430 258 384 288 330 C310 380 314 436 299 486Z" fill="#66755e"/>' +
        '<path d="M299 486 C330 440 352 410 356 360 C326 388 306 438 299 486Z" fill="#77866d"/>' +
        '<path d="M299 486 C266 460 236 448 214 408 C252 416 282 448 299 486Z" fill="#5b6854"/>' +
        '<path d="M299 486 C318 452 344 436 380 428 C356 462 328 480 299 486Z" fill="#6f7e66"/>' +
        '<path d="M299 486 C284 452 262 430 236 420 C258 452 276 472 299 486Z" fill="#7e8c75"/>' +
        '<path d="M299 486 V372" stroke="#5e6a55" stroke-width="4" fill="none"/>' +
        '<path d="M258 484 H342 L332 588 Q300 598 268 588 Z" fill="url(#pot)"/>' +
        '<ellipse cx="300" cy="484" rx="44" ry="10" fill="#d8b37a"/>' +
        '<ellipse cx="300" cy="484" rx="35" ry="6" fill="#6b5a42" opacity=".55"/>' +
        /* 椅子 */
        '<ellipse cx="454" cy="666" rx="122" ry="15" fill="#8b7f6c" opacity=".18"/>' +
        '<path d="M362 552 C360 472 398 432 454 430 C516 428 550 474 552 552" fill="none" stroke="#b98e60" stroke-width="11"/>' +
        '<path d="M376 550 C376 490 410 458 454 456 C506 454 536 492 538 550" fill="none" stroke="#caa572" stroke-width="4" opacity=".85"/>' +
        '<path d="M404 548 C420 486 490 484 510 548" fill="none" stroke="#d3b285" stroke-width="2.4" opacity=".75"/>' +
        '<ellipse cx="455" cy="560" rx="98" ry="26" fill="#2b2925"/>' +
        '<path d="M357 556 C357 540 407 528 455 528 C503 528 553 540 553 556" fill="none" stroke="#b98e60" stroke-width="10"/>' +
        '<path d="M380 578 L368 664 M432 584 L428 670 M478 584 L486 668 M530 576 L548 650" stroke="#a97e52" stroke-width="9" stroke-linecap="round"/>' +
        '<rect width="600" height="800" filter="url(#grain)" opacity=".55" fill="none"/>' +
      '</svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  const SCENES = [
    { src: roomScene(), label: '房间 · 午后' },
    { src: H.scenePhoto('#e7e4dc', '#b9b4a9', '#6d665a', '#fff8e9'), label: '远处的山' },
    { src: H.scenePhoto('#dde4e5', '#a5b0b2', '#5f696b', '#ffffff'), label: '一条小路' }
  ];

  /* ---------------- 比例 ---------------- */
  const RATIOS = {
    '3:4':  { w: 3,  h: 4,  out: [960, 1280] },
    '1:1':  { w: 1,  h: 1,  out: [1000, 1000] },
    '4:3':  { w: 4,  h: 3,  out: [1280, 960] },
    '16:9': { w: 16, h: 9,  out: [1280, 720] }
  };

  function clamp(v, a, b){ return Math.min(b, Math.max(a, v)); }
  function dist(a, b){ const dx = a.x - b.x, dy = a.y - b.y; return Math.hypot(dx, dy) || 1; }
  function wait(ms){ return new Promise(r => setTimeout(r, ms)); }

  function buildCamera(el){
    /* 桌面相机挂载在共享的 #panel-body 上：只看 el.isConnected 会把别的应用误认成相机 */
    function alive(){
      if(!el || !el.isConnected) return false;
      if(H.panel && H.panel.hidden) return false;
      if(H.current && H.current !== 'camera') return false;
      return !!(el.querySelector && el.querySelector('#camera'));
    }
    el.innerHTML =
      '<div class="camera" id="camera">' +
        '<div class="cam-stage" id="cam-stage">' +
          '<div class="cam-frame" id="cam-frame">' +
            '<video class="cam-video" id="cam-video" playsinline muted autoplay></video>' +
            '<img class="cam-scene" id="cam-scene" alt="">' +
            '<button class="cam-focus-tap" id="cam-focus-tap" type="button" aria-label="点按对焦"></button>' +
            '<div class="cam-grid" aria-hidden="true"></div>' +
            '<div class="cam-stickers" id="cam-stickers"></div>' +
            '<div class="cam-focus" id="cam-focus" aria-hidden="true"></div>' +
          '</div>' +
          '<div class="cam-hdr">HDR</div>' +
          '<button class="cam-together-pill" id="cam-together-pill" type="button">' + icon('people') + '<span>和 TA 合照</span></button>' +
          '<div class="cam-tools">' +
            '<button class="cam-tool" id="cam-flash" type="button" aria-label="闪光灯" aria-pressed="false">' + icon('flashOff') + '</button>' +
            '<div class="cam-tools-r">' +
              '<button class="cam-tool" id="cam-timer" type="button" aria-label="定时拍照">' + icon('timer') + '<i class="cam-badge" id="cam-timer-badge" hidden></i></button>' +
              '<button class="cam-tool" id="cam-grid" type="button" aria-label="网格" aria-pressed="true">' + icon('grid') + '</button>' +
              '<button class="cam-tool" id="cam-import" type="button" aria-label="导入图片取景">' + icon('image') + '</button>' +
              '<button class="cam-tool" id="cam-more" type="button" aria-label="拍摄设置">' + icon('gear') + '</button>' +
            '</div>' +
          '</div>' +
          '<div class="cam-rec" id="cam-rec" hidden><i></i><span id="cam-rec-time">0.0s</span></div>' +
          '<div class="cam-countdown" id="cam-countdown" hidden></div>' +
          '<div class="cam-flash-hot" id="cam-flash-hot" aria-hidden="true"></div>' +
        '</div>' +
        '<div class="cam-adjust">' +
          '<button class="cam-zoom" id="cam-zoom" type="button" aria-label="变焦，点按切换">1.0×</button>' +
          '<label class="cam-ev"><span>曝光</span>' +
            '<input type="range" id="cam-ev" min="-2" max="2" step="0.5" value="0" aria-label="曝光补偿">' +
            '<em id="cam-ev-v">0</em>' +
          '</label>' +
        '</div>' +
        '<div class="cam-ratios" id="cam-ratios" role="group" aria-label="拍照比例">' +
          '<button type="button" data-ratio="3:4" class="on">3:4</button>' +
          '<button type="button" data-ratio="1:1">1:1</button>' +
          '<button type="button" data-ratio="4:3">4:3</button>' +
          '<button type="button" data-ratio="16:9">16:9</button>' +
        '</div>' +
        '<div class="cam-modes" id="cam-modes" role="group" aria-label="拍摄模式">' +
          '<button type="button" data-mode="photo" class="on">拍照</button>' +
          '<button type="button" data-mode="video">录像</button>' +
        '</div>' +
        '<div class="cam-controls">' +
          '<button class="cam-thumb" id="cam-thumb" type="button" aria-label="打开相册"></button>' +
          '<button class="cam-shutter" id="shutter" type="button" aria-label="拍照"><i></i></button>' +
          '<button class="cam-flip" id="cam-flip" type="button" aria-label="切换前后摄像头">' + icon('flip') + '</button>' +
        '</div>' +
        '<div class="cam-foot">' +
          '<span class="cam-status" id="cam-status">正在打开摄像头…</span>' +
          '<button class="cam-live" id="cam-live" type="button" hidden>启用摄像头</button>' +
        '</div>' +
        '<input type="file" id="cam-file" accept="image/*" class="x-file-off" tabindex="-1" aria-hidden="true">' +
        '<input type="file" id="cam-sticker-file" accept="image/*" multiple class="x-file-off" tabindex="-1" aria-hidden="true">' +
        /* 合照贴纸面板 */
        '<div class="cam-sheet" id="cam-sheet" hidden>' +
          '<div class="cam-sheet-card" role="dialog" aria-modal="true" aria-label="和 TA 合照">' +
            '<div class="cam-sheet-head"><b>和 TA 合照</b><button type="button" class="cam-sheet-x" id="cam-sheet-x" aria-label="关闭">×</button></div>' +
            '<p class="cam-sheet-note">贴纸库可以一次传多张，点哪张谁入镜；透明背景的 PNG 效果最好。</p>' +
            '<div class="cam-lib-head"><span>贴纸库</span><em id="cam-lib-count"></em></div>' +
            '<div class="cam-lib" id="cam-lib"></div>' +
            '<div class="cam-tune" id="cam-tune" hidden>' +
              '<label class="cam-tune-row"><span>大小</span><input type="range" id="cam-tune-size" min="10" max="120" step="1" value="42"></label>' +
              '<label class="cam-tune-row"><span>旋转</span><input type="range" id="cam-tune-rot" min="-180" max="180" step="1" value="0"></label>' +
              '<label class="cam-tune-row"><span>透明</span><input type="range" id="cam-tune-alpha" min="20" max="100" step="1" value="100"></label>' +
              '<div class="cam-tune-btns">' +
                '<button type="button" id="cam-tune-flip">翻转</button>' +
                '<button type="button" id="cam-tune-front">置顶</button>' +
                '<button type="button" id="cam-tune-del">移除</button>' +
              '</div>' +
            '</div>' +
            '<p class="cam-sheet-tip" id="cam-sheet-tip">上传一张透明背景的贴纸，效果最好。</p>' +
            '<div class="cam-say" id="cam-say" hidden>' +
              '<span class="cam-say-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
              '<b id="cam-say-text"></b>' +
            '</div>' +
            '<div class="cam-sheet-actions three">' +
              '<button type="button" class="ghost" id="cam-sheet-off">取消</button>' +
              '<button type="button" class="ghost" id="cam-self" disabled>我自己放</button>' +
              '<button type="button" class="send" id="cam-sheet-go" disabled>申请合照</button>' +
            '</div>' +
            '<p class="cam-sheet-foot">申请合照：TA 自己决定要不要来；我自己放：直接放进画面。</p>' +
          '</div>' +
        '</div>' +
        /* 拍摄设置面板 */
        '<div class="cam-sheet" id="cam-setup" hidden>' +
          '<div class="cam-sheet-card" role="dialog" aria-modal="true" aria-label="拍摄设置">' +
            '<div class="cam-sheet-head"><b>拍摄设置</b><button type="button" class="cam-sheet-x" id="cam-setup-x" aria-label="关闭">×</button></div>' +
            '<div class="cam-opt"><span>前置镜像保存<em>自拍存成正像</em></span>' +
              '<button type="button" class="cam-switch" id="cam-mirror" aria-label="镜像保存" aria-pressed="false"><i></i></button></div>' +
            '<div class="cam-opt"><span>时间戳水印<em>照片角落写日期</em></span>' +
              '<button type="button" class="cam-switch" id="cam-stamp" aria-label="时间戳水印" aria-pressed="false"><i></i></button></div>' +
            '<div class="cam-opt"><span>记住画面贴纸<em>关掉再进来还摆在原地</em></span>' +
              '<button type="button" class="cam-switch" id="cam-keep" aria-label="记住画面贴纸" aria-pressed="false"><i></i></button></div>' +
            '<div class="cam-setup-scenes"><p>水印位置</p><div class="cam-scene-chips" id="cam-stamp-pos">' +
              '<button type="button" class="cam-chip" data-stamppos="br">右下</button>' +
              '<button type="button" class="cam-chip" data-stamppos="bl">左下</button>' +
              '<button type="button" class="cam-chip" data-stamppos="tr">右上</button>' +
              '<button type="button" class="cam-chip" data-stamppos="tl">左上</button>' +
            '</div></div>' +
            '<div class="cam-setup-scenes"><p>水印颜色</p><div class="cam-scene-chips" id="cam-stamp-style">' +
              '<button type="button" class="cam-chip" data-stampstyle="light">浅色</button>' +
              '<button type="button" class="cam-chip" data-stampstyle="dark">深色</button>' +
            '</div></div>' +
            '<div class="cam-setup-scenes"><p>模拟取景的场景</p><div class="cam-scene-chips" id="cam-scene-chips"></div></div>' +
            '<p class="cam-sheet-tip">没有摄像头时，可以用这里的场景练手；导入的图片会临时顶替当前场景。</p>' +
          '</div>' +
        '</div>' +
        /* 拍完预览 */
        '<div class="cam-review" id="cam-review" hidden>' +
          '<div class="cam-shot-wrap"><img class="cam-shot" id="cam-shot" alt="刚拍的照片"></div>' +
          '<label class="cam-cap"><input id="cam-cap" type="search" maxlength="40" placeholder="添加文字备注…" autocomplete="off"></label>' +
          '<div class="cam-filters" id="cam-filters">' +
            '<button type="button" class="on" data-filter="none">原图</button>' +
            '<button type="button" data-filter="mono">黑白</button>' +
            '<button type="button" data-filter="warm">暖色</button>' +
            '<button type="button" data-filter="cool">冷色</button>' +
            '<button type="button" data-filter="fade">褪色</button>' +
          '</div>' +
          '<div class="cam-catrow">' +
            '<label class="cam-cat"><span>分类</span><button type="button" id="cam-cat" aria-label="选择分类" data-v=""></button></label>' +
            '<button class="cam-post" id="cam-post" type="button">发到动态</button>' +
          '</div>' +
          '<div class="cam-actions">' +
            '<button type="button" class="ghost" data-act="retake">重拍</button>' +
            '<button type="button" class="save" data-act="save">保存到相册</button>' +
            '<button type="button" class="send" data-act="send">发送给 TA</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    const stage = $('#cam-stage', el);
    const frame = $('#cam-frame', el);
    const video = $('#cam-video', el);
    const scene = $('#cam-scene', el);
    const plBox = $('#cam-stickers', el);
    const review = $('#cam-review', el);
    const shotImg = $('#cam-shot', el);
    const capInput = $('#cam-cap', el);
    const statusEl = $('#cam-status', el);
    const liveBtn = $('#cam-live', el);
    const thumb = $('#cam-thumb', el);
    const sheet = $('#cam-sheet', el);
    const setup = $('#cam-setup', el);
    const pill = $('#cam-together-pill', el);

    const state = {
      live: false,
      stream: null,
      facing: 'back',           // back | front
      flash: false,
      torchReady: false,
      timer: 0,                 // 0 | 3 | 10
      grid: true,
      ratio: '3:4',
      sceneIndex: 0,
      sceneLabel: SCENES[0].label,
      customScene: '',
      zoom: 1,
      ev: 0,
      locked: false,
      lockPt: null,             // 锁定的 AE/AF 点（相对取景框 0-1）
      mirrorSave: false,        // 前置拍照是否存成镜像
      stamp: false,             // 时间戳水印
      stampPos: 'br',           // br | bl | tr | tl
      stampStyle: 'light',      // light | dark
      keepPlaced: false,        // 关掉相机后画面贴纸是否保留（默认每次打开清空）
      stickers: [],             // 贴纸库：[{id, ref, name, at}]
      activeId: '',             // 贴纸库里选中待用的那张
      placed: [],               // 画面里的贴纸（可多张）：[{id, ref, src, x, y, scale, rot, flip, alpha}]
      selPlaced: '',            // 画面里选中的贴纸
      mode: 'photo',            // photo | video
      shot: null,
      saved: false,
      sent: false,
      saving: false,
      busy: false,
      pending: false
    };
    let startSeq = 0;
    let asking = false;

    /* ---------------- 小工具 ---------------- */
    function setStatus(text){ statusEl.textContent = text; }
    function facingLabel(){ return state.facing === 'front' ? '前置' : '后置'; }
    function capValue(){
      const v = capInput.value.replace(/\s+/g, ' ').trim();
      return v.slice(0, 40);
    }
    function paintFlash(){
      const b = $('#cam-flash', el);
      b.innerHTML = icon(state.flash ? 'flash' : 'flashOff');
      b.classList.toggle('on', state.flash);
      b.setAttribute('aria-pressed', state.flash ? 'true' : 'false');
    }
    function paintTimer(){
      const b = $('#cam-timer', el);
      const badge = $('#cam-timer-badge', el);
      b.classList.toggle('on', state.timer > 0);
      badge.hidden = state.timer === 0;
      if(state.timer) badge.textContent = state.timer + 's';
    }
    function paintGrid(){
      stage.classList.toggle('nogrid', !state.grid);
      $('#cam-grid', el).classList.toggle('on', state.grid);
      $('#cam-grid', el).setAttribute('aria-pressed', state.grid ? 'true' : 'false');
    }
    function paintRatios(){
      el.querySelectorAll('[data-ratio]').forEach(b => {
        b.classList.toggle('on', b.dataset.ratio === state.ratio);
      });
    }
    /* ---------------- 变焦 / 曝光 ---------------- */
    function paintZoom(){
      const b = $('#cam-zoom', el);
      b.textContent = state.zoom.toFixed(1) + '×';
      b.classList.toggle('on', state.zoom > 1.01);
      frame.style.setProperty('--cam-zoom', String(state.zoom));
      frame.classList.toggle('zoomed', state.zoom > 1.01);
    }
    function setZoom(z, persist){
      state.zoom = clamp(Math.round(z * 10) / 10, 1, 4);
      applyLook();
      paintZoom();
      if(persist) saveCam();
    }
    function cycleZoom(){
      const next = state.zoom < 1.4 ? 2 : state.zoom < 2.4 ? 3 : 1;
      setZoom(next, true);
      H.toast(next === 1 ? '变焦 1×' : '变焦 ' + next + '×');
    }
    function paintEv(){
      const v = Number(state.ev) || 0;
      const input = $('#cam-ev', el);
      if(input) input.value = String(v);
      const label = $('#cam-ev-v', el);
      if(label) label.textContent = (v > 0 ? '+' : '') + (Math.round(v * 10) / 10);
      applyLook();
    }
    /* 曝光：实时画面用 CSS 提亮/压暗，拍出来在 canvas 里同参数处理；
       右上角 HDR 标签对应这里的轻微对比度/饱和度提升 */
    function toneFilter(){
      const f = 1 + (Number(state.ev) || 0) * 0.15;
      return 'brightness(' + f.toFixed(3) + ') contrast(1.06) saturate(1.04)';
    }
    function applyLook(){
      video.style.filter = scene.style.filter = toneFilter();
    }

    /* ---------------- AE/AF 锁定 ---------------- */
    function paintLock(){
      const f = $('#cam-focus', el);
      if(!f) return;
      f.classList.toggle('locked', !!state.locked);
      if(state.locked && state.lockPt){
        f.style.left = (state.lockPt.x * 100).toFixed(2) + '%';
        f.style.top = (state.lockPt.y * 100).toFixed(2) + '%';
      }
    }
    async function applyFocus(xr, yr, lock){
      /* 支持的话把对焦点交给摄像头；不支持就只做界面锁定 */
      if(!state.live || !state.stream) return;
      const track = state.stream.getVideoTracks()[0];
      if(!track || !track.applyConstraints) return;
      try {
        const advanced = [{ pointsOfInterest: [{ x: xr, y: yr }] }];
        if(lock){ advanced.push({ focusMode: 'manual', exposureMode: 'manual' }); }
        else { advanced.push({ focusMode: 'single-shot', exposureMode: 'continuous' }); }
        await track.applyConstraints({ advanced });
      } catch(e) {}
    }
    function lockAt(clientX, clientY){
      const r = frame.getBoundingClientRect();
      const xr = clamp((clientX - r.left) / Math.max(1, r.width), .02, .98);
      const yr = clamp((clientY - r.top) / Math.max(1, r.height), .02, .98);
      state.locked = true;
      state.lockPt = { x: xr, y: yr };
      paintLock();
      flashFocus(clientX - r.left, clientY - r.top);
      applyFocus(xr, yr, true);
      setStatus('对焦和曝光已锁定 · 点一下解除');
      if(navigator.vibrate) { try { navigator.vibrate(12); } catch(e){} }
    }
    function unlockFocus(){
      if(!state.locked) return;
      state.locked = false;
      state.lockPt = null;
      paintLock();
      if(state.live) applyFocus(.5, .5, false);
    }
    function focusAt(clientX, clientY){
      const r = frame.getBoundingClientRect();
      const xr = clamp((clientX - r.left) / Math.max(1, r.width), .02, .98);
      const yr = clamp((clientY - r.top) / Math.max(1, r.height), .02, .98);
      unlockFocus();
      flashFocus(clientX - r.left, clientY - r.top);
      applyFocus(xr, yr, false);
    }

    /* ---------------- 拍摄设置面板 ---------------- */
    function paintSetup(){
      const m = $('#cam-mirror', el), s = $('#cam-stamp', el);
      if(m){ m.classList.toggle('on', state.mirrorSave); m.setAttribute('aria-pressed', state.mirrorSave ? 'true' : 'false'); }
      if(s){ s.classList.toggle('on', state.stamp); s.setAttribute('aria-pressed', state.stamp ? 'true' : 'false'); }
      const k = $('#cam-keep', el);
      if(k){ k.classList.toggle('on', state.keepPlaced); k.setAttribute('aria-pressed', state.keepPlaced ? 'true' : 'false'); }
      const chips = $('#cam-scene-chips', el);
      if(chips){
        chips.innerHTML = (state.live ? '<span class="cam-chip on">实时 · ' + facingLabel() + '</span>' : '') +
          SCENES.map((sc, i) =>
            '<button type="button" class="cam-chip' + (i === state.sceneIndex && !state.customScene && !state.live ? ' on' : '') + '" data-scene="' + i + '">' + H.esc(sc.label) + '</button>'
          ).join('') + (state.customScene ? '<span class="cam-chip on">导入的照片</span>' : '');
      }
      paintStampOpts();
    }
    function paintStampOpts(){
      el.querySelectorAll('[data-stamppos]').forEach(b => {
        b.classList.toggle('on', b.dataset.stamppos === state.stampPos);
      });
      el.querySelectorAll('[data-stampstyle]').forEach(b => {
        b.classList.toggle('on', b.dataset.stampstyle === state.stampStyle);
      });
    }

    /* ---------------- 分类 ---------------- */
    function paintCat(){
      const btn = $('#cam-cat', el);
      if(!btn) return;
      const cats = Array.isArray(H.S.photoCats) ? H.S.photoCats : [];
      const cur = btn.dataset.v && btn.dataset.v !== '__new' ? btn.dataset.v : '';
      if(cur && cats.indexOf(cur) < 0){ btn.dataset.v = ''; btn.textContent = '未分类'; return; }
      if(!btn.textContent) btn.textContent = cur || '未分类';
    }
    function pickedCat(){
      const btn = $('#cam-cat', el);
      if(!btn || btn.dataset.v === '__new') return '';
      return btn.dataset.v || '';
    }
    function onCatChange(){
      const btn = $('#cam-cat', el);
      if(!btn) return;
      const cats = Array.isArray(H.S.photoCats) ? H.S.photoCats : [];
      const items = [{ value: '', label: '未分类' }].concat(cats.map(function(c){
        return { value: c, label: c };
      })).concat([{ value: '__new', label: '＋ 新建分类…' }]);
      H.dropPick({ anchor: btn, items: items, current: btn.dataset.v || '' }).then(function(v){
        if(v === null) return;
        if(v === '__new'){
          H.ask('新建分类', { placeholder: '新分类名字（最多 12 个字）', maxLen: 12 }).then(function(name){
            name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 12);
            if(!name){ btn.dataset.v = ''; btn.textContent = '未分类'; return; }
            if(!Array.isArray(H.S.photoCats)) H.S.photoCats = [];
            if(H.S.photoCats.indexOf(name) < 0){
              H.S.photoCats.push(name);
              H.save();
            }
            btn.dataset.v = name;
            btn.textContent = name;
          });
          return;
        }
        btn.dataset.v = v;
        btn.textContent = v || '未分类';
      });
    }
    function updateThumb(){
      const p = H.S.photos[0];
      const src = H.photoSrc(p);
      if(src && p && p.kind === 'video'){
        thumb.innerHTML = '<video src="' + H.esc(src) + '" muted playsinline preload="metadata"></video>';
      } else {
        thumb.innerHTML = src ? '<img src="' + H.esc(src) + '" alt="">' : icon('gallery');
      }
      thumb.classList.toggle('has', !!src);
      thumb.title = H.S.photos.length ? '相册 · ' + H.S.photos.length + ' 张' : '相册';
    }
    function flashFocus(x, y){
      const f = $('#cam-focus', el);
      const r = frame.getBoundingClientRect();
      f.style.left = (x == null ? r.width / 2 : x) + 'px';
      f.style.top = (y == null ? r.height / 2 : y) + 'px';
      f.classList.remove('show');
      void f.offsetWidth;
      f.classList.add('show');
    }
    function playFlash(){
      const hot = $('#cam-flash-hot', el);
      hot.classList.remove('on');
      void hot.offsetWidth;
      hot.classList.add('on');
    }

    /* ---------------- 比例 / 取景框 ---------------- */
    function layoutFrame(){
      if(!alive()) return;
      const sw = stage.clientWidth, sh = stage.clientHeight;
      const conf = RATIOS[state.ratio] || RATIOS['3:4'];
      const r = conf.w / conf.h;
      let w = sw, h = w / r;
      if(h > sh){ h = sh; w = h * r; }
      frame.style.width = Math.max(1, Math.round(w)) + 'px';
      frame.style.height = Math.max(1, Math.round(h)) + 'px';
      paintPlaced();
      if(state.locked) paintLock();
    }
    function setRatio(key){
      if(!RATIOS[key]) return;
      state.ratio = key;
      paintRatios();
      layoutFrame();
      saveCam();
    }

    /* ---------------- 摄像头 ---------------- */
    function stopLive(){
      if(state.stream){
        state.stream.getTracks().forEach(t => { try { t.stop(); } catch(e){} });
      }
      state.stream = null;
      state.live = false;
      state.torchReady = false;
      if(state.locked){ state.locked = false; state.lockPt = null; paintLock(); }
      try { video.srcObject = null; } catch(e){}
      stage.classList.remove('live');
    }
    async function applyTorch(){
      state.torchReady = false;
      if(!state.live || !state.stream) return;
      const track = state.stream.getVideoTracks()[0];
      if(!track || !track.getCapabilities) return;
      let caps = {};
      try { caps = track.getCapabilities() || {}; } catch(e){ return; }
      if(!caps.torch) return;
      state.torchReady = true;
      try {
        await track.applyConstraints({ advanced: [{ torch: !!state.flash }] });
      } catch(e) { state.torchReady = false; }
    }
    async function startLive(){
      if(!alive()) return;
      const seq = ++startSeq;
      state.pending = true;
      stopLive();
      setStatus('正在打开摄像头…');
      const slow = setTimeout(() => {
        if(seq !== startSeq || state.live) return;
        state.pending = false;
        liveBtn.hidden = false;
        setStatus('还在等摄像头权限 · 先切到模拟取景');
        showScene();
      }, 6000);
      try {
        const constraints = {
          audio: false,
          video: {
            facingMode: state.facing === 'front' ? 'user' : { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 1280 }
          }
        };
        /* 宿主可接管开流（梦角手机的 iframe 拿不到权限时，借顶层页面的摄像头） */
        const stream = typeof H.camStream === 'function'
          ? await H.camStream(constraints)
          : (navigator.mediaDevices && navigator.mediaDevices.getUserMedia
              ? await navigator.mediaDevices.getUserMedia(constraints)
              : Promise.reject(new Error('unsupported')));
        if(seq !== startSeq || !alive()){
          stream.getTracks().forEach(t => { try { t.stop(); } catch(e){} });
          return;
        }
        state.stream = stream;
        state.live = true;
        video.srcObject = stream;
        stage.classList.add('live');
        stage.classList.toggle('front', state.facing === 'front');
        try { await video.play(); } catch(e){}
        liveBtn.hidden = true;
        setStatus('实时取景 · ' + facingLabel());
        flashFocus();
        await applyTorch();
      } catch(err) {
        if(seq !== startSeq) return;
        state.live = false;
        stage.classList.remove('live');
        liveBtn.hidden = false;
        const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
        setStatus((denied ? '摄像头权限未开启' : '没有可用的摄像头') + ' · 已切到模拟取景');
        showScene();
      } finally {
        if(seq === startSeq){
          clearTimeout(slow);
          state.pending = false;
        }
      }
    }

    /* ---------------- 模拟取景 ---------------- */
    function showScene(){
      stage.classList.remove('live');
      const src = state.customScene || SCENES[state.sceneIndex].src;
      if(scene.src !== src) scene.src = src;
      setStatus('模拟取景 · ' + state.sceneLabel + ' · 右上角可导入图片');
    }
    function useScene(i){
      if(state.live || state.pending) stopLive();
      state.sceneIndex = ((i % SCENES.length) + SCENES.length) % SCENES.length;
      state.customScene = '';
      state.sceneLabel = SCENES[state.sceneIndex].label;
      liveBtn.hidden = false;
      showScene();
      paintSetup();
    }
    function importScene(file){
      if(!file) return;
      if(!/^image\//.test(file.type || '') && !/\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i.test(file.name || '')){ H.toast('这不是图片'); return; }
      const r = new FileReader();
      r.onerror = () => H.toast('图片读取失败');
      r.onload = () => {
        if(!alive()) return;
        stopLive();
        state.customScene = String(r.result || '');
        state.sceneLabel = '导入的照片';
        liveBtn.hidden = false;
        showScene();
        H.toast('图片已放进取景器，按快门拍下');
      };
      r.readAsDataURL(file);
    }

    /* ---------------- 合照贴纸（画面里可多张） ---------------- */
    function findPlaced(id){ return state.placed.filter(p => p.id === id)[0] || null; }
    function selectedPlaced(){ return findPlaced(state.selPlaced); }
    function paintPlaced(){
      const items = state.placed;
      const ids = {};
      items.forEach(p => { ids[p.id] = 1; });
      plBox.querySelectorAll('.cam-placed').forEach(n => { if(!ids[n.dataset.p]) n.remove(); });
      items.forEach((p, idx) => {
        let img = plBox.querySelector('[data-p="' + p.id + '"]');
        if(!img){
          img = document.createElement('img');
          img.className = 'cam-placed';
          img.dataset.p = p.id;
          img.alt = '';
          img.draggable = false;
          bindPlaced(img);
          plBox.appendChild(img);
        }
        if(p.src && img.getAttribute('src') !== p.src) img.src = p.src;
        img.style.zIndex = String(3 + idx);
        img.style.left = (p.x * 100).toFixed(2) + '%';
        img.style.top = (p.y * 100).toFixed(2) + '%';
        img.style.width = (p.scale * 100).toFixed(2) + '%';
        img.style.opacity = String(p.alpha);
        img.style.transform = 'translate(-50%,-50%) rotate(' + p.rot + 'deg) scaleX(' + (p.flip ? -1 : 1) + ')';
        img.classList.toggle('on', p.id === state.selPlaced);
      });
      const on = items.length > 0;
      pill.classList.toggle('on', on);
      pill.querySelector('span').textContent = on ? ('已入镜 · ' + items.length) : '和 TA 合照';
      paintTune();
      if(state.placed.some(p => !p.src)){
        const pending = state.placed.filter(p => !p.src);
        pending.forEach(p => {
          resolveRef(p.ref).then(src => {
            if(!src || !alive()) return;
            p.src = src;
            paintPlaced();
          });
        });
      }
    }
    function paintTune(){
      const box = $('#cam-tune', el);
      if(!box) return;
      const p = selectedPlaced();
      box.hidden = !p;
      if(!p) return;
      const size = $('#cam-tune-size', el), rot = $('#cam-tune-rot', el), al = $('#cam-tune-alpha', el);
      if(size) size.value = String(Math.round(p.scale * 100));
      if(rot) rot.value = String(Math.round(p.rot));
      if(al) al.value = String(Math.round(p.alpha * 100));
      const flip = $('#cam-tune-flip', el);
      if(flip) flip.classList.toggle('on', !!p.flip);
    }
    function bindPlaced(img){
      const ptrs = new Map();
      let drag = null, twist = null;
      const posOf = () => [...ptrs.values()];
      function startTwist(){
        const [a, b] = posOf();
        const p = findPlaced(img.dataset.p);
        if(!a || !b || !p){ twist = null; return; }
        twist = {
          d: Math.hypot(a.x - b.x, a.y - b.y) || 1,
          ang: Math.atan2(b.y - a.y, b.x - a.x),
          scale: p.scale,
          rot: p.rot
        };
        drag = null;
      }
      img.addEventListener('pointerdown', e => {
        e.stopPropagation();
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        state.selPlaced = img.dataset.p;
        paintPlaced();
        if(ptrs.size > 1){ startTwist(); return; }
        const p = findPlaced(img.dataset.p);
        if(!p) return;
        const r = frame.getBoundingClientRect();
        drag = { id: e.pointerId, r, ox: p.x - (e.clientX - r.left) / r.width, oy: p.y - (e.clientY - r.top) / r.height };
        try { img.setPointerCapture(e.pointerId); } catch(err){}
        img.classList.add('dragging');
      });
      img.addEventListener('pointermove', e => {
        if(!ptrs.has(e.pointerId)) return;
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const p = findPlaced(img.dataset.p);
        if(!p) return;
        if(twist && ptrs.size >= 2){
          const [a, b] = posOf();
          if(!a || !b) return;
          const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          p.scale = clamp(twist.scale * d / twist.d, .08, 1.6);
          let rot = twist.rot + (ang - twist.ang) * 180 / Math.PI;
          while(rot > 180) rot -= 360;
          while(rot < -180) rot += 360;
          p.rot = Math.round(rot);
          paintPlaced();
          return;
        }
        if(!drag || e.pointerId !== drag.id) return;
        const r = drag.r;
        p.x = clamp((e.clientX - r.left) / r.width + drag.ox, .03, .97);
        p.y = clamp((e.clientY - r.top) / r.height + drag.oy, .03, .97);
        paintPlaced();
      });
      function up(e){
        ptrs.delete(e.pointerId);
        if(drag && e.pointerId === drag.id){
          drag = null;
          img.classList.remove('dragging');
          saveCam();
        }
        if(twist && ptrs.size < 2){ twist = null; saveCam(); }
      }
      img.addEventListener('pointerup', up);
      img.addEventListener('pointercancel', up);
      img.addEventListener('dblclick', e => {
        e.stopPropagation();
        const p = findPlaced(img.dataset.p);
        if(!p) return;
        p.flip = !p.flip;
        paintPlaced();
        saveCam();
      });
    }
    function addPlaced(lib){
      if(!lib){ H.toast('先在贴纸库里选一张'); return null; }
      if(state.placed.length >= 6){ H.toast('画面里最多 6 张，先收起一张'); return null; }
      const src = lib.src || refSrc(lib.ref);
      if(!src){ H.toast('贴纸还没读出来，稍等一下'); return null; }
      const spots = [
        { x: .30, y: .72 }, { x: .70, y: .72 }, { x: .50, y: .58 },
        { x: .18, y: .55 }, { x: .82, y: .55 }, { x: .50, y: .84 }
      ];
      const spot = spots[state.placed.length % spots.length];
      const p = {
        id: uid('pl'), ref: lib.ref, src,
        x: spot.x, y: spot.y,
        scale: .38, rot: 0, flip: false, alpha: 1
      };
      state.placed.push(p);
      state.selPlaced = p.id;
      paintPlaced();
      saveCam();
      return p;
    }
    function removePlaced(id){
      state.placed = state.placed.filter(p => p.id !== id);
      if(state.selPlaced === id) state.selPlaced = state.placed.length ? state.placed[state.placed.length - 1].id : '';
      paintPlaced();
      paintSheet();
      saveCam();
    }
    function saveCam(){
      try {
        const active = activeItem();
        localStorage.setItem(KEY_CAM, JSON.stringify({
          sticker: active ? active.ref : '',
          stickers: state.stickers.map(s => ({ id: s.id, ref: s.ref, name: s.name, at: s.at })),
          activeId: state.activeId,
          placed: state.placed.map(p => ({
            id: p.id, ref: p.ref, x: p.x, y: p.y,
            scale: p.scale, rot: p.rot, flip: p.flip, alpha: p.alpha
          })),
          ratio: state.ratio,
          grid: state.grid,
          timer: state.timer,
          flash: state.flash,
          zoom: state.zoom,
          mirror: state.mirrorSave,
          stamp: state.stamp,
          stampPos: state.stampPos,
          stampStyle: state.stampStyle,
          keepPlaced: state.keepPlaced,
          mode: state.mode
        }));
      } catch(e) {}
    }
    function resolveRef(ref){
      return new Promise(resolve => {
        if(!ref) return resolve('');
        if(/^data:/.test(ref)) return resolve(ref);
        const st = window.Y && window.Y.store;
        if(!st || !st.media) return resolve('');
        let direct = '';
        try { direct = st.media.src(ref) || ''; } catch(e) {}
        if(direct) return resolve(direct);
        if(st.media.isRef(ref) && st.media.getRaw){
          st.media.getRaw(st.media.nameFrom(ref)).then(v => resolve(v || ''), () => resolve(''));
          return;
        }
        resolve('');
      });
    }
    /* 同步取地址：IndexedDB 图片启动后已在内存里，取不到就返回空，稍后异步补 */
    function refSrc(ref){
      if(!ref) return '';
      const st = window.Y && window.Y.store;
      if(st && st.media){
        try { const s = st.media.src(ref); if(s) return s; } catch(e){}
      }
      return /^data:/.test(ref) ? ref : '';
    }
    function activeItem(){
      return state.stickers.filter(s => s.id === state.activeId)[0] || null;
    }
    function paintLib(){
      const box = $('#cam-lib', el);
      if(!box) return;
      const items = state.stickers;
      const count = $('#cam-lib-count', el);
      if(count) count.textContent = items.length ? items.length + ' 张' : '还没有贴纸';
      box.innerHTML = items.map(s => {
        const src = refSrc(s.ref);
        return '<div class="cam-lib-item' + (s.id === state.activeId ? ' on' : '') + '" data-sticker="' + H.esc(s.id) + '">' +
          (src ? '<img src="' + H.esc(src) + '" alt="">' : '<span class="cam-lib-loading">…</span>') +
          '<em>' + H.esc(s.name || '贴纸') + '</em>' +
          '<button class="cam-lib-del" type="button" data-del="' + H.esc(s.id) + '" aria-label="删除 ' + H.esc(s.name || '贴纸') + '">×</button>' +
        '</div>';
      }).join('') +
        '<button class="cam-lib-add" type="button" id="cam-lib-add">＋<em>一次多张</em></button>';
      /* 还没进内存的引用异步补图 */
      items.forEach(s => {
        if(refSrc(s.ref)) return;
        resolveRef(s.ref).then(src => {
          if(!src || !alive()) return;
          const img = box.querySelector('[data-sticker="' + s.id.replace(/"/g, '\\"') + '"]');
          if(img && !img.querySelector('img')){
            const ph = img.querySelector('.cam-lib-loading');
            const node = document.createElement('img');
            node.src = src;
            node.alt = '';
            if(ph) ph.replaceWith(node); else img.prepend(node);
          }
        });
      });
    }
    async function loadCamState(){
      let d = null;
      try { d = JSON.parse(localStorage.getItem(KEY_CAM)); } catch(e){}
      if(!d || typeof d !== 'object') return;
      /* 拍摄设置 */
      if(RATIOS[d.ratio]) state.ratio = d.ratio;
      if(typeof d.grid === 'boolean') state.grid = d.grid;
      if(d.timer === 0 || d.timer === 3 || d.timer === 10) state.timer = d.timer;
      if(typeof d.flash === 'boolean') state.flash = d.flash;
      if(typeof d.mirror === 'boolean') state.mirrorSave = d.mirror;
      if(typeof d.stamp === 'boolean') state.stamp = d.stamp;
      if(['br', 'bl', 'tr', 'tl'].indexOf(d.stampPos) >= 0) state.stampPos = d.stampPos;
      if(d.stampStyle === 'dark' || d.stampStyle === 'light') state.stampStyle = d.stampStyle;
      if(typeof d.keepPlaced === 'boolean') state.keepPlaced = d.keepPlaced;
      if(d.mode === 'video') state.mode = 'video';
      const z = Number(d.zoom);
      if(isFinite(z)) state.zoom = clamp(z, 1, 4);

      /* 贴纸库：老版本只有一张 sticker，自动收进库里 */
      const lib = Array.isArray(d.stickers)
        ? d.stickers.filter(s => s && typeof s.ref === 'string' && s.ref).map((s, i) => ({
            id: String(s.id || ('s' + i)),
            ref: s.ref,
            name: String(s.name || ('贴纸 ' + (i + 1))).slice(0, 24),
            at: Number(s.at) || Date.now()
          }))
        : [];
      let migrated = false;
      if(!lib.length && d.sticker){
        lib.push({ id: 's-legacy', ref: String(d.sticker), name: '贴纸', at: Date.now() });
        migrated = true;
      }
      state.stickers = lib;
      const want = lib.filter(s => s.id === d.activeId)[0] || lib[0];
      state.activeId = want ? want.id : '';

      /* 画面里的贴纸：只存引用，进来再异步取图；未开「记住画面贴纸」时每次进来都是空的 */
      state.placed = (state.keepPlaced && Array.isArray(d.placed))
        ? d.placed.filter(p => p && typeof p.ref === 'string' && p.ref).map((p, i) => ({
            id: String(p.id || ('pl' + i)),
            ref: p.ref,
            src: refSrc(p.ref),
            x: clamp(Number(p.x) || .5, .03, .97),
            y: clamp(Number(p.y) || .7, .03, .97),
            scale: clamp(Number(p.scale) || .38, .08, 1.6),
            rot: clamp(Number(p.rot) || 0, -180, 180),
            flip: !!p.flip,
            alpha: clamp(isFinite(Number(p.alpha)) ? Number(p.alpha) : 1, .2, 1)
          }))
        : [];
      state.selPlaced = state.placed.length ? state.placed[state.placed.length - 1].id : '';
      if(migrated) saveCam();

      paintFlash(); paintTimer(); paintGrid(); paintRatios();
      paintZoom(); paintEv(); paintSetup(); paintMode(); applyLook();
      paintStampOpts();
      layoutFrame();
      paintLib();
      paintPlaced();
      /* 每张图异步补 src */
      state.placed.forEach(p => {
        if(p.src) return;
        resolveRef(p.ref).then(src => {
          if(!src || !alive()) return;
          p.src = src;
          paintPlaced();
        });
      });
      if(want && !refSrc(want.ref)) resolveRef(want.ref);
    }
    function paintSheet(){
      paintLib();
      const active = activeItem();
      const hasLib = !!(active && (active.src || refSrc(active.ref)));
      const peer = (H.contact && H.contact('chat').name) || 'TA';
      const go = $('#cam-sheet-go', el);
      go.disabled = !hasLib;
      go.textContent = '问 ' + peer.slice(0, 6) + ' 一起拍';
      const self = $('#cam-self', el);
      if(self){ self.hidden = false; self.disabled = !hasLib; self.textContent = '放进画面'; }
      $('#cam-sheet-off', el).textContent = state.placed.length ? '全部收起' : '取消';
      $('#cam-sheet-tip', el).textContent = state.placed.length
        ? '画面里 ' + state.placed.length + ' 张：拖动换位置，双指缩放/旋转，双击翻转。'
        : (hasLib ? '已选中一张，点「放进画面」，或让 TA 自己决定。' : '点「一次多张」把贴纸传进来，之后随时换。');
      paintTune();
    }
    function openSheet(){
      sheet.hidden = false;
      sayClear();
      paintSheet();
    }
    function closeSheet(){ sheet.hidden = true; }
    /* 合照面板里 TA 的回应 */
    function sayShow(text, typing){
      const box = $('#cam-say', el);
      const t = $('#cam-say-text', el);
      if(!box || !t) return;
      box.hidden = false;
      box.classList.toggle('typing', !!typing);
      t.textContent = typing ? '正在输入…' : String(text || '');
    }
    function sayClear(){
      const box = $('#cam-say', el);
      if(box) box.hidden = true;
    }
    /* 字卡库 → 自行添加 → 聊天 的主字卡，就是 TA 会说的话 */
    function chatProfileId(){
      try {
        const c = JSON.parse(localStorage.getItem(KEY_CHAT));
        return (c && c.profile && c.profile.id) || 'ta';
      } catch(e){ return 'ta'; }
    }
    function mainCardTexts(){
      const M = window.Y && window.Y.materials;
      if(!M || !M.pool) return [];
      try {
        if(M.invalidate) M.invalidate();
        const out = [];
        ['import.主字卡'].forEach(path => {
          M.pool(chatProfileId(), path).forEach(it => {
            const t = String((it && (it.text || it.title || it.name)) || '').replace(/\s+/g, ' ').trim();
            if(t) out.push(t);
          });
        });
        return out;
      } catch(e){ return []; }
    }
    function replyCfg(){
      try {
        if (window.Y && window.Y.reply) {
          const c = window.Y.reply.load();
          return (window.Y.reply.cfgFor) ? window.Y.reply.cfgFor('chat', c) : c;
        }
        return null;
      } catch(e){ return null; }
    }
    function replyDelay(cfg){
      const pace = (cfg && window.Y && window.Y.reply && window.Y.reply.paceFor)
        ? window.Y.reply.paceFor('chat', cfg) : (cfg && cfg.pace);
      const min = pace ? pace.min : 2, max = pace ? pace.max : 6;
      const span = Math.max(0, max - min);
      return clamp((min + Math.random() * span) * 1000, 900, 3600);
    }

    /* ---------------- 贴纸库 ---------------- */
    function readImage(file){
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ''));
        r.onerror = () => reject(r.error);
        r.readAsDataURL(file);
      });
    }
    function selectSticker(id){
      const item = state.stickers.filter(s => s.id === id)[0] || null;
      state.activeId = item ? item.id : '';
      if(item && !refSrc(item.ref)){
        resolveRef(item.ref).then(() => {
          if(alive() && state.activeId === id) paintSheet();
        });
      }
      paintLib();
      paintSheet();
      saveCam();
    }
    function removeSticker(id){
      const item = state.stickers.filter(s => s.id === id)[0];
      state.stickers = state.stickers.filter(s => s.id !== id);
      /* 画面里用到这张的也一起收掉，免得刷新后引用丢失 */
      if(item) state.placed = state.placed.filter(p => p.ref !== item.ref);
      try {
        const M = window.Y && window.Y.store && window.Y.store.media;
        if(item && M && M.isRef(item.ref) && M.remove) M.remove(M.nameFrom(item.ref));
      } catch(e){}
      if(state.activeId === id) state.activeId = state.stickers[0] ? state.stickers[0].id : '';
      if(!findPlaced(state.selPlaced)) state.selPlaced = state.placed.length ? state.placed[state.placed.length - 1].id : '';
      paintPlaced();
      paintLib();
      paintSheet();
      saveCam();
      H.toast('贴纸已删除');
    }
    async function addStickers(files){
      const YI = window.YanioImgSource;
      const list = Array.from(files || []).map(f => (f && YI && YI.fixMime) ? YI.fixMime(f) : f)
        .filter(f => f && (/^image\//.test(String(f.type || '').toLowerCase()) ||
          /\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|apng|svg|tiff?)$/i.test(String(f.name || ''))));
      if(!list.length){ H.toast('选图片才能当贴纸'); return; }
      const room = 60 - state.stickers.length;
      if(room <= 0){ H.toast('贴纸库满了，先删几张'); return; }
      const take = list.slice(0, Math.min(room, 12));
      if(list.length > take.length) H.toast('一次最多加 12 张，先加这些');
      let firstId = '', added = 0;
      for(let i = 0; i < take.length; i++){
        const f = take[i];
        if(f.size > 25e6){ H.toast('「' + String(f.name || '图片').slice(0, 10) + '」太大了，跳过'); continue; }
        let dataUrl = '';
        try { dataUrl = await readImage(f); } catch(e){ continue; }
        if(!dataUrl) continue;
        if(!alive()) break;
        const id = uid('s');
        let ref = dataUrl;
        try {
          const M = window.Y && window.Y.store && window.Y.store.media;
          if(M) ref = await M.put('cam-sticker-' + id, dataUrl);
        } catch(e){}
        if(!alive()){ if(added) saveCam(); return; }
        const name = String(f.name || '贴纸').replace(/\.[^.]+$/, '').replace(/\s+/g, ' ').trim().slice(0, 24) || '贴纸';
        state.stickers.push({ id, ref, name, at: Date.now() });
        if(!firstId) firstId = id;
        added++;
      }
      if(!alive()){ if(added) saveCam(); return; }
      if(!firstId){ H.toast('这次没加进来，换张图片试试'); return; }
      selectSticker(firstId);
      H.toast('已加入 ' + added + ' 张贴纸');
    }
    function placeSelf(){
      const item = activeItem();
      if(!item){ H.toast('先在贴纸库里选一张'); return; }
      const p = addPlaced(item);
      if(!p) return;
      paintSheet();
      H.toast('放进画面了 · 可再放几张，或关掉面板拖动');
    }
    async function requestTogether(){
      if(asking) return;
      const item = activeItem();
      if(!item || !(item.src || refSrc(item.ref))){
        H.toast('先在贴纸库里选一张');
        return;
      }
      const go = $('#cam-sheet-go', el);
      const peer = (H.contact && H.contact('chat').name) || 'TA';
      const cfg = replyCfg();
      const pool = mainCardTexts();
      const rn = cfg ? cfg.rn : null;
      /* 回复设置里开了「已读不回」，这次可能就等不到回应 */
      const silent = !!(rn && rn.on && Math.random() * 100 < rn.pct);
      asking = true;
      go.disabled = true;
      go.textContent = '正在问 ' + peer + '…';
      sayShow('', true);
      await wait(replyDelay(cfg));
      if(!alive()){ asking = false; return; }
      /* 等回复的这段时间里关掉面板，就当没问 */
      if(sheet.hidden){ asking = false; return; }
      if(silent){
        sayShow(peer + ' 看了消息，没有回。', false);
        go.disabled = false;
        go.textContent = '再问一次';
        asking = false;
        return;
      }
      const line = pool.length ? pool[Math.floor(Math.random() * pool.length)] : '';
      if(Math.random() < .84){
        sayShow(line || '好啊，站你旁边。', false);
        addPlaced(item);
        go.textContent = '再请一张';
        await wait(700);
        if(alive()){
          paintSheet();
          H.toast(peer + ' 站到你旁边了 · 可拖动贴纸');
        }
      } else {
        sayShow(line || '现在不太想拍照。', false);
        go.disabled = false;
        go.textContent = '再问一次';
      }
      asking = false;
    }

    /* ---------------- 拍摄设置 ---------------- */
    function openSetup(){ setup.hidden = false; paintSetup(); }
    function closeSetup(){ setup.hidden = true; }

    /* ---------------- 拍照 ---------------- */
    function drawCover(x, media, sw, sh, W, Hh, mirror, zoom){
      const scale = Math.max(W / sw, Hh / sh) * (zoom || 1);
      const w = sw * scale, h = sh * scale;
      x.save();
      if(mirror){ x.translate(W, 0); x.scale(-1, 1); }
      x.drawImage(media, (W - w) / 2, (Hh - h) / 2, w, h);
      x.restore();
    }
    function stampText(){
      const d = new Date(), p = H.pad;
      return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate()) + '  ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }
    function snap(){
      if(state.busy) return;
      state.busy = true;
      if(state.flash) playFlash();
      const shot = capture();
      state.busy = false;
      if(!shot){ H.toast('拍照失败了，再试一次'); return; }
      state.shot = Object.assign(shot, { base: shot.src, filter: 'none', baked: {} });
      state.saved = false;
      state.sent = false;
      showReview();
    }
    /* 把当前画面画进任意 canvas：单拍、连拍、录像共用一套 */
    function renderFrame(x, W, Hh){
      x.save();
      x.fillStyle = '#121212';
      x.fillRect(0, 0, W, Hh);
      /* 曝光补偿：和实时画面同一套亮度；没有闪光灯的摄像头用提高亮度模拟屏幕补光 */
      let bright = 1 + (Number(state.ev) || 0) * 0.15;
      if(state.flash && !(state.live && state.torchReady)) bright += .18;
      try { x.filter = 'brightness(' + bright.toFixed(3) + ') contrast(1.06) saturate(1.04)'; } catch(e){}
      try {
        if(state.live && video.videoWidth){
          drawCover(x, video, video.videoWidth, video.videoHeight, W, Hh, state.facing === 'front' && state.mirrorSave, state.zoom);
        } else if(scene.naturalWidth){
          drawCover(x, scene, scene.naturalWidth, scene.naturalHeight, W, Hh, false, state.zoom);
        }
      } catch(e) {}
      try { x.filter = 'none'; } catch(e){}
      /* 画面里的贴纸：按各自的中心、缩放、旋转、翻转和透明度画进去 */
      try {
        state.placed.forEach(p => {
          const img = plBox.querySelector('[data-p="' + p.id + '"]');
          if(!img || !img.complete || !img.naturalWidth) return;
          const sw = p.scale * W;
          const sh = sw * img.naturalHeight / img.naturalWidth;
          x.save();
          x.globalAlpha = p.alpha;
          x.translate(p.x * W, p.y * Hh);
          x.rotate(p.rot * Math.PI / 180);
          if(p.flip) x.scale(-1, 1);
          x.drawImage(img, -sw / 2, -sh / 2, sw, sh);
          x.restore();
        });
      } catch(e) {}
      /* 时间戳水印 */
      try {
        if(state.stamp){
          const size = Math.max(18, Math.round(W * 0.03));
          const pad = Math.round(Math.min(W, Hh) * 0.038);
          const dark = state.stampStyle === 'dark';
          let tx = W - pad, ty = Hh - pad, align = 'right';
          if(state.stampPos === 'bl'){ tx = pad; align = 'left'; }
          else if(state.stampPos === 'tr'){ ty = pad + size; }
          else if(state.stampPos === 'tl'){ tx = pad; ty = pad + size; align = 'left'; }
          x.font = '600 ' + size + 'px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
          x.textAlign = align;
          x.textBaseline = 'alphabetic';
          x.fillStyle = dark ? 'rgba(255,255,255,.42)' : 'rgba(0,0,0,.38)';
          x.fillText(stampText(), tx + 2, ty + 2);
          x.fillStyle = dark ? 'rgba(20,20,20,.92)' : 'rgba(255,255,255,.92)';
          x.fillText(stampText(), tx, ty);
        }
      } catch(e) {}
      x.restore();
    }
    function capture(){
      const conf = RATIOS[state.ratio] || RATIOS['3:4'];
      const W = conf.out[0], Hh = conf.out[1];
      const c = document.createElement('canvas');
      c.width = W; c.height = Hh;
      renderFrame(c.getContext('2d'), W, Hh);
      let src = '';
      try { src = c.toDataURL('image/jpeg', .84); } catch(e){}
      if(!src) return null;
      return { src, at: Date.now(), label: state.live ? '相机' : state.sceneLabel, together: state.placed.length > 0 };
    }
    let counting = false, cancelCountFn = null;
    function countdown(sec){
      return new Promise(resolve => {
        const node = $('#cam-countdown', el);
        let n = sec;
        node.hidden = false;
        node.textContent = n;
        node.classList.remove('tick');
        void node.offsetWidth;
        node.classList.add('tick');
        setStatus('定时 ' + sec + ' 秒 · 再按快门取消');
        const finish = ok => {
          clearInterval(t);
          node.hidden = true;
          if(cancelCountFn === cancel) cancelCountFn = null;
          resolve(ok);
        };
        const cancel = () => finish(false);
        cancelCountFn = cancel;
        const t = setInterval(() => {
          if(!alive()){ finish(false); return; }
          n--;
          if(n <= 0){ finish(true); return; }
          node.textContent = n;
          node.classList.remove('tick');
          void node.offsetWidth;
          node.classList.add('tick');
        }, 1000);
      });
    }
    async function onShutter(){
      if(counting){
        if(cancelCountFn) cancelCountFn();
        return;
      }
      if(state.busy || !review.hidden || !alive()) return;
      if(state.timer){
        counting = true;
        state.busy = true;
        const ok = await countdown(state.timer);
        state.busy = false;
        counting = false;
        if(!alive()) return;
        if(!ok){ setStatus('定时已取消'); H.toast('定时已取消'); return; }
        setStatus(state.live ? '实时取景 · ' + facingLabel() : '模拟取景 · ' + state.sceneLabel);
      }
      snap();
    }
    /* 按住快门连拍 */
    let burst = null, holdTimer = null, suppressClick = false;
    function startBurst(){
      if(burst) return;
      burst = { n: 0, timer: 0 };
      if(state.flash) playFlash();
      if(navigator.vibrate){ try { navigator.vibrate(18); } catch(e){} }
      const tick = () => {
        if(!burst || burst.n >= 8){ stopBurst(); return; }
        const shot = capture();
        if(shot){ burst.n++; saveBurst(shot, burst.n); }
        burst.timer = setTimeout(tick, 300);
      };
      tick();
    }
    function stopBurst(){
      if(!burst) return;
      clearTimeout(burst.timer);
      const n = burst.n;
      burst = null;
      if(n) H.toast('连拍 ' + n + ' 张 · 已存进相册');
    }
    /* 写入相册统一走媒体库 Blob 管线：生成缩略图并检查保存结果，失败就回滚 */
    async function storeShotPhoto(input, meta, opts){
      const M = window.Y && window.Y.store && window.Y.store.media;
      if(!M || typeof M.savePhoto !== 'function') throw new Error('media');
      const res = await M.savePhoto('photo', input, opts || {});
      if(!res || !res.ref) throw new Error('empty');
      const photo = { id: meta.id, src: res.ref, cap: meta.cap || '新照片', cat: meta.cat || '', at: Date.now() };
      if(meta.kind) photo.kind = meta.kind;
      if(res.thumb) photo.thumb = res.thumb;
      H.S.photos.unshift(photo);
      if(H.save() === false){
        try {
          const arr = H.S.photos;
          for(let i = arr.length - 1; i >= 0; i--){ if(arr[i] && arr[i].id === photo.id){ arr.splice(i, 1); break; } }
          if(M.removeIfUnused){
            Promise.resolve(M.removeIfUnused(res.ref)).catch(function(){});
            if(res.thumb) Promise.resolve(M.removeIfUnused(res.thumb)).catch(function(){});
          }
        } catch(e){}
        H.toast('相册没有保存成功，可能是本地存储空间不足');
        return null;
      }
      return photo;
    }
    async function saveBurst(shot, n){
      const id = uid('p');
      try {
        const saved = await storeShotPhoto(shot.src, { id: id, cap: '连拍 ' + n }, { maxSide: 1280 });
        if(saved && alive()) updateThumb();
      } catch(e){}
    }
    /* ---------------- 录像 ---------------- */
    function paintMode(){
      el.querySelectorAll('#cam-modes [data-mode]').forEach(b => {
        b.classList.toggle('on', b.dataset.mode === state.mode);
      });
      const s = $('#shutter', el);
      if(s) s.classList.toggle('video', state.mode === 'video');
      if(s) s.setAttribute('aria-label', state.mode === 'video' ? '开始录像' : '拍照');
      if(state.mode === 'video'){
        setStatus(state.live ? '录像 · 点快门开始，最多 10 秒' : '模拟取景录像 · 点快门开始');
      } else {
        setStatus(state.live ? '实时取景 · ' + facingLabel() : '模拟取景 · ' + state.sceneLabel);
      }
    }
    function setMode(mode){
      if(mode !== 'photo' && mode !== 'video') return;
      if(recording) stopRec();
      if(state.mode === mode){ paintMode(); return; }
      state.mode = mode;
      paintMode();
      saveCam();
    }
    function toggleMode(){ setMode(state.mode === 'video' ? 'photo' : 'video'); }
    function blobToDataUrl(blob){
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ''));
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
    }
    let recording = null;
    function stopRec(){
      if(!recording) return;
      const r = recording;
      recording = null;
      cancelAnimationFrame(r.raf);
      clearInterval(r.timer);
      try { r.media.stop(); } catch(e){}
      try { r.stream.getTracks().forEach(t => t.stop()); } catch(e){}
      stage.classList.remove('recording');
      const badge = $('#cam-rec', el);
      if(badge) badge.hidden = true;
      setStatus('正在保存录像…');
    }
    function startRec(){
      if(recording) return;
      if(!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream){
        H.toast('这个浏览器不支持录像');
        return;
      }
      const conf = RATIOS[state.ratio] || RATIOS['3:4'];
      /* 录像降到 720 高，文件小一点，保存更快 */
      let W = conf.out[0], Hh = conf.out[1];
      const scale = Math.min(1, 720 / Hh);
      W = Math.round(W * scale) & ~1;
      Hh = Math.round(Hh * scale) & ~1;
      const c = document.createElement('canvas');
      c.width = W; c.height = Hh;
      const x = c.getContext('2d');
      let stream, media;
      try {
        stream = c.captureStream(24);
        const types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
        const mime = types.filter(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t))[0] || '';
        media = mime ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2200000 })
                     : new MediaRecorder(stream);
      } catch(e){
        H.toast('录像启动失败');
        return;
      }
      const chunks = [];
      media.ondataavailable = ev => { if(ev.data && ev.data.size) chunks.push(ev.data); };
      media.onstop = async () => {
        let blob = null;
        try { blob = new Blob(chunks, { type: 'video/webm' }); } catch(e){}
        if(!blob || !blob.size){ H.toast('这段没录上'); if(alive()) paintMode(); return; }
        const id = uid('p');
        /* 录完直接以 Blob 写库，不再把整段录像转成 base64；同时截当前画面当宫格封面 */
        let poster = '';
        try { poster = c.toDataURL('image/jpeg', .78); } catch(e){}
        let saved = null;
        try {
          saved = await storeShotPhoto(blob, { id: id, cap: '录像', kind: 'video' }, { video: true, poster: poster });
        } catch(e){ H.toast('录像保存失败'); }
        if(!saved){ if(alive()) paintMode(); return; }
        if(alive()){
          updateThumb();
          paintMode();
          H.toast('录像已存进相册');
        }
      };
      media.start(300);
      recording = { media, stream, c, x, W, Hh, t0: Date.now(), raf: 0, timer: 0 };
      stage.classList.add('recording');
      setStatus('正在录像 · 最多 10 秒，点快门停止');
      const badge = $('#cam-rec', el), label = $('#cam-rec-time', el);
      if(badge) badge.hidden = false;
      const tick = () => {
        if(!recording) return;
        const sec = (Date.now() - recording.t0) / 1000;
        if(label) label.textContent = sec.toFixed(1) + 's';
        if(sec >= 10) stopRec();
      };
      tick();
      recording.timer = setInterval(tick, 100);
      const loop = () => {
        if(!recording) return;
        renderFrame(recording.x, recording.W, recording.Hh);
        recording.raf = requestAnimationFrame(loop);
      };
      loop();
      if(navigator.vibrate){ try { navigator.vibrate(16); } catch(e){} }
    }

    /* ---------------- 预览 / 保存 / 发送 ---------------- */
    function camLabel(key, fallback){
      return typeof H.camLabel === 'function' ? (H.camLabel(key, fallback) || fallback) : fallback;
    }
    function paintReview(){
      const save = review.querySelector('[data-act="save"]');
      const send = review.querySelector('[data-act="send"]');
      const retake = review.querySelector('[data-act="retake"]');
      save.classList.toggle('done', state.saved);
      send.classList.toggle('done', state.sent);
      save.innerHTML = (state.saved ? icon('check') : '') + camLabel('save', state.saved ? '已保存' : '保存到相册');
      send.innerHTML = (state.sent ? icon('check') : '') + camLabel('send', state.sent ? '已发送' : '发送给 TA');
      retake.textContent = (state.saved || state.sent) ? camLabel('retake', '返回相机') : camLabel('retakeIdle', '重拍');
    }
    function showReview(){
      closeSheet();
      closeSetup();
      review.hidden = false;
      shotImg.src = state.shot.base || state.shot.src;
      shotImg.style.filter = '';
      capInput.value = '';
      markFilter('none');
      const btn = $('#cam-cat', el);
      if(btn){ btn.dataset.v = ''; btn.textContent = '未分类'; paintCat(); }
      const post = $('#cam-post', el);
      if(post){ post.disabled = false; post.textContent = '发到动态'; }
      state.posted = false;
      paintReview();
    }
    function closeReview(){
      review.hidden = true;
      state.shot = null;
      state.saved = false;
      state.sent = false;
      state.saving = false;
      state.posted = false;
      capInput.value = '';
      if(state.live) flashFocus();
    }
    /* ---------------- 滤镜 ---------------- */
    const FILTERS = {
      none: '',
      mono: 'grayscale(1) contrast(1.04)',
      warm: 'sepia(.42) saturate(1.28) brightness(1.03)',
      cool: 'saturate(1.06) hue-rotate(-10deg) brightness(1.02)',
      fade: 'contrast(.9) brightness(1.06) saturate(.78)'
    };
    function markFilter(key){
      el.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('on', b.dataset.filter === key));
    }
    function setShotSrc(src, key){
      state.shot.src = src;
      state.shot.filter = key;
      shotImg.src = src;
      state.saved = false;
      state.sent = false;
      paintReview();
      markFilter(key);
    }
    /* 滤镜：点下去只改预览上的 CSS filter，立刻出效果（不再每次点都开大图画布 + toDataURL，
       连续点不同滤镜还会被异步 onload 乱序回写，看起来就是效果在跳、很卡）。
       真正保存 / 发送 / 发动态时再按当前滤镜烘焙一次。 */
    function filterShot(key){
      if(!state.shot || !FILTERS.hasOwnProperty(key)) return;
      state.shot.filter = key;
      state.shot.src = state.shot.base || state.shot.src;
      shotImg.style.filter = FILTERS[key] || '';
      markFilter(key);
      state.saved = false;
      state.sent = false;
      paintReview();
    }
    function bakeShot(key){
      const s = state.shot;
      if(!s) return Promise.resolve('');
      const base = s.base || s.src;
      if(!key || key === 'none' || !FILTERS[key]) return Promise.resolve(base);
      if(!s.baked) s.baked = {};
      if(s.baked[key]) return Promise.resolve(s.baked[key]);
      return new Promise(function(resolve){
        const img = new Image();
        let done = false;
        function finish(v){ if(done) return; done = true; resolve(v || base); }
        img.onerror = function(){ finish(base); };
        img.onload = function(){
          try {
            const max = 2400;
            const k = Math.min(1, max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round((img.naturalWidth || 1) * k));
            c.height = Math.max(1, Math.round((img.naturalHeight || 1) * k));
            const x = c.getContext('2d');
            try { x.filter = FILTERS[key]; } catch(e){}
            x.drawImage(img, 0, 0, c.width, c.height);
            let out = '';
            try { out = c.toDataURL('image/jpeg', .86); } catch(e){}
            if(out){ s.baked[key] = out; finish(out); return; }
          } catch(e){}
          finish(base);
        };
        img.src = base;
      });
    }
    function shotOutputSrc(){
      if(!state.shot) return Promise.resolve('');
      const key = state.shot.filter || 'none';
      return bakeShot(key).then(function(src){
        if(state.shot){ state.shot.src = src; }
        return src;
      });
    }
    /* 拍完直接发到动态：图片进 IndexedDB，动态里只存引用 */
    async function postShot(){
      if(!state.shot || state.posted) return;
      const shot = state.shot;
      const btn = $('#cam-post', el);
      if(btn && btn.disabled) return;
      if(btn){ btn.disabled = true; btn.textContent = '正在发…'; }
      const id = uid('m');
      try {
        let ref = await shotOutputSrc();
        if(state.shot !== shot) return;
        try {
          const M = window.Y && window.Y.store && window.Y.store.media;
          if(M) ref = await M.put('moment-' + id, ref);
        } catch(e){}
        if(state.shot !== shot) return;
        const cap = capValue() || (shot.together ? '和 TA 的合照' : '刚刚拍的');
        const post = { id, text: cap, at: Date.now(), photo: ref };
        H.S.moments.unshift(post);
        H.save();
        if(H.social && typeof H.social.onMyPost === 'function'){
          try { H.social.onMyPost(post); } catch(e) {}
        }
        state.posted = true;
        if(btn){ btn.disabled = false; btn.textContent = '已发到动态'; }
        H.toast('已发到动态');
      } catch(e) {
        if(state.shot === shot && btn){ btn.disabled = false; btn.textContent = '发到动态'; }
        H.toast('发布失败，请重试');
      }
    }
    async function saveShot(){
      if(!state.shot || state.saved || state.saving) return;
      const shot = state.shot;
      state.saving = true;
      const id = uid('p');
      try {
        let src = await shotOutputSrc();
        if(state.shot !== shot) return;
        const cap = capValue() || (shot.together ? '和 TA 的合照' : ('刚刚 · ' + (state.live ? '相机' : state.sceneLabel)));
        const cat = pickedCat();
        const photo = await storeShotPhoto(src, { id: id, cap: cap, cat: cat }, { maxSide: 1280 });
        if(state.shot !== shot) return;
        if(!photo) return;
        state.saved = true;
        if(!alive()) return;
        paintReview();
        updateThumb();
        H.toast(cat ? '已保存到相册 · ' + cat : '已保存到相册');
      } catch(e) {
        if(state.shot === shot) H.toast('保存失败，请重试');
      } finally {
        if(state.shot === shot) state.saving = false;
      }
    }
    function readChat(){
      let d = null;
      try { d = JSON.parse(localStorage.getItem(KEY_CHAT)); } catch(e){}
      if(!d || typeof d !== 'object') d = {};
      if(!Array.isArray(d.messages)) d.messages = [];
      if(!d.profile){
        d.profile = { id: 'ta', name: '联系人', me: '用户', status: 'yanio · 在线', avatarImg: '', signature: '' };
      }
      if(!d.meta) d.meta = { used: {}, lastReplyAt: 0, statusAt: Date.now() };
      if(!d.v) d.v = 1;
      return d;
    }
    async function sendShot(){
      if(!state.shot || state.sent) return;
      const shot = state.shot;
      const btn = review.querySelector('[data-act="send"]');
      if(btn.disabled) return;
      btn.disabled = true;
      const dataUrl = await shotOutputSrc();
      if(state.shot !== shot){ btn.disabled = false; return; }
      const caption = capValue() || (shot.together ? '合照' : '');
      /* 宿主可接管发送（梦角手机里以 TA 的身份把照片发到聊天） */
      if(typeof H.camSend === 'function'){
        try { await H.camSend({ src: dataUrl, text: caption }); if(state.shot === shot){ state.sent = true; paintReview(); } H.toast(camLabel('sentToast', '已发送 · 去聊天看看')); }
        catch(e){ H.toast('发送失败，请重试'); }
        btn.disabled = false;
        return;
      }
      const id = 'cam-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let ref = dataUrl;
      try {
        if(window.Y && window.Y.store && window.Y.store.media){
          ref = await window.Y.store.media.put(id, dataUrl);
        }
      } catch(e) {}
      if(state.shot !== shot){ btn.disabled = false; return; }
      const d = readChat();
      d.messages.push({ id, from: 'me', kind: 'pic', img: ref, text: caption, at: Date.now(), fav: false, taFav: 0 });
      try {
        localStorage.setItem(KEY_CHAT, JSON.stringify(d));
        if(H.msgActions && H.msgActions.autoSaveToAlbum) {
          try { H.msgActions.autoSaveToAlbum(ref, caption || '聊天图片'); } catch(e2) {}
        }
        if(state.shot === shot){ state.sent = true; paintReview(); }
        H.toast('已发送给 TA · 在 TA 手机的聊天里能看到');
      } catch(e) {
        H.toast('聊天记录这次没发出去，请稍后再试');
      }
      btn.disabled = false;
    }

    /* ---------------- 交互绑定 ---------------- */
    $('#cam-flash', el).addEventListener('click', () => {
      state.flash = !state.flash;
      paintFlash();
      saveCam();
      applyTorch();
      if(state.flash && state.live && !state.torchReady){
        setStatus('实时取景 · 这个摄像头没有闪光灯，拍照时用屏幕补光');
      } else if(state.flash && !state.live){
        setStatus('模拟取景 · 拍照时会闪一下');
      }
    });
    $('#cam-timer', el).addEventListener('click', () => {
      state.timer = state.timer === 0 ? 3 : state.timer === 3 ? 10 : 0;
      paintTimer();
      saveCam();
      H.toast(state.timer ? '定时 ' + state.timer + ' 秒' : '定时已关闭');
    });
    $('#cam-grid', el).addEventListener('click', () => {
      state.grid = !state.grid;
      paintGrid();
      saveCam();
    });
    $('#cam-import', el).addEventListener('click', () => $('#cam-file', el).click());
    $('#cam-more', el).addEventListener('click', openSetup);
    $('#cam-file', el).addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      importScene(f);
    });
    $('#cam-ratios', el).addEventListener('click', e => {
      const b = e.target.closest('[data-ratio]');
      if(b) setRatio(b.dataset.ratio);
    });
    $('#cam-flip', el).addEventListener('click', async () => {
      if(state.live || state.pending){
        state.facing = state.facing === 'front' ? 'back' : 'front';
        stage.classList.toggle('front', state.facing === 'front');
        await startLive();
      } else {
        useScene(state.sceneIndex + 1);
        H.toast('模拟场景 · ' + state.sceneLabel + '（可在设置里挑）');
      }
    });
    liveBtn.addEventListener('click', () => startLive());
    const shutterBtn = $('#shutter', el);
    shutterBtn.addEventListener('click', () => {
      if(suppressClick){ suppressClick = false; return; }
      if(state.mode === 'video'){
        if(recording) stopRec(); else startRec();
        return;
      }
      onShutter();
    });
    shutterBtn.addEventListener('pointerdown', () => {
      if(state.mode === 'video') return;
      if(!review.hidden || state.timer || counting) return;
      holdTimer = setTimeout(() => {
        holdTimer = null;
        suppressClick = true;
        startBurst();
      }, 420);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => {
      shutterBtn.addEventListener(ev, () => {
        if(holdTimer){ clearTimeout(holdTimer); holdTimer = null; }
        if(burst) stopBurst();
      });
    });
    $('#cam-modes', el).addEventListener('click', e => {
      const b = e.target.closest('[data-mode]');
      if(b) setMode(b.dataset.mode);
    });
    thumb.addEventListener('click', () => { stopLive(); if(burst) stopBurst(); if(recording) stopRec(); H.openApp('album'); });
    review.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if(!b) return;
      if(b.dataset.act === 'retake') closeReview();
      else if(b.dataset.act === 'save') saveShot();
      else if(b.dataset.act === 'send') sendShot();
    });
    $('#cam-filters', el).addEventListener('click', e => {
      const b = e.target.closest('[data-filter]');
      if(b) filterShot(b.dataset.filter);
    });
    $('#cam-post', el).addEventListener('click', postShot);
    const catSel = $('#cam-cat', el);
    if(catSel) catSel.addEventListener('click', onCatChange);
    capInput.addEventListener('keydown', e => {
      if(e.key === 'Enter'){ e.preventDefault(); capInput.blur(); }
    });

    /* 变焦 / 曝光 */
    $('#cam-zoom', el).addEventListener('click', cycleZoom);
    $('#cam-ev', el).addEventListener('input', e => {
      state.ev = clamp(Number(e.target.value) || 0, -2, 2);
      paintEv();
    });
    $('#cam-ev', el).addEventListener('dblclick', () => { state.ev = 0; paintEv(); });

    /* 点按对焦 / 双击变焦 / 长按锁定 AE-AF */
    const focusTap = $('#cam-focus-tap', el);
    let press = null, lastTap = 0, moved = false, activePtr = 0;
    focusTap.addEventListener('pointerdown', e => {
      activePtr++;
      moved = false;
      if(activePtr > 1){
        if(press){ clearTimeout(press.t); press = null; }
        return;
      }
      press = {
        x: e.clientX, y: e.clientY,
        t: setTimeout(() => {
          press = null;
          if(alive()) lockAt(e.clientX, e.clientY);
        }, 480)
      };
    });
    focusTap.addEventListener('pointermove', e => {
      if(!press) return;
      if(Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10){
        moved = true;
        clearTimeout(press.t);
        press = null;
      }
    });
    focusTap.addEventListener('pointerup', e => {
      const multi = activePtr > 1;
      activePtr = Math.max(0, activePtr - 1);
      if(multi || !press) return;
      clearTimeout(press.t);
      press = null;
      if(moved || e.pointerType === 'mouse' && e.button !== 0) return;
      const now = Date.now();
      if(now - lastTap < 300){ lastTap = 0; cycleZoom(); return; }
      lastTap = now;
      if(state.locked) unlockFocus();
      else focusAt(e.clientX, e.clientY);
    });
    focusTap.addEventListener('pointercancel', () => {
      activePtr = Math.max(0, activePtr - 1);
      if(press){ clearTimeout(press.t); press = null; }
    });

    /* 双指捏合变焦（同时跟踪所有指针） */
    const pts = new Map();
    let pinch = null;
    function stageDown(e){
      if(e.target.closest('button') && !e.target.closest('#cam-focus-tap')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if(pts.size === 2){
        const arr = [...pts.values()];
        pinch = { d: dist(arr[0], arr[1]), z: state.zoom };
      }
    }
    function stageMove(e){
      if(!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if(pinch && pts.size >= 2){
        const arr = [...pts.values()];
        const ratio = dist(arr[0], arr[1]) / pinch.d;
        setZoom(pinch.z * ratio);
      }
    }
    function stageUp(e){
      const had = pts.delete(e.pointerId);
      if(pinch && pts.size < 2){
        pinch = null;
        if(had) saveCam();
      }
    }
    stage.addEventListener('pointerdown', stageDown);
    stage.addEventListener('pointermove', stageMove);
    stage.addEventListener('pointerup', stageUp);
    stage.addEventListener('pointercancel', stageUp);
    stage.addEventListener('wheel', e => {
      if(review.hidden === false) return;
      if(!e.deltaY) return;
      e.preventDefault();
      setZoom(state.zoom + (e.deltaY < 0 ? .1 : -.1));
      clearTimeout(stage._wt);
      stage._wt = setTimeout(saveCam, 300);
    }, { passive: false });

    /* 拍摄设置 */
    $('#cam-setup-x', el).addEventListener('click', closeSetup);
    setup.addEventListener('click', e => { if(e.target === setup) closeSetup(); });
    $('#cam-mirror', el).addEventListener('click', () => {
      state.mirrorSave = !state.mirrorSave;
      paintSetup();
      saveCam();
      H.toast(state.mirrorSave ? '自拍会存成镜像' : '自拍存成正像');
    });
    $('#cam-stamp', el).addEventListener('click', () => {
      state.stamp = !state.stamp;
      paintSetup();
      saveCam();
      H.toast(state.stamp ? '拍照会带上时间戳' : '时间戳已关闭');
    });
    $('#cam-keep', el).addEventListener('click', () => {
      state.keepPlaced = !state.keepPlaced;
      paintSetup();
      saveCam();
      H.toast(state.keepPlaced ? '下次打开保留画面贴纸' : '下次打开清空画面贴纸');
    });
    $('#cam-scene-chips', el).addEventListener('click', e => {
      const b = e.target.closest('[data-scene]');
      if(!b) return;
      useScene(Number(b.dataset.scene));
      closeSetup();
      H.toast('模拟取景 · ' + state.sceneLabel);
    });
    $('#cam-stamp-pos', el).addEventListener('click', e => {
      const b = e.target.closest('[data-stamppos]');
      if(!b) return;
      state.stampPos = b.dataset.stamppos;
      paintStampOpts();
      saveCam();
    });
    $('#cam-stamp-style', el).addEventListener('click', e => {
      const b = e.target.closest('[data-stampstyle]');
      if(!b) return;
      state.stampStyle = b.dataset.stampstyle;
      paintStampOpts();
      saveCam();
    });

    /* 合照面板 */
    pill.addEventListener('click', openSheet);
    $('#cam-sheet-x', el).addEventListener('click', closeSheet);
    sheet.addEventListener('click', e => { if(e.target === sheet) closeSheet(); });
    $('#cam-sheet-off', el).addEventListener('click', () => {
      if(state.placed.length){
        state.placed = [];
        state.selPlaced = '';
        paintPlaced();
        saveCam();
        closeSheet();
        H.toast('贴纸都收起来了');
      } else {
        closeSheet();
      }
    });
    $('#cam-sheet-go', el).addEventListener('click', requestTogether);
    $('#cam-self', el).addEventListener('click', placeSelf);
    /* 贴纸库：点选、删除、一次传多张 */
    $('#cam-lib', el).addEventListener('click', e => {
      const del = e.target.closest('[data-del]');
      if(del){ e.preventDefault(); removeSticker(del.dataset.del); return; }
      if(e.target.closest('#cam-lib-add')){ $('#cam-sticker-file', el).click(); return; }
      const item = e.target.closest('[data-sticker]');
      if(item) selectSticker(item.dataset.sticker);
    });
    $('#cam-sticker-file', el).addEventListener('change', e => {
      /* 先拷成数组：清空 input.value 会把 FileList 一起清掉 */
      const files = Array.prototype.slice.call(e.target.files || []);
      e.target.value = '';
      if(files.length) addStickers(files);
    });
    /* 画面里选中的贴纸：大小 / 旋转 / 透明 / 翻转 / 置顶 / 移除 */
    function tuneSelected(fn){
      const p = selectedPlaced();
      if(!p) return;
      fn(p);
      paintPlaced();
    }
    $('#cam-tune-size', el).addEventListener('input', e => tuneSelected(p => {
      p.scale = clamp(Number(e.target.value) / 100, .08, 1.6);
    }));
    $('#cam-tune-rot', el).addEventListener('input', e => tuneSelected(p => {
      p.rot = clamp(Number(e.target.value) || 0, -180, 180);
    }));
    $('#cam-tune-alpha', el).addEventListener('input', e => tuneSelected(p => {
      p.alpha = clamp(Number(e.target.value) / 100, .2, 1);
    }));
    ['#cam-tune-size', '#cam-tune-rot', '#cam-tune-alpha'].forEach(sel => {
      $(sel, el).addEventListener('change', saveCam);
    });
    $('#cam-tune-flip', el).addEventListener('click', () => {
      tuneSelected(p => { p.flip = !p.flip; });
      saveCam();
    });
    $('#cam-tune-front', el).addEventListener('click', () => {
      const p = selectedPlaced();
      if(!p) return;
      state.placed = state.placed.filter(x => x.id !== p.id).concat(p);
      paintPlaced();
      saveCam();
    });
    $('#cam-tune-del', el).addEventListener('click', () => {
      if(state.selPlaced) removePlaced(state.selPlaced);
    });

    /* ---------------- 初始化 ---------------- */
    paintFlash();
    paintTimer();
    paintGrid();
    paintRatios();
    paintZoom();
    paintEv();
    paintLock();
      paintPlaced();
      paintSetup();
      paintMode();
      updateThumb();
    scene.src = SCENES[0].src;
    layoutFrame();
    loadCamState();
    startLive();
    requestAnimationFrame(layoutFrame);

    const onResize = () => { if(alive()) layoutFrame(); };
    window.addEventListener('resize', onResize);

    /* 键盘：空格快门、Esc 关预览/面板、F 翻转、G 网格、T 定时、L 闪光、+/- 变焦 */
    function onKey(e){
      if(!alive()) return;
      const tag = (e.target && e.target.tagName || '').toLowerCase();
      if(tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if(e.key === 'Escape'){
        if(!review.hidden){ closeReview(); }
        else if(!sheet.hidden){ closeSheet(); }
        else if(!setup.hidden){ closeSetup(); }
        else return;
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if(!review.hidden) return;
      if(e.key === ' ' || e.code === 'Space'){
        e.preventDefault();
        if(state.mode === 'video'){ if(recording) stopRec(); else startRec(); }
        else onShutter();
        return;
      }
      const k = String(e.key || '').toLowerCase();
      if(k === 'f'){ $('#cam-flip', el).click(); e.preventDefault(); }
      else if(k === 'g'){ $('#cam-grid', el).click(); e.preventDefault(); }
      else if(k === 't'){ $('#cam-timer', el).click(); e.preventDefault(); }
      else if(k === 'l'){ $('#cam-flash', el).click(); e.preventDefault(); }
      else if(k === '+' || k === '='){ setZoom(state.zoom + .5, true); e.preventDefault(); }
      else if(k === '-'){ setZoom(state.zoom - .5, true); e.preventDefault(); }
    }
    document.addEventListener('keydown', onKey, true);

    /* 面板关掉 / 切到别的应用时关掉摄像头，别一直占着 */
    const watch = setInterval(() => {
      if(!alive()){
        stopLive();
        if(burst) stopBurst();
        if(recording) stopRec();
        if(state.mode !== 'photo'){ state.mode = 'photo'; }
        clearInterval(watch);
        window.removeEventListener('resize', onResize);
        document.removeEventListener('keydown', onKey, true);
      }
    }, 800);
  }

  H.register('camera', { title: '相机', build: buildCamera });
})();
