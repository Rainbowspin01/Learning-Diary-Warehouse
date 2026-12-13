"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ShieldCheck,
  ShieldOff,
  Filter,
  FileDown,
  HeartHandshake,
  ScanLine,
  Flame,
  ChevronUp,
  ChevronDown,
  AlertTriangle,
  Home,
  Sparkles,
} from "lucide-react";
import {
  AnalyzeStage,
  ContractDocument,
  MaskBBox,
  PageMeta,
  RiskItem,
  StreamErrorPayload,
} from "@/lib/types";
import {
  analyzeStreamUrl,
  applyPagesReady,
  fetchContractApi,
  fetchDemoPresetsApi,
  getContractById,
  normalizeContractDocument,
  previewContractDocument,
  readContractPreview,
  toApiError,
} from "@/lib/api";
import { ContractCanvas } from "@/components/ContractCanvas";
import { RiskPanel } from "@/components/RiskPanel";
import { NegotiationDrawer } from "@/components/NegotiationDrawer";
import { ContributeModal } from "@/components/ContributeModal";
import { ReportExporter } from "@/components/ReportExporter";

const KNOWN_STAGES: AnalyzeStage[] = ["idle", "ocr", "privacy", "rag", "llm", "done"];

/** 分析页标题：场景化友好标题，不向用户暴露合同 UUID / 上传文件名 */
const REPORT_TITLE_BY_TYPE: Record<ContractDocument["contract_type"], string> = {
  rent: "房屋租赁合同",
  labor: "劳动合同 / 入职协议",
  gig: "零工承揽协议",
  consume: "预付消费合同",
};

function reportTitle(contract: ContractDocument): string {
  return `${REPORT_TITLE_BY_TYPE[contract.contract_type] ?? "合同"} · 排雷报告`;
}

/** SSE 事件数据解析：非 JSON 或空数据一律返回 null，避免抛错中断监听 */
function parseEventData<T>(event: Event): T | null {
  if (!(event instanceof MessageEvent) || typeof event.data !== "string") return null;
  try {
    return JSON.parse(event.data) as T;
  } catch {
    return null;
  }
}

export default function AnalyzeWorkbenchPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const contractId = params?.id ?? "demo-rent-01";
  const isDemoId = contractId.startsWith("demo-");

  const [contract, setContract] = useState<ContractDocument | null>(null);
  const [stage, setStage] = useState<AnalyzeStage>("ocr");
  const [stageText, setStageText] = useState<string | null>(null);
  const [privacyEnabled, setPrivacyEnabled] = useState(true);
  const [filterOnlyHigh, setFilterOnlyHigh] = useState(false);
  const [selectedRiskId, setSelectedRiskId] = useState<string | null>(null);
  const [pulseKey, setPulseKey] = useState(0);

  // 流式分析可恢复错误（展示在右侧面板顶部错误卡）
  const [streamError, setStreamError] = useState<StreamErrorPayload | null>(null);
  // 历史结果加载失败（404 / 数据库不可用等不可恢复错误）
  const [fatalError, setFatalError] = useState<StreamErrorPayload | null>(null);
  // 阅后即焚合同已被销毁（410）
  const [destroyed, setDestroyed] = useState(false);

  // Drawers & Modals
  const [negotiationRisk, setNegotiationRisk] = useState<RiskItem | null>(null);
  const [contributeOpen, setContributeOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Mobile Bottom Sheet expansion (< 768px)
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false);

  const esRef = useRef<EventSource | null>(null);
  const stageTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearStageTimers = useCallback(() => {
    stageTimersRef.current.forEach((timer) => clearTimeout(timer));
    stageTimersRef.current = [];
  }, []);

  const closeStream = useCallback(() => {
    esRef.current?.close();
    esRef.current = null;
  }, []);

  /** 演示模式 / 重照按钮：保留约 1.5s 的四阶段扫描动效 */
  const runScanSequence = useCallback(
    (doc: ContractDocument) => {
      clearStageTimers();
      setStage("ocr");
      setStageText(null);
      setStreamError(null);
      setSelectedRiskId(null);

      stageTimersRef.current = [
        setTimeout(() => setStage("privacy"), 380),
        setTimeout(() => setStage("rag"), 760),
        setTimeout(() => setStage("llm"), 1140),
        setTimeout(() => {
          setStage("done");
          if (doc.risks[0]) {
            setSelectedRiskId(doc.risks[0].id);
            setPulseKey((k) => k + 1);
          }
        }, 1550),
      ];
    },
    [clearStageTimers]
  );

  /** 拿到最终结果：写入数据、选中首条风险，避免后续重复扫描 */
  const applyResult = useCallback((doc: ContractDocument) => {
    clearStageTimers();
    setContract(doc);
    setPrivacyEnabled(doc.privacy_shield_enabled);
    setStage("done");
    setStageText(null);
    setStreamError(null);
    if (doc.risks[0]) {
      setSelectedRiskId(doc.risks[0].id);
      setPulseKey((k) => k + 1);
    }
  }, [clearStageTimers]);

  /** 建立 SSE 连接：stage 推进 / pages_ready 打码框 / result 收尾 / error 展示错误卡 */
  const startStream = useCallback(
    (id: string) => {
      closeStream();
      clearStageTimers();
      setStreamError(null);
      setFatalError(null);
      setStage("ocr");
      setStageText(null);
      setSelectedRiskId(null);

      const source = new EventSource(analyzeStreamUrl(id));
      esRef.current = source;

      const fail = (code: string, message: string) => {
        closeStream();
        setStage("done");
        setStreamError({ code, message });
      };

      source.addEventListener("stage", (event) => {
        const data = parseEventData<{ stage?: string; message?: string }>(event);
        if (!data) return;
        const nextStage = data.stage as AnalyzeStage | undefined;
        if (nextStage && KNOWN_STAGES.includes(nextStage)) setStage(nextStage);
        if (data.message) setStageText(data.message);
      });

      source.addEventListener("pages_ready", (event) => {
        const data = parseEventData<{ pages?: PageMeta[]; mask_bboxes?: MaskBBox[] }>(event);
        if (!data) return;
        setContract((prev) => applyPagesReady(prev, data, id));
      });

      source.addEventListener("result", (event) => {
        const data = parseEventData<ContractDocument>(event);
        closeStream();
        if (!data) {
          setStage("done");
          setStreamError({
            code: "RESULT_PARSE_ERROR",
            message: "审查结果解析失败，请重新分析或切换演示合同。",
          });
          return;
        }
        applyResult(normalizeContractDocument(data, id));
        // 去掉 ?stream=1，防止刷新页面重复触发大模型分析
        router.replace(`/analyze/${id}`);
      });

      source.addEventListener("error", (event) => {
        // 服务端 error 事件携带 { code, message }，与浏览器连接错误区分处理
        if (event instanceof MessageEvent) {
          const data = parseEventData<StreamErrorPayload>(event);
          fail(
            data?.code || "ANALYSIS_FAILED",
            data?.message || "分析未能完成，请重新分析或切换演示合同继续体验。"
          );
          return;
        }
        fail(
          "STREAM_DISCONNECTED",
          "实时分析连接中断，请确认后端服务已启动后重新分析，或切换演示合同继续体验。"
        );
      });
    },
    [applyResult, clearStageTimers, closeStream, router]
  );

  /** 分支一：demo-* 预设 —— 后端预设有且可用才用，否则降级本地演示数据 */
  useEffect(() => {
    if (!isDemoId) return;
    let cancelled = false;

    const localDoc = getContractById(contractId) ?? getContractById("demo-rent-01");
    if (localDoc) {
      setContract(localDoc);
      setPrivacyEnabled(localDoc.privacy_shield_enabled);
      runScanSequence(localDoc);
    }

    fetchDemoPresetsApi()
      .then((presets) => presets.find((preset) => preset.id === contractId) ?? null)
      .catch(() => null)
      .then((remote) => {
        // 空列表（Phase 5 前属正常）或请求失败时保留本地演示数据
        if (cancelled || !remote || remote.pages.length === 0) return;
        setContract(remote);
        setPrivacyEnabled(remote.privacy_shield_enabled);
        runScanSequence(remote);
      });

    return () => {
      cancelled = true;
      clearStageTimers();
    };
  }, [contractId, isDemoId, runScanSequence, clearStageTimers]);

  /** 分支二 / 三：?stream=1 走 SSE 实时分析；无参数直达直接拉取历史结果 */
  useEffect(() => {
    if (isDemoId) return;

    const streaming =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("stream") === "1";

    if (streaming) {
      // 先用上传时缓存的页图元数据出图，扫描线不等 OCR
      const preview = readContractPreview(contractId);
      if (preview) {
        setContract(previewContractDocument(preview));
        setPrivacyEnabled(preview.privacy_shield_enabled);
      }
      startStream(contractId);
      return () => closeStream();
    }

    let cancelled = false;
    setContract(null);
    setDestroyed(false);
    setFatalError(null);
    setStage("ocr");

    fetchContractApi(contractId)
      .then((doc) => {
        if (!cancelled) applyResult(doc);
      })
      .catch((error) => {
        if (cancelled) return;
        const apiError = toApiError(error);
        if (apiError.status === 410 || apiError.code === "CONTRACT_BURNED") {
          setDestroyed(true);
        } else {
          setFatalError({ code: apiError.code, message: apiError.message });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [contractId, isDemoId, startStream, closeStream, applyResult]);

  // 组件卸载：关闭 SSE，清理扫描定时器
  useEffect(() => {
    return () => {
      closeStream();
      clearStageTimers();
    };
  }, [closeStream, clearStageTimers]);

  const handleSelectRisk = useCallback((riskId: string) => {
    setSelectedRiskId(riskId);
    setPulseKey((k) => k + 1);
  }, []);

  /** 键盘上下切换所用的可见风险清单（与画布筛选保持一致） */
  const visibleRisks = useMemo(
    () =>
      contract
        ? contract.risks.filter((risk) => (filterOnlyHigh ? risk.level === "high" : true))
        : [],
    [contract, filterOnlyHigh]
  );

  // Keyboard shortcuts: ArrowUp / ArrowDown to cycle risks, Esc to close modals/drawer
  useEffect(() => {
    if (!contract || stage !== "done") return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNegotiationRisk(null);
        setContributeOpen(false);
        setExportOpen(false);
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (visibleRisks.length === 0) return;
        e.preventDefault();
        const curIdx = visibleRisks.findIndex((r) => r.id === selectedRiskId);
        const nextIdx =
          e.key === "ArrowDown"
            ? (curIdx + 1) % visibleRisks.length
            : (curIdx - 1 + visibleRisks.length) % visibleRisks.length;
        handleSelectRisk(visibleRisks[nextIdx].id);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [contract, stage, visibleRisks, selectedRiskId, handleSelectRisk]);

  // 阅后即焚合同已销毁（410）
  if (destroyed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page px-4">
        <div className="w-full max-w-md rounded-card border border-borderline bg-card p-7 text-center shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-risk-medium-bg">
            <Flame className="h-6 w-6 text-risk-medium" />
          </div>
          <h1 className="mt-4 text-base font-bold text-ink-primary">该合同已自动销毁</h1>
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
            该合同已开启阅后即焚并已自动销毁，原图与审查结果均未留存，无法再次查看。
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-control bg-brand-primary px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
          >
            <Home className="h-3.5 w-3.5" />
            返回首页重新上传
          </Link>
        </div>
      </div>
    );
  }

  // 历史结果加载失败（链接有误 / 数据库不可用）
  if (fatalError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page px-4">
        <div className="w-full max-w-md rounded-card border border-borderline bg-card p-7 text-center shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-risk-high-bg">
            <AlertTriangle className="h-6 w-6 text-risk-high" />
          </div>
          <h1 className="mt-4 text-base font-bold text-ink-primary">无法加载这份合同</h1>
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{fatalError.message}</p>
          <div className="mt-5 flex flex-col items-center gap-2 sm:flex-row sm:justify-center">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 rounded-control border border-borderline bg-page px-4 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:text-brand-primary"
            >
              <Home className="h-3.5 w-3.5" />
              返回首页
            </Link>
            <Link
              href="/analyze/demo-rent-01"
              className="inline-flex items-center justify-center gap-1.5 rounded-control bg-brand-primary px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-hover"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-200" />
              立即体验样例合同
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="flex h-screen items-center justify-center bg-page text-sm text-ink-secondary">
        正在加载合同工作台...
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-page">
      {/* Compact 56px Workbench Top Toolbar */}
      <header className="no-print z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-borderline bg-card/95 px-3 sm:px-5 backdrop-blur-md">
        {/* Left: Back + Document Title */}
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1 rounded-control border border-borderline bg-page px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-brand-hover/40 hover:text-brand-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">返回</span>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1
                className="truncate text-xs sm:text-sm font-bold text-ink-primary"
                title={contract.title}
              >
                {reportTitle(contract)}
              </h1>
              {contract.burn_after_read && (
                <span className="hidden md:inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  <Flame className="h-3 w-3" />
                  阅后即焚
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Center/Right: Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Privacy Shield Switch：只控制敏感信息打码显隐 */}
          <button
            type="button"
            onClick={() => setPrivacyEnabled((p) => !p)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-control border px-2.5 py-1.5 text-xs font-medium transition-all ${
              privacyEnabled
                ? "border-brand-primary/25 bg-brand-soft text-brand-primary"
                : "border-borderline bg-card text-ink-secondary hover:bg-page"
            }`}
            title="切换敏感信息磨砂打码"
            aria-label={privacyEnabled ? "关闭隐私打码" : "开启隐私打码"}
          >
            {privacyEnabled ? (
              <ShieldCheck className="h-3.5 w-3.5 text-brand-hover" />
            ) : (
              <ShieldOff className="h-3.5 w-3.5 text-ink-muted" />
            )}
            <span className="hidden md:inline">
              隐私打码：{privacyEnabled ? "开" : "关"}
            </span>
          </button>

          {/* Filter: All vs Only High */}
          <button
            type="button"
            onClick={() => setFilterOnlyHigh((f) => !f)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-control border px-2.5 py-1.5 text-xs font-medium transition-all ${
              filterOnlyHigh
                ? "border-risk-high/30 bg-risk-high-bg text-risk-high"
                : "border-borderline bg-card text-ink-secondary hover:bg-page"
            }`}
            title="切换全部条款 / 仅看高危红灯"
            aria-label="切换风险筛选"
          >
            <Filter className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">
              {filterOnlyHigh ? "视图：仅红灯" : "视图：全部"}
            </span>
          </button>

          {/* Replay Scan Animation */}
          <button
            type="button"
            onClick={() => runScanSequence(contract)}
            className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-control border border-borderline bg-card px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:bg-page hover:text-brand-primary"
            title="重放照妖镜扫描动效"
          >
            <ScanLine className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">重照</span>
          </button>

          {/* Export Report */}
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex shrink-0 items-center gap-1 rounded-control border border-borderline bg-card px-2.5 py-1.5 text-xs font-medium text-ink-primary hover:bg-page"
            aria-label="导出报告"
          >
            <FileDown className="h-3.5 w-3.5 text-ink-secondary" />
            <span className="hidden sm:inline">导出报告</span>
          </button>

          {/* Contribute to Community */}
          <button
            type="button"
            onClick={() => setContributeOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-control bg-brand-primary px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-hover"
            aria-label="贡献公益库"
          >
            <HeartHandshake className="h-3.5 w-3.5 text-emerald-200" />
            <span className="hidden sm:inline">贡献公益库</span>
          </button>
        </div>
      </header>

      {/* Main Split Workbench: Desktop 55%/45%, Mobile 45%/55% Bottom Sheet */}
      <main className="relative flex flex-1 flex-col md:flex-row overflow-hidden">
        {/* Left Pane: Contract Original Canvas (Desktop 55%) */}
        <section
          className={`relative border-b md:border-b-0 md:border-r border-borderline transition-all duration-300 md:h-full md:w-[55%] ${
            mobileSheetExpanded ? "h-[24%]" : "h-[45%]"
          }`}
        >
          <ContractCanvas
            contract={contract}
            stage={stage}
            stageText={stageText ?? undefined}
            privacyEnabled={privacyEnabled}
            filterOnlyHigh={filterOnlyHigh}
            selectedRiskId={selectedRiskId}
            pulseKey={pulseKey}
            onSelectRisk={handleSelectRisk}
          />

          {/* 落库失败时的低调提示：结果可正常查看，仅不持久化 */}
          {contract.persisted === false && stage === "done" && (
            <div className="pointer-events-none absolute bottom-[64px] left-3 z-20 rounded-full bg-white/85 px-2.5 py-1 text-[11px] text-ink-muted shadow-sm backdrop-blur-sm">
              本次结果未保存，刷新后需重新上传
            </div>
          )}
        </section>

        {/* Right Pane / Mobile Draggable Bottom Sheet (Desktop 45%) */}
        <section
          className={`relative flex flex-col bg-card transition-all duration-300 md:h-full md:w-[45%] overflow-hidden ${
            mobileSheetExpanded ? "h-[76%]" : "h-[55%]"
          }`}
        >
          {/* Mobile Bottom Sheet Handle */}
          <button
            type="button"
            onClick={() => setMobileSheetExpanded((v) => !v)}
            className="flex md:hidden w-full items-center justify-center gap-1 border-b border-borderline bg-page/80 py-1.5 text-[11px] font-medium text-ink-secondary"
          >
            {mobileSheetExpanded ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                收起解读面板
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                上拉展开解读面板
              </>
            )}
          </button>

          <div className="flex-1 overflow-hidden">
            <RiskPanel
              contract={contract}
              stage={stage}
              filterOnlyHigh={filterOnlyHigh}
              selectedRiskId={selectedRiskId}
              onSelectRisk={handleSelectRisk}
              onOpenNegotiation={(risk) => setNegotiationRisk(risk)}
              streamError={streamError}
              onRetry={() => startStream(contractId)}
            />
          </div>
        </section>
      </main>

      {/* Overlays */}
      <NegotiationDrawer
        open={!!negotiationRisk}
        risk={negotiationRisk}
        contractType={contract.contract_type}
        onClose={() => setNegotiationRisk(null)}
      />

      <ContributeModal
        open={contributeOpen}
        contract={contract}
        onClose={() => setContributeOpen(false)}
      />

      <ReportExporter
        open={exportOpen}
        contract={contract}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
