import { describe, expect, it } from 'vitest'
import { buildBucklingFactTable, buildFactTable } from './aiFacts'
import { validateExplainOutput } from './aiContract'
import { buildBucklingOfflineExplanation, buildOfflineExplanation } from './offlineTutor'
import { solveBuckling } from '../solver/buckling'
import { solveBeam } from '../solver/beam'
import type { BeamInput } from '../types/beam'
import type { ExplainPredictionContext } from '../types/ai'

const POINT: BeamInput = { loadType: 'point_load', L: 4, E: 200e9, I: 8e-6, P: 10e3, a: 2 }
const UNIFORM: BeamInput = { loadType: 'uniform_load', L: 4, E: 200e9, I: 8e-6, q: 2e3 }

function run(input: BeamInput, prediction: ExplainPredictionContext | null) {
  const solution = solveBeam(input).solution
  if (!solution) throw new Error('基准工况应当可求解')
  const data = buildOfflineExplanation({ input, solution, prediction })
  const allowed = new Set(buildFactTable(input, solution).map((fact) => fact.factId))
  return { data, check: validateExplainOutput(data, allowed) }
}

describe('离线规则引导', () => {
  it('集中力工况：生成通过事实校验的本地校核卡片', () => {
    const { data, check } = run(POINT, null)
    expect(check.ok).toBe(true)
    expect(data.citations.length).toBeGreaterThan(0)
    expect(data.narration).toContain('不是实时大模型回答')
    expect(data.narration).toContain('{{reaction.RA}}')
  })

  it('预测错误时优先给出观察挠度曲线的苏格拉底式追问', () => {
    const { data } = run(POINT, {
      prompt: 'E 加倍会怎样？',
      choiceLabel: '反力减半',
      correct: false,
      actualSummary: 'dmax ×0.500',
    })
    expect(data.socraticHint).toContain('挠度')
  })

  it('均布荷载工况：卡片引用对应事实且通过校验', () => {
    const { data, check } = run(UNIFORM, null)
    expect(check.ok).toBe(true)
    expect(data.narration).toContain('{{input.q}}')
    expect(data.nextExperiment).toContain('跨长')
  })

  it('M6 短粗杆：本地讲解引用事实并明确适用性警示', () => {
    const input = { L: 0.8, d: 0.04, E: 200e9, P: 20e3, supportType: 'pinned_pinned' as const }
    const solution = solveBuckling(input).solution
    if (!solution) throw new Error('M6 短粗杆应保留数值解')
    const data = buildBucklingOfflineExplanation({ input, solution, prediction: null })
    const allowed = new Set(buildBucklingFactTable(input, solution).map((fact) => fact.factId))
    expect(validateExplainOutput(data, allowed).ok).toBe(true)
    expect(data.narration).toContain('{{K-05}}')
    expect(data.narration).toContain('欧拉公式可能高估临界力')
  })
})
