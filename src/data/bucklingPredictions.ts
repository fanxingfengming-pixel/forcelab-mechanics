/**
 * 力觉 ForceLab —— M6 压杆稳定预测题库与自动判分
 *
 * 探究闭环：锁定预测 → 仅调整指定参数完成验证实验 → 比对欧拉临界力 P_cr 的变化倍数。
 */

import type { BucklingInput, BucklingSolution } from '../types/buckling'
import type { PredictionExpect } from './predictions'
import { matchesExpect } from './predictions'

export type BucklingPredictionMetric = 'criticalLoad'

export interface BucklingPredictionChoice {
  id: string
  label: string
  expect: Partial<Record<BucklingPredictionMetric, PredictionExpect>>
}

export interface BucklingPredictionQuestion {
  id: string
  prompt: string
  choices: readonly BucklingPredictionChoice[]
  answerId: string
  explanation: string
  formulaRef: string
  verifyHint: string
  isTarget: (current: BucklingInput, baseline: BucklingInput) => boolean
}

export const BUCKLING_PREDICTION_METRICS: Record<
  BucklingPredictionMetric,
  { label: string; short: string; unit: string }
> = {
  criticalLoad: { label: '欧拉临界力 P_cr', short: 'P_cr', unit: 'kN' },
}

const REL_TOL = 1e-9

const near = (a: number, b: number, rel = REL_TOL): boolean =>
  Math.abs(a - b) <= Math.max(Math.abs(b) * rel, 1e-12)

const nearScaled = (actual: number, base: number, factor: number): boolean =>
  near(actual, base * factor, 0.02)

function sameExcept(current: BucklingInput, baseline: BucklingInput, skip: keyof BucklingInput): boolean {
  const numericKeys: Array<Exclude<keyof BucklingInput, 'supportType'>> = ['L', 'd', 'E', 'P']
  const supportUnchanged = skip === 'supportType' || current.supportType === baseline.supportType
  return (
    supportUnchanged &&
    numericKeys.every((key) => key === skip || near(current[key], baseline[key]))
  )
}

export const BUCKLING_PREDICTION_BANK: readonly BucklingPredictionQuestion[] = [
  {
    id: 'R-K-SUPPORT-FF',
    prompt:
      '保持杆长 L、直径 d、弹性模量 E 与轴压力 P 不变，把两端铰支（pinned_pinned）改为两端固定（fixed_fixed）：欧拉临界力 P_cr 变为原来的多少倍？',
    choices: [
      { id: 'A', label: 'P_cr 变为 4 倍', expect: { criticalLoad: 4 } },
      { id: 'B', label: 'P_cr 变为 2 倍', expect: { criticalLoad: 2 } },
      { id: 'C', label: 'P_cr 变为 1/2', expect: { criticalLoad: 0.5 } },
      { id: 'D', label: 'P_cr 保持不变', expect: { criticalLoad: 1 } },
    ],
    answerId: 'A',
    explanation:
      '两端铰支时 μ=1，两端固定时 μ=0.5。P_cr 与 μ² 成反比，因此 P_cr 变为 1/(0.5²)=4 倍；L、d、E、P 均须保持不变。',
    formulaRef: 'K-03 · K-05',
    verifyHint: '仅把端部约束从两端铰支改为两端固定，L、d、E、P 保持不变。',
    isTarget: (current, baseline) =>
      baseline.supportType === 'pinned_pinned' &&
      current.supportType === 'fixed_fixed' &&
      sameExcept(current, baseline, 'supportType'),
  },
  {
    id: 'R-K-L2',
    prompt:
      '保持端部约束、直径 d、弹性模量 E 与轴压力 P 不变，把杆长 L 加倍：欧拉临界力 P_cr 变为原来的几分之几？',
    choices: [
      { id: 'A', label: 'P_cr 变为 1/2', expect: { criticalLoad: 0.5 } },
      { id: 'B', label: 'P_cr 变为 1/4', expect: { criticalLoad: 0.25 } },
      { id: 'C', label: 'P_cr 变为 1/8', expect: { criticalLoad: 0.125 } },
      { id: 'D', label: 'P_cr 保持不变', expect: { criticalLoad: 1 } },
    ],
    answerId: 'B',
    explanation:
      '计算长度 l_e=μL，P_cr=π²EI/(μL)²，与 L² 成反比。杆长加倍且其余输入不变时，P_cr 变为原来的 1/4。',
    formulaRef: 'K-03 · K-05',
    verifyHint: '仅把杆长 L 调整为锁定预测时的 2 倍，端部约束、d、E、P 保持不变。',
    isTarget: (current, baseline) =>
      sameExcept(current, baseline, 'L') && nearScaled(current.L, baseline.L, 2),
  },
]

export function findBucklingPredictionQuestion(id: string): BucklingPredictionQuestion | undefined {
  return BUCKLING_PREDICTION_BANK.find((question) => question.id === id)
}

const safeRatio = (current: number, base: number): number =>
  base === 0 || !Number.isFinite(base) ? Number.NaN : current / base

export function bucklingRatiosFrom(
  baseline: BucklingSolution,
  current: BucklingSolution,
): Record<BucklingPredictionMetric, number> {
  return { criticalLoad: safeRatio(current.criticalLoad, baseline.criticalLoad) }
}

export function gradeBucklingChoice(
  choice: BucklingPredictionChoice | undefined,
  ratios: Record<BucklingPredictionMetric, number>,
): boolean {
  if (!choice) return false
  const entries = Object.entries(choice.expect) as Array<[BucklingPredictionMetric, PredictionExpect]>
  if (entries.length === 0) return false
  return entries.every(([metric, expect]) => matchesExpect(ratios[metric], expect))
}
