import { NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { castActiveSkill } from "@/core/runDb";

/** POST /api/run/castskill {} —— 发动当前 CEO 的主动技能（方向5，冷却回合制，不消耗现金） */
export async function POST() {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  try {
    const result = await castActiveSkill(player.id);
    return NextResponse.json(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "操作失败";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
