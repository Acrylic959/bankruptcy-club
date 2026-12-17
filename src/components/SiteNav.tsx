"use client";

// 站点导航：logo + 导航。桌面横排；手机端折叠为 ☰ 下拉（保证地产置业/名人堂等入口在窄屏不消失）
import Link from "next/link";
import { useState } from "react";

// 导航骨架（设计 6.3 定稿）：经营主场 / 情报资讯 / 我的公司 / 股市 / 投资 / 银行 / 资产 / 综合榜 / 名人大事记
// 经营主场(RunPanel)保留回合核心闭环；我的公司/投资/银行/资产为独立深化页，主场内对应卡片收敛为摘要+入口。
const LINKS = [
  { href: "/", label: "经营主场" },
  { href: "/news", label: "情报资讯" },
  { href: "/my/company", label: "我的公司" },
  { href: "/trade", label: "股市" },
  { href: "/invest", label: "投资" },
  { href: "/bank", label: "银行" },
  { href: "/estate", label: "资产" },
  { href: "/rank", label: "综合榜" },
  { href: "/replays", label: "名人大事记" },
];

export default function SiteNav({ loggedIn }: { loggedIn: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="w-full flex items-center justify-between gap-2">
      <Link href="/" className="font-black tracking-tight2 whitespace-nowrap flex items-center gap-2">
        <span className="w-6 h-6 rounded-lg bg-primary flex items-center justify-center text-white text-sm">风</span>
        <span className="text-[15px]">大厂风云</span>
      </Link>

      {/* 桌面（≥sm）横向导航 */}
      <nav className="hidden sm:flex items-center gap-1 text-sm font-semibold text-stone-600">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="px-3 py-1.5 rounded-full transition hover:bg-black/5 whitespace-nowrap">
            {l.label}
          </Link>
        ))}
        {loggedIn ? (
          <Link
            href="/me"
            className="ml-1 px-3 py-1.5 rounded-full bg-primary text-white shadow-sm hover:opacity-90 transition whitespace-nowrap"
          >
            我的档案
          </Link>
        ) : (
          <Link href="/login" className="ml-1 px-3 py-1.5 rounded-full border border-black/10 hover:bg-black/5 transition whitespace-nowrap">
            登录
          </Link>
        )}
      </nav>

      {/* 移动（<sm）☰ 下拉 */}
      <div className="sm:hidden relative">
        <button
          aria-label="打开导航菜单"
          onClick={() => setOpen((v) => !v)}
          className={`w-9 h-9 grid place-items-center rounded-full transition text-lg ${open ? "bg-black/10" : "hover:bg-black/5"}`}
        >
          ☰
        </button>
        {open && (
          <div className="absolute right-0 top-11 w-48 rounded-2xl bg-white shadow-xl border border-black/5 p-2 z-50 animate-fade-in">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="block px-3 py-2 rounded-xl text-sm font-semibold text-stone-700 hover:bg-black/5"
              >
                {l.label}
              </Link>
            ))}
            <div className="border-t border-black/5 my-1.5" />
            {loggedIn ? (
              <Link
                href="/me"
                onClick={() => setOpen(false)}
                className="block px-3 py-2 rounded-xl text-sm font-black text-white bg-primary hover:opacity-90"
              >
                我的档案
              </Link>
            ) : (
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="block px-3 py-2 rounded-xl text-sm font-bold text-stone-600 hover:bg-black/5"
              >
                登录 / 注册
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
