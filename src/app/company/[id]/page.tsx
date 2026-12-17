// 公司详情页：股价走势 + 档位交易面板 + 贷款/还款 + 相关新闻

import { db } from "@/lib/db";
import { getSessionPlayer } from "@/lib/auth";
import { notFound } from "next/navigation";
import { fmtMoney, fmtPct } from "@/lib/format";
import CompanyBadge from "@/components/CompanyBadge";
import Sparkline from "@/components/Sparkline";
import TradePanel from "@/components/TradePanel";
import BackBar from "@/components/BackBar";
import { SECTOR_COLORS, Sector } from "@/config/tuning";
import { findActiveRun } from "@/core/runDb";

export const dynamic = "force-dynamic";

export default async function CompanyPage({ params }: { params: { id: string } }) {
  const company = await db.company.findUnique({ where: { id: params.id } });
  if (!company) notFound();

  const player = await getSessionPlayer();
  const holding = player
    ? await db.holding.findUnique({ where: { playerId_companyId: { playerId: player.id, companyId: company.id } } })
    : null;

  let history: Array<{ t: number; p: number }> = [];
  try {
    history = JSON.parse(company.priceHistoryJson);
  } catch {}

  const points = history.map((h) => h.p);
  const first = points[0] ?? company.basePrice;
  const changePct = (company.currentPrice - first) / first;
  const sectorInfo = SECTOR_COLORS[company.sector as Sector | "MEME"] ?? SECTOR_COLORS.MEME;

  const activeRun = player ? await findActiveRun(player.id) : null;

  // v2 回合制交易提示：每股每轮限 1 次 → 把「本股本轮已交易」与现金不足的提示下发给交易面板
  let roundTraded = false;
  let runRound = 0;
  if (activeRun) {
    runRound = activeRun.roundIndex ?? 0;
    try {
      const traded = JSON.parse(activeRun.tradedRoundsJson) as Record<string, number>;
      roundTraded = traded[company.id] === runRound;
    } catch {
      /* ignore */
    }
  }

  // 相关新闻（近期影响过这家公司的）
  const impacts = await db.eventImpact.findMany({
    where: { companyId: company.id },
    include: { event: { include: { newsItem: true } } },
    orderBy: { eventId: "desc" },
    take: 5,
  });

  // v5 #7 控股：这家公司是否就是当前玩家所「控股上市公司」；是则算控股%与是否跌破 51%
  const isMyHoldingCompany = !!(company.totalShares > 0 && activeRun && company.controllerCeoId === activeRun.ceoId);
  const pct = isMyHoldingCompany && company.totalShares > 0 ? (holding?.shares ?? 0) / company.totalShares : 0;
  const controlling = pct >= 0.51;

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <BackBar label="返回股市交易台" backHref="/trade" />
      <div className="card">
        <div className="flex items-center gap-3">
          <CompanyBadge name={company.name} sector={company.sector} size={48} />
          <div className="flex-1">
            <h1 className="text-xl font-black">
              {company.name}
              <span className="ml-2 text-xs font-bold px-1.5 py-0.5 rounded-md text-white align-middle" style={{ backgroundColor: sectorInfo?.bg }}>
                {sectorInfo?.label}
              </span>
              {!company.listed && <span className="ml-1 text-xs text-stone-400 align-middle">未上市</span>}
            </h1>
            <p className="mt-0.5">
              <span className="text-2xl font-black">{company.currentPrice.toFixed(2)}</span>{" "}
              <span className={`font-bold ${changePct >= 0 ? "text-up" : "text-down"}`}>{fmtPct(changePct)}</span>
              <span className="text-xs text-stone-400 ml-2">基准价 {company.basePrice}</span>
            </p>
          </div>
        </div>
        <div className="mt-3">
          <Sparkline points={points} up={changePct >= 0} height={110} />
        </div>
      </div>

      {isMyHoldingCompany && (
        <div className={`card ${controlling ? "border-emerald-200" : "border-red-200"}`}>
          <div className="flex items-center justify-between">
            <p className="font-black text-stone-800">🏛️ 你的控股公司</p>
            <span className={`text-xs font-black px-2 py-0.5 rounded-full ${controlling ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-500"}`}>
              {controlling ? "控股中 (≥51%)" : "跌破 51% 控制线"}
            </span>
          </div>
          <p className="text-xs text-stone-400 mt-1">
            你持有 {company.totalShares ? (holding?.shares ?? 0).toLocaleString() : 0} 股 / 总股本{" "}
            {company.totalShares.toLocaleString()} 股 · 占 <b className="text-stone-600">{(pct * 100).toFixed(1)}%</b>
            {controlling
              ? " · 每轮按控股市值分红；把这家公司经营好会推高股价、分红更多"
              : " · 已跌破 51%：分红停发，市场看衰你的减持。买回控股权可恢复"}
          </p>
          {!controlling && (
            <div className="mt-2 rounded-xl bg-red-50 border border-red-100 px-3 py-2 text-xs font-semibold text-red-600">
              ⚠️ 减持跌破 51% 会触发负面曝光。请用下方交易面板买回 {company.name}，重回控股。
            </div>
          )}
          <p className="text-[11px] text-stone-400 mt-2 leading-relaxed">
            💡 减持到 51% 以下是唯一让你「丢掉控股」的方式——保住控股就能持续收上市公司的分红进水。
          </p>
        </div>
      )}

      <TradePanel
        companyId={company.id}
        companyName={company.name}
        price={company.currentPrice}
        loggedIn={!!player}
        ownedShares={holding?.shares ?? 0}
        cash={player?.cash ?? 0}
        roundTraded={roundTraded}
        hasRun={!!activeRun}
        roundIndex={runRound}
        totalSharesCap={(company.totalShares ?? 0) > 0 ? company.totalShares : undefined}
      />

      <div className="card">
        <h2 className="font-black mb-2">📰 相关新闻</h2>
        {impacts.length === 0 && <p className="text-sm text-stone-400">暂无相关新闻</p>}
        <div className="space-y-2">
          {impacts.map((imp) => {
            const pct = imp.direction * imp.magnitude;
            return (
              <div key={imp.id} className="text-sm border-b border-stone-100 pb-2 last:border-0">
                <p className="font-bold leading-snug">{imp.event.newsItem.title}</p>
                <p className="text-xs text-stone-400 mt-1">
                  {imp.event.newsItem.source} ·{" "}
                  <span className={imp.direction > 0 ? "text-up font-bold" : "text-down font-bold"}>
                    预计{imp.direction > 0 ? "利好" : "利空"} {Math.abs(pct * 100).toFixed(1)}%（3 tick 释放）
                  </span>
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
