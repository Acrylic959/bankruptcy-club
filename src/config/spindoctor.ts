// v4《大厂风云》操控舆论手段表（方向 4）
// 玩家在 /news「操控舆论」里付费炒作，每轮限 1 次行动。手段分两类：
//   网络舆论：短平快，撑流量/排面，性价比高但易被拆穿（水军反噬）
//   权威背书：重金慢热，长效信誉 / 强压负面
// 成功率 = baseRate × (1 + 排面加成)；成本计「烧钱榜」(burnTotal)。

export type SpinCategory = "net" | "authority";

export interface SpinTactic {
  id: string;
  emoji: string;
  name: string;
  category: SpinCategory;
  categoryLabel: string;
  blurb: string; // 按钮说明
  cost: number; // 单次成本（游戏币）
  baseRate: number; // 基础成功率 0~1
  backlash: boolean; // 失败是否「舆情反噬」（水军被拆穿等）
  /** v5 #6：该手段一次「成功」能降低的负面曝光(neg)点数。操控舆论目标=洗掉负面值。 */
  negClear: number;
  posTitle: string; // 成功生成的正面舆情标题（占位符 {tactic}）
  posDesc: string;
  failTitle: string; // 无效曝光的标题
  failDesc: string;
  order: number;
}

export const SPIN_TACTICS: SpinTactic[] = [
  {
    id: "launch",
    emoji: "🎤",
    name: "发布会",
    category: "net",
    categoryLabel: "网络舆论",
    blurb: "办一场声光电拉满的新品发布会，全网解读刷屏",
    cost: 80_000_000,
    baseRate: 0.82,
    backlash: false,
    negClear: 6,
    posTitle: "发布会封神",
    posDesc: "新品发布会刷屏全网，订单与关注度同步起飞。",
    failTitle: "发布会扑街",
    failDesc: "现场翻车、媒体没给眼神，热度虚高一场空。",
    order: 1,
  },
  {
    id: "waterarmy",
    emoji: "🌊",
    name: "雇水军",
    category: "net",
    categoryLabel: "网络舆论",
    blurb: "低价买一批号替你刷好评控评，最快见效",
    cost: 15_000_000,
    baseRate: 0.55,
    backlash: true,
    negClear: 3,
    posTitle: "好评如潮",
    posDesc: "评论区被带起节奏，路人跟风给你叫好。",
    failTitle: "水军被拆穿",
    failDesc: "水军名单被扒，评论区反而群嘲你「心虚」。",
    order: 2,
  },
  {
    id: "kol",
    emoji: "🧢",
    name: "请 KOL",
    category: "net",
    categoryLabel: "网络舆论",
    blurb: "给头部博主塞车马费，让他变着法夸你",
    cost: 40_000_000,
    baseRate: 0.72,
    backlash: false,
    negClear: 4,
    posTitle: "KOL 集体安利",
    posDesc: "几个大 V 轮番吹捧，你的产品成了「必须冲」。",
    failTitle: "恰饭翻车",
    failDesc: "博主太硬广被粉丝骂，路人缘反而掉了点。",
    order: 3,
  },
  {
    id: "sponsor",
    emoji: "🎪",
    name: "赞助活动",
    category: "net",
    categoryLabel: "网络舆论",
    blurb: "砸钱冠名大热赛事/节目，品牌好感细水长流",
    cost: 30_000_000,
    baseRate: 0.9,
    backlash: false,
    negClear: 5,
    posTitle: "出圈赞助",
    posDesc: "LOGO 刷屏各大活动，路人好感稳步累积。",
    failTitle: "赞助无感",
    failDesc: "活动热度一般，钱花了不少没砸出水花。",
    order: 4,
  },
  {
    id: "policy",
    emoji: "🏛️",
    name: "推动政策",
    category: "authority",
    categoryLabel: "权威背书",
    blurb: "重金游说，推动一条利好你行业的监管/政策落地",
    cost: 200_000_000,
    baseRate: 0.5,
    backlash: false,
    negClear: 10,
    posTitle: "政策红利",
    posDesc: "利好落地，全行业为之侧目，你被当作风向标。",
    failTitle: "游说碰壁",
    failDesc: "上面没买账，还落个「手伸太长」的话柄。",
    order: 5,
  },
  {
    id: "media",
    emoji: "📺",
    name: "权威媒体",
    category: "authority",
    categoryLabel: "权威背书",
    blurb: "上权威媒体做深度报道，把形象钉成「值得信任」",
    cost: 120_000_000,
    baseRate: 0.78,
    backlash: false,
    negClear: 8,
    posTitle: "权威背书",
    posDesc: "主流媒体深度报道，质疑声被压下去大半。",
    failTitle: "报道失焦",
    failDesc: "报道不痛不痒，钱花了热度没起来。",
    order: 6,
  },
];

export function spinTacticById(id: string): SpinTactic | undefined {
  return SPIN_TACTICS.find((t) => t.id === id);
}
