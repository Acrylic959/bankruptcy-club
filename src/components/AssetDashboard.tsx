// 身家仪表盘：资产构成环形饼图 + 净资产变化折线图（原生 SVG，无图表库）
import { fmtMoney } from "@/lib/format";

export interface AssetSlice {
  label: string;
  value: number;
  color: string;
}

const PALETTE = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6"];

export default function AssetDashboard({
  assets,
  debt,
  netWorth,
  history,
}: {
  assets: AssetSlice[];
  debt: number;
  netWorth: number;
  history: Array<{ t: number; v: number }>;
}) {
  const total = assets.reduce((s, a) => s + Math.max(0, a.value), 0) || 1;
  const W = 190;
  const R = 74;
  const cx = W / 2;
  const cy = W / 2;
  const stroke = 26;
  let angle = -90;
  const arcs = assets
    .filter((a) => a.value > 0)
    .map((a) => {
      const frac = a.value / total;
      const start = angle;
      const end = angle + frac * 360;
      angle = end;
      const large = end - start > 180 ? 1 : 0;
      const p = (deg: number) => {
        const rad = ((deg - 90) * Math.PI) / 180;
        return { x: cx + R * Math.cos(rad), y: cy + R * Math.sin(rad) };
      };
      const s = p(start);
      const e = p(end);
      const d = `M ${s.x} ${s.y} A ${R} ${R} 0 ${large} 1 ${e.x} ${e.y}`;
      return { ...a, d };
    });

  // 折线图
  const lw = 320;
  const lh = 120;
  const pad = 8;
  const pts = history.length > 1 ? history : [];
  const maxV = Math.max(1, ...pts.map((p) => p.v));
  const minV = Math.min(0, ...pts.map((p) => p.v));
  const span = Math.max(1, maxV - minV);
  const px = (i: number) => pad + (i * (lw - pad * 2)) / Math.max(1, pts.length - 1);
  const py = (v: number) => pad + ((maxV - v) / span) * (lh - pad * 2);
  const line = pts.map((p, i) => `${px(i).toFixed(1)},${py(p.v).toFixed(1)}`).join(" ");
  const lastV = pts.length ? pts[pts.length - 1].v : 0;

  return (
    <div className="grid sm:grid-cols-2 gap-6">
      {/* 资产构成饼图 */}
      <div>
        <p className="text-[11px] font-bold text-stone-400 mb-2">资产构成</p>
        <div className="flex flex-wrap items-center gap-4">
          <svg width={W} height={W} viewBox={`0 0 ${W} ${W}`} className="max-w-full shrink-0 mx-auto">
            {arcs.map((a, i) => (
              <path key={i} d={a.d} fill="none" stroke={a.color} strokeWidth={stroke} strokeLinecap="butt" />
            ))}
            <circle cx={cx} cy={cy} r={R - stroke / 2} fill="white" />
            <text x={cx} y={cy - 2} textAnchor="middle" fontSize="13" fontWeight="900" fill="#1c1917">
              净资产
            </text>
            <text x={cx} y={cy + 15} textAnchor="middle" fontSize="11" fontWeight="700" fill={netWorth < 0 ? "#ef4444" : "#059669"}>
              ¥{fmtMoney(netWorth)}
            </text>
          </svg>
          <ul className="space-y-1.5 text-xs flex-1 min-w-[136px]">
            {assets.map((a, i) => (
              <li key={a.label} className="flex items-center justify-between gap-2 whitespace-nowrap">
                <span className="flex items-center gap-1.5 text-stone-500 shrink-0">
                  <i className="w-2.5 h-2.5 rounded-full inline-block shrink-0" style={{ backgroundColor: a.color || PALETTE[i] }} />
                  {a.label}
                </span>
                <span className="font-bold tabular-nums">¥{fmtMoney(a.value)}</span>
              </li>
            ))}
            {debt > 0 && (
              <li className="flex items-center justify-between gap-2 whitespace-nowrap">
                <span className="flex items-center gap-1.5 text-stone-500 shrink-0">
                  <i className="w-2.5 h-2.5 rounded-full inline-block bg-red-400 shrink-0" />
                  负债
                </span>
                <span className="font-bold text-down tabular-nums">-¥{fmtMoney(debt)}</span>
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* 净资产变化折线图 */}
      <div>
        <p className="text-[11px] font-bold text-stone-400 mb-2">净资产走势</p>
        {pts.length < 2 ? (
          <div className="h-[120px] flex items-center justify-center text-xs text-stone-400">
            点几次「下一轮」后就有曲线了
          </div>
        ) : (
          <svg width={lw} height={lh} viewBox={`0 0 ${lw} ${lh}`} className="w-full">
            <line x1={pad} y1={py(0)} x2={lw - pad} y2={py(0)} stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
            <polyline points={line} fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            <text x={lw - pad} y={10} textAnchor="end" fontSize="10" fontWeight="700" fill="#1c1917">
              当前 ¥{fmtMoney(lastV)}
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}
