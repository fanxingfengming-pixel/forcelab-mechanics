/**
 * 力觉 ForceLab —— M5 应力与强度预测题库与自动判分
 *
 * 探究闭环：锁定预测 → 仅调整指定参数完成验证实验 → 比对截面最大绝对正应力 σ_abs_max 的变化倍数。
 */

import type { StressInput, StressSolution } from '../types/stress'
import type { PredictionExpect } from './predictions'
import { matchesExpect } from './predictions'

export type StressPredictionMetric = 'sigmaAbsMax'

export interface StressPredictionChoice {
  id: string
  label: string
  expect: Partial<Record<StressPredictionMetric, PredictionExpect>>
}

export interface StressPredictionQuestion {
  id: string
  prompt: string
  choices: readonly StressPredictionChoice[]
  answerId: string
  explanation: string
  formulaRef: string
  verifyHint: string
  isTarget: (current: StressInput, baseline: StressInput) => boolean
}

export const STRESS_PREDICTION_METRICS: Record<
  StressPredictionMetric,
  { label: string; short: string; unit: string }
> = {
  sigmaAbsMax: { label: '截面最大绝对正应力 σ_abs_max', short: 'σ_abs_max', unit: 'MPa' },
}

const REL_TOL = 1e-9

const near = (a: number, b: number, rel = REL_TOL): boolean =>
  Math.abs(a - b) <= Math.max(Math.abs(b) * rel, 1e-12)

const nearScaled = (actual: number, base: number, factor: number): boolean =>
  near(actual, base * factor, 0.02)

/**
 * 纯弯曲验证实验的共同前提：除被调参数外其余输入保持不变，
 * 且轴力 N = 0（保证 σ_abs_max 与弯曲应力严格成比例，倍数判分稳定）。
 */
function pureBendingExcept(
  current: StressInput,
  baseline: StressInput,
  skip: keyof StressInput,
): boolean {
  const keys: readonly (keyof StressInput)[] = ['b', 'h', 'N', 'M', 'sigmaAllow']
  return (
    current.N === 0 &&
    baseline.N === 0 &&
    keys.every((key) => key === skip || near(current[key], baseline[key]))
  )
}

export const STRESS_PREDICTION_BANK: readonly StressPredictionQuestion[] = [
  {
    id: 'R-S-H2',
    prompt:
      '保持弯矩 M 与截面宽度 b 不变（纯弯曲，N = 0），把矩形截面高度 h 加倍：截面最大弯曲正应力 σ_abs_max 会变为原来的几分之几？',
    choices: [
      { id: 'A', label: 'σ_abs_max 变为 1/2', expect: { sigmaAbsMax: 0.5 } },
      { id: 'B', label: 'σ_abs_max 变为 1/4', expect: { sigmaAbsMax: 0.25 } },
      { id: 'C', label: 'σ_abs_max 变为 1/8', expect: { sigmaAbsMax: 0.125 } },
      { id: 'D', label: 'σ_abs_max 保持不变', expect: { sigmaAbsMax: 1 } },
    ],
    answerId: 'B',
    explanation:
      '纯弯曲 σ_abs_max = M/Wz，而 Wz = b·h²/6 与 h² 成正比。h 加倍时 Wz 变为 4 倍，σ_abs_max 变为原来的 1/4；这正是截面“竖着放”更抗弯的原因。',
    formulaRef: 'S-03 · S-08',
    verifyHint: '在纯弯曲（N = 0）工况下，仅把截面高度 h 调整为锁定预测时的 2 倍，b、M、[σ] 保持不变。',
    isTarget: (current, baseline) =>
      pureBendingExcept(current, baseline, 'h') && nearScaled(current.h, baseline.h, 2),
  },
  {
    id: 'R-S-M2',
    prompt:
      '保持截面 b×h 与 [σ] 不变（纯弯曲，N = 0），把弯矩 M 加倍：σ_abs_max 与应力利用率 η 分别变为原来的几倍？',
    choices: [
      { id: 'A', label: '都变为 2 倍', expect: { sigmaAbsMax: 2 } },
      { id: 'B', label: '都变为 4 倍', expect: { sigmaAbsMax: 4 } },
      { id: 'C', label: '都变为 1/2', expect: { sigmaAbsMax: 0.5 } },
      { id: 'D', label: '都保持不变', expect: { sigmaAbsMax: 1 } },
    ],
    answerId: 'A',
    explanation:
      'σ_M = M/Wz 与 M 成正比；截面不变时 Wz 不变，弯矩加倍使 σ_abs_max 与 η = σ_abs_max/[σ] 都变为 2 倍。若原本 η > 0.5，加倍后将超过教学参考许用应力。',
    formulaRef: 'S-05 · S-09',
    verifyHint: '仅把弯矩 M 调整为锁定预测时的 2 倍，b、h、N = 0、[σ] 保持不变。',
    isTarget: (current, baseline) =>
      pureBendingExcept(current, baseline, 'M') && nearScaled(current.M, baseline.M, 2),
  },
  {
    id: 'R-S-B2',
    prompt:
      '保持弯矩 M 与截面高度 h 不变（纯弯曲，N = 0），把截面宽度 b 加倍：σ_abs_max 会变为原来的几分之几？',
    choices: [
      { id: 'A', label: 'σ_abs_max 变为 1/4', expect: { sigmaAbsMax: 0.25 } },
      { id: 'B', label: 'σ_abs_max 变为 1/2', expect: { sigmaAbsMax: 0.5 } },
      { id: 'C', label: 'σ_abs_max 变为 2 倍', expect: { sigmaAbsMax: 2 } },
      { id: 'D', label: 'σ_abs_max 保持不变', expect: { sigmaAbsMax: 1 } },
    ],
    answerId: 'B',
    explanation:
      'Wz = b·h²/6 与 b 的一次方成正比。b 加倍时 Wz 变为 2 倍，σ_abs_max 变为 1/2；对比预测题 R-S-H2 可见应力对 h 远比对 b 敏感。',
    formulaRef: 'S-03 · S-08',
    verifyHint: '仅把截面宽度 b 调整为锁定预测时的 2 倍，h、M、N = 0、[σ] 保持不变。',
    isTarget: (current, baseline) =>
      pureBendingExcept(current, baseline, 'b') && nearScaled(current.b, baseline.b, 2),
  },
]

export function findStressPredictionQuestion(id: string): StressPredictionQuestion | undefined {
  return STRESS_PREDICTION_BANK.find((question) => question.id === id)
}

const safeRatio = (current: number, base: number): number =>
  base === 0 || !Number.isFinite(base) ? Number.NaN : current / base

export function stressRatiosFrom(
  baseline: StressSolution,
  current: StressSolution,
): Record<StressPredictionMetric, number> {
  return { sigmaAbsMax: safeRatio(current.sigmaAbsMax, baseline.sigmaAbsMax) }
}

export function gradeStressChoice(
  choice: StressPredictionChoice | undefined,
  ratios: Record<StressPredictionMetric, number>,
): boolean {
  if (!choice) return false
  const entries = Object.entries(choice.expect) as Array<[StressPredictionMetric, PredictionExpect]>
  if (entries.length === 0) return false
  return entries.every(([metric, expect]) => matchesExpect(ratios[metric], expect))
}
