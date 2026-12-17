// v5 #6《大厂风云》曝光度正/负子项（独立负担维度）
// 概念：把「排面值」语义升级为「曝光度」，下设 正面值(pos) / 负面值(neg) 两个子项。
// 关键设计（净量保留 + 子项增量，避免推倒既有烧钱数值体系）：
//   - faceScore 仍是「净曝光度」的引擎量，继续驱动 排面榜/奢靡额度/排面变现/风口百分比 等全部既有逻辑，**不改语义不改字段**。
//   - pos（正面曝光存量）：随烧钱/正面舆情积累，展示「你看多高调」的正向一面。
//   - neg（负面曝光负担）：独立累计的「麻烦指数」，来自负面舆情反噬、被识破的操纵、以及后续 C(#7跌破控股)/D(#8质询处罚)。
//     neg 越高越容易在每轮随机触发一件负面事件（用户需求：负面值过高随机触发负面事件），也可被操控舆论的「澄清公关」降低。
// 本字段服务 #7 / #8 的地基；不掺入 faceScore 正向玩法，避免把成熟机制改乱。
// 数据存 PlayerRun.exposureJson：ExposureState

export interface ExposureState {
  pos: number; // 正面曝光存量（展示）
  neg: number; // 负面曝光负担（累计，≥0）
  lastNegEventRound: number; // 最近一次因 neg 过高触发的随机负面事件的轮次（冷却防连刷）
}

export function emptyExposure(): ExposureState {
  return { pos: 0, neg: 0, lastNegEventRound: -1 };
}

/** 负面曝光高到触发随机负面事件的阈值判断：neg ≥ 阈值才可能触发 */
export function negOverflow(neg: number, threshold: number): boolean {
  return neg >= threshold;
}
