"use client";

import React from "react";
import { motion } from "framer-motion";
import { Lock } from "lucide-react";
import type { MaskBBox } from "@/lib/types";

interface PrivacyMaskLayerProps {
  /** 当前页的隐私打码框 */
  masks: MaskBBox[];
  enabled: boolean;
}

/** 打码条窄于该归一化宽度时只显示锁图标，避免「隐私已保护」被截断成省略号 */
const LABEL_MIN_WIDTH = 0.09;

/**
 * 微交互 #3：隐私盾横向擦除遮罩。
 * 通过 scaleX + opacity 过渡实现磨砂灰条横向覆盖 / 揭开敏感词。
 */
export function PrivacyMaskLayer({ masks, enabled }: PrivacyMaskLayerProps) {
  return (
    <>
      {masks.map((mask) => {
        const [x1, y1, x2, y2] = mask.bbox;
        const compact = x2 - x1 < LABEL_MIN_WIDTH;
        return (
          <motion.div
            key={mask.id}
            initial={false}
            animate={{
              scaleX: enabled ? 1 : 0,
              opacity: enabled ? 1 : 0,
            }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            style={{
              left: `${x1 * 100}%`,
              top: `${y1 * 100}%`,
              width: `${(x2 - x1) * 100}%`,
              height: `${(y2 - y1) * 100}%`,
              transformOrigin: "left center",
            }}
            title={`已由隐私盾自动遮蔽（${mask.label}）`}
            aria-label={`已由隐私盾自动遮蔽：${mask.label}`}
            className={`group absolute z-20 flex items-center justify-center rounded-[4px] bg-slate-700/95 text-white shadow-sm backdrop-blur-[6px] ${
              compact ? "px-0" : "gap-1 px-1"
            }`}
          >
            <Lock className="h-2.5 w-2.5 shrink-0 text-emerald-300" />
            {!compact && (
              <span className="whitespace-nowrap text-[9px] font-medium tracking-tight opacity-90">
                隐私已保护
              </span>
            )}
          </motion.div>
        );
      })}
    </>
  );
}
