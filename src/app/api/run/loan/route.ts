import { NextRequest, NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { runBorrow, runRepay, getLoanCapacity } from "@/core/runDb";

/** GET 抵押授信明细：各类资产可押价值 / 总授信 / 负债本息 / 还可借 */
export async function GET() {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  try {
    const capacity = await getLoanCapacity(player.id);
    return NextResponse.json({ ok: true, capacity });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "操作失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

/** POST { action: "borrow"|"repay", amount } —— 借款走抵押授信校验 */
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  try {
    const { action, amount } = (await req.json()) as { action?: "borrow" | "repay"; amount?: number };
    if (!action || amount === undefined) {
      return NextResponse.json({ error: "参数不完整" }, { status: 400 });
    }
    const result = action === "borrow" ? await runBorrow(player.id, amount) : await runRepay(player.id, amount);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "操作失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
