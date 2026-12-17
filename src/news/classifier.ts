// 规则关键词新闻分类器（实现 NewsClassifier 接口）
// 二期可替换为 LLM 分类器，只需提供同名 classify 方法

import { COMPANY_SEED, EventTypeId } from "@/config/tuning";
import { RawNews } from "./source";

export interface ClassifiedNews {
  news: RawNews;
  eventTypeId: EventTypeId;
  /** 命中的公司 id 列表（一条新闻可关联多家） */
  companyIds: string[];
}

export interface NewsClassifier {
  classify(news: RawNews): ClassifiedNews | null;
}

// 事件类型关键词规则（命中即归类，优先级从上到下）
const RULES: Array<{ type: EventTypeId; keywords: string[] }> = [
  {
    type: "REGULATION",
    keywords: ["监管", "罚款", "约谈", "反垄断", "通报", "整改", "处罚", "禁令", "新规", "审查", "立案调查", "专项整治"],
  },
  {
    type: "SENTIMENT",
    keywords: ["道歉", "争议", "维权", "投诉", "起诉", "舆情", "口碑崩", "差评", "翻车", "塌房", "丑闻", "下架", "热搜第一"],
  },
  {
    type: "PERSONNEL",
    keywords: ["辞职", "离职", "卸任", "接任", "人事", "裁员", "高管变动", "聘任", "退休", "回归出任"],
  },
  {
    type: "PRODUCT",
    keywords: ["发布", "上线", "首发", "开售", "量产", "发布会", "新品", "预售", "爆款", "突破", "斩获订单", "出货量"],
  },
  {
    type: "MACRO",
    keywords: ["央行", "利率", "GDP", "通胀", "CPI", "消费券", "补贴", "降准", "经济数据", "出口数据", "以旧换新"],
  },
];

/** 分类：无法归类的返回 null（管线将丢弃，不硬造事件） */
export function classifyNews(news: RawNews): ClassifiedNews | null {
  const text = news.title;
  let matchedType: EventTypeId | null = null;
  for (const rule of RULES) {
    if (rule.keywords.some((k) => text.includes(k))) {
      matchedType = rule.type;
      break;
    }
  }
  if (!matchedType) return null;

  // 公司匹配：公司名及产品关键词命中
  const companyIds: string[] = [];
  for (const c of COMPANY_SEED) {
    if (c.keywords.some((k) => text.includes(k))) companyIds.push(c.id);
  }
  if (companyIds.length === 0) {
    // MACRO 类新闻若未命中具体公司，默认全平台类公司受影响（宏观雨露均沾）
    if (matchedType === "MACRO") {
      return { news, eventTypeId: matchedType, companyIds: COMPANY_SEED.filter((c) => c.sector === "PLATFORM").map((c) => c.id) };
    }
    return null; // 无法关联公司 → 丢弃，不硬造事件
  }
  return { news, eventTypeId: matchedType, companyIds };
}

/** 默认分类器实例 */
export const ruleClassifier: NewsClassifier = { classify: classifyNews };
