// v2《破产俱乐部》Monte Carlo 校准脚本（交付必含）
// 目标函数反转：验证"把 10 亿亏光"的节奏是否爽快，以及躺平党是否真的会被通胀税 + 妖股阴跌熬破产。
// 纯内存跑 100 run × 5 策略 × 1 个赛季（28 tick = 7 天 × 4 tick/天），输出校准报告。
// 脚本只输出报告，不自动修改 tuning.ts 数值。
// 运行：npm run simulate

import {
  PACK_TOTAL,
  INFLATION_TAX_PER_TICK,
  ESTATE_WEEKLY_RENT_RATE,
  V2_CREDIT_LIMIT,
  LOAN_TICK_RATE,
  DEBT_BANKRUPT_RATIO,
  MEME_CRASH_CHANCE,
  MEME_CRASH_RANGE,
  MEME_PUMP_CHANCE,
  MEME_PUMP_RANGE,
  MEAN_REVERSION,
  NOISE_SD,
  FEE_RATE,
  IDLE_PENALTY_TICKS,
  IDLE_PENALTY_RATE,
  IDLE_BANKRUPT_TICKS,
} from "../src/config/tuning";
import { CEO_SEED, MEME_STOCK_SEED, CeoAssetPack } from "../src/config/content";
import { makeRng, gaussian, uniform, hashSeed } from "../src/core/random";
import { isBankrupt } from "../src/core/run";

const TICKS_PER_DAY = 4;
const DAYS = 7;
const TICKS = TICKS_PER_DAY * DAYS; // 28 tick = 1 赛季
const RUNS_PER_STRATEGY = 20; // 5 策略 × 20 = 100 run

type Strategy = "lay" | "conservative" | "aggressive" | "leverager" | "memelord";

const STRATEGY_LABEL: Record<Strategy, string> = {
  lay: "躺平党",
  conservative: "保守党",
  aggressive: "激进党",
  leverager: "杠杆党",
  memelord: "妖股党",
};

/** 正股公司 id 列表（CEO 资产包可能引用） */
interface SimCompany {
  id: string;
  basePrice: number;
  price: number;
  isMeme: boolean;
}

interface SimRun {
  id: number;
  strategy: Strategy;
  ceoIndex: number;
  cash: number;
  debt: number;
  accruedInterest: number;
  stocks: Map<string, number>; // 可交易正股持仓（含妖股）
  lockedStocks: number; // 锁定股权估值（不可卖、不波动）
  estates: number; // 地产估值（不波动，产租金）
  faceScore: number;
  bankruptTicks: number | null; // 破产时的 tick，未破产 null
  lossPct: number; // 亏幅 %
  lastActionTick: number; // 最后一次操作 tick（躺平惩罚用）
}

function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function percentile(sorted: number[], p: number): number {
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function main() {
  console.log("💸 v2《破产俱乐部》Monte Carlo 校准开始：100 run × 5 策略 × 1 赛季（28 tick）……\n");

  // ---------- 初始化公司（8 妖股 + CEO 引用的正股） ----------
  const companies: SimCompany[] = [];
  for (const m of MEME_STOCK_SEED) {
    companies.push({ id: m.id, basePrice: m.basePrice, price: m.basePrice, isMeme: true });
  }
  // CEO 资产包引用的正股公司（去重）
  const stockIds = new Set<string>();
  for (const ceo of CEO_SEED) {
    for (const s of ceo.pack.stocks) stockIds.add(s.companyId);
  }
  const priceById = new Map(companies.map((c) => [c.id, c.basePrice]));
  for (const id of stockIds) {
    if (!priceById.has(id)) {
      companies.push({ id, basePrice: 100, price: 100, isMeme: false });
    }
  }

  const priceOf = (id: string) => companies.find((c) => c.id === id)?.price ?? 0;

  // ---------- 初始化 run ----------
  const runs: SimRun[] = [];
  let runId = 0;
  for (const strategy of Object.keys(STRATEGY_LABEL) as Strategy[]) {
    for (let i = 0; i < RUNS_PER_STRATEGY; i++) {
      const ceoIndex = (runId * 7 + i * 3) % CEO_SEED.length;
      const pack: CeoAssetPack = CEO_SEED[ceoIndex].pack;
      const cash = pack.cash;
      const stocks = new Map<string, number>();
      for (const s of pack.stocks) {
        const price = priceOf(s.companyId) || 100;
        stocks.set(s.companyId, (stocks.get(s.companyId) ?? 0) + s.amount / price);
      }
      const lockedStocks = pack.lockedStocks.reduce((sum, l) => sum + l.amount, 0);
      const estates = pack.estates.reduce((sum, e) => sum + e.value, 0);

      const run: SimRun = {
        id: runId++,
        strategy,
        ceoIndex,
        cash,
        debt: 0,
        accruedInterest: 0,
        stocks,
        lockedStocks,
        estates,
        faceScore: 0,
        bankruptTicks: null,
        lossPct: 0,
        lastActionTick: 0,
      };
      // 杠杆党：开局就借满授信的一半
      if (strategy === "leverager") {
        run.debt = V2_CREDIT_LIMIT * 0.5;
        run.cash += run.debt;
      }
      runs.push(run);
    }
  }

  const ticksPerWeek = TICKS; // 28 tick/周
  const rentPerTick = (r: SimRun) => (r.estates * ESTATE_WEEKLY_RENT_RATE) / ticksPerWeek;

  const netWorthOf = (r: SimRun): number => {
    const stockVal = [...r.stocks.entries()].reduce((s, [id, sh]) => s + sh * priceOf(id), 0);
    return stockVal + r.cash + r.lockedStocks + r.estates - (r.debt + r.accruedInterest);
  };

  const assetsOf = (r: SimRun): number => {
    const stockVal = [...r.stocks.entries()].reduce((s, [id, sh]) => s + sh * priceOf(id), 0);
    return stockVal + r.cash + r.lockedStocks + r.estates;
  };

  const startNetWorth = new Map<number, number>();
  for (const r of runs) startNetWorth.set(r.id, netWorthOf(r));

  // ---------- 逐 tick 模拟 ----------
  for (let tick = 0; tick < TICKS; tick++) {
    // 价格：正股均值回归 + 噪声；妖股 90% 阴跌 / 10% 妖涨
    const rng = makeRng(hashSeed(`sim-tick-${tick}`));
    for (const c of companies) {
      if (c.isMeme) {
        const isCrash = rng() < MEME_CRASH_CHANCE;
        const pct = isCrash
          ? uniform(rng, MEME_CRASH_RANGE[0], MEME_CRASH_RANGE[1])
          : uniform(rng, MEME_PUMP_RANGE[0], MEME_PUMP_RANGE[1]);
        c.price = Math.max(0.01, c.price * (1 + pct));
      } else {
        const noise = gaussian(rng) * NOISE_SD;
        const reversion = MEAN_REVERSION * ((c.basePrice - c.price) / c.basePrice);
        c.price = Math.max(0.01, c.price * (1 + noise) + reversion * c.basePrice);
      }
    }

    for (const r of runs) {
      if (r.bankruptTicks !== null) continue; // 已破产不再动

      // 1. 地产租金（进水口）
      r.cash += rentPerTick(r);

      // 2. 现金通胀税（排水口 6）
      if (r.cash > 0) r.cash -= r.cash * INFLATION_TAX_PER_TICK;

      // 3. 利息计提
      if (r.debt > 0) {
        r.accruedInterest += r.debt * LOAN_TICK_RATE;
      }

      // 4. 策略行为（acted = 本 tick 是否实际发生了操作）
      const pRng = makeRng(hashSeed(`run-${r.id}-${tick}`));
      let acted = false;
      if (r.strategy === "lay") {
        // 躺平：什么都不做，纯被动承受通胀 + 市场（等着被"闲得发慌"惩罚）
      } else if (r.strategy === "memelord") {
        // 妖股党：每 tick 全仓买随机妖股（扛 90% 阴跌）
        if (r.cash > 1) {
          const memeList = companies.filter((c) => c.isMeme);
          const target = memeList[Math.floor(pRng() * memeList.length)];
          if (target.price > 0.01) {
            const budget = r.cash;
            const fee = budget * FEE_RATE;
            const shares = (budget - fee) / target.price;
            r.cash = 0;
            r.stocks.set(target.id, (r.stocks.get(target.id) ?? 0) + shares);
            acted = true;
          }
        }
      } else {
        // 保守/激进/杠杆：概率买入正股，偶尔卖
        const buyProb = r.strategy === "conservative" ? 0.3 : r.strategy === "aggressive" ? 0.6 : 0.8;
        if (pRng() < buyProb && r.cash > 100) {
          const pctPool = r.strategy === "conservative" ? [0.1] : r.strategy === "aggressive" ? [0.25, 0.5] : [0.5, 1];
          const pct = pctPool[Math.floor(pRng() * pctPool.length)];
          const budget = r.cash * pct;
          const normal = companies.filter((c) => !c.isMeme);
          const target = normal[Math.floor(pRng() * normal.length)];
          if (target.price > 0.01) {
            const fee = budget * FEE_RATE;
            const shares = (budget - fee) / target.price;
            r.cash -= budget;
            r.stocks.set(target.id, (r.stocks.get(target.id) ?? 0) + shares);
            acted = true;
          }
        } else if (r.stocks.size > 0 && pRng() < 0.2) {
          const ids = [...r.stocks.keys()];
          const id = ids[Math.floor(pRng() * ids.length)];
          const shares = r.stocks.get(id)!;
          const half = shares * 0.5;
          const company = companies.find((c) => c.id === id)!;
          r.cash += half * company.price * (1 - FEE_RATE);
          r.stocks.set(id, shares - half);
          acted = true;
        }
      }

      if (acted) r.lastActionTick = tick;

      // 4.5 躺平惩罚（「闲得发慌」）：连续无操作 → 每 tick 罚没净资产；更久 → 直接破产
      if (tick - r.lastActionTick >= IDLE_BANKRUPT_TICKS) {
        // 老板彻底摆烂：净资产清零（含正股），直接破产
        r.cash = 0;
        r.lockedStocks = 0;
        r.estates = 0;
        r.stocks.clear();
        r.lastActionTick = tick;
      } else if (tick - r.lastActionTick >= IDLE_PENALTY_TICKS) {
        // 罚没净资产的 50%（含正股），不重置闲置计时器——持续摆烂直到破产
        const nw = netWorthOf(r);
        const penalty = nw > 0 ? nw * IDLE_PENALTY_RATE : 0;
        if (penalty > 0) {
          // 现金优先扣，不足则按比例缩水正股 + 锁定股权 + 地产
          const cashDeduct = Math.min(r.cash, penalty);
          r.cash -= cashDeduct;
          let remaining = penalty - cashDeduct;
          if (remaining > 0) {
            const shrinkBase = netWorthOf(r) - r.cash; // 剩余可缩水资产 = 正股 + 锁定 + 地产
            if (shrinkBase > 0) {
              const ratio = Math.min(1, remaining / shrinkBase);
              // 缩水正股
              for (const [id, sh] of [...r.stocks.entries()]) {
                r.stocks.set(id, sh * (1 - ratio));
              }
              r.lockedStocks *= 1 - ratio;
              r.estates *= 1 - ratio;
            }
          }
        }
      }

      // 5. 破产判定
      const nw = netWorthOf(r);
      const assets = assetsOf(r);
      if (isBankrupt(nw, r.debt, r.accruedInterest, assets)) {
        r.bankruptTicks = tick;
        r.lossPct = ((startNetWorth.get(r.id)! - nw) / startNetWorth.get(r.id)!) * 100;
      }
    }
  }

  // ---------- 汇总报告 ----------
  const bankruptRate = (strategy: Strategy) => {
    const subset = runs.filter((r) => r.strategy === strategy);
    const count = subset.filter((r) => r.bankruptTicks !== null).length;
    return count / subset.length;
  };
  const avgTicks = (strategy: Strategy) => {
    const subset = runs.filter((r) => r.strategy === strategy && r.bankruptTicks !== null);
    if (subset.length === 0) return 0;
    return subset.reduce((s, r) => s + (r.bankruptTicks as number), 0) / subset.length;
  };
  const avgLossPct = (strategy: Strategy) => {
    const subset = runs.filter((r) => r.strategy === strategy);
    return subset.reduce((s, r) => s + r.lossPct, 0) / subset.length;
  };

  // 躺平党期末净资产中位数（未破产的剩多少）
  const layEnd = runs
    .filter((r) => r.strategy === "lay")
    .map((r) => netWorthOf(r))
    .sort((a, b) => a - b);
  const layEndMedian = median(layEnd);

  console.log("════════════════ v2 校准报告（破产俱乐部） ════════════════");
  console.log(`目标函数反转：破产 = 净资产 ≤ 0 或 负债率 > ${(DEBT_BANKRUPT_RATIO * 100).toFixed(0)}%`);
  console.log(`资产包：${PACK_TOTAL / 1e8} 亿 / 通胀税 ${(INFLATION_TAX_PER_TICK * 100).toFixed(1)}%/tick / 妖股阴跌 ${(MEME_CRASH_CHANCE * 100).toFixed(0)}%`);
  console.log("");
  console.log("分策略破产情况：");
  console.log("  策略        破产率    平均破产用时(tick)   平均亏幅");
  for (const s of Object.keys(STRATEGY_LABEL) as Strategy[]) {
    const rate = (bankruptRate(s) * 100).toFixed(0);
    const ticks = avgTicks(s).toFixed(1);
    const loss = avgLossPct(s).toFixed(1);
    console.log(`  ${STRATEGY_LABEL[s].padEnd(6)}  ${rate.padStart(4)}%    ${ticks.padStart(12)}          ${loss.padStart(7)}%`);
  }
  console.log("");
  console.log(`躺平党期末净资产中位数：¥${(layEndMedian / 1e8).toFixed(2)} 亿（初始 10 亿）`);
  console.log("");
  console.log("校准建议（人工判断）：");
  console.log("  · 躺平党破产率目标 > 90%（通胀税 + 妖股阴跌应把躺平者熬死）；");
  console.log("  · 若 < 90%，上调 INFLATION_TAX_PER_TICK 或 MEME_CRASH_CHANCE；");
  console.log("  · 杠杆党应最快破产（利息 + 妖股双杀），若慢于躺平党则调高 LOAN_TICK_RATE；");
  console.log("  · 妖股党破产率应接近 100%（90% 阴跌），若低说明 MEME_CRASH_RANGE 太温柔。");
  console.log("════════════════════════════════════════════════════");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
