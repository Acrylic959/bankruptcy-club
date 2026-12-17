// GET /api/replays/[id] —— 单个死亡回放详情
// POST /api/replays/[id]/like —— 点赞
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getDeathReplay, likeReplay } from "@/core/runDb";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const replay = await getDeathReplay(params.id);
  if (!replay) return NextResponse.json({ error: "回放不存在" }, { status: 404 });
  return NextResponse.json({ replay });
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  // 简单 IP 防刷（用 x-forwarded-for 或默认）
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  try {
    const { likes } = await likeReplay(params.id, ip);
    return NextResponse.json({ ok: true, likes });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
