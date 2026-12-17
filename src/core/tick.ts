// 游戏主 tick 编排（数据库适配层）：新闻→事件→价格→run利息→破产判定→周快照
// 引擎计算部分全部复用 core/ 纯函数；v2 破产判定见 core/runDb.ts（替代 v1 强平）

import { db } from "@/lib/db";
import { computeTickPrices, applyMemeModifier, EngineImpact, advanceImpacts } from "./engine";
import { computeNetWorth } from "./portfolio";
import { isoWeekKey } from "./ranking";
import { processRunsTick } from "./runDb";
import { fetchNewsWithFallback } from "@/news/source";
import { classifyNews } from "@/news/classifier";
import { COMPANY_SEED, EVENT_MATRIX, PRICE_HISTORY_MAX, Sector, EventTypeId } from "@/config/tuning";

export interface TickResult {
  tickIndex: number;
  newsSource: string;
  newsCount: number;
  eventCount: number;
  impactCount: number;
  /** v2：本 tick 破产的玩家昵称 */
  bankruptedPlayers: string[];
  /** 每家公司本 tick 涨跌幅，供前端展示 */
  changes: Array<{ id: string; name: string; changePct: number; newPrice: number }>;
}

/** 读取/初始化全局 tick 计数 */
export async function getTickIndex(): Promise<number> {
  const meta = await db.gameMeta.findUnique({ where: { key: "tickIndex" } });
  return meta ? Number(meta.value) : 0;
}

async function setTickIndex(value: number): Promise<void> {
  await db.gameMeta.upsert({
    where: { key: "tickIndex" },
    update: { value: String(value) },
    create: { key: "tickIndex", value: String(value) },
  });
}

/**
 * 执行一个完整游戏 tick。
 * @param opts.seed 可复现随机种子；不传则用 tick 序号（默认确定性，同 tick 序号同结果）
 * @param opts.skipNews 调试用：跳过新闻抓取，只推价格
 */
export async function runGameTick(opts?: { seed?: string; skipNews?: boolean }): Promise<TickResult> {
  const tickIndex = await getTickIndex();
  const seed = opts?.seed ?? `tick-${tickIndex}`;

  // ---------- 1. 新闻抓取 → 分类 → 生成事件与影响 ----------
  let newsCount = 0;
  let eventCount = 0;
  let impactCount = 0;
  let newsSource = "（跳过）";

  if (!opts?.skipNews) {
    try {
      const { news, sourceName } = await fetchNewsWithFallback(tickIndex);
      newsSource = sourceName;
      newsCount = news.length;
      for (const raw of news) {
        // NewsItem.url 唯一：冲突则跳过（同一条新闻不会重复入库）
        const classified = classifyNews(raw);
        const item = await db.newsItem
          .create({
            data: {
              title: raw.title,
              source: raw.source,
              url: raw.url,
              publishedAt: raw.publishedAt,
              eventTypeId: classified?.eventTypeId ?? null,
              processed: true,
            },
          })
          .catch(() => null);
        if (!item) continue; // url 重复或入库失败
        if (!classified) continue; // 无法分类 → 丢弃，不硬造事件

        eventCount++;
        const event = await db.event.create({
          data: { newsItemId: item.id, eventTypeId: classified.eventTypeId, tickIndex },
        });
        for (const companyId of classified.companyIds) {
          const sector = COMPANY_SEED.find((c) => c.id === companyId)?.sector as Sector | undefined;
          if (!sector) continue;
          const signed = EVENT_MATRIX[classified.eventTypeId as EventTypeId][sector];
          await db.eventImpact.create({
            data: {
              eventId: event.id,
              companyId,
              direction: signed >= 0 ? 1 : -1,
              magnitude: Math.abs(signed),
              tickReleased: 0,
            },
          });
          impactCount++;
        }
      }
    } catch {
      // 新闻管线整体异常不应阻塞 tick（价格仍要更新）
      newsSource = "（抓取异常，本次无新事件）";
    }
  }

  // ---------- 2. 价格引擎：事件影响 + 噪声 + 均值回归 ----------
  const [companies, activeImpacts] = await Promise.all([
    db.company.findMany(),
    db.eventImpact.findMany({ where: { tickReleased: { lt: 3 } }, include: { event: true } }),
  ]);

  const engineImpacts: EngineImpact[] = activeImpacts.map((imp) => ({
    companyId: imp.companyId,
    signedMagnitude: imp.direction * imp.magnitude,
    tickReleased: imp.tickReleased,
  }));

  const results = computeTickPrices(
    companies.map((c) => ({ id: c.id, basePrice: c.basePrice, price: c.currentPrice })),
    engineImpacts,
    seed
  );

  // ---------- 2.5 v6 妖股下线：原 MEME 板块 PriceModifier 改为服务「行业冥灯」——
  // 老罗（JINX）持有的任意股票按冥灯规则波动（95% 阴跌 / 5% 妖涨，点谁谁塌） ----------
  const memeIds: string[] = [];
  let jinxIds: string[] = [];
  {
    const jinxRuns = await db.playerRun.findMany({
      where: { status: "ACTIVE", ceo: { skillId: "JINX" } },
      select: { playerId: true },
    });
    if (jinxRuns.length > 0) {
      const jinxHoldings = await db.holding.findMany({
        where: { playerId: { in: jinxRuns.map((r) => r.playerId) }, shares: { gt: 1e-6 } },
        select: { companyId: true },
      });
      jinxIds = [...new Set(jinxHoldings.map((h) => h.companyId))];
    }
  }
  const finalResults = applyMemeModifier(results, seed, memeIds, jinxIds);

  await db.$transaction([
    ...finalResults.map((r) =>
      db.company.update({
        where: { id: r.id },
        data: { currentPrice: r.newPrice },
      })
    ),
  ]);

  // 更新价格历史（保留最近 240 个点）
  for (const c of companies) {
    const r = finalResults.find((x) => x.id === c.id)!;
    let history: Array<{ t: number; p: number }> = [];
    try {
      history = JSON.parse(c.priceHistoryJson) as Array<{ t: number; p: number }>;
    } catch {
      history = [];
    }
    history.push({ t: tickIndex, p: r.newPrice });
    if (history.length > PRICE_HISTORY_MAX) history = history.slice(-PRICE_HISTORY_MAX);
    await db.company.update({ where: { id: c.id }, data: { priceHistoryJson: JSON.stringify(history) } });
  }

  // ---------- 3. 推进事件释放计数 ----------
  const { alive, expired } = advanceImpacts(activeImpacts.map((i) => ({ id: i.id, tickReleased: i.tickReleased })));
  await db.$transaction([
    ...alive.map((id) => db.eventImpact.update({ where: { id }, data: { tickReleased: { increment: 1 } } })),
    ...expired.map((id) => db.eventImpact.delete({ where: { id } })),
  ]);

  // ---------- 4. v2 run 处理：利息计提 → 净资产曲线 → 破产判定 ----------
  const priceMap = new Map(results.map((r) => [r.id, r.newPrice]));
  const runOutcomes = await processRunsTick(tickIndex, priceMap);
  const bankruptedPlayers = runOutcomes.filter((o) => o.bankrupt).map((o) => o.nickname);

  // ---------- 6. 周初快照（懒生成：新一周首次 tick 时补齐所有玩家） ----------
  const priceOf = (id: string) => priceMap.get(id) ?? dbCompanyPrice(companies, id);
  const weekKey = isoWeekKey(new Date());
  const playersAll = await db.player.findMany({ include: { holdings: true } });
  for (const p of playersAll) {
    const exists = await db.weeklySnapshot.findUnique({
      where: { weekKey_playerId: { weekKey, playerId: p.id } },
    });
    if (!exists) {
      const netWorth = computeNetWorth(p.holdings, priceOf, p.cash, p.debt, p.accruedInterest);
      await db.weeklySnapshot.create({
        data: { weekKey, playerId: p.id, startNetWorth: netWorth },
      });
    }
  }

  // ---------- 7. tick 计数推进 ----------
  await setTickIndex(tickIndex + 1);

  return {
    tickIndex,
    newsSource,
    newsCount,
    eventCount,
    impactCount,
    bankruptedPlayers,
    changes: finalResults.map((r) => ({
      id: r.id,
      name: companies.find((c) => c.id === r.id)?.name ?? r.id,
      changePct: r.changePct,
      newPrice: r.newPrice,
    })),
  };
}

function dbCompanyPrice(companies: Array<{ id: string; currentPrice: number }>, id: string): number {
  return companies.find((c) => c.id === id)?.currentPrice ?? 0;
}
