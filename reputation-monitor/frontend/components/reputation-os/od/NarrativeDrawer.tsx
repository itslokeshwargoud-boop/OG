import { useEffect } from "react";
import {
  X,
  Fingerprint,
  ExternalLink,
  Network,
  TrendingUp,
  Radio,
  ListOrdered,
} from "lucide-react";
import RiskBadge from "@/components/reputation-os/nc/RiskBadge";
import { useOdNarrative } from "@/hooks/useOd";
import type { OdNarrative } from "@/lib/od/types";
import ConfidenceMeter from "./ConfidenceMeter";
import PropagationGraph from "./PropagationGraph";
import VelocityChart from "./VelocityChart";
import ReachAttribution from "./ReachAttribution";
import AmplifierTable from "./AmplifierTable";
import { NARRATIVE_LABEL, fmtNum, fmtDateTime } from "./odFormat";

function Section({
  title,
  icon,
  subtitle,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <span className="text-slate-400">{icon}</span>
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export default function NarrativeDrawer({
  narrativeId,
  fallback,
  onClose,
}: {
  narrativeId: string | null;
  /** Overview-list narrative shown instantly while detail loads. */
  fallback: OdNarrative | null;
  onClose: () => void;
}) {
  const open = !!narrativeId;
  const { data, isLoading, isError } = useOdNarrative(narrativeId);
  const n = data ?? fallback;

  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);

  if (!open || !n) return null;

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden />

      <aside className="absolute right-0 top-0 flex h-full w-full max-w-3xl flex-col border-l border-slate-800/60 bg-[#0a0f1d] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-800/60 p-5">
          <div className="min-w-0">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <Fingerprint size={18} className="shrink-0 text-rose-400" />
              <h2 className="truncate text-lg font-bold text-white">{n.label}</h2>
              <RiskBadge level={n.riskLevel} />
              {data === undefined && isLoading && (
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-rose-500" title="Refining attribution…" />
              )}
            </div>
            <p className="max-w-xl text-xs leading-relaxed text-slate-500">
              {NARRATIVE_LABEL[n.type]} · observed {fmtDateTime(n.firstSeen)} → {fmtDateTime(n.lastSeen)}.
              Origin is the earliest observed source in the analyzed sample, with a transparent
              confidence breakdown.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800/60 hover:text-slate-300"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-7 overflow-y-auto p-5">
          {isError && !data && (
            <p className="text-sm text-amber-400">
              Showing summary attribution — full detail couldn&apos;t be refined for this narrative.
            </p>
          )}

          {/* Origin attribution */}
          <Section
            title="Narrative origin"
            icon={<Fingerprint size={16} />}
            subtitle="Earliest observed source · confidence breakdown"
          >
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.03] p-5">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wide text-slate-500">Origin channel</p>
                  <p className="text-base font-bold text-white">{n.origin.channelName}</p>
                  <a
                    href={n.origin.proofUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-1 inline-flex max-w-md items-center gap-1 text-xs text-rose-300 hover:text-rose-200"
                  >
                    <span className="truncate">{n.origin.videoTitle}</span>
                    <ExternalLink size={11} className="shrink-0" />
                  </a>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Published {fmtDateTime(n.origin.publishedAt)} · origin reach {fmtNum(n.origin.reach)}
                  </p>
                </div>
              </div>
              <ConfidenceMeter
                confidence={n.origin.confidence}
                tier={n.origin.tier}
                breakdown={n.origin.breakdown}
              />
            </div>
          </Section>

          {/* Propagation map */}
          <Section
            title="Amplification chain"
            icon={<Network size={16} />}
            subtitle="How the narrative spread across channels over time"
          >
            <div className="rounded-xl border border-slate-800/60 bg-slate-900/50 p-4">
              <PropagationGraph nodes={n.nodes} edges={n.edges} originKey={n.origin.channelKey} />
            </div>
          </Section>

          {/* Super amplifiers callout */}
          {n.superAmplifiers.length > 0 && (
            <Section
              title="Super amplifiers"
              icon={<TrendingUp size={16} />}
              subtitle="Channels whose reach dwarfs the origin — the largest impact"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                {n.superAmplifiers.slice(0, 4).map((s) => (
                  <a
                    key={s.channelKey}
                    href={s.proofUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-3.5 transition hover:border-orange-500/40"
                  >
                    <p className="font-semibold text-white">{s.channelName}</p>
                    <p className="mt-1 text-xs text-orange-300">
                      {s.amplificationFactor}× origin reach · {fmtNum(s.reach)} views
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      joined +{s.hoursAfterOrigin}h after origin · {s.videoCount} videos
                    </p>
                  </a>
                ))}
              </div>
            </Section>
          )}

          {/* Velocity */}
          <Section
            title="Narrative velocity"
            icon={<TrendingUp size={16} />}
            subtitle={`${n.growthRate > 0 ? "+" : ""}${n.growthRate}% channel growth · peak ${n.peakDailyChannels}/day`}
          >
            <div className="rounded-xl border border-slate-800/60 bg-slate-900/50 p-4">
              <VelocityChart points={n.velocity} />
            </div>
          </Section>

          {/* Reach attribution */}
          <Section
            title="Reach attribution"
            icon={<Radio size={16} />}
            subtitle="Total audience, engagement and estimated influence"
          >
            <ReachAttribution reach={n.reach} originReach={n.origin.reach} />
          </Section>

          {/* Amplifier network table */}
          <Section
            title="Amplifier network"
            icon={<Network size={16} />}
            subtitle="Every participating channel, ranked by impact"
          >
            <AmplifierTable nodes={n.nodes} />
          </Section>

          {/* Spread sequence (videos in publish order) */}
          <Section
            title="Spread sequence"
            icon={<ListOrdered size={16} />}
            subtitle="Source videos in chronological order — origin first"
          >
            <div className="space-y-2">
              {n.videos.slice(0, 30).map((v, i) => {
                const isOrigin = v.videoId === n.origin.videoId;
                return (
                  <a
                    key={v.videoId}
                    href={v.proofUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className={`flex items-center gap-3 rounded-lg border p-2.5 transition-colors ${
                      isOrigin
                        ? "border-rose-500/30 bg-rose-500/[0.04]"
                        : "border-slate-800/60 bg-slate-900/50 hover:border-slate-700/60"
                    }`}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 text-[11px] font-bold text-slate-400">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {isOrigin && (
                          <span className="rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-rose-300">
                            Origin
                          </span>
                        )}
                        {v.isShort && (
                          <span className="rounded-full bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-medium text-violet-300">
                            Short
                          </span>
                        )}
                        <p className="truncate text-sm text-slate-200">{v.title}</p>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {v.channelName} · {fmtDateTime(v.publishedAt)} · {fmtNum(v.views)} views
                      </p>
                    </div>
                    <ExternalLink size={13} className="shrink-0 text-slate-600" />
                  </a>
                );
              })}
              {n.videos.length > 30 && (
                <p className="pt-1 text-center text-xs text-slate-500">
                  +{n.videos.length - 30} more videos in this narrative
                </p>
              )}
            </div>
          </Section>

          {/* Disclaimer */}
          <p className="rounded-lg border border-slate-800/60 bg-slate-900/30 p-3 text-[11px] leading-relaxed text-slate-500">
            Origin is the earliest source observed in the analyzed sample, not a claim about the
            absolute first publisher on YouTube. Propagation edges are inferred attribution
            (reach- and time-weighted), not verified reposts. All figures are computed from real
            publish timestamps and engagement. Review the linked proof before acting.
          </p>
        </div>
      </aside>
    </div>
  );
}
