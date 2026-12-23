#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把三份入口 HTML 里的资源 ?v= 更新为文件内容哈希（开发改完资源后、提交前运行）。

用法：
    python tools/stamp.py
    python tools/stamp.py --dry-run
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cachebust  # noqa: E402


def main():
    dry = '--dry-run' in sys.argv
    if dry:
        changed = 0
        for ep in cachebust.ENTRIES:
            full = os.path.join(cachebust.ROOT, ep)
            if not os.path.isfile(full):
                continue
            with open(full, encoding='utf-8', newline='') as fh:
                src = fh.read()
            new = cachebust.stamp_text(src, ep)
            old_refs = cachebust.REF_RE.findall(src)
            new_refs = cachebust.REF_RE.findall(new)
            n = sum(1 for a, b in zip(old_refs, new_refs) if a != b)
            if n:
                print('  %s: %d 处引用将更新' % (ep, n))
            changed += n
        print('dry-run：共 %d 处引用需要更新' % changed)
        return 0 if changed == 0 else 1
    refs, files = cachebust.stamp_entries()
    print('已更新内容哈希：%d 处引用（%d 个入口文件）' % (refs, files))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
