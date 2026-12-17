import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, createSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const { nickname, password } = (await req.json()) as { nickname?: string; password?: string };
    if (!nickname || !password) {
      return NextResponse.json({ error: "昵称和密码不能为空" }, { status: 400 });
    }
    if (nickname.length < 2 || nickname.length > 12) {
      return NextResponse.json({ error: "昵称长度需在 2~12 个字符之间" }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: "密码至少 6 位" }, { status: 400 });
    }
    const exists = await db.player.findUnique({ where: { nickname } });
    if (exists) {
      return NextResponse.json({ error: "这位破产同好已经占坑了，换个昵称" }, { status: 409 });
    }
    const passwordHash = await hashPassword(password);
    const player = await db.player.create({ data: { nickname, passwordHash } });
    await createSession(player.id);
    return NextResponse.json({ ok: true, playerId: player.id });
  } catch (e) {
    console.error("注册失败", e);
    return NextResponse.json({ error: "注册失败，请稍后再试" }, { status: 500 });
  }
}
