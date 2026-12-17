import { NextRequest, NextResponse } from "next/server";
import { runGameTick } from "@/core/tick";

/**
 * 【仅开发模式】手动触发 tick，支持时间加速：
 * POST /api/dev/tick  { ticks?: number, seed?: string }
 * ticks=10 表示连续推进 10 个 tick（模拟 2.5 天）
 */
export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "dev 接口在生产环境不可用" }, { status: 403 });
  }
  try {
    const { ticks = 1, seed, skipNews } = (await req.json().catch(() => ({}))) as {
      ticks?: number;
      seed?: string;
      skipNews?: boolean;
    };
    const n = Math.min(Math.max(1, Math.floor(ticks)), 120);
    const results = [];
    for (let i = 0; i < n; i++) {
      results.push(await runGameTick({ seed: seed ? `${seed}-${i}` : undefined, skipNews }));
    }
    const last = results[results.length - 1];
    return NextResponse.json({
      ok: true,
      ranTicks: n,
      tickIndex: last.tickIndex,
      newsSource: last.newsSource,
      totalEvents: results.reduce((s, r) => s + r.eventCount, 0),
      liquidatedPlayers: [...new Set(results.flatMap((r) => r.bankruptedPlayers))],
      bankruptedPlayers: [...new Set(results.flatMap((r) => r.bankruptedPlayers))],
      changes: last.changes,
    });
  } catch (e) {
    console.error("tick 失败", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "tick 失败" }, { status: 500 });
  }
}
