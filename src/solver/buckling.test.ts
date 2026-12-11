import { describe, expect, it } from 'vitest'
import { solveBuckling } from './buckling'
import type { BucklingInput, BucklingResult, BucklingSolution } from '../types/buckling'

const BASE: BucklingInput = {
  L: 3,
  d: 0.04,
  E: 200e9,
  P: 20e3,
  supportType: 'pinned_pinned',
}

const relError = (actual: number, expected: number): number =>
  Math.abs(actual - expected) / Math.abs(expected)

function expectRel(actual: number, expected: number, tol = 1e-6): void {
  expect(relError(actual, expected)).toBeLessThanOrEqual(tol)
}

function mustSolve(result: BucklingResult): BucklingSolution {
  expect(result.status).not.toBe('invalid')
  expect(result.solution).not.toBeNull()
  return result.solution!
}

describe('K01 两端铰支标准细长杆', () => {
  const s = mustSolve(solveBuckling(BASE))

  it('计算长度、柔度、临界力、临界应力与安全系数符合解析解', () => {
    expect(s.effectiveLengthFactor).toBe(1)
    expectRel(s.effectiveLength, 3, 1e-12)
    expectRel(s.slenderness, 300, 1e-12)
    expectRel(s.criticalLoad / 1e3, 27.561135)
    expectRel(s.criticalStress / 1e6, 21.932454)
    expectRel(s.safetyFactor, 1.378057)
    expect(s.stability).toBe('stable')
  })

  it('截面量满足 i = d/4，一阶模态两端位移为零且跨中归一化值为 1', () => {
    expectRel(s.radiusOfGyration, BASE.d / 4, 1e-12)
    expectRel(s.area, (Math.PI * BASE.d ** 2) / 4, 1e-12)
    expectRel(s.momentOfInertia, (Math.PI * BASE.d ** 4) / 64, 1e-12)
    expect(Math.abs(s.modeSamples[0].normalizedDisplacement)).toBeLessThan(1e-12)
    expect(Math.abs(s.modeSamples[s.modeSamples.length - 1].normalizedDisplacement)).toBeLessThan(1e-12)
    expectRel(s.modeSamples[(s.modeSamples.length - 1) / 2].normalizedDisplacement, 1, 1e-12)
  })

  it('事实表 K-01 至 K-07 唯一，欧拉曲线与工况点同源', () => {
    const ids = s.facts.map((item) => item.factId)
    expect(new Set(ids).size).toBe(7)
    expect(ids).toEqual(['K-01', 'K-02', 'K-03', 'K-04', 'K-05', 'K-06', 'K-07'])
    expect(s.eulerCurve.length).toBeGreaterThan(100)
    expect(s.operatingPoint.slenderness).toBe(s.slenderness)
    expect(s.operatingPoint.criticalStress).toBe(s.criticalStress)
    expect(s.operatingPoint.actualStress).toBe(s.actualStress)
  })
})

describe('K02 一端固定一端自由', () => {
  const s = mustSolve(solveBuckling({ ...BASE, supportType: 'fixed_free' }))
  const pinned = mustSolve(solveBuckling(BASE))

  it('l_e = 6 m，λ = 600，P_cr 为 K01 的 1/4', () => {
    expectRel(s.effectiveLength, 6, 1e-12)
    expectRel(s.slenderness, 600, 1e-12)
    expectRel(s.criticalLoad / 1e3, 6.890284)
    expectRel(s.criticalLoad, pinned.criticalLoad / 4, 1e-12)
    expectRel(s.criticalStress / 1e6, 5.483114)
    expect(s.stability).toBe('critical_exceeded')
  })

  it('悬臂模态固定端位移为零，自由端归一化位移为 1', () => {
    expect(Math.abs(s.modeSamples[0].normalizedDisplacement)).toBeLessThan(1e-12)
    expectRel(s.modeSamples[s.modeSamples.length - 1].normalizedDisplacement, 1, 1e-12)
  })
})

describe('K03 两端固定', () => {
  const s = mustSolve(solveBuckling({ ...BASE, supportType: 'fixed_fixed' }))
  const pinned = mustSolve(solveBuckling(BASE))

  it('l_e = 1.5 m，λ = 150，P_cr 为 K01 的 4 倍', () => {
    expectRel(s.effectiveLength, 1.5, 1e-12)
    expectRel(s.slenderness, 150, 1e-12)
    expectRel(s.criticalLoad / 1e3, 110.244539)
    expectRel(s.criticalLoad, pinned.criticalLoad * 4, 1e-12)
    expectRel(s.criticalStress / 1e6, 87.729817)
  })
})

describe('K04 一端固定一端铰支', () => {
  const s = mustSolve(solveBuckling({ ...BASE, supportType: 'fixed_pinned' }))

  it('l_e = 2.1 m，λ = 210，P_cr ≈ 56.247214 kN', () => {
    expectRel(s.effectiveLength, 2.1, 1e-12)
    expectRel(s.slenderness, 210, 1e-12)
    expectRel(s.criticalLoad / 1e3, 56.247214)
  })

  it('模态固定端与铰支端位移均为零，曲线已归一化', () => {
    expect(Math.abs(s.modeSamples[0].normalizedDisplacement)).toBeLessThan(1e-12)
    expect(Math.abs(s.modeSamples[s.modeSamples.length - 1].normalizedDisplacement)).toBeLessThan(1e-12)
    expect(Math.max(...s.modeSamples.map((point) => Math.abs(point.normalizedDisplacement)))).toBeCloseTo(1, 12)
  })
})

describe('K05 边界、异常与欧拉适用性拦截', () => {
  it('P = 0 时安全系数为 Infinity，无除零 NaN', () => {
    const s = mustSolve(solveBuckling({ ...BASE, P: 0 }))
    expect(s.actualStress).toBe(0)
    expect(s.safetyFactor).toBe(Number.POSITIVE_INFINITY)
    expect(Number.isNaN(s.safetyFactor)).toBe(false)
    expect(s.stability).toBe('stable')
  })

  function expectRefused(input: BucklingInput): void {
    const result = solveBuckling(input)
    expect(result.status).toBe('invalid')
    expect(result.solution).toBeNull()
    expect(result.errors.length).toBeGreaterThan(0)
  }

  it('L/d/E ≤ 0、P < 0、NaN/Infinity 与非法约束均拒绝计算', () => {
    expectRefused({ ...BASE, L: 0 })
    expectRefused({ ...BASE, L: -1 })
    expectRefused({ ...BASE, L: NaN })
    expectRefused({ ...BASE, d: 0 })
    expectRefused({ ...BASE, d: -0.04 })
    expectRefused({ ...BASE, d: NaN })
    expectRefused({ ...BASE, E: 0 })
    expectRefused({ ...BASE, E: -1 })
    expectRefused({ ...BASE, E: Infinity })
    expectRefused({ ...BASE, P: -1 })
    expectRefused({ ...BASE, P: NaN })
    expectRefused({ ...BASE, supportType: 'invalid' as BucklingInput['supportType'] })
    expectRefused({ ...BASE, supportType: 'toString' as BucklingInput['supportType'] })
  })

  it('λ < 100 时保留数值解并触发适用性警告，λ = 100 不触发', () => {
    const short = solveBuckling({ ...BASE, L: 0.8 })
    expect(short.status).toBe('out_of_model_range')
    expect(short.solution).not.toBeNull()
    expect(short.solution!.slenderness).toBeLessThan(100)
    expect(short.warnings[0].code).toBe('SLENDERNESS_BELOW_EULER_LIMIT')

    const boundary = solveBuckling({ ...BASE, L: 1 })
    expect(boundary.solution!.slenderness).toBeCloseTo(100, 12)
    expect(boundary.status).toBe('valid')
    expect(boundary.warnings).toHaveLength(0)
  })
})
