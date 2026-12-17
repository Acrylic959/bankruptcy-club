import { NextRequest, NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { buyStock, sellStock } from "@/core/trade";

/**
 * 交易接口：{ companyId, action: "buy" | "sell", pct: 0.1 | 0.25 | 0.5 | 1 }
 * 全程档位制，无键盘输入数量
 */
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  try {
    const { companyId, action, pct } = (await req.json()) as {
      companyId?: string;
      action?: "buy" | "sell";
      pct?: number;
    };
    if (!companyId || !action || pct === undefined) {
      return NextResponse.json({ error: "参数不完整" }, { status: 400 });
    }
    const result =
      action === "buy" ? await buyStock(player.id, companyId, pct) : await sellStock(player.id, companyId, pct);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "交易失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
