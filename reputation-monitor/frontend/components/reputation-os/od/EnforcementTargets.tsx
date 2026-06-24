import { Crosshair, ExternalLink } from "lucide-react";
import type { OdEnforcementTarget } from "@/lib/od/types";
import { ROLE_CLASS, ROLE_LABEL, fmtNum } from "./odFormat";

const PRIORITY_CLASS: Record<OdEnforcementTarget["priority"], string> = {
  critical: "border-l-red-500 bg-red-500/5",
  high: "border-l-orange-500 bg-orange-500/5",
  medium: "border-l-amber-500 bg-amber-500/5",
  low: "border-l-sky-500 bg-sky-500/5",
};

const PRIORITY_BADGE: Record<OdEnforcementTarget["priority"], string> = {
  critical: "bg-red-500/15 text-red-300",
  high: "bg-orange-500/15 text-orange-300",
  medium: "bg-amber-500/15 text-amber-300",
  low: "bg-sky-500/15 text-sky-300",
};

/**
 * Enforcement prioritization — instead of chasing hundreds of channels, OD
 * surfaces the originator, the primary amplifiers and the high-impact spreaders
 * so legal / PR / enforcement teams focus where it matters. Framing is
 * deliberately non-defamatory: each row is an analytical priority with a
 * rationale and proof, not an allegation.
 */
export default function EnforcementTargets({
  targets,
  limit = 10,
}: {
  targets: OdEnforcementTarget[];
  limit?: number;
}) {
  const shown = targets.slice(0, limit);

  if (shown.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-slate-500">
        No enforcement-priority channels identified for this query.
      </p>
    );
  }

  return (
    <div className="space-y-2.5">
      {shown.map((t, i) => {
        const cls = ROLE_CLASS[t.role];
        return (
          <div
            key={t.channelKey}
            className={`rounded-lg border border-slate-800/60 border-l-2 ${PRIORITY_CLASS[t.priority]} p-3.5`}
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 text-xs font-bold text-slate-400">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-white">{t.channelName}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase ${PRIORITY_BADGE[t.priority]}`}>
                    {t.priority}
                  </span>
                  <span className={`inline-flex items-center gap-1 text-[11px] ${cls.text}`}>
                    <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: cls.dot }} />
                    {ROLE_LABEL[t.role]}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{t.rationale}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                  <span>reach <span className="text-slate-300">{fmtNum(t.totalReach)}</span></span>
                  <span>{t.narrativeCount} narrative{t.narrativeCount > 1 ? "s" : ""}</span>
                  {t.originatedCount > 0 && (
                    <span className="text-rose-300">originated {t.originatedCount}</span>
                  )}
                  <span>{t.videoCount} videos</span>
                </div>
              </div>
              {t.proofUrl && (
                <a
                  href={t.proofUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-200"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ExternalLink size={12} /> Proof
                </a>
              )}
            </div>
          </div>
        );
      })}
      {targets.length > limit && (
        <p className="pt-1 text-center text-xs text-slate-500">
          <Crosshair size={11} className="mr-1 inline" />
          Showing top {limit} of {targets.length} prioritized channels
        </p>
      )}
    </div>
  );
}
