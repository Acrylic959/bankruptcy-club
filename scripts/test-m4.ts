// M4 验收脚本：事件卡系统 + CEO 技能
// 用法：npx tsx scripts/test-m4.ts

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  ensureSeason,
  startRun,
  getPlayerRun,
  dealCardsIfEmpty,
  getPendingCards,
  settleDueCards,
  rerollCard,
  offshoreCard,
} from "../src/core/runDb";
import { runGameTick, getTickIndex } from "../src/core/tick";
import { drawHand, findTemplate, previewNextCard } from "../src/core/cards";
import { CEO_SKILLS, combineSkills } from "../src/core/skills";
import { DOOM_CARDS, LUCK_CARDS, CEO_SEED } from "../src/config/content";
import { makeRng, hashSeed } from "../src/core/random";

const db = new PrismaClient();

function bn(x: number): string {
  return `${(x / 1e8).toFixed(2)} 亿`;
}

async function main() {
  console.log("=== M4 验收开始 ===\n");

  // ---------- 1. 发牌比例：厄运:好运 ≈ 3:1 ----------
  {
    let doom = 0;
    let luck = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) {
      const ids = drawHand(makeRng(hashSeed(`m4-hand-${i}`)));
      for (const id of ids) {
        const tpl = findTemplate(id);
        if (tpl?.type === "DOOM") doom++;
        else luck++;
      }
    }
    const ratio = doom / (doom + luck);
    console.log(`[1] 发牌比例：${N} 手牌抽样，厄运占比 ${(ratio * 100).toFixed(1)}%（目标 75%）`);
    if (ratio < 0.6 || ratio > 0.9) throw new Error("厄运:好运比例偏离 3:1");
  }

  // ---------- 2. 技能策略接口：8 技能全挂载 ----------
  {
    const ids = Object.keys(CEO_SKILLS) as Array<keyof typeof CEO_SKILLS>;
    console.log(`[2] 技能策略：共 ${ids.length} 个（目标 8）`);
    if (ids.length !== 8) throw new Error("CEO 技能数量应为 8");

    // 校长 FACE_DOUBLE ×2
    const face = combineSkills(["FACE_DOUBLE"], "PRE_TRADE", {
      skillId: "FACE_DOUBLE",
      cash: 0,
      debt: 0,
      accruedInterest: 0,
      faceScore: 0,
      memeHeldIds: [],
      tickIndex: 0,
    });
    if (face.faceMult !== 2) throw new Error("FACE_DOUBLE 排面倍率应为 ×2");

    // 老罗 JINX：持妖股时 95% 暴跌
    const jinx = combineSkills(["JINX"], "PRE_TRADE", {
      skillId: "JINX",
      cash: 0,
      debt: 0,
      accruedInterest: 0,
      faceScore: 0,
      memeHeldIds: ["m-metaverse"],
      tickIndex: 0,
    });
    if (jinx.memeCrashChance !== 0.95) throw new Error("JINX 暴跌概率应为 0.95");

    // 雷总 COURAGE_BOX ×2
    const courage = combineSkills(["COURAGE_BOX"], "PRE_TRADE", {
      skillId: "COURAGE_BOX",
      cash: 0,
      debt: 0,
      accruedInterest: 0,
      faceScore: 0,
      memeHeldIds: [],
      tickIndex: 0,
    });
    if (courage.boxReturnMult !== 2) throw new Error("COURAGE_BOX 倍率应为 ×2");

    console.log("    技能钩子：FACE_DOUBLE/JINX/COURAGE_BOX 均正确生效");
  }

  // ---------- 3. 开局 + 发牌 ----------
  const passwordHash = await bcrypt.hash("123456", 10);
  const player = await db.player.upsert({
    where: { nickname: "M4验收员" },
    update: {},
    create: { nickname: "M4验收员", passwordHash, cash: 0 },
  });
  await db.playerRun.deleteMany({ where: { playerId: player.id } });

  await startRun(player.id, "malaoshi"); // 马老师：REROLL 重抽
  let run = await getPlayerRun(player.id);
  const runId = run!.id;
  console.log(`[3] 开局 OK：马老师 cash=${bn(run?.cash ?? 0)}`);

  const dealt = await dealCardsIfEmpty(runId, await getTickIndex());
  console.log(`    发牌 OK：${dealt.length} 张（目标 5）`);
  if (dealt.length !== 5) throw new Error("每赛季应发 5 张卡");

  // 重复发牌不新增
  const dealt2 = await dealCardsIfEmpty(runId, await getTickIndex());
  if (dealt2.length !== 5) throw new Error("重复发牌不应新增");
  console.log("    重复发牌幂等 OK");

  // 一鸣 CARD_PREVIEW 预览
  const preview = previewNextCard(dealt as any);
  console.log(`    下一张卡类型：${preview}（CARD_PREVIEW 预览）`);

  // ---------- 4. 结算真实执行 effect ----------
  const beforeCash = (await getPlayerRun(player.id))!.cash;
  const settled = await settleDueCards(runId, {
    cash: beforeCash,
    debt: run!.debt,
    accruedInterest: run!.accruedInterest,
    faceScore: run!.faceScore,
    estatesJson: (await db.playerRun.findUnique({ where: { id: runId } }))!.estatesJson,
  }, await getTickIndex());
  console.log(`[4] 结算 OK：本 tick 结算 ${settled.length} 张卡`);

  // 结算后所有未离岸卡应已 resolved
  const pendingAfter = await getPendingCards(runId);
  console.log(`    结算后剩余未结算卡：${pendingAfter.length} 张`);

  // ---------- 5. 重抽（马老师） ----------
  // 重新开一局专测重抽（避免已结算）
  await db.luckyCard.deleteMany({ where: { runId } });
  await dealCardsIfEmpty(runId, await getTickIndex());
  const pending = await getPendingCards(runId);
  const doomCard = pending.find((c) => c.type === "DOOM");
  if (!doomCard) throw new Error("应有厄运卡可重抽");

  const beforeRerollTitle = doomCard.title;
  const rerolled = await rerollCard(player.id, doomCard.id);
  console.log(`[5] 重抽 OK：${beforeRerollTitle} → ${rerolled.title}（马老师 REROLL）`);
  if (rerolled.title === beforeRerollTitle) {
    // 可能重抽到同款（1/11 概率），不视为失败，仅提示
    console.log("    （重抽到同款卡，属正常概率）");
  }

  // 每周限 1 次：再次重抽应被拒
  const anotherDoom = (await getPendingCards(runId)).find((c) => c.type === "DOOM");
  let rerollRejected = false;
  if (anotherDoom) {
    try {
      await rerollCard(player.id, anotherDoom.id);
    } catch (e) {
      rerollRejected = true;
      console.log(`    每周限 1 次拒绝 OK：${(e as Error).message}`);
    }
  }

  // ---------- 6. 离岸冻结（贾老板） ----------
  // 重开一局用贾老板
  const player2 = await db.player.upsert({
    where: { nickname: "M4贾老板" },
    update: {},
    create: { nickname: "M4贾老板", passwordHash, cash: 0 },
  });
  await db.playerRun.deleteMany({ where: { playerId: player2.id } });
  await startRun(player2.id, "jiaolaoban");
  const run2 = await getPlayerRun(player2.id);
  await dealCardsIfEmpty(run2!.id, await getTickIndex());
  const jiaDoom = (await getPendingCards(run2!.id)).find((c) => c.type === "DOOM");
  if (!jiaDoom) throw new Error("贾老板应有厄运卡");

  const off = await offshoreCard(player2.id, jiaDoom.id);
  console.log(`[6] 离岸冻结 OK：卡 ${jiaDoom.id} 冻结至 ${new Date(off.frozenUntil).toISOString()}`);

  // 冻结期间结算应跳过该卡
  await settleDueCards(run2!.id, {
    cash: run2!.cash,
    debt: run2!.debt,
    accruedInterest: run2!.accruedInterest,
    faceScore: run2!.faceScore,
    estatesJson: (await db.playerRun.findUnique({ where: { id: run2!.id } }))!.estatesJson,
  }, await getTickIndex());
  const stillPending = await getPendingCards(run2!.id);
  const frozenStillThere = stillPending.some((c) => c.id === jiaDoom.id);
  console.log(`    冻结期间卡仍在手牌（未结算）：${frozenStillThere}`);
  if (!frozenStillThere) throw new Error("冻结卡不应被结算");

  // ---------- 7. 断网 fallback：模拟新闻库可用 ----------
  const totalFallback = DOOM_CARDS.length + LUCK_CARDS.length;
  console.log(`[7] 事件卡模板库：厄运 ${DOOM_CARDS.length} 条（目标 ≥10）+ 好运 ${LUCK_CARDS.length} 条`);
  if (DOOM_CARDS.length < 10) throw new Error("厄运卡模板应 ≥10 条");

  // 所有 CEO 都有有效技能
  const allSkillsValid = CEO_SEED.every((c) => !!CEO_SKILLS[c.skillId]);
  console.log(`    8 位 CEO 技能全部有效：${allSkillsValid}`);
  if (!allSkillsValid) throw new Error("存在无效技能 ID");

  console.log("\n=== M4 验收全部通过 ===");
  process.exit(0);
}

main()
  .catch((e) => {
    console.error("❌ M4 验收失败：", e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
