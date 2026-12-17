// 命令行手动 tick（无需启动 dev server）
// 用法：npm run tick            → 推进 1 个 tick
//       npm run tick -- 10     → 连续推进 10 个 tick

import { runGameTick } from "../src/core/tick";

async function main() {
  const n = Math.min(Math.max(1, Number(process.argv[2] ?? 1)), 120);
  for (let i = 0; i < n; i++) {
    const r = await runGameTick();
    const movers = [...r.changes].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct)).slice(0, 5);
    console.log(
      `⚡ tick#${r.tickIndex} 新闻源=${r.newsSource} 新事件=${r.eventCount} 影响=${r.impactCount}` +
        (r.bankruptedPlayers.length ? ` 破产=${r.bankruptedPlayers.join(",")}` : "")
    );
    for (const m of movers) {
      console.log(`   ${m.name} ${m.changePct >= 0 ? "▲" : "▼"} ${(m.changePct * 100).toFixed(2)}% → ${m.newPrice}`);
    }
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
