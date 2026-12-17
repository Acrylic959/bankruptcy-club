import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionPlayer } from "@/lib/auth";
import { startRun, getPlayerRun } from "@/core/runDb";

/** 开局：选 CEO 领资产包。POST { ceoId } */
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  try {
    const { ceoId } = (await req.json()) as { ceoId?: string };
    if (!ceoId) return NextResponse.json({ error: "缺少 ceoId" }, { status: 400 });
    await startRun(player.id, ceoId);
    const run = await getPlayerRun(player.id);
    return NextResponse.json({ ok: true, run });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "开局失败" }, { status: 400 });
  }
}
