import { useMemo, useState } from "react";
import { ArrowUpDown } from "lucide-react";
import type { OdPropagationNode } from "@/lib/od/types";
import { ROLE_CLASS, ROLE_LABEL, fmtNum } from "./odFormat";

type SortKey = "reach" | "amplificationFactor" | "hoursAfterOrigin" | "videoCount";

/**
 * Amplifier network table — every channel in a narrative ranked by impact, so
 * the "Top Spreaders" question is answered at a glance. Roles are colour-coded;
 * the amplification factor shows how far each channel out-reached the origin.
 */
export default function AmplifierTable({
  nodes,
  onSelectChannel,
}: {
  nodes: OdPropagationNode[];
  onSelectChannel?: (channelKey: string) => void;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("reach");
  const [asc, setAsc] = useState(false);

  const sorted = useMemo(() => {
    const dir = asc ? 1 : -1;
    return [...nodes].sort((a, b) => (a[sortKey] - b[sortKey]) * dir);
  }, [nodes, sortKey, asc]);

  function toggle(k: SortKey) {
    if (k === sortKey) setAsc((p) => !p);
    else {
      setSortKey(k);
      setAsc(false);
    }
  }

  const Th = ({ label, k }: { label: string; k?: SortKey }) => (
    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
      {k ? (
        <button onClick={() => toggle(k)} className="inline-flex items-center gap-1 hover:text-slate-300">
          {label}
          <ArrowUpDown size={11} className={sortKey === k ? "text-orange-400" : ""} />
        </button>
      ) : (
        label
      )}
    </th>
  );

  if (nodes.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-500">No channels in this narrative.</p>;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800/60 bg-slate-900/50 backdrop-blur">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-slate-800/60 bg-slate-900/80">
            <tr>
              <Th label="Channel" />
              <Th label="Role" />
              <Th label="Reach" k="reach" />
              <Th label="Amplification" k="amplificationFactor" />
              <Th label="Lag" k="hoursAfterOrigin" />
              <Th label="Videos" k="videoCount" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((n) => {
              const cls = ROLE_CLASS[n.role];
              return (
                <tr
                  key={n.channelKey}
                  onClick={() => onSelectChannel?.(n.channelKey)}
                  className={`border-b border-slate-800/40 transition-colors hover:bg-slate-800/40 ${
                    onSelectChannel ? "cursor-pointer" : ""
                  }`}
                >
                  <td className="px-4 py-3 font-medium text-white">{n.channelName}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${cls.bg} ${cls.text}`}>
                      <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: cls.dot }} />
                      {ROLE_LABEL[n.role]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-300">{fmtNum(n.reach)}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className={n.amplificationFactor >= 4 ? "font-semibold text-orange-300" : "text-slate-300"}>
                      {n.amplificationFactor}×
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {n.role === "origin" ? "—" : `+${n.hoursAfterOrigin}h`}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-300">{n.videoCount}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
