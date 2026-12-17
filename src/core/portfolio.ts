// 净资产计算与交易校验（纯函数）

import { FEE_RATE, BUY_PRESETS, SELL_PRESETS } from "@/config/tuning";
import { assertFinite } from "./random";

export interface HoldingLike {
  companyId: string;
  shares: number;
}

/** 身家 = Σ(持股 × 现价) + 现金 − (负债本金 + 累计利息) */
export function computeNetWorth(
  holdings: HoldingLike[],
  priceOf: (companyId: string) => number,
  cash: number,
  debt: number,
  accruedInterest: number
): number {
  let marketValue = 0;
  for (const h of holdings) {
    marketValue += h.shares * priceOf(h.companyId);
  }
  return assertFinite(
    marketValue + cash - debt - accruedInterest,
    "computeNetWorth"
  );
}

/** 持仓市值 */
export function holdingsValue(holdings: HoldingLike[], priceOf: (id: string) => number): number {
  return assertFinite(
    holdings.reduce((s, h) => s + h.shares * priceOf(h.companyId), 0),
    "holdingsValue"
  );
}

/** 总资产 = 持仓市值 + 现金（负债率分母） */
export function totalAssets(
  holdings: HoldingLike[],
  priceOf: (id: string) => number,
  cash: number
): number {
  return holdingsValue(holdings, priceOf) + cash;
}

/** 负债率 = (本金+利息) / 总资产；无资产时视为 1（满负债） */
export function debtRatio(
  debt: number,
  accruedInterest: number,
  assets: number
): number {
  if (assets <= 0) return debt + accruedInterest > 0 ? 1 : 0;
  return (debt + accruedInterest) / assets;
}

/** 校验买入（股市投资）档位合法 */
export function validateBuyPct(pct: number): number {
  if (!BUY_PRESETS.includes(pct)) {
    throw new Error(`非法买入档位：${pct}`);
  }
  return pct;
}

/** 校验卖出档位合法 */
export function validateSellPct(pct: number): number {
  if (!SELL_PRESETS.includes(pct)) {
    throw new Error(`非法卖出档位：${pct}`);
  }
  return pct;
}

/** 计算买入：预算金额 → 手续费 → 可买股数（保留 4 位小数） */
export function planBuy(price: number, budget: number): { shares: number; cost: number; fee: number } {
  if (price <= 0) throw new Error("价格非法，无法买入");
  const fee = budget * FEE_RATE;
  const shares = Math.floor(((budget - fee) / price) * 1e4) / 1e4;
  const cost = shares * price + fee;
  return { shares: assertFinite(shares, "planBuy.shares"), cost: assertFinite(cost, "planBuy.cost"), fee };
}

/** 计算卖出：股数 → 到手金额（扣手续费） */
export function planSell(price: number, shares: number): { proceeds: number; fee: number } {
  const gross = shares * price;
  const fee = gross * FEE_RATE;
  return { proceeds: assertFinite(gross - fee, "planSell.proceeds"), fee };
}
