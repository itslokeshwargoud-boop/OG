import type { OdConfidenceBreakdown } from "@/lib/od/types";
import { TIER_LABEL } from "./odFormat";

const TIER_COLOR: Record<string, string> = {
  very_high: "#10b981",
  high: "#84cc16",
  moderate: "#eab308",
  low: "#f97316",
};

const FACTOR_LABEL: Record<keyof OdConfidenceBreakdown, string> = {
  temporalLead: "Temporal lead",
  semanticCentrality: "Semantic centrality",
  firstMoverClarity: "First-mover clarity",
  evidenceDepth: "Evidence depth",
};

/**
 * Circular confidence gauge + a transparent factor breakdown so the analyst can
 * see WHY OD attributed the origin, never just an opaque number.
 */
export default function ConfidenceMeter({
  confidence,
  tier,
  breakdown,
  size = 132,
}: {
  confidence: number; // 0..1
  tier: string;
  breakdown: OdConfidenceBreakdown;
  size?: number;
}) {
  const pct = Math.round(confidence * 100);
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = (confidence * c).toFixed(1);
  const color = TIER_COLOR[tier] ?? "#eab308";

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1e293b" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${c}`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-white">{pct}%</span>
          <span className="text-[10px] uppercase tracking-wide text-slate-500">
            {TIER_LABEL[tier] ?? tier}
          </span>
        </div>
      </div>

      <div className="w-full space-y-2">
        {(Object.keys(FACTOR_LABEL) as (keyof OdConfidenceBreakdown)[]).map((k) => {
          const v = breakdown[k];
          return (
            <div key={k} className="flex items-center gap-2">
              <span className="w-36 shrink-0 text-xs text-slate-400">{FACTOR_LABEL[k]}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.round(v * 100)}%`, backgroundColor: color }}
                />
              </div>
              <span className="w-9 text-right text-[11px] tabular-nums text-slate-400">
                {Math.round(v * 100)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
