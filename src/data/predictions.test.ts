import { describe, expect, it } from 'vitest'
import { solveBeam } from '../solver/beam'
import { solveBuckling } from '../solver/buckling'
import type { BucklingInput } from '../types/buckling'
import type { BeamInput } from '../types/beam'
import {
  PREDICTION_BANK,
  findPredictionQuestion,
  gradeChoice,
  ratiosFrom,
} from './predictions'
import {
  BUCKLING_PREDICTION_BANK,
  bucklingRatiosFrom,
  findBucklingPredictionQuestion,
  gradeBucklingChoice,
} from './bucklingPredictions'

const POINT: BeamInput = { loadType: 'point_load', L: 4, E: 200e9, I: 8e-6, P: 10e3, a: 2 }
const UNIFORM: BeamInput = { loadType: 'uniform_load', L: 4, E: 200e9, I: 8e-6, q: 2e3 }

function solve(input: BeamInput) {
  const solution = solveBeam(input).solution
  expect(solution).not.toBeNull()
  return solution!
}

/** 对每道预测题：构造基准与验证实验，检查目标识别、正确选项与错误选项 */
function checkQuestion(id: string, baseline: BeamInput, target: BeamInput) {
  const question = findPredictionQuestion(id)
  expect(question).toBeDefined()
  const q = question!

  expect(q.isTarget(target, baseline)).toBe(true)
  expect(q.isTarget(baseline, baseline)).toBe(false)

  const ratios = ratiosFrom(solve(baseline), solve(target))
  const correct = q.choices.find((choice) => gradeChoice(choice, ratios))
  expect(correct).toBeDefined()

  // 恰有一个选项与真实结果一致，且与题库标注的 answerId 吻合
  const matches = q.choices.filter((choice) => gradeChoice(choice, ratios))
  expect(matches).toHaveLength(1)
  expect(matches[0].id).toBe(q.answerId)
}

describe('预测题：目标实验识别与自动判分', () => {
  it('P-E2：E 加倍 → 反力不变、挠度减半', () => {
    checkQuestion('P-E2', POINT, { ...POINT, E: 400e9 })
  })

  it('P-I2：I 加倍 → 反力与 M_max 不变、挠度减半', () => {
    checkQuestion('P-I2', POINT, { ...POINT, I: 16e-6 })
  })

  it('P-MOVE：集中力移向较近支座 → M_max 与 δ_max 同时减小', () => {
    checkQuestion('P-MOVE', POINT, { ...POINT, a: 1 })
  })

  it('U-Q2：q 加倍 → 反力、M_max、δ_max 全部加倍', () => {
    checkQuestion('U-Q2', UNIFORM, { ...UNIFORM, q: 4e3 })
  })

  it('U-L2：L 加倍 → 反力 2 倍、M_max 4 倍、δ_max 16 倍', () => {
    checkQuestion('U-L2', UNIFORM, { ...UNIFORM, L: 8 })
  })

  it('U-E2：E 加倍 → 反力与 M_max 不变、δ_max 减半', () => {
    checkQuestion('U-E2', UNIFORM, { ...UNIFORM, E: 400e9 })
  })

  it('其他参数同时变化时不误判为完成验证', () => {
    const q = findPredictionQuestion('P-E2')!
    expect(q.isTarget({ ...POINT, E: 400e9, I: 16e-6 }, POINT)).toBe(false)
  })

  it('题库覆盖两种工况且题目 id 唯一', () => {
    const all = [...PREDICTION_BANK.point_load, ...PREDICTION_BANK.uniform_load]
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length)
    expect(all.length).toBeGreaterThanOrEqual(6)
  })
})

describe('M6 预测题：目标识别与欧拉临界力判分', () => {
  const BASE: BucklingInput = { L: 3, d: 0.04, E: 200e9, P: 20e3, supportType: 'pinned_pinned' }
  const solve = (input: BucklingInput) => {
    const solution = solveBuckling(input).solution
    expect(solution).not.toBeNull()
    return solution!
  }

  function check(id: string, target: BucklingInput) {
    const question = findBucklingPredictionQuestion(id)!
    expect(question.isTarget(target, BASE)).toBe(true)
    expect(question.isTarget(BASE, BASE)).toBe(false)
    const ratios = bucklingRatiosFrom(solve(BASE), solve(target))
    const matches = question.choices.filter((choice) => gradeBucklingChoice(choice, ratios))
    expect(matches.map((choice) => choice.id)).toEqual([question.answerId])
  }

  it('两端铰支改两端固定：P_cr 恰为 4 倍', () => {
    check('R-K-SUPPORT-FF', { ...BASE, supportType: 'fixed_fixed' })
  })

  it('杆长加倍：P_cr 恰为 1/4，其他参数变化时不误判', () => {
    check('R-K-L2', { ...BASE, L: 6 })
    const question = findBucklingPredictionQuestion('R-K-L2')!
    expect(question.isTarget({ ...BASE, L: 6, d: 0.05 }, BASE)).toBe(false)
  })

  it('M6 预测题 id 唯一', () => {
    expect(new Set(BUCKLING_PREDICTION_BANK.map((question) => question.id)).size).toBe(
      BUCKLING_PREDICTION_BANK.length,
    )
  })
})
