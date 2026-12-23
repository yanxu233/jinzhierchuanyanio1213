#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""内容哈希缓存串工具（无构建步骤，发版 / 开发改完资源后手动跑 tools/stamp.py）。

三份入口 HTML 里的本地资源引用 `path?v=<token>` 统一改成文件内容 SHA-1 前 10 位：
- 内容没改 → URL 不变，浏览器 HTTP 缓存 / Service Worker 直接命中，不再每次发版重下；
- 内容改过 → token 自动变化，形成新 URL，不会拿到旧缓存；
- 依赖顺序：先盖章 views/chat、views/phone，再盖章 index.html（这样 index 里引用
  内部视图 HTML 的 ?v= 哈希的是已盖好资源串的视图文档本身）。
sw.js 仍走构建号（由 index.html 动态拼 `sw.js?v=<build>`），不在此处理。
"""
import hashlib
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# 必须先叶子视图、后根入口：index.html 引用了两个视图文档的哈希
ENTRIES = ['views/chat/index.html', 'views/phone/index.html', 'index.html']

# 只匹配「文件名(带扩展名)?v=值」；注释里单独出现 ?v= 不会命中
REF_RE = re.compile(r'([A-Za-z0-9_@./-]+\.(?:js|css|html|webmanifest))\?v=([^"\'&\s>]+)')




def content_hash(rel_path):
    """按 LF 归一后的字节算哈希：Windows 检出 CRLF 与 CI / git blob 的 LF 必须得到同一个串。"""
    with open(os.path.join(ROOT, rel_path), 'rb') as fh:
        data = fh.read().replace(b'\r\n', b'\n')
    return hashlib.sha1(data).hexdigest()[:10]


def stamp_text(text, entry_rel):
    base = os.path.dirname(entry_rel)

    def repl(m):
        ref = m.group(1)
        target = os.path.normpath(os.path.join(base, ref)).replace(os.sep, '/')
        if target.startswith('../'):
            return m.group(0)
        target_abs = os.path.join(ROOT, target)
        if not os.path.isfile(target_abs):
            return m.group(0)
        return '%s?v=%s' % (ref, content_hash(target))

    return REF_RE.sub(repl, text)


def stamp_entries(root=None, entries=None):
    """按依赖顺序把三份入口的 ?v= 更新为对应文件内容哈希；返回 (改动的引用数, 改动文件数)。"""
    global ROOT
    old_root = ROOT
    if root:
        ROOT = os.path.abspath(root)
    try:
        changed_refs = 0
        changed_files = 0
        for ep in (entries or ENTRIES):
            full = os.path.join(ROOT, ep)
            if not os.path.isfile(full):
                continue
            with open(full, encoding='utf-8', newline='') as fh:
                src = fh.read()
            new = stamp_text(src, ep)
            if new != src:
                old_refs = REF_RE.findall(src)
                new_refs = REF_RE.findall(new)
                changed_refs += sum(1 for a, b in zip(old_refs, new_refs) if a != b)
                with open(full, 'w', encoding='utf-8', newline='') as fh:
                    fh.write(new)
                changed_files += 1
        return changed_refs, changed_files
    finally:
        ROOT = old_root
