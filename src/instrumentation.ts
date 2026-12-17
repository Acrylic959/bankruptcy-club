// Next.js instrumentation：进程启动钩子。
// 在没有外部 cron 调度（部署沙箱/本地单机）的场景，由本进程自驱动游戏 tick：
// 启动后短延迟推进 1 个 tick，之后按间隔自动推进。
// 间隔（毫秒）：env TICK_INTERVAL_MS 优先；未设置时 dev=30s（本地试玩可直观看到市场在走），
// production=6h（与原 cron 设计同频）。前端由 AutoRefresh 组件轮询刷新页面数据。

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { runGameTick } = await import("@/core/tick");

  const isDev = process.env.NODE_ENV !== "production";
  const TICK_INTERVAL_MS =
    Number(process.env.TICK_INTERVAL_MS) > 0
      ? Number(process.env.TICK_INTERVAL_MS)
      : isDev
        ? 30_000 // dev：每 30s 一个市场 tick，方便本地试玩观察股价波动
        : 6 * 60 * 60 * 1000; // prod：每 6 小时 = 1 个游戏 tick
  const START_DELAY_MS = isDev ? 5_000 : 20_000; // 等服务完全就绪后再跑首个 tick

  const autoTick = async (tag: string) => {
    try {
      const r = await runGameTick();
      console.log(`[auto-tick] ${tag} tick#${r.tickIndex} 新闻源=${r.newsSource} 事件=${r.eventCount} 破产=${r.bankruptedPlayers.join(",") || "无"}`);
    } catch (e) {
      console.error(`[auto-tick] ${tag} 失败`, e);
    }
  };

  setTimeout(() => {
    void autoTick("startup");
    setInterval(() => void autoTick("interval"), TICK_INTERVAL_MS);
  }, START_DELAY_MS);
}
