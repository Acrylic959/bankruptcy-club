"use client";

// 情报资讯板块的交互层：题材风向 / 利好利空筛选 / 折叠长列表。
// 数据全部由服务端页面算好后传入，这里只做展示与筛选，保证「股市」与「风口」两路新闻口径一致。

import { useMemo, useState } from "react";

export interface WindOutlookRow {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  newsTag: string;
  riskLabel: string;
  upRate: number; // 新闻修正后的升值概率
  baseUpRate: number; // 项目本身的升值概率（无新闻时）
  good: number;
  bad: number;
}

export interface MarketNewsRow {
  id: string;
  title: string;
  source: string;
  publishedAt: string;
  eventTypeId: string | null;
  eventLabel: string | null;
  eventIcon: string;
  eventColor: string;
  impacts: Array<{ companyId: string; name: string; dir: number; magnitude: number }>;
  windTags: string[]; // 同时命中的风口题材
  tone: "good" | "bad" | "neutral";
}

export interface WindNewsRow {
  title: string;
  source: string;
  tone: "good" | "bad" | "neutral";
}

type ToneFilter = "all" | "good" | "bad" | "neutral";

const TONE_LABEL: Record<"good" | "bad" | "neutral", string> = {
  good: "利好",
  bad: "利空",
  neutral: "中性",
};

/** 涨红跌绿（中国股市惯例，全局统一，禁止反转） */
const TONE_CLASS: Record<"good" | "bad" | "neutral", string> = {
  good: "text-up",
  bad: "text-down",
  neutral: "text-stone-400",
};

const TONE_CHIP: Record<"good" | "bad" | "neutral", string> = {
  good: "bg-up/10 text-up",
  bad: "bg-down/10 text-down",
  neutral: "bg-black/5 text-stone-500",
};

export default function NewsBoard({
  windNews,
  windNewsRound,
  windNewsMine,
  outlooks,
  marketNews,
  tickIndex,
}: {
  windNews: WindNewsRow[];
  windNewsRound: number;
  windNewsMine: boolean;
  outlooks: WindOutlookRow[];
  marketNews: MarketNewsRow[];
  tickIndex: number;
}) {
  const [filter, setFilter] = useState<ToneFilter>("all");
  const [showAll, setShowAll] = useState(false);

  const filtered = useMemo(
    () => (filter === "all" ? marketNews : marketNews.filter((n) => n.tone === filter)),
    [marketNews, filter]
  );
  const visible = showAll ? filtered : filtered.slice(0, 12);

  const counts = useMemo(() => {
    let good = 0;
    let bad = 0;
    for (const n of windNews) {
      if (n.tone === "good") good++;
      else if (n.tone === "bad") bad++;
    }
    return { good, bad };
  }, [windNews]);

  return (
    <div className="space-y-5">
      {/* ============ 风口情报（每轮刷新） ============ */}
      <section className="rounded-[28px] bg-white shadow-card p-6">
        <div className="flex items-center justify-between gap-2 mb-1">
          <p className="text-base font-black text-stone-800">
            🎯 风口情报
            <span className="text-xs font-bold text-stone-400 align-middle ml-2">
              {windNewsMine ? `你的第 ${windNewsRound} 轮` : `全局第 ${windNewsRound} 轮`}
            </span>
          </p>
          <span className="text-[11px] font-bold text-stone-400 shrink-0">
            利好 <b className={TONE_CLASS.good}>{counts.good}</b> · 利空 <b className={TONE_CLASS.bad}>{counts.bad}</b>
          </span>
        </div>
        <p className="text-[11px] text-applegray mb-3">
          {windNewsMine
            ? "每推一轮刷新一批。利好/利空会按题材直接改写风口项目的升值概率。"
            : "当前展示的是全局最近一批风口情报；开局后这里会切换成你本人本轮的情报。"}
        </p>

        {windNews.length === 0 ? (
          <p className="text-sm text-stone-400 py-4 text-center bg-stone-50 rounded-2xl">
            还没有抓到情报，推一轮「下一轮」就会刷新。
          </p>
        ) : (
          <ul className="divide-y divide-black/5">
            {windNews.map((n, i) => (
              <li key={i} className="py-2.5 flex items-start gap-2.5">
                <span
                  className={`shrink-0 text-[10px] font-black px-1.5 py-0.5 rounded mt-0.5 ${TONE_CHIP[n.tone]}`}
                >
                  {TONE_LABEL[n.tone]}
                </span>
                <span className="text-[13px] leading-snug text-stone-700 flex-1">{n.title}</span>
                <span className="text-[10px] text-stone-300 shrink-0 mt-1">{n.source}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ============ 题材风向标 ============ */}
      <section className="rounded-[28px] bg-white shadow-card p-6">
        <p className="text-base font-black text-stone-800 mb-1">🧭 题材风向标</p>
        <p className="text-[11px] text-applegray mb-4">
          本期在架风口项目 × 本轮新闻 → 实时升值概率（项目基准概率经新闻修正后的结果）
        </p>
        {outlooks.length === 0 ? (
          <p className="text-sm text-stone-400">本期风口尚未上架。</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {outlooks.map((o) => {
              const delta = o.upRate - o.baseUpRate;
              return (
                <div key={o.id} className="rounded-2xl border border-black/5 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-black truncate">
                        {o.emoji} {o.name}
                      </p>
                      <p className="text-[10px] text-stone-400 mt-0.5">题材：{o.newsTag}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-lg font-black leading-none">{(o.upRate * 100).toFixed(0)}%</p>
                      <p className="text-[10px] text-stone-400 mt-0.5">升值概率</p>
                    </div>
                  </div>
                  <p className="text-[11px] text-stone-500 mt-2 leading-snug">{o.blurb}</p>
                  <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${TONE_CHIP.good}`}>
                      利好 {o.good}
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${TONE_CHIP.bad}`}>
                      利空 {o.bad}
                    </span>
                    {Math.abs(delta) >= 1e-6 && (
                      <span className={`text-[10px] font-bold ${delta > 0 ? TONE_CLASS.good : TONE_CLASS.bad}`}>
                        新闻修正 {delta > 0 ? "+" : ""}
                        {(delta * 100).toFixed(0)}%
                      </span>
                    )}
                    <span className="text-[10px] text-stone-300 ml-auto">{o.riskLabel}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ============ 股市快讯 ============ */}
      <section className="rounded-[28px] bg-white shadow-card p-6">
        <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
          <p className="text-base font-black text-stone-800">
            📈 股市快讯
            <span className="text-xs font-bold text-stone-400 align-middle ml-2">市场 tick #{tickIndex}</span>
          </p>
          <div className="flex items-center gap-1">
            {(["all", "good", "bad", "neutral"] as ToneFilter[]).map((f) => (
              <button
                key={f}
                onClick={() => {
                  setFilter(f);
                  setShowAll(false);
                }}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full transition ${
                  filter === f ? "bg-stone-900 text-white" : "bg-black/5 text-stone-500 hover:bg-black/10"
                }`}
              >
                {f === "all" ? "全部" : TONE_LABEL[f]}
              </button>
            ))}
          </div>
        </div>

        {marketNews.length === 0 ? (
          <p className="text-sm text-stone-400 py-4 text-center bg-stone-50 rounded-2xl">
            暂时没有快讯，下一次市场 tick 会自动抓取。
          </p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-stone-400 py-4 text-center bg-stone-50 rounded-2xl">该筛选下没有快讯。</p>
        ) : (
          <ul className="divide-y divide-black/5">
            {visible.map((n) => (
              <li key={n.id} className="py-3">
                <div className="flex items-start gap-2.5">
                  <span
                    className="shrink-0 text-[10px] font-black px-1.5 py-0.5 rounded mt-0.5"
                    style={{ background: `${n.eventColor}1A`, color: n.eventColor }}
                  >
                    {n.eventIcon} {n.eventLabel ?? "快讯"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] leading-snug text-stone-800">{n.title}</p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-[10px] text-stone-300">{n.source}</span>
                      {n.impacts.length > 0 && (
                        <span className="flex items-center gap-1 flex-wrap">
                          {n.impacts.slice(0, 4).map((imp) => (
                            <span
                              key={imp.companyId}
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                imp.dir > 0 ? TONE_CHIP.good : TONE_CHIP.bad
                              }`}
                            >
                              {imp.name} {imp.dir > 0 ? "+" : "−"}
                              {(imp.magnitude * 100).toFixed(1)}%
                            </span>
                          ))}
                          {n.impacts.length > 4 && (
                            <span className="text-[10px] text-stone-300">等 {n.impacts.length} 家</span>
                          )}
                        </span>
                      )}
                      {n.windTags.length > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary-soft text-primary">
                          🎯 联动风口：{n.windTags.join(" / ")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        {filtered.length > 12 && (
          <button
            onClick={() => setShowAll((v) => !v)}
            className="w-full mt-3 text-[12px] font-bold text-stone-500 hover:text-stone-900 py-2 rounded-xl bg-black/5 hover:bg-black/10 transition"
          >
            {showAll ? "收起" : `展开全部 ${filtered.length} 条`}
          </button>
        )}
      </section>
    </div>
  );
}
