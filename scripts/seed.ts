// seed 脚本：30 家公司（全场现实大厂股）+ 测试玩家 + 初始模拟新闻
// 运行：npm run db:seed

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { COMPANY_SEED, START_CASH, PACK_TOTAL } from "../src/config/tuning";
import { FALLBACK_NEWS } from "../src/news/fallback";
import { CEO_SEED } from "../src/config/content";

const db = new PrismaClient();

async function main() {
  console.log("🌱 开始 seed……");

  // ---------- 公司 ----------
  for (const c of COMPANY_SEED) {
    await db.company.upsert({
      where: { id: c.id },
      update: {
        name: c.name,
        listed: c.listed,
        sector: c.sector,
        basePrice: c.basePrice,
        // v6-B 修复：update 同样重置价格与历史，消除旧库残价(历史 tick 遗留 0.72/0.83×base)，
        // 否则老公司相对 base 恒显深跌、与新增公司(create=base)不一致
        currentPrice: c.basePrice,
        priceHistoryJson: JSON.stringify([{ t: 0, p: c.basePrice }]),
        totalShares: c.totalShares ?? 0,
        controllerCeoId: c.controllerCeoId ?? null,
      },
      create: {
        id: c.id,
        name: c.name,
        listed: c.listed,
        sector: c.sector,
        basePrice: c.basePrice,
        currentPrice: c.basePrice,
        priceHistoryJson: JSON.stringify([{ t: 0, p: c.basePrice }]),
        totalShares: c.totalShares ?? 0,
        controllerCeoId: c.controllerCeoId ?? null,
      },
    });
  }
  console.log(`✅ 公司：${COMPANY_SEED.length} 家`);

  // ---------- v6 妖股下线：清除历史虚构妖股公司（m-* ，持仓/事件影响外键级联删除） ----------
  const removedMeme = await db.company.deleteMany({ where: { id: { startsWith: "m-" } } });
  console.log(`🧹 v6 妖股下线：清除 ${removedMeme.count} 只历史虚构妖股`);

  // ---------- 测试玩家 ----------
  const passwordHash = await bcrypt.hash("123456", 10);
  const testPlayers = ["新手小明", "杠杆老王", "瓜田猹"];
  for (const nickname of testPlayers) {
    await db.player.upsert({
      where: { nickname },
      update: {},
      create: { nickname, passwordHash, cash: START_CASH },
    });
  }
  console.log(`✅ 测试玩家：${testPlayers.join("、")}（密码均为 123456）`);

  // ---------- 预置模拟新闻（处理过的事件历史，让首页一开始不空） ----------
  let seededNews = 0;
  for (let i = 0; i < Math.min(FALLBACK_NEWS.length, 12); i++) {
    const n = FALLBACK_NEWS[i];
    const created = await db.newsItem.upsert({
      where: { url: `seed://${i}` },
      update: {},
      create: {
        title: n.title,
        source: "号外通讯社",
        url: `seed://${i}`,
        publishedAt: new Date(Date.now() - (12 - i) * 3600 * 1000),
        eventTypeId: n.type,
        processed: true,
      },
    }).catch(() => null);
    if (!created) continue;
    const event = await db.event.create({
      data: { newsItemId: created.id, eventTypeId: n.type, tickIndex: -1 },
    });
    // 历史事件的影响已在"过去"释放完，仅保留记录用于展示
    seededNews++;
  }
  console.log(`✅ 预置新闻事件：${seededNews} 条（历史事件，不再影响股价）`);

  // ---------- v2：CEO 档案（8 位，资产包总额自检 = 10 亿） ----------
  for (const ceo of CEO_SEED) {
    const stockTotal = ceo.pack.stocks.reduce((s, x) => s + x.amount, 0);
    const lockedTotal = ceo.pack.lockedStocks.reduce((s, x) => s + x.amount, 0);
    const estateTotal = ceo.pack.estates.reduce((s, x) => s + x.value, 0);
    const sum = ceo.pack.cash + stockTotal + lockedTotal + estateTotal;
    if (Math.abs(sum - PACK_TOTAL) > 1) {
      throw new Error(`CEO ${ceo.codename} 资产包总额 ${sum} ≠ ${PACK_TOTAL}，请修正 content.ts`);
    }
    // 引用的正股必须存在于公司表
    for (const st of ceo.pack.stocks) {
      const exists = await db.company.findUnique({ where: { id: st.companyId } });
      if (!exists) throw new Error(`CEO ${ceo.codename} 引用了不存在的公司 ${st.companyId}`);
    }
    await db.ceoProfile.upsert({
      where: { id: ceo.id },
      // v4 方向5：旧 v2「败家技能」整体下线，skillId 字段统一置占位符（新角色三件套由 CEO_ROLES 驱动，见 config/roles.ts）
      update: { codename: ceo.codename, assetPackJson: JSON.stringify(ceo.pack), skillId: "__ROLE__", blurb: ceo.blurb },
      create: { id: ceo.id, codename: ceo.codename, assetPackJson: JSON.stringify(ceo.pack), skillId: "__ROLE__", blurb: ceo.blurb },
    });
  }
  console.log(`✅ v2 CEO 档案：${CEO_SEED.length} 位（资产包总额均已校验 = 10 亿）`);

  console.log("🌾 seed 完成！");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
