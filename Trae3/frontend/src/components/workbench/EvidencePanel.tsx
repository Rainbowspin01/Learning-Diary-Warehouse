"use client";

import React from "react";
import { PhoneCall } from "lucide-react";
import type { EvidenceChecklistItem } from "@/lib/types";
import { LEGAL_AID_HOTLINES } from "@/lib/demo-data";

interface EvidencePanelProps {
  items: EvidenceChecklistItem[];
  /** 勾选状态由父级持有，切换 Tab 后不会丢失 */
  checked: Record<string, boolean>;
  onToggle: (itemId: string) => void;
}

/** 维权证据自查清单 + 12348 / 12333 / 12315 官方法援直通 */
export function EvidencePanel({ items, checked, onToggle }: EvidencePanelProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-card border border-borderline bg-card p-4 shadow-card">
        <h3 className="text-sm font-semibold text-ink-primary">《维权证据自查清单》</h3>
        <p className="mt-1 text-xs text-ink-secondary">
          签约前后按清单留痕，万一发生纠纷可大幅提升 12348 / 劳动仲裁 / 法院立案胜率。
        </p>
        <div className="mt-3 space-y-2.5">
          {items.map((item) => {
            const isChecked = !!checked[item.id];
            return (
              <label
                key={item.id}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                  isChecked
                    ? "border-brand-primary/30 bg-brand-soft/45"
                    : "border-borderline bg-page/55 hover:bg-page"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => onToggle(item.id)}
                  className="mt-0.5 h-4 w-4 rounded accent-brand-primary"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        isChecked ? "line-through text-ink-muted" : "text-ink-primary"
                      }`}
                    >
                      {item.title}
                    </span>
                    <span className="rounded-full border border-borderline bg-card px-2 py-0.5 text-[10px] text-ink-secondary">
                      {item.category}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.detail}</p>
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* 官方免费法援热线 */}
      <div className="rounded-card border border-brand-primary/15 bg-brand-soft/40 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-brand-primary">
          <PhoneCall className="h-4 w-4" />
          <span>官方免费维权与公益法援直通</span>
        </div>
        <div className="mt-3 space-y-2">
          {LEGAL_AID_HOTLINES.map((hotline) => (
            <div
              key={hotline.number}
              className="flex items-start justify-between gap-3 rounded-xl border border-borderline bg-card p-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-base font-bold tabular-nums text-brand-primary">
                    {hotline.number}
                  </span>
                  <span className="text-xs font-semibold text-ink-primary">{hotline.name}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
                  {hotline.desc}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-medium text-brand-primary">
                {hotline.tag}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
