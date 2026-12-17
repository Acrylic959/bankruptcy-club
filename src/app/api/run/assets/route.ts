import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionPlayer } from "@/lib/auth";
import { ensureSeason, getPlayerRun, buyMarketEstate } from "@/core/runDb";
import type { LockedStock, RunEstate } from "@/core/run";
import { lockedStocksValue, estatesValue } from "@/core/run";
import { estateMarketForRotation } from "@/config/content";
import { ESTATE_WEEKLY_RENT_RATE } from "@/config/tuning";

export const dynamic = "force-dynamic";

const SECTOR_EMOJI: Record<string, string> = {
  PLATFORM: "🏢",
  HARDWARE: "🖥️",
  CONTENT: "🎬",
  GAMING: "🎮",
};

function parseJson<T>(s: string, fb: T): T {
  try {
    const p = JSON.parse(s);
    if (Array.isArray(fb)) return (Array.isArray(p) ? p : fb) as T;
    if (p && typeof p === "object") return { ...(fb as object), ...p } as T;
    return fb;
  } catch {
    return fb;
  }
}

// 资产/身家总览 GET：run 全量资产明细 + 可购物业 + 收租/抵押视角
export async function GET() {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  const season = await ensureSeason();
  const run = await db.playerRun.findFirst({
    where: { seasonId: season.id, playerId: player.id, status: { in: ["ACTIVE", "BANKRUPT"] } },
    include: { ceo: true },
  });
  if (!run) return NextResponse.json({ error: "还没有进行中的 run", run: null, status: "NO_RUN" });

  const holdings = await db.holding.findMany({ where: { playerId: player.id } });
  const companies = await db.company.findMany();
  const priceMap = new Map(companies.map((c) => [c.id, { price: c.currentPrice, name: c.name, sector: c.sector }]));
  const lockedStocks = parseJson<LockedStock[]>(run.stocksJson, []);
  const estates = parseJson<RunEstate[]>(run.estatesJson, []);

  const stocks = holdings
    .filter((h) => h.shares > 0)
    .map((h) => {
      const info = priceMap.get(h.companyId);
      const price = info?.price ?? 0;
      const avgCost = h.avgCost ?? 0;
      const costBasis = avgCost * h.shares;
      const pnl = price * h.shares - costBasis;
      const pnlPct = costBasis > 0 ? pnl / costBasis : 0;
      return {
        companyId: h.companyId,
        name: info?.name ?? h.companyId,
        sector: info?.sector ?? "",
        emblem: SECTOR_EMOJI[info?.sector ?? ""] ?? "🏢",
        shares: h.shares,
        price,
        value: h.shares * price,
        avgCost,
        costBasis,
        pnl,
        pnlPct, // v5 #3：自买入(加权成本)以来的浮动盈亏收益率
      };
    })
    .sort((a, b) => b.value - a.value);

  const stockValue = stocks.reduce((s, x) => s + x.value, 0);
  const lockedValue = lockedStocksValue(lockedStocks);
  const estateValue = estatesValue(estates);
  const cash = run.cash + run.frozenCash;
  const debtTotal = run.debt + run.accruedInterest;
  const assets = cash + stockValue + lockedValue + estateValue;
  const netWorth = assets - debtTotal;
  const runView = await getPlayerRun(player.id);

  // v5 #9：购置市场改为「基础虚构 + 省会地标」全池按轮次确定性轮换上架
  const market = estateMarketForRotation(run.roundIndex).map((m) => {
    const owned = estates.some((e) => e.name === m.name);
    const weekly = m.value * ESTATE_WEEKLY_RENT_RATE;
    return { ...m, weekly, owned, canAfford: m.value <= run.cash };
  });

  return NextResponse.json({
    run: runView,
    status: run.status,
    ceo: { codename: run.ceo.codename },
    summary: {
      cash: run.cash,
      frozenCash: run.frozenCash,
      stockValue,
      lockedValue,
      estateValue,
      debt: run.debt,
      accruedInterest: run.accruedInterest,
      debtTotal,
      assets,
      netWorth,
    },
    stocks,
    lockedStocks,
    estates: estates.map((e) => {
      const weekly = e.value * e.weeklyRentRate;
      return { ...e, weekly };
    }),
    market,
  });
}

// 购置地产 POST { estateId }
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  try {
    const { estateId } = (await req.json()) as { estateId?: string };
    if (!estateId) return NextResponse.json({ error: "缺少 estateId" }, { status: 400 });
    const result = await buyMarketEstate(player.id, estateId);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "购置失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
