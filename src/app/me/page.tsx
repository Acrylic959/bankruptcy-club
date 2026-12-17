// 个人败家档案页(/me)：四大模块
//  ① 破产战绩：本赛季破产/复活次数、最快用时、累计亏空、排面总分
//  ② 资产负债表：当前 run 的净资产/现金/负债/持仓市值/地产/锁定股权
//  ③ 操作流水：排水口完整历史（盲盒/奢靡/贷款/通胀/事件卡/股票交易）
//  ④ 持仓与公司：正股(可交易) + 锁定股权(搬不走) + 地产(租金进水)

import { redirect } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSessionPlayer } from "@/lib/auth";
import { fmtMoney, fmtTime } from "@/lib/format";
import CompanyBadge from "@/components/CompanyBadge";
import AssetDashboard from "@/components/AssetDashboard";
import { getPlayerRun } from "@/core/runDb";
import { estatesValue, lockedStocksValue } from "@/core/run";
import { CAUSE_LABELS } from "@/core/replay";
// 技能展示用 content 不再需要（方向5 由 CEO_ROLES/role 驱动）

export const dynamic = "force-dynamic";

// 排水口中文 + 图标
const DRAIN_ICON: Record<string, string> = {
  BLIND_BOX: "🎯",
  SPLURGE: "🛍️",
  SPLURGE_EFFECT: "🪄",
  LOAN: "🏦",
  INFLATION: "🕳️",
  CARD: "🃏",
  MEME_STOCK: "🐻",
  INTEREST: "💸",
  IDLE: "💤",
  DECOR: "🛋️",
};

export default async function MyPage() {
  const me = await getSessionPlayer();
  if (!me) redirect("/login");

  const [companies, activeRun, thisSeason] = await Promise.all([
    db.company.findMany(),
    getPlayerRun(me.id),
    db.weeklySeason.findFirst({ where: { status: "ACTIVE" } }),
  ]);

  const priceMap = new Map(companies.map((c) => [c.id, c.currentPrice]));

  // ---- 本赛季战绩统计（所有 run，含破产/进行中） ----
  const seasonId = thisSeason?.id ?? null;
  const runs = seasonId
    ? await db.playerRun.findMany({
        where: { seasonId, playerId: me.id },
        include: { ceo: true },
        orderBy: { startedAt: "desc" },
      })
    : [];

  const bankruptRuns = runs.filter((r) => r.status === "BANKRUPT");
  const totalDrains = await db.drainAction.findMany({
    where: { run: { playerId: me.id, ...(seasonId ? { seasonId } : {}) } },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { run: { include: { ceo: true } } },
  });

  // 战绩指标
  const bankruptCount = bankruptRuns.length;
  const revivesTotal = bankruptRuns.reduce((s, r) => s + r.revivesUsed, 0) + (activeRun?.revivesUsed ?? 0);
  // 最快破产 = 本季破产 run 里「破产时轮次」最小的那次（轮越少＝败得越快，与榜单口径一致）
  let fastestTicks: number | null = null;
  let totalSquander = 0;
  for (const r of bankruptRuns) {
    const ticks = r.roundIndex;
    if (fastestTicks === null || ticks < fastestTicks) fastestTicks = ticks;
  }
  totalSquander = totalDrains.reduce((s, d) => s + d.amount, 0);

  // ---- 持仓明细（正股用 holding，锁定股权/地产用 run JSON） ----
  const runHoldings = activeRun
    ? await db.holding.findMany({ where: { playerId: me.id, shares: { gt: 1e-6 } } })
    : [];

  const holdingRows = runHoldings.map((h) => {
    const c = companies.find((x) => x.id === h.companyId);
    const price = c?.currentPrice ?? 0;
    const value = h.shares * price;
    // 盈亏：市值 − 成本（平均成本价 × 股数）。avgCost 缺失(旧数据)则视成本=现值 → 0 盈亏
    const costBasis = (h.avgCost && h.avgCost > 0 ? h.avgCost : price) * h.shares;
    const pnl = value - costBasis;
    const pnlPct = costBasis > 0 ? pnl / costBasis : 0;
    return {
      companyId: h.companyId,
      name: c?.name ?? h.companyId,
      sector: c?.sector ?? "?",
      shares: h.shares,
      price,
      value,
      avgCost: h.avgCost && h.avgCost > 0 ? h.avgCost : price,
      pnl,
      pnlPct, // v5 #3：自买入(加权成本)以来浮动盈亏收益率
    };
  });
  const holdingsValue = holdingRows.reduce((s, r) => s + r.value, 0);

  const marketValue = runHoldings.reduce((s, h) => s + h.shares * (priceMap.get(h.companyId) ?? 0), 0);

  // 身家仪表盘数据
  const lockedV = activeRun ? lockedStocksValue(activeRun.lockedStocks) : 0;
  const estateV = activeRun ? estatesValue(activeRun.estates) : 0;
  // 净资产折线：取自运行中 run 的 DB 行（netWorthHistoryJson 不在运行时快照上）
  const activeRunRow = activeRun ? runs.find((r) => r.status === "ACTIVE") ?? null : null;
  let history: Array<{ t: number; v: number }> = [];
  if (activeRunRow) {
    try {
      history = JSON.parse(activeRunRow.netWorthHistoryJson) as Array<{ t: number; v: number }>;
    } catch {
      history = [];
    }
  }
  const dashDebt = activeRun ? activeRun.debt + activeRun.accruedInterest : 0;
  const dashNetWorth = activeRun?.netWorth ?? 0;
  const assetSlices = [
    { label: "现金", value: activeRun?.cash ?? 0, color: "#10b981" },
    { label: "股票", value: marketValue, color: "#3b82f6" },
    { label: "地产", value: estateV, color: "#f59e0b" },
    { label: "锁定股权", value: lockedV, color: "#8b5cf6" },
  ];
  const grossAssets = activeRun ? (activeRun.cash ?? 0) + marketValue + lockedV + estateV : 0;

  // ---- 破产进度条：离破产（净资产≤0 或 负债率>90%）还有多远 ----
  // 亏空度 = 从开局身家跌了多少；负债压力 = 负债率 / 0.9。取两者更大者更贴近真实风险。
  const startWorth = activeRunRow?.startNetWorth && activeRunRow.startNetWorth > 0 ? activeRunRow.startNetWorth : grossAssets;
  let bankruptPct = 0;
  if (activeRun) {
    const lossDown = startWorth > 0 ? Math.max(0, 1 - dashNetWorth / startWorth) : 0;
    const debtStress = grossAssets > 0 ? Math.min(1, dashDebt / (grossAssets * 0.9)) : dashDebt > 0 ? 1 : 0;
    bankruptPct = Math.round(Math.min(1, Math.max(lossDown, debtStress)) * 100);
    if (activeRun.netWorth <= 0 || activeRun.status === "BANKRUPT") bankruptPct = 100;
  }
  const gaugeTone =
    bankruptPct >= 90 ? "from-red-500 to-red-600" : bankruptPct >= 70 ? "from-orange-500 to-orange-400" : bankruptPct >= 40 ? "from-amber-400 to-yellow-300" : "from-emerald-500 to-teal-400";
  const gaugeState =
    activeRun?.status === "BANKRUPT"
      ? "已破产 · 快去复活"
      : bankruptPct >= 90
        ? "命悬一线 · 一脚踩在破产线上"
        : bankruptPct >= 70
          ? "悬崖勒马 · 非常危险"
          : bankruptPct >= 40
            ? "亏空过半 · 岌岌可危"
            : bankruptPct >= 15
              ? "开始败了 · 有点感觉"
              : "家大业大 · 破产还远";

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="card flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black">💸 败家档案 · {me.nickname}</h1>
          <p className="text-xs text-stone-400 mt-0.5">你的每个 run 都在替一位大佬败家</p>
        </div>
        <Link href="/" className="text-sm font-bold text-primary hover:underline">← 回经营主场</Link>
      </div>

      {/* 身家仪表盘：资产构成饼图 + 净资产折线图 */}
      {activeRun && (
        <section className="card">
          <h2 className="font-black mb-4">📊 身家仪表盘</h2>
          <AssetDashboard assets={assetSlices} debt={dashDebt} netWorth={dashNetWorth} history={history} />
        </section>
      )}

      {/* 破产进度条 */}
      {activeRun && (
        <section className="card">
          <div className="flex items-center justify-between mb-1">
            <h2 className="font-black">💀 破产进度</h2>
            <span className="text-xs font-bold text-stone-500">{gaugeState}</span>
          </div>
          <div className="relative h-4 rounded-full bg-stone-100 overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${gaugeTone} transition-all`}
              style={{ width: `${Math.max(2, bankruptPct)}%` }}
            />
            {/* 破产线（100%）刻度 */}
            <div className="absolute inset-y-0 right-0 w-1 bg-black/10" />
          </div>
          <div className="flex justify-between items-center text-[10px] text-stone-400 mt-1.5 gap-2">
            <span className="whitespace-nowrap shrink-0">0%</span>
            <span className="text-center">
              净资产已亏空 {Math.min(100, bankruptPct)}% · 负债率 {grossAssets > 0 ? ((dashDebt / grossAssets) * 100).toFixed(1) : "-"}%
            </span>
            <span className="font-black text-red-500 whitespace-nowrap shrink-0">💥 100% 破产</span>
          </div>
          <p className="text-[11px] text-stone-400 mt-2 leading-relaxed">
            破产判定：净资产 ≤ 0（家底亏空）或 负债率 &gt; 90%（资不抵债）。烧钱越猛越靠近这条线——
            一旦翻车，这一局的<b>烧钱与排面清零、退出综合榜</b>。复活后可重开新挑战。
          </p>
        </section>
      )}

      {/* ① 破产战绩 */}
      <section className="card">
        <h2 className="font-black mb-3">🏆 本赛季破产战绩</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="bg-stone-50 rounded-xl p-3">
            <p className="text-2xl font-black text-up">{bankruptCount}</p>
            <p className="text-xs text-stone-400 mt-0.5">破产次数</p>
          </div>
          <div className="bg-stone-50 rounded-xl p-3">
            <p className="text-2xl font-black">{fastestTicks === null ? "-" : `${fastestTicks}`}</p>
            <p className="text-xs text-stone-400 mt-0.5">最快破产(轮)</p>
          </div>
          <div className="bg-stone-50 rounded-xl p-3">
            <p className="text-lg font-black text-down">¥{fmtMoney(totalSquander)}</p>
            <p className="text-xs text-stone-400 mt-0.5">累计亏空</p>
          </div>
          <div className="bg-stone-50 rounded-xl p-3">
            <p className="text-2xl font-black">{activeRun?.faceScore ?? 0}</p>
            <p className="text-xs text-stone-400 mt-0.5">当前曝光度</p>
          </div>
        </div>
        <div className="flex gap-2 mt-3 text-xs flex-wrap">
          <span className="bg-stone-100 rounded-full px-2.5 py-1 font-bold">本赛季复活 {revivesTotal} 次（不限次）</span>
          <span className="bg-stone-100 rounded-full px-2.5 py-1 font-bold">接管过大佬：{runs.length} 位</span>
        </div>
      </section>

      {/* ② 资产负债表 */}
      <section className="card">
        <h2 className="font-black mb-3">📋 当前资产（运行中的 run）</h2>
        {activeRun ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-stone-50 rounded-xl p-3">
                <p className="text-xs text-stone-400">净资产</p>
                <p className={`font-black mt-0.5 ${activeRun.netWorth < 0 ? "text-up" : ""}`}>¥{fmtMoney(activeRun.netWorth)}</p>
              </div>
              <div className="bg-stone-50 rounded-xl p-3">
                <p className="text-xs text-stone-400">现金</p>
                <p className="font-black mt-0.5">¥{fmtMoney(activeRun.cash)}</p>
              </div>
              <div className="bg-stone-50 rounded-xl p-3">
                <p className="text-xs text-stone-400">负债（含息）</p>
                <p className={`font-black mt-0.5 ${activeRun.debt + activeRun.accruedInterest > 0 ? "text-up" : ""}`}>
                  ¥{fmtMoney(activeRun.debt + activeRun.accruedInterest)}
                </p>
              </div>
              <div className="bg-stone-50 rounded-xl p-3">
                <p className="text-xs text-stone-400">正股市值</p>
                <p className="font-black mt-0.5">¥{fmtMoney(marketValue)}</p>
              </div>
              <div className="bg-stone-50 rounded-xl p-3">
                <p className="text-xs text-stone-400">锁定股权</p>
                <p className="font-black mt-0.5">¥{fmtMoney(lockedStocksValue(activeRun.lockedStocks))}</p>
              </div>
              <div className="bg-stone-50 rounded-xl p-3">
                <p className="text-xs text-stone-400">地产</p>
                <p className="font-black mt-0.5">¥{fmtMoney(estatesValue(activeRun.estates))}</p>
              </div>
            </div>
            <p className="text-xs text-stone-400 mt-3 leading-relaxed">
              状态：{activeRun.status === "BANKRUPT" ? "⚰️ 已破产（可无限复活）" : "🕹️ 败家中"} · 接管 {activeRun.codename}
              <span className="mt-1 block text-stone-500">
                ♻️ {activeRun.role?.passiveName} · ⚡ {activeRun.role?.activeName}（冷却 {activeRun.role?.cooldown ?? 5} 轮）
              </span>
              <Link href="/" className="text-primary underline">去操作 →</Link>
            </p>
          </>
        ) : (
          <p className="text-sm text-stone-500">
            本赛季还没有运行中的 run。{" "}
            <Link href="/" className="text-primary font-bold underline">去领一张破产入场券</Link>。
          </p>
        )}
      </section>

      {/* ④ 持仓与公司 */}
      <section className="card">
        <h2 className="font-black mb-3">💼 持仓 & 压舱物</h2>

        <p className="text-xs font-bold text-stone-500 mb-1.5">正股（可接盘/可抛）</p>
        {holdingRows.length === 0 && <p className="text-sm text-stone-400 mb-3">没有正股持仓</p>}
        {holdingRows.length > 0 && (
          <div className="space-y-2 mb-3">
            {holdingRows.map((r) => (
              <Link key={r.companyId} href={`/company/${r.companyId}`} className="flex items-center gap-2 py-0.5 hover:opacity-80">
                <CompanyBadge name={r.name} sector={r.sector} size={26} />
                <div className="text-sm font-bold flex-1 min-w-0">
                  <p className="truncate">{r.name}</p>
                  <p className="text-[10px] text-stone-400 font-normal">成本 {r.avgCost.toFixed(2)} · {r.shares.toFixed(2)} 股</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold">¥{fmtMoney(r.value)}</p>
                  <p className={`text-[11px] font-black ${r.pnl >= 0 ? "text-up" : "text-down"}`}>
                    {r.pnl >= 0 ? "浮盈 +" : "浮亏 -"}¥{fmtMoney(Math.abs(r.pnl))}
                    <span className="opacity-80"> ({r.pnl >= 0 ? "+" : ""}{(r.pnlPct * 100).toFixed(1)}%)</span>
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}

        {activeRun && activeRun.lockedStocks.length > 0 && (
          <>
            <p className="text-xs font-bold text-stone-500 mb-1.5">🔒 锁定股权（搬不走的包袱）</p>
            <div className="space-y-1.5 mb-3">
              {activeRun.lockedStocks.map((l, i) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span className="text-stone-600">{l.name}</span>
                  <span className="font-bold">¥{fmtMoney(l.amount)}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {activeRun && activeRun.estates.length > 0 && (
          <>
            <p className="text-xs font-bold text-stone-500 mb-1.5">🏠 地产（有租金，别想靠它亏钱）</p>
            <div className="space-y-1.5">
              {activeRun.estates.map((e, i) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span className="text-stone-600">
                    {e.name}
                    {e.decorated && <span className="ml-1 text-[10px] text-amber-600">✨已装修</span>}
                  </span>
                  <span className="font-bold">¥{fmtMoney(e.value)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* ③ 操作流水 */}
      <section className="card">
        <h2 className="font-black mb-3">🧾 败家流水（最近 200 笔）</h2>
        {totalDrains.filter((d) => d.amount > 0 || d.faceGain > 0).length === 0 && (
          <p className="text-sm text-stone-400">还没有任何败家流水，快去烧钱吧！</p>
        )}
        <div className="space-y-1.5 max-h-96 overflow-y-auto">
          {totalDrains
            .filter((d) => d.amount > 0 || d.faceGain > 0)
            .map((d) => (
            <div key={d.id} className="flex items-center gap-2 text-sm py-1 border-b border-stone-50 last:border-0">
              <span className="w-5 text-center shrink-0">{DRAIN_ICON[d.causeTag] ?? "💧"}</span>
              <span className="font-bold shrink-0">{CAUSE_LABELS[d.causeTag] ?? d.causeTag}</span>
              {d.kind !== d.causeTag && d.causeTag === "INFLATION" && <span className="text-xs text-stone-400">通胀税</span>}
              <span className="text-xs text-stone-400 truncate">{d.run.ceo.codename}</span>
              <span className="ml-auto shrink-0">
                <span className="font-black text-up">-¥{fmtMoney(d.amount)}</span>
                {d.faceGain > 0 && <span className="text-xs text-stone-400 ml-1">排面+{d.faceGain.toFixed(0)}</span>}
              </span>
              <span className="text-[10px] text-stone-300 w-14 text-right shrink-0">{fmtTime(d.createdAt)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
