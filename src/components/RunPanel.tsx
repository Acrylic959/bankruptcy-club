"use client";

// 破产俱乐部面板 v2：开局选 CEO / run 状态 / 回合制「下一轮」/
// 风口投资(每3轮轮换·现金10%/20%/30%档) / 奢靡消费(每3轮换卡池·每轮限购·现金10%额度逐轮叠加) /
// 抵押借款(资产按抵押率折算授信) / 不动产拍卖抵押(下轮开锤·大概率升值)。
// 全部档位按钮，无键盘输入；操作后刷新 run 状态。

import { useCallback, useEffect, useState } from "react";
import { SPLURGE_QUOTA_PCT, SPLURGE_ROTATE_ROUNDS, WIND_ROTATE_ROUNDS, SPLURGE_PER_ROUND_LIMIT } from "@/config/tuning";
import { splurgeItemsForRotation, CeoSkillId } from "@/config/content";
import { fmtMoney } from "@/lib/format";
import type { RoundNewsItem } from "@/core/run";
import { showToast } from "./ToastHost";
import AnimatedNumber from "./AnimatedNumber";
import CardHand from "./CardHand";
import Hint from "./Hint";
import RoundSettleModal, { SettleResult } from "./RoundSettleModal";
import RoleCard from "./RoleCard";

interface PendingBox {
  amount: number;
  project: string;
  projectId?: string;
  emoji?: string;
  placedRound?: number;
}

interface RunEstateView {
  name: string;
  value: number;
  auction?: { pledge: number; startedRound: number };
}

interface RunData {
  id: string;
  ceoId: string;
  codename: string;
  skillId: CeoSkillId;
  // v4 方向5 角色三件套
  role?: {
    attrs: Array<{ key: string; value: number }>;
    passiveId?: string;
    passiveName: string;
    passiveDesc: string;
    activeId?: string;
    activeName: string;
    activeDesc: string;
    cooldown: number;
  };
  activeCdLeft?: number;
  cash: number;
  debt: number;
  accruedInterest: number;
  faceScore: number;
  burnTotal?: number; // v4 累计烧钱
  // v5 #6 曝光度正/负子项（净=faceScore；pos 正面峰 / neg 负面负担）
  exposure?: { pos: number; neg: number; lastNegEventRound: number };
  revivesUsed: number;
  netWorth: number;
  grossAssets: number;
  status: string;
  estates: RunEstateView[];
  pendingBoxes: PendingBox[];
  splurgeSlots: Array<{ itemId: string; usedAt: number; usedRound?: number }>;
  splurgeQuota: { available: number; roundIndex: number } | null;
  loanCapacity: {
    collateral: { cash: number; stocks: number; locked: number; estates: number; total: number; capacity: number; repaidBonus?: number };
    maxBorrow: number;
  };
  frozenCash: number; // 冻结中的借款（下轮解冻到账）
  borrowedThisRound: boolean; // 本轮是否已借过（每轮限借一次）
  totalRepaid: number; // 累计已还款（信用加分）
  roundNews: RoundNewsItem[]; // 本轮新闻（每轮刷新）
  roundIndex: number;
  bankruptPending?: boolean; // 资不抵债待判定：本轮结算完才知道死不死
  // v4 自营公司
  company?: {
    ceoId: string;
    name: string;
    emblem: string;
    tagline: string;
    valuation: number;
    revenue: number;
    roundIndex: number;
    sentiment: { tone: "pos" | "neg"; title: string; desc: string; roundIndex: number } | null;
    lines: Array<{
      id: string;
      name: string;
      sensitivity: string;
      lastRev: number;
      lv: number;
    }>;
  };
  // v4 银行·抵押锁定（非现金抵押物须覆盖负债）
  mortgageLock?: {
    nonCashNet: number;
    owed: number;
    shortfall: number;
    lockedNonCash: number;
    freeNonCash: number;
    active: boolean;
  };
  // v5 #7 控股上市公司（当前控股状态）
  controlled?: {
    companyId: string;
    companyName: string;
    sector: string;
    listed: boolean;
    totalShares: number;
    shares: number;
    pct: number;
    controlling: boolean;
    currentPrice: number;
  } | null;
  // v5 #8 待答董事会质询（奢靡触发后挂起）；无则 null
  pendingInquiry?: {
    itemId: string;
    itemName: string;
    emoji: string;
    price: number;
    faceGain: number;
    roundIndex: number;
    questions: Array<{ q: string; options: [string, string, string]; correct: number }>;
  } | null;
}

interface CeoData {
  id: string;
  codename: string;
  skillId: string;
  blurb: string;
  role?: {
    attrs: Array<{ key: string; value: number }>;
    passiveName: string;
    passiveDesc: string;
    activeName: string;
    activeDesc: string;
    cooldown: number;
  };
}

const amountTxt = (n: number): string => {
  if (n >= 1e8) return `${(n / 1e8).toFixed(n % 1e8 === 0 ? 0 : 1)}亿`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(n % 1e4 === 0 ? 0 : 0)}万`;
  return n.toLocaleString();
};

export default function RunPanel({ loggedIn }: { loggedIn: boolean }) {
  const [run, setRun] = useState<RunData | null>(null);
  const [ceos, setCeos] = useState<CeoData[]>([]);
  const [weekKey, setWeekKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pickedCeo, setPickedCeo] = useState<string | null>(null);
  // 「下一轮」推进成功数：传给 CardHand 强制其重新拉新手牌（修复事件卡不刷新）
  const [handEpoch, setHandEpoch] = useState(0);
  // 本轮结算报告（风口开奖/拍卖开锤等），非空时弹窗展示
  const [settle, setSettle] = useState<SettleResult | null>(null);
  // 破产复活：可选择「下一世」接管的 CEO（默认沿用当前这位）
  const [reviveCeo, setReviveCeo] = useState<string | null>(null);
  // v5 #8 董事会质询模态：触发后待答的题目（3 选 1）；非 null 时展示模态
  const [inquiry, setInquiry] = useState<{
    itemName: string;
    emoji: string;
    questions: Array<{ q: string; options: [string, string, string] }>;
  } | null>(null);
  // 质询答题选择：每题的选项下标（默认 -1 未选）
  const [inquiryAnswers, setInquiryAnswers] = useState<number[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/run", { cache: "no-store" });
      const json = await res.json();
      setCeos(json.ceos ?? []);
      setRun(json.run);
      setWeekKey(json.season?.weekKey ?? "");
      window.dispatchEvent(new Event("pcf:refresh-summary"));
    } catch {
      /* 忽略 */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (loggedIn) load();
    else setLoading(false);
  }, [loggedIn, load]);

  const act = async (fn: () => Promise<unknown>, okMsg: string, okType: "good" | "info" = "good") => {
    setBusy(true);
    try {
      await fn();
      if (okMsg) showToast(okMsg, okType);
      // 仅客户端轻量拉取最新 run（数据本就来自 /api/run，无需触发服务端整页 RSC 重跑）
      await load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "操作失败", "bad");
    } finally {
      setBusy(false);
    }
  };

  const post = (url: string, body: Record<string, unknown>) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(async (res) => {
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json;
    });

  // 「下一轮」专用：推进轮次后，把本轮自动发生的事件（拍卖开锤/风口开奖/流量变现…）
  // 弹窗给玩家看，并强制 CardHand 刷新发出来的新一批今日事件卡。
  const doNextRound = async () => {
    setBusy(true);
    try {
      const json = await post("/api/run/next", {});
      const res = json.result as SettleResult | undefined;
      const hasReport =
        !!res &&
        ((res.boxSettles?.length ?? 0) > 0 ||
          (res.auctions?.length ?? 0) > 0 ||
          (res.flowIncome ?? 0) > 0 ||
          (res.cardAutoSettles?.length ?? 0) > 0 ||
          (res.unfrozenCash ?? 0) > 0);
      setSettle(hasReport ? res : null);
      setHandEpoch((n) => n + 1); // 让 CardHand 重新拉新手牌
      await load(); // 客户端轻量刷新，替代整页 RSC 重跑
      if (!hasReport) {
        showToast(`进入第 ${(run?.roundIndex ?? 0) + 1} 轮 · 看命运发牌`, "info");
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : "操作失败", "bad");
    } finally {
      setBusy(false);
    }
  };

  // v5 #8 董事会质询：提交 3 选 1 答题，结算处罚 + 完成奢靡消费
  const submitInquiry = async () => {
    if (!inquiry || inquiryAnswers.length !== inquiry.questions.length || inquiryAnswers.some((a) => a < 0)) {
      showToast("请先答完全部题目", "bad");
      return;
    }
    setBusy(true);
    try {
      const json = await post("/api/run/splurge/inquiry", { answers: inquiryAnswers });
      const r = json.result as {
        correctCount: number;
        tierLabel: string;
        penalty: { sellPct: number; neg: number; face: number; stopDividendRounds: number };
        soldShares: Array<{ companyName: string; shares: number; proceeds: number }>;
        item: { name: string; emoji: string; price: number; faceGain: number };
        quotaLeft: number;
      };
      let msg = `🏛️ 董事会质询 · 答对 ${r.correctCount}/${inquiry.questions.length} · ${r.tierLabel}`;
      if (r.soldShares.length > 0) {
        const soldTxt = r.soldShares.map((s) => `${s.companyName} −${fmtMoney(s.proceeds)}`).join("、");
        msg += `\n[减持] ${soldTxt}`;
      }
      if (r.penalty.neg > 0) msg += `\n[负面值] +${r.penalty.neg}`;
      if (r.penalty.face > 0) msg += `\n[曝光度] −${r.penalty.face}`;
      if (r.penalty.stopDividendRounds > 0) msg += `\n[停分红] ${r.penalty.stopDividendRounds} 轮`;
      msg += `\n${r.item.emoji} ${r.item.name} · 排面 +${r.item.faceGain}`;
      setInquiry(null);
      setInquiryAnswers([]);
      showToast(msg, r.correctCount >= 2 ? "good" : "bad");
      await load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "操作失败", "bad");
    } finally {
      setBusy(false);
    }
  };

  if (!loggedIn || loading) return null;
  // ---------- 未开局：选 CEO ----------
  if (!run) {
    const picked = ceos.find((c) => c.id === pickedCeo);
    return (
      <section className="rounded-[28px] bg-white shadow-card p-6 sm:p-8">
        <h2 className="hero-title text-2xl mb-1">💼 大厂风云 · 开局</h2>
        <p className="text-sm text-applegray mb-5">
          赛季 {weekKey} · 选一位大佬接手 10 亿资产包。目标是<b>边烧钱边经营、撑到不破产</b>——烧钱冲榜，经营保命。
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
          {ceos.map((c) => (
            <button
              key={c.id}
              onClick={() => setPickedCeo(c.id)}
              className={`p-3 rounded-2xl border text-left transition ${
                pickedCeo === c.id ? "border-primary bg-primary-soft" : "border-stone-200 bg-white hover:border-stone-300"
              }`}
            >
              <p className="font-black text-sm">{c.codename}</p>
              <p className="text-[10px] text-applegray mt-0.5">
                {c.role ? `♻️${c.role.passiveName} ⚡${c.role.activeName}` : "选择大佬"}
              </p>
            </button>
          ))}
        </div>
        {picked && (
          <div className="text-sm bg-stone-50 rounded-2xl p-4 mb-5">
            <p className="font-bold">{picked.codename}：{picked.blurb}</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
              {picked.role?.attrs.map((a) => (
                <span key={a.key} className="font-semibold">
                  {a.key} <b className="text-stone-900">{a.value}</b>
                </span>
              ))}
            </div>
            <p className="mt-2 text-xs">
              <span className="font-black text-stone-800">♻️ 被动 · {picked.role?.passiveName}：</span>
              <span className="text-applegray">{picked.role?.passiveDesc}</span>
            </p>
            <p className="mt-1 text-xs">
              <span className="font-black text-stone-800">⚡ 主动 · {picked.role?.activeName}（冷却 {picked.role?.cooldown ?? 5} 轮）：</span>
              <span className="text-applegray">{picked.role?.activeDesc}</span>
            </p>
          </div>
        )}
        <button
          className="btn-primary w-full disabled:opacity-50"
          disabled={!pickedCeo || busy}
          onClick={() => act(() => post("/api/run/start", { ceoId: pickedCeo }), "资产包到账，开始经营！💼")}
        >
          接手 10 亿资产包
        </button>
      </section>
    );
  }

  // ---------- 破产：复活（可更换 CEO，次数不设上限） ----------
  if (run.status === "BANKRUPT") {
    const effective = reviveCeo ?? run.ceoId; // 未选则沿用上一世
    const pickedRevive = ceos.find((c) => c.id === effective);
    return (
      <section className="rounded-[28px] bg-white shadow-card p-6 sm:p-8">
        <div className="text-center">
          <p className="text-4xl mb-2">💥</p>
          <p className="hero-title text-2xl mb-1">{run.codename} 经营翻车了！</p>
          <p className="text-sm text-applegray mb-2">
            资不抵债 = 破产。本局成绩已按<b>破产前一轮</b>自动定格上榜（烧钱/排面在破产瞬间清零）；复活重开后新一局从零重新冲榜 · 本赛季已翻车 {run.revivesUsed} 次
          </p>
          <p className="text-sm text-applegray mb-5">每一次复活都重新生成 10 亿资产包——<b>也可以趁机换一位大佬接手</b>。</p>
        </div>

        {/* 下一世换谁 */}
        <p className="text-xs font-black text-stone-500 mb-2">👑 下一世接管谁（默认沿用 {run.codename}）</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
          {ceos.map((c) => (
            <button
              key={c.id}
              onClick={() => setReviveCeo(c.id)}
              className={`p-3 rounded-2xl border text-left transition ${
                effective === c.id ? "border-primary bg-primary-soft" : "border-stone-200 bg-white hover:border-stone-300"
              }`}
            >
              <p className="font-black text-sm">{c.codename}</p>
              <p className="text-[10px] text-applegray mt-0.5">
                {c.role ? `♻️${c.role.passiveName} ⚡${c.role.activeName}` : "接管"}
              </p>
            </button>
          ))}
        </div>
        {pickedRevive && (
          <div className="text-sm bg-stone-50 rounded-2xl p-4 mb-5">
            <p className="font-bold">
              {pickedRevive.codename}：{pickedRevive.blurb}
            </p>
            <p className="mt-1 text-xs">
              <span className="font-black text-stone-800">♻️ 被动 · {pickedRevive.role?.passiveName}：</span>
              <span className="text-applegray">{pickedRevive.role?.passiveDesc}</span>
            </p>
            <p className="mt-0.5 text-xs">
              <span className="font-black text-stone-800">⚡ 主动 · {pickedRevive.role?.activeName}（冷却 {pickedRevive.role?.cooldown ?? 5} 轮）</span>
            </p>
          </div>
        )}
        <button
          className="btn-primary w-full disabled:opacity-50"
          disabled={busy}
          onClick={() =>
            act(
              () => post("/api/run/revive", { ceoId: effective }),
              effective !== run.ceoId
                ? `转生成功！这一世由 ${pickedRevive?.codename} 重新经营 💼`
                : "复活成功，重开新挑战！💼"
            )
          }
        >
          ⚡ 以此身份复活重开（{pickedRevive?.codename ?? ""}）
        </button>
      </section>
    );
  }

  // ---------- 进行中：状态 + 排水口 ----------
  const rotationItems = splurgeItemsForRotation(run.roundIndex);
  const rotationIds = new Set(rotationItems.map((i) => i.id));
  const perRoundLimit = SPLURGE_PER_ROUND_LIMIT; // v4 方向5：旧 NOBLE_HIRE「多买件」已下线，统一每轮 1 件
  const boughtThisRound = run.splurgeSlots.filter((s) => (s.usedRound ?? -1) === run.roundIndex).length;
  const boughtItemIds = new Set(run.splurgeSlots.filter((s) => (s.usedRound ?? -1) === run.roundIndex).map((s) => s.itemId));
  const quota = run.splurgeQuota && run.splurgeQuota.roundIndex === run.roundIndex
    ? run.splurgeQuota.available
    : Math.max(0, run.cash * SPLURGE_QUOTA_PCT);
  const debtTotal = run.debt + run.accruedInterest;
  // 奢靡定价提示：旧 HYPE/FACE 双倍溢价已随方向5 下线，奢靡按标价
  const hypeMarkup = false;
  const faceTax = false;
  const effSplurgePrice = (p: number) => Math.round(p);
  const lc = run.loanCapacity;

  return (
    <section className="space-y-5">
      {/* 轮次操作区：主要「下一轮」按钮 */}
      <div className="rounded-[28px] bg-gradient-to-br from-stone-900 to-stone-800 text-white shadow-card p-6 sm:p-8 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs text-white/50 font-semibold tracking-wide">赛季 {weekKey}</p>
            <h2 className="hero-title text-2xl mt-0.5">
              {run.codename} <span className="text-base font-black text-white/60">第 {run.roundIndex} 轮</span>
            </h2>
            <p className="text-sm text-white/70 mt-1">
              {run.role ? `♻️ ${run.role.passiveName} · ⚡ ${run.role.activeName}` : "角色三件套"}
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-sm">
              <span className="font-black">净资产 ¥{fmtMoney(run.netWorth)}</span>
              <span className="text-white/70">
                曝光度 <AnimatedNumber value={run.faceScore} variant="int" className="font-bold text-amber-300" />
                {(run.exposure?.neg ?? 0) > 0 && (
                  <span className="text-xs font-bold text-red-400 ml-1" title="负面曝光：越高越容易随机触发负面事件">
                    ⚠ 负面 {(run.exposure?.neg ?? 0).toFixed(0)}
                  </span>
                )}
              </span>
              <span className="text-white/70">累计烧钱 ¥{fmtMoney(run.burnTotal ?? 0)}</span>
              <span className="text-white/70">负债 ¥{fmtMoney(debtTotal)}</span>
              <span className="text-white/50 text-xs">
                奢靡额度 ¥{fmtMoney(quota)} · 每轮 {perRoundLimit} 件
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-2 shrink-0">
            <button
              className="rounded-full bg-primary hover:opacity-90 text-white font-black text-lg px-8 py-3.5 active:scale-95 transition shadow-lg shadow-primary/30 disabled:opacity-50"
              disabled={busy}
              onClick={doNextRound}
            >
              ▶ 下一轮
            </button>
            <p className="text-[11px] text-white/50 text-center">一局没有收官：经营到破产，成绩按破产前一轮自动定格上榜</p>
          </div>
        </div>
      </div>

      {/* v4 方向5 角色三件套卡：属性 + 被动 + 主动技 */}
      {run.role && run.role.attrs && run.role.attrs.length > 0 && (
        <RoleCard
          codename={run.codename}
          role={run.role}
          cdLeft={run.activeCdLeft ?? 0}
          canAct={!busy}
        />
      )}

      {/* 资不抵债「待判定」预警：先结算后判定，本轮收支算完才知道死不死 */}
      {run.bankruptPending && (
        <div className="rounded-[24px] bg-red-50 border border-red-200 p-4 flex items-start gap-3">
          <span className="text-xl shrink-0">⚠️</span>
          <div className="min-w-0">
            <p className="text-sm font-black text-red-700">已资不抵债 · 等待本轮结算后判定</p>
            <p className="text-[11px] text-red-600/80 mt-0.5 leading-relaxed">
              游戏采用「先结算、后判定破产」：推「下一轮」把本轮的风口开奖、租金、现金利息、排面变现、事件卡全部算完，
              <b>结算后仍然资不抵债才会破产清算</b>。如果一直不推轮，市场也会在 2 个 tick 后替你判定。
            </p>
          </div>
        </div>
      )}

      {/* v4 自营公司：营收开源 + 舆情风向 */}
      {run.company && run.company.lines && run.company.lines.length > 0 && (
        <div className="rounded-[28px] bg-white shadow-card p-6">
          <div className="flex items-center justify-between mb-1">
            <p className="text-base font-black text-stone-800">
              {run.company.emblem} 我的公司 · <span className="text-primary">{run.company.name}</span>
            </p>
            <span className="text-[11px] font-bold text-stone-500">估值 ¥{fmtMoney(run.company.valuation)}</span>
          </div>
          <p className="text-[11px] text-stone-400 mb-3">业务线每轮为你赚取净营收（开源对冲烧钱）· 排面越高越招舆情</p>
          <div className="flex justify-end -mt-1 mb-2">
            <a href="/my/company" className="text-[11px] font-bold text-primary hover:underline">去经营公司（业务线 / 舆情）→</a>
          </div>
          {run.company.sentiment && (
            <div
              className={`mb-3 rounded-2xl px-3 py-2 text-xs font-semibold ${
                run.company.sentiment.tone === "pos" ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-600 border border-red-100"
              }`}
            >
              {run.company.sentiment.tone === "pos" ? "📈" : "📉"} {run.company.sentiment.title} — {run.company.sentiment.desc}
            </div>
          )}
          <div className="grid sm:grid-cols-3 gap-2">
            {run.company.lines.map((l) => (
              <div key={l.id} className="rounded-2xl bg-stone-50 px-3 py-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-stone-700 truncate">{l.name}</p>
                  <span className="text-[10px] font-bold text-stone-400">Lv.{l.lv}</span>
                </div>
                <p className="text-sm font-black text-up mt-0.5">+¥{fmtMoney(l.lastRev)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* v5 #7 控股上市公司：持 ≥51% 控股，每轮分红 + 联动股价 */}
      {run.controlled && run.controlled.totalShares > 0 && (
        <div className="rounded-[28px] bg-white shadow-card p-6">
          <div className="flex items-center justify-between mb-1">
            <p className="text-base font-black text-stone-800">
              🏛️ 控股 · <span className="text-primary">{run.controlled.companyName}</span>
              {!run.controlled.listed && <span className="ml-1 text-[10px] text-stone-400 align-middle">未上市龙头</span>}
            </p>
            <span className={`text-[11px] font-black px-2 py-0.5 rounded-full ${
              run.controlled.controlling ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-500"
            }`}>
              {run.controlled.controlling ? "控股中" : "已跌破 51%"}
            </span>
          </div>
          <p className="text-[11px] text-stone-400 mb-3">
            持 {fmtMoney(run.controlled.shares).replace("万", "")} 股 · 占 {(run.controlled.pct * 100).toFixed(0)}% · 现价 ¥{fmtMoney(run.controlled.currentPrice)}
            <span className="text-stone-300"> · {run.controlled.controlling ? "每轮按控股市值分红；经营好则股价上涨分红更多" : "停分红 + 市场看衰，尽快回补到 51%"}</span>
          </p>
          {!run.controlled.controlling && (
            <div className="rounded-2xl bg-red-50 border border-red-100 px-3 py-2 text-xs font-semibold text-red-600 mb-2">
              ⚠️ 你减持到 {(run.controlled.pct * 100).toFixed(0)}%，跌破 51% 控制线——分红已停，负面曝光飙升。
              <a href={`/company/${run.controlled.companyId}`} className="underline ml-1">回补控股权 →</a>
            </div>
          )}
          <div className="flex justify-end">
            <a href={`/company/${run.controlled.companyId}`} className="text-[11px] font-bold text-primary hover:underline">查看控股公司（行情 / 减持）→</a>
          </div>
        </div>
      )}

      {/* 今日事件卡：3选1（抽后发动技能） */}
      <div className="rounded-[28px] bg-white shadow-card p-6">
        <CardHand loggedIn={loggedIn} reloadKey={handEpoch} onMutated={() => void load()} />
      </div>

      {/* 今日大盘线索：瘦身为一条 /trade 入口 */}
      <a href="/trade" className="rounded-2xl bg-white shadow-card px-5 py-3.5 flex items-center justify-between gap-3 hover:shadow-cardhover transition">
        <p className="text-sm font-black text-stone-700">📈 看新闻接盘 / 抄底</p>
        <span className="text-sm font-bold text-primary whitespace-nowrap">进股市交易 →</span>
      </a>

      {/* 风口投资：摘要 + 去 /invest 下注（v5 #2 界面重构：完整下注 UI 移入投资页） */}
      <a href="/invest" className="rounded-2xl bg-white shadow-card px-5 py-3.5 flex items-center justify-between gap-3 hover:shadow-cardhover transition">
        <div className="min-w-0">
          <p className="text-sm font-black text-stone-700">🎯 风口投资 <span className="text-xs font-bold text-stone-400">第 {Math.floor(run.roundIndex / WIND_ROTATE_ROUNDS) + 1} 期</span></p>
          <p className="text-[11px] text-stone-400 mt-0.5 truncate">
            {run.pendingBoxes.length > 0
              ? `⏳ 待开奖：${run.pendingBoxes.map((b) => `${b.emoji ?? "🎯"}${b.project}`).join("、")}`
              : "押对风口暴富、押错血本无归"}
          </p>
        </div>
        <span className="text-sm font-bold text-primary whitespace-nowrap">去下注 →</span>
      </a>

      {/* 奢靡消费 v2：每 3 轮换卡池 + 每轮限购 + 现金 10% 额度逐轮叠加 */}
      <div className="rounded-[28px] bg-white shadow-card p-6">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
          <p className="text-base font-black text-stone-800">
            🛍️ 奢靡消费
            <Hint tip="每 3 轮换一批货架；每轮限购 1 件。买下的排面有随机「副作用」，可能会返现或再扣。"
              className="ml-1.5 align-middle text-stone-300" />
            <span className="text-xs font-bold text-stone-400 align-middle ml-1">第 {Math.floor(run.roundIndex / SPLURGE_ROTATE_ROUNDS) + 1} 期</span>
          </p>
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-stone-500">
            额度 <span className="text-red-500">¥{fmtMoney(quota)}</span>
            <Hint tip={`每轮自动新增「现金 × ${(SPLURGE_QUOTA_PCT * 100).toFixed(0)}%」的额度，未花完逐轮叠加结转，最多累计 5 轮的现金额度。`}
              className="text-stone-300" />
            · 已买 {boughtThisRound}/{perRoundLimit} 件
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {rotationItems.map((item) => {
            const price = effSplurgePrice(item.price);
            const bought = boughtItemIds.has(item.id) && boughtThisRound >= perRoundLimit;
            const overQuota = price > quota;
            const poor = price > run.cash;
            const disabled = busy || bought || overQuota || poor;
            return (
              <button
                key={item.id}
                className="rounded-2xl border border-stone-200 p-3.5 text-left transition hover:border-stone-300 disabled:opacity-40"
                disabled={disabled}
                title={
                  bought
                    ? "本轮件数已买满"
                    : overQuota
                      ? `超出本轮额度（剩 ¥${amountTxt(quota)}）`
                      : poor
                        ? `现金不足（需 ¥${amountTxt(price)}）`
                        : item.name
                }
                onClick={() => {
                  const roll = () =>
                    post("/api/run/splurge", { itemId: item.id }).then((json) => {
                      const r = json.result as {
                        inquiry?: boolean;
                        emoji?: string;
                        item?: string;
                        price?: number;
                        origPrice?: number;
                        faceGain?: number;
                        effectText?: string;
                        cashAdj?: number;
                        faceAdj?: number;
                        markupDouble?: boolean;
                        faceDouble?: boolean;
                        quotaLeft?: number;
                        questions?: Array<{ q: string; options: [string, string, string] }>;
                      };
                      // v5 #8 董事会质询：触发则弹出 3×3 答题模态（扣款结算挂起）
                      if (r.inquiry && r.questions) {
                        setInquiry({ itemName: r.item ?? item.name, emoji: r.emoji ?? item.emoji, questions: r.questions });
                        setInquiryAnswers(new Array(r.questions.length).fill(-1));
                        return;
                      }
                      let msg = `${r.emoji ?? item.emoji} ${r.item ?? item.name}`;
                      if (r.markupDouble) {
                        msg += `（📢 一掷千金：双倍买单 ¥${amountTxt(r.origPrice ?? item.price)} → ¥${amountTxt(r.price ?? price)}）`;
                      } else if (r.faceDouble && r.price && r.price > (r.origPrice ?? 0)) {
                        msg += `（😎 首席体验官：加付服务费 ¥${amountTxt(r.price)}，排面照翻倍）`;
                      }
                      msg += ` · 排面 +${r.faceGain ?? 0} · 额度余 ¥${amountTxt(r.quotaLeft ?? 0)}`;
                      if (r.effectText) msg += `\n[副作用] ${r.effectText}`;
                      if (r.cashAdj && r.cashAdj > 0) msg += `（返现 ¥${fmtMoney(r.cashAdj)}）`;
                      if (r.faceAdj && r.faceAdj > 0) msg += `（排面再 +${r.faceAdj}）`;
                      showToast(msg, (r.cashAdj ?? 0) > 0 ? "good" : "info");
                    });
                  return act(roll, "");
                }}
              >
                <span className="text-2xl">{item.emoji}</span>
                <p className="font-black text-[13px] leading-tight mt-1.5">{item.name}</p>
                <p className="text-[10px] text-applegray mt-1 leading-snug line-clamp-2">{item.blurb}</p>
                <div className="flex items-center justify-between mt-2">
                  <span className="text-[11px] text-amber-600 font-bold">排面 +{item.faceGain}</span>
                  <span className="text-right">
                    {(hypeMarkup && item.promo) || faceTax ? (
                      <span className="block">
                        <span className="text-[10px] text-stone-300 line-through mr-1">¥{amountTxt(item.price)}</span>
                        <span className="text-[11px] text-red-500 font-black">¥{amountTxt(price)}</span>
                      </span>
                    ) : (
                      <span className="text-[11px] text-stone-400">¥{amountTxt(item.price)}</span>
                    )}
                  </span>
                </div>
                {overQuota && (
                  <span className="mt-1.5 inline-block text-[9px] font-black rounded-full px-1.5 py-0.5 text-stone-400 bg-stone-100">
                    超出本轮额度
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 不动产拍卖：摘要 + 去 /estate 送拍（v5 #2 界面重构：完整拍卖 UI 移入资产页） */}
      <a href="/estate" className="rounded-2xl bg-white shadow-card px-5 py-3.5 flex items-center justify-between gap-3 hover:shadow-cardhover transition">
        <div className="min-w-0">
          <p className="text-sm font-black text-stone-700">🔨 拍卖行</p>
          <p className="text-[11px] text-stone-400 mt-0.5 truncate">
            {run.estates.length === 0
              ? "名下暂无不动产，去资产盘点购置一处"
              : run.estates.some((e) => e.auction)
                ? `⏳ ${run.estates.filter((e) => e.auction).length} 处拍卖中，下轮开锤`
                : `名下 ${run.estates.length} 处不动产，送拍拿抵押款`}
          </p>
        </div>
        <span className="text-sm font-bold text-primary whitespace-nowrap">去送拍 →</span>
      </a>

      {/* 银行：摘要 + 去 /bank 借款（v5 #2 界面重构：完整借还 UI 移入银行页） */}
      <a href="/bank" className="rounded-2xl bg-white shadow-card px-5 py-3.5 flex items-center justify-between gap-3 hover:shadow-cardhover transition">
        <div className="min-w-0">
          <p className="text-sm font-black text-stone-700">🏦 银行 <span className="text-xs font-bold text-stone-400">抵押授信</span></p>
          <p className="text-[11px] text-stone-400 mt-0.5 truncate">
            还可借 <b className="text-red-500">¥{fmtMoney(lc.maxBorrow)}</b>
            {debtTotal > 0 && <> · 已用 ¥{fmtMoney(debtTotal)}</>}
            {run.frozenCash > 0 && <> · 🔒 冻结 ¥{fmtMoney(run.frozenCash)}</>}
          </p>
        </div>
        <span className="text-sm font-bold text-primary whitespace-nowrap">去借款 →</span>
      </a>

      {/* 本轮结算弹窗：拍卖开锤 / 风口开奖 / 流量变现 等自动事件 */}
      {settle && <RoundSettleModal result={settle} onClose={() => setSettle(null)} />}

      {/* v5 #8 董事会质询模态：3×3 答题（扣款结算挂起，答完才结算） */}
      {inquiry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => { /* 遮罩点击不关闭，强制作答 */ }}>
          <div className="w-full max-w-md max-h-[86vh] overflow-y-auto rounded-[28px] bg-white shadow-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <p className="hero-title text-xl">🏛️ 董事会质询</p>
            <p className="text-sm text-applegray mt-1 mb-5">
              你买「{inquiry.itemName}」的大手笔惊动了董事会。答错会触发减持 / 负面值 / 停分红，答对越多罚得越轻。
            </p>
            <div className="space-y-5">
              {inquiry.questions.map((q, qi) => (
                <div key={qi}>
                  <p className="font-black text-sm text-stone-800 mb-2">
                    <span className="text-stone-400 mr-1">Q{qi + 1}.</span>{q.q}
                  </p>
                  <div className="space-y-1.5">
                    {q.options.map((opt, oi) => {
                      const sel = inquiryAnswers[qi] === oi;
                      return (
                        <button
                          key={oi}
                          onClick={() => setInquiryAnswers((prev) => {
                            const next = [...prev];
                            next[qi] = oi;
                            return next;
                          })}
                          className={`w-full text-left rounded-xl border px-3 py-2 text-[13px] transition ${
                            sel ? "border-primary bg-primary-soft font-bold" : "border-stone-200 hover:border-stone-300"
                          }`}
                        >
                          <span className="text-stone-400 mr-1.5">{["A", "B", "C"][oi]}.</span>
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <button
              className="btn-primary w-full mt-6 disabled:opacity-50"
              disabled={busy || inquiryAnswers.some((a) => a < 0)}
              onClick={submitInquiry}
            >
              提交答辩
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
