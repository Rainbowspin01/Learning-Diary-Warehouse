"use client";

import React from "react";
import { motion } from "framer-motion";

/** 微交互 #1：照妖镜翡翠绿激光扫描光束 */
export function ScanBeam() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="pointer-events-none absolute inset-0 z-20 bg-brand-primary/[0.04]"
    >
      <div
        className="animate-scan-beam absolute inset-x-0 h-16"
        style={{
          background:
            "linear-gradient(180deg, rgba(45,106,79,0) 0%, rgba(16,185,129,0.22) 65%, rgba(16,185,129,0.85) 100%)",
          boxShadow: "0 4px 20px rgba(16, 185, 129, 0.55)",
        }}
      />
    </motion.div>
  );
}
