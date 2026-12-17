import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
(async () => {
  const seasons = await db.weeklySeason.findMany({ orderBy: { startedAt: "desc" } });
  console.log("seasons:", seasons.map((s) => ({ id: s.id, wk: s.weekKey, st: s.status })));
  for (const s of seasons) {
    const runs = await db.playerRun.findMany({ where: { seasonId: s.id }, include: { player: true, replay: true } });
    console.log(`\n[${s.weekKey}] runs=${runs.length}`);
    for (const r of runs) {
      const h = JSON.parse(r.netWorthHistoryJson || "[]") || [];
      console.log(
        `  ${r.id.slice(0, 6)} p=${r.player.nickname} st=${r.status} ceo=${r.ceoId} round=${r.roundIndex} bankrupted=${r.bankruptedAt ? new Date(r.bankruptedAt).toISOString().slice(0, 16) : "-"} revives=${r.revivesUsed} replay=${!!r.replay} histLen=${h.length}`
      );
    }
  }
  const allBankrupt = await db.playerRun.count({ where: { status: "BANKRUPT" } });
  console.log("\nTOTAL BANKRUPT:", allBankrupt);
  await db.$disconnect();
})();
