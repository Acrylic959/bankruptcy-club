// 交易服务：档位市价单（买入/卖出），无键盘输入，全部走档位百分比

import { db } from "@/lib/db";
import { getTickIndex } from "@/core/tick";
import { planBuy, planSell, validateBuyPct, validateSellPct } from "@/core/portfolio";
import { FEE_RATE } from "@/config/tuning";
import { mortgageLockOf, validateSellAgainstMortgage } from "@/core/run";

/** 取玩家当前进行中的 v2 run（含轮次与每股最近交易轮记录）。无 run 返回 null（v1 遗留不限制） */
async function currentRun(playerId: string) {
  const season = await db.weeklySeason.findFirst({ where: { status: "ACTIVE" } });
  const run = await db.playerRun.findFirst({
    where: { seasonId: season?.id, playerId, status: "ACTIVE" },
    select: { id: true, roundIndex: true, tradedRoundsJson: true },
  });
  return run;
}

/** 每股每轮限一次交易：本轮已买/卖过该股 → 返回拒绝文案 */
async function roundTradeGuard(playerId: string, companyId: string): Promise<string | null> {
  const run = await currentRun(playerId);
  if (!run) return null; // 无 v2 run 不限制
  try {
    const traded = JSON.parse(run.tradedRoundsJson) as Record<string, number>;
    if (traded[companyId] === run.roundIndex) {
      return "这只股票这一轮已经交易过了，点「下一轮」之后才能再操作";
    }
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * v4 银行·抵押锁定卖出校验：run 玩家欠着银行贷款时，卖出正股不得让「非现金可押净值」
 * 跌破负债覆盖线（股票正被质押给银行）。返回拒绝文案或 null（放行）。
 */
async function mortgageSellGuard(
  playerId: string,
  sellCompanyId: string,
  sellShares: number,
  price: number
): Promise<string | null> {
  const season = await db.weeklySeason.findFirst({ where: { status: "ACTIVE" } });
  const run = await db.playerRun.findFirst({
    where: { seasonId: season?.id, playerId, status: "ACTIVE" },
  });
  if (!run || run.debt + run.accruedInterest <= 0) return null; // 无 run / 无负债不锁定
  const [holdings, companies] = await Promise.all([
    db.holding.findMany({ where: { playerId } }),
    db.company.findMany({ select: { id: true, currentPrice: true } }),
  ]);
  const priceMap = new Map(companies.map((c) => [c.id, c.currentPrice]));
  // 全部正股市值（不含本次将卖的部分，方便先算卖出前的 lock，再用 sellValue 校验）
  let stockValue = 0;
  for (const h of holdings) stockValue += h.shares * (priceMap.get(h.companyId) ?? 0);
  // 本次卖出对 run 的市值口径：trade 用的是 player 镜像，价格传参兜底
  const locked = JSON.parse(run.stocksJson || "[]") as Array<{ amount: number }>;
  const estates = JSON.parse(run.estatesJson || "[]") as Array<{ value: number }>;
  const lockedValue = locked.reduce((s, l) => s + (l.amount ?? 0), 0);
  const estatesValueT = estates.reduce((s, e) => s + (e.value ?? 0), 0);
  const lock = mortgageLockOf({
    stockMarketV: stockValue,
    lockedMarketV: lockedValue,
    estateMarketV: estatesValueT,
    debt: run.debt,
    accruedInterest: run.accruedInterest,
  });
  const sellValue = sellShares * price;
  return validateSellAgainstMortgage(lock, sellValue);
}

/** 交易成功后记录本轮已交易该股 */
async function markTraded(playerId: string, companyId: string) {
  const run = await currentRun(playerId);
  if (!run) return;
  let traded: Record<string, number> = {};
  try {
    traded = JSON.parse(run.tradedRoundsJson) as Record<string, number>;
  } catch {
    /* ignore */
  }
  traded[companyId] = run.roundIndex;
  await db.playerRun.update({ where: { id: run.id }, data: { tradedRoundsJson: JSON.stringify(traded) } });
}

/** 交易后重置该玩家 active run 的躺平计时器（若有 v2 run） */
async function touchActiveRun(playerId: string, tickIndex: number) {
  await db.playerRun.updateMany({
    where: { playerId, status: "ACTIVE" },
    data: { lastActionTick: tickIndex },
  });
}

/**
 * v2 run 现金同步：v1 交易台读写的是 player.cash 镜像，需把同样金额变动写进 run.cash，
 * 否则点「下一轮」时 run.cash 会把交易抹掉（买入变免费、卖出被吞）。
 */
async function syncRunCash(playerId: string, deltaCash: number) {
  const run = await currentRun(playerId);
  if (!run) return;
  await db.playerRun.update({
    where: { id: run.id },
    data: { cash: { increment: deltaCash } },
  });
}

export interface TradeResult {
  type: "BUY" | "SELL";
  companyName: string;
  shares: number;
  price: number;
  fee: number;
  /** BUY: 花费；SELL: 到手 */
  amount: number;
  forced?: boolean;
  /** v6-D：买入档位预算超过剩余流通盘 → 已按总股本上限截断成交 */
  capped?: boolean;
}

/** 按档位买入：budget = 现金 × pct */
export async function buyStock(playerId: string, companyId: string, pct: number): Promise<TradeResult> {
  validateBuyPct(pct);
  const guardMsg = await roundTradeGuard(playerId, companyId);
  if (guardMsg) throw new Error(guardMsg);
  const [player, company] = await Promise.all([
    db.player.findUniqueOrThrow({ where: { id: playerId } }),
    db.company.findUniqueOrThrow({ where: { id: companyId } }),
  ]);

  const budget = player.cash * pct;
  let { shares, cost, fee } = planBuy(company.currentPrice, budget);

  // 维护加权平均成本：新均价 = (旧股数×旧均价 + 新股份额成本) / 新总股数
  const cur = await db.holding.findUnique({ where: { playerId_companyId: { playerId, companyId } } });
  const curShares = cur?.shares ?? 0;
  const curAvg = cur?.avgCost ?? company.currentPrice;

  // v6-D 单玩家持仓总股本封顶：有股本模型的公司（7 家控股公司 totalShares>0），
  // 任何玩家自己累计持仓不得超过总股本 100%（控股 CEO 51% 起点最多增持到 100%，
  // 不会溢出 >100%；跌破 51% 后回补空间同样受此保护）。
  // 注：口径为「单个玩家」，不做全网合计 —— 多玩家自由交易下全网可历史超发，
  // 若按全网封顶会误伤正常买入与控股回补。
  let capped = false;
  if ((company.totalShares ?? 0) > 0) {
    const total = company.totalShares as number;
    if (curShares >= total - 1e-6) {
      throw new Error(`你已持有 ${company.name} 全部流通股（总股本 ${total.toLocaleString()} 股 = 100%），无法再买入`);
    }
    const free = total - curShares;
    if (shares > free + 1e-6) {
      shares = Math.floor(free * 1e4) / 1e4; // 截断到「总股本 100%」剩余可买
      fee = shares * company.currentPrice * FEE_RATE;
      cost = shares * company.currentPrice + fee;
      capped = true;
    }
  }
  if (shares <= 0) {
    throw new Error(capped ? `${company.name} 剩余可买份额过小，无法成交` : "现金不足，买不起任何份额");
  }

  const tickIndex = await getTickIndex();
  const newShares = curShares + shares;
  const avgCost = newShares > 0 ? (curShares * curAvg + shares * company.currentPrice) / newShares : company.currentPrice;

  await db.$transaction([
    db.player.update({ where: { id: playerId }, data: { cash: { decrement: cost } } }),
    db.holding.upsert({
      where: { playerId_companyId: { playerId, companyId } },
      update: { shares: { increment: shares }, avgCost },
      create: { playerId, companyId, shares, avgCost },
    }),
    db.transaction.create({
      data: { playerId, companyId, type: "BUY", shares, price: company.currentPrice, fee, tickIndex },
    }),
  ]);

  await touchActiveRun(playerId, tickIndex);
  await markTraded(playerId, companyId);
  await syncRunCash(playerId, -cost); // 保持 run.cash 与 player.cash 镜像一致
  return { type: "BUY", companyName: company.name, shares, price: company.currentPrice, fee, amount: cost, capped };
}

/** 按档位卖出：shares = 持仓 × pct */
export async function sellStock(playerId: string, companyId: string, pct: number): Promise<TradeResult> {
  validateSellPct(pct);
  const guardMsg = await roundTradeGuard(playerId, companyId);
  if (guardMsg) throw new Error(guardMsg);
  const [holding, company] = await Promise.all([
    db.holding.findUnique({ where: { playerId_companyId: { playerId, companyId } } }),
    db.company.findUniqueOrThrow({ where: { id: companyId } }),
  ]);
  const owned = holding?.shares ?? 0;
  if (owned <= 1e-6) throw new Error("没有持仓可卖");

  let shares = Math.floor(owned * pct * 1e4) / 1e4;
  // 100% 档位直接清仓，避免浮点残渣
  if (pct === 1) shares = owned;
  if (shares <= 0) throw new Error("卖出份额过小");

  // v4 银行·抵押锁定：卖出不得让质押中的抵押物跌破负债覆盖线
  const mortgageMsg = await mortgageSellGuard(playerId, companyId, shares, company.currentPrice);
  if (mortgageMsg) throw new Error(mortgageMsg);

  const { proceeds, fee } = planSell(company.currentPrice, shares);
  const tickIndex = await getTickIndex();

  await db.$transaction([
    db.holding.update({
      where: { playerId_companyId: { playerId, companyId } },
      data: { shares: pct === 1 ? 0 : { decrement: shares } },
    }),
    db.player.update({ where: { id: playerId }, data: { cash: { increment: proceeds } } }),
    db.transaction.create({
      data: { playerId, companyId, type: "SELL", shares, price: company.currentPrice, fee, tickIndex },
    }),
  ]);

  await touchActiveRun(playerId, tickIndex);
  await markTraded(playerId, companyId);
  await syncRunCash(playerId, proceeds); // 保持 run.cash 与 player.cash 镜像一致
  return { type: "SELL", companyName: company.name, shares, price: company.currentPrice, fee, amount: proceeds };
}

/** 贷款：一次性借任意额度（≤ 剩余授信） */
export async function borrow(playerId: string, amount: number): Promise<number> {
  const player = await db.player.findUniqueOrThrow({ where: { id: playerId } });
  const remaining = 1_000_000 - player.debt; // LOAN_CREDIT_LIMIT
  if (amount <= 0 || amount > remaining) throw new Error(`可借额度 0 ~ ${remaining} 游戏币`);

  await db.$transaction([
    db.player.update({
      where: { id: playerId },
      data: { cash: { increment: amount }, debt: { increment: amount } },
    }),
    db.loan.create({
      data: { playerId, principal: amount, dailyRate: 0.005 },
    }),
  ]);
  return amount;
}

/** 还款：任意金额，优先还利息 */
export async function repay(playerId: string, amount: number): Promise<{ interest: number; principal: number }> {
  const player = await db.player.findUniqueOrThrow({ where: { id: playerId } });
  const totalOwed = player.debt + player.accruedInterest;
  if (totalOwed <= 0) throw new Error("没有待还贷款");
  const pay = Math.min(Math.max(amount, 0), totalOwed, player.cash);
  if (pay <= 0) throw new Error("现金不足或金额非法");

  const interest = Math.min(pay, player.accruedInterest);
  const principal = pay - interest;
  await db.$transaction([
    db.player.update({
      where: { id: playerId },
      data: {
        cash: { decrement: pay },
        debt: { decrement: principal },
        accruedInterest: { decrement: interest },
      },
    }),
  ]);
  return { interest, principal };
}
