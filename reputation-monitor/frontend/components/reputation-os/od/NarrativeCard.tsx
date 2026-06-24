import { Fingerprint, TrendingUp, Network, ChevronRight } from "lucide-react";
import type { OdNarrative } from "@/lib/od/types";
import RiskBadge from "@/components/reputation-os/nc/RiskBadge";
import { NARRATIVE_LABEL, TIER_LABEL, fmtNum } from "./odFormat";

const TIER_COLOR: Record<string, string> = {
  very_high: "text-emerald-300",
  high: "text-lime-300",
  moderate: "text-yellow-300",
  low: "text-orange-300",
};

/**
 * Narrative overview card — the at-a-glance attribution summary: origin channel
 * + confidence, super-amplifier count, total reach, and velocity. Clicking
 * opens the full propagation drawer.
 */
export default function NarrativeCard({
  narrative,
  onOpen,
}: {
  narrative: OdNarrative;
  onOpen: (id: string) => void;
}) {
  const n = narrative;
  return (
    <button
      onClick={() => onOpen(n.id)}
      className="group w-full rounded-xl border border-slate-800/60 bg-slate-900/50 p-5 text-left backdrop-blur transition hover:border-slate-700/60 hover:bg-slate-900/70"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
          <Fingerprint size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-bold text-white">{n.label}</h3>
            <RiskBadge level={n.riskLevel} />
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{NARRATIVE_LABEL[n.type]}</p>

          {/* origin attribution */}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="text-slate-400">
              Origin:{" "}
              <span className="font-medium text-white">{n.origin.channelName}</span>
            </span>
            <span className={`font-medium ${TIER_COLOR[n.origin.tier] ?? "text-slate-300"}`}>
              {Math.round(n.origin.confidence * 100)}% · {TIER_LABEL[n.origin.tier] ?? n.origin.tier} confidence
            </span>
          </div>

          {/* stat row */}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Network size={12} /> {n.nodes.length} channels
            </span>
            {n.superAmplifiers.length > 0 && (
              <span className="text-orange-300">{n.superAmplifiers.length} super amplifier{n.superAmplifiers.length > 1 ? "s" : ""}</span>
            )}
            <span>reach <span className="text-slate-300">{fmtNum(n.reach.totalViews)}</span></span>
            <span className="inline-flex items-center gap-1">
              <TrendingUp size={12} className={n.growthRate > 0 ? "text-emerald-400" : "text-slate-500"} />
              {n.growthRate > 0 ? "+" : ""}{n.growthRate}% spread
            </span>
            <span className="text-amber-300">influence {n.reach.influenceScore}</span>
          </div>
        </div>
        <ChevronRight size={18} className="mt-1 shrink-0 text-slate-600 transition group-hover:text-slate-400" />
      </div>
    </button>
  );
}
