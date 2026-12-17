// 新闻源接口与实现：NewsSource 可插拔，二期以新实现接入即可
// 首选 DailyHotApi（HTTP），失败时自动降级为内置模拟新闻库

import { FALLBACK_NEWS } from "./fallback";
import type { EventTypeId } from "@/config/tuning";

export interface RawNews {
  title: string;
  source: string;
  url: string;
  publishedAt: Date;
}

export interface NewsSource {
  name: string;
  /** 拉取一批新闻；失败应抛错，由管线决定降级 */
  fetchNews(): Promise<RawNews[]>;
}

/**
 * DailyHotApi 实现：GET {base}/weibo 返回 { data: [{ title, url, ... }] }
 * base 通过环境变量 DAILYHOT_API_URL 配置
 */
export class DailyHotApiSource implements NewsSource {
  name = "DailyHotApi";
  constructor(private baseUrl: string, private channel = "weibo") {}

  async fetchNews(): Promise<RawNews[]> {
    const res = await fetch(`${this.baseUrl}/${this.channel}`, {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`DailyHotApi HTTP ${res.status}`);
    const json = (await res.json()) as { data?: Array<{ title?: string; url?: string }> };
    const items = json.data ?? [];
    const now = new Date();
    const out: RawNews[] = [];
    for (const it of items) {
      if (!it.title || !it.url) continue;
      out.push({ title: it.title, source: "微博热搜", url: it.url, publishedAt: now });
    }
    if (out.length === 0) throw new Error("DailyHotApi 返回空数据");
    return out.slice(0, 30);
  }
}

/**
 * 极简 RSS 解析实现（36氪 / 新浪科技等），只提取 <item><title>/<link>，不引依赖
 */
export class RssSource implements NewsSource {
  name: string;
  constructor(name: string, private feedUrl: string) {
    this.name = name;
  }

  async fetchNews(): Promise<RawNews[]> {
    const res = await fetch(this.feedUrl, {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
      headers: { "User-Agent": "Mozilla/5.0 (dachang-fengyun)" },
    });
    if (!res.ok) throw new Error(`RSS HTTP ${res.status}`);
    const xml = await res.text();
    const out: RawNews[] = [];
    const itemRe = /<item>([\s\S]*?)<\/item>/g;
    let m: RegExpExecArray | null;
    while ((m = itemRe.exec(xml)) !== null) {
      const title = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/.exec(m[1])?.[1]?.trim();
      const link = /<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/.exec(m[1])?.[1]?.trim();
      if (title && link) out.push({ title, source: this.name, url: link, publishedAt: new Date() });
    }
    if (out.length === 0) throw new Error("RSS 解析结果为空");
    return out.slice(0, 30);
  }
}

/** 内置模拟新闻源：基于历史真实事件改写，按 tick 序号轮换，永不失败 */
export class FallbackSource implements NewsSource {
  name = "模拟新闻库";

  constructor(private tickIndex = 0) {}

  async fetchNews(): Promise<RawNews[]> {
    // 每 tick 轮换 6 条，保证新闻流持续有新鲜内容
    const pool = [...FALLBACK_NEWS];
    const start = (this.tickIndex * 6) % pool.length;
    const picked = Array.from({ length: Math.min(6, pool.length) }, (_, i) => pool[(start + i) % pool.length]);
    const now = new Date();
    return picked.map((n, i) => ({
      title: n.title,
      source: "号外通讯社",
      url: `fallback://${this.tickIndex}-${i}`, // 模拟 URL，保证 NewsItem.url 唯一
      publishedAt: now,
    }));
  }
}

/** 带 fallback 的抓取链：按顺序尝试，全部失败则用模拟新闻库 */
export async function fetchNewsWithFallback(tickIndex: number): Promise<{ news: RawNews[]; sourceName: string }> {
  const chain: NewsSource[] = [];
  if (process.env.DAILYHOT_API_URL) {
    chain.push(new DailyHotApiSource(process.env.DAILYHOT_API_URL));
  }
  chain.push(new RssSource("36氪快讯", "https://36kr.com/feed"));

  for (const s of chain) {
    try {
      const news = await s.fetchNews();
      return { news, sourceName: s.name };
    } catch {
      // 静默降级到下一个源
    }
  }
  const fb = new FallbackSource(tickIndex);
  return { news: await fb.fetchNews(), sourceName: fb.name };
}

// 供类型复用
export type { EventTypeId };
