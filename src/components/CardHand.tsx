"use client";

// 今日事件卡 · 每日「3选1」v2（抽后发动技能）：
// 每轮点「下一轮」发 3 张背面朝上的事件卡 → 点选一张「翻开」（此刻才揭晓内容，不结算）；
// 翻开后玩家决定是否发动技能（马老师撕好运重抽 / 一鸣算法推荐 ×1.2），最后「确认生效」才真实结算；
// 结算那张后，其余 2 张自动作废。点下一轮则自动换新一批 3 张。
// 卡背一律不透内容：能否看到好坏，取决于你翻开那一刻。

import { useCallback, useEffect, useState } from "react";
import { showToast } from "./ToastHost";

interface HandCard {
  id: string;
  type: "DOOM" | "LUCK";
  templateId: string;
  title: string;
  text: string;
  revealed: boolean;
  resolved: boolean;
  offshoreFrozenUntil: number | null;
  rerolled: boolean;
  issuedRound: number;
  voided: boolean;
  // 一鸣「算法预判」：翻开前服务端给的方向提示（down=预判风险 / up=预判利好），约八成看准、偶有看走眼
  hint?: "down" | "up";
}

interface ResolvedCard {
  id: string;
  type: string;
  title: string;
  text: string;
  resolvedAt: string;
  voided?: boolean;
  issuedRound?: number;
}

interface RevealResult {
  card: HandCard;
  phase: "revealed" | "settled";
  desc: string[];
}

export default function CardHand({
  loggedIn,
  reloadKey = 0,
  onMutated,
}: {
  loggedIn: boolean;
  /** 父级每成功推进一轮会 +1，强制本组件重新拉取手牌（修复「点下一轮事件卡不出现」） */
  reloadKey?: number;
  /** 结算会改动资产，通知父级轻量刷新（替代 router.refresh 的整页 RSC 重跑） */
  onMutated?: () => void;
}) {
  const [hand, setHand] = useState<HandCard[]>([]);
  const [resolved, setResolved] = useState<ResolvedCard[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  // 一鸣在场 → 服务端会对每张背卡返回 hint（算法预判）
  const [canPreview, setCanPreview] = useState(false);
  // 已翻开但未结算的卡（抽后发动技能的决策窗口）
  const [reveal, setReveal] = useState<RevealResult | null>(null);
  // 结算结果展示（确认生效瞬间）
  const [outcome, setOutcome] = useState<{ card: HandCard; desc: string[] } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/run/cards", { cache: "no-store" });
      const json = await res.json();
      const h: HandCard[] = json.hand ?? [];
      setHand(h);
      setResolved(json.resolved ?? []);
      setRoundIndex(json.roundIndex ?? 0);
      setCanPreview(!!json.preview);
      window.dispatchEvent(new Event("pcf:refresh-summary"));
      // 已翻开的卡（服务端视角）在刷新后恢复决策窗口
      const opened = h.find((c) => c.revealed && !c.resolved);
      setReveal((prev) => {
        if (opened) {
          return {
            card: opened,
            phase: "revealed",
            desc: prev?.phase === "revealed" && prev.card.id === opened.id ? prev.desc : [],
          };
        }
        return null;
      });
      if (h.length > 0) setOutcome(null);
    } catch {
      /* 忽略 */
    }
  }, []);

  useEffect(() => {
    if (loggedIn) load();
  }, [loggedIn, load, reloadKey]);

  const post = async (url: string, body: Record<string, unknown>) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    return json;
  };

  // 翻开（不结算）：揭晓内容，进入「发动技能 → 确认生效」决策窗口
  const doReveal = async (c: HandCard) => {
    if (busy || reveal || outcome) return;
    setBusy(true);
    try {
      const json = await post("/api/run/flip", { cardId: c.id });
      const r = json.result as RevealResult;
      setReveal(r);
      showToast(`🃏 翻开了「${r.card.title}」，确认后结算生效`, "info");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "翻开失败", "bad");
    } finally {
      setBusy(false);
    }
  };

  // 确认生效：真实结算（boost=发动算法推荐）
  const doSettle = async (boost: boolean) => {
    if (busy || !reveal) return;
    setBusy(true);
    try {
      const json = await post("/api/run/flip", { cardId: reveal.card.id, confirm: true, boost });
      const r = json.result as RevealResult;
      showToast(`✔️「${r.card.title}」已生效`, "good");
      setOutcome({ card: r.card, desc: r.desc ?? [] });
      setReveal(null);
      setTimeout(() => {
        load();
        onMutated?.();
      }, 250);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "生效失败", "bad");
    } finally {
      setBusy(false);
    }
  };

  // 撕卡换厄运等旧 v2 技能（REROLL/OFFSHORE/CARD_PREVIEW）已随方向5 下线，本页只保留「翻开→确认生效」。

  const hasActiveDeal = hand.length >= 2; // 当天发了 3 张待选
  const latestResolved = resolved[0];

  return (
    <div>
      {/* 头部 */}
      <div className="flex items-center justify-between mb-1">
        <p className="text-sm font-black text-stone-700">🃏 今日经营事件 · 每日 3 选 1</p>
        {roundIndex > 0 && <span className="text-xs text-stone-400 font-semibold">第 {roundIndex} 轮</span>}
      </div>
      <p className="text-[11px] text-stone-400 mb-2">可能利好/冲击你的公司经营、持股或现金；舆情事件还会影响公司下一轮营收。</p>

      {outcome && (
        <div className="mb-3 animate-flip-in">
          <div className="rounded-2xl overflow-hidden border border-stone-200 shadow-card">
            <div className={`px-4 py-3 text-white ${outcome.card.type === "LUCK" ? "bg-amber-500" : "bg-red-500"}`}>
              <p className="font-black text-sm">
                {outcome.card.type === "LUCK" ? "📈 利好" : "📉 风险"} {outcome.card.title} · 已生效
              </p>
            </div>
            <div className="p-4 bg-white">
              <p className="text-sm text-stone-600">{outcome.card.text}</p>
              {outcome.desc.length > 0 && (
                <div className="mt-2 space-y-0.5">
                  {outcome.desc.map((d, i) => (
                    <p key={i} className="text-xs font-bold text-stone-500">· {d}</p>
                  ))}
                </div>
              )}
              {hand.length === 0 && (
                <p className="text-[11px] text-stone-400 mt-2">本日其余 2 张未选卡已作废。点「下一轮」进入新一天、抽新一批 3 选 1。</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 已翻开未结算：决策窗口（发动技能 / 确认生效） */}
      {reveal && !outcome ? (
        <div className="mb-3 rounded-2xl overflow-hidden border-2 border-primary/40 shadow-card animate-float-in">
          <div className={`px-4 py-2.5 text-white ${reveal.card.type === "LUCK" ? "bg-amber-500" : "bg-red-500"}`}>
            <p className="font-black text-sm">
              {reveal.card.type === "LUCK" ? "📈 利好" : "📉 风险"} {reveal.card.title} · 已翻开（尚未生效）
            </p>
          </div>
          <div className="p-4 bg-white">
            <p className="text-sm text-stone-600">{reveal.card.text}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn-primary !px-4 !py-1.5 text-xs" disabled={busy} onClick={() => doSettle(false)}>
                ✓ 确认生效
              </button>
            </div>
            <p className="text-[10px] text-stone-400 mt-2">
              这会真实作用于你的公司经营、持股或现金流。确认后立即结算生效。
            </p>
          </div>
        </div>
      ) : null}

      {/* 待选 3 张（精美卡背，翻开前一律不露内容） */}
      {hasActiveDeal && !reveal && !outcome ? (
        <>
          {canPreview && (
            <p className="mb-2 rounded-xl bg-indigo-50 border border-indigo-100 px-3 py-1.5 text-[11px] font-bold text-indigo-700">
              🔮 算法预判生效中：三张卡的角标给出方向预测（约八成看准，偶尔看走眼）。预测「看多 📈」的利好更值得翻，避开「看空 📉」。
            </p>
          )}
          <div className="grid grid-cols-3 gap-2.5">
            {hand.map((c, i) => (
              <button
                key={c.id}
                onClick={() => doReveal(c)}
                disabled={busy}
                aria-label={`翻开第 ${i + 1} 张今日事件卡`}
                className="text-left transition aspect-[3/4] rounded-2xl overflow-hidden border-2 border-stone-300/60 hover:border-primary/60 shadow-card relative"
              >
                {/* 精致卡背：翻开前隐藏一切内容（包括牌型——抽了才知道好坏） */}
                <div className="relative h-full w-full bg-[radial-gradient(circle_at_30%_25%,#3b3a63,#1b1a33_60%,#0d0c20)] flex flex-col items-center justify-center overflow-hidden">
                  {/* 四角花押 */}
                  <span className="absolute top-1 left-1.5 text-[8px] text-amber-300/50 font-black">♠</span>
                  <span className="absolute top-1 right-1.5 text-[8px] text-amber-300/50 font-black">♥</span>
                  <span className="absolute bottom-1 left-1.5 text-[8px] text-amber-300/50 font-black">♦</span>
                  <span className="absolute bottom-1 right-1.5 text-[8px] text-amber-300/50 font-black">♣</span>
                  {/* 内框 */}
                  <div className="absolute inset-1.5 rounded-xl border border-amber-300/20" />
                  {/* 一鸣「算法预判」角标：预判该卡方向（约八成看准） */}
                  {c.hint && (
                    <span
                      className={`absolute top-2 inset-x-0 mx-auto w-fit px-2 py-0.5 rounded-full text-[9px] font-black tracking-wide ${
                        c.hint === "down" ? "bg-red-500/80 text-white" : "bg-emerald-500/80 text-white"
                      }`}
                    >
                      🔮 预判{c.hint === "down" ? "看空 📉" : "看多 📈"}
                    </span>
                  )}
                  {/* 中央印章 */}
                  <div className="flex flex-col items-center justify-center">
                    <span className="text-2xl drop-shadow">{i + 1}</span>
                    <span className="mt-1 text-[15px] font-black tracking-[0.2em] text-amber-200/80">? · ?</span>
                    <span className="mt-1 text-[7px] font-bold tracking-[0.3em] text-white/40">大厂风云</span>
                  </div>
                  <span className="absolute bottom-2 text-[8px] tracking-widest text-white/30 font-bold">背面朝上 · 勿看</span>
                  {/* 命运卡背纹 */}
                  <span className="absolute -bottom-3 -right-3 text-4xl text-white/5">💸</span>
                  <span className="absolute -top-3 -left-3 text-4xl text-white/5">💸</span>
                </div>
              </button>
            ))}
          </div>

          <p className="text-[11px] text-stone-400 mt-2">
            点一张翻开（此刻才揭晓内容）→ 确认后结算生效。事件会真实作用到公司/持股/现金。
          </p>
        </>
      ) : (
        !reveal && !outcome && (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white/60 p-4 text-center text-sm text-stone-400">
            {resolved.length === 0 ? (
              <p>开局吧，点下方「下一轮」进入第一天并抽今日 3 选 1。</p>
            ) : (
              <p>今日事件卡已生效。点「下一轮」进入下一天，抽新一轮 3 选 1。</p>
            )}
          </div>
        )
      )}

      {/* 已翻开历史 */}
      {latestResolved && (
        <div className="mt-3 space-y-1.5">
          <p className="text-[11px] font-bold text-stone-400">近期翻开的卡</p>
          {resolved.slice(0, 4).map((c) => (
            <div key={c.id} className="flex items-center gap-2 text-xs text-stone-400">
              <span>{c.type === "LUCK" ? "📈" : "📉"}</span>
              <span className="line-through">{c.title}</span>
              {c.voided && <span className="text-[10px] text-stone-300">作废</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
