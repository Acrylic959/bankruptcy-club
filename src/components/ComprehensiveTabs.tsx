"use client";

// v4 综合榜页签：综合分 / 身价 / 烧钱 / 排面 / 负债（v5 #5）
// 综合分 = 三项各归一化 × 加权(身价40% 烧钱30% 排面30%)
// v6-E：破产 run（BANKRUPT/复活归档 IDLE）按「破产前一轮」boardSnapshotJson 定格入榜、整季保留。
import { useState } from "react";
import type { V4Board, V4Row } from "@/core/ranking";
import { fmtMoney } from "@/lib/format";

const MEDALS = ["🥇", "🥈", "🥉"];

type MetricKey = "comprehensive" | "netWorth" | "burn" | "face" | "debt";

/** 行尾状态标签：ACTIVE 实时波动 / FINISHED 旧收官遗留 / BANKRUPT·IDLE 破产定格 */
function statusTag(status: V4Row["status"]): string {
  if (status === "BANKRUPT") return " · 💥 破产定格";
  if (status === "IDLE") return " · 💥 破产定格";
  if (status === "FINISHED") return " · 🏁 已收官";
  return "";
}

function RankLine({ r, metric }: { r: V4Row; metric: MetricKey }) {
  return (
    <div className="flex items-center gap-3 py-2.5 px-1">
      <span className="w-8 text-center font-black text-stone-500">{MEDALS[r.rank - 1] ?? r.rank}</span>
      <div className="flex-1 min-w-0">
        <div className="font-bold truncate">
          {r.codename} <span className="text-xs text-stone-400">· {r.nickname}</span>
        </div>
        <div className="text-[11px] text-stone-400">第 {r.roundIndex} 轮{statusTag(r.status)}</div>
      </div>
      {metric === "netWorth" && <span className="font-black text-up">身价 {fmtMoney(r.netWorth)}</span>}
      {metric === "burn" && <span className="font-black text-primary">烧钱 {fmtMoney(r.burnTotal)}</span>}
      {metric === "face" && <span className="font-black text-primary">{r.faceScore.toFixed(0)} 曝光</span>}
      {metric === "comprehensive" && <span className="font-black text-down">{r.score.toFixed(2)}</span>}
      {metric === "debt" && (
        <span className="font-black text-down">
          负债 {fmtMoney(r.debtTotal)}
          {r.debtTotal > 0 && r.netWorth > 0 && <span className="text-[10px] font-bold opacity-70">（{((r.debtTotal / (r.debtTotal + r.netWorth)) * 100).toFixed(0)}%负债率）</span>}
        </span>
      )}
    </div>
  );
}

function ListCard({ title, hint, rows, metric }: { title: string; hint: string; rows: V4Row[]; metric: MetricKey }) {
  return (
    <div className="card">
      <div className="px-1 pt-2 pb-1 flex items-baseline gap-2">
        <span className="font-black text-stone-700">{title}</span>
        <span className="text-[11px] text-stone-400">{hint}</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-stone-400 text-center py-10">还没有上榜玩家，去开局经营吧</p>
      ) : (
        rows.map((r) => <RankLine key={r.runId ?? r.playerId} r={r} metric={metric} />)
      )}
    </div>
  );
}

export default function ComprehensiveTabs({ board }: { board: V4Board }) {
  const [tab, setTab] = useState<MetricKey>("comprehensive");
  const tabs: Array<{ key: MetricKey; label: string }> = [
    { key: "comprehensive", label: "🏆 综合分" },
    { key: "netWorth", label: "💰 身价榜" },
    { key: "burn", label: "🔥 烧钱榜" },
    { key: "face", label: "😎 曝光榜" },
    { key: "debt", label: "💸 负债榜" },
  ];

  return (
    <div className="max-w-xl mx-auto">
      <div className="flex flex-wrap gap-1.5 mb-4">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 rounded-full font-bold text-sm whitespace-nowrap transition ${
              tab === t.key ? "bg-primary text-white shadow-card" : "bg-white text-stone-500 shadow-card"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <p className="text-xs text-stone-400 mb-3 text-center">
        综合分 = 身价×40% + 烧钱×30% + 排面×30% · 一局没有收官：破产按「破产前一轮」定格，整季保留
      </p>

      {tab === "comprehensive" && (
        <ListCard title="综合分榜" hint="烧钱猛又活得久，才是真赢家" rows={board.comprehensive} metric="comprehensive" />
      )}
      {tab === "netWorth" && (
        <ListCard title="身价榜" hint="净资产越高越稳" rows={board.netWorth} metric="netWorth" />
      )}
      {tab === "burn" && (
        <ListCard title="烧钱榜" hint="累计消费/沉没支出" rows={board.burn} metric="burn" />
      )}
      {tab === "face" && (
        <ListCard title="曝光榜" hint="曝光度越高，烧钱越猛" rows={board.face} metric="face" />
      )}
      {tab === "debt" && (
        <ListCard title="负债榜" hint="本金+利息，比谁敢借" rows={board.debt} metric="debt" />
      )}
    </div>
  );
}
