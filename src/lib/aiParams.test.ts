import { describe, expect, it } from 'vitest'
import { checkBucklingProposedParams, checkProposedParams, formatParamValue } from './aiParams'
import type { BucklingInput } from '../types/buckling'
import type { BeamInput } from '../types/beam'

const POINT: BeamInput = { loadType: 'point_load', L: 4, E: 200e9, I: 8e-6, P: 10e3, a: 2 }
const UNIFORM: BeamInput = { loadType: 'uniform_load', L: 4, E: 200e9, I: 8e-6, q: 2e3 }

describe('自然语言调参草案的本地校验', () => {
  it('接受弹性模量加倍并生成变更行', () => {
    const result = checkProposedParams(POINT, { E: 400e9 })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.changes).toHaveLength(1)
    expect(result.changes[0].fromText).toBe('200.0 GPa')
    expect(result.changes[0].toText).toBe('400.0 GPa')
  })

  it('拒绝越界荷载位置', () => {
    const result = checkProposedParams(POINT, { a: 5 })
    expect(result.ok).toBe(false)
  })

  it('拒绝工况不匹配的字段', () => {
    expect(checkProposedParams(POINT, { q: 3e3 }).ok).toBe(false)
    expect(checkProposedParams(UNIFORM, { P: 20e3 }).ok).toBe(false)
  })

  it('拒绝空草案与无变化草案', () => {
    expect(checkProposedParams(POINT, {}).ok).toBe(false)
    expect(checkProposedParams(POINT, { E: 200e9 }).ok).toBe(false)
  })

  it('参数展示使用工程单位', () => {
    expect(formatParamValue('I', 8e-6)).toBe('800 cm⁴')
    expect(formatParamValue('q', 2e3)).toBe('2.00 kN/m')
  })

  it('M6 约束与杆长草案经同源求解器校验并生成确认行', () => {
    const input: BucklingInput = { L: 3, d: 0.04, E: 200e9, P: 20e3, supportType: 'pinned_pinned' }
    const result = checkBucklingProposedParams(input, { supportType: 'fixed_fixed', L: 4 })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.params.supportType).toBe('fixed_fixed')
    expect(result.changes.map((change) => change.key)).toEqual(['supportType', 'L'])
    expect(result.changes[0].toText).toContain('两端固定')
  })
})
