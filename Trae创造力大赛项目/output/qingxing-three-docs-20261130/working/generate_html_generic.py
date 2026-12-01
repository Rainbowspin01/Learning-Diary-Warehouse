#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Convert an organized markdown draft into a single self-contained DOCX-bound HTML."""

import argparse
import html
import re
from pathlib import Path

P = "font-family:var(--ff-body);font-size:var(--fs-body);line-height:var(--lh-body);color:var(--color-text);text-indent:2em;margin:var(--spacing-paragraph) 0;"


def inline(text: str) -> str:
    s = html.escape(text, quote=False)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    return s


def render_table(lines, i):
    rows = []
    while i < len(lines) and lines[i].strip().startswith("|"):
        rows.append(lines[i].strip())
        i += 1
    if len(rows) < 2:
        return "", i

    def cells(row):
        return [c.strip() for c in row.strip().strip("|").split("|")]

    header = cells(rows[0])
    body_rows = rows[2:] if re.match(r"^\|[\s:|-]+\|$", rows[1]) else rows[1:]
    th = "".join(
        "<th style=\"font-family:var(--ff-heading);font-size:var(--fs-small);font-weight:var(--fw-bold);color:var(--color-text);border:1px solid var(--color-border);padding:var(--spacing-cell);background:var(--color-table-head);\">"
        + inline(c) + "</th>" for c in header
    )
    trs = []
    for row in body_rows:
        tds = "".join(
            "<td style=\"font-family:var(--ff-body);font-size:var(--fs-small);color:var(--color-text);border:1px solid var(--color-border);padding:var(--spacing-cell);vertical-align:top;\">"
            + inline(c) + "</td>" for c in cells(row)
        )
        trs.append("<tr>" + tds + "</tr>")
    out = "<table style=\"width:100%;border-collapse:collapse;margin:var(--spacing-block) 0;\"><thead><tr>" + th + "</tr></thead><tbody>" + "".join(trs) + "</tbody></table>"
    return out, i


def render_list(lines, i):
    items = []
    ordered = None
    while i < len(lines):
        raw = lines[i]
        m = re.match(r"^(\s*)([-]|\d+\.)\s+(.*)$", raw)
        if m:
            indent, marker, text = m.groups()
            is_ord = marker != "-"
            if ordered is None:
                ordered = is_ord
            if is_ord != ordered:
                break
            items.append((len(indent), text))
            i += 1
            continue
        if items and re.match(r"^\s{2,}\S", raw) and raw.strip():
            items[-1] = (items[-1][0], items[-1][1] + " " + raw.strip())
            i += 1
            continue
        break
    tag = "ol" if ordered else "ul"
    body = "".join("<li>" + inline(t) + "</li>" for _, t in items)
    return "<" + tag + " class=\"content-list\">" + body + "</" + tag + ">", i


def build_body(lines):
    toc = []
    out = []
    i = 0
    chapter_no = 0
    while i < len(lines):
        line = lines[i]
        s = line.strip()
        if not s:
            i += 1
            continue
        if s.startswith("```"):
            i += 1
            code = []
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code.append(lines[i])
                i += 1
            i += 1
            out.append("<pre style=\"font-family:var(--ff-mono);font-size:var(--fs-small);background:var(--color-code-bg);padding:var(--spacing-block);margin:var(--spacing-block) 0;\"><code>" + html.escape("\n".join(code)) + "</code></pre>")
            continue
        if s.startswith("# "):
            i += 1
            continue
        if s.startswith("## "):
            chapter_no += 1
            title = s[3:].strip()
            sid = f"section-{chapter_no}"
            toc.append((1, title, sid))
            out.append(f"<h1 id=\"{sid}\">{inline(title)}</h1>")
            i += 1
            continue
        if s.startswith("### "):
            title = s[4:].strip()
            sid = f"section-{chapter_no}-{len([t for t in toc if t[0] == 2]) + 1}"
            toc.append((2, title, sid))
            out.append(f"<h2 id=\"{sid}\">{inline(title)}</h2>")
            i += 1
            continue
        if s.startswith(">"):
            quote = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                quote.append(lines[i].strip().lstrip(">").strip())
                i += 1
            out.append("<p class=\"note\" style=\"border-left:var(--border-strong) solid var(--color-primary);background:var(--color-callout-bg);padding:var(--spacing-cell);margin:var(--spacing-block) 0;text-indent:0;\">&nbsp;&nbsp;" + inline(" ".join(quote)) + "</p>")
            continue
        if s.startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:|-]+\|$", lines[i + 1].strip()):
            table, i = render_table(lines, i)
            out.append(table)
            continue
        if re.match(r"^(\s*)([-]|\d+\.)\s+", line):
            lst, i = render_list(lines, i)
            out.append(lst)
            continue
        para = [s]
        i += 1
        while i < len(lines) and lines[i].strip() and not re.match(r"^(#{1,3}\s|```|\||>|(\s*[-]|\d+\.)\s)", lines[i]):
            para.append(lines[i].strip())
            i += 1
        out.append("<p style=\"" + P + "\">" + inline(" ".join(para)) + "</p>")

    toc_items = []
    current_h1 = None
    current_h2 = []
    for level, title, sid in toc:
        if level == 1:
            if current_h1 is not None:
                toc_items.append(current_h1 + "<ol>" + "".join(current_h2) + "</ol></li>")
            current_h1 = f"<li><a href=\"#{sid}\">{html.escape(title)}</a>"
            current_h2 = []
        else:
            current_h2.append(f"<li><a href=\"#{sid}\">{html.escape(title)}</a></li>")
    if current_h1 is not None:
        toc_items.append(current_h1 + "<ol>" + "".join(current_h2) + "</ol></li>")
    return out, toc_items


def build_html(title, subtitle, meta, out, toc_items):
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="docx-page-size" content="A4">
<title>{html.escape(title)}</title>
<style>
:root {{
  --ff-body: "Microsoft YaHei", "SimSun", sans-serif;
  --ff-heading: "SimHei", "Microsoft YaHei", sans-serif;
  --ff-mono: Consolas, "Courier New", monospace;
  --fs-h1: 18pt;
  --fs-h2: 14pt;
  --fs-body: 12pt;
  --fs-small: 10.5pt;
  --fs-cover-title: 30pt;
  --fs-cover-sub: 14pt;
  --lh-body: 1.6;
  --fw-bold: 700;
  --color-text: #212121;
  --color-primary: #1565C0;
  --color-muted: #616161;
  --color-border: #D5DCE5;
  --color-table-head: #EAF1FA;
  --color-code-bg: #F4F6F8;
  --color-callout-bg: #EEF4FB;
  --spacing-paragraph: 0.6em;
  --spacing-section: 1.6em;
  --spacing-block: 1em;
  --spacing-cell: 0.35em;
  --margin-page: 2.4cm;
  --page-content-width: 16cm;
  --border-strong: 3px;
}}
@page {{ margin: var(--margin-page); @bottom-center {{ content: counter(page); }} }}
@page cover {{ @bottom-center {{ content: none; }} }}
section[role="cover"] {{ page: cover; }}
body {{ max-width: var(--page-content-width); margin-left: auto; margin-right: auto; font-family: var(--ff-body); font-size: var(--fs-body); color: var(--color-text); }}
h1 {{ font-family: var(--ff-heading); font-size: var(--fs-h1); font-weight: var(--fw-bold); color: var(--color-primary); margin-top: var(--spacing-section); margin-bottom: var(--spacing-paragraph); line-height: var(--lh-body); }}
h2 {{ font-family: var(--ff-heading); font-size: var(--fs-h2); font-weight: var(--fw-bold); color: var(--color-primary); margin-top: var(--spacing-block); margin-bottom: var(--spacing-paragraph); line-height: var(--lh-body); }}
li {{ font-family: var(--ff-body); font-size: var(--fs-body); line-height: var(--lh-body); color: var(--color-text); margin-bottom: var(--spacing-paragraph); }}
code {{ font-family: var(--ff-mono); font-size: var(--fs-small); }}
.content-list {{ margin: var(--spacing-block) 0; padding-left: var(--spacing-section); }}
.cover-title {{ font-family: var(--ff-heading); font-size: var(--fs-cover-title); font-weight: var(--fw-bold); color: var(--color-primary); text-align: center; margin-top: var(--spacing-section); margin-bottom: var(--spacing-section); }}
.cover-subtitle {{ font-family: var(--ff-body); font-size: var(--fs-cover-sub); color: var(--color-muted); text-align: center; margin-bottom: var(--spacing-section); }}
.cover-meta {{ font-family: var(--ff-body); font-size: var(--fs-body); color: var(--color-muted); text-align: center; margin-bottom: var(--spacing-paragraph); }}
.toc-title {{ font-family: var(--ff-heading); font-size: var(--fs-h1); font-weight: var(--fw-bold); color: var(--color-primary); text-align: center; margin-bottom: var(--spacing-section); }}
.toc-list, .toc-list ol, .toc-list ul {{ list-style: none; padding-left: var(--spacing-block); }}
.toc-list li {{ font-family: var(--ff-body); font-size: var(--fs-body); margin-bottom: var(--spacing-paragraph); }}
.toc-list a {{ color: var(--color-text); }}
</style>
</head>
<body>
<section role="cover">
  <p class="cover-title">{html.escape(title)}</p>
  <p class="cover-subtitle">{html.escape(subtitle)}</p>
  <p class="cover-meta">{html.escape(meta)}</p>
</section>
<section role="cover">
<nav class="doc-toc" aria-label="文档目录">
<p class="toc-title">目录</p>
<ol class="toc-list">
{''.join(toc_items)}
</ol>
</nav>
</section>
<section role="body" data-page-restart="1">
{''.join(out)}
</section>
</body>
</html>
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--md", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--subtitle", required=True)
    ap.add_argument("--meta", required=True)
    args = ap.parse_args()
    lines = Path(args.md).read_text(encoding="utf-8").splitlines()
    out, toc_items = build_body(lines)
    doc = build_html(args.title, args.subtitle, args.meta, out, toc_items)
    Path(args.out).write_text(doc, encoding="utf-8")
    print(f"written: {args.out} ({len(doc)} chars)")


if __name__ == "__main__":
    main()
