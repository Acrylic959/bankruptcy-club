"use client";

// 登录 / 注册页（tab 切换）
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname, password }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "出错了");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-sm mx-auto py-6">
      <button
        onClick={() => router.back()}
        className="mb-5 inline-flex items-center gap-1 text-[13px] font-semibold text-applegray hover:text-stone-900 transition"
      >
        <span aria-hidden>‹</span> 返回
      </button>
      <div className="text-center mb-6">
        <p className="text-4xl mb-1">💼</p>
        <h1 className="hero-title text-3xl">大厂风云</h1>
        <p className="text-sm text-applegray mt-2">
          {mode === "login" ? "欢迎回来，接着边经营边烧钱冲综合榜" : "入会领 10 亿资产包，比谁烧得多又撑得久"}
        </p>
      </div>
      <div className="rounded-[28px] bg-white shadow-card p-6">
        <div className="flex gap-2 mb-5 rounded-full bg-stone-100 p-1">
          <button
            className={`flex-1 py-2 rounded-full font-bold transition ${mode === "login" ? "bg-primary text-white shadow-sm" : "text-stone-500"}`}
            onClick={() => setMode("login")}
          >
            老会员登录
          </button>
          <button
            className={`flex-1 py-2 rounded-full font-bold transition ${mode === "register" ? "bg-primary text-white shadow-sm" : "text-stone-500"}`}
            onClick={() => setMode("register")}
          >
            破产新星注册
          </button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <input
            className="w-full px-4 py-3 rounded-xl bg-stone-50 border border-stone-200 focus:border-primary outline-none text-sm"
            placeholder="破产代号（2~12 个字符）"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={12}
            required
          />
          <input
            className="w-full px-4 py-3 rounded-xl bg-stone-50 border border-stone-200 focus:border-primary outline-none text-sm"
            placeholder="密码（至少 6 位）"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
          {error && <p className="text-sm text-up font-bold">⚠️ {error}</p>}
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? "败家筹备中…" : mode === "login" ? "回俱乐部开败" : "入会 · 接手 10 亿资产包"}
          </button>
        </form>
        {mode === "register" && (
          <p className="text-xs text-stone-400 mt-3">
            入会后可领走一位大佬的 10 亿资产包来败光。全部为虚拟资产与梗化内容，纯属娱乐，与真实财富无关。
          </p>
        )}
      </div>
    </div>
  );
}
