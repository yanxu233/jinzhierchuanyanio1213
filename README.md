# yanio

**唯一入口：`index.html`。** 桌面、聊天、TA 的手机都在这一页里切换，地址栏不变，根目录没有第二个 HTML。

- 桌面：三页 4×2 宫格（第一页 聊天 / 动态 / qchat / vchat / 相册 / 相机 / 字卡库 / 设置；第二页 日历 / 收藏 / 统计 / 指南针 / 心跳 / 联系人 / 查手机 / 被查岗；第三页 阅读 / 迷宫 / 斗地主 / 大富翁 / 信箱 / 雪迹 / 问心 / 触碰），底部 Dock：通话 / 短信 / 浏览器 / 音乐。
- 通话：通讯录只有聊天里的联系人，可拨号呼叫；语音 / 视频是模拟通话，不能打字，按住说话 + 换表情，联系人用主字卡回话。
- 短信：只和联系人的单线页面，联系人按聊天里的节奏回复。
- 聊天：点桌面「聊天」进入「言 / 序」字卡对话；左上角 `‹ yanio` 回桌面。
- TA 的手机：只从桌面「查手机」进入；右上角 `×` 回桌面。

## 运行

```bash
cd yanio
python -m http.server 4173
# 打开 http://127.0.0.1:4173/
```

直接双击 `index.html` 也能看大部分内容；上传图片 / 手机里的本地图片建议用本地服务器。

提交前跑一遍自检（CI 跑的是同一条命令）：

```bash
python tools/check-site.py
```

## 内测公告

首次打开页面要输内测口令（由作者私发）；进入后每次打开页面都会弹出这张纸白公告，内容如下：

**yanio · 初雪内测**
作者 · 小红书 @言序（1842523578）
字卡传讯网站本质只是工具，建议根据个人习惯调整概率和适应使用。

1. **本次内测** — UI 仿手机，动态仿黑 X，短信仿 iMessage。桌面、聊天、查手机三套视图已经打通，其余功能边用边修。内测期间功能与版号会频繁变化，重要记录请自己留一份备份。
2. **使用须知** — 禁止任何许愿功能。禁止二传链接。禁止二传内测密码。
3. **未成年人使用的责任** — 未满 18 周岁，禁止使用本站。未成年人违规使用的，相关责任由其本人及监护人承担。
4. **灵感** — 随机回复的基础逻辑、基础框架，灵感来源为 milk 字卡 · 小红书 @milk（2777299956）。
5. **网络已有想法** — 以下功能源于网络上已有的类似想法，但设计均由我独立完成：换头像，灵感来自看到网络上有人提议小手机想要 chat 自己换头像。**本网站不是小手机，二次玄梦梦女网站字卡传讯。**

## 部署

纯静态，无构建：仓库根目录直接发布到 GitHub Pages（Settings → Pages → Deploy from a branch → `main` / `root`）。
所有资源都是相对路径，项目站点 `https://<user>.github.io/<repo>/` 下可直接用；Pages 自带 HTTPS，手机上相机 / 麦克风才可用。
`_legacy/` 与 `.zcode/` 不进仓库（见 `.gitignore`）。

## 结构（无构建，一功能一文件）

```
index.html              唯一入口：桌面 + 站内路由
views/chat/index.html   聊天视图（内部页，iframe 加载）
views/phone/index.html  TA 的手机视图（内部页）
src/shared/             跨视图共享：config util store art materials
src/home/               桌面：core + 每个面板一个文件
src/chat/               聊天：core status favorites settings
src/phone/              手机外壳/数据 + apps/ 下 10 个应用
src/css/home|chat|phone 样式按功能拆分
assets/                 内置图片
docs/collab-log.md      协作日志（只记变更）
tools/check-site.py     静态自检（资源 / 路径 / JSON / JS 语法 / 存储键）
.github/workflows/      push 即跑的同一套检查
_legacy/                旧版与拆分前快照（不参与运行；本地保留，不进仓库）
AGENTS.md               多 AI 并行协作规则
FILEMAP.md              功能 → 源文件 → 归属
```

改哪个功能就只改对应文件，刷新页面即可；不需要构建。

## 数据

仍保存在浏览器本地：

- `yanio.chat.v1`、`yanio.chat.style.v1`、`yanio.chat.cleared.v1`
- `yanio.glass.home.v1`
- `yanio.phone.v1.<charId>`、`yanio.materials.v1.<charId>`、`yanio.prefs.v1`
- `yanio.reply.v1`（桌面「设置 → 回复设置」，聊天页读取）
- `yanio.beta.v1`（内测解锁状态与公告已读版号）
- IndexedDB `yanio-media`

## 注意

- 聊天和手机是 `index.html` 内的视图（`views/*/index.html` 由 iframe 懒加载），不要做成用户直接访问的第二入口。
- 不要改存储键与数据结构；不要改三个入口 HTML 的脚本/样式顺序。
- 旧的 `chat.html` / `app.html` 构建产物与一次性脚本已归档到 `_legacy/old-build/`（仅本地，不进仓库）。
