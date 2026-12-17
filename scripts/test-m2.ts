// M2 验收脚本：周赛季 + 资产包生成 + 破产判定 + 复活
// 用法：npx tsx scripts/test-m2.ts

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ensureSeason, startRun, reviveRun, getPlayerRun, processRunsTick } from "../src/core/runDb";
import { runGameTick, getTickIndex } from "../src/core/tick";
import { computeTickPrices } from "../src/core/engine";

const db = new PrismaClient();

async function priceMap(): Promise<Map<string, number>> {
  const companies = await db.company.findMany();
  return new Map(companies.map((c) => [c.id, c.currentPrice]));
}

function bn(x: number): string {
  return `${(x / 1e8).toFixed(2)} 亿`;
}

async function main() {
  console.log("=== M2 验收开始 ===");

  // ---------- 1. 赛季 ----------
  const season = await ensureSeason();
  console.log(`[1] 赛季 OK：${season.weekKey} status=${season.status}`);

  // ---------- 2. 测试玩家 + 开局 ----------
  const passwordHash = await bcrypt.hash("123456", 10);
  const player = await db.player.upsert({
    where: { nickname: "M2验收员" },
    update: {},
    create: { nickname: "M2验收员", passwordHash, cash: 0 },
  });
  await db.playerRun.deleteMany({ where: { playerId: player.id } });

  const run = await startRun(player.id, "xiaozhang"); // 校长：现金 8 亿 + 地产 2 亿
  console.log(`[2] 开局 OK：CEO=${run?.ceoId} cash=${bn(run?.cash ?? 0)} revives=${run?.revivesUsed}`);
  const state = await getPlayerRun(player.id);
  console.log(`    净资产=${bn(state?.netWorth ?? 0)}（应≈10 亿） startNetWorth=${bn(state?.startNetWorth ?? 0)}`);
  if (Math.abs((state?.netWorth ?? 0) - 1e9) > 1e7) throw new Error("开局净资产偏离 10 亿超过 1%");

  // ---------- 3. 正常 run 跑 2 tick：不应破产 ----------
  for (let i = 0; i < 2; i++) {
    await runGameTick({ skipNews: true });
  }
  const pm = await priceMap();
  const rid1 = await activeRunId(player.id);
  const outcomes = await processRunsTick(await getTickIndex(), pm);
  const mine = outcomes.find((o) => o.runId === rid1);
  console.log(`[3] 2 tick 后存活 OK：bankrupt=${mine?.bankrupt}`);
  if (mine?.bankrupt) throw new Error("正常 run 不应破产");
  const after = await getPlayerRun(player.id);
  console.log(`    净资产=${bn(after?.netWorth ?? 0)} 曲线点数=${await historyLen(after!.id)}`);

  // ---------- 4. 同 seed 同结果可复现（同一世界状态下，引擎层验证） ----------
  const companies = await db.company.findMany();
  const inputs = companies.map((c) => ({ id: c.id, basePrice: c.basePrice, price: c.currentPrice }));
  const noImpacts: never[] = [];
  const e1 = computeTickPrices(inputs, noImpacts, "m2-repro");
  const e2 = computeTickPrices(inputs, noImpacts, "m2-repro");
  const same = e1.every((c, i) => Math.abs(c.newPrice - e2[i].newPrice) < 1e-9 && Math.abs(c.changePct - e2[i].changePct) < 1e-9);
  console.log(`[4] 同 seed 可复现 OK：${same}`);
  if (!same) throw new Error("同 seed 结果不一致");

  // ---------- 5. 构造负债>90%：稳定触发破产并归档 ----------
  const runId = await activeRunId(player.id);
  await db.playerRun.update({ where: { id: runId }, data: { debt: 9.5e8 } }); // 资产 10 亿，负债 9.5 亿 > 90%
  await db.playerRun.update({ where: { id: runId }, data: { cash: 1e8 } });
  const bo = await processRunsTick(await getTickIndex(), pm);
  const mine2 = bo.find((o) => o.runId === runId);
  console.log(`[5] 高负债破产 OK：bankrupt=${mine2?.bankrupt}`);
  if (!mine2?.bankrupt) throw new Error("负债>90% 应触发破产");
  const archived = await db.playerRun.findUnique({ where: { id: runId } });
  console.log(`    status=${archived?.status} bankruptedAt=${archived?.bankruptedAt?.toISOString()}`);

  // ---------- 6. 复活：重置资产包，revivesUsed+1 ----------
  const revived = await reviveRun(player.id);
  console.log(`[6] 复活 OK：revives=${revived?.revivesUsed} cash=${bn(revived?.cash ?? 0)} status=${revived?.status}`);
  if ((revived?.revivesUsed ?? 0) !== 1) throw new Error("复活次数应为 1");
  const revivedState = await getPlayerRun(player.id);
  if (Math.abs((revivedState?.netWorth ?? 0) - 1e9) > 1e7) throw new Error("复活后净资产应回到 ≈10 亿");

  console.log("=== M2 验收全部通过 ===");
  process.exit(0);
}

async function activeRunId(playerId: string): Promise<string> {
  const r = await db.playerRun.findFirst({ where: { playerId }, orderBy: { startedAt: "desc" } });
  if (!r) throw new Error("run 不存在");
  return r.id;
}

async function historyLen(runId: string): Promise<number> {
  const r = await db.playerRun.findUnique({ where: { id: runId } });
  return r ? (JSON.parse(r.netWorthHistoryJson) as unknown[]).length : 0;
}

main()
  .catch((e) => {
    console.error("❌ M2 验收失败：", e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
