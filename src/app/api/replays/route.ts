// GET /api/replays —— 死亡回放收藏册（全部回放列表）
import { NextRequest, NextResponse } from "next/server";
import { listReplays } from "@/core/runDb";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  try {
    const replays = await listReplays();
    return NextResponse.json({ replays });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
