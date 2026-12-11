/**
 * 力觉 ForceLab —— 先预测题库与自动判分工具
 *
 * 每道预测题都绑定一个“验证实验”（对输入参数的具体操作）。用户在预测面板
 * 锁定选项后，调整参数完成该实验；系统用求解器结果与预测选项逐项比对。
 *
 * 本文件不依赖 React，只提供纯函数，便于单元测试与报告引用。
 */

import type { BeamInput, BeamSolution, LoadType } from '../types/beam'

/** 参与预测对比的关键指标 */
export type PredictionMetric = 'RA' | 'RB' | 'Mmax' | 'dmax'

/**
 * 预测期望：
 * - 数值：期望变化倍数（如 0.5 表示减半、2 表示加倍）；
 * - 'same'：基本不变；
 * - 'increase' / 'decrease'：方向性判断（用于荷载位置移动等无法预先给出固定倍数的实验）。
 */
export type PredictionExpect = number | 'same' | 'increase' | 'decrease'

export interface PredictionChoice {
  id: string
  label: string
  expect: Partial<Record<PredictionMetric, PredictionExpect>>
}

export interface PredictionQuestion {
  id: string
  loadType: LoadType
  prompt: string
  choices: readonly PredictionChoice[]
  /** 正确选项 id（仅在验证后用于报告与测试，界面不提前暴露） */
  answerId: string
  explanation: string
  formulaRef: string
  /** 引导用户完成验证实验 */
  verifyHint: string
  /** 判断当前输入是否已完成该验证实验（与锁定预测时的基准输入比较） */
  isTarget: (current: BeamInput, baseline: BeamInput) => boolean
}

export const PREDICTION_METRICS: Record<
  PredictionMetric,
  { label: string; short: string; unit: string; kind: 'force' | 'moment' | 'deflection' }
> = {
  RA: { label: '左支座反力 R_A', short: 'R_A', unit: 'kN', kind: 'force' },
  RB: { label: '右支座反力 R_B', short: 'R_B', unit: 'kN', kind: 'force' },
  Mmax: { label: '最大弯矩 M_max', short: 'M_max', unit: 'kN·m', kind: 'moment' },
  dmax: { label: '最大挠度 δ_max', short: 'δ_max', unit: 'mm', kind: 'deflection' },
}

const REL_TOL = 1e-9
const TARGET_TOL = 0.02

const near = (a: number, b: number, rel = REL_TOL): boolean =>
  Math.abs(a - b) <= Math.max(Math.abs(b) * rel, 1e-12)

const nearScaled = (actual: number, base: number, factor: number): boolean =>
  near(actual, base * factor, TARGET_TOL)

function sameUniformSetupExcept(
  current: BeamInput,
  baseline: BeamInput,
  skip: keyof BeamInput,
): boolean {
  if (current.loadType !== 'uniform_load' || baseline.loadType !== 'uniform_load') return false
  const checks: Array<[keyof BeamInput, number, number]> = [
    ['L', current.L, baseline.L],
    ['E', current.E, baseline.E],
    ['I', current.I, baseline.I],
    ['q', current.q ?? 0, baseline.q ?? 0],
  ]
  return checks.every(([key, a, b]) => key === skip || near(a, b))
}

function samePointSetupExcept(current: BeamInput, baseline: BeamInput, skip: keyof BeamInput): boolean {
  if (current.loadType !== 'point_load' || baseline.loadType !== 'point_load') return false
  const checks: Array<[keyof BeamInput, number, number]> = [
    ['L', current.L, baseline.L],
    ['E', current.E, baseline.E],
    ['I', current.I, baseline.I],
    ['P', current.P ?? 0, baseline.P ?? 0],
    ['a', current.a ?? 0, baseline.a ?? 0],
  ]
  return checks.every(([key, a, b]) => key === skip || near(a, b))
}

function isMoveTowardSupport(current: BeamInput, baseline: BeamInput): boolean {
  if (current.loadType !== 'point_load' || baseline.loadType !== 'point_load') return false
  if (!samePointSetupExcept(current, baseline, 'a')) return false
  const currentA = current.a ?? 0
  const baselineA = baseline.a ?? 0
  const step = 0.02 * baseline.L
  return baselineA <= baseline.L / 2
    ? currentA < baselineA - step
    : currentA > baselineA + step
}

export const PREDICTION_BANK: Record<LoadType, readonly PredictionQuestion[]> = {
  point_load: [
    {
      id: 'P-E2',
      loadType: 'point_load',
      prompt:
        '保持跨长 L、截面惯性矩 I 与集中力 P 不变，把弹性模量 E 加倍：两端支座反力与最大挠度 δ_max 会怎样变化？',
      choices: [
        {
          id: 'A',
          label: '支座反力减半，δ_max 减半',
          expect: { RA: 0.5, RB: 0.5, dmax: 0.5 },
        },
        {
          id: 'B',
          label: '支座反力不变，δ_max 减半',
          expect: { RA: 1, RB: 1, dmax: 0.5 },
        },
        {
          id: 'C',
          label: '支座反力不变，δ_max 不变',
          expect: { RA: 1, RB: 1, dmax: 1 },
        },
        {
          id: 'D',
          label: '支座反力加倍，δ_max 加倍',
          expect: { RA: 2, RB: 2, dmax: 2 },
        },
      ],
      answerId: 'B',
      explanation:
        '静定梁反力仅由平衡方程确定，与刚度无关；挠度与 EI 成反比，E 加倍时 δ 减半。',
      formulaRef: 'F-01 · F-05',
      verifyHint: '把 E 调整为锁定预测时的 2 倍，其他参数保持不变。',
      isTarget: (current, baseline) =>
        samePointSetupExcept(current, baseline, 'E') && nearScaled(current.E, baseline.E, 2),
    },
    {
      id: 'P-I2',
      loadType: 'point_load',
      prompt:
        '保持 L、E、P 与荷载位置 a 不变，把截面惯性矩 I 加倍：支座反力、最大弯矩 M_max 与最大挠度 δ_max 会怎样变化？',
      choices: [
        {
          id: 'A',
          label: '反力不变，M_max 减半，δ_max 减半',
          expect: { RA: 1, RB: 1, Mmax: 0.5, dmax: 0.5 },
        },
        {
          id: 'B',
          label: '反力、M_max、δ_max 全部减半',
          expect: { RA: 0.5, RB: 0.5, Mmax: 0.5, dmax: 0.5 },
        },
        {
          id: 'C',
          label: '反力与 M_max 不变，δ_max 减半',
          expect: { RA: 1, RB: 1, Mmax: 1, dmax: 0.5 },
        },
        {
          id: 'D',
          label: '反力与 M_max 不变，δ_max 不变',
          expect: { RA: 1, RB: 1, Mmax: 1, dmax: 1 },
        },
      ],
      answerId: 'C',
      explanation:
        '支座反力与弯矩由静力平衡和荷载分布决定，与 I 无关；只有挠度按 δ ∝ 1/I 变化，I 加倍时 δ_max 减半。',
      formulaRef: 'F-01 · F-03 · F-05',
      verifyHint: '把 I 调整为锁定预测时的 2 倍，其他参数保持不变。',
      isTarget: (current, baseline) =>
        samePointSetupExcept(current, baseline, 'I') && nearScaled(current.I, baseline.I, 2),
    },
    {
      id: 'P-MOVE',
      loadType: 'point_load',
      prompt:
        '保持 P、L、E、I 不变，把集中力从当前位置向较近的支座移动：最大弯矩 M_max 与最大挠度 δ_max 会怎样变化？',
      choices: [
        {
          id: 'A',
          label: 'M_max 增大，δ_max 也增大',
          expect: { Mmax: 'increase', dmax: 'increase' },
        },
        {
          id: 'B',
          label: 'M_max 不变，δ_max 减小',
          expect: { Mmax: 'same', dmax: 'decrease' },
        },
        {
          id: 'C',
          label: 'M_max 减小，δ_max 不变',
          expect: { Mmax: 'decrease', dmax: 'same' },
        },
        {
          id: 'D',
          label: 'M_max 减小，δ_max 也减小',
          expect: { Mmax: 'decrease', dmax: 'decrease' },
        },
      ],
      answerId: 'D',
      explanation:
        '偏心集中力的最大弯矩 M_max = P·a·b/L，在跨中取最大值 P·L/4；向支座移动时 a·b 减小，最大弯矩与最大挠度都随之减小。',
      formulaRef: 'F-03 · F-05',
      verifyHint: '把荷载位置 a 朝较近支座方向调整（移动量至少 2% 跨长），其他参数保持不变。',
      isTarget: isMoveTowardSupport,
    },
  ],
  uniform_load: [
    {
      id: 'U-Q2',
      loadType: 'uniform_load',
      prompt:
        '保持 L、E、I 不变，把均布荷载 q 加倍：支座反力、最大弯矩 M_max 与最大挠度 δ_max 会怎样变化？',
      choices: [
        {
          id: 'A',
          label: '反力、M_max、δ_max 全部加倍',
          expect: { RA: 2, RB: 2, Mmax: 2, dmax: 2 },
        },
        {
          id: 'B',
          label: '反力不变，M_max 与 δ_max 加倍',
          expect: { RA: 1, RB: 1, Mmax: 2, dmax: 2 },
        },
        {
          id: 'C',
          label: '反力加倍，M_max 变为 4 倍，δ_max 变为 8 倍',
          expect: { RA: 2, RB: 2, Mmax: 4, dmax: 8 },
        },
        {
          id: 'D',
          label: '反力、M_max、δ_max 全部保持不变',
          expect: { RA: 1, RB: 1, Mmax: 1, dmax: 1 },
        },
      ],
      answerId: 'A',
      explanation:
        '均布荷载下 R_A = qL/2、M_max = qL²/8、δ_max = 5qL⁴/(384EI)，三者都与 q 成正比，q 加倍时同时加倍。',
      formulaRef: 'F-02 · F-04 · F-06',
      verifyHint: '把 q 调整为锁定预测时的 2 倍，其他参数保持不变。',
      isTarget: (current, baseline) =>
        sameUniformSetupExcept(current, baseline, 'q') && nearScaled(current.q ?? 0, baseline.q ?? 0, 2),
    },
    {
      id: 'U-L2',
      loadType: 'uniform_load',
      prompt:
        '保持 q、E、I 不变，把跨长 L 加倍：支座反力、最大弯矩 M_max 与最大挠度 δ_max 分别会怎样变化？',
      choices: [
        {
          id: 'A',
          label: '反力 2 倍，M_max 2 倍，δ_max 2 倍',
          expect: { RA: 2, RB: 2, Mmax: 2, dmax: 2 },
        },
        {
          id: 'B',
          label: '反力 2 倍，M_max 4 倍，δ_max 16 倍',
          expect: { RA: 2, RB: 2, Mmax: 4, dmax: 16 },
        },
        {
          id: 'C',
          label: '反力 4 倍，M_max 4 倍，δ_max 8 倍',
          expect: { RA: 4, RB: 4, Mmax: 4, dmax: 8 },
        },
        {
          id: 'D',
          label: '反力、M_max、δ_max 全部不变',
          expect: { RA: 1, RB: 1, Mmax: 1, dmax: 1 },
        },
      ],
      answerId: 'B',
      explanation:
        'R_A = qL/2 ∝ L；M_max = qL²/8 ∝ L²；δ_max = 5qL⁴/(384EI) ∝ L⁴。因此 L 加倍时分别变为 2、4、16 倍。',
      formulaRef: 'F-02 · F-04 · F-06',
      verifyHint: '把跨长 L 调整为锁定预测时的 2 倍，其他参数保持不变。',
      isTarget: (current, baseline) =>
        sameUniformSetupExcept(current, baseline, 'L') && nearScaled(current.L, baseline.L, 2),
    },
    {
      id: 'U-E2',
      loadType: 'uniform_load',
      prompt:
        '保持 q、L、I 不变，把弹性模量 E 加倍：支座反力、最大弯矩 M_max 与最大挠度 δ_max 会怎样变化？',
      choices: [
        {
          id: 'A',
          label: '反力、M_max、δ_max 全部减半',
          expect: { RA: 0.5, RB: 0.5, Mmax: 0.5, dmax: 0.5 },
        },
        {
          id: 'B',
          label: '反力与 M_max 不变，δ_max 不变',
          expect: { RA: 1, RB: 1, Mmax: 1, dmax: 1 },
        },
        {
          id: 'C',
          label: '反力不变，M_max 减半，δ_max 减半',
          expect: { RA: 1, RB: 1, Mmax: 0.5, dmax: 0.5 },
        },
        {
          id: 'D',
          label: '反力与 M_max 不变，δ_max 减半',
          expect: { RA: 1, RB: 1, Mmax: 1, dmax: 0.5 },
        },
      ],
      answerId: 'D',
      explanation:
        '静定梁反力与弯矩仅由平衡和荷载决定，E 不影响；δ_max ∝ 1/(EI)，E 加倍时 δ_max 减半。',
      formulaRef: 'F-02 · F-04 · F-06',
      verifyHint: '把 E 调整为锁定预测时的 2 倍，其他参数保持不变。',
      isTarget: (current, baseline) =>
        sameUniformSetupExcept(current, baseline, 'E') && nearScaled(current.E, baseline.E, 2),
    },
  ],
}

export function findPredictionQuestion(id: string): PredictionQuestion | undefined {
  for (const bank of Object.values(PREDICTION_BANK)) {
    const hit = bank.find((question) => question.id === id)
    if (hit) return hit
  }
  return undefined
}

const safeRatio = (current: number, base: number): number =>
  base === 0 || !Number.isFinite(base) ? Number.NaN : current / base

/** 计算当前结果相对基准结果的关键指标变化倍数 */
export function ratiosFrom(baseline: BeamSolution, current: BeamSolution): Record<PredictionMetric, number> {
  return {
    RA: safeRatio(current.reactions.RA, baseline.reactions.RA),
    RB: safeRatio(current.reactions.RB, baseline.reactions.RB),
    Mmax: safeRatio(current.momentMax.value, baseline.momentMax.value),
    dmax: safeRatio(current.deflectionMax.value, baseline.deflectionMax.value),
  }
}

/** 单个指标是否符合预测期望 */
export function matchesExpect(actual: number, expect: PredictionExpect): boolean {
  if (!Number.isFinite(actual)) return false
  if (typeof expect === 'number') {
    return Math.abs(actual - expect) <= Math.max(Math.abs(expect) * 0.06, 1e-6)
  }
  if (expect === 'same') return Math.abs(actual - 1) <= 0.03
  if (expect === 'increase') return actual > 1.05
  return actual < 0.95
}

/** 按预测选项逐项比对实际变化倍数，全部命中才算预测正确 */
export function gradeChoice(
  choice: PredictionChoice | undefined,
  ratios: Record<PredictionMetric, number>,
): boolean {
  if (!choice) return false
  const entries = Object.entries(choice.expect) as Array<[PredictionMetric, PredictionExpect]>
  if (entries.length === 0) return false
  return entries.every(([metric, expect]) => matchesExpect(ratios[metric], expect))
}
