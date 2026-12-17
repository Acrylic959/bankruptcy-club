"use client";

// 我的公司 · 独立深化页（设计 6.3 导航骨架）
// 自营公司是回合制营收开源的压舱物：多条业务线每轮产生净营收对冲烧钱。
// 本页给一家公司更完整的经营视角——业务线逐条明细(基准/成长/敏感度) + 舆情风向 +
// 被动/主动技能 + 现金流策略，经营主场 RunPanel 只留摘要卡 + 「去经营」入口。
// 数据复用 /api/run 的 run.company（RunState 已带全 CompanyState），不新增 API。
import { useCallback, useEffect, useState } from "react";
import BackBar from "@/components/BackBar";

const fmtMoney = (n: number): string => {
  const abs = Math.abs(n);
  if (abs >= 1e8) return `${(n / 1e8).toFixed(abs % 1e8 === 0 ? 0 : 1)} 亿`;
  if (abs >= 1e4) return `${(n / 1e4).toFixed(0)} 万`;
  return n.toLocaleString();
};

const SENSITIVITY_LABEL: Record<string, string> = { low: "低", mid: "中", high: "高" };

interface CompanyLine {
  id: string;
  name: string;
  baseRevPerRound: number;
  growthCoeff: number;
  sensitivity: string;
  lv: number;
  growth: number;
  lastRev: number;
}
interface Company {
  ceoId: string;
  name: string;
  emblem: string;
  tagline: string;
  brandTolerance: number;
  lines: CompanyLine[];
  valuation: number;
  revenue: number;
  sentiment: { tone: "pos" | "neg"; title: string; desc: string; roundIndex: number } | null;
}
interface Role {
  ceoId: string;
  attrs: { key: string; value: number }[];
  passiveName: string;
  passiveDesc: string;
  activeName: string;
  activeDesc: string;
}
interface RunData {
  status: string;
  company: Company | null;
  role: Role | null;
  cash: number;
  debt: number;
  roundIndex: number;
}

export default function MyCompanyPage() {
  const [data, setData] = useState<RunData | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/run", { cache: "no-store" });
      const j = await res.json();
      const r = j.run; // /api/run 返回 { run: RunState }
      if (!res.ok) { setError(j.error ?? "加载失败"); setData(null); }
      else if (!r) { setError(j.status === "NO_RUN" || !r ? "NO_RUN" : "加载失败"); setData(null); }
      else {
        setData({
          status: r.status,
          company: r.company ?? null,
          role: r.role ?? null,
          cash: r.cash ?? 0,
          debt: r.debt ?? 0,
          roundIndex: r.roundIndex ?? 0,
        });
      }
    } catch { setError("网络异常"); setData(null); }
    finally { setReady(true); }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (!ready) return (
    <div className="max-w-2xl mx-auto space-y-4">
      <BackBar label="返回经营主场" backHref="/" />
      <div className="card p-10 text-center text-sm text-applegray">🏢 公司经营读取中……</div>
    </div>
  );

  const noRun = error === "NO_RUN" || error === "请先登录";
  if (error) return (
    <div className="max-w-2xl mx-auto space-y-4">
      <BackBar label="返回经营主场" backHref="/" />
      <div className="card p-8 text-center">
        <p className="text-5xl mb-3">{error === "请先登录" ? "🔒" : "🏢"}</p>
        <p className="font-black text-xl mb-2">{error === "请先登录" ? "请先登录" : "还没接手公司"}</p>
        <p className="text-sm text-applegray mb-5 leading-relaxed">
          {error === "请先登录" ? "登录后到经营主场选一位 CEO 开局，即可接管一家自营公司。"
            : "去经营主场选位 CEO 开局，认领一家自营公司，再看看它的业务线与营收。"}
        </p>
        <a href={error === "请先登录" ? "/login" : "/"} className="btn-primary">{error === "请先登录" ? "去登录 →" : "去开局 →"}</a>
      </div>
    </div>
  );

  if (!data) return null;
  const co = data.company;
  if (!co || !co.lines || co.lines.length === 0) return (
    <div className="max-w-2xl mx-auto space-y-4">
      <BackBar label="返回经营主场" backHref="/" />
      <div className="card p-8 text-center">
        <p className="text-5xl mb-2">🏗️</p>
        <p className="font-black text-xl mb-2">公司还没盘起来</p>
        <p className="text-sm text-applegray">先到经营主场推进几轮，让业务线跑起来营收。</p>
        <a href="/" className="btn-primary mt-5">回经营主场 →</a>
      </div>
    </div>
  );

  const totalBase = co.lines.reduce((s, l) => s + l.baseRevPerRound, 0);
  const estWeekly = totalBase * (1 + Math.max(...co.lines.map((l) => l.growth)));
  const role = data.role;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <BackBar label="返回经营主场" backHref="/" />

      {/* 公司概览 hero */}
      <section className="rounded-[28px] bg-gradient-to-br from-sky-900 to-sky-800 text-white p-6">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 grid place-items-center rounded-2xl bg-white/15 text-2xl">{co.emblem}</span>
          <div>
            <p className="text-[11px] font-bold text-white/50 uppercase tracking-widest">我的公司 · {co.ceoId}</p>
            <h1 className="hero-title text-2xl leading-tight">{co.name}</h1>
          </div>
        </div>
        <p className="text-[13px] text-white/70 italic mt-2">“{co.tagline}”</p>
        <div className="flex flex-wrap gap-x-6 gap-y-2 mt-4 text-sm">
          <span>估值 <b className="text-amber-300">¥{fmtMoney(co.valuation)}</b></span>
          <span>累计净营收 ¥{fmtMoney(co.revenue)}</span>
          <span>抗负面韧性 {(co.brandTolerance * 100).toFixed(0)}%</span>
          <span>第 {data.roundIndex} 轮</span>
        </div>
      </section>

      {/* 舆情风向 */}
      {co.sentiment && (
        <section className={`rounded-[28px] p-5 ${co.sentiment.tone === "pos" ? "bg-amber-50 border border-amber-200" : "bg-red-50 border border-red-200"}`}>
          <p className="text-sm font-black mb-1">{co.sentiment.tone === "pos" ? "📈 利好舆情发酵" : "📉 负面舆情发酵"}</p>
          <p className="text-sm text-stone-700">{co.sentiment.title}</p>
          <p className="text-[11px] text-stone-500 mt-1">{co.sentiment.desc}</p>
          <p className="text-[10px] text-stone-400 mt-1.5">
            利好：下一轮公司净营收被放大；负面：下一轮净营收被打折、估值受挫。可用主场「操控舆论」对冲。
          </p>
        </section>
      )}
      {!co.sentiment && (
        <p className="text-center text-[11px] text-stone-400">当前无舆情事件 · 推进经营触发新闻联动或事件卡，会带来利好/负面舆情。</p>
      )}

      {/* 业务线逐条 */}
      <section className="rounded-[28px] bg-white shadow-card p-6">
        <div className="flex items-center justify-between mb-1">
          <p className="text-base font-black text-stone-800">🧩 业务线 <span className="text-xs font-bold text-stone-400 align-middle">基准营收 × 成长系数，成长越高每轮挣得越多</span></p>
        </div>
        <div className="space-y-2.5 mt-2">
          {co.lines.map((l) => {
            const effBase = l.baseRevPerRound * (1 + l.growth);
            return (
              <div key={l.id} className="rounded-2xl border border-stone-200 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-black text-sm truncate">{l.name}</p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-bold text-stone-400">敏感度 {SENSITIVITY_LABEL[l.sensitivity]}</span>
                    <span className="text-[10px] font-bold text-purple-600 bg-purple-50 rounded-full px-2 py-0.5">成长 ×{l.growthCoeff}</span>
                  </div>
                </div>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  基准 ¥{fmtMoney(l.baseRevPerRound)}/轮 · 累积成长 {(l.growth * 100).toFixed(0)}% · 上轮净营收
                </p>
                <div className="flex items-center justify-between mt-1">
                  <div className="flex-1 h-1.5 rounded-full bg-stone-100 mr-3 overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, l.growth * 100)}%` }} />
                  </div>
                  <p className="text-sm font-black text-up shrink-0">+¥{fmtMoney(l.lastRev)}</p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 rounded-2xl bg-emerald-50 p-3.5 text-[12px] leading-relaxed text-emerald-900">
          <b>💰 现金流</b>：三条线合计基准 ¥{fmtMoney(totalBase)}/轮，当前成长叠加后约 <b>¥{fmtMoney(estWeekly)}/轮</b> 净营收进现金——
          只要公司不翻车，这就是你对抗烧钱的稳定开源。越烧钱涨排面时，越要保住公司别让负面舆情拖垮营收。
        </div>
      </section>

      {/* CEO 角色技能对公司的加成 */}
      {role && (
        <section className="rounded-[28px] bg-white shadow-card p-6">
          <p className="text-sm font-black text-stone-700 mb-2">🎯 你的角色加成</p>
          <div className="grid sm:grid-cols-2 gap-2">
            <div className="rounded-2xl bg-stone-50 p-3">
              <p className="text-[11px] font-black text-stone-400 uppercase">被动 · {role.passiveName}</p>
              <p className="text-[12px] text-stone-600 mt-1 leading-snug">{role.passiveDesc}</p>
            </div>
            <div className="rounded-2xl bg-purple-50 p-3">
              <p className="text-[11px] font-black text-purple-500 uppercase">主动 · {role.activeName}</p>
              <p className="text-[12px] text-stone-600 mt-1 leading-snug">{role.activeDesc}</p>
            </div>
          </div>
          <a href="/" className="text-[11px] font-bold text-primary hover:underline mt-3 inline-block">回经营主场发动主动技能 / 推进下一轮 →</a>
        </section>
      )}
    </div>
  );
}
