import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionPlayer } from "@/lib/auth";
import { reviveRun, getPlayerRun } from "@/core/runDb";

/** 复活：可更换 CEO（body: { ceoId }，省略则沿用上一个）。复活次数不设上限。 */
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  try {
    const { ceoId } = (await req.json().catch(() => ({}))) as { ceoId?: string };
    await reviveRun(player.id, ceoId);
    const run = await getPlayerRun(player.id);
    return NextResponse.json({ ok: true, run });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "复活失败" }, { status: 400 });
  }
}
