"use client";

import { SECTOR_COLORS, Sector } from "@/config/tuning";

/** 公司标识：公司名首字 + sector 专属底色，圆角方形（不用真实 logo） */
export default function CompanyBadge({ name, sector, size = 36 }: { name: string; sector: string; size?: number }) {
  const color = SECTOR_COLORS[sector as Sector]?.bg ?? "#A8A29E";
  const char = name.charAt(0);
  return (
    <span
      className="company-badge"
      style={{ backgroundColor: color, width: size, height: size, fontSize: size * 0.45 }}
      aria-label={name}
    >
      {char}
    </span>
  );
}
