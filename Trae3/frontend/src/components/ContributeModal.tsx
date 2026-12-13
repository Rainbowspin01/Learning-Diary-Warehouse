"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, ShieldCheck, ShieldAlert, CheckCircle2, ArrowRight } from "lucide-react";
import Link from "next/link";
import { ContractDocument } from "@/lib/types";
import { submitCommunityTrapApi, toApiError } from "@/lib/api";
import { COMMUNITY_CITY_OPTIONS, CONTRACT_TYPE_LABELS } from "@/lib/demo-data";
import {
  SENSITIVE_LABELS,
  maskSensitiveText,
  scanSensitiveText,
} from "@/lib/privacy";

interface ContributeModalProps {
  open: boolean;
  contract: ContractDocument;
  onClose: () => void;
}

const CITY_OPTIONS = COMMUNITY_CITY_OPTIONS;

interface MaskedOverride {
  clause: string;
  warning: string;
  counter: string;
}

export function ContributeModal({
  open,
  contract,
  onClose,
}: ContributeModalProps) {
  const highRisks = contract.risks.filter((r) => r.level !== "safe");
  const [selectedRiskId, setSelectedRiskId] = useState(
    highRisks[0]?.id ?? contract.risks[0]?.id ?? ""
  );
  const [city, setCity] = useState("上海");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [maskedOverride, setMaskedOverride] = useState<MaskedOverride | null>(null);

  // 打开弹窗时按当前合同重置选中条款、打码覆盖与提交态，避免残留上一条数据
  useEffect(() => {
    if (!open) return;
    const candidates = contract.risks.filter((risk) => risk.level !== "safe");
    setSelectedRiskId(candidates[0]?.id ?? contract.risks[0]?.id ?? "");
    setSubmitted(false);
    setSubmitting(false);
    setError(null);
    setMaskedOverride(null);
  }, [open, contract]);

  const selectedRisk =
    contract.risks.find((r) => r.id === selectedRiskId) ?? highRisks[0];

  const clause = maskedOverride?.clause ?? selectedRisk?.quote_text ?? "";
  const warning = maskedOverride?.warning ?? selectedRisk?.plain_explain ?? "";
  const counter = maskedOverride?.counter ?? selectedRisk?.rewrite_clause ?? "";

  // 前端隐私守门：手机号 / 身份证号明文在提交前先拦下
  const sensitiveKinds = useMemo(
    () => scanSensitiveText(`${clause} ${warning} ${counter}`),
    [clause, warning, counter]
  );

  const handleAutoMask = () => {
    setMaskedOverride({
      clause: maskSensitiveText(clause),
      warning: maskSensitiveText(warning),
      counter: maskSensitiveText(counter),
    });
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRisk || submitting) return;

    if (sensitiveKinds.length > 0) {
      setError(
        `待提交内容仍含明文${sensitiveKinds
          .map((kind) => SENSITIVE_LABELS[kind])
          .join("、")}，请点击「一键自动替换打码」后再提交。`
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await submitCommunityTrapApi({
        contract_type: contract.contract_type,
        city,
        risk_tag: selectedRisk.category_tag,
        masked_clause: clause,
        plain_warning: warning,
        counter_clause: counter,
        law_ref: selectedRisk.law_ref,
      });
      setSubmitted(true);
    } catch (err) {
      // 后端 422 PRIVACY_RESIDUAL 等错误均带中文 message，原样展示
      setError(toApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setSubmitted(false);
    setError(null);
    setMaskedOverride(null);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={resetAndClose}
            className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            className="relative z-10 max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-card border border-borderline bg-card p-6 shadow-2xl"
          >
            <button
              type="button"
              onClick={resetAndClose}
              className="absolute right-4 top-4 z-10 shrink-0 rounded-lg p-1.5 text-ink-muted hover:bg-page hover:text-ink-primary"
              aria-label="关闭弹窗"
            >
              <X className="h-4 w-4" />
            </button>

            {submitted ? (
              <div className="py-5 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand-primary">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <h3 className="mt-3 text-lg font-bold text-ink-primary">
                  感谢你的公益贡献！
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                  该脱敏霸王条款已汇入「公益避坑基因库」，将帮助同城后来者提前识破同类暗坑。
                </p>
                <div className="mt-5 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetAndClose}
                    className="rounded-control border border-borderline px-4 py-2 text-xs font-medium text-ink-secondary hover:bg-page"
                  >
                    继续留在工作台
                  </button>
                  <Link
                    href="/community"
                    onClick={resetAndClose}
                    className="inline-flex items-center gap-1.5 rounded-control bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                  >
                    去公益避坑库看看
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="flex items-center gap-2 pr-8 text-brand-primary">
                  <ShieldCheck className="h-5 w-5 shrink-0" />
                  <h3 className="min-w-0 text-base font-bold text-ink-primary">
                    一键脱敏贡献至「公益避坑基因库」
                  </h3>
                </div>
                <p className="mt-1 text-xs text-ink-secondary">
                  系统已自动剥离甲方/乙方姓名、手机号、身份证与门牌号，请二次确认以下脱敏内容：
                </p>

                {/* Select which trap to contribute */}
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-ink-primary mb-1.5">
                      选择要曝光的霸王条款
                    </label>
                    <select
                      value={selectedRiskId}
                      onChange={(e) => {
                        setSelectedRiskId(e.target.value);
                        setMaskedOverride(null);
                        setError(null);
                      }}
                      className="w-full rounded-control border border-borderline bg-page px-3 py-2 text-xs text-ink-primary focus:border-brand-primary focus:outline-none"
                    >
                      {highRisks.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.level === "high" ? "⛔ " : "⚠️ "}
                          {r.category_tag}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* City & Type */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-ink-primary mb-1.5">
                        所在城市
                      </label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full rounded-control border border-borderline bg-page px-3 py-2 text-xs text-ink-primary focus:border-brand-primary focus:outline-none"
                      >
                        {CITY_OPTIONS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink-primary mb-1.5">
                        合同场景
                      </label>
                      <div className="rounded-control border border-borderline bg-page/60 px-3 py-2 text-xs text-ink-secondary">
                        {CONTRACT_TYPE_LABELS[contract.contract_type]}
                      </div>
                    </div>
                  </div>

                  {/* Secondary Privacy Verification Preview */}
                  {selectedRisk && (
                    <div className="rounded-xl border border-brand-primary/20 bg-brand-soft/45 p-3.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-brand-primary">
                        <span className="min-w-0">隐私二次确认预览（绝不含个人身份信息）</span>
                        <span className="shrink-0 rounded-full bg-brand-primary px-2 py-0.5 text-[10px] text-white">
                          {sensitiveKinds.length > 0 ? "待打码" : "已脱敏 ✓"}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-ink-primary">
                        “{clause}”
                      </p>
                      <p className="mt-1.5 text-[11px] text-ink-secondary">
                        避坑解读：{warning}
                      </p>
                    </div>
                  )}

                  {/* 前端隐私守门：命中明文时警告 + 一键打码 */}
                  {sensitiveKinds.length > 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11.5px] leading-relaxed text-amber-900">
                      <div className="flex items-center gap-1 font-semibold text-amber-800">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          检测到疑似明文{sensitiveKinds
                            .map((kind) => SENSITIVE_LABELS[kind])
                            .join("、")}
                        </span>
                      </div>
                      <p className="mt-1">为防止个人信息泄露，请先打码再贡献。</p>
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
                </div>

                <div className="mt-5 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={resetAndClose}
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
                    {submitting ? "提交中…" : "确认无隐私泄露并匿名贡献"}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
