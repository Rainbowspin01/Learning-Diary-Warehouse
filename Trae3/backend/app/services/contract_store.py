"""合同存储层：上传会话内存缓存、阅后即焚 TTL 缓存、非焚模式落库与页图读取。"""

from __future__ import annotations

import logging
import time
import uuid

from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal
from app.models import Contract, ContractRisk
from app.schemas.contract import (
    ContractDocument,
    MaskBBox,
    MissingClauseResult,
    PageMeta,
    RiskBBox,
    RiskResult,
    NegotiationScripts,
)
from app.services.ocr_service import PageImage

logger = logging.getLogger("contractlens.store")

MAX_CACHE_ENTRIES = 200
TOMBSTONE_TTL_SECONDS = 24 * 3600


class ContractNotFound(Exception):
    """合同不存在或上传会话已过期。"""


class ContractGone(Exception):
    """阅后即焚合同已销毁（对应 HTTP 410）。"""


class StorageError(Exception):
    """存储层错误，携带前端可直接展示的中文提示。"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


class UploadSession:
    def __init__(
        self,
        contract_id: str,
        filename: str,
        title: str,
        contract_type: str,
        burn_after_read: bool,
        privacy_shield_enabled: bool,
        pages: list[PageImage],
        pages_meta: list[dict],
    ) -> None:
        self.contract_id = contract_id
        self.filename = filename
        self.title = title
        self.contract_type = contract_type
        self.burn_after_read = burn_after_read
        self.privacy_shield_enabled = privacy_shield_enabled
        self.pages = pages
        self.pages_meta = pages_meta
        self.expires_at = time.time() + settings.upload_session_ttl_seconds


_uploads: dict[str, UploadSession] = {}
_burn_documents: dict[str, dict] = {}
_tombstones: dict[str, float] = {}


def new_contract_id() -> str:
    return str(uuid.uuid4())


def _prune() -> None:
    now = time.time()
    for key in [key for key, session in _uploads.items() if session.expires_at < now]:
        _uploads.pop(key, None)
    for key in [key for key, entry in _burn_documents.items() if entry["expires_at"] < now]:
        _burn_documents.pop(key, None)
        _tombstones[key] = now + TOMBSTONE_TTL_SECONDS
    for key in [key for key, expires in _tombstones.items() if expires < now]:
        _tombstones.pop(key, None)


def prepare_pages(contract_id: str, pages: list[PageImage], burn_after_read: bool) -> list[dict]:
    """生成页图元数据；非焚模式把 PNG 写入磁盘，焚毁模式只留在内存。"""
    pages_meta: list[dict] = []
    if not burn_after_read:
        directory = settings.pages_dir / contract_id
        directory.mkdir(parents=True, exist_ok=True)

    for page in pages:
        if burn_after_read:
            image_url = f"/api/contracts/{contract_id}/pages/{page.page}"
        else:
            file_path = settings.pages_dir / contract_id / f"page_{page.page}.png"
            file_path.write_bytes(page.png_bytes)
            image_url = f"/static/pages/{contract_id}/page_{page.page}.png"
        pages_meta.append(
            {
                "page": page.page,
                "width": page.width,
                "height": page.height,
                "image_url": image_url,
            }
        )
    return pages_meta


def register_upload(
    contract_id: str,
    filename: str,
    title: str,
    contract_type: str,
    burn_after_read: bool,
    privacy_shield_enabled: bool,
    pages: list[PageImage],
    pages_meta: list[dict],
) -> UploadSession:
    _prune()
    if len(_uploads) >= MAX_CACHE_ENTRIES:
        _uploads.pop(next(iter(_uploads)), None)
    session = UploadSession(
        contract_id=contract_id,
        filename=filename,
        title=title,
        contract_type=contract_type,
        burn_after_read=burn_after_read,
        privacy_shield_enabled=privacy_shield_enabled,
        pages=pages,
        pages_meta=pages_meta,
    )
    _uploads[contract_id] = session
    return session


def get_upload_session(contract_id: str) -> UploadSession:
    _prune()
    session = _uploads.get(contract_id)
    if session is None:
        raise ContractNotFound("上传会话不存在或已过期，请返回首页重新上传合同。")
    return session


def touch_upload_session(session: UploadSession) -> None:
    """分析开始时续期，避免 OCR + LLM 耗时导致会话中途过期。"""
    session.expires_at = time.time() + settings.upload_session_ttl_seconds


async def store_document(
    document: ContractDocument,
    session: UploadSession,
    ocr_lines: list[dict],
) -> bool:
    """存储审查结果并返回是否成功落库。

    落库失败只记录日志、返回 False，绝不向上抛出，避免吞掉已经生成的审查结果。
    """
    if document.burn_after_read:
        try:
            _prune()
            _burn_documents[document.id] = {
                "document": document.model_dump(),
                "expires_at": time.time() + settings.burn_ttl_seconds,
                "pages": {page.page: page.png_bytes for page in session.pages},
            }
            logger.info(
                "合同 %s 已进入阅后即焚内存缓存（%d 秒）",
                document.id,
                settings.burn_ttl_seconds,
            )
        except Exception as exc:
            logger.exception("阅后即焚内存缓存写入失败：%s", exc)
        return False

    try:
        await persist_document(document, ocr_lines)
    except Exception as exc:
        logger.error("审查结果落库失败（结果仍返回前端，persisted=false）：%s", exc)
        return False

    _uploads.pop(document.id, None)
    return True


async def persist_document(document: ContractDocument, ocr_lines: list[dict]) -> None:
    try:
        async with SessionLocal() as db:
            contract = Contract(
                id=uuid.UUID(document.id),
                title=document.title,
                contract_type=document.contract_type,
                safety_score=document.safety_score,
                summary=document.summary,
                burn_after_read=False,
                privacy_shield_enabled=document.privacy_shield_enabled,
                pages_meta=[page.model_dump() for page in document.pages],
                ocr_lines=ocr_lines,
                mask_bboxes=[mask.model_dump() for mask in document.mask_bboxes],
                missing_clauses=[item.model_dump() for item in document.missing_clauses],
            )
            db.add(contract)
            for order, risk in enumerate(document.risks):
                db.add(
                    ContractRisk(
                        contract_id=contract.id,
                        level=risk.level,
                        category_tag=risk.category_tag,
                        line_indices=risk.line_ids,
                        bboxes=[bbox.model_dump() for bbox in risk.bboxes],
                        quote_text=risk.quote_text,
                        plain_explain=risk.plain_explain,
                        loss_estimate=risk.loss_estimate,
                        law_ref=risk.law_ref,
                        law_content=risk.law_content,
                        rewrite_clause=risk.rewrite_clause,
                        negotiation_scripts=risk.negotiation_scripts.model_dump(),
                        sort_order=order,
                    )
                )
            await db.commit()
            logger.info("合同 %s 已写入数据库（%d 条风险）", document.id, len(document.risks))
    except Exception as exc:
        logger.error("合同落库失败：%s", exc)
        raise StorageError(
            "DB_UNAVAILABLE",
            "审查已完成，但数据库写入失败（连接不可用或表未初始化），请检查数据库后重试。",
        ) from exc


async def load_document(contract_id: str) -> ContractDocument:
    _prune()
    cached = _burn_documents.get(contract_id)
    if cached is not None:
        return ContractDocument.model_validate(cached["document"])

    if contract_id in _tombstones:
        raise ContractGone(
            "该合同已开启阅后即焚，原图与审查结果已自动销毁，请返回首页重新上传。"
        )

    try:
        contract_uuid = uuid.UUID(contract_id)
    except ValueError as exc:
        raise ContractNotFound("合同 ID 格式不正确，请返回首页重新上传。") from exc

    try:
        async with SessionLocal() as db:
            contract = await db.scalar(select(Contract).where(Contract.id == contract_uuid))
            if contract is None:
                raise ContractNotFound("未找到该合同，可能链接有误或数据已被清理。")
            risks = (
                await db.scalars(
                    select(ContractRisk)
                    .where(ContractRisk.contract_id == contract.id)
                    .order_by(ContractRisk.sort_order)
                )
            ).all()
    except (ContractNotFound, ContractGone):
        raise
    except Exception as exc:
        logger.error("读取合同失败：%s", exc)
        raise StorageError("DB_UNAVAILABLE", "数据库暂时不可用，请稍后重试或使用演示模式。") from exc

    return ContractDocument(
        id=str(contract.id),
        title=contract.title,
        subtitle=None,
        contract_type=contract.contract_type,
        safety_score=contract.safety_score or 0,
        summary=contract.summary or "",
        burn_after_read=contract.burn_after_read,
        privacy_shield_enabled=contract.privacy_shield_enabled,
        persisted=True,
        created_at=contract.created_at.strftime("%Y-%m-%d %H:%M"),
        pages=[PageMeta.model_validate(meta) for meta in contract.pages_meta or []],
        mask_bboxes=[MaskBBox.model_validate(mask) for mask in contract.mask_bboxes or []],
        risks=[
            RiskResult(
                id=str(risk.id),
                level=risk.level,
                category_tag=risk.category_tag,
                line_ids=list(risk.line_indices or []),
                bboxes=[RiskBBox.model_validate(bbox) for bbox in risk.bboxes or []],
                quote_text=risk.quote_text,
                plain_explain=risk.plain_explain,
                loss_estimate=risk.loss_estimate or "",
                law_ref=risk.law_ref or "",
                law_content=risk.law_content or "",
                rewrite_clause=risk.rewrite_clause or "",
                negotiation_scripts=NegotiationScripts.model_validate(
                    risk.negotiation_scripts or {"soft": "", "firm": "", "strong": ""}
                ),
            )
            for risk in risks
        ],
        missing_clauses=[
            MissingClauseResult.model_validate(item) for item in contract.missing_clauses or []
        ],
        evidence_checklist=[],
    )


def get_page_bytes(contract_id: str, page: int) -> bytes:
    _prune()
    cached = _burn_documents.get(contract_id)
    if cached is not None:
        data = cached["pages"].get(page)
        if data is None:
            raise ContractNotFound("该合同的指定页不存在。")
        return data

    if contract_id in _tombstones:
        raise ContractGone("该合同已开启阅后即焚并已自动销毁，页面图片不可再访问。")

    session = _uploads.get(contract_id)
    if session is not None:
        for page_image in session.pages:
            if page_image.page == page:
                return page_image.png_bytes

    file_path = settings.pages_dir / contract_id / f"page_{page}.png"
    if not file_path.exists():
        raise ContractNotFound("页图不存在或已过期。")
    return file_path.read_bytes()
