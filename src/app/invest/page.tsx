"use client";

// 投资 · 独立深化页（v5 #2 界面重构：风口下注移入本页，经营主场收窄为回合闭环）
// 完整风口玩法：本轮新闻(题材联动) + 本期在架项目 + 选中后现金百分比档位下注 + 在途投资。
// 数据复用 /api/run 的 windProjects + run.pendingBoxes/roundNews/cash，下注走 /api/run/box。
import { useCallback, useEffect, useState } from "react";
import BackBar from "@/components/BackBar";
import Hint from "@/components/Hint";
import { showToast } from "@/components/ToastHost";
import { WIND_PCT_TIERS, WIND_ROTATE_ROUNDS, WIND_EQUITY_BACK } from "@/config/tuning";
import { windNewsOutlook } from "@/core/run";
import type { RoundNewsItem } from "@/core/run";

const fmtMoney = (n: number): string => {
  const abs = Math.abs(n);
  if (abs >= 1e8) return `${(n / 1e8).toFixed(1)} 亿`;
  if (abs >= 1e4) return `${(n / 1e4).toFixed(0)} 万`;
  return n.toLocaleString();
};
const amountTxt = (n: number): string => (n >= 1e8 ? `${(n / 1e8).toFixed(1)} 亿` : n >= 1e4 ? `${(n / 1e4).toFixed(0)} 万` : `${n}`);

interface WindProject {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  newsTag: string;
  tiers: number[];
  zeroRate: number;
  returnMult: [number, number];
  riskLabel: string;
  jackpotRate?: number;
}
interface PendingBox {
  amount: number;
  placedRound: number;
  project: string;
  projectId?: string;
  emoji?: string;
}

export default function InvestPage() {
  const [windProjects, setWindProjects] = useState<WindProject[]>([]);
  const [pending, setPending] = useState<PendingBox[]>([]);
  const [roundNews, setRoundNews] = useState<RoundNewsItem[]>([]);
  const [phase, setPhase] = useState(1);
  const [roundIndex, setRoundIndex] = useState(0);
  const [cash, setCash] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/run", { cache: "no-store" });
      const j = await res.json();
      if (!res.ok || !j.run) { setError(j.error ?? "请先登录开局"); }
      else {
        setWindProjects(j.windProjects ?? []);
        setPending(j.run.pendingBoxes ?? []);
        setRoundNews(j.run.roundNews ?? []);
        setPhase(Math.floor((j.run.roundIndex ?? 0) / WIND_ROTATE_ROUNDS) + 1);
        setRoundIndex(j.run.roundIndex ?? 0);
        setCash(j.run.cash ?? 0);
      }
    } catch { setError("网络异常"); }
    finally { setReady(true); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const post = (url: string, body: Record<string, unknown>) =>
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(async (res) => {
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json;
    });

  if (!ready) return (
    <div className="max-w-3xl mx-auto space-y-4">
      <BackBar label="返回经营主场" backHref="/" />
      <div className="card p-10 text-center text-sm text-applegray">🎯 风口在架中……</div>
    </div>
  );

  if (error) return (
    <div className="max-w-3xl mx-auto space-y-4">
      <BackBar label="返回经营主场" backHref="/" />
      <div className="card p-8 text-center">
        <p className="text-5xl mb-3">🎯</p>
        <p className="font-black text-xl mb-2">{error.includes("登录") ? "请先登录" : "还没开局"}</p>
        <p className="text-sm text-applegray mb-5">去经营主场选 CEO 开局，再来这里下注风口。</p>
        <a href={error.includes("登录") ? "/login" : "/"} className="btn-primary">{error.includes("登录") ? "去登录 →" : "去开局 →"}</a>
      </div>
    </div>
  );

  const myTotal = pending.reduce((s, b) => s + b.amount, 0);
  const investedIdsThisRound = new Set(pending.filter((b) => (b.placedRound ?? -1) === roundIndex).map((b) => b.projectId));
  const wind = windProjects.find((p) => p.id === picked) ?? null;
  const windOutlook = wind ? windNewsOutlook(wind.newsTag, roundNews, wind.zeroRate) : null;

  const invest = async (pct: number) => {
    if (!wind) return;
    setBusy(true);
    try {
      const json = await post("/api/run/box", { projectId: wind.id, pct });
      const b = json.result as { project?: string; amount?: number; courage?: boolean; upRate?: number; equityBack?: number };
      let msg = `已投入风口「${b.project ?? wind.name}」¥${amountTxt(b.amount ?? 0)}，下轮开奖！`;
      if (typeof b.upRate === "number") msg += `\n📰 升值概率 ${(b.upRate * 100).toFixed(0)}%`;
      if (b.equityBack) msg += `\n🎫 必返项目股权 ¥${amountTxt(b.equityBack)}`;
      if (b.courage) msg += "\n⚡ 雷总·头铁接盘生效：回本/头奖上限 ×0.5（亏多一半）";
      showToast(msg, "info");
      await load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "操作失败", "bad");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <BackBar label="返回经营主场" backHref="/" />

      <section className="rounded-[28px] bg-gradient-to-br from-fuchsia-900 to-purple-900 text-white p-6">
        <p className="text-[11px] font-bold text-white/50 uppercase tracking-widest">投资 · 风口与盲盒</p>
        <h1 className="hero-title text-2xl mt-0.5">押风口，多数血本无归，偶尔巨额头奖</h1>
        <div className="flex flex-wrap gap-x-6 gap-y-2 mt-4 text-sm">
          <span>第 {phase} 期风口</span>
          <span>在架项目 <b className="text-amber-300">{windProjects.length}</b> 个</span>
          {myTotal > 0 && <span>在途投资 <b className="text-amber-300">¥{fmtMoney(myTotal)}</b></span>}
          <span>可用现金 ¥{fmtMoney(cash)}</span>
        </div>
      </section>

      {/* 在途投资 */}
      {pending.length > 0 && (
        <section className="rounded-[28px] bg-white shadow-card p-6">
          <p className="text-sm font-black text-stone-700 mb-2">💰 在途风口投资（下轮开奖）</p>
          <div className="space-y-2">
            {pending.map((b, i) => (
              <div key={i} className="flex items-center justify-between rounded-2xl bg-amber-50 p-3">
                <span className="font-bold text-sm">{b.emoji ?? "🎰"} {b.project}</span>
                <span className="font-black text-amber-700">¥{fmtMoney(b.amount)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 本轮新闻：每轮刷新，联动风口升值概率 */}
      <section className="rounded-[28px] bg-white shadow-card p-6">
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-sm font-black text-stone-700">
            📰 本轮新闻 · 第 {roundIndex} 轮
            <Hint tip="本轮新闻的利好/利空会按题材改写风口项目的升值概率；选中一个项目就能看到实时修正后的升值率。" className="ml-1 align-middle text-stone-300" />
          </p>
          <a href="/news" className="text-[11px] font-bold text-primary hover:underline shrink-0 whitespace-nowrap">情报资讯 →</a>
        </div>
        {roundNews.length === 0 ? (
          <p className="text-[11px] text-stone-400">本轮还没抓到新闻，推一轮就会刷新。</p>
        ) : (
          <ul className="space-y-1">
            {roundNews.slice(0, 5).map((n, i) => (
              <li key={i} className="text-[11px] leading-snug flex gap-1.5">
                <span className={`shrink-0 font-black ${n.tone === "good" ? "text-emerald-600" : n.tone === "bad" ? "text-red-500" : "text-stone-400"}`}>
                  {n.tone === "good" ? "利好" : n.tone === "bad" ? "利空" : "中性"}
                </span>
                <span className="text-stone-600">{n.title}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 在架风口列表（可选中） */}
      <section className="rounded-[28px] bg-white shadow-card p-6">
        <p className="text-base font-black text-stone-800 mb-2">🎯 本期在架风口（选中即可下注）</p>
        {windProjects.length === 0 ? (
          <p className="text-sm text-stone-400">本期风口尚未上架，稍后再看。</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {windProjects.map((p) => {
              const invested = investedIdsThisRound.has(p.id);
              const outlook = windNewsOutlook(p.newsTag, roundNews, p.zeroRate);
              return (
                <button
                  key={p.id}
                  onClick={() => setPicked(p.id)}
                  className={`rounded-2xl border p-3 text-left transition relative ${
                    picked === p.id ? "border-primary bg-primary-soft" : "border-stone-200 hover:border-stone-300"
                  } ${invested ? "opacity-60" : ""}`}
                >
                  <p className="font-black text-[13px]">{p.emoji} {p.name}</p>
                  <p className="text-[10px] text-applegray mt-1 line-clamp-2 leading-snug">{p.blurb}</p>
                  <p className="text-[10px] font-bold mt-1.5">
                    <span className="text-emerald-600">升值 {(outlook.upRate * 100).toFixed(0)}%</span>
                    <span className="text-stone-400"> · {p.newsTag}</span>
                    {outlook.good > 0 && <span className="text-emerald-600"> · 利好{outlook.good}</span>}
                    {outlook.bad > 0 && <span className="text-red-500"> · 利空{outlook.bad}</span>}
                  </p>
                  <span className="block text-[10px] font-bold text-stone-400 mt-1">起投 ¥{fmtMoney(Math.min(...p.tiers))} · 归零 {(p.zeroRate * 100).toFixed(0)}%</span>
                  {invested && (
                    <span className="absolute top-2 right-2 text-[9px] font-black text-stone-400 bg-stone-100 rounded-full px-1.5 py-0.5">本轮已投</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 选中项目：一句话 + 现金百分比档位下注 */}
      {wind && windOutlook && (
        <section className="rounded-[28px] bg-white shadow-card p-6 animate-float-in">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="font-black text-sm">{wind.emoji} {wind.name}</p>
            <span className="flex gap-1.5 text-[11px] font-semibold">
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">{wind.riskLabel}</span>
              {windOutlook.good > 0 && <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">利好×{windOutlook.good}</span>}
              {windOutlook.bad > 0 && <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-600">利空×{windOutlook.bad}</span>}
            </span>
          </div>
          <p className="text-[11px] text-applegray mt-1.5 leading-relaxed line-clamp-2">{wind.blurb}</p>

          <p className="text-xs font-black text-stone-700 mt-3 mb-2">
            投资（现金的 — %）· <span className="font-semibold text-stone-400">现金 ¥{fmtMoney(cash)}</span>
          </p>
          <div className="grid grid-cols-3 gap-2">
            {WIND_PCT_TIERS.map((pct) => {
              const amount = Math.max(1, Math.floor(cash * pct));
              const poor = amount > cash;
              const invested = investedIdsThisRound.has(wind.id);
              return (
                <button
                  key={pct}
                  className={`preset-btn !py-2.5 text-sm flex-col !gap-0 ${
                    poor ? "!border-red-300 !bg-red-50 !text-red-500 opacity-80 cursor-not-allowed" : invested ? "opacity-60" : ""
                  }`}
                  disabled={busy || poor || invested}
                  title={invested ? "本项目本轮已投过" : poor ? `现金不足：该档需 ¥${amountTxt(amount)}，现有现金 ¥${amountTxt(cash)}` : `投入现金 ${(pct * 100).toFixed(0)}% = ¥${amountTxt(amount)}，下轮开奖`}
                  onClick={() => invest(pct)}
                >
                  <span className={poor ? "line-through decoration-red-400" : ""}>{(pct * 100).toFixed(0)}% · ¥{amountTxt(amount)}</span>
                  {poor && <span className="text-[10px] font-black">现金不足</span>}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-stone-400 mt-2.5 leading-relaxed">
            无论输赢，都按投入额 {Math.round(WIND_EQUITY_BACK * 100)}% 返还「项目股权」计入锁定资产。下注后下一轮开奖。
          </p>
        </section>
      )}
    </div>
  );
}
