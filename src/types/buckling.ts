import type { FactEntry } from './beam.js'

export type BucklingSupportType = 'pinned_pinned' | 'fixed_free' | 'fixed_pinned' | 'fixed_fixed'

export interface BucklingInput {
  /** 杆长 L (m)，> 0 */
  L: number
  /** 实心圆截面直径 d (m)，> 0 */
  d: number
  /** 弹性模量 E (Pa)，> 0 */
  E: number
  /** 轴向压力 P (N)，>= 0 */
  P: number
  supportType: BucklingSupportType
}

export type BucklingValidationStatus = 'valid' | 'invalid' | 'out_of_model_range'

export interface BucklingWarning {
  code: 'SLENDERNESS_BELOW_EULER_LIMIT'
  message: string
}

export interface BucklingModeSample {
  /** 自固定端或底端起算的轴向坐标 x (m) */
  x: number
  /** 归一化侧向位移，最大绝对值为 1 */
  normalizedDisplacement: number
}

export interface EulerCurveSample {
  slenderness: number
  criticalStress: number
}

export interface BucklingOperatingPoint {
  slenderness: number
  criticalStress: number
  actualStress: number
}

export interface BucklingSolution {
  area: number
  momentOfInertia: number
  radiusOfGyration: number
  effectiveLengthFactor: number
  effectiveLength: number
  slenderness: number
  criticalLoad: number
  criticalStress: number
  actualStress: number
  /** P = 0 时为 Infinity */
  safetyFactor: number
  stability: 'stable' | 'critical_exceeded'
  modeSamples: BucklingModeSample[]
  eulerCurve: EulerCurveSample[]
  operatingPoint: BucklingOperatingPoint
  facts: readonly FactEntry[]
}

export interface BucklingResult {
  status: BucklingValidationStatus
  errors: readonly string[]
  warnings: readonly BucklingWarning[]
  solution: BucklingSolution | null
}
