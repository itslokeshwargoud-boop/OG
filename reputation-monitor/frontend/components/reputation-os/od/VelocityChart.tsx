import {
  ComposedChart,
  Area,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import type { OdVelocityPoint } from "@/lib/od/types";

/**
 * Narrative velocity — how fast the narrative recruited new channels. Bars =
 * new channels that joined each day; the area = cumulative channel count. A
 * steep cumulative curve is a fast-spreading narrative.
 */
export default function VelocityChart({ points }: { points: OdVelocityPoint[] }) {
  if (points.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-slate-500">
        Not enough dated activity to plot narrative velocity.
      </p>
    );
  }

  const data = points.map((p) => ({
    date: p.date.slice(5), // MM-DD
    newChannels: p.newChannels,
    cumulative: p.cumulativeChannels,
  }));

  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
        <defs>
          <linearGradient id="odVelArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f97316" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
        <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 11 }} stroke="#334155" />
        <YAxis tick={{ fill: "#64748b", fontSize: 11 }} stroke="#334155" allowDecimals={false} />
        <Tooltip
          contentStyle={{
            backgroundColor: "#0f172a",
            border: "1px solid #334155",
            borderRadius: 8,
            color: "#e2e8f0",
            fontSize: 12,
          }}
        />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Area
          type="monotone"
          dataKey="cumulative"
          name="Cumulative channels"
          stroke="#f97316"
          fill="url(#odVelArea)"
          strokeWidth={2}
        />
        <Bar dataKey="newChannels" name="New channels/day" fill="#f43f5e" radius={[3, 3, 0, 0]} barSize={16} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
