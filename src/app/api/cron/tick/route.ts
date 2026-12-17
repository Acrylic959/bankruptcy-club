import { NextRequest, NextResponse } from "next/server";
import { runGameTick } from "@/core/tick";

/**
 * 生产环境定时 tick 入口（cron 每 6 小时调用一次）
 * crontab 示例：每 6 小时整点 POST 本接口，携带 x-cron-secret 请求头
 */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("x-cron-secret") !== secret) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }
  try {
    const result = await runGameTick();
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    console.error("cron tick 失败", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "tick 失败" }, { status: 500 });
  }
}
