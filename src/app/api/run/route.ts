import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionPlayer } from "@/lib/auth";
import { getPlayerRun, ensureSeason } from "@/core/runDb";
import { windProjectsForWeek, windProjectsForRotation } from "@/config/content";
import { WIND_ROTATE_ROUNDS } from "@/config/tuning";
import { roleViewOf } from "@/core/roleEngine";

/** 当前玩家的 run 状态；附带 CEO 列表（供选人界面）与本期在架风口（有 run 按 3 轮轮换，无 run 按周） */
export async function GET() {
  const player = await getSessionPlayer();
  const season = await ensureSeason();
  const ceos = await db.ceoProfile.findMany({ orderBy: { id: "asc" } });

  let run = null;
  let windProjects;
  if (player) {
    run = await getPlayerRun(player.id);
  }
  if (run) {
    // 已开局：风口项目池按「每 3 轮换一批」轮换（以 run.id 为种子，同一轮换期内稳定）
    windProjects = windProjectsForRotation(run.id, Math.floor(run.roundIndex / WIND_ROTATE_ROUNDS));
  } else {
    windProjects = windProjectsForWeek(season.weekKey);
  }

  return NextResponse.json({
    season: { weekKey: season.weekKey, status: season.status },
    ceos: ceos.map((c) => ({
      id: c.id,
      codename: c.codename,
      skillId: c.skillId,
      blurb: c.blurb,
      role: roleViewOf(c.id), // v4 方向5 三件套（属性/被动/主动）
    })),
    windProjects,
    run,
  });
}
