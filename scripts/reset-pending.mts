import { db } from "@/lib/db";
const p = await db.player.findFirst({ where: { nickname: "测试员" } });
const r = p ? await db.playerRun.findFirst({ where: { playerId: p.id, status: "ACTIVE" } }) : null;
if (r) await db.playerRun.update({ where: { id: r.id }, data: { bankruptPendingTick: -1 } });
console.log("RESET");
await db.$disconnect();
