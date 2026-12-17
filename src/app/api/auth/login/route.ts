import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyPassword, createSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const { nickname, password } = (await req.json()) as { nickname?: string; password?: string };
    if (!nickname || !password) {
      return NextResponse.json({ error: "昵称和密码不能为空" }, { status: 400 });
    }
    const player = await db.player.findUnique({ where: { nickname } });
    if (!player || !(await verifyPassword(password, player.passwordHash))) {
      return NextResponse.json({ error: "查无此败家能手，或密码不对" }, { status: 401 });
    }
    await createSession(player.id);
    return NextResponse.json({ ok: true, playerId: player.id });
  } catch (e) {
    console.error("登录失败", e);
    return NextResponse.json({ error: "登录失败，请稍后再试" }, { status: 500 });
  }
}
