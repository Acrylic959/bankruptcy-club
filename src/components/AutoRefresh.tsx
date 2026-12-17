"use client";

// 全局自动刷新：市场 tick 由后端定时器自动推进后，本组件按固定节奏轮询
// router.refresh()（保留页面滚动/输入状态），让股价/排行/持仓自动更新，
// 无需用户手动刷新页面。间隔与后端 auto-tick 同源（默认后端 30s → 前端 12s 轮询，tick 后 ≤12s 内可见）。
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function AutoRefresh({ intervalMs = 12_000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), intervalMs);
    return () => clearInterval(timer);
  }, [router, intervalMs]);
  return null;
}
