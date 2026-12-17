"use client";

// 新闻卡片：拟物"号外"感 + 上下文操作按钮（≤4 个，全程无键盘输入）
// 按钮状态机：
//   未持股        → 买入 / 贷款（现金不足时）
//   持股          → 加仓 / 减仓 / 清仓
//   持股且负债>70% → 加仓 / 减仓 / 清仓 / 还款

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EVENT_TYPES, EventTypeId } from "@/config/tuning";
import CompanyBadge from "./CompanyBadge";
import { fmtAgo } from "@/lib/format";
import { BUY_PRESETS, SELL_PRESETS } from "@/config/tuning";
import { showToast } from "./ToastHost";

export interface NewsCardData {
  id: string;
  title: string;
  source: string;
  publishedAt: string;
  eventTypeId: string | null;
  companies: Array<{ id: string; name: string; sector: string }>;
}

export interface PlayerContext {
  loggedIn: boolean;
  holdings: Record<string, number>; // companyId → shares
  debtRatioHigh: boolean; // 负债率 > 70%
  cash: number;
}

type Action = "buy" | "sell" | "clear" | "borrow" | "repay";

export default function NewsCard({
  news,
  ctx,
  onRequireLogin,
}: {
  news: NewsCardData;
  ctx: PlayerContext;
  onRequireLogin?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [activeCompany, setActiveCompany] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);

  const meta = news.eventTypeId ? EVENT_TYPES[news.eventTypeId as EventTypeId] : null;

  const buildButtons = (companyId: string): Array<{ key: Action; label: string; show: boolean }> => {
    const shares = ctx.holdings[companyId] ?? 0;
    const hasPosition = shares > 1e-6;
    const buttons: Array<{ key: Action; label: string; show: boolean }> = ([
      { key: "buy", label: "买入", show: true },
      { key: "sell", label: "减仓", show: hasPosition },
      { key: "clear", label: "清仓", show: hasPosition },
      { key: "borrow", label: "贷款", show: !hasPosition && ctx.cash < 1000 },
      { key: "repay", label: "还款", show: hasPosition && ctx.debtRatioHigh },
    ] as Array<{ key: Action; label: string; show: boolean }>).filter((b) => b.show);
    return buttons;
  };

  const doTrade = async (companyId: string, act: Action, pct?: number) => {
    if (!ctx.loggedIn) {
      onRequireLogin?.();
      return;
    }
    try {
      if (act === "buy" || act === "sell" || act === "clear") {
        const res = await fetch("/api/trade", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ companyId, action: act === "clear" ? "sell" : act, pct: act === "clear" ? 1 : pct }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        const r = json.result;
        showToast(
          `${r.type === "BUY" ? "买入" : "卖出"} ${r.companyName} ${r.shares.toFixed(2)} 股 @${r.price.toFixed(2)}`,
          r.type === "BUY" ? "info" : "good"
        );
      } else {
        // 贷款 / 还款：按档位取现金或负债的比例，MVP 用固定档位（现金 50% 对应还款）
        if (act === "borrow") {
          const amount = Math.min(ctx.cash * 2 + 100000, 1000000);
          const res = await fetch("/api/loan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "borrow", amount }),
          });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error);
          showToast(`借款成功，到账 ${amount.toLocaleString()} 游戏币`, "good");
        } else {
          const res = await fetch("/api/loan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "repay", amount: ctx.cash * 0.5 }),
          });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error);
          showToast("还款成功，先还利息后还本金", "good");
        }
      }
      setActiveCompany(null);
      setAction(null);
      startTransition(() => router.refresh());
    } catch (e) {
      showToast(e instanceof Error ? e.message : "操作失败", "bad");
    }
  };

  return (
    <article className="card !p-0 overflow-hidden">
      {/* 顶部彩条：按事件类型着色 */}
      <div className="h-1.5 w-full" style={{ backgroundColor: meta?.color ?? "#D6D3D1" }} />
      <div className="p-4">
        <div className="flex items-start gap-3">
          {meta && (
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0"
              style={{ backgroundColor: `${meta.color}1A` }}
            >
              {meta.icon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h3 className="font-bold leading-snug text-[15px]">{news.title}</h3>
            <div className="mt-1.5 flex items-center gap-2 text-xs text-stone-400">
              <span>{news.source}</span>
              <span>·</span>
              <span>{fmtAgo(news.publishedAt)}</span>
              {meta && (
                <span className="px-1.5 py-0.5 rounded-md font-bold" style={{ color: meta.color, backgroundColor: `${meta.color}1A` }}>
                  {meta.label}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 关联公司 chips */}
        {news.companies.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {news.companies.map((c) => {
              const shares = ctx.holdings[c.id] ?? 0;
              const active = activeCompany === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    if (activeCompany === c.id) {
                      setActiveCompany(null);
                      setAction(null);
                    } else {
                      setActiveCompany(c.id);
                      setAction(null);
                    }
                  }}
                  className={`flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full border transition text-sm font-bold ${
                    active ? "border-primary bg-primary-soft text-primary" : "border-stone-200 bg-stone-50 hover:border-stone-300"
                  }`}
                >
                  <CompanyBadge name={c.name} sector={c.sector} size={22} />
                  {c.name}
                  {shares > 1e-6 && <span className="text-[10px] text-mint">持仓</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* 上下文操作面板 */}
        {activeCompany && (() => {
          const company = news.companies.find((c) => c.id === activeCompany);
          // 防御：新闻列表刷新/公司被移除后，company 可能为空，避免 company.name 崩溃
          if (!company) {
            return (
              <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm font-bold text-amber-700 animate-float-in">
                ⚠️ 这家公司行情已刷新，点错了？重新点选试试。
                <button className="btn-ghost !px-2 !py-1 text-xs ml-2" onClick={() => { setActiveCompany(null); setAction(null); }}>
                  知道了
                </button>
              </div>
            );
          }
          const buttons = buildButtons(activeCompany);

          if (action) {
            // 档位选择 + 二次确认：买入=现金 10/20/30%，卖出/减仓=仓位的 %
            const presetList = action === "buy" ? BUY_PRESETS : SELL_PRESETS;
            const presets = presetList.map((p) => (p === 1 ? "全清" : `${p * 100}%`));
            const isRepayOrBorrow = action === "repay" || action === "borrow";
            return (
              <div className="mt-3 p-3 rounded-xl bg-primary-soft/60 border border-primary/20 animate-float-in">
                <p className="text-sm font-bold text-stone-600 mb-2">
                  {action === "buy" && `买入 ${company.name}，选档位：`}
                  {action === "sell" && `卖出 ${company.name}，选档位：`}
                  {action === "clear" && `确认清仓 ${company.name}？`}
                  {action === "borrow" && "确认贷款？日利率 0.5%（每 tick 计息）"}
                  {action === "repay" && "确认用现金 50% 还款（优先还利息）？"}
                </p>
                {!isRepayOrBorrow && action !== "clear" && (
                  <div className="flex gap-2 mb-2">
                    {presetList.map((p, i) => (
                      <button key={p} className="preset-btn text-sm" onClick={() => doTrade(activeCompany, action, p)}>
                        {presets[i]}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  {(isRepayOrBorrow || action === "clear") && (
                    <button
                      className="btn-primary flex-1 text-sm"
                      disabled={pending}
                      onClick={() => doTrade(activeCompany, action)}
                    >
                      确认
                    </button>
                  )}
                  <button
                    className="btn-ghost flex-1 text-sm"
                    onClick={() => {
                      setAction(null);
                      setActiveCompany(null);
                    }}
                  >
                    取消
                  </button>
                </div>
              </div>
            );
          }

          // ≤4 个上下文按钮
          return (
            <div className="mt-3 grid grid-cols-4 gap-2 animate-float-in">
              {buttons.slice(0, 4).map((b) => (
                <button
                  key={b.key}
                  className={`${b.key === "buy" ? "btn-primary" : b.key === "clear" ? "btn-secondary" : "btn-secondary"} text-sm !px-1 whitespace-nowrap`}
                  disabled={pending || !ctx.loggedIn}
                  onClick={() => setAction(b.key)}
                >
                  {b.label}
                </button>
              ))}
            </div>
          );
        })()}
      </div>
    </article>
  );
}
