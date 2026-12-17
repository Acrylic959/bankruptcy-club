// 首页（破产俱乐部·主会场）：苹果式 hero + 新手引导 + 败家主场(RunPanel) + 快捷入口 + 今日接盘区
// 玩法入口集中在 RunPanel（回合制「下一轮」/风口投资/奢靡/贷款/今日事件卡）；交易收敛到 /trade 股市台。

import { db } from "@/lib/db";
import { getSessionPlayer } from "@/lib/auth";
import { getTickIndex } from "@/core/tick";
import { fmtPct } from "@/lib/format";
import CompanyBadge from "@/components/CompanyBadge";
import RunPanel from "@/components/RunPanel";
import BeginnersGuide from "@/components/BeginnersGuide";
import ToastHost from "@/components/ToastHost";
import LoginPrompt from "@/components/LoginPrompt";
import LogoutButton from "@/components/LogoutButton";
import Link from "next/link";
import DevTickButton from "@/components/DevTickButton";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const player = await getSessionPlayer();
  const tickIndex = await getTickIndex();

  const companies = await db.company.findMany({ orderBy: [{ listed: "desc" }, { basePrice: "desc" }] });
  const prevPrice = (historyJson: string) => {
    try {
      const h = JSON.parse(historyJson) as Array<{ t: number; p: number }>;
      return h.length >= 2 ? h[h.length - 2].p : h[0]?.p;
    } catch {
      return undefined;
    }
  };
  const movers = companies
    .filter((c) => c.listed)
    .map((c) => {
      const prev = prevPrice(c.priceHistoryJson);
      const chg = prev && prev > 0 ? (c.currentPrice - prev) / prev : 0;
      return { c, chg };
    })
    .sort((a, b) => a.chg - b.chg)
    .slice(0, 8);

  return (
    <>
      <ToastHost />

      {/* ============ 未登录：产品页 hero ============ */}
      {!player && (
        <>
          <section className="text-center pt-10 pb-8 px-2">
            <p className="text-[11px] font-bold text-primary uppercase tracking-widest">大厂风云 · 烧钱不破产模拟</p>
            <h1 className="hero-title text-4xl sm:text-5xl mt-3 leading-tight">
              领 10 亿资产包，<br className="sm:hidden" />烧得越猛、活得越久越牛。
            </h1>
            <p className="text-base text-applegray mt-4 max-w-lg mx-auto leading-relaxed">
              给你一位大佬的 10 亿资产包。烧钱涨排面、上烧钱榜，但一旦资不抵债就<b>翻车清零出局</b>——比谁能烧得多、又撑到不破产。
            </p>
            <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link href="/login" className="btn-primary px-8 py-3 text-base">💼 入会 · 接手 10 亿资产包</Link>
              <a href="#howto" className="text-sm font-semibold text-stone-500 hover:text-stone-800 underline underline-offset-4">
                怎么玩 ›
              </a>
            </div>
          </section>

          {/* 三栏卖点 */}
          <section className="grid sm:grid-cols-3 gap-4 py-6">
            {[
              { icon: "🎯", t: "风口投资", d: "看新闻押风口，多数血本无归，偶尔巨额头奖——烧钱也要讲眼光。" },
              { icon: "🛍️", t: "奢靡消费", d: "烧钱买曝光，每件都有喜剧故事和随机副作用。曝光度是烧钱榜的入场券。" },
              { icon: "🏆", t: "综合榜四榜", d: "身价 / 累计烧钱 / 曝光度 / 负债 四项分榜，综合分一较高下。破产翻车清零出局。" },
            ].map((x) => (
              <div key={x.t} className="rounded-3xl bg-white shadow-card p-6 text-center">
                <span className="text-3xl">{x.icon}</span>
                <p className="font-black mt-2">{x.t}</p>
                <p className="text-xs text-applegray mt-1 leading-relaxed">{x.d}</p>
              </div>
            ))}
          </section>

          {/* 新手指南锚点（拆成苹果式说明 + 简短清单） */}
          <section id="howto" className="rounded-3xl bg-white shadow-card p-6 sm:p-8">
            <h2 className="hero-title text-xl mb-4">怎么玩：烧钱冲榜 + 经营保命</h2>
            <ol className="space-y-3">
              {[
                ["领一位大佬的 10 亿资产包", "现金＋股票＋锁死的地产。这笔钱一半拿去烧、一半守住家底，撑到不破产。"],
                ["主动「下一轮」，看命运发牌", "点一次 = 过一天：风口开奖、现金日息、排面可能变现、地产收租，还抽今日 3 选 1 事件卡。每 5 轮综合榜刷新。"],
                ["烧钱来源多得很", "奢靡消费（买排面）、风口投资、银行借款、去股市追涨杀跌——都计入你的累计烧钱。"],
                ["烧太狠会翻车", "资不抵债（净资产 ≤ 0 或 负债率 > 90%）就破产：资产清算清零，成绩自动按「破产前一轮」定格上榜。"],
                ["一局没有收官", "经营到破产才算一局结束：成绩按破产前一轮定格、整季保留。想冲更高分？破产复活后新一局接着烧。"],
              ].map(([t, d], i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-stone-100 text-stone-500 text-sm font-black flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-bold text-sm">{t}</p>
                    <p className="text-xs text-applegray mt-0.5 leading-relaxed">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      {/* ============ 已登录：经营主场 ============ */}
      {player && (
        <>
          {/* 身份 hero */}
          <section className="rounded-[28px] bg-gradient-to-br from-stone-900 to-stone-800 text-white shadow-card p-6 sm:p-8 mb-5 overflow-hidden relative">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <p className="text-[11px] font-semibold text-white/40 tracking-wide uppercase">经营档案</p>
                <h1 className="hero-title text-2xl mt-0.5">
                  {player.nickname}
                  <span className="ml-3 text-sm font-bold text-primary align-middle">烧钱冲榜，经营保命</span>
                </h1>
                <p className="text-xs text-white/50 mt-1">当前全局市场 tick #{tickIndex}</p>
              </div>
              <LogoutButton />
            </div>
          </section>

          {/* 市场时钟：每 ~30s 自动推进 1 个市场 tick（股价/新闻自动刷新），按钮仅作加速用 */}
          <div className="flex items-center justify-between gap-3 flex-wrap rounded-2xl bg-white/60 border border-stone-200 px-4 py-2.5 mb-5">
            <p className="text-xs font-semibold text-stone-500">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse mr-1.5 align-middle" />
              市场 tick #{tickIndex} · 每 30 秒自动推进（新闻驱动股价 · 自动刷新），等不及可加速：
            </p>
            <DevTickButton />
          </div>

          {/* 新手指南（一次看完后可关闭） */}
          <div className="mb-5">
            <BeginnersGuide />
          </div>

          {/* 经营主场 */}
          <RunPanel loggedIn />

          {/* 快捷入口：专项深化页直达（经营闭环都在上方 RunPanel 里） */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6">
            {[
              { href: "/my/company", icon: "🏢", t: "我的公司", d: "业务线·营收·舆情" },
              { href: "/invest", icon: "🎯", t: "投资", d: "风口大盘·在途" },
              { href: "/bank", icon: "🏦", t: "银行", d: "授信·负债·解押" },
              { href: "/estate", icon: "🏠", t: "资产", d: "身家·地产·持股" },
              { href: "/news", icon: "📡", t: "情报资讯", d: "新闻下注·操控舆论" },
            ].map((x) => (
              <Link key={x.href} href={x.href} className="rounded-3xl bg-white shadow-card p-4 hover:shadow-cardhover transition">
                <p className="text-2xl">{x.icon}</p>
                <p className="font-black mt-2">{x.t}</p>
                <p className="text-[11px] text-applegray mt-0.5">{x.d}</p>
              </Link>
            ))}
          </div>

          {/* 今日接盘区（只读行情入口） */}
          <section className="mt-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-black text-stone-700">🐻 今日接盘区 · 跌幅榜</h2>
              <Link href="/trade" className="text-[13px] font-semibold text-primary hover:underline">进股市台 →</Link>
            </div>
            {movers.length === 0 ? (
              <div className="rounded-2xl bg-white p-5 text-sm text-applegray shadow-card">还没有已上市股票可接盘。</div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {movers.map(({ c, chg }) => (
                  <Link key={c.id} href={`/company/${c.id}`} className="rounded-2xl bg-white shadow-card p-3 flex items-center gap-2 hover:shadow-cardhover transition">
                    <CompanyBadge name={c.name} sector={c.sector} size={34} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold truncate">{c.name}</p>
                      <p className="text-xs">
                        <span className="font-bold">{c.currentPrice.toFixed(2)}</span>{" "}
                        <span className={chg >= 0 ? "text-up font-bold" : "text-down font-bold"}>{fmtPct(chg)}</span>
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
