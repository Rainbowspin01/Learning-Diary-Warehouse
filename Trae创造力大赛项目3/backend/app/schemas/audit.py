"""DeepSeek Strict JSON 审查结果 Schema（与 DEV 文档第 5.3 节、前端 types.ts 对齐）。"""

from typing import Literal

from pydantic import BaseModel, Field


class NegotiationScripts(BaseModel):
    soft: str = Field(description="委婉试探版微信话术，不伤和气")
    firm: str = Field(description="有理有据版，引用常识与法规")
    strong: str = Field(description="底线强硬版，明确拒绝违法条款")


class RiskItem(BaseModel):
    level: Literal["high", "medium", "safe"]
    category_tag: str = Field(description="短标签，如：押金克扣、天价违约金")
    line_ids: list[str] = Field(description="命中的原文行号，如 ['L12', 'L13']")
    quote_text: str
    plain_explain: str = Field(description="50字以内大白话解读，直指要害")
    loss_estimate: str = Field(description="最坏情况量化损失预估")
    law_ref: str = Field(description="引用的RAG法条，如：《民法典》第585条")
    rewrite_clause: str = Field(description="修改后的公平条款文本")
    negotiation_scripts: NegotiationScripts


class MissingClause(BaseModel):
    title: str = Field(description="缺失的关键保护点，如：未约定押金退还时限")
    why_important: str
    supplement_text: str = Field(description="可直接附在合同末尾的补充协议条款")


class ContractAuditResult(BaseModel):
    contract_type: Literal["rent", "labor", "gig", "consume"]
    safety_score: int = Field(ge=0, le=100)
    summary: str
    risks: list[RiskItem]
    missing_clauses: list[MissingClause]
