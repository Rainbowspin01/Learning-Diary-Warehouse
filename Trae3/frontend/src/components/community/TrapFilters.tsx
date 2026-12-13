"use client";

import React from "react";
import { Search } from "lucide-react";
import type { ContractType } from "@/lib/types";

export type TypeFilter = "all" | ContractType;

const FILTER_TABS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "全部场景" },
  { value: "rent", label: "租房合同" },
  { value: "labor", label: "求职与实习" },
  { value: "gig", label: "灵活零工" },
  { value: "consume", label: "预付消费" },
];

interface TrapFiltersProps {
  activeType: TypeFilter;
  cities: string[];
  cityFilter: string;
  query: string;
  onTypeChange: (type: TypeFilter) => void;
  onCityChange: (city: string) => void;
  onQueryChange: (query: string) => void;
}

/** 公益库筛选栏：行业胶囊 + 城市下拉 + 关键词检索 */
export function TrapFilters({
  activeType,
  cities,
  cityFilter,
  query,
  onTypeChange,
  onCityChange,
  onQueryChange,
}: TrapFiltersProps) {
  return (
    <section className="mt-6 flex flex-col justify-between gap-3 rounded-card border border-borderline bg-card p-4 shadow-card md:flex-row md:items-center">
      <div className="flex flex-wrap items-center gap-1.5">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            aria-pressed={activeType === tab.value}
            onClick={() => onTypeChange(tab.value)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeType === tab.value
                ? "bg-brand-primary text-white"
                : "bg-page text-ink-secondary hover:bg-brand-soft hover:text-brand-primary"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={cityFilter}
          onChange={(e) => onCityChange(e.target.value)}
          aria-label="按城市筛选"
          className="rounded-control border border-borderline bg-page px-3 py-1.5 text-xs text-ink-primary focus:border-brand-primary focus:outline-none"
        >
          {cities.map((city) => (
            <option key={city} value={city}>
              {city === "all" ? "全部城市" : city}
            </option>
          ))}
        </select>

        <div className="relative min-w-0 flex-1 sm:w-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="搜押金、培训贷、个体户..."
            aria-label="搜索避坑条款"
            className="w-full rounded-control border border-borderline bg-page py-1.5 pl-8 pr-3 text-xs text-ink-primary placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
          />
        </div>
      </div>
    </section>
  );
}
