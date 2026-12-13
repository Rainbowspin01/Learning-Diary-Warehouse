"""隐私盾：5 类敏感信息识别、子串级 mask_bboxes 生成与脱敏文本输出。

红线：脱敏必须在调用 DeepSeek 之前完成；mask 只覆盖敏感词本身（不遮整行）。
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass

from app.services.ocr_service import OcrLine

logger = logging.getLogger("contractlens.privacy")

ENTITY_META = {
    "id_card": ("身份证号", "[已脱敏-身份证]"),
    "bank_card": ("银行卡号", "[已脱敏-银行卡]"),
    "phone": ("手机号", "[已脱敏-手机号]"),
    "address": ("详细门牌号", "[已脱敏-地址]"),
    "name": ("姓名", "[已脱敏-姓名]"),
}

# 身份证号：18 位（前 17 位数字 + 末位数字或 X）
ID_CARD_RE = re.compile(
    r"(?<![0-9A-Za-z])"
    r"([1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx])"
    r"(?![0-9A-Za-z])"
)
# 手机号：11 位大陆手机号
PHONE_RE = re.compile(r"(?<!\d)(1[3-9]\d{9})(?!\d)")
# 银行卡号：16~19 位，允许空格/短横线分隔
BANK_RE = re.compile(r"(?<!\d)(\d(?:[ \-]?\d){15,18})(?!\d)")

# 甲方/乙方等角色（含「姓名/联系人/承办人」）后紧跟的姓名：仅匹配姓名本身，不含角色标签
NAME_ROLE_PATTERN = (
    r"(?:甲方|乙方|出租人|承租人|出租方|承租方|用人单位|劳动者|法定代表人|委托代理人"
    r"|联系人|承办人|负责人|经办人|姓名|签字人|签名人|签章人|签约人|签字|签名|签章)"
)
NAME_RE = re.compile(
    NAME_ROLE_PATTERN
    + r"(?:\s*[（(][^）)]{0,10}[）)])?"
    r"\s*[：:]\s*"
    r"([\u4e00-\u9fa5·]{2,4})"
    r"(?=\s|$|[，,。；;、）)（(]|身份证|电话|手机|联系|住址|地址|签名|签字|日期)"
)
# 无冒号格式：「甲方 张三」「姓名 李四」（宁可多遮不可漏遮）
NAME_SPACE_RE = re.compile(
    NAME_ROLE_PATTERN
    + r"\s+"
    r"([\u4e00-\u9fa5·]{2,4})"
    r"(?=\s|$|[，,。；;、）)（(]|身份证|电话|手机|联系|住址|地址|签名|签字|日期)"
)
NAME_BLACKLIST = {"详见附件", "见附件", "本合同", "下同", "略", "不详", "未填写"}

# 详细门牌号：优先匹配「行政区 + 道路 + 门牌 + 楼栋单元室」，其次匹配「小区/大厦 + 楼栋室」
ADDRESS_PATTERNS = (
    re.compile(
        r"([\u4e00-\u9fa5]{2,10}(?:省|市|自治区))?"
        r"([\u4e00-\u9fa5]{1,10}(?:市|区|县|镇))?"
        r"[\u4e00-\u9fa5A-Za-z0-9]{1,15}(?:路|街|道|巷|弄|大道|胡同)"
        r"[\u4e00-\u9fa5A-Za-z0-9\-－]{0,10}\d{1,5}(?:号|弄)"
        r"(?:[\u4e00-\u9fa5A-Za-z0-9\-－]{0,8}\d{1,4}(?:号楼|号院|栋|单元|层|室|户))*"
    ),
    re.compile(
        r"[\u4e00-\u9fa5]{2,12}(?:小区|花园|大厦|公寓|苑|家园)"
        r"[\u4e00-\u9fa5A-Za-z0-9\-－]{0,10}\d{1,4}(?:号楼|栋|单元|号|室)"
        r"(?:[\u4e00-\u9fa5A-Za-z0-9\-－]{0,8}\d{1,4}(?:号楼|号院|栋|单元|层|室|户))*"
    ),
)


@dataclass
class SensitiveSpan:
    entity_type: str
    start: int
    end: int
    text: str


@dataclass
class ShieldedLine:
    id: str
    page: int
    bbox: list[float]
    text: str


@dataclass
class ShieldResult:
    lines: list[ShieldedLine]
    mask_bboxes: list[dict]

    def numbered_text(self) -> str:
        return "\n".join(f"[{line.id}] {line.text}" for line in self.lines)


def _span_from_match(entity_type: str, text: str, match: re.Match, group: int = 0) -> SensitiveSpan | None:
    start, end = match.span(group)
    if start < 0 or end <= start:
        return None
    return SensitiveSpan(entity_type=entity_type, start=start, end=end, text=text[start:end])


def detect_spans(text: str) -> list[SensitiveSpan]:
    """按优先级识别 5 类敏感信息，重叠片段只保留优先级更高的一个。"""
    candidates: list[SensitiveSpan] = []

    for match in ID_CARD_RE.finditer(text):
        span = _span_from_match("id_card", text, match, 1)
        if span:
            candidates.append(span)

    for match in BANK_RE.finditer(text):
        digits = re.sub(r"[ \-]", "", match.group(1))
        if 16 <= len(digits) <= 19:
            span = _span_from_match("bank_card", text, match, 1)
            if span:
                candidates.append(span)

    for match in PHONE_RE.finditer(text):
        span = _span_from_match("phone", text, match, 1)
        if span:
            candidates.append(span)

    for pattern in ADDRESS_PATTERNS:
        for match in pattern.finditer(text):
            span = _span_from_match("address", text, match)
            if span:
                candidates.append(span)

    for pattern in (NAME_RE, NAME_SPACE_RE):
        for match in pattern.finditer(text):
            name = match.group(1)
            if name in NAME_BLACKLIST:
                continue
            span = _span_from_match("name", text, match, 1)
            if span:
                candidates.append(span)

    # 去重叠：按起点排序，保留先出现且互不重叠的片段
    candidates.sort(key=lambda item: (item.start, -(item.end - item.start)))
    kept: list[SensitiveSpan] = []
    for span in candidates:
        if kept and span.start < kept[-1].end:
            continue
        kept.append(span)
    return kept


def _char_weight(char: str) -> float:
    """估算单字符横向占比：中文/全角 1.0，数字与字母 0.55，半角符号 0.5。"""
    if char.isspace():
        return 0.5
    if ord(char) > 0x2000:
        return 1.0
    if char.isdigit() or char.isalpha():
        return 0.55
    return 0.5


def _span_bbox(
    line_bbox: list[float],
    text: str,
    start: int,
    end: int,
    entity_type: str = "",
) -> list[float]:
    """用字符宽度比例把敏感词映射为行内子串级 bbox（不遮整行）。

    OCR 只返回整行坐标，行内若存在表单式大间距，纯比例映射会让遮罩起点偏右。
    因此按实体类型补安全边距（姓名需要覆盖前导字段标签的尾字符），宁可多遮不可漏遮；
    同时上下各内缩 8%，避免遮罩压到相邻的条款标题。
    """
    x1, y1, x2, y2 = line_bbox
    weights = [_char_weight(char) for char in text]
    total = sum(weights)
    if total <= 0:
        return [round(x1, 4), round(y1, 4), round(x2, 4), round(y2, 4)]

    prefix = [0.0]
    for weight in weights:
        prefix.append(prefix[-1] + weight)

    left = x1 + (x2 - x1) * (prefix[start] / total)
    right = x1 + (x2 - x1) * (prefix[end] / total)

    # 以行高估计中文字宽（中文约为行高的 1.6 倍），姓名左扩 3 字宽以覆盖表单间距误差
    char_w = max((y2 - y1) * 1.6, 0.004)
    if entity_type == "name":
        # 姓名长度已知：左侧留 0.8 字宽覆盖比例误差，再按字数定宽，避免右边界误盖后一个字段标签
        left = max(x1, left - char_w * 0.8)
        right = min(x2, left + max(end - start, 1) * char_w * 1.05 + char_w * 0.6)
    else:
        left = max(x1, left - char_w * 0.8)
        right = min(x2, right + char_w * 0.4)

    inset = (y2 - y1) * 0.08
    return [
        round(left, 4),
        round(y1 + inset, 4),
        round(right, 4),
        round(y2 - inset, 4),
    ]


def mask_line_text(text: str, spans: list[SensitiveSpan]) -> str:
    if not spans:
        return text
    pieces: list[str] = []
    cursor = 0
    for span in spans:
        pieces.append(text[cursor:span.start])
        pieces.append(ENTITY_META[span.entity_type][1])
        cursor = span.end
    pieces.append(text[cursor:])
    return "".join(pieces)


def shield_lines(lines: list[OcrLine]) -> ShieldResult:
    """对 OCR 行执行脱敏，同时产出子串级打码坐标。"""
    shielded: list[ShieldedLine] = []
    mask_bboxes: list[dict] = []
    counter = 0
    stats: dict[str, int] = {}

    for line in lines:
        spans = detect_spans(line.text)
        for span in spans:
            counter += 1
            label, placeholder = ENTITY_META[span.entity_type]
            stats[span.entity_type] = stats.get(span.entity_type, 0) + 1
            mask_bboxes.append(
                {
                    "id": f"m{counter}",
                    "page": line.page,
                    "bbox": _span_bbox(
                        line.bbox, line.text, span.start, span.end, span.entity_type
                    ),
                    "entity_type": span.entity_type,
                    "label": label,
                    "masked_placeholder": placeholder,
                }
            )
        shielded.append(
            ShieldedLine(
                id=line.id,
                page=line.page,
                bbox=line.bbox,
                text=mask_line_text(line.text, spans),
            )
        )

    if counter:
        logger.info("隐私盾已遮蔽 %d 处敏感信息：%s", counter, stats)
    else:
        logger.info("隐私盾未检测到敏感信息")
    return ShieldResult(lines=shielded, mask_bboxes=mask_bboxes)


def find_residual_sensitive(text: str) -> list[str]:
    """提交公益库前的二次守门：返回仍残留的敏感类型（中文名称）。"""
    residual: list[str] = []
    if PHONE_RE.search(text):
        residual.append("手机号")
    if ID_CARD_RE.search(text):
        residual.append("身份证号")
    for match in BANK_RE.finditer(text):
        if 16 <= len(re.sub(r"[ \-]", "", match.group(1))) <= 19:
            residual.append("银行卡号")
            break
    return residual
