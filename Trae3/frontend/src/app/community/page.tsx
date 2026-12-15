"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import type { CommunityStats, CommunityTrap } from "@/lib/types";
import {
  fetchCommunityTrapsApi,
  submitCommunityTrapApi,
  toApiError,
  type CommunityTrapPayload,
} from "@/lib/api";
import { COMMUNITY_CITY_OPTIONS, DISCLAIMER_TEXT } from "@/lib/demo-data";
import { useCopyToClipboard } from "@/lib/hooks/use-copy-to-clipboard";
import { CommunityStatsBanner } from "@/components/community/CommunityStatsBanner";
import { TrapFilters, type TypeFilter } from "@/components/community/TrapFilters";
import { TrapCard } from "@/components/community/TrapCard";
import { ManualTrapModal } from "@/components/community/ManualTrapModal";

const PAGE_SIZE = 12;
const CITY_OPTIONS = ["all", ...COMMUNITY_CITY_OPTIONS];

/** 搜索输入防抖时长：300ms */
const SEARCH_DEBOUNCE_MS = 300;

function mergeUnique(prev: CommunityTrap[], next: CommunityTrap[]): CommunityTrap[] {
  const seen = new Set(prev.map((trap) => trap.id));
  return [...prev, ...next.filter((trap) => !seen.has(trap.id))];
}

function TrapCardSkeleton() {
  return (
    <div className="animate-pulse rounded-card border border-borderline bg-card p-5 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <div className="h-5 w-32 rounded-full bg-page" />
        <div className="h-4 w-16 rounded bg-page" />
      </div>
      <div className="mt-3 flex gap-2">
        <div className="h-4 w-14 rounded bg-page" />
        <div className="h-4 w-16 rounded bg-page" />
      </div>
      <div className="mt-4 space-y-2 rounded-xl bg-page/70 p-3">
        <div className="h-3 w-full rounded bg-page" />
        <div className="h-3 w-4/5 rounded bg-page" />
      </div>
      <div className="mt-3 h-3 w-11/12 rounded bg-page" />
      <div className="mt-5 h-4 w-24 rounded bg-page" />
    </div>
  );
}

/** 公益避坑基因库社区页：筛选 / 搜索 / 分页全部走后端真实接口 */
export default function CommunityPage() {
  const [traps, setTraps] = useState<CommunityTrap[]>([]);
  const [stats, setStats] = useState<CommunityStats | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  /** 首次响应是否已到达：未到达前计数一律显示占位，避免先出错误数字再跳变 */
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeType, setActiveType] = useState<TypeFilter>("all");
  const [cityFilter, setCityFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const { copiedId, copy } = useCopyToClipboard(1600);
  const requestSeqRef = useRef(0);

  // 搜索防抖：300ms 内连续输入只发一次请求
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const loadTraps = useCallback(
    async (targetPage: number, append: boolean) => {
      const seq = ++requestSeqRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const result = await fetchCommunityTrapsApi({
          contractType: activeType,
          city: cityFilter === "all" ? undefined : cityFilter,
          q: debouncedQuery || undefined,
          page: targetPage,
          pageSize: PAGE_SIZE,
        });
        if (seq !== requestSeqRef.current) return;

        setStats(result.stats);
        setTotal(result.total);
        setPage(result.page);
        setTraps((prev) => (append ? mergeUnique(prev, result.items) : result.items));
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(toApiError(err).message);
        if (!append) {
          setTraps([]);
          setTotal(0);
          setStats(null);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
          setHasLoaded(true);
        }
      }
    },
    [activeType, cityFilter, debouncedQuery]
  );

  useEffect(() => {
    void loadTraps(1, false);
  }, [loadTraps]);

  const toggleExpanded = useCallback((trapId: string) => {
    setExpandedId((prev) => (prev === trapId ? null : trapId));
  }, []);

  const handleManualSubmit = useCallback(
    async (payload: CommunityTrapPayload) => {
      await submitCommunityTrapApi(payload);
      await loadTraps(1, false);
    },
    [loadTraps]
  );

  const hasMore = traps.length < total;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <CommunityStatsBanner
        stats={stats}
        loading={loading && !stats}
        onContribute={() => setShowAddModal(true)}
      />

      <TrapFilters
        activeType={activeType}
        cities={CITY_OPTIONS}
        cityFilter={cityFilter}
        query={query}
        onTypeChange={setActiveType}
        onCityChange={setCityFilter}
        onQueryChange={setQuery}
      />

      {/* 列表计数：与看板「审查命中风险条款」口径不同，这里明确是社区样本份数 */}
      <div className="mt-6 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-ink-primary">社区脱敏避坑样本</h2>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            一份合同可贡献多张卡片，故与上方看板的条款条数口径不同。
          </p>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-ink-muted">
          {hasLoaded ? `社区样本共 ${total} 条` : "统计中…"}
        </span>
      </div>

      {/* 陷阱卡片网格：桌面 3 列 / 平板 2 列 / 手机 1 列 */}
      <section className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading && traps.length === 0
          ? Array.from({ length: 6 }, (_, index) => <TrapCardSkeleton key={index} />)
          : traps.map((trap) => (
              <TrapCard
                key={trap.id}
                trap={trap}
                expanded={expandedId === trap.id}
                copiedId={copiedId}
                onToggle={toggleExpanded}
                onCopy={copy}
              />
            ))}
      </section>

      {/* 首次加载失败：明确错误 + 重试 */}
      {error && traps.length === 0 && !loading && (
        <div className="mt-10 rounded-card border border-risk-high/30 bg-risk-high-bg p-8 text-center">
          <p className="text-sm font-semibold text-risk-high">公益库加载失败</p>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{error}</p>
          <button
            type="button"
            onClick={() => void loadTraps(1, false)}
            className="mt-4 rounded-control bg-brand-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
          >
            重新加载
          </button>
        </div>
      )}

      {/* 追加分页失败：保留已加载内容，给一条低调错误提示 */}
      {error && traps.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 rounded-control border border-borderline bg-card px-4 py-2 text-xs text-ink-secondary">
          <span className="text-risk-high">加载更多失败：{error}</span>
          <button
            type="button"
            onClick={() => void loadTraps(page + 1, true)}
            className="font-semibold text-brand-primary hover:underline"
          >
            重试
          </button>
        </div>
      )}

      {/* 空结果 */}
      {!loading && !error && traps.length === 0 && (
        <div className="mt-10 rounded-card border border-dashed border-borderline bg-card p-10 text-center text-sm text-ink-secondary">
          暂无匹配的避坑条款，换个关键词或城市试试，也可以点击上方「我也要贡献脱敏陷阱」贡献第一条样本。
        </div>
      )}

      {/* 分页：加载更多（追加） */}
      {hasLoaded && traps.length > 0 && (
        <div className="mt-6 flex flex-col items-center gap-2">
          <span className="font-mono text-[11px] tabular-nums text-ink-muted">
            社区样本：已展示 {traps.length} / 共 {total} 条
          </span>
          {hasMore ? (
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadTraps(page + 1, true)}
              className="rounded-control border border-brand-primary/30 bg-card px-5 py-2 text-xs font-semibold text-brand-primary hover:bg-brand-soft disabled:opacity-50"
            >
              {loadingMore ? "加载中…" : "加载更多"}
            </button>
          ) : (
            <span className="text-[11px] text-ink-muted">已经到底啦</span>
          )}
        </div>
      )}

      <footer className="mt-10 border-t border-borderline pt-5 text-center text-xs text-ink-muted">
        {DISCLAIMER_TEXT}
      </footer>

      <ManualTrapModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSubmit={handleManualSubmit}
      />
    </main>
  );
}
