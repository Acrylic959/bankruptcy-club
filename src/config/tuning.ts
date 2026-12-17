// ============================================================
// 《大厂风云》调参中心 —— 所有 [TUNE] 数值只允许出现在本文件
// ⚠️ 以下数值均为未经验证的初值，需通过 scripts/simulate.ts 校准
// ============================================================

/** 游戏节拍 */
export const TICK_HOURS = 6; // 一个 tick = 6 小时 [TUNE]
export const START_CASH = 100_000; // 玩家初始现金（游戏币）[TUNE]

/** 交易 */
export const FEE_RATE = 0.001; // 双边手续费 0.1% [TUNE]
// 档位（百分比）。买入=股市「投资」档，统一 3 档：现金的 10%/20%/30%；
// 卖出独立成组（用仓位的 %），保留 100% 全清。
export const BUY_PRESETS = [0.1, 0.2, 0.3]; // 股市投资档位 [TUNE]
export const SELL_PRESETS = [0.25, 0.5, 1]; // 卖出档位（含 100% 清仓）[TUNE]
/** @deprecated 旧共用档位：保留别名供旧引用，新代码用 BUY_PRESETS / SELL_PRESETS */
export const TRADE_PRESETS = [0.1, 0.2, 0.3];
export const MAX_CONTEXT_BUTTONS = 4; // 新闻卡片上下文按钮上限

/** 股价引擎 */
export const MEAN_REVERSION = 0.05; // 均值回归系数 [TUNE]
export const NOISE_SD = 0.02; // 每 tick 随机噪声标准差（正态）[TUNE]
export const PRICE_FLOOR_RATIO = 0.45; // 价格下限 = basePrice × (1 − PRICE_FLOOR_RATIO)，即最多允许从基准跌 45%（v6-B：原 0.05=只许跌 5%，价格被地板钉死、波动空间趋近于 0）[TUNE]
export const EVENT_DECAY = [0.6, 0.3, 0.1]; // 事件 3-tick 衰减释放比例 [TUNE]
export const PRICE_HISTORY_MAX = 240; // 每家公司最多保留的价格点数

/** 贷款 */
export const LOAN_CREDIT_LIMIT = 1_000_000; // 授信上限 [TUNE]
export const LOAN_DAILY_RATE = 0.005; // 日利率 0.5%，tick 内按 6h 换算 0.125% [TUNE]
export const LOAN_TICK_RATE = LOAN_DAILY_RATE / (24 / TICK_HOURS); // 每 tick 利率
export const DEBT_WARN_RATIO = 0.7; // 负债/总资产 超过 70% 显示黄色警告 [TUNE]
export const DEBT_LIQUIDATION_RATIO = 0.9; // 超过 90% 强制平仓 [TUNE]

/** 事件影响幅度：强/中/弱 [TUNE]，利空在矩阵中取负 */
export const IMPACT_STRONG = 0.06;
export const IMPACT_MID = 0.03;
export const IMPACT_WEAK = 0.01;

/** 排行榜 */
export const WEEKLY_MIN_TRADES = 1; // 周榜只统计周内至少 N 笔交易的玩家（防空仓躺平）[TUNE]
export const FEED_DELAY_TICKS = 1; // 操作金额延迟 N 个 tick 可见 [TUNE]
export const FEED_SIZE = 50; // 全局 feed 展示条数

// ------------------------------------------------------------
// 事件类型 × 板块 影响矩阵（初值，待校准）
// 值为 signed magnitude：正=利好，负=利空
// PERSONNEL 按惯例整体偏利空（人事动荡通常压制股价）
// ------------------------------------------------------------
export type Sector = "PLATFORM" | "HARDWARE" | "CONTENT" | "GAMING";
export type EventTypeId =
  | "REGULATION"
  | "PRODUCT"
  | "PERSONNEL"
  | "SENTIMENT"
  | "MACRO";

export const EVENT_TYPES: Record<EventTypeId, { label: string; color: string; icon: string }> = {
  REGULATION: { label: "监管收紧", color: "#8B5CF6", icon: "⚖️" },
  PRODUCT: { label: "爆款产品", color: "#F97316", icon: "🚀" },
  PERSONNEL: { label: "人事变动", color: "#0EA5E9", icon: "👔" },
  SENTIMENT: { label: "舆情危机", color: "#E24B4A", icon: "🔥" },
  MACRO: { label: "宏观周期", color: "#1D9E75", icon: "🌊" },
};

export const EVENT_MATRIX: Record<EventTypeId, Record<Sector, number>> = {
  REGULATION: { PLATFORM: -0.06, HARDWARE: -0.01, CONTENT: -0.06, GAMING: -0.03 },
  PRODUCT: { PLATFORM: 0.03, HARDWARE: 0.06, CONTENT: 0.06, GAMING: 0.06 },
  PERSONNEL: { PLATFORM: -0.03, HARDWARE: -0.03, CONTENT: -0.03, GAMING: -0.01 },
  SENTIMENT: { PLATFORM: -0.03, HARDWARE: -0.01, CONTENT: -0.06, GAMING: -0.03 },
  MACRO: { PLATFORM: 0.03, HARDWARE: 0.03, CONTENT: 0.01, GAMING: 0.01 },
};

// ------------------------------------------------------------
// 公司 seed 表（28 家）：basePrice 按"真实市值/估值相对比例"缩放 [TUNE]
// keywords 用于新闻关键词匹配公司（含别名/产品名）
// ------------------------------------------------------------
export interface CompanySeed {
  id: string;
  name: string;
  listed: boolean;
  sector: Sector;
  basePrice: number;
  keywords: string[];
  /** v5 #7 控股：总股本（控股% 分母，0=该公司不参与控股机制） */
  totalShares?: number;
  /** v5 #7 控股：该上市公司对应的控股 CEO 角色 id（唯一），用于开局注入 51% 控股权 */
  controllerCeoId?: string;
}

export const COMPANY_SEED: CompanySeed[] = [
  // —— 已上市 11 家 ——
  { id: "tencent", name: "腾讯", listed: true, sector: "PLATFORM", basePrice: 1000, keywords: ["腾讯", "微信", "王者荣耀", "和平精英"], totalShares: 784_313, controllerCeoId: "xiaoma" },
  { id: "alibaba", name: "阿里", listed: true, sector: "PLATFORM", basePrice: 800, keywords: ["阿里", "淘宝", "天猫", "菜鸟", "通义千问"], totalShares: 1_225_490, controllerCeoId: "malaoshi" },
  { id: "xiaomi", name: "小米", listed: true, sector: "HARDWARE", basePrice: 300, keywords: ["小米", "Redmi", "米家", "小米汽车", "SU7"], totalShares: 1_960_784, controllerCeoId: "leizong" },
  { id: "netease", name: "网易", listed: true, sector: "GAMING", basePrice: 600, keywords: ["网易", "梦幻西游", "蛋仔派对"] },
  { id: "jd", name: "京东", listed: true, sector: "PLATFORM", basePrice: 400, keywords: ["京东", "京东物流"], totalShares: 1_470_588, controllerCeoId: "qiangzi" },
  { id: "baidu", name: "百度", listed: true, sector: "PLATFORM", basePrice: 300, keywords: ["百度", "文心一言", "萝卜快跑"] },
  { id: "kuaishou", name: "快手", listed: true, sector: "PLATFORM", basePrice: 150, keywords: ["快手"] },
  { id: "pinduoduo", name: "拼多多", listed: true, sector: "PLATFORM", basePrice: 1200, keywords: ["拼多多", "Temu"] },
  { id: "bilibili", name: "B站", listed: true, sector: "CONTENT", basePrice: 80, keywords: ["B站", "哔哩哔哩", "bilibili"] },
  { id: "meituan", name: "美团", listed: true, sector: "PLATFORM", basePrice: 500, keywords: ["美团", "大众点评"] },
  { id: "weibo", name: "微博", listed: true, sector: "CONTENT", basePrice: 100, keywords: ["微博", "热搜"] },
  // —— v6 替换妖股：新增 8 家现实上市大厂股（妖股机制整体下线）——
  { id: "byd", name: "比亚迪", listed: true, sector: "HARDWARE", basePrice: 300, keywords: ["比亚迪", "仰望", "刀片电池"] },
  { id: "lixiang", name: "理想汽车", listed: true, sector: "HARDWARE", basePrice: 200, keywords: ["理想汽车", "理想", "增程"] },
  { id: "nio", name: "蔚来", listed: true, sector: "HARDWARE", basePrice: 60, keywords: ["蔚来", "NIO", "换电站"] },
  { id: "xpeng", name: "小鹏汽车", listed: true, sector: "HARDWARE", basePrice: 80, keywords: ["小鹏", "XNGP", "飞行汽车"] },
  { id: "smic", name: "中芯国际", listed: true, sector: "HARDWARE", basePrice: 90, keywords: ["中芯国际", "晶圆代工", "先进制程"] },
  { id: "iqiyi", name: "爱奇艺", listed: true, sector: "CONTENT", basePrice: 60, keywords: ["爱奇艺", "迷雾剧场", "长视频"] },
  { id: "ctrip", name: "携程", listed: true, sector: "PLATFORM", basePrice: 500, keywords: ["携程", "去哪儿", "旅游复苏"] },
  { id: "sf", name: "顺丰控股", listed: true, sector: "PLATFORM", basePrice: 60, keywords: ["顺丰", "时效快递", "鄂州机场"] },
  // —— 未上市 9 家 ——
  // yiming 控股字节（未上市龙头，控股=其创始控制权）
  { id: "bytedance", name: "字节跳动", listed: false, sector: "PLATFORM", basePrice: 2000, keywords: ["字节跳动", "抖音", "TikTok", "豆包"], totalShares: 196_078, controllerCeoId: "yiming" },
  { id: "huawei", name: "华为", listed: false, sector: "HARDWARE", basePrice: 3000, keywords: ["华为", "鸿蒙", "Mate", "昇腾"] },
  { id: "mihoyo", name: "米哈游", listed: false, sector: "GAMING", basePrice: 800, keywords: ["米哈游", "原神", "崩坏", "星穹铁道", "绝区零"] },
  { id: "dji", name: "大疆", listed: false, sector: "HARDWARE", basePrice: 1000, keywords: ["大疆", "无人机", "DJI"] },
  { id: "xiaohongshu", name: "小红书", listed: false, sector: "PLATFORM", basePrice: 300, keywords: ["小红书", "种草"] },
  { id: "lenovo", name: "联想", listed: false, sector: "HARDWARE", basePrice: 150, keywords: ["联想", "ThinkPad"] },
  { id: "iflytek", name: "科大讯飞", listed: false, sector: "HARDWARE", basePrice: 200, keywords: ["科大讯飞", "讯飞"] },
  { id: "sensetime", name: "商汤", listed: false, sector: "CONTENT", basePrice: 100, keywords: ["商汤", "SenseTime"] },
  { id: "horizon", name: "地平线", listed: false, sector: "HARDWARE", basePrice: 120, keywords: ["地平线", "征程"] },
  // —— v5 #7 新增控股上市公司（未上市、不入公开交易市场，仅作「控股公司」存在，避免扩市扩容）——
  { id: "leshi", name: "乐视", listed: false, sector: "CONTENT", basePrice: 90, keywords: ["乐视", "雾都生态"], totalShares: 4_358_000, controllerCeoId: "jiaolaoban" },
  { id: "jiaofriend", name: "交个朋友", listed: false, sector: "CONTENT", basePrice: 70, keywords: ["锤子", "坚果", "交个朋友"], totalShares: 5_600_000, controllerCeoId: "laoluo" },
];

/** 板块专属底色（公司标识色块用） */
export const SECTOR_COLORS: Record<Sector | "MEME", { bg: string; label: string }> = {
  PLATFORM: { bg: "#F97316", label: "平台" },
  HARDWARE: { bg: "#0EA5E9", label: "硬件" },
  CONTENT: { bg: "#8B5CF6", label: "内容" },
  GAMING: { bg: "#E24B4A", label: "游戏" },
  MEME: { bg: "#EC4899", label: "妖股" },
};

// ============================================================
// v2《破产俱乐部》增量调参区 —— 目标函数反转：亏光 10 亿最快
// ============================================================

/** 资产包与赛季 */
export const PACK_TOTAL = 1_000_000_000; // 资产包总额 10 亿 [TUNE]
export const REVIVES_PER_SEASON = 3; // 每周（赛季）复活次数 [TUNE]

/** 破产判定（替代 v1 强平） */
export const DEBT_BANKRUPT_RATIO = 0.9; // 负债/总资产 > 90% 直接触发破产判定 [TUNE]
/**
 * 「先结算后判定」宽限期：市场 tick / 事件卡发现资不抵债时**不立即判死**，
 * 只打上待判定标记，等玩家推「下一轮」把本轮所有收支（风口开奖/租金/利息/排面变现/事件卡）结算完再定生死。
 * 若玩家连续 BANKRUPT_GRACE_TICKS 个 tick 仍不推轮（等于放弃本轮结算），才由市场 tick 判死，防止无限拖延。
 */
export const BANKRUPT_GRACE_TICKS = 2; // [TUNE]

/** 排水口 1：妖股（PriceModifier 插件） */
export const MEME_CRASH_CHANCE = 0.9; // 每 tick 阴跌概率 [TUNE]
export const MEME_CRASH_RANGE: [number, number] = [-0.15, -0.05]; // 阴跌幅度区间 [TUNE]
export const MEME_PUMP_CHANCE = 0.1; // 每 tick 妖涨概率 [TUNE]
export const MEME_PUMP_RANGE: [number, number] = [0.3, 0.8]; // 妖涨幅度区间 [TUNE]
export const JINX_CRASH_CHANCE = 0.95; // 老罗冥灯：妖跌概率提至 95%（妖涨不变）[TUNE]

/** 排水口 2：风口盲盒 */
export const BLIND_BOX_ZERO_RATE = 0.85; // 归零概率，其余回本 [TUNE]
export const BLIND_BOX_RETURN_MULT = 1; // 回本倍率（非归零时返还 投入×倍率）[TUNE]
export const COURAGE_BOX_MULT = 0.5; // 雷总技能「头铁接盘」：风口投资回本/头奖上限 ×0.5（亏多一半）[TUNE]

/** CEO 技能「败家化」系数 */
export const CARD_PREVIEW_DOOM_BOOST = 1.2; // 一鸣「算法推荐」：翻开的厄运卡现金/估值/负债效果 ×1.2
export const OFFSHORE_FEE_RATE = 0.3; // 贾老板「下周回国」：好运到账的现金被跑路中介抽走 30%
export const HYPE_MARKUP = 2; // 小马「一掷千金」：热搜/公关类奢靡价格 ×2
export const FACE_TAX_MULT = 1.5; // 校长「首席体验官」：奢靡消费额外付 50% 服务费（排面仍 ×2）

/** 排水口 3：奢靡消费 */
export const SPLURGE_SLOTS = 1; // 默认槽位数 [TUNE]
export const NOBLE_HIRE_EXTRA_SLOTS = 1; // 强子技能：额外槽位 [TUNE]
export const SPLURGE_COOLDOWN_HOURS = 24; // 每槽位冷却 1 自然日 [TUNE]

/** 排水口 5：贷款加杠杆（v2 大佬体量） */
export const V2_CREDIT_LIMIT = 500_000_000; // [deprecated·由抵押授信取代] 旧固定授信
// [v4 用户裁决「借款不设上限」：已删除 DEBT_HARD_CAP(30亿负债硬顶) 与 REPAY_CREDIT_MAX(10亿加分封顶)。
//  授信只由「可抵押物价值 × 杠杆乘数(+还款加分)」决定，无固定天花板，靠负债率/破产兜底。]

/** 抵押授信（拟真加杠杆）：各类资产按抵押率折算可押价值，授信 = 可押价值 × 杠杆乘数 */
export const COLLATERAL_RATE_CASH = 1.0; // 现金（含借来的）可 100% 再抵押 [TUNE]
export const COLLATERAL_RATE_STOCK = 0.7; // 正股 70% [TUNE]
export const COLLATERAL_RATE_LOCKED = 0.5; // 锁定股权 50% [TUNE]
export const COLLATERAL_RATE_ESTATE = 0.6; // 不动产 60% [TUNE]
export const LEVERAGE_MULT = 1.5; // 杠杆乘数：重复质押可滚出更多额度（无固定上限，仅由可押价值决定）[TUNE]

/**
 * 还款信用加分：每还 1 元，总授信 +2.0 元。
 * 之所以 > LEVERAGE_MULT(1.5)：还钱会把现金（抵押率 100% × 杠杆 1.5）也还掉，
 * 只有加分高于 1.5 才能让「总授信」真的随还款上升，而不是越还越缩。
 * [v4 无上限：加分不设封顶]
 */
export const REPAY_CREDIT_MULT = 2.0; // [TUNE]

/** 排水口 6：现金通胀税 */
export const INFLATION_TAX_PER_TICK = 0.005; // 每 tick 现金 −0.5%（约每周 −8%）[TUNE]

/** 躺平惩罚（「闲得发慌」机制）：连续无操作触发的强制亏损，逼玩家主动败家 */
export const IDLE_PENALTY_TICKS = 4; // 连续 N tick（=1 天）无操作触发「闲得发慌」罚没 [TUNE]
export const IDLE_PENALTY_RATE = 0.5; // 每次罚没：净资产 × 50%（老板闲得发慌，家底腰斩）[TUNE]
export const IDLE_BANKRUPT_TICKS = 8; // 连续 2N tick（=2 天）仍无操作 → 直接破产（老板彻底摆烂）[TUNE]

/** 进水口：地产租金 */
export const ESTATE_WEEKLY_RENT_RATE = 0.02; // 地产租金 2%/周 [TUNE]

// ------------------------------------------------------------
// 玩家回合制（「下一轮」）：round 是玩家自己的操作节拍，与全局市场 tick 并行
// ------------------------------------------------------------
/** 排面「变现/分红」收益：排面越高，每轮触发随机回血的概率越高、金额越大 */
export const FACE_PERK_TIERS: Array<{ min: number; pct: number; maxChance: number }> = [
  // min=排面门槛；触发概率 = min(maxChance, base + 阶梯)；回血 = max(固定, 净资产×pct)
  { min: 50, pct: 0.002, maxChance: 0.15 },
  { min: 200, pct: 0.004, maxChance: 0.3 },
  { min: 500, pct: 0.006, maxChance: 0.45 },
  { min: 1200, pct: 0.01, maxChance: 0.6 },
];
export const FACE_PERK_MIN_CASH = 1_000_000; // 触发时至少回血这么多（避免太少没感觉）[TUNE]

/** 每轮地产租金（进水口）：把周租金按「每轮≈1 天」摊派 */
export const ROUNDS_PER_WEEK = 7; // 一周 ≈ 7 轮（玩家回合制下每轮当作一天）[TUNE]

/** 现金每日固定利息（进水口，轻量）：每过一轮/一天，现金 × 利率 自动记息 */
export const CASH_INTEREST_PER_ROUND = 0.05; // 现金日息 5%/轮 [TUNE]（v3 上调：鼓励持币对抗杠杆螺旋）

/** 风口投资每周轮换：每周展示的项目数量 */
export const WIND_PROJECTS_PER_WEEK = 6; // 每周从风口池抽 N 个 [TUNE]

/** 风口投资「巨额收益(头奖)」：在归零与普通回报之外，留一小段概率给超大倍率 */
export const WIND_JACKPOT_MULT: [number, number] = [4, 12]; // 头奖回本倍率区间（可覆盖到数亿级）[TUNE]

/** 风口 v3：新闻联动 + 股权返还 */
export const WIND_NEWS_IMPACT = 0.05; // 每条匹配新闻对「归零率」的影响：利好 −5%、利空 +5% [TUNE]
export const WIND_NEWS_MAX_SHIFT = 0.2; // 新闻带来的总偏移上限 ±20% [TUNE]
export const WIND_NEWS_PER_ROUND = 6; // 每轮刷新新闻条数 [TUNE]
export const WIND_EQUITY_BACK = 0.08; // 无论输赢，都按投入额 8% 返还「项目股权」[TUNE]

/** 奢靡消费冷却：按「轮」计（原来按 1 自然日，改玩家 3 轮） */
export const SPLURGE_COOLDOWN_ROUNDS = 3; // [deprecated·由每轮限购取代] 旧冷却

/** 奢靡消费 v2：每轮限购 + 现金额度制 */
export const SPLURGE_PER_ROUND_LIMIT = 1; // 每轮可买件数 [TUNE]
export const SPLURGE_QUOTA_PCT = 0.1; // 每轮新增额度 = 当下现金 × 10% [TUNE]
export const SPLURGE_QUOTA_MAX_CARRY_ROUNDS = 5; // 未花完额度逐轮叠加结转，最多累计 5 轮的额度 [TUNE]
export const SPLURGE_ROTATE_ROUNDS = 3; // 商品卡池每 3 轮随机更换 [TUNE]
export const SPLURGE_POOL_SIZE = 9; // 每期卡池上架件数 [TUNE]

/** 流量变现：排面达到阈值后，每轮按净资产比例的被动进账 */
export const FLOW_MONETIZE_THRESHOLD = 500; // 排面阈值 [TUNE]
export const FLOW_MONETIZE_RATE = 0.005; // 每轮进账 = 净资产 × 0.5% [TUNE]
export const FLOW_MONETIZE_MIN = 1_000_000; // 触发时至少进账（无感就别叫变现）[TUNE]

/** 不动产拍卖抵押：送拍先拿抵押款，下轮开锤——大概率升值成交，小概率流拍贬值 */
export const AUCTION_PLEDGE_RATE = 0.5; // 送拍即时到账抵押款 = 估值 × 50% [TUNE]
export const AUCTION_WIN_RATE = 0.75; // 开锤升值成交概率 [TUNE]
export const AUCTION_WIN_MULT: [number, number] = [1.3, 2.2]; // 成交价倍率区间 [TUNE]
export const AUCTION_FAIL_MULT: [number, number] = [0.4, 0.7]; // 流拍后估值缩水区间 [TUNE]
export const AUCTION_SETTLE_RATE = 0.9; // 成交结算比例：拍卖行抽 10% 佣金 [TUNE]
export const AUCTION_FEE_RATE = 0.02; // 流拍手续费 = 原估值 × 2%（计入负债）[TUNE]

/** 风口投资 v2：每 3 轮轮换 + 资产百分比档位 */
export const WIND_ROTATE_ROUNDS = 3; // 项目池每 3 轮更换 [TUNE]
export const WIND_PCT_TIERS = [0.1, 0.2, 0.3]; // 风口投资档位：现金的 10% / 20% / 30% [TUNE]

/** 事件卡（桌游层） */
export const CARDS_PER_SEASON_WEEK = 5; // 每周自动发放 5 张 [TUNE]
export const DOOM_TO_LUCK_RATIO = 1; // 厄运 : 好运 = 1 : 1（好坏各 50%）[TUNE]
export const OFFSHORE_FREEZE_DAYS = 3; // 贾老板技能：资产冻结 3 自然日 [TUNE]
export const REROLL_LIMIT_PER_WEEK = 1; // 马老师重抽：每周 1 次 [TUNE]
export const CARDS_SETTLE_TICKS = 1; // 事件卡发放后延迟 N tick 自动结算（未重抽/未离岸）[TUNE]
export const CARD_PREVIEW_ACCURACY = 0.78; // 一鸣「算法预判」：今日 3选1 背卡的预判方向命中真实类型的概率（0.78≈八成看准）[TUNE]

/** 死亡回放与花样榜 */
export const VARIETY_LIKE_DIVISOR = 10; // 花样榜：败因种类数 × (1 + 点赞数/10) [TUNE]
export const SHARE_CARD_WIDTH = 1080; // 分享图竖版宽 [TUNE]
export const SHARE_CARD_HEIGHT = 1920; // 分享图竖版高 [TUNE]

/** 关键节点挑选：死亡回放取前 N 个关键事件 [TUNE] */
export const REPLAY_KEY_NODES = 5;

// ------------------------------------------------------------
// v4 · 自营公司 + 多业务线（方向 2）
// 每位 CEO 一家私有自营公司，挂 3 条业务线；每轮营收进现金(进水口)，估值计入身价
// ------------------------------------------------------------
/** 初始业务线档位 */
export const COMPANY_START_LV = 1; // 每条业务线初始档位 [TUNE]
/** 营收公式缩放：营收 = 基准 × 档位加成 × 行业景气 × 舆情系数 − 运营成本 */
export const BIZ_LV_MULT = 1.5; // 档位加成：每升 1 档营收 ×1.5（用于 Lv 推进的乘数底）
/** 每轮营收约占公司基线估值的比例（估值折现到现金的速度）[TUNE] */
export const BIZ_REVENUE_ANNUAL_RATE = 0.25; // 年化营收率（每轮 ≈ 1/365 年；用 ROUNDS_PER_WEEK 摊到每轮）
/** 运营成本：随档位上升（成长不免费）[TUNE] */
export const BIZ_OPEX_RATE = 0.18; // 每轮运营成本 = 公司基线估值 × 该比例（基准营收需覆盖成本才有净流入）
/** 行业景气波动幅度 [TUNE] */
export const BIZ_DRIFT_SD = 0.12; // 每轮行业景气系数随机波动 ±12% 左右
/** 公司估值倍数（用于从"现金流折现"显示估值）——估值 ≈ 年化净营收 × 倍数 */
export const COMPANY_VALUATION_MULT = 8; // [TUNE]
/** 排面 → 舆情：每轮负面/正面舆情的触发基准与阈值 [TUNE] */
export const FACE_OPINION_BASE = 0.05; // 基础舆情事件概率（每轮）
export const FACE_OPINION_SCALE = 0.00012; // 每点排面对舆情概率的额外贡献
export const FACE_OPINION_CAP = 0.45; // 舆情单轮总触发概率上限
export const FACE_OPINION_CEIL = 300; // 排面超过此值后，负面(枪打出头鸟)概率超过正面
/** 舆情对营收/估值的影响 [TUNE] */
export const OPINION_POS_REVENUE = 0.45; // 正面舆情：本轮公司净营收 ×(1+)
export const OPINION_NEG_REVENUE = 0.4; // 负面舆情：本轮净营收 ×(1−)
export const OPINION_NEG_VALUATION = 0.06; // 负面舆情：公司估值 ×(1−)
export const OPINION_NEG_FACE = 30; // 负面舆情：排面反噬（扣减排面）
export const OPINION_NEG_FACE_CAP = 0.15; // 负面扣排面不超过当前排面 15%
/** 舆情后冷却：抽中一次舆情后，短 CD 内不再连续抽（避免连刷）[TUNE] */
export const OPINION_COOLDOWN_ROUNDS = 1;

// ------------------------------------------------------------
// v4 · 操控舆论（方向 4）：玩家主动付费炒作，每轮限 1 次行动
// ------------------------------------------------------------
/** 成功率受排面加成上限：成功率 × (1 + 排面加成)，加成随排面逼近该系数 */
export const SPIN_FACE_BONUS_CAP = 0.5; // 排面对成功率的最大加成比例 [TUNE]
/** 排面换算基准：排面达到该值时获得满额 SPIN_FACE_BONUS_CAP */
export const SPIN_FACE_REF = 300;
/** 手段成本与成功率的基础基准（单项手段的具体值见 config/spindoctor.ts） */
export const SPIN_ONE_PER_ROUND = true; // 操控舆论每轮限 1 次行动
/** 水军等低质手段被识破后的「舆情反噬」排面折损 */
export const SPIN_BACKLASH_FACE_CAP = 0.1; // 反噬扣排面 ≤ 当前排面 10% [TUNE]
/** 主动正面舆情对排面的小幅加成（成功手段附带，激励「越炒作越有排面」） */
export const SPIN_SUCCESS_FACE_BONUS = 8; // 成功一次操控 +N 排面 [TUNE]
/** 失败（无效曝光）的排面折损 */
export const SPIN_FAIL_FACE_PENALTY = 4; // [TUNE]

// ------------------------------------------------------------
// v5 批次 A · 地产市场轮换（#9 省会地标）：市场购置池按轮次换血
// ------------------------------------------------------------
export const ESTATE_ROTATE_ROUNDS = 3; // 购置市场每 3 轮换一批上架地标 [TUNE]
export const ESTATE_POOL_SIZE = 8; // 每期购置市场上架件数 [TUNE]

// ------------------------------------------------------------
// v5 #6 · 曝光度正/负子项（排面→曝光度；负面值独立负担维度，服务 C(#7)/D(#8)）
// faceScore 仍为净曝光度引擎量，不动；本区只管「负面值」累计与随机负面事件。
// ------------------------------------------------------------
export const NEG_TRIGGER_THRESHOLD = 60; // 负面曝光 ≥ 该值才开始每轮随机触发负面事件 [TUNE]
export const NEG_TRIGGER_BASE_CHANCE = 0.18; // 负面过高时每轮触发随机负面事件的基础概率 [TUNE]
export const NEG_TRIGGER_MAX_CHANCE = 0.6; // 概率上限（neg 很高时逼近） [TUNE]
export const NEG_TRIGGER_COOLDOWN_ROUNDS = 2; // 触发一次随机负面事件后冷却 N 轮，避免连刷 [TUNE]
export const NEG_RANDOM_EVENT_NEG = 8; // 触发随机负面事件额外 +neg [TUNE]
export const NEG_RANDOM_EVENT_FACE = 12; // 触发随机负面事件扣净曝光度（排面） [TUNE]
export const NEG_OPINION_BACKLASH = 6; // 每被「负面舆情(公司翻车横幅)」波及一次 +neg [TUNE]
export const NEG_SPIN_SUCCESS_REDUCE = 12; // 操控舆论「澄清公关」成功：−neg [TUNE]
export const NEG_SPIN_FAIL_ADD = 3; // 「澄清公关」失败(被当狡辩)：+neg [TUNE]
export const NEG_REBALANCE_ROUNDS = 5; // 若开启缓慢衰减：每 N 轮 neg 自然 −NEG_DECAY(可选) [TUNE]
export const NEG_DECAY = 4; // 每轮自然衰减（可选，默认以可控方式让 neg 回落） [TUNE]
export const POS_INCR_PER_BURN = 1 / 500; // 每烧 ¥500 加 1 点正面曝光存量（展示口径，不影响数值引擎） [TUNE]
export const EXPOSURE_RENAMED = true; // 展示层：把「排面」文案升级为「曝光度」(v5 #6)

// ------------------------------------------------------------
// v5 批次 C · 控股上市公司机制（#7）
// 玩家开局持有其「自营公司原型」的上市公司 51% 控股权；持 ≥51% 每轮按自营公司净营收分红 +
// 轻微推高控股股价；跌破 51%（主动减持）停分红 + 注入负面舆情 + 负面曝光升高。
// ------------------------------------------------------------
export const HOLDING_CONTROL_PCT = 0.51; // 控股阈值：持股 / totalShares ≥ 51% 即「控股」 [TUNE]
/** 每轮控股分红 = 控股股权市值 × HOLDING_DIVIDEND_RATE（每轮≈一天；2%/轮≈每两周回本一轮进水，作克制进水口） */
export const HOLDING_DIVIDEND_RATE = 0.02; // 控股市值的 2% 作为控股股东每轮分红流入现金 [TUNE]
export const HOLDING_DIV_MIN = 200_000; // 触发控股时每轮至少分红（无感就不叫分红） [TUNE]
/** 跌破 51% 的负面曝光反噬（在 round.ts 直接 +neg，复用 #6 的 neg 维度） */
export const HOLDING_LOST_NEG = 25; // 跌破控股线：一次性负面曝光 +neg [TUNE]
export const HOLDING_LOST_FACE = 40; // 跌破控股线：净曝光度（排面）−face（市场看衰创始人套现） [TUNE]
export const HOLDING_LOST_COOLDOWN_ROUNDS = 2; // 跌破告警冷却：避免每轮刷屏 [TUNE]
export const HOLDING_PRICE_BOOST = 0.003; // 持控股且自营净营收>0：每轮把控股公司 currentPrice 抬升 +0.3%（操作联动股价，轻量） [TUNE]
export const HOLDING_PRICE_BOOST_MIN_REV = 2_000_000; // 自营净营收达到该值才联动抬股价 [TUNE]

// ------------------------------------------------------------
// v5 #8 · 董事会质询：奢靡消费以概率触发「董事会质询」，答错分级处罚（减持/负面值/停分红）
// 依赖：负面值(#6 exposure.neg) 与 停分红(#7 holding 分红) 已在上述落地，此处复用。
// ------------------------------------------------------------
export const INQUIRY_TRIGGER_RATE = 0.25; // 每次奢靡消费触发质询的概率 [TUNE]
export const INQUIRY_QUESTION_COUNT = 3; // 每次质询 3 道题（3×3 模态） [TUNE]
/** 答对题数 → 处罚档（0 对最重）。answersCorrect 为答对数（0~3）。 */
export const INQUIRY_PENALTY_TIERS: Array<{
  minCorrect: number; // 答对数 ≥ 该值即落本档（从高到低匹配）
  label: string;
  /** 强制减持正股比例（含控股股权，可能跌破 51%） */
  sellPct: number;
  /** 负面值提升（#6 neg） */
  neg: number;
  /** 净曝光度扣减（#6 face） */
  face: number;
  /** 停止控股分红轮数（#7） */
  stopDividendRounds: number;
  /** 额外现金罚没（董事会的直接经济损失） */
  cashFine: number;
}> = [
  // 全对（3 对）：轻微敲打，几乎无实损——董事们挑不出毛病
  { minCorrect: 3, label: "轻 · 虚惊一场", sellPct: 0, neg: 3, face: 2, stopDividendRounds: 0, cashFine: 0 },
  // 答对 2 题：中 —— 强制减持一点、负面值小幅抬升
  { minCorrect: 2, label: "中 · 减持质询", sellPct: 0.15, neg: 10, face: 8, stopDividendRounds: 0, cashFine: 0 },
  // 答对 1 题：重 —— 减持 + 负面值 + 停分红
  { minCorrect: 1, label: "重 · 停分红问责", sellPct: 0.3, neg: 18, face: 15, stopDividendRounds: 2, cashFine: 0 },
  // 全错（0 对）：极重 —— 大减持 + 高负面值 + 停分红 + 现金罚没
  { minCorrect: 0, label: "极重 · 董事会震怒", sellPct: 0.5, neg: 28, face: 22, stopDividendRounds: 3, cashFine: 0 },
];
