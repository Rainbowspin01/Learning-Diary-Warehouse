export type ContractType = "rent" | "labor" | "gig" | "consume";
export type ContractUploadType = ContractType | "auto";
export type RiskLevel = "high" | "medium" | "safe";

/** Normalized [x1, y1, x2, y2] in range 0..1 */
export type NormalizedBBox = [number, number, number, number];

export interface PageMeta {
  page: number;
  width: number;
  height: number;
  image_url: string;
}

export interface MaskBBox {
  id: string;
  page: number;
  bbox: NormalizedBBox;
  entity_type: "name" | "phone" | "id_card" | "bank_card" | "address";
  label: string;
  masked_placeholder: string;
}

export interface RiskBBox {
  page: number;
  bbox: NormalizedBBox;
}

export interface NegotiationScripts {
  soft: string;
  firm: string;
  strong: string;
}

export interface RiskItem {
  id: string;
  level: RiskLevel;
  category_tag: string;
  line_ids: string[];
  bboxes: RiskBBox[];
  quote_text: string;
  plain_explain: string;
  loss_estimate: string;
  law_ref: string;
  law_content: string;
  rewrite_clause: string;
  negotiation_scripts: NegotiationScripts;
}

export interface MissingClause {
  id: string;
  title: string;
  why_important: string;
  supplement_text: string;
}

export interface EvidenceChecklistItem {
  id: string;
  title: string;
  detail: string;
  category: string;
}

export interface ContractDocument {
  id: string;
  title: string;
  subtitle?: string;
  contract_type: ContractType;
  safety_score: number;
  summary: string;
  burn_after_read: boolean;
  privacy_shield_enabled: boolean;
  is_demo?: boolean;
  /** 后端标记：审查成功但落库失败时为 false，结果仍可正常展示 */
  persisted?: boolean;
  created_at: string;
  pages: PageMeta[];
  mask_bboxes: MaskBBox[];
  risks: RiskItem[];
  missing_clauses: MissingClause[];
  evidence_checklist: EvidenceChecklistItem[];
}

export interface CommunityTrap {
  id: string;
  contract_type: ContractType;
  city: string;
  risk_tag: string;
  masked_clause: string;
  plain_warning: string;
  counter_clause: string;
  law_ref: string;
  hit_count: number;
  created_at: string;
}

export interface CommunityStats {
  total_contracts_audited: number;
  total_traps_found: number;
  cities_covered: number;
  estimated_loss_saved_wan: number;
}

export interface NegotiationMessage {
  id: string;
  role: "user" | "opponent";
  content: string;
  tip?: string;
  suggested_reply?: string;
  /** 回复来源：ai=真实 DeepSeek 预演；demo=后端不可用/演示模式下的本地话术 */
  source?: "ai" | "demo";
  /** 演示回复时的低调说明，绝不冒充真实 AI */
  notice?: string;
}

export type AnalyzeStage = "idle" | "ocr" | "privacy" | "rag" | "llm" | "done";

/** POST /api/contracts/upload 的返回体 */
export interface ContractUploadResponse {
  contract_id: string;
  title: string;
  contract_type: ContractUploadType;
  burn_after_read: boolean;
  privacy_shield_enabled: boolean;
  pages: PageMeta[];
}

/** SSE pages_ready 事件体：页图元数据 + 隐私盾打码坐标 */
export interface PagesReadyPayload {
  pages: PageMeta[];
  mask_bboxes: MaskBBox[];
}

/** SSE error 事件体（结构化中文错误） */
export interface StreamErrorPayload {
  code: string;
  message: string;
}
