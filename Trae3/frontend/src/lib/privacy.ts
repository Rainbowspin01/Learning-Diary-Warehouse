/**
 * 前端隐私守门：贡献至公益库前扫描手机号与身份证号明文。
 * 仅做「拦截 + 一键打码」提示，最终仍以后端 PRIVACY_RESIDUAL 校验为准。
 */

const MOBILE_TEST = /1[3-9]\d{9}/;
const MOBILE_REPLACE = /1[3-9]\d{9}/g;
const ID_CARD_TEST = /\d{17}[\dXx]/;
const ID_CARD_REPLACE = /\d{17}[\dXx]/g;

export type SensitiveKind = "phone" | "id_card";

export const SENSITIVE_LABELS: Record<SensitiveKind, string> = {
  phone: "手机号",
  id_card: "身份证号",
};

/** 返回命中的敏感信息类型（去重、按手机号/身份证号顺序） */
export function scanSensitiveText(text: string): SensitiveKind[] {
  if (!text) return [];
  const kinds: SensitiveKind[] = [];
  if (MOBILE_TEST.test(text)) kinds.push("phone");
  if (ID_CARD_TEST.test(text)) kinds.push("id_card");
  return kinds;
}

/** 一键把明文手机号 / 身份证号替换为占位符 */
export function maskSensitiveText(text: string): string {
  if (!text) return text;
  return text
    .replace(MOBILE_REPLACE, "[已脱敏-手机号]")
    .replace(ID_CARD_REPLACE, "[已脱敏-身份证号]");
}
