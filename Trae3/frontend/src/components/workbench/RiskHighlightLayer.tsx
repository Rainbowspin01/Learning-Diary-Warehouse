"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import type { RiskBBox, RiskItem } from "@/lib/types";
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

interface FlatBox {
  risk: RiskItem;
  bbox: RiskBBox;
  bboxIndex: number;
  area: number;
}

/** 高亮框相对 OCR 行框的外扩量（px）：描边画在文字外侧，避免压住行首/行尾字 */
const OUTSET_X = 4;
const OUTSET_Y = 2;

/**
 * 微交互 #1 / #2：原件荧光高亮层。
 * 高亮框按从上到下 stagger 80ms 弹性浮现；被选中时触发 2 次柔和波纹扩散。
 * 所有坐标均为 0~1 归一化值，因此任意缩放比例下都不会偏移。
 *
 * 同行多条风险时两个框会完全重叠：这里按面积从大到小渲染，
 * 让范围更小的框叠在上层（如仅命中 L17 的「单方涨租」），
 * 下层框未被覆盖的部分（如 L18）仍可直接点击；配合右侧徽标轨道保证每条都可点。
 */
export function RiskHighlightLayer({
  risks,
  currentPage,
  selectedRiskId,
  pulseKey,
  onSelectRisk,
  highlightRefs,
}: RiskHighlightLayerProps) {
  const boxes = useMemo<FlatBox[]>(() => {
    const flat: FlatBox[] = [];
    risks.forEach((risk) => {
      risk.bboxes
        .filter((bbox) => bbox.page === currentPage)
        .forEach((bbox, bboxIndex) => {
          const [x1, y1, x2, y2] = bbox.bbox;
          flat.push({ risk, bbox, bboxIndex, area: (x2 - x1) * (y2 - y1) });
        });
    });
    // 面积大的先渲染（在下层），面积小的后渲染（在上层）
    return flat.sort((a, b) => b.area - a.area);
  }, [risks, currentPage]);

  return (
    <>
      {boxes.map(({ risk, bbox, bboxIndex, area }, renderIndex) => {
        const selected = selectedRiskId === risk.id;
        const visual = RISK_VISUALS[risk.level];
        const [x1, y1, x2, y2] = bbox.bbox;

        return (
          <motion.button
            key={`${risk.id}-${bboxIndex}`}
            ref={(el) => {
              if (bboxIndex === 0) highlightRefs.current[risk.id] = el;
            }}
            type="button"
            data-risk-box={risk.id}
            data-risk-area={area.toFixed(5)}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{
              delay: renderIndex * 0.08,
              duration: 0.28,
              ease: [0.22, 1, 0.36, 1],
            }}
            onClick={() => onSelectRisk(risk.id)}
            style={{
              // OCR 行框就是文字的紧贴外框（真实合同 bbox 的 x1 恰好等于行首字左缘），
              // 描边若画在框线上会压住行首/行尾字形。这里把框体外扩几个像素，
              // 让描边落在文字外侧，正文完整可见，同时仍准确覆盖对应原文行。
              left: `calc(${x1 * 100}% - ${OUTSET_X}px)`,
              top: `calc(${y1 * 100}% - ${OUTSET_Y}px)`,
              width: `calc(${(x2 - x1) * 100}% + ${OUTSET_X * 2}px)`,
              height: `calc(${(y2 - y1) * 100}% + ${OUTSET_Y * 2}px)`,
              borderColor: visual.color,
              backgroundColor: selected ? visual.fillSelected : visual.fill,
              boxShadow: selected ? visual.glow : "none",
              borderWidth: selected ? "2px" : "1px",
              zIndex: selected ? 30 : 10,
            }}
            className="group absolute cursor-pointer rounded-md border-solid transition-colors hover:brightness-95 focus:outline-none"
            aria-label={`定位风险条款：${risk.category_tag}`}
            aria-pressed={selected}
          >
            {/* 双向联动时的波纹扩散 */}
            {selected && (
              <span
                key={`pulse-${risk.id}-${pulseKey}`}
                style={{ borderColor: visual.pulse }}
                className="animate-pulse-ring pointer-events-none absolute -inset-1 rounded-lg border-2"
              />
            )}
          </motion.button>
        );
      })}
    </>
  );
}
