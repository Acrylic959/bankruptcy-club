// 个人页：资产负债表 + 操作时间线（金额延迟 1 tick 解锁）+ 三榜名次

import { db } from "@/lib/db";
import { computeNetWorth } from "@/core/portfolio";
import { computeRankings, isoWeekKey } from "@/core/ranking";
import { fmtMoney, fmtTime, fmtPct } from "@/lib/format";
import CompanyBadge from "@/components/CompanyBadge";
import BackBar from "@/components/BackBar";
import { FEED_DELAY_TICKS } from "@/config/tuning";
import { getTickIndex } from "@/core/tick";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function PlayerPage({ params }: { params: { id: string } }) {
  const target = await db.player.findUnique({ where: { id: params.id }, include: { holdings: true } });
  if (!target) notFound();

  const companies = await db.company.findMany();
  const priceOf = (id: string) => companies.find((c) => c.id === id)?.currentPrice ?? 0;
  const netWorth = computeNetWorth(target.holdings, priceOf, target.cash, target.debt, target.accruedInterest);
  const marketValue = target.holdings.reduce((s, h) => s + h.shares * priceOf(h.companyId), 0);

  // 三榜名次
  const [allPlayers, snapshot, weekAgg] = await Promise.all([
    db.player.findMany({ include: { holdings: true } }),
    db.weeklySnapshot.findUnique({ where: { weekKey_playerId: { weekKey: isoWeekKey(new Date()), playerId: target.id } } }),
    db.transaction.groupBy({ by: ["playerId"], _count: true, where: { playerId: target.id, createdAt: { gte: weekStart() } } }),
  ]);
  const board = computeRankings(
    allPlayers.map((p) => ({
      playerId: p.id,
      nickname: p.nickname,
      netWorth: computeNetWorth(p.holdings, priceOf, p.cash, p.debt, p.accruedInterest),
      weekStartNetWorth:
        p.id === target.id && snapshot ? snapshot.startNetWorth : null,
      weekTradeCount: weekAgg.find((w) => w.playerId === p.id)?._count ?? 0,
    }))
  );
  const totalRank = board.total.find((r) => r.playerId === target.id)?.rank ?? "-";
  const gainRank = board.gain.find((r) => r.playerId === target.id)?.rank;
  const lossRank = board.loss.find((r) => r.playerId === target.id)?.rank;

  // 操作时间线（金额延迟 1 tick）
  const tickIndex = await getTickIndex();
  const txs = await db.transaction.findMany({
    where: { playerId: target.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { company: true },
  });

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <BackBar label="返回破产榜" backHref="/rank" />
      {/* 资产负债表 */}
      <div className="card">
        <h1 className="text-xl font-black mb-3">👤 {target.nickname}</h1>
        <p className="text-3xl font-black mb-3">¥ {fmtMoney(netWorth)}</p>
        <div className="grid grid-cols-3 gap-2 text-sm">
          <div className="bg-stone-50 rounded-xl p-3">
            <p className="text-xs text-stone-400">持仓市值</p>
            <p className="font-black mt-0.5">¥{fmtMoney(marketValue)}</p>
          </div>
          <div className="bg-stone-50 rounded-xl p-3">
            <p className="text-xs text-stone-400">现金</p>
            <p className="font-black mt-0.5">¥{fmtMoney(target.cash)}</p>
          </div>
          <div className="bg-stone-50 rounded-xl p-3">
            <p className="text-xs text-stone-400">负债（含息）</p>
            <p className={`font-black mt-0.5 ${target.debt + target.accruedInterest > 0 ? "text-up" : ""}`}>
              ¥{fmtMoney(target.debt + target.accruedInterest)}
            </p>
          </div>
        </div>
        <div className="flex gap-2 mt-3 text-xs">
          <span className="bg-stone-100 rounded-full px-2.5 py-1 font-bold">总资产榜 第 {totalRank} 名</span>
          {gainRank && <span className="bg-up/10 text-up rounded-full px-2.5 py-1 font-bold">周收益榜 第 {gainRank} 名</span>}
          {lossRank && <span className="bg-down/10 text-down rounded-full px-2.5 py-1 font-bold">周亏损榜 第 {lossRank} 名</span>}
        </div>
      </div>

      {/* 当前持仓 */}
      {target.holdings.filter((h) => h.shares > 1e-6).length > 0 && (
        <div className="card">
          <h2 className="font-black mb-2">💼 持仓明细</h2>
          <div className="space-y-2">
            {target.holdings
              .filter((h) => h.shares > 1e-6)
              .map((h) => {
                const c = companies.find((x) => x.id === h.companyId)!;
                const pnl = (c.currentPrice - c.basePrice) / c.basePrice;
                return (
                  <div key={h.id} className="flex items-center gap-2">
                    <CompanyBadge name={c.name} sector={c.sector} size={28} />
                    <span className="font-bold text-sm flex-1">{c.name}</span>
                    <span className="text-xs text-stone-400">{h.shares.toFixed(2)} 股</span>
                    <span className={`text-sm font-bold ${pnl >= 0 ? "text-up" : "text-down"}`}>{fmtPct(pnl)}</span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* 操作时间线 */}
      <div className="card">
        <h2 className="font-black mb-2">🕐 操作时间线</h2>
        {txs.length === 0 && <p className="text-sm text-stone-400">还没有操作记录</p>}
        <div className="space-y-2.5">
          {txs.map((t) => {
            // 金额与数量延迟 1 个 tick 后才可见
            const revealed = t.tickIndex < tickIndex - FEED_DELAY_TICKS;
            return (
              <div key={t.id} className="flex items-center gap-2 text-sm">
                <span className="text-xs text-stone-400 w-12 shrink-0">{fmtTime(t.createdAt)}</span>
                <span className={`text-xs font-black px-1.5 py-0.5 rounded ${t.type === "BUY" ? "bg-up/10 text-up" : "bg-down/10 text-down"}`}>
                  {t.type === "BUY" ? "买入" : "卖出"}
                </span>
                {t.forced && <span className="text-[10px] text-up font-bold">被银行清仓了</span>}
                <span className="font-bold">{t.company.name}</span>
                <span className="ml-auto text-xs">
                  {revealed ? (
                    <span className="text-stone-500">
                      {t.shares.toFixed(2)} 股 @ {t.price.toFixed(2)}
                    </span>
                  ) : (
                    <span className="text-stone-300" title="金额延迟 1 个 tick 公开">
                      🔒 待公开
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function weekStart(): Date {
  const d = new Date();
  const day = d.getDay() === 0 ? 7 : d.getDay();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (day - 1));
}
