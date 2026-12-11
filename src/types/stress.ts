/**
 * 力觉 ForceLab —— M5 应力与强度数据契约（强类型，内部统一 SI 单位）
 *
 * 模型：矩形截面直杆在轴力 N 与弯矩 M 共同作用下的截面正应力叠加。
 * 单位约定：长度 m、力 N、弯矩 N·m、应力 Pa（界面展示 MPa）、
 *          截面高度方向坐标 y 从形心轴起算、向下为正。
 */

import type { FactEntry } from './beam.js'

/** M5 输入参数（矩形截面 b×h，拉弯组合正应力） */
export interface StressInput {
  /** 截面宽度 b (m)，> 0（界面常用 mm 输入） */
  b: number
  /** 截面高度 h (m)，> 0（界面常用 mm 输入） */
  h: number
  /** 轴向力 N (N)，受拉为正、受压为负，允许为 0 */
  N: number
  /** 弯矩 M (N·m)，正弯矩使截面下边缘受拉、上边缘受压，允许为 0 */
  M: number
  /** 教学参考许用应力 [σ] (Pa)，> 0（界面常用 MPa 输入） */
  sigmaAllow: number
}

export type StressValidationStatus = 'valid' | 'invalid'

export interface StressWarning {
  code: 'STRENGTH_EXCEEDED' | 'NEUTRAL_AXIS_OUTSIDE'
  message: string
}

/** 截面高度方向的应力采样点（同一 y 上三条曲线共用） */
export interface StressSample {
  /** 距形心轴的竖向坐标 y (m)，向下为正；上边缘 −h/2、下边缘 +h/2 */
  y: number
  /** 轴向分应力 σ_N (Pa)，沿高度均布 */
  sigmaN: number
  /** 弯曲分应力 σ_M(y) = M·y / Iz (Pa)，沿高度线性分布 */
  sigmaM: number
  /** 叠加总应力 σ(y) = σ_N + σ_M(y) (Pa) */
  sigmaTotal: number
}

export interface StressSolution {
  /** 截面积 A = b·h (m²) */
  area: number
  /** 截面对形心主轴的惯性矩 Iz = b·h³/12 (m⁴) */
  momentOfInertia: number
  /** 抗弯截面系数 Wz = b·h²/6 (m³) */
  sectionModulus: number
  /** 轴向正应力 σ_N = N / A (Pa) */
  sigmaN: number
  /** 弯曲最大正应力幅值 σ_M = M / Wz (Pa)，恒为非负 */
  sigmaM: number
  /** 上边缘正应力 σ_top = σ_N − σ_M (Pa) */
  sigmaTop: number
  /** 下边缘正应力 σ_bot = σ_N + σ_M (Pa) */
  sigmaBot: number
  /** 截面最大绝对正应力 σ_abs_max = max(|σ_top|, |σ_bot|) (Pa) */
  sigmaAbsMax: number
  /** 教学参考应力利用率 η = σ_abs_max / [σ] */
  utilization: number
  /** 中性轴偏移 y_0 = −σ_N·Iz / M (m，向下为正)；M = 0 时为 null */
  neutralAxisOffset: number | null
  /** 中性轴是否位于截面内（|y_0| ≤ h/2）；M = 0 时为 null */
  neutralAxisInside: boolean | null
  /** 教学强度比较状态 */
  strengthState: 'within' | 'exceeded'
  /** 截面高度方向应力分布采样（上边缘 → 下边缘） */
  samples: StressSample[]
  /** 只读事实表（factId 唯一，S-01 起编号） */
  facts: readonly FactEntry[]
}

export interface StressResult {
  status: StressValidationStatus
  errors: readonly string[]
  warnings: readonly StressWarning[]
  solution: StressSolution | null
}
