import { NextRequest, NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { resolveRoundCard } from "@/core/runDb";

/**
 * POST /api/run/flip { cardId, confirm?, boost? }
 * —— 事件卡两阶段：先翻开（不结算，返回内容与可发动技能），确认后才生效（可发动算法推荐 ×1.2）。
 */
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  try {
    const { cardId, confirm, boost } = (await req.json()) as {
      cardId?: string;
      confirm?: boolean;
      boost?: boolean;
    };
    if (!cardId) return NextResponse.json({ error: "缺少 cardId" }, { status: 400 });
    const result = await resolveRoundCard(player.id, cardId, { confirm, boost });
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "操作失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
