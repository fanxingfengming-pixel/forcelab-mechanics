import type { FactEntry } from '../types/beam.js'
import type {
  StressInput,
  StressResult,
  StressSample,
  StressSolution,
  StressWarning,
} from '../types/stress.js'

/** 截面高度方向应力采样段数（上下边缘共 SAMPLE_SEGMENTS + 1 个采样点） */
const SAMPLE_SEGMENTS = 40

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function collectErrors(input: StressInput): string[] {
  const errors: string[] = []
  if (!isFiniteNumber(input.b) || input.b <= 0) errors.push('截面宽度 b 必须为有限正数 (m)。')
  if (!isFiniteNumber(input.h) || input.h <= 0) errors.push('截面高度 h 必须为有限正数 (m)。')
  if (!isFiniteNumber(input.N)) errors.push('轴向力 N 必须为有限数值 (N，拉正压负)。')
  if (!isFiniteNumber(input.M)) errors.push('弯矩 M 必须为有限数值 (N·m)。')
  if (!isFiniteNumber(input.sigmaAllow) || input.sigmaAllow <= 0) {
    errors.push('教学参考许用应力 [σ] 必须为有限正数 (Pa)。')
  }
  return errors
}

function fact(factId: string, statement: string, value: number, unit: string): FactEntry {
  return { factId, statement, value, unit }
}

function buildSamples(input: StressInput, sigmaN: number, momentOfInertia: number): StressSample[] {
  const { M } = input
  return Array.from({ length: SAMPLE_SEGMENTS + 1 }, (_, index) => {
    const y = -input.h / 2 + (input.h * index) / SAMPLE_SEGMENTS
    const sigmaM = (M * y) / momentOfInertia
    return { y, sigmaN, sigmaM, sigmaTotal: sigmaN + sigmaM }
  })
}

/**
 * 矩形截面直杆在轴力 N 与弯矩 M 共同作用下的截面正应力解；
 * 内部统一 SI 单位。y 轴从形心轴起算、向下为正，
 * 弯曲分应力 σ_M(y) = M·y / Iz：正弯矩使下边缘受拉、上边缘受压。
 */
export function solveStress(input: StressInput): StressResult {
  const errors = collectErrors(input)
  if (errors.length > 0) return { status: 'invalid', errors, warnings: [], solution: null }

  const { b, h, N, M, sigmaAllow } = input
  const area = b * h
  const momentOfInertia = (b * h ** 3) / 12
  const sectionModulus = (b * h ** 2) / 6
  const sigmaN = N / area
  const sigmaM = M / sectionModulus
  const sigmaTop = sigmaN - sigmaM
  const sigmaBot = sigmaN + sigmaM
  const sigmaAbsMax = Math.max(Math.abs(sigmaTop), Math.abs(sigmaBot))
  const utilization = sigmaAbsMax / sigmaAllow
  const strengthState = utilization <= 1 ? 'within' : 'exceeded'

  // 中性轴：σ(y) = σ_N + M·y / Iz = 0 → y_0 = −σ_N·Iz / M（向下为正）
  const neutralAxisOffset = M === 0 ? null : (-sigmaN * momentOfInertia) / M
  const neutralAxisInside =
    neutralAxisOffset === null ? null : Math.abs(neutralAxisOffset) <= h / 2

  const solution: StressSolution = {
    area,
    momentOfInertia,
    sectionModulus,
    sigmaN,
    sigmaM,
    sigmaTop,
    sigmaBot,
    sigmaAbsMax,
    utilization,
    neutralAxisOffset,
    neutralAxisInside,
    strengthState,
    samples: buildSamples(input, sigmaN, momentOfInertia),
    facts: [
      fact('S-01', '截面积 A = b·h', area, 'm²'),
      fact('S-02', '截面惯性矩 Iz = b·h³ / 12', momentOfInertia, 'm⁴'),
      fact('S-03', '抗弯截面系数 Wz = b·h² / 6', sectionModulus, 'm³'),
      fact('S-04', '轴向正应力 σ_N = N / A（拉正压负）', sigmaN, 'MPa'),
      fact('S-05', '弯曲最大正应力幅值 σ_M = M / Wz', sigmaM, 'MPa'),
      fact('S-06', '上边缘正应力 σ_top = σ_N − σ_M', sigmaTop, 'MPa'),
      fact('S-07', '下边缘正应力 σ_bot = σ_N + σ_M', sigmaBot, 'MPa'),
      fact('S-08', '截面最大绝对正应力 σ_abs_max = max(|σ_top|, |σ_bot|)', sigmaAbsMax, 'MPa'),
      fact('S-09', '应力利用率 η = σ_abs_max / [σ]（教学参考）', utilization, '-'),
    ] satisfies FactEntry[],
  }

  const warnings: StressWarning[] = []
  if (strengthState === 'exceeded') {
    warnings.push({
      code: 'STRENGTH_EXCEEDED',
      message:
        `σ_abs_max = ${fixedMPa(sigmaAbsMax)} 已超过教学参考许用应力 [σ] = ${fixedMPa(sigmaAllow)}（利用率 η = ${utilization.toFixed(3)} > 1.0）：` +
        '教学上需增大截面或减小荷载。该比较仅作教学参考，不构成工程规范验算或合格证。',
    })
  }
  if (neutralAxisOffset !== null && !neutralAxisInside) {
    warnings.push({
      code: 'NEUTRAL_AXIS_OUTSIDE',
      message:
        `当前轴拉（压）与弯矩组合下中性轴偏移 y_0 = ${neutralAxisOffset >= 0 ? '+' : ''}${(neutralAxisOffset * 1e3).toFixed(2)} mm（形心轴向下为正），` +
        '|y_0| > h/2，中性轴位于截面之外：全截面处于同号应力状态。',
    })
  }

  return { status: 'valid', errors: [], warnings, solution }
}

function fixedMPa(pascal: number): string {
  return `${(pascal / 1e6).toFixed(3)} MPa`
}
