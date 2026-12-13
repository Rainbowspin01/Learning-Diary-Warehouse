import {
  CommunityStats,
  CommunityTrap,
  ContractDocument,
  ContractType,
  ContractUploadResponse,
  ContractUploadType,
  MaskBBox,
  NegotiationMessage,
  NormalizedBBox,
  PageMeta,
  RiskItem,
  RiskLevel,
} from "./types";
import {
  DEMO_CONTRACTS,
  INITIAL_COMMUNITY_STATS,
  INITIAL_COMMUNITY_TRAPS,
} from "./demo-data";
import { readStorageJSON, writeStorageJSON } from "./storage";

/* ==========================================================================
 * 真实后端接入层：REST 请求、结构化中文错误、SSE 地址与资产 URL 规范化
 * ========================================================================== */

/** 后端地址：本地取 .env.local，生产留空即走同域 rewrites 代理 */
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/+$/, "");

/** 统一请求超时（毫秒） */
export const REQUEST_TIMEOUT_MS = 15_000;

/** 后端冷启动 / 休眠唤醒期间展示的统一提示（Render 免费实例首次访问约 30–60 秒） */
export const SERVICE_WAKING_MESSAGE =
  "服务唤醒中，请稍候…首次访问或休眠唤醒约需 30–60 秒，请勿关闭页面。";

/** 网关层返回这些状态码时，通常意味着服务正在唤醒而不是业务错误 */
const WAKE_STATUS_CODES = new Set([502, 503, 504]);

/** 结构化中文接口错误：code / message 由后端原样透传给 UI */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

/** 任意异常 → ApiError，保证页面永远能展示可读的中文原因 */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof Error) {
    return new ApiError("UNKNOWN_ERROR", error.message || "请求失败，请稍后重试。");
  }
  return new ApiError("UNKNOWN_ERROR", "请求失败，请稍后重试。");
}

/** 相对路径拼后端地址；data: / blob: / http(s) 开头原样返回 */
export function resolveAssetUrl(url: string): string {
  if (!url) return url;
  if (/^(data:|blob:|https?:)/i.test(url)) return url;
  return `${API_BASE_URL}${url.startsWith("/") ? url : `/${url}`}`;
}

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

/**
 * 统一 JSON 请求封装：自动解析、超时中断、结构化中文错误。
 * 后端返回的 { code, message } 会被原样透传，不做二次改写。
 */
export async function request<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const readOnly = method === "GET" || method === "HEAD";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(buildUrl(path), {
      cache: "no-store",
      ...init,
      signal: controller.signal,
    });
    const raw = await response.text();
    let payload: unknown = null;
    if (raw) {
      try {
        payload = JSON.parse(raw);
      } catch {
        payload = raw;
      }
    }

    if (!response.ok) {
      const body = (payload ?? {}) as { code?: unknown; message?: unknown };
      const hasBackendMessage =
        typeof body.message === "string" && Boolean(body.message.trim());
      // 网关 502/503/504 且没有后端结构化 message：判定为服务唤醒中，不当作业务错误
      if (WAKE_STATUS_CODES.has(response.status) && !hasBackendMessage) {
        throw new ApiError("SERVICE_WAKING", SERVICE_WAKING_MESSAGE, response.status);
      }
      const message = hasBackendMessage
        ? (body.message as string)
        : `请求失败（HTTP ${response.status}）`;
      const code =
        typeof body.code === "string" && body.code.trim()
          ? body.code
          : `HTTP_${response.status}`;
      throw new ApiError(code, message, response.status);
    }

    return payload as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      if (readOnly) {
        throw new ApiError("SERVICE_WAKING", SERVICE_WAKING_MESSAGE);
      }
      throw new ApiError(
        "REQUEST_TIMEOUT",
        `请求超时（${Math.round(timeoutMs / 1000)} 秒），请确认后端服务已启动后重试。`
      );
    }
    if (readOnly) {
      throw new ApiError("SERVICE_WAKING", SERVICE_WAKING_MESSAGE);
    }
    throw new ApiError(
      "NETWORK_ERROR",
      "无法连接后端服务，可能正在唤醒（约 30–60 秒），请稍后重试；也可以先点击下方样例合同体验完整流程。"
    );
  } finally {
    clearTimeout(timer);
  }
}

/** 上传合同（multipart）：失败时抛出携带后端中文原因的 ApiError */
export async function uploadContractApi(params: {
  file: File;
  contractType: ContractUploadType;
  privacyShield: boolean;
  burnAfterRead: boolean;
}): Promise<ContractUploadResponse> {
  const form = new FormData();
  form.append("file", params.file);
  form.append("contract_type", params.contractType);
  form.append("privacy_shield", String(params.privacyShield));
  form.append("burn_after_read", String(params.burnAfterRead));
  // PDF 转图 + 页图落盘耗时高于普通接口，上传单独放宽超时
  return request<ContractUploadResponse>(
    "/api/contracts/upload",
    { method: "POST", body: form },
    90_000
  );
}

/** SSE 流式审查地址 */
export function analyzeStreamUrl(contractId: string): string {
  return buildUrl(`/api/contracts/${encodeURIComponent(contractId)}/analyze/stream`);
}

/** 直接拉取已完成的审查结果（刷新 / 历史链接进入） */
export async function fetchContractApi(contractId: string): Promise<ContractDocument> {
  const raw = await request<Partial<ContractDocument>>(
    `/api/contracts/${encodeURIComponent(contractId)}`
  );
  return normalizeContractDocument(raw, contractId);
}

/**
 * 演示预设：后端返回空列表属于正常状态（Phase 5 补齐演示资产后才非空），
 * 调用方必须自行降级到本地 DEMO_CONTRACTS。
 */
export async function fetchDemoPresetsApi(): Promise<ContractDocument[]> {
  const raw = await request<unknown>("/api/demo/presets");
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Partial<ContractDocument> => Boolean(item) && typeof item === "object")
    .map((item) => normalizeContractDocument(item))
    .filter((doc) => Boolean(doc.id) && doc.pages.length > 0);
}

const CONTRACT_PREVIEW_PREFIX = "contract_preview_";

/** 上传成功后暂存首帧预览元数据，供工作台立即出图 */
export function saveContractPreview(preview: ContractUploadResponse): void {
  writeStorageJSON("session", `${CONTRACT_PREVIEW_PREFIX}${preview.contract_id}`, preview);
}

export function readContractPreview(contractId: string): ContractUploadResponse | null {
  const preview = readStorageJSON<ContractUploadResponse | null>(
    "session",
    `${CONTRACT_PREVIEW_PREFIX}${contractId}`,
    null
  );
  if (!preview || !Array.isArray(preview.pages) || preview.pages.length === 0) return null;
  return preview;
}

function toBBox(value: unknown): NormalizedBBox {
  const list = Array.isArray(value) ? value : [];
  return [
    Number(list[0] ?? 0),
    Number(list[1] ?? 0),
    Number(list[2] ?? 0),
    Number(list[3] ?? 0),
  ];
}

const RISK_LEVELS: RiskLevel[] = ["high", "medium", "safe"];

function toRiskLevel(value: unknown): RiskLevel {
  return RISK_LEVELS.includes(value as RiskLevel) ? (value as RiskLevel) : "medium";
}

/** 页图元数据规范化：相对路径自动拼后端地址，缺省尺寸兜底为 0 */
export function normalizePages(pages: PageMeta[] = []): PageMeta[] {
  return pages
    .filter((page) => Boolean(page))
    .map((page) => ({
      page: Number(page.page) || 1,
      width: Number(page.width) || 0,
      height: Number(page.height) || 0,
      image_url: resolveAssetUrl(page.image_url),
    }));
}

export function normalizeMaskBBoxes(masks: MaskBBox[] = []): MaskBBox[] {
  return masks.filter((mask) => Boolean(mask)).map((mask) => ({ ...mask, bbox: toBBox(mask.bbox) }));
}

/** 后端 / 预设返回的任意文档 → 与前端契约一致的 ContractDocument */
export function normalizeContractDocument(
  raw: Partial<ContractDocument>,
  fallbackId?: string
): ContractDocument {
  const risks: RiskItem[] = (raw.risks ?? []).map((risk, index) => ({
    ...risk,
    id: risk.id || `risk-${index + 1}`,
    level: toRiskLevel(risk.level),
    line_ids: Array.isArray(risk.line_ids) ? risk.line_ids : [],
    bboxes: (Array.isArray(risk.bboxes) ? risk.bboxes : []).map((bbox) => ({
      page: Number(bbox?.page) || 1,
      bbox: toBBox(bbox?.bbox),
    })),
    quote_text: risk.quote_text ?? "",
    plain_explain: risk.plain_explain ?? "",
    loss_estimate: risk.loss_estimate ?? "",
    law_ref: risk.law_ref ?? "",
    law_content: risk.law_content ?? "",
    rewrite_clause: risk.rewrite_clause ?? "",
    negotiation_scripts: risk.negotiation_scripts ?? { soft: "", firm: "", strong: "" },
  }));

  return {
    id: raw.id || fallbackId || "",
    title: raw.title || "《合同》",
    subtitle: raw.subtitle,
    contract_type: (raw.contract_type as ContractType) || "rent",
    safety_score: Math.max(0, Math.min(100, Math.round(Number(raw.safety_score) || 0))),
    summary: raw.summary ?? "",
    burn_after_read: Boolean(raw.burn_after_read),
    privacy_shield_enabled: raw.privacy_shield_enabled ?? true,
    is_demo: raw.is_demo,
    persisted: raw.persisted,
    created_at: raw.created_at ?? "",
    pages: normalizePages(raw.pages ?? []),
    mask_bboxes: normalizeMaskBBoxes(raw.mask_bboxes ?? []),
    risks,
    missing_clauses: (raw.missing_clauses ?? [])
      .filter((clause) => Boolean(clause))
      .map((clause, index) => ({ ...clause, id: clause.id || `missing-${index + 1}` })),
    evidence_checklist: raw.evidence_checklist ?? [],
  };
}

/** 上传完成后的首帧预览文档：先渲染原件与扫描动效，风险由 SSE 结果补齐 */
export function previewContractDocument(preview: ContractUploadResponse): ContractDocument {
  return {
    id: preview.contract_id,
    title: preview.title || "《合同》",
    subtitle: "照妖镜正在实时排雷，合同原件已加载",
    contract_type: preview.contract_type === "auto" ? "rent" : preview.contract_type,
    safety_score: 0,
    summary: "",
    burn_after_read: preview.burn_after_read,
    privacy_shield_enabled: preview.privacy_shield_enabled,
    is_demo: false,
    created_at: "",
    pages: normalizePages(preview.pages),
    mask_bboxes: [],
    risks: [],
    missing_clauses: [],
    evidence_checklist: [],
  };
}

/**
 * SSE pages_ready 事件应用：立即渲染页图与隐私打码框（先于最终结果出现）。
 * 若此前没有首帧预览（例如刷新后 sessionStorage 丢失），则用页图信息补建占位文档。
 */
export function applyPagesReady(
  prev: ContractDocument | null,
  payload: { pages?: PageMeta[]; mask_bboxes?: MaskBBox[] },
  contractId: string
): ContractDocument | null {
  const pages = normalizePages(payload.pages ?? []);
  const masks = normalizeMaskBBoxes(payload.mask_bboxes ?? []);

  if (!prev) {
    if (pages.length === 0) return prev;
    return {
      id: contractId,
      title: "《合同》",
      contract_type: "rent",
      safety_score: 0,
      summary: "",
      burn_after_read: false,
      privacy_shield_enabled: true,
      created_at: "",
      pages,
      mask_bboxes: masks,
      risks: [],
      missing_clauses: [],
      evidence_checklist: [],
    };
  }

  return {
    ...prev,
    pages: pages.length > 0 ? pages : prev.pages,
    mask_bboxes: masks,
  };
}

/* ==========================================================================
 * 模块 5：AI 谈判预演沙盒（POST /api/negotiation/simulate）
 * ========================================================================== */

/** 与后端 NegotiationRequest.role 枚举严格对齐 */
export type OpponentRole = "landlord" | "hr" | "platform" | "merchant";

/** 合同类型 → 模拟对手角色 */
export const OPPONENT_ROLE_BY_CONTRACT: Record<ContractType, OpponentRole> = {
  rent: "landlord",
  labor: "hr",
  gig: "platform",
  consume: "merchant",
};

/** 发送给后端的历史对话（与 Pydantic NegotiationMessage 一致） */
export interface NegotiationTurn {
  role: "user" | "opponent";
  content: string;
}

export interface NegotiationSimulation {
  opponent_reply: string;
  coach_tip: string;
  suggested_reply: string;
  /** true = 后端大模型未参与，返回的是模板降级话术，前端必须标注「演示回复」 */
  fallback?: boolean;
}

/**
 * 真实 AI 谈判预演：DeepSeek 生成对手回复 + 破局点评 + 建议话术。
 * 失败时抛出带中文原因的 ApiError，由调用方决定回退演示回复或引导重试。
 */
export async function simulateNegotiationApi(params: {
  contractType: ContractType;
  risk: Pick<RiskItem, "category_tag" | "quote_text" | "rewrite_clause">;
  history: NegotiationTurn[];
}): Promise<NegotiationSimulation> {
  return request<NegotiationSimulation>(
    "/api/negotiation/simulate",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contract_type: params.contractType,
        role: OPPONENT_ROLE_BY_CONTRACT[params.contractType],
        risk_tag: params.risk.category_tag,
        quote_text: params.risk.quote_text,
        rewrite_clause: params.risk.rewrite_clause,
        history: params.history,
      }),
    },
    // 谈判预演内部会调用 DeepSeek，单轮耗时可能超过普通接口
    45_000
  );
}

/* ==========================================================================
 * 模块 6：公益避坑基因库（GET / POST /api/community/traps）
 * ========================================================================== */

export interface CommunityTrapQuery {
  contractType?: ContractType | "all";
  city?: string;
  riskTag?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface CommunityListResult {
  stats: CommunityStats;
  items: CommunityTrap[];
  total: number;
  page: number;
  page_size: number;
}

/** 后端字段缺失 / 为 null 时的安全兜底，保证卡片渲染不崩 */
function toCommunityTrap(raw: Partial<CommunityTrap>): CommunityTrap {
  return {
    id: String(raw.id ?? ""),
    contract_type: (raw.contract_type as ContractType) || "rent",
    city: raw.city ?? "",
    risk_tag: raw.risk_tag ?? "",
    masked_clause: raw.masked_clause ?? "",
    plain_warning: raw.plain_warning ?? "",
    counter_clause: raw.counter_clause ?? "",
    law_ref: raw.law_ref ?? "",
    hit_count: Number(raw.hit_count) || 0,
    created_at: raw.created_at ?? "",
  };
}

/** 分页检索公益库（筛选条件全部走后端，前端不再本地过滤） */
export async function fetchCommunityTrapsApi(
  query: CommunityTrapQuery = {}
): Promise<CommunityListResult> {
  const params = new URLSearchParams();
  if (query.contractType && query.contractType !== "all") {
    params.set("contract_type", query.contractType);
  }
  if (query.city && query.city !== "all") params.set("city", query.city);
  if (query.riskTag) params.set("risk_tag", query.riskTag);
  if (query.q) params.set("q", query.q);
  params.set("page", String(query.page ?? 1));
  params.set("page_size", String(query.pageSize ?? 12));

  const raw = await request<Partial<CommunityListResult>>(
    `/api/community/traps?${params.toString()}`
  );
  return {
    stats: {
      total_contracts_audited: Number(raw.stats?.total_contracts_audited) || 0,
      total_traps_found: Number(raw.stats?.total_traps_found) || 0,
      cities_covered: Number(raw.stats?.cities_covered) || 0,
      estimated_loss_saved_wan: Number(raw.stats?.estimated_loss_saved_wan) || 0,
    },
    items: (raw.items ?? []).map(toCommunityTrap),
    total: Number(raw.total) || 0,
    page: Number(raw.page) || 1,
    page_size: Number(raw.page_size) || (query.pageSize ?? 12),
  };
}

export type CommunityTrapPayload = Omit<CommunityTrap, "id" | "hit_count" | "created_at">;

/** 贡献一条脱敏条款：422 PRIVACY_RESIDUAL 等错误由 ApiError 原样透传中文 message */
export async function submitCommunityTrapApi(
  payload: CommunityTrapPayload
): Promise<CommunityTrap> {
  const raw = await request<Partial<CommunityTrap>>("/api/community/traps", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contract_type: payload.contract_type,
      city: payload.city,
      risk_tag: payload.risk_tag,
      masked_clause: payload.masked_clause,
      plain_warning: payload.plain_warning,
      counter_clause: payload.counter_clause,
      law_ref: payload.law_ref || null,
    }),
  });
  return toCommunityTrap(raw);
}

const STORAGE_CUSTOM_CONTRACTS_KEY = "contractlens_custom_contracts_v1";
const STORAGE_COMMUNITY_TRAPS_KEY = "contractlens_community_traps_v1";

/** 预置演示合同列表（模块级常量，避免每次渲染重复 Object.values 分配） */
export const DEMO_PRESET_LIST: ContractDocument[] = Object.values(DEMO_CONTRACTS);

/** 上传合同类型 → 复用的演示模板 ID（AI 自动识别默认按租房处理） */
const UPLOAD_TEMPLATE_MAP: Record<ContractType, string> = {
  rent: "demo-rent-01",
  labor: "demo-labor-01",
  gig: "demo-gig-01",
  consume: "demo-rent-01",
};

/** 按 ID 读取合同：优先内置演示数据，其次当前会话上传的本地草稿 */
export function getContractById(id: string): ContractDocument | null {
  if (DEMO_CONTRACTS[id]) {
    return DEMO_CONTRACTS[id];
  }
  const map = readStorageJSON<Record<string, ContractDocument>>(
    "session",
    STORAGE_CUSTOM_CONTRACTS_KEY,
    {}
  );
  return map[id] ?? null;
}

/** 将 File 读取为 DataURL，失败时回退到模板图 */
function readFileAsDataUrl(file: File, fallback: string): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || fallback));
    reader.onerror = () => resolve(fallback);
    reader.readAsDataURL(file);
  });
}

/**
 * 纯前端模式下创建上传预演合同。
 * 保留用户上传的原图（DataURL），并复用同类型演示模板的结构化审查结果，
 * 便于在后端联调前完整走通工作台交互。
 */
export async function createLocalUploadContract(params: {
  file: File;
  contractType: ContractUploadType;
  privacyShield: boolean;
  burnAfterRead: boolean;
}): Promise<ContractDocument> {
  const resolvedType: ContractType =
    params.contractType === "auto" ? "rent" : params.contractType;

  const baseTemplate = DEMO_CONTRACTS[UPLOAD_TEMPLATE_MAP[resolvedType]];

  let imageUrl = baseTemplate.pages[0].image_url;
  if (params.file.type.startsWith("image/")) {
    imageUrl = await readFileAsDataUrl(params.file, imageUrl);
  }

  const id = `upload-${Date.now()}`;
  const doc: ContractDocument = {
    ...baseTemplate,
    id,
    title: `《${params.file.name.replace(/\.[^/.]+$/, "")}》`,
    subtitle: params.burnAfterRead
      ? "阅后即焚模式 · 仅在浏览器当前会话内存预览"
      : "本地预览模式（接入后端后自动调用 DeepSeek + RapidOCR 实时解析）",
    contract_type: resolvedType,
    burn_after_read: params.burnAfterRead,
    privacy_shield_enabled: params.privacyShield,
    is_demo: false,
    created_at: new Date().toLocaleString("zh-CN", {
      hour12: false,
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }),
    pages: [
      {
        page: 1,
        width: 840,
        height: 1188,
        image_url: imageUrl,
      },
    ],
  };

  const map = readStorageJSON<Record<string, ContractDocument>>(
    "session",
    STORAGE_CUSTOM_CONTRACTS_KEY,
    {}
  );
  map[id] = doc;
  writeStorageJSON("session", STORAGE_CUSTOM_CONTRACTS_KEY, map);

  return doc;
}

/** 公益避坑库数据：用户贡献（本地）优先排列在内置种子样本之前 */
export function getCommunityData(): {
  traps: CommunityTrap[];
  stats: CommunityStats;
} {
  const added = readStorageJSON<CommunityTrap[]>(
    "local",
    STORAGE_COMMUNITY_TRAPS_KEY,
    []
  );
  return {
    traps: [...added, ...INITIAL_COMMUNITY_TRAPS],
    stats: {
      ...INITIAL_COMMUNITY_STATS,
      total_contracts_audited:
        INITIAL_COMMUNITY_STATS.total_contracts_audited + added.length,
      total_traps_found:
        INITIAL_COMMUNITY_STATS.total_traps_found + added.length,
    },
  };
}

/** 提交一条脱敏后的霸王条款至公益避坑基因库 */
export function contributeCommunityTrap(
  payload: Omit<CommunityTrap, "id" | "hit_count" | "created_at">
): CommunityTrap {
  const newTrap: CommunityTrap = {
    ...payload,
    id: `trap-user-${Date.now()}`,
    hit_count: 1,
    created_at: new Date().toISOString().slice(0, 10),
  };
  const list = readStorageJSON<CommunityTrap[]>(
    "local",
    STORAGE_COMMUNITY_TRAPS_KEY,
    []
  );
  writeStorageJSON("local", STORAGE_COMMUNITY_TRAPS_KEY, [newTrap, ...list]);
  return newTrap;
}

/** 纯前端谈判沙盒：两轮固定脚本回复，保持演示节奏与原有文案一致 */
export function simulateNegotiationReply(params: {
  contractType: ContractType;
  risk: RiskItem;
  userMessage: string;
  round: number;
}): Omit<NegotiationMessage, "id" | "role"> {
  const { contractType, risk, round } = params;

  if (contractType === "rent") {
    if (round === 1) {
      return {
        content:
          "小伙子/姑娘，我们公司模板一直都是这么签的，几百套房子都这样，改不了。你放心，只要你正常住满一年，我哪会扣你钱呀？",
        tip: "对方在用“模板不能改 + 口头画饼”施压。记住：口头承诺在纠纷中无效，礼貌但坚定地要求把口头承诺写进补充条款。",
        suggested_reply:
          "我完全相信您的诚意！正因为您也觉得正常住不会扣，咱们手写两句补充条款双方签个字，对您没任何损失，我签字也踏实，马上就能转定金。",
      };
    }
    return {
      content:
        "行吧行吧，看你挺爽快的，我跟经理打个招呼，那违约金就改成 1 个月租金，退房提前一个月说好，押金 3 个工作日退，这回行了吧？",
      tip: "谈判成功破冰！对方已松口，务必立即将修改后的条款手写或打印补充在合同末尾，并让对方在修改处签字按印。",
      suggested_reply:
        "太感谢您通情达理！我把刚才商定好的公平条款写到补充协议里，咱们双方在修改处签字确认，今天就签约。",
    };
  }

  if (contractType === "labor") {
    if (round === 1) {
      return {
        content:
          "同学，这是公司法务统一的入职培养协议，应届生刚毕业没经验，公司先垫付资源培养你，不签这个没法走入职审批哦。",
        tip: "警惕“法务统一模板”话术！正规大厂绝不会让应届生背消费贷或 6 个月试用期不交社保，直接亮出《劳动合同法》底线。",
        suggested_reply: `我理解公司培养成本，但「${risk.category_tag}」确实触及《劳动合同法》红线。如果贵司无法按法定标准调整，我只能遗憾放弃这个 Offer。`,
      };
    }
    return {
      content:
        "那我帮你向人事总监申请一下，看看能不能走正式应届生直签通道，免掉培训分期并按法定 2 个月试用期走流程，下午给你答复。",
      tip: "坚持底线已迫使对方让步！拿到书面修订后的新合同前，切勿提前签字或扫码办理任何分期。",
      suggested_reply:
        "好的，谢谢帮忙争取，麻烦把修改后的正式电子版发我核对，没问题我立刻配合入职。",
    };
  }

  if (round === 1) {
    return {
      content:
        "兄弟，现在全行业跑单都是签这种合作协议，注册个个体户扣税少、拿钱快，大伙都签了，你不签系统派不了单。",
      tip: "对方在用“大家都签了”淡化风险。重点追问“职业伤害险保额”和“结算周期”，绝不签人身伤害全免责条款。",
      suggested_reply:
        "哥，跑单安全第一，如果出事全靠自己扛我真不敢跑。起码把每天交的保险保单号写清楚，配送费按月准时结清，不然我只能去隔壁正规站点了。",
    };
  }

  return {
    content:
      "行，我把咱们站点的团体意外险保单截图发你，合同里加上退车 3 天退押金和每月 15 号准时结账的补充条，这样总放心了吧？",
    tip: "对方已做出关键让步！务必核实保单受益人与生效日期，并将补充条写入纸质协议留存一份。",
    suggested_reply: "没问题，把保单截图和补充条都签好字，我明天就能上岗！",
  };
}
