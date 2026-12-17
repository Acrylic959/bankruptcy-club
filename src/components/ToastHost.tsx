"use client";

// 全局轻量 toast：挂一次，任何组件通过 window 事件触发
import { useEffect, useState } from "react";

export function showToast(message: string, kind: "info" | "good" | "bad" = "info") {
  window.dispatchEvent(new CustomEvent("dcfy-toast", { detail: { message, kind } }));
}

interface ToastItem {
  id: number;
  message: string;
  kind: "info" | "good" | "bad";
}

export default function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    let seq = 0;
    const handler = (e: Event) => {
      const { message, kind } = (e as CustomEvent).detail as { message: string; kind: ToastItem["kind"] };
      const id = ++seq;
      setItems((prev) => [...prev, { id, message, kind }]);
      setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 2600);
    };
    window.addEventListener("dcfy-toast", handler);
    return () => window.removeEventListener("dcfy-toast", handler);
  }, []);

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 pointer-events-none">
      {items.map((t) => (
        <div
          key={t.id}
          className={`toast-enter px-4 py-2.5 rounded-xl shadow-card font-bold text-sm text-white ${
            t.kind === "good" ? "bg-down" : t.kind === "bad" ? "bg-up" : "bg-stone-700"
          }`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
