import { describe, expect, it } from 'vitest'
import {
  extractFactIds,
  findUnguardedQuantities,
  validateAiTutorRequest,
  validateExplainOutput,
  validateNlToParamsOutput,
} from './aiContract'

const INPUT = { loadType: 'point_load' as const, L: 4, E: 200e9, I: 8e-6, P: 10e3, a: 2 }
const FACTS = [
  { factId: 'input.L', statement: '跨长', value: 4, unit: 'm' },
  { factId: 'reaction.RA', statement: '左支座反力', value: 5e3, unit: 'N' },
  { factId: 'deflection.max', statement: '最大挠度', value: 4.8e-3, unit: 'm' },
]
const ALLOWED = new Set(FACTS.map((fact) => fact.factId))

function explainData(overrides: Record<string, unknown> = {}) {
  return {
    narration: '先看挠度曲线：左支座反力为 {{reaction.RA}}，最大挠度为 {{deflection.max}}。',
    citations: ['reaction.RA', 'deflection.max'],
    socraticHint: '请观察：E 加倍后挠度峰值如何变化？',
    nextExperiment: '把 E 调整为当前的 2 倍，保持其他参数不变。',
    ...overrides,
  }
}

describe('AI 输出契约：factId 与结构化 JSON', () => {
  it('提取占位符并去重', () => {
    expect(extractFactIds('A {{reaction.RA}} B {{reaction.RA}} C {{input.L}}')).toEqual([
      'reaction.RA',
      'input.L',
    ])
  })

  it('合法讲解通过校验', () => {
    const result = validateExplainOutput(explainData(), ALLOWED)
    expect(result.ok).toBe(true)
  })

  it('拒绝未注册 factId', () => {
    const result = validateExplainOutput(
      explainData({ narration: '反力为 {{reaction.RC}}。', citations: ['reaction.RC'] }),
      ALLOWED,
    )
    expect(result.ok).toBe(false)
  })

  it('拒绝 citations 漏列占位符', () => {
    const result = validateExplainOutput(explainData({ citations: ['reaction.RA'] }), ALLOWED)
    expect(result.ok).toBe(false)
  })

  it('拒绝直接写出的带单位数值', () => {
    const result = validateExplainOutput(
      explainData({ narration: '左支座反力为 5.000 kN。', citations: [] }),
      ALLOWED,
    )
    expect(result.ok).toBe(false)
  })

  it('公式系数等无单位数字不误判', () => {
    expect(findUnguardedQuantities('公式系数 5 与 384，{{deflection.max}}')).toEqual([])
    expect(findUnguardedQuantities('挠度为 4.8 mm')).toEqual(['4.8 mm'])
  })

  it('调参草案只接受白名单字段', () => {
    const ok = validateNlToParamsOutput({
      proposedParams: { E: 400e9 },
      autoSaveCurrentAsA: true,
      summary: '弹性模量加倍',
    })
    expect(ok.ok).toBe(true)

    const badKey = validateNlToParamsOutput({
      proposedParams: { loadType: 'uniform_load' },
      autoSaveCurrentAsA: false,
      summary: '切换工况',
    })
    expect(badKey.ok).toBe(false)

    const empty = validateNlToParamsOutput({
      proposedParams: {},
      autoSaveCurrentAsA: false,
      summary: '无',
    })
    expect(empty.ok).toBe(false)
  })

  it('M6 接受约束与数值草案，并拒绝非法 supportType', () => {
    const result = validateNlToParamsOutput(
      {
        proposedParams: { supportType: 'fixed_fixed', L: 4, P: 25e3 },
        autoSaveCurrentAsA: true,
        summary: '切换为两端固定并调整杆长与压力',
      },
      'buckling',
    )
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.proposedParams.supportType).toBe('fixed_fixed')

    const invalid = validateNlToParamsOutput(
      { proposedParams: { supportType: 'unknown' }, autoSaveCurrentAsA: false, summary: '非法约束' },
      'buckling',
    )
    expect(invalid.ok).toBe(false)
  })

  it('请求校验接受合法 explain 并拒绝超长问题', () => {
    const ok = validateAiTutorRequest({
      mode: 'explain',
      context: {
        input: INPUT,
        facts: FACTS,
        assumptions: ['线弹性'],
        userQuestion: '为什么反力不变？',
        prediction: null,
        ab: null,
      },
    })
    expect(ok.ok).toBe(true)

    const tooLong = validateAiTutorRequest({
      mode: 'explain',
      context: {
        input: INPUT,
        facts: FACTS,
        assumptions: [],
        userQuestion: '问'.repeat(1201),
        prediction: null,
        ab: null,
      },
    })
    expect(tooLong.ok).toBe(false)
  })
})
