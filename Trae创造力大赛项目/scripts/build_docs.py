from __future__ import annotations

import argparse
import re
from pathlib import Path

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


BODY_FONT = "Microsoft YaHei"
MONO_FONT = "Consolas"
BLACK = RGBColor(0, 0, 0)
TEXT_GRAY = RGBColor(80, 80, 80)
DARK_BLUE = "17365D"
LIGHT_BLUE = "EAF0F6"
LIGHT_GRAY = "F5F7F9"
WHITE = "FFFFFF"


def set_run_font(run, name: str, size: float, bold: bool | None = None):
    run.font.name = name
    run._element.get_or_add_rPr().rFonts.set(qn("w:ascii"), name)
    run._element.get_or_add_rPr().rFonts.set(qn("w:hAnsi"), name)
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold


def set_style_font(style, name: str, size: float, bold: bool = False):
    style.font.name = name
    style.font.size = Pt(size)
    style.font.bold = bold
    style.font.color.rgb = BLACK
    style._element.get_or_add_rPr().rFonts.set(qn("w:ascii"), name)
    style._element.get_or_add_rPr().rFonts.set(qn("w:hAnsi"), name)
    style._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), name)


def remove_paragraph_borders(element):
    p_pr = element.find(qn("w:pPr"))
    if p_pr is not None:
        border = p_pr.find(qn("w:pBdr"))
        if border is not None:
            p_pr.remove(border)


def set_cell_shading(cell, fill: str):
    tc_pr = cell._tc.get_or_add_tcPr()
    shading = tc_pr.find(qn("w:shd"))
    if shading is None:
        shading = OxmlElement("w:shd")
        tc_pr.append(shading)
    shading.set(qn("w:fill"), fill)


def set_cell_margins(cell):
    tc_pr = cell._tc.get_or_add_tcPr()
    margins = tc_pr.first_child_found_in("w:tcMar")
    if margins is None:
        margins = OxmlElement("w:tcMar")
        tc_pr.append(margins)
    for edge in ("top", "start", "bottom", "end"):
        node = margins.find(qn(f"w:{edge}"))
        if node is None:
            node = OxmlElement(f"w:{edge}")
            margins.append(node)
        node.set(qn("w:w"), "105")
        node.set(qn("w:type"), "dxa")


def set_table_borders(table):
    tbl_pr = table._tbl.tblPr
    borders = tbl_pr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = borders.find(qn(f"w:{edge}"))
        if tag is None:
            tag = OxmlElement(f"w:{edge}")
            borders.append(tag)
        tag.set(qn("w:val"), "single")
        tag.set(qn("w:sz"), "6")
        tag.set(qn("w:space"), "0")
        tag.set(qn("w:color"), "D9D9D9")


def set_repeat_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    header = OxmlElement("w:tblHeader")
    header.set(qn("w:val"), "true")
    tr_pr.append(header)


def prevent_row_split(row):
    tr_pr = row._tr.get_or_add_trPr()
    tr_pr.append(OxmlElement("w:cantSplit"))


def add_page_number(paragraph):
    run = paragraph.add_run()
    set_run_font(run, BODY_FONT, 8.5)
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instruction = OxmlElement("w:instrText")
    instruction.set(qn("xml:space"), "preserve")
    instruction.text = " PAGE "
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.append(begin)
    run._r.append(instruction)
    run._r.append(end)


def add_inline_text(paragraph, text: str, size: float, color=BLACK):
    tokens = re.compile(r"(\*\*.*?\*\*|`.*?`)")
    cursor = 0
    for match in tokens.finditer(text):
        if match.start() > cursor:
            run = paragraph.add_run(text[cursor : match.start()])
            set_run_font(run, BODY_FONT, size)
            run.font.color.rgb = color
        token = match.group(0)
        if token.startswith("**"):
            run = paragraph.add_run(token[2:-2])
            set_run_font(run, BODY_FONT, size, bold=True)
        else:
            run = paragraph.add_run(token[1:-1])
            set_run_font(run, MONO_FONT, size - 0.4)
        run.font.color.rgb = color
        cursor = match.end()
    if cursor < len(text):
        run = paragraph.add_run(text[cursor:])
        set_run_font(run, BODY_FONT, size)
        run.font.color.rgb = color


def configure_document(doc: Document, title: str, subject: str, version: str):
    section = doc.sections[0]
    section.page_width = Inches(8.5)
    section.page_height = Inches(11)
    section.top_margin = Inches(0.78)
    section.bottom_margin = Inches(0.72)
    section.left_margin = Inches(0.88)
    section.right_margin = Inches(0.88)
    section.header_distance = Inches(0.28)
    section.footer_distance = Inches(0.32)
    section.different_first_page_header_footer = True

    styles = doc.styles
    normal = styles["Normal"]
    set_style_font(normal, BODY_FONT, 11)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.28
    normal.paragraph_format.widow_control = True

    title_style = styles["Title"]
    set_style_font(title_style, BODY_FONT, 30, bold=True)
    remove_paragraph_borders(title_style._element)
    title_style.paragraph_format.space_before = Pt(12)
    title_style.paragraph_format.space_after = Pt(12)
    title_style.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT

    heading_one = styles["Heading 1"]
    set_style_font(heading_one, BODY_FONT, 16, bold=True)
    heading_one.paragraph_format.space_before = Pt(17)
    heading_one.paragraph_format.space_after = Pt(8)
    heading_one.paragraph_format.keep_with_next = True
    heading_one.paragraph_format.line_spacing = 1.05

    heading_two = styles["Heading 2"]
    set_style_font(heading_two, BODY_FONT, 12.5, bold=True)
    heading_two.paragraph_format.space_before = Pt(13)
    heading_two.paragraph_format.space_after = Pt(5)
    heading_two.paragraph_format.keep_with_next = True
    heading_two.paragraph_format.line_spacing = 1.08

    for style_name in ("List Bullet", "List Bullet 2"):
        if style_name in styles:
            style = styles[style_name]
            set_style_font(style, BODY_FONT, 10.8)
            style.paragraph_format.space_after = Pt(3)
            style.paragraph_format.line_spacing = 1.22

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = footer.add_run(f"{title}  |  {version}  |  ")
    set_run_font(run, BODY_FONT, 8.5)
    run.font.color.rgb = TEXT_GRAY
    add_page_number(footer)
    section.first_page_footer.paragraphs[0].text = ""

    doc.core_properties.title = title
    doc.core_properties.subject = subject
    doc.core_properties.author = "清行校园项目"
    doc.core_properties.keywords = (
        "校园生活, 无障碍, 视障大学生, TRAE AI 全国大学生创造力大赛"
    )


def add_cover(
    doc: Document,
    title: str,
    subtitle: str,
    summary: str,
    version: str,
    status: str,
):
    for _ in range(3):
        paragraph = doc.add_paragraph()
        paragraph.paragraph_format.space_after = Pt(0)

    label = doc.add_paragraph()
    label.paragraph_format.space_after = Pt(12)
    run = label.add_run("比赛项目文档")
    set_run_font(run, BODY_FONT, 11, bold=True)
    run.font.color.rgb = TEXT_GRAY

    title_paragraph = doc.add_paragraph(style="Title")
    remove_paragraph_borders(title_paragraph._p)
    title_paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = title_paragraph.add_run(title)
    set_run_font(run, BODY_FONT, 30, bold=True)

    subtitle_paragraph = doc.add_paragraph()
    subtitle_paragraph.paragraph_format.space_after = Pt(32)
    run = subtitle_paragraph.add_run(subtitle)
    set_run_font(run, BODY_FONT, 14)
    run.font.color.rgb = BLACK

    summary_paragraph = doc.add_paragraph()
    summary_paragraph.paragraph_format.space_after = Pt(25)
    summary_paragraph.paragraph_format.line_spacing = 1.35
    run = summary_paragraph.add_run(summary)
    set_run_font(run, BODY_FONT, 11.5)

    metadata = [
        ("项目", "内容"),
        ("参赛赛事", "TRAE AI 全国大学生创造力大赛"),
        ("提交赛道", "校园生活"),
        ("参赛形式", "个人参赛"),
        ("文档版本", version),
        ("更新日期", "2026 年 11 月 30 日"),
        ("文档状态", status),
    ]
    table = doc.add_table(rows=len(metadata), cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    table.autofit = False
    set_table_borders(table)
    widths = (Inches(1.45), Inches(5.25))
    for row_index, values in enumerate(metadata):
        row = table.rows[row_index]
        prevent_row_split(row)
        if row_index == 0:
            set_repeat_header(row)
        for col_index, value in enumerate(values):
            cell = row.cells[col_index]
            cell.width = widths[col_index]
            set_cell_margins(cell)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            if row_index == 0:
                set_cell_shading(cell, DARK_BLUE)
            elif col_index == 0:
                set_cell_shading(cell, LIGHT_BLUE)
            paragraph = cell.paragraphs[0]
            paragraph.paragraph_format.space_after = Pt(0)
            run = paragraph.add_run(value)
            set_run_font(run, BODY_FONT, 9.5, bold=(col_index == 0 or row_index == 0))
            if row_index == 0:
                run.font.color.rgb = RGBColor(255, 255, 255)

    page_break = doc.add_paragraph()
    page_break.add_run().add_break(WD_BREAK.PAGE)


def parse_table(lines: list[str], start: int):
    rows = []
    index = start
    while index < len(lines) and lines[index].strip().startswith("|"):
        raw = lines[index].strip().strip("|")
        cells = [cell.strip() for cell in raw.split("|")]
        if not all(re.fullmatch(r":?-{3,}:?", cell.replace(" ", "")) for cell in cells):
            rows.append(cells)
        index += 1
    return rows, index


def add_table(doc: Document, rows: list[list[str]]):
    if not rows:
        return
    columns = max(len(row) for row in rows)
    rows = [row + [""] * (columns - len(row)) for row in rows]
    table = doc.add_table(rows=len(rows), cols=columns)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = True
    set_table_borders(table)

    lengths = []
    for col in range(columns):
        values = [len(re.sub(r"[*`]", "", row[col])) for row in rows]
        lengths.append(sum(max(4, value) for value in values) / len(values))
    weights = [min(max(value / 8, 0.75), 2.8) for value in lengths]
    total = sum(weights)
    widths = [Inches(6.65 * weight / total) for weight in weights]

    for row_index, values in enumerate(rows):
        row = table.rows[row_index]
        prevent_row_split(row)
        if row_index == 0:
            set_repeat_header(row)
        for col_index, value in enumerate(values):
            cell = row.cells[col_index]
            cell.width = widths[col_index]
            set_cell_margins(cell)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            if row_index == 0:
                set_cell_shading(cell, DARK_BLUE)
            elif row_index % 2 == 0:
                set_cell_shading(cell, LIGHT_GRAY)
            else:
                set_cell_shading(cell, WHITE)
            paragraph = cell.paragraphs[0]
            paragraph.paragraph_format.space_after = Pt(0)
            paragraph.paragraph_format.line_spacing = 1.12
            paragraph.alignment = (
                WD_ALIGN_PARAGRAPH.CENTER
                if col_index == 0 or len(value) < 8
                else WD_ALIGN_PARAGRAPH.LEFT
            )
            color = RGBColor(255, 255, 255) if row_index == 0 else BLACK
            add_inline_text(paragraph, value, 9.2, color)
            if row_index == 0:
                for run in paragraph.runs:
                    run.bold = True
                    run.font.color.rgb = color
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(2)


def add_code_block(doc: Document, lines: list[str]):
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.left_indent = Inches(0.22)
    paragraph.paragraph_format.right_indent = Inches(0.12)
    paragraph.paragraph_format.space_before = Pt(3)
    paragraph.paragraph_format.space_after = Pt(8)
    paragraph.paragraph_format.line_spacing = 1.05
    for index, line in enumerate(lines):
        if index:
            paragraph.add_run().add_break()
        run = paragraph.add_run(line)
        set_run_font(run, MONO_FONT, 8.8)
        run.font.color.rgb = RGBColor(45, 45, 45)


def add_markdown(doc: Document, lines: list[str]):
    started = False
    index = 0
    in_code = False
    code_lines: list[str] = []
    while index < len(lines):
        raw = lines[index].rstrip()
        text = raw.strip()
        if not started:
            if text.startswith("## "):
                started = True
            else:
                index += 1
                continue
        if text.startswith("```"):
            if in_code:
                add_code_block(doc, code_lines)
                code_lines = []
                in_code = False
            else:
                in_code = True
            index += 1
            continue
        if in_code:
            code_lines.append(raw)
            index += 1
            continue
        if not text:
            index += 1
            continue
        if text.startswith("|"):
            rows, index = parse_table(lines, index)
            add_table(doc, rows)
            continue
        if text.startswith("### "):
            doc.add_heading(text[4:].strip(), level=2)
            index += 1
            continue
        if text.startswith("## "):
            doc.add_heading(text[3:].strip(), level=1)
            index += 1
            continue
        if text.startswith("- [ ] "):
            paragraph = doc.add_paragraph()
            paragraph.paragraph_format.left_indent = Inches(0.34)
            paragraph.paragraph_format.first_line_indent = Inches(-0.2)
            box = paragraph.add_run("□  ")
            set_run_font(box, BODY_FONT, 11)
            add_inline_text(paragraph, text[6:], 10.8)
            index += 1
            continue
        bullet = re.match(r"^(\s*)-\s+(.+)$", raw)
        if bullet:
            indent, content = bullet.groups()
            style_name = "List Bullet 2" if len(indent) >= 2 else "List Bullet"
            paragraph = doc.add_paragraph(style=style_name)
            if len(indent) >= 2:
                paragraph.paragraph_format.left_indent = Inches(0.58)
            add_inline_text(paragraph, content, 10.8)
            index += 1
            continue
        numbered = re.match(r"^(\s*)(\d+)\.\s+(.+)$", raw)
        if numbered:
            indent, number, content = numbered.groups()
            paragraph = doc.add_paragraph()
            paragraph.paragraph_format.left_indent = Inches(0.28 if len(indent) < 2 else 0.55)
            paragraph.paragraph_format.first_line_indent = Inches(-0.22)
            prefix = paragraph.add_run(f"{number}. ")
            set_run_font(prefix, BODY_FONT, 10.8, bold=True)
            add_inline_text(paragraph, content, 10.8)
            index += 1
            continue

        paragraph_lines = [text]
        index += 1
        while index < len(lines):
            next_raw = lines[index].rstrip()
            next_text = next_raw.strip()
            if (
                not next_text
                or next_text.startswith(("#", "|", "```", "- "))
                or re.match(r"^\s*\d+\.\s+", next_raw)
            ):
                break
            paragraph_lines.append(next_text)
            index += 1
        paragraph = doc.add_paragraph()
        add_inline_text(paragraph, " ".join(paragraph_lines), 10.8)

    if code_lines:
        add_code_block(doc, code_lines)


def build(source: Path, output: Path, title: str, subtitle: str, summary: str, version: str, status: str):
    document = Document()
    configure_document(document, title, subtitle, version)
    add_cover(document, title, subtitle, summary, version, status)
    add_markdown(document, source.read_text(encoding="utf-8").splitlines())
    output.parent.mkdir(parents=True, exist_ok=True)
    document.save(output)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--title", required=True)
    parser.add_argument("--subtitle", default="校园生活赛道视障大学生入学事务助手")
    parser.add_argument("--summary", required=True)
    parser.add_argument("--version", default="v1.0")
    parser.add_argument("--status", default="定稿")
    args = parser.parse_args()
    build(
        args.source,
        args.output,
        args.title,
        args.subtitle,
        args.summary,
        args.version,
        args.status,
    )


if __name__ == "__main__":
    main()
