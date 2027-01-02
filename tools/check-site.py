#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""yanio 静态站点检查（不构建、无依赖）。

用法：
    python tools/check-site.py

检查项：
1. 三个入口 HTML 引用的本地资源都存在（大小写敏感：GitHub Pages 跑在 Linux 上）
2. 没有以 / 开头的绝对路径（项目站点在 /<repo>/ 子路径下会 404）
3. manifest.webmanifest 的图标存在，version.json / manifest 能被解析
4. JS 语法（本机有 node 时逐个 node --check）
5. 运行时不引用 _legacy/
6. 代码里用到的 yanio.* 存储键都在 AGENTS.md「数据键」表里登记
7. CSS 花括号成对（漏掉 } 会把后面整段规则吞掉）

退出码：0 通过，1 失败。CI 只跑这一条命令。
"""
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Windows 控制台默认 GBK，输出中文/符号会崩；统一成 UTF-8。
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

ENTRIES = ['index.html', 'views/chat/index.html', 'views/phone/index.html']
SKIP_DIRS = {'_legacy', '.git', '.zcode', 'node_modules', '__pycache__'}
TEXT_SUFFIXES = ('.html', '.js', '.css', '.json', '.webmanifest', '.md')
EXTERNAL = ('http:', 'https:', '//', 'data:', 'mailto:', 'tel:', 'javascript:')

problems = []


def rel(path):
    return os.path.relpath(path, ROOT).replace(os.sep, '/')


def read(rel_path):
    with open(os.path.join(ROOT, rel_path), encoding='utf-8') as fh:
        return fh.read()


def project_files(suffixes=None):
    """遍历参与构建/运行的文本文件（跳过本地归档与工具目录）。"""
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for name in sorted(filenames):
            if suffixes and not name.endswith(tuple(suffixes)):
                continue
            yield os.path.join(dirpath, name)


def exists_exact(rel_path):
    """逐段比对大小写（Windows 的 os.path.exists 不区分大小写，会漏报）。"""
    cur = ROOT
    for part in rel_path.split('/'):
        if part in ('', '.'):
            continue
        if part == '..' or not os.path.isdir(cur):
            return False
        try:
            names = os.listdir(cur)
        except OSError:
            return False
        if part not in names:
            return False
        cur = os.path.join(cur, part)
    return os.path.isfile(cur)


def check_refs():
    entry = None
    for entry in ENTRIES:
        if not os.path.isfile(os.path.join(ROOT, entry)):
            problems.append('缺少入口文件：%s' % entry)
            continue
        base = os.path.dirname(entry)
        text = read(entry)

        for m in re.finditer(r'<script([^>]*)>([\s\S]*?)</script\s*>', text, flags=re.I):
            attrs, body = m.group(1), m.group(2)
            if 'data-idb-defer' in attrs or 'idb-storage.js' in attrs:
                continue
            if 'script[data-idb-defer]' in body:
                continue
            problems.append('%s: 入口脚本需延迟到 IndexedDB 就绪后执行（type="text/plain" data-idb-defer）' % entry)

        for m in re.finditer(r'(?:src|href)\s*=\s*"([^"]*)"', text):
            url = m.group(1).strip()
            if not url or url.startswith(('#',) + EXTERNAL):
                continue
            path = url.split('?')[0].split('#')[0]
            if not path:
                continue
            if path.startswith('/'):
                problems.append('%s: 绝对路径 %s（项目站点子路径下会 404）' % (entry, url))
                continue
            target = os.path.normpath(os.path.join(base, path)).replace(os.sep, '/')
            if target.startswith('../') or not exists_exact(target):
                problems.append('%s: 引用不存在或越界 %s' % (entry, url))

        # 路由脚本里拼出来的内部视图地址（'views/chat/index.html?v=...'）
        for m in re.finditer(r"['\"](views/[^'\"]+)['\"]", text):
            path = m.group(1).split('?')[0]
            if not exists_exact(path):
                problems.append('%s: 路由引用不存在 %s' % (entry, m.group(1)))


def check_build_stamp():
    """构建号与资源内容哈希：
    1) version.json 的 build = 入口 <meta name=yanio-build>（自动防回退自证用）；
    2) 三份入口里所有资源引用 `path?v=` 必须等于该文件当前内容的 SHA-1 前 10 位
       （由 tools/stamp.py / release.py 生成）。内容没改的 URL 不变，浏览器与 SW 可
       跨发版直接命中缓存；改过的文件哈希变化自然换 URL，避免拿到旧资源。
       漏盖章直接红，防止改了 js/css 但 URL 没变导致线上一直吃旧缓存。
    """
    tools_dir = os.path.dirname(os.path.abspath(__file__))
    if tools_dir not in sys.path:
        sys.path.insert(0, tools_dir)
    import cachebust  # noqa: E402
    try:
        with open(os.path.join(ROOT, 'version.json'), encoding='utf-8') as fh:
            build = str(json.load(fh).get('build') or '').strip()
    except Exception:  # noqa: BLE001 - check_manifest 已经报过解析错误
        return
    if not build:
        problems.append('version.json: 缺少 build')
        return

    for entry in ENTRIES:
        if not os.path.isfile(os.path.join(ROOT, entry)):
            continue
        text = read(entry)
        bad = []
        base = os.path.dirname(entry)
        # 只认「文件路径? v=值」这种真引用，避免把注释里的举例文本算进来
        for m in re.finditer(r"([A-Za-z0-9_@./-]+\.(?:js|css|html|webmanifest))\?v=([^\"'\s&>]+)", text):
            ref, token = m.group(1), m.group(2)
            target = os.path.normpath(os.path.join(base, ref)).replace(os.sep, '/')
            full = os.path.join(ROOT, target)
            if not os.path.isfile(full):
                continue  # check_refs 会报不存在
            want = cachebust.content_hash(target)
            if token != want:
                bad.append('%s?v=%s(应为 %s)' % (ref, token, want))
        if bad:
            problems.append('%s: 缓存串与文件内容哈希不一致：%s（改完资源请运行 python tools/stamp.py）'
                            % (entry, '；'.join(sorted(set(bad)))))
        meta = re.search(r'<meta\s+name="yanio-build"\s+content="([^"]*)"', text)
        if entry == 'index.html':
            if not meta:
                problems.append('index.html: 缺少 <meta name="yanio-build">（自动防回退靠它自证版本）')
            elif meta.group(1).strip() != build:
                problems.append('index.html: meta yanio-build=%s 与 version.json 的 build=%s 不一致'
                                % (meta.group(1).strip(), build))
        elif meta and meta.group(1).strip() != build:
            problems.append('%s: meta yanio-build=%s 与 version.json 的 build=%s 不一致'
                            % (entry, meta.group(1).strip(), build))


def check_manifest():
    for name in ('manifest.webmanifest', 'version.json'):
        path = os.path.join(ROOT, name)
        if not os.path.isfile(path):
            problems.append('缺少 %s' % name)
            continue
        try:
            with open(path, encoding='utf-8') as fh:
                data = json.load(fh)
        except Exception as exc:  # noqa: BLE001 - 直接把解析错误报出来
            problems.append('%s 不是合法 JSON：%s' % (name, exc))
            continue
        if name == 'manifest.webmanifest':
            for icon in data.get('icons', []):
                src = str(icon.get('src', '')).split('?')[0]
                if src and not exists_exact(src):
                    problems.append('manifest.webmanifest: 图标不存在 %s' % src)


def check_js_syntax():
    node = shutil.which('node')
    if not node:
        print('· 跳过 JS 语法检查（没有 node）')
        return
    failed = 0
    for path in project_files(('.js',)):
        try:
            r = subprocess.run([node, '--check', path], capture_output=True, text=True, timeout=30)
        except Exception as exc:  # noqa: BLE001
            problems.append('%s: node --check 无法执行（%s）' % (rel(path), exc))
            failed += 1
            continue
        if r.returncode != 0:
            msg = (r.stderr or r.stdout or '').strip().splitlines()
            detail = msg[0] if msg else '语法错误'
            problems.append('%s: %s' % (rel(path), detail))
            failed += 1
    if not failed:
        print('· JS 语法检查通过')


def check_legacy():
    for path in project_files(TEXT_SUFFIXES):
        name = rel(path)
        if name.startswith(('AGENTS.md', 'FILEMAP.md', 'README.md', 'docs/')):
            continue  # 文档里提到 _legacy 是正常的
        try:
            text = open(path, encoding='utf-8').read()
        except (UnicodeDecodeError, OSError):
            continue
        if '_legacy/' in text:
            problems.append('%s: 运行时引用了 _legacy/（不进仓库，会 404）' % name)


def data_keys_in_docs():
    """从 AGENTS.md「数据键」小节抽出已登记的键（归一化 <charId> 这类占位）。"""
    text = read('AGENTS.md')
    start = text.find('## 数据键')
    if start < 0:
        problems.append('AGENTS.md: 找不到「数据键」小节')
        return set()
    end = text.find('\n## ', start + 1)
    section = text[start:end if end > 0 else len(text)]
    keys = set()
    for token in re.findall(r'yanio\.[A-Za-z0-9_.<>-]+', section):
        token = re.sub(r'<[^>]*>', '', token).rstrip('.-')
        if token:
            keys.add(token)
    return keys


def check_data_keys():
    documented = data_keys_in_docs()
    used = {}
    for path in project_files(('.js',)):
        try:
            text = open(path, encoding='utf-8').read()
        except (UnicodeDecodeError, OSError):
            continue
        for token in re.findall(r'yanio\.[A-Za-z0-9_.-]+', text):
            token = token.rstrip('.-')
            if token and not documented_match(token, documented):
                used.setdefault(token, rel(path))
    for token, where in sorted(used.items()):
        problems.append('%s: 存储键 %s 没在 AGENTS.md「数据键」表登记' % (where, token))


def documented_match(token, documented):
    """token 与登记的键相等，或互为前缀（`yanio.status` 是前缀检测，`.name` 是字段）。"""
    for key in documented:
        if token == key or token.startswith(key + '.') or key.startswith(token + '.'):
            return True
    return False


def check_typing_scope():
    """顶栏状态行与消息里的输入气泡都叫过 .typing：
    messages.css 里一条 `.typing{display:none}` 会把「正在输入…」整行打没。
    哨兵：气泡的 .typing 规则必须限定在 .chat 下；顶栏状态只允许用 st-typing。"""
    css = read('src/css/chat/messages.css')
    for no, line in enumerate(css.splitlines(), 1):
        s = line.strip()
        if '.typing' not in s or s.startswith('/*') or s.startswith('*'):
            continue
        selector = s.split('{')[0]
        for part in selector.split(','):
            part = part.strip()
            if '.typing' in part and not part.startswith('.chat .typing'):
                problems.append('%s:%d: .typing 规则没限定在 .chat 下（会连顶栏状态行一起 display:none）' % ('src/css/chat/messages.css', no))
    for name in ('src/chat/core.js', 'src/chat/status.js'):
        text = read(name)
        for bad in ("classList.add('typing')", "classList.remove('typing')", "classList.contains('typing')"):
            if bad in text:
                problems.append('%s: 顶栏状态不得复用 .typing 类，用 st-typing（会被气泡样式打中）' % name)


def check_style_gate():
    """跨机型「裸 HTML 闪回」门禁：从三份入口与手机聊天应用抽真实函数跑行为量具。
    样式加载退化成 media="print" 或嵌套框恢复固定秒数盲掀开时直接红。"""
    node = shutil.which('node')
    if not node:
        print('· 跳过样式门禁量具（没有 node）')
        return
    script = os.path.join(ROOT, 'tools', 'test-style-gate.js')
    if not os.path.isfile(script):
        problems.append('缺少 tools/test-style-gate.js（样式门禁量具）')
        return
    try:
        r = subprocess.run([node, script], capture_output=True, text=True, timeout=60)
    except Exception as exc:  # noqa: BLE001
        problems.append('tools/test-style-gate.js 无法执行（%s）' % exc)
        return
    if r.returncode != 0:
        tail = (r.stdout + '\n' + r.stderr).strip().splitlines()[-6:]
        problems.append('样式门禁量具未通过：%s' % ' / '.join(tail))
    else:
        print('· 样式门禁量具通过')


def check_snow_unread():
    """雪迹未读收口回归：进入板块 / 打开雪地 / 回复作品 / 新作入库 650ms 竞态。
    多机型反馈过「已阅已回复、点开板块后仍显示未读」，被覆盖回退时直接红。"""
    node = shutil.which('node')
    if not node:
        print('· 跳过雪迹未读量具（没有 node）')
        return
    script = os.path.join(ROOT, 'tools', 'test-snow-read.js')
    if not os.path.isfile(script):
        problems.append('缺少 tools/test-snow-read.js（雪迹未读量具）')
        return
    try:
        r = subprocess.run([node, script], capture_output=True, text=True, timeout=60)
    except Exception as exc:  # noqa: BLE001
        problems.append('tools/test-snow-read.js 无法执行（%s）' % exc)
        return
    if r.returncode != 0:
        tail = (r.stdout + '\n' + r.stderr).strip().splitlines()[-6:]
        problems.append('雪迹未读量具未通过：%s' % ' / '.join(tail))
    else:
        print('· 雪迹未读量具通过')


def check_xueji_render():
    """雪迹打开回归：带笔画（旧 / 压感）作品和坏对象都不能让雪迹 build 抛错。
    0.4.32–0.4.33 曾漏掉 strokeGeom 定义，叠加错误内容哈希缓存，让多机型「雪迹打不开」；
    文件被覆盖回退时量具直接红。"""
    node = shutil.which('node')
    if not node:
        print('· 跳过雪迹打开量具（没有 node）')
        return
    script = os.path.join(ROOT, 'tools', 'test-xueji-render.js')
    if not os.path.isfile(script):
        problems.append('缺少 tools/test-xueji-render.js（雪迹打开量具）')
        return
    try:
        r = subprocess.run([node, script], capture_output=True, text=True, timeout=60)
    except Exception as exc:  # noqa: BLE001
        problems.append('tools/test-xueji-render.js 无法执行（%s）' % exc)
        return
    if r.returncode != 0:
        tail = (r.stdout + '\n' + r.stderr).strip().splitlines()[-6:]
        problems.append('雪迹打开量具未通过：%s' % ' / '.join(tail))
    else:
        print('· 雪迹打开量具通过')


def check_notify_dispatch():
    """系统通知发送链路回归：postId 未定义（0.4.26–0.4.36 全机型后台不弹窗）、
    强制测试、showNotification / getNotifications / 头像 / Web Lock 悬住与降级链。
    通知相关代码被覆盖回退时直接红。"""
    node = shutil.which('node')
    if not node:
        print('· 跳过系统通知链路量具（没有 node）')
        return
    script = os.path.join(ROOT, 'tools', 'test-notify.js')
    if not os.path.isfile(script):
        problems.append('缺少 tools/test-notify.js（系统通知链路量具）')
        return
    try:
        r = subprocess.run([node, script], capture_output=True, text=True, timeout=60)
    except Exception as exc:  # noqa: BLE001
        problems.append('tools/test-notify.js 无法执行（%s）' % exc)
        return
    if r.returncode != 0:
        tail = (r.stdout + '\n' + r.stderr).strip().splitlines()[-6:]
        problems.append('系统通知链路量具未通过：%s' % ' / '.join(tail))
    else:
        print('· 系统通知链路量具通过')


def check_css_braces():
    """CSS 花括号必须成对：漏一个 `}` 会让解析器把后面的规则整段吞掉（手机夜间样式曾中招）。"""
    for path in project_files(('.css',)):
        try:
            text = open(path, encoding='utf-8').read()
        except (UnicodeDecodeError, OSError):
            continue
        out = []
        i, n = 0, len(text)
        while i < n:
            if text.startswith('/*', i):
                j = text.find('*/', i + 2)
                i = n if j < 0 else j + 2
            elif text[i] in ('"', "'"):
                q = text[i]
                i += 1
                while i < n and text[i] != q:
                    i += 2 if text[i] == '\\' else 1
                i += 1
            else:
                out.append(text[i])
                i += 1
        clean = ''.join(out)
        opened, closed = clean.count('{'), clean.count('}')
        if opened != closed:
            problems.append('%s: CSS 花括号不成对（{=%d, }=%d）' % (rel(path), opened, closed))


def main():
    check_refs()
    check_manifest()
    check_build_stamp()
    check_js_syntax()
    check_legacy()
    check_data_keys()
    check_typing_scope()
    check_css_braces()
    check_style_gate()
    check_snow_unread()
    check_xueji_render()
    check_notify_dispatch()

    if problems:
        print('检查失败：%d 个问题' % len(problems))
        for p in problems:
            print('  [x] %s' % p)
        return 1

    print('检查通过：入口引用、路径、JSON、JS 语法、CSS 花括号、_legacy 隔离、存储键、构建号一致全部正常')
    return 0


if __name__ == '__main__':
    sys.exit(main())
