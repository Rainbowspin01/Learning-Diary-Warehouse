"use client";

import React from "react";
import { motion } from "framer-motion";
import type { RiskItem } from "@/lib/types";
import { RISK_VISUALS } from "@/lib/ui";

interface RiskHighlightLayerProps {
  /** 已按「全部 / 仅红灯」筛选后的风险条款 */
  risks: RiskItem[];
  currentPage: number;
  selectedRiskId: string | null;
  pulseKey: number;
  onSelectRisk: (riskId: string) => void;
  /** 高亮按钮引用表，供父级滚动定位使用 */
  highlightRefs: React.MutableRefObject<Record<string, HTMLButtonElement | null>>;
}

/**
 * 微交互 #1 / #2：原件荧光高亮层。
 * 高亮框按从上到下 stagger 80ms 弹性浮现；被选中时触发 2 次柔和波纹扩散。
 * 所有坐标均为 0~1 归一化值，因此任意缩放比例下都不会偏移。
 */
export function RiskHighlightLayer({
  risks,
  currentPage,
  selectedRiskId,
  pulseKey,
  onSelectRisk,
  highlightRefs,
}: RiskHighlightLayerProps) {
  return (
    <>
      {risks.map((risk, idx) => {
        const selected = selectedRiskId === risk.id;
        const visual = RISK_VISUALS[risk.level];

        return risk.bboxes
          .filter((bbox) => bbox.page === currentPage)
          .map((bbox, bboxIndex) => {
            const [x1, y1, x2, y2] = bbox.bbox;
            return (
              <motion.button
                key={`${risk.id}-${bboxIndex}`}
                ref={(el) => {
                  if (bboxIndex === 0) highlightRefs.current[risk.id] = el;
                }}
                type="button"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.08, duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => onSelectRisk(risk.id)}
                style={{
                  left: `${x1 * 100}%`,
                  top: `${y1 * 100}%`,
                  width: `${(x2 - x1) * 100}%`,
                  height: `${(y2 - y1) * 100}%`,
                  borderColor: visual.color,
                  backgroundColor: selected ? visual.fillSelected : visual.fill,
                  boxShadow: selected ? visual.glow : "none",
                  borderWidth: selected ? "2.5px" : "1.5px",
                }}
                className="group absolute z-10 cursor-pointer rounded-md border-solid transition-colors hover:brightness-95 focus:outline-none"
                aria-label={`定位风险条款：${risk.category_tag}`}
              >
                {/* 双向联动时的波纹扩散 */}
                {selected && (
                  <span
                    key={`pulse-${risk.id}-${pulseKey}`}
                    style={{ borderColor: visual.pulse }}
                    className="animate-pulse-ring pointer-events-none absolute -inset-1 rounded-lg border-2"
                  />
                )}

                {/* 悬浮风险角标 */}
                <span
                  style={{ backgroundColor: visual.badgeBg }}
                  className={`pointer-events-none absolute -top-5 left-0 inline-flex items-center rounded-t px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm transition-opacity ${
                    selected ? "opacity-100" : "opacity-85 group-hover:opacity-100"
                  }`}
                >
                  {visual.shortLabel} · {risk.category_tag.split(" · ")[0]}
                </span>
              </motion.button>
            );
          });
      })}
    </>
  );
}
