/**
 * 力觉 ForceLab —— 圆轴扭转确定性求解器（纯函数，零第三方依赖）
 *
 * 模型：等截面实心圆轴，左端固定、右端受纯扭矩 T，线弹性小变形。
 * 符号约定：T > 0 为正向（逆时针）扭转；切应力 τ 与扭转角 φ 与 T 同号。
 * 单位：内部统一 SI（m / N·m / Pa / m⁴ / rad）。
 */

import type { FactEntry } from '../types/beam.js'
import type {
  TorsionInput,
  TorsionResult,
  TorsionSample,
  TorsionSectionValues,
  TorsionSolution,
  TorsionValidationStatus,
  TorsionWarning,
} from '../types/torsion.js'

/** 大剪应变教学提醒阈值：|γ| > 0.2%（教学提示，非工程规范判据） */
export const LARGE_SHEAR_STRAIN_LIMIT = 0.002

const SAMPLE_SEGMENTS = 120
const RAD_TO_DEG = 180 / Math.PI

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function collectErrors(input: TorsionInput): string[] {
  const errors: string[] = []
  if (!isFiniteNumber(input.L) || input.L <= 0) errors.push('轴长 L 必须为有限正数 (m)。')
  if (!isFiniteNumber(input.d) || input.d <= 0) errors.push('圆轴直径 d 必须为有限正数 (m)。')
  if (!isFiniteNumber(input.G) || input.G <= 0) errors.push('剪切弹性模量 G 必须为有限正数 (Pa)。')
  if (!isFiniteNumber(input.T)) errors.push('外加扭矩 T 必须为有限数值 (N·m)。')
  return errors
}

function fact(factId: string, statement: string, value: number, unit: string): FactEntry {
  return { factId, statement, value, unit }
}

/**
 * 求解等截面实心圆轴扭转。
 *
 * 返回契约与梁 / 轴向求解器一致：
 * - invalid            ：L/d/G/T 非法（非正、NaN），拒绝计算，solution = null；
 * - out_of_model_range ：|γ_max| > 0.2%，仍返回数值解并附大剪应变教学提醒；
 * - valid              ：正常结果。
 */
export function solveTorsion(input: TorsionInput): TorsionResult {
  const errors = collectErrors(input)
  if (errors.length > 0) {
    return { status: 'invalid', errors, warnings: [], solution: null }
  }

  const { L, d, G, T } = input
  const polarMoment = (Math.PI * d ** 4) / 32
  const sectionModulus = (Math.PI * d ** 3) / 16
  const maxShearStress = T / sectionModulus
  const maxShearStrain = maxShearStress / G
  const torsionalRigidity = G * polarMoment
  const twistRate = T / torsionalRigidity
  const twistAngle = twistRate * L
  const twistAngleDeg = twistAngle * RAD_TO_DEG

  const samples: TorsionSample[] = []
  for (let i = 0; i <= SAMPLE_SEGMENTS; i += 1) {
    const x = (L * i) / SAMPLE_SEGMENTS
    samples.push({ x, torque: T, twist: twistRate * x, tauMax: maxShearStress })
  }

  const facts: FactEntry[] = [
    fact('T-01', '极惯性矩 Jp = π·d⁴ / 32', polarMoment, 'm⁴'),
    fact('T-02', '抗扭截面系数 Wt = π·d³ / 16', sectionModulus, 'm³'),
    fact('T-03', '最大切应力 τ_max = T / Wt（外表面 ρ = d/2）', maxShearStress, 'MPa'),
    fact('T-04', '自由端总扭转角 φ = T·L / (G·Jp)', twistAngle, 'rad'),
    fact('T-05', '单位长度扭转角 θ = T / (G·Jp)', twistRate, 'rad/m'),
    fact('T-06', '抗扭刚度 G·Jp', torsionalRigidity, 'N·m²'),
  ]

  const solution: TorsionSolution = {
    polarMoment,
    sectionModulus,
    maxShearStress,
    maxShearStrain,
    twistAngle,
    twistAngleDeg,
    twistRate,
    torsionalRigidity,
    equilibrium: {
      wallTorque: -T,
      momentResidual: -T + T,
    },
    samples,
    facts,
  }

  const warnings: TorsionWarning[] = []
  const rangeErrors: string[] = []
  let status: TorsionValidationStatus = 'valid'
  if (Math.abs(maxShearStrain) > LARGE_SHEAR_STRAIN_LIMIT) {
    status = 'out_of_model_range'
    rangeErrors.push(
      `|γ_max| = ${(Math.abs(maxShearStrain) * 100).toFixed(3)}% 超过教学提示阈值 0.200%，` +
        '可能进入非线性阶段（教学提示阈值，非工程规范判据）。',
    )
    warnings.push({
      code: 'LARGE_SHEAR_STRAIN',
      message:
        `大剪应变教学提醒：|γ_max| = ${(Math.abs(maxShearStrain) * 100).toFixed(3)}% > 0.2%，` +
        '线弹性小变形结果仅供定性对比，实际结构需按更精细材料模型复核。',
    })
  }

  return { status, errors: rangeErrors, warnings, solution }
}

/** 求指定截面 x 处的 T / φ / τ_max（x 自动钳制到 [0, L]） */
export function evaluateTorsionAt(input: TorsionInput, x: number): TorsionSectionValues | null {
  if (collectErrors(input).length > 0) return null
  const { L, d, G, T } = input
  const xc = Math.min(Math.max(x, 0), L)
  const polarMoment = (Math.PI * d ** 4) / 32
  const sectionModulus = (Math.PI * d ** 3) / 16
  const twistRate = T / (G * polarMoment)
  const twist = twistRate * xc
  return {
    x: xc,
    torque: T,
    twist,
    twistDeg: twist * RAD_TO_DEG,
    tauMax: T / sectionModulus,
  }
}
