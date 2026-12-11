"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ClipboardCheck, Puzzle, RotateCcw, ShieldAlert, Sparkles } from "lucide-react";
import type { AnalyzeStage, ContractDocument, RiskItem, StreamErrorPayload } from "@/lib/types";
import { DISCLAIMER_TEXT } from "@/lib/demo-data";
import { getScoreTone } from "@/lib/ui";
import { useCopyToClipboard } from "@/lib/hooks/use-copy-to-clipboard";
import { SafetyGauge } from "./workbench/SafetyGauge";
import { RiskCard, RiskCardSkeleton } from "./workbench/RiskCard";
import { MissingClausePanel } from "./workbench/MissingClausePanel";
import { EvidencePanel } from "./workbench/EvidencePanel";

interface RiskPanelProps {
  contract: ContractDocument;
  stage: AnalyzeStage;
  filterOnlyHigh: boolean;
  selectedRiskId: string | null;
  onSelectRisk: (riskId: string) => void;
  onOpenNegotiation: (risk: RiskItem) => void;
  /** SSE 分析失败的柔和错误卡数据；为空表示无错误 */
  streamError?: StreamErrorPayload | null;
  onRetry?: () => void;
}

type PanelTab = "risks" | "missing" | "evidence";

const TAB_ITEMS = [
  { key: "risks", label: "风险条款", icon: ShieldAlert },
  { key: "missing", label: "缺失保护", icon: Puzzle },
  { key: "evidence", label: "维权清单", icon: ClipboardCheck },
] as const;

/**
 * 右侧照妖镜解析面板。
 * 顶部为安全仪表盘，下方为「风险条款 / 缺失保护 / 维权清单」三 Tab，
 * 各 Tab 内容已拆分为独立子组件，本组件仅负责状态编排与联动。
 */
export function RiskPanel({
  contract,
  stage,
  filterOnlyHigh,
  selectedRiskId,
  onSelectRisk,
  onOpenNegotiation,
  streamError,
  onRetry,
}: RiskPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>("risks");
  const [expandedLawId, setExpandedLawId] = useState<string | null>(null);
  const [checkedEvidences, setCheckedEvidences] = useState<Record<string, boolean>>({});
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const isDone = stage === "done";
  const scoreTone = getScoreTone(contract.safety_score);
  const { copiedId, copy } = useCopyToClipboard();

  const visibleRisks = useMemo(
    () => contract.risks.filter((risk) => (filterOnlyHigh ? risk.level === "high" : true)),
    [contract.risks, filterOnlyHigh]
  );

  const highCount = useMemo(
    () => contract.risks.filter((risk) => risk.level === "high").length,
    [contract.risks]
  );
  const mediumCount = useMemo(
    () => contract.risks.filter((risk) => risk.level === "medium").length,
    [contract.risks]
  );

  // 左侧高亮框被点击后，右侧滚动到对应风险卡片
  useEffect(() => {
    if (!selectedRiskId || activeTab !== "risks") return;
    const card = scrollContainerRef.current?.querySelector<HTMLElement>(
      `[data-risk-id="${selectedRiskId}"]`
    );
    card?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selectedRiskId, activeTab]);

  const toggleLaw = useCallback((riskId: string) => {
    setExpandedLawId((prev) => (prev === riskId ? null : riskId));
  }, []);

  const toggleEvidence = useCallback((itemId: string) => {
    setCheckedEvidences((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  }, []);

  // 流式分析失败：面板顶部展示错误卡，提供重新分析 / 切换演示合同两个出口，绝不卡在扫描中
  if (streamError) {
    return (
      <div className="flex h-full flex-col bg-card">
        <div className="border-b border-risk-high/25 bg-risk-high-bg px-4 py-4 sm:px-5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-risk-high" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-risk-high">分析未能完成</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                {streamError.message}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1 rounded-control bg-brand-primary px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    重新分析
                  </button>
                )}
                <Link
                  href="/analyze/demo-rent-01"
                  className="inline-flex items-center gap-1 rounded-control border border-borderline bg-card px-3 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:text-brand-primary"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  切换演示合同
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-5 sm:px-5">
          <p className="rounded-card border border-borderline bg-page/60 p-4 text-xs leading-relaxed text-ink-secondary">
            本次还没有生成排雷结果。可点击「重新分析」再次调用后端，或先切换到 3 份高危样例合同，
            体验完整的风险高亮、缺失条款与谈判话术流程。
          </p>
          <div className="border-t border-borderline/70 pt-2 text-[11px] leading-relaxed text-ink-muted">
            {DISCLAIMER_TEXT}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-card">
      {/* 顶部安全仪表盘 */}
      <div className="border-b border-borderline bg-page/55 px-4 py-4 sm:px-5">
        <div className="flex items-center gap-4">
          <SafetyGauge score={contract.safety_score} active={isDone} />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isDone ? `${scoreTone.bg} ${scoreTone.text}` : "bg-brand-soft text-brand-primary"
                }`}
              >
                {isDone ? scoreTone.label : "照妖镜扫描排雷中..."}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-medium">
              <span className="inline-flex items-center gap-1 rounded-full bg-risk-high-bg px-2.5 py-0.5 text-risk-high">
                ⛔ <span className="font-mono tabular-nums">{highCount}</span> 高危陷阱
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-risk-medium-bg px-2.5 py-0.5 text-risk-medium">
                ⚠️ <span className="font-mono tabular-nums">{mediumCount}</span> 谨慎协商
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-risk-missing-bg px-2.5 py-0.5 text-risk-missing">
                🧩 <span className="font-mono tabular-nums">{contract.missing_clauses.length}</span>{" "}
                缺失保护
              </span>
            </div>
          </div>
        </div>

        {isDone && (
          <p className="mt-3 rounded-xl border border-borderline bg-card px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
            <strong className="text-ink-primary">排雷结论：</strong>
            {contract.summary}
          </p>
        )}
      </div>

      {/* Tab 切换 */}
      <div className="flex items-center gap-1 border-b border-borderline bg-card px-4 pt-2.5" role="tablist">
        {TAB_ITEMS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          const isMissing = tab.key === "missing";
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                active
                  ? isMissing
                    ? "border-risk-missing text-risk-missing"
                    : "border-brand-primary text-brand-primary"
                  : "border-transparent text-ink-secondary hover:text-ink-primary"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
              {tab.key === "risks" && (
                <span className="rounded-full bg-page px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-ink-secondary">
                  {visibleRisks.length}
                </span>
              )}
              {tab.key === "missing" && (
                <span className="rounded-full bg-risk-missing-bg px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-risk-missing">
                  {contract.missing_clauses.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 内容 */}
      <div ref={scrollContainerRef} className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5">
        {!isDone ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <RiskCardSkeleton key={n} />
            ))}
          </div>
        ) : activeTab === "risks" ? (
          <>
            {visibleRisks.map((risk, index) => (
              <RiskCard
                key={risk.id}
                risk={risk}
                index={index}
                selected={selectedRiskId === risk.id}
                lawOpen={expandedLawId === risk.id}
                copiedId={copiedId}
                onSelect={onSelectRisk}
                onToggleLaw={toggleLaw}
                onCopy={copy}
                onOpenNegotiation={onOpenNegotiation}
              />
            ))}
          </>
        ) : activeTab === "missing" ? (
          <MissingClausePanel
            clauses={contract.missing_clauses}
            copiedId={copiedId}
            onCopy={copy}
          />
        ) : (
          <EvidencePanel
            items={contract.evidence_checklist}
            checked={checkedEvidences}
            onToggle={toggleEvidence}
          />
        )}

        {/* 固定法律免责声明 */}
        <div className="border-t border-borderline/70 pb-4 pt-2 text-[11px] leading-relaxed text-ink-muted">
          {DISCLAIMER_TEXT}
        </div>
      </div>
    </div>
  );
}
