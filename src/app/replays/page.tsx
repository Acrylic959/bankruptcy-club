// 死亡回放收藏册：全部破产回放（墓志铭 + 败因 + 点赞）
import { db } from "@/lib/db";
import { listReplays } from "@/core/runDb";
import { fmtAgo } from "@/lib/format";
import Link from "next/link";
import BackBar from "@/components/BackBar";

export const dynamic = "force-dynamic";

export default async function ReplaysPage() {
  const replays = await listReplays();

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <BackBar label="返回经营主场" backHref="/" />
      <div className="card">
        <h1 className="text-xl font-black mb-1">⚰️ 破产名人堂</h1>
        <p className="text-xs text-stone-400 mb-3">每一具商业残骸，都是一堂昂贵的课。</p>

        {replays.length === 0 ? (
          <p className="text-sm text-stone-400 text-center py-10">
            还没有人破产。要么是天才，要么还没玩到那个 tick。
          </p>
        ) : (
          <div className="space-y-3">
            {replays.map((r) => (
              <Link
                key={r.id}
                href={`/replays/${r.id}`}
                className="block bg-stone-50 rounded-xl p-4 hover:bg-stone-100 transition"
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="font-black">{r.codename}</span>
                  <span className="text-xs text-stone-400">· {r.nickname}</span>
                  <span className="ml-auto text-xs text-stone-400">{fmtAgo(r.createdAt)}</span>
                </div>
                <p className="text-sm text-stone-600 italic mb-2">「{r.epitaph}」</p>
                <div className="flex items-center gap-3 text-xs text-stone-500">
                  <span>曝光 {r.faceScore.toFixed(0)}</span>
                  <span>❤️ {r.likes}</span>
                  <span className="ml-auto">{r.causePie.length} 种败因</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
