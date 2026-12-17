// 综合榜页（v4 目标反转后主榜）：身价 / 烧钱 / 排面 / 负债 / 综合分
// 口径（v6-E）：当前赛季的 run 上榜——
//   ACTIVE 仍在经营：实时计算；FINISHED：旧版「收官」遗留（功能已下线，仅历史）；
//   BANKRUPT / IDLE(复活归档)：按「破产前一轮」boardSnapshotJson 定格成绩整季保留。
// 榜单每次加载实时刷新：ACTIVE 随经营轮次自然推进，破产定格行不再变动。

import { db } from "@/lib/db";
import { computeV4Board, V4Board, V4RowStatus } from "@/core/ranking";
import ComprehensiveTabs from "@/components/ComprehensiveTabs";
import BackBar from "@/components/BackBar";

export const dynamic = "force-dynamic";

function parseJson<T>(s: string, fallback: T): T {
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

/** v6-E 终局定格快照（对应 prisma PlayerRun.boardSnapshotJson） */
interface BoardSnapshot {
  roundIndex: number;
  cash: number;
  debt: number;
  accruedInterest: number;
  assets: number;
  netWorth: number;
  burnTotal: number;
  faceScore: number;
}

async function getBoard(): Promise<V4Board> {
  const season = await db.weeklySeason.findFirst({ where: { status: "ACTIVE" } });
  const empty: V4Board = { comprehensive: [], netWorth: [], burn: [], face: [], debt: [] };
  if (!season) return empty;

  // ACTIVE(进行中) / FINISHED(旧收官遗留) 实时算；BANKRUPT 与 IDLE(复活归档) 按定格快照入榜。
  const runs = await db.playerRun.findMany({
    where: { seasonId: season.id, status: { in: ["ACTIVE", "FINISHED", "BANKRUPT", "IDLE"] } },
    include: { player: true, ceo: true },
  });
  if (runs.length === 0) return empty;

  const rows = [];
  for (const r of runs) {
    const terminal = r.status === "BANKRUPT" || r.status === "IDLE";
    // 破产/归档 run：直接使用「破产前一轮」定格快照（无快照 = 历史数据，不追录）
    if (terminal) {
      const snap = parseJson<BoardSnapshot | null>(r.boardSnapshotJson || "", null);
      if (!snap) continue;
      rows.push({
        runId: r.id,
        playerId: r.playerId,
        nickname: r.player.nickname,
        ceoId: r.ceoId,
        codename: r.ceo.codename,
        netWorth: Math.max(0, snap.netWorth),
        burnTotal: snap.burnTotal ?? 0,
        faceScore: snap.faceScore ?? 0,
        roundIndex: snap.roundIndex ?? 0,
        status: r.status as V4RowStatus,
        finalized: true, // 定格成绩，不再随市场变动
        debtTotal: (snap.debt ?? 0) + (snap.accruedInterest ?? 0),
        score: 0,
        rank: 0,
      });
      continue;
    }

    // ACTIVE / FINISHED：逐 run 计算身价（净资产，含冻结中借款）
    const holdings = await db.holding.findMany({ where: { playerId: r.playerId } });
    const companies = await db.company.findMany();
    const map = new Map(companies.map((c) => [c.id, c.currentPrice]));
    const priceOf = (id: string) => map.get(id) ?? 0;
    const locked = parseJson<Array<{ amount: number }>>(r.stocksJson, []);
    const estates = parseJson<Array<{ value: number }>>(r.estatesJson, []);
    let stockV = 0;
    for (const h of holdings) stockV += h.shares * priceOf(h.companyId);
    let lockedV = 0;
    for (const l of locked) lockedV += l.amount;
    let estateV = 0;
    for (const e of estates) estateV += e.value;
    const assets = r.cash + r.frozenCash + stockV + lockedV + estateV;
    const netWorth = assets - r.debt - r.accruedInterest;

    rows.push({
      runId: r.id,
      playerId: r.playerId,
      nickname: r.player.nickname,
      ceoId: r.ceoId,
      codename: r.ceo.codename,
      netWorth: Math.max(0, netWorth),
      burnTotal: r.burnTotal ?? 0,
      faceScore: r.faceScore,
      roundIndex: r.roundIndex,
      status: r.status as V4RowStatus,
      finalized: r.status === "FINISHED", // 已收官遗留：停玩成绩冻结；ACTIVE 实时波动
      debtTotal: r.debt + r.accruedInterest, // v5 #5
      score: 0,
      rank: 0,
    });
  }

  return computeV4Board(rows);
}

export default async function RankPage() {
  const board = await getBoard();
  return (
    <div>
      <BackBar label="返回经营主场" backHref="/" />
      <ComprehensiveTabs board={board} />
    </div>
  );
}
