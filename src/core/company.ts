// v4《大厂风云》自营公司核心（方向 2：自营公司 + 多业务线 + 排面→舆情双向）
// 状态存 PlayerRun.companyJson；营收每轮进现金（进水口/开源），对冲烧钱对身价的侵蚀。
// 说明：批次 2 公司「估值」为叙事展示值；真实经济效果 = 每轮净营收落袋到现金（避免与现金双计）。
// 每条业务线有独立成长：盈利推动 growth 复利抬升后续基准营收。

import {
  BIZ_DRIFT_SD,
  FACE_OPINION_BASE,
  FACE_OPINION_SCALE,
  FACE_OPINION_CAP,
  FACE_OPINION_CEIL,
  OPINION_POS_REVENUE,
  OPINION_NEG_REVENUE,
  OPINION_NEG_VALUATION,
  OPINION_NEG_FACE,
  OPINION_NEG_FACE_CAP,
  OPINION_COOLDOWN_ROUNDS,
  COMPANY_VALUATION_MULT,
} from "@/config/tuning";
import { CEO_COMPANY_SEED, CeoCompanySeed, BizSensitivity } from "@/config/content";
import { assertFinite } from "./random";
import { bizRevMult, forcedPosRevBonus, negEvadeChance } from "./roleEngine";

/** 业务线运行时（line 的静态字段来自 seed；dynamic 部分存 growth/lastRev） */
export interface CompanyLineState {
  id: string;
  name: string;
  baseRevPerRound: number;
  growthCoeff: number;
  sensitivity: BizSensitivity;
  lv: number; // 档位（批次 2 固定 1，升级在批次 4 用烧钱实现）
  growth: number; // 累积成长（0 起，每盈利一轮 + growthCoeff，有效营收 = base×(1+growth)）
  lastRev: number; // 上一轮该线净营收
}

export interface CompanySentiment {
  tone: "pos" | "neg";
  title: string;
  desc: string;
  roundIndex: number; // 产生舆情事件的轮次
}

/** 自营公司运行时状态（存 PlayerRun.companyJson） */
export interface CompanyState {
  ceoId: string;
  name: string;
  emblem: string;
  tagline: string;
  brandTolerance: number; // 0~1，越高越抗负面
  lines: CompanyLineState[];
  valuation: number; // 叙事估值（展示）
  revenue: number; // 累计净营收（进现金后的累计，展示）
  roundIndex: number; // 最近已结算轮次（防重复结算）
  lastOpinionRound: number; // 最近一次舆情轮次（冷却防连刷）
  sentiment: CompanySentiment | null; // 最近一次舆情（UI 展示用）
}

export interface CompanySettleReport {
  /** 本轮合计净营收（已进现金） */
  cashAdd: number;
  /** 本轮舆情（可为空=风平浪静） */
  opinion: CompanySentiment | null;
  /** 本轮营收明细（每线一行，供 UI） */
  lineRevs: Array<{ id: string; name: string; rev: number; tone: "flat" | "up" | "down" }>;
  /** 舆情造成的排面变动（负=反噬扣排面） */
  faceDelta: number;
}

/** 空状态兜底（公司未初始化时） */
export function emptyCompany(ceoId: string): CompanyState {
  return {
    ceoId,
    name: "",
    emblem: "🏢",
    tagline: "",
    brandTolerance: 0.5,
    lines: [],
    valuation: 0,
    revenue: 0,
    roundIndex: -1,
    lastOpinionRound: -1,
    sentiment: null,
  };
}

/** 从 CEO seed 初始化公司（开局/复活时调用）。valuation 起步 = 各线基准营收 × 成长倍数 */
export function initCompany(ceoId: string): CompanyState {
  const seed: CeoCompanySeed | undefined = CEO_COMPANY_SEED.find((c) => c.ceoId === ceoId);
  if (!seed) return emptyCompany(ceoId);
  const lines: CompanyLineState[] = seed.lines.map((l) => ({
    id: l.id,
    name: l.name,
    baseRevPerRound: l.baseRevPerRound,
    growthCoeff: l.growthCoeff,
    sensitivity: l.sensitivity,
    lv: 1,
    growth: 0,
    lastRev: 0,
  }));
  const baseSum = lines.reduce((s, l) => s + l.baseRevPerRound, 0);
  // 起步估值 ≈ 各线当前基准月营收 × 常数（几亿量级，叙事用）
  const valuation = assertFinite(baseSum * COMPANY_VALUATION_MULT, "company.init.valuation");
  return {
    ceoId,
    name: seed.name,
    emblem: seed.emblem,
    tagline: seed.tagline,
    brandTolerance: seed.brandTolerance,
    lines,
    valuation,
    revenue: 0,
    roundIndex: -1,
    lastOpinionRound: -1,
    sentiment: null,
  };
}

/** 公司估值（展示值）：随累计净营收复利抬升 + 舆情调整，供身价榜语义参考 */
function companyValuationOf(state: CompanyState): number {
  return assertFinite(Math.max(0, state.valuation), "company.valuation");
}

function sensitivityFactor(s: BizSensitivity): number {
  if (s === "high") return 1.4;
  if (s === "mid") return 1.0;
  return 0.7; // low：对负面不敏感
}

/** 正态采样近似（Box-Muller），供行业景气波动 */
function gauss(rng: () => number): number {
  const u = Math.max(1e-9, rng());
  const v = Math.max(1e-9, rng());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const POS_TITLES = [
  ["全网爆火", "产品出圈，直播间挤爆，订单量起飞。"],
  ["行业看好", "机构集体唱多，业务线进入高景气。"],
  ["榜单登顶", "下载/销量登顶，广告主排队送钱。"],
  ["大佬点赞", "行业领袖公开夸你，舆情一片向好。"],
];
const NEG_TITLES = [
  ["公关翻车", "一次口误被无限放大，评论区沦陷。"],
  ["质量风波", "翻车现场被刷屏，退款潮来袭。"],
  ["监管点名", "被权威点名，合作方连夜划清界限。"],
  ["舆论反噬", "高调过头招来群嘲，路人缘跌到谷底。"],
];

/**
 * 每轮结算公司（纯函数）：
 * - 每条业务线营收 = 有效基准 × 行业景气 × 舆情乘数，计入 cashAdd
 * - 舆情事件：默认按排面值决定触发概率与正/负倾向（被动）
 * - forcedOpinion（可选，操控舆论/主动炒作注入）：若提供则本轮不再随机 roll，
 *   直接采用该舆情作为本轮 sentiment 与营收乘数来源；pos 抬估值、neg 折损。
 * @param faceScore 当前排面（决定舆情概率与正负倾向）
 * @param forced 主动注入的舆情（玩家操控舆论），null/undefined 走默认被动逻辑
 * @returns 结算后的 state、进账、报告、排面变动（扣排面为负）
 */
export function settleCompanyRound(
  prev: CompanyState,
  rng: () => number,
  faceScore: number,
  roundIndex: number,
  forced?: CompanySentiment | null
): { state: CompanyState; cashAdd: number; faceDelta: number; report: CompanySettleReport } {
  if (prev.roundIndex === roundIndex) {
    // 本轮已结算过（幂等），不重复
    return { state: prev, cashAdd: 0, faceDelta: 0, report: { cashAdd: 0, opinion: null, lineRevs: [], faceDelta: 0 } };
  }
  if (prev.lines.length === 0) {
    const st = { ...prev, roundIndex };
    return { state: st, cashAdd: 0, faceDelta: 0, report: { cashAdd: 0, opinion: null, lineRevs: [], faceDelta: 0 } };
  }

  let state: CompanyState = {
    ...prev,
    lines: prev.lines.map((l) => ({ ...l })),
    roundIndex,
  };

  // ---- 舆情判定（先决定本轮舆情，再算每线营收）----
  let opinion: CompanySentiment | null = null;
  const inCooldown = roundIndex - prev.lastOpinionRound <= OPINION_COOLDOWN_ROUNDS;
  let faceDelta = 0;

  if (forced) {
    // ---- 主动操控舆论 / 主动技注入：本轮强制采用注入的舆情（跳过被动 roll）----
    // 小马「钞能力顶流」被动：其推动/操控的正面流量额外 +30%（forcedPosRevBonus 在 cashAdd 处并入 pos 乘数）
    opinion = { ...forced, roundIndex };
    state.sentiment = opinion;
    state.lastOpinionRound = roundIndex; // 主动炒作后进入冷却，防下轮被动连抽叠加
  } else {
    let prob = FACE_OPINION_BASE + Math.max(0, faceScore) * FACE_OPINION_SCALE;
    prob = Math.min(FACE_OPINION_CAP, prob);

    if (!inCooldown && rng() < prob) {
      // 事件触发：决定正/负。低排面=正流量为主；高排面=「枪打出头鸟」，负面占比升高
      const negShare = Math.min(0.75, 0.15 + Math.max(0, faceScore - FACE_OPINION_CEIL * 0.3) / (FACE_OPINION_CEIL * 3));
      const isNeg = rng() < negShare;
      const roll = Math.floor(rng() * 4) % 4;
      if (isNeg) {
        // 一鸣「算法预判」被动：有一定概率预判并规避这次负面（不触发、不影响营收/估值/排面）
        if (rng() < negEvadeChance(prev.ceoId)) {
          // 被"算法提前预判"，压掉这次负面，本轮保持平稳
          opinion = null;
        } else {
          // 品牌承受度缓冲：容忍度高 → 该舆情降级为「平稳」（负面影响小到可忽略则不触发）
          const tol = prev.brandTolerance;
          if (rng() < tol) {
            // 高容忍度下负面被压住一部分：仍算舆情，但影响按 (1 - tol) 折算，且不扣排面太多
            opinion = { tone: "neg", title: NEG_TITLES[roll][0] + "（所幸品牌扛住了）", desc: NEG_TITLES[roll][1], roundIndex };
            faceDelta = -Math.round(Math.min(faceScore * OPINION_NEG_FACE_CAP, OPINION_NEG_FACE) * (1 - tol));
          } else {
            opinion = { tone: "neg", title: NEG_TITLES[roll][0], desc: NEG_TITLES[roll][1], roundIndex };
            faceDelta = -Math.round(Math.min(faceScore * OPINION_NEG_FACE_CAP, OPINION_NEG_FACE));
          }
          state.lastOpinionRound = roundIndex;
        }
      } else {
        opinion = { tone: "pos", title: POS_TITLES[roll][0], desc: POS_TITLES[roll][1], roundIndex };
        state.lastOpinionRound = roundIndex;
      }
      state.sentiment = opinion;
    }
  }

  // ---- 舆情过期收敛（v5 #1 修复：本轮「风平浪静、无新舆情」时清掉历史横幅）----
  // 旧逻辑：settlement 只在 forced / roll 命中时更新 state.sentiment，其余轮次沿用上一轮旧值，
  // 导致「无舆情轮」仍悬挂上一轮的舆情横幅，看起来像点了下一轮却没刷新。
  // 现约定：sentiment 表示「本轮」舆情——本轮若没有产出新舆情（opinion 为 null），一律清空，UI 横幅随之消失。
  if (!opinion) state.sentiment = null;

  // ---- 计算每线营收 ----
  const lineRevs: CompanySettleReport["lineRevs"] = [];
  const negMult = opinion?.tone === "neg" ? 1 - OPINION_NEG_REVENUE : 1;
  // 正面舆情营收加成：小马被动「钞能力顶流」——对其推动/操控出来的正面流量额外 +30%（forcedPosRevBonus）
  const posBonus = opinion?.tone === "pos" ? (forced ? forcedPosRevBonus(prev.ceoId) : 0) : 0;
  const posMult = opinion?.tone === "pos" ? 1 + OPINION_POS_REVENUE + posBonus : 1;
  // 强子被动「重仓实干」：自营实业净营收整体 +15%（叠加到现金入账）
  const revBoost = bizRevMult(prev.ceoId); // 默认 1，强子 1.15
  let cashAdd = 0;
  const grown = state.lines.map((l) => {
    const drift = 1 + gauss(rng) * BIZ_DRIFT_SD; // 行业景气波动
    const effBase = l.baseRevPerRound * (1 + l.growth);
    // 舆情乘数按线敏感度加权：敏感线受影响更明显
    const sens = sensitivityFactor(l.sensitivity);
    let rev = effBase * Math.max(0.2, drift) * (1 + (posMult - 1) * sens) * (1 + (negMult - 1) * sens) * revBoost;
    rev = assertFinite(Math.max(0, rev), "company.lineRev");
    // 盈利复利：净营收为正则该线成长
    const grow = rev > 0 ? l.growth + l.growthCoeff : Math.max(0, l.growth - l.growthCoeff * 0.3);
    cashAdd += rev;
    let tone: "flat" | "up" | "down";
    if (opinion) tone = opinion.tone === "pos" ? "up" : opinion.tone === "neg" ? "down" : "flat";
    else tone = drift >= 1.02 ? "up" : "down";
    lineRevs.push({ id: l.id, name: l.name, rev, tone });
    return { ...l, growth: grow, lastRev: rev };
  });
  state.lines = grown;

  // ---- 累计营收与叙事估值 ----
  state.revenue += cashAdd;
  if (opinion?.tone === "neg") {
    state.valuation *= 1 - OPINION_NEG_VALUATION;
  } else if (opinion?.tone === "pos") {
    state.valuation *= 1 + OPINION_NEG_VALUATION * 0.8; // 正面小幅抬估值
  } else {
    // 平稳：估值随盈利缓增（成长本身代表增值）
    const growthRate = Math.min(0.05, cashAdd / Math.max(1, companyValuationOf(state)) * 0.5);
    state.valuation *= 1 + growthRate;
  }
  state.valuation = assertFinite(Math.max(1, state.valuation), "company.valuation2");

  const report: CompanySettleReport = { cashAdd, opinion, lineRevs, faceDelta };
  return { state, cashAdd, faceDelta, report };
}
