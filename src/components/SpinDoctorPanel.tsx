"use client";

// v4 操控舆论（方向 4）：在 /news 内付费炒作自营公司（发布会/水军/KOL/赞助/推动政策/权威媒体）
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SPIN_TACTICS, SpinTactic } from "@/config/spindoctor";
import { fmtMoney } from "@/lib/format";
import { showToast } from "./ToastHost";

interface SpinStateLike {
  usedRound: number;
  lastRound: number;
  lastLabel: string;
}

interface SpinDoctorPanelProps {
  cash: number;
  roundIndex: number;
  companyName: string;
  hasCompany: boolean;
  spinDoctor: SpinStateLike;
  pendingLabel: string | null; // 待下轮生效的正面舆情名（有则提示"已锁定下轮正面流量"）
  /** v5 #6 当前曝光度负面子项（操控舆论目标=洗掉它） */
  neg?: number;
}

export default function SpinDoctorPanel({
  cash,
  roundIndex,
  companyName,
  hasCompany,
  spinDoctor,
  pendingLabel,
  neg = 0,
}: SpinDoctorPanelProps) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const usedThisRound = spinDoctor.usedRound === roundIndex;

  const act = async (t: SpinTactic) => {
    setBusyId(t.id);
    try {
      const res = await fetch("/api/run/spindoctor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tacticId: t.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      showToast(json.msg ?? "操控成功", json.kind === "success" ? "good" : json.kind === "backlash" ? "bad" : "info");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "操控失败", "bad");
    } finally {
      setBusyId(null);
      router.refresh();
    }
  };

  const renderBtn = (t: SpinTactic) => {
    const disabled = !hasCompany || usedThisRound || busyId !== null || cash < t.cost;
    const disabledReason = !hasCompany
      ? "还没有自营公司"
      : usedThisRound
        ? "本轮已用掉操控机会"
        : cash < t.cost
          ? `现金不足（需 ${fmtMoney(t.cost)}）`
          : busyId !== null
            ? "处理中…"
            : "";
    return (
      <button
        key={t.id}
        disabled={disabled}
        title={disabled ? disabledReason : `${t.blurb}｜成功率约 ${Math.round(t.baseRate * 100)}%＋曝光度加成｜成功洗负面曝光，费用计入烧钱榜`}
        onClick={() => act(t)}
        className="flex items-center justify-between gap-2 w-full rounded-2xl border border-black/8 bg-white px-3.5 py-2.5 text-left transition hover:border-primary/40 hover:bg-stone-50 disabled:opacity-40 disabled:hover:bg-white disabled:cursor-not-allowed"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="text-xl shrink-0">{t.emoji}</span>
          <span className="min-w-0">
            <span className="block text-sm font-black text-stone-800">{t.name}</span>
            <span className="block text-[11px] text-stone-400 truncate">{t.blurb}</span>
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[13px] font-black text-red-500">¥{(t.cost / 1e8).toFixed(2)}亿</span>
          <span className="block text-[11px] text-stone-400">成功率 ~{Math.round(t.baseRate * 100)}%</span>
        </span>
      </button>
    );
  };

  const net = SPIN_TACTICS.filter((t) => t.category === "net");
  const auth = SPIN_TACTICS.filter((t) => t.category === "authority");

  return (
    <div className="rounded-[28px] bg-white shadow-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-2 mb-1">
        <p className="text-base font-black text-stone-800">🎙️ 操控舆论</p>
        <span className="text-[11px] font-bold text-stone-400 shrink-0">每轮限 1 次行动</span>
      </div>
      <p className="text-[11px] text-stone-400 leading-relaxed mb-3">
        花钱替{companyName ? `的「${companyName}」` : "自营公司"}洗差评、控舆论——<b className="text-stone-600">成功会洗掉负面曝光</b>、
        锁定下轮正面流量；水军玩砸会被拆穿反噬、负面加重。花费计入<b className="text-red-400">烧钱榜</b>。
      </p>
      {neg > 0 && (
        <p className="rounded-xl bg-red-50 border border-red-100 text-red-600 text-xs font-bold px-3 py-2 mb-3">
          ⚠️ 当前负面曝光 <b className="text-red-500">{neg}</b> 点——越高越容易每轮随机触发负面事件，快用舆论手段洗掉它！
        </p>
      )}

      {!hasCompany ? (
        <p className="rounded-xl bg-stone-50 text-stone-400 text-xs px-3 py-3 text-center">
          开局选 CEO 认领自营公司后，就能在这里带节奏了。
        </p>
      ) : usedThisRound ? (
        <p className="rounded-xl bg-amber-50 text-amber-700 text-xs font-bold px-3 py-3 text-center">
          🚫 本轮已操作过舆论，下一轮再来。
          {spinDoctor.lastLabel && spinDoctor.lastRound === roundIndex && (
            <> 上一手：{spinDoctor.lastLabel}</>
          )}
        </p>
      ) : pendingLabel ? (
        <p className="rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold px-3 py-3 text-center mb-3">
          ✅ 已为你锁定「下一轮」正面流量（{pendingLabel}），推一轮就能看到效果。
        </p>
      ) : null}

      {!usedThisRound && (
        <div className="space-y-3 mt-1">
          <div>
            <p className="text-[11px] font-bold text-stone-400 mb-1.5">🌐 网络舆论（短平快）</p>
            <div className="space-y-2">{net.map(renderBtn)}</div>
          </div>
          <div>
            <p className="text-[11px] font-bold text-stone-400 mb-1.5">🏛️ 权威背书（重金慢热）</p>
            <div className="space-y-2">{auth.map(renderBtn)}</div>
          </div>
        </div>
      )}

      <p className="text-[10px] text-stone-300 mt-3 leading-relaxed">
        成功率 = 基础 ×（1 + 曝光度加成），曝光度高越好带节奏。目标是<b className="text-stone-400">洗掉负面曝光</b>；水军失败会舆情反噬、负面加重。
      </p>
    </div>
  );
}
