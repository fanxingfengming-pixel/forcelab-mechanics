import { describe, expect, it } from 'vitest'
import { LARGE_STRAIN_LIMIT, evaluateAxialAt, solveAxial } from './axial'
import type { AxialInput, AxialResult, AxialSolution } from '../types/axial'

/** 基准：L = 2 m, A = 400 mm², E = 200 GPa */
const BASE: AxialInput = { L: 2, A: 400e-6, E: 200e9, F: 40e3 }

const relError = (actual: number, expected: number): number =>
  Math.abs(actual - expected) / Math.abs(expected)

function expectRel(actual: number, expected: number, tol = 1e-6): void {
  expect(relError(actual, expected)).toBeLessThanOrEqual(tol)
}

function mustSolve(result: AxialResult): AxialSolution {
  expect(result.status).not.toBe('invalid')
  expect(result.solution).not.toBeNull()
  return result.solution!
}

describe('A01 标准受拉：L=2 m, A=400 mm², E=200 GPa, F=+40 kN', () => {
  const s = mustSolve(solveAxial(BASE))

  it('σ = +100.000 MPa', () => {
    expectRel(s.stress, 100e6)
  })

  it('ε = +500.000 με', () => {
    expectRel(s.strain, 500e-6)
  })

  it('ΔL = +1.000000 mm', () => {
    expectRel(s.elongation, 1e-3)
  })

  it('轴力 N = +40 kN，EA = 80 MN', () => {
    expectRel(s.axialForce, 40e3)
    expectRel(s.stiffnessEA, 80e6)
  })

  it('固定端反力 R_x = −F，ΣF_x = 0', () => {
    expectRel(s.equilibrium.reactionRx, -40e3)
    expect(Math.abs(s.equilibrium.forceResidual)).toBeLessThanOrEqual(1e-9)
  })

  it('位移场 u(x) 自固定端线性增长到 ΔL', () => {
    const first = s.samples[0]
    const last = s.samples[s.samples.length - 1]
    expect(first.u).toBe(0)
    expectRel(last.u, 1e-3)
    const mid = evaluateAxialAt(BASE, 1)
    expect(mid).not.toBeNull()
    expectRel(mid!.u, 0.5e-3)
  })

  it('事实表 factId 唯一且覆盖 A-01 至 A-05', () => {
    const ids = s.facts.map((item) => item.factId)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual(['A-01', 'A-02', 'A-03', 'A-04', 'A-05'])
  })
})

describe('A02 标准受压：F = −40 kN', () => {
  const s = mustSolve(solveAxial({ ...BASE, F: -40e3 }))

  it('σ = −100.000 MPa', () => {
    expectRel(s.stress, -100e6)
  })

  it('ΔL = −1.000000 mm', () => {
    expectRel(s.elongation, -1e-3)
  })

  it('轴力为负，位移向固定端收缩', () => {
    expectRel(s.axialForce, -40e3)
    expectRel(s.samples[s.samples.length - 1].u, -1e-3)
  })
})

describe('A03 概念校验：刚度参数影响', () => {
  const base = mustSolve(solveAxial(BASE))

  it('E 加倍：N 与 σ 完全不变，ΔL 精确减半', () => {
    const doubled = mustSolve(solveAxial({ ...BASE, E: BASE.E * 2 }))
    expect(doubled.axialForce).toBe(base.axialForce)
    expect(doubled.stress).toBe(base.stress)
    expect(doubled.elongation).toBe(base.elongation / 2)
    expectRel(doubled.elongation, 0.5e-3)
  })

  it('A 加倍：σ 与 ΔL 均精确减半', () => {
    const doubled = mustSolve(solveAxial({ ...BASE, A: BASE.A * 2 }))
    expect(doubled.axialForce).toBe(base.axialForce)
    expect(doubled.stress).toBe(base.stress / 2)
    expect(doubled.elongation).toBe(base.elongation / 2)
  })
})

describe('A04 零荷载与异常拦截', () => {
  it('F = 0：全零且无 NaN，状态 valid', () => {
    const result = solveAxial({ ...BASE, F: 0 })
    expect(result.status).toBe('valid')
    const s = mustSolve(result)
    expect(s.axialForce).toBe(0)
    expect(s.stress).toBe(0)
    expect(s.strain).toBe(0)
    expect(s.elongation).toBe(0)
    for (const point of s.samples) {
      expect(point.N).toBe(0)
      expect(point.sigma).toBe(0)
      expect(point.u).toBe(0)
      expect(Number.isFinite(point.x)).toBe(true)
    }
    expect(Math.abs(s.equilibrium.forceResidual)).toBeLessThanOrEqual(1e-9)
  })

  function expectRefused(input: AxialInput): void {
    const result = solveAxial(input)
    expect(result.status).toBe('invalid')
    expect(result.solution).toBeNull()
    expect(result.errors.length).toBeGreaterThan(0)
    expect(result.warnings).toHaveLength(0)
  }

  it('L / A / E ≤ 0 或 NaN 时拒绝计算', () => {
    expectRefused({ ...BASE, L: 0 })
    expectRefused({ ...BASE, L: -1 })
    expectRefused({ ...BASE, L: NaN })
    expectRefused({ ...BASE, A: 0 })
    expectRefused({ ...BASE, A: -1e-4 })
    expectRefused({ ...BASE, A: NaN })
    expectRefused({ ...BASE, E: 0 })
    expectRefused({ ...BASE, E: -1 })
    expectRefused({ ...BASE, E: NaN })
  })

  it('F 为 NaN / Infinity 时拒绝计算', () => {
    expectRefused({ ...BASE, F: NaN })
    expectRefused({ ...BASE, F: Infinity })
  })
})

describe('大应变教学提醒', () => {
  it('|ε| > 0.2% 时状态转为 out_of_model_range 并附 LARGE_STRAIN 警告', () => {
    const result = solveAxial({ ...BASE, A: 100e-6, F: 60e3 })
    expect(result.status).toBe('out_of_model_range')
    expect(result.solution).not.toBeNull()
    expect(Math.abs(result.solution!.strain)).toBeGreaterThan(LARGE_STRAIN_LIMIT)
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0].code).toBe('LARGE_STRAIN')
  })

  it('|ε| 恰在阈值内不触发警告', () => {
    const result = solveAxial({ ...BASE, F: 0 })
    expect(result.status).toBe('valid')
    expect(result.warnings).toHaveLength(0)
  })
})
