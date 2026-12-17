// v2 run 的数据库编排层：赛季管理、run 生命周期、tick 内破产判定
// 纯计算在 core/run.ts，这里只做 db 适配

import { db } from "@/lib/db";
import { isoWeekKey } from "./ranking";
import { makeRng, hashSeed } from "./random";
import {
  buildRunAssets,
  computeRunNetWorth,
  isBankrupt,
  validateRevive,
  RunEstate,
  LockedStock,
  PendingBox,
  SplurgeSlot,
  SplurgeQuotaState,
  validateWindInvestPct,
  settleBlindBox,
  validateSplurge,
  splurgePerRoundLimit,
  purchasedThisRound,
  rollSplurgeQuota,
  faceGainFor,
  validateRunBorrow,
  collateralCapacity,
  CollateralSummary,
  validateAuctionPledge,
  auctionPledgeCash,
  settleAuction,
  estatesValue,
  lockedStocksValue,
  windNewsOutlook,
  RoundNewsItem,
  mortgageLockOf,
  validateSellAgainstMortgage,
  validateAuctionAgainstMortgage,
} from "./run";
import type { MortgageLock } from "./run";
import { accrueInterest } from "./loan";
import { totalAssets, HoldingLike } from "./portfolio";
import { initCompany, emptyCompany } from "./company";
import type { CompanyState, CompanySentiment } from "./company";
import { emptySpinDoctor, resolveSpin } from "./spindoctor";
import type { SpinDoctorState } from "./spindoctor";
import { emptyExposure } from "./exposure";
import type { ExposureState } from "./exposure";
import { spinTacticById } from "@/config/spindoctor";
import { burnFaceMult, burnCreditMult, spinCostMult, windZeroShift, windJackpotBonus, bankruptGraceBonus } from "./roleEngine";
import { roleViewOf, emptyActiveSkill, activeCooldownLeft } from "./roleEngine";
import { ceoRoleOf, validateCast } from "./roleEngine";
import type { CeoRoleView, ActiveSkillState } from "./roleEngine";
import type { CeoAssetPack, SplurgeItem, CeoSkillId, BoardQuestion } from "@/config/content";
import { SPLURGE_ITEMS, splurgeItemsForRotation, windProjectsForRotation, ESTATE_MARKET, PROVINCE_LANDMARK_MARKET, CEO_COMPANY_SEED, boardQuestionsForInquiry } from "@/config/content";
import { fetchNewsWithFallback, FallbackSource } from "@/news/source";
import {
  CARD_PREVIEW_DOOM_BOOST,
  OFFSHORE_FEE_RATE,
  HYPE_MARKUP,
  FACE_TAX_MULT,
  SPLURGE_ROTATE_ROUNDS,
  WIND_ROTATE_ROUNDS,
  WIND_PCT_TIERS,
  WIND_NEWS_PER_ROUND,
  WIND_EQUITY_BACK,
  FLOW_MONETIZE_THRESHOLD,
  FLOW_MONETIZE_RATE,
  FLOW_MONETIZE_MIN,
  AUCTION_PLEDGE_RATE,
  BANKRUPT_GRACE_TICKS,
  ESTATE_WEEKLY_RENT_RATE,
  HOLDING_CONTROL_PCT,
  INQUIRY_TRIGGER_RATE,
  INQUIRY_QUESTION_COUNT,
  INQUIRY_PENALTY_TIERS,
} from "@/config/tuning";

export interface RunState {
  id: string;
  ceoId: string;
  codename: string;
  /** v4 方向5 角色三件套视图（属性/被动/主动展示数据） */
  role: CeoRoleView;
  /** 主动技冷却状态（上次发动轮次等） */
  activeSkill: ActiveSkillState;
  /** 主动技距可再发还差几轮（0=可发；前端据此置灰） */
  activeCdLeft: number;
  skillId: CeoSkillId;
  cash: number;
  lockedStocks: LockedStock[];
  estates: RunEstate[];
  debt: number;
  accruedInterest: number;
  faceScore: number;
  burnTotal: number; // v4 累计烧钱（烧钱榜口径）
  revivesUsed: number;
  startNetWorth: number;
  status: string;
  startedAt: Date;
  bankruptedAt: Date | null;
  netWorth: number;
  grossAssets: number; // 总资产（现金+正股+锁定股权+地产，不含负债）——奢靡额度/风口百分比档位的基数
  pendingBoxes: PendingBox[];
  splurgeSlots: SplurgeSlot[];
  splurgeQuota: SplurgeQuotaState | null; // 奢靡额度状态（未初始化为 null）
  loanCapacity: { collateral: CollateralSummary; maxBorrow: number }; // 抵押授信与还可借
  frozenCash: number; // 冻结中的借款（下轮解冻到账）
  borrowedThisRound: boolean; // 本轮是否已借过（每轮限借一次）
  totalRepaid: number; // 累计已还款（信用加分）
  roundNews: RoundNewsItem[]; // 本轮新闻（每轮刷新）
  roundIndex: number;
  bankruptPending: boolean; // 资不抵债待判定：等本轮结算完再定生死（先结算后判定）
  company: CompanyState; // v4 自营公司运行时状态
  spinDoctor: SpinDoctorState; // v4 操控舆论进行中状态
  exposure: ExposureState; // v5 #6 曝光度正/负子项（pos 正面存量 / neg 负面负担）
  mortgageLock: MortgageLock; // v4 银行·抵押锁定（非现金抵押物须覆盖负债）
  /** v5 #7 控股上市公司（当前控股状态，供 UI 展示）；未绑定/未控股时字段兜底。 */
  controlled: ControlledSummary | null;
  /** v5 #8 待答董事会质询（奢靡触发后挂起）；无则 null */
  pendingInquiry: SplurgeInquiry | null;
}

/** v5 #7 玩家对控股上市公司的当前控制状态 */
export interface ControlledSummary {
  companyId: string;
  companyName: string;
  sector: string;
  listed: boolean;
  totalShares: number;
  shares: number; // 玩家持有该公司的总股数
  /** 持股占比 0~1（shares/totalShares） */
  pct: number;
  /** 是否仍控股（≥51%） */
  controlling: boolean;
  currentPrice: number;
}

/** v5 #8 董事会质询：挂起的待答质询（奢靡消费触发后、结算前） */
export interface SplurgeInquiry {
  itemId: string;
  itemName: string;
  emoji: string;
  price: number;
  faceGain: number;
  roundIndex: number;
  questions: Array<{ q: string; options: [string, string, string]; correct: number }>;
}

/** 质询处罚持续效果（跨轮）：{ stopDividendUntilRound } */
export interface InquiryPenalty {
  stopDividendUntilRound: number; // 停分红截止轮次（-1 = 未停）
}

function parseJson<T>(s: string, fallback: T): T {
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

/** 读取全局 tick 计数（内联实现，避免与 tick.ts 循环依赖） */
async function currentTickIndex(): Promise<number> {
  const meta = await db.gameMeta.findUnique({ where: { key: "tickIndex" } });
  return meta ? Number(meta.value) : 0;
}

/** 读取当前周赛季（无则创建；跨周自动归档旧赛季并给老 run 补发 IDLE） */
export async function ensureSeason(now = new Date()) {
  const weekKey = isoWeekKey(now);
  const existing = await db.weeklySeason.findUnique({ where: { weekKey } });
  if (existing) return existing;

  // 归档所有 ACTIVE 赛季与其中的 ACTIVE run
  await db.weeklySeason.updateMany({ where: { status: "ACTIVE" }, data: { status: "ENDED", endedAt: now } });
  await db.playerRun.updateMany({ where: { status: "ACTIVE" }, data: { status: "IDLE" } });
  return db.weeklySeason.create({ data: { weekKey, startedAt: now, status: "ACTIVE" } });
}

/** 按资产包实例化 run 的持仓与字段（新开/复活/跨周重置共用） */
async function materializeRun(playerId: string, ceoId: string, seasonId: string) {
  const ceo = await db.ceoProfile.findUnique({ where: { id: ceoId } });
  if (!ceo) throw new Error("CEO 不存在");
  const pack = parseJson<CeoAssetPack>(ceo.assetPackJson, null as never);
  if (!pack) throw new Error("CEO 资产包数据损坏");

  const companies = await db.company.findMany();
  const priceOf = (id: string) => companies.find((c) => c.id === id)?.currentPrice ?? 0;
  const assets = buildRunAssets(pack, priceOf);

  // 正股持仓写 v1 Holding（先清空：重置即公平，无跨周累积）。avgCost = 重置时市价 → 开局盈亏≈0
  await db.holding.deleteMany({ where: { playerId } });
  await db.holding.createMany({
    data: assets.stocks.map((s) => ({
      playerId,
      companyId: s.companyId,
      shares: s.shares,
      avgCost: priceOf(s.companyId),
    })),
  });

  // v5 #7 控股：开局注入 CEO「控股上市公司」的 51% 控股权。
  // 已在资产包中持有该公司 → 标记其 holdings 为控股权（不足 51% 则补足）；未持有 → 新建一条 51% 控股权 Holding。
  // avgCost = 重置时市价 → 开局盈亏≈0（控股本身不制造账面浮盈）。
  const linkedId = CEO_COMPANY_SEED.find((c) => c.ceoId === ceoId)?.linkedCompanyId ?? null;
  if (linkedId) {
    const co = companies.find((c) => c.id === linkedId);
    if (co && (co.totalShares ?? 0) > 0) {
      const grantShares = Math.round(co.totalShares * HOLDING_CONTROL_PCT * 1e4) / 1e4;
      const existing = await db.holding.findUnique({
        where: { playerId_companyId: { playerId, companyId: linkedId } },
      });
      if (existing) {
        const nextShares = Math.max(existing.shares, grantShares);
        await db.holding.update({
          where: { id: existing.id },
          data: { controlling: true, shares: nextShares, avgCost: priceOf(linkedId) },
        });
      } else {
        await db.holding.create({
          data: { playerId, companyId: linkedId, shares: grantShares, avgCost: priceOf(linkedId), controlling: true },
        });
      }
    }
  }

  // v2：player.cash 镜像 run.cash（v1 交易/行情 UI 复用 player 维度读写）
  await db.player.update({ where: { id: playerId }, data: { cash: assets.cash, accruedInterest: 0 } });

  return db.playerRun.create({
    data: {
      seasonId,
      playerId,
      ceoId,
      cash: assets.cash,
      stocksJson: JSON.stringify(assets.lockedStocks),
      estatesJson: JSON.stringify(assets.estates),
      companyJson: JSON.stringify(initCompany(ceoId)),
      spinDoctorJson: JSON.stringify(emptySpinDoctor()),
      exposureJson: JSON.stringify(emptyExposure()),
      activeSkillJson: JSON.stringify(emptyActiveSkill()),
      lastActionTick: await currentTickIndex(),
    },
  });
}

/** 开局：选 CEO 领资产包。同一赛季已有 ACTIVE run 则拒绝；破产 run 走 revive */
export async function startRun(playerId: string, ceoId: string) {
  const season = await ensureSeason();
  const active = await db.playerRun.findFirst({
    where: { seasonId: season.id, playerId, status: "ACTIVE" },
  });
  if (active) throw new Error("你本赛季已经有进行中的 run：经营到破产翻车会自动定格上榜，之后可复活重开新挑战");
  const run = await materializeRun(playerId, ceoId, season.id);
  await recordRunHistoryPointAtStart(run.id); // 记录 startNetWorth 基准点
  return db.playerRun.findUnique({ where: { id: run.id } });
}

/**
 * 复活：把上一个破产 run 归档，按「选中的 CEO（默认沿用上一个）」重新生成 10 亿资产包。
 * startedAt 重置（保证破产速度榜公平）。复活次数不设上限。
 * v6-E：归档(→IDLE)的破产 run 仍保留 boardSnapshotJson，按「破产前一轮」成绩整季定格在榜上。
 */
export async function reviveRun(playerId: string, ceoId?: string) {
  const season = await ensureSeason();
  const last = await db.playerRun.findFirst({
    where: { seasonId: season.id, playerId },
    orderBy: { startedAt: "desc" },
  });
  if (!last) throw new Error("还没有开局，先选一位 CEO");
  const refuse = validateRevive(last.revivesUsed, last.status);
  if (refuse) throw new Error(refuse);

  // 更换角色支持：传 ceoId 则校验存在并使用；否则沿用上一个 CEO
  let targetCeoId = last.ceoId;
  if (ceoId && ceoId !== last.ceoId) {
    const ceo = await db.ceoProfile.findUnique({ where: { id: ceoId } });
    if (!ceo) throw new Error("这位大佬不存在，选个活人吧");
    targetCeoId = ceoId;
  }

  await db.playerRun.update({
    where: { id: last.id },
    data: { status: "IDLE" }, // 旧 run 归档保留
  });
  const run = await materializeRun(playerId, targetCeoId, season.id);
  await db.playerRun.update({
    where: { id: run.id },
    data: { revivesUsed: last.revivesUsed + 1 },
  });
  await recordRunHistoryPointAtStart(run.id);
  return db.playerRun.findUnique({ where: { id: run.id } });
}

/** 读取玩家当前赛季 run 概览（未开局返回 null） */
export async function getPlayerRun(playerId: string, priceOf?: (id: string) => number): Promise<RunState | null> {
  const season = await ensureSeason();
  const run = await db.playerRun.findFirst({
    where: { seasonId: season.id, playerId, status: { in: ["ACTIVE", "BANKRUPT"] } },
    orderBy: { startedAt: "desc" },
    include: { ceo: true },
  });
  if (!run) return null;
  const lockedStocks = parseJson<LockedStock[]>(run.stocksJson, []);
  const estates = parseJson<RunEstate[]>(run.estatesJson, []);
  const company = parseJson<CompanyState>(run.companyJson || "{}", emptyCompany(run.ceoId));
  const spinDoctor = parseJson<SpinDoctorState>(run.spinDoctorJson || "{}", emptySpinDoctor());
  const exposure = parseJson<ExposureState>(run.exposureJson || "{}", emptyExposure());
  const activeSkill = parseJson<ActiveSkillState>(run.activeSkillJson || "{}", emptyActiveSkill());
  const activeCdLeft = activeCooldownLeft(run.ceoId, activeSkill.lastCastRound ?? -1, run.roundIndex);
  const role = roleViewOf(run.ceoId);
  const holdings = await db.holding.findMany({ where: { playerId } });

  // v5 #7 控股状态：解析该 CEO 的控股上市公司及当前持股占比（供 UI）。无绑定/无公司 → null。
  let controlled: ControlledSummary | null = null;
  {
    const linkedId = CEO_COMPANY_SEED.find((c) => c.ceoId === run.ceoId)?.linkedCompanyId ?? null;
    if (linkedId) {
      const co = await db.company.findUnique({ where: { id: linkedId } });
      if (co && (co.totalShares ?? 0) > 0) {
        const h = holdings.find((x) => x.companyId === linkedId);
        const shares = h?.shares ?? 0;
        const pct = shares / co.totalShares;
        controlled = {
          companyId: co.id,
          companyName: co.name,
          sector: co.sector,
          listed: co.listed,
          totalShares: co.totalShares,
          shares,
          pct,
          controlling: pct >= HOLDING_CONTROL_PCT,
          currentPrice: co.currentPrice,
        };
      }
    }
  }

  let priceFn = priceOf;
  if (!priceFn) {
    const companies = await db.company.findMany();
    const map = new Map(companies.map((c) => [c.id, c.currentPrice]));
    priceFn = (id: string) => map.get(id) ?? 0;
  }
  const netWorth = computeRunNetWorth({
    holdings,
    priceOf: priceFn,
    cash: run.cash + run.frozenCash, // 冻结中的借款也算你的钱（下轮到账）
    lockedStocks,
    estates,
    debt: run.debt,
    accruedInterest: run.accruedInterest,
  });

  // 总资产（不含负债）：奢靡额度 / 风口百分比档位 / 抵押授信的公共基数
  let stockValue = 0;
  for (const h of holdings) stockValue += h.shares * priceFn(h.companyId);
  const grossAssets = Math.max(0, run.cash + run.frozenCash + stockValue + lockedStocksValue(lockedStocks) + estatesValue(estates));

  // 抵押授信：还可借 = 授信 − 负债本息
  const collateral = collateralCapacity({
    cash: run.cash,
    stocksValue: stockValue,
    lockedValue: lockedStocksValue(lockedStocks),
    estatesValue: estatesValue(estates),
    totalRepaid: run.totalRepaid,
  });
  const loanCapacity = {
    collateral,
    maxBorrow: Math.max(0, Math.floor(collateral.capacity - run.debt - run.accruedInterest)),
  };

  // v4 银行·抵押锁定：非现金可押净值是否足额覆盖负债（决定能否自由卖股/送拍）
  const mortgageLock = mortgageLockOf({
    stockMarketV: stockValue,
    lockedMarketV: lockedStocksValue(lockedStocks),
    estateMarketV: estatesValue(estates),
    debt: run.debt,
    accruedInterest: run.accruedInterest,
  });

  return {
    id: run.id,
    ceoId: run.ceoId,
    codename: run.ceo.codename,
    role,
    activeSkill,
    activeCdLeft,
    skillId: run.ceo.skillId as CeoSkillId,
    cash: run.cash,
    lockedStocks,
    estates,
    debt: run.debt,
    accruedInterest: run.accruedInterest,
    faceScore: run.faceScore,
    burnTotal: run.burnTotal,
    revivesUsed: run.revivesUsed,
    startNetWorth: run.startNetWorth,
    status: run.status,
    startedAt: run.startedAt,
    bankruptedAt: run.bankruptedAt,
    netWorth,
    grossAssets,
    pendingBoxes: parseJson<PendingBox[]>(run.blindBoxJson, []),
    splurgeSlots: parseJson<SplurgeSlot[]>(run.splurgeJson, []),
    splurgeQuota: parseJson<SplurgeQuotaState | null>(run.splurgeQuotaJson || "null", null),
    loanCapacity,
    frozenCash: run.frozenCash, // 冻结中的借款（下轮解冻到账）
    borrowedThisRound: run.lastBorrowRound === run.roundIndex, // 本轮是否已借过（每轮限借一次）
    totalRepaid: run.totalRepaid, // 累计已还款（信用加分，提升授信）
    roundNews: parseJson<RoundNewsItem[]>(run.roundNewsJson, []), // 本轮新闻（每轮刷新，风口判断用）
    roundIndex: run.roundIndex,
    bankruptPending: run.bankruptPendingTick >= 0, // 已资不抵债，等本轮结算完再判
    company, // v4 自营公司
    spinDoctor, // v4 操控舆论状态
    exposure, // v5 #6 曝光度正/负子项
    mortgageLock, // v4 银行·抵押锁定
    controlled, // v5 #7 控股上市公司（当前控股状态）
    // v5 #8 待答董事会质询：空对象/无题目视为无挂起（null）
    pendingInquiry: (() => {
      const raw = parseJson<SplurgeInquiry | null>(run.splurgeInquiryJson || "null", null);
      return raw && raw.questions && raw.questions.length > 0 ? raw : null;
    })(),
  };
}

/** 向 run 的净资产曲线追加一个点；首个点同时落 startNetWorth 基准 */
async function recordRunHistoryPoint(runId: string, tickIndex: number, netWorth: number) {
  const run = await db.playerRun.findUnique({ where: { id: runId } });
  if (!run) return;
  const history = parseJson<Array<{ t: number; v: number }>>(run.netWorthHistoryJson, []);
  history.push({ t: tickIndex, v: netWorth });
  const patch: Record<string, unknown> = { netWorthHistoryJson: JSON.stringify(history.slice(-2000)) };
  if (run.startNetWorth === 0) patch.startNetWorth = netWorth;
  await db.playerRun.update({ where: { id: runId }, data: patch });
}

async function recordRunHistoryPointAtStart(runId: string) {
  // startNetWorth 基准：开局即记录（用当前价）
  const run = await db.playerRun.findUnique({ where: { id: runId } });
  if (!run) return;
  const lockedStocks = parseJson<LockedStock[]>(run.stocksJson, []);
  const estates = parseJson<RunEstate[]>(run.estatesJson, []);
  const holdings = await db.holding.findMany({ where: { playerId: run.playerId } });
  const companies = await db.company.findMany();
  const map = new Map(companies.map((c) => [c.id, c.currentPrice]));
  const netWorth = computeRunNetWorth({
    holdings,
    priceOf: (id) => map.get(id) ?? 0,
    cash: run.cash,
    lockedStocks,
    estates,
    debt: run.debt,
    accruedInterest: run.accruedInterest,
  });
  await db.playerRun.update({
    where: { id: runId },
    data: {
      startNetWorth: netWorth,
      netWorthHistoryJson: JSON.stringify([{ t: -1, v: netWorth }]),
    },
  });
}

export interface RunTickOutcome {
  runId: string;
  nickname: string;
  bankrupt: boolean;
}

/**
 * tick 内对所有 ACTIVE run 执行排水口管线：
 * 盲盒结算 → 通胀税 → 利息计提 → 净资产曲线 → 破产判定 → player.cash 镜像。
 * 判定与展示共用 computeRunNetWorth（spec §7 防漂移）。
 */
export async function processRunsTick(
  tickIndex: number,
  priceMap: Map<string, number>
): Promise<RunTickOutcome[]> {
  const season = await ensureSeason();
  const runs = await db.playerRun.findMany({
    where: { seasonId: season.id, status: "ACTIVE" },
    include: { player: true, ceo: true },
  });
  const outcomes: RunTickOutcome[] = [];
  const priceOf = (id: string) => priceMap.get(id) ?? 0;

  for (const run of runs) {
    const lockedStocks = parseJson<LockedStock[]>(run.stocksJson, []);
    const estates = parseJson<RunEstate[]>(run.estatesJson, []);
    const holdings = await db.holding.findMany({ where: { playerId: run.playerId } });

    let cash = run.cash;
    let accruedInterest = run.accruedInterest;

    // ---------- b. 贷款利息计提（复用 v1 loan.ts 利率逻辑） ----------
    // v4 目标反转：已删除「现金通胀税」与「躺平惩罚/彻底摆烂」，不再逼你破产；
    // 本 tick 只做常规的负债利息计提与净资产曲线记录。
    if (run.debt > 0) {
      accruedInterest = accrueInterest(run.debt, accruedInterest).accruedInterest;
    }

    await db.playerRun.update({ where: { id: run.id }, data: { cash, accruedInterest } });

    // (事件卡与风口投资由「玩家回合制：下一轮」负责，不再由全局市场 tick 代发/代结)

    const netWorth = computeRunNetWorth({
      holdings,
      priceOf,
      cash,
      lockedStocks,
      estates,
      debt: run.debt,
      accruedInterest,
    });
    await recordRunHistoryPoint(run.id, tickIndex, netWorth);

    const assets = totalAssets(holdings, priceOf, cash) + estatesValueFor(lockedStocks, estates);
    const broke = isBankrupt(netWorth, run.debt, accruedInterest, assets);
    const pendingTick = run.bankruptPendingTick; // ≥0 = 上次的待判定起始 tick

    if (broke && pendingTick >= 0 && tickIndex - pendingTick >= BANKRUPT_GRACE_TICKS + bankruptGraceBonus(run.ceoId)) {
      // 已挂待判定标记且超过宽限期仍未推轮结算 → 视同放弃本轮结算，由市场 tick 判死
      // 贾老板「下周回国」被动：债务到期可多拖延 1 tick（宽限期 +1）
      // v6-E：从未推过轮(无定格快照)的极端情况，用当前值兜底生成一份快照，保证入榜不至于空白
      const snap = run.boardSnapshotJson
        ? run.boardSnapshotJson
        : JSON.stringify({
            roundIndex: run.roundIndex,
            cash,
            debt: run.debt,
            accruedInterest,
            assets,
            netWorth,
            burnTotal: run.burnTotal ?? 0,
            faceScore: run.faceScore ?? 0,
          });
      await db.playerRun.update({
        where: { id: run.id },
        data: { status: "BANKRUPT", bankruptedAt: new Date(), bankruptPendingTick: -1, burnTotal: 0, faceScore: 0, ...(run.boardSnapshotJson ? {} : { boardSnapshotJson: snap }) }, // 翻车清零：烧钱与排面归零（榜单按 v6-E 定格快照展示破产前一轮）
      });
      await generateDeathReplay(run.id, run.playerId, tickIndex);
      outcomes.push({ runId: run.id, nickname: run.player.nickname, bankrupt: true });
    } else if (broke) {
      // 「先结算后判定」：本 tick 只打标记，等玩家推「下一轮」把本轮收支全部结算完再定生死
      await db.playerRun.update({
        where: { id: run.id },
        data: { bankruptPendingTick: pendingTick >= 0 ? pendingTick : tickIndex },
      });
      await db.player.update({
        where: { id: run.playerId },
        data: { cash, accruedInterest },
      });
      outcomes.push({ runId: run.id, nickname: run.player.nickname, bankrupt: false });
    } else {
      // 本轮结算完仍然健康：清掉待判定标记
      if (pendingTick >= 0) {
        await db.playerRun.update({ where: { id: run.id }, data: { bankruptPendingTick: -1 } });
      }
      // 未破产：把 run.cash 镜像回 player.cash（v1 交易 UI 复用）
      await db.player.update({
        where: { id: run.playerId },
        data: { cash, accruedInterest },
      });
      outcomes.push({ runId: run.id, nickname: run.player.nickname, bankrupt: false });
    }
  }
  return outcomes;
}

function estatesValueFor(lockedStocks: LockedStock[], estates: RunEstate[]): number {
  return (
    lockedStocks.reduce((s, l) => s + l.amount, 0) + estates.reduce((s, e) => s + e.value, 0)
  );
}

// ============================================================
// v2 M3 排水口操作（db 编排层）
// ============================================================

/** 取玩家当前赛季 ACTIVE run（含 CEO），无则抛错 */
async function activeRun(playerId: string) {
  const run = await findActiveRun(playerId);
  if (!run) throw new Error("还没有进行中的 run，先选一位 CEO 开局");
  return run;
}

/** 查玩家当前赛季 ACTIVE run（无则 null，供路由层分流 v1/v2） */
export async function findActiveRun(playerId: string) {
  const season = await ensureSeason();
  return db.playerRun.findFirst({
    where: { seasonId: season.id, playerId, status: "ACTIVE" },
    include: { ceo: true },
  });
}

/** 同步 run.cash 变更到 player.cash（v1 交易/行情 UI 复用 player 维度） */
async function mirrorCash(playerId: string, cash: number, accruedInterest: number) {
  await db.player.update({ where: { id: playerId }, data: { cash, accruedInterest } });
}

/** 记录一次玩家主动操作：重置躺平惩罚的闲置计时器 */
async function touchAction(runId: string) {
  await db.playerRun.update({
    where: { id: runId },
    data: { lastActionTick: await currentTickIndex() },
  });
}

/**
 * 风口投资 v2：投入「现金的 10% / 20% / 30%」，每 3 轮换一批项目，每个项目每轮限投一次。
 * 在玩家「下一轮」结算揭晓。
 */
export async function placeWindInvest(playerId: string, projectId: string, pct: number) {
  const run = await activeRun(playerId);
  const project = windProjectsForRotation(run.id, Math.floor(run.roundIndex / WIND_ROTATE_ROUNDS))
    .find((p) => p.id === projectId);
  if (!project) throw new Error("该风口这期没上架（每 3 轮换一批），去选当前在架的风口吧");
  const refuse = validateWindInvestPct(pct);
  if (refuse) throw new Error(refuse);

  // 每个项目每轮限投一次（防连点）
  const boxes = parseJson<PendingBox[]>(run.blindBoxJson, []);
  if (boxes.some((b) => b.projectId === project.id && b.placedRound === run.roundIndex)) {
    throw new Error("这个风口本轮已经投过了，每个项目每轮只能押一次");
  }

  // 金额 = 现金 × 档位百分比；投资用真金白银（真现金）
  const amount = Math.max(1, Math.floor(run.cash * pct));
  if (amount > run.cash) {
    throw new Error(`本档需投入 ${(amount / 1e8).toFixed(2)} 亿（现金 ${(pct * 100).toFixed(0)}%），现金不够——卖股/收租/借款凑现金吧`);
  }

  // 新闻联动：按本轮新闻风向浮动「归零率」，得到本笔下注真实的升值概率（下注时固化）
  const news = parseJson<RoundNewsItem[]>(run.roundNewsJson, []);
  const outlook = windNewsOutlook(project.newsTag, news, project.zeroRate);

  // 方向5 被动：雷总「风口嗅觉」归零率−10%、头奖率+2%；老罗「行业冥灯」归零率+10%(双刃)
  const zeroShift = windZeroShift(run.ceoId);
  const jackpotBonus = windJackpotBonus(run.ceoId);
  const effZero = Math.max(0.03, Math.min(0.97, outlook.zeroRate + zeroShift));
  const effJackpot = Math.max(0, (project.jackpotRate ?? 0) + jackpotBonus);

  boxes.push({
    amount,
    placedRound: run.roundIndex,
    placedTick: await currentTickIndex(),
    project: project.name,
    projectId: project.id,
    emoji: project.emoji,
    courage: false, // v4 方向5：旧 COURAGE_BOX「头铁接盘」已下线，回本/头奖不再缩水
    zeroRate: effZero,
    returnMult: project.returnMult,
    jackpotRate: effJackpot, // 巨额收益头奖命中率（投入时固化，含雷总被动加成）
  });

  await db.playerRun.update({
    where: { id: run.id },
    data: {
      blindBoxJson: JSON.stringify(boxes),
      cash: { decrement: amount },
      // v6 修复：风险投资（风口下注）真金白银流出，计入烧钱榜口径（马老师 ×1.1 被动同样生效）
      burnTotal: { increment: Math.round(amount * burnCreditMult(run.ceoId)) },
    },
  });
  await touchAction(run.id);
  await mirrorCash(playerId, run.cash - amount, run.accruedInterest);
  return {
    amount,
    pct,
    baseCash: run.cash, // 档位基数是现金
    project: project.name,
    emoji: project.emoji,
    riskLabel: project.riskLabel,
    upRate: 1 - effZero, // 新闻修正+角色被动后的「不亏光」概率（含回本/升值/头奖）
    good: outlook.good, // 本轮命中该题材的利好新闻数
    bad: outlook.bad, // 本轮命中该题材的利空新闻数
    equityBack: Math.round(amount * WIND_EQUITY_BACK), // 无论输赢都返还的项目股权
  };
}

/** 计算某 run 的总资产（现金+正股+锁定股权+地产，不含负债） */
async function grossAssetsOf(playerId: string, run: { cash: number; stocksJson: string; estatesJson: string }): Promise<number> {
  const lockedStocksG = parseJson<LockedStock[]>(run.stocksJson, []);
  const estatesG = parseJson<RunEstate[]>(run.estatesJson, []);
  const holdingsG = await db.holding.findMany({ where: { playerId } });
  const companiesG = await db.company.findMany({ select: { id: true, currentPrice: true } });
  const priceMapG = new Map(companiesG.map((c) => [c.id, c.currentPrice]));
  let stockV = 0;
  for (const h of holdingsG) stockV += h.shares * (priceMapG.get(h.companyId) ?? 0);
  return Math.max(0, run.cash + stockV + lockedStocksValue(lockedStocksG) + estatesValue(estatesG));
}

/**
 * 排水口 3 v2：奢靡消费。
 * - 每 3 轮随机更换上架卡池（splurgeItemsForRotation）
 * - 每轮限购 SPLURGE_PER_ROUND_LIMIT 件（强子 NOBLE_HIRE +1）
 * - 额度 = 现金 × 10%，未用完结转逐轮叠加（最多累计 5 轮的现金额度）
 * - 小马「一掷千金」×2、校长「首席体验官」+50% 服务费
 */
export async function buySplurge(playerId: string, itemId: string) {
  const run = await activeRun(playerId);
  const rotationItems = splurgeItemsForRotation(run.roundIndex);
  const item = rotationItems.find((i) => i.id === itemId);
  if (!item) throw new Error("这期卡池没有这件商品（每 3 轮换一批货架），看看在架的吧");
  const skillId = run.ceo.skillId as CeoSkillId;
  const ceoId = run.ceoId;
  const slots = parseJson<SplurgeSlot[]>(run.splurgeJson, []);
  const now = Date.now();

  // 额度状态：轮次不匹配则自动滚动（当轮现金 10% + 叠加结转），保证旧 run / 跳过推进也正确
  const quotaState = rollSplurgeQuota(
    parseJson<SplurgeQuotaState | null>(run.splurgeQuotaJson || "null", null),
    run.cash,
    run.roundIndex
  );

  // v4 方向5 定价：奢靡按标价支付（旧 HYPE_DISCOUNT ×2 / FACE_DOUBLE +50% 服务费已下线，不再额外溢价）
  const unitPrice = Math.max(1, Math.round(item.price));
  const refuse = validateSplurge(run.cash, quotaState.available, item, slots, skillId, run.roundIndex, unitPrice);
  if (refuse) throw new Error(refuse);

  // v5 #8 · 董事会质询触发：按概率判定。触发时先不扣款，挂起「待答质询」，答完再结算（幂等防重复处罚）。
  const inquiryRoll = Math.random();
  if (inquiryRoll < INQUIRY_TRIGGER_RATE) {
    const questions = boardQuestionsForInquiry(`${run.id}-${run.roundIndex}-${itemId}`, INQUIRY_QUESTION_COUNT);
    const pending: SplurgeInquiry = {
      itemId,
      itemName: item.name,
      emoji: item.emoji,
      price: unitPrice,
      faceGain: Math.round(item.faceGain * burnFaceMult(ceoId)),
      roundIndex: run.roundIndex,
      questions: questions.map((bq) => ({ q: bq.q, options: bq.options, correct: bq.correct })),
    };
    await db.playerRun.update({
      where: { id: run.id },
      data: { splurgeInquiryJson: JSON.stringify(pending) },
    });
    return {
      inquiry: true,
      item: item.name,
      emoji: item.emoji,
      price: unitPrice,
      questions: questions.map((bq) => ({ q: bq.q, options: bq.options })),
    };
  }

  // 校长「首席体验官」被动：烧钱返排面 ×1.5（花得越猛，排面越足）
  const gain = Math.round(item.faceGain * burnFaceMult(ceoId));

  // 消费后可能产生随机效果：按 chance roll 一个，现金/排面微调（喜剧副作用）
  let effectText = "";
  let cashAdj = 0;
  let faceAdj = 0;
  const roll = Math.random();
  let acc = 0;
  for (const fx of item.effects) {
    acc += fx.chance;
    if (roll <= acc) {
      effectText = fx.text;
      cashAdj = fx.cash ?? 0;
      faceAdj = fx.face ?? 0;
      break;
    }
  }
  // 附加效果有收益时产生一条 drain 流水（负向即 sink，正向为进水）
  if (effectText) {
    await db.drainAction.create({
      data: {
        runId: run.id,
        kind: "SPLURGE_EFFECT",
        amount: Math.abs(cashAdj),
        faceGain: faceAdj,
        causeTag: "SPLURGE",
        createdAt: new Date(),
      },
    });
  }

  await db.playerRun.update({
    where: { id: run.id },
    data: {
      cash: { decrement: unitPrice - cashAdj },
      faceScore: { increment: gain + faceAdj },
      burnTotal: { increment: Math.round(unitPrice * burnCreditMult(ceoId)) }, // v4 烧钱榜：奢靡支出计入累计烧钱（马老师×1.1）
      splurgeJson: JSON.stringify([...slots, { itemId, usedAt: now, usedRound: run.roundIndex }]),
      splurgeQuotaJson: JSON.stringify({ available: Math.max(0, quotaState.available - unitPrice), roundIndex: run.roundIndex }),
    },
  });
  await db.drainAction.create({
    data: { runId: run.id, kind: "SPLURGE", amount: unitPrice, faceGain: gain, causeTag: "SPLURGE" },
  });
  await touchAction(run.id);
  await mirrorCash(playerId, run.cash - unitPrice + cashAdj, run.accruedInterest);
  return {
    item: item.name,
    emoji: item.emoji,
    price: unitPrice,
    origPrice: item.price,
    faceGain: gain,
    effectText,
    cashAdj,
    faceAdj,
    quotaLeft: Math.max(0, quotaState.available - unitPrice),
    boughtThisRound: purchasedThisRound(slots, run.roundIndex) + 1,
    perRoundLimit: splurgePerRoundLimit(skillId),
  };
}

/**
 * v5 #8 · 董事会质询答题结算：玩家对挂起质询作答（3 选 1 × INQUIRY_QUESTION_COUNT 题），
 * 判定答对数 → 分级处罚（减持/负面值/停分红），随后完成这笔奢靡消费的结算（扣款 + 排面 + 记录）。
 * 幂等：无挂起质询时报错，答完清空 splurgeInquiryJson。
 */
export async function answerSplurgeInquiry(
  playerId: string,
  answers: number[]
): Promise<{
  correctCount: number;
  tierLabel: string;
  penalty: { sellPct: number; neg: number; face: number; stopDividendRounds: number };
  soldShares: Array<{ companyName: string; shares: number; proceeds: number }>;
  item: { name: string; emoji: string; price: number; faceGain: number };
  quotaLeft: number;
}> {
  const run = await activeRun(playerId);
  const pending = parseJson<SplurgeInquiry | null>(run.splurgeInquiryJson || "null", null);
  if (!pending || !pending.questions || pending.questions.length === 0) {
    throw new Error("当前没有待答的董事会质询（可能已答完或未触发）");
  }
  if (!Array.isArray(answers) || answers.length !== pending.questions.length) {
    throw new Error(`请回答全部 ${pending.questions.length} 道题`);
  }

  // 判定答对数
  let correctCount = 0;
  for (let i = 0; i < pending.questions.length; i++) {
    if (answers[i] === pending.questions[i].correct) correctCount++;
  }

  // 分级处罚（从高 correct 到低 correct 匹配第一档）
  const tier = [...INQUIRY_PENALTY_TIERS].sort((a, b) => b.minCorrect - a.minCorrect).find((t) => correctCount >= t.minCorrect)!;

  // 1) 强制减持正股（含控股股权，可能跌破 51% → 由下一轮 5.55 结算触发停分红/负面曝光）
  const holdings = await db.holding.findMany({ where: { playerId, shares: { gt: 1e-6 } } });
  const companies = await db.company.findMany();
  const nameMap = new Map(companies.map((c) => [c.id, c.name]));
  const priceMap = new Map(companies.map((c) => [c.id, c.currentPrice]));
  const soldShares: Array<{ companyName: string; shares: number; proceeds: number }> = [];
  let totalProceeds = 0;
  if (tier.sellPct > 0) {
    for (const h of holdings) {
      const sellQty = Math.floor(h.shares * tier.sellPct * 1e4) / 1e4;
      if (sellQty <= 0) continue;
      const price = priceMap.get(h.companyId) ?? 0;
      const proceeds = sellQty * price;
      await db.holding.update({
        where: { id: h.id },
        data: { shares: { decrement: sellQty } },
      });
      // 减持流水（计入烧钱口径：董事强制处置，沉没成本）
      await db.drainAction.create({
        data: { runId: run.id, kind: "DECOR", amount: proceeds, faceGain: 0, causeTag: "CARD", createdAt: new Date() },
      });
      totalProceeds += proceeds;
      soldShares.push({ companyName: nameMap.get(h.companyId) ?? h.companyId, shares: sellQty, proceeds });
    }
  }

  // 2) 负面值提升（#6 neg）
  const exp = parseJson<ExposureState>(run.exposureJson || "{}", emptyExposure());
  const newNeg = Math.max(0, exp.neg || 0) + tier.neg;

  // 3) 停分红截止轮次（#7：round.ts 5.55 检查，newRound <= stopDividendUntilRound 则停分红）
  const stopDividendUntilRound = tier.stopDividendRounds > 0 ? run.roundIndex + tier.stopDividendRounds : -1;

  // 4) 结算这笔奢靡消费：扣款 + 排面 + 记录（与 buySplurge 尾部一致）
  const price = pending.price;
  const cashAfter = run.cash - price + totalProceeds;
  // 净曝光度（排面）：+本次 faceGain，−质询处罚 face，最低 0（不出现负数）
  const faceAfter = Math.max(0, run.faceScore + pending.faceGain - tier.face);
  await db.playerRun.update({
    where: { id: run.id },
    data: {
      cash: { increment: totalProceeds - price },
      faceScore: faceAfter,
      burnTotal: { increment: Math.round(price * burnCreditMult(run.ceoId)) },
      splurgeJson: JSON.stringify([...parseJson<SplurgeSlot[]>(run.splurgeJson, []), { itemId: pending.itemId, usedAt: Date.now(), usedRound: run.roundIndex }]),
      splurgeInquiryJson: JSON.stringify({}),
      exposureJson: JSON.stringify({ ...exp, neg: newNeg }),
      inquiryPenaltyJson: JSON.stringify({ stopDividendUntilRound }),
    },
  });
  await db.drainAction.create({
    data: { runId: run.id, kind: "SPLURGE", amount: price, faceGain: pending.faceGain, causeTag: "SPLURGE" },
  });
  await touchAction(run.id);
  await mirrorCash(playerId, cashAfter, run.accruedInterest);

  return {
    correctCount,
    tierLabel: tier.label,
    penalty: { sellPct: tier.sellPct, neg: tier.neg, face: tier.face, stopDividendRounds: tier.stopDividendRounds },
    soldShares,
    item: { name: pending.itemName, emoji: pending.emoji, price, faceGain: pending.faceGain },
    quotaLeft: Math.max(0, (parseJson<SplurgeQuotaState | null>(run.splurgeQuotaJson || "null", null)?.available ?? 0) - price),
  };
}

/**
 * v4 方向5 · 主动技能发动（玩家每 cooldown 轮可发 1 次，不消耗现金）。
 * 效果按 CEO 的 activeId 分流（runDb 内就地落库），共 8 种：
 *  - hardcore-launch 雷总·硬核发布会：本轮自营营收 ×2 → 按上一轮净营收补一笔"加单"现金 + 正面横幅
 *  - buy-hotsearch   小马·买热搜：为自营公司写大额正面横幅 + 记 pending 供下一轮营收放大
 *  - crisis-pr       校长·危机公关：把当前负面舆情洗成正面（危机解除）
 *  - supply-chain    强子·供应链加码：本轮补一笔降本增效营收 + 立正面横幅
 *  - growth-flywheel 一鸣·增长飞轮：pick 最高营收业务线，本轮复利加速（直接加计其营收）×补
 *  - debt-swap       贾老板·债务置换：把累计利息并入本金（转长期低息），停止利息滚雪球
 *  - charity-wash    马老师·公益洗白：当前负面舆情 → 转正面口碑
 *  - live-bringfire  老罗·直播带火：为自营业务强拉一波正面横幅（带热度）
 * @returns 发动后的提示 + 现金/排面等增量（供前端 toast）
 */
export async function castActiveSkill(playerId: string): Promise<{
  ok: boolean;
  name: string;
  emoji: string;
  msg: string;
  cashGain?: number;
  faceGain?: number;
}> {
  const run = await activeRun(playerId);
  const role = ceoRoleOf(run.ceoId);
  if (!role) throw new Error("这位大佬没有主动技能");
  const state = parseJson<ActiveSkillState>(run.activeSkillJson || "{}", emptyActiveSkill());
  const refuse = validateCast(run.ceoId, state, run.roundIndex);
  if (refuse) throw new Error(refuse);

  const company = parseJson<CompanyState>(run.companyJson || "{}", emptyCompany(run.ceoId));
  const hasCompany = company && company.lines.length > 0;
  const A: string = role.activeId;

  let cashGain = 0;
  let faceGain = 0;
  let banner: CompanySentiment | null = null;
  let msg = "";

  // 现公司当前舆情（横幅类技能参考）
  const cur = company.sentiment ?? null;
  const buildPos = (title: string, desc: string): CompanySentiment => ({
    tone: "pos",
    title,
    desc,
    roundIndex: run.roundIndex,
  });

  // 自营线合计净营收（最近一轮 lastRev 之和）——供"营收翻倍/加单"类技能
  const lastRevSum = hasCompany ? company.lines.reduce((s, l) => s + l.lastRev, 0) : 0;

  if (A === "hardcore-launch") {
    // 雷总：硬核发布会 —— 本轮自营营收 ×2（按最近一轮营收补一笔"发布会加单"现金）
    cashGain = hasCompany ? Math.round(lastRevSum) : 0; // 再补一整轮净营收（×2 语义）
    banner = buildPos("硬核发布会封神", "一场发布会把技术实力摊开给全世界看，订单连夜排到明年。");
    msg = cashGain > 0 ? `硬核发布会刷屏！本轮自营营收翻倍，追加入账 ¥${(cashGain / 1e8).toFixed(2)} 亿` : "没有自营营收可放大——先跑起来几条业务线吧";
  } else if (A === "buy-hotsearch") {
    // 小马：买热搜 —— 定向大额正面流量（横幅 + pending 下轮放大）
    cashGain = hasCompany ? Math.round(lastRevSum * 1.3) : 0;
    faceGain = 15;
    banner = buildPos("热搜第一", "热搜被你买穿了，全网都在聊你的新动作。");
    msg = "热搜买到位，一波大额正面流量已锁定（下一轮营收放大）";
  } else if (A === "crisis-pr") {
    // 校长：危机公关 —— 洗掉当前负面舆情
    const wasNeg = cur?.tone === "neg";
    banner = buildPos("危机公关成功", "公关团队连夜控场，把舆论从悬崖边拉了回来。");
    msg = wasNeg ? "危机公关立了大功，负面舆情已被妥善化解" : "当前本就没有负面舆情，公关出手算提前排练";
    faceGain = 10;
  } else if (A === "supply-chain") {
    // 强子：供应链加码 —— 本轮降本增效补一笔营收 + 立正面横幅（负面承受度上升语义即正面横幅）
    cashGain = hasCompany ? Math.round(lastRevSum * 0.8) : 0;
    banner = buildPos("供应链加码", "自建仓 + 直采把成本压下去一截，交付口碑上来一截。");
    msg = cashGain > 0 ? `供应链加码生效，本轮降本增效补入 ¥${(cashGain / 1e8).toFixed(2)} 亿` : "供应链加码已到位，先让业务线跑起来";
  } else if (A === "growth-flywheel") {
    // 一鸣：增长飞轮 —— 最热业务线成长加速（本轮按该线 lastRev 补一笔增长红利）
    if (hasCompany) {
      const hot = [...company.lines].sort((a, b) => b.lastRev - a.lastRev)[0];
      cashGain = Math.round(hot.lastRev * 0.5); // 增长飞轮：该线再造半条营收的加速
      banner = buildPos("增长飞轮转起来了", `「${hot.name}」的算法推荐踩中增长飞轮，增速肉眼可见。`);
      msg = `增长飞轮启动，「${hot.name}」本轮成长红利入账 ¥${(cashGain / 1e8).toFixed(2)} 亿`;
    } else {
      msg = "还没有自营业务线，增长飞轮无从转起";
    }
  } else if (A === "debt-swap") {
    // 贾老板：债务置换 —— 累计利息并入本金（转长期低息），停止利息在负利上滚雪球
    const int = Math.max(0, run.accruedInterest);
    const moved = Math.round(int);
    // 利息清零、并入本金（等价"转长期"，不再以利息继续计息）
    if (moved > 0) {
      await db.playerRun.update({
        where: { id: run.id },
        data: { accruedInterest: 0, debt: { increment: moved } },
      });
    }
    msg = moved > 0
      ? `债务置换成功：把 ¥${(moved / 1e8).toFixed(2)} 亿累计利息并入长期本金，不再利滚利`
      : "当前没有累计利息可置换，先借点钱让财务忙起来";
  } else if (A === "charity-wash") {
    // 马老师：公益洗白 —— 负面转正面口碑
    const wasNeg = cur?.tone === "neg";
    banner = buildPos("公益洗白成功", "一场慈善晚宴把质疑洗成敬重，路人口碑回暖。");
    msg = wasNeg ? "公益出手，负面舆情已洗白成正面口碑" : "眼下没有负面可洗，公益当攒人品";
    faceGain = 8;
  } else if (A === "live-bringfire") {
    // 老罗：直播带火 —— 给自营业务强拉一波正面热度
    cashGain = hasCompany ? Math.round(lastRevSum * 0.9) : 0;
    banner = buildPos("直播带火", "一场直播把自家产品带到断货，弹幕全是『买买买』。");
    msg = "直播带火成功，一波正面热度砸向你的业务线";
    faceGain = 8;
  } else {
    throw new Error("未知的主动技能");
  }

  // 落库：冷却记下发动轮；公司横幅写入（横幅类）；现金/排面增量
  const newState: ActiveSkillState = { lastCastRound: run.roundIndex };
  const companyPatch = banner
    ? { ...company, sentiment: banner, lastOpinionRound: run.roundIndex }
    : company;
  const nextCash = run.cash + cashGain;
  const nextFace = run.faceScore + faceGain;
  await db.playerRun.update({
    where: { id: run.id },
    data: {
      cash: nextCash,
      faceScore: Math.max(0, nextFace),
      activeSkillJson: JSON.stringify(newState),
      ...(banner ? { companyJson: JSON.stringify(companyPatch) } : {}),
    },
  });
  // 买热搜：额外记 pending 供下一轮 settle 放大营收
  if (A === "buy-hotsearch" && banner) {
    const spin = parseJson<SpinDoctorState>(run.spinDoctorJson || "{}", emptySpinDoctor());
    await db.playerRun.update({
      where: { id: run.id },
      data: { spinDoctorJson: JSON.stringify({ ...spin, pending: banner }) },
    });
  }
  if (cashGain > 0) {
    await db.drainAction.create({
      data: { runId: run.id, kind: "SPLURGE", amount: 0, faceGain: faceGain, causeTag: "SPLURGE" },
    });
  }
  if (cashGain > 0) await mirrorCash(playerId, nextCash, run.accruedInterest);
  await touchAction(run.id);

  return {
    ok: true,
    name: role.activeName,
    emoji: role.activeName === "买热搜" ? "🔥" : role.activeName === "危机公关" ? "🛡️" : "⚡",
    msg,
    cashGain: cashGain || undefined,
    faceGain: faceGain || undefined,
  };
}

/**
 * v4 · 操控舆论（方向 4）：玩家在 /news 付费炒作自营公司。
 * - 每轮限 1 次行动（usedRound === roundIndex 拒绝）
 * - 手段成本计入 burnTotal（烧钱榜）；成功率受排面加成
 * - 成功：写公司 sentiment 横幅 + spinDoctorJson.pending（下一轮 settle 注入正面舆情放大营收）
 * - 水军失败 → 舆情反噬(负面+扣排面)；其余失败 → 无效曝光(轻微折损)
 */
export async function runSpinDoctor(playerId: string, tacticId: string) {
  const tactic = spinTacticById(tacticId);
  if (!tactic) throw new Error("未知的舆论手段");
  const run = await activeRun(playerId);

  const company = parseJson<CompanyState>(run.companyJson || "{}", emptyCompany(run.ceoId));
  const spin = parseJson<SpinDoctorState>(run.spinDoctorJson || "{}", emptySpinDoctor());
  const hasCompany = !!company && company.lines.length > 0;

  // 小马「钞能力顶流」被动：网络舆论手段价 −20%（本手段实际成本按折扣）
  const costMult = spinCostMult(run.ceoId);
  const effCost = Math.max(1, Math.round(tactic.cost * costMult));
  const effTactic: typeof tactic = { ...tactic, cost: effCost };

  const outcome = resolveSpin(effTactic, {
    cash: run.cash,
    faceScore: run.faceScore,
    usedThisRound: spin.usedRound === run.roundIndex,
    hasCompany,
    roundIndex: run.roundIndex,
    rng: Math.random,
  });
  if (outcome.kind === "insufficient" || outcome.kind === "noCompany" || outcome.kind === "usedThisRound") {
    throw new Error(outcome.msg);
  }

  // 落库：扣现金、加烧钱(马老师×1.1)、改排面；写公司舆情横幅；记录进行中状态(待下轮注入)
  const newSpin: SpinDoctorState = {
    usedRound: run.roundIndex,
    pending: outcome.pending, // 成功才有；下轮结算后由 round.ts 置空
    cardPending: null,
    lastRound: run.roundIndex,
    lastLabel: tactic.name,
  };
  const companyWithSentiment = outcome.sentiment
    ? { ...company, sentiment: outcome.sentiment }
    : company;

  const nextCash = Math.max(0, run.cash - effCost);
  const nextFace = Math.max(0, run.faceScore + outcome.faceDelta);
  // v5 #6：操控舆论洗负面 —— 成功则降低负面曝光(neg)，反噬则抬高
  const exp0 = parseJson<ExposureState>(run.exposureJson || "{}", emptyExposure());
  const nextExp: ExposureState = { ...exp0, neg: Math.max(0, (exp0.neg || 0) + outcome.negDelta) };
  await db.playerRun.update({
    where: { id: run.id },
    data: {
      cash: nextCash,
      burnTotal: { increment: Math.round(effCost * burnCreditMult(run.ceoId)) }, // 烧钱榜口径（马老师×1.1）
      faceScore: nextFace,
      spinDoctorJson: JSON.stringify(newSpin),
      companyJson: JSON.stringify(companyWithSentiment),
      exposureJson: JSON.stringify(nextExp),
    },
  });
  await db.drainAction.create({
    data: { runId: run.id, kind: "SPINDOCTOR", amount: effCost, faceGain: outcome.faceDelta, causeTag: "SPINDOCTOR" },
  });
  await touchAction(run.id);
  await mirrorCash(playerId, nextCash, run.accruedInterest);

  return {
    ok: true,
    kind: outcome.kind,
    msg: outcome.msg,
    tacticName: tactic.name,
    emoji: tactic.emoji,
    addBurn: outcome.addBurn,
    faceDelta: outcome.faceDelta,
    negDelta: outcome.negDelta,
    sentiment: outcome.sentiment,
    cost: effCost,
    costDiscount: costMult < 1, // 小马：舆论价折扣生效
  };
}

/**
 * 排水口 5 v2：run 借款（抵押授信）。
 * 授信 = Σ(现金100% + 正股70% + 锁定股权50% + 不动产60%) × 杠杆乘数 + 还款加分（v4 无固定上限）；
 * 还可借 = 授信 − 负债本息。借来的现金同样计入抵押物（拟真重复质押）。
 */
export async function runBorrow(playerId: string, amount: number) {
  const run = await activeRun(playerId);
  // 每轮限借一次：本轮已借过直接拒绝
  if (run.lastBorrowRound === run.roundIndex) {
    throw new Error("本轮已经借过钱了，银行要风控复盘——下一轮再来吧");
  }
  const { collateral, debt, accruedInterest } = await loanCapacityOf(playerId, run);
  const refuse = validateRunBorrow(collateral.capacity, debt, accruedInterest, amount);
  if (refuse) throw new Error(refuse);

  // 借款不直接进现金：冻结一轮，下一轮推轮时解冻到账（防止「借了立刻梭哈」的瞬时限速拉满）
  await db.playerRun.update({
    where: { id: run.id },
    data: {
      debt: { increment: amount },
      frozenCash: { increment: amount },
      lastBorrowRound: run.roundIndex,
    },
  });
  await db.drainAction.create({
    data: { runId: run.id, kind: "LOAN", amount: 0, faceGain: 0, causeTag: "LOAN" },
  });
  await touchAction(run.id);
  return {
    amount,
    debt: debt + amount,
    capacity: collateral.capacity,
    frozen: true, // 冻结一轮，下轮到账
    frozenCash: run.frozenCash + amount,
  };
}

/** 计算某 run 的抵押授信与剩余可借（含负债本息占用） */
async function loanCapacityOf(
  playerId: string,
  run: { cash: number; debt: number; accruedInterest: number; stocksJson: string; estatesJson: string; totalRepaid?: number }
) {
  const lockedStocksL = parseJson<LockedStock[]>(run.stocksJson, []);
  const estatesL = parseJson<RunEstate[]>(run.estatesJson, []);
  const holdingsL = await db.holding.findMany({ where: { playerId } });
  const companiesL = await db.company.findMany({ select: { id: true, currentPrice: true } });
  const priceMapL = new Map(companiesL.map((c) => [c.id, c.currentPrice]));
  let stockV = 0;
  for (const h of holdingsL) stockV += h.shares * (priceMapL.get(h.companyId) ?? 0);
  const collateral = collateralCapacity({
    cash: run.cash,
    stocksValue: stockV,
    lockedValue: lockedStocksValue(lockedStocksL),
    estatesValue: estatesValue(estatesL),
    totalRepaid: run.totalRepaid ?? 0,
  });
  return { collateral, debt: run.debt, accruedInterest: run.accruedInterest };
}

/** run 还款：优先还利息 */
export async function runRepay(playerId: string, amount: number) {
  const run = await activeRun(playerId);
  const totalOwed = run.debt + run.accruedInterest;
  if (totalOwed <= 0) throw new Error("没有待还贷款");
  const pay = Math.min(Math.max(amount, 0), totalOwed, run.cash);
  if (pay <= 0) throw new Error("现金不足或金额非法");

  const interest = Math.min(pay, run.accruedInterest);
  const principal = pay - interest;
  const newDebt = run.debt - principal;
  await db.playerRun.update({
    where: { id: run.id },
    data: {
      cash: { decrement: pay },
      debt: newDebt,
      accruedInterest: Math.max(0, run.accruedInterest - interest),
      totalRepaid: { increment: pay }, // 信用加分：每还 1 元，总授信 +0.5 元
    },
  });
  await touchAction(run.id);
  await mirrorCash(playerId, run.cash - pay, Math.max(0, run.accruedInterest - interest));
  return { interest, principal };
}

/**
 * 本轮新闻刷新：每轮推进都换一批新闻（优先真实源，4s 超时/失败降级内置新闻库），
 * 写入 run.roundNewsJson。用途：① 玩家据此判断风口项目 ② 风口「升值概率」随新闻风向浮动。
 */
export async function refreshRoundNews(runId: string, roundIndex: number): Promise<RoundNewsItem[]> {
  let raw: Array<{ title: string; source: string }> = [];
  try {
    const raced = await Promise.race([
      fetchNewsWithFallback(roundIndex),
      new Promise<null>((res) => {
        const t = setTimeout(() => res(null), 4000);
        // 不让这个守时器拖住进程退出
        (t as unknown as { unref?: () => void }).unref?.();
      }),
    ]);
    if (raced) {
      raw = raced.news.slice(0, WIND_NEWS_PER_ROUND).map((n) => ({ title: n.title, source: n.source }));
    }
  } catch {
    // 静默降级
  }
  if (raw.length === 0) {
    const fb = new FallbackSource(roundIndex);
    const news = await fb.fetchNews();
    raw = news.slice(0, WIND_NEWS_PER_ROUND).map((n) => ({ title: n.title, source: n.source }));
  }
  const items: RoundNewsItem[] = raw.map((n) => ({ title: n.title, source: n.source, tone: newsTone(n.title) }));
  await db.playerRun.update({ where: { id: runId }, data: { roundNewsJson: JSON.stringify(items) } });
  // 同步到全局「情报资讯」板块：未开局 / 未登录的玩家也能看到最近一批风口情报
  await mirrorGlobalWindNews(roundIndex, items);
  return items;
}

/** 全局风口情报缓存键（GameMeta） */
export const GLOBAL_WIND_NEWS_KEY = "windNewsGlobal";

/** 全局风口情报（GameMeta 缓存）：资讯板块的公开数据源 */
export async function mirrorGlobalWindNews(roundIndex: number, items: RoundNewsItem[]): Promise<void> {
  try {
    await db.gameMeta.upsert({
      where: { key: GLOBAL_WIND_NEWS_KEY },
      update: { value: JSON.stringify({ roundIndex, updatedAt: Date.now(), items }) },
      create: { key: GLOBAL_WIND_NEWS_KEY, value: JSON.stringify({ roundIndex, updatedAt: Date.now(), items }) },
    });
  } catch {
    // 缓存失败不影响主流程
  }
}

/** 读取全局风口情报（资讯板块用） */
export async function getGlobalWindNews(): Promise<{ roundIndex: number; updatedAt: number; items: RoundNewsItem[] }> {
  const meta = await db.gameMeta.findUnique({ where: { key: GLOBAL_WIND_NEWS_KEY } });
  if (!meta) return { roundIndex: 0, updatedAt: 0, items: [] };
  try {
    const parsed = JSON.parse(meta.value) as { roundIndex?: number; updatedAt?: number; items?: RoundNewsItem[] };
    return { roundIndex: parsed.roundIndex ?? 0, updatedAt: parsed.updatedAt ?? 0, items: parsed.items ?? [] };
  } catch {
    return { roundIndex: 0, updatedAt: 0, items: [] };
  }
}

/** 新闻利好/利空判定（关键词规则，与 classifier 同源思路，只取方向） */
function newsTone(title: string): RoundNewsItem["tone"] {
  const bad = ["监管", "罚款", "约谈", "反垄断", "通报", "整改", "处罚", "禁令", "新规", "审查", "立案", "专项整治",
    "道歉", "争议", "维权", "投诉", "起诉", "舆情", "差评", "翻车", "塌房", "丑闻", "下架", "裁员", "辞职", "离职",
    "亏损", "下滑", "召回", "事故", "暴跌", "减持", "诉讼", "停产"];
  const good = ["发布", "上线", "首发", "开售", "量产", "新品", "预售", "爆款", "突破", "斩获", "出货", "交付",
    "增长", "创纪录", "补贴", "降准", "中标", "合作", "融资", "获批", "涨停", "利好", "扩产", "订单", "扭亏"];
  if (bad.some((k) => title.includes(k))) return "bad";
  if (good.some((k) => title.includes(k))) return "good";
  return "neutral";
}

export { recordRunHistoryPointAtStart as recordStartPoint };

// ============================================================
// v2 M6 不动产拍卖抵押（db 编排层）
// 送拍即时拿抵押款（估值×50%）→ 下轮「下一轮」开锤：
// 75% 升值成交（拍卖行抽佣后补差价、地产交割）；25% 流拍贬值（地产退回、手续费计入负债）。
// ============================================================

/** 送拍：把名下第 estateIndex 处地产送进拍卖流程，抵押款即时到账 */
export async function pledgeEstateToAuction(playerId: string, estateIndex: number) {
  const run = await activeRun(playerId);
  const estates = parseJson<RunEstate[]>(run.estatesJson, []);
  const estate = estates[estateIndex];
  const refuse = validateAuctionPledge(estate);
  if (refuse) throw new Error(refuse);

  // v4 银行·抵押锁定：欠着银行债务时，质押中的地产不可送拍（会跌破非现金抵押覆盖线）
  const holdingsAu = await db.holding.findMany({ where: { playerId } });
  const companiesAu = await db.company.findMany({ select: { id: true, currentPrice: true } });
  const priceMapAu = new Map(companiesAu.map((c) => [c.id, c.currentPrice]));
  let stockVAu = 0;
  for (const h of holdingsAu) stockVAu += h.shares * (priceMapAu.get(h.companyId) ?? 0);
  const lockAu = mortgageLockOf({
    stockMarketV: stockVAu,
    lockedMarketV: lockedStocksValue(parseJson<LockedStock[]>(run.stocksJson, [])),
    estateMarketV: estatesValue(estates),
    debt: run.debt,
    accruedInterest: run.accruedInterest,
  });
  const mortgageRefuse = validateAuctionAgainstMortgage(lockAu, estate.value);
  if (mortgageRefuse) throw new Error(mortgageRefuse);

  const pledge = auctionPledgeCash(estate.value);
  estates[estateIndex] = {
    ...estate,
    auction: { pledge, startedRound: run.roundIndex },
  };
  await db.playerRun.update({
    where: { id: run.id },
    data: {
      estatesJson: JSON.stringify(estates),
      cash: { increment: pledge },
    },
  });
  await touchAction(run.id);
  await mirrorCash(playerId, run.cash + pledge, run.accruedInterest);
  return {
    name: estate.name,
    value: estate.value,
    pledge,
    pledgeRate: AUCTION_PLEDGE_RATE,
    roundIndex: run.roundIndex, // 下轮「下一轮」开锤
  };
}

/** 购置地产（资产页入口）：用现金买入市场池（基础虚构 + 省会地标）中的一处物业，进 estatesJson 并开始收租 */
export async function buyMarketEstate(playerId: string, estateId: string) {
  const run = await activeRun(playerId);
  const option = [...ESTATE_MARKET, ...PROVINCE_LANDMARK_MARKET].find((e) => e.id === estateId);
  if (!option) throw new Error("没有这处可购物业");
  const estates = parseJson<RunEstate[]>(run.estatesJson, []);
  if (estates.some((e) => e.name === option.name)) throw new Error("你已经拥有这处物业了");
  const price = option.value;
  if (price > run.cash) throw new Error("现金不够购置这处物业（现金收紧时先卖股/送拍或借款）");
  const newEstate: RunEstate = {
    tier: option.tier,
    name: option.name,
    value: price,
    weeklyRentRate: ESTATE_WEEKLY_RENT_RATE,
    decorated: false,
  };
  const newEstates = [...estates, newEstate];
  await db.playerRun.update({
    where: { id: run.id },
    data: { estatesJson: JSON.stringify(newEstates), cash: { decrement: price } },
  });
  await touchAction(run.id);
  await mirrorCash(playerId, run.cash - price, run.accruedInterest);
  return { name: option.name, value: price, tier: option.tier };
}

/** 供 loan 路由查询：当前抵押授信明细与还可借 */
export async function getLoanCapacity(playerId: string) {
  const run = await activeRun(playerId);
  const { collateral, debt, accruedInterest } = await loanCapacityOf(playerId, run);
  return {
    collateral,
    debt,
    accruedInterest,
    maxBorrow: Math.max(0, Math.floor(collateral.capacity - debt - accruedInterest)),
  };
}

// ============================================================
// v2 M4 事件卡系统（db 编排层）
// 发牌 → 结算（真实执行 effect）→ 重抽/离岸（技能联动）
// ============================================================

import { findTemplate, cardCashDelta, cardStockHit, cardEstateHit, cardDebtDelta } from "./cards";
import { CardTemplate, CardEffect, DOOM_CARDS, LUCK_CARDS } from "@/config/content";

export interface PlayerCard {
  id: string;
  type: "DOOM" | "LUCK";
  templateId: string;
  title: string;
  text: string;
  effect: CardEffect;
  revealed: boolean; // 已翻开但未结算（抽后发动技能的决策窗口）
  resolved: boolean;
  offshoreFrozenUntil: number | null;
  rerolled: boolean;
  issuedRound: number; // 属于哪个「日/轮」的当日3选1
  voided: boolean; // 3选1中未被选中的另外 2 张
}

function toPlayerCard(c: {
  id: string;
  type: string;
  templateId: string;
  revealedAt?: Date | null;
  resolvedAt: Date | null;
  effectJson: string;
  offshoreFrozenUntil?: Date | null;
  rerolled?: boolean;
  issuedRound?: number;
  voided?: boolean;
}): PlayerCard {
  const tpl = findTemplate(c.templateId);
  return {
    id: c.id,
    type: c.type as "DOOM" | "LUCK",
    templateId: c.templateId,
    title: tpl?.title ?? "未知事件",
    text: tpl?.text ?? "",
    effect: (parseJson(c.effectJson, null) ?? tpl?.effect) as CardEffect,
    revealed: !!c.revealedAt,
    resolved: !!c.resolvedAt,
    offshoreFrozenUntil: c.offshoreFrozenUntil ? c.offshoreFrozenUntil.getTime() : null,
    rerolled: c.rerolled ?? false,
    issuedRound: c.issuedRound ?? 0,
    voided: c.voided ?? false,
  };
}

/** 读取 run 当前未结算卡（「今日」待翻开的背面卡，每日 3 张直到玩家选 1 翻开） */
export async function getPendingCards(runId: string): Promise<PlayerCard[]> {
  const cards = await db.luckyCard.findMany({
    where: { runId, resolvedAt: null, voided: false },
    orderBy: { id: "asc" },
  });
  return cards.map(toPlayerCard);
}

/**
 * 发「今日」3选1事件卡：为本轮/日抽 3 张互不重复的背面卡。
 * 若当前已有未结算/未作废的当日卡（说明本轮还没结算完）则不再重复发。
 * 返回本轮实际发牌的 PlayerCard 数组（无则 []）。
 */
export async function dealRoundCards(
  runId: string,
  roundIndex: number,
  opts?: { force?: boolean }
): Promise<PlayerCard[]> {
  const existing = await db.luckyCard.findMany({
    where: { runId, resolvedAt: null, voided: false },
    take: 1,
  });
  if (existing.length > 0 && !opts?.force) return [];

  const rng = makeRng(hashSeed(`roundcard-${runId}-${roundIndex}`));
  const templateIds = drawDistinct3(rng);
  const created: PlayerCard[] = [];
  for (const templateId of templateIds) {
    const tpl = findTemplate(templateId);
    const row = await db.luckyCard.create({
      data: {
        runId,
        type: tpl.type,
        templateId,
        effectJson: JSON.stringify(tpl.effect),
        issuedTick: roundIndex,
        issuedRound: roundIndex,
      },
    });
    created.push(toPlayerCard(row));
  }
  return created;
}

/**
 * 抽 3 张互不重复的事件卡模板：厄运:好运 = 1:1（好坏各半），同池内不重复；
 * 若某池不足则回退允许重复（模板池通常远大于 3，极少触发）。
 */
function drawDistinct3(rng: () => number): string[] {
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) {
    const isDoom = rng() < 0.5;
    const pool = isDoom ? DOOM_CARDS : LUCK_CARDS;
    // 同池内避免重复：优先从未选过的模板里抽
    const usedInPool = pool.filter((t) => ids.includes(t.id)).map((t) => t.id);
    const candidates = pool.filter((t) => !usedInPool.includes(t.id));
    const src = candidates.length > 0 ? candidates : pool;
    ids.push(src[Math.floor(rng() * src.length)].id);
  }
  return ids;
}

/** 把本轮已翻开那张以外的「当日3选1」未结算卡全部作废（选 1 其余放弃） */
async function voidSiblingDayCards(runId: string, roundIndex: number, keepId: string) {
  await db.luckyCard.updateMany({
    where: {
      runId,
      issuedRound: roundIndex,
      resolvedAt: null,
      voided: false,
      id: { not: keepId },
    },
    data: { voided: true },
  });
}

/** 玩家点了「下一轮」进入新的一天：先把上一轮遗留未翻开的卡全部作废，确保每轮自动换新 */
export async function voidAllPendingCards(runId: string) {
  await db.luckyCard.updateMany({
    where: { runId, resolvedAt: null, voided: false },
    data: { voided: true },
  });
}

/** 自动生效的卡（推轮时上一轮未确认的事件卡） */
export interface AutoSettledCard {
  title: string;
  type: "DOOM" | "LUCK";
  desc: string[];
}

/**
 * 推轮自动生效：上一轮未确认（未翻开 / 翻开未确认）的事件卡不能靠拖延躲过去，
 * 进入下一轮时按「默认效果」自动结算（不发动技能：马老师不撕、一鸣不放大）。
 * 已翻开的优先结算；都没翻开则命运替你抽第一张；离岸冻结等无法结算的卡作废跳过。
 */
export async function autoSettlePendingCards(playerId: string): Promise<AutoSettledCard[]> {
  const run = await activeRun(playerId);
  const pendings = await db.luckyCard.findMany({
    where: { runId: run.id, resolvedAt: null, voided: false },
  });
  if (pendings.length === 0) return [];
  // 已翻开的排前面（玩家已经看过牌面，直接生效）；同轮由 voidSiblingDayCards 收尾
  pendings.sort((a, b) => (b.revealedAt?.getTime() ?? 0) - (a.revealedAt?.getTime() ?? 0));

  const out: AutoSettledCard[] = [];
  for (const c of pendings) {
    const fresh = await db.luckyCard.findUnique({ where: { id: c.id } });
    if (!fresh || fresh.resolvedAt || fresh.voided) continue; // 已被同轮结算连带作废
    try {
      // 两阶段：未翻开的卡第一次调用只「翻开」，需再调一次才进入「确认生效」结算
      const first = await resolveRoundCard(playerId, c.id, { confirm: true });
      const r = first.phase === "revealed" ? await resolveRoundCard(playerId, c.id, { confirm: true }) : first;
      out.push({
        title: r.card.title,
        type: r.card.type,
        desc: r.desc.length > 0 ? r.desc : ["风平浪静，没有实际影响"],
      });
    } catch {
      // 离岸冻结等无法自动结算的卡：作废跳过（冻结技能仍然有效）
      await db.luckyCard.update({ where: { id: c.id }, data: { voided: true } });
    }
  }
  // 兜底：任何仍未结算的残留卡全部作废，保证下一轮发卡干净
  await voidAllPendingCards(run.id);
  return out;
}

/**
 * 事件卡 v2 两阶段流程（抽后发动技能）：
 * ① reveal：翻开卡面（不结算），返回内容与本卡可发动的技能（马老师撕好运 / 一鸣算法推荐）；
 * ② confirm：玩家确认生效（可选 boost=true 发动算法推荐 ×1.2），此时才真实结算并作废其余 2 张。
 *
 * 「被动付费计入负债」：结算产生的负向现金（罚款类 CASH_FINE）不再扣现金，而是直接计入负债，
 * 与 DEBT_HIT 同口径——逼玩家被动加杠杆，利息照计。
 */
export async function resolveRoundCard(
  playerId: string,
  cardId: string,
  opts?: { confirm?: boolean; boost?: boolean }
): Promise<{
  card: PlayerCard;
  phase: "revealed" | "settled";
  canReroll: boolean; // 马老师：已翻开的好运卡可撕
  canBoost: boolean; // 一鸣：已翻开的厄运卡可发动算法推荐
  deltaCash: number;
  deltaDebt: number; // 本次计入负债的金额
  desc: string[];
}> {
  const run = await activeRun(playerId);
  const card = await db.luckyCard.findFirst({ where: { id: cardId, runId: run.id } });
  if (!card) throw new Error("没有这张卡");
  if (card.resolvedAt) throw new Error("这张卡已经结算过了");

  const skillId = run.ceo.skillId as CeoSkillId;

  // —— 阶段一：翻开（不结算）——
  if (!card.revealedAt) {
    // 贾老板离岸冻结：冻结期内不允许翻开（等于躲过了）
    const now = Date.now();
    if (card.offshoreFrozenUntil && card.offshoreFrozenUntil.getTime() > now) {
      throw new Error("这张厄运卡已被你离岸冻结，躲过这一劫了");
    }
    await db.luckyCard.update({ where: { id: card.id }, data: { revealedAt: new Date() } });
    await touchAction(run.id);
    const revealed = toPlayerCard({ ...card, revealedAt: new Date() });
    return {
      card: revealed,
      phase: "revealed",
      canReroll: skillId === "REROLL_CARD" && card.type === "LUCK" && !card.rerolled,
      canBoost: skillId === "CARD_PREVIEW" && card.type === "DOOM",
      deltaCash: 0,
      deltaDebt: 0,
      desc: [],
    };
  }

  // —— 阶段二：确认生效（真实结算）——
  if (!opts?.confirm) throw new Error("这张卡已翻开，确认后才生效");

  const tpl = findTemplate(card.templateId);
  const effect = (parseJson(card.effectJson, null) ?? tpl.effect) as CardEffect;
  const desc: string[] = [];
  let cashDelta = 0;
  let debtDelta = 0;
  let newCash: number | null = null;

  // 一鸣「算法推荐」：翻开后玩家选择发动 → 厄运效果 ×1.2（更狠地亏；好运不可发动）
  const boost = !!opts.boost && skillId === "CARD_PREVIEW" && card.type === "DOOM";
  const doomBoost = boost ? CARD_PREVIEW_DOOM_BOOST : 1;
  if (boost) desc.push("🔮 算法推荐已发动：厄运效果 ×1.2");

  // CASH_FINE：现金罚没/奖励。
  // pct 语义：DOOM 为正数（扣现金比例）、LUCK 为负数（加现金比例，好运烫手）。
  // v2「被动付费计入负债」：DOOM 的负向 delta 不再扣现金，直接计入负债（利息照计，逼你被动加杠杆）；
  // LUCK 的正向 delta 仍是现金到账。
  if (effect.kind === "CASH_FINE") {
    const raw = cardCashDelta(effect, Math.max(run.cash, 0)) * (effect.pct >= 0 ? doomBoost : 1);
    let delta = -raw;
    let note = "";
    if (delta < 0) {
      // 被动付费 → 计入负债
      const amount = Math.abs(delta);
      debtDelta = Math.max(1, Math.round(amount));
      const newDebt = run.debt + debtDelta;
      await db.playerRun.update({ where: { id: run.id }, data: { debt: newDebt } });
      await db.drainAction.create({
        data: {
          runId: run.id,
          kind: "CARD",
          amount: debtDelta,
          faceGain: 0,
          causeTag: "CARD",
          createdAt: new Date(),
        },
      });
      desc.push(`这笔账付不出现金，直接计入负债 +${debtDelta.toLocaleString()}（日息 0.5% 照计）${note}`);
      // 负债率被推过红线 → 只挂「待判定」，等本轮结算完再定生死（先结算后判定）
      const flagged = await flagCardBankruptcy(playerId, run.id, newDebt, run.accruedInterest);
      if (flagged) desc.push("⚠️ 负债率已过红线！先结算后判定 —— 推「下一轮」把本轮收支算完才知道死不死。");
      cashDelta = 0; // 现金不动
    } else if (delta > 0) {
      // 贾老板「下周回国」：好运到账的钱被跑路中介抽走 30%（好事缩水）
      if (run.ceo.skillId === "OFFSHORE") {
        const fee = Math.round(delta * OFFSHORE_FEE_RATE);
        delta -= fee;
        note = "（下周回国跑路中介抽走 30%）";
      }
      cashDelta = delta;
      newCash = run.cash + delta;
      if (delta !== 0) {
        await db.drainAction.create({
          data: {
            runId: run.id,
            kind: "CARD",
            amount: Math.abs(delta),
            faceGain: 0,
            causeTag: "CARD",
            createdAt: new Date(),
          },
        });
        const pctShow = ((Math.abs(delta) / Math.max(1, run.cash)) * 100).toFixed(1);
        desc.push(`现金 +${Math.abs(delta).toLocaleString()}（${pctShow}%）${note}`);
      }
    }
  }

  // ESTATE_HIT：地产估值打折（一鸣算法放大跌幅）
  const estateHit = cardEstateHit(effect);
  if (estateHit) {
    const estates = parseJson<RunEstate[]>(run.estatesJson, []);
    const hitPct = estateHit.pct * doomBoost;
    const updated = estates.map((e) =>
      e.tier === estateHit.tier ? { ...e, value: Math.max(0, e.value * (1 + hitPct)) } : e
    );
    const lost = estatesValue(estates) - estatesValue(updated);
    await db.playerRun.update({ where: { id: run.id }, data: { estatesJson: JSON.stringify(updated) } });
    if (lost > 0) {
      await db.drainAction.create({
        data: { runId: run.id, kind: "CARD", amount: lost, faceGain: 0, causeTag: "CARD", createdAt: new Date() },
      });
      const tierLabel = estates.find((e) => e.tier === estateHit.tier)?.name ?? `档${estateHit.tier}资产`;
      desc.push(`${tierLabel}估值 -${(lost / 1e8).toFixed(1)}亿`);
    }
  }

  // DEBT_HIT（直接负债卡）：抽到即按总资产 ×pct 增加负债（绕过现金），逼玩家被动加杠杆
  let debtIncreased = 0;
  if (effect.kind === "DEBT_HIT") {
    const grossAssets = await grossAssetsOf(playerId, run);
    const hitPct = effect.pct * doomBoost;
    debtIncreased = Math.max(1, Math.round(cardDebtDelta({ ...effect, pct: hitPct }, Math.max(0, grossAssets))));
    const newDebt = run.debt + debtIncreased;
    await db.playerRun.update({ where: { id: run.id }, data: { debt: newDebt } });
    await db.drainAction.create({
      data: { runId: run.id, kind: "CARD", amount: debtIncreased, faceGain: 0, causeTag: "CARD", createdAt: new Date() },
    });
    desc.push(`直接负债 +${(debtIncreased / 1e8).toFixed(2)} 亿（总资产 ${(grossAssets / 1e8).toFixed(1)} 亿 × ${(hitPct * 100).toFixed(0)}%）`);
    // 负债率被推过红线 → 只挂「待判定」，等本轮结算完再定生死（先结算后判定）
    const flagged = await flagCardBankruptcy(playerId, run.id, newDebt, run.accruedInterest);
    if (flagged) desc.push("⚠️ 负债率已过红线！先结算后判定 —— 推「下一轮」把本轮收支算完才知道死不死。");
  }

  // STOCK_HIT / MEME_PUMP：即时作用于目标公司 currentPrice（一鸣只放大厄运下跌，妖股好运上涨不放大）
  const stockHitRaw = cardStockHit(effect);
  if (stockHitRaw) {
    const stockHit = { ...stockHitRaw, pct: stockHitRaw.pct <= 0 ? stockHitRaw.pct * doomBoost : stockHitRaw.pct };
    const targets: Array<{ id: string }> =
      stockHit.mode === "company"
        ? await db.company.findMany({ where: { id: stockHit.target }, select: { id: true } })
        : stockHit.mode === "sector"
          ? await db.company.findMany({ where: { sector: stockHit.target }, select: { id: true } })
          : await db.company.findMany({ select: { id: true } });
    let firstHit = "";
    for (const t of targets) {
      const comp = await db.company.findUnique({ where: { id: t.id } });
      if (!comp) continue;
      const newPrice = Math.max(0.01, Math.round(comp.currentPrice * (1 + stockHit.pct) * 100) / 100);
      await db.company.update({ where: { id: t.id }, data: { currentPrice: newPrice } });
      if (!firstHit) firstHit = `${comp.name} ${stockHit.pct >= 0 ? "+" : ""}${(stockHit.pct * 100).toFixed(1)}%`;
    }
    if (firstHit) desc.push(firstHit + (targets.length > 1 ? ` 等 ${targets.length} 家` : ""));
  }

  // 方向6·舆情事件卡：翻出即发酵为公司舆情，下一轮真实作用于自营公司营收/估值/排面。
  // 复用 forced→pending 管线：即时写公司横幅 + 记 cardPending，由 round.ts 在下轮 settle 当作 forced 舆情消费。
  if (effect.kind === "OPINION") {
    const company = parseJson<CompanyState>(run.companyJson || "{}", emptyCompany(run.ceoId));
    const spin = parseJson<SpinDoctorState>(run.spinDoctorJson || "{}", emptySpinDoctor());
    if (company.lines.length > 0) {
      const ev: CompanySentiment = {
        tone: effect.tone,
        title: effect.tone === "neg" ? `舆情发酵：${tpl.title}` : `利好消息：${tpl.title}`,
        desc: tpl.text,
        roundIndex: run.roundIndex,
      };
      const companyWith = { ...company, sentiment: ev };
      const spinWith = { ...spin, cardPending: ev };
      await db.playerRun.update({
        where: { id: run.id },
        data: { companyJson: JSON.stringify(companyWith), spinDoctorJson: JSON.stringify(spinWith) },
      });
      desc.push(
        effect.tone === "neg"
          ? "🧨 负面舆情发酵中：公司下一轮营收会被拖累，排面或受挫"
          : "🚀 正面舆情发酵中：公司下一轮营收将被放大"
      );
    } else {
      desc.push("公司还没正式开张，这条舆情暂无实际影响");
    }
  }

  await db.luckyCard.update({ where: { id: card.id }, data: { resolvedAt: new Date() } });
  // 3选1：翻开这一张后，把本轮其余未选的 2 张作废
  await voidSiblingDayCards(run.id, card.issuedRound, card.id);
  const settled = toPlayerCard({ ...card, resolvedAt: new Date(), voided: false });

  // 现金写回（若被 CASH_FINE 好运加钱改动）
  if (newCash !== null) {
    await db.playerRun.update({ where: { id: run.id }, data: { cash: newCash } });
    await mirrorCash(playerId, newCash, run.accruedInterest);
  }
  await touchAction(run.id);
  return {
    card: settled,
    phase: "settled",
    canReroll: false,
    canBoost: false,
    deltaCash: cashDelta,
    deltaDebt: debtDelta + debtIncreased,
    desc,
  };
}

/**
 * 卡结算加负债后的「待破产判定」标记（先结算后判定）。
 * 不在这里直接判死：只把 run 标成待判定，等玩家推「下一轮」把本轮所有收支结算完，
 * 由 core/round.ts 的最终快照统一裁定。超过 BANKRUPT_GRACE_TICKS 仍不推轮，则由市场 tick 判死。
 */
async function flagCardBankruptcy(playerId: string, runId: string, newDebt: number, accruedInterest: number): Promise<boolean> {
  const runB = await db.playerRun.findUnique({ where: { id: runId } });
  if (!runB) return false;
  const lockedStocksB = parseJson<LockedStock[]>(runB.stocksJson, []);
  const estatesB = parseJson<RunEstate[]>(runB.estatesJson, []);
  const holdingsB = await db.holding.findMany({ where: { playerId } });
  const companiesB = await db.company.findMany({ select: { id: true, currentPrice: true } });
  const priceMapB = new Map(companiesB.map((c) => [c.id, c.currentPrice]));
  let stockV = 0;
  for (const h of holdingsB) stockV += h.shares * (priceMapB.get(h.companyId) ?? 0);
  const cashB = runB.cash;
  const netWorthB = computeRunNetWorth({
    holdings: holdingsB,
    priceOf: (id) => priceMapB.get(id) ?? 0,
    cash: cashB,
    lockedStocks: lockedStocksB,
    estates: estatesB,
    debt: newDebt,
    accruedInterest,
  });
  const assetsB = stockV + cashB + lockedStocksValue(lockedStocksB) + estatesValue(estatesB);
  if (!isBankrupt(netWorthB, newDebt, accruedInterest, assetsB)) return false;
  const tickNow = await currentTickIndex();
  await db.playerRun.update({
    where: { id: runId },
    data: { bankruptPendingTick: runB.bankruptPendingTick >= 0 ? runB.bankruptPendingTick : tickNow },
  });
  return true;
}

/** 马老师 REROLL 与 贾老板 OFFSHORE（旧 v2 技能）已随方向5 下线（skillId=__ROLE__ 不再触发），相关逻辑删除。 */

// ============================================================
// v2 M5 死亡回放（db 编排层）
// ============================================================

import { buildDeathReplay, DeathReplayData } from "./replay";

/** 破产瞬间生成死亡回放并落库（幂等：已有回放则跳过） */
export async function generateDeathReplay(runId: string, _playerId: string, tickIndex: number): Promise<void> {
  const existing = await db.deathReplay.findUnique({ where: { runId } });
  if (existing) return; // 幂等

  const run = await db.playerRun.findUnique({ where: { id: runId } });
  if (!run) return;
  const drains = await db.drainAction.findMany({ where: { runId } });
  const history = parseJson<Array<{ t: number; v: number }>>(run.netWorthHistoryJson, []);
  const rng = makeRng(hashSeed(`replay-${runId}-${tickIndex}`));

  const replay = buildDeathReplay({
    history,
    drains: drains.map((d) => ({ causeTag: d.causeTag, amount: d.amount })),
    faceScore: run.faceScore,
    startNetWorth: run.startNetWorth,
    endNetWorth: history.length > 0 ? history[history.length - 1].v : 0,
    rng,
  });

  await db.deathReplay.create({
    data: {
      runId,
      timelineJson: JSON.stringify(replay.timeline),
      causePieJson: JSON.stringify(replay.causePie),
      epitaph: replay.epitaph,
      faceScore: replay.faceScore,
    },
  });
}

/** 读取某个死亡回放（按 replayId；无则 null） */
export async function getDeathReplay(replayId: string) {
  const replay = await db.deathReplay.findUnique({
    where: { id: replayId },
    include: { run: { include: { player: true, ceo: true } } },
  });
  if (!replay) return null;
  return {
    id: replay.id,
    runId: replay.runId,
    epitaph: replay.epitaph,
    faceScore: replay.faceScore,
    likes: replay.likes,
    createdAt: replay.createdAt,
    nickname: replay.run.player.nickname,
    codename: replay.run.ceo.codename,
    ceoId: replay.run.ceo.id,
    timeline: parseJson<Array<{ t: number; v: number; label: string }>>(replay.timelineJson, []),
    causePie: parseJson<Array<{ tag: string; label: string; amount: number }>>(replay.causePieJson, []),
    netWorthCurve: parseJson<Array<{ t: number; v: number }>>(replay.run.netWorthHistoryJson, []),
  };
}

/** 回放收藏册：全部死亡回放（按时间倒序） */
export async function listReplays() {
  const replays = await db.deathReplay.findMany({
    orderBy: { createdAt: "desc" },
    include: { run: { include: { player: true, ceo: true } } },
  });
  return replays.map((r) => ({
    id: r.id,
    runId: r.runId,
    epitaph: r.epitaph,
    faceScore: r.faceScore,
    likes: r.likes,
    createdAt: r.createdAt,
    nickname: r.run.player.nickname,
    codename: r.run.ceo.codename,
    ceoId: r.run.ceo.id,
    timeline: parseJson<Array<{ t: number; v: number; label: string }>>(r.timelineJson, []),
    causePie: parseJson<Array<{ tag: string; label: string; amount: number }>>(r.causePieJson, []),
    netWorthCurve: parseJson<Array<{ t: number; v: number }>>(r.run.netWorthHistoryJson, []),
  }));
}

/** 点赞（每个 IP 每个回放限 1 次，简单防刷） */
export async function likeReplay(replayId: string, ip: string): Promise<{ likes: number }> {
  const replay = await db.deathReplay.findUnique({ where: { id: replayId } });
  if (!replay) throw new Error("没有这个回放");

  // 用 GameMeta 记录 IP 已点赞的 replayId 集合（简单防刷）
  const key = `like:${replayId}:${ip}`;
  const exists = await db.gameMeta.findUnique({ where: { key } });
  if (exists) throw new Error("你已经点过赞了");

  await db.gameMeta.create({ data: { key, value: "1" } });
  const updated = await db.deathReplay.update({
    where: { id: replayId },
    data: { likes: { increment: 1 } },
  });
  return { likes: updated.likes };
}
