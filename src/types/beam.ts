/**
 * 力觉 ForceLab —— 梁求解器数据契约（强类型，内部统一 SI 单位）
 *
 * 单位约定：长度 m、力 N、弯矩 N·m、均布荷载 N/m、弹性模量 Pa、
 *          惯性矩 m⁴、挠度 m（向下为正）。
 */

/** 荷载工况类型：跨内集中力 / 全跨均布荷载 */
export type LoadType = 'point_load' | 'uniform_load'

/** 梁输入参数（Euler–Bernoulli 静定简支梁：左端固定铰支座，右端滚动支座） */
export interface BeamInput {
  loadType: LoadType
  /** 跨长 L (m)，> 0 */
  L: number
  /** 弹性模量 E (Pa)，> 0 */
  E: number
  /** 截面惯性矩 I (m⁴)，> 0 */
  I: number
  /** 跨内集中力 P (N)，>= 0（loadType = 'point_load' 时必填） */
  P?: number
  /** 集中力作用位置 a (m)，0 < a < L（loadType = 'point_load' 时必填） */
  a?: number
  /** 全跨均布荷载 q (N/m)，>= 0（loadType = 'uniform_load' 时必填） */
  q?: number
}

/** 输入校验状态 */
export type ValidationStatus =
  | 'valid'
  | 'invalid'
  | 'out_of_model_range'

/** 大变形适用性警告（教学提醒） */
export interface ApplicabilityWarning {
  code: 'LARGE_DEFLECTION'
  message: string
}

/** 剪力跳跃（集中力作用截面处的左右极限） */
export interface ShearJump {
  /** 作用位置 x = a (m) */
  x: number
  /** 左极限剪力 V_left (N) */
  left: number
  /** 右极限剪力 V_right (N) */
  right: number
}

/** 极值点（位置 + 数值） */
export interface Extreme {
  x: number
  value: number
}

/** 关键点（供界面标注） */
export interface KeyPoint {
  label: string
  x: number
  value: number
  unit: string
}

/** 曲线采样点（同一 x 可出现两次，用于表达集中力处的剪力垂直阶跃） */
export interface CurveSample {
  x: number
  /** 剪力 (N) */
  V: number
  /** 弯矩 (N·m) */
  M: number
  /** 挠度，向下为正 (m) */
  delta: number
}

/** 平衡残差校核 */
export interface EquilibriumCheck {
  /** 总竖向力残差 ΣF_y (N) */
  forceResidual: number
  /** 对左端支座的总力矩残差 ΣM_A (N·m) */
  momentResidual: number
}

/** 只读事实表条目（供后续 AI 安全引用，禁止改写） */
export interface FactEntry {
  /** 唯一事实编号 */
  factId: string
  /** 事实陈述 */
  statement: string
  value: number
  unit: string
}

/** 求解数值解（仅当输入可计算时存在） */
export interface BeamSolution {
  /** 支座反力 (N) */
  reactions: { RA: number; RB: number }
  /** 集中力处剪力跳跃；uniform_load 工况为 null */
  shearJump: ShearJump | null
  /** 跨内最大弯矩 (N·m) 及其位置 (m) */
  momentMax: Extreme
  /** 最大挠度（向下为正，m）及其位置 (m) */
  deflectionMax: Extreme
  /** 挠跨比 δ_max / L */
  deflectionRatio: number
  /** 关键点与极值 */
  keyPoints: KeyPoint[]
  /** 平衡残差 */
  equilibrium: EquilibriumCheck
  /** 绘图曲线采样点 */
  samples: CurveSample[]
  /** 只读事实表（factId 唯一） */
  facts: readonly FactEntry[]
}

/** 指定截面处的内力与变形（集中力作用截面处左右极限不同） */
export interface SectionValues {
  /** 截面位置 (m) */
  x: number
  /** 剪力 (N)，作用截面取右极限 */
  V: number
  /** 剪力左极限 V(x⁻) (N) */
  VLeft: number
  /** 剪力右极限 V(x⁺) (N) */
  VRight: number
  /** 弯矩 (N·m) */
  M: number
  /** 挠度，向下为正 (m) */
  delta: number
}

/** 求解器输出契约 */
export interface BeamResult {
  status: ValidationStatus
  /** 校验错误提示（status 为 invalid / out_of_model_range 时非空） */
  errors: readonly string[]
  /** 适用性警告 */
  warnings: readonly ApplicabilityWarning[]
  /** 数值解；输入被拒绝计算时为 null */
  solution: BeamSolution | null
}
