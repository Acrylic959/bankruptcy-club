import { NextRequest, NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { placeWindInvest } from "@/core/runDb";
import { WIND_PCT_TIERS } from "@/config/tuning";

/**
 * 风口投资 v2：POST { projectId, pct }，pct ∈ [0.1, 0.2, 0.3]（总资产百分比档位）。
 * 项目池每 3 轮随机更换；每个项目每轮限投一次；「下一轮」结算揭晓。
 */
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  try {
    const { projectId, pct } = (await req.json()) as { projectId?: string; pct?: number };
    if (!projectId) return NextResponse.json({ error: "缺少项目" }, { status: 400 });
    if (pct === undefined || !WIND_PCT_TIERS.some((t) => Math.abs(pct - t) < 1e-9)) {
      return NextResponse.json({ error: "请选择投资比例档位（10% / 20% / 30%）" }, { status: 400 });
    }
    const result = await placeWindInvest(player.id, projectId, pct);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "操作失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
