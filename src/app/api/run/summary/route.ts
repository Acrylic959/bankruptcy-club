import { NextResponse } from "next/server";
import { getSessionPlayer } from "@/lib/auth";
import { getPlayerRun } from "@/core/runDb";
import { DEBT_BANKRUPT_RATIO } from "@/config/tuning";

/** GET /api/run/summary —— 全局「悬停资产条」取数：净资产/现金/负债/排面/烧钱/破产进度/轮次/CEO/状态 */
export async function GET() {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ loggedIn: false, run: null });
  const run = await getPlayerRun(player.id);
  if (!run) return NextResponse.json({ loggedIn: true, run: null });

  // 破产进度：负债率（负债/总资产）向 90% 红线推进的百分比；净资产 ≤ 0 视为 100%
  const debtTotal = run.debt + run.accruedInterest;
  const totalAssets = run.netWorth + debtTotal;
  let bankruptPct = 0;
  if (run.status === "BANKRUPT" || run.netWorth <= 0) {
    bankruptPct = 100;
  } else {
    const ratio = debtTotal / Math.max(totalAssets, 1e-8);
    bankruptPct = Math.max(0, Math.min(1, ratio / DEBT_BANKRUPT_RATIO)) * 100;
  }

  return NextResponse.json({
    loggedIn: true,
    run: {
      codename: run.codename,
      status: run.status,
      roundIndex: run.roundIndex,
      cash: run.cash,
      debt: debtTotal, // 负债（含息）
      netWorth: run.netWorth,
      faceScore: run.faceScore,
      neg: run.exposure?.neg ?? 0, // v5 #6 曝光度负面子项
      burnTotal: run.burnTotal ?? 0, // v6 累计烧钱
      bankruptPct: Math.round(bankruptPct), // v6 破产进度（0-100，90% 负债率 = 100%）
      ceoId: run.ceoId,
    },
  });
}
