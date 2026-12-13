"use client";

import React, { useEffect, useRef } from "react";
import { Bot, Lightbulb, RotateCcw, Send, UserRound } from "lucide-react";
import type { NegotiationMessage } from "@/lib/types";

interface NegotiationSandboxProps {
  messages: NegotiationMessage[];
  thinking: boolean;
  opponentLabel: string;
  inputValue: string;
  roundCount: number;
  maxRounds: number;
  /** 需要展示「重试本轮」的演示回复消息 ID */
  retryMsgId: string | null;
  onInputChange: (value: string) => void;
  onSend: (text: string) => void;
  onRetry: () => void;
  onUseSuggestion: (text: string) => void;
  onReset: () => void;
}

/** AI 谈判预演沙盒：仿微信对话流 + 破局点评 */
export function NegotiationSandbox({
  messages,
  thinking,
  opponentLabel,
  inputValue,
  roundCount,
  maxRounds,
  retryMsgId,
  onInputChange,
  onSend,
  onRetry,
  onUseSuggestion,
  onReset,
}: NegotiationSandboxProps) {
  const chatEndRef = useRef<HTMLDivElement>(null);
  const limitReached = roundCount >= maxRounds;

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, thinking]);

  return (
    <div className="flex flex-1 flex-col p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink-primary">
          二、AI 谈判预演沙盒（先演练再实战）
        </span>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-medium text-brand-primary">
            {opponentLabel}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-ink-muted">
            {roundCount}/{maxRounds} 轮
          </span>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-full border border-borderline px-2 py-0.5 text-[11px] font-medium text-ink-secondary hover:border-brand-primary/40 hover:text-brand-primary"
          >
            <RotateCcw className="h-3 w-3" />
            清空重演
          </button>
        </div>
      </div>

      {/* 对话流 */}
      <div className="min-h-[220px] flex-1 space-y-3 rounded-2xl border border-borderline bg-page/60 p-3.5">
        {messages.map((message) => (
          <div key={message.id} className="space-y-2">
            <div
              className={`flex items-start gap-2 ${
                message.role === "user" ? "flex-row-reverse" : ""
              }`}
            >
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                  message.role === "user"
                    ? "bg-brand-primary text-white"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {message.role === "user" ? (
                  <UserRound className="h-3.5 w-3.5" />
                ) : (
                  <Bot className="h-3.5 w-3.5" />
                )}
              </div>
              <div
                className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                  message.role === "user"
                    ? "rounded-tr-sm bg-brand-primary text-white"
                    : "rounded-tl-sm border border-borderline bg-card text-ink-primary"
                }`}
              >
                {message.content}
              </div>
            </div>

            {/* 演示回复标注：绝不冒充真实 AI */}
            {message.source === "demo" && (
              <div className="ml-9 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                <span className="shrink-0 rounded-full border border-borderline bg-page px-2 py-0.5">
                  演示回复
                </span>
                {message.notice && (
                  <span className="min-w-0 flex-1 leading-relaxed">{message.notice}</span>
                )}
                {retryMsgId === message.id && (
                  <button
                    type="button"
                    onClick={onRetry}
                    disabled={thinking}
                    className="shrink-0 font-semibold text-brand-primary hover:underline disabled:opacity-50"
                  >
                    重试本轮
                  </button>
                )}
              </div>
            )}

            {/* 破局点评 */}
            {message.tip && (
              <div className="ml-9 rounded-xl border border-amber-200 bg-amber-50/80 p-2.5 text-[11.5px] leading-relaxed text-amber-900">
                <div className="flex items-center gap-1 font-semibold text-amber-800">
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>教练提示</span>
                </div>
                <p className="mt-1">{message.tip}</p>
                {message.suggested_reply && (
                  <button
                    type="button"
                    onClick={() => onUseSuggestion(message.suggested_reply!)}
                    className="mt-2 inline-flex items-center gap-1 rounded-full bg-brand-primary px-2.5 py-1 text-[11px] font-medium text-white hover:bg-brand-hover"
                  >
                    填入输入框 →
                  </button>
                )}
              </div>
            )}
          </div>
        ))}

        {thinking && (
          <div className="flex items-center gap-2 pl-9 text-xs text-ink-muted">
            <span className="h-2 w-2 animate-bounce rounded-full bg-brand-hover" />
            <span>对方正在输入...</span>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {limitReached && (
        <div className="mt-3 rounded-xl border border-brand-primary/20 bg-brand-soft/50 p-3 text-[11.5px] leading-relaxed text-ink-secondary">
          本场景已演练 {maxRounds} 轮，建议先复制上方建议话术去实战；想换个思路再练，点击「清空重演」即可重新开始。
        </div>
      )}

      {/* 自定义回复输入 */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend(inputValue);
        }}
        className="mt-3 flex items-center gap-2"
      >
        <input
          type="text"
          value={inputValue}
          onChange={(e) => onInputChange(e.target.value)}
          disabled={limitReached}
          placeholder={
            limitReached
              ? "本轮演练已达上限，点击「清空重演」再练一轮"
              : "输入你想说的话，测试对方会怎么回复..."
          }
          className="min-w-0 flex-1 rounded-control border border-borderline bg-card px-3.5 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:border-brand-primary focus:outline-none disabled:bg-page disabled:text-ink-muted"
        />
        <button
          type="submit"
          disabled={!inputValue.trim() || thinking || limitReached}
          className="inline-flex shrink-0 items-center gap-1 rounded-control bg-brand-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" />
          发送
        </button>
      </form>
    </div>
  );
}
