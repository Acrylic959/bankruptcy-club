// v2 四榜计算（纯函数）：破产速度 / 败家传说 / 亏幅 / 花样
// 目标函数反转后，榜单奖励"最快败光 10 亿"的玩家

import { WEEKLY_MIN_TRADES } from "@/config/tuning";

// ------------------------------------------------------------
// 四榜数据模型
// ------------------------------------------------------------

/** 破产速度榜：tick 数越少排名越前 */
export interface SpeedRow {
  playerId: string;
  nickname: string;
  ceoId: string;
  codename: string;
  ticks: number; // 破产用时（tick）
  rank: number;
}

/** 败家传说榜：总沉没金额越多越前 */
export interface SquanderRow {
  playerId: string;
  nickname: string;
  ceoId: string;
  codename: string;
  squandered: number; // 总沉没金额（游戏币）
  rank: number;
}

/** 亏幅榜：亏损幅度（%）越大越前 */
export interface LossRow {
  playerId: string;
  nickname: string;
  ceoId: string;
  codename: string;
  lossPct: number; // (start - end) / start × 100
  rank: number;
}

/** 花样榜：败因种类数 × (1 + 点赞/10) 越高越前 */
export interface VarietyRow {
  playerId: string;
  nickname: string;
  ceoId: string;
  codename: string;
  causeCount: number;
  likes: number;
  variety: number;
  rank: number;
}

export interface V2RankBoard {
  speed: SpeedRow[];
  squander: SquanderRow[];
  loss: LossRow[];
  variety: VarietyRow[];
}

// ------------------------------------------------------------
// 输入模型
// ------------------------------------------------------------

export interface V2RankInput {
  playerId: string;
  nickname: string;
  ceoId: string;
  codename: string;
  /** 破产用时（tick）；未破产为 null（不参与速度榜） */
  bankruptTicks: number | null;
  /** 总沉没金额 */
  squandered: number;
  /** 亏损幅度（%） */
  lossPct: number;
  /** 败因种类数 */
  causeCount: number;
  /** 点赞数 */
  likes: number;
  /** 花样值（causeCount × (1 + likes/10)），若未提供则由 causeCount+likes 计算 */
  variety?: number;
}

function rank<T extends { rank: number }>(rows: Omit<T, "rank">[]): T[] {
  return rows.map((r, i) => ({ ...r, rank: i + 1 })) as T[];
}

/** 计算四榜（纯函数） */
export function computeV2Rankings(inputs: V2RankInput[]): V2RankBoard {
  // 破产速度榜：tick 越少越快（升序）
  const speed = rank<SquanderRow | SpeedRow>(
    inputs
      .filter((x) => x.bankruptTicks !== null)
      .map((x) => ({
        playerId: x.playerId,
        nickname: x.nickname,
        ceoId: x.ceoId,
        codename: x.codename,
        ticks: x.bankruptTicks as number,
      }))
      .sort((a, b) => (a as SpeedRow).ticks - (b as SpeedRow).ticks)
  ) as SpeedRow[];

  // 败家传说榜：沉没金额越多越前（降序）
  const squander = rank<SquanderRow>(
    inputs
      .map((x) => ({
        playerId: x.playerId,
        nickname: x.nickname,
        ceoId: x.ceoId,
        codename: x.codename,
        squandered: x.squandered,
      }))
      .sort((a, b) => b.squandered - a.squandered)
  );

  // 亏幅榜：亏损幅度越大越前（降序）
  const loss = rank<LossRow>(
    inputs
      .map((x) => ({
        playerId: x.playerId,
        nickname: x.nickname,
        ceoId: x.ceoId,
        codename: x.codename,
        lossPct: x.lossPct,
      }))
      .sort((a, b) => b.lossPct - a.lossPct)
  );

  // 花样榜：花样值越高越前（降序）
  const variety = rank<VarietyRow>(
    inputs
      .map((x) => {
        const v = x.variety ?? x.causeCount * (1 + x.likes / 10);
        return {
          playerId: x.playerId,
          nickname: x.nickname,
          ceoId: x.ceoId,
          codename: x.codename,
          causeCount: x.causeCount,
          likes: x.likes,
          variety: v,
        };
      })
      .sort((a, b) => b.variety - a.variety)
  );

  return { speed, squander, loss, variety };
}

// ============================================================
// v4 综合榜（目标反转后主榜）—— 身价 / 烧钱 / 排面 / 综合分
// 口径（v6-E）：当前赛季的 run 上榜——
//   · ACTIVE  仍在经营：实时身价随市场波动；
//   · FINISHED 旧版「收官」遗留记录（收官功能已下线，仅历史数据）；
//   · BANKRUPT / IDLE(复活归档) 已破产：按「破产前一轮」的 boardSnapshotJson 定格成绩入榜，
//     整季保留（复活重开也不清掉，榜单积累赛季内所有终局成绩）。
// 综合分 = 三项各自对当季最大值的归一化(0..1) 加权：身价40 / 烧钱30 / 排面30。
// ============================================================

export type V4RowStatus = "ACTIVE" | "FINISHED" | "BANKRUPT" | "IDLE";

export interface V4Row {
  /** run 唯一 id（同一玩家可有多局终局记录同时上榜，需用它做列表 key） */
  runId?: string;
  playerId: string;
  nickname: string;
  ceoId: string;
  codename: string;
  netWorth: number; // 身价/净资产（破产定格 = 破产前一轮期末值）
  burnTotal: number; // 累计烧钱
  faceScore: number; // 排面
  roundIndex: number; // 定格/当前轮次
  status: V4RowStatus;
  /** 终局（已收官/已破产定格）：true 表示成绩不再随市场实时变动 */
  finalized: boolean;
  /** v5 #5：负债总额 = 本金(debt) + 已计提利息(accruedInterest)。 */
  debtTotal: number;
  score: number; // 综合分
  rank: number;
}

export interface V4Board {
  comprehensive: V4Row[]; // 综合分榜
  netWorth: V4Row[]; // 身价榜
  burn: V4Row[]; // 烧钱榜
  face: V4Row[]; // 排面榜
  debt: V4Row[]; // 负债榜（v5 #5）
}

/** 综合分权重 */
export const V4_WEIGHTS = { netWorth: 0.4, burn: 0.3, face: 0.3 };

/** 计算 v4 综合榜（纯函数）：输入原始 run 快照，输出四张分榜 */
export function computeV4Board(inputs: V4Row[]): V4Board {
  const rows = [...inputs];
  const maxOf = (key: keyof Pick<V4Row, "netWorth" | "burnTotal" | "faceScore">) =>
    rows.reduce((m, r) => Math.max(m, r[key] ?? 0), 0) || 1;

  const nW = maxOf("netWorth");
  const bW = maxOf("burnTotal");
  const fW = maxOf("faceScore");
  const scored = rows.map((r) => ({
    ...r,
    score:
      ((r.netWorth ?? 0) / nW) * V4_WEIGHTS.netWorth +
      ((r.burnTotal ?? 0) / bW) * V4_WEIGHTS.burn +
      ((r.faceScore ?? 0) / fW) * V4_WEIGHTS.face,
  }));
  const rank = <T extends V4Row>(list: T[]): T[] =>
    list.map((r, i) => ({ ...r, rank: i + 1 } as T));

  const comprehensive = rank([...scored].sort((a, b) => b.score - a.score));
  const netWorth = rank([...scored].sort((a, b) => b.netWorth - a.netWorth));
  const burn = rank([...scored].sort((a, b) => b.burnTotal - a.burnTotal));
  const face = rank([...scored].sort((a, b) => b.faceScore - a.faceScore));
  // v5 #5 负债榜：负债总额越大越前（比谁敢借、谁欠得多）
  const debt = rank([...scored].sort((a, b) => (b.debtTotal ?? 0) - (a.debtTotal ?? 0)));
  return { comprehensive, netWorth, burn, face, debt };
}


export interface RankRow {
  playerId: string;
  nickname: string;
  netWorth: number;
  weekReturnPct: number | null;
  rank: number;
}

export interface RankBoard {
  gain: RankRow[];
  loss: RankRow[];
  total: RankRow[];
}

export interface RankInput {
  playerId: string;
  nickname: string;
  netWorth: number;
  weekStartNetWorth: number | null;
  weekTradeCount: number;
}

/** ISO 周键，如 2026-W36 */
export function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function withRanks(rows: RankRow[]): RankRow[] {
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

export function computeRankings(inputs: RankInput[]): RankBoard {
  const total = withRanks(
    [...inputs].sort((a, b) => b.netWorth - a.netWorth).map((x) => ({
      playerId: x.playerId,
      nickname: x.nickname,
      netWorth: x.netWorth,
      weekReturnPct: null,
      rank: 0,
    }))
  );

  const eligible = inputs.filter(
    (x) => x.weekStartNetWorth !== null && x.weekStartNetWorth > 0 && x.weekTradeCount >= WEEKLY_MIN_TRADES
  );
  const toRow = (x: RankInput): RankRow => ({
    playerId: x.playerId,
    nickname: x.nickname,
    netWorth: x.netWorth,
    weekReturnPct: (x.netWorth / (x.weekStartNetWorth as number) - 1) * 100,
    rank: 0,
  });

  const gain = withRanks(eligible.map(toRow).sort((a, b) => (b.weekReturnPct as number) - (a.weekReturnPct as number)));
  const loss = withRanks(eligible.map(toRow).sort((a, b) => (a.weekReturnPct as number) - (b.weekReturnPct as number)));

  return { gain, loss, total };
}
