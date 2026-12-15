"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, Printer, Copy, Check, FileDown } from "lucide-react";
import { ContractDocument } from "@/lib/types";
import { DISCLAIMER_TEXT } from "@/lib/demo-data";
import { RISK_VISUALS, getFriendlyContractTitle } from "@/lib/ui";
import { useCopyToClipboard } from "@/lib/hooks/use-copy-to-clipboard";

interface ReportExporterProps {
  open: boolean;
  contract: ContractDocument;
  onClose: () => void;
}

export function ReportExporter({
  open,
  contract,
  onClose,
}: ReportExporterProps) {
  const { copiedId, copy } = useCopyToClipboard();
  const copied = copiedId === "report";
  // 导出/预览一律使用友好标题，避免把上传文件名写进报告
  const friendlyTitle = getFriendlyContractTitle(contract);

  const plainReport = [
    `【合同照妖镜 · 排雷体检报告】`,
    `合同名称：${friendlyTitle}`,
    `综合安全评分：${contract.safety_score} / 100`,
    `排雷结论：${contract.summary}`,
    ``,
    `--- 风险条款清单 ---`,
    ...contract.risks.map(
      (r, i) =>
        `${i + 1}. [${r.level === "high" ? "高危陷阱" : r.level === "medium" ? "谨慎协商" : "合规友好"}] ${r.category_tag}\n   解读：${r.plain_explain}\n   法条：${r.law_ref}\n   建议改写：${r.rewrite_clause}`
    ),
    ``,
    `--- 致命留白（缺失保护） ---`,
    ...contract.missing_clauses.map(
      (m, i) => `${i + 1}. ${m.title}\n   补充协议：${m.supplement_text}`
    ),
    ``,
    DISCLAIMER_TEXT,
  ].join("\n");

  const handleCopyText = async () => {
    await copy("report", plainReport);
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
            className="no-print fixed inset-0 bg-black/35 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            className="relative z-10 flex max-h-[86vh] w-full max-w-2xl flex-col rounded-card border border-borderline bg-card shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="no-print flex items-center justify-between border-b border-borderline px-5 py-4">
              <div className="flex items-center gap-2">
                <FileDown className="h-5 w-5 text-brand-primary" />
                <h3 className="text-base font-bold text-ink-primary">
                  排雷体检报告预览与导出
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-page"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Printable Report Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-page/40">
              <div className="rounded-2xl border border-borderline bg-card p-5 shadow-sm">
                <div className="flex items-start justify-between gap-4 border-b border-borderline pb-4">
                  <div>
                    <span className="font-mono text-[11px] font-semibold text-brand-primary">
                      CONTRACTLENS AUDIT REPORT
                    </span>
                    <h4 className="mt-1 text-lg font-bold text-ink-primary">
                      {friendlyTitle}
                    </h4>
                    <p className="mt-1 text-xs text-ink-secondary">
                      生成时间：{contract.created_at}
                    </p>
                  </div>
                  <div className="text-right">
                    <div
                      className={`font-mono text-3xl font-bold tabular-nums ${
                        contract.safety_score < 60
                          ? "text-risk-high"
                          : contract.safety_score < 80
                          ? "text-risk-medium"
                          : "text-risk-safe"
                      }`}
                    >
                      {contract.safety_score}
                      <span className="text-xs font-normal text-ink-muted">
                        /100
                      </span>
                    </div>
                    <span className="text-[11px] text-ink-secondary">
                      安全综合评分
                    </span>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
                  {contract.summary}
                </p>

                <div className="mt-4 space-y-2.5">
                  <h5 className="text-xs font-bold text-ink-primary">
                    一、核心风险条款（{contract.risks.length} 项）
                  </h5>
                  {contract.risks.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-borderline bg-page/60 p-3 text-xs"
                    >
                      <div className="font-semibold text-ink-primary">
                        {RISK_VISUALS[r.level].shortLabel} · {r.category_tag}
                      </div>
                      <p className="mt-1 text-ink-secondary">{r.plain_explain}</p>
                      <p className="mt-1 font-mono text-[11px] text-brand-primary">
                        依据：{r.law_ref}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-4 space-y-2">
                  <h5 className="text-xs font-bold text-ink-primary">
                    二、致命留白与《补充协议》（{contract.missing_clauses.length} 项）
                  </h5>
                  {contract.missing_clauses.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-risk-missing/15 bg-risk-missing-bg/50 p-3 text-xs"
                    >
                      <div className="font-semibold text-risk-missing">
                        🧩 {m.title}
                      </div>
                      <p className="mt-1 text-ink-primary">{m.supplement_text}</p>
                    </div>
                  ))}
                </div>

                <p className="mt-5 border-t border-borderline pt-3 text-[11px] text-ink-muted">
                  {DISCLAIMER_TEXT}
                </p>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="no-print flex items-center justify-end gap-2.5 border-t border-borderline bg-card px-5 py-3.5">
              <button
                type="button"
                onClick={() => void handleCopyText()}
                className="inline-flex items-center gap-1.5 rounded-control border border-borderline px-4 py-2 text-xs font-medium text-ink-primary hover:bg-page"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-risk-safe" />
                    已复制文本报告
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    复制文本报告
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-control bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
              >
                <Printer className="h-3.5 w-3.5" />
                打印 / 另存为 PDF
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
