import { NextRequest, NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { answerSplurgeInquiry } from "@/core/runDb";

/**
 * v5 #8 · 董事会质询答题结算。
 * POST { answers: number[] }（3 选 1，长度=题目数，每题填 0/1/2 下标）。
 * 判定答对数 → 分级处罚（减持/负面值/停分红）→ 完成这笔奢靡消费结算。
 */
export async function POST(req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  try {
    const { answers } = (await req.json()) as { answers?: number[] };
    if (!answers) return NextResponse.json({ error: "缺少 answers" }, { status: 400 });
    const result = await answerSplurgeInquiry(player.id, answers);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "操作失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
