// ============================================================
// 《大厂风云：破产俱乐部》内容 seed —— 全部文案集中于此
// ⚠️ 内容红线：CEO 一律梗化名，不出现真实姓名/照片/可识别履历；
//    妖股名、项目名全虚构，禁止含真实品牌词；资产结构只做"暗示原型"。
// ============================================================

import { WIND_PROJECTS_PER_WEEK, WIND_JACKPOT_MULT, SPLURGE_ROTATE_ROUNDS, SPLURGE_POOL_SIZE, ESTATE_ROTATE_ROUNDS, ESTATE_POOL_SIZE } from "./tuning";

// ------------------------------------------------------------
// CEO 与资产包（总额统一 10 亿，结构不同）
// ------------------------------------------------------------

export type CeoSkillId =
  | "COURAGE_BOX" // 头铁接盘：风口投资回本/头奖上限 ×0.5（亏更多）
  | "REROLL_CARD" // 好运驱逐：翻开好运卡后可撕掉重抽成厄运（每周 1 次）
  | "NOBLE_HIRE" // 贵族高管：奢靡消费每轮可买件数 +1（多烧钱）
  | "HYPE_DISCOUNT" // 一掷千金：热搜/公关类奢靡价格 ×2（烧更狠）
  | "CARD_PREVIEW" // 算法推荐：翻开厄运卡后可选择发动，效果放大 ×1.2
  | "OFFSHORE" // 下周回国：好运到账的现金被跑路中介抽走 30%（被动）
  | "FACE_DOUBLE" // 首席体验官：奢靡加付 50% 服务费，排面 ×2
  | "JINX"; // 行业冥灯：自己持有的妖股暴跌概率 90%→95%

/** 地产档位：1 小公寓 → 4 顶级资产（厄运卡专打档 4） */
export type EstateTier = 1 | 2 | 3 | 4;

export interface EstateSeed {
  tier: EstateTier;
  name: string;
  value: number;
  decorated?: boolean;
}

// ------------------------------------------------------------
// 可购物业市场（资产页「购置地产」入口）：掷骰下线后地产仍可增长的来源。
// 每处标注 tier / 购入价(=value) / 每周租金率由 ESTATE_WEEKLY_RENT_RATE 统一（0.02/周），
// 买入即进 estatesJson 并开始收租，也可送拍/抵押。虚构名，仅"暗示地段"。
// ------------------------------------------------------------
export interface PurchasableEstate {
  id: string;
  tier: EstateTier;
  name: string;
  value: number;
  blurb: string;
  emoji: string;
}

export const ESTATE_MARKET: PurchasableEstate[] = [
  { id: "pe-downtown-studio", tier: 1, name: "老城翻新一居", value: 0.5e8, blurb: "二环边老破小改造，租金稳定，地段刚需。", emoji: "🏢" },
  { id: "pe-commute-apt", tier: 1, name: "通勤地铁两居", value: 0.8e8, blurb: "离公司近的打工人都住得起，租约常年不断。", emoji: "🏠" },
  { id: "pe-tech-park", tier: 2, name: "科技园旁小户型", value: 1.2e8, blurb: "码农聚集，租金好收，就是要扛利率。", emoji: "🏗️" },
  { id: "pe-riverside", tier: 2, name: "滨江核心三居", value: 1.8e8, blurb: "江景房挂牌价虚高，但租客愿为窗景买单。", emoji: "🌉" },
  { id: "pe-city-mansion", tier: 3, name: "CBD 顶复大平层", value: 2.6e8, blurb: "云端顶层，收租给明星网红，现金流厚实。", emoji: "🏙️" },
  { id: "pe-mall-anchor", tier: 3, name: "社区商业金铺", value: 3.2e8, blurb: "街角旺铺，一铺养三代——只要别碰风口。", emoji: "🏬" },
];

// ------------------------------------------------------------
// 省会城市地标物业池（v5 #9 扩充）：以中国主要省会/都市圈代表性「公共建筑」为
// 叙事底（电视塔 / 大剧院 / 体育馆 / 省博 / 会展中心 / 长江大桥等——均属公共
// 设施，非品牌词，无真实权属；文案游戏化、不虚构名号归属）。name 全局唯一，
// 与开局私人住宅包不重名，避免「已拥有」误判。档位 tier1-4，可突破旧 2 亿上限。
// ------------------------------------------------------------
export const PROVINCE_LANDMARK_MARKET: PurchasableEstate[] = [
  { id: "lm-gz-tower", tier: 4, name: "珠江小蛮腰观景层", value: 4.2e8, blurb: "登顶俯瞰全城，灯光秀租金按秒算，游客愿为『云端自拍位』买单。", emoji: "🗼" },
  { id: "lm-sh-tower", tier: 4, name: "东方之珠塔顶会所", value: 4.6e8, blurb: "黄浦江畔地标顶楼，求婚、晚宴、大厂发布会排队预约。", emoji: "✨" },
  { id: "lm-sh-bund", tier: 4, name: "外滩沿江观景天廊", value: 3.8e8, blurb: "一寸江景一寸金，节假日人潮就是行走的收银机。", emoji: "🌉" },
  { id: "lm-cq-tower", tier: 3, name: "山城洪崖洞观景平台", value: 2.2e8, blurb: "夜景一开滤镜拉满，网红直播天天在这『哇塞』。", emoji: "🏮" },
  { id: "lm-cd-tower", tier: 3, name: "天府熊猫塔摩天轮", value: 1.9e8, blurb: "熊猫元素加摩天轮，本地人和游客都愿意为浪漫掏钱。", emoji: "🎡" },
  { id: "lm-wh-yangtze", tier: 3, name: "长江第一桥观光层", value: 2.0e8, blurb: "桥上看江景忆青春，团建与研学订单常年不愁。", emoji: "🌊" },
  { id: "lm-xa-citywall", tier: 3, name: "古城墙迎宾段商铺", value: 2.4e8, blurb: "青砖灰瓦里开汉服馆，旺季租约排到明年。", emoji: "🏯" },
  { id: "lm-hz-westlake", tier: 3, name: "西湖断桥观景舫", value: 2.8e8, blurb: "断桥不断，浪漫不断——雨天拍照位照样卖光。", emoji: "🛶" },
  { id: "lm-sz-gtower", tier: 2, name: "春城电视塔旋转餐厅", value: 1.4e8, blurb: "慢城慢生活，旋转餐厅一天只转一圈，节奏悠闲到亏。", emoji: "🍽️" },
  { id: "lm-nj-opera", tier: 3, name: "金陵大剧院文创区", value: 2.1e8, blurb: "散场后人潮涌向文创店，一部爆款剧能养活一条街。", emoji: "🎭" },
  { id: "lm-cc-opera", tier: 3, name: "北国春城演艺中心", value: 1.8e8, blurb: "冰天雪地里的文艺绿洲，冬季档期场场爆满。", emoji: "🎤" },
  { id: "lm-hrb-stadium", tier: 2, name: "冰城奥体滑冰馆", value: 1.6e8, blurb: "冬奥热下的冰上王国，培训课与赛事租金双收。", emoji: "⛸️" },
  { id: "lm-sy-tower", tier: 2, name: "盛京故宫旁文旅街", value: 1.5e8, blurb: "一朝发祥地，文创小铺配上红墙绿瓦，天天有人拍照。", emoji: "🏮" },
  { id: "lm-jn-conv", tier: 2, name: "泉城会展综合体", value: 1.7e8, blurb: "办展办会办市集，场租收入随『卷展会』水涨船高。", emoji: "🏛️" },
  { id: "lm-zz-museum", tier: 2, name: "中原省博文创铺", value: 1.3e8, blurb: "文物联名盲盒卖断货，博物馆自己也成了网红。", emoji: "🏺" },
  { id: "lm-fz-island", tier: 2, name: "闽江口风筝广场铺", value: 1.1e8, blurb: "临江大草坪，周末露营与市集的场租收到手软。", emoji: "🪁" },
  { id: "lm-nn-greentower", tier: 2, name: "绿城会展之窗", value: 1.2e8, blurb: "东盟博览带火会展经济，展期一到周边铺位翻倍。", emoji: "🌴" },
  { id: "lm-gz-opera", tier: 4, name: "花城珠江大剧院", value: 3.5e8, blurb: "顶级声学设计，国际巡演指名道姓要用这舞台。", emoji: "🎶" },
  { id: "lm-cs-stadium", tier: 2, name: "星城橘子洲头体育园", value: 1.5e8, blurb: "江中绿洲运动公园，跑步经济与赛事租赁双轮驱动。", emoji: "🏟️" },
  { id: "lm-hf-science", tier: 2, name: "庐州科学岛展馆", value: 1.4e8, blurb: "硬核科技城市里的科普地标，研学团订单排满学期。", emoji: "🔬" },
  { id: "lm-ty-gym", tier: 2, name: "并州体育中心主馆", value: 1.5e8, blurb: "演唱会+篮球赛排期密集，场馆利用率高得惊人。", emoji: "🏀" },
  { id: "lm-nc-green", tier: 2, name: "豫章江畔摩天轮商业", value: 1.6e8, blurb: "一圈俯瞰一江两岸，夜景客流撑起整个商圈。", emoji: "🎡" },
  { id: "lm-gy-mountain", tier: 2, name: "林城黔灵山索道站", value: 1.2e8, blurb: "山上灵猴成群，索道口小卖部躺着也能收租。", emoji: "⛰️" },
  { id: "lm-lz-river", tier: 1, name: "金城黄河风情线驿站", value: 0.9e8, blurb: "黄河穿城而过，滨河骑行驿站出租给咖啡车常年不断。", emoji: "🏞️" },
  { id: "lm-km-flower", tier: 1, name: "春城鲜花交易馆位", value: 0.85e8, blurb: "斗南之后又一鲜花圣地，凌晨交易市场人头攒动。", emoji: "🌸" },
  { id: "lm-tj-eye", tier: 4, name: "津门之眼摩天轮商圈", value: 3.3e8, blurb: "海河边的巨轮，黄昏后客流排到对岸，商铺一铺难求。", emoji: "🎡" },
  { id: "lm-hk-tower", tier: 2, name: "椰城滨海塔观景铺", value: 1.1e8, blurb: "海风椰影，免税热带动周边，游客钱最好赚的季节是全年。", emoji: "🌴" },
  { id: "lm-cq-zoo", tier: 1, name: "山城夜游两江游轮位", value: 0.95e8, blurb: "霓虹倒映江面，夜游船票场场售罄，码头摊位跟着沾光。", emoji: "🚢" },
];

/** 购置市场当前在架：全量 = 基础虚构物业 + 省会地标（#9 扩容），按轮次确定性换血 */
export function estateMarketForRotation(roundIndex: number): PurchasableEstate[] {
  const rotationIndex = Math.floor(Math.max(0, roundIndex) / ESTATE_ROTATE_ROUNDS);
  const rng = weekRng(`estate-r${rotationIndex}`);
  const arr = [...ESTATE_MARKET, ...PROVINCE_LANDMARK_MARKET];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(ESTATE_POOL_SIZE, arr.length));
}


export interface CeoAssetPack {
  cash: number;
  /** 正股股权（挂 v1 Holding，可交易） */
  stocks: Array<{ companyId: string; amount: number; locked?: boolean }>;
  /** 锁定股权等"搬不走的包袱"（不可卖，计入净资产） */
  lockedStocks: Array<{ name: string; amount: number }>;
  estates: EstateSeed[];
}

export interface CeoSeed {
  id: string;
  codename: string;
  skillId: CeoSkillId;
  blurb: string;
  pack: CeoAssetPack;
}

const E1E8 = 1e8; // 1 亿

export const CEO_SEED: CeoSeed[] = [
  {
    id: "leizong",
    codename: "雷总",
    skillId: "COURAGE_BOX",
    blurb: "站在风口上，盲盒也能飞。Are you OK？",
    pack: {
      cash: 3 * E1E8,
      stocks: [
        { companyId: "xiaomi", amount: 3 * E1E8 },
        { companyId: "huawei", amount: 2 * E1E8 },
      ],
      lockedStocks: [],
      estates: [
        { tier: 3, name: "科技园江景大平层", value: 1.2 * E1E8 },
        { tier: 2, name: "码农学区房", value: 0.8 * E1E8 },
      ],
    },
  },
  {
    id: "malaoshi",
    codename: "马老师",
    skillId: "REROLL_CARD",
    blurb: "他对钱没有兴趣，所以亏得特别快。",
    pack: {
      cash: 2 * E1E8,
      stocks: [
        { companyId: "alibaba", amount: 5 * E1E8 },
        { companyId: "pinduoduo", amount: 2 * E1E8 },
      ],
      lockedStocks: [],
      estates: [
        { tier: 3, name: "湖畔花园别墅", value: 0.6 * E1E8 },
        { tier: 1, name: "创投圈老破小", value: 0.4 * E1E8 },
      ],
    },
  },
  {
    id: "qiangzi",
    codename: "强子",
    skillId: "NOBLE_HIRE",
    blurb: "不知妻美，不知钱贵。",
    pack: {
      cash: 2 * E1E8,
      stocks: [
        { companyId: "jd", amount: 3 * E1E8 },
        { companyId: "meituan", amount: 1 * E1E8 },
      ],
      lockedStocks: [],
      estates: [
        { tier: 4, name: "宿迁私人庄园", value: 2 * E1E8 },
        { tier: 3, name: "亦庄物流大院", value: 1.2 * E1E8 },
        { tier: 2, name: "老家县城学区房", value: 0.8 * E1E8 },
      ],
    },
  },
  {
    id: "xiaoma",
    codename: "小马",
    skillId: "HYPE_DISCOUNT",
    blurb: "氪金玩家本人，买热搜跟买皮肤一样熟练。",
    pack: {
      cash: 3 * E1E8,
      stocks: [
        { companyId: "tencent", amount: 4 * E1E8 },
        { companyId: "mihoyo", amount: 2 * E1E8 },
      ],
      lockedStocks: [],
      estates: [{ tier: 2, name: "南山大冲学区房", value: 1 * E1E8 }],
    },
  },
  {
    id: "yiming",
    codename: "一鸣",
    codenameAlias: undefined as never, // 占位防误用
    skillId: "CARD_PREVIEW",
    blurb: "延迟满足感大师：先亏着，满足感延迟到下个赛季。",
    pack: {
      cash: 6 * E1E8,
      stocks: [],
      lockedStocks: [{ name: "字节系锁定股权（这是搬不走的包袱）", amount: 3 * E1E8 }],
      estates: [{ tier: 1, name: "知春路老破小", value: 1 * E1E8 }],
    },
  } as unknown as CeoSeed,
  {
    id: "jiaolaoban",
    codename: "贾老板",
    skillId: "OFFSHORE",
    blurb: "下周回国，下周一定回国。资产先出海。",
    pack: {
      cash: 2 * E1E8,
      stocks: [
        { companyId: "sensetime", amount: 2.5 * E1E8 },
        { companyId: "bilibili", amount: 2.5 * E1E8 },
      ],
      lockedStocks: [],
      estates: [
        { tier: 3, name: "亦庄生态大院", value: 1.5 * E1E8 },
        { tier: 2, name: "山西老家宅子", value: 1 * E1E8 },
        { tier: 1, name: "洛杉矶未过户公寓", value: 0.5 * E1E8 },
      ],
    },
  },
  {
    id: "xiaozhang",
    codename: "校长",
    skillId: "FACE_DOUBLE",
    blurb: "首席体验官，体验的项目包括但不限于私人飞机。",
    pack: {
      cash: 8 * E1E8,
      stocks: [],
      lockedStocks: [],
      estates: [
        { tier: 4, name: "三亚私人海景庄园", value: 1 * E1E8 },
        { tier: 3, name: "望京总裁公寓", value: 1 * E1E8 },
      ],
    },
  },
  {
    id: "laoluo",
    codename: "老罗",
    skillId: "JINX",
    blurb: "行业冥灯，点谁谁塌。他买哪只股，哪只连夜塌方。",
    pack: {
      cash: 5 * E1E8,
      stocks: [
        { companyId: "xiaomi", amount: 2 * E1E8 },
        { companyId: "lenovo", amount: 1 * E1E8 },
      ],
      lockedStocks: [],
      estates: [
        { tier: 3, name: "望京直播基地", value: 1.2 * E1E8 },
        { tier: 1, name: "延庆乡下小院", value: 0.8 * E1E8 },
      ],
    },
  },
];

// ------------------------------------------------------------
// v4 · 自营公司 + 多业务线（方向 2，形态 A：新增私有自营公司）
// 每位 CEO 认领一家私有公司（用暗示原型，不上市不入股市），挂 3 条业务线。
// sensitivity: "low"|"mid"|"high" —— 舆情敏感度（高=负面更易击穿营收/估值）
// 数值均为初值，Monte Carlo 校准后再定稿。
// ------------------------------------------------------------

export type BizSensitivity = "low" | "mid" | "high";
export type CeoCompanyLine = {
  id: string;
  name: string;
  /** 每轮基准营收（净额，已隐含运营成本）单位：游戏币 */
  baseRevPerRound: number;
  /** 成长系数：随盈利复利推高该线未来营收（0~0.05/轮） */
  growthCoeff: number;
  sensitivity: BizSensitivity;
};
export type CeoCompanySeed = {
  ceoId: string;
  name: string; // 自营公司名（暗示原型）
  emblem: string;
  tagline: string;
  /** 品牌承受度：0~1，越高越能抗负面舆情（负面打折扣） */
  brandTolerance: number;
  lines: CeoCompanyLine[];
  /** v5 #7 控股：该 CEO 在上市公司池里控股的 companyId（leizong→xiaomi 等）。
   *  开局 materializeRun 会为其注入 51% 控股权；null = 不参与控股（如王思聪无上市公司）。 */
  linkedCompanyId: string | null;
};

export const CEO_COMPANY_SEED: CeoCompanySeed[] = [
  {
    ceoId: "leizong",
    name: "山坳科技",
    emblem: "🚗",
    tagline: "手机是顺带，造车是执念。",
    brandTolerance: 0.7,
    linkedCompanyId: "xiaomi",
    lines: [
      { id: "auto", name: "澎湃汽车", baseRevPerRound: 6e6, growthCoeff: 0.04, sensitivity: "high" },
      { id: "phone", name: "澎湃手机", baseRevPerRound: 5e6, growthCoeff: 0.03, sensitivity: "mid" },
      { id: "iot", name: "米家生态链", baseRevPerRound: 4e6, growthCoeff: 0.02, sensitivity: "low" },
    ],
  },
  {
    ceoId: "malaoshi",
    name: "湖畔商帮",
    emblem: "🌊",
    tagline: "让天下没有难做的买卖，也没人记得赚了多少。",
    brandTolerance: 0.65,
    linkedCompanyId: "alibaba",
    lines: [
      { id: "ecom", name: "湖畔电商", baseRevPerRound: 7e6, growthCoeff: 0.03, sensitivity: "mid" },
      { id: "cloud", name: "创投学院", baseRevPerRound: 3e6, growthCoeff: 0.02, sensitivity: "low" },
      { id: "pay", name: "松鼠支付", baseRevPerRound: 4e6, growthCoeff: 0.02, sensitivity: "high" },
    ],
  },
  {
    ceoId: "qiangzi",
    name: "苏北物流集团",
    emblem: "📦",
    tagline: "次日达是底线，乡坝头也要配送到门。",
    brandTolerance: 0.8,
    linkedCompanyId: "jd",
    lines: [
      { id: "retail", name: "苏北严选", baseRevPerRound: 5e6, growthCoeff: 0.03, sensitivity: "mid" },
      { id: "logistics", name: "宿迁冷链", baseRevPerRound: 4e6, growthCoeff: 0.02, sensitivity: "low" },
      { id: "finance", name: "白条金融", baseRevPerRound: 6e6, growthCoeff: 0.04, sensitivity: "high" },
    ],
  },
  {
    ceoId: "xiaoma",
    name: "南山游戏帝国",
    emblem: "🎮",
    tagline: "社交是手段，氪金是目的，热搜是买来的。",
    brandTolerance: 0.6,
    linkedCompanyId: "tencent",
    lines: [
      { id: "games", name: "峡谷与和平", baseRevPerRound: 9e6, growthCoeff: 0.05, sensitivity: "high" },
      { id: "social", name: "企鹅聊天", baseRevPerRound: 6e6, growthCoeff: 0.02, sensitivity: "low" },
      { id: "cloud", name: "南山云", baseRevPerRound: 3e6, growthCoeff: 0.02, sensitivity: "low" },
    ],
  },
  {
    ceoId: "yiming",
    name: "字节潮汐",
    emblem: "📱",
    tagline: "算法比你更懂你自己，也比你更懂怎么赚你钱。",
    brandTolerance: 0.6,
    linkedCompanyId: "bytedance",
    lines: [
      { id: "shortvideo", name: "短视频火山", baseRevPerRound: 8e6, growthCoeff: 0.05, sensitivity: "high" },
      { id: "recommend", name: "推荐算法", baseRevPerRound: 6e6, growthCoeff: 0.04, sensitivity: "mid" },
      { id: "edu", name: "大力教育", baseRevPerRound: 3e6, growthCoeff: 0.01, sensitivity: "low" },
    ],
  },
  {
    ceoId: "jiaolaoban",
    name: "雾都生态圈",
    emblem: "🌫️",
    tagline: "贾跃亭看了都沉默：下周一定回国。",
    brandTolerance: 0.45,
    linkedCompanyId: "leshi",
    lines: [
      { id: "screen", name: "生态屏幕", baseRevPerRound: 6e6, growthCoeff: 0.04, sensitivity: "high" },
      { id: "car", name: "水氢造车", baseRevPerRound: 4e6, growthCoeff: 0.04, sensitivity: "high" },
      { id: "ff", name: "平行世界", baseRevPerRound: 5e6, growthCoeff: 0.02, sensitivity: "mid" },
    ],
  },
  {
    ceoId: "xiaozhang",
    name: "斯坦福国际",
    emblem: "👨‍🎓",
    tagline: "教育是主业，飙车是副业，上市是选修课。",
    brandTolerance: 0.5,
    // 王思聪无对应上市公司，不参与控股机制（linkedCompanyId = null）
    linkedCompanyId: null,
    lines: [
      { id: "edu", name: "国际学校", baseRevPerRound: 4e6, growthCoeff: 0.02, sensitivity: "low" },
      { id: "recruit", name: "企业家集训营", baseRevPerRound: 5e6, growthCoeff: 0.02, sensitivity: "mid" },
      { id: "fly", name: "私人航空俱乐部", baseRevPerRound: 6e6, growthCoeff: 0.03, sensitivity: "high" },
    ],
  },
  {
    ceoId: "laoluo",
    name: "交个朋友传媒",
    emblem: "🎤",
    tagline: "不赚钱，交个朋友——朋友太多，只好带货。",
    brandTolerance: 0.55,
    linkedCompanyId: "jiaofriend",
    lines: [
      { id: "live", name: "罗氏直播间", baseRevPerRound: 7e6, growthCoeff: 0.04, sensitivity: "high" },
      { id: "hardware", name: "坚果锤机", baseRevPerRound: 4e6, growthCoeff: 0.02, sensitivity: "mid" },
      { id: "agency", name: "交个朋友MCN", baseRevPerRound: 5e6, growthCoeff: 0.03, sensitivity: "mid" },
    ],
  },
];

// ------------------------------------------------------------
// 妖股池（全虚构，8 只）：接入 v1 股价引擎的 PriceModifier 插件
// 90% tick 阴跌（−5%~−15%），10% tick 妖涨（+30%~+80%）
// ------------------------------------------------------------

export interface MemeStockSeed {
  id: string;
  name: string;
  basePrice: number;
  blurb: string;
}

export const MEME_STOCK_SEED: MemeStockSeed[] = [
  { id: "m-metaverse", name: "元宇宙地产", basePrice: 66, blurb: "在虚拟世界里炒楼花" },
  { id: "m-quantum", name: "量子养生", basePrice: 88, blurb: "量子纠缠式进补" },
  { id: "m-aifortune", name: "AI 算命", basePrice: 45, blurb: "大模型批八字" },
  { id: "m-pettalk", name: "宠物翻译官", basePrice: 32, blurb: "让猫开口说人话" },
  { id: "m-spacefuneral", name: "太空殡葬", basePrice: 108, blurb: "把告别仪式办出大气层" },
  { id: "m-brainmood", name: "脑机情绪管理", basePrice: 72, blurb: "脑机接口戒焦虑" },
  { id: "m-reborn", name: "数字轮回", basePrice: 55, blurb: "数字永生订阅制" },
  { id: "m-chainpig", name: "区块链养猪", basePrice: 28, blurb: "每头猪都有链上身份证" },
];

// ------------------------------------------------------------
// 奢靡消费商品（≥8 件）：纯现金沉没 + 产排面值，每槽位冷却 1 自然日
// ------------------------------------------------------------

export interface SplurgeItem {
  id: string;
  name: string;
  price: number;
  faceGain: number;
  emoji: string;
  /** 每个小项目的独立简介（奢靡消费叙事 + 潜台词） */
  blurb: string;
  /** 小马 HYPE_DISCOUNT「一掷千金」：热搜/公关/媒体类排水口价格 ×2（true 表示会被双倍溢价） */
  promo?: boolean;
  /** 消费后的随机效果权重分布（每次消费 roll 一个） */
  effects: Array<{ id: string; text: string; chance: number; cash?: number; face?: number }>;
}

export const SPLURGE_ITEMS: SplurgeItem[] = [
  {
    id: "s-tip",
    name: "给网红打赏火箭×100",
    price: 1e6,
    faceGain: 10,
    emoji: "🚀",
    blurb: "不是为了刷存在感，是为了让榜一大哥知道谁才配当冤大头。",
    promo: true, // 打赏=给网红买热搜位，一掷千金 ×2 对象
    effects: [
      { id: "e-shoutout", text: "网红含泪念了你 ID，全网都知道你在败家", chance: 0.5, face: 5 },
      { id: "e-refundtip", text: "平台抽成到手软，反手退回一部分打赏", chance: 0.3, cash: 2e5 },
      { id: "e-drama", text: "打赏引发弹幕大战，你成了瓜田里的猹", chance: 0.2, face: 8 },
    ],
  },
  {
    id: "s-watch",
    name: "镶钻机械表一筐",
    price: 5e6,
    faceGain: 30,
    emoji: "⌚",
    blurb: "一筐里只有一块能走，剩下全看心情——像极了你的现金流。",
    effects: [
      { id: "e-goodwatch", text: "老板认出限量款，当场给你开香槟加排面", chance: 0.4, face: 20 },
      { id: "e-stopwatch", text: "表全停摆，客服说是「机械的情绪不稳定」", chance: 0.4 },
      { id: "e-bounty", text: "回收商看上你，旧表回血了一笔", chance: 0.2, cash: 8e5 },
    ],
  },
  {
    id: "s-supercar",
    name: "限量超跑提三辆（撞一辆）",
    price: 3e7,
    faceGain: 120,
    emoji: "🏎️",
    blurb: "车库放不下？那就撞一辆腾地方，反正也是给保险公司做慈善。",
    effects: [
      { id: "e-queen", text: "全城车友会排队合影，你就是最靓的接盘侠", chance: 0.35, face: 60 },
      { id: "e-scratch", text: "提车当天就刮了底盘，维修费够买辆二手", chance: 0.35 },
      { id: "e-insurance", text: "保险公司看了你三年违章，退了点保金", chance: 0.3, cash: 4e6 },
    ],
  },
  {
    id: "s-yacht",
    name: "游艇（带停机坪）",
    price: 3e7,
    faceGain: 150,
    emoji: "🛥️",
    blurb: "买了才发现——你既不会开，也租不起码头。面子停在海里，钱也沉海了。",
    effects: [
      { id: "e-party", text: "海天盛筵上被媒体抓拍，面子瞬间拉满", chance: 0.35, face: 80 },
      { id: "e-mooring", text: "码头停泊费日结，一天就吃掉一辆车", chance: 0.4 },
      { id: "e-rented", text: "有人包你游艇拍广告，回血一笔", chance: 0.25, cash: 5e6 },
    ],
  },
  {
    id: "s-jet",
    name: "私人飞机（金马桶选装）",
    price: 5e7,
    faceGain: 260,
    emoji: "🛩️",
    blurb: "金马桶不是装饰，是你对「钱要花在刀刃上」这句话的理解。",
    effects: [
      { id: "e-skyface", text: "云端开 party 的照片传遍全网，排面冲破天际", chance: 0.35, face: 130 },
      { id: "e-fuel", text: "一次跨洋油费贵过你前司的年终奖", chance: 0.45 },
      { id: "e-lease", text: "影帝包你飞机拍戏，租金回血", chance: 0.2, cash: 8e6 },
    ],
  },
  {
    id: "s-island",
    name: "租下整座岛开年会",
    price: 8e7,
    faceGain: 320,
    emoji: "🏝️",
    blurb: "年会主题：拥抱不确定性。全体员工在岛上，讨论怎么把下季度预算也烧在岛上。",
    effects: [
      { id: "e-meme", text: "年会照成了全网 meme，你是本季度最火老板", chance: 0.3, face: 160 },
      { id: "e-logistics", text: "岛上没信号，全员失联，空转三天烧钱", chance: 0.5 },
      { id: "e-sponsor", text: "有品牌想蹭热度，赞助你一半岛费", chance: 0.2, cash: 2e7 },
    ],
  },
  {
    id: "s-worldcup",
    name: "赞助世界杯（纯指定品牌位）",
    price: 2e8,
    faceGain: 800,
    emoji: "⚽",
    blurb: "广告位里那个名字是你们公司的吗？不是，是你个人的。孤注一掷的排面。",
    promo: true, // 世界杯=全球公关位，一掷千金 ×2 对象
    effects: [
      { id: "e-global", text: "全球转播 n 亿人看到你品牌，排面震古烁今", chance: 0.3, face: 400 },
      { id: "e-flop", text: "你赞助的队小组赛出局，广告白买了", chance: 0.5 },
      { id: "e-mediabuy", text: "转播方给回扣，媒体渠道反哺一笔", chance: 0.2, cash: 3e7 },
    ],
  },
  {
    id: "s-rocket",
    name: "包火箭发射（载荷：logo）",
    price: 3e8,
    faceGain: 1200,
    emoji: "🛰️",
    blurb: "把 logo 送上天，是你能为「身外之物」做的最后一点浪漫。",
    promo: true, // 火箭=宇宙级媒体投放，一掷千金 ×2 对象
    effects: [
      { id: "e-orbit", text: "logo 顺利入轨，你成了宇宙级乙方", chance: 0.25, face: 600 },
      { id: "e-explode", text: "二级分离失败，火箭连 logo 一起殉职", chance: 0.6 },
      { id: "e-insure", text: "航天险理赔到账，火箭公司退回订金", chance: 0.15, cash: 6e7 },
    ],
  },
  {
    id: "s-spacewalk",
    name: "太空行走直播（命不要了）",
    price: 5e8,
    faceGain: 2000,
    emoji: "👨‍🚀",
    blurb: "排面的尽头是航天。你穿着定制的西装套在宇航服里，向地球挥手。",
    promo: true, // 太空直播=顶级媒体事件，一掷千金 ×2 对象
    effects: [
      { id: "e-legend", text: "直播峰值破亿，人类史上最强排面，载入史册", chance: 0.2, face: 1000 },
      { id: "e-tether", text: "安全绳松了……还好只是模拟舱，虚惊烧钱", chance: 0.65 },
      { id: "e-comeback", text: "回地球后品牌抢着代言，代言费回血", chance: 0.15, cash: 1e8 },
    ],
  },
  // ---- 第 10 轮扩充（+30 件，配合「每 3 轮随机更换卡池」）----
  { id: "s-teapet", name: "大师手作茶宠（一对）", price: 6e5, faceGain: 5, emoji: "🍵", blurb: "喝茶不喝排面，养的不是茶宠是眼力。", effects: [{ id: "e-tea", text: "茶友圈子传疯了，都说你懂行", chance: 0.4, face: 3 }, { id: "e-crack", text: "养裂了，大师说裂痕才是禅意", chance: 0.6 }] },
  { id: "s-goldtooth", name: "镶满口金牙", price: 8e5, faceGain: 6, emoji: "😁", blurb: "笑不露齿是旧社会的规矩，你露的是资产负债表。", effects: [{ id: "e-shine", text: "一笑晃瞎全场，排面闪闪发光", chance: 0.35, face: 4 }, { id: "e-dentist", text: "金牙太重，牙龈发炎又花一笔", chance: 0.65 }] },
  { id: "s-orchid", name: "天价兰花球茎竞拍", price: 3e6, faceGain: 22, emoji: "🌸", blurb: "一小颗球茎拍出city价，种下去能不能开花随缘。", effects: [{ id: "e-bloom", text: "开花了！兰友圈震动，排面蹭蹭涨", chance: 0.3, face: 15 }, { id: "e-rot", text: "浇水浇多了，球茎烂在盆里", chance: 0.7 }] },
  { id: "s-butler", name: "英式管家天团", price: 4.5e6, faceGain: 28, emoji: "🤵", blurb: "管家比家人多，排面比存款稳。", effects: [{ id: "e-service", text: "管家天团无缝服务，客人赞不绝口", chance: 0.4, face: 15 }, { id: "e-union", text: "管家的加班费比你的股票分红还贵", chance: 0.6 }] },
  { id: "s-birthdayfireworks", name: "生日包场烟花秀", price: 1.5e6, faceGain: 12, emoji: "🎆", blurb: "半小时的烟花，全城都以为你在办婚礼。", promo: true, effects: [{ id: "e-wow", text: "烟花照亮全城，热搜挂着你的名字", chance: 0.45, face: 8 }, { id: "e-rain", text: "当晚下雨，烟花全糊了，钱照付", chance: 0.55 }] },
  { id: "s-helifleet", name: "直升机通勤月卡", price: 2.5e6, faceGain: 18, emoji: "🚁", blurb: "地铁太挤，高楼太远，你的通勤路线是斜的。", effects: [{ id: "e-skyview", text: "同事在地面堵车，你在云端俯瞰，排面拉满", chance: 0.4, face: 10 }, { id: "e-fog", text: "大雾停飞一整周，月卡白买", chance: 0.6 }] },
  { id: "s-espoteam", name: "冠名电竞战队", price: 5e6, faceGain: 35, emoji: "🎮", blurb: "队服背后印着你的名字，虽然队伍常年一轮游。", promo: true, effects: [{ id: "e-champ", text: "爆冷夺冠！你的名字被弹幕刷屏", chance: 0.25, face: 25 }, { id: "e-losing", text: "年年一轮游，只买到了队服上的一行小字", chance: 0.75 }] },
  { id: "s-koi", name: "千万锦鲤池", price: 7e6, faceGain: 40, emoji: "🐟", blurb: "锦鲤养到第七位数，风水师傅说这叫「聚财」。", effects: [{ id: "e-fengshui", text: "风水大师连连点头，贵客络绎不绝", chance: 0.35, face: 25 }, { id: "e-heron", text: "一只夜鹭把最贵那条锦鲤叼走了", chance: 0.65 }] },
  { id: "s-goldlift", name: "私宅电梯内壁镀金", price: 1.2e7, faceGain: 55, emoji: "🛗", blurb: "上楼下楼都在金子里，电梯按钮是纯银的。", effects: [{ id: "e-lux", text: "访客进电梯集体失语，排面无声胜有声", chance: 0.4, face: 30 }, { id: "e-scratch", text: "搬家家具刮花了镀金，重镀一遍", chance: 0.6 }] },
  { id: "s-tennisgem", name: "私家网球场铺玉石", price: 1.5e7, faceGain: 70, emoji: "🎾", blurb: "球没打进去几颗，玉石倒是磕掉了好几块。", effects: [{ id: "e-match", text: "球友圈炸了：这场地摔一跤都值钱", chance: 0.35, face: 40 }, { id: "e-cracked", text: "玉石太脆，一颗球砸出一坑，修补费另计", chance: 0.65 }] },
  { id: "s-horse", name: "名马配马术教练", price: 2e7, faceGain: 90, emoji: "🐎", blurb: "马比我吃得好，教练比我的日程满。", effects: [{ id: "e-ride", text: "马术照流出，朋友圈以为你要竞选什么", chance: 0.35, face: 55 }, { id: "e-bite", text: "马不认识你，一屁股把你拱进沙地", chance: 0.65 }] },
  { id: "s-lighthouse", name: "私人灯塔", price: 2.5e7, faceGain: 110, emoji: "🗼", blurb: "不为导航，就为了深夜有一束光替我守着排面。", effects: [{ id: "e-beam", text: "海岸线都在传：那束光的主人真阔", chance: 0.35, face: 65 }, { id: "e-powerbill", text: "探照灯电费按工业价收，月底账单吓人", chance: 0.65 }] },
  { id: "s-goldtoilet", name: "纯金马桶（真家伙）", price: 2.8e7, faceGain: 105, emoji: "🚽", blurb: "别人的金马桶是梗，你的是实物——如厕即炫富。", effects: [{ id: "e-visit", text: "参观预约排到三个月后，排面堵门", chance: 0.4, face: 60 }, { id: "e-plumber", text: "金太软，管道堵了，师傅说这活儿没干过", chance: 0.6 }] },
  { id: "s-submarine", name: "观光潜艇（自用）", price: 4e7, faceGain: 160, emoji: "🤿", blurb: "上天下海都齐了，就差在地心塞个排面。", effects: [{ id: "e-dive", text: "海底开派对的照片，深潜圈封你为神", chance: 0.35, face: 90 }, { id: "e-leak", text: "舱门密封圈老化，潜水变「泡水车」", chance: 0.65 }] },
  { id: "s-orchestra", name: "私人交响乐团（常驻）", price: 6e7, faceGain: 220, emoji: "🎻", blurb: "起床号由第一小提琴演奏，早餐配定音鼓。", effects: [{ id: "e-morning", text: "客人在你家听出了音乐厅的错觉，排面封神", chance: 0.35, face: 130 }, { id: "e-strike", text: "乐团要涨薪，指挥说你家音效不行", chance: 0.65 }] },
  { id: "s-vineyard", name: "酒庄葡萄园（带城堡）", price: 8e7, faceGain: 280, emoji: "🍷", blurb: "酒标上印你的侧脸，酒的味道不重要，瓶身才是本体。", effects: [{ id: "e-vintage", text: "年份酒被拍卖行看中，排面上了拍卖册", chance: 0.3, face: 170 }, { id: "e-hail", text: "一场冰雹，全年收成泡汤，酒标白印", chance: 0.7 }] },
  { id: "s-hotpring", name: "山顶挖温泉", price: 9e7, faceGain: 300, emoji: "♨️", blurb: "挖了八百米才出水，出的是「含钱量」最高的矿物质水。", effects: [{ id: "e-soak", text: "山顶泡汤看云海，贵客排队约档期", chance: 0.35, face: 180 }, { id: "e-dry", text: "挖到八百米只有岩浆味儿的热水，另花一笔过滤", chance: 0.65 }] },
  { id: "s-reef", name: "包岛种珊瑚礁", price: 7e7, faceGain: 250, emoji: "🪸", blurb: "珊瑚是活的排面，比游艇更懂得慢生活。", effects: [{ id: "e-coral", text: "环保组织给你颁奖，正面报道铺满全网", chance: 0.35, face: 150 }, { id: "e-bleach", text: "水温升高珊瑚白化，恢复预算再翻一倍", chance: 0.65 }] },
  { id: "s-ancienttree", name: "千年古树整棵移栽", price: 1e8, faceGain: 350, emoji: "🌳", blurb: "树龄比你的公司长，资质比你的团队老。", effects: [{ id: "e-tree", text: "古树进园那天全城围观，排面年轮+1000", chance: 0.3, face: 210 }, { id: "e-wilt", text: "水土不服树叶掉光，养护团队常驻", chance: 0.7 }] },
  { id: "s-cloudgallery", name: "云端画展（直升机吊装）", price: 1.1e8, faceGain: 380, emoji: "🎨", blurb: "画作挂在直升机下面飞过市中心，展期三小时。", promo: true, effects: [{ id: "e-skyart", text: "全城仰头拍照，热搜第一是你策划的", chance: 0.3, face: 230 }, { id: "e-wind", text: "一阵横风，名画挂在高压线上", chance: 0.7 }] },
  { id: "s-meteorite", name: "陨石铺泳池底", price: 1.2e8, faceGain: 420, emoji: "☄️", blurb: "天外来客给你垫脚，游一个泳跨过一个星系。", effects: [{ id: "e-spacepool", text: "泳池照片被航天圈转发：这才叫深空消费", chance: 0.3, face: 260 }, { id: "e-radiation", text: "陨石有点辐射，泳池暂时关停检测", chance: 0.7 }] },
  { id: "s-dino", name: "恐龙化石摆客厅", price: 1.4e8, faceGain: 450, emoji: "🦖", blurb: "客厅穹顶六米挑高，就为等这一副骨头。", effects: [{ id: "e-museum", text: "博物馆来借展，排面含金量被官方盖章", chance: 0.3, face: 280 }, { id: "e-fake", text: "鉴定出三分之一是石膏，尴尬但钱已付", chance: 0.7 }] },
  { id: "s-brandweek", name: "包下时装周开场秀", price: 1.6e8, faceGain: 520, emoji: "👗", blurb: "开场模特穿的布料没多少，你投的钱很满。", promo: true, effects: [{ id: "e-runway", text: "谢幕时全场起立，你的名字压轴打出", chance: 0.3, face: 320 }, { id: "e-review", text: "时尚评论家毒舌：钱都花在幕布上了", chance: 0.7 }] },
  { id: "s-royaltrain", name: "复刻皇家专列", price: 2e8, faceGain: 650, emoji: "🚂", blurb: "车厢里是丝绒和鎏金，铁轨是租的，排面是自己的。", effects: [{ id: "e-steam", text: "专列鸣笛进城，沿途人群以为是巡游", chance: 0.3, face: 400 }, { id: "e-trackfee", text: "轨道租赁费按公里结算，一趟烧掉一栋楼", chance: 0.7 }] },
  { id: "s-safari", name: "私人草原动物园", price: 1.8e8, faceGain: 600, emoji: "🦁", blurb: "早餐跟长颈鹿对视，午休听狮子讲职场。", effects: [{ id: "e-safari", text: "客人在你家拍出非洲大片，社交圈屠版", chance: 0.3, face: 380 }, { id: "e-escaped", text: "两只白狮越狱，围栏加固预算加倍", chance: 0.7 }] },
  { id: "s-antiques", name: "拍卖行专场扫货", price: 2.2e8, faceGain: 700, emoji: "🏺", blurb: "举牌从来不看估价，全场以为你是来托底的。", effects: [{ id: "e-hammer", text: "连中三件重器，拍卖师都记住你的号牌", chance: 0.3, face: 450 }, { id: "e-fake2", text: "事后鉴定两件是高仿，学费交到博物馆级别", chance: 0.7 }] },
  { id: "s-ownmovie", name: "自制电影（自己主演）", price: 2.6e8, faceGain: 820, emoji: "🎥", blurb: "剧本写的是你，导演听你的，票房听天的。", promo: true, effects: [{ id: "e-boxoffice", text: "意外爆冷拿奖，领奖词全是你的排面", chance: 0.25, face: 520 }, { id: "e-flop2", text: "首日票房四位数的零头是你自己买的票", chance: 0.75 }] },
  { id: "s-satellitechat", name: "专属通信卫星", price: 3.5e8, faceGain: 1000, emoji: "📡", blurb: "从此你的电话不经过任何运营商——只经过排面。", promo: true, effects: [{ id: "e-orbit2", text: "卫星入轨成功，你的信号覆盖半个大洋", chance: 0.25, face: 620 }, { id: "e-drift", text: "卫星轨道漂移，工程师说「再等等看」", chance: 0.75 }] },
  { id: "s-edgeWedding", name: "太空边缘跳伞婚礼", price: 5.5e7, faceGain: 200, emoji: "🪂", blurb: "在三万九千米说「我愿意」，降落伞比婚戒贵。", effects: [{ id: "e-vows", text: "平流层婚纱照刷屏，婚庆圈连夜改价目表", chance: 0.35, face: 120 }, { id: "e-delay", text: "高空风太大改期三次，定金按次重付", chance: 0.65 }] },
];

/** 风口投资项目（改自盲盒）：每个项目自带喜剧简介 + 风口新闻风向 + 4 个「项目体量」投资金额档位 */
export interface WindProject {
  id: string;
  name: string;
  emoji: string;
  blurb: string; // 风口简介（喜剧化：为什么这是个风口/为什么它会把你套牢）
  newsTag: string; // 结合新闻的题材（提示「新闻风向」用）
  /** 4 个结合项目体量的金额档位（越小越稳，越大越可能翻车但也可能暴富） */
  tiers: number[];
  /** 归零(亏光)概率。高风险项目亏光率高 */
  zeroRate: number;
  /** 非归零时的回本倍率区间 [low, high]（1 附近=保本，>1 有时小赚） */
  returnMult: [number, number];
  /** 危险度文案提示 */
  riskLabel: string;
  /** 巨额收益(头奖)命中率：单独留一段概率给「暴富结局」（下一轮揭晓巨额回款） */
  jackpotRate?: number;
}

/** 本周风口 = 从风口池按「周键」确定性抽出的子集。项目自描述，可跨周安全复用。 */
export function windProjectsForWeek(weekKey: string): WindProject[] {
  return windProjectsForSeed(`week-${weekKey}`);
}

/**
 * 风口项目池 v2：按「种子 + 轮换序号」确定性抽子集。
 * 玩家回合制下每 3 轮换一批：rotationIndex = floor(roundIndex / WIND_ROTATE_ROUNDS)。
 * seed 用 run.id，保证同一 run 内同轮换期项目稳定、跨轮换期换血。
 */
export function windProjectsForRotation(seed: string, rotationIndex: number): WindProject[] {
  return windProjectsForSeed(`run-${seed}-r${rotationIndex}`);
}

function windProjectsForSeed(seed: string): WindProject[] {
  const rng = weekRng(seed);
  // Fisher–Yates 用确定性 rng 洗牌后取前 N
  const arr = WIND_POOL.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(WIND_PROJECTS_PER_WEEK, arr.length));
}

/**
 * 奢靡消费卡池 v2：每 3 轮从全量商品池确定性抽一批上架（rotationIndex = floor(round / 3)）。
 * 确定性抽取保证同一轮内反复刷新页面看到的货架一致。
 */
export function splurgeItemsForRotation(roundIndex: number): SplurgeItem[] {
  const rotationIndex = Math.floor(Math.max(0, roundIndex) / SPLURGE_ROTATE_ROUNDS);
  const rng = weekRng(`splurge-r${rotationIndex}`);
  const arr = SPLURGE_ITEMS.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(SPLURGE_POOL_SIZE, arr.length));
}

// ------------------------------------------------------------
// v5 #8 · 董事会质询题库：奢靡消费触发质询时，从题库确定性抽 INQUIRY_QUESTION_COUNT 道
// 每题 3 选 1（options 里 correct 为正确项下标）。题目内容为「公司治理 / 财务常识」喜剧化梗题。
// ------------------------------------------------------------
export interface BoardQuestion {
  q: string;
  options: [string, string, string]; // 三个选项文案
  correct: number; // 0/1/2 正确项下标
}

export const BOARD_QUESTION_BANK: BoardQuestion[] = [
  {
    q: "董事会问：这笔「镶钻机械表」的采购，走的是哪个会计科目？",
    options: ["固定资产", "管理费用——老板开心费", "研发支出——看表看时间"],
    correct: 1,
  },
  {
    q: "董事问：你把公司现金都投了风口盲盒，风险敞口是多少？",
    options: ["可控，因为运气好", "100% 归零风险，但我赌赢了不用问", "有专业风控模型背书"],
    correct: 1,
  },
  {
    q: "监事问：分红为什么突然停了？",
    options: ["现金流紧张，等风口回款", "被投资人套现减持了", "我忘了开分红开关"],
    correct: 1,
  },
  {
    q: "独董问：创始人的直播打赏能否计入「品牌营销费」？",
    options: ["当然可以，都是曝光", "这是个人消费，不能进公司账", "分不清，但先记上"],
    correct: 1,
  },
  {
    q: "财务问：公司账上突然少了一个亿，去向是？",
    options: ["战略投资某独角兽", "给网红刷礼物刷没了", "会计科目算错了"],
    correct: 1,
  },
  {
    q: "董事会问：股价跌破你的持股线，你打算怎么办？",
    options: ["增持摊薄成本", "先套现一部分再说", "装死等反弹"],
    correct: 0,
  },
  {
    q: "风控问：这批「未来可期」的风口项目，退出机制是什么？",
    options: ["IPO / 并购退出", "烧完就没了，不用退出", "转给下一位接盘侠"],
    correct: 2,
  },
  {
    q: "合规问：把地标建筑抵押去炒股，合规吗？",
    options: ["抵押物是谁的还说不清", "合规，只要有担保", "明显不合规，但先斩后奏"],
    correct: 2,
  },
  {
    q: "独立董事问：你的「首席体验官」服务费，到底体验了什么？",
    options: ["体验了花钱的快感", "为公司产品做体验背书", "给董事会交个差"],
    correct: 0,
  },
  {
    q: "董事会问：负债率快到 90% 了，你的还债计划是？",
    options: ["借新还旧，滚动续命", "把资产卖了还钱", "等下一轮风口翻盘"],
    correct: 1,
  },
];

/** 从题库确定性抽 N 道题（同 run + 轮次稳定复现），题目顺序打乱、选项顺序保持不变 */
export function boardQuestionsForInquiry(seedKey: string, count: number): BoardQuestion[] {
  const rng = weekRng(`board-${seedKey}`);
  const arr = BOARD_QUESTION_BANK.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(count, arr.length));
}


/** 默认头奖概率：给零成本(没有显式设置)的项目兜底一小段 */
export const WIND_DEFAULT_JACKPOT_RATE = 0.04; // 4% 概率中头奖（巨额回款）[内容]
export const WIND_JACKPOT_RANGE = WIND_JACKPOT_MULT;

/** 基于周键的确定性伪随机（与 mulberry32 同构，供纯内容函数使用） */
function weekRng(seed: string): () => number {
  let s = hashSeedInt(`windweek-${seed}`) >>> 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeedInt(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 风口投资 = 一场赌「世界会不会按你想的方向吹风」的局。amount 从项目档位里选。
 * 全量「风口池」：每周由 windProjectsForWeek 抽子集上架（每周换一批）。 */
export const WIND_POOL: WindProject[] = [
  {
    id: "w-tuancou",
    name: "社区团购卷土重来",
    emoji: "🥬",
    blurb: "团长们白天卖菜，晚上在群里传谣：『这家公司绝地求生，平台已亏到倒贴运费』——到底谁是风口上的猪，看你怎么下注。",
    newsTag: "本地生活 · 零售",
    tiers: [5e6, 2e7, 6e7, 1.5e8],
    zeroRate: 0.8,
    returnMult: [0.5, 1.6],
    riskLabel: "中高风险 · 生鲜损耗大",
  },
  {
    id: "w-aipet",
    name: "AI 宠物陪伴",
    emoji: "🐶",
    blurb: "没有感情，全是算法。给孤独的都市青年提供一只永不掉毛、永不背叛、还会替你跟相亲对象聊天的电子宠物。",
    newsTag: "AI 大模型 · 消费电子",
    tiers: [8e6, 3e7, 8e7, 2e8],
    zeroRate: 0.78,
    returnMult: [0.6, 1.8],
    riskLabel: "高风险 · 烧钱换 DAU",
  },
  {
    id: "w-robotaxi",
    name: "无人出租车春运首秀",
    emoji: "🚕",
    blurb: "无人车第一次跑春运长途，乘客要在车上过夜。系统提示：『前方有坟头，建议绕行』——没人知道它懂不懂人类的乡愁。",
    newsTag: "智能驾驶 · 出行",
    tiers: [1e7, 4e7, 1.2e8, 3e8],
    zeroRate: 0.75,
    returnMult: [0.7, 1.5],
    riskLabel: "高风险 · 政策未落地",
  },
  {
    id: "w-sharedpower",
    name: "共享充电宝 2.0",
    emoji: "🔋",
    blurb: "第一代把充电宝撒满全国然后跑路，第二代决定改收『焦虑税』：借 30 秒就要 3 块，忘了还？买断价够买十个。",
    newsTag: "本地生活 · IoT",
    tiers: [3e6, 1.5e7, 4e7, 1e8],
    zeroRate: 0.82,
    returnMult: [0.5, 1.7],
    riskLabel: "中风险 · 单位经济差",
  },
  {
    id: "w-metaverse-gym",
    name: "元宇宙健身房",
    emoji: "🏋️",
    blurb: "戴上 VR 在虚拟健身房撸铁，练完一身汗，结果发现是跑步机自带的电风扇吹的。会员卡还能顺便在当地当身份证刷。",
    newsTag: "元宇宙 · 健康",
    tiers: [2e7, 6e7, 1.5e8, 4e8],
    zeroRate: 0.72,
    returnMult: [0.8, 1.4],
    riskLabel: "高风险 · 硬件还没普及",
  },
  {
    id: "w-aisoap",
    name: "AI 写剧本的爆款综艺",
    emoji: "🎬",
    blurb: "编剧全部换成大模型，一天能出 800 集剧本。嘉宾对着提词器哭得撕心裂肺，观众对着屏幕说：这剧本我熟。",
    newsTag: "AI 内容 · 文娱",
    tiers: [1.2e7, 5e7, 1.5e8, 3.5e8],
    zeroRate: 0.68,
    returnMult: [0.8, 1.6],
    riskLabel: "中风险 · 内容审核玄学",
  },
  {
    id: "w-aisolar",
    name: "AI 太阳能屋顶电站",
    emoji: "☀️",
    blurb: "用大模型预测每一朵云的遮挡，把屋顶光伏的每一度电都榨出来。模式先进得让人怀疑：先发电，还是先给投资人画电饼？",
    newsTag: "新能源 · AI 调度",
    tiers: [6e6, 2.5e7, 7e7, 1.8e8],
    zeroRate: 0.74,
    returnMult: [0.6, 1.7],
    riskLabel: "中高风险 · 并网政策玄学",
    jackpotRate: 0.05,
  },
  {
    id: "w-lowaltitude",
    name: "低空经济无人机快递",
    emoji: "🚁",
    blurb: "以后不是外卖员敲门，是无人机在你阳台盘旋。但第一步得先给小区物业解释：『它不是来炸你家窗的，是来投快递的。』",
    newsTag: "低空经济 · 物流",
    tiers: [8e6, 3e7, 9e7, 2.2e8],
    zeroRate: 0.72,
    returnMult: [0.6, 1.6],
    riskLabel: "高风险 · 空域审批地狱",
    jackpotRate: 0.06,
  },
  {
    id: "w-aiorder",
    name: "AI 大厨预制菜中央厨房",
    emoji: "🥘",
    blurb: "菜谱由大模型研发，炒菜交给机械臂，配送交给外卖平台。唯一的问题：吃它的人，是先被 AI 感动，还是先被厨房感动出工伤？",
    newsTag: "AI 应用 · 食品",
    tiers: [4e6, 1.8e7, 5e7, 1.2e8],
    zeroRate: 0.7,
    returnMult: [0.7, 1.5],
    riskLabel: "中风险 · 预制菜口碑翻车",
    jackpotRate: 0.05,
  },
  {
    id: "w-aisheep",
    name: "脑机接口戒网瘾学校",
    emoji: "🧠",
    blurb: "给沉迷手机的少年装上脑机接口，一刷短视频就电击。家长排队报名，孩子们排队把学校告上法庭。风口正盛的灰色地带。",
    newsTag: "脑机接口 · 教育",
    tiers: [1e7, 4e7, 1e8, 2.5e8],
    zeroRate: 0.76,
    returnMult: [0.6, 1.7],
    riskLabel: "高风险 · 伦理监管雷区",
    jackpotRate: 0.07,
  },
  {
    id: "w-spacemining",
    name: "小行星采矿第一批矿",
    emoji: "☄️",
    blurb: "地球上能挖的都挖得差不多了，是时候去小行星上采矿了。发射费够你把全地球的矿买一遍——但万一真挖到了呢？",
    newsTag: "航天 · 深空",
    tiers: [5e7, 1.5e8, 4e8, 1e9],
    zeroRate: 0.85,
    returnMult: [0.8, 1.4],
    riskLabel: "极高风险 · 上天级投入",
    jackpotRate: 0.02,
  },
  {
    id: "w-chatpet",
    name: "情感大模型陪聊诊所",
    emoji: "💬",
    blurb: "人类已经不想跟人类聊天了，改跟大模型倾诉。每秒钟有几万人对着屏幕说『你懂我』，平台后台导流到心理医生。",
    newsTag: "大模型 · 社交",
    tiers: [5e6, 2e7, 6e7, 1.6e8],
    zeroRate: 0.72,
    returnMult: [0.6, 1.8],
    riskLabel: "中高风险 · 数据隐私风波",
    jackpotRate: 0.06,
  },
  // ---- v5 批次 A 追加 20 个风口项目（总量 12→32，全部虚构名、无真实品牌）----
  {
    id: "w-aispliter",
    name: "AI 数字分身替老板开会",
    emoji: "👔",
    blurb: "给打工人的分身装上大模型，替你开会、替你点头、替你『知道了』。唯一不敢替你做的：下班。风口正中打工人心坎。",
    newsTag: "AI 应用 · 办公",
    tiers: [6e6, 2.5e7, 7e7, 1.8e8],
    zeroRate: 0.72,
    returnMult: [0.6, 1.6],
    riskLabel: "中高风险 · 会议纪要泄漏",
  },
  {
    id: "w-aiwear",
    name: "AI 穿搭搭子",
    emoji: "👗",
    blurb: "对着镜子扫一眼，大模型当场点评你的穿搭，还附赠一句『这身像你欠了债』。爱美人士趋之若鹜，毒舌 AI 被投诉到下架。",
    newsTag: "AI 消费 · 服装",
    tiers: [4e6, 1.8e7, 5e7, 1.3e8],
    zeroRate: 0.7,
    returnMult: [0.6, 1.7],
    riskLabel: "中风险 · 审美玄学",
  },
  {
    id: "w-dronefarm",
    name: "无人机撒药植保队",
    emoji: "🌾",
    blurb: "一村一台无人机，替老乡看庄稼、撒农药、算收成。口号响亮：让种地也插上翅膀——只要别把邻村的田也喷了。",
    newsTag: "农业科技 · 低空",
    tiers: [5e6, 2e7, 6e7, 1.5e8],
    zeroRate: 0.68,
    returnMult: [0.6, 1.6],
    riskLabel: "中风险 · 农田纠纷",
    jackpotRate: 0.05,
  },
  {
    id: "w-aisearch",
    name: "AI 搜索烧钱大战",
    emoji: "🔍",
    blurb: "巨头们为一句『帮我找找昨晚那家店』砸进上百亿。你问他：你们烧这么多钱图啥？他反问：你猜答案值多少。",
    newsTag: "大模型 · 搜索",
    tiers: [1e7, 4e7, 1.2e8, 3e8],
    zeroRate: 0.78,
    returnMult: [0.6, 1.7],
    riskLabel: "高风险 · 巨头围剿",
    jackpotRate: 0.05,
  },
  {
    id: "w-heatpump",
    name: "空气能采暖下乡",
    emoji: "🔥",
    blurb: "给北方农村装空气能取暖，冬天屋里暖得能穿短袖。老乡直呼真香，就是电费账单比烧煤还刺激。政策补贴一下来就疯抢。",
    newsTag: "新能源 · 家电下乡",
    tiers: [3e6, 1.5e7, 4.5e7, 1.1e8],
    zeroRate: 0.7,
    returnMult: [0.7, 1.6],
    riskLabel: "中风险 · 补贴退坡",
  },
  {
    id: "w-aisubtitle",
    name: "AI 同传翻译耳机",
    emoji: "🎧",
    blurb: "戴上耳机，老外说的话立刻翻译成方言。连你奶奶的家乡话它都能听懂——然后翻译成更让人听不懂的普通话。",
    newsTag: "AI 硬件 · 出海",
    tiers: [8e6, 3e7, 8e7, 2e8],
    zeroRate: 0.74,
    returnMult: [0.5, 1.8],
    riskLabel: "高风险 · 方言库成本",
    jackpotRate: 0.06,
  },
  {
    id: "w-lunarexpo",
    name: "月球基地沉浸式展馆",
    emoji: "🌕",
    blurb: "在地球上先盖一个月球基地展馆收门票，等真上月球了再拆了搬上去。投资人看完直呼科幻，又偷偷问能退股吗。",
    newsTag: "文旅 · 航天",
    tiers: [1e7, 5e7, 1.5e8, 3.5e8],
    zeroRate: 0.8,
    returnMult: [0.7, 1.5],
    riskLabel: "极高风险 · 纯讲故事",
  },
  {
    id: "w-aifinance",
    name: "AI 记账理财小助手",
    emoji: "💰",
    blurb: "大模型替你记账、分析、提醒你『再花就破产了』。用户怒而卸载：它说的都是我不想听的实话。",
    newsTag: "金融科技 · AI",
    tiers: [5e6, 2e7, 6e7, 1.6e8],
    zeroRate: 0.7,
    returnMult: [0.6, 1.7],
    riskLabel: "中高风险 · 牌照监管",
  },
  {
    id: "w-evdig",
    name: "储能充电桩城市换血",
    emoji: "🔌",
    blurb: "给每个小区装上大号充电桩加储能柜，夜里便宜电存起来白天卖。电网说欢迎，物业说场地租金先谈，隔壁老小区说先解决车位。",
    newsTag: "新能源 · 基建",
    tiers: [6e6, 2.5e7, 8e7, 2e8],
    zeroRate: 0.72,
    returnMult: [0.6, 1.6],
    riskLabel: "中风险 · 电网扩容慢",
    jackpotRate: 0.05,
  },
  {
    id: "w-aiopera",
    name: "AI 全息演唱会巡演",
    emoji: "🎤",
    blurb: "不用真人到场，全息投影开万人演唱会。票价还更贵——因为粉丝说：『终于不用怕塌房了』，AI 永远在营业。",
    newsTag: "AI 内容 · 演出",
    tiers: [1e7, 4e7, 1.1e8, 2.6e8],
    zeroRate: 0.7,
    returnMult: [0.7, 1.6],
    riskLabel: "中风险 · 肖像授权纠纷",
    jackpotRate: 0.06,
  },
  {
    id: "w-spacecraftfood",
    name: "太空农场无土生菜",
    emoji: "🥗",
    blurb: "在空间站里种生菜，长得比地球上还水灵。等宇航员吃剩的批量下凡，就是『来自星星的沙拉』，一颗卖一颗白菜的价。",
    newsTag: "航天 · 农业",
    tiers: [2e7, 7e7, 2e8, 5e8],
    zeroRate: 0.82,
    returnMult: [0.7, 1.4],
    riskLabel: "极高风险 · 成本下不来",
  },
  {
    id: "w-aisort",
    name: "AI 垃圾分类督查队",
    emoji: "♻️",
    blurb: "摄像头一照就知道你丢的是不是厨余，错了当场喊话。大妈队长终于可以退休，改让 AI 天天追着人喊『你分错了』。",
    newsTag: "AI 城市治理",
    tiers: [3e6, 1.5e7, 4e7, 1e8],
    zeroRate: 0.68,
    returnMult: [0.6, 1.7],
    riskLabel: "中风险 · 居民嫌烦",
  },
  {
    id: "w-evtruck",
    name: "电动重卡无人矿卡队",
    emoji: "🚚",
    blurb: "矿区里跑的全是无人电动重卡，24 小时不停歇，司机师傅改行当运维。矿主开心省下人力，就是下大雨时它偶尔迷路。",
    newsTag: "智能驾驶 · 矿区",
    tiers: [1e7, 4e7, 1.2e8, 3e8],
    zeroRate: 0.74,
    returnMult: [0.6, 1.6],
    riskLabel: "高风险 · 矿区信号差",
    jackpotRate: 0.05,
  },
  {
    id: "w-aihistory",
    name: "AI 复原古代名场面直播",
    emoji: "🏺",
    blurb: "用大模型把史书里没写的情节演出来，一夜涨粉千万。历史学家集体沉默，考古队看了想报警。播放量是真高。",
    newsTag: "AI 内容 · 文旅",
    tiers: [8e6, 3.5e7, 1e8, 2.4e8],
    zeroRate: 0.68,
    returnMult: [0.8, 1.5],
    riskLabel: "中风险 · 考据翻车",
  },
  {
    id: "w-soilrobot",
    name: "果园采摘机器人",
    emoji: "🍎",
    blurb: "机械臂一天能摘一万颗苹果，还不带磕碰。果农拍手叫好，然后发现它认不出哪颗是坏的——坏的也全给你摘下来了。",
    newsTag: "农业机器人",
    tiers: [5e6, 2.2e7, 6.5e7, 1.6e8],
    zeroRate: 0.7,
    returnMult: [0.6, 1.6],
    riskLabel: "中风险 · 地形复杂",
  },
  {
    id: "w-aisubmarine",
    name: "AI 水下机器人探矿",
    emoji: "🌊",
    blurb: "潜到深海找锰结核，声呐一响全是金属。国家说深海资源是大家的，公司说你潜不了就别管我挖什么。",
    newsTag: "海洋科技 · 资源",
    tiers: [3e7, 1e8, 3e8, 8e8],
    zeroRate: 0.85,
    returnMult: [0.8, 1.3],
    riskLabel: "极高风险 · 生态争议",
  },
  {
    id: "w-aihomecook",
    name: "AI 定制营养餐订阅",
    emoji: "🍱",
    blurb: "大模型天天盯着你的体检报告和外卖记录，帮你算好每顿吃啥。用户点赞：确实瘦了；又摇头：钱包也跟着瘦了。",
    newsTag: "AI 健康 · 食品",
    tiers: [4e6, 1.8e7, 5.5e7, 1.4e8],
    zeroRate: 0.66,
    returnMult: [0.6, 1.7],
    riskLabel: "中风险 · 供应链损耗",
  },
  {
    id: "w-aibridge",
    name: "AI 质检大桥巡检",
    emoji: "🌉",
    blurb: "无人机加 AI 替大桥做『体检』，裂缝比人眼看得清。以后修桥不用封路，先封 AI 的服务器就行。",
    newsTag: "AI 基建 · 工程",
    tiers: [1e7, 4e7, 1.2e8, 2.8e8],
    zeroRate: 0.72,
    returnMult: [0.6, 1.6],
    riskLabel: "中风险 · 甲方预算收紧",
  },
  {
    id: "w-aischolar",
    name: "AI 论文代发工作室",
    emoji: "📄",
    blurb: "代写、代查重、代投稿一条龙。学术圈人人喊打，生意却好到爆。被点名那天，创始人连夜把服务器搬去了境外。",
    newsTag: "AI 教育 · 灰色",
    tiers: [2e7, 6e7, 1.5e8, 3.5e8],
    zeroRate: 0.8,
    returnMult: [0.6, 1.6],
    riskLabel: "极高风险 · 学术诚信红线",
  },
  {
    id: "w-aibaby",
    name: "AI 婴儿睡眠监测垫",
    emoji: "👶",
    blurb: "垫在床垫下，AI 实时看宝宝呼吸、翻身、踢被子。新手爸妈安心到睡不着，因为总想盯着屏幕看那根曲线。",
    newsTag: "AI 母婴 · 健康",
    tiers: [6e6, 2.5e7, 7.5e7, 1.9e8],
    zeroRate: 0.66,
    returnMult: [0.6, 1.7],
    riskLabel: "中风险 · 医疗误判争议",
  },
];

/** 兼容别名：WIND_POOL 全量风口池（历史 import 用）。新代码应走 windProjectsForWeek。 */
export const WIND_PROJECTS: WindProject[] = WIND_POOL;

/** 旧的盲盒项目名（兼容历史 pendingBox，仅渲染兜底用） */
export const BLIND_BOX_PROJECTS: Array<{ name: string; emoji: string }> = [
  { name: "社区团购", emoji: "🥬" },
  { name: "AI 宠物", emoji: "🐶" },
  { name: "无人出租车", emoji: "🚕" },
  { name: "共享充电宝+", emoji: "🔋" },
  { name: "元宇宙健身房", emoji: "🏋️" },
];

// ------------------------------------------------------------
// 事件卡模板：厄运 ≥10 条，好运少量（好运卡是敌人）
// effect 由引擎在结算路径真实执行（不许 UI 表演）
// ------------------------------------------------------------

export type CardEffect =
  | { kind: "STOCK_HIT"; sector?: string; companyId?: string; pct: number } // 相关持股 ±%
  | { kind: "CASH_FINE"; pct: number } // 现金罚没/奖励 ±%（负数=进账）
  | { kind: "ESTATE_HIT"; tier: EstateTier; pct: number } // 地产档 N 估值 ±%
  | { kind: "MEME_PUMP"; pct: number } // 妖股 ±%
  | { kind: "DEBT_HIT"; pct: number } // 直接负债（按总资产 ×pct，增加经营负债）
  | { kind: "OPINION"; tone: "pos" | "neg" }; // 方向6·舆情事件：翻出即发酵为公司舆情，下一轮影响自营公司营收/估值/排面

export interface CardTemplate {
  id: string;
  type: "DOOM" | "LUCK";
  title: string;
  text: string;
  effect: CardEffect;
  rare?: boolean;
}

export const DOOM_CARDS: CardTemplate[] = [
  { id: "d-factory", type: "DOOM", title: "工厂爆炸", text: "代工厂深夜起火，产能告急。", effect: { kind: "STOCK_HIT", pct: 0.05 } },
  { id: "d-tax", type: "DOOM", title: "税务稽查", text: "稽查大队上门，现金先补一部分。", effect: { kind: "CASH_FINE", pct: 0.03 } },
  { id: "d-cto", type: "DOOM", title: "核心高管离职", text: "CTO 留下一句「去追求梦想」就走了，媒体盯你问接班人。", effect: { kind: "OPINION", tone: "neg" } },
  { id: "d-leak", type: "DOOM", title: "数据泄露风波", text: "用户数据被曝泄露，全网在讨论你还值不值得被信任。", effect: { kind: "OPINION", tone: "neg" } },
  { id: "d-island", type: "DOOM", title: "私人岛屿被陨石击中", text: "概率极小，但法律上它确实发生了。", effect: { kind: "ESTATE_HIT", tier: 4, pct: 0.5 }, rare: true },
  { id: "d-recall", type: "DOOM", title: "全球召回", text: "产品有缺陷，召回费用天价。", effect: { kind: "STOCK_HIT", pct: 0.07 } },
  { id: "d-lawsuit", type: "DOOM", title: "集体诉讼", text: "股东们组团来要说法。", effect: { kind: "CASH_FINE", pct: 0.04 } },
  { id: "d-censor", type: "DOOM", title: "版号撤销", text: "游戏版号被收回，管线报废。", effect: { kind: "STOCK_HIT", sector: "GAMING", pct: 0.08 } },
  { id: "d-tariff", type: "DOOM", title: "关税大棒", text: "海外业务一夜之间贵了 20%。", effect: { kind: "STOCK_HIT", sector: "HARDWARE", pct: 0.06 } },
  { id: "d-audit", type: "DOOM", title: "财报暴雷", text: "审计师连夜辞职。", effect: { kind: "STOCK_HIT", pct: 0.06 } },
  { id: "d-flood", type: "DOOM", title: "别墅水淹", text: "暴雨夜，地库全泡汤。", effect: { kind: "ESTATE_HIT", tier: 3, pct: 0.3 } },
  // ---- 第 8 轮扩充（事件池总量 ≈50 张）----
  { id: "d2-fineday", type: "DOOM", title: "罚单雨", text: "一顿操作猛如虎，监管罚单一串五。", effect: { kind: "CASH_FINE", pct: 0.025 } },
  { id: "d2-warranty", type: "DOOM", title: "天价保修", text: "手机进水能修、手表进水能修，就是报价离谱。", effect: { kind: "CASH_FINE", pct: 0.02 } },
  { id: "d2-pension", type: "DOOM", title: "补缴社保", text: "员工把公司告了，判补缴十年社保。", effect: { kind: "CASH_FINE", pct: 0.05 } },
  { id: "d2-ransom", type: "DOOM", title: "数据勒索", text: "黑客把数据库加密了，赎金只收比特币。", effect: { kind: "CASH_FINE", pct: 0.06 } },
  { id: "d2-crowdrefund", type: "DOOM", title: "用户集体退款", text: "说好永久免费的开始收费，用户一边退款一边差评。", effect: { kind: "CASH_FINE", pct: 0.04 } },
  { id: "d2-compete", type: "DOOM", title: "竞业诉讼", text: "前高管跳槽带走了整条业务线，赔偿金判得手软。", effect: { kind: "CASH_FINE", pct: 0.05 } },
  { id: "d2-bonus24", type: "DOOM", title: "全员年终奖 24 薪", text: "年会上你大手一挥，财务总监当场递交辞呈。", effect: { kind: "CASH_FINE", pct: 0.045 } },
  { id: "d2-office", type: "DOOM", title: "总部被迫搬迁", text: "租约到期被房东赶走，整栋搬到郊区，装修费自理。", effect: { kind: "CASH_FINE", pct: 0.035 } },
  { id: "d2-chatbot", type: "DOOM", title: "AI 客服翻车", text: "大模型客服把用户骂了一顿，截图被顶上了热搜。", effect: { kind: "OPINION", tone: "neg" } },
  { id: "d2-blackout", type: "DOOM", title: "数据中心断电", text: "机房所在城市限电，服务中断六小时。", effect: { kind: "STOCK_HIT", pct: 0.04 } },
  { id: "d2-supply", type: "DOOM", title: "供应链断供", text: "核心芯片缺货，产线停摆三周。", effect: { kind: "STOCK_HIT", sector: "HARDWARE", pct: 0.08 } },
  { id: "d2-review", type: "DOOM", title: "评分雪崩", text: "新版本口碑崩了，评分从 9.0 一路跌到 3.0，测评区全是差评。", effect: { kind: "OPINION", tone: "neg" } },
  { id: "d2-adrun", type: "DOOM", title: "广告主跑路", text: "头部大客户批量撤单，投资人关心你明年的收入从哪来。", effect: { kind: "OPINION", tone: "neg" } },
  { id: "d2-antitrust", type: "DOOM", title: "反垄断旧账", text: "平台「二选一」的旧账被翻了出来。", effect: { kind: "STOCK_HIT", sector: "PLATFORM", pct: 0.07 } },
  { id: "d2-idol", type: "DOOM", title: "代言人塌房", text: "代言明星一夜塌房，物料全下架重拍。", effect: { kind: "STOCK_HIT", pct: 0.04 } },
  { id: "d2-dao", type: "DOOM", title: "团队出走创业", text: "核心团队集体出走，带走了代码和咖啡机。", effect: { kind: "STOCK_HIT", pct: 0.06 } },
  { id: "d2-sinkhole", type: "DOOM", title: "地下天坑", text: "小区地下惊现天坑，车库整层报废。", effect: { kind: "ESTATE_HIT", tier: 4, pct: 0.35 } },
  { id: "d2-mold", type: "DOOM", title: "豪宅发霉", text: "海景房常年返潮，墙角长出一片蘑菇林。", effect: { kind: "ESTATE_HIT", tier: 3, pct: 0.25 } },
  { id: "d2-illegal", type: "DOOM", title: "违建强拆", text: "当年加的那层阳台是违建，强拆通知加罚款一起来了。", effect: { kind: "ESTATE_HIT", tier: 2, pct: 0.3 } },
  { id: "d2-flop", type: "DOOM", title: "老破小流拍", text: "挂牌一年无人问津，中介劝你赶紧割肉。", effect: { kind: "ESTATE_HIT", tier: 1, pct: 0.4 } },
  { id: "d2-firebnb", type: "DOOM", title: "民宿火灾", text: "网红民宿电线老化起火，保险公司说这是「人为疏忽」。", effect: { kind: "ESTATE_HIT", tier: 2, pct: 0.5 }, rare: true },
  { id: "d2-medical", type: "DOOM", title: "天价体检", text: "在私立医院做了个全面体检，账单够买一辆车——先记账上。", effect: { kind: "DEBT_HIT", pct: 0.03 } },
  { id: "d2-patent", type: "DOOM", title: "专利碰瓷", text: "专利流氓告你侵权，庭外和解费直接挂账。", effect: { kind: "DEBT_HIT", pct: 0.05 } },
  { id: "d2-crash", type: "DOOM", title: "超跑试驾事故", text: "试驾超跑撞了护栏，4S 店把账单寄到你家。", effect: { kind: "DEBT_HIT", pct: 0.04 } },
  { id: "d2-taxdebt", type: "DOOM", title: "税务滞纳", text: "稽查认定偷漏税，补缴加滞纳金——先记在账上。", effect: { kind: "DEBT_HIT", pct: 0.08 } },
  { id: "d2-bail", type: "DOOM", title: "取保候审", text: "因为一句「下周回国」被请去喝茶，保释金只能靠借。", effect: { kind: "DEBT_HIT", pct: 0.06 }, rare: true },
  { id: "d2-islanddebt", type: "DOOM", title: "小岛分期", text: "一时冲动定下太平洋小岛，尾款分期成了终身负债。", effect: { kind: "DEBT_HIT", pct: 0.12 }, rare: true },
  { id: "d2-mooring", type: "DOOM", title: "游艇泊位年费", text: "游艇泊位加养护年费账单到账，先欠着吧。", effect: { kind: "DEBT_HIT", pct: 0.025 } },
];

export const LUCK_CARDS: CardTemplate[] = [
  { id: "l-legacy", type: "LUCK", title: "意外遗产", text: "远房姑妈留下一笔钱，会计连夜给账面做了个加法。", effect: { kind: "CASH_FINE", pct: -0.04 } },
  { id: "l-memepump", type: "LUCK", title: "重仓股乌龙涨停", text: "操盘手把卖单敲成了买单，你重仓的股票红得发紫——逢高套现一小笔落袋为安。", effect: { kind: "CASH_FINE", pct: -0.05 } },
  { id: "l-refund", type: "LUCK", title: "退税到账", text: "税务局说多收了，一笔税款原路退回，先落袋为安。", effect: { kind: "CASH_FINE", pct: -0.03 } },
  // ---- 第 8 轮扩充 ----
  { id: "l2-redpack", type: "LUCK", title: "红包错发", text: "财务手滑在公司群发了个全员大红包，没人好意思退还。", effect: { kind: "CASH_FINE", pct: -0.02 } },
  { id: "l2-patentsale", type: "LUCK", title: "吃灰专利卖出", text: "一项吃灰十年的专利被大厂买走，账上又多了一笔。", effect: { kind: "CASH_FINE", pct: -0.04 } },
  { id: "l2-subsidy", type: "LUCK", title: "政府补贴到账", text: "被认定为专精特新小巨人，补贴直接打款到账。", effect: { kind: "CASH_FINE", pct: -0.06 } },
  { id: "l2-ipo", type: "LUCK", title: "子公司分拆上市", text: "子公司 IPO 超额认购，账面估值原地抬升。", effect: { kind: "CASH_FINE", pct: -0.08 } },
  { id: "l2-mascot", type: "LUCK", title: "吉祥物爆红", text: "公司吉祥物表情包出圈，全网都在拿它当代餐和头像。", effect: { kind: "OPINION", tone: "pos" } },
  { id: "l2-award", type: "LUCK", title: "行业大奖到手", text: "年度产品奖颁给了你，媒体通稿铺了一整版夸你的商业模式。", effect: { kind: "OPINION", tone: "pos" } },
  { id: "l2-ceoviral", type: "LUCK", title: "老板发言出圈", text: "你一段真诚发言被剪成金句，路人粉涨了一波又一波。", effect: { kind: "OPINION", tone: "pos" } },
  { id: "l2-rdcredit", type: "LUCK", title: "研发加计扣除", text: "税务局认可了研发加计扣除，退回一大笔现金。", effect: { kind: "CASH_FINE", pct: -0.05 } },
  { id: "l2-insure", type: "LUCK", title: "保险全额理赔", text: "车被撞了，保险不仅全赔还多赔了精神损失费。", effect: { kind: "CASH_FINE", pct: -0.04 } },
  { id: "l2-memegain", type: "LUCK", title: "妖股乌龙翻红", text: "操盘手把卖单敲成了买单，你的妖股红得发紫。", effect: { kind: "MEME_PUMP", pct: 0.15 } },
];

// ------------------------------------------------------------
// 墓志铭模板库（≥20 条）：死亡回放随机抽 1 条
// ------------------------------------------------------------

export const EPITAPHS: string[] = [
  "他本可以带着 10 亿退休。",
  "妖股诚不欺我，只欺其他人。",
  "亏钱的速度超过了赚钱的想象力。",
  "风口上的猪，落地姿势不佳。",
  "他证明了一个道理，但代价是 10 亿。",
  "钱没花完，但面子花完了。",
  "深渊里全是同类，他还是觉得挤。",
  "长期主义者的最后一个长期，是一周。",
  "他相信常识，常识让他破产。",
  "财务自由之前，先实现了财务自由落体。",
  "10 亿的本金，换来了 3 天的热搜。",
  "别人恐惧我贪婪，别人贪婪他满仓。",
  "他不是在抄底，就是在抄底的路上。",
  "排面值满分，资产负债表零分。",
  "银行说：这次换我们把您清仓。",
  "癌症没扩散，他的现金流先扩散了。",
  "他知道这是击鼓传花，只是没想到鼓在第一天就坏了。",
  "复利是世界第八大奇迹，他体验的是负号那半。",
  "曾经有一份 10 亿的资产包放在他面前……",
  "人生建议：先看懂世界，再看懂银行短信。",
  "他说要改变世界，世界先改变了他的净资产。",
  " RIP：一个被好运卡耽误的破产者。",
];

/** 页脚固定文案（内容红线） */
export const FOOTER_TEXT = "本游戏纯属虚构娱乐，不构成任何投资建议。";

/** 技能展示文案（选人界面用）。全部技能服务于「败家」：加速亏钱 / 烧更多 / 让好事黄掉，绝无资产增值。 */
export const SKILL_LABELS: Record<CeoSkillId, string> = {
  COURAGE_BOX: "🎁 头铁接盘：风口投资回本 / 头奖上限 ×0.5（亏多一半）",
  REROLL_CARD: "🔁 好运驱逐：好运卡可撕掉重抽为厄运（每周 1 次）",
  NOBLE_HIRE: "👔 贵族高管：奢靡消费槽位 +1（多一个烧钱口）",
  HYPE_DISCOUNT: "📢 一掷千金：热搜/公关类奢靡价格 ×2（烧得更狠）",
  CARD_PREVIEW: "🔮 算法推荐：直读牌型，厄运效果放大 ×1.2",
  OFFSHORE: "🏝️ 下周回国：好运到账的现金被跑路中介抽走 30%",
  FACE_DOUBLE: "😎 首席体验官：奢靡价格 ×1.5 仍买单，排面 ×2（又贵又装）",
  JINX: "🕯️ 行业冥灯：持有妖股暴跌概率 95%",
};
