"use client";

// 极简「悬停提示」：把说明文字收进一个小 ⓘ / 问号图标，
// 鼠标悬停（或触摸长按）时浮现 tooltip，避免面板堆满大段文字、淹没操作按钮。
// 用法：把原本冗长的提示文字包进 <Hint tip="...">文字</Hint>，只留关键操作在按钮上。
import { useRef, useState } from "react";

export default function Hint({
  tip,
  children,
  className = "",
  labelClassName = "",
}: {
  tip: string;
  /** 被装饰的触发内容（图标 / 短词），不传则用默认 ⓘ */
  children?: React.ReactNode;
  className?: string;
  labelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = () => setOpen(true);
  const hide = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    setOpen(false);
  };
  // 触摸长按显示（约 450ms），抬指/移出后隐藏；避免点击事件抢焦
  const press = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(show, 450);
  };

  return (
    <span
      className={`relative inline-flex items-center ${className}`}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onTouchStart={press}
      onTouchEnd={hide}
      onTouchCancel={hide}
    >
      <span
        className={`cursor-help underline decoration-dotted underline-offset-2 text-inherit ${labelClassName}`}
      >
        {children ?? (
          <span
            aria-hidden
            className="inline-grid place-items-center w-3.5 h-3.5 rounded-full bg-black/10 text-[9px] font-black leading-none"
          >
            ?
          </span>
        )}
      </span>
      {open && (
        <span className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 z-50 w-52 sm:w-60 rounded-xl bg-stone-900 text-white text-[11px] leading-snug px-3 py-2 shadow-lg animate-float-in pointer-events-none">
          {tip}
        </span>
      )}
    </span>
  );
}
