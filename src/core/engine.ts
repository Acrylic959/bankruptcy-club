// 股价引擎（纯函数，不依赖请求上下文，便于单测）
// 每 tick：新价 = 当前价 × (1 + 事件影响合计) × (1 + 随机噪声) + 均值回归项

import { EVENT_DECAY, MEAN_REVERSION, NOISE_SD, PRICE_FLOOR_RATIO, MEME_CRASH_CHANCE, MEME_CRASH_RANGE, MEME_PUMP_CHANCE, MEME_PUMP_RANGE, JINX_CRASH_CHANCE } from "@/config/tuning";
import { assertFinite, gaussian, makeRng, hashSeed, uniform } from "./random";

export interface EngineCompany {
  id: string;
  basePrice: number;
  price: number;
}

/** 一条事件影响在当前 tick 的释放片：signedMagnitude 已含方向 */
export interface EngineImpact {
  companyId: string;
  signedMagnitude: number; // 正=利好 负=利空
  tickReleased: number; // 0..2
}

/** 取一条 EventImpact 在指定 tick 释放的幅度片（含方向） */
export function impactSlice(imp: EngineImpact): number {
  const ratio = EVENT_DECAY[Math.min(imp.tickReleased, EVENT_DECAY.length - 1)];
  if (imp.tickReleased >= EVENT_DECAY.length) return 0;
  return imp.signedMagnitude * ratio;
}

/** 汇总本 tick 每家公司的事件影响合计（同公司多条事件叠加） */
export function aggregateImpacts(impacts: EngineImpact[]): Map<string, number> {
  const acc = new Map<string, number>();
  for (const imp of impacts) {
    const slice = assertFinite(impactSlice(imp), "impactSlice");
    acc.set(imp.companyId, (acc.get(imp.companyId) ?? 0) + slice);
  }
  return acc;
}

export interface TickPriceResult {
  id: string;
  newPrice: number;
  /** 本 tick 相对涨跌幅，供 UI 展示 */
  changePct: number;
}

/**
 * 计算一个 tick 内所有公司的新价。
 * @param seed 可复现随机种子（tick 序号或外部注入）
 */
export function computeTickPrices(
  companies: EngineCompany[],
  impacts: EngineImpact[],
  seed: string | number
): TickPriceResult[] {
  const perCompany = aggregateImpacts(impacts);
  const rng = makeRng(hashSeed(seed));
  const floorRatio = 1 - PRICE_FLOOR_RATIO;

  return companies.map((c) => {
    if (c.price <= 0 || !Number.isFinite(c.price)) {
      throw new Error(`[大厂风云] 公司 ${c.id} 价格非法：${c.price}`);
    }
    const eventImpact = perCompany.get(c.id) ?? 0;
    const noise = gaussian(rng) * NOISE_SD;
    const reversion = MEAN_REVERSION * ((c.basePrice - c.price) / c.basePrice);

    const multiplier = 1 + eventImpact + noise;
    if (multiplier <= 0) {
      // 极端情况下保护：允许事件把价格打穿多深都不至于为 0
      throw new Error(`[大厂风云] 公司 ${c.id} 价格乘数为非正数：${multiplier}`);
    }

    // 新价 = 价 × 乘数 + 均值回归项（回归项作用在 basePrice 量纲上）
    let newPrice = c.price * multiplier + reversion * c.basePrice;
    const floor = c.basePrice * floorRatio;
    if (newPrice < floor) newPrice = floor;
    newPrice = Math.round(assertFinite(newPrice, `新价(${c.id})`) * 100) / 100;

    return {
      id: c.id,
      newPrice,
      changePct: (newPrice - c.price) / c.price,
    };
  });
}

/** 批量推进 EventImpact 的释放计数：返回仍存活的 id 列表 */
export function advanceImpacts(impacts: { id: string; tickReleased: number }[]): {
  alive: string[];
  expired: string[];
} {
  const alive: string[] = [];
  const expired: string[] = [];
  for (const imp of impacts) {
    if (imp.tickReleased + 1 >= EVENT_DECAY.length) expired.push(imp.id);
    else alive.push(imp.id);
  }
  return { alive, expired };
}

// ============================================================
// v2 排水口 1：妖股 PriceModifier 插件（v6 修订：妖股板块已下线）
// 原 90% 阴跌 / 10% 妖涨规则现仅服务「行业冥灯」——
// 老罗（JINX）持有的股票：95% 阴跌（−15%~−5%），5% 妖涨（+30%~+80%），点谁谁塌
// ============================================================

/**
 * 对「妖股/被冥灯点名」的股票施加价格修饰（在 computeTickPrices 结果之上叠加）。
 * @param memeIds 妖股公司 id 集合（v6 起恒为空，保留参数兼容）
 * @param jinxIds 被"行业冥灯"点名的股票 id（老罗当前持有的股票）
 */
export function applyMemeModifier(
  results: TickPriceResult[],
  seed: string | number,
  memeIds: string[],
  jinxIds: string[] = []
): TickPriceResult[] {
  const memeSet = new Set(memeIds);
  const jinxSet = new Set(jinxIds);
  if (memeSet.size === 0 && jinxSet.size === 0) return results;
  const rng = makeRng(hashSeed(`meme-${seed}`));

  return results.map((r) => {
    if (!memeSet.has(r.id) && !jinxSet.has(r.id)) return r;
    const crashChance = jinxSet.has(r.id) ? JINX_CRASH_CHANCE : MEME_CRASH_CHANCE;
    const isCrash = rng() < crashChance;
    const changePct = isCrash
      ? uniform(rng, MEME_CRASH_RANGE[0], MEME_CRASH_RANGE[1])
      : uniform(rng, MEME_PUMP_RANGE[0], MEME_PUMP_RANGE[1]);
    let newPrice = r.newPrice * (1 + changePct);
    newPrice = Math.max(0.01, Math.round(assertFinite(newPrice, `妖股新价(${r.id})`) * 100) / 100);
    return { id: r.id, newPrice, changePct: (newPrice - r.newPrice) / r.newPrice };
  });
}
