"use client";

import React, { useEffect, useState } from "react";
import { getScoreTone } from "@/lib/ui";

/** 评分数字滚动：0.8s ease-out 缓动，非激活态显示占位符 */
function useAnimatedScore(target: number, active: boolean): number {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!active) {
      setDisplay(0);
      return;
    }
    const duration = 800;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(eased * target));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, active]);

  return display;
}

interface SafetyGaugeProps {
  score: number;
  active: boolean;
}

/** 半圆弧安全评分仪表盘（微交互 #4：数字滚动 + 颜色分段联动） */
export function SafetyGauge({ score, active }: SafetyGaugeProps) {
  const animatedScore = useAnimatedScore(score, active);
  const tone = getScoreTone(score);

  const radius = 38;
  const circumference = Math.PI * radius;
  const strokeDashoffset = circumference - (circumference * (active ? animatedScore : 0)) / 100;

  return (
    <div className="relative flex h-[64px] w-[104px] shrink-0 flex-col items-center justify-end">
      <svg viewBox="0 0 100 58" className="h-full w-full overflow-visible">
        <path
          d="M 12 50 A 38 38 0 0 1 88 50"
          fill="none"
          stroke="#E5E7EB"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d="M 12 50 A 38 38 0 0 1 88 50"
          fill="none"
          stroke={active ? tone.color : "#2D6A4F"}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-[stroke-dashoffset,stroke] duration-300"
        />
      </svg>
      <div className="absolute bottom-0 flex items-baseline gap-0.5">
        <span
          className={`font-mono text-2xl font-bold leading-none tabular-nums ${
            active ? tone.text : "text-brand-primary"
          }`}
        >
          {active ? animatedScore : "--"}
        </span>
        <span className="text-[11px] text-ink-muted">分</span>
      </div>
    </div>
  );
}
