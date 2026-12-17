// 情报资讯（独立板块）：把「风口投资」与「股市」两个模块的新闻汇总到同一个信息源。
// - 风口情报：玩家本轮新闻（每轮刷新），未开局/未登录时回落到全局最近一批
// - 股市快讯：市场 tick 抓取并分类入库的 NewsItem（含事件类型与受影响标的）
// - 题材风向标：本期在架风口项目 × 本轮新闻 → 实时升值概率

import Link from "next/link";
import { db } from "@/lib/db";
import { getSessionPlayer } from "@/lib/auth";
import { getTickIndex } from "@/core/tick";
import { getPlayerRun, getGlobalWindNews, ensureSeason } from "@/core/runDb";
import { windNewsOutlook, RoundNewsItem } from "@/core/run";
import { windProjectsForRotation, windProjectsForWeek } from "@/config/content";
import { WIND_ROTATE_ROUNDS, EVENT_TYPES, EventTypeId } from "@/config/tuning";
import NewsBoard, { MarketNewsRow, WindOutlookRow } from "@/components/NewsBoard";
import SpinDoctorPanel from "@/components/SpinDoctorPanel";
import BackBar from "@/components/BackBar";

export const dynamic = "force-dynamic";

export default async function NewsPage() {
  const player = await getSessionPlayer();
  const tickIndex = await getTickIndex();
  const season = await ensureSeason();

  // ---------- 1. 风口情报：优先本人本轮，否则用全局缓存 ----------
  const run = player ? await getPlayerRun(player.id) : null;
  const globalWind = await getGlobalWindNews();
  const mine = !!(run && run.roundNews && run.roundNews.length > 0);
  const windNews: RoundNewsItem[] = mine ? run!.roundNews : globalWind.items;
  const windNewsRound = mine ? run!.roundIndex : globalWind.roundIndex;

  // ---------- 2. 本期在架风口项目 → 题材风向标 ----------
  const windProjects = run
    ? windProjectsForRotation(run.id, Math.floor(run.roundIndex / WIND_ROTATE_ROUNDS))
    : windProjectsForWeek(season.weekKey);
  const outlooks: WindOutlookRow[] = windProjects.map((p) => {
    const o = windNewsOutlook(p.newsTag, windNews, p.zeroRate);
    return {
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      blurb: p.blurb,
      newsTag: p.newsTag,
      riskLabel: p.riskLabel,
      upRate: o.upRate,
      baseUpRate: 1 - p.zeroRate,
      good: o.good,
      bad: o.bad,
    };
  });

  // ---------- 3. 股市快讯（含事件类型与受影响标的，并与风口题材交叉标注） ----------
  const rawNews = await db.newsItem.findMany({
    orderBy: { publishedAt: "desc" },
    take: 40,
    include: { events: { include: { impacts: { include: { company: true } } } } },
  });

  const marketNews: MarketNewsRow[] = rawNews.map((n) => {
    const impacts = n.events.flatMap((e) =>
      e.impacts.map((imp) => ({
        companyId: imp.companyId,
        name: imp.company.name,
        dir: imp.direction,
        magnitude: imp.magnitude,
      }))
    );
    // 同一家公司可能被多条事件影响：按「带符号影响」聚合一次
    const acc = new Map<string, { companyId: string; name: string; signed: number }>();
    for (const imp of impacts) {
      const prev = acc.get(imp.companyId);
      const cur = imp.dir * imp.magnitude;
      if (prev) prev.signed += cur;
      else acc.set(imp.companyId, { companyId: imp.companyId, name: imp.name, signed: cur });
    }
    const merged = [...acc.values()]
      .map((x) => ({ companyId: x.companyId, name: x.name, dir: x.signed >= 0 ? 1 : -1, magnitude: Math.abs(x.signed) }))
      .sort((a, b) => b.magnitude - a.magnitude);
    const score = merged.reduce((s, i) => s + i.dir * i.magnitude, 0);
    const tone: MarketNewsRow["tone"] = score > 1e-6 ? "good" : score < -1e-6 ? "bad" : "neutral";

    const et = n.eventTypeId ? EVENT_TYPES[n.eventTypeId as EventTypeId] : undefined;
    // 与风口题材交叉：标题命中哪个在架项目的题材关键词
    const windTags = windProjects.filter((p) => matchTag(p.newsTag, n.title)).map((p) => p.name);

    return {
      id: n.id,
      title: n.title,
      source: n.source,
      publishedAt: n.publishedAt.toISOString(),
      eventTypeId: n.eventTypeId,
      eventLabel: et?.label ?? null,
      eventIcon: et?.icon ?? "📰",
      eventColor: et?.color ?? "#86868B",
      impacts: merged,
      windTags,
      tone,
    };
  });

  return (
    <div>
      <BackBar label="返回经营主场" backHref="/" />

      {/* Hero */}
      <section className="rounded-[28px] bg-gradient-to-br from-stone-900 to-stone-800 text-white shadow-card p-6 sm:p-8 mb-5">
        <p className="text-[11px] font-semibold text-white/40 tracking-wide uppercase">情报资讯 · 同一个信息源</p>
        <h1 className="hero-title text-2xl sm:text-3xl mt-1">📡 情报资讯</h1>
        <p className="text-sm text-white/60 mt-2 leading-relaxed max-w-2xl">
          风口投资和股市共用同一批新闻：<b className="text-white">利好/利空会改写风口项目的升值概率</b>，
          也会通过事件矩阵传导到上市公司股价。看清楚再下注——当然，看清楚了也不一定有用。
        </p>
        <div className="flex flex-wrap gap-x-6 gap-y-1 mt-4 text-xs text-white/50">
          <span>市场 tick #{tickIndex}</span>
          <span>赛季 {season.weekKey}</span>
          <span>
            情报来源：{mine ? "你本轮刷新的情报" : "全局最近一批情报"}
          </span>
        </div>
      </section>

      {/* 操控舆论（方向4）：有局内 run 才可用——付费给自营公司带节奏 */}
      {run && (
        <div className="mb-5">
          <SpinDoctorPanel
            cash={run.cash}
            roundIndex={run.roundIndex}
            companyName={run.company?.name ?? ""}
            hasCompany={!!run.company && run.company.lines.length > 0}
            spinDoctor={run.spinDoctor}
            pendingLabel={run.spinDoctor?.pending?.title ?? null}
            neg={run.exposure?.neg ?? 0}
          />
        </div>
      )}

      <NewsBoard
        windNews={windNews}
        windNewsRound={windNewsRound}
        windNewsMine={mine}
        outlooks={outlooks}
        marketNews={marketNews}
        tickIndex={tickIndex}
      />

      {/* 出口 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-5">
        {[
          { href: "/", icon: "🎯", t: "去风口下注", d: "回经营主场押注" },
          { href: "/trade", icon: "📈", t: "去股市交易", d: "接盘或抄底" },
          { href: "/rank", icon: "🏆", t: "看破产榜", d: "比谁死得快" },
        ].map((x) => (
          <Link
            key={x.href}
            href={x.href}
            className="rounded-3xl bg-white shadow-card p-4 hover:shadow-cardhover transition"
          >
            <p className="text-2xl">{x.icon}</p>
            <p className="font-black mt-2 text-sm">{x.t}</p>
            <p className="text-[11px] text-applegray mt-0.5">{x.d}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** 题材关键词匹配（与 core/run.ts windNewsOutlook 同规则） */
function matchTag(newsTag: string, title: string): boolean {
  const keys = newsTag
    .split(/[·、,，/]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  return keys.some((k) => title.includes(k)) || title.includes(newsTag);
}
