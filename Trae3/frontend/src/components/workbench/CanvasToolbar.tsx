"use client";

import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface CanvasToolbarProps {
  zoom: number;
  currentPage: number;
  totalPages: number;
  overlayVisible: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  onToggleOverlay: () => void;
}

/** 画布底部悬浮毛玻璃工具条：缩放 / 翻页 / 透视层开关 */
export function CanvasToolbar({
  zoom,
  currentPage,
  totalPages,
  overlayVisible,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onPrevPage,
  onNextPage,
  onToggleOverlay,
}: CanvasToolbarProps) {
  return (
    <div className="no-print pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-3">
      <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-borderline bg-card/90 px-2.5 py-1.5 text-xs text-ink-primary shadow-lg backdrop-blur-md">
        <button
          type="button"
          onClick={onZoomOut}
          className="rounded-full p-1.5 text-ink-secondary hover:bg-page hover:text-brand-primary"
          title="缩小"
          aria-label="缩小"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[44px] text-center font-mono text-[11px] font-semibold tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={onZoomIn}
          className="rounded-full p-1.5 text-ink-secondary hover:bg-page hover:text-brand-primary"
          title="放大"
          aria-label="放大"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onZoomReset}
          className="rounded-full p-1.5 text-ink-secondary hover:bg-page hover:text-brand-primary"
          title="重置缩放"
          aria-label="重置缩放"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-borderline" />

        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={onPrevPage}
          className="rounded-full p-1 text-ink-secondary hover:bg-page disabled:opacity-35"
          title="上一页"
          aria-label="上一页"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span className="px-1 font-mono text-[11px] tabular-nums text-ink-secondary">
          {currentPage}/{totalPages}
        </span>
        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={onNextPage}
          className="rounded-full p-1 text-ink-secondary hover:bg-page disabled:opacity-35"
          title="下一页"
          aria-label="下一页"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-borderline" />

        <button
          type="button"
          onClick={onToggleOverlay}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
            overlayVisible
              ? "bg-brand-soft text-brand-primary"
              : "text-ink-secondary hover:bg-page"
          }`}
        >
          {overlayVisible ? (
            <Eye className="h-3.5 w-3.5" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">透视层</span>
        </button>
      </div>
    </div>
  );
}
