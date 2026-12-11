"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShieldCheck,
  Search,
  Sparkles,
  BookOpen,
  Users,
  ScanLine,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "合同排雷", icon: ScanLine },
  { href: "/community", label: "公益避坑库", icon: Users },
  { href: "/wiki", label: "普法百科", icon: BookOpen },
];

export function Navbar() {
  const pathname = usePathname();

  // Workbench page renders its own compact 56px top toolbar per UI Design Doc
  if (pathname?.startsWith("/analyze/")) {
    return null;
  }

  return (
    <header className="no-print sticky top-0 z-40 h-16 border-b border-borderline/80 bg-page/80 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Left: Brand Logo */}
        <Link href="/" className="group flex items-center gap-2.5">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-brand-primary text-white shadow-sm transition-transform group-hover:scale-105">
            <ShieldCheck className="h-5 w-5" />
            <Search className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-brand-hover p-0.5 text-emerald-100" />
          </div>
          <div className="flex flex-col">
            <span className="text-[17px] font-bold tracking-tight text-brand-primary leading-tight">
              合同照妖镜
            </span>
            <span className="font-mono text-[10px] tracking-wider text-ink-muted">
              CONTRACTLENS
            </span>
          </div>
        </Link>

        {/* Center: Navigation Links */}
        <nav className="hidden md:flex items-center gap-1 rounded-full border border-borderline bg-card/90 p-1 shadow-sm">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-all ${
                  active
                    ? "bg-brand-primary text-white shadow-sm"
                    : "text-ink-secondary hover:bg-brand-soft/70 hover:text-brand-primary"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Privacy Shield Status + Demo Contract Entry */}
        <div className="flex items-center gap-2.5">
          <span
            title="上传前自动遮蔽姓名、手机号、身份证与门牌号"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-brand-primary/20 bg-brand-soft px-3 py-1 text-xs font-medium text-brand-primary"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-brand-hover" />
            <span>隐私盾保护中</span>
          </span>

          <Link
            href="/analyze/demo-rent-01"
            className="inline-flex items-center gap-1.5 rounded-control bg-brand-primary px-3.5 py-2 text-xs sm:text-sm font-medium text-white shadow-sm transition-all hover:bg-brand-hover active:scale-[0.98]"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-200" />
            <span>体验演示合同</span>
          </Link>
        </div>
      </div>

      {/* Mobile bottom quick nav bar */}
      <div className="flex md:hidden items-center justify-around border-t border-borderline bg-card/95 py-1.5 px-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${
                active
                  ? "bg-brand-soft text-brand-primary"
                  : "text-ink-secondary"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </header>
  );
}
