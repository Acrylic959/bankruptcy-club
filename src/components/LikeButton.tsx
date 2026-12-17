"use client";

// 点赞按钮：每个回放每个 IP 限 1 次（服务端防刷）
import { useState } from "react";

export default function LikeButton({ replayId, initialLikes }: { replayId: string; initialLikes: number }) {
  const [likes, setLikes] = useState(initialLikes);
  const [liked, setLiked] = useState(false);
  const [error, setError] = useState("");

  async function handleLike() {
    if (liked) return;
    try {
      const res = await fetch(`/api/replays/${replayId}`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "点赞失败");
        return;
      }
      setLikes(json.likes);
      setLiked(true);
    } catch {
      setError("网络异常，稍后再试");
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={handleLike}
        disabled={liked}
        className={`px-4 py-2 rounded-full font-bold text-sm transition ${
          liked ? "bg-stone-100 text-stone-400" : "bg-down/10 text-down hover:bg-down/20"
        }`}
      >
        {liked ? "已点赞" : "❤️ 点赞"}
      </button>
      <span className="text-sm text-stone-500 font-bold">{likes}</span>
      {error && <span className="text-xs text-down">{error}</span>}
    </div>
  );
}
