"use client";

// 「下一轮」结算弹窗：把本轮自动发生的「风口开奖 / 地产收租 / 排面变现 /
// 现金日息 / 债务利息」一次性地以醒目的报告呈现，避免悄悄发生玩家毫不知情。
import { useEffect } from "react";

// —— 与 src/core/round.ts RoundResult 对齐（仅取展示所需子集）——
export interface BoxSettleView {
  project: string;
  returned: number;
  lost: number;
  zero: boolean;
  outcome: "zero" | "back" | "jackpot";
  equity?: number; // 无论输赢都返还的项目股权
}
export interface SettleResult {
  roundIndex: number;
  boxSettles: BoxSettleView[];
  rentIncome: number;
  cashInterest: number;
  idlePenalty: number;
  interestAccrued: number;
  netWorth: number;
  facePerk: { hit: boolean; amount: number; label: string } | null;
  /** 流量变现：排面达标后每轮的被动进账 */
  flowIncome?: number;
  /** 本轮开锤的拍卖结果 */
  auctions?: Array<{
    name: string;
    outcome: "sold" | "failed";
    finalValue: number;
    cashGain: number;
    newValue: number;
    feeDebt: number;
  }>;
  /** 新一轮奢靡额度 */
  splurgeQuota?: number;
  /** 推轮时上一轮未确认事件卡的自动生效结果（默认效果，不发动技能） */
  cardAutoSettles?: Array<{ title: string; type: "DOOM" | "LUCK"; desc: string[] }>;
  /** 本轮解冻到账的借款金额（上一轮借的钱冻结一轮后到账） */
  unfrozenCash?: number;
  /** v5 #6 曝光度正/负子项（负面过高随机负面事件展示） */
  exposure?: { negEvent: { title: string; desc: string; neg: number; face: number } | null } | null;
  /** v5 #7 控股上市公司本轮结算（分红 / 联动抬股价 / 跌破告警） */
  holding?: {
    companyId: string;
    companyName: string;
    pct: number;
    dividend: number;
    priceBoost: number;
    lostControl: boolean;
  } | null;
}

const fmt = (n: number): string => {
  const abs = Math.abs(n);
  if (abs >= 1e8) return `${(n / 1e8).toFixed(abs % 1e8 === 0 ? 0 : 1)} 亿`;
  if (abs >= 1e4) return `${(n / 1e4).toFixed(0)} 万`;
  return n.toFixed(0);
};

const signed = (n: number): string => (n > 0 ? `+¥${fmt(n)}` : n < 0 ? `-¥${fmt(-n)}` : "±0");

export default function RoundSettleModal({ result, onClose }: { result: SettleResult; onClose: () => void }) {
  const r = result;

  // 清单按「先发生在前的顺序」组装：风口开奖 → 现金日息 → 地产收租 → 排面 → 债务利息 → 躺平
  const rows: { icon: string; head: string; sub?: string; delta?: number; cls?: string; tag?: string }[] = [];

  if (r.boxSettles.length > 0) {
    for (const b of r.boxSettles) {
      const emoji = b.outcome === "jackpot" ? "💥" : b.outcome === "back" ? "🪙" : "🕳️";
      const head =
        b.outcome === "jackpot"
          ? `风口头奖！${b.project}`
          : b.outcome === "back"
            ? `风口回本 · ${b.project}`
            : `风口血本无归 · ${b.project}`;
      rows.push({
        icon: emoji,
        head,
        sub:
          b.outcome === "zero"
            ? "投进去的钱全没了"
            : b.outcome === "jackpot"
              ? "押中了，翻了好几倍"
              : "本金退了回来",
        delta: b.returned,
        cls: b.returned > 0 ? "text-emerald-600" : "text-red-600",
      });
      if (b.equity) {
        rows.push({
          icon: "🎫",
          head: `${b.project} · 返还项目股权`,
          sub: "风投圈的规矩：钱可以亏光，股权必须给你留一点",
          delta: b.equity,
          cls: "text-emerald-600",
        });
      }
    }
  }

  // 冻结借款解冻到账：上一轮借的钱现在可以花了
  if ((r.unfrozenCash ?? 0) > 0) {
    rows.push({
      icon: "🔒",
      head: "冻结借款解冻到账",
      sub: "上一轮借的钱过了风控冻结期，现在可以随便花了",
      delta: r.unfrozenCash,
      cls: "text-emerald-600",
    });
  }

  if (r.cashInterest > 0) {
    rows.push({
      icon: "🏦",
      head: "现金日息",
      sub: "躺着存钱也有利息进账",
      delta: r.cashInterest,
      cls: "text-emerald-600",
    });
  }

  if (r.rentIncome > 0) {
    rows.push({
      icon: "🏠",
      head: "地产租金进水",
      sub: "名下的物业每周给你摊派租金",
      delta: r.rentIncome,
      cls: "text-emerald-600",
    });
  }

  if (r.facePerk?.hit) {
    rows.push({
      icon: "😎",
      head: r.facePerk.label,
      sub: "曝光变现，把流量换成了现金",
      delta: r.facePerk.amount,
      cls: "text-emerald-600",
    });
  }

  // 流量变现：排面达标后的稳定被动进账
  if ((r.flowIncome ?? 0) > 0) {
    rows.push({
      icon: "📱",
      head: "流量变现",
      sub: "曝光大到自带流量，每天躺着接广告进账",
      delta: r.flowIncome,
      cls: "text-emerald-600",
    });
  }

  // v5 #7 控股上市公司：分红进水 / 联动抬股价 / 跌破告警
  if (r.holding) {
    if (r.holding.dividend > 0) {
      rows.push({
        icon: "🏛️",
        head: `控股分红 · ${r.holding.companyName}`,
        sub: `你仍控制 ${(r.holding.pct * 100).toFixed(0)}% 股权，上市公司每轮给你派息`,
        delta: r.holding.dividend,
        cls: "text-emerald-600",
      });
    }
    if (r.holding.priceBoost > 0) {
      rows.push({
        icon: "📈",
        head: `经营联动 · ${r.holding.companyName} 股价走强`,
        sub: "公司业务经营得好，资本市场给控股股东抬轿",
        delta: r.holding.priceBoost,
        cls: "text-emerald-600",
      });
    }
    if (r.holding.lostControl) {
      rows.push({
        icon: "📉",
        head: `失去控股 · ${r.holding.companyName}`,
        sub: `减持到 ${(r.holding.pct * 100).toFixed(0)}% 跌破 51%，分红停发、市场看衰`,
        delta: 0,
        cls: "text-red-600",
      });
    }
  }

  if (r.interestAccrued > 0) {
    rows.push({
      icon: "🧾",
      head: "债务利息计提",
      sub: "借来的钱，利息每轮都在吞你",
      delta: -r.interestAccrued,
      cls: "text-red-600",
    });
  }

  if (r.idlePenalty > 0) {
    rows.push({
      icon: "🛌",
      head: "躺平惩罚",
      sub: "太久没操作，被系统清算了一笔",
      delta: -r.idlePenalty,
      cls: "text-red-600",
    });
  }

  // v5 #6 负面过高触发的随机负面事件
  const negEv = r.exposure?.negEvent;
  if (negEv) {
    rows.push({
      icon: "⚠️",
      head: `负面曝光失控：${negEv.title}`,
      sub: `${negEv.desc}（负面曝光 +${negEv.neg}）`,
      delta: -negEv.face,
      cls: "text-red-600",
    });
  }

  // 关弹窗 + 点背景关闭
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/45 backdrop-blur-sm animate-fade-in" />
      <div
        className="relative w-full max-w-md rounded-[24px] bg-white shadow-card overflow-hidden animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 标题条 */}
        <div className="bg-gradient-to-br from-stone-900 to-stone-800 text-white px-5 py-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-white/50 tracking-widest uppercase">本轮结算 · 第 {r.roundIndex} 轮</p>
            <h3 className="hero-title text-lg leading-tight mt-0.5">📋 这一天发生了什么</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="关闭结算弹窗"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 font-bold transition"
          >
            ✕
          </button>
        </div>

        {/* 明细清单 */}
        <div className="px-5 py-3 max-h-[56vh] overflow-y-auto">
          {rows.length === 0 ? (
            <p className="text-sm text-stone-400 py-4 text-center">这轮风平浪静，什么也没发生。</p>
          ) : (
            <ul className="divide-y divide-black/5">
              {rows.map((row, i) => (
                <li key={i} className="py-2.5 flex items-center gap-3">
                  <span className="text-lg w-6 text-center shrink-0">{row.icon}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-stone-700 leading-snug">{row.head}</p>
                    {row.sub && <p className="text-[11px] text-stone-400 mt-0.5 leading-snug">{row.sub}</p>}
                  </div>
                  {typeof row.delta === "number" && row.delta !== 0 && (
                    <span className={`shrink-0 text-sm font-black ${row.cls ?? ""}`}>{signed(row.delta)}</span>
                  )}
                </li>
              ))}
            </ul>
          )}

          {/* 上一轮未确认的事件卡：进入下一轮自动生效（默认效果），不能靠拖延躲过 */}
          {(r.cardAutoSettles?.length ?? 0) > 0 && (
            <div className="mt-3 rounded-2xl border border-purple-200 bg-purple-50/70 p-3.5">
              <p className="text-xs font-black text-purple-700">
                📜 未确认的事件卡已自动生效
                <span className="font-semibold text-purple-400 ml-1.5">（拖延不躲事，按默认效果结算，未发动技能）</span>
              </p>
              <ul className="mt-2 space-y-2">
                {r.cardAutoSettles!.map((c, i) => (
                  <li key={i} className="text-[12px] leading-relaxed">
                    <span className={`font-black ${c.type === "DOOM" ? "text-red-600" : "text-emerald-600"}`}>
                      {c.type === "DOOM" ? "😈" : "🍀"} {c.title}
                    </span>
                    {c.desc.map((d, j) => (
                      <p key={j} className="text-stone-600 mt-0.5">{d}</p>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* 净资产脚注 */}
        <div className="px-5 py-3.5 border-t border-black/5 flex items-center justify-between bg-stone-50/80">
          <span className="text-xs font-semibold text-stone-400">结算后净资产</span>
          <span className="text-base font-black text-stone-800">¥{fmt(r.netWorth)}</span>
        </div>

        <div className="px-5 pb-4">
          <button onClick={onClose} className="btn-primary w-full !py-2.5 text-sm">
            知道了
          </button>
        </div>
      </div>
    </div>
  );
}
