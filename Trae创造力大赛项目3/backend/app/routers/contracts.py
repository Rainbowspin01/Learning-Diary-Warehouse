"""合同上传、SSE 流式审查、结果查询与页图读取路由。"""

from __future__ import annotations

import json
import logging
import re
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import Response, StreamingResponse

from app.config import settings
from app.database import SessionLocal
from app.errors import api_error
from app.schemas.contract import (
    ContractDocument,
    MaskBBox,
    MissingClauseResult,
    PageMeta,
    RiskResult,
    UploadResponse,
)
from app.services import contract_store, llm_analyzer, ocr_service, privacy_shield, rag_service
from app.services.contract_store import ContractGone, ContractNotFound, StorageError
from app.services.ocr_service import OcrError

logger = logging.getLogger("contractlens.contracts")

router = APIRouter()

CONTRACT_TYPES = {"auto", "rent", "labor", "gig", "consume"}
SUPPORTED_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}
TYPE_LABELS = {
    "auto": "合同",
    "rent": "房屋租赁合同",
    "labor": "劳动合同",
    "gig": "灵活用工协议",
    "consume": "预付消费合同",
}
GENERIC_STEMS = {"image", "img", "scan", "upload", "photo", "合同", "document"}
# 前端上传若把文件名写成 UUID / page_1 / 纯数字，标题会变成无意义字符，需回退为场景名
UUID_STEM_RE = re.compile(
    r"^[0-9a-f]{8}(-?[0-9a-f]{4}){3}-?[0-9a-f]{12}$",
    re.IGNORECASE,
)
PLACEHOLDER_STEM_RE = re.compile(
    r"^(?:page|img|image|scan|upload|photo|document|file)[-_]?\d*$|^\d+$",
    re.IGNORECASE,
)


def _build_title(filename: str | None, contract_type: str) -> str:
    stem = Path(filename or "").stem.strip()
    if (
        stem
        and stem.lower() not in GENERIC_STEMS
        and not UUID_STEM_RE.match(stem)
        and not PLACEHOLDER_STEM_RE.match(stem)
    ):
        return f"《{stem[:40]}》"
    return f"《{TYPE_LABELS.get(contract_type, '合同')}》"


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _ocr_error_response(exc: OcrError):
    status = 422
    if exc.code == "OCR_UNAVAILABLE":
        status = 503
    elif exc.code in {"OCR_FAILED"}:
        status = 500
    return api_error(status, exc.code, exc.message)


@router.post("/upload", response_model=UploadResponse, summary="上传合同并生成页图")
async def upload_contract(
    file: UploadFile = File(...),
    contract_type: str = Form("auto"),
    privacy_shield: bool = Form(True),
    burn_after_read: bool = Form(False),
):
    if contract_type not in CONTRACT_TYPES:
        return api_error(422, "INVALID_CONTRACT_TYPE", "合同类型仅支持 auto / rent / labor / gig / consume。")

    filename = file.filename or ""
    suffix = Path(filename).suffix.lower()
    if suffix not in SUPPORTED_SUFFIXES:
        return api_error(415, "UNSUPPORTED_FILE_TYPE", "仅支持 JPG / PNG / WebP / PDF 格式的合同文件。")

    contents = await file.read()
    if not contents:
        return api_error(422, "EMPTY_FILE", "上传的文件内容为空，请重新选择文件。")

    limit_bytes = settings.max_upload_size_mb * 1024 * 1024
    if len(contents) > limit_bytes:
        return api_error(
            413,
            "FILE_TOO_LARGE",
            f"文件大小超过 {settings.max_upload_size_mb}MB 限制，请压缩后重新上传。",
        )

    contract_id = contract_store.new_contract_id()
    title = _build_title(filename, contract_type)

    try:
        pages = await ocr_service.load_pages(contents, filename)
    except OcrError as exc:
        return _ocr_error_response(exc)

    pages_meta = contract_store.prepare_pages(contract_id, pages, burn_after_read)
    contract_store.register_upload(
        contract_id=contract_id,
        filename=filename,
        title=title,
        contract_type=contract_type,
        burn_after_read=burn_after_read,
        privacy_shield_enabled=privacy_shield,
        pages=pages,
        pages_meta=pages_meta,
    )

    logger.info(
        "合同上传成功：%s（%d 页，类型=%s，焚毁=%s，隐私盾=%s）",
        contract_id,
        len(pages),
        contract_type,
        burn_after_read,
        privacy_shield,
    )
    return UploadResponse(
        contract_id=contract_id,
        title=title,
        contract_type=contract_type,
        burn_after_read=burn_after_read,
        privacy_shield_enabled=privacy_shield,
        pages=[PageMeta.model_validate(meta) for meta in pages_meta],
    )


@router.get("/{contract_id}/analyze/stream", summary="SSE 流式审查")
async def analyze_contract_stream(contract_id: str):
    async def event_stream():
        try:
            session = contract_store.get_upload_session(contract_id)
        except ContractNotFound as exc:
            yield _sse("error", {"code": "UPLOAD_EXPIRED", "message": str(exc)})
            return
        contract_store.touch_upload_session(session)

        # 1) OCR：逐行文字 + 归一化坐标
        yield _sse("stage", {"stage": "ocr", "message": "正在提取逐行文字与坐标..."})
        try:
            lines = await ocr_service.recognize_pages(session.pages)
        except OcrError as exc:
            yield _sse("error", {"code": exc.code, "message": exc.message})
            return

        # 2) 隐私盾：必须在调用大模型之前完成
        yield _sse("stage", {"stage": "privacy", "message": "隐私盾正在识别并遮蔽敏感信息..."})
        shielded = privacy_shield.shield_lines(lines)
        yield _sse(
            "stage",
            {
                "stage": "privacy",
                "message": f"隐私盾已自动遮蔽 {len(shielded.mask_bboxes)} 处敏感信息",
            },
        )
        yield _sse(
            "pages_ready",
            {"pages": session.pages_meta, "mask_bboxes": shielded.mask_bboxes},
        )

        # 3) RAG：向量优先、关键词兜底
        yield _sse("stage", {"stage": "rag", "message": "正在匹配法律条文与行业必查清单..."})
        rag_type = session.contract_type if session.contract_type != "auto" else "general"
        laws: list[rag_service.LawHit] = []
        try:
            async with SessionLocal() as db:
                laws = await rag_service.retrieve_laws(
                    db, rag_type, shielded.numbered_text()
                )
        except Exception as exc:
            logger.warning("法律条文召回失败（降级为空候选）：%s", exc)
        checklist = rag_service.load_checklist(session.contract_type)
        yield _sse(
            "stage",
            {
                "stage": "rag",
                "message": (
                    f"已召回 {len(laws)} 条相关法律条文与 {len(checklist.items)} 项必查保护条款"
                ),
            },
        )

        # 4) DeepSeek Strict JSON 审查
        yield _sse(
            "stage",
            {"stage": "llm", "message": "DeepSeek 正在深度排雷并生成谈判话术..."},
        )
        try:
            result = await llm_analyzer.analyze_contract(
                session.contract_type, shielded.lines, laws, checklist
            )
        except llm_analyzer.LLMError as exc:
            logger.warning("AI 审查失败：%s - %s", exc.code, exc.message)
            yield _sse("error", {"code": exc.code, "message": exc.message})
            return
        except Exception as exc:
            logger.exception("AI 审查出现未预期异常：%s", exc)
            yield _sse(
                "error",
                {"code": "ANALYSIS_FAILED", "message": "分析过程出现异常，请重试或使用演示模式。"},
            )
            return

        document = ContractDocument(
            id=contract_id,
            title=session.title,
            subtitle=None,
            contract_type=result["contract_type"],
            safety_score=result["safety_score"],
            summary=result["summary"],
            burn_after_read=session.burn_after_read,
            privacy_shield_enabled=session.privacy_shield_enabled,
            created_at=datetime.now().strftime("%Y-%m-%d %H:%M"),
            pages=[PageMeta.model_validate(meta) for meta in session.pages_meta],
            mask_bboxes=[MaskBBox.model_validate(mask) for mask in shielded.mask_bboxes],
            risks=[RiskResult.model_validate(risk) for risk in result["risks"]],
            missing_clauses=[
                MissingClauseResult.model_validate(item) for item in result["missing_clauses"]
            ],
        )

        ocr_lines = [
            {"id": line.id, "page": line.page, "bbox": line.bbox, "text": line.text}
            for line in shielded.lines
        ]
        # 存储失败（如数据库不可用）绝不吞掉审查结果：仅记录日志并在 result 中标记 persisted=false
        persisted = False
        try:
            persisted = await contract_store.store_document(document, session, ocr_lines)
        except Exception as exc:
            logger.exception("合同存储出现未预期异常（结果仍正常返回）：%s", exc)
        document = document.model_copy(update={"persisted": persisted})

        yield _sse("result", document.model_dump())

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/{contract_id}", response_model=ContractDocument, summary="获取审查结果")
async def get_contract(contract_id: str):
    try:
        return await contract_store.load_document(contract_id)
    except ContractGone as exc:
        return api_error(410, "CONTRACT_BURNED", str(exc))
    except ContractNotFound as exc:
        return api_error(404, "CONTRACT_NOT_FOUND", str(exc))
    except StorageError as exc:
        return api_error(503, exc.code, exc.message)


@router.get("/{contract_id}/pages/{page}", summary="获取合同页图（支持阅后即焚内存页图）")
async def get_contract_page(contract_id: str, page: int):
    try:
        data = contract_store.get_page_bytes(contract_id, page)
    except ContractGone as exc:
        return api_error(410, "CONTRACT_BURNED", str(exc))
    except ContractNotFound as exc:
        return api_error(404, "PAGE_NOT_FOUND", str(exc))
    return Response(
        content=data,
        media_type="image/png",
        headers={"Cache-Control": "no-store"},
    )
