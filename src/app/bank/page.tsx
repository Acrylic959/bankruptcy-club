"use client";

// 银行 · 独立深化页（v5 #2 界面重构：借款/还款操作移入本页，经营主场收窄为回合闭环）
// 授信构成明细 + 负债本息 + 抵押锁定 + 还款信用加分 + 借款/还款操作。
// 数据复用 /api/run 的 run(loanCapacity/debt/mortgageLock/totalRepaid/frozenCash)，借款走 /api/run/loan。
import { useCallback, useEffect, useState } from "react";
import BackBar from "@/components/BackBar";
import { showToast } from "@/components/ToastHost";

const fmtMoney = (n: number): string => {
  const abs = Math.abs(n);
  if (abs >= 1e8) return `${(n / 1e8).toFixed(abs % 1e8 === 0 ? 0 : 1)} 亿`;
  if (abs >= 1e4) return `${(n / 1e4).toFixed(0)} 万`;
  return n.toLocaleString();
};
const amountTxt = (n: number): string => (n >= 1e8 ? `${(n / 1e8).toFixed(1)} 亿` : n >= 1e4 ? `${(n / 1e4).toFixed(0)} 万` : `${n}`);

const ROW_LABEL: Record<string, string> = {
  cash: "现金（100% 可再抵押）",
  stocks: "正股（70%）",
  locked: "锁定股权（50%）",
  estates: "不动产（60%）",
};

export default function BankPage() {
  const [r, setR] = useState<any>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/run", { cache: "no-store" });
      const j = await res.json();
      if (!res.ok || !j.run) { setError(j.error ?? "请先登录开局"); }
      else setR(j.run);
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

  const act = async (fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(true);
    try {
      await fn();
      if (okMsg) showToast(okMsg, "good");
      await load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "操作失败", "bad");
    } finally { setBusy(false); }
  };

  if (!ready) return (
    <div className="max-w-2xl mx-auto space-y-4">
      <BackBar label="返回经营主场" backHref="/" />
      <div className="card p-10 text-center text-sm text-applegray">🏦 授信盘点中……</div>
    </div>
  );

  if (error) return (
    <div className="max-w-2xl mx-auto space-y-4">
      <BackBar label="返回经营主场" backHref="/" />
      <div className="card p-8 text-center">
        <p className="text-5xl mb-3">🏦</p>
        <p className="font-black text-xl mb-2">{error.includes("登录") ? "请先登录" : "还没开局"}</p>
        <p className="text-sm text-applegray mb-5">去经营主场选 CEO 开局后，才能向银行开口。</p>
        <a href={error.includes("登录") ? "/login" : "/"} className="btn-primary">{error.includes("登录") ? "去登录 →" : "去开局 →"}</a>
      </div>
    </div>
  );

  const col = r.loanCapacity?.collateral;
  const debt = r.debt ?? 0;
  const acc = r.accruedInterest ?? 0;
  const lock = r.mortgageLock;
  const capacity = col?.capacity ?? 0;
  const used = debt + acc;
  const remain = Math.max(0, capacity - used);
  const maxBorrow = r.loanCapacity?.maxBorrow ?? 0;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <BackBar label="返回经营主场" backHref="/" />

      <section className="rounded-[28px] bg-gradient-to-br from-stone-900 to-stone-800 text-white p-6">
        <p className="text-[11px] font-bold text-white/40 uppercase tracking-widest">银行 · 抵押授信</p>
        <h1 className="hero-title text-2xl mt-0.5">可借额度 ¥{fmtMoney(remain)}</h1>
        <div className="flex flex-wrap gap-x-6 gap-y-2 mt-4 text-sm">
          <span>总授信 ¥{fmtMoney(capacity)}</span>
          <span>已用 ¥{fmtMoney(used)}</span>
          <span>本金 ¥{fmtMoney(debt)} · 利息 ¥{fmtMoney(acc)}</span>
          {r.frozenCash > 0 && <span>冻结借款 ¥{fmtMoney(r.frozenCash)}（下轮到账）</span>}
        </div>
      </section>

      {/* 借款/还款操作 */}
      <section className="rounded-[28px] bg-white shadow-card p-6">
        <p className="text-sm font-black text-stone-700 mb-2">🎯 借款 / 还款</p>
        <p className="text-[12px] text-stone-500 leading-relaxed mb-3">
          借款日息 0.5%、冻结一轮（下轮推轮）到账、每轮限借一次；还款提升授信并解押抵押物。
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            className="btn-secondary flex-1 text-sm"
            disabled={busy || maxBorrow <= 0 || r.borrowedThisRound}
            title={r.borrowedThisRound ? "本轮已借过，下一轮再来" : "冻结一轮，下轮推轮时到账"}
            onClick={() => act(() => post("/api/run/loan", { action: "borrow", amount: 1e8 }), "已借 1 亿 🔒 冻结中，下轮「下一轮」时到账（利息从借入起就开滚）")}
          >
            借 1 亿
          </button>
          <button
            className="btn-secondary flex-1 text-sm"
            disabled={busy || maxBorrow <= 0 || r.borrowedThisRound}
            title={r.borrowedThisRound ? "本轮已借过，下一轮再来" : "冻结一轮，下轮推轮时到账"}
            onClick={() => act(() => post("/api/run/loan", { action: "borrow", amount: 5e8 }), "已借 5 亿 🔒 冻结中，下轮到账 💰💰")}
          >
            借 5 亿
          </button>
          <button
            className="btn-secondary flex-1 text-sm"
            disabled={busy || maxBorrow <= 0 || r.borrowedThisRound}
            title={r.borrowedThisRound ? "本轮已借过，下一轮再来" : "冻结一轮，下轮推轮时到账"}
            onClick={() => act(() => post("/api/run/loan", { action: "borrow", amount: maxBorrow }).then((j) => {
              const b = j.result as { amount?: number };
              showToast(`借满当前可押，借款 ¥${amountTxt(b.amount ?? maxBorrow)} 🔒 冻结中，下轮到账 🎰`, "info");
            }))}
          >
            借满（¥{amountTxt(maxBorrow)}）
          </button>
          <button
            className="btn-secondary flex-1 text-sm"
            disabled={busy || used <= 0}
            onClick={() => act(() => post("/api/run/loan", { action: "repay", amount: 5e7 }), "还款 5000 万")}
          >
            还 5000 万
          </button>
        </div>
        {r.borrowedThisRound && (
          <p className="text-[11px] font-bold text-amber-600 mt-2.5">🚫 本轮已借款，每轮限借一次——下一轮再向银行开口。</p>
        )}
      </section>

      {/* 授信构成 */}
      {col && (
        <section className="rounded-[28px] bg-white shadow-card p-6">
          <div className="flex items-center justify-between mb-1">
            <p className="text-sm font-black text-stone-700">🧾 授信构成（可押价值 × 杠杆）</p>
            <span className="text-[11px] font-bold text-stone-400">杠杆放大 + 还款加分</span>
          </div>
          <ul className="space-y-2 mt-1">
            {(["cash", "stocks", "locked", "estates"] as const).map((k) => (
              <li key={k} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-stone-600">{ROW_LABEL[k]}</span>
                <span className="font-bold tabular-nums text-stone-800">¥{fmtMoney(col[k])}</span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 pt-2 border-t border-black/5">
              <span className="text-[13px] font-bold text-emerald-700">还款信用加分</span>
              <span className="font-black text-emerald-600">+¥{fmtMoney(col.repaidBonus)}</span>
            </li>
          </ul>
          <p className="text-[11px] text-stone-400 mt-3 leading-relaxed">
            借来的钱可 100% 再抵押、循环质押滚大；每还款 ¥1 → 授信 +¥2 信用加分。额度只由当前可抵押物决定，不设固定上限，
            但负债率超 90% 会触发银行强平/翻车清零——借越多，越要保证资产跟得上。
          </p>
        </section>
      )}

      {/* 抵押锁定 */}
      {lock && (lock.lockedNonCash > 0 || lock.shortfall > 0) && (
        <section className={`rounded-[28px] border p-5 ${lock.shortfall > 0 ? "bg-red-50 border-red-200" : "bg-blue-50 border-blue-100"}`}>
          <p className="text-sm font-black mb-1">🔐 抵押锁定</p>
          {lock.shortfall > 0 ? (
            <p className="text-[12px] text-red-700 leading-relaxed">
              ⚠️ 抵押缺口 <b>¥{fmtMoney(lock.shortfall)}</b>——非现金抵押物已不足以覆盖负债，濒临强平/翻车。尽快卖资产变现还债、或解押补足。
            </p>
          ) : (
            <p className="text-[12px] text-stone-600 leading-relaxed">
              为担保贷款，正股/地产中 <b>¥{fmtMoney(lock.lockedNonCash)}</b> 被质押。还清对应借款即可解押，恢复这些资产的自由处置权。
            </p>
          )}
        </section>
      )}
    </div>
  );
}

