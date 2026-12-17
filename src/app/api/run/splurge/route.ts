import { NextRequest, NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { buySplurge } from "@/core/runDb";

/** 排水口 3：奢靡消费。POST { itemId }，槽位冷却 1 自然日 */
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  try {
    const { itemId } = (await req.json()) as { itemId?: string };
    if (!itemId) return NextResponse.json({ error: "缺少 itemId" }, { status: 400 });
    const result = await buySplurge(player.id, itemId);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "操作失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
