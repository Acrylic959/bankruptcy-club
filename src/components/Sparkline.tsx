/** 纯 SVG 手绘 sparkline：股价折线走势（涨红跌绿，中国股市惯例） */
export default function Sparkline({
  points,
  width = 280,
  height = 80,
  up,
}: {
  points: number[];
  width?: number;
  height?: number;
  up: boolean;
}) {
  if (!points || points.length < 2) {
    return <div className="h-20 flex items-center justify-center text-xs text-stone-400">暂无走势数据</div>;
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const pad = 6;
  const stepX = (width - pad * 2) / (points.length - 1);
  const coords = points
    .map((p, i) => {
      const x = pad + i * stepX;
      const y = pad + (1 - (p - min) / range) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const color = up ? "#E24B4A" : "#1D9E75";
  const last = points[points.length - 1];
  const lastY = pad + (1 - (last - min) / range) * (height - pad * 2);

  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} className="block">
      <defs>
        <linearGradient id={`spark-${up ? "u" : "d"}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.18" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${height} ${coords} ${width},${height}`} fill={`url(#spark-${up ? "u" : "d"})`} />
      <polyline points={coords} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={width - pad} cy={lastY} r="3" fill={color} />
    </svg>
  );
}
