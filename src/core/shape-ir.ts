/**
 * 形状中间表示（Shape IR）：把"像不像"变成可测量的数值契约。
 *
 * 调研结论（docs/agent-harness-research.md）：泛化失败的根因是形状没有可测量的
 * 定义。「退台锥」与「双曲面收腰」在包围盒/体积层面完全等价，所有验证都放行。
 *
 * ShapeSpec 解决两件事：
 *  1. 生成前：AI 必须先写规格（关键位置的 z/r 采样点 + 必须避免的签名），
 *     引擎可以在写代码之前就校验这份规格（schema 级拦截）。
 *  2. 生成后：把规格重建为期望几何（轮廓曲线 / 侧影掩码），与真实网格的
 *     实测值逐点比对（see engine/mesh-profile.ts），偏差表回灌修复。
 *
 * z 与 r 都归一化：z ∈ [0,1] = 底部→顶部；r ∈ [0,1] = 0→max_radius_mm。
 * 归一化把形状和尺寸解耦——同一轮廓放任意高度都成立，而且尺度差异不会污染比对。
 */

export interface ProfilePoint {
  /** 归一化高度 ∈ [0,1]，从底部到顶部，必须严格递增。 */
  z: number;
  /** 归一化半径 ∈ (0,1]，r=1 对应 max_radius_mm。 */
  r: number;
  /** 人工可读的形态说明（"最细腰"这类），写进审核与偏差报告。 */
  note?: string;
}

export interface ShapeSpec {
  /** 主体名（如"广州塔"），用于审核员独立回忆与日志。 */
  subject: string;
  kind: 'tower_profile';
  /** 模型总高（mm）。 */
  height_mm: number;
  /** r=1 对应的实际最大半径（mm）。 */
  max_radius_mm: number;
  /** 轮廓关键点，至少 4 个（首个 z≈0、末个 z≈1）。 */
  profile: ProfilePoint[];
  /** 期望腰位（归一化高度）与容差；无腰的主体省略。 */
  waist_at?: number;
  waist_tol?: number;
  /**
   * 必须避免的形状签名（负向断言，来自事实卡）：
   *  - 'monotonic'：半径单调递减（退台锥/尖锥的签名）
   *  - 'setbacks'：径向台阶 ≥2 且单调（哈利法塔式退台塔签名）
   */
  avoid?: ('monotonic' | 'setbacks')[];
  /** 实现手法提示（voxel_sample / loft_sections / …），供检索方法技能。 */
  method?: string;
}

/** 校验失败时返回问题列表；空数组 = 通过。 */
export function validateShapeSpec(spec: unknown): string[] {
  if (typeof spec !== 'object' || spec === null) return ['shape_spec 不是对象'];
  const s = spec as Partial<ShapeSpec>;
  const problems: string[] = [];
  if (typeof s.subject !== 'string' || !s.subject.trim()) problems.push('subject 缺失');
  if (s.kind !== 'tower_profile') problems.push('kind 目前只支持 tower_profile');
  if (typeof s.height_mm !== 'number' || !(s.height_mm >= 5 && s.height_mm <= 600)) {
    problems.push('height_mm 需在 [5, 600] 之内');
  }
  if (typeof s.max_radius_mm !== 'number' || !(s.max_radius_mm >= 1 && s.max_radius_mm <= 200)) {
    problems.push('max_radius_mm 需在 [1, 200] 之内');
  }
  if (!Array.isArray(s.profile) || s.profile.length < 4) {
    problems.push('profile 至少 4 个关键点');
  } else {
    const ps = s.profile as ProfilePoint[];
    let prev = -Infinity;
    ps.forEach((p, i) => {
      if (typeof p.z !== 'number' || typeof p.r !== 'number') {
        problems.push(`profile[${i}] 缺少 z/r 数值`);
        return;
      }
      if (p.z <= prev) problems.push(`profile[${i}] 的 z 必须严格递增（当前 ${p.z} ≤ 前点 ${prev}）`);
      prev = p.z;
      if (!(p.r > 0 && p.r <= 1)) problems.push(`profile[${i}] 的 r 需在 (0, 1] 内（当前 ${p.r}）`);
    });
    const first = (s.profile as ProfilePoint[])[0]!;
    const last = (s.profile as ProfilePoint[])[(s.profile as ProfilePoint[]).length - 1]!;
    if (first.z > 0.02 && first.z !== 0) problems.push('profile 首个点 z 应为 0（底部）');
    if (last.z < 0.98 && last.z !== 1) problems.push('profile 末个点 z 应为 1（顶部）');
  }
  if (s.waist_at !== undefined && !(s.waist_at > 0.05 && s.waist_at < 0.95)) {
    problems.push('waist_at 需在 (0.05, 0.95) 内');
  }
  return problems;
}

/** profile z01 处的归一化半径（线性插值；越界钳制到端点）。 */
export function profileRadiusAt(profile: ProfilePoint[], z01: number): number {
  if (profile.length === 0) return 1;
  const first = profile[0]!;
  const last = profile[profile.length - 1]!;
  if (z01 <= first.z) return first.r;
  if (z01 >= last.z) return last.r;
  for (let i = 1; i < profile.length; i += 1) {
    const a = profile[i - 1]!;
    const b = profile[i]!;
    if (z01 <= b.z) {
      const t = (z01 - a.z) / (b.z - a.z || 1e-9);
      return a.r + t * (b.r - a.r);
    }
  }
  return last.r;
}

/** 归一化序列化（用于"题目参考答案不得出现在系统提示"的守卫测试与日志）。 */
export function specFingerprint(spec: ShapeSpec): string {
  return spec.profile.map((p) => `${p.z.toFixed(2)}|${p.r.toFixed(2)}`).join(',');
}

/**
 * 从源码提取 AI 要求写死的 PROFILE 常量（[[z,r],...] 形式的 OpenSCAD 数组）。
 * 用于计划-代码一致性检查：规格里的 profile 必须在代码里原样落地，两边不许漂移。
 * 返回 null = 源码里没有可解析的 PROFILE 常量。
 */
export function parseProfileConstant(source: string): [number, number][] | null {
  const start = /PROFILE\s*=\s*\[/.exec(source);
  if (!start) return null;
  // 从 PROFILE = [ 之后截到对应的 '];'（用括号计数匹配，嵌套 [z,r] 会被正确跳过）
  let depth = 0;
  let end = -1;
  for (let i = start.index + start[0].length - 1; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        // 后面应紧跟分号（或空白后分号）
        let j = i + 1;
        while (j < source.length && /\s/.test(source[j]!)) j += 1;
        if (source[j] === ';') end = i;
        break;
      }
    }
  }
  if (end < 0) return null;
  const inner = source.slice(start.index + start[0].length, end);
  const pairs: [number, number][] = [];
  const pairRe = /\[\s*([0-9.eE+-]+)\s*,\s*([0-9.eE+-]+)\s*\]/g;
  let pm: RegExpExecArray | null;
  while ((pm = pairRe.exec(inner)) !== null) {
    pairs.push([Number(pm[1]), Number(pm[2])]);
  }
  return pairs.length >= 2 ? pairs : null;
}

/** 两个归一化 profile 的 RMSE（z 取值按点集合并集；空集返回 Infinity）。 */
export function profilePairRmse(a: ProfilePoint[], b: ProfilePoint[]): number {
  const zs = new Set<number>();
  for (const p of a) zs.add(p.z);
  for (const p of b) zs.add(p.z);
  if (zs.size === 0) return Infinity;
  let sum = 0;
  let n = 0;
  for (const z of zs) {
    const d = profileRadiusAt(a, z) - profileRadiusAt(b, z);
    sum += d * d;
    n += 1;
  }
  return Math.sqrt(sum / n);
}