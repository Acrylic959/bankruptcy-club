import { db } from "@/lib/db";
const p = await db.player.findFirst({ where: { nickname: "测试员" } });
const r = p ? await db.playerRun.findFirst({ where: { playerId: p.id, status: "ACTIVE" } }) : null;
if (!r) { console.log("NO_RUN"); process.exit(0); }
await db.playerRun.update({ where: { id: r.id }, data: { bankruptPendingTick: 99 } });
console.log("SET pending; original=" + r.bankruptPendingTick);
await db.$disconnect();
