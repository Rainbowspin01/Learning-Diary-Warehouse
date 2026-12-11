"use client";

import React from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import type { MissingClause } from "@/lib/types";

interface MissingClausePanelProps {
  clauses: MissingClause[];
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

/** 「致命留白」缺失保护条款面板 + 一键生成完整《补充协议》 */
export function MissingClausePanel({ clauses, copiedId, onCopy }: MissingClausePanelProps) {
  const allSupplementText = clauses.map((item) => item.supplement_text).join("\n\n");

  return (
    <div className="space-y-3.5">
      <div className="rounded-card border border-risk-missing/20 bg-risk-missing-bg p-3.5 text-xs leading-relaxed text-ink-primary">
        <div className="flex items-center gap-1.5 font-semibold text-risk-missing">
          <Sparkles className="h-4 w-4" />
          <span>什么是「致命留白」？</span>
        </div>
        <p className="mt-1 text-ink-secondary">
          黑中介与无良企业最常利用“合同故意不写”来埋雷。以下保护条款已对照行业必查清单检出缺失，建议直接手写或打印附在合同末尾让双方签字。
        </p>
      </div>

      {clauses.map((clause) => (
        <div
          key={clause.id}
          className="rounded-card border border-borderline bg-card p-4 shadow-card"
        >
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-risk-missing-bg px-2.5 py-0.5 text-xs font-semibold text-risk-missing">
              🧩 缺失保护
            </span>
            <h3 className="text-[15px] font-semibold text-ink-primary">{clause.title}</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
            <strong className="text-ink-primary">缺失后果：</strong>
            {clause.why_important}
          </p>
          <div className="mt-3 rounded-xl border border-risk-missing/15 bg-page/75 p-3">
            <p className="text-xs leading-relaxed text-ink-primary">{clause.supplement_text}</p>
            <button
              type="button"
              onClick={() => void onCopy(clause.id, clause.supplement_text)}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-risk-missing hover:underline"
            >
              {copiedId === clause.id ? (
                <>
                  <Check className="h-3.5 w-3.5" /> 已复制本条补充条款
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> 复制本条补充条款
                </>
              )}
            </button>
          </div>
        </div>
      ))}

      {/* 一键复制全部补充条款 */}
      <div className="rounded-card border border-brand-primary/20 bg-brand-soft/50 p-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-brand-primary">一键生成完整《补充协议》</h4>
          <button
            type="button"
            onClick={() => void onCopy("all-supplements", allSupplementText)}
            className="inline-flex items-center gap-1.5 rounded-control bg-brand-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
          >
            {copiedId === "all-supplements" ? (
              <>
                <Check className="h-3.5 w-3.5" /> 已全部复制
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> 复制全部补充条款
              </>
            )}
          </button>
        </div>
        <p className="mt-1.5 text-xs text-ink-secondary">
          可直接手写于原合同空白处或打印附页，由甲乙双方在补充条款下方共同签字按印生效。
        </p>
      </div>
    </div>
  );
}
