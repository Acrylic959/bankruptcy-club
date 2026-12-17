"use client";

// 手动 tick 按钮（开发演示用）：调 POST /api/dev/tick，支持加速
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { showToast } from "./ToastHost";

export default function DevTickButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);

  const runTick = async (ticks: number) => {
    setBusy(true);
    try {
      const res = await fetch("/api/dev/tick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticks }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      const liq = json.bankruptedPlayers?.length ? `，破产了：${json.bankruptedPlayers.join("、")}` : "";
      showToast(`推进 ${ticks} 个 tick 完成（新闻源：${json.newsSource}）${liq}`, liq ? "bad" : "good");
      startTransition(() => router.refresh());
    } catch (e) {
      showToast(e instanceof Error ? e.message : "tick 失败", "bad");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex gap-2">
      <button className="btn-secondary text-xs !py-1.5" disabled={busy || pending} onClick={() => runTick(1)}>
        {busy ? "⏳" : "⏩"} 推进 1 tick
      </button>
      <button className="btn-secondary text-xs !py-1.5" disabled={busy || pending} onClick={() => runTick(4)}>
        快进 1 天
      </button>
    </div>
  );
}
