import type { FactEntry } from '../types/beam.js'
import type {
  BucklingInput,
  BucklingModeSample,
  BucklingResult,
  BucklingSolution,
  BucklingSupportType,
  EulerCurveSample,
} from '../types/buckling.js'

export const EULER_SLENDERNESS_LIMIT = 100
export const BUCKLING_LENGTH_FACTORS: Readonly<Record<BucklingSupportType, number>> = {
  pinned_pinned: 1,
  fixed_free: 2,
  fixed_pinned: 0.7,
  fixed_fixed: 0.5,
}

export function isBucklingSupportType(value: unknown): value is BucklingSupportType {
  return (
    typeof value === 'string' && Object.prototype.hasOwnProperty.call(BUCKLING_LENGTH_FACTORS, value)
  )
}

const SAMPLE_SEGMENTS = 120
const EULER_CURVE_POINTS = 160
const FIXED_PINNED_BETA = 4.493409457909064

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function collectErrors(input: BucklingInput): string[] {
  const errors: string[] = []
  if (!isFiniteNumber(input.L) || input.L <= 0) errors.push('杆长 L 必须为有限正数 (m)。')
  if (!isFiniteNumber(input.d) || input.d <= 0) errors.push('圆截面直径 d 必须为有限正数 (m)。')
  if (!isFiniteNumber(input.E) || input.E <= 0) errors.push('弹性模量 E 必须为有限正数 (Pa)。')
  if (!isFiniteNumber(input.P) || input.P < 0) errors.push('轴向压力 P 必须为有限非负数 (N)。')
  if (!isBucklingSupportType(input.supportType)) errors.push('端部约束类型不受支持。')
  return errors
}

function modeDisplacement(supportType: BucklingSupportType, xi: number): number {
  switch (supportType) {
    case 'pinned_pinned':
      return Math.sin(Math.PI * xi)
    case 'fixed_free':
      return 1 - Math.cos((Math.PI * xi) / 2)
    case 'fixed_fixed':
      return (1 - Math.cos(2 * Math.PI * xi)) / 2
    case 'fixed_pinned': {
      const kx = FIXED_PINNED_BETA * xi
      return Math.sin(kx) - FIXED_PINNED_BETA * Math.cos(kx) - kx + FIXED_PINNED_BETA
    }
  }
}

function buildModeSamples(input: BucklingInput): BucklingModeSample[] {
  const raw = Array.from({ length: SAMPLE_SEGMENTS + 1 }, (_, index) => {
    const xi = index / SAMPLE_SEGMENTS
    return { x: input.L * xi, displacement: modeDisplacement(input.supportType, xi) }
  })
  const scale = Math.max(...raw.map((point) => Math.abs(point.displacement))) || 1
  return raw.map((point) => ({
    x: point.x,
    normalizedDisplacement: point.displacement / scale,
  }))
}

function buildEulerCurve(E: number, currentSlenderness: number): EulerCurveSample[] {
  const minSlenderness = 20
  const maxSlenderness = Math.max(400, currentSlenderness * 1.15)
  return Array.from({ length: EULER_CURVE_POINTS + 1 }, (_, index) => {
    const slenderness = minSlenderness + ((maxSlenderness - minSlenderness) * index) / EULER_CURVE_POINTS
    return { slenderness, criticalStress: (Math.PI ** 2 * E) / slenderness ** 2 }
  })
}

function fact(factId: string, statement: string, value: number, unit: string): FactEntry {
  return { factId, statement, value, unit }
}

/** 理想轴心受压等截面实心圆杆的欧拉稳定解；内部统一 SI 单位。 */
export function solveBuckling(input: BucklingInput): BucklingResult {
  const errors = collectErrors(input)
  if (errors.length > 0) return { status: 'invalid', errors, warnings: [], solution: null }

  const { L, d, E, P, supportType } = input
  const area = (Math.PI * d ** 2) / 4
  const momentOfInertia = (Math.PI * d ** 4) / 64
  const radiusOfGyration = Math.sqrt(momentOfInertia / area)
  const effectiveLengthFactor = BUCKLING_LENGTH_FACTORS[supportType]
  const effectiveLength = effectiveLengthFactor * L
  const slenderness = effectiveLength / radiusOfGyration
  const criticalLoad = (Math.PI ** 2 * E * momentOfInertia) / effectiveLength ** 2
  const criticalStress = criticalLoad / area
  const actualStress = P / area
  const safetyFactor = P === 0 ? Number.POSITIVE_INFINITY : criticalLoad / P
  const stability = P < criticalLoad ? 'stable' : 'critical_exceeded'

  const solution: BucklingSolution = {
    area,
    momentOfInertia,
    radiusOfGyration,
    effectiveLengthFactor,
    effectiveLength,
    slenderness,
    criticalLoad,
    criticalStress,
    actualStress,
    safetyFactor,
    stability,
    modeSamples: buildModeSamples(input),
    eulerCurve: buildEulerCurve(E, slenderness),
    operatingPoint: { slenderness, criticalStress, actualStress },
    facts: [
      fact('K-01', '截面积 A = π·d² / 4', area, 'm²'),
      fact('K-02', '截面惯性矩 I = π·d⁴ / 64', momentOfInertia, 'm⁴'),
      fact('K-03', '计算长度 l_e = μ·L', effectiveLength, 'm'),
      fact('K-04', '柔度 λ = l_e / i，其中 i = d / 4', slenderness, '-'),
      fact('K-05', '欧拉临界力 P_cr = π²·E·I / l_e²', criticalLoad, 'N'),
      fact('K-06', '欧拉临界应力 σ_cr = π²·E / λ²', criticalStress, 'MPa'),
      fact('K-07', '当前名义压应力 σ = P / A', actualStress, 'MPa'),
    ] satisfies FactEntry[],
  }

  if (slenderness < EULER_SLENDERNESS_LIMIT) {
    const message =
      `柔度 λ = ${slenderness.toFixed(3)} < 100，不属于细长压杆，欧拉公式可能高估临界力` +
      '（教学适用性提示，不构成工程规范验算）。'
    return {
      status: 'out_of_model_range',
      errors: [message],
      warnings: [{ code: 'SLENDERNESS_BELOW_EULER_LIMIT', message }],
      solution,
    }
  }

  return { status: 'valid', errors: [], warnings: [], solution }
}
