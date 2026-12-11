import { describe, expect, it } from 'vitest'
import { buildBucklingFactTable, buildFactTable, formatFactValue, renderNarration } from './aiFacts'
import { solveBuckling } from '../solver/buckling'
import { fmtDeflection } from './format'
import { solveBeam } from '../solver/beam'
import type { BeamInput } from '../types/beam'

const INPUT: BeamInput = { loadType: 'point_load', L: 4, E: 200e9, I: 8e-6, P: 10e3, a: 2 }

describe('只读事实表与占位符渲染', () => {
  const solution = solveBeam(INPUT).solution
  if (!solution) throw new Error('基准工况应当可求解')

  it('事实表包含输入参数与求解器事实，factId 唯一', () => {
    const facts = buildFactTable(INPUT, solution)
    const ids = facts.map((fact) => fact.factId)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain('input.L')
    expect(ids).toContain('input.P')
    expect(ids).toContain('reaction.RA')
    expect(ids).toContain('deflection.max')
  })

  it('挠度事实按 mm 展示，其余长度按 m 展示', () => {
    const facts = buildFactTable(INPUT, solution)
    const max = facts.find((fact) => fact.factId === 'deflection.max')!
    const pos = facts.find((fact) => fact.factId === 'deflection.max.x')!
    expect(formatFactValue(max)).toBe(fmtDeflection(max.value))
    expect(formatFactValue(pos)).toContain(' m')
  })

  it('渲染时分段替换占位符且保留真实数值', () => {
    const facts = buildFactTable(INPUT, solution)
    const segments = renderNarration('反力 {{reaction.RA}}，挠度 {{deflection.max}}。', facts)
    const numeric = segments.filter((segment) => segment.kind === 'fact')
    expect(numeric).toHaveLength(2)
    expect(numeric[0].kind === 'fact' && numeric[0].display).toContain('kN')
    expect(numeric[1].kind === 'fact' && numeric[1].display).toContain('mm')
  })

  it('M6 事实表包含 μ 与 K-01–K-07，并按工程单位回填', () => {
    const input = { L: 3, d: 0.04, E: 200e9, P: 20e3, supportType: 'pinned_pinned' as const }
    const solved = solveBuckling(input).solution
    if (!solved) throw new Error('M6 基准工况应当可求解')
    const facts = buildBucklingFactTable(input, solved)
    const ids = facts.map((fact) => fact.factId)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain('input.mu')
    expect(ids).toContain('K-07')
    expect(formatFactValue(facts.find((fact) => fact.factId === 'input.mu')!)).toBe('1.000')
    expect(formatFactValue(facts.find((fact) => fact.factId === 'K-05')!)).toBe('27.561 kN')
    expect(formatFactValue(facts.find((fact) => fact.factId === 'K-06')!)).toBe('21.932 MPa')
  })
})
