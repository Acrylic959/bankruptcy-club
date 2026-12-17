// ============================================================
// 《大厂风云》方向 5 · 角色引擎（纯计算，无 db）
// - 被动技能：每位 CEO 常驻的数值修正，从 config/roles.ts 取被动参数，
//   通过一系列纯函数返回对既有结算点的修正量，由各引擎文件读取应用。
// - 主动技能：解析一次发动（cast）的纯逻辑 + 冷却判定；落库由 runDb 做。
// 说明：被动/主动都以 ceoId 关联；未知 ceoId 一律返回"无修正"，安全降级。
// ============================================================

import { CEO_ROLES, ceoRoleOf, CeoAttr, PassiveId, ActiveId } from "@/config/roles";

export { ceoRoleOf }; // 供 runDb 便捷取角色卡（含主动 id 分流）

/** 单 CEO 展示视图（选人卡 / 主面板角色卡 / 档案共用） */
export interface CeoRoleView {
  attrs: CeoAttr[];
  passiveId: PassiveId | "";
  passiveName: string;
  passiveDesc: string;
  activeId: ActiveId | "";
  activeName: string;
  activeDesc: string;
  cooldown: number;
}

export function roleViewOf(ceoId: string): CeoRoleView {
  const role = ceoRoleOf(ceoId);
  if (!role) {
    return { attrs: [], passiveId: "", passiveName: "", passiveDesc: "", activeId: "", activeName: "", activeDesc: "", cooldown: 0 };
  }
  return {
    attrs: role.attrs,
    passiveId: role.passiveId,
    passiveName: role.passiveName,
    passiveDesc: role.passiveDesc,
    activeId: role.activeId,
    activeName: role.activeName,
    activeDesc: role.activeDesc,
    cooldown: role.cooldown,
  };
}

/** 取被动参数对象（含各修正量，常量集中在 tuning 初值处由引擎读取）。此处只按 id 取"是否命中"。 */
function hasPassive(ceoId: string, id: PassiveId): boolean {
  const role = ceoRoleOf(ceoId);
  return role ? role.passiveId === id : false;
}
function hasActive(ceoId: string, id: ActiveId): boolean {
  const role = ceoRoleOf(ceoId);
  return role ? role.activeId === id : false;
}

// ------------------------------------------------------------
// 被动 · 数值修正（返回对既有结算点的修正量）
// ------------------------------------------------------------

/** 风投归零率偏移（用于下注时固化）：雷总 −0.10(利好)；老罗 +0.10(黑天鹅·双刃) */
export function windZeroShift(ceoId: string): number {
  if (hasPassive(ceoId, "wind-smell")) return -0.1;
  if (hasPassive(ceoId, "jinx-arrow")) return 0.1;
  return 0;
}

/** 风投头奖命中率加成：雷总 +0.02 */
export function windJackpotBonus(ceoId: string): number {
  return hasPassive(ceoId, "wind-smell") ? 0.02 : 0;
}

/** 网络舆论成本倍率：小马 0.8（−20%） */
export function spinCostMult(ceoId: string): number {
  return hasPassive(ceoId, "money-top") ? 0.8 : 1;
}

/** 烧钱返排面倍率：校长 ×1.5（奢靡等烧钱操作产生的排面被放大） */
export function burnFaceMult(ceoId: string): number {
  return hasPassive(ceoId, "ceo-exp") ? 1.5 : 1;
}

/** 烧钱榜计入倍率：马老师 ×1.1（每笔烧钱额外 +10% 计入累计烧钱） */
export function burnCreditMult(ceoId: string): number {
  return hasPassive(ceoId, "money-blind") ? 1.1 : 1;
}

/** 自营实业营收倍率：强子 ×1.15 */
export function bizRevMult(ceoId: string): number {
  return hasPassive(ceoId, "heavy-real") ? 1.15 : 1;
}

/** 主动操控舆论/注入的正面流量额外加成：小马（成功那波正面流量 +30%） */
export function forcedPosRevBonus(ceoId: string): number {
  return hasPassive(ceoId, "money-top") ? 0.3 : 0;
}

/** 一鸣：被抽中负面舆情时的规避概率（规避 = 该轮负面被压住，不打折营收/不扣排面） */
export function negEvadeChance(ceoId: string): number {
  return hasPassive(ceoId, "algo-preview") ? 0.4 : 0;
}

/** 贾老板：破产宽限 tick 加成（债务到期可多拖 1 轮） */
export function bankruptGraceBonus(ceoId: string): number {
  return hasPassive(ceoId, "nextweek-home") ? 1 : 0;
}

/** 贾老板：银行处置折价宽限倍率（处置资产时按更高比例回本）——供处置路径预留 */
export function disposalRecoverMult(ceoId: string): number {
  return hasPassive(ceoId, "nextweek-home") ? 1 / 0.9 : 1;
}

/** 老罗·行业冥灯：附带"冥灯"命中提示（是否已点着）——用于 UI 语态（如 holding 妖股时展示） */
export function jinxOn(ceoId: string): boolean {
  return hasPassive(ceoId, "jinx-arrow");
}

// ------------------------------------------------------------
// 主动 · 冷却
// ------------------------------------------------------------

/** 主动技冷却状态（存 PlayerRun.activeSkillJson） */
export interface ActiveSkillState {
  lastCastRound: number; // 最近一次发动的玩家轮次（-1 = 从未发动）
}

export function emptyActiveSkill(): ActiveSkillState {
  return { lastCastRound: -1 };
}

/** 距可再发还需等几轮（0 = 已可发动）。以当前玩家轮次为基准。 */
export function activeCooldownLeft(ceoId: string, lastCastRound: number, currentRound: number): number {
  const role = ceoRoleOf(ceoId);
  if (!role) return 0;
  if (lastCastRound < 0) return 0;
  const cd = role.cooldown;
  return Math.max(0, cd - (currentRound - lastCastRound));
}

/** 发动校验：返回 null=允许，否则拒绝文案 */
export function validateCast(ceoId: string, state: ActiveSkillState, currentRound: number): string | null {
  const role = ceoRoleOf(ceoId);
  if (!role) return "未知大佬，无主动技能";
  if (state.lastCastRound >= 0 && activeCooldownLeft(ceoId, state.lastCastRound, currentRound) > 0) {
    return `${role.activeName} 冷却中，还需等 ${activeCooldownLeft(ceoId, state.lastCastRound, currentRound)} 轮`;
  }
  return null;
}

// ------------------------------------------------------------
// 主动 · 技能效果解析（返回本次发动对 run 施加的变化；db 落库在 runDb）
// ------------------------------------------------------------

/** 技能是否属于"写公司舆情横幅"类（直接把一条正面舆情刷到公司上） */
export function activeWritesBanner(activeId: ActiveId): boolean {
  return (
    activeId === "crisis-pr" || // 校长：危机公关 → 洗掉负面（刷正面横幅）
    activeId === "charity-wash" || // 马老师：公益洗白 → 负面转正面
    activeId === "live-bringfire" // 老罗：直播带火 → 拉正面热度
  );
}

/** 发起横幅类主动的即时动作：返回要写入的舆情 tone（pos=正面 / wash=把现有负面转正面） */
export function bannerActionOf(ceoId: string): "pos" | "wash" {
  const role = ceoRoleOf(ceoId);
  if (role?.activeId === "crisis-pr") return "wash";
  if (role?.activeId === "charity-wash") return "wash";
  return "pos";
}
