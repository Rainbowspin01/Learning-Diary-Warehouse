"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  UploadCloud,
  ShieldCheck,
  Flame,
  Sparkles,
  FileText,
  Home,
  Briefcase,
  Bike,
  ArrowRight,
  Loader2,
  HeartHandshake,
} from "lucide-react";
import { motion } from "framer-motion";
import { ContractUploadType } from "@/lib/types";
import {
  DEMO_PRESET_LIST,
  saveContractPreview,
  toApiError,
  uploadContractApi,
} from "@/lib/api";

const SCENE_OPTIONS: {
  value: ContractUploadType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: "auto", label: "AI 自动识别", icon: Sparkles },
  { value: "rent", label: "租房合同", icon: Home },
  { value: "labor", label: "求职与实习", icon: Briefcase },
  { value: "gig", label: "灵活零工", icon: Bike },
];

/** 上传前置校验：与后端支持的格式、大小上限保持一致 */
const ACCEPTED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const ACCEPTED_EXTENSIONS = /\.(jpe?g|png|webp|pdf)$/i;
const MAX_FILE_SIZE_MB = 20;

export function UploadCard() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedType, setSelectedType] = useState<ContractUploadType>("auto");
  const [privacyShield, setPrivacyShield] = useState(true);
  const [burnAfterRead, setBurnAfterRead] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const demoPresets = DEMO_PRESET_LIST;

  const goToSample = () => {
    router.push(`/analyze/${demoPresets[0]?.id ?? "demo-rent-01"}`);
  };

  const handleFile = async (file: File) => {
    if (isUploading) return;
    setErrorMsg(null);

    // 1) 类型与大小前置校验：不合法直接在卡片内提示，不发请求
    const typeAccepted =
      ACCEPTED_MIME_TYPES.includes(file.type) || ACCEPTED_EXTENSIONS.test(file.name);
    if (!typeAccepted) {
      setErrorMsg("仅支持 JPG / PNG / WebP 图片或 PDF 合同文件，请重新选择");
      return;
    }
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      const sizeMb = (file.size / 1024 / 1024).toFixed(1);
      setErrorMsg(`文件大小约 ${sizeMb}MB，超过 ${MAX_FILE_SIZE_MB}MB 上限，请压缩后重新上传`);
      return;
    }

    setIsUploading(true);
    try {
      const uploaded = await uploadContractApi({
        file,
        contractType: selectedType,
        privacyShield,
        burnAfterRead,
      });
      // 暂存首帧页图元数据，工作台进入后立刻出图并启动扫描线
      saveContractPreview(uploaded);
      router.push(`/analyze/${uploaded.contract_id}?stream=1`);
    } catch (error) {
      // 413 / 422 / 后端未启动：透传后端中文原因，并提供样例入口
      setErrorMsg(toApiError(error).message);
      setIsUploading(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  return (
    <div className="w-full max-w-3xl mx-auto">
      <div className="rounded-card border border-borderline bg-card p-5 sm:p-7 shadow-card">
        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onClick={() => !isUploading && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          aria-busy={isUploading}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-9 sm:py-11 text-center transition-all ${
            isDragging
              ? "border-brand-primary bg-brand-soft/70 scale-[1.01]"
              : "border-brand-hover/55 bg-page/60 hover:border-brand-primary hover:bg-brand-soft/35"
          } ${isUploading ? "cursor-wait opacity-95" : ""}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
              // 允许重复选择同一文件
              e.target.value = "";
            }}
          />

          <motion.div
            animate={isDragging ? { y: -4, scale: 1.06 } : { y: 0, scale: 1 }}
            className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-primary text-white shadow-md transition-transform group-hover:scale-105"
          >
            {isUploading ? (
              <Loader2 className="h-7 w-7 animate-spin" />
            ) : (
              <UploadCloud className="h-7 w-7" />
            )}
          </motion.div>

          <p className="text-base sm:text-lg font-semibold text-ink-primary">
            {isUploading
              ? "正在上传并生成合同页图，请稍候..."
              : "拖拽合同照片 / PDF 到此处，或点击上传"}
          </p>
          <p className="mt-1.5 text-xs sm:text-sm text-ink-secondary">
            支持手机拍照歪斜图（JPG / PNG / WebP）与多页 PDF（≤ 10 页），单个文件 ≤ 20MB
          </p>

          {isUploading && (
            <div className="mt-3 h-1 w-40 overflow-hidden rounded-full bg-brand-soft">
              <motion.div
                className="h-full w-1/3 rounded-full bg-brand-primary"
                animate={{ x: ["-100%", "300%"] }}
                transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
              />
            </div>
          )}

          {errorMsg && !isUploading && (
            <div className="mt-3 flex flex-col items-center gap-2">
              <p className="rounded-lg bg-risk-high-bg px-3 py-1.5 text-xs font-medium text-risk-high">
                {errorMsg}
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToSample();
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand-primary/25 bg-card px-3 py-1.5 text-xs font-semibold text-brand-primary transition-colors hover:bg-brand-soft"
              >
                <HeartHandshake className="h-3.5 w-3.5" />
                立即体验样例合同
              </button>
            </div>
          )}
        </div>

        {/* Scene Capsules & Privacy Controls */}
        <div className="mt-5 flex flex-col gap-4 border-b border-borderline pb-5">
          {/* 4 contract type capsules */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-secondary">
              合同场景快选：
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {SCENE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = selectedType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSelectedType(opt.value)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs sm:text-[13px] font-medium transition-all ${
                      active
                        ? "bg-brand-primary text-white shadow-sm"
                        : "border border-borderline bg-page text-ink-secondary hover:border-brand-hover/50 hover:text-brand-primary"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Privacy Shield & Burn after read toggles */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-soft/65 px-4 py-3 border border-brand-primary/10">
            <label className="flex cursor-pointer items-center gap-2.5 select-none">
              <div className="relative flex items-center">
                <input
                  type="checkbox"
                  checked={privacyShield}
                  onChange={(e) => setPrivacyShield(e.target.checked)}
                  className="peer sr-only"
                />
                <div className="h-5 w-9 rounded-full bg-gray-300 transition-colors peer-checked:bg-brand-primary" />
                <div className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
              </div>
              <ShieldCheck className="h-4 w-4 text-brand-primary" />
              <div className="text-left">
                <span className="text-xs sm:text-sm font-semibold text-brand-primary">
                  隐私盾自动打码
                </span>
                <span className="ml-1.5 hidden sm:inline text-xs text-ink-secondary">
                  自动遮蔽姓名、手机号、身份证与门牌号
                </span>
              </div>
            </label>

            <label className="flex cursor-pointer items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={burnAfterRead}
                onChange={(e) => setBurnAfterRead(e.target.checked)}
                className="h-4 w-4 rounded border-borderline accent-brand-primary"
              />
              <Flame className="h-3.5 w-3.5 text-risk-medium" />
              <span className="text-xs font-medium text-ink-secondary">
                阅后即焚（原图不落盘）
              </span>
            </label>
          </div>
        </div>

        {/* 3 One-click Demo Presets */}
        <div className="mt-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <FileText className="h-3.5 w-3.5 text-brand-hover" />
              手头暂无合同？一键试照 3 份高危样例合同：
            </span>
            <span className="hidden sm:inline font-mono text-[11px] text-ink-muted">
              Ctrl + Shift + D 切换演示模式
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {demoPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => router.push(`/analyze/${preset.id}`)}
                className="group flex flex-col justify-between rounded-xl border border-borderline bg-page/70 p-3 text-left transition-all hover:border-brand-hover hover:bg-brand-soft/50 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center rounded-full bg-risk-high-bg px-2 py-0.5 font-mono text-[11px] font-semibold text-risk-high tabular-nums">
                      ⛔ {preset.safety_score}分
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-primary" />
                  </div>
                  <p className="mt-2 text-[13px] font-semibold text-ink-primary line-clamp-1">
                    {preset.title.replace(/[《》]/g, "")}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary line-clamp-2">
                    {preset.subtitle}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
