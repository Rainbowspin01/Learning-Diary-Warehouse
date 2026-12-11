"""合同上传、OCR 坐标、审查结果与前端 ContractDocument 对齐的 Schema。"""

from typing import Literal

from pydantic import BaseModel, Field

ContractType = Literal["rent", "labor", "gig", "consume"]
RiskLevel = Literal["high", "medium", "safe"]
MaskEntityType = Literal["name", "phone", "id_card", "bank_card", "address"]


class PageMeta(BaseModel):
    page: int
    width: int
    height: int
    image_url: str


class UploadResponse(BaseModel):
    contract_id: str
    title: str
    contract_type: str
    burn_after_read: bool
    privacy_shield_enabled: bool
    pages: list[PageMeta]


class MaskBBox(BaseModel):
    id: str
    page: int
    bbox: list[float] = Field(description="归一化 [x1, y1, x2, y2]，范围 0~1")
    entity_type: MaskEntityType
    label: str
    masked_placeholder: str


class RiskBBox(BaseModel):
    page: int
    bbox: list[float]


class NegotiationScripts(BaseModel):
    soft: str
    firm: str
    strong: str


class RiskResult(BaseModel):
    id: str
    level: RiskLevel
    category_tag: str
    line_ids: list[str]
    bboxes: list[RiskBBox]
    quote_text: str
    plain_explain: str
    loss_estimate: str
    law_ref: str
    law_content: str = ""
    rewrite_clause: str
    negotiation_scripts: NegotiationScripts


class MissingClauseResult(BaseModel):
    id: str
    title: str
    why_important: str
    supplement_text: str


class EvidenceItem(BaseModel):
    id: str
    title: str
    detail: str
    category: str


class ContractDocument(BaseModel):
    id: str
    title: str
    subtitle: str | None = None
    contract_type: ContractType
    safety_score: int = Field(ge=0, le=100)
    summary: str
    burn_after_read: bool
    privacy_shield_enabled: bool
    is_demo: bool = False
    persisted: bool = Field(
        default=False,
        description="审查结果是否已写入数据库；阅后即焚或数据库不可用时为 false，但结果仍完整返回",
    )
    created_at: str
    pages: list[PageMeta]
    mask_bboxes: list[MaskBBox]
    risks: list[RiskResult]
    missing_clauses: list[MissingClauseResult]
    evidence_checklist: list[EvidenceItem] = Field(default_factory=list)
