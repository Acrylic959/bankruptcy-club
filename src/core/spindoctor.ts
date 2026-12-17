// v4《大厂风云》操控舆论核心（方向 4：玩家主动付费炒作）
// - 每轮限 1 次行动（由 runDb/API 校验 usedRound === 本轮）
// - 手段成本计「烧钱榜」burnTotal；成功率受排面加成
// - 成功：立即给自营公司写一条正面舆情横幅 + 记 pending 供「下一轮」营收放大
// - 水军失败：舆情反噬（负面 + 扣排面）；其余失败：无效曝光（轻微折损排面）
// 数据存 PlayerRun.spinDoctorJson：SpinDoctorState

import type { CompanySentiment } from "./company";
import { SPIN_FACE_BONUS_CAP, SPIN_FACE_REF, SPIN_BACKLASH_FACE_CAP, SPIN_SUCCESS_FACE_BONUS, SPIN_FAIL_FACE_PENALTY, NEG_SPIN_SUCCESS_REDUCE, NEG_SPIN_FAIL_ADD } from "@/config/tuning";
import type { SpinTactic } from "@/config/spindoctor";

/** PlayerRun.spinDoctorJson 运行时状态 */
export interface SpinDoctorState {
  usedRound: number; // 最近一次操控的轮次（每轮限 1 次）
  pending: CompanySentiment | null; // 待下一轮注入的正面舆情（放大那轮营收），结算后由 round.ts 消费置空
  cardPending: CompanySentiment | null; // 方向6：事件卡(舆情事件)翻出来的待发酵舆情，供下一轮 settle 注入（与 pending 并存但二选一消费）
  lastRound: number; // 上一笔操控所在轮（展示）
  lastLabel: string; // 上一笔操控手段（展示"上轮你雇了水军"）
}

export function emptySpinDoctor(): SpinDoctorState {
  return { usedRound: -1, pending: null, cardPending: null, lastRound: -1, lastLabel: "" };
}

export type SpinOutcome =
  | { kind: "insufficient"; msg: string }
  | { kind: "noCompany"; msg: string }
  | { kind: "usedThisRound"; msg: string }
  | {
      kind: "success" | "backlash" | "fail";
      msg: string;
      addBurn: number;
      faceDelta: number; // 已含成功加成 / 反噬 / 失败折损
      /** v5 #6 操控舆论目标=洗负面值：负数=成功降低了负面曝光(neg)；正数=失败反噬抬高了 neg */
      negDelta: number;
      sentiment: CompanySentiment | null; // 立即写给公司横幅
      pending: CompanySentiment | null; // 成功才有，待下轮注入
    };

/** 一次操控的成败解析（纯函数）。rng 由调用方注入，保证可复现/可测试 */
export function resolveSpin(
  tactic: SpinTactic,
  args: {
    cash: number;
    faceScore: number;
    usedThisRound: boolean;
    hasCompany: boolean;
    roundIndex: number;
    rng: () => number;
  }
): SpinOutcome {
  if (!args.hasCompany) {
    return { kind: "noCompany", msg: "你还没有自营公司，先开局选 CEO 认领一家再说。" };
  }
  if (args.usedThisRound) {
    return { kind: "usedThisRound", msg: "操控舆论每轮限 1 次行动——下一轮再来。" };
  }
  if (args.cash < tactic.cost) {
    return { kind: "insufficient", msg: `现金不足：${tactic.name} 需 ¥${(tactic.cost / 1e8).toFixed(2)} 亿，当前现金 ¥${(Math.max(0, args.cash) / 1e8).toFixed(2)} 亿` };
  }

  // 排面加成：成功率 = base × (1 + min(cap, face/ref × cap))
  const faceBonus = Math.min(SPIN_FACE_BONUS_CAP, (Math.max(0, args.faceScore) / SPIN_FACE_REF) * SPIN_FACE_BONUS_CAP);
  const rate = Math.min(0.97, tactic.baseRate * (1 + faceBonus));
  const success = args.rng() < rate;

  const buildPos = (): CompanySentiment => ({
    tone: "pos",
    title: tactic.posTitle,
    desc: tactic.posDesc,
    roundIndex: args.roundIndex,
  });
  const buildFailBanner = (): CompanySentiment => ({
    tone: "neg",
    title: tactic.failTitle,
    desc: tactic.failDesc,
    roundIndex: args.roundIndex,
  });

  if (success) {
    const pos = buildPos();
    // v5 #6：操控成功的核心价值 = 洗掉一截负面曝光（目标改为降低负面值）
    const cleared = Math.min(NEG_SPIN_SUCCESS_REDUCE, Math.max(0, tactic.negClear ?? 0));
    return {
      kind: "success",
      msg: `🔥 操控成功！${tactic.emoji}${tactic.name}效果出圈，负面曝光 −${cleared}，已为「下一轮」锁定一波正面流量。`,
      addBurn: tactic.cost,
      faceDelta: SPIN_SUCCESS_FACE_BONUS,
      negDelta: -cleared,
      sentiment: pos,
      pending: pos, // 下轮 settle 注入 → 放大该轮营收
    };
  }

  if (tactic.backlash) {
    // 水军被拆穿 → 舆情反噬（负面值升高）
    const neg = buildFailBanner();
    const capPenalty = Math.max(1, Math.round(Math.min(1, Math.max(0, args.faceScore)) * SPIN_BACKLASH_FACE_CAP));
    return {
      kind: "backlash",
      msg: `💥 翻车了！${tactic.name}被拆穿，舆论反噬，路人缘暴跌（负面曝光 +${NEG_SPIN_FAIL_ADD}）。`,
      addBurn: tactic.cost,
      faceDelta: -capPenalty,
      negDelta: NEG_SPIN_FAIL_ADD,
      sentiment: neg,
      pending: null,
    };
  }

  // 普通失败：无效曝光，轻微折损
  return {
    kind: "fail",
    msg: `😑 ${tactic.name}没砸出水花，钱基本白花了（也算进了烧钱榜）。`,
    addBurn: tactic.cost,
    faceDelta: -SPIN_FAIL_FACE_PENALTY,
    negDelta: 0,
    sentiment: buildFailBanner(),
    pending: null,
  };
}
