import React from "react";
import Link from "next/link";
import {
  BookOpen,
  PhoneCall,
  Scale,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import {
  DISCLAIMER_TEXT,
  LEGAL_AID_HOTLINES,
  WIKI_GUIDES,
} from "@/lib/demo-data";

export default function WikiPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <section className="rounded-card border border-borderline bg-card p-6 sm:p-8 shadow-card">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-primary">
          <Scale className="h-3.5 w-3.5" />
          普惠普法知识库 · 官方免费法援直通
        </div>
        <h1 className="mt-3 text-2xl sm:text-3xl font-bold text-ink-primary">
          签约防坑百科 & 12348 维权指南
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-secondary leading-relaxed">
          把晦涩的《民法典》《劳动合同法》翻译成年轻人一秒看懂的护身符。遇到拿不准的条款，先用照妖镜扫一遍，重大纠纷请直接联系官方免费法律援助。
        </p>
      </section>

      {/* Official Hotlines */}
      <section>
        <div className="mb-3 flex items-center gap-2">
          <PhoneCall className="h-5 w-5 text-brand-primary" />
          <h2 className="text-lg font-bold text-ink-primary">
            官方免费维权与公益法援热线
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {LEGAL_AID_HOTLINES.map((item) => (
            <div
              key={item.number}
              className="rounded-card border border-brand-primary/15 bg-card p-5 shadow-card"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-3xl font-bold text-brand-primary tabular-nums">
                  {item.number}
                </span>
                <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-primary">
                  {item.tag}
                </span>
              </div>
              <h3 className="mt-2 text-sm font-bold text-ink-primary">
                {item.name}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3 Industry Guides */}
      <section>
        <div className="mb-3 flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-brand-primary" />
          <h2 className="text-lg font-bold text-ink-primary">
            高频场景核心法条速查
          </h2>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {WIKI_GUIDES.map((guide) => (
            <div
              key={guide.id}
              className="flex flex-col justify-between rounded-card border border-borderline bg-card p-5 shadow-card"
            >
              <div>
                <span className="inline-flex items-center rounded-full bg-page px-2.5 py-0.5 text-xs font-semibold text-brand-primary border border-borderline">
                  {guide.badge}
                </span>
                <h3 className="mt-2.5 text-base font-bold text-ink-primary">
                  {guide.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  {guide.summary}
                </p>

                <ul className="mt-4 space-y-2.5">
                  {guide.articles.map((art) => (
                    <li
                      key={art}
                      className="rounded-xl bg-page/75 p-3 text-xs leading-relaxed text-ink-primary border border-borderline/70"
                    >
                      {art}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 pt-3 border-t border-borderline">
                <Link
                  href={
                    guide.type === "rent"
                      ? "/analyze/demo-rent-01"
                      : guide.type === "labor"
                      ? "/analyze/demo-labor-01"
                      : "/analyze/demo-gig-01"
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-primary hover:text-brand-hover"
                >
                  <ShieldCheck className="h-4 w-4" />
                  打开该场景高危样例合同实测
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-borderline pt-5 text-center text-xs text-ink-muted">
        {DISCLAIMER_TEXT}
      </footer>
    </main>
  );
}
