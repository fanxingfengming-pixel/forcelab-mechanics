/**
 * 力觉 ForceLab —— 轴向拉压求解器数据契约（内部统一 SI 单位）
 *
 * 单位约定：长度 m、截面积 m²、力 N、弹性模量 Pa、应力 Pa、应变无量纲、位移 m。
 * 符号约定：拉力为正、压力为负；轴向位移自固定端起向自由端为正。
 */

import type { FactEntry } from './beam.js'

/** 等截面直杆轴向拉压输入 */
export interface AxialInput {
  /** 杆长 L (m)，> 0 */
  L: number
  /** 截面积 A (m²)，> 0 */
  A: number
  /** 弹性模量 E (Pa)，> 0 */
  E: number
  /** 轴向力 F (N)，正值受拉、负值受压，允许为 0 */
  F: number
}

/** 输入校验状态（与梁求解器保持一致） */
export type AxialValidationStatus = 'valid' | 'invalid' | 'out_of_model_range'

/** 大应变教学提醒 */
export interface AxialWarning {
  code: 'LARGE_STRAIN'
  message: string
}

/** 平衡残差：左端固定支座反力 R_x = −F，ΣF_x = R_x + F = 0 */
export interface AxialEquilibrium {
  /** 左端固定支座反力 R_x (N) */
  reactionRx: number
  /** 轴向力残差 ΣF_x (N) */
  forceResidual: number
}

/** 曲线采样点 */
export interface AxialSample {
  /** 截面位置 x (m) */
  x: number
  /** 轴力 N(x) (N) */
  N: number
  /** 正应力 σ(x) (Pa) */
  sigma: number
  /** 正应变 ε(x) */
  epsilon: number
  /** 轴向位移 u(x) (m) */
  u: number
}

/** 轴向拉压数值解 */
export interface AxialSolution {
  /** 全杆轴力 N = F (N) */
  axialForce: number
  /** 全杆正应力 σ = F/A (Pa) */
  stress: number
  /** 全杆正应变 ε = σ/E */
  strain: number
  /** 轴向总变形 ΔL (m)，伸长正、缩短负 */
  elongation: number
  /** 抗拉压刚度 EA (N) */
  stiffnessEA: number
  /** 平衡校核 */
  equilibrium: AxialEquilibrium
  /** 采样曲线 */
  samples: AxialSample[]
  /** 只读事实表（A-01 … A-05，factId 唯一） */
  facts: readonly FactEntry[]
}

/** 求解器输出契约 */
export interface AxialResult {
  status: AxialValidationStatus
  errors: readonly string[]
  warnings: readonly AxialWarning[]
  solution: AxialSolution | null
}

/** 任意截面读数 */
export interface AxialSectionValues {
  x: number
  N: number
  sigma: number
  epsilon: number
  u: number
}
