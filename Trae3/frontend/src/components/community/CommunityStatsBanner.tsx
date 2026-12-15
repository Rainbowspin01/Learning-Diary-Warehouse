"use client";

import React from "react";
import { ShieldPlus } from "lucide-react";
import type { CommunityStats } from "@/lib/types";

interface CommunityStatsBannerProps {
  /** 仅使用后端 stats 真实口径；null 表示尚未拿到 / 暂不可用 */
  stats: CommunityStats | null;
  loading: boolean;
  onContribute: () => void;
}

/** 公益避坑基因库顶部墨绿渐变数据横幅 */
export function CommunityStatsBanner({
  stats,
  loading,
  onContribute,
}: CommunityStatsBannerProps) {
  const counters = [
    {
      value: stats ? stats.total_contracts_audited.toLocaleString() : "—",
      label: "累计排雷合同（份）",
    },
    {
      value: stats ? stats.total_traps_found.toLocaleString() : "—",
      label: "审查命中风险条款（条）",
    },
    {
      value: stats ? String(stats.cities_covered) : "—",
      label: "覆盖预警城市（座）",
    },
    {
      value: stats ? `≈¥${stats.estimated_loss_saved_wan}万` : "—",
      label: "预估避免潜在损失",
    },
  ];

  return (
    <section className="rounded-card bg-gradient-to-br from-brand-primary via-[#1F4E3A] to-brand-hover p-6 text-white shadow-card sm:p-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-emerald-100">
            公益众包 · 匿名脱敏预警网络
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">公益避坑基因库</h1>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-emerald-100/90 sm:text-sm">
            每一次个人排雷，都在帮下一个签约的年轻人提前看见暗坑。所有收录条款均已剥离姓名、手机号、身份证与门牌号。
          </p>
        </div>

        <button
          type="button"
          onClick={onContribute}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-control bg-white px-5 py-3 text-sm font-semibold text-brand-primary shadow-md transition-transform hover:scale-[1.02]"
        >
          <ShieldPlus className="h-4 w-4" />
          我也要贡献脱敏陷阱
        </button>
      </div>

      {/* 4 项等宽数字看板：全部来自接口 stats，不使用任何写死的演示数字 */}
      <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {counters.map((counter) => (
          <div
            key={counter.label}
            className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm"
          >
            <div className="font-mono text-2xl font-bold tabular-nums sm:text-3xl">
              {counter.value}
            </div>
            <div className="mt-1 text-xs text-emerald-100/85">{counter.label}</div>
          </div>
        ))}
      </div>

      {!stats && (
        <p className="mt-3 text-[11px] text-emerald-100/80">
          {loading ? "看板数据加载中…" : "看板数据暂不可用，请稍后刷新重试"}
        </p>
      )}

      {stats && (
        <p className="mt-3 text-[11px] leading-relaxed text-emerald-100/80">
          估算口径：已审查合同真实命中的风险条款条数 × 1000 元/条 保守折算，非实际赔付金额。
        </p>
      )}

      {stats && (
        <p className="mt-1 text-[11px] leading-relaxed text-emerald-100/70">
          口径说明：看板统计的是平台已审查合同（按条款条数计），下方列表展示的是社区贡献的脱敏样本卡片（按份数计），两者统计对象不同、数字不必相等。
        </p>
      )}
    </section>
  );
}
