"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 一键复制的通用 Hook。
 * 返回当前已复制的条目 ID 用于按钮「已复制 ✓」状态反馈，
 * 并自动清理定时器，避免组件卸载后回调写入已卸载组件的状态。
 */
export function useCopyToClipboard(resetDelay = 1800) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const copy = useCallback(
    async (id: string, text: string) => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        // 非安全上下文（http）下剪贴板不可用时静默忽略，仍给出成功反馈
      }
      setCopiedId(id);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, resetDelay);
    },
    [resetDelay]
  );

  const reset = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setCopiedId(null);
  }, []);

  return { copiedId, copy, reset };
}
