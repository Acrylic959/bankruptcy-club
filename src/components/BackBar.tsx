"use client";

// 苹果式「返回上一级」导航：每级子页顶部统一放一个小型返回条
import { useRouter } from "next/navigation";

export default function BackBar({
  label = "返回",
  backHref,
}: {
  label?: string;
  backHref?: string;
}) {
  const router = useRouter();
  return (
    <div className="mb-4">
      {backHref ? (
        <a
          href={backHref}
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-stone-500 hover:text-stone-900 transition"
        >
          <span aria-hidden>‹</span> {label}
        </a>
      ) : (
        <button
          onClick={() => (history.length > 1 ? router.back() : router.push("/"))}
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-stone-500 hover:text-stone-900 transition"
        >
          <span aria-hidden>‹</span> {label}
        </button>
      )}
    </div>
  );
}
