"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import type { RiskItem } from "@/lib/types";
import { RISK_BADGE_ICONS, RISK_VISUALS } from "@/lib/ui";

interface RiskBadgeRailProps {
  /** 已按「全部 / 仅红灯」筛选后的风险条款 */
  risks: RiskItem[];
  currentPage: number;
  selectedRiskId: string | null;
  onSelectRisk: (riskId: string) => void;
}

/** 判定「同一行」的归一化纵向阈值（约半个行高） */
const SAME_LINE_THRESHOLD = 0.018;
/** 同行徽标之间的最小间距 */
const STACK_GAP_PX = 4;

/**
 * 徽标高度估算（用于同行错开排布，取偏大值保证换行后仍不互相压住）。
 * 轨道最宽 112px、字号 10px，一行约 7~8 个汉字，13 字标签最多两行。
 */
function estimateBadgeHeight(label: string): number {
  return label.length > 7 ? 34 : 20;
}

interface RailItem {
  risk: RiskItem;
  /** 徽标中心相对页面高度的归一化纵坐标 */
  center: number;
  /** 相对该行中心的顶部偏移（px） */
  offsetPx: number;
  delayIndex: number;
}

/**
 * 风险徽标轨道：高亮徽标不画在合同正文上，而是排在页图右侧的独立轨道里。
 * - 徽标文案完整展示，允许换行，不再截断成「其他：单方解…」；
 * - 同行多条风险按各自实际高度纵向排布，换行后也不会互相重叠；
 * - 徽标完全落在正文之外，不会压住「第X条」这类章节标题。
 */
export function RiskBadgeRail({
  risks,
  currentPage,
  selectedRiskId,
  onSelectRisk,
}: RiskBadgeRailProps) {
  const items = useMemo<RailItem[]>(() => {
    const sorted = risks
      .flatMap((risk, order) => {
        const bbox = risk.bboxes.find((item) => item.page === currentPage);
        if (!bbox) return [];
        const [, y1, , y2] = bbox.bbox;
        return [{ risk, center: (y1 + y2) / 2, order }];
      })
      .sort((a, b) => a.center - b.center || a.order - b.order);

    // 先按行分组，再在组内以「实际高度」自上而下排布，整体相对行中心居中
    const groups: { center: number; members: typeof sorted }[] = [];
    sorted.forEach((item) => {
      const group = groups.find((g) => Math.abs(g.center - item.center) < SAME_LINE_THRESHOLD);
      if (group) group.members.push(item);
      else groups.push({ center: item.center, members: [item] });
    });

    let delayIndex = 0;
    return groups.flatMap((group) => {
      const heights = group.members.map((member) =>
        estimateBadgeHeight(member.risk.category_tag)
      );
      const totalHeight =
        heights.reduce((sum, height) => sum + height, 0) +
        STACK_GAP_PX * (group.members.length - 1);

      let cursor = -totalHeight / 2;
      return group.members.map((member, index) => {
        const railItem: RailItem = {
          risk: member.risk,
          center: group.center,
          offsetPx: cursor,
          delayIndex: delayIndex++,
        };
        cursor += heights[index] + STACK_GAP_PX;
        return railItem;
      });
    });
  }, [risks, currentPage]);

  return (
    <div className="pointer-events-none absolute inset-0" aria-label="风险条款徽标轨道">
      {items.map(({ risk, center, offsetPx, delayIndex }) => {
        const visual = RISK_VISUALS[risk.level];
        const selected = selectedRiskId === risk.id;

        return (
          <div
            key={risk.id}
            className="absolute left-0 w-full"
            style={{ top: `calc(${center * 100}% + ${offsetPx}px)` }}
          >
            <motion.button
              type="button"
              data-risk-badge={risk.id}
              aria-pressed={selected}
              aria-label={`定位风险条款：${risk.category_tag}`}
              title={`${visual.label} · ${risk.category_tag}`}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: delayIndex * 0.08, duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => onSelectRisk(risk.id)}
              style={{
                borderColor: visual.color,
                backgroundColor: selected ? visual.color : "rgba(255,255,255,0.96)",
                color: selected ? "#FFFFFF" : visual.color,
                boxShadow: selected ? visual.glow : "0 1px 4px rgba(17,24,39,0.14)",
              }}
              className={`pointer-events-auto flex w-full items-start gap-1 rounded-lg border px-1.5 py-[2px] text-left text-[8.5px] font-semibold leading-[1.35] transition-colors hover:brightness-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-hover/40 sm:text-[10px] ${
                selected ? "" : "hover:bg-white"
              }`}
            >
              <span aria-hidden className="shrink-0 leading-[1.35]">
                {RISK_BADGE_ICONS[risk.level]}
              </span>
              <span className="min-w-0 flex-1 break-words">{risk.category_tag}</span>
            </motion.button>
          </div>
        );
      })}
    </div>
  );
}
