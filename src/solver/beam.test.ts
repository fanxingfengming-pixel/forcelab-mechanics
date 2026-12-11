import { describe, expect, it } from 'vitest'
import { DEFLECTION_RATIO_LIMIT, solveBeam } from './beam'
import { cm4ToM4, GPaToPa, kNToN, m4ToCm4, mmToM, mToMm, NToKN, PaToGPa } from './units'
import type { BeamInput, BeamResult, BeamSolution } from '../types/beam'

type Sample = BeamSolution['samples'][number]

/** 公共参数：L = 4 m, E = 200 GPa, I = 8e-6 m⁴ */
const BASE = { L: 4, E: 200e9, I: 8e-6 }

const relError = (actual: number, expected: number): number =>
  Math.abs(actual - expected) / Math.abs(expected)

/** 相对误差断言（默认 ≤ 1e-6） */
function expectRel(actual: number, expected: number, tol = 1e-6): void {
  expect(relError(actual, expected)).toBeLessThanOrEqual(tol)
}

/** 数值一致性断言：期望值为 0 时改用精确断言，避免相对误差 0/0 = NaN */
function expectSameValue(actual: number, expected: number, tol = 1e-12): void {
  if (expected === 0) expect(actual).toBe(0)
  else expectRel(actual, expected, tol)
}

/** 解包有效解 */
function mustSolve(result: BeamResult): BeamSolution {
  expect(result.status).toBe('valid')
  expect(result.solution).not.toBeNull()
  return result.solution!
}

/** 在采样点中找距 target 最近的一条 */
function nearestByX(samples: Sample[], target: number): Sample | undefined {
  return samples.reduce<Sample | undefined>(
    (best, p) => (best === undefined || Math.abs(p.x - target) < Math.abs(best.x - target) ? p : best),
    undefined,
  )
}

// ---------------------------------------------------------------------------
// 基准工况
// ---------------------------------------------------------------------------

describe('B01：跨中集中力 P = 10 kN, a = 2 m', () => {
  const input: BeamInput = { ...BASE, loadType: 'point_load', P: 10e3, a: 2 }
  const result = solveBeam(input)
  const s = mustSolve(result)

  it('支座反力 RA = RB = 5 kN', () => {
    expectRel(s.reactions.RA, 5e3)
    expectRel(s.reactions.RB, 5e3)
  })

  it('M(a) = P·a·b/L = 10 kN·m，最大弯矩位于 x = a', () => {
    expectRel(s.momentMax.value, 10e3)
    expectRel(s.momentMax.x, 2)
  })

  it('δ_max = 8.333333 mm（相对误差 ≤ 1e-6），位于跨中', () => {
    expectRel(s.deflectionMax.value, 8.333333e-3)
    expectRel(s.deflectionMax.value, 1 / 120, 1e-12)
    expectRel(s.deflectionMax.x, 2, 1e-12)
  })

  it('剪力跳跃 V_right − V_left = −10 kN', () => {
    expect(s.shearJump).not.toBeNull()
    expectRel(s.shearJump!.left, 5e3)
    expectRel(s.shearJump!.right, -5e3)
    expectRel(s.shearJump!.right - s.shearJump!.left, -10e3)
  })

  it('端部剪力：V(0) = RA，V(L) = −RB', () => {
    expectRel(s.samples[0].V, 5e3)
    expectRel(s.samples[s.samples.length - 1].V, -5e3)
  })

  it('挠跨比低于阈值：状态 valid 且无警告', () => {
    expect(result.status).toBe('valid')
    expect(result.warnings).toHaveLength(0)
    expect(s.deflectionRatio).toBeLessThan(DEFLECTION_RATIO_LIMIT)
  })
})

describe('B02：偏心集中力 P = 10 kN, a = 1 m', () => {
  const input: BeamInput = { ...BASE, loadType: 'point_load', P: 10e3, a: 1 }
  const s = mustSolve(solveBeam(input))
  const atA = s.samples.filter((p) => p.x === input.a)

  it('支座反力 RA = 7.5 kN, RB = 2.5 kN', () => {
    expectRel(s.reactions.RA, 7.5e3)
    expectRel(s.reactions.RB, 2.5e3)
  })

  it('M(a) = P·a·b/L = 7.5 kN·m（最大弯矩位于 x = a）', () => {
    expectRel(s.momentMax.value, 7.5e3)
    expectRel(s.momentMax.x, 1)
  })

  it('δ(a) = 4.687500 mm', () => {
    expect(atA.length).toBeGreaterThanOrEqual(2)
    expectRel(atA[0].delta, 4.6875e-3, 1e-12)
  })

  it('x_max = 1.763932 m（解析求根 L − sqrt((L² − a²)/3)）', () => {
    expectRel(s.deflectionMax.x, 1.763932)
    expectRel(s.deflectionMax.x, 4 - Math.sqrt(5), 1e-12)
  })

  it('δ_max = 5.823094 mm（相对误差 ≤ 1e-6）', () => {
    expectRel(s.deflectionMax.value, 5.823094e-3)
    expectRel(s.deflectionMax.value, (Math.sqrt(5) * 1e5) / 3.84e7, 1e-12)
  })

  it('x = a 处保留左右极限两点：剪力跳跃 = −10 kN，弯矩与挠度连续', () => {
    expect(atA).toHaveLength(2)
    expectRel(atA[0].V, 7.5e3) // V_left = RA
    expectRel(atA[1].V, -2.5e3) // V_right = RA − P
    expectRel(atA[1].V - atA[0].V, -10e3)
    expect(atA[0].M).toBe(atA[1].M)
    expect(atA[0].delta).toBe(atA[1].delta)
  })
})

describe('B03：全跨均布荷载 q = 2 kN/m', () => {
  const input: BeamInput = { ...BASE, loadType: 'uniform_load', q: 2e3 }
  const s = mustSolve(solveBeam(input))

  it('支座反力 RA = RB = 4 kN', () => {
    expectRel(s.reactions.RA, 4e3)
    expectRel(s.reactions.RB, 4e3)
  })

  it('M_max = q·L²/8 = 4 kN·m，位于 x = L/2', () => {
    expectRel(s.momentMax.value, 4e3)
    expectRel(s.momentMax.x, 2)
    expectRel(s.momentMax.value, (2e3 * 16) / 8, 1e-12)
  })

  it('δ_max = 5·q·L⁴/(384·E·I) = 4.166667 mm（相对误差 ≤ 1e-6），位于 x = L/2', () => {
    expectRel(s.deflectionMax.value, 4.166667e-3)
    expectRel(s.deflectionMax.value, 1 / 240, 1e-12)
    expectRel(s.deflectionMax.x, 2, 1e-12)
  })

  it('端部剪力 V(0) = qL/2，V(L) = −qL/2；无剪力跳跃', () => {
    expectRel(s.samples[0].V, 4e3)
    expectRel(s.samples[s.samples.length - 1].V, -4e3)
    expect(s.shearJump).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// 结构性质
// ---------------------------------------------------------------------------

describe('B04：比例关系（E 加倍）', () => {
  const base: BeamInput = { ...BASE, loadType: 'point_load', P: 10e3, a: 2 }
  const r1 = mustSolve(solveBeam(base))
  const r2 = mustSolve(solveBeam({ ...base, E: 400e9 }))

  it('反力与最大弯矩完全不变', () => {
    expect(r2.reactions.RA).toBe(r1.reactions.RA)
    expect(r2.reactions.RB).toBe(r1.reactions.RB)
    expect(r2.momentMax.value).toBe(r1.momentMax.value)
    expect(r2.momentMax.x).toBe(r1.momentMax.x)
  })

  it('V(x) 与 M(x) 场逐点不变', () => {
    const field1 = r1.samples.map((p) => `${p.x},${p.V},${p.M}`)
    const field2 = r2.samples.map((p) => `${p.x},${p.V},${p.M}`)
    expect(field2).toEqual(field1)
  })

  it('δ_max 精确减半，位置不变', () => {
    expect(r2.deflectionMax.value).toBe(r1.deflectionMax.value / 2)
    expect(r2.deflectionMax.x).toBe(r1.deflectionMax.x)
  })
})

describe('B05：零荷载', () => {
  it('P = 0：反力、内力、挠度全为 0 且无 NaN', () => {
    const s = mustSolve(solveBeam({ ...BASE, loadType: 'point_load', P: 0, a: 2 }))
    expect(s.reactions.RA).toBe(0)
    expect(s.reactions.RB).toBe(0)
    expect(s.momentMax.value).toBe(0)
    expect(s.deflectionMax.value).toBe(0)
    expect(s.shearJump!.left).toBe(0)
    expect(s.shearJump!.right).toBe(0)
    for (const p of s.samples) {
      expect(p.V).toBe(0)
      expect(p.M).toBe(0)
      expect(p.delta).toBe(0)
      expect(Number.isFinite(p.x)).toBe(true)
    }
    expect(Math.abs(s.equilibrium.forceResidual)).toBeLessThanOrEqual(1e-9)
    expect(Math.abs(s.equilibrium.momentResidual)).toBeLessThanOrEqual(1e-9)
  })

  it('q = 0：反力、内力、挠度全为 0 且无 NaN', () => {
    const s = mustSolve(solveBeam({ ...BASE, loadType: 'uniform_load', q: 0 }))
    expect(s.reactions.RA).toBe(0)
    expect(s.reactions.RB).toBe(0)
    expect(s.momentMax.value).toBe(0)
    expect(s.deflectionMax.value).toBe(0)
    for (const p of s.samples) {
      expect(p.V).toBe(0)
      expect(p.M).toBe(0)
      expect(p.delta).toBe(0)
      expect(Number.isFinite(p.x)).toBe(true)
    }
    expect(Math.abs(s.equilibrium.forceResidual)).toBeLessThanOrEqual(1e-9)
    expect(Math.abs(s.equilibrium.momentResidual)).toBeLessThanOrEqual(1e-9)
  })
})

describe('物理不变量', () => {
  const cases: BeamInput[] = [
    { ...BASE, loadType: 'point_load', P: 10e3, a: 2 },
    { ...BASE, loadType: 'point_load', P: 10e3, a: 1 },
    { ...BASE, loadType: 'uniform_load', q: 2e3 },
  ]

  it('镜像对称：交换 a 与 b 后反力互换、V 反对称、M 与 δ 关于跨中镜像', () => {
    const s1 = mustSolve(solveBeam({ ...BASE, loadType: 'point_load', P: 10e3, a: 1 }))
    const s2 = mustSolve(solveBeam({ ...BASE, loadType: 'point_load', P: 10e3, a: 3 }))

    expectRel(s2.reactions.RA, s1.reactions.RB, 1e-12)
    expectRel(s2.reactions.RB, s1.reactions.RA, 1e-12)
    expectRel(s2.momentMax.value, s1.momentMax.value, 1e-12)
    expectRel(s2.deflectionMax.value, s1.deflectionMax.value, 1e-12)
    expectRel(s2.deflectionMax.x, BASE.L - s1.deflectionMax.x, 1e-12)

    // 跳开 x = a 截面（左右极限配对交叉），逐点校验镜像关系
    const v1 = s1.samples.filter((p) => Math.abs(p.x - 1) > 1e-9)
    for (const p2 of s2.samples.filter((p) => Math.abs(p.x - 3) > 1e-9)) {
      const mirror = nearestByX(v1, BASE.L - p2.x)
      expect(mirror).toBeDefined()
      expect(Math.abs(mirror!.x - (BASE.L - p2.x))).toBeLessThan(1e-9)
      expectSameValue(p2.V, -mirror!.V)
      expectSameValue(p2.M, mirror!.M)
      expectSameValue(p2.delta, mirror!.delta)
    }
  })

  it('支座挠度为零且支座处弯矩为零', () => {
    for (const c of cases) {
      const s = mustSolve(solveBeam(c))
      expect(s.samples[0].delta).toBe(0)
      expect(s.samples[s.samples.length - 1].delta).toBe(0)
      expect(s.samples[0].M).toBe(0)
      expect(s.samples[s.samples.length - 1].M).toBe(0)
    }
  })

  it('B01–B03 平衡残差 ≈ 0（总竖向力与对左端力矩）', () => {
    for (const c of cases) {
      const s = mustSolve(solveBeam(c))
      expect(Math.abs(s.equilibrium.forceResidual)).toBeLessThanOrEqual(1e-6)
      expect(Math.abs(s.equilibrium.momentResidual)).toBeLessThanOrEqual(1e-6)
    }
  })

  it('事实表 factId 唯一且数值有限', () => {
    for (const c of cases) {
      const s = mustSolve(solveBeam(c))
      const ids = s.facts.map((f) => f.factId)
      expect(new Set(ids).size).toBe(ids.length)
      for (const f of s.facts) expect(Number.isFinite(f.value)).toBe(true)
    }
  })
})

// ---------------------------------------------------------------------------
// 适用性警告与模型范围
// ---------------------------------------------------------------------------

describe('适用性：大变形教学提醒', () => {
  it('δ_max/L > 1% 时状态转为 out_of_model_range 并附大变形警告（P = 50 kN）', () => {
    const result = solveBeam({ ...BASE, loadType: 'point_load', P: 50e3, a: 2 })
    expect(result.status).toBe('out_of_model_range')
    expect(result.errors.length).toBeGreaterThan(0)
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0].code).toBe('LARGE_DEFLECTION')
    expect(result.solution).not.toBeNull()
    expect(result.solution!.deflectionRatio).toBeGreaterThan(DEFLECTION_RATIO_LIMIT)
    expectRel(result.solution!.deflectionMax.value, 5 * (1 / 120), 1e-12)
  })

  it('δ_max/L 恰为 1% 的边界不触发（P = 48 kN）', () => {
    const result = solveBeam({ ...BASE, loadType: 'point_load', P: 48e3, a: 2 })
    expect(result.status).toBe('valid')
    expect(result.warnings).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// 输入校验：拒绝计算
// ---------------------------------------------------------------------------

describe('异常输入：拒绝计算', () => {
  function expectRefused(input: BeamInput): void {
    const r = solveBeam(input)
    expect(r.status).toBe('invalid')
    expect(r.solution).toBeNull()
    expect(r.errors.length).toBeGreaterThan(0)
    expect(r.warnings).toHaveLength(0)
  }

  it('集中力为负值', () => {
    expectRefused({ ...BASE, loadType: 'point_load', P: -100, a: 2 })
  })

  it('集中力为 NaN / Infinity / 缺失', () => {
    expectRefused({ ...BASE, loadType: 'point_load', P: NaN, a: 2 })
    expectRefused({ ...BASE, loadType: 'point_load', P: Infinity, a: 2 })
    expectRefused({ ...BASE, loadType: 'point_load', a: 2 })
  })

  it('荷载位置越界：a ≤ 0 或 a ≥ L', () => {
    expectRefused({ ...BASE, loadType: 'point_load', P: 10e3, a: 0 })
    expectRefused({ ...BASE, loadType: 'point_load', P: 10e3, a: -1 })
    expectRefused({ ...BASE, loadType: 'point_load', P: 10e3, a: 4 })
    expectRefused({ ...BASE, loadType: 'point_load', P: 10e3, a: 5 })
  })

  it('荷载位置为 NaN', () => {
    expectRefused({ ...BASE, loadType: 'point_load', P: 10e3, a: NaN })
  })

  it('均布荷载为负值 / NaN / 缺失', () => {
    expectRefused({ ...BASE, loadType: 'uniform_load', q: -1 })
    expectRefused({ ...BASE, loadType: 'uniform_load', q: NaN })
    expectRefused({ ...BASE, loadType: 'uniform_load' })
  })

  it('几何 / 截面参数非法：L、E、I 非正或 NaN', () => {
    expectRefused({ L: 0, E: 200e9, I: 8e-6, loadType: 'uniform_load', q: 100 })
    expectRefused({ L: -4, E: 200e9, I: 8e-6, loadType: 'uniform_load', q: 100 })
    expectRefused({ L: NaN, E: 200e9, I: 8e-6, loadType: 'uniform_load', q: 100 })
    expectRefused({ L: 4, E: 0, I: 8e-6, loadType: 'uniform_load', q: 100 })
    expectRefused({ L: 4, E: -1, I: 8e-6, loadType: 'uniform_load', q: 100 })
    expectRefused({ L: 4, E: 200e9, I: 0, loadType: 'uniform_load', q: 100 })
    expectRefused({ L: 4, E: 200e9, I: NaN, loadType: 'uniform_load', q: 100 })
  })
})

// ---------------------------------------------------------------------------
// 单位转换工具
// ---------------------------------------------------------------------------

describe('单位转换工具', () => {
  it('GPa ↔ Pa', () => {
    expect(GPaToPa(200)).toBe(200e9)
    expect(PaToGPa(200e9)).toBe(200)
  })

  it('cm⁴ ↔ m⁴（1 cm⁴ = 1e-8 m⁴）', () => {
    expect(cm4ToM4(1)).toBe(1e-8)
    expect(m4ToCm4(8e-6)).toBeCloseTo(800, 9)
    expect(m4ToCm4(cm4ToM4(123.45))).toBeCloseTo(123.45, 9)
  })

  it('kN ↔ N', () => {
    expect(kNToN(10)).toBe(1e4)
    expect(NToKN(5e3)).toBe(5)
  })

  it('mm ↔ m', () => {
    expect(mmToM(8.333333)).toBeCloseTo(8.333333e-3, 15)
    expect(mToMm(1 / 120)).toBeCloseTo(8.333333, 6)
  })
})
