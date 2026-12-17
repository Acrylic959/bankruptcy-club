// 贷款与利息逻辑（核心计算为纯函数）
// v2：强制平仓已删除（破产判定见 core/run.ts isBankrupt / core/runDb.ts）

import { DEBT_WARN_RATIO, DEBT_BANKRUPT_RATIO, LOAN_CREDIT_LIMIT, LOAN_TICK_RATE } from "@/config/tuning";
import { assertFinite } from "./random";
import { HoldingLike, holdingsValue, debtRatio } from "./portfolio";

/** 每 tick 计提利息：本金与利息均滚入累计利息（简单单利计在 accruedInterest 上） */
export function accrueInterest(
  debt: number,
  accruedInterest: number
): { accruedInterest: number; delta: number } {
  const delta = debt * LOAN_TICK_RATE;
  return {
    accruedInterest: assertFinite(accruedInterest + delta, "accrueInterest"),
    delta,
  };
}

/** 剩余授信 */
export function remainingCredit(debt: number): number {
  return Math.max(0, LOAN_CREDIT_LIMIT - debt);
}

/** 校验借款请求 */
export function validateBorrow(debt: number, amount: number): void {
  if (amount <= 0) throw new Error("借款金额必须为正数");
  if (amount > remainingCredit(debt)) {
    throw new Error(`超出授信额度，剩余可借 ${(remainingCredit(debt) / 10000).toFixed(1)} 万`);
  }
}

/** 计算应还金额：任意金额还款，优先还利息 */
export function planRepay(
  debt: number,
  accruedInterest: number,
  amount: number
): { repayInterest: number; repayPrincipal: number } {
  const totalOwed = debt + accruedInterest;
  const pay = Math.min(Math.max(amount, 0), totalOwed);
  const repayInterest = Math.min(pay, accruedInterest);
  const repayPrincipal = pay - repayInterest;
  return { repayInterest, repayPrincipal };
}

/** 负债状态：normal / warning(>70%) / danger(>90%，v2 触发破产判定) */
export function debtStatus(
  holdings: HoldingLike[],
  priceOf: (id: string) => number,
  cash: number,
  debt: number,
  accruedInterest: number
): "normal" | "warning" | "danger" {
  const ratio = debtRatio(debt, accruedInterest, holdingsValue(holdings, priceOf) + cash);
  if (ratio > DEBT_BANKRUPT_RATIO) return "danger";
  if (ratio > DEBT_WARN_RATIO) return "warning";
  return "normal";
}
