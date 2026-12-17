"use client";

// 大厂风云·新手指南：分步讲解玩法，一次看完可关闭，刷新不重复打扰
import { useEffect, useState } from "react";

const STEPS = [
  {
    icon: "🎟️",
    title: "第一步：领资产包开局",
    body: "点「大厂风云 · 开局」，挑一位大佬接手他的 10 亿资产包（现金＋股票＋锁死的地产）。这笔钱既要拿去烧，也要靠它把公司经营到不破产。",
  },
  {
    icon: "▶️",
    title: "第二步：点「下一轮」过一天",
    body: "回合制：点一次「下一轮」＝过一天。会结算你的风口投资开奖、收地产租金、现金拿每日利息，并为今天发 3 张事件卡。每 5 轮综合榜刷新一次。",
  },
  {
    icon: "🃏",
    title: "第三步：今日 3 选 1 事件卡",
    body: "每天发 3 张事件卡（背面朝上），点开挑 1 张翻开生效，另外 2 张作废。经营/舆情事件会带来营收或冲击——好的抓住，坏的对冲掉。",
  },
  {
    icon: "🎯",
    title: "第四步：烧钱冲榜 + 经营保命",
    body: "奢靡消费、风口投资、银行借款、股市追涨杀跌——都是「烧钱」的来源（涨排面、上烧钱榜）。但要小心：烧太狠或负债太高，资不抵债就破产翻车清零。",
  },
  {
    icon: "🏆",
    title: "第五步：撑到不破产，冲进综合榜",
    body: "综合榜比三项：身价(净资产)、累计烧钱、排面。烧钱猛又活得久才是真赢家。一局没有收官：烧到破产为止，成绩会按「破产前一轮」自动定格上榜、整季保留，复活后新一局从零重新冲榜。",
  },
];

const STORAGE_KEY = "dcfy_guide_dismissed_v2";

export default function BeginnersGuide() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) !== "1") {
        setOpen(true);
        setDismissed(false);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const closeForever = () => {
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
    setDismissed(true);
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        className="text-xs font-bold text-stone-400 hover:text-primary transition underline decoration-dotted"
        onClick={() => {
          setOpen(true);
          setDismissed(false);
        }}
      >
        ❓ 新手败家指南（点开复习）
      </button>
    );
  }

  const s = STEPS[step];

  return (
    <section className="card border-2 border-primary/30 !bg-gradient-to-br !from-primary-soft/60 to-white">
      {/* 顶部：步骤进度 */}
      <div className="flex items-center justify-between mb-3">
        <p className="font-black text-sm">📖 大厂风云 · 新手指南</p>
        <span className="text-xs text-stone-400 font-bold">
          {step + 1} / {STEPS.length}
        </span>
      </div>

      <div className="flex items-start gap-3 animate-float-in" key={step}>
        <span className="text-3xl shrink-0 mt-0.5">{s.icon}</span>
        <div className="min-w-0">
          <p className="font-black">{s.title}</p>
          <p className="text-sm text-stone-500 mt-1 leading-relaxed">{s.body}</p>
        </div>
      </div>

      {/* 进度点 */}
      <div className="flex gap-1.5 mt-3">
        {STEPS.map((_, i) => (
          <button
            key={i}
            aria-label={`第 ${i + 1} 步`}
            onClick={() => setStep(i)}
            className={`h-2 rounded-full transition-all ${i === step ? "w-6 bg-primary" : "w-2 bg-stone-300 hover:bg-stone-400"}`}
          />
        ))}
      </div>

      <div className="flex gap-2 mt-3">
        {step > 0 && (
          <button className="btn-ghost text-sm flex-1" onClick={() => setStep((v) => v - 1)}>
            上一步
          </button>
        )}
        {step < STEPS.length - 1 ? (
          <button className="btn-primary text-sm flex-1" onClick={() => setStep((v) => v + 1)}>
            下一步，开败 →
          </button>
        ) : (
          <button className="btn-primary text-sm flex-1" onClick={closeForever}>
            懂了，开始败家！💸
          </button>
        )}
        <button className="btn-ghost text-sm" onClick={closeForever}>
          跳过
        </button>
      </div>
    </section>
  );
}
