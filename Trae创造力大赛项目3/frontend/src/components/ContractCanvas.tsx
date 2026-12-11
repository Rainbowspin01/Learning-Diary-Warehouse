"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ScanLine } from "lucide-react";
import type { AnalyzeStage, ContractDocument } from "@/lib/types";
import { ANALYZE_STAGE_LABELS } from "@/lib/ui";
import { ScanBeam } from "./workbench/ScanBeam";
import { PrivacyMaskLayer } from "./workbench/PrivacyMaskLayer";
import { RiskHighlightLayer } from "./workbench/RiskHighlightLayer";
import { CanvasToolbar } from "./workbench/CanvasToolbar";

interface ContractCanvasProps {
  contract: ContractDocument;
  stage: AnalyzeStage;
  /** SSE stage 事件推送的实时文案；缺省回退到本地四阶段标签 */
  stageText?: string;
  privacyEnabled: boolean;
  filterOnlyHigh: boolean;
  selectedRiskId: string | null;
  pulseKey: number;
  onSelectRisk: (riskId: string) => void;
}

const MIN_ZOOM = 0.7;
const MAX_ZOOM = 1.6;
const ZOOM_STEP = 0.15;

/**
 * 左侧合同原件透视画布。
 * 负责原图渲染、扫描动效、隐私遮罩层、风险高亮层与底部工具条的组合，
 * 具体绘制逻辑已拆分至 workbench/ 下的独立子组件。
 */
export function ContractCanvas({
  contract,
  stage,
  stageText,
  privacyEnabled,
  filterOnlyHigh,
  selectedRiskId,
  pulseKey,
  onSelectRisk,
}: ContractCanvasProps) {
  const [zoom, setZoom] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [showOverlay, setShowOverlay] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const highlightRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const totalPages = Math.max(1, contract.pages.length);
  const pageData = contract.pages[currentPage - 1] ?? contract.pages[0];
  const isScanning = stage !== "done";

  const visibleRisks = useMemo(
    () => contract.risks.filter((risk) => (filterOnlyHigh ? risk.level === "high" : true)),
    [contract.risks, filterOnlyHigh]
  );

  const pageMasks = useMemo(
    () => contract.mask_bboxes.filter((mask) => mask.page === currentPage),
    [contract.mask_bboxes, currentPage]
  );

  // 右侧卡片被点击后，左侧平滑滚动到对应高亮框并居中
  useEffect(() => {
    if (!selectedRiskId || isScanning) return;
    const targetRisk = contract.risks.find((risk) => risk.id === selectedRiskId);
    if (!targetRisk?.bboxes[0]) return;

    const targetPage = targetRisk.bboxes[0].page;
    if (targetPage !== currentPage) {
      setCurrentPage(targetPage);
    }
    highlightRefs.current[selectedRiskId]?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [selectedRiskId, pulseKey, isScanning, contract.risks, currentPage]);

  const zoomIn = useCallback(
    () => setZoom((value) => Math.min(MAX_ZOOM, +(value + ZOOM_STEP).toFixed(2))),
    []
  );
  const zoomOut = useCallback(
    () => setZoom((value) => Math.max(MIN_ZOOM, +(value - ZOOM_STEP).toFixed(2))),
    []
  );
  const zoomReset = useCallback(() => setZoom(1), []);
  const prevPage = useCallback(() => setCurrentPage((page) => Math.max(1, page - 1)), []);
  const nextPage = useCallback(
    () => setCurrentPage((page) => Math.min(totalPages, page + 1)),
    [totalPages]
  );
  const toggleOverlay = useCallback(() => setShowOverlay((visible) => !visible), []);

  return (
    <div className="relative flex h-full flex-col bg-[#ECECE6]/70">
      {/* 扫描阶段进度药丸 */}
      <AnimatePresence>
        {isScanning && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-brand-hover/30 bg-brand-primary/95 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-md"
            role="status"
            aria-live="polite"
          >
            <ScanLine className="h-4 w-4 animate-pulse text-emerald-300" />
            <span>{stageText || ANALYZE_STAGE_LABELS[stage]}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 可滚动的合同视口 */}
      <div ref={containerRef} className="flex-1 overflow-auto px-4 pb-24 pt-6 sm:px-8">
        <div
          className="relative mx-auto transition-all duration-200 ease-out"
          style={{
            width: `${Math.round(620 * zoom)}px`,
            maxWidth: zoom <= 1 ? "100%" : "none",
          }}
        >
          <div className="relative w-full overflow-hidden rounded-xl border border-black/10 bg-white shadow-[0_8px_30px_rgba(17,24,39,0.09)]">
            {/* 合同页图：显式宽高避免图片加载完成前的布局抖动 */}
            <img
              src={pageData.image_url}
              alt={`${contract.title} 第 ${currentPage} 页`}
              width={pageData.width}
              height={pageData.height}
              decoding="async"
              className="block h-auto w-full select-none"
              draggable={false}
            />

            {/* 扫描光束 */}
            <AnimatePresence>{isScanning && <ScanBeam />}</AnimatePresence>

            {/* 隐私盾磨砂遮罩 */}
            <PrivacyMaskLayer masks={pageMasks} enabled={privacyEnabled} />

            {/* 红/黄/绿荧光高亮层 */}
            {!isScanning && showOverlay && (
              <RiskHighlightLayer
                risks={visibleRisks}
                currentPage={currentPage}
                selectedRiskId={selectedRiskId}
                pulseKey={pulseKey}
                onSelectRisk={onSelectRisk}
                highlightRefs={highlightRefs}
              />
            )}
          </div>
        </div>
      </div>

      <CanvasToolbar
        zoom={zoom}
        currentPage={currentPage}
        totalPages={totalPages}
        overlayVisible={showOverlay}
        onZoomIn={zoomIn}
        onZoomOut={zoomOut}
        onZoomReset={zoomReset}
        onPrevPage={prevPage}
        onNextPage={nextPage}
        onToggleOverlay={toggleOverlay}
      />
    </div>
  );
}
