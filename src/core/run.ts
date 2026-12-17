// v2《破产俱乐部》run 核心计算（纯函数）
// 资产包生成、净资产（复用 v1 computeNetWorth 公式）、破产判定、复活校验

import { PACK_TOTAL, REVIVES_PER_SEASON, DEBT_BANKRUPT_RATIO, ESTATE_WEEKLY_RENT_RATE, BLIND_BOX_ZERO_RATE, BLIND_BOX_RETURN_MULT, COURAGE_BOX_MULT, SPLURGE_PER_ROUND_LIMIT, SPLURGE_QUOTA_PCT, SPLURGE_QUOTA_MAX_CARRY_ROUNDS, INFLATION_TAX_PER_TICK, IDLE_PENALTY_TICKS, IDLE_PENALTY_RATE, IDLE_BANKRUPT_TICKS, COLLATERAL_RATE_CASH, COLLATERAL_RATE_STOCK, COLLATERAL_RATE_LOCKED, COLLATERAL_RATE_ESTATE, LEVERAGE_MULT, REPAY_CREDIT_MULT, WIND_JACKPOT_MULT, WIND_PCT_TIERS, WIND_NEWS_IMPACT, WIND_NEWS_MAX_SHIFT, AUCTION_PLEDGE_RATE, AUCTION_WIN_RATE, AUCTION_WIN_MULT, AUCTION_FAIL_MULT, AUCTION_SETTLE_RATE, AUCTION_FEE_RATE } from "@/config/tuning";
import type { CeoAssetPack, EstateSeed, SplurgeItem, CeoSkillId } from "@/config/content";
import { WIND_DEFAULT_JACKPOT_RATE } from "@/config/content";
import { assertFinite } from "./random";
import { computeNetWorth, debtRatio, HoldingLike } from "./portfolio";

/** run 内嵌地产（spec §3 结构）。auction 非空 = 正在拍卖流程中（下轮开锤） */
export interface RunEstate {
  tier: number;
  name: string;
  value: number;
  weeklyRentRate: number;
  decorated: boolean;
  /** 拍卖抵押状态：pledge = 送拍时已到账的抵押款，startedRound = 送拍的玩家轮次 */
  auction?: { pledge: number; startedRound: number };
}

/** 锁定股权（搬不走的包袱，计入净资产，不可卖） */
export interface LockedStock {
  name: string;
  amount: number;
}

/**
 * 从 CEO 资产包生成 run 初始资产（纯函数）。
 * 正股按当前价折算成股数（写入 v1 Holding）；锁定股权与地产写入 stocksJson/estatesJson。
 */
export function buildRunAssets(
  pack: CeoAssetPack,
  priceOf: (companyId: string) => number
): {
  cash: number;
  stocks: Array<{ companyId: string; shares: number }>;
  lockedStocks: LockedStock[];
  estates: RunEstate[];
} {
  const stocks = pack.stocks.map((s) => {
    const price = priceOf(s.companyId);
    if (!(price > 0)) throw new Error(`公司 ${s.companyId} 价格非法，无法折算股数`);
    return { companyId: s.companyId, shares: Math.floor((s.amount / price) * 1e4) / 1e4 };
  });
  const estates: RunEstate[] = pack.estates.map((e: EstateSeed) => ({
    tier: e.tier,
    name: e.name,
    value: e.value,
    weeklyRentRate: ESTATE_WEEKLY_RENT_RATE,
    decorated: e.decorated ?? false,
  }));
  return {
    cash: assertFinite(pack.cash, "buildRunAssets.cash"),
    stocks,
    lockedStocks: pack.lockedStocks.map((l) => ({ name: l.name, amount: l.amount })),
    estates,
  };
}

/** 地产总估值 */
export function estatesValue(estates: RunEstate[]): number {
  return assertFinite(estates.reduce((s, e) => s + e.value, 0), "estatesValue");
}

/** 锁定股权总估值 */
export function lockedStocksValue(locked: LockedStock[]): number {
  return assertFinite(locked.reduce((s, l) => s + l.amount, 0), "lockedStocksValue");
}

/** 每 tick 地产租金（进水口）：周租金 = Σ value × weeklyRentRate，按 tick 摊派 */
export function estatesRentPerTick(estates: RunEstate[], ticksPerWeek: number): number {
  if (ticksPerWeek <= 0) return 0;
  return assertFinite(
    estates.reduce((s, e) => s + e.value * e.weeklyRentRate, 0) / ticksPerWeek,
    "estatesRentPerTick"
  );
}

export interface RunNetWorthArgs {
  holdings: HoldingLike[];
  priceOf: (companyId: string) => number;
  cash: number;
  lockedStocks: LockedStock[];
  estates: RunEstate[];
  debt: number;
  accruedInterest: number;
}

/**
 * run 净资产 = Σ(正股市值) + 现金 + 地产估值 + 锁定股权 − (负债 + 利息)
 * 正股部分复用 v1 computeNetWorth，保证判定与展示零漂移（spec §7）。
 */
export function computeRunNetWorth(args: RunNetWorthArgs): number {
  const base = computeNetWorth(args.holdings, args.priceOf, args.cash, args.debt, args.accruedInterest);
  return assertFinite(base + estatesValue(args.estates) + lockedStocksValue(args.lockedStocks), "computeRunNetWorth");
}

/** 破产判定：netWorth ≤ 0 或 负债/总资产 > 90%（spec §7） */
export function isBankrupt(
  netWorth: number,
  debt: number,
  accruedInterest: number,
  assets: number
): boolean {
  if (netWorth <= 0) return true;
  return debtRatio(debt, accruedInterest, assets) > DEBT_BANKRUPT_RATIO;
}

/** 复活校验（纯函数）：返回 null 表示允许，否则为拒绝文案。复活次数不设上限，随时可以卷土重来。 */
export function validateRevive(revivesUsed: number, status: string): string | null {
  if (status !== "BANKRUPT") return "只有破产的 run 才能复活";
  return null;
}

/** 资产包总额校验（seed/生成时防御） */
export function validatePackTotal(pack: CeoAssetPack): boolean {
  const sum =
    pack.cash +
    pack.stocks.reduce((s, x) => s + x.amount, 0) +
    pack.lockedStocks.reduce((s, x) => s + x.amount, 0) +
    pack.estates.reduce((s, x) => s + x.value, 0);
  return Math.abs(sum - PACK_TOTAL) < 1;
}

// ============================================================
// v2 M3 排水口纯函数区
// ============================================================

// ---------------- 排水口 2：风口投资（原风口盲盒） ----------------

/** 待结算风口投资（run 内嵌）。projectId 指向 WIND_POOL；旧数据无 projectId 则走遗留参数 */
export interface PendingBox {
  amount: number;
  placedRound: number; // 投入时的玩家轮次（player-run roundIndex）
  placedTick: number; // 投入时全局 tick（兼容旧结算：仍在场但轮次驱动的兜底）
  project: string; // 项目名（纯展示）
  projectId?: string;
  emoji?: string;
  courage: boolean; // 雷总 COURAGE_BOX：回本倍率放大
  zeroRate?: number; // 归零率（来自项目或遗留默认）
  returnMult?: [number, number]; // 回本倍率区间
  jackpotRate?: number; // 巨额收益(头奖)命中率（投入时固化，跨周结算安全）
  jackpotMult?: [number, number]; // 头奖回本倍率区间
}

/** 结算结果分类：零回本(亏光) / 普通回本(可能小赚或亏) / 头奖(巨额回款) */
export type WindOutcome = "zero" | "back" | "jackpot";

/** 投风口投资校验 v2：pct 必须命中资产百分比档位之一（10% / 20% / 30%） */
export function validateWindInvestPct(pct: number): string | null {
  if (!(pct > 0)) return "投资比例必须大于 0";
  const ok = WIND_PCT_TIERS.some((t) => Math.abs(pct - t) < 1e-9);
  if (!ok) return "风口投资只支持 10% / 20% / 30% 三档（请点下方比例按钮）";
  return null;
}

/**
 * 结算一个风口投资：roll 决定归零 / 普通回本 / 巨额头奖。
 * 分布（按 roll∈[0,1)）：
 *   roll < zeroRate                                   → 归零（亏光）
 *   zeroRate ≤ roll < zeroRate + jackpotRate          → 巨额头奖（return 大头奖倍率，可能数亿）
 *   其余                                              → 普通回本（项目回报区间）
 * 头奖倍率上限：courage 的雷总同样放大 COURAGE_BOX_MULT。
 */
export function settleBlindBox(
  box: PendingBox,
  roll: number
): { returned: number; lost: number; outcome: WindOutcome } {
  const zeroRate = box.zeroRate ?? BLIND_BOX_ZERO_RATE;
  if (roll < zeroRate) {
    return { returned: 0, lost: assertFinite(box.amount, "windinvest.lost"), outcome: "zero" };
  }
  // 巨额头奖区间（雷总·头铁接盘：整个区间 ×0.5，头奖也缩水）
  const jackpotRate = box.jackpotRate ?? WIND_DEFAULT_JACKPOT_RATE;
  let jLow = box.jackpotMult?.[0] ?? WIND_JACKPOT_MULT[0];
  let jHigh = box.jackpotMult?.[1] ?? WIND_JACKPOT_MULT[1];
  if (box.courage) {
    jLow = jLow * COURAGE_BOX_MULT;
    jHigh = jHigh * COURAGE_BOX_MULT;
  }
  if (roll < zeroRate + jackpotRate) {
    if (jHigh < jLow) jHigh = jLow;
    const jt = (roll - zeroRate) / Math.max(1e-9, jackpotRate); // 0..1
    const jMult = jLow + (jHigh - jLow) * jt;
    const returned = assertFinite(box.amount * jMult, "windinvest.jackpot");
    return { returned, lost: 0, outcome: "jackpot" };
  }
  // 普通回本：在项目回报区间内取随机（简单映射 roll），雷总把整个区间 ×0.5（回本砍半）
  let low = box.returnMult?.[0] ?? BLIND_BOX_RETURN_MULT;
  let high = box.returnMult?.[1] ?? BLIND_BOX_RETURN_MULT;
  if (box.courage) {
    low = low * COURAGE_BOX_MULT;
    high = high * COURAGE_BOX_MULT;
  }
  if (high < low) high = low;
  const t = (roll - zeroRate - jackpotRate) / Math.max(1e-9, 1 - zeroRate - jackpotRate); // 0..1 相对位置
  const mult = low + (high - low) * t;
  const returned = assertFinite(box.amount * mult, "windinvest.returned");
  return { returned, lost: Math.max(0, box.amount - returned), outcome: "back" };
}

/** 本轮新闻条目（每轮刷新，用于玩家判断风口风向） */
export interface RoundNewsItem {
  title: string;
  source: string;
  tone: "good" | "bad" | "neutral"; // 利好 / 利空 / 中性
}

/**
 * 风口 × 新闻联动：按项目 newsTag 的题材关键词匹配本轮新闻，统计利好/利空条数，
 * 换算成对「归零率」的偏移——利好降归零率（更容易升值），利空反之。
 * 返回归零率与「升值概率」(1 − 归零率)，供前端展示与下注时固化。
 */
export function windNewsOutlook(
  newsTag: string,
  news: RoundNewsItem[],
  baseZeroRate: number
): { zeroRate: number; upRate: number; good: number; bad: number; shift: number } {
  const keys = newsTag
    .split(/[·、,，/]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  let good = 0;
  let bad = 0;
  for (const n of news) {
    const hit = keys.some((k) => n.title.includes(k)) || n.title.includes(newsTag);
    if (!hit) continue;
    if (n.tone === "good") good++;
    else if (n.tone === "bad") bad++;
  }
  const rawShift = (bad - good) * WIND_NEWS_IMPACT;
  const shift = Math.max(-WIND_NEWS_MAX_SHIFT, Math.min(WIND_NEWS_MAX_SHIFT, rawShift));
  const zeroRate = Math.max(0.05, Math.min(0.95, baseZeroRate + shift));
  return { zeroRate, upRate: 1 - zeroRate, good, bad, shift };
}

// ---------------- 排水口 3：奢靡消费 v2（每轮限购 + 现金 10% 额度逐轮叠加结转） ----------------

/** 消费记录：usedRound = 消费时的玩家轮次（本轮限购判定依据） */
export interface SplurgeSlot {
  itemId: string;
  usedAt: number; // 兼容字段（保留，展示用 epoch ms）
  usedRound: number; // 消费时 run.roundIndex
}

/** 奢靡消费额度状态（run 内嵌 splurgeQuotaJson） */
export interface SplurgeQuotaState {
  available: number; // 当前轮剩余可消费额度
  roundIndex: number; // 该额度所属轮次（用于轮转滚动）
}

/** 玩家每轮可买件数：默认 1，强子 NOBLE_HIRE +1 */
export function splurgePerRoundLimit(skillId: CeoSkillId): number {
  return SPLURGE_PER_ROUND_LIMIT + (skillId === "NOBLE_HIRE" ? 1 : 0);
}

/** 本轮已买件数（按 splurgeSlots 的 usedRound 统计） */
export function purchasedThisRound(slots: SplurgeSlot[], currentRound: number): number {
  return slots.filter((s) => (s.usedRound ?? -1) === currentRound).length;
}

/**
 * 额度轮转：若额度属于旧轮次，则「当轮新增额度(现金×10%) + 结转(上轮未用剩的额度)」。
 * 未花完的额度逐轮叠加保留，总可用额度最多累计 SPLURGE_QUOTA_MAX_CARRY_ROUNDS（5）轮的现金额度。
 * state.roundIndex === currentRound 时原样返回（本轮内多次读写不重复滚）。
 */
export function rollSplurgeQuota(
  state: SplurgeQuotaState | null,
  cash: number,
  currentRound: number
): SplurgeQuotaState {
  const add = Math.max(0, cash * SPLURGE_QUOTA_PCT); // 当轮新增额度 = 现金 × 10%
  if (state && state.roundIndex === currentRound) {
    return { available: Math.max(0, state.available), roundIndex: currentRound };
  }
  const maxCarry = add * (SPLURGE_QUOTA_MAX_CARRY_ROUNDS - 1); // 结转封顶 4 轮，总可用最多 5 轮现金额度
  const carried = state && state.roundIndex < currentRound ? Math.min(Math.max(0, state.available), maxCarry) : 0;
  return { available: add + carried, roundIndex: currentRound };
}

/** 排面值计算：FACE_DOUBLE（校长）×2 */
export function faceGainFor(skillId: CeoSkillId, item: SplurgeItem): number {
  return item.faceGain * (skillId === "FACE_DOUBLE" ? 2 : 1);
}

/** 校验能否消费 v2：现金够 + 本轮件数未超 + 价格不超剩余额度。返回 null=允许，否则拒绝文案 */
export function validateSplurge(
  cash: number,
  quotaAvailable: number,
  item: SplurgeItem,
  slots: SplurgeSlot[],
  skillId: CeoSkillId,
  currentRound: number,
  cost?: number // 实际支付价（小马×2 / 校长×1.5 溢价后可能 > item.price）
): string | null {
  const price = cost ?? item.price;
  if (price > cash) return "现金不够，先卖股票凑排面";
  if (purchasedThisRound(slots, currentRound) >= splurgePerRoundLimit(skillId)) {
    return "本轮排面已经买够了，每轮只能消费一项（下一轮再来）";
  }
  if (price > quotaAvailable) {
    return `超出本轮奢靡额度（剩余 ${(quotaAvailable / 1e8).toFixed(2)} 亿）：每轮额度 = 现金 × 10%，不花可逐轮叠加结转（最多累计 5 轮）`;
  }
  return null;
}

// ---------------- 不动产拍卖抵押（大概率升值，小概率流拍） ----------------

/** 送拍校验：返回 null=允许，否则拒绝文案 */
export function validateAuctionPledge(estate: RunEstate | undefined): string | null {
  if (!estate) return "没有这处地产";
  if (estate.auction) return "这处地产已在拍卖流程中，下轮开锤";
  if (estate.value <= 0) return "这处地产已经不值钱了，拍卖行不收";
  return null;
}

/** 送拍抵押款：估值 × 抵押率（先到账） */
export function auctionPledgeCash(value: number): number {
  return assertFinite(Math.max(0, value * AUCTION_PLEDGE_RATE), "auctionPledgeCash");
}

export interface AuctionOutcome {
  outcome: "sold" | "failed";
  /** sold：成交价（佣金前） */
  finalValue: number;
  /** sold：玩家到手差价（成交价×结算比例 − 已付抵押款） */
  cashGain: number;
  /** failed：流拍后的新估值 */
  newValue: number;
  /** failed：计入负债的手续费 */
  feeDebt: number;
}

/**
 * 开锤结算（纯函数）：roll∈[0,1)。
 * roll < AUCTION_WIN_RATE → 升值成交：成交价 = 估值 × [1.3, 2.2]，拍卖行抽佣金后补差价现金，地产交割移除。
 * 否则 → 流拍贬值：估值缩水至 [0.4, 0.7]，地产退回，手续费（原估值×2%）计入负债。
 */
export function settleAuction(estate: RunEstate, roll: number): AuctionOutcome {
  const value = Math.max(0, estate.value);
  if (roll < AUCTION_WIN_RATE) {
    const t = roll / Math.max(1e-9, AUCTION_WIN_RATE); // 0..1
    const [wLow, wHigh] = AUCTION_WIN_MULT;
    const finalValue = Math.max(1, value * (wLow + (wHigh - wLow) * t));
    const cashGain = assertFinite(Math.max(0, finalValue * AUCTION_SETTLE_RATE - (estate.auction?.pledge ?? 0)), "auction.cashGain");
    return { outcome: "sold", finalValue, cashGain, newValue: finalValue, feeDebt: 0 };
  }
  const t = (roll - AUCTION_WIN_RATE) / Math.max(1e-9, 1 - AUCTION_WIN_RATE);
  const [fLow, fHigh] = AUCTION_FAIL_MULT;
  const newValue = Math.max(1, value * (fLow + (fHigh - fLow) * t));
  const feeDebt = assertFinite(Math.max(0, value * AUCTION_FEE_RATE), "auction.feeDebt");
  return { outcome: "failed", finalValue: value, cashGain: 0, newValue, feeDebt };
}

// ---------------- 排水口 6：现金通胀税 ----------------

/** 每 tick 现金通胀税：现金 × 0.5%（约每周 -8%）。现金 <= 0 时为 0 */
export function inflationTax(cash: number): number {
  if (cash <= 0) return 0;
  return assertFinite(cash * INFLATION_TAX_PER_TICK, "inflationTax");
}

// ---------------- 躺平惩罚（「闲得发慌」机制） ----------------

/**
 * 判断是否触发躺平惩罚：连续 IDLE_PENALTY_TICKS 个 tick 无任何操作。
 * @param lastActionTick 玩家最后一次操作的 tick 序号（开局记为开局 tick）
 * @param tickIndex 当前 tick 序号
 * @returns 连续闲置的 tick 数（>= IDLE_PENALTY_TICKS 触发），否则 0
 */
export function idleStreakTicks(lastActionTick: number, tickIndex: number): number {
  return Math.max(0, tickIndex - lastActionTick);
}

/**
 * 躺平惩罚金额：净资产 × IDLE_PENALTY_RATE。
 * 老板一闲就乱来——瞎投风口、乱买热搜、冲动消费，一次性大额罚没。
 */
export function idlePenaltyAmount(netWorth: number): number {
  if (netWorth <= 0) return 0;
  return assertFinite(netWorth * IDLE_PENALTY_RATE, "idlePenaltyAmount");
}

/**
 * 是否因躺平直接破产：连续闲置超过 IDLE_BANKRUPT_TICKS 个 tick。
 * 老板彻底摆烂，公司破产清算。
 */
export function isIdleBankrupt(lastActionTick: number, tickIndex: number): boolean {
  return tickIndex - lastActionTick >= IDLE_BANKRUPT_TICKS;
}

// ---------------- 排水口 5：贷款加杠杆 v2（抵押授信，拟真重复质押） ----------------

/** 抵押物折算明细（供 UI 展示授信构成） */
export interface CollateralSummary {
  cash: number; // 现金可押价值（含借来的钱，100% 再抵押）
  stocks: number; // 正股可押价值（70%）
  locked: number; // 锁定股权可押价值（50%）
  estates: number; // 不动产可押价值（60%）
  total: number; // 可押价值合计
  capacity: number; // 总授信 = 可押价值 × 杠杆乘数 + 还款信用加分（v4 无固定上限）
  repaidBonus: number; // 还款带来的授信加分（累计已还款 × REPAY_CREDIT_MULT，封顶）
}

/** 抵押授信计算（纯函数）：借来的现金同样可以再抵押（拟真重复质押），杠杆乘数滚出更多额度 */
export function collateralCapacity(args: {
  cash: number;
  stocksValue: number;
  lockedValue: number;
  estatesValue: number;
  /** 累计已还款额：信用加分，每还 1 元授信 +REPAY_CREDIT_MULT 元 */
  totalRepaid?: number;
}): CollateralSummary {
  const cash = Math.max(0, args.cash) * COLLATERAL_RATE_CASH;
  const stocks = Math.max(0, args.stocksValue) * COLLATERAL_RATE_STOCK;
  const locked = Math.max(0, args.lockedValue) * COLLATERAL_RATE_LOCKED;
  const estates = Math.max(0, args.estatesValue) * COLLATERAL_RATE_ESTATE;
  const total = assertFinite(cash + stocks + locked + estates, "collateral.total");
  // 还款信用加分：按时还钱 → 银行更敢借（v4 用户裁决「借款不设上限」→ 加分不再单独封顶）
  const repaidBonus = Math.max(0, args.totalRepaid ?? 0) * REPAY_CREDIT_MULT;
  // v4 用户裁决「去掉固定天花板」：总授信 = 可押价值 × 杠杆乘数 + 还款加分，无 DEBT_HARD_CAP / 加分封顶。
  // 额度只由「当前可抵押物价值」决定（现金可 100% 再抵押 → 借来的钱能循环质押滚大），靠负债率/破产兜底而非硬顶。
  const capacity = total * LEVERAGE_MULT + repaidBonus;
  return { cash, stocks, locked, estates, total, capacity, repaidBonus };
}

/** run 借款校验 v2：amount ≤ 0 拒绝；超出「授信 − 已用负债」拒绝。返回 null=允许 */
export function validateRunBorrow(capacity: number, debt: number, accruedInterest: number, amount: number): string | null {
  if (amount <= 0) return "借款金额必须大于 0";
  const remaining = Math.max(0, capacity - debt - accruedInterest);
  if (amount > remaining) {
    return remaining > 0
      ? `超出抵押授信：还可借 ${Math.floor(remaining).toLocaleString()} 游戏币（追加抵押物或还掉部分负债后再借）`
      : "抵押授信已用满：负债本息已覆盖全部授信，先还款或补充抵押物";
  }
  return null;
}

// ============================================================
// v4 银行 · 抵押逐笔 LOCKED 锁定（方向 3 收尾）
//
// 语义：向银行借款后，抵押物被「锁定」——期间不可卖出 / 不可送拍，直到还款解押。
// 为避免与「无上限循环质押（现金可 100% 再抵押）」冲突，这里锁定的是**非现金抵押物**：
//   锁定线 = 「负债本息」须被「非现金可押净值」足额覆盖；
//   非现金可押净值 = 正股市值×0.7 + 锁定股权×0.5 + 地产估值×0.6（现金不计：现金是流动性，会被消费）。
// 因此：卖出正股 / 送拍地产 若导致 非现金可押净值 < 负债本息，则被银行拦截（抵押不足，先还款解押）。
// 还款会降低负债 → 锁定线下降 → 之前被锁的股票/地产解锁、可自由卖出。天然支持「提前还款解押」。
// ============================================================

/** 某 run 的「非现金抵押锁定」测算（纯展示 / 校验共用） */
export interface MortgageLock {
  /** 非现金可押净值 = 正股×0.7 + 锁定×0.5 + 地产×0.6（不含现金） */
  nonCashNet: number;
  /** 负债本息 */
  owed: number;
  /** 覆盖缺口：max(0, owed - nonCashNet)。>0 表示抵押物不足，任何卖出正股/送拍都不可行 */
  shortfall: number;
  /** 被锁定的非现金可押净值：max(0, owed - 现金可押? ) —— 这里 owed 需被非现金净值覆盖，锁定 = 需要保留的非现金净值下限 */
  lockedNonCash: number;
  /** 超出锁定线、当前可自由变现的非现金可押净值（卖股/送拍的空间上限） */
  freeNonCash: number;
  /** 锁定线内是否有抵押物（lockedNonCash > 0 即当前正欠债且需非现金抵押物撑着） */
  active: boolean;
}

/**
 * 计算抵押锁定（纯函数）。
 * @param stockMarketV 正股市值合计
 * @param lockedMarketV 锁定股权价值合计
 * @param estateMarketV 地产估值合计
 * @param debt 负债本金
 * @param accruedInterest 累计利息
 */
export function mortgageLockOf(args: {
  stockMarketV: number;
  lockedMarketV: number;
  estateMarketV: number;
  debt: number;
  accruedInterest: number;
}): MortgageLock {
  const nonCashNet = assertFinite(
    Math.max(0, args.stockMarketV) * COLLATERAL_RATE_STOCK +
      Math.max(0, args.lockedMarketV) * COLLATERAL_RATE_LOCKED +
      Math.max(0, args.estateMarketV) * COLLATERAL_RATE_ESTATE,
    "mortgageLock.nonCashNet"
  );
  const owed = Math.max(0, args.debt) + Math.max(0, args.accruedInterest);
  const shortfall = Math.max(0, owed - nonCashNet);
  // 锁定 = 负债要求保留的非现金可押净值；超额部分 freeNonCash 才可自由卖出
  const lockedNonCash = Math.min(nonCashNet, owed);
  const freeNonCash = Math.max(0, nonCashNet - owed);
  return {
    nonCashNet,
    owed,
    shortfall,
    lockedNonCash,
    freeNonCash,
    active: lockedNonCash > 0,
  };
}

/**
 * 卖出正股前的抵押锁定校验（纯函数）。
 * 卖出市值 sellValue 的正股，会使「正股可押」减少 sellValue×COLLATERAL_RATE_STOCK，
 * 而到手现金（≈sellValue×0.999，现金不计锁定线）——因此卖出正股净降低非现金可押净值。
 *
 * 拦截规则（防止死锁 + 真锁效果）：
 *   - 当前覆盖充足(nonCashNet ≥ owed) 时：拒绝任何「会让覆盖跌破负债线」的卖出 —— 抵押物被锁；
 *   - 当前已覆盖不足(shortfall>0) 时：放行 —— 让玩家能卖出变现自救（或走向破产清零），避免「没钱还也卖不了股」的死锁。
 * 返回 null=允许，否则拒绝文案。
 */
export function validateSellAgainstMortgage(lock: MortgageLock, sellStockValue: number): string | null {
  if (sellStockValue <= 0) return null;
  const sellPledgeable = sellStockValue * COLLATERAL_RATE_STOCK;
  const after = lock.nonCashNet - sellPledgeable;
  // 已覆盖不足：放行（自救/破产兜底），不再制造死锁
  if (lock.nonCashNet < lock.owed) return null;
  // 覆盖充足：不允许跌破覆盖线
  if (after < lock.owed - 1e-6) {
    return "这笔卖出会让质押中的抵押物跌破银行覆盖线：股票/地产正被抵押锁定，先还掉部分贷款解押再卖";
  }
  return null;
}

/**
 * 送拍地产前的抵押锁定校验（纯函数）。地产可押 0.6，送拍把地产换成现金(不计锁定线)→ 净降非现金可押。
 * 规则同卖出：覆盖充足时禁止跌破覆盖线；已覆盖不足时放行(自救/破产)。返回 null=允许。
 */
export function validateAuctionAgainstMortgage(lock: MortgageLock, estateValue: number): string | null {
  const estatePledgeable = estateValue * COLLATERAL_RATE_ESTATE;
  if (lock.nonCashNet < lock.owed) return null; // 已覆盖不足：放行自救，不制造死锁
  if (lock.nonCashNet - estatePledgeable < lock.owed - 1e-6) {
    return "这处地产正在质押锁定中（用来担保银行贷款）：先还掉部分贷款解押再送拍";
  }
  return null;
}
