import { NextRequest, NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { borrow, repay } from "@/core/trade";
import { findActiveRun, runBorrow, runRepay } from "@/core/runDb";

/**
 * 贷款接口：{ action: "borrow" | "repay", amount }
 * v2 分流：有 ACTIVE run 时走 run 维度（授信 5 亿），否则走 v1 玩家维度（授信 100 万）。
 */
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  try {
    const { action, amount } = (await req.json()) as { action?: "borrow" | "repay"; amount?: number };
    if (!action || amount === undefined) {
      return NextResponse.json({ error: "参数不完整" }, { status: 400 });
    }
    const run = await findActiveRun(player.id);
    if (run) {
      const result = action === "borrow" ? await runBorrow(player.id, amount) : await runRepay(player.id, amount);
      return NextResponse.json({ ok: true, result, mode: "run" });
    }
    const result = action === "borrow" ? await borrow(player.id, amount) : await repay(player.id, amount);
    return NextResponse.json({ ok: true, result, mode: "legacy" });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "操作失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
