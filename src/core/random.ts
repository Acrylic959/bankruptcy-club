// 可注入 seed 的随机数工具：保证同 seed 结果可复现（Monte Carlo 校准依赖此性质）

/** mulberry32：小型可复现 PRNG，seed 为任意 32 位整数 */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return function () {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 字符串 seed 哈希为 32 位整数（fnv1a） */
export function hashSeed(seed: string | number | undefined): number {
  if (seed === undefined) return (Date.now() ^ 0x9e3779b9) >>> 0;
  if (typeof seed === "number") return seed >>> 0;
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Box-Muller 变换：标准正态随机数（依赖传入的均匀 rng，保证可复现） */
export function gaussian(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng(); // 避免 log(0)
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** 均匀分布随机数 [min, max)（依赖传入的均匀 rng，保证可复现） */
export function uniform(rng: () => number, min: number, max: number): number {
  if (!(max > min)) throw new Error(`[大厂风云] uniform 区间非法：[${min}, ${max}]`);
  return min + rng() * (max - min);
}

/** 数值防御：NaN / Infinity 直接抛错，绝不静默（工程纪律 §16.3） */
export function assertFinite(x: number, label: string): number {
  if (!Number.isFinite(x)) {
    throw new Error(`[大厂风云] 数值计算异常：${label} = ${x}，已中止以防脏数据扩散`);
  }
  return x;
}
