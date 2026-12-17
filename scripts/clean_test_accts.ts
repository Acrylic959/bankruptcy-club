import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
(async () => {
  const names = ["验证102137", "接盘测试员"];
  for (const n of names) {
    const p = await db.player.findUnique({ where: { nickname: n } });
    if (!p) continue;
    await db.drainAction.deleteMany({ where: { run: { playerId: p.id } } });
    await db.luckyCard.deleteMany({ where: { run: { playerId: p.id } } });
    await db.deathReplay.deleteMany({ where: { run: { playerId: p.id } } });
    await db.playerRun.deleteMany({ where: { playerId: p.id } });
    await db.transaction.deleteMany({ where: { playerId: p.id } });
    await db.loan.deleteMany({ where: { playerId: p.id } });
    await db.holding.deleteMany({ where: { playerId: p.id } });
    await db.session.deleteMany({ where: { playerId: p.id } });
    await db.weeklySnapshot.deleteMany({ where: { playerId: p.id } });
    await db.player.delete({ where: { id: p.id } });
    console.log("deleted", n);
  }
  await db.$disconnect();
})();
