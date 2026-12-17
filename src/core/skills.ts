// v2 M4 CEO 技能策略接口
// 8 个技能全部实现为统一的 CeoSkill 策略，挂载到 tick 管线钩子。
// 纯函数：输入 run 状态快照，输出要施加的变化；db 落库由 runDb 完成。

import type { CeoSkillId } from "@/config/content";

/** 技能作用阶段 */
export type SkillPhase = "PRE_TRADE" | "POST_TRADE" | "POST_BANKRUPT";

/** 技能钩子上下文：run 的当前状态快照（只读） */
export interface SkillContext {
  skillId: CeoSkillId;
  cash: number;
  debt: number;
  accruedInterest: number;
  faceScore: number;
  /** 持有的妖股 id 列表（供 JINX 用） */
  memeHeldIds: string[];
  /** 本 tick 序号 */
  tickIndex: number;
}

/** 技能在 tick 内的产出（都是可选增量） */
export interface SkillEffect {
  /** 现金调整（正=增加，负=减少） */
  deltaCash?: number;
  /** 妖股暴跌概率覆盖值（JINX 用；不设则不覆盖） */
  memeCrashChance?: number;
  /** 盲盒回本倍率覆盖（COURAGE_BOX 用） */
  boxReturnMult?: number;
  /** 奢靡消费槽位加成（NOBLE_HIRE 用） */
  extraSplurgeSlots?: number;
  /** 排面值倍率（FACE_DOUBLE 用） */
  faceMult?: number;
}

/** 技能是否在指定阶段生效（默认都在 PRE_TRADE） */
export interface CeoSkill {
  id: CeoSkillId;
  label: string;
  phases: SkillPhase[];
  /** 计算该技能在本 tick 的产出（纯函数） */
  apply: (ctx: SkillContext) => SkillEffect;
}

// ------------------------------------------------------------
// 8 个技能实现
// ------------------------------------------------------------

export const CEO_SKILLS: Record<CeoSkillId, CeoSkill> = {
  // 雷总：头铁接盘 —— 风口投资回本/头奖上限 ×0.5（亏更多）
  COURAGE_BOX: {
    id: "COURAGE_BOX",
    label: "头铁接盘",
    phases: ["PRE_TRADE"],
    apply: (ctx) => ({ boxReturnMult: 2 }),
  },

  // 马老师：好运驱逐 —— 每周 1 次，好运卡可弃掉重抽为厄运（避开加钱）
  REROLL_CARD: {
    id: "REROLL_CARD",
    label: "好运驱逐",
    phases: ["PRE_TRADE"],
    apply: () => ({}), // 重抽是用户主动操作，不由 tick 自动触发；见 cards.ts canReroll
  },

  // 强子：贵族高管 —— 解锁第 2 个奢靡消费槽位
  NOBLE_HIRE: {
    id: "NOBLE_HIRE",
    label: "贵族高管",
    phases: ["PRE_TRADE"],
    apply: () => ({ extraSplurgeSlots: 1 }),
  },

  // 小马：一掷千金 —— 热搜/公关类奢靡价格 ×2（烧更狠）
  HYPE_DISCOUNT: {
    id: "HYPE_DISCOUNT",
    label: "一掷千金",
    phases: ["PRE_TRADE"],
    apply: () => ({}), // 作用于奢靡消费的"热搜/公关"类，见 runDb.buySplurge 折扣分支
  },

  // 一鸣：算法推荐 —— 直读牌型，厄运效果放大 ×1.2
  CARD_PREVIEW: {
    id: "CARD_PREVIEW",
    label: "算法推荐",
    phases: ["PRE_TRADE"],
    apply: () => ({}), // 纯展示，见 cards.previewNextCard
  },

  // 贾老板：下周回国 —— 好运到账的现金被跑路中介抽走 30%（被动）
  OFFSHORE: {
    id: "OFFSHORE",
    label: "下周回国",
    phases: ["PRE_TRADE"],
    apply: () => ({}), // 用户主动操作，见 cards.offshoreFreezeUntil
  },

  // 校长：首席体验官 —— 奢靡加付 50% 服务费，排面 ×2
  FACE_DOUBLE: {
    id: "FACE_DOUBLE",
    label: "首席体验官",
    phases: ["PRE_TRADE"],
    apply: () => ({ faceMult: 2 }),
  },

  // 老罗：行业冥灯 —— 自己持有的妖股暴跌概率 90%→95%
  JINX: {
    id: "JINX",
    label: "行业冥灯",
    phases: ["PRE_TRADE"],
    apply: (ctx) => (ctx.memeHeldIds.length > 0 ? { memeCrashChance: 0.95 } : {}),
  },
};

/** 按技能 id 取策略（防御：未知 id 返回空策略，不抛错） */
export function getSkill(skillId: CeoSkillId): CeoSkill {
  return CEO_SKILLS[skillId] ?? { id: skillId, label: skillId, phases: [], apply: () => ({}) };
}

/** 汇总一组技能在指定阶段的产出（后技能覆盖前技能的同名字段） */
export function combineSkills(
  skillIds: CeoSkillId[],
  phase: SkillPhase,
  ctx: SkillContext
): SkillEffect {
  const out: SkillEffect = {};
  for (const id of skillIds) {
    const skill = getSkill(id);
    if (!skill.phases.includes(phase)) continue;
    const eff = skill.apply(ctx);
    if (eff.deltaCash !== undefined) out.deltaCash = (out.deltaCash ?? 0) + eff.deltaCash;
    if (eff.memeCrashChance !== undefined) out.memeCrashChance = eff.memeCrashChance;
    if (eff.boxReturnMult !== undefined) out.boxReturnMult = eff.boxReturnMult;
    if (eff.extraSplurgeSlots !== undefined)
      out.extraSplurgeSlots = (out.extraSplurgeSlots ?? 0) + eff.extraSplurgeSlots;
    if (eff.faceMult !== undefined) out.faceMult = eff.faceMult;
  }
  return out;
}
