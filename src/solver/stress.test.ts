import { describe, expect, it } from 'vitest'
import { solveStress } from './stress'
import type { StressInput } from '../types/stress'

/** 公共截面：b = 60 mm，h = 120 mm，[σ] = 160 MPa（Q235 教学参考值） */
const BASE: StressInput = { b: 0.06, h: 0.12, N: 0, M: 14.4e3, sigmaAllow: 160e6 }

const TOL = 1e-6

/** 期望值均以 MPa / m³ / m⁴ 表示，与求解器输出（Pa / SI）比对 */
const expectNear = (actual: number, expected: number, tol = TOL) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol)

describe('solveStress 公共截面几何量', () => {
  const result = solveStress(BASE)
  it('状态为 valid 且给出解', () => {
    expect(result.status).toBe('valid')
    expect(result.solution).not.toBeNull()
  })

  it('A = 7200 mm²，Iz = 8.64e-6 m⁴（0.0864 cm⁴），Wz = 144 cm³', () => {
    const s = result.solution!
    expectNear(s.area, 7200e-6)
    expectNear(s.momentOfInertia, 8.64e-6)
    expectNear(s.sectionModulus, 144e-6)
  })

  it('事实表编号 S-01 起且唯一', () => {
    const ids = result.solution!.facts.map((fact) => fact.factId)
    expect(ids[0]).toBe('S-01')
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBeGreaterThanOrEqual(7)
  })

  it('应力分布采样覆盖上/下边缘且满足 σ(y) = σ_N + M·y/Iz', () => {
    const s = result.solution!
    expect(s.samples.length).toBeGreaterThanOrEqual(3)
    const first = s.samples[0]
    const last = s.samples[s.samples.length - 1]
    expectNear(first.y, -0.06)
    expectNear(last.y, 0.06)
    for (const sample of s.samples) {
      expectNear(sample.sigmaM, (BASE.M * sample.y) / s.momentOfInertia)
      expectNear(sample.sigmaTotal, sample.sigmaN + sample.sigmaM)
      expectNear(sample.sigmaN, 0)
    }
  })
})

describe('S01 纯弯曲基准：N = 0, M = 14.4 kN·m', () => {
  const s = solveStress(BASE).solution!

  it('σ_N = 0，σ_top = −100 MPa，σ_bot = +100 MPa', () => {
    expectNear(s.sigmaN, 0)
    expectNear(s.sigmaTop, -100e6)
    expectNear(s.sigmaBot, 100e6)
  })

  it('σ_abs_max = 100 MPa，η = 0.625，状态为未超限', () => {
    expectNear(s.sigmaAbsMax, 100e6)
    expectNear(s.utilization, 0.625)
    expect(s.strengthState).toBe('within')
    expect(solveStress(BASE).warnings).toHaveLength(0)
  })

  it('纯弯曲时中性轴与形心轴重合（y_0 = 0）', () => {
    expect(s.neutralAxisOffset).not.toBeNull()
    expectNear(s.neutralAxisOffset ?? NaN, 0)
    expect(s.neutralAxisInside).toBe(true)
  })
})

describe('S02 拉弯组合：N = +144 kN, M = 14.4 kN·m', () => {
  const input: StressInput = { ...BASE, N: 144e3 }
  const s = solveStress(input).solution!

  it('σ_N = +20 MPa，σ_top = −80 MPa，σ_bot = +120 MPa', () => {
    expectNear(s.sigmaN, 20e6)
    expectNear(s.sigmaTop, -80e6)
    expectNear(s.sigmaBot, 120e6)
  })

  it('σ_abs_max = 120 MPa，η = 0.75', () => {
    expectNear(s.sigmaAbsMax, 120e6)
    expectNear(s.utilization, 0.75)
    expect(s.strengthState).toBe('within')
    expect(solveStress(input).warnings).toHaveLength(0)
  })

  it('拉弯组合时中性轴向上偏移（y_0 < 0）且仍在截面内', () => {
    expect(s.neutralAxisOffset).not.toBeNull()
    // y_0 = −σ_N·Iz/M = −20e6 × 8.64e-6 / 14.4e3 = −0.012 m（形心轴上方 12 mm）
    expectNear(s.neutralAxisOffset ?? NaN, -0.012)
    expect(s.neutralAxisInside).toBe(true)
  })
})

describe('S03 超限对比：N = +288 kN, M = 21.6 kN·m', () => {
  const input: StressInput = { ...BASE, N: 288e3, M: 21.6e3 }
  const result = solveStress(input)
  const s = result.solution!

  it('σ_N = +40 MPa，σ_top = −110 MPa，σ_bot = +190 MPa', () => {
    expectNear(s.sigmaN, 40e6)
    expectNear(s.sigmaTop, -110e6)
    expectNear(s.sigmaBot, 190e6)
  })

  it('σ_abs_max = 190 MPa，η = 1.1875，触发超限警示', () => {
    expectNear(s.sigmaAbsMax, 190e6)
    expectNear(s.utilization, 1.1875)
    expect(s.strengthState).toBe('exceeded')
    expect(result.warnings.some((w) => w.code === 'STRENGTH_EXCEEDED')).toBe(true)
    expect(result.warnings[0].message).toContain('教学参考')
  })
})

describe('S04 截面高度敏感度与异常拦截', () => {
  it('h 加倍（120 → 240 mm）时纯弯应力精确降为 1/4（25 MPa）', () => {
    const doubled = solveStress({ ...BASE, h: 0.24 }).solution!
    expectNear(doubled.sigmaM, 25e6)
    expectNear(doubled.sigmaAbsMax, 25e6)
    expectNear(doubled.utilization, 25 / 160)
    // Wz 与 h² 成正比：h 加倍 → Wz 变为 4 倍
    expectNear(doubled.sectionModulus / solveStress(BASE).solution!.sectionModulus, 4)
  })

  it('b / h / [σ] ≤ 0 或 NaN 输入拒绝计算', () => {
    const invalids: StressInput[] = [
      { ...BASE, b: 0 },
      { ...BASE, b: -0.06 },
      { ...BASE, b: Number.NaN },
      { ...BASE, h: 0 },
      { ...BASE, h: -0.12 },
      { ...BASE, h: Number.NaN },
      { ...BASE, sigmaAllow: 0 },
      { ...BASE, sigmaAllow: -160e6 },
      { ...BASE, sigmaAllow: Number.NaN },
    ]
    for (const input of invalids) {
      const result = solveStress(input)
      expect(result.status).toBe('invalid')
      expect(result.solution).toBeNull()
      expect(result.errors.length).toBeGreaterThan(0)
    }
  })

  it('N / M 允许为 0：纯拉伸与零荷载工况可计算', () => {
    const tension = solveStress({ ...BASE, M: 0, N: 100e3 }).solution!
    expectNear(tension.sigmaN, 100e3 / 7200e-6)
    expectNear(tension.sigmaTop, tension.sigmaN)
    expectNear(tension.sigmaBot, tension.sigmaN)
    expect(tension.neutralAxisOffset).toBeNull()
    expect(tension.neutralAxisInside).toBeNull()

    const zero = solveStress({ ...BASE, M: 0, N: 0 }).solution!
    expectNear(zero.sigmaAbsMax, 0)
    expectNear(zero.utilization, 0)
  })

  it('轴压与弯矩组合可将中性轴推出截面并触发提示', () => {
    // σ_N = −100 MPa，σ_M = ±100 MPa → 全截面受压，y_0 = +0.06 m = h/2 临界
    const critical = solveStress({ ...BASE, N: -7200e-6 * 100e6 }).solution!
    expectNear(critical.neutralAxisOffset ?? NaN, 0.06)
    expect(critical.neutralAxisInside).toBe(true)

    const outside = solveStress({ ...BASE, N: -7200e-6 * 120e6 })
    expect(outside.solution!.neutralAxisInside).toBe(false)
    expect(outside.warnings.some((w) => w.code === 'NEUTRAL_AXIS_OUTSIDE')).toBe(true)
  })
})
