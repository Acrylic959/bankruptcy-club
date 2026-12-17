// v2 M5 死亡回放纯函数
// 破产瞬间生成：资产曲线 + 关键节点 + 败因饼图 + 墓志铭
// 纯函数：输入 run 快照，输出结构化回放数据（db 落库由 runDb/API 完成）

import { REPLAY_KEY_NODES, VARIETY_LIKE_DIVISOR } from "@/config/tuning";
import { EPITAPHS } from "@/config/content";
import { assertFinite } from "./random";

/** 净资产曲线点 */
export interface NetWorthPoint {
  t: number;
  v: number;
}

/** 败因饼图分片 */
export interface CauseSlice {
  tag: string; // MEME_STOCK / BLIND_BOX / SPLURGE / CARD / INTEREST / INFLATION / LOAN
  amount: number;
  label: string;
}

/** 关键节点标注 */
export interface KeyNode {
  t: number;
  v: number;
  label: string;
}

export const CAUSE_LABELS: Record<string, string> = {
  MEME_STOCK: "妖股",
  BLIND_BOX: "风口盲盒",
  SPLURGE: "奢靡消费",
  CARD: "事件卡",
  INTEREST: "贷款利息",
  INFLATION: "现金通胀",
  LOAN: "杠杆贷款",
  DECOR: "装修排面",
  IDLE: "躺平罚没",
};

/** 从排水流水聚合败因饼图（按 causeTag 汇总金额，降序） */
export function aggregateCauses(
  drains: Array<{ causeTag: string; amount: number }>
): CauseSlice[] {
  const acc = new Map<string, number>();
  for (const d of drains) {
    if (d.amount <= 0) continue;
    acc.set(d.causeTag, (acc.get(d.causeTag) ?? 0) + d.amount);
  }
  return [...acc.entries()]
    .map(([tag, amount]) => ({
      tag,
      amount: assertFinite(amount, `cause.${tag}`),
      label: CAUSE_LABELS[tag] ?? tag,
    }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * 从净资产曲线挑选关键节点（用于回放时间轴标注）。
 * 策略：取首点、末点，以及曲线中"最大单段跌幅"的起点（最有戏剧性的崩塌点）。
 */
export function pickKeyNodes(
  history: NetWorthPoint[],
  maxNodes = REPLAY_KEY_NODES
): KeyNode[] {
  if (history.length === 0) return [];
  const nodes: KeyNode[] = [];

  // 首点（开局 10 亿）
  nodes.push({ t: history[0].t, v: history[0].v, label: "开局" });

  // 找最大单段跌幅的起点（戏剧性崩塌点）
  let maxDrop = 0;
  let maxDropIdx = -1;
  for (let i = 1; i < history.length; i++) {
    const drop = history[i - 1].v - history[i].v;
    if (drop > maxDrop) {
      maxDrop = drop;
      maxDropIdx = i - 1;
    }
  }
  if (maxDropIdx > 0 && maxDropIdx < history.length - 1) {
    nodes.push({ t: history[maxDropIdx].t, v: history[maxDropIdx].v, label: "崩塌" });
  }

  // 末点（破产）
  const last = history[history.length - 1];
  if (last.t !== history[0].t) {
    nodes.push({ t: last.t, v: last.v, label: "破产" });
  }

  // 截断到 maxNodes
  return nodes.slice(0, maxNodes);
}

/** 随机抽一条墓志铭（可复现：传入 rng） */
export function pickEpitaph(rng: () => number): string {
  return EPITAPHS[Math.floor(rng() * EPITAPHS.length)] ?? "他安详地破产了。";
}

/** 花样值 = 败因种类数 × (1 + 点赞数 / VARIETY_LIKE_DIVISOR) */
export function varietyScore(causeCount: number, likes: number): number {
  return assertFinite(causeCount * (1 + likes / VARIETY_LIKE_DIVISOR), "varietyScore");
}

/** 破产用时（tick 数）：从首点到破产点的 tick 跨度 */
export function bankruptTicks(history: NetWorthPoint[]): number {
  if (history.length < 2) return 0;
  return Math.max(0, history[history.length - 1].t - history[0].t);
}

/** 破产亏幅（%）：(start - end) / start × 100 */
export function lossPct(startNetWorth: number, endNetWorth: number): number {
  if (startNetWorth <= 0) return 0;
  return assertFinite(((startNetWorth - endNetWorth) / startNetWorth) * 100, "lossPct");
}

/** 败家传说 = 总沉没金额（排水流水总和） */
export function totalSquandered(causes: CauseSlice[]): number {
  return assertFinite(causes.reduce((s, c) => s + c.amount, 0), "totalSquandered");
}

/** 生成完整死亡回放数据（纯函数） */
export interface DeathReplayData {
  epitaph: string;
  timeline: KeyNode[];
  causePie: CauseSlice[];
  faceScore: number;
  bankruptTicks: number;
  lossPct: number;
  totalSquandered: number;
  netWorthCurve: NetWorthPoint[];
}

export function buildDeathReplay(args: {
  history: NetWorthPoint[];
  drains: Array<{ causeTag: string; amount: number }>;
  faceScore: number;
  startNetWorth: number;
  endNetWorth: number;
  rng: () => number;
}): DeathReplayData {
  const causePie = aggregateCauses(args.drains);
  const timeline = pickKeyNodes(args.history);
  return {
    epitaph: pickEpitaph(args.rng),
    timeline,
    causePie,
    faceScore: args.faceScore,
    bankruptTicks: bankruptTicks(args.history),
    lossPct: lossPct(args.startNetWorth, args.endNetWorth),
    totalSquandered: totalSquandered(causePie),
    netWorthCurve: args.history,
  };
}
