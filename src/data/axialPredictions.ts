/**
 * 力觉 ForceLab —— M2 轴向拉压预测题库与自动判分
 *
 * 与梁预测题库相同的探究闭环：锁定预测 → 调参完成验证实验 → 求解器自动比对。
 */

import type { AxialInput, AxialSolution } from '../types/axial'
import type { PredictionExpect } from './predictions'
import { matchesExpect } from './predictions'

export type AxialPredictionMetric = 'N' | 'sigma' | 'dL'

export interface AxialPredictionChoice {
  id: string
  label: string
  expect: Partial<Record<AxialPredictionMetric, PredictionExpect>>
}

export interface AxialPredictionQuestion {
  id: string
  prompt: string
  choices: readonly AxialPredictionChoice[]
  answerId: string
  explanation: string
  formulaRef: string
  verifyHint: string
  isTarget: (current: AxialInput, baseline: AxialInput) => boolean
}

export const AXIAL_PREDICTION_METRICS: Record<
  AxialPredictionMetric,
  { label: string; short: string; unit: string }
> = {
  N: { label: '轴力 N', short: 'N', unit: 'kN' },
  sigma: { label: '正应力 σ', short: 'σ', unit: 'MPa' },
  dL: { label: '轴向变形 ΔL', short: 'ΔL', unit: 'mm' },
}

const REL_TOL = 1e-9

const near = (a: number, b: number, rel = REL_TOL): boolean =>
  Math.abs(a - b) <= Math.max(Math.abs(b) * rel, 1e-12)

const nearScaled = (actual: number, base: number, factor: number): boolean =>
  near(actual, base * factor, 0.02)

function sameExcept(current: AxialInput, baseline: AxialInput, skip: keyof AxialInput): boolean {
  const keys: Array<keyof AxialInput> = ['L', 'A', 'E', 'F']
  return keys.every((key) => key === skip || near(current[key], baseline[key]))
}

export const AXIAL_PREDICTION_BANK: readonly AxialPredictionQuestion[] = [
  {
    id: 'X-E2',
    prompt:
      '保持杆长 L、截面积 A 与轴向力 F 不变，把弹性模量 E 加倍：杆内正应力 σ 与轴向变形 ΔL 分别怎么变化？',
    choices: [
      { id: 'A', label: 'σ 加倍，ΔL 加倍', expect: { sigma: 2, dL: 2 } },
      { id: 'B', label: 'σ 不变，ΔL 减半', expect: { sigma: 1, dL: 0.5 } },
      { id: 'C', label: 'σ 减半，ΔL 减半', expect: { sigma: 0.5, dL: 0.5 } },
      { id: 'D', label: 'σ 不变，ΔL 不变', expect: { sigma: 1, dL: 1 } },
    ],
    answerId: 'B',
    explanation:
      '轴力与正应力只由荷载 F 和截面积 A 决定，与 E 无关；轴向变形 ΔL = F·L/(E·A) 与 E 成反比，E 加倍时 ΔL 减半。',
    formulaRef: 'A-02 · A-04',
    verifyHint: '把弹性模量 E 调整为锁定预测时的 2 倍，其他参数保持不变。',
    isTarget: (current, baseline) => sameExcept(current, baseline, 'E') && nearScaled(current.E, baseline.E, 2),
  },
  {
    id: 'X-A2',
    prompt:
      '保持 L、E 与轴向力 F 不变，把截面积 A 减半：杆内正应力 σ 与轴向变形 ΔL 分别怎么变化？',
    choices: [
      { id: 'A', label: 'σ 加倍，ΔL 加倍', expect: { sigma: 2, dL: 2 } },
      { id: 'B', label: 'σ 减半，ΔL 减半', expect: { sigma: 0.5, dL: 0.5 } },
      { id: 'C', label: 'σ 不变，ΔL 加倍', expect: { sigma: 1, dL: 2 } },
      { id: 'D', label: 'σ 加倍，ΔL 不变', expect: { sigma: 2, dL: 1 } },
    ],
    answerId: 'A',
    explanation:
      'σ = F/A 与 A 成反比，ΔL = F·L/(E·A) 也与 A 成反比；截面积减半时 σ 与 ΔL 都加倍。',
    formulaRef: 'A-02 · A-04',
    verifyHint: '把截面积 A 调整为锁定预测时的 1/2，其他参数保持不变。',
    isTarget: (current, baseline) =>
      sameExcept(current, baseline, 'A') && nearScaled(current.A, baseline.A, 0.5),
  },
  {
    id: 'X-F2',
    prompt:
      '保持 L、A 与 E 不变，把轴向力 F 的大小加倍（方向不变）：轴力 N、正应力 σ 与轴向变形 ΔL 分别怎么变化？',
    choices: [
      { id: 'A', label: 'N、σ、ΔL 全部加倍', expect: { N: 2, sigma: 2, dL: 2 } },
      { id: 'B', label: 'N 不变，σ 与 ΔL 加倍', expect: { N: 1, sigma: 2, dL: 2 } },
      { id: 'C', label: 'N 加倍，σ 不变，ΔL 加倍', expect: { N: 2, sigma: 1, dL: 2 } },
      { id: 'D', label: 'N、σ、ΔL 全部保持不变', expect: { N: 1, sigma: 1, dL: 1 } },
    ],
    answerId: 'A',
    explanation:
      '轴力 N = F，正应力 σ = F/A，轴向变形 ΔL = F·L/(E·A)，三者都与 F 成正比，F 加倍时同时加倍。',
    formulaRef: 'A-01 · A-02 · A-04',
    verifyHint: '把轴向力 F 调整为锁定预测时的 2 倍（保持拉压方向），其他参数保持不变。',
    isTarget: (current, baseline) => sameExcept(current, baseline, 'F') && nearScaled(current.F, baseline.F, 2),
  },
]

export function findAxialPredictionQuestion(id: string): AxialPredictionQuestion | undefined {
  return AXIAL_PREDICTION_BANK.find((question) => question.id === id)
}

const safeRatio = (current: number, base: number): number =>
  base === 0 || !Number.isFinite(base) ? Number.NaN : current / base

export function axialRatiosFrom(
  baseline: AxialSolution,
  current: AxialSolution,
): Record<AxialPredictionMetric, number> {
  return {
    N: safeRatio(current.axialForce, baseline.axialForce),
    sigma: safeRatio(current.stress, baseline.stress),
    dL: safeRatio(current.elongation, baseline.elongation),
  }
}

export function gradeAxialChoice(
  choice: AxialPredictionChoice | undefined,
  ratios: Record<AxialPredictionMetric, number>,
): boolean {
  if (!choice) return false
  const entries = Object.entries(choice.expect) as Array<[AxialPredictionMetric, PredictionExpect]>
  if (entries.length === 0) return false
  return entries.every(([metric, expect]) => matchesExpect(ratios[metric], expect))
}
