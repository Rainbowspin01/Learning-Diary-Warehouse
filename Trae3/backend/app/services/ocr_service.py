"""OCR 服务：PDF/图片预处理 + RapidOCR 逐行文字与归一化坐标提取。

红线：
1. 每行分配全局唯一 ID（L1、L2 ...），坐标统一归一化到 0~1；
2. 大模型只接收带行号的文本，绝不预测像素坐标；
3. 本模块只产出文本与坐标，不做任何网络请求。
"""

from __future__ import annotations

import asyncio
import gc
import io
import logging
import threading
from dataclasses import dataclass
from pathlib import Path

import fitz  # PyMuPDF
from PIL import Image

from app.config import settings

logger = logging.getLogger("contractlens.ocr")

SUPPORTED_IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
MAX_OCR_LINES = 600
# 低配机器内存兜底：图片长边超过该值时等比缩小后再送入 OCR（归一化坐标不受影响）
MAX_IMAGE_LONG_SIDE = 1600


class OcrError(Exception):
    """OCR 流程中的可预期错误，携带前端可直接展示的中文提示。"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass
class PageImage:
    page: int
    width: int
    height: int
    png_bytes: bytes
    # OCR 实际使用的像素尺寸：图片为省内存可能被等比缩小，归一化坐标按此换算回原图比例
    ocr_width: int = 0
    ocr_height: int = 0

    def __post_init__(self) -> None:
        if not self.ocr_width:
            self.ocr_width = self.width
        if not self.ocr_height:
            self.ocr_height = self.height


@dataclass
class OcrLine:
    id: str
    page: int
    bbox: list[float]
    text: str


@dataclass
class OcrResult:
    pages: list[PageImage]
    lines: list[OcrLine]

    @property
    def line_map(self) -> dict[str, OcrLine]:
        return {line.id: line for line in self.lines}

    def numbered_text(self) -> str:
        """拼接为带行号前缀的文本，供大模型审查使用。"""
        return "\n".join(f"[{line.id}] {line.text}" for line in self.lines)


_engine = None
_engine_lock = threading.Lock()


def _get_engine():
    """懒加载 RapidOCR 引擎（模型初始化较重，只执行一次）。

    低配机器内存/CPU 兜底：关闭方向分类器（use_cls=False），onnxruntime 线程数限制为 1；
    不同版本的 RapidOCR 构造函数参数不同，这里按实际签名传参，避免版本升级后启动失败。
    """
    global _engine
    if _engine is not None:
        return _engine
    with _engine_lock:
        if _engine is None:
            try:
                from rapidocr_onnxruntime import RapidOCR

                # rapidocr 1.4.x 通过 kwargs 覆盖 config.yaml 参数：关闭方向分类器，检测/识别线程数设为 1
                kwargs: dict[str, object] = {
                    "Global.use_cls": False,
                    "Det.intra_op_num_threads": 1,
                    "Cls.intra_op_num_threads": 1,
                    "Rec.intra_op_num_threads": 1,
                }
                try:
                    _engine = RapidOCR(**kwargs)
                except Exception:
                    kwargs = {"Global.use_cls": False}
                    try:
                        _engine = RapidOCR(**kwargs)
                    except Exception:
                        kwargs = {}
                        _engine = RapidOCR()
                logger.info("RapidOCR 引擎初始化完成（参数：%s）", kwargs or "默认")
            except Exception as exc:  # 依赖缺失 / 模型文件异常
                raise OcrError(
                    "OCR_UNAVAILABLE",
                    f"OCR 引擎初始化失败（{exc}），请检查后端依赖或改用演示模式。",
                ) from exc
    return _engine


def _render_pdf(data: bytes) -> list[PageImage]:
    """PDF 按固定 DPI 渲染为 PNG 页图，并校验页数上限。"""
    try:
        document = fitz.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise OcrError("PDF_INVALID", "PDF 文件无法解析，请确认文件未损坏或加密。") from exc

    try:
        if document.page_count == 0:
            raise OcrError("PDF_EMPTY", "PDF 中没有任何页面，请重新导出后再上传。")
        if document.page_count > settings.max_pdf_pages:
            raise OcrError(
                "PDF_TOO_MANY_PAGES",
                f"该 PDF 共 {document.page_count} 页，超过单份合同最多 "
                f"{settings.max_pdf_pages} 页的限制，请拆分后再上传。",
            )

        pages: list[PageImage] = []
        for index, page in enumerate(document):
            pixmap = page.get_pixmap(dpi=settings.pdf_render_dpi)
            pages.append(
                PageImage(
                    page=index + 1,
                    width=pixmap.width,
                    height=pixmap.height,
                    png_bytes=pixmap.tobytes("png"),
                )
            )
        return pages
    finally:
        document.close()


def _load_image(data: bytes) -> PageImage:
    """图片统一转成 PNG 字节，保证前端画布与坐标比例一致。

    长边超过 MAX_IMAGE_LONG_SIDE 时等比缩小后再 OCR，降低峰值内存；
    归一化坐标按缩小后的像素尺寸换算，比例与原始图片完全一致，前端高亮零偏移。
    """
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except Exception as exc:
        raise OcrError("IMAGE_INVALID", "图片无法解析，请上传 JPG / PNG / WebP 格式的文件。") from exc

    image = image.convert("RGB")
    original_width, original_height = image.size
    ocr_image = image
    long_side = max(original_width, original_height)
    if long_side > MAX_IMAGE_LONG_SIDE:
        ratio = MAX_IMAGE_LONG_SIDE / float(long_side)
        ocr_image = image.resize(
            (max(1, round(original_width * ratio)), max(1, round(original_height * ratio))),
            Image.LANCZOS,
        )

    buffer = io.BytesIO()
    ocr_image.save(buffer, format="PNG")
    return PageImage(
        page=1,
        width=original_width,
        height=original_height,
        png_bytes=buffer.getvalue(),
        ocr_width=ocr_image.width,
        ocr_height=ocr_image.height,
    )


def _run_ocr(png_bytes: bytes) -> list[tuple[list[float], str]]:
    """同步执行单页 OCR，返回原始像素坐标与文本（按阅读顺序排序）。"""
    engine = _get_engine()
    try:
        # 关闭方向分类器：合同扫描件基本正向，省一次模型推理与内存
        result, _ = engine(png_bytes, use_cls=False)
    except TypeError:
        # 老版本 RapidOCR 不支持 use_cls 关键字，退回默认调用
        try:
            result, _ = engine(png_bytes)
        except Exception as exc:
            raise OcrError("OCR_FAILED", f"文字识别失败（{exc}），请换一张更清晰的图片重试。") from exc
    except Exception as exc:
        raise OcrError("OCR_FAILED", f"文字识别失败（{exc}），请换一张更清晰的图片重试。") from exc

    items: list[tuple[list[float], str]] = []
    for entry in result or []:
        box, text = entry[0], entry[1]
        if not text or not str(text).strip():
            continue
        xs = [float(point[0]) for point in box]
        ys = [float(point[1]) for point in box]
        items.append(([min(xs), min(ys), max(xs), max(ys)], str(text).strip()))

    # 按行（y 起点）优先、同高度按 x 排序，保证行号顺序与阅读顺序一致
    items.sort(key=lambda item: (round(item[0][1], 1), item[0][0]))
    return items


def _normalize(bbox: list[float], width: int, height: int) -> list[float]:
    x1, y1, x2, y2 = bbox
    return [
        round(max(0.0, min(1.0, x1 / width)), 4),
        round(max(0.0, min(1.0, y1 / height)), 4),
        round(max(0.0, min(1.0, x2 / width)), 4),
        round(max(0.0, min(1.0, y2 / height)), 4),
    ]


async def load_pages(file_bytes: bytes, filename: str) -> list[PageImage]:
    """上传阶段：PDF 转固定 DPI 页图 / 图片统一转 PNG（不做 OCR）。"""
    suffix = Path(filename).suffix.lower()
    if suffix == ".pdf":
        pages = await asyncio.to_thread(_render_pdf, file_bytes)
    elif suffix in SUPPORTED_IMAGE_SUFFIXES:
        pages = [await asyncio.to_thread(_load_image, file_bytes)]
    else:
        raise OcrError("UNSUPPORTED_FILE", "仅支持 JPG / PNG / WebP / PDF 格式的合同文件。")

    if not pages:
        raise OcrError("IMAGE_INVALID", "文件中没有可用页面，请重新上传。")
    return pages


async def recognize_pages(pages: list[PageImage]) -> list[OcrLine]:
    """分析阶段：逐页 OCR 并分配全局唯一行号（L1、L2 ...）。"""
    lines: list[OcrLine] = []
    for page in pages:
        boxes = await asyncio.to_thread(_run_ocr, page.png_bytes)
        for pixel_bbox, text in boxes:
            if len(lines) >= MAX_OCR_LINES:
                logger.warning("OCR 行数超过 %d 行，后续内容已截断", MAX_OCR_LINES)
                break
            lines.append(
                OcrLine(
                    id=f"L{len(lines) + 1}",
                    page=page.page,
                    bbox=_normalize(pixel_bbox, page.ocr_width, page.ocr_height),
                    text=text,
                )
            )
        # 逐页释放 OCR 原始结果与中间数组，避免多页合同把内存顶到峰值
        del boxes
        gc.collect()

    if not lines:
        raise OcrError("OCR_EMPTY", "未能从合同中识别出任何文字，请上传更清晰的图片或 PDF。")

    logger.info("OCR 完成：%d 页 / %d 行", len(pages), len(lines))
    return lines


async def extract_document(file_bytes: bytes, filename: str) -> OcrResult:
    """一次性完成转图 + OCR（保留给脚本 / 测试使用）。"""
    pages = await load_pages(file_bytes, filename)
    lines = await recognize_pages(pages)
    return OcrResult(pages=pages, lines=lines)
