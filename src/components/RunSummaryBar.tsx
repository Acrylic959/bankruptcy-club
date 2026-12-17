"use client";

// 全局「悬停资产条」：登录且有进行中 run 时，粘在顶部导航下方，跨页常驻展示玩家实时资产。
// 数据来自 /api/run/summary；任一子页操作后可通过自定义事件强制刷新，保证资产实时。
import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { fmtMoney } from "@/lib/format";

interface Summary {
  codename: string;
  status: string;
  roundIndex: number;
  cash: number;
  debt: number;
  netWorth: number;
  faceScore: number;
  neg?: number; // v5 #6 曝光度负面子项
  burnTotal?: number; // v6 累计烧钱
  bankruptPct?: number; // v6 破产进度（0-100，90% 负债率 = 100%）
  ceoId: string;
}

export default function RunSummaryBar({ loggedIn: serverLoggedIn }: { loggedIn?: boolean }) {
  const [data, setData] = useState<{ loggedIn: boolean; run: Summary | null }>(() =>
    serverLoggedIn ? { loggedIn: true, run: null } : { loggedIn: false, run: null }
  );
  const pathname = usePathname();

  const load = useCallback(async () => {
    if (!serverLoggedIn) return; // 未登录不请求
    try {
      const res = await fetch("/api/run/summary", { cache: "no-store" });
      const json = await res.json();
      setData(json);
    } catch {
      /* 忽略网络错误，不干扰页面 */
    }
  }, [serverLoggedIn]);

  // 跨页软跳转也保持资产实时：路径变化即重取
  useEffect(() => {
    if (serverLoggedIn) load();
  }, [pathname, load, serverLoggedIn]);

  useEffect(() => {
    if (!serverLoggedIn) return;
    const onRefresh = () => load();
    window.addEventListener("pcf:refresh-summary", onRefresh);
    return () => window.removeEventListener("pcf:refresh-summary", onRefresh);
  }, [load, serverLoggedIn]);

  const run = data.run;
  // 未登录 / 无进行中 run：不显示资产条（也不占位请求）
  if (!serverLoggedIn || !run) return null;

  return (
    <div className="sticky top-14 z-30 border-b border-black/5 bg-white/80 backdrop-blur-xl">
      <div className="max-w-5xl mx-auto px-5 py-1.5 flex items-center gap-x-4 gap-y-1 flex-wrap text-[13px]">
        <span className="font-black text-stone-800 flex items-center gap-1.5">
          {run.codename}
          <span className="text-[10px] font-bold text-stone-400 bg-stone-100 rounded-full px-1.5 py-0.5">
            {run.status === "ACTIVE" ? `第 ${run.roundIndex} 轮` : "已破产"}
          </span>
        </span>
        <span className="flex items-center gap-3 flex-wrap text-stone-600">
          <span className="flex items-center gap-1">
            <i className="not-italic text-stone-400">净资产</i>
            <b className={run.status === "ACTIVE" ? "" : "text-down"}>{fmtMoney(run.netWorth)}</b>
          </span>
          <span className="flex items-center gap-1">
            <i className="not-italic text-stone-400">现金</i>
            <b>{fmtMoney(run.cash)}</b>
          </span>
          <span className="flex items-center gap-1">
            <i className="not-italic text-stone-400">负债</i>
            <b className={run.debt > 0 ? "text-up" : ""}>{fmtMoney(run.debt)}</b>
          </span>
          <span className="flex items-center gap-1">
            <i className="not-italic text-stone-400">曝光</i>
            <b className="text-amber-600">{Math.round(run.faceScore)}</b>
            {(run.neg ?? 0) > 0 && (
              <span className="text-[11px] font-bold text-red-500" title="负面曝光过高会随机触发负面事件">
                ⚠{Math.round(run.neg!)}
              </span>
            )}
          </span>
          <span className="flex items-center gap-1" title="奢靡消费、风口投资、公关洗白、董事强制减持等沉没支出累计（烧钱榜口径）">
            <i className="not-italic text-stone-400">烧钱</i>
            <b className="text-orange-600">{fmtMoney(run.burnTotal ?? 0)}</b>
          </span>
          <span
            className="flex items-center gap-1"
            title="破产进度 = 负债率向 90% 红线推进程度（净资产 ≤ 0 直接 100%）。进度越高越接近破产清算"
          >
            <i className="not-italic text-stone-400">破产</i>
            <b className={bankruptColor(run.bankruptPct ?? 0)}>{run.bankruptPct ?? 0}%</b>
          </span>
        </span>
        <Link href="/me" className="ml-auto text-[12px] font-bold text-primary hover:underline whitespace-nowrap">
          档案 →
        </Link>
      </div>
    </div>
  );
}

/** 破产进度配色：<50% 安全 / <80% 预警 / ≥80% 危险 */
function bankruptColor(pct: number): string {
  if (pct >= 80) return "text-red-600";
  if (pct >= 50) return "text-amber-600";
  return "text-emerald-600";
}
