/**
 * 确定性形状度量：从二进制 STL 实测剖面，与 ShapeSpec 逐点比对。
 *
 * 这是给纯文本模型看的"视觉"（调研 8.2）：不用神经网络，直接数网格——
 * 广州塔的"半径先减后增、腰在 60% 高"变成一张可判定的偏差表。
 * 当前按回转体（tower_profile）建模，全部度量从 r(z) 曲线派生，零外部依赖。
 */

import {
  profileRadiusAt,
  type ProfilePoint,
  type ShapeSpec,
} from '../core/shape-ir.js';

export interface ProfileMeasurement {
  /** 归一化高度 → 该带最大水平半径（mm），线性等分。 */
  rByZ: number[];
  heightMm: number;
  maxRadiusMm: number;
  /** 高 / 最大宽。 */
  aspect: number;
  /** 顶部 10% 剔除后的最细带（归一化高度与半径 mm）；无有效带为 null。 */
  waist: { z01: number; rMm: number } | null;
  /** 相邻带半径下台阶 >8% 的次数（大退台签名）。 */
  setbacks: number;
  /** 半径是否基本单调递减（退台锥/尖锥签名；允许 2 个带的轻微回升容噪）。 */
  monotonic: boolean;
}

type Triangle = [number, number, number][];

function parseTriangles(buffer: ArrayBuffer): Triangle[] {
  const view = new DataView(buffer);
  const count = view.getUint32(80, true);
  const tris: Triangle[] = [];
  for (let i = 0; i < count; i += 1) {
    const base = 84 + i * 50;
    const t: Triangle = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let k = 0; k < 3; k += 1) {
      const o = base + 12 + k * 12;
      t[k] = [view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true)];
    }
    tris.push(t);
  }
  return tris;
}

/** 从 STL 实测剖面（bands 个等分高度带，每带取截面最大水平半径）。 */
export function measureProfile(buffer: ArrayBuffer, bands = 32): ProfileMeasurement {
  const tris = parseTriangles(buffer);
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const t of tris) {
    for (const [, , z] of t) {
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }
  const heightMm = Math.max(maxZ - minZ, 1e-6);
  const dz = heightMm / bands;
  const rByZ = new Array<number>(bands).fill(0);

  // STL 侧面三角形的顶点只落在网格层上（如圆柱只有底圈/顶圈），
  // 按"顶点所在带"采样会漏掉所有中间带。这里对每个三角形与带中截面
  // 求交：收集平面 z 与三角形边的交点 + 恰在平面上的顶点，取最大水平距离。
  for (const t of tris) {
    const zs = t.map((v) => v[2]);
    const zLo = Math.min(...zs);
    const zHi = Math.max(...zs);
    const b0 = Math.max(0, Math.floor((zLo - minZ) / dz));
    const b1 = Math.min(bands - 1, Math.floor((zHi - minZ) / dz));
    for (let b = b0; b <= b1; b += 1) {
      const z = minZ + (b + 0.5) * dz;
      let best = 0;
      // 顶点恰在截面附近：直接参与
      for (const [x, y, vz] of t) {
        if (Math.abs(vz - z) <= dz * 1e-6) best = Math.max(best, Math.hypot(x, y));
      }
      // 边与截面的交点：线性插值
      for (let k = 0; k < 3; k += 1) {
        const a = t[k]!;
        const c = t[(k + 1) % 3]!;
        const za = a[2];
        const zc = c[2];
        if ((za - z) * (zc - z) < 0) {
          const f = (z - za) / (zc - za);
          const x = a[0] + f * (c[0] - a[0]);
          const y = a[1] + f * (c[1] - a[1]);
          best = Math.max(best, Math.hypot(x, y));
        }
      }
      if (best > rByZ[b]!) rByZ[b] = best;
    }
  }

  const maxRadiusMm = Math.max(...rByZ, 1e-6);
  let waist: ProfileMeasurement['waist'] = null;
  let setbacks = 0;
  let risings = 0;
  let prevRadius = -1;
  const topCut = Math.floor(bands * 0.9);
  for (let b = 0; b < bands; b += 1) {
    const r = rByZ[b]!;
    if (r <= 0) continue;
    if (prevRadius > 0) {
      if (r < prevRadius * 0.92) setbacks += 1;
      if (r > prevRadius * 1.05) risings += 1;
    }
    prevRadius = r;
    if (b < topCut && (!waist || r < waist.rMm)) {
      waist = { z01: (b + 0.5) / bands, rMm: r };
    }
  }
  // 单调判定：半径几乎不回升（允许个别带的量化噪声）
  return {
    rByZ,
    heightMm,
    maxRadiusMm,
    aspect: heightMm / maxRadiusMm,
    waist,
    setbacks,
    monotonic: risings <= 2,
  };
}

export interface ShapeCompareResult {
  /** 归一化 profile RMSE（0 = 完全一致）；比对范围 z01 ∈ [compareZMin, 1]。 */
  profileRmse: number | null;
  /** 侧影（XZ 投影）IoU，64×64 栅格；null = 无法计算。 */
  silhouetteIoU: number | null;
  /** 一句话对比招数：形状偏差表（人类/模型都可读）。 */
  issues: string[];
}

/** spec 的首个 profile 点作为起点、末点作为顶部（防 profile 不含 0/1 端点）。 */
function splinePoints(spec: ShapeSpec): ProfilePoint[] {
  const ps = spec.profile;
  const out: ProfilePoint[] = [];
  const first = ps[0]!;
  if (first.z > 0) out.push({ z: 0, r: first.r });
  out.push(...ps);
  const last = ps[ps.length - 1]!;
  if (last.z < 1) out.push({ z: 1, r: last.r });
  return out;
}

export interface CompareOptions {
  /** 比对从哪个归一化高度开始（底座/底板放宽容差）。 */
  compareZMin?: number;
  /** profile RMSE 容差（归一化）。 */
  rmseTol?: number;
  /** 侧影 IoU 下限。 */
  iouMin?: number;
}

/**
 * 实测剖面 vs 规格：归一化 RMSE、侧影 IoU 与结构化判据（腰位 / avoid 签名）。
 * 返回 issues 为空 = 形状在容差内成立；非空 = 逐条生成"该处应为 X，实测 Y"偏差表。
 */
export function compareToSpec(
  meas: ProfileMeasurement,
  spec: ShapeSpec,
  options: CompareOptions = {}
): ShapeCompareResult {
  const compareZMin = options.compareZMin ?? 0.05;
  const rmseTol = options.rmseTol ?? 0.18;
  const iouMin = options.iouMin ?? 0.45;
  const issues: string[] = [];

  // ---- 归一化 RMSE（在统一 r 标度下逐带比对） ----
  const target = splinePoints(spec);
  const bands = meas.rByZ.length;
  let rmseSum = 0;
  let rmseN = 0;
  for (let b = 0; b < bands; b += 1) {
    const z01 = (b + 0.5) / bands;
    if (z01 < compareZMin) continue;
    const expected = profileRadiusAt(target, z01);
    const actual = meas.rByZ[b]! / meas.maxRadiusMm;
    const d = actual - expected;
    rmseSum += d * d;
    rmseN += 1;
  }
  const profileRmse = rmseN > 0 ? Math.sqrt(rmseSum / rmseN) : null;
  if (profileRmse !== null && profileRmse > rmseTol) {
    // 生成偏差表：最差的 4 个带，按偏差降序
    const devs: { z01: number; expected: number; actual: number }[] = [];
    for (let b = 0; b < bands; b += 1) {
      const z01 = (b + 0.5) / bands;
      if (z01 < compareZMin) continue;
      devs.push({
        z01,
        expected: profileRadiusAt(target, z01),
        actual: meas.rByZ[b]! / meas.maxRadiusMm,
      });
    }
    devs.sort((x, y) => Math.abs(y.actual - y.expected) - Math.abs(x.actual - x.expected));
    issues.push(
      `[形状] 剖面不符（RMSE ${profileRmse.toFixed(2)} > ${rmseTol}）：` +
        devs
          .slice(0, 4)
          .map(
            (d) =>
              `h=${(d.z01 * 100).toFixed(0)}% 期望 r=${d.expected.toFixed(2)} 实测 r=${d.actual.toFixed(2)}`
          )
          .join('；')
    );
  }

  // ---- 侧影 IoU（64×64，基于 r(z) 重建回转体侧影） ----
  const GRID = 64;
  let inter = 0;
  let union = 0;
  for (let iy = 0; iy < GRID; iy += 1) {
    const z01 = (iy + 0.5) / GRID;
    const rExpected = profileRadiusAt(target, z01) * spec.max_radius_mm;
    const zActual = meas.rByZ[Math.min(bands - 1, Math.floor(iy * bands / GRID))]!;
    const colExpected = Math.round((rExpected / (2 * spec.max_radius_mm)) * GRID);
    const colActual = Math.round((zActual / (2 * meas.maxRadiusMm)) * GRID);
    // 每行占位：[-c, c] 的对称区间（回转对称性质）
    for (let ix = 0; ix < GRID; ix += 1) {
      const inExpect = Math.abs(ix - GRID / 2) <= colExpected;
      const inActual = Math.abs(ix - GRID / 2) <= colActual;
      if (inExpect || inActual) {
        union += 1;
        if (inExpect && inActual) inter += 1;
      }
    }
  }
  const silhouetteIoU = union > 0 ? inter / union : null;
  if (silhouetteIoU !== null && silhouetteIoU < iouMin) {
    issues.push(`[形状] 侧影 IoU ${silhouetteIoU.toFixed(2)} < ${iouMin}（侧影整体不符）`);
  }

  // ---- 结构化判据：腰位 / avoid 签名 ----
  if (spec.waist_at !== undefined) {
    const tol = spec.waist_tol ?? 0.08;
    const measured = meas.waist ? meas.waist.z01.toFixed(2) : '无';
    if (!meas.waist || Math.abs(meas.waist.z01 - spec.waist_at) > tol) {
      issues.push(
        `[形状] 腰位 ${measured} 不在 ${(spec.waist_at - tol).toFixed(2)}~${(spec.waist_at + tol).toFixed(2)}（期望最细腰在 ${(spec.waist_at * 100).toFixed(0)}% 高）`
      );
    }
  }
  for (const a of spec.avoid ?? []) {
    if (a === 'monotonic' && meas.monotonic) {
      issues.push('[形状] 半径单调递减（退台锥/尖锥签名）——该形状应为先减后增，不是锥体');
    }
    if (a === 'setbacks' && meas.setbacks >= 2 && meas.monotonic) {
      issues.push(`[形状] 半径单调且有 ${meas.setbacks} 个大退台（哈利法塔式退台塔签名）`);
    }
  }

  return { profileRmse, silhouetteIoU, issues };
}

/** 供日志/审核的对比摘要一行（RMSE / IoU / aspect / 腰位）。 */
export function formatShapeCompare(
  meas: ProfileMeasurement,
  cmp: ShapeCompareResult
): string {
  const parts = [
    `剖面 RMSE ${cmp.profileRmse === null ? '—' : cmp.profileRmse.toFixed(2)}`,
    `侧影 IoU ${cmp.silhouetteIoU === null ? '—' : cmp.silhouetteIoU.toFixed(2)}`,
    `高宽比 ${meas.aspect.toFixed(1)}:1`,
  ];
  if (meas.waist) parts.push(`最细腰 h=${(meas.waist.z01 * 100).toFixed(0)}% r=${meas.waist.rMm.toFixed(1)}mm`);
  return parts.join('；');
}