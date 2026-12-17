"use client";

// 死亡回放分享图：Canvas 1080×1920 竖版 PNG
// 客户端生成，用户点击「保存分享图」下载

import { useEffect, useRef, useState } from "react";

export interface ReplayShareData {
  codename: string;
  nickname: string;
  epitaph: string;
  faceScore: number;
  likes: number;
  timeline: Array<{ t: number; v: number; label: string }>;
  causePie: Array<{ tag: string; label: string; amount: number }>;
  netWorthCurve: Array<{ t: number; v: number }>;
}

const W = 1080;
const H = 1920;

export default function ShareCard({ data }: { data: ReplayShareData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    draw();
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  function draw() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // 背景（暖白）
    ctx.fillStyle = "#FAF7F2";
    ctx.fillRect(0, 0, W, H);

    // 顶部装饰条
    ctx.fillStyle = "#E24B4A";
    ctx.fillRect(0, 0, W, 12);

    // 标题
    ctx.fillStyle = "#292524";
    ctx.font = "bold 56px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("破产名人堂", W / 2, 120);

    ctx.font = "bold 40px system-ui, sans-serif";
    ctx.fillStyle = "#78716c";
    ctx.fillText(`${data.codename} · ${data.nickname}`, W / 2, 190);

    // 墓志铭（居中，自动换行）
    ctx.fillStyle = "#44403c";
    ctx.font = "36px system-ui, sans-serif";
    const epitaph = `「${data.epitaph}」`;
    ctx.fillText(epitaph, W / 2, 280);

    // 关键数据
    ctx.font = "bold 34px system-ui, sans-serif";
    ctx.fillStyle = "#292524";
    ctx.fillText(`曝光度 ${data.faceScore.toFixed(0)}`, W / 2, 370);

    // 净资产曲线（若有）
    const curve = data.netWorthCurve;
    if (curve.length >= 2) {
      const cx = 80;
      const cy = 420;
      const cw = W - 160;
      const ch = 360;
      const maxV = Math.max(...curve.map((p) => p.v));
      const minV = Math.min(...curve.map((p) => p.v), 0);
      const range = maxV - minV || 1;

      // 背景框
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx, cy, cw, ch);

      // 曲线
      ctx.strokeStyle = "#E24B4A";
      ctx.lineWidth = 6;
      ctx.beginPath();
      curve.forEach((p, i) => {
        const x = cx + (i / (curve.length - 1)) * cw;
        const y = cy + ch - ((p.v - minV) / range) * ch;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // 标注「破产」
      ctx.fillStyle = "#E24B4A";
      ctx.font = "bold 28px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("💰 净资产曲线 → 破产", cx, cy + ch + 50);
    }

    // 败因饼图（文字列表）
    let y = 860;
    ctx.textAlign = "left";
    ctx.fillStyle = "#292524";
    ctx.font = "bold 36px system-ui, sans-serif";
    ctx.fillText("败因清单", 80, y);
    y += 60;

    const topCauses = data.causePie.slice(0, 5);
    ctx.font = "32px system-ui, sans-serif";
    for (const c of topCauses) {
      ctx.fillStyle = "#57534e";
      ctx.fillText(`• ${c.label}`, 100, y);
      ctx.fillStyle = "#E24B4A";
      ctx.textAlign = "right";
      ctx.fillText(`${(c.amount / 1e8).toFixed(2)} 亿`, W - 100, y);
      ctx.textAlign = "left";
      y += 55;
    }

    // 页脚红线
    ctx.fillStyle = "#a8a29e";
    ctx.font = "24px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("本游戏纯属虚构娱乐，不构成任何投资建议", W / 2, H - 60);
    ctx.fillText("《破产俱乐部》", W / 2, H - 20);
  }

  function download() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement("a");
    a.download = `破产回放-${data.codename}.png`;
    a.href = canvas.toDataURL("image/png");
    a.click();
  }

  return (
    <div className="space-y-3">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        className="w-full rounded-xl shadow-card"
      />
      {ready && (
        <button onClick={download} className="btn-primary w-full">
          📥 保存分享图
        </button>
      )}
    </div>
  );
}
