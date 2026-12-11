/**
 * 力觉 ForceLab —— M3 圆轴扭转预测题库与自动判分
 *
 * 探究闭环：锁定预测 → 调参完成验证实验 → 求解器自动比对 τ_max 与 φ 的实际变化倍数。
 */

import type { TorsionInput, TorsionSolution } from '../types/torsion'
import type { PredictionExpect } from './predictions'
import { matchesExpect } from './predictions'

export type TorsionPredictionMetric = 'tauMax' | 'phi'

export interface TorsionPredictionChoice {
  id: string
  label: string
  expect: Partial<Record<TorsionPredictionMetric, PredictionExpect>>
}

export interface TorsionPredictionQuestion {
  id: string
  prompt: string
  choices: readonly TorsionPredictionChoice[]
  answerId: string
  explanation: string
  formulaRef: string
  verifyHint: string
  isTarget: (current: TorsionInput, baseline: TorsionInput) => boolean
}

export const TORSION_PREDICTION_METRICS: Record<
  TorsionPredictionMetric,
  { label: string; short: string; unit: string }
> = {
  tauMax: { label: '最大切应力 τ_max', short: 'τ_max', unit: 'MPa' },
  phi: { label: '自由端扭转角 φ', short: 'φ', unit: '°' },
}

const REL_TOL = 1e-9

const near = (a: number, b: number, rel = REL_TOL): boolean =>
  Math.abs(a - b) <= Math.max(Math.abs(b) * rel, 1e-12)

const nearScaled = (actual: number, base: number, factor: number): boolean =>
  near(actual, base * factor, 0.02)

function sameExcept(current: TorsionInput, baseline: TorsionInput, skip: keyof TorsionInput): boolean {
  const keys: Array<keyof TorsionInput> = ['L', 'd', 'G', 'T']
  return keys.every((key) => key === skip || near(current[key], baseline[key]))
}

export const TORSION_PREDICTION_BANK: readonly TorsionPredictionQuestion[] = [
  {
    id: 'R-D2',
    prompt:
      '保持扭矩 T 与轴长 L 不变，把圆轴直径 d 加倍，最大切应力 τ_max 和扭转角 φ 分别变为原来的几分之几？',
    choices: [
      { id: 'A', label: 'τ_max 变为 1/8，φ 变为 1/16', expect: { tauMax: 0.125, phi: 0.0625 } },
      { id: 'B', label: 'τ_max 变为 1/4，φ 变为 1/8', expect: { tauMax: 0.25, phi: 0.125 } },
      { id: 'C', label: 'τ_max 变为 1/2，φ 变为 1/4', expect: { tauMax: 0.5, phi: 0.25 } },
      { id: 'D', label: 'τ_max 与 φ 都变为 1/2', expect: { tauMax: 0.5, phi: 0.5 } },
    ],
    answerId: 'A',
    explanation:
      'τ_max = 16T/(πd³) 与 d³ 成反比，φ = 32TL/(πGd⁴) 与 d⁴ 成反比。d 加倍时 τ_max 变为 1/8、φ 变为 1/16，直径对扭转刚度的影响极其敏感。',
    formulaRef: 'T-03 · T-05',
    verifyHint: '把圆轴直径 d 调整为锁定预测时的 2 倍，其他参数保持不变。',
    isTarget: (current, baseline) => sameExcept(current, baseline, 'd') && nearScaled(current.d, baseline.d, 2),
  },
  {
    id: 'R-T2',
    prompt:
      '保持轴长 L、直径 d 与剪切模量 G 不变，把扭矩 T 的大小加倍（方向不变）：τ_max 与 φ 分别怎么变化？',
    choices: [
      { id: 'A', label: 'τ_max 加倍，φ 加倍', expect: { tauMax: 2, phi: 2 } },
      { id: 'B', label: 'τ_max 不变，φ 加倍', expect: { tauMax: 1, phi: 2 } },
      { id: 'C', label: 'τ_max 加倍，φ 不变', expect: { tauMax: 2, phi: 1 } },
      { id: 'D', label: 'τ_max 与 φ 都不变', expect: { tauMax: 1, phi: 1 } },
    ],
    answerId: 'A',
    explanation:
      'τ_max = T/Wt 与 φ = T·L/(G·Jp) 都与扭矩 T 成正比，T 加倍时二者同时加倍。',
    formulaRef: 'T-03 · T-05',
    verifyHint: '把扭矩 T 调整为锁定预测时的 2 倍（保持方向），其他参数保持不变。',
    isTarget: (current, baseline) => sameExcept(current, baseline, 'T') && nearScaled(current.T, baseline.T, 2),
  },
  {
    id: 'R-G2',
    prompt:
      '保持 L、d 与 T 不变，把剪切弹性模量 G 加倍（例如钢轴换成更高剪切模量材料）：τ_max 与 φ 分别怎么变化？',
    choices: [
      { id: 'A', label: 'τ_max 不变，φ 减半', expect: { tauMax: 1, phi: 0.5 } },
      { id: 'B', label: 'τ_max 减半，φ 减半', expect: { tauMax: 0.5, phi: 0.5 } },
      { id: 'C', label: 'τ_max 不变，φ 不变', expect: { tauMax: 1, phi: 1 } },
      { id: 'D', label: 'τ_max 加倍，φ 减半', expect: { tauMax: 2, phi: 0.5 } },
    ],
    answerId: 'A',
    explanation:
      '切应力只由扭矩与截面几何（Wt）决定，与 G 无关；扭转角 φ 与抗扭刚度 GJp 成反比，G 加倍时 φ 减半。',
    formulaRef: 'T-03 · T-05',
    verifyHint: '把剪切弹性模量 G 调整为锁定预测时的 2 倍，其他参数保持不变。',
    isTarget: (current, baseline) => sameExcept(current, baseline, 'G') && nearScaled(current.G, baseline.G, 2),
  },
  {
    id: 'R-L2',
    prompt:
      '保持直径 d、材料 G 与扭矩 T 不变，把轴长 L 加倍：τ_max 与自由端扭转角 φ 分别怎么变化？',
    choices: [
      { id: 'A', label: 'τ_max 不变，φ 加倍', expect: { tauMax: 1, phi: 2 } },
      { id: 'B', label: 'τ_max 加倍，φ 加倍', expect: { tauMax: 2, phi: 2 } },
      { id: 'C', label: 'τ_max 不变，φ 不变', expect: { tauMax: 1, phi: 1 } },
      { id: 'D', label: 'τ_max 减半，φ 加倍', expect: { tauMax: 0.5, phi: 2 } },
    ],
    answerId: 'A',
    explanation:
      'τ_max = T/Wt 与轴长无关；扭转角 φ = T·L/(G·Jp) 与 L 成正比，L 加倍时 φ 加倍，说明长轴更容易产生过大扭转角。',
    formulaRef: 'T-03 · T-05',
    verifyHint: '把轴长 L 调整为锁定预测时的 2 倍，其他参数保持不变。',
    isTarget: (current, baseline) => sameExcept(current, baseline, 'L') && nearScaled(current.L, baseline.L, 2),
  },
]

export function findTorsionPredictionQuestion(id: string): TorsionPredictionQuestion | undefined {
  return TORSION_PREDICTION_BANK.find((question) => question.id === id)
}

const safeRatio = (current: number, base: number): number =>
  base === 0 || !Number.isFinite(base) ? Number.NaN : current / base

export function torsionRatiosFrom(
  baseline: TorsionSolution,
  current: TorsionSolution,
): Record<TorsionPredictionMetric, number> {
  return {
    tauMax: safeRatio(current.maxShearStress, baseline.maxShearStress),
    phi: safeRatio(current.twistAngle, baseline.twistAngle),
  }
}

export function gradeTorsionChoice(
  choice: TorsionPredictionChoice | undefined,
  ratios: Record<TorsionPredictionMetric, number>,
): boolean {
  if (!choice) return false
  const entries = Object.entries(choice.expect) as Array<[TorsionPredictionMetric, PredictionExpect]>
  if (entries.length === 0) return false
  return entries.every(([metric, expect]) => matchesExpect(ratios[metric], expect))
}
