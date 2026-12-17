// M5 验收脚本：四榜 + 死亡回放 + 点赞
// 用法：npx tsx scripts/test-m5.ts

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  ensureSeason,
  startRun,
  getPlayerRun,
  processRunsTick,
  generateDeathReplay,
  getDeathReplay,
  listReplays,
  likeReplay,
} from "../src/core/runDb";
import { runGameTick, getTickIndex } from "../src/core/tick";
import { computeV2Rankings } from "../src/core/ranking";
import { aggregateCauses, pickKeyNodes, pickEpitaph, buildDeathReplay, bankruptTicks, lossPct } from "../src/core/replay";
import { EPITAPHS } from "../src/config/content";
import { makeRng, hashSeed } from "../src/core/random";

const db = new PrismaClient();

function bn(x: number): string {
  return `${(x / 1e8).toFixed(2)} 亿`;
}

async function priceMap(): Promise<Map<string, number>> {
  const companies = await db.company.findMany();
  return new Map(companies.map((c) => [c.id, c.currentPrice]));
}

async function main() {
  console.log("=== M5 验收开始 ===\n");

  // ---------- 1. 纯函数：败因聚合 / 关键节点 / 墓志铭 ----------
  {
    const causes = aggregateCauses([
      { causeTag: "MEME_STOCK", amount: 3e8 },
      { causeTag: "SPLURGE", amount: 2e8 },
      { causeTag: "MEME_STOCK", amount: 1e8 },
      { causeTag: "INFLATION", amount: 0.5e8 },
    ]);
    console.log(`[1] 败因聚合：${causes.length} 种，最大 = ${bn(causes[0].amount)}（MEME_STOCK 合并 4 亿）`);
    if (causes.length !== 3) throw new Error("败因聚合应合并同类");
    if (Math.abs(causes[0].amount - 4e8) > 1) throw new Error("MEME_STOCK 应合并为 4 亿");

    const history = [
      { t: 0, v: 10e8 },
      { t: 1, v: 9e8 },
      { t: 2, v: 5e8 }, // 最大崩塌点
      { t: 3, v: 0 },
    ];
    const nodes = pickKeyNodes(history);
    console.log(`    关键节点：${nodes.map((n) => n.label).join(" → ")}`);
    if (!nodes.some((n) => n.label === "崩塌")) throw new Error("应标注崩塌点");

    const epitaph = pickEpitaph(makeRng(hashSeed("m5")));
    console.log(`    墓志铭抽样：「${epitaph}」（库 ${EPITAPHS.length} 条）`);
    if (!EPITAPHS.includes(epitaph)) throw new Error("墓志铭应从模板库抽取");

    const rng = makeRng(hashSeed("m5-replay"));
    const replay = buildDeathReplay({
      history,
      drains: [
        { causeTag: "MEME_STOCK", amount: 3e8 },
        { causeTag: "SPLURGE", amount: 2e8 },
      ],
      faceScore: 500,
      startNetWorth: 10e8,
      endNetWorth: 0,
      rng,
    });
    console.log(`    buildDeathReplay：lossPct=${replay.lossPct.toFixed(1)}% ticks=${replay.bankruptTicks} 沉没=${bn(replay.totalSquandered)}`);
    if (replay.lossPct !== 100) throw new Error("亏幅应为 100%");
    if (replay.bankruptTicks !== 3) throw new Error("破产用时应为 3 tick");
  }

  // ---------- 2. 四榜计算（纯函数） ----------
  {
    const board = computeV2Rankings([
      { playerId: "p1", nickname: "甲", ceoId: "leizong", codename: "雷总", bankruptTicks: 3, squandered: 8e8, lossPct: 90, causeCount: 3, likes: 5 },
      { playerId: "p2", nickname: "乙", ceoId: "malaoshi", codename: "马老师", bankruptTicks: 5, squandered: 6e8, lossPct: 70, causeCount: 2, likes: 1 },
      { playerId: "p3", nickname: "丙", ceoId: "xiaozhang", codename: "校长", bankruptTicks: null, squandered: 4e8, lossPct: 40, causeCount: 1, likes: 0 },
    ]);
    console.log(`[2] 四榜：速度榜第1=${board.speed[0].codename}(${board.speed[0].ticks}tick)，败家榜第1=${board.squander[0].codename}(${bn(board.squander[0].squandered)})`);
    if (board.speed[0].playerId !== "p1") throw new Error("速度榜应雷总第1（3 tick 最快）");
    if (board.squander[0].playerId !== "p1") throw new Error("败家榜应雷总第1（8 亿最多）");
    if (board.speed.length !== 2) throw new Error("未破产的校长不应进速度榜");
    // 花样榜：雷总 variety = 3×(1+5/10)=4.5，马老师 = 2×(1+1/10)=2.2
    if (Math.abs(board.variety[0].variety - 4.5) > 0.01) throw new Error("花样值计算错误");
  }

  // ---------- 3. 破产触发死亡回放落库 ----------
  const passwordHash = await bcrypt.hash("123456", 10);
  const player = await db.player.upsert({
    where: { nickname: "M5验收员" },
    update: {},
    create: { nickname: "M5验收员", passwordHash, cash: 0 },
  });
  await db.playerRun.deleteMany({ where: { playerId: player.id } });

  await startRun(player.id, "xiaozhang"); // 校长：现金 8 亿 + 地产 2 亿
  let run = await getPlayerRun(player.id);
  const runId = run!.id;
  console.log(`[3] 开局 OK：校长 cash=${bn(run?.cash ?? 0)}`);

  // 写入排水流水 + 净资产曲线，然后手动标记破产并生成回放
  await db.drainAction.createMany({
    data: [
      { runId, kind: "MEME_STOCK", amount: 3e8, causeTag: "MEME_STOCK" },
      { runId, kind: "SPLURGE", amount: 2e8, causeTag: "SPLURGE" },
      { runId, kind: "BLIND_BOX", amount: 1e8, causeTag: "BLIND_BOX" },
    ],
  });
  await db.playerRun.update({
    where: { id: runId },
    data: {
      netWorthHistoryJson: JSON.stringify([
        { t: 0, v: 10e8 },
        { t: 1, v: 6e8 },
        { t: 2, v: 0 },
      ]),
      status: "BANKRUPT",
      bankruptedAt: new Date(),
      faceScore: 500,
    },
  });

  const tickIndex = await getTickIndex();
  await generateDeathReplay(runId, player.id, tickIndex);

  const replayRecord = await db.deathReplay.findUnique({ where: { runId } });
  if (!replayRecord) throw new Error("破产后应生成死亡回放");
  const replay = await getDeathReplay(replayRecord.id);
  console.log(`[4] 死亡回放生成：${replay ? `「${replay.epitaph}」排面 ${replay.faceScore.toFixed(0)}，败因 ${replay.causePie.length} 种` : "未生成"}`);
  if (!replay) throw new Error("破产后应生成死亡回放");
  if (replay.causePie.length !== 3) throw new Error("败因饼图应聚合 3 种");

  // ---------- 4. 点赞防刷 ----------
  const r1 = await likeReplay(replay!.id, "127.0.0.1");
  console.log(`[5] 点赞 OK：likes=${r1.likes}`);
  let dupRejected = false;
  try {
    await likeReplay(replay!.id, "127.0.0.1");
  } catch (e) {
    dupRejected = true;
    console.log(`    同 IP 重复点赞拒绝 OK：${(e as Error).message}`);
  }
  if (!dupRejected) throw new Error("同 IP 重复点赞应被拒绝");

  // ---------- 5. 收藏册列表 ----------
  const replays = await listReplays();
  console.log(`[6] 收藏册：共 ${replays.length} 条回放`);
  if (replays.length < 1) throw new Error("收藏册应至少 1 条回放");

  console.log("\n=== M5 验收全部通过 ===");
  process.exit(0);
}

main()
  .catch((e) => {
    console.error("❌ M5 验收失败：", e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
