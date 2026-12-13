"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShieldAlert, X } from "lucide-react";
import type { ContractType } from "@/lib/types";
import type { CommunityTrapPayload } from "@/lib/api";
import { toApiError } from "@/lib/api";
import { COMMUNITY_CITY_OPTIONS } from "@/lib/demo-data";
import {
  SENSITIVE_LABELS,
  maskSensitiveText,
  scanSensitiveText,
} from "@/lib/privacy";

interface ManualTrapModalProps {
  open: boolean;
  onClose: () => void;
  /** 调用 POST /api/community/traps；失败时抛 ApiError，由弹窗展示中文原因 */
  onSubmit: (payload: CommunityTrapPayload) => Promise<void>;
}

const DEFAULT_WARNING = "该条款存在显失公平风险，建议签约前要求删改。";
const DEFAULT_COUNTER = "建议双方按公平对等原则重写权责条款，拒绝单方霸王约束。";
const DEFAULT_LAW_REF = "《民法典》第 497 条";

/** 社区页「匿名贡献脱敏霸王条款」手动录入弹窗 */
export function ManualTrapModal({ open, onClose, onSubmit }: ManualTrapModalProps) {
  const [formType, setFormType] = useState<ContractType>("rent");
  const [formCity, setFormCity] = useState(COMMUNITY_CITY_OPTIONS[0]);
  const [formTag, setFormTag] = useState("");
  const [formClause, setFormClause] = useState("");
  const [formWarning, setFormWarning] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 每次打开弹窗时清空上一次的输入与错误，避免残留内容误提交
  useEffect(() => {
    if (!open) return;
    setFormTag("");
    setFormClause("");
    setFormWarning("");
    setError(null);
    setSubmitting(false);
  }, [open]);

  const sensitiveKinds = useMemo(
    () => scanSensitiveText(`${formTag} ${formClause} ${formWarning}`),
    [formTag, formClause, formWarning]
  );

  const handleAutoMask = () => {
    setFormTag((value) => maskSensitiveText(value));
    setFormClause((value) => maskSensitiveText(value));
    setFormWarning((value) => maskSensitiveText(value));
    setError(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (!formTag.trim() || formClause.trim().length < 5) {
      setError("请至少填写陷阱标签与 5 个字以上的条款原文。");
      return;
    }

    const payload: CommunityTrapPayload = {
      contract_type: formType,
      city: formCity,
      risk_tag: formTag.trim(),
      masked_clause: formClause.trim(),
      plain_warning: formWarning.trim() || DEFAULT_WARNING,
      counter_clause: DEFAULT_COUNTER,
      law_ref: DEFAULT_LAW_REF,
    };

    const hits = scanSensitiveText(
      [
        payload.risk_tag,
        payload.masked_clause,
        payload.plain_warning,
        payload.counter_clause,
        payload.law_ref,
      ].join(" ")
    );
    if (hits.length > 0) {
      setError(
        `提交内容仍含明文${hits
          .map((kind) => SENSITIVE_LABELS[kind])
          .join("、")}，请点击「一键自动替换打码」后再提交。`
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
          />

          <motion.form
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            onSubmit={handleSubmit}
            className="relative z-10 max-h-[calc(100vh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-card border border-borderline bg-card p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="min-w-0 text-base font-bold text-ink-primary">
                匿名贡献脱敏霸王条款
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭贡献弹窗"
                className="shrink-0 rounded-lg p-1 text-ink-muted hover:bg-page"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">合同场景</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as ContractType)}
                  className="w-full rounded-control border border-borderline bg-page px-3 py-2 text-xs"
                >
                  <option value="rent">租房合同</option>
                  <option value="labor">求职与实习</option>
                  <option value="gig">灵活零工</option>
                  <option value="consume">预付消费</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">城市</label>
                <select
                  value={formCity}
                  onChange={(e) => setFormCity(e.target.value)}
                  className="w-full rounded-control border border-borderline bg-page px-3 py-2 text-xs"
                >
                  {COMMUNITY_CITY_OPTIONS.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                陷阱标签（如：退租强制扣保洁费）
              </label>
              <input
                type="text"
                required
                value={formTag}
                onChange={(e) => setFormTag(e.target.value)}
                placeholder="一句话概括这个坑"
                className="w-full rounded-control border border-borderline bg-page px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                脱敏后的霸王条款原文（请勿包含个人姓名/电话/具体门牌）
              </label>
              <textarea
                required
                rows={3}
                value={formClause}
                onChange={(e) => setFormClause(e.target.value)}
                placeholder="例如：乙方提前退租押金不退且需额外支付 200% 违约金..."
                className="w-full rounded-control border border-borderline bg-page px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                给后来者的避坑提醒（选填）
              </label>
              <input
                type="text"
                value={formWarning}
                onChange={(e) => setFormWarning(e.target.value)}
                placeholder="说说当时怎么踩坑的或怎么避开的"
                className="w-full rounded-control border border-borderline bg-page px-3 py-2 text-xs"
              />
            </div>

            {/* 前端隐私守门：命中手机号 / 身份证号时先拦下，提供一键打码 */}
            {sensitiveKinds.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11.5px] leading-relaxed text-amber-900">
                <div className="flex items-center gap-1 font-semibold text-amber-800">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>
                    检测到疑似明文{sensitiveKinds
                      .map((kind) => SENSITIVE_LABELS[kind])
                      .join("、")}
                  </span>
                </div>
                <p className="mt-1">请先打码再提交，避免个人信息泄露。</p>
                <button
                  type="button"
                  onClick={handleAutoMask}
                  className="mt-2 rounded-full bg-brand-primary px-3 py-1 text-[11px] font-semibold text-white hover:bg-brand-hover"
                >
                  一键自动替换打码
                </button>
              </div>
            )}

            {error && (
              <p className="rounded-xl border border-risk-high/30 bg-risk-high-bg px-3 py-2 text-[11.5px] leading-relaxed text-risk-high">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-control border border-borderline px-4 py-2 text-xs font-medium text-ink-secondary hover:bg-page disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-control bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
              >
                {submitting ? "提交中…" : "匿名提交入库"}
              </button>
            </div>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
}
