"use client";

// v4 方向5 · 角色三件套卡（属性面板 + 被动 + 主动技按钮）
// 显示当前 CEO 的 3 维属性条、常驻被动说明，以及一个"主动技"发动按钮（冷却回合制置灰）。

import { useState } from "react";
import { showToast } from "./ToastHost";

export interface RoleCardData {
  attrs: Array<{ key: string; value: number }>;
  passiveName: string;
  passiveDesc: string;
  activeName: string;
  activeDesc: string;
  cooldown: number;
}

const ATTR_COLOR: Record<string, string> = {
  流量: "bg-pink-400",
  政商: "bg-indigo-400",
  口碑: "bg-emerald-400",
  投机: "bg-orange-400",
  奢靡: "bg-fuchsia-400",
  技术: "bg-sky-400",
};

export default function RoleCard({
  codename,
  role,
  cdLeft,
  canAct,
}: {
  codename: string;
  role: RoleCardData;
  cdLeft: number;
  canAct: boolean;
}) {
  const [busy, setBusy] = useState(false);
  if (!role || !role.attrs || role.attrs.length === 0) return null;

  const cast = async () => {
    if (busy || !canAct || cdLeft > 0) return;
    setBusy(true);
    try {
      const res = await fetch("/api/run/castskill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      showToast(json.msg, "good");
      window.dispatchEvent(new Event("pcf:refresh-summary"));
      // 等面板刷新（父级 reload）
      setTimeout(() => window.location.reload(), 500);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "发动失败", "bad");
    } finally {
      setBusy(false);
    }
  };

  const ready = canAct && cdLeft <= 0;
  return (
    <div className="rounded-[28px] bg-gradient-to-br from-white to-stone-50 shadow-card border border-stone-100 p-6">
      <div className="flex items-center justify-between mb-1">
        <p className="text-base font-black text-stone-800">🎭 大佬人设 · {codename}</p>
        <span className="text-[11px] font-bold text-stone-400">属性面板 3 维</span>
      </div>

      {/* 属性条 */}
      <div className="grid sm:grid-cols-3 gap-3 mt-3">
        {role.attrs.map((a) => {
          const color = ATTR_COLOR[a.key] ?? "bg-stone-400";
          return (
            <div key={a.key} className="rounded-2xl bg-white border border-stone-100 px-3 py-2.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-stone-700">{a.key}</span>
                <span className="text-xs font-black text-stone-500">{a.value}</span>
              </div>
              <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden">
                <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, a.value)}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* 被动 */}
      <div className="mt-3 rounded-2xl bg-stone-50 px-3 py-2 text-xs">
        <span className="font-black text-stone-700">♻️ 被动 · {role.passiveName}：</span>
        <span className="text-stone-500">{role.passiveDesc}</span>
      </div>

      {/* 主动技按钮 */}
      <button
        onClick={cast}
        disabled={!ready || busy}
        className={`mt-3 w-full rounded-2xl px-4 py-3 text-left transition disabled:opacity-60 disabled:cursor-not-allowed ${
          ready ? "bg-primary-soft border border-primary text-stone-800 hover:border-primary" : "bg-stone-100 border border-stone-200 text-stone-400"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-sm font-black">{role.activeName}</span>
          <span className="text-[11px] font-bold">
            {cdLeft > 0 ? `⏳ 冷却剩 ${cdLeft} 轮` : ready ? "✨ 可发动" : "冷却中"}
          </span>
        </div>
        <p className="text-[11px] mt-0.5 opacity-80">{role.activeDesc}</p>
      </button>
      <p className="text-[10px] text-stone-300 mt-1.5 text-center">每 {role.cooldown} 轮可发动一次 · 不消耗现金 · 主动技占当轮 1 次行动</p>
    </div>
  );
}
