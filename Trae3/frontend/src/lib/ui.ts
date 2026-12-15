import type { AnalyzeStage, ContractDocument, ContractType, RiskLevel } from "./types";

/** 合同场景的中文名称（用于标题、报告与图片说明） */
export const CONTRACT_TYPE_LABELS: Record<ContractType, string> = {
  rent: "房屋租赁合同",
  labor: "劳动合同 / 入职协议",
  gig: "零工承揽协议",
  consume: "预付消费合同",
};

/**
 * 对外展示的友好标题。
 * 上传合同的 title 由原始文件名生成（如《synthetic2》），
 * 只要标题里没有中文就回落到场景化中文名，避免向前端暴露原始文件名。
 */
export function getFriendlyContractTitle(
  contract: Pick<ContractDocument, "title" | "contract_type">
): string {
  const raw = contract.title?.trim() ?? "";
  if (/[\u4e00-\u9fff]/.test(raw)) return raw;
  return `《${CONTRACT_TYPE_LABELS[contract.contract_type] ?? "合同原件"}》`;
}

/**
 * 风险等级视觉令牌。
 * 色彩、描边、脉冲与标签全部集中于此，确保「颜色 + 图标 + 文字」三重编码
 * 在左侧画布、右侧卡片、导出报告等所有位置保持完全一致。
 */
export interface RiskVisual {
  /** 主色：边框 / 文字 / 高亮框 */
  color: string;
  /** 未选中时的半透明填充 */
  fill: string;
  /** 选中时的加深填充 */
  fillSelected: string;
  /** 选中时的外发光 */
  glow: string;
  /** 双向联动时的波纹扩散色 */
  pulse: string;
  /** 画布角标背景色 */
  badgeBg: string;
  /** 完整语义标签 */
  label: string;
  /** 画布角标用的短标签 */
  shortLabel: string;
  /** 药丸标签样式（右侧卡片可展开态） */
  pill: string;
  /** 卡片默认边框样式 */
  borderBase: string;
  /** 卡片选中边框样式 */
  borderSelected: string;
}

export const RISK_VISUALS: Record<RiskLevel, RiskVisual> = {  high: {
    color: "#DC2626",
    fill: "rgba(220, 38, 38, 0.14)",
    fillSelected: "rgba(220, 38, 38, 0.24)",
    glow: "0 0 0 3px rgba(220, 38, 38, 0.28)",
    pulse: "rgba(220, 38, 38, 0.55)",
    badgeBg: "#DC2626",
    label: "⛔ 高危陷阱",
    shortLabel: "⛔ 高危",
    pill: "bg-risk-high-bg text-risk-high border-risk-high/20",
    borderBase: "border-borderline hover:border-risk-high/50",
    borderSelected: "border-risk-high ring-2 ring-risk-high/20",
  },
  medium: {
    color: "#D97706",
    fill: "rgba(217, 119, 6, 0.14)",
    fillSelected: "rgba(217, 119, 6, 0.24)",
    glow: "0 0 0 3px rgba(217, 119, 6, 0.28)",
    pulse: "rgba(217, 119, 6, 0.55)",
    badgeBg: "#D97706",
    label: "⚠️ 谨慎协商",
    shortLabel: "⚠️ 注意",
    pill: "bg-risk-medium-bg text-risk-medium border-risk-medium/20",
    borderBase: "border-borderline hover:border-risk-medium/50",
    borderSelected: "border-risk-medium ring-2 ring-risk-medium/20",
  },
  safe: {
    color: "#059669",
    fill: "rgba(5, 150, 105, 0.12)",
    fillSelected: "rgba(5, 150, 105, 0.22)",
    glow: "0 0 0 3px rgba(5, 150, 105, 0.25)",
    pulse: "rgba(5, 150, 105, 0.5)",
    badgeBg: "#059669",
    label: "✅ 合规友好",
    shortLabel: "✅ 友好",
    pill: "bg-risk-safe-bg text-risk-safe border-risk-safe/20",
    borderBase: "border-borderline hover:border-risk-safe/50",
    borderSelected: "border-risk-safe ring-2 ring-risk-safe/20",
  },
};

/** 画布徽标轨道上的等级图标（与颜色共同完成「颜色 + 图标 + 文字」三重编码） */
export const RISK_BADGE_ICONS: Record<RiskLevel, string> = {
  high: "⛔",
  medium: "⚠️",
  safe: "✅",
};

/** 照妖镜四阶段进度文案（与 SSE stage 事件一一对应） */
export const ANALYZE_STAGE_LABELS: Record<AnalyzeStage, string> = {
  idle: "准备就绪",
  ocr: "1/4 · OCR 逐行坐标识别中...",
  privacy: "2/4 · 隐私盾敏感信息打码中...",
  rag: "3/4 · 匹配《民法典》《劳动合同法》知识库...",
  llm: "4/4 · 照妖镜深度排雷与缺失条款检测中...",
  done: "分析完成",
};

/** 安全评分色彩分段（<60 红 / 60–79 黄 / ≥80 绿） */
export interface ScoreTone {
  color: string;
  bg: string;
  text: string;
  label: string;
}

export function getScoreTone(score: number): ScoreTone {
  if (score < 60) {
    return {
      color: "#DC2626",
      bg: "bg-risk-high-bg",
      text: "text-risk-high",
      label: "极高风险 · 强烈建议修改",
    };
  }
  if (score < 80) {
    return {
      color: "#D97706",
      bg: "bg-risk-medium-bg",
      text: "text-risk-medium",
      label: "谨慎协商 · 存在不对等项",
    };
  }
  return {
    color: "#059669",
    bg: "bg-risk-safe-bg",
    text: "text-risk-safe",
    label: "较安全 · 仍建议核对细节",
  };
}

/** 三档微信谈判语气 */
export const TONE_OPTIONS = [
  { key: "soft", label: "委婉试探", desc: "不伤和气，适合个人房东/心仪 HR" },
  { key: "firm", label: "有理有据", desc: "引用行业惯例与法条，不卑不亢" },
  { key: "strong", label: "底线强硬", desc: "面对明显违法条款，亮明底线" },
] as const;

export type ToneKey = (typeof TONE_OPTIONS)[number]["key"];

/** AI 谈判沙盒的模拟对手人设 */
export const OPPONENT_LABELS: Record<ContractType, string> = {
  rent: "模拟对手：精明二房东",
  labor: "模拟对手：强势公司 HR",
  gig: "模拟对手：配送站点负责人",
  consume: "模拟对手：门店销售经理",
};

/** 谈判沙盒开场白（按合同类型区分施压话术） */
export const NEGOTIATION_OPENERS: Record<ContractType, string> = {
  rent: "合同发你微信了，没啥问题今天就把定金转一下吧，后面还有好几个人排队看这套房呢。",
  labor:
    "Offer 和培养协议已经发你了，下午 5 点前签完回传就行，不然名额就顺延给下一位同学了。",
  gig: "协议先签一下，等会就能给你开账号接单了，大伙都是这么签的。",
  // 预付消费场景沿用零工站点的施压话术，保持与重构前一致的文案输出
  consume: "协议先签一下，等会就能给你开账号接单了，大伙都是这么签的。",
};
