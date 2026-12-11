"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";

interface DemoModeContextValue {
  demoMode: boolean;
  toggleDemoMode: () => void;
}

const DemoModeContext = createContext<DemoModeContextValue>({
  demoMode: false,
  toggleDemoMode: () => {},
});

export function useDemoMode() {
  return useContext(DemoModeContext);
}

export function DemoModeProvider({ children }: { children: React.ReactNode }) {
  const [demoMode, setDemoMode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const toggleDemoMode = () => {
    setDemoMode((prev) => {
      const next = !prev;
      setToast(
        next
          ? "已切换到样例合同演示：内置 3 份高危仿真合同，断网也能完整走查"
          : "已切换到实时 AI 分析：上传真实合同将调用后端排雷"
      );
      return next;
    });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        toggleDemoMode();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <DemoModeContext.Provider value={{ demoMode, toggleDemoMode }}>
      {children}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl border border-brand-primary/20 bg-brand-primary px-4 py-3 text-sm text-white shadow-lg"
          >
            <Sparkles className="h-4 w-4 text-emerald-300" />
            <span>{toast}</span>
            {demoMode && (
              <Link
                href="/analyze/demo-rent-01"
                className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-medium hover:bg-white/25"
              >
                立即体验
              </Link>
            )}
            <button
              onClick={() => setToast(null)}
              className="rounded p-0.5 text-white/70 hover:text-white"
              aria-label="关闭提示"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </DemoModeContext.Provider>
  );
}
