import { useMemo, useState } from "react";
import type { OdPropagationEdge, OdPropagationNode } from "@/lib/od/types";
import { ROLE_CLASS, ROLE_LABEL, fmtNum } from "./odFormat";

/**
 * Propagation map — a deterministic, SSR-safe SVG that lays channels out on a
 * left→right TIME axis (origin first, later adopters to the right), sizes nodes
 * by reach, colours by role, and draws inferred propagation edges as curves.
 *
 * This is the visual answer to "how did it spread?": the origin sits at the
 * left, super amplifiers bloom large in the middle/right, and the long tail
 * trails off. Edges are explicitly inferred attribution, not asserted reposts.
 */

interface Positioned extends OdPropagationNode {
  x: number;
  y: number;
  rad: number;
}

const W = 720;
const H = 360;
const PAD_X = 64;
const PAD_Y = 44;

function radiusFor(reach: number): number {
  // 7..26 px on a log scale (1M+ views ≈ max).
  return 7 + Math.min(1, Math.log10(reach + 1) / 6) * 19;
}

export default function PropagationGraph({
  nodes,
  edges,
  originKey,
  onSelectChannel,
}: {
  nodes: OdPropagationNode[];
  edges: OdPropagationEdge[];
  originKey: string;
  onSelectChannel?: (channelKey: string) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);

  const positioned = useMemo<Positioned[]>(() => {
    if (nodes.length === 0) return [];
    const maxHours = Math.max(1, ...nodes.map((n) => n.hoursAfterOrigin));

    // x by time since origin; lanes (y) distributed to reduce overlap, with the
    // origin pinned to the vertical centre on the far left.
    const sorted = [...nodes].sort((a, b) => a.hoursAfterOrigin - b.hoursAfterOrigin);
    const lanes = 5;
    return sorted.map((n, i) => {
      const tx = n.hoursAfterOrigin / maxHours; // 0..1
      const x =
        n.channelKey === originKey
          ? PAD_X
          : PAD_X + tx * (W - PAD_X * 2);
      const lane = n.channelKey === originKey ? Math.floor(lanes / 2) : i % lanes;
      const y =
        n.channelKey === originKey
          ? H / 2
          : PAD_Y + (lane / (lanes - 1)) * (H - PAD_Y * 2);
      return { ...n, x, y, rad: radiusFor(n.reach) };
    });
  }, [nodes, originKey]);

  const posByKey = useMemo(() => {
    const m = new Map<string, Positioned>();
    for (const p of positioned) m.set(p.channelKey, p);
    return m;
  }, [positioned]);

  if (positioned.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-slate-500">
        Not enough multi-channel activity to map propagation for this narrative.
      </p>
    );
  }

  function edgeOpacity(e: OdPropagationEdge): number {
    if (!hover) return 0.25 + e.weight * 0.4;
    return e.from === hover || e.to === hover ? 0.9 : 0.06;
  }

  function nodeOpacity(key: string): number {
    if (!hover) return 1;
    if (key === hover) return 1;
    // highlight direct neighbours of the hovered node
    const neighbour = edges.some(
      (e) => (e.from === hover && e.to === key) || (e.to === hover && e.from === key),
    );
    return neighbour ? 1 : 0.25;
  }

  return (
    <div className="w-full">
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ minWidth: 520 }}>
          {/* time axis */}
          <line x1={PAD_X} y1={H - 18} x2={W - PAD_X} y2={H - 18} stroke="#1e293b" strokeWidth={1} />
          <text x={PAD_X} y={H - 4} fontSize={10} fill="#475569">
            origin
          </text>
          <text x={W - PAD_X} y={H - 4} fontSize={10} fill="#475569" textAnchor="end">
            later spread →
          </text>

          {/* edges */}
          {edges.map((e, i) => {
            const a = posByKey.get(e.from);
            const b = posByKey.get(e.to);
            if (!a || !b) return null;
            const mx = (a.x + b.x) / 2;
            return (
              <path
                key={i}
                d={`M ${a.x} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`}
                fill="none"
                stroke="#64748b"
                strokeWidth={0.6 + e.weight * 2}
                strokeOpacity={edgeOpacity(e)}
              />
            );
          })}

          {/* nodes */}
          {positioned.map((n) => {
            const cls = ROLE_CLASS[n.role];
            const op = nodeOpacity(n.channelKey);
            return (
              <g
                key={n.channelKey}
                style={{ cursor: onSelectChannel ? "pointer" : "default", opacity: op }}
                onMouseEnter={() => setHover(n.channelKey)}
                onMouseLeave={() => setHover(null)}
                onClick={() => onSelectChannel?.(n.channelKey)}
              >
                {n.role === "origin" && (
                  <circle cx={n.x} cy={n.y} r={n.rad + 6} fill="none" stroke={cls.dot} strokeWidth={1.5} strokeDasharray="3 3" />
                )}
                <circle cx={n.x} cy={n.y} r={n.rad} fill={cls.dot} fillOpacity={0.85} stroke="#0f172a" strokeWidth={1.5} />
                {(n.rad >= 13 || hover === n.channelKey) && (
                  <text
                    x={n.x}
                    y={n.y - n.rad - 5}
                    fontSize={10}
                    fill="#cbd5e1"
                    textAnchor="middle"
                  >
                    {n.channelName.length > 18 ? `${n.channelName.slice(0, 17)}…` : n.channelName}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* hover detail */}
      {hover && posByKey.get(hover) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-800/60 bg-slate-900/60 px-3 py-2 text-xs text-slate-300">
          <span className="font-semibold text-white">{posByKey.get(hover)!.channelName}</span>
          <span className={ROLE_CLASS[posByKey.get(hover)!.role].text}>
            {ROLE_LABEL[posByKey.get(hover)!.role]}
          </span>
          <span>reach {fmtNum(posByKey.get(hover)!.reach)}</span>
          <span>{posByKey.get(hover)!.amplificationFactor}× origin</span>
          <span>+{posByKey.get(hover)!.hoursAfterOrigin}h after origin</span>
          <span>{posByKey.get(hover)!.videoCount} videos</span>
        </div>
      )}

      {/* legend */}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
        {(["origin", "super_amplifier", "amplifier", "spreader"] as const).map((r) => (
          <span key={r} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ROLE_CLASS[r].dot }} />
            {ROLE_LABEL[r]}
          </span>
        ))}
        <span className="ml-auto text-slate-600">Node size ∝ reach · edges are inferred attribution</span>
      </div>
    </div>
  );
}
