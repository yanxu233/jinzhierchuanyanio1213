#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""yanio 自动发版（按序字卡口径）。

用法：
    python tools/release.py --title "这一版叫什么" --items notes.json
    python tools/release.py --title "这一版叫什么" --items notes.txt --date 2026-12-16
    python tools/release.py --title "..." --items ... --mid   # 仅整站级大改才动中间位

涨号口径：
    一次小更新末位 +1（0.3.0 → 0.3.1 → 0.3.2 …），中间位 0.1→0.2→0.3 留给整站级大改。
    `--items` 支持 JSON 字符串数组，或一行一条的纯文本（空行忽略）。
    自动做：version.json（version/build/date/notes/history 头部）、notice.js（APP + CHANGELOG 头部）、
    三份入口的 meta yanio-build 与资源内容哈希 ?v=（tools/cachebust.py）；最后跑 tools/check-site.py。
"""
import datetime
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENTRIES = ['index.html', 'views/chat/index.html', 'views/phone/index.html']


def read(rel):
    with open(os.path.join(ROOT, rel), encoding='utf-8', newline='') as fh:
        return fh.read()


def write(rel, text):
    with open(os.path.join(ROOT, rel), 'w', encoding='utf-8', newline='') as fh:
        fh.write(text)


def arg_value(flag, default=None):
    if flag in sys.argv:
        i = sys.argv.index(flag)
        if i + 1 < len(sys.argv):
            return sys.argv[i + 1]
    return default


def bump_version(cur, mid=False):
    parts = str(cur).strip().split('.')
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        raise SystemExit('version.json 的 version 不是 x.y.z：%r' % cur)
    a, b, c = [int(p) for p in parts]
    if mid:
        return '%d.%d.0' % (a, b + 1)
    return '%d.%d.%d' % (a, b, c + 1)


def bump_build(cur, date_str):
    """构建号 = 日期 + 同日顺延小写字母：20261216a … z, aa, ab …"""
    day = date_str.replace('-', '')
    m = re.match(r'^(\d{8})([a-z]+)$', str(cur or '').strip())
    if m and m.group(1) == day:
        n = 0
        for ch in m.group(2):
            n = n * 26 + (ord(ch) - ord('a') + 1)
        n += 1
        out = ''
        while n:
            n, r = divmod(n - 1, 26)
            out = chr(ord('a') + r) + out
        return day + out
    return day + 'a'


def parse_items(path):
    with open(path, encoding='utf-8') as fh:
        raw = fh.read().strip()
    if not raw:
        raise SystemExit('更新条目为空：%s' % path)
    try:
        data = json.loads(raw)
        if isinstance(data, list):
            items = [str(x).strip() for x in data if str(x).strip()]
        else:
            raise ValueError('not a list')
    except ValueError:
        items = [ln.strip() for ln in raw.splitlines() if ln.strip()]
    if not items:
        raise SystemExit('更新条目为空：%s' % path)
    return items


def js_str(s):
    return json.dumps(str(s), ensure_ascii=False)


def main():
    title = arg_value('--title')
    items_path = arg_value('--items')
    date_str = arg_value('--date') or datetime.date.today().strftime('%Y-%m-%d')
    mid = '--mid' in sys.argv
    dry = '--dry-run' in sys.argv
    if not title or not items_path:
        raise SystemExit('用法：python tools/release.py --title "这一版叫什么" --items notes.json [--date YYYY-MM-DD] [--mid] [--dry-run]')
    if not re.match(r'^\d{4}-\d{2}-\d{2}$', date_str):
        raise SystemExit('日期格式要是 YYYY-MM-DD：%s' % date_str)
    items = parse_items(items_path)

    vj_path = os.path.join(ROOT, 'version.json')
    with open(vj_path, encoding='utf-8') as fh:
        vj = json.load(fh)
    old_v = str(vj.get('version') or '').strip()
    old_b = str(vj.get('build') or '').strip()
    new_v = bump_version(old_v, mid=mid)
    new_b = bump_build(old_b, date_str)
    if any(str(h.get('v')) == new_v for h in vj.get('history', [])):
        raise SystemExit('version.json 的 history 里已经有 %s，拒绝重复发版' % new_v)

    if dry:
        print('dry-run：%s / %s → %s / %s（%d 条）' % (old_v, old_b, new_v, new_b, len(items)))
        return

    # 1) version.json
    vj['version'] = new_v
    vj['build'] = new_b
    vj['date'] = date_str
    vj['notes'] = items
    hist = [h for h in vj.get('history', []) if str(h.get('v')) != new_v]
    hist.insert(0, {'v': new_v, 'd': date_str, 'name': title, 'items': items})
    vj['history'] = hist
    with open(vj_path, 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(vj, fh, ensure_ascii=False, indent=2)
        fh.write('\n')

    # 2) notice.js：APP + CHANGELOG 头部插一条
    s = read('src/home/notice.js')
    nl = '\r\n' if '\r\n' in s else '\n'
    m = re.search(r"const APP = \{[^}]*\};", s)
    if not m:
        raise SystemExit('notice.js 里找不到 const APP = {...};')
    line = m.group(0)
    line = re.sub(r"version:\s*'[^']*'", "version: '%s'" % new_v, line)
    line = re.sub(r"build:\s*'[^']*'", "build: '%s'" % new_b, line)
    line = re.sub(r"date:\s*'[^']*'", "date: '%s'" % date_str, line)
    s = s[:m.start()] + line + s[m.end():]
    # CHANGELOG 只留当天版本；更早的历史拆到 notice-history.js 供「看全部版本记录」按需加载
    def fmt_entries(entries):
        blocks = []
        for e in entries:
            body = (',' + nl).join('        ' + js_str(x) for x in (e.get('items') or []))
            blocks.append(
                '    {' + nl +
                "      v: %s, d: %s, name: %s," % (js_str(e.get('v', '')), js_str(e.get('d', '')), js_str(e.get('name', ''))) + nl +
                '      items: [' + nl + body + nl + '      ]' + nl +
                '    }'
            )
        return 'const CHANGELOG = [' + nl + (',' + nl).join(blocks) + nl + '  ];'
    mark = 'const CHANGELOG = ['
    i = s.find(mark)
    if i < 0:
        raise SystemExit('notice.js 里找不到 const CHANGELOG = [')
    end = s.find(nl + '  ];', i + len(mark))
    if end < 0:
        raise SystemExit('notice.js 的 CHANGELOG 结尾格式不对')
    today_entries = [h for h in vj['history'] if h.get('d') == date_str]
    older_entries = [h for h in vj['history'] if h.get('d') != date_str]
    s = s[:i] + fmt_entries(today_entries) + s[end + len(nl + '  ];'):]
    write('src/home/notice.js', s)
    hist_txt = (
        '/* yanio · 内测公告历史版本（按需加载：点开「看全部版本记录」时才引入）\n'
        '   当前版公告与同一天的版本留在 src/home/notice.js 的 CHANGELOG；发版由 release.py 自动分流。 */\n'
        'window.YanioNoticeHistory = ' + json.dumps(older_entries, ensure_ascii=False, indent=2) + ';\n'
    )
    write('src/home/notice-history.js', hist_txt)

    # 3) 三份入口：meta yanio-build 跟构建号；静态资源 ?v= 走文件内容哈希
    for ep in ENTRIES:
        t = read(ep)
        if old_b:
            t = re.sub(r'(<meta\s+name="yanio-build"\s+content=")[^"]*(")',
                       lambda m: m.group(1) + new_b + m.group(2), t)
        write(ep, t)
    tools_dir = os.path.dirname(os.path.abspath(__file__))
    if tools_dir not in sys.path:
        sys.path.insert(0, tools_dir)
    import cachebust  # noqa: E402
    refs, files = cachebust.stamp_entries(ROOT)
    print('版本 → %s / 构建 → %s（%d 条更新；入口内容哈希更新 %d 处 / %d 文件）'
          % (new_v, new_b, len(items), refs, files))

    # 4) 自检
    check = os.path.join(ROOT, 'tools', 'check-site.py')
    if os.path.isfile(check):
        rc = subprocess.call([sys.executable, check])
        if rc != 0:
            raise SystemExit('check-site.py 未通过，请先修复')
    print('完成。记得在 docs/collab-log.md 最上面补一条日志。')


if __name__ == '__main__':
    main()
