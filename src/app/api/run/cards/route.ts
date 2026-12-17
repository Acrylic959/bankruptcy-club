// GET /api/run/cards —— 查看当前 run 的事件卡（含未结算手牌与已结算历史）
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionPlayer } from "@/lib/auth";
import { findActiveRun, getPendingCards } from "@/core/runDb";
import { findTemplate } from "@/core/cards";
import { makeRng, hashSeed } from "@/core/random";
import { CARD_PREVIEW_ACCURACY } from "@/config/tuning";
import { negEvadeChance } from "@/core/roleEngine";

/**
 * 一鸣「算法预判」：对今日 3选1 的一张背面卡，预测其方向。
 * 以 CARD_PREVIEW_ACCURACY(0.78) 命中真实类型(DOOM→down / LUCK→up)，否则给相反干扰，
 * 让一鸣拿到略优于随机的「预判」信息而不剧透。每轮每卡按 id/轮次确定性生成，跨刷新稳定。
 */
function previewHint(runId: string, roundIndex: number, cardId: string, type: string): "down" | "up" {
  const truth = type === "DOOM" ? "down" : "up";
  const rng = makeRng(hashSeed(`preview-${runId}-${roundIndex}-${cardId}`));
  const hit = rng() < CARD_PREVIEW_ACCURACY;
  return hit ? truth : truth === "down" ? "up" : "down";
}

export async function GET(_req: NextRequest) {
  const player = await getSessionPlayer();
  if (!player) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const run = await findActiveRun(player.id);
  if (!run) return NextResponse.json({ cards: [], hand: [], message: "还没有进行中的 run" });

  const pending = await getPendingCards(run.id);
  const canPreview = negEvadeChance(run.ceoId) > 0; // 一鸣有 algo-preview
  const resolved = await db.luckyCard.findMany({
    where: { runId: run.id, resolvedAt: { not: null } },
    orderBy: { resolvedAt: "desc" },
    take: 20,
  });

  return NextResponse.json({
    // 一鸣：给每张未翻开的背卡附带 hint 预判（其余角色不带，卡片彻底背对玩家）
    hand: canPreview ? pending.map((c) => ({ ...c, hint: previewHint(run.id, run.roundIndex, c.id, c.type) })) : pending,
    preview: canPreview, // 前端据此展示「算法预判」提示条
    roundIndex: run.roundIndex,
    resolved: resolved.map((c) => ({
      id: c.id,
      type: c.type,
      title: findTemplate(c.templateId)?.title ?? "未知事件",
      text: findTemplate(c.templateId)?.text ?? "",
      resolvedAt: c.resolvedAt,
      issuedRound: c.issuedRound,
      voided: c.voided, // true = 每日3选1中未被选中而作废
    })),
  });
}
