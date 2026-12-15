"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ScanLine } from "lucide-react";
import type { AnalyzeStage, ContractDocument } from "@/lib/types";
import { ANALYZE_STAGE_LABELS, getFriendlyContractTitle } from "@/lib/ui";
import { ScanBeam } from "./workbench/ScanBeam";
import { PrivacyMaskLayer } from "./workbench/PrivacyMaskLayer";
import { RiskHighlightLayer } from "./workbench/RiskHighlightLayer";
import { RiskBadgeRail } from "./workbench/RiskBadgeRail";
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

/** 100% 缩放时画布总宽：约 620px 页图 + 右侧徽标轨道预留 */
const FRAME_WIDTH = 760;

/**
 * 左侧合同原件透视画布。
 * 负责原图渲染、扫描动效、隐私遮罩层、风险高亮层与底部工具条的组合，
 * 具体绘制逻辑已拆分至 workbench/ 下的独立子组件。
 *
 * 版式约定：白纸卡片内留出内边距，页图完整 contain 不裁切；
 * 风险徽标不画在正文上，而是排在页图右侧的独立轨道（RiskBadgeRail），
 * 避免压住「第X条」章节标题，也避免同行多条风险时徽标互相遮挡。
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
  const [imageReady, setImageReady] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const highlightRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const totalPages = Math.max(1, contract.pages.length);
  const pageData = contract.pages[currentPage - 1] ?? contract.pages[0];
  const isScanning = stage !== "done";
  const friendlyTitle = getFriendlyContractTitle(contract);

  const visibleRisks = useMemo(
    () => contract.risks.filter((risk) => (filterOnlyHigh ? risk.level === "high" : true)),
    [contract.risks, filterOnlyHigh]
  );

  const pageMasks = useMemo(
    () => contract.mask_bboxes.filter((mask) => mask.page === currentPage),
    [contract.mask_bboxes, currentPage]
  );

  // 页图切换时先隐藏高亮/打码层，等图片真正就绪再一起浮现，避免白底上先出现浮框
  useEffect(() => {
    const el = imageRef.current;
    setImageReady(Boolean(el && el.complete && el.naturalWidth > 0));
  }, [pageData?.image_url]);

  // 右侧卡片被点击后，左侧平滑滚动到对应高亮框并居中
  useEffect(() => {
    if (!selectedRiskId || isScanning || !imageReady) return;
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
  }, [selectedRiskId, pulseKey, isScanning, imageReady, contract.risks, currentPage]);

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
            width: `${Math.round(FRAME_WIDTH * zoom)}px`,
            maxWidth: zoom <= 1 ? "100%" : "none",
          }}
        >
          {/* 右侧预留徽标轨道宽度，徽标永远不会压到合同正文 */}
          <div className="pr-[100px] sm:pr-[124px]">
            <div className="relative rounded-xl border border-black/10 bg-white p-2 shadow-[0_8px_30px_rgba(17,24,39,0.09)] sm:p-3">
              {/* 页图舞台：高亮 / 打码 / 徽标全部以它为坐标基准 */}
              <div className="relative overflow-visible">
                <img
                  ref={imageRef}
                  src={pageData.image_url}
                  alt={`${friendlyTitle} 第 ${currentPage} 页`}
                  width={pageData.width}
                  height={pageData.height}
                  decoding="async"
                  onLoad={() => setImageReady(true)}
                  className="block h-auto w-full max-w-full select-none object-contain rounded-lg"
                  draggable={false}
                />

                {/* 页图未就绪时的骨架：先占位，不显示任何高亮/打码浮框 */}
                <AnimatePresence>
                  {!imageReady && (
                    <motion.div
                      initial={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.22 }}
                      className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 rounded-lg bg-white"
                      role="status"
                      aria-live="polite"
                    >
                      <span className="h-6 w-6 animate-spin rounded-full border-2 border-brand-hover/25 border-t-brand-hover" />
                      <span className="text-[11px] text-ink-muted">合同原件加载中…</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* 扫描光束 */}
                <AnimatePresence>{isScanning && imageReady && <ScanBeam />}</AnimatePresence>

                {imageReady && (
                  <>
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

                    {/* 风险徽标轨道：位于页图右侧空白区，不遮挡任何正文 */}
                    {!isScanning && showOverlay && visibleRisks.length > 0 && (
                      <div className="absolute left-full top-0 ml-2 h-full w-[92px] sm:ml-3 sm:w-[112px]">
                        <RiskBadgeRail
                          risks={visibleRisks}
                          currentPage={currentPage}
                          selectedRiskId={selectedRiskId}
                          onSelectRisk={onSelectRisk}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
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
