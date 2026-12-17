import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getSessionPlayer } from "@/lib/auth";
import RunSummaryBar from "@/components/RunSummaryBar";
import SiteNav from "@/components/SiteNav";
import AutoRefresh from "@/components/AutoRefresh";

export const metadata: Metadata = {
  title: "大厂风云 · 烧钱不破产模拟",
  description: "领走一位大佬的 10 亿资产包，边经营边烧钱。烧钱冲榜、经营保命，撑到不破产才是真本事。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const player = await getSessionPlayer();
  return (
    <html lang="zh-CN">
      <body className="min-h-screen">
        <AutoRefresh />
        <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/70 border-b border-black/5">
          <div className="max-w-5xl mx-auto px-5 h-14 flex items-center justify-between gap-2">
            <SiteNav loggedIn={!!player} />
          </div>
        </header>
        <RunSummaryBar loggedIn={!!player} />
        <main className="max-w-5xl mx-auto px-5 py-8">{children}</main>
        <footer className="text-center text-xs text-applegray py-12 px-5 leading-relaxed border-t border-black/5 mt-10">
          <p className="font-semibold text-stone-500">大厂风云 — 纯属虚构娱乐</p>
          <p className="mt-1">
            本游戏所有公司、股价、CEO 均为主观杜撰的梗化内容，不构成任何投资建议；游戏资产与虚拟货币不代表任何真实财富。
          </p>
        </footer>
      </body>
    </html>
  );
}
