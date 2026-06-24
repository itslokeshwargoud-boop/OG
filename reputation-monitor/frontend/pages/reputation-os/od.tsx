/**
 * OD™ — Origin Detection Engine console.
 *
 * Route: /reputation-os/od  (replaces the retired DDR module)
 *
 * OD is a narrative-ATTRIBUTION console, not a monitoring table. It assembles
 * the full OD pipeline output (originEngine → /api/reputation-os/[tenant]/od)
 * into: keyword/date controls, six headline metric cards, an attributed
 * Narrative Overview (each card surfacing the origin channel + confidence,
 * super-amplifier count, reach and velocity), a console-wide Enforcement
 * Prioritization panel, and a console reach roll-up. Selecting a narrative opens
 * the full propagation drawer (origin confidence breakdown, amplification chain,
 * velocity, reach attribution, amplifier network, spread sequence).
 *
 * Framing is deliberately non-defamatory and intellectually honest throughout:
 * origins are the EARLIEST OBSERVED source in the analyzed sample with a
 * transparent confidence breakdown, and propagation edges are inferred
 * attribution — never asserted reposts or factual determinations.
 *
 * Reuses the dashboard shell (TenantProvider + ROLayout), shared KeywordContext,
 * KeywordSearchBar, ROCard and ROMetricCard for visual/behavioural consistency.
 */

import { useState } from "react";
import {
  Fingerprint,
  GitBranch,
  TrendingUp,
  Radio,
  Crosshair,
  Activity,
  Gauge,
  Info,
  Network,
} from "lucide-react";

import { TenantProvider } from "@/contexts/TenantContext";
import { useKeyword } from "@/contexts/KeywordContext";
import ROLayout from "@/components/reputation-os/ROLayout";
import ROCard from "@/components/reputation-os/ROCard";
import ROMetricCard from "@/components/reputation-os/ROMetricCard";
import KeywordSearchBar from "@/components/reputation-os/KeywordSearchBar";
import { ANIL_DISPLAY_NAME } from "@/lib/constants";

import { useOd } from "@/hooks/useOd";
import type { OdNarrative } from "@/lib/od/types";
import NarrativeCard from "@/components/reputation-os/od/NarrativeCard";
import EnforcementTargets from "@/components/reputation-os/od/EnforcementTargets";
import ReachAttribution from "@/components/reputation-os/od/ReachAttribution";
import NarrativeDrawer from "@/components/reputation-os/od/NarrativeDrawer";
import { fmtNum } from "@/components/reputation-os/od/odFormat";

const OD_SUGGESTIONS = ["Anil Ravipudi", "Tollywood controversy", "fan war"];

// Refresh the console every 60s so attribution behaves like a live monitor.
const POLL_MS = 60_000;

function SkeletonCard() {
  return <div className="h-24 animate-pulse rounded-xl bg-slate-800/60" />;
}

function ODContent() {
  const shared = useKeyword();
  const {
    keyword,
    setKeyword,
    commitKeyword,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    clearTimeline,
    isTimelineMode,
  } = shared;

  const { intelligence } = useOd({ pollMs: POLL_MS });
  const { data, isLoading, isError, isFetching } = intelligence;

  const [selectedId, setSelectedId] = useState<string | null>(null);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!keyword.trim()) return;
    commitKeyword(keyword.trim());
  }

  const metrics = data?.metrics;
  const activeLabel = shared.activeKeyword.trim() || ANIL_DISPLAY_NAME;
  const selectedNarrative: OdNarrative | null =
    data?.narratives.find((n) => n.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
          <Fingerprint size={18} />
        </span>
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-white">
            Origin Detection
            <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-400">
              OD™
            </span>
            {isFetching && (
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-rose-500" />
            )}
          </h1>
          <p className="text-xs text-slate-500">
            YouTube narrative attribution — who started it, who amplified it, how far it reached
          </p>
        </div>
        <span className="ml-auto rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs text-rose-400">
          Target: {activeLabel}
        </span>
      </div>

      {/* Search + target selector */}
      <KeywordSearchBar
        keyword={keyword}
        onKeywordChange={setKeyword}
        onSearch={handleSearch}
        isLoading={isLoading}
        placeholder="Target keyword / person to attribute narratives for…"
        suggestions={OD_SUGGESTIONS}
        onSuggestionClick={(s) => {
          setKeyword(s);
          commitKeyword(s);
        }}
      />

      {/* Date filters */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500">Date range:</span>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="rounded-lg border border-slate-700/60 bg-slate-800/40 px-3 py-1.5 text-xs text-slate-200 focus:border-rose-500/50 focus:outline-none"
        />
        <span className="text-xs text-slate-600">to</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="rounded-lg border border-slate-700/60 bg-slate-800/40 px-3 py-1.5 text-xs text-slate-200 focus:border-rose-500/50 focus:outline-none"
        />
        {isTimelineMode && (
          <button
            onClick={clearTimeline}
            className="rounded-lg border border-slate-700/60 px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
          >
            Clear
          </button>
        )}
      </div>

      {/* Framing notice */}
      <div className="flex items-start gap-2 rounded-xl border border-slate-800/60 bg-slate-900/40 px-4 py-3 text-xs text-slate-400">
        <Info size={14} className="mt-0.5 shrink-0 text-slate-500" />
        <p>
          OD attributes the{" "}
          <span className="text-slate-300">earliest observed source</span> of each narrative in the
          analyzed sample, with a transparent confidence breakdown. Propagation is{" "}
          <span className="text-slate-300">inferred attribution</span> from publish timing and
          reach — not verified reposts or factual determinations about any channel.
        </p>
      </div>

      {/* Error state */}
      {isError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          Failed to load OD intelligence. Try adjusting the keyword or date range.
        </div>
      )}

      {/* Metric cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {isLoading || !metrics ? (
          Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <ROMetricCard
              label="Narratives Tracked"
              value={metrics.narrativesTracked}
              icon={<Network size={14} />}
            />
            <ROMetricCard
              label="Origins Identified"
              value={metrics.originsIdentified}
              icon={<Fingerprint size={14} />}
            />
            <ROMetricCard
              label="Avg Origin Confidence"
              value={`${metrics.avgOriginConfidence}%`}
              icon={<Gauge size={14} />}
            />
            <ROMetricCard
              label="Super Amplifiers"
              value={metrics.superAmplifiers}
              icon={<TrendingUp size={14} />}
            />
            <ROMetricCard
              label="Total Reach"
              value={fmtNum(metrics.totalReach)}
              icon={<Radio size={14} />}
            />
            <ROMetricCard
              label="Enforcement Targets"
              value={metrics.enforcementTargets}
              icon={<Crosshair size={14} />}
            />
          </>
        )}
      </div>

      {/* Ingestion summary */}
      {data?.processing && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-slate-800/60 bg-slate-900/40 px-4 py-2.5 text-xs text-slate-400">
          <span className="font-medium text-slate-300">Ingestion</span>
          <span>
            collected <span className="font-semibold text-slate-200">{data.processing.collected}</span>
          </span>
          <span>
            analyzed <span className="font-semibold text-emerald-300">{data.processing.analyzed}</span>
          </span>
          <span>
            attributed <span className="font-semibold text-rose-300">{data.processing.attributed}</span>
          </span>
          {data.processing.withTranscript > 0 && (
            <span>
              with transcript <span className="font-semibold text-cyan-300">{data.processing.withTranscript}</span>
            </span>
          )}
          <span className="ml-auto rounded-full bg-slate-800/70 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-400">
            {data.processing.mode === "deep" ? "full-scale" : "single-page"}
          </span>
          {data.processing.dateWindow && (
            <span className="text-slate-500">
              {data.processing.dateWindow.startDate} → {data.processing.dateWindow.endDate}
            </span>
          )}
        </div>
      )}

      {/* Main layout: narrative overview + enforcement sidebar */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Narrative Overview */}
        <div className="space-y-4 xl:col-span-2">
          <div className="flex items-center gap-2">
            <GitBranch size={16} className="text-slate-400" />
            <h2 className="text-sm font-semibold text-white">Narrative Overview</h2>
            <span className="text-xs text-slate-500">
              attributed narratives, ranked by impact
            </span>
          </div>

          {isLoading ? (
            <div className="space-y-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-800/60" />
              ))}
            </div>
          ) : data && data.narratives.length > 0 ? (
            data.narratives.map((n) => (
              <NarrativeCard key={n.id} narrative={n} onOpen={setSelectedId} />
            ))
          ) : (
            <div className="rounded-xl border border-slate-800/60 bg-slate-900/50 p-8 text-center backdrop-blur">
              <p className="text-sm text-slate-500">
                No multi-channel narratives could be attributed for this query. Origin detection
                needs a narrative carried by at least two channels.
              </p>
            </div>
          )}
        </div>

        {/* Sidebar: Enforcement + console reach */}
        <div className="space-y-6">
          <ROCard
            title="Enforcement Targets"
            subtitle="Focus resources where they matter most"
            icon={<Crosshair size={16} />}
          >
            {isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-lg bg-slate-800/60" />
                ))}
              </div>
            ) : (
              <EnforcementTargets targets={data?.enforcementTargets ?? []} limit={8} />
            )}
          </ROCard>

          {data && data.narratives.length > 0 && (
            <ROCard
              title="Reach Attribution"
              subtitle="Across all attributed narratives"
              icon={<Activity size={16} />}
            >
              <ReachAttribution reach={data.totalReach} compact />
            </ROCard>
          )}
        </div>
      </div>

      {/* Narrative detail drawer */}
      <NarrativeDrawer
        narrativeId={selectedId}
        fallback={selectedNarrative}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}

export default function ODPage() {
  return (
    <TenantProvider>
      <ROLayout activeModule="od">
        <ODContent />
      </ROLayout>
    </TenantProvider>
  );
}
