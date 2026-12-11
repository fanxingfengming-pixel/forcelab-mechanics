import { describe, expect, it } from 'vitest'
import { LARGE_SHEAR_STRAIN_LIMIT, evaluateTorsionAt, solveTorsion } from './torsion'
import type { TorsionInput, TorsionResult, TorsionSolution } from '../types/torsion'

/** 基准：L = 2 m, d = 40 mm, G = 80 GPa, T = +1 kN·m */
const BASE: TorsionInput = { L: 2, d: 0.04, G: 80e9, T: 1000 }

const relError = (actual: number, expected: number): number =>
  Math.abs(actual - expected) / Math.abs(expected)

function expectRel(actual: number, expected: number, tol = 1e-6): void {
  expect(relError(actual, expected)).toBeLessThanOrEqual(tol)
}

function mustSolve(result: TorsionResult): TorsionSolution {
  expect(result.status).not.toBe('invalid')
  expect(result.solution).not.toBeNull()
  return result.solution!
}

describe('T01 标准钢轴扭转：L=2 m, d=40 mm, G=80 GPa, T=+1 kN·m', () => {
  const s = mustSolve(solveTorsion(BASE))

  it('Jp = 2.513274e-7 m⁴ = 25.132741 cm⁴', () => {
    expectRel(s.polarMoment, 2.513274e-7)
    expectRel(s.polarMoment * 1e8, 25.132741)
  })

  it('Wt = 1.256637e-5 m³', () => {
    expectRel(s.sectionModulus, 1.2566370614359172e-5)
  })

  it('τ_max = 79.577472 MPa', () => {
    expectRel(s.maxShearStress, 79.577472e6)
  })

  it('φ = 0.099472 rad = 5.699317°（相对解析解误差 ≤ 1e-6）', () => {
    const expectedRad = 2000 / (80e9 * ((Math.PI * 0.04 ** 4) / 32))
    expectRel(s.twistAngle, expectedRad, 1e-12)
    expectRel(s.twistAngleDeg, (expectedRad * 180) / Math.PI, 1e-12)
    expect(s.twistAngle.toFixed(6)).toBe('0.099472')
    expect(s.twistAngleDeg.toFixed(6)).toBe('5.699317')
  })

  it('θ = 0.049736 rad/m，抗扭刚度 GJp = 20.106 kN·m²', () => {
    const expectedRate = 1000 / (80e9 * ((Math.PI * 0.04 ** 4) / 32))
    expectRel(s.twistRate, expectedRate, 1e-12)
    expect(s.twistRate.toFixed(6)).toBe('0.049736')
    expectRel(s.torsionalRigidity, 20106.192982974676)
    expectRel(s.torsionalRigidity / 1e3, 20.106193)
  })

  it('固定端反扭矩 T_wall = −T，ΣT = 0', () => {
    expectRel(s.equilibrium.wallTorque, -1000)
    expect(Math.abs(s.equilibrium.momentResidual)).toBeLessThanOrEqual(1e-9)
  })

  it('扭矩 T(x) 与 τ_max(x) 全轴常值，扭转角自固定端线性增长', () => {
    const first = s.samples[0]
    const last = s.samples[s.samples.length - 1]
    expect(first.twist).toBe(0)
    expectRel(last.twist, s.twistAngle)
    expectRel(last.twist * (180 / Math.PI), s.twistAngleDeg)
    for (const point of s.samples) {
      expectRel(point.torque, 1000)
      expectRel(point.tauMax, s.maxShearStress)
    }
    const mid = evaluateTorsionAt(BASE, 1)
    expect(mid).not.toBeNull()
    expectRel(mid!.twist, s.twistAngle / 2)
    expectRel(mid!.twistDeg, s.twistAngleDeg / 2)
  })

  it('事实表 factId 唯一且覆盖 T-01 至 T-06', () => {
    const ids = s.facts.map((item) => item.factId)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual(['T-01', 'T-02', 'T-03', 'T-04', 'T-05', 'T-06'])
  })
})

describe('T02 反向扭转：T = −1 kN·m', () => {
  const s = mustSolve(solveTorsion({ ...BASE, T: -1000 }))

  it('τ_max = −79.577472 MPa，φ = −5.699317°', () => {
    const forward = mustSolve(solveTorsion(BASE))
    expectRel(s.maxShearStress, -79.577472e6)
    expectRel(s.twistAngle, -forward.twistAngle, 1e-12)
    expectRel(s.twistAngleDeg, -forward.twistAngleDeg, 1e-12)
    expect(s.twistAngleDeg.toFixed(6)).toBe('-5.699317')
  })

  it('平衡残差仍为 0，扭矩图为负常值', () => {
    expectRel(s.equilibrium.wallTorque, 1000)
    expect(Math.abs(s.equilibrium.momentResidual)).toBeLessThanOrEqual(1e-9)
    for (const point of s.samples) {
      expectRel(point.torque, -1000)
    }
  })
})

describe('T03 直径四次方敏感度与 G 敏感度', () => {
  const base = mustSolve(solveTorsion(BASE))

  it('直径加倍（40 → 80 mm）：τ_max 精确变为 1/8，φ 精确变为 1/16', () => {
    const doubled = mustSolve(solveTorsion({ ...BASE, d: 0.08 }))
    expectRel(doubled.polarMoment, base.polarMoment * 16, 1e-12)
    expectRel(doubled.sectionModulus, base.sectionModulus * 8, 1e-12)
    expectRel(doubled.maxShearStress, base.maxShearStress / 8, 1e-12)
    expectRel(doubled.twistAngle, base.twistAngle / 16, 1e-12)
    expectRel(doubled.maxShearStress, 9.947184e6)
    expectRel(doubled.twistAngleDeg, 0.356207)
  })

  it('仅 G 加倍：τ_max 完全不变，φ 精确减半', () => {
    const doubled = mustSolve(solveTorsion({ ...BASE, G: BASE.G * 2 }))
    expectRel(doubled.maxShearStress, base.maxShearStress, 1e-12)
    expectRel(doubled.twistAngle, base.twistAngle / 2, 1e-12)
    expectRel(doubled.twistRate, base.twistRate / 2, 1e-12)
  })
})

describe('T04 零扭矩与异常拦截', () => {
  it('T = 0：全零且无 NaN，状态 valid，无警告', () => {
    const result = solveTorsion({ ...BASE, T: 0 })
    expect(result.status).toBe('valid')
    expect(result.warnings).toHaveLength(0)
    const s = mustSolve(result)
    expect(s.maxShearStress).toBe(0)
    expect(s.twistAngle).toBe(0)
    expect(s.twistRate).toBe(0)
    for (const point of s.samples) {
      expect(point.torque).toBe(0)
      expect(point.twist).toBe(0)
      expect(point.tauMax).toBe(0)
      expect(Number.isFinite(point.x)).toBe(true)
    }
    expect(Math.abs(s.equilibrium.momentResidual)).toBeLessThanOrEqual(1e-9)
  })

  function expectRefused(input: TorsionInput): void {
    const result = solveTorsion(input)
    expect(result.status).toBe('invalid')
    expect(result.solution).toBeNull()
    expect(result.errors.length).toBeGreaterThan(0)
    expect(result.warnings).toHaveLength(0)
  }

  it('L / d / G ≤ 0 或 NaN 时拒绝计算', () => {
    expectRefused({ ...BASE, L: 0 })
    expectRefused({ ...BASE, L: -1 })
    expectRefused({ ...BASE, L: NaN })
    expectRefused({ ...BASE, d: 0 })
    expectRefused({ ...BASE, d: -0.04 })
    expectRefused({ ...BASE, d: NaN })
    expectRefused({ ...BASE, G: 0 })
    expectRefused({ ...BASE, G: -1 })
    expectRefused({ ...BASE, G: NaN })
  })

  it('T 为 NaN / Infinity 时拒绝计算', () => {
    expectRefused({ ...BASE, T: NaN })
    expectRefused({ ...BASE, T: Infinity })
    expectRefused({ ...BASE, T: -Infinity })
  })
})

describe('大剪应变教学提醒', () => {
  it('|γ_max| > 0.2% 时状态转为 out_of_model_range 并附 LARGE_SHEAR_STRAIN 警告', () => {
    const result = solveTorsion({ ...BASE, d: 0.02, T: 1000 })
    expect(result.status).toBe('out_of_model_range')
    expect(result.solution).not.toBeNull()
    expect(Math.abs(result.solution!.maxShearStrain)).toBeGreaterThan(LARGE_SHEAR_STRAIN_LIMIT)
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0].code).toBe('LARGE_SHEAR_STRAIN')
  })

  it('标准钢轴 |γ_max| 在阈值内不触发警告', () => {
    const result = solveTorsion(BASE)
    expect(result.status).toBe('valid')
    expect(result.warnings).toHaveLength(0)
    expect(Math.abs(result.solution!.maxShearStrain)).toBeLessThanOrEqual(LARGE_SHEAR_STRAIN_LIMIT)
  })
})
