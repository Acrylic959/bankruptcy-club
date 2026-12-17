// 数字与文案格式化工具

/** 游戏币格式化：万 / 亿 缩写 */
export function fmtMoney(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e8) return `${(n / 1e8).toFixed(2)} 亿`;
  if (abs >= 1e4) return `${(n / 1e4).toFixed(1)} 万`;
  return n.toFixed(0);
}

/** 整数千分位 */
export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString("zh-CN");
}

/** 涨跌幅百分比（带符号） */
export function fmtPct(n: number): string {
  const sign = n > 0 ? "+" : "";
  return `${sign}${(n * 100).toFixed(2)}%`;
}

export function fmtPctRaw(n: number): string {
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
}

/** 相对时间（几分钟前 / 几小时前） */
export function fmtAgo(date: Date | string): string {
  const t = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - t.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} 小时前`;
  return `${Math.floor(h / 24)} 天前`;
}

/** 时间 HH:MM */
export function fmtTime(date: Date | string): string {
  const t = typeof date === "string" ? new Date(date) : date;
  return t.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}
