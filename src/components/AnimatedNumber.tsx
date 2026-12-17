"use client";

import { useEffect, useRef, useState } from "react";
import { fmtMoney, fmtInt } from "@/lib/format";

/** 数字滚动动画：值变化时先 pop 再滚动到新值 */
export default function AnimatedNumber({
  value,
  variant = "money",
  className = "",
}: {
  value: number;
  /** 注意：从 Server Component 传函数给 Client Component 会报错，故用字符串枚举 */
  variant?: "money" | "int";
  className?: string;
}) {
  const format = variant === "money" ? fmtMoney : fmtInt;
  const [display, setDisplay] = useState(value);
  const [popping, setPopping] = useState(false);
  const prev = useRef(value);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (prev.current === value) return;
    setPopping(true);
    const from = prev.current;
    const to = value;
    const start = performance.now();
    const dur = 500;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * eased);
      if (t < 1) {
        raf.current = requestAnimationFrame(step);
      } else {
        prev.current = to;
        setPopping(false);
      }
    };
    raf.current = requestAnimationFrame(step);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [value]);

  return <span className={`${className} ${popping ? "animate-pop" : ""} inline-block`}>{format(display)}</span>;
}
