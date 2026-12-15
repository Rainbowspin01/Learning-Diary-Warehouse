"use client";

import React, { useEffect, useState } from "react";
import { getScoreTone } from "@/lib/ui";

/** 评分数字滚动：0.8s ease-out 缓动，非激活态显示占位符 */
function useAnimatedScore(target: number, active: boolean): { display: number; animating: boolean } {
  const [display, setDisplay] = useState(0);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    if (!active) {
      setDisplay(0);
      setAnimating(false);
      return;
    }
    const duration = 800;
    const start = performance.now();
    let rafId = 0;

    setAnimating(true);
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(eased * target));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        // 动画结束：中间分不再变化，去掉「统计中」提示
        setAnimating(false);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, active]);

  return { display, animating };
}

interface SafetyGaugeProps {
  score: number;
  active: boolean;
}

/** 半圆弧安全评分仪表盘（微交互 #4：数字滚动 + 颜色分段联动） */
export function SafetyGauge({ score, active }: SafetyGaugeProps) {
  const { display: animatedScore, animating } = useAnimatedScore(score, active);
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

      {/* 数字滚动期间标注「评分统计中」，避免中间分被误读为最终结果 */}
      {active && animating && (
        <span
          className="pointer-events-none absolute -top-1 right-0 rounded-full bg-brand-soft px-1.5 py-0.5 text-[9px] font-medium text-brand-primary"
          role="status"
        >
          评分统计中…
        </span>
      )}
    </div>
  );
}
