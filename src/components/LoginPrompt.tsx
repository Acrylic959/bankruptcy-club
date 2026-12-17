"use client";

// 未登录提示条
import Link from "next/link";

export default function LoginPrompt() {
  return (
    <div className="card flex items-center justify-between gap-3 flex-wrap">
      <div>
        <p className="font-black">💸 欢迎加入大厂风云</p>
        <p className="text-sm text-stone-400 mt-0.5">
          领走一位大佬的 10 亿资产包，边经营边烧钱——烧得越猛越有排面，同时把公司经营到不破产，才是真本事。
        </p>
      </div>
      <div className="flex gap-2">
        <Link href="/login" className="btn-primary text-sm">登录 / 注册</Link>
      </div>
    </div>
  );
}
