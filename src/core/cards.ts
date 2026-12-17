// v2 M4 事件卡系统核心（纯函数）：结算路径真实执行 effect；
// 旧 REROLL/OFFSHORE/PREVIEW 技能联动已随方向5 下线（skillId=__ROLE__ 不再触发）。

import { CARDS_PER_SEASON_WEEK, DOOM_TO_LUCK_RATIO } from "@/config/tuning";
import { DOOM_CARDS, LUCK_CARDS, CardTemplate, CardEffect } from "@/config/content";
import { assertFinite } from "./random";

export type CardType = "DOOM" | "LUCK";

/** 一手事件卡（已发到玩家名下，未结算 = 手牌） */
export interface HandCard {
  id: string;
  type: CardType;
  templateId: string;
  title: string;
  text: string;
  effect: CardEffect;
  revealed: boolean; // 已翻开但未结算
  resolved: boolean;
  offshoreFrozenUntil: number | null; // legacy 保留
}

/** 发放一手牌：从厄运池/好运池按 1:1（各 50%）抽取，返回模板 id 列表 */
export function drawHand(rng: () => number, count = CARDS_PER_SEASON_WEEK): string[] {
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const isDoom = rng() < DOOM_TO_LUCK_RATIO / (DOOM_TO_LUCK_RATIO + 1);
    const pool = isDoom ? DOOM_CARDS : LUCK_CARDS;
    const tpl = pool[Math.floor(rng() * pool.length)];
    ids.push(tpl.id);
  }
  return ids;
}

/** 按模板 id 查模板（跨两个池） */
export function findTemplate(templateId: string): CardTemplate {
  return (
    DOOM_CARDS.find((c) => c.id === templateId) ??
    LUCK_CARDS.find((c) => c.id === templateId) ??
    null
  ) as CardTemplate;
}

/**
 * 结算一张事件卡：把 effect 施加到 run 资产状态，返回变更结果。
 * 返回 { deltaCash, deltaStock, targetCompanyIds, hitTier } 供 db 层落库。
 * 纯函数：不写库，只计算变化。
 */
export interface CardSettlement {
  /** 现金变化（负=扣款，正=回款；好运卡可能是正数） */
  deltaCash: number;
  /** 股票冲击：companyId → 相对涨跌幅（由引擎/直接估值体现，这里仅标记） */
  stockHit: { mode: "sector" | "company" | "all"; target: string; pct: number };
  /** 地产冲击：档位 → 估值比例 */
  estateHit: { tier: number; pct: number } | null;
}

/** 计算卡片的现金变化（CASH_FINE 类） */
export function cardCashDelta(effect: CardEffect, cash: number): number {
  if (effect.kind !== "CASH_FINE") return 0;
  return assertFinite(cash * effect.pct, "cardCashDelta");
}

/**
 * 直接负债类（DEBT_HIT）：按「总资产（现金+股票市值+地产+锁定股权）」×pct 直接增加负债。
 * 绕过现金：抽到就欠钱，逼玩家被动加杠杆——这是新一轮「直接支出项目」。
 */
export function cardDebtDelta(effect: CardEffect, totalAssets: number): number {
  if (effect.kind !== "DEBT_HIT") return 0;
  return assertFinite(totalAssets * effect.pct, "cardDebtDelta");
}

/** 判断是否为直接负债卡（抽到即加负债） */
export function isDebtCard(effect: CardEffect): boolean {
  return effect.kind === "DEBT_HIT";
}

/** 提取卡片的股票冲击描述 */
export function cardStockHit(effect: CardEffect): CardSettlement["stockHit"] | null {
  if (effect.kind === "STOCK_HIT") {
    if (effect.companyId) return { mode: "company", target: effect.companyId, pct: -Math.abs(effect.pct) };
    if (effect.sector) return { mode: "sector", target: effect.sector, pct: -Math.abs(effect.pct) };
    return { mode: "all", target: "*", pct: -Math.abs(effect.pct) };
  }
  if (effect.kind === "MEME_PUMP") {
    return { mode: "sector", target: "MEME", pct: Math.abs(effect.pct) };
  }
  return null;
}

/** 提取卡片的地产冲击描述 */
export function cardEstateHit(effect: CardEffect): CardSettlement["estateHit"] | null {
  if (effect.kind !== "ESTATE_HIT") return null;
  return { tier: effect.tier, pct: -Math.abs(effect.pct) };
}
