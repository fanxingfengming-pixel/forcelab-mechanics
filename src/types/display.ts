/** 界面展示单位偏好（不影响求解器内部 SI 单位） */
export type ForceUnit = 'kN' | 'N'
export type LineLoadUnit = 'kN/m' | 'N/m'
export type ModulusUnit = 'GPa' | 'MPa'
export type InertiaUnit = 'cm4' | 'm4'
export type AreaUnit = 'mm2' | 'cm2'
/** 扭矩展示单位（M3 圆轴扭转） */
export type TorqueUnit = 'kN·m' | 'N·m'

export interface DisplayUnits {
  force: ForceUnit
  load: LineLoadUnit
  modulus: ModulusUnit
  inertia: InertiaUnit
  /** 轴向拉压截面积展示单位 */
  area: AreaUnit
  /** 圆轴扭转扭矩展示单位 */
  torque: TorqueUnit
}

export const DEFAULT_UNITS: DisplayUnits = {
  force: 'kN',
  load: 'kN/m',
  modulus: 'GPa',
  inertia: 'cm4',
  area: 'mm2',
  torque: 'kN·m',
}
