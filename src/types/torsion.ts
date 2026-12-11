/**
 * 力觉 ForceLab —— 圆轴扭转求解器数据契约（内部统一 SI 单位）
 *
 * 单位约定：长度 m、直径 m、扭矩 N·m、剪切模量 Pa、切应力 Pa、
 *          极惯性矩 m⁴、抗扭截面系数 m³、扭转角 rad、单位长度扭转角 rad/m。
 * 符号约定：扭矩 T > 0 为正向（逆时针）扭转；切应力 τ 与扭转角 φ 同号。
 */

import type { FactEntry } from './beam.js'

/** 等截面实心圆轴扭转输入 */
export interface TorsionInput {
  /** 轴长 L (m)，> 0 */
  L: number
  /** 圆轴直径 d (m)，> 0 */
  d: number
  /** 剪切弹性模量 G (Pa)，> 0 */
  G: number
  /** 外加扭矩 T (N·m)，正值正向扭转、负值反向，允许为 0 */
  T: number
}

/** 输入校验状态（与梁、轴向求解器保持一致） */
export type TorsionValidationStatus = 'valid' | 'invalid' | 'out_of_model_range'

/** 大剪应变教学提醒 */
export interface TorsionWarning {
  code: 'LARGE_SHEAR_STRAIN'
  message: string
}

/** 平衡残差：左端固定端反扭矩 T_wall = −T，ΣT = T_wall + T = 0 */
export interface TorsionEquilibrium {
  /** 左端固定端反扭矩 (N·m) */
  wallTorque: number
  /** 扭矩残差 ΣT (N·m) */
  momentResidual: number
}

/** 曲线采样点 */
export interface TorsionSample {
  /** 截面位置 x (m) */
  x: number
  /** 扭矩 T(x) (N·m，全轴常值) */
  torque: number
  /** 截面扭转角 φ(x) (rad) */
  twist: number
  /** 截面最大切应力 τ_max(x) (Pa，全轴常值) */
  tauMax: number
}

/** 圆轴扭转数值解 */
export interface TorsionSolution {
  /** 极惯性矩 Jp = π·d⁴/32 (m⁴) */
  polarMoment: number
  /** 抗扭截面系数 Wt = π·d³/16 (m³) */
  sectionModulus: number
  /** 最大切应力 τ_max = T/Wt (Pa) */
  maxShearStress: number
  /** 最大切应变 γ_max = τ_max/G */
  maxShearStrain: number
  /** 自由端总扭转角 φ = T·L/(G·Jp) (rad) */
  twistAngle: number
  /** 自由端总扭转角 (°) */
  twistAngleDeg: number
  /** 单位长度扭转角 θ = T/(G·Jp) (rad/m) */
  twistRate: number
  /** 抗扭刚度 G·Jp (N·m²) */
  torsionalRigidity: number
  /** 平衡校核 */
  equilibrium: TorsionEquilibrium
  /** 采样曲线 */
  samples: TorsionSample[]
  /** 只读事实表（T-01 … T-06，factId 唯一） */
  facts: readonly FactEntry[]
}

/** 求解器输出契约 */
export interface TorsionResult {
  status: TorsionValidationStatus
  errors: readonly string[]
  warnings: readonly TorsionWarning[]
  solution: TorsionSolution | null
}

/** 任意截面读数 */
export interface TorsionSectionValues {
  x: number
  torque: number
  twist: number
  twistDeg: number
  tauMax: number
}
