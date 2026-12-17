// 死亡回放详情：墓志铭 + 净资产曲线 + 败因饼图 + 分享图 + 点赞
import { getDeathReplay } from "@/core/runDb";
import { fmtMoney } from "@/lib/format";
import { notFound } from "next/navigation";
import ShareCard from "@/components/ShareCard";
import LikeButton from "@/components/LikeButton";
import BackBar from "@/components/BackBar";

export const dynamic = "force-dynamic";

export default async function ReplayDetailPage({ params }: { params: { id: string } }) {
  const replay = await getDeathReplay(params.id);
  if (!replay) notFound();

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <BackBar label="返回名人堂" backHref="/replays" />
      <div className="card">
        <h1 className="text-xl font-black mb-1">⚰️ {replay.codename} 的破产回放</h1>
        <p className="text-xs text-stone-400 mb-3">{replay.nickname} · 破产于 {replay.createdAt.toLocaleDateString("zh-CN")}</p>

        <p className="text-lg font-bold text-stone-700 italic mb-4">「{replay.epitaph}」</p>

        <div className="grid grid-cols-2 gap-2 text-sm mb-4">
          <div className="bg-stone-50 rounded-xl p-3">
            <p className="text-xs text-stone-400">曝光度</p>
            <p className="font-black mt-0.5 text-lg">{replay.faceScore.toFixed(0)}</p>
          </div>
          <div className="bg-stone-50 rounded-xl p-3">
            <p className="text-xs text-stone-400">点赞</p>
            <p className="font-black mt-0.5 text-lg">❤️ {replay.likes}</p>
          </div>
        </div>

        <LikeButton replayId={replay.id} initialLikes={replay.likes} />

        {/* 败因饼图 */}
        {replay.causePie.length > 0 && (
          <div className="mt-4">
            <h2 className="font-black mb-2">📉 败因清单</h2>
            <div className="space-y-2">
              {replay.causePie.map((c) => {
                const max = replay.causePie[0].amount || 1;
                const pct = Math.round((c.amount / max) * 100);
                return (
                  <div key={c.tag}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-bold">{c.label}</span>
                      <span className="text-stone-500">¥{fmtMoney(c.amount)}</span>
                    </div>
                    <div className="h-2 bg-stone-100 rounded-full overflow-hidden">
                      <div className="h-full bg-down rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 关键节点 */}
        {replay.timeline.length > 0 && (
          <div className="mt-4">
            <h2 className="font-black mb-2">🕐 崩塌时间轴</h2>
            <div className="space-y-1.5">
              {replay.timeline.map((n, i) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  <span className="text-xs font-black text-down w-10 shrink-0">T{n.t}</span>
                  <span className="text-stone-500">¥{fmtMoney(n.v)}</span>
                  <span className="ml-auto text-stone-400">{n.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 分享图 */}
      <ShareCard
        data={{
          codename: replay.codename,
          nickname: replay.nickname,
          epitaph: replay.epitaph,
          faceScore: replay.faceScore,
          likes: replay.likes,
          timeline: replay.timeline,
          causePie: replay.causePie,
          netWorthCurve: replay.netWorthCurve ?? [],
        }}
      />
    </div>
  );
}
