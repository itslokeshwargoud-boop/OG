import { Eye, Users, Activity, Radio, Zap } from "lucide-react";
import type { OdReachAttribution } from "@/lib/od/types";
import { fmtNum } from "./odFormat";

/**
 * Reach attribution — total audience, views, engagement, channel spread and a
 * composite influence score. When an origin reach is supplied, also renders the
 * origin-vs-amplified reach comparison that makes the amplification visible
 * ("20K origin → 1.8M amplified").
 */
export default function ReachAttribution({
  reach,
  originReach,
  compact = false,
}: {
  reach: OdReachAttribution;
  originReach?: number;
  compact?: boolean;
}) {
  const stats: { icon: React.ReactNode; label: string; value: string }[] = [
    { icon: <Eye size={14} />, label: "Total views", value: fmtNum(reach.totalViews) },
    { icon: <Radio size={14} />, label: "Est. audience", value: fmtNum(reach.estimatedAudience) },
    { icon: <Activity size={14} />, label: "Engagement", value: fmtNum(reach.totalEngagement) },
    { icon: <Users size={14} />, label: "Channels", value: fmtNum(reach.totalChannels) },
  ];

  const amplifiedFactor =
    originReach && originReach > 0 ? reach.totalViews / originReach : null;

  return (
    <div className="space-y-4">
      <div className={`grid gap-3 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border border-slate-800/60 bg-slate-900/40 p-3">
            <div className="mb-1 flex items-center gap-1.5 text-slate-500">
              {s.icon}
              <span className="text-[11px] font-medium">{s.label}</span>
            </div>
            <span className="text-lg font-bold text-white">{s.value}</span>
          </div>
        ))}
      </div>

      {/* Influence score */}
      <div className="rounded-lg border border-slate-800/60 bg-slate-900/40 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Zap size={14} /> Estimated influence score
          </span>
          <span className="text-sm font-bold text-amber-300">{reach.influenceScore}/100</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500"
            style={{ width: `${Math.min(100, reach.influenceScore)}%` }}
          />
        </div>
      </div>

      {/* Origin → amplified comparison */}
      {amplifiedFactor !== null && amplifiedFactor > 1.1 && (
        <div className="flex items-center justify-between rounded-lg border border-orange-500/20 bg-orange-500/5 px-3 py-2.5">
          <div className="text-center">
            <p className="text-[10px] uppercase text-slate-500">Origin reach</p>
            <p className="text-sm font-semibold text-rose-300">{fmtNum(originReach!)}</p>
          </div>
          <span className="text-orange-400">→ {amplifiedFactor.toFixed(0)}× →</span>
          <div className="text-center">
            <p className="text-[10px] uppercase text-slate-500">Amplified reach</p>
            <p className="text-sm font-semibold text-orange-300">{fmtNum(reach.totalViews)}</p>
          </div>
        </div>
      )}
    </div>
  );
}
