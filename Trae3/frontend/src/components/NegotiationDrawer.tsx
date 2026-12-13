"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, X } from "lucide-react";
import type { ContractType, NegotiationMessage, RiskItem } from "@/lib/types";
import { NEGOTIATION_OPENERS, OPPONENT_LABELS, type ToneKey } from "@/lib/ui";
import {
  simulateNegotiationApi,
  simulateNegotiationReply,
  toApiError,
  type NegotiationTurn,
} from "@/lib/api";
import { useDemoMode } from "@/components/DemoModeContext";
import { useCopyToClipboard } from "@/lib/hooks/use-copy-to-clipboard";
import { ToneScriptPanel } from "./negotiation/ToneScriptPanel";
import { NegotiationSandbox } from "./negotiation/NegotiationSandbox";

interface NegotiationDrawerProps {
  open: boolean;
  risk: RiskItem | null;
  contractType: ContractType;
  onClose: () => void;
}

/** 单场景最大演练轮次：达到上限后引导清空重演，避免无限调用大模型 */
export const MAX_NEGOTIATION_ROUNDS = 6;

/** 本地演示回复的「正在输入」节奏 */
const DEMO_REPLY_DELAY = 650;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface RetryTurn {
  text: string;
  history: NegotiationTurn[];
  demoMsgId: string;
}

/**
 * 高情商谈判反制助手抽屉（480px 滑出）。
 * 上半区为三档话术，下半区为 AI 谈判预演沙盒：
 * - 真实调用 POST /api/negotiation/simulate，按合同类型映射对手角色；
 * - 演示模式或后端不可用时自动回退本地话术，并以「演示回复」低调标注；
 * - 单轮失败保留用户发言并提供「重试本轮」，最多 MAX_NEGOTIATION_ROUNDS 轮。
 */
export function NegotiationDrawer({
  open,
  risk,
  contractType,
  onClose,
}: NegotiationDrawerProps) {
  const { demoMode } = useDemoMode();
  const [tone, setTone] = useState<ToneKey>("soft");
  const [messages, setMessages] = useState<NegotiationMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [thinking, setThinking] = useState(false);
  const [roundCount, setRoundCount] = useState(0);
  const [retryTurn, setRetryTurn] = useState<RetryTurn | null>(null);
  const turnTokenRef = useRef(0);
  const { copiedId, copy, reset } = useCopyToClipboard();

  const limitReached = roundCount >= MAX_NEGOTIATION_ROUNDS;

  const resetConversation = useCallback(() => {
    turnTokenRef.current += 1;
    setThinking(false);
    setInputValue("");
    setRoundCount(0);
    setRetryTurn(null);
    setMessages([
      { id: "intro", role: "opponent", content: NEGOTIATION_OPENERS[contractType] },
    ]);
  }, [contractType]);

  // 每次打开抽屉 / 切换条款：重置语气、复制态与对话记录
  useEffect(() => {
    if (open && risk) {
      setTone("soft");
      reset();
      resetConversation();
    }
  }, [open, risk, reset, resetConversation]);

  // 关闭抽屉：进行中的请求结果不再落地
  useEffect(() => {
    if (!open) {
      turnTokenRef.current += 1;
      setThinking(false);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      turnTokenRef.current += 1;
    };
  }, []);

  /**
   * 执行一轮对话：app 真实接口优先，失败或演示模式回退本地话术。
   * countRound=false 用于「重试本轮」，避免轮次被重复累计。
   */
  const runTurn = useCallback(
    async (params: {
      text: string;
      history: NegotiationTurn[];
      round: number;
      countRound: boolean;
    }) => {
      if (!risk) return;
      const { text, history, round, countRound } = params;
      const token = ++turnTokenRef.current;
      setThinking(true);
      setRetryTurn(null);

      const localReply = () =>
        simulateNegotiationReply({ contractType, risk, userMessage: text, round });

      if (demoMode) {
        await wait(DEMO_REPLY_DELAY);
        if (token !== turnTokenRef.current) return;
        const reply = localReply();
        setMessages((prev) => [
          ...prev,
          {
            id: `o-${Date.now()}`,
            role: "opponent",
            content: reply.content,
            tip: reply.tip,
            suggested_reply: reply.suggested_reply,
            source: "demo",
            notice: "当前处于样例演示模式，本轮未调用真实 AI",
          },
        ]);
        if (countRound) setRoundCount((prev) => prev + 1);
        setThinking(false);
        return;
      }

      try {
        const reply = await simulateNegotiationApi({ contractType, risk, history });
        if (token !== turnTokenRef.current) return;

        if (reply.fallback) {
          // 后端明确告知本轮是模板降级，同样标注「演示回复」并提供重试
          const demoMsgId = `o-${Date.now()}`;
          setMessages((prev) => [
            ...prev,
            {
              id: demoMsgId,
              role: "opponent",
              content: reply.opponent_reply,
              tip: reply.coach_tip,
              suggested_reply: reply.suggested_reply,
              source: "demo",
              notice: "AI 服务暂时不可用，本轮为模板降级回复",
            },
          ]);
          setRetryTurn({ text, history, demoMsgId });
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: `o-${Date.now()}`,
              role: "opponent",
              content: reply.opponent_reply,
              tip: reply.coach_tip,
              suggested_reply: reply.suggested_reply,
              source: "ai",
            },
          ]);
        }
        if (countRound) setRoundCount((prev) => prev + 1);
      } catch (error) {
        if (token !== turnTokenRef.current) return;
        const apiError = toApiError(error);
        const reply = localReply();
        const demoMsgId = `o-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          {
            id: demoMsgId,
            role: "opponent",
            content: reply.content,
            tip: reply.tip,
            suggested_reply: reply.suggested_reply,
            source: "demo",
            notice: apiError.message,
          },
        ]);
        setRetryTurn({ text, history, demoMsgId });
        if (countRound) setRoundCount((prev) => prev + 1);
      } finally {
        if (token === turnTokenRef.current) setThinking(false);
      }
    },
    [contractType, demoMode, risk]
  );

  const sendMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !risk || thinking || limitReached) return;

      // 历史对话必须包含用户刚发出的这条消息，后端据此逐条回应具体条件
      const history: NegotiationTurn[] = [
        ...messages.map(({ role, content }) => ({ role, content })),
        { role: "user", content: trimmed },
      ];
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: "user", content: trimmed },
      ]);
      setInputValue("");
      void runTurn({
        text: trimmed,
        history,
        round: history.filter((turn) => turn.role === "user").length,
        countRound: true,
      });
    },
    [limitReached, messages, risk, runTurn, thinking]
  );

  /** 重试本轮：移除演示回复，用同一段用户发言重新请求真实 AI */
  const retryLastTurn = useCallback(() => {
    if (!retryTurn || thinking) return;
    const { text, history, demoMsgId } = retryTurn;
    setMessages((prev) => prev.filter((message) => message.id !== demoMsgId));
    setRetryTurn(null);
    void runTurn({
      text,
      history,
      round: history.filter((turn) => turn.role === "user").length,
      countRound: false,
    });
  }, [retryTurn, thinking, runTurn]);

  /** 一键把建议回复填进输入框，用户可自行修改后再发送 */
  const handleUseSuggestion = useCallback((text: string) => {
    setInputValue(text);
  }, []);

  if (!risk) return null;

  const activeScript = risk.negotiation_scripts[tone];

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* 遮罩 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="no-print fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]"
          />

          {/* 480px 滑出抽屉 */}
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="no-print fixed inset-y-0 right-0 z-50 flex w-full max-w-[480px] flex-col border-l border-borderline bg-card shadow-drawer"
          >
            {/* 头部 */}
            <div className="flex items-center justify-between gap-2 border-b border-borderline px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-primary">
                    <Sparkles className="h-3.5 w-3.5" />
                  </span>
                  <h2 className="truncate text-base font-bold text-ink-primary">
                    高情商谈判反制助手
                  </h2>
                </div>
                <p className="mt-0.5 truncate text-xs text-ink-secondary">
                  针对条款：{risk.category_tag}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="shrink-0 rounded-lg p-1.5 text-ink-muted hover:bg-page hover:text-ink-primary"
                aria-label="关闭谈判抽屉"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* 主体 */}
            <div className="flex flex-1 flex-col overflow-y-auto">
              <ToneScriptPanel
                script={activeScript}
                tone={tone}
                copied={copiedId === "script"}
                onToneChange={setTone}
                onCopy={() => void copy("script", activeScript)}
                onTrySend={sendMessage}
              />

              <NegotiationSandbox
                messages={messages}
                thinking={thinking}
                opponentLabel={OPPONENT_LABELS[contractType]}
                inputValue={inputValue}
                roundCount={roundCount}
                maxRounds={MAX_NEGOTIATION_ROUNDS}
                retryMsgId={retryTurn?.demoMsgId ?? null}
                onInputChange={setInputValue}
                onSend={sendMessage}
                onRetry={retryLastTurn}
                onUseSuggestion={handleUseSuggestion}
                onReset={resetConversation}
              />
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
