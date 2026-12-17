// ============================================================
// 《大厂风云》方向 5 · 角色三件套：属性面板(3维) + 被动 + 主动
// 每位 CEO 一张静态角色卡，纯由 ceoId 关联（不落库，content 即 source of truth）。
// - attrs: 3 维属性 0~100（凸显人设，供选人与面板展示）
// - passive: 常驻被动，挂接到引擎结算点（见 core/passives.ts）
// - active: 冷却回合主动技（主力 5 轮，贾老板债务类 8 轮），见 core/actives.ts
// 旧 v2 桌游层「败家技能」(COURAGE_BOX 等) 已在方向5 整体下线，不再使用。
// ⚠️ 数值均为初值，Monte Carlo 校准后再定稿。
// ============================================================

/** 属性池（方向 5.2）：每位取 3 维 */
export type CeoAttrKey = "流量" | "政商" | "口碑" | "投机" | "奢靡" | "技术";

export interface CeoAttr {
  key: CeoAttrKey;
  value: number; // 0~100
}

/** 被动技能 id（方向 5.3，全新命名，与旧 v2 脱钩） */
export type PassiveId =
  | "wind-smell" // 雷总·风口嗅觉
  | "money-top" // 小马·钞能力顶流
  | "ceo-exp" // 校长·首席体验官
  | "heavy-real" // 强子·重仓实干
  | "algo-preview" // 一鸣·算法预判
  | "nextweek-home" // 贾老板·下周回国
  | "money-blind" // 马老师·不知钱贵
  | "jinx-arrow"; // 老罗·行业冥灯

/** 主动技能 id（方向 5.3） */
export type ActiveId =
  | "hardcore-launch" // 雷总·硬核发布会
  | "buy-hotsearch" // 小马·买热搜
  | "crisis-pr" // 校长·危机公关
  | "supply-chain" // 强子·供应链加码
  | "growth-flywheel" // 一鸣·增长飞轮
  | "debt-swap" // 贾老板·债务置换
  | "charity-wash" // 马老师·公益洗白
  | "live-bringfire"; // 老罗·直播带火

export interface CeoRole {
  ceoId: string;
  attrs: CeoAttr[];
  passiveId: PassiveId;
  passiveName: string;
  passiveDesc: string; // 常驻被动文案
  activeId: ActiveId;
  activeName: string;
  activeDesc: string; // 主动技文案（含冷却）
  cooldown: number; // 主动技冷却（玩家轮次）
}

export const CEO_ROLES: Record<string, CeoRole> = {
  leizong: {
    ceoId: "leizong",
    attrs: [
      { key: "技术", value: 95 },
      { key: "投机", value: 82 },
      { key: "口碑", value: 74 },
    ],
    passiveId: "wind-smell",
    passiveName: "风口嗅觉",
    passiveDesc: "风投/风口归零率 −10%、头奖率 +2%",
    activeId: "hardcore-launch",
    activeName: "硬核发布会",
    activeDesc: "发动后：本轮自营营收 ×2",
    cooldown: 5,
  },
  xiaoma: {
    ceoId: "xiaoma",
    attrs: [
      { key: "流量", value: 96 },
      { key: "奢靡", value: 88 },
      { key: "投机", value: 70 },
    ],
    passiveId: "money-top",
    passiveName: "钞能力顶流",
    passiveDesc: "网络舆论价 −20%、正面流量 +30%",
    activeId: "buy-hotsearch",
    activeName: "买热搜",
    activeDesc: "发动后：为自营公司锁定一波大额正面流量，并压住一次当前负面",
    cooldown: 5,
  },
  xiaozhang: {
    ceoId: "xiaozhang",
    attrs: [
      { key: "奢靡", value: 94 },
      { key: "口碑", value: 68 },
      { key: "流量", value: 80 },
    ],
    passiveId: "ceo-exp",
    passiveName: "首席体验官",
    passiveDesc: "烧钱返排面 ×1.5（体验过的东西都成梗）",
    activeId: "crisis-pr",
    activeName: "危机公关",
    activeDesc: "发动后：立即洗掉一次当前负面舆情",
    cooldown: 5,
  },
  qiangzi: {
    ceoId: "qiangzi",
    attrs: [
      { key: "口碑", value: 90 },
      { key: "政商", value: 78 },
      { key: "技术", value: 72 },
    ],
    passiveId: "heavy-real",
    passiveName: "重仓实干",
    passiveDesc: "自营实业营收 +15%",
    activeId: "supply-chain",
    activeName: "供应链加码",
    activeDesc: "发动后：本轮业务线降本增效、营收提升，且负面承受度上升",
    cooldown: 5,
  },
  yiming: {
    ceoId: "yiming",
    attrs: [
      { key: "技术", value: 97 },
      { key: "流量", value: 90 },
      { key: "投机", value: 66 },
    ],
    passiveId: "algo-preview",
    passiveName: "算法预判",
    passiveDesc: "经营事件流中可预判风险、规避部分负面",
    activeId: "growth-flywheel",
    activeName: "增长飞轮",
    activeDesc: "发动后：某条业务线成长系数临时提升（本轮复利加速）",
    cooldown: 5,
  },
  jiaolaoban: {
    ceoId: "jiaolaoban",
    attrs: [
      { key: "投机", value: 92 },
      { key: "政商", value: 85 },
      { key: "奢靡", value: 80 },
    ],
    passiveId: "nextweek-home",
    passiveName: "下周回国",
    passiveDesc: "债务到期可拖延 1 轮、银行处置 9 折宽限",
    activeId: "debt-swap",
    activeName: "债务置换",
    activeDesc: "发动后：把一笔高息债转成低息长债",
    cooldown: 8,
  },
  malaoshi: {
    ceoId: "malaoshi",
    attrs: [
      { key: "政商", value: 88 },
      { key: "口碑", value: 84 },
      { key: "奢靡", value: 76 },
    ],
    passiveId: "money-blind",
    passiveName: "不知钱贵",
    passiveDesc: "烧钱榜每笔额外 +10% 计入",
    activeId: "charity-wash",
    activeName: "公益洗白",
    activeDesc: "发动后：把一次当前负面舆情转成正面口碑",
    cooldown: 5,
  },
  laoluo: {
    ceoId: "laoluo",
    attrs: [
      { key: "投机", value: 90 },
      { key: "口碑", value: 64 },
      { key: "流量", value: 86 },
    ],
    passiveId: "jinx-arrow",
    passiveName: "行业冥灯",
    passiveDesc: "自己重仓的股票会被冥灯点名，暴跌概率升高（双刃剑）",
    activeId: "live-bringfire",
    activeName: "直播带火",
    activeDesc: "发动后：给一家自营关联业务强拉一波正面热度",
    cooldown: 5,
  },
};

/** 取某位 CEO 的角色卡（防御：未知 ceoId 返回 null） */
export function ceoRoleOf(ceoId: string): CeoRole | null {
  return CEO_ROLES[ceoId] ?? null;
}

export const CEO_ATTR_KEYS: CeoAttrKey[] = ["流量", "政商", "口碑", "投机", "奢靡", "技术"];
