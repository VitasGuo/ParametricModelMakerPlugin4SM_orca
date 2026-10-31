/**
 * shape-ir + mesh-profile 确定性形状度量套件（v0.8.0-beta.1 调研 8.2）。
 *
 * 端到端用例用真实 OpenSCAD WASM 编译两类塔：
 *  - 收腰塔（先减后增）→ 与广州塔规格比对 → 应通过
 *  - 退台锥（单调递减）→ 与广州塔规格比对 → 应命中 avoid 签名失败
 */

import { describe, expect, it } from 'vitest';
import {
  parseProfileConstant,
  profilePairRmse,
  profileRadiusAt,
  specFingerprint,
  validateShapeSpec,
  type ShapeSpec,
} from '../src/core/shape-ir.js';
import { compareToSpec, measureProfile } from '../src/engine/mesh-profile.js';
import { compileScadInNode } from './helpers/compile-node.js';
import { toArrayBuffer } from '../src/engine/mesh-structure.js';

const GUANGZHOU: ShapeSpec = {
  subject: '广州塔',
  kind: 'tower_profile',
  height_mm: 180,
  max_radius_mm: 24,
  profile: [
    { z: 0, r: 0.9, note: '底部外扩' },
    { z: 0.15, r: 1.0, note: '最宽' },
    { z: 0.6, r: 0.32, note: '最细腰' },
    { z: 0.85, r: 0.5, note: '腰部以上重新张开' },
    { z: 0.97, r: 0.08, note: '细天线' },
    { z: 1, r: 0.02 },
  ],
  waist_at: 0.6,
  avoid: ['monotonic', 'setbacks'],
  method: 'voxel_sample',
};

/** 用 hull 链构造与 profile 一致的收腰回转塔（逐段近似）。 */
function waistedTowerScad(spec: ShapeSpec, segments = 10): string {
  const h = spec.height_mm;
  const rm = spec.max_radius_mm;
  const parts: string[] = [];
  for (let i = 0; i < segments; i += 1) {
    const z0 = (i / segments) * h;
    const z1 = ((i + 1) / segments) * h;
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const r0 = profileRadiusAt(spec.profile, t0) * rm;
    const r1 = profileRadiusAt(spec.profile, t1) * rm;
    parts.push(`translate([0,0,${z0}]) cylinder(h=${z1 - z0}, r1=${r0.toFixed(2)}, r2=${r1.toFixed(2)});`);
  }
  return `$fn=32;\nunion(){${parts.join('\n')}}`;
}

/** 单调递减退台锥（哈利法塔式错误形态）。 */
const SETBACK_CONE = `$fn=32;
union(){
  cylinder(h=60, r1=24, r2=18);
  translate([0,0,60]) cylinder(h=60, r1=18, r2=12);
  translate([0,0,120]) cylinder(h=40, r1=12, r2=6);
  translate([0,0,160]) cylinder(h=20, r1=6, r2=0.5);
}`;

async function stlOf(scad: string): Promise<ArrayBuffer> {
  const r = await compileScadInNode(scad);
  expect(r.exit).toBe(0);
  expect(r.stl).toBeTruthy();
  return toArrayBuffer(r.stl!);
}

describe('shape-ir 校验与重建', () => {
  it('合法规格通过校验；非法规格逐条报问题', () => {
    expect(validateShapeSpec(GUANGZHOU)).toEqual([]);
    const tooFew: unknown = { ...GUANGZHOU, profile: [{ z: 0, r: 1 }] };
    expect(validateShapeSpec(tooFew).join(' ')).toContain('至少 4 个');
    const bad: unknown = {
      ...GUANGZHOU,
      profile: [
        { z: 0.3, r: 1.2 },
        { z: 0.2, r: 0.5 },
        { z: 0.5, r: 0.4 },
        { z: 1, r: 0.1 },
      ],
    };
    const problems = validateShapeSpec(bad);
    expect(problems.join(' ')).toContain('严格递增');
    expect(problems.join(' ')).toContain('r 需在 (0, 1]');
    expect(problems.join(' ')).toContain('首个点 z 应为 0');
  });

  it('线性插值：关键点命中，区间内线性', () => {
    expect(profileRadiusAt(GUANGZHOU.profile, 0.6)).toBeCloseTo(0.32, 5);
    expect(profileRadiusAt(GUANGZHOU.profile, 0.375)).toBeCloseTo(0.66, 5); // 0.15~0.6 中点
    expect(profileRadiusAt(GUANGZHOU.profile, -0.1)).toBeCloseTo(0.9, 5); // 越界钳制
    expect(profileRadiusAt(GUANGZHOU.profile, 1.5)).toBeCloseTo(0.02, 5);
  });

  it('PROFILE 常量解析：正常/缺常量/太少点', () => {
    const src = 'size = 10;\nPROFILE = [[0, 0.9], [0.15, 1.0], [0.6, 0.32], [1, 0.02]];\nfor (p = PROFILE) echo(p);';
    expect(parseProfileConstant(src)).toEqual([
      [0, 0.9],
      [0.15, 1],
      [0.6, 0.32],
      [1, 0.02],
    ]);
    expect(parseProfileConstant('cube(10);')).toBeNull();
    expect(parseProfileConstant('PROFILE = [[0, 1]]; cube(1);')).toBeNull(); // 单一零点不算
  });

  it('profilePairRmse：一致为 0，漂移为正', () => {
    expect(profilePairRmse(GUANGZHOU.profile, GUANGZHOU.profile)).toBeCloseTo(0, 6);
    const drifted = GUANGZHOU.profile.map((p) => ({ ...p, r: p.r * 0.8 }));
    expect(profilePairRmse(GUANGZHOU.profile, drifted)).toBeGreaterThan(0.1);
  });

  it('specFingerprint 稳定可复现（防透题守卫的基础）', () => {
    expect(specFingerprint(GUANGZHOU)).toBe('0.00|0.90,0.15|1.00,0.60|0.32,0.85|0.50,0.97|0.08,1.00|0.02');
  });
});

describe('mesh-profile 实测 vs 规格（真实引擎）', () => {
  it('收腰塔（先减后增）与广州塔规格比对 → 通过，无 issues', async () => {
    const stl = await stlOf(waistedTowerScad(GUANGZHOU));
    const meas = measureProfile(stl);
    expect(meas.heightMm).toBeCloseTo(180, 0);
    expect(meas.monotonic).toBe(false);
    const cmp = compareToSpec(meas, GUANGZHOU);
    expect(cmp.issues).toEqual([]);
    expect(cmp.profileRmse!).toBeLessThan(0.18);
  });

  it('退台锥（单调递减）与广州塔规格比对 → 命中 avoid 签名与腰位偏差', async () => {
    const stl = await stlOf(SETBACK_CONE);
    const meas = measureProfile(stl);
    expect(meas.monotonic).toBe(true);
    const cmp = compareToSpec(meas, GUANGZHOU);
    const text = cmp.issues.join(' ');
    expect(text).toContain('单调递减');
    expect(text).toContain('腰位');
    // 平均偏差中等但可感知（>0.1）；真正抓到错位的是上面的签名判据
    expect(cmp.profileRmse!).toBeGreaterThan(0.1);
  }, 20000);

  it('同一网格自身规格（无 avoid）比对 → RMSE 小、IoU 高', async () => {
    const spec: ShapeSpec = {
      subject: '测试柱',
      kind: 'tower_profile',
      height_mm: 100,
      max_radius_mm: 20,
      profile: [
        { z: 0, r: 1 },
        { z: 1, r: 0.3 },
      ],
    };
    const stl = await stlOf('$fn=32; cylinder(h=100, r1=20, r2=6);');
    const cmp = compareToSpec(measureProfile(stl), spec);
    expect(cmp.profileRmse!).toBeLessThan(0.12);
    expect(cmp.silhouetteIoU!).toBeGreaterThan(0.5);
  }, 20000);
});