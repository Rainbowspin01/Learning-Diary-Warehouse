"""DeepSeek 审查服务：Strict JSON 输出、行号反查合并 bbox、失败修复重试。

红线：
1. 只把「已脱敏 + 带行号前缀」的文本送给模型，模型只允许返回 line_ids；
2. 坐标由后端根据 OCR 映射表反查合并，模型绝不输出像素坐标；
3. law_ref 只能来自 RAG 召回的真实法条；
4. 首次 JSON 校验失败自动修复重试一次，Key 缺失/接口异常返回结构化中文错误。
"""

from __future__ import annotations

import json
import logging
import re

from pydantic import ValidationError

from app.config import settings
from app.schemas.audit import ContractAuditResult
from app.services.privacy_shield import ShieldedLine
from app.services.rag_service import Checklist, LawHit

logger = logging.getLogger("contractlens.llm")

LAW_REF_FALLBACK = "暂无直接法条依据，建议咨询 12348"
PLAIN_EXPLAIN_MAX = 50

SYSTEM_PROMPT = """你是「合同照妖镜」的资深合同风险审查专家，服务对象是租房青年、应届求职者与灵活就业人员。
你的任务：逐条审查合同原文，找出显失公平、违法或高度可疑的条款，并检测「致命留白」（应当写却故意没写的保护条款）。

必须严格遵守以下规则：
1. 只输出一个 JSON 对象，不要输出 markdown、注释或任何解释文字。
2. 风险条款只能用 line_ids 引用原文行号（如 ["L12","L13"]），严禁输出任何坐标或位置描述。
3. line_ids 只能取自用户提供的行号，禁止编造。
4. category_tag 必须按陷阱类型从下列词表中择一填写，禁止自创标签，也禁止把多条风险默认填成同一类；同一份合同里同一标签最多出现 2 次：
   【租房类】押金克扣 / 单方涨租 / 单方解约收回 / 维修转嫁 / 高额滞纳金 / 天价违约金 / 费用转嫁 / 限制居住权利
   【劳动类】试用期陷阱 / 竞业限制 / 培训贷 / 工资克扣 / 社保缺失 / 单方调岗降薪 / 天价违约金
   【零工/消费类】押金克扣 / 培训贷 / 隐形收费 / 自动续费 / 退费限制 / 责任转嫁 / 高额滞纳金
   若确属词表外的新陷阱，才允许使用「其他：简短陷阱名」格式（如「其他：强制绑定第三方服务」）。
5. law_ref 只能原样引用【法律条文候选】中出现的条文（如《民法典》第585条）；候选为空或均不适用时，必须写「暂无直接法条依据，建议咨询 12348」，严禁编造条文号。
6. plain_explain 必须是不超过 50 个汉字的大白话，直指「坑在哪、会亏多少」。
7. loss_estimate 尽量给出量化金额或最坏情况估算。
8. rewrite_clause 给出可直接替换的公平条款文本。
9. negotiation_scripts 必须包含 soft / firm / strong 三档微信话术，语气分别为委婉试探、有理有据、底线强硬。
10. missing_clauses 依据【行业必含保护条款清单】指出合同真正缺失的保护项，并给出可直接附在合同末尾的补充协议文本。
11. safety_score 为 0–100 的整数：<60 高危、60–79 谨慎、≥80 较安全。

输出 JSON Schema（字段名必须完全一致）：
{
  "contract_type": "rent | labor | gig | consume",
  "safety_score": 0,
  "summary": "一句话总结整体风险",
  "risks": [
    {
      "level": "high | medium | safe",
      "category_tag": "从词表选中的陷阱标签（如 单方涨租）",
      "line_ids": ["L1"],
      "quote_text": "原文摘录",
      "plain_explain": "50字内大白话",
      "loss_estimate": "最坏损失预估",
      "law_ref": "《民法典》第585条",
      "rewrite_clause": "公平修改稿",
      "negotiation_scripts": {"soft": "", "firm": "", "strong": ""}
    }
  ],
  "missing_clauses": [
    {"title": "缺失点标题", "why_important": "缺失后果", "supplement_text": "补充协议条款"}
  ]
}"""


class LLMError(Exception):
    """携带前端可直接展示的中文错误码与提示。"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def _client():
    if not settings.deepseek_configured:
        raise LLMError(
            "LLM_NOT_CONFIGURED",
            "未配置 DEEPSEEK_API_KEY，暂时无法使用 AI 能力。"
            "请在后端 .env 中配置 Key 后重试，或使用演示模式体验完整流程。",
        )
    try:
        from openai import AsyncOpenAI
    except Exception as exc:  # 依赖缺失
        raise LLMError("LLM_UNAVAILABLE", f"大模型 SDK 初始化失败（{exc}），请检查后端依赖。") from exc

    return AsyncOpenAI(
        api_key=settings.deepseek_api_key,
        base_url=settings.deepseek_base_url,
        timeout=settings.llm_timeout_seconds,
    )


def _strip_code_fence(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


def _parse_json(raw: str) -> dict:
    try:
        data = json.loads(_strip_code_fence(raw))
    except json.JSONDecodeError as exc:
        raise LLMError("LLM_INVALID_JSON", f"AI 返回内容不是合法 JSON（{exc.msg}），请重新分析。") from exc
    if not isinstance(data, dict):
        raise LLMError("LLM_INVALID_JSON", "AI 返回内容结构异常，请重新分析或使用演示模式。")
    return data


async def _request_json(messages: list[dict], temperature: float | None = None) -> tuple[dict, str]:
    """调用 DeepSeek 并返回 (解析后的 JSON, 原始文本)。所有异常统一转为 LLMError。"""
    client = _client()
    try:
        response = await client.chat.completions.create(
            model=settings.deepseek_model,
            messages=messages,
            response_format={"type": "json_object"},
            temperature=settings.llm_temperature if temperature is None else temperature,
        )
    except LLMError:
        raise
    except Exception as exc:
        logger.warning("DeepSeek 调用失败：%s", exc)
        raise LLMError(
            "LLM_UNAVAILABLE",
            "DeepSeek 服务暂时不可用（网络超时或接口限流），请稍后重试或使用演示模式。",
        ) from exc

    try:
        content = response.choices[0].message.content or ""
    except (AttributeError, IndexError) as exc:
        raise LLMError("LLM_UNAVAILABLE", "DeepSeek 返回内容为空，请稍后重试。") from exc
    return _parse_json(content), content


async def _json_with_repair(
    messages: list[dict],
    validator,
    error_message: str,
    temperature: float | None = None,
) -> dict:
    """首次校验失败时追加一次修复请求，仍失败则抛出结构化错误。"""
    data, raw = await _request_json(messages, temperature=temperature)
    try:
        return validator(data)
    except Exception as exc:
        error_brief = str(exc)[:300]
        logger.warning("首次 JSON 校验失败，尝试修复重试：%s", error_brief)

    repair_messages = messages + [
        {"role": "assistant", "content": raw},
        {
            "role": "user",
            "content": (
                "上面的 JSON 未通过 Schema 校验，错误摘要："
                f"{error_brief}。请严格按 System Prompt 中的 Schema 修正全部字段，"
                "只返回一个完整 JSON 对象，不要任何解释。"
            ),
        },
    ]
    repaired, _ = await _request_json(repair_messages, temperature=temperature)
    try:
        return validator(repaired)
    except Exception as exc:
        logger.warning("JSON 修复重试仍失败：%s", exc)
        raise LLMError("LLM_INVALID_JSON", error_message) from exc


def _merge_bboxes(line_ids: list[str], line_map: dict[str, ShieldedLine]) -> list[dict]:
    """把命中行按页合并为高亮框（后端反查坐标，模型不参与）。"""
    per_page: dict[int, list[float]] = {}
    for line_id in line_ids:
        line = line_map.get(line_id)
        if line is None:
            continue
        current = per_page.get(line.page)
        if current is None:
            per_page[line.page] = list(line.bbox)
        else:
            current[0] = min(current[0], line.bbox[0])
            current[1] = min(current[1], line.bbox[1])
            current[2] = max(current[2], line.bbox[2])
            current[3] = max(current[3], line.bbox[3])

    return [
        {"page": page, "bbox": [round(value, 4) for value in bbox]}
        for page, bbox in sorted(per_page.items())
    ]


def _normalize_line_ids(raw_ids: list[str], line_map: dict[str, ShieldedLine]) -> list[str]:
    result: list[str] = []
    for raw in raw_ids or []:
        if not isinstance(raw, str):
            continue
        token = raw.strip().upper().lstrip("[").rstrip("]")
        if token in line_map and token not in result:
            result.append(token)
    return result


def _resolve_law_ref(law_ref: str, laws: list[LawHit]) -> tuple[str, str]:
    """校验 law_ref 是否来自 RAG 召回的真实法条，返回 (规范化引用, 条文原文)。"""
    ref = (law_ref or "").strip()
    if not ref or "暂无" in ref:
        return LAW_REF_FALLBACK, ""

    matched = [hit for hit in laws if hit.article_no in ref or hit.ref in ref]
    if not matched:
        return LAW_REF_FALLBACK, ""

    normalized = " & ".join(hit.ref for hit in matched)
    content = "\n".join(f"{hit.ref}：{hit.content}" for hit in matched)
    return normalized, content


def _truncate(text: str, limit: int) -> str:
    text = (text or "").strip()
    return text[:limit]


def _build_user_prompt(
    contract_type: str,
    numbered_text: str,
    laws: list[LawHit],
    checklist: Checklist,
) -> str:
    law_block = "\n".join(hit.as_prompt_line() for hit in laws) or "（本次未召回可引用条文，law_ref 请统一填写「暂无直接法条依据，建议咨询 12348」）"

    checklist_lines = []
    for item in checklist.items[:10]:
        checklist_lines.append(
            f"- {item.get('title', '')}｜缺失后果：{item.get('why_important', '')}"
            f"｜补充协议参考：{item.get('supplement_text', '')}"
        )
    checklist_block = "\n".join(checklist_lines) or "（本类型暂无必含条款清单）"

    return (
        f"【合同类型】{contract_type}\n"
        f"【法律条文候选】\n{law_block}\n\n"
        f"【行业必含保护条款清单】\n{checklist_block}\n\n"
        f"【合同原文（已脱敏，行号前缀）】\n{numbered_text}\n\n"
        "请严格按 System Prompt 的 JSON Schema 输出审查结果。"
    )


def _validate_audit(data: dict) -> ContractAuditResult:
    return ContractAuditResult.model_validate(data)


def _finalize(
    audit: ContractAuditResult,
    contract_type: str,
    lines: list[ShieldedLine],
    laws: list[LawHit],
) -> dict:
    line_map = {line.id: line for line in lines}

    risks: list[dict] = []
    for index, risk in enumerate(audit.risks, start=1):
        line_ids = _normalize_line_ids(risk.line_ids, line_map)
        if not line_ids:
            logger.warning("风险条目「%s」未匹配到有效行号，已保留但无高亮框", risk.category_tag)

        if risk.quote_text.strip():
            quote_text = risk.quote_text.strip()
        else:
            quote_text = " ".join(line_map[line_id].text for line_id in line_ids)

        law_ref, law_content = _resolve_law_ref(risk.law_ref, laws)

        risks.append(
            {
                "id": f"r-{index}",
                "level": risk.level,
                "category_tag": risk.category_tag,
                "line_ids": line_ids,
                "bboxes": _merge_bboxes(line_ids, line_map),
                "quote_text": quote_text,
                "plain_explain": _truncate(risk.plain_explain, PLAIN_EXPLAIN_MAX),
                "loss_estimate": risk.loss_estimate,
                "law_ref": law_ref,
                "law_content": law_content,
                "rewrite_clause": risk.rewrite_clause,
                "negotiation_scripts": risk.negotiation_scripts.model_dump(),
            }
        )

    missing = [
        {
            "id": f"mc-{index}",
            "title": item.title,
            "why_important": item.why_important,
            "supplement_text": item.supplement_text,
        }
        for index, item in enumerate(audit.missing_clauses, start=1)
    ]

    final_type = contract_type if contract_type in {"rent", "labor", "gig", "consume"} else audit.contract_type
    return {
        "contract_type": final_type,
        "safety_score": max(0, min(100, int(audit.safety_score))),
        "summary": audit.summary,
        "risks": risks,
        "missing_clauses": missing,
    }


async def analyze_contract(
    contract_type: str,
    lines: list[ShieldedLine],
    laws: list[LawHit],
    checklist: Checklist,
) -> dict:
    """执行一次完整审查：脱敏文本 + 法条候选 → Strict JSON → bbox 反查合并。"""
    if not lines:
        raise LLMError("EMPTY_CONTRACT_TEXT", "合同中没有可用于审查的文字，请重新上传更清晰的文件。")

    numbered_text = "\n".join(f"[{line.id}] {line.text}" for line in lines)
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {
            "role": "user",
            "content": _build_user_prompt(contract_type, numbered_text, laws, checklist),
        },
    ]
    data = await _json_with_repair(
        messages,
        _validate_audit,
        "AI 返回的审查结果格式异常，已尝试自动修复仍失败，请重新分析或使用演示模式。",
    )
    return _finalize(data, contract_type, lines, laws)


ROLE_PERSONAS = {
    "landlord": "一位精明强势、习惯用「行业都这么签」推脱的房东 / 二房东，会反复强调押金是防跑路、房子还要租给别人",
    "hr": "一位强势、擅长用公司制度与法务流程施压的 HR，习惯把问题推给「公司规定」与「入职审批」",
    "platform": "一位习惯把责任推给外包公司或骑手个人的平台 / 站点负责人，强调系统规则与派单权限",
    "merchant": "一位只想尽快成交、回避退费问题的商家负责人，惯用「送课补偿」「走特批」拖延",
}

# 谈判预演温度：0.7 保证同参数多轮生成不重复，同时保持对手人设稳定
NEGOTIATION_TEMPERATURE = 0.7

NEGOTIATION_SYSTEM_PROMPT = """你是「合同照妖镜」的 AI 谈判教练，同时扮演谈判对手与教练两个角色。
必须严格贴合【对手人设】的语气与立场：强势、老练、会推诿施压，但不得辱骂、威胁或人身攻击。

硬性要求：
1. opponent_reply 是对手针对用户最新一条消息的回复，必须逐条回应用户提出的具体条件
   （如提前通知天数、是否已找到转租人、退费比例、书面补充条款、押金退还时限等）。
   可以部分答应、讨价还价或推诿，但不许答非所问，也不许整段照抄历史对话。
2. coach_tip 不超过 80 个汉字，指出对方本轮话术的弱点与可执行的反制点。
   引用法条时只能引用【可用法条】中列出的条文；【可用法条】为空时必须写成「常识建议：……」，严禁编造条文号。
3. suggested_reply 是用户下一句可直接复制发微信的原话，礼貌但明确，必须包含具体诉求（金额 / 天数 / 书面条款）。
4. 只输出一个 JSON 对象，字段固定为 opponent_reply / coach_tip / suggested_reply，不要输出 markdown 或解释文字。"""

# 未配置 Key / 调用失败时的模板降级话术（响应会带 fallback=true）
NEGOTIATION_FALLBACK_REPLIES: dict[str, list[str]] = {
    "landlord": [
        "咱们这行租房合同都是这么签的，模板改不了。你说的条件我记下了，但押金就是防你中途跑路的，真到退租那天我肯定不会乱扣。",
        "你提的提前通知和转租我可以考虑，但白纸黑字改合同太麻烦。这样吧，你先转定金，到时候真有事咱们微信上商量就行。",
        "行，退一步讲，提前通知我可以接受，押金也会按天算。但违约金必须保留，不然房子空着谁负责？",
    ],
    "hr": [
        "同学，这是公司法务统一的入职协议，应届生都这么签。你说的条款我无权改，得走法务流程，先签了再说。",
        "你说的培训费和试用期问题，我帮你问一下法务。不过公司培养你也要成本，完全免除不太现实，最多给你换成服务期约定。",
        "好，我可以帮你申请免除培训分期，但服务期和违约金得保留，这是公司规定，我也只能争取到这个程度。",
    ],
    "platform": [
        "兄弟，咱们站点所有人都签这个协议，你不签系统就没法给你派单。你说的这些保障，平台那边有统一安排。",
        "你说的保险和结算周期，我可以帮你在站点内部登记一下。但个体户和承揽关系是平台规定，改不了。",
        "行，保险我可以帮你确认保单，但押金和扣罚标准是站点统一规定，最多给你宽限几天。",
    ],
    "merchant": [
        "我们这个卡一直是这么卖的，签之前都跟你讲清楚了。你说的退费条件，公司规定售出后不能退。",
        "你说的按比例退费我可以帮你申请，但过期清零是系统设置，我也改不了。要不给你多送几节课？",
        "好，退费我可以帮你走特批，但需要扣一部分手续费，你把具体金额说出来我们商量。",
    ],
}


def _validate_negotiation(data: dict) -> dict:
    keys = ("opponent_reply", "coach_tip", "suggested_reply")
    result = {}
    for key in keys:
        value = data.get(key)
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"字段 {key} 缺失或为空")
        result[key] = value.strip()
    return {
        "opponent_reply": _truncate(result["opponent_reply"], 600),
        "coach_tip": _truncate(result["coach_tip"], 300),
        "suggested_reply": _truncate(result["suggested_reply"], 600),
    }


def _fallback_negotiation(role: str, risk_tag: str, history: list[dict]) -> dict:
    """大模型不可用时的模板降级：保持可演练，但不冒充真实 AI。"""
    rounds = sum(1 for item in history if item.get("role") == "user")
    replies = NEGOTIATION_FALLBACK_REPLIES.get(role, NEGOTIATION_FALLBACK_REPLIES["landlord"])
    reply = replies[min(max(rounds - 1, 0), len(replies) - 1)]
    tag = risk_tag or "这条条款"
    return {
        "opponent_reply": reply,
        "coach_tip": f"常识建议：对方在回避「{tag}」的核心责任，先把口头承诺写进补充条款，再谈金额与时限。",
        "suggested_reply": (
            f"理解您的难处，但「{tag}」这条对我风险太大。咱们按对等原则改成书面约定："
            "明确责任上限与退还时限，双方在补充条款上签字确认，我就签。"
        ),
    }


async def _legal_candidates(contract_type: str, risk_tag: str, quote_text: str) -> list[str]:
    """从知识库召回教练点评可引用的法条；数据库或检索失败时返回空列表。"""
    try:
        from app.database import SessionLocal
        from app.services import rag_service

        async with SessionLocal() as session:
            hits = await rag_service.retrieve_laws(
                session,
                contract_type,
                f"{risk_tag} {quote_text}".strip(),
                top_k=4,
            )
    except Exception as exc:  # 召回失败不能阻断谈判预演
        logger.warning("谈判预演法条召回失败，将按常识建议输出：%s", exc)
        return []
    return [f"- {hit.ref}：{hit.content[:120]}" for hit in hits]


async def simulate_negotiation(
    contract_type: str,
    role: str,
    risk_tag: str,
    quote_text: str,
    rewrite_clause: str,
    history: list[dict],
) -> dict:
    """AI 谈判预演：DeepSeek 真实生成对手回复 + 破局点评 + 建议话术。

    失败或未配置 Key 时降级为模板话术，并通过 fallback=True 明示调用方。
    """
    laws = await _legal_candidates(contract_type, risk_tag, quote_text)
    history_lines = "\n".join(
        f"{'用户' if item['role'] == 'user' else '对手'}：{item['content']}" for item in history
    ) or "（暂无历史对话，这是第一轮）"
    latest_user = next(
        (item.get("content", "") for item in reversed(history) if item.get("role") == "user"),
        "",
    )
    law_block = "\n".join(laws) if laws else "（本轮未召回可用法条，禁止引用具体条号）"

    user_prompt = (
        f"【合同类型】{contract_type}\n"
        f"【对手人设】{ROLE_PERSONAS.get(role, ROLE_PERSONAS['landlord'])}\n"
        f"【争议条款标签】{risk_tag}\n"
        f"【条款原文】{quote_text or '（未提供）'}\n"
        f"【我方期望的修改稿】{rewrite_clause or '（未提供）'}\n"
        f"【可用法条】\n{law_block}\n"
        f"【历史对话】\n{history_lines}\n\n"
        f"【用户最新一条消息】{latest_user or '（用户尚未发言）'}\n"
        "请以对手身份回应用户最新一条消息，至少点名回应用户提出的一个具体数字或条件，"
        "并给出破局点评与建议回复。"
    )
    messages = [
        {"role": "system", "content": NEGOTIATION_SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]
    try:
        data = await _json_with_repair(
            messages,
            _validate_negotiation,
            "AI 谈判回复格式异常，已尝试自动修复仍失败，请重试本轮或使用演示模式。",
            temperature=NEGOTIATION_TEMPERATURE,
        )
    except LLMError as exc:
        logger.warning("谈判预演降级为模板回复：%s - %s", exc.code, exc.message)
        return {**_fallback_negotiation(role, risk_tag, history), "fallback": True}
    return {**data, "fallback": False}
