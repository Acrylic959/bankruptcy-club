import { NextRequest, NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { pledgeEstateToAuction } from "@/core/runDb";
import { AUCTION_PLEDGE_RATE, AUCTION_WIN_RATE, AUCTION_WIN_MULT, AUCTION_FAIL_MULT } from "@/config/tuning";

/**
 * POST /api/run/auction { estateIndex } —— 不动产拍卖抵押：
 * 送拍即时到账抵押款（估值 × 50%），下轮「下一轮」开锤：
 * 约 75% 升值成交（补差价现金、地产交割）；约 25% 流拍贬值（地产退回、手续费计入负债）。
 */
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  try {
    const { estateIndex } = (await req.json()) as { estateIndex?: number };
    if (estateIndex === undefined || estateIndex < 0) {
      return NextResponse.json({ error: "缺少地产" }, { status: 400 });
    }
    const result = await pledgeEstateToAuction(player.id, estateIndex);
    return NextResponse.json({
      ok: true,
      result,
      rules: { pledgeRate: AUCTION_PLEDGE_RATE, winRate: AUCTION_WIN_RATE, winMult: AUCTION_WIN_MULT, failMult: AUCTION_FAIL_MULT },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "操作失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
