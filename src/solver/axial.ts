/**
 * 力觉 ForceLab —— 轴向拉压确定性求解器（纯函数，零第三方依赖）
 *
 * 模型：等截面直杆，左端固定、右端受单轴力 F，线弹性小变形。
 * 符号约定：拉力 F > 0、压力 F < 0；σ 拉为正、压为负；u 自固定端起向自由端为正。
 * 单位：内部统一 SI（m / m² / N / Pa）。
 */

import type { FactEntry } from '../types/beam.js'
import type {
  AxialInput,
  AxialResult,
  AxialSample,
  AxialSectionValues,
  AxialSolution,
  AxialValidationStatus,
  AxialWarning,
} from '../types/axial.js'

/** 大应变教学提醒阈值：|ε| > 0.2%（教学提示，非工程规范判据） */
export const LARGE_STRAIN_LIMIT = 0.002

const SAMPLE_SEGMENTS = 120

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function collectErrors(input: AxialInput): string[] {
  const errors: string[] = []
  if (!isFiniteNumber(input.L) || input.L <= 0) errors.push('杆长 L 必须为有限正数 (m)。')
  if (!isFiniteNumber(input.A) || input.A <= 0) errors.push('截面积 A 必须为有限正数 (m²)。')
  if (!isFiniteNumber(input.E) || input.E <= 0) errors.push('弹性模量 E 必须为有限正数 (Pa)。')
  if (!isFiniteNumber(input.F)) errors.push('轴向力 F 必须为有限数值 (N)。')
  return errors
}

function fact(factId: string, statement: string, value: number, unit: string): FactEntry {
  return { factId, statement, value, unit }
}

function axialAt(N: number, sigma: number, epsilon: number, x: number): AxialSample {
  return {
    x,
    N,
    sigma,
    epsilon,
    u: epsilon * x,
  }
}

/**
 * 求解等截面直杆轴向拉压。
 *
 * 返回契约与梁求解器一致：
 * - invalid            ：L/A/E/F 非法（非正、NaN），拒绝计算，solution = null；
 * - out_of_model_range ：|ε| > 0.2%，仍返回数值解并附大应变教学提醒；
 * - valid              ：正常结果。
 */
export function solveAxial(input: AxialInput): AxialResult {
  const errors = collectErrors(input)
  if (errors.length > 0) {
    return { status: 'invalid', errors, warnings: [], solution: null }
  }

  const { L, A, E, F } = input
  const EA = E * A
  const N = F
  const sigma = F / A
  const epsilon = F / EA
  const elongation = epsilon * L

  const samples: AxialSample[] = []
  for (let i = 0; i <= SAMPLE_SEGMENTS; i += 1) {
    const x = (L * i) / SAMPLE_SEGMENTS
    samples.push(axialAt(N, sigma, epsilon, x))
  }

  const facts: FactEntry[] = [
    fact('A-01', '轴力 N = F（全杆常值，拉正压负）', N, 'N'),
    fact('A-02', '正应力 σ = F / A（拉为正、压为负）', sigma, 'MPa'),
    fact('A-03', '正应变 ε = σ / E = F / (E·A)', epsilon, 'με'),
    fact('A-04', '轴向总变形 ΔL = F·L / (E·A)（伸长正、缩短负）', elongation, 'm'),
    fact('A-05', '抗拉压刚度 EA = E·A', EA, 'MN'),
  ]

  const solution: AxialSolution = {
    axialForce: N,
    stress: sigma,
    strain: epsilon,
    elongation,
    stiffnessEA: EA,
    equilibrium: {
      reactionRx: -F,
      forceResidual: -F + F,
    },
    samples,
    facts,
  }

  const warnings: AxialWarning[] = []
  const rangeErrors: string[] = []
  let status: AxialValidationStatus = 'valid'
  if (Math.abs(epsilon) > LARGE_STRAIN_LIMIT) {
    status = 'out_of_model_range'
    rangeErrors.push(
      `|ε| = ${(Math.abs(epsilon) * 100).toFixed(3)}% 超过教学提示阈值 0.200%，` +
        '可能进入非线弹性阶段（教学提示阈值，非工程规范判据）。',
    )
    warnings.push({
      code: 'LARGE_STRAIN',
      message:
        `大应变教学提醒：|ε| = ${(Math.abs(epsilon) * 1e6).toFixed(1)} με > 0.2%，` +
        '线弹性小变形结果仅供定性对比，实际结构需按更精细材料模型复核。',
    })
  }

  return { status, errors: rangeErrors, warnings, solution }
}

/** 求指定截面 x 处的 N / σ / ε / u（x 自动钳制到 [0, L]） */
export function evaluateAxialAt(input: AxialInput, x: number): AxialSectionValues | null {
  if (collectErrors(input).length > 0) return null
  const { L, A, E, F } = input
  const xc = Math.min(Math.max(x, 0), L)
  const sigma = F / A
  const epsilon = F / (E * A)
  return {
    x: xc,
    N: F,
    sigma,
    epsilon,
    u: epsilon * xc,
  }
}
