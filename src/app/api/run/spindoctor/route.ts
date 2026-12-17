import { NextRequest, NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { runSpinDoctor } from "@/core/runDb";

/** POST /api/run/spindoctor { tacticId } —— 操控舆论（每轮限 1 次，付费炒作自营公司） */
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  try {
    const { tacticId } = (await req.json()) as { tacticId?: string };
    if (!tacticId) return NextResponse.json({ error: "缺少 tacticId" }, { status: 400 });
    const result = await runSpinDoctor(player.id, tacticId);
    return NextResponse.json(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "操作失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
