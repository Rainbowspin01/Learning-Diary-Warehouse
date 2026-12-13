"use client";

import React, { memo } from "react";
import { motion } from "framer-motion";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  MessageSquareText,
} from "lucide-react";
import type { RiskItem } from "@/lib/types";
import { RISK_VISUALS } from "@/lib/ui";

interface RiskCardProps {
  risk: RiskItem;
  /** 卡片序号，用于入场错峰动画 */
  index: number;
  selected: boolean;
  /** 当前是否展开了法条原文 */
  lawOpen: boolean;
  copiedId: string | null;
  onSelect: (riskId: string) => void;
  onToggleLaw: (riskId: string) => void;
  onCopy: (id: string, text: string) => void;
  onOpenNegotiation: (risk: RiskItem) => void;
}

/**
 * 单条风险解析卡片。
 * 使用 memo 包裹：仅当自身的选中态 / 法条展开态 / 复制态变化时才重渲染，
 * 避免列表内任一卡片的交互引发整列重渲染。
 */
export const RiskCard = memo(function RiskCard({
  risk,
  index,
  selected,
  lawOpen,
  copiedId,
  onSelect,
  onToggleLaw,
  onCopy,
  onOpenNegotiation,
}: RiskCardProps) {
  const visual = RISK_VISUALS[risk.level];
  const borderClass = selected ? visual.borderSelected : visual.borderBase;
  const lawPanelId = `risk-law-${risk.id}`;

  return (
    <motion.div
      data-risk-id={risk.id}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06 }}
      onClick={() => onSelect(risk.id)}
      className={`cursor-pointer rounded-card border bg-card p-4 shadow-card transition-all ${borderClass}`}
    >
      {/* 头部：风险等级 + 分类标签 + 命中行号 */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${visual.pill}`}
          >
            {visual.label}
          </span>
          <h3 className="text-[15px] font-semibold text-ink-primary">{risk.category_tag}</h3>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-ink-muted">
          {risk.line_ids.join(",")}
        </span>
      </div>

      {/* 原文摘录 */}
      <blockquote className="mt-2.5 rounded-lg border-l-2 border-borderline bg-page/75 px-3 py-2 text-xs leading-relaxed text-ink-secondary">
        “{risk.quote_text}”
      </blockquote>

      {/* 大白话解读 */}
      <p className="mt-2.5 text-[13.5px] font-medium leading-[1.65] text-ink-primary">
        {risk.plain_explain}
      </p>

      {/* 损失预估 + 法条溯源（可独立展开/收起） */}
      <div className="mt-3 space-y-1.5 text-xs">
        <div className="flex items-start gap-1.5 text-ink-secondary">
          <span className="shrink-0">💸</span>
          <span className="font-mono font-medium text-ink-primary">{risk.loss_estimate}</span>
        </div>

        <div className="rounded-lg bg-brand-soft/45 px-2.5 py-2">
          <button
            type="button"
            aria-expanded={lawOpen}
            aria-controls={lawPanelId}
            onClick={(e) => {
              e.stopPropagation();
              onToggleLaw(risk.id);
            }}
            className="flex w-full items-center justify-between gap-2 text-left text-xs font-medium text-brand-primary"
          >
            <span className="flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>法条溯源：{risk.law_ref}</span>
            </span>
            {lawOpen ? (
              <ChevronUp className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
            )}
          </button>
          {lawOpen && (
            <p
              id={lawPanelId}
              className="mt-1.5 border-t border-brand-primary/10 pt-1.5 text-[12px] leading-relaxed text-ink-secondary"
            >
              {risk.law_content}
            </p>
          )}
        </div>
      </div>

      {/* 公平修改稿 */}
      {risk.level !== "safe" && (
        <div className="mt-3 rounded-xl border border-brand-primary/15 bg-page/70 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-brand-primary">
            <span>建议修改后的公平条款</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-primary">{risk.rewrite_clause}</p>
        </div>
      )}

      {/* 操作区 */}
      {risk.level !== "safe" && (
        <div className="no-print mt-3.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void onCopy(risk.id, risk.rewrite_clause);
            }}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-control border border-borderline bg-card px-3 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-page"
          >
            {copiedId === risk.id ? (
              <>
                <Check className="h-3.5 w-3.5 text-risk-safe" />
                <span className="text-risk-safe">已复制修改稿</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-ink-secondary" />
                <span>复制公平修改稿</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenNegotiation(risk);
            }}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-control bg-brand-primary px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            <span>帮我跟对方谈 →</span>
          </button>
        </div>
      )}
    </motion.div>
  );
});

/** 分析阶段占位骨架 */
export function RiskCardSkeleton() {
  return (
    <div className="animate-pulse space-y-2.5 rounded-card border border-borderline bg-page/60 p-4">
      <div className="h-4 w-1/3 rounded bg-gray-200" />
      <div className="h-3 w-full rounded bg-gray-200" />
      <div className="h-3 w-4/5 rounded bg-gray-200" />
    </div>
  );
}
