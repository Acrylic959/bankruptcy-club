// 股市交易 · 独立选股台（v6：妖股下线，全场现实大厂股；产业风向区已移除，行情页只做行情+持仓）
// 破产俱乐部语境：这里是你观察大厂世界的窗口，也可能成为你资金的最大排水口（追涨杀跌）。

import Link from "next/link";
import { db } from "@/lib/db";
import { fmtPct, fmtMoney } from "@/lib/format";
import CompanyBadge from "@/components/CompanyBadge";
import BackBar from "@/components/BackBar";
import { getSessionPlayer } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function TradePage() {
  const player = await getSessionPlayer();
  const companies = await db.company.findMany({ orderBy: [{ listed: "desc" }, { basePrice: "desc" }] });

  const prevPrice = (historyJson: string) => {
    try {
      const h = JSON.parse(historyJson) as Array<{ t: number; p: number }>;
      return h.length >= 2 ? h[h.length - 2].p : h[0]?.p;
    } catch {
      return undefined;
    }
  };

  const listed = companies.filter((c) => c.listed);

  // 我的持仓（置顶）：当前玩家的持仓 + 现价与盈亏
  const myHoldings = player
    ? await db.holding.findMany({
        where: { playerId: player.id, shares: { gt: 1e-6 } },
        include: { company: true },
      })
    : [];
  const myHoldingRows = myHoldings.map((h) => {
    const price = h.company.currentPrice;
    const avgCost = h.avgCost && h.avgCost > 0 ? h.avgCost : price;
    const value = h.shares * price;
    const pnl = value - avgCost * h.shares;
    const pnlPct = avgCost * h.shares > 0 ? pnl / (avgCost * h.shares) : 0; // v5 #3
    return { companyId: h.companyId, name: h.company.name, sector: h.company.sector, shares: h.shares, price, avgCost, value, pnl, pnlPct };
  });
  const myHoldingsValue = myHoldingRows.reduce((s, r) => s + r.value, 0);

  const stockRow = (c: (typeof companies)[number]) => {
    const prev = prevPrice(c.priceHistoryJson);
    const chg = prev && prev > 0 ? (c.currentPrice - prev) / prev : 0;
    return (
      <Link
        key={c.id}
        href={`/company/${c.id}`}
        className="rounded-2xl bg-white p-3 flex items-center gap-3 shadow-card hover:shadow-cardhover transition"
      >
        <CompanyBadge name={c.name} sector={c.sector} size={40} />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-[15px] truncate">{c.name}</p>
          <p className="text-xs text-applegray mt-0.5">基准 {c.basePrice} · 实时 {c.currentPrice.toFixed(2)}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="font-black">{c.currentPrice.toFixed(2)}</p>
          <p className={`text-xs font-bold ${chg >= 0 ? "text-up" : "text-down"}`}>{fmtPct(chg)}</p>
        </div>
      </Link>
    );
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <BackBar label="返回经营主场" backHref="/" />
      {/* hero */}
      <section className="text-center py-6">
        <p className="text-[11px] font-bold text-primary uppercase tracking-widest">Stock Desk</p>
        <h1 className="hero-title text-3xl sm:text-4xl mt-1">全场现实大厂股，追涨杀跌自己选。</h1>
        <p className="text-sm text-applegray mt-3 max-w-xl mx-auto leading-relaxed">
          破产俱乐部的独立股市交易台。下方是<b>全场行情</b>——点任意一只进入公司页查看新闻与下单；
          涨跌都是真实的大厂命运，别跟钱讲感情。
        </p>
      </section>

      {/* 我的持仓 · 置顶 */}
      {myHoldingRows.length > 0 && (
        <section className="rounded-[28px] border-2 border-primary/20 bg-gradient-to-br from-primary/5 to-transparent p-4">
          <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
            <h2 className="text-sm font-black text-stone-700">💼 我的持仓 · 置顶</h2>
            <span className="text-xs font-bold text-applegray">合计市值 ¥{fmtMoney(myHoldingsValue)}</span>
          </div>
          <div className="space-y-2">
            {myHoldingRows.map((r) => (
              <Link
                key={r.companyId}
                href={`/company/${r.companyId}`}
                className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card hover:shadow-cardhover transition"
              >
                <CompanyBadge name={r.name} sector={r.sector} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-[15px] truncate">{r.name}</p>
                  <p className="text-xs text-applegray mt-0.5">
                    {r.shares.toFixed(2)} 股 · 成本 {r.avgCost.toFixed(2)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-black">¥{fmtMoney(r.value)}</p>
                  <p className={`text-xs font-black ${r.pnl >= 0 ? "text-up" : "text-down"}`}>
                    {r.pnl >= 0 ? "浮盈 +" : "浮亏 -"}¥{fmtMoney(Math.abs(r.pnl))}
                    <span className="opacity-80"> ({r.pnl >= 0 ? "+" : ""}{(r.pnlPct * 100).toFixed(1)}%)</span>
                  </p>
                </div>
              </Link>
            ))}
          </div>
          <p className="text-[11px] text-applegray mt-2.5">点持仓可进入公司页加仓或割肉。追涨杀跌，别跟它讲感情。</p>
        </section>
      )}

      {/* 行情区 */}
      <section>
        <h2 className="text-sm font-black text-stone-500 mb-3">🏢 全场行情 · 现实大厂股</h2>
        {listed.length === 0 ? (
          <p className="rounded-2xl bg-white p-4 text-sm text-applegray shadow-card">暂无已上市公司</p>
        ) : (
          <div className="space-y-2.5">{listed.map(stockRow)}</div>
        )}
      </section>

      {!player && (
        <div className="rounded-2xl bg-white p-6 text-center shadow-card">
          <p className="text-sm text-applegray mb-3">登录后即可下单买卖</p>
          <Link href="/login" className="btn-primary text-sm">去登录</Link>
        </div>
      )}
    </div>
  );
}
