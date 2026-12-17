// v2 玩家回合制核心：玩家点「下一轮」推进自己的一个「日/轮」。
// 每轮只处理这位玩家自己的小经济（风口投资结算 / 地产租金进水 / 排面变现），
// 并结算全局市场 tick 已带来的被动影响后重算净资产与破产判定。
// 全局市场 tick（股票/妖股价格、新闻事件）仍独立推进，二者并行不重复计费。

import { db } from "@/lib/db";
import { makeRng, hashSeed } from "./random";
import {
  computeRunNetWorth,
  isBankrupt,
  RunEstate,
  LockedStock,
  PendingBox,
  SplurgeQuotaState,
  settleBlindBox,
  settleAuction,
  rollSplurgeQuota,
  RoundNewsItem,
} from "./run";
import { estatesValue, lockedStocksValue } from "./run";
import { estatesRentPerTick } from "./run";
import { FACE_PERK_TIERS, FACE_PERK_MIN_CASH, ROUNDS_PER_WEEK, CASH_INTEREST_PER_ROUND, FLOW_MONETIZE_THRESHOLD, FLOW_MONETIZE_RATE, FLOW_MONETIZE_MIN, WIND_EQUITY_BACK } from "@/config/tuning";
import { totalAssets, HoldingLike } from "./portfolio";
import { dealRoundCards, autoSettlePendingCards, refreshRoundNews, AutoSettledCard } from "./runDb";
import type { CeoSkillId } from "@/config/content";
import { settleCompanyRound, emptyCompany } from "./company";
import type { CompanyState, CompanySentiment } from "./company";
import { emptySpinDoctor } from "./spindoctor";
import type { SpinDoctorState } from "./spindoctor";
import { emptyExposure } from "./exposure";
import type { ExposureState } from "./exposure";
import {
  NEG_TRIGGER_THRESHOLD,
  NEG_TRIGGER_BASE_CHANCE,
  NEG_TRIGGER_MAX_CHANCE,
  NEG_TRIGGER_COOLDOWN_ROUNDS,
  NEG_RANDOM_EVENT_NEG,
  NEG_RANDOM_EVENT_FACE,
  NEG_OPINION_BACKLASH,
  HOLDING_CONTROL_PCT,
  HOLDING_DIVIDEND_RATE,
  HOLDING_LOST_NEG,
  HOLDING_LOST_FACE,
  HOLDING_PRICE_BOOST,
  HOLDING_PRICE_BOOST_MIN_REV,
} from "@/config/tuning";
import { CEO_COMPANY_SEED } from "@/config/content";

function parseJson<T>(s: string, fallback: T): T {
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

async function tickIndexNow(): Promise<number> {
  const meta = await db.gameMeta.findUnique({ where: { key: "tickIndex" } });
  return meta ? Number(meta.value) : 0;
}

export interface RoundResult {
  roundIndex: number;
  boxSettles: Array<{
    project: string;
    returned: number;
    lost: number;
    zero: boolean;
    outcome: "zero" | "back" | "jackpot";
    equity?: number; // 无论输赢都返还的项目股权金额
  }>;
  rentIncome: number;
  facePerk: { hit: boolean; amount: number; label: string } | null;
  interestAccrued: number;
  cashInterest: number; // 现金每日固定利息（进水）
  idlePenalty: number;
  dealtCard: number; // 本轮实际新发的当日卡张数（3选1 = 3）
  bankrupt: boolean;
  netWorth: number;
  /** 流量变现：排面达标后每轮的被动进账 */
  flowIncome: number;
  /** 本轮开锤的拍卖结果 */
  auctions: Array<{
    name: string;
    outcome: "sold" | "failed";
    finalValue: number;
    cashGain: number; // sold：到手差价
    newValue: number; // failed：流拍后估值
    feeDebt: number; // failed：计入负债的手续费
  }>;
  /** 推轮时上一轮未确认事件卡的自动生效结果（默认效果，不发动技能） */
  cardAutoSettles: AutoSettledCard[];
  /** 本轮解冻到账的借款金额（上一轮借的钱冻结一轮后到账） */
  unfrozenCash: number;
  /** 本轮新闻（每轮刷新，供玩家判断风口风向） */
  news: RoundNewsItem[];
  /** 新一轮奢靡额度（总资产×20% + 结转，最多累计 5 轮） */
  splurgeQuota: number;
  /** v4 自营公司本轮结算（营收进账 / 舆情 / 公司估值） */
  company: {
    cashAdd: number;
    opinion: CompanySentiment | null;
    lineRevs: Array<{ id: string; name: string; rev: number; tone: "flat" | "up" | "down" }>;
    faceDelta: number;
    valuation: number;
    name: string;
    emblem: string;
  } | null;
  /** v5 #6 曝光度正/负子项本轮结算：正面峰(pos)、负面负担(neg) 与触发的随机负面事件 */
  exposure: {
    pos: number;
    neg: number;
    negOpinionAdd: number; // 本轮被负面舆情波及 +neg
    negEvent: { title: string; desc: string; neg: number; face: number } | null; // 负面过高随机触发
  };
  /** v5 #7 控股上市公司本轮结算（分红 / 联动抬股价 / 跌破控制权） */
  holding?: {
    companyId: string;
    companyName: string;
    /** 控股% (0~1)，<0.51 = 已跌破控制线 */
    pct: number;
    /** 本轮控股分红（进水，>0 = 仍在控股并收到分红） */
    dividend: number;
    /** 本轮把控股公司股价抬升了多少（操作联动，0=未触发） */
    priceBoost: number;
    /** 跌破控制线告警（本轮刚跌破，触发负面曝光） */
    lostControl: boolean;
  } | null;
}

/** 玩家「下一轮」：推进自己的轮次并结算本轮经济 */
export async function advanceRound(playerId: string): Promise<RoundResult> {
  const season = await db.weeklySeason.findFirst({ where: { status: "ACTIVE" } });
  const run = await db.playerRun.findFirst({
    where: { seasonId: season?.id, playerId, status: "ACTIVE" },
    include: { ceo: true },
  });
  if (!run) throw new Error("还没有进行中的 run，先选一位 CEO 开局");

  const tick = await tickIndexNow();
  const lockedStocks = parseJson<LockedStock[]>(run.stocksJson, []);
  const estates = parseJson<RunEstate[]>(run.estatesJson, []);
  const holdings = await db.holding.findMany({ where: { playerId } });
  const companies = await db.company.findMany();
  const priceMap = new Map(companies.map((c) => [c.id, c.currentPrice]));
  const priceOf = (id: string) => priceMap.get(id) ?? 0;

  let cash = run.cash;
  let faceScore = run.faceScore; // v4：舆情负面可扣排面（翻车清零在破产分支另置 0）
  let accruedInterest = run.accruedInterest;
  let debt = run.debt; // 本轮内可能因「被动付费计入负债」增加
  // 借款冻结解冻：上一轮借的钱此刻解冻到账（可自由支配）
  const unfrozenCash = run.frozenCash;
  if (unfrozenCash > 0) cash += unfrozenCash;
  const rng = makeRng(hashSeed(`round-${run.id}-${run.roundIndex + 1}`));

  // ---------- 0. 拍卖行开锤：上一轮送拍的地产在本轮结算（大概率升值成交 / 小概率流拍贬值） ----------
  const auctions: RoundResult["auctions"] = [];
  {
    let auctionChanged = false;
    for (let i = estates.length - 1; i >= 0; i--) {
      const es = estates[i];
      if (!es.auction || es.auction.startedRound > run.roundIndex) continue; // 本轮刚送拍的，下轮才开锤
      const res = settleAuction(es, rng());
      if (res.outcome === "sold") {
        // 成交：拍卖行按成交价×结算比例放款，扣除已付抵押款后的差价补给玩家；地产交割移除
        cash += res.cashGain;
        estates.splice(i, 1);
        auctions.push({ name: es.name, outcome: "sold", finalValue: res.finalValue, cashGain: res.cashGain, newValue: 0, feeDebt: 0 });
      } else {
        // 流拍：地产贬值退回，手续费计入负债（被动付费）
        es.value = res.newValue;
        delete es.auction;
        if (res.feeDebt > 0) {
          debt += res.feeDebt;
          await db.drainAction.create({
            data: { runId: run.id, kind: "DECOR", amount: res.feeDebt, faceGain: 0, causeTag: "CARD", createdAt: new Date() },
          });
        }
        auctions.push({ name: es.name, outcome: "failed", finalValue: 0, cashGain: 0, newValue: res.newValue, feeDebt: res.feeDebt });
      }
      auctionChanged = true;
    }
    if (auctionChanged) {
      await db.playerRun.update({
        where: { id: run.id },
        data: { estatesJson: JSON.stringify(estates) },
      });
    }
  }

  // ---------- 1. 风口投资结算（上一轮投的，本轮到期开奖） ----------
  const pendingBoxes = parseJson<PendingBox[]>(run.blindBoxJson, []);
  const stillPending: PendingBox[] = [];
  const boxSettles: RoundResult["boxSettles"] = [];
  let equityChanged = false;
  for (const box of pendingBoxes) {
    if (box.placedRound >= run.roundIndex + 1) {
      stillPending.push(box); // 本轮刚投的，下一轮才到期
      continue;
    }
    const { returned, lost, outcome } = settleBlindBox(box, rng());
    cash += returned;
    // 无论输赢，都返还一部分「项目股权」（投入额 × WIND_EQUITY_BACK），计入锁定股权资产
    const equityBack = Math.max(1, Math.round(box.amount * WIND_EQUITY_BACK));
    lockedStocks.push({ name: `${box.project}·股权`, amount: equityBack });
    equityChanged = true;
    if (outcome === "zero") {
      await db.drainAction.create({
        data: { runId: run.id, kind: "BLIND_BOX", amount: box.amount, faceGain: 0, causeTag: "BLIND_BOX", createdAt: new Date() },
      });
    } else if (outcome === "jackpot") {
      // 头奖巨款：记一条流水（进水）
      await db.drainAction.create({
        data: { runId: run.id, kind: "BLIND_BOX", amount: 0, faceGain: 0, causeTag: "BLIND_BOX", createdAt: new Date() },
      });
    }
    boxSettles.push({ project: box.project, returned, lost, zero: outcome === "zero", outcome, equity: equityBack });
  }
  if (stillPending.length !== pendingBoxes.length) {
    await db.playerRun.update({ where: { id: run.id }, data: { blindBoxJson: JSON.stringify(stillPending) } });
  }

  // ---------- 1.5 现金每日固定利息（进水口，激励活跃操作） ----------
  let cashInterest = 0;
  if (cash > 0) {
    cashInterest = cash * CASH_INTEREST_PER_ROUND;
    cash += cashInterest;
  }

  // ---------- 2. 地产租金进水（每轮≈一天，摊派周租金） ----------
  let rentIncome = 0;
  if (estates.length > 0) {
    rentIncome = estatesRentPerTick(estates, ROUNDS_PER_WEEK);
    cash += rentIncome;
  }

  // ---------- 3. 排面「变现/分红」：排面越高，本轮触发随机回血概率越高 ----------
  let facePerk: RoundResult["facePerk"] = null;
  const tier = [...FACE_PERK_TIERS].reverse().find((t) => run.faceScore >= t.min);
  if (tier) {
    const chance = Math.min(tier.maxChance, 0.03 + tier.maxChance * (run.faceScore / 3000));
    if (rng() < chance) {
      const nw = computeRunNetWorth({
        holdings,
        priceOf,
        cash,
        lockedStocks,
        estates,
        debt,
        accruedInterest,
      });
      const amount = Math.max(FACE_PERK_MIN_CASH, nw * tier.pct);
      cash += amount;
      facePerk = {
        hit: true,
        amount,
        label: `曝光度 ${run.faceScore.toFixed(0)} 变现/分红`,
      };
    } else {
      facePerk = { hit: false, amount: 0, label: "曝光没变现，面子不是钱" };
    }
  }

  // ---------- 3.5 流量变现：排面达到阈值后，每轮按净资产比例的稳定被动进账 ----------
  let flowIncome = 0;
  if (run.faceScore >= FLOW_MONETIZE_THRESHOLD) {
    const nw = computeRunNetWorth({
      holdings,
      priceOf,
      cash,
      lockedStocks,
      estates,
      debt,
      accruedInterest,
    });
    flowIncome = Math.max(FLOW_MONETIZE_MIN, nw * FLOW_MONETIZE_RATE);
    cash += flowIncome;
  }

  // ---------- 4. 债务利息计提：单时钟原则（P-1 修复）----------
  // 利息只由全局市场 tick（runDb.processRunsTick）统一计提；玩家「下一轮」不再重复计息。
  // 「钱和破产只有一个裁判」：消除 tick 与回合双收利息的双时钟 bug。
  // accruedInterest 此处保持进入本回合时的快照值（来自上一次 tick），不在此处变动。
  const interestAccrued = 0;

  // ---------- 5.（v4 目标反转：已删除「躺平惩罚/彻底摆烂破产」，不再逼你破产） ----------
  const idlePenalty = 0;

  // ---------- 5.5 v4 自营公司结算（开源进水口）：每轮各业务线营收进现金，受排面→舆情双向影响 ----------
  const companyJson0 = parseJson<CompanyState>(run.companyJson || "{}", emptyCompany(run.ceoId));
  let companyReport: RoundResult["company"] = null;
  {
    const prev = companyJson0 && companyJson0.lines && companyJson0.lines.length ? companyJson0 : emptyCompany(run.ceoId);
    // 操控舆论 / 舆情事件卡 pending：上一轮玩家付费炒作成功 或 翻开的舆情事件卡 → 本轮强制注入该舆情
    // 二者互斥但可并存存储：优先消费主动操控(操控舆论)的 pending；无则消费事件卡发酵的 cardPending。
    const spin = parseJson<SpinDoctorState>(run.spinDoctorJson || "{}", emptySpinDoctor());
    let forced: CompanySentiment | null = null;
    let consumeCardPending = false;
    if (spin.pending) forced = { ...spin.pending };
    else if (spin.cardPending) {
      forced = { ...spin.cardPending };
      consumeCardPending = true;
    }
    const res = settleCompanyRound(prev, rng, faceScore, run.roundIndex + 1, forced);
    if (res.cashAdd > 0 || res.faceDelta !== 0 || res.report.opinion) {
      cash += res.cashAdd;
      faceScore = Math.max(0, faceScore + res.faceDelta);
      await db.playerRun.update({ where: { id: run.id }, data: { companyJson: JSON.stringify(res.state) } });
    } else {
      // 无营收/无舆情（如公司未初始化）也推进 roundIndex 防重复结算
      await db.playerRun.update({ where: { id: run.id }, data: { companyJson: JSON.stringify(res.state) } });
    }
    // 本轮已消费掉舆情 → 清空，避免下轮重复注入（分清来源：操控 pending vs 事件卡 cardPending）
    if (forced) {
      await db.playerRun.update({
        where: { id: run.id },
        data: {
          spinDoctorJson: JSON.stringify(consumeCardPending ? { ...spin, cardPending: null } : { ...spin, pending: null }),
        },
      });
    }
    companyReport = {
      cashAdd: res.cashAdd,
      opinion: res.report.opinion,
      lineRevs: res.report.lineRevs,
      faceDelta: res.faceDelta,
      valuation: res.state.valuation,
      name: res.state.name,
      emblem: res.state.emblem,
    };
  }

  // ---------- 5.55 v5 #7 控股上市公司结算：持 ≥51% 每轮分红 + 轻推股价；跌破 → 停分红 + 负面曝光 ----------
  let holdingRes: RoundResult["holding"] = null;
  // 跌破控制线产生的负面曝光量（在 5.6 曝光块并入 neg/face，保证与既有负面值结算同一写入点）
  let holdingLostNeg = 0;
  let holdingLostFace = 0;
  {
    // 该 CEO 是否绑定控股上市公司（王思聪等无绑定 → 跳过）
    const seed = CEO_COMPANY_SEED.find((c) => c.ceoId === run.ceoId);
    const linkedId = seed?.linkedCompanyId ?? null;
    const co = linkedId ? companies.find((c) => c.id === linkedId) : undefined;
    if (linkedId && co && (co.totalShares ?? 0) > 0) {
      const holding = holdings.find((h) => h.companyId === linkedId);
      const shares = holding?.shares ?? 0;
      const pct = shares / co.totalShares; // 0~1
      const controlled = pct >= HOLDING_CONTROL_PCT;

      // v5 #8 董事会质询「停分红」处罚：截止轮次前，即便控股也不派息
      const penalty = parseJson<{ stopDividendUntilRound?: number }>(run.inquiryPenaltyJson || "{}", {});
      const dividendStopped = (penalty.stopDividendUntilRound ?? -1) >= run.roundIndex + 1;

      let dividend = 0;
      let priceBoost = 0;
      let lostControl = false;

      if (controlled && !dividendStopped) {
        // a) 每轮控股分红：控股股权市值 × 分红率（进水；自营公司营收越好 → 股价越高 → 分红越多）
        const stakeValue = shares * priceOf(linkedId);
        dividend = stakeValue * HOLDING_DIVIDEND_RATE;
        if (dividend > 0) cash += dividend;
        // 重新控股时确保 controlling 标记为真（供未来跌破 tripwire 生效）
        if (holding && !holding.controlling) {
          await db.holding.update({ where: { id: holding.id }, data: { controlling: true } });
          holding.controlling = true;
        }
        // b) 操作联动股价：自营公司本轮净营收达标 → 轻推控股股价（经营越好股价越涨 → 分更多）
        const selfRev = companyReport?.cashAdd ?? 0;
        if (selfRev >= HOLDING_PRICE_BOOST_MIN_REV) {
          priceBoost = co.currentPrice * HOLDING_PRICE_BOOST;
          const newPrice = Math.max(1, co.currentPrice + priceBoost);
          co.currentPrice = newPrice; // 更新本地 priceMap，供后续净资产/分红计算使用
          priceMap.set(linkedId, newPrice);
          // 联动写库：让控股公司股价/走势对玩家可见，并在下次市场 tick 前保持（均值回归缓慢拉回）
          try {
            const hist = parseJson<Array<{ t: number; p: number }>>(co.priceHistoryJson || "[]", []);
            hist.push({ t: run.roundIndex + 1, p: newPrice });
            await db.company.update({
              where: { id: linkedId },
              data: { currentPrice: newPrice, priceHistoryJson: JSON.stringify(hist.slice(-240)) },
            });
          } catch {
            /* 联动写库失败不阻塞本轮 */
          }
        }
      } else if (controlled && dividendStopped) {
        // 仍控股但被董事会质询停了分红：不派息、不抬股价（问责期），但不触发跌破负面
        // （保持 controlling 标记，等处罚轮次结束自动恢复分红）
      } else if (holding?.controlling && shares > 0) {
        // c) 跌破控制线（此前控股、如今持股 <51%）：停分红 + 一次性负面曝光（市场看衰创始人套现）
        lostControl = true;
        holdingLostNeg = HOLDING_LOST_NEG;
        holdingLostFace = HOLDING_LOST_FACE;
        // 控制权已丢失，清除 controlling 标记（避免每轮重复告警；分红因 pct<0.51 天然停止）
        await db.holding.update({ where: { id: holding.id }, data: { controlling: false } });
      }

      holdingRes = { companyId: linkedId, companyName: co.name, pct, dividend, priceBoost, lostControl };
    }
  }

  // ---------- 5.6 v5 #6 曝光度正/负子项结算：负面值累计 + 过高随机触发负面事件 ----------
  // 负面子项(neg)是本局独立的「麻烦指数」：被负面舆情反噬 +neg；过高后每轮随机触发一件负面事件。
  // 正面峰(pos)只是展示口径（本局曝光最高到过多少），不改任何数值引擎。
  // faceScore(净曝光度)已被 5.5 舆情扣减；破产分支会在此轮末将其清零（见步骤 8），故 neg 不进身价。
  let negOpinionAdd = 0;
  let negEvent: RoundResult["exposure"]["negEvent"] = null;
  let finalExposure: ExposureState = emptyExposure();
  {
    const exp0 = parseJson<ExposureState>(run.exposureJson || "{}", emptyExposure());
    const exp: ExposureState = { ...exp0, pos: Math.max(exp0.pos || 0, 0), neg: Math.max(0, exp0.neg || 0) };

    // a) 负面舆情反噬 → +neg（本轮公司翻车横幅）
    const companyFaceDelta = companyReport?.faceDelta ?? 0;
    const companyOpinionNeg = companyReport?.opinion?.tone === "neg";
    if (companyFaceDelta < 0 || companyOpinionNeg) {
      const add = Math.round(NEG_OPINION_BACKLASH * (1 + Math.min(1, (faceScore + NEG_OPINION_BACKLASH) / 200)));
      exp.neg += add;
      negOpinionAdd = add;
    }

    // a2) v5 #7 跌破控股控制线 → 市场看衰创始人套现：一次性 +neg、扣净曝光度
    if (holdingLostNeg > 0) {
      exp.neg += holdingLostNeg;
      faceScore = Math.max(0, faceScore - holdingLostFace);
    }

    // b) 负面过高 → 随机触发一件负面事件（冷却防连刷）
    const thisRound = run.roundIndex + 1;
    const cooled = thisRound - exp.lastNegEventRound > NEG_TRIGGER_COOLDOWN_ROUNDS;
    if (exp.neg >= NEG_TRIGGER_THRESHOLD && cooled) {
      const chance = Math.min(NEG_TRIGGER_MAX_CHANCE, NEG_TRIGGER_BASE_CHANCE + Math.max(0, exp.neg - NEG_TRIGGER_THRESHOLD) / 400);
      if (rng() < chance) {
        const titles = [
          ["负面发酵", "你招黑的旧账被重新翻出来，全网围观你的翻车现场。"],
          ["合作方划清界限", "看你负面缠身，几家合作方连夜发声明『业务调整』。"],
          ["监管约谈", "负面太多引来关注，监管请你喝茶聊一聊你的高调。"],
          ["路人缘崩了", "广告主撤单，代言掉没，连路人都开始踩你。"],
        ];
        const roll = Math.floor(rng() * titles.length) % titles.length;
        exp.neg += NEG_RANDOM_EVENT_NEG;
        faceScore = Math.max(0, faceScore - NEG_RANDOM_EVENT_FACE);
        exp.lastNegEventRound = thisRound;
        negEvent = { title: titles[roll][0], desc: titles[roll][1], neg: NEG_RANDOM_EVENT_NEG, face: NEG_RANDOM_EVENT_FACE };
      }
    }

    // c) 正面峰展示：pos = 本局曝光(faceScore)历史最高（不写回数值引擎，仅展示口径）
    exp.pos = Math.max(exp.pos, Math.max(0, faceScore));

    await db.playerRun.update({ where: { id: run.id }, data: { exposureJson: JSON.stringify(exp), faceScore } });
    finalExposure = exp;
  }

  // ---------- 6. 落库：现金、负债、利息、轮次 +1，记录净资产点；滚动奢靡额度 ----------
  const newRound = run.roundIndex + 1;
  await db.playerRun.update({
    where: { id: run.id },
    data: {
      cash,
      debt,
      accruedInterest,
      faceScore, // v4：可能被负面舆情扣减
      roundIndex: newRound,
      lastActionTick: tick,
      frozenCash: 0,
      // 风口返还的项目股权（无论输赢都有一部分）
      ...(equityChanged ? { stocksJson: JSON.stringify(lockedStocks) } : {}),
    },
  });
  await mirrorRunCash(playerId, cash, accruedInterest);

  const netWorth = computeRunNetWorth({
    holdings,
    priceOf,
    cash,
    lockedStocks,
    estates,
    debt,
    accruedInterest,
  });
  const history = parseJson<Array<{ t: number; v: number }>>(run.netWorthHistoryJson, []);
  history.push({ t: tick * 1000 + newRound, v: netWorth });
  await db.playerRun.update({
    where: { id: run.id },
    data: { netWorthHistoryJson: JSON.stringify(history.slice(-2000)) },
  });

  // 奢靡额度滚动：新一轮额度 = 现金×10%，未花完逐轮叠加结转（最多累计 5 轮的现金额度）
  const prevQuota = parseJson<SplurgeQuotaState | null>(run.splurgeQuotaJson || "null", null);
  const newQuota = rollSplurgeQuota(prevQuota, cash, newRound);
  await db.playerRun.update({
    where: { id: run.id },
    data: { splurgeQuotaJson: JSON.stringify(newQuota) },
  });

  // 破产判定统一后移到「本轮所有结算项（含事件卡自动生效、新闻刷新）全部完成之后」——见步骤 8。
  // （旧逻辑在事件卡自动结算前就判死，会出现「已被判破产却还在扣钱」的错位）

  // ---------- 7. 进入新的一天：先把上一轮遗留未翻开卡作废，再发今日「3选1」新卡 ----------
  // 修复「点下一轮事件卡不自动更新」：每次推进都强制刷新一轮新卡。
  // v3：上一轮未确认的事件卡不能靠拖延躲过——自动按默认效果生效（不发动技能）。
  let dealtCard = 0;
  let cardAutoSettles: AutoSettledCard[] = [];
  if (run.status === "ACTIVE") {
    cardAutoSettles = await autoSettlePendingCards(playerId); // 先结算/作废上一轮遗留
    const dealt = await dealRoundCards(run.id, newRound, { force: true });
    dealtCard = dealt.length;
  }

  // ---------- 7.5 本轮新闻刷新（每轮换一批，供玩家判断风口风向） ----------
  const roundNews = await refreshRoundNews(run.id, newRound);

  // ---------- 8. 全部结算完成后，再统一判定是否破产 ----------
  const finalRun = await db.playerRun.findUnique({ where: { id: run.id } });
  const finalHoldings = await db.holding.findMany({ where: { playerId } });
  const finalCompanies = await db.company.findMany();
  const finalPriceMap = new Map(finalCompanies.map((c) => [c.id, c.currentPrice]));
  const finalPriceOf = (id: string) => finalPriceMap.get(id) ?? 0;
  const finalLocked = parseJson<LockedStock[]>(finalRun?.stocksJson ?? "[]", []);
  const finalEstates = parseJson<RunEstate[]>(finalRun?.estatesJson ?? "[]", []);
  const finalCash = finalRun?.cash ?? cash;
  const finalDebt = finalRun?.debt ?? debt;
  const finalInterest = finalRun?.accruedInterest ?? accruedInterest;
  const finalAssets =
    totalAssets(finalHoldings, finalPriceOf, finalCash) +
    lockedStocksValue(finalLocked) +
    estatesValue(finalEstates);
  const finalNetWorth = computeRunNetWorth({
    holdings: finalHoldings,
    priceOf: finalPriceOf,
    cash: finalCash,
    lockedStocks: finalLocked,
    estates: finalEstates,
    debt: finalDebt,
    accruedInterest: finalInterest,
  });
  let bankrupt = finalRun?.status === "BANKRUPT";
  if (!bankrupt && isBankrupt(finalNetWorth, finalDebt, finalInterest, finalAssets)) {
    bankrupt = true;
    await db.playerRun.update({
      where: { id: run.id },
      data: { status: "BANKRUPT", bankruptedAt: new Date(), bankruptPendingTick: -1, burnTotal: 0, faceScore: 0 }, // 翻车清零：烧钱与排面归零（榜单按 v6-E 定格快照展示破产前一轮）
    });
    const { generateDeathReplay } = await import("./runDb");
    await generateDeathReplay(run.id, playerId, tick);
  } else if (!bankrupt && (finalRun?.bankruptPendingTick ?? -1) >= 0) {
    // 本轮结算完又活过来了：清掉「待破产判定」标记（先结算后判定的价值所在）
    await db.playerRun.update({ where: { id: run.id }, data: { bankruptPendingTick: -1 } });
  }

  // v6-E 终局定格快照：健康走完这一轮（未破产）→ 刷新「破产前一轮」数据。
  // 若本轮破产则**不覆盖**——保留上一轮结算时的快照，即榜单要记录的「破产前的一轮」。
  if (!bankrupt && finalRun) {
    await db.playerRun.update({
      where: { id: run.id },
      data: {
        boardSnapshotJson: JSON.stringify({
          roundIndex: finalRun.roundIndex,
          cash: finalCash,
          debt: finalDebt,
          accruedInterest: finalInterest,
          assets: finalAssets,
          netWorth: finalNetWorth,
          burnTotal: finalRun.burnTotal ?? 0,
          faceScore: finalRun.faceScore ?? 0,
        }),
      },
    });
  }

  return {
    roundIndex: newRound,
    boxSettles,
    rentIncome,
    facePerk,
    interestAccrued,
    cashInterest,
    idlePenalty,
    dealtCard,
    bankrupt,
    netWorth: finalNetWorth,
    flowIncome,
    auctions,
    company: companyReport,
    splurgeQuota: newQuota.available,
    cardAutoSettles,
    unfrozenCash,
    news: roundNews,
    exposure: {
      pos: finalExposure.pos,
      neg: finalExposure.neg,
      negOpinionAdd,
      negEvent,
    },
    holding: holdingRes,
  };
}

/** run.cash → player.cash 镜像（v1 交易 UI 复用） */
async function mirrorRunCash(playerId: string, cash: number, accruedInterest: number) {
  await db.player.update({ where: { id: playerId }, data: { cash, accruedInterest } });
}
