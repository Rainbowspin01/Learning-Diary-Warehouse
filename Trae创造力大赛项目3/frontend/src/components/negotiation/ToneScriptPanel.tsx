"use client";

import React from "react";
import { Check, Copy, Send } from "lucide-react";
import { TONE_OPTIONS, type ToneKey } from "@/lib/ui";

interface ToneScriptPanelProps {
  script: string;
  tone: ToneKey;
  copied: boolean;
  onToneChange: (tone: ToneKey) => void;
  onCopy: () => void;
  onTrySend: (text: string) => void;
}

/** 三档语气微信话术：分段控制器 + 对话气泡 + 一键复制 */
export function ToneScriptPanel({
  script,
  tone,
  copied,
  onToneChange,
  onCopy,
  onTrySend,
}: ToneScriptPanelProps) {
  return (
    <div className="border-b border-borderline bg-page/55 p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-ink-primary">
          一、三档微信谈判话术（直接复制发送）
        </span>
        <span className="text-[11px] text-ink-muted">
          {TONE_OPTIONS.find((option) => option.key === tone)?.desc}
        </span>
      </div>

      {/* 语气分段控制器 */}
      <div className="mt-2.5 grid grid-cols-3 rounded-control border border-borderline bg-card p-1">
        {TONE_OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={tone === option.key}
            onClick={() => onToneChange(option.key)}
            className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
              tone === option.key
                ? "bg-brand-primary text-white shadow-sm"
                : "text-ink-secondary hover:text-brand-primary"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {/* 微信气泡 */}
      <div className="mt-3 rounded-2xl rounded-tr-sm border border-brand-primary/15 bg-[#E9F5EE] p-4 text-[13.5px] leading-relaxed text-ink-primary shadow-sm">
        <p>{script}</p>
        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onTrySend(script)}
            className="inline-flex items-center gap-1 rounded-lg border border-brand-primary/20 bg-white px-2.5 py-1 text-xs font-medium text-brand-primary hover:bg-brand-soft"
          >
            <Send className="h-3 w-3" />
            发给模拟对手试试
          </button>
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex items-center gap-1 rounded-lg bg-brand-primary px-3 py-1 text-xs font-medium text-white hover:bg-brand-hover"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                已复制 ✓
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                一键复制
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
