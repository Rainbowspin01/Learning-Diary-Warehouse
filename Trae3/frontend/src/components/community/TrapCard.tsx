"use client";

import React, { memo } from "react";
import { BookOpen, Check, Copy, Flame, MapPin } from "lucide-react";
import type { CommunityTrap } from "@/lib/types";
import { CONTRACT_TYPE_LABELS } from "@/lib/demo-data";

interface TrapCardProps {
  trap: CommunityTrap;
  expanded: boolean;
  copiedId: string | null;
  onToggle: (trapId: string) => void;
  onCopy: (id: string, text: string) => void;
}

/** 公益避坑库单条陷阱卡片 */
export const TrapCard = memo(function TrapCard({
  trap,
  expanded,
  copiedId,
  onToggle,
  onCopy,
}: TrapCardProps) {
  return (
    <article className="flex flex-col justify-between rounded-card border border-borderline bg-card p-5 shadow-card transition-shadow hover:shadow-card-hover">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-risk-high-bg px-2.5 py-0.5 text-[11px] font-semibold text-risk-high">
            ⛔ {trap.risk_tag}
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums text-risk-medium">
            <Flame className="h-3.5 w-3.5" />
            已识破 {trap.hit_count} 次
          </span>
        </div>

        <div className="mt-2.5 flex items-center gap-2 text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-0.5 rounded bg-page px-2 py-0.5 text-ink-secondary">
            <MapPin className="h-3 w-3" />
            {trap.city}
          </span>
          <span className="rounded bg-brand-soft px-2 py-0.5 font-medium text-brand-primary">
            {CONTRACT_TYPE_LABELS[trap.contract_type]}
          </span>
          <span className="ml-auto font-mono">{trap.created_at}</span>
        </div>

        <blockquote className="mt-3 rounded-xl border-l-2 border-risk-high/50 bg-page/75 p-3 text-xs leading-relaxed text-ink-secondary">
          “{trap.masked_clause}”
        </blockquote>

        <p className="mt-3 text-[13px] font-medium leading-relaxed text-ink-primary">
          💡 {trap.plain_warning}
        </p>

        {expanded && (
          <div className="mt-3 space-y-2 rounded-xl border border-brand-primary/20 bg-brand-soft/45 p-3 text-xs">
            <div className="flex items-center gap-1 font-semibold text-brand-primary">
              <BookOpen className="h-3.5 w-3.5" />
              <span>标准破解修改稿（{trap.law_ref}）</span>
            </div>
            <p className="leading-relaxed text-ink-primary">{trap.counter_clause}</p>
            <button
              type="button"
              onClick={() => void onCopy(trap.id, trap.counter_clause)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-primary hover:underline"
            >
              {copiedId === trap.id ? (
                <>
                  <Check className="h-3 w-3" /> 已复制破解稿
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> 复制标准破解条款
                </>
              )}
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-borderline pt-3">
        <span className="font-mono text-[11px] text-ink-muted">{trap.law_ref}</span>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => onToggle(trap.id)}
          className="text-xs font-semibold text-brand-primary hover:text-brand-hover"
        >
          {expanded ? "收起破解法 ↑" : "查看破解修改稿 →"}
        </button>
      </div>
    </article>
  );
});
