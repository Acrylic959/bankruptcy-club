import { NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { advanceRound } from "@/core/round";

/** POST /api/run/next —— 玩家「下一轮」：结算风口投资/房租/排面变现/利息 + 发今日事件卡 */
export async function POST() {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  try {
    const result = await advanceRound(player.id);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "操作失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
