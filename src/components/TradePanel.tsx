"use client";

// 公司页交易面板：买入/卖出档位 + 贷款/还款（无键盘输入，二次确认）
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BUY_PRESETS, SELL_PRESETS } from "@/config/tuning";
import { fmtMoney } from "@/lib/format";
import { showToast } from "./ToastHost";

export default function TradePanel({
  companyId,
  companyName,
  price,
  loggedIn,
  ownedShares,
  cash = 0,
  roundTraded = false,
  hasRun = false,
  roundIndex = 0,
  totalSharesCap,
}: {
  companyId: string;
  companyName: string;
  price: number;
  loggedIn: boolean;
  ownedShares: number;
  /** 当前可动用的现金（buy 档位按它算） */
  cash?: number;
  /** v2 回合制：这只股票本轮是否已买/卖过一次 */
  roundTraded?: boolean;
  hasRun?: boolean;
  roundIndex?: number;
  /** v6-D：该股参与控股股本模型时的总股本（股），>0 表示单玩家持仓受 100% 封顶 */
  totalSharesCap?: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<{ type: "buy" | "sell" | "borrow" | "repay"; pct?: number } | null>(null);

  const act = async (type: "buy" | "sell" | "borrow" | "repay", pct?: number) => {
    try {
      if (type === "buy" || type === "sell") {
        const res = await fetch("/api/trade", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ companyId, action: type, pct }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        const cappedHint = json.result.capped ? "（已达总股本上限，按剩余流通盘截断成交）" : "";
        showToast(`${type === "buy" ? "买入" : "卖出"} ${companyName} ${json.result.shares.toFixed(2)} 股${cappedHint}`, "good");
      } else {
        // 贷款按现金 2 倍需求粗略估计；还款用现金一半（真实额度服务端兜底）
        const res = await fetch("/api/loan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: type, amount: type === "borrow" ? 100000 : 50000 }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        showToast(type === "borrow" ? "借款 10 万到账 ✅" : "还款 5 万（先息后本）✅", "good");
      }
      setConfirming(null);
      startTransition(() => router.refresh());
    } catch (e) {
      showToast(e instanceof Error ? e.message : "操作失败", "bad");
    }
  };

  if (!loggedIn) {
    return (
      <div className="card text-center">
        <p className="text-sm text-stone-400 mb-3">登录后即可交易 {companyName}</p>
        <a href="/login" className="btn-primary inline-block text-sm">去登录</a>
      </div>
    );
  }

  const noCash = cash <= 0;
  const buyDisabled = roundTraded || noCash;

  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-black">🛒 交易台</h2>
        {hasRun && (
          <p className="text-[11px] font-bold text-stone-400">回合制 · 第 {roundIndex} 轮 · 每股每轮限交易 1 次</p>
        )}
      </div>

      {/* 本轮已交易过该股：醒目提示并锁住买卖 */}
      {roundTraded && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 text-[12px] font-bold leading-snug">
          ⏳ 本股本轮已交易，点首页「▶ 下一轮」后再来。
        </div>
      )}
      {/* 现金不足提示 */}
      {hasRun && noCash && !roundTraded && (
        <div className="rounded-xl bg-red-50 border border-red-100 text-red-600 px-3 py-2 text-[12px] font-bold leading-snug">
          💸 现金见底——先「卖出」持仓，或回经营主场「银行」借钱。
        </div>
      )}

      {/* 买入 */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <p className="text-sm font-bold text-stone-500">
            买入（用现金的 —%）<span className="ml-1 text-[11px] font-semibold text-stone-400">现金 ¥{fmtMoney(cash)}</span>
          </p>
        </div>
        {totalSharesCap != null && totalSharesCap > 0 && (
          <p className="text-[11px] font-semibold text-stone-400 mb-1.5 leading-snug">
            你的持仓 {(ownedShares ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} 股 / 总股本{" "}
            {totalSharesCap.toLocaleString()} 股 · 占 {(((ownedShares ?? 0) / totalSharesCap) * 100).toFixed(1)}%
            <span className="text-stone-300">（单个玩家买入以 100% 封顶，超出自动截断）</span>
          </p>
        )}
        <div className="flex gap-2">
          {BUY_PRESETS.map((p) => (
            <button
              key={p}
              className="preset-btn text-sm disabled:opacity-40"
              disabled={buyDisabled}
              title={
                roundTraded
                  ? "本股本轮已交易过，下一轮才能再操作"
                  : noCash
                    ? "现金不足，无法买入"
                    : `按市价用现金 ${p * 100}% 买入`
              }
              onClick={() => setConfirming({ type: "buy", pct: p })}
            >
              {p * 100}%
            </button>
          ))}
        </div>
      </div>

      {/* 卖出 */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <p className="text-sm font-bold text-stone-500">卖出（用仓位的 —%）</p>
          {ownedShares > 1e-6 ? (
            <span className="text-[11px] font-semibold text-stone-400">
              持仓 {ownedShares.toFixed(2)} 股 · 市值 ¥{fmtMoney(ownedShares * price)}
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-stone-400">暂无持仓可卖</span>
          )}
        </div>
        {ownedShares > 1e-6 ? (
          <div className="flex gap-2">
            {SELL_PRESETS.map((p) => (
              <button
                key={p}
                className="preset-btn text-sm disabled:opacity-40"
                disabled={roundTraded}
                title={roundTraded ? "本股本轮已交易过，下一轮才能再操作" : "确认后按市价卖出"}
                onClick={() => setConfirming({ type: "sell", pct: p })}
              >
                {p === 1 ? "全清" : `${p * 100}%`}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-stone-400 rounded-xl bg-stone-50 px-3 py-2.5">
            手里没有 {companyName} 的股票。想卖？先去首页「股市交易」挑一只接盘吧。
          </p>
        )}
      </div>

      {/* 贷款 / 还款：仅 v1 非回合制(未开局)浏览公司时的轻量兜底；run 玩家借款统一走经营主场「银行」(无上限抵押授信) */}
      {!hasRun ? (
        <div className="flex gap-2 pt-1">
          <button className="btn-secondary flex-1 text-sm" onClick={() => setConfirming({ type: "borrow" })}>
            借款 10 万（应急）
          </button>
          <button className="btn-secondary flex-1 text-sm" onClick={() => setConfirming({ type: "repay" })}>
            还款 5 万
          </button>
        </div>
      ) : (
        <a
          href="/"
          className="block text-center text-xs font-bold text-emerald-700 bg-emerald-50 rounded-xl px-3 py-2.5"
        >
          💰 需要资金？回经营主场「🏦 银行」抵押借款（无上限，抵押物越多借越多）
        </a>
      )}

      {/* 二次确认弹层 */}
      {confirming && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-end sm:items-center justify-center" onClick={() => setConfirming(null)}>
          <div className="bg-white rounded-card p-5 w-full sm:max-w-sm m-4 animate-float-in" onClick={(e) => e.stopPropagation()}>
            <p className="font-black mb-2">确认交易</p>
            <p className="text-sm text-stone-500 mb-4">
              {confirming.type === "buy" && `以市价 ${price.toFixed(2)} 买入 ${companyName}，动用现金的 ${(confirming.pct! * 100).toFixed(0)}%（含 0.1% 手续费）`}
              {confirming.type === "sell" && `卖出 ${companyName} 仓位的 ${(confirming.pct! * 100).toFixed(0)}%（到手扣 0.1% 手续费）`}
              {confirming.type === "borrow" && "借款 10 万游戏币，日利率 0.5%，每个 tick（6 小时）计息 0.125%"}
              {confirming.type === "repay" && "还款 5 万游戏币，优先偿还利息"}
            </p>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" disabled={pending} onClick={() => act(confirming.type, confirming.pct)}>
                确认
              </button>
              <button className="btn-ghost flex-1" onClick={() => setConfirming(null)}>
                再想想
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
