"use client";

// 资产/身家总览（原 /estate 收敛）：地产掷骰已下线，此页盘点你的全部资产
// 构成 —— 现金 / 上市公司股票 / 锁定股权 / 不动产（估值+周收租） / 负债，
// 并提供「购置地产」（让不动产可增长）入口。
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BackBar from "@/components/BackBar";
import ToastHost, { showToast } from "@/components/ToastHost";

const fmtMoney = (n: number): string => {
  const abs = Math.abs(n);
  if (abs >= 1e8) return `${(n / 1e8).toFixed(abs % 1e8 === 0 ? 0 : 1)} 亿`;
  if (abs >= 1e4) return `${(n / 1e4).toFixed(0)} 万`;
  return n.toLocaleString();
};

interface StockRow { companyId: string; name: string; sector: string; emblem: string; shares: number; price: number; value: number; avgCost: number; pnl?: number; pnlPct?: number; }
interface LockedRow { name: string; amount: number; }
interface EstateRow { tier: number; name: string; value: number; weeklyRentRate: number; weekly: number; auction?: { pledge: number; startedRound: number }; }
interface MarketItem { id: string; tier: number; name: string; value: number; blurb: string; emoji: string; weekly: number; owned: boolean; canAfford: boolean; }
interface Summary { cash: number; frozenCash: number; stockValue: number; lockedValue: number; estateValue: number; debt: number; accruedInterest: number; debtTotal: number; assets: number; netWorth: number; }
interface Data {
  status: string;
  ceo: { codename: string };
  summary: Summary;
  stocks: StockRow[];
  lockedStocks: LockedRow[];
  estates: EstateRow[];
  market: MarketItem[];
}

const TIER_NAME: Record<number, string> = { 1: "公寓", 2: "住宅", 3: "豪宅", 4: "顶级" };

export default function AssetPage() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/run/assets", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) { setError(json.error ?? "加载失败"); setData(null); }
      else if (json.status === "NO_RUN") { setError("NO_RUN"); setData(null); }
      else setData({ status: json.status, ceo: json.ceo, summary: json.summary, stocks: json.stocks ?? [], lockedStocks: json.lockedStocks ?? [], estates: json.estates ?? [], market: json.market ?? [] });
    } catch { setError("网络异常"); setData(null); }
    finally { setReady(true); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const buy = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/run/assets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ estateId: id }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      showToast(`🏠 购置「${json.result.name}」¥${fmtMoney(json.result.value)}，已开始收租`, "good");
      await load();
      router.refresh();
    } catch (e) { showToast(e instanceof Error ? e.message : "购置失败", "bad"); }
    finally { setBusy(false); }
  };

  // v5 #2 界面重构：送拍卖行操作移入本页
  const pledge = async (index: number) => {
    setBusy(true);
    try {
      const res = await fetch("/api/run/auction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ estateIndex: index }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      const r = json.result as { name?: string; pledge?: number };
      showToast(`🔨 「${r.name ?? ""}」已送拍！抵押款 ¥${fmtMoney(r.pledge ?? 0)} 到账，下轮「下一轮」开锤。`, "info");
      await load();
      router.refresh();
    } catch (e) { showToast(e instanceof Error ? e.message : "送拍失败", "bad"); }
    finally { setBusy(false); }
  };

  if (!ready) return (
    <div className="max-w-2xl mx-auto space-y-4">
      <BackBar label="返回经营主场" backHref="/" />
      <div className="card p-10 text-center text-sm text-applegray">🏠 资产盘点中……</div>
    </div>
  );

  if (error) {
    const noRun = error === "NO_RUN" || error === "请先登录";
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <BackBar label="返回经营主场" backHref="/" />
        <ToastHost />
        <div className="card p-8 text-center">
          <p className="text-5xl mb-3">{error === "请先登录" ? "🔒" : "🏠"}</p>
          <p className="font-black text-xl mb-2">{error === "请先登录" ? "请先登录" : "还没有接手资产包"}</p>
          <p className="text-sm text-applegray mb-5 leading-relaxed">
            {error === "请先登录" ? "登录后到经营主场选一位 CEO 开局，即可盘点你的身家。"
              : "去经营主场选位 CEO 接手 10 亿资产包，再回来查看现金/股票/不动产的全貌。"}
          </p>
          <Link href={error === "请先登录" ? "/login" : "/"} className="btn-primary">{error === "请先登录" ? "去登录 →" : "去开局 →"}</Link>
        </div>
      </div>
    );
  }

  if (!data) return null;
  if (data.status === "BANKRUPT") return (
    <div className="max-w-2xl mx-auto space-y-4">
      <BackBar label="返回经营主场" backHref="/" />
      <ToastHost />
      <div className="card p-8 text-center">
        <p className="text-4xl mb-2">💥</p>
        <p className="font-black text-xl mb-2">这一世已翻车清零</p>
        <p className="text-sm text-applegray">先回经营主场复活，再回来盘点新资产。</p>
      </div>
    </div>
  );

  const s = data.summary;
  const assetRows: Array<{ label: string; value: number; color: string }> = [
    { label: "现金", value: s.cash + s.frozenCash, color: "#3b82f6" },
    { label: "股票", value: s.stockValue, color: "#10b981" },
    { label: "锁定股权", value: s.lockedValue, color: "#8b5cf6" },
    { label: "不动产", value: s.estateValue, color: "#f59e0b" },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <BackBar label="返回经营主场" backHref="/" />
      <ToastHost />
      <section className="rounded-[28px] bg-gradient-to-br from-emerald-900 to-emerald-800 text-white p-6">
        <p className="text-[11px] font-bold text-white/50 uppercase tracking-widest">资产管理 · {data.ceo.codename}</p>
        <h1 className="hero-title text-2xl mt-0.5">身家盘点：先看清家底</h1>
        <div className="flex flex-wrap gap-x-6 gap-y-2 mt-4 text-sm">
          <span>净资产 <b className="text-amber-300">¥{fmtMoney(s.netWorth)}</b></span>
          <span>总资产 ¥{fmtMoney(s.assets)}</span>
          <span>负债 ¥{fmtMoney(s.debtTotal)}</span>
          <span>负债率 {(s.assets > 0 ? (s.debtTotal / s.assets) * 100 : 0).toFixed(0)}%</span>
        </div>
      </section>

      {/* 资产构成条 */}
      <section className="rounded-[28px] bg-white shadow-card p-6">
        <p className="text-sm font-black text-stone-700 mb-3">🧺 资产构成</p>
        <ul className="space-y-2">
          {assetRows.map((a) => (
            <li key={a.label} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm text-stone-600">
                <i className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: a.color }} />{a.label}
              </span>
              <span className="font-black tabular-nums text-stone-800">¥{fmtMoney(a.value)}</span>
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 pt-2 border-t border-black/5">
            <span className="flex items-center gap-2 text-sm text-red-500">负债本息</span>
            <span className="font-black tabular-nums text-red-500">-¥{fmtMoney(s.debtTotal)}</span>
          </li>
        </ul>
      </section>

      {/* 不动产：估值 + 周收租 + 送拍/抵押锁定提示 */}
      <section className="rounded-[28px] bg-white shadow-card p-6">
        <div className="flex items-center justify-between mb-1">
          <p className="text-base font-black text-stone-800">🏠 不动产 <span className="text-xs font-bold text-stone-400 align-middle">每周按估值收租 · 可送拍卖行 / 作银行抵押</span></p>
          <span className="text-[11px] font-bold text-stone-400">估值 ¥{fmtMoney(s.estateValue)}</span>
        </div>
        {data.estates.length === 0 ? <p className="text-sm text-stone-400 mt-1">名下还没有不动产——去下方「购置地产」盘一处吧。</p> : (
          <div className="space-y-2 mt-2">
            {data.estates.map((e, i) => (
              <div key={`${e.name}-${i}`} className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200 p-3">
                <div className="min-w-0">
                  <p className="font-black text-sm truncate">
                    {e.auction ? "⏳" : "🏡"} {e.name} <span className="text-[10px] text-stone-400 font-semibold">{TIER_NAME[e.tier]}</span>
                  </p>
                  <p className="text-[11px] text-applegray mt-0.5">
                    估值 ¥{fmtMoney(e.value)} · 周收租 <b className="text-emerald-600">¥{fmtMoney(e.weekly)}</b>
                    {e.auction && ` · 拍卖中（下轮开锤）`}
                  </p>
                </div>
                {e.auction ? (
                  <span className="text-[11px] font-black text-amber-600 bg-amber-50 border border-amber-100 rounded-full px-3 py-1.5 shrink-0">拍卖中</span>
                ) : (
                  <button
                    className="btn-ghost !px-3 !py-1.5 text-xs shrink-0 whitespace-nowrap"
                    disabled={busy}
                    title={`送拍先拿 ¥${fmtMoney(e.value * 0.5)}，下轮开锤（75% 升值成交 / 25% 流拍贬值）`}
                    onClick={() => pledge(i)}
                  >
                    送拍 · 拿 ¥{fmtMoney(e.value * 0.5)}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* 购置地产入口 */}
        <div className="mt-5 rounded-2xl bg-stone-50 p-4">
          <p className="text-sm font-black text-stone-700 mb-2">
            🛒 购置地产 <span className="text-[11px] font-bold text-stone-400">买入不动产，收租生息 & 抵押换钱</span>
          </p>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {data.market.map((m) => (
              <button
                key={m.id}
                className={`rounded-2xl border p-3 text-left transition ${m.owned ? "border-stone-200 bg-stone-100 opacity-60" : m.canAfford ? "border-stone-200 hover:border-emerald-400 bg-white" : "border-red-200 bg-red-50"}`}
                disabled={busy || m.owned || !m.canAfford}
                title={m.owned ? "已拥有" : !m.canAfford ? `现金不足（需 ¥${fmtMoney(m.value)}，现有 ¥${fmtMoney(s.cash)}）` : m.name}
                onClick={() => buy(m.id)}
              >
                <p className="font-black text-[13px]">{m.emoji} {m.name}</p>
                <p className="text-[10px] text-applegray mt-0.5 leading-snug line-clamp-2">{m.blurb}</p>
                <div className="flex items-center justify-between mt-1.5">
                  <span className="text-[11px] text-amber-600 font-bold">¥{fmtMoney(m.value)}</span>
                  <span className="text-[11px] text-emerald-600 font-bold">周租 ¥{fmtMoney(m.weekly)}</span>
                </div>
                {m.owned && <p className="text-[10px] font-black text-stone-400 mt-1">✅ 已拥有</p>}
                {!m.owned && !m.canAfford && <p className="text-[10px] font-black text-red-400 mt-1">现金不足</p>}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-stone-400 mt-2 leading-relaxed">买入即进净资产并开始收租，也能拿去送拍卖行搏升值、或作银行抵押换授信。周租金率统一为估值 2%。</p>
        </div>
      </section>

      {/* 上市公司股票 */}
      <section className="rounded-[28px] bg-white shadow-card p-6">
        <div className="flex items-center justify-between mb-1">
          <p className="text-base font-black text-stone-800">📈 上市公司股票 <span className="text-xs font-bold text-stone-400 align-middle">按当前市价</span></p>
          <span className="text-[11px] font-bold text-stone-400">市值 ¥{fmtMoney(s.stockValue)}</span>
        </div>
        {data.stocks.length === 0 ? <p className="text-sm text-stone-400 mt-1">没有持股。</p> : (
          <div className="space-y-1.5 mt-2">
            {data.stocks.map((st) => (
              <Link key={st.companyId} href={`/company/${st.companyId}`} className="flex items-center justify-between gap-3 rounded-xl hover:bg-stone-50 px-1 py-1.5">
                <span className="flex items-center gap-2 min-w-0">
                  <span>{st.emblem}</span>
                  <span className="font-bold text-sm truncate">{st.name}</span>
                  <span className="text-[10px] text-stone-400">成本 {st.avgCost.toFixed(2)} · 现 {st.price.toFixed(2)}</span>
                </span>
                <span className="text-right shrink-0">
                  <span className="font-black text-sm text-stone-700 block">¥{fmtMoney(st.value)}</span>
                  {typeof st.pnl === "number" && (
                    <span className={`text-[10px] font-bold ${st.pnl >= 0 ? "text-up" : "text-down"}`}>
                      {st.pnl >= 0 ? "浮盈 +" : "浮亏 -"}¥{fmtMoney(Math.abs(st.pnl))} ({st.pnl >= 0 ? "+" : ""}{((st.pnlPct ?? 0) * 100).toFixed(1)}%)
                    </span>
                  )}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 锁定股权 + 负债 */}
      <section className="grid sm:grid-cols-2 gap-4">
        <div className="rounded-[28px] bg-white shadow-card p-5">
          <p className="text-sm font-black text-stone-700 mb-2">🔒 锁定股权</p>
          {data.lockedStocks.length === 0 ? <p className="text-xs text-stone-400">暂无。</p> : (
            <ul className="space-y-1">
              {data.lockedStocks.map((l, i) => (
                <li key={i} className="flex items-center justify-between text-xs">
                  <span className="text-stone-600 truncate">{l.name}</span>
                  <span className="font-bold text-stone-700 shrink-0">¥{fmtMoney(l.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-[28px] bg-white shadow-card p-5">
          <p className="text-sm font-black text-stone-700 mb-2">🏦 银行负债</p>
          <p className="text-xs text-stone-500">本金 ¥{fmtMoney(s.debt)}</p>
          <p className="text-xs text-stone-500 mt-1">利息 ¥{fmtMoney(s.accruedInterest)}</p>
          <p className="text-xs font-bold text-red-500 mt-2">合计 -¥{fmtMoney(s.debtTotal)}</p>
          <Link href="/bank" className="text-[11px] font-bold text-primary hover:underline mt-2 inline-block">到银行还款 →</Link>
        </div>
      </section>
    </div>
  );
}
