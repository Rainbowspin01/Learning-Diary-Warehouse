"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ScanEye,
  MessageSquareHeart,
  ShieldAlert,
  Sparkles,
  Scale,
  ArrowUpRight,
} from "lucide-react";
import { UploadCard } from "@/components/UploadCard";
import { DISCLAIMER_TEXT } from "@/lib/demo-data";
import { fetchCommunityTrapsApi, toApiError } from "@/lib/api";
import type { CommunityStats } from "@/lib/types";

const VALUE_PILLARS = [
  {
    icon: ScanEye,
    title: "原件透视高亮 · 绝不盲翻",
    desc: "OCR 坐标精准定位，红/黄/绿荧光框直接覆盖在原合同图片上，左右双栏点击双向联动。",
    tag: "所见即所得",
  },
  {
    icon: ShieldAlert,
    title: "揪出「致命留白」缺失条款",
    desc: "对照行业必含保护清单，识别合同故意没写的押金退还时限与责任归属，一键生成《补充协议》。",
    tag: "防隐形暗坑",
  },
  {
    icon: MessageSquareHeart,
    title: "三档微信谈判话术 + AI 演练",
    desc: "看懂了也敢谈！提供委婉/有理有据/强硬三档话术，还能和 AI 房东/HR 先预演一遍再开口。",
    tag: "低焦虑破冰",
  },
];

export default function HomePage() {
  // 首页数字与公益避坑库看板同源：只展示接口返回的真实 stats
  const [stats, setStats] = useState<CommunityStats | null>(null);
  const [waking, setWaking] = useState(false);

  useEffect(() => {
    let alive = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;

    const load = () => {
      fetchCommunityTrapsApi({ page: 1, pageSize: 1 })
        .then((result) => {
          if (!alive) return;
          setStats(result.stats);
          setWaking(false);
        })
        .catch((error) => {
          if (!alive) return;
          // Render 冷启动/休眠唤醒：低调提示并自动重试，不打断浏览
          if (toApiError(error).code === "SERVICE_WAKING" && attempts < 6) {
            attempts += 1;
            setWaking(true);
            retryTimer = setTimeout(load, 8_000);
          } else {
            setWaking(false);
          }
        });
    };

    load();
    return () => {
      alive = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  const auditedLabel =
    stats && stats.total_contracts_audited > 0
      ? stats.total_contracts_audited.toLocaleString()
      : null;
  const trapsLabel =
    stats && stats.total_traps_found > 0 ? stats.total_traps_found.toLocaleString() : null;
  const citiesLabel = stats && stats.cities_covered > 0 ? stats.cities_covered : null;

  return (
    <main className="relative overflow-x-hidden">
      {/* Subtle organic radial background glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-[radial-gradient(ellipse_at_top,rgba(45,106,79,0.10),transparent_65%)]"
      />

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 sm:pt-12 pb-12">
        <div className="flex flex-col items-center text-center">
          {/* Top Pill Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-primary/15 bg-card px-4 py-1.5 text-xs font-medium text-brand-primary shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-brand-hover" />
            {auditedLabel ? (
              <span>
                公益普法 · 已为{" "}
                <strong className="font-mono font-bold tabular-nums">{auditedLabel}</strong>{" "}
                份合同完成排雷
              </span>
            ) : waking ? (
              <span>服务唤醒中，请稍候…</span>
            ) : (
              <span>公益普法 · 公益避坑库持续沉淀中</span>
            )}
          </div>

          {/* Main Headline */}
          <h1 className="mt-5 max-w-3xl text-[28px] sm:text-[36px] font-bold tracking-tight text-ink-primary leading-[1.3]">
            签字前照一照，让隐形
            <span className="relative mx-1 inline-block text-brand-primary">
              霸王条款
              <span className="absolute inset-x-0 bottom-1 -z-10 h-2.5 rounded bg-brand-soft" />
            </span>
            无处遁形
          </h1>

          <p className="mt-3 max-w-2xl text-sm sm:text-[15px] text-ink-secondary leading-relaxed">
            专为租房青年、应届求职者与灵活就业零工打造。原件荧光透视 + 法条 RAG 溯源 +
            高情商谈判沙盒，把每一次个人排雷沉淀为保护后来者的公益防线。
          </p>
        </div>

        {/* Core Upload Card */}
        <div className="mt-7 sm:mt-8">
          <UploadCard />
        </div>

        {/* 3 Value Pillars */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4">
          {VALUE_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-card border border-borderline bg-card p-5 shadow-card transition-shadow hover:shadow-card-hover"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-page px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary border border-borderline">
                    {item.tag}
                  </span>
                </div>
                <h2 className="mt-3.5 text-[15px] font-semibold text-ink-primary">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>

        {/* Community Banner CTA */}
        <div className="mt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-card bg-gradient-to-r from-brand-primary to-brand-hover p-5 sm:p-6 text-white shadow-card">
          <div className="flex items-start gap-3.5">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <Scale className="h-5 w-5 text-emerald-100" />
            </div>
            <div>
              <h3 className="text-base font-semibold">
                {trapsLabel ? (
                  <>
                    公益避坑基因库 · 已沉淀{" "}
                    <span className="font-mono tabular-nums">{trapsLabel}</span> 条脱敏霸王条款
                  </>
                ) : (
                  "公益避坑基因库 · 真实避坑样本持续沉淀中"
                )}
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-emerald-100/90">
                {citiesLabel
                  ? `已覆盖 ${citiesLabel} 座城市，可查询所在城市与行业高频黑中介/招转培陷阱，或匿名贡献脱敏条款，保护下一个签约的年轻人。`
                  : "查询所在城市与行业高频黑中介/招转培陷阱，或匿名贡献脱敏条款，保护下一个签约的年轻人。"}
              </p>
            </div>
          </div>
          <Link
            href="/community"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-control bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-brand-primary shadow-sm transition-transform hover:scale-[1.02]"
          >
            浏览公益避坑库
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Footer Disclaimer */}
        <footer className="mt-10 border-t border-borderline pt-5 text-center text-xs text-ink-muted leading-relaxed">
          {DISCLAIMER_TEXT}
        </footer>
      </section>
    </main>
  );
}
