/**
 * 力觉 ForceLab —— 界面数值格式化
 *
 * 统一输出固定小数位，配合 `tabular-nums` 保证拖动时数字不抖动；
 * 同时消除浮点噪声产生的 "-0.000"。
 */

/** 固定小数位；非有限值返回占位符 */
export function fixed(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return '—'
  const rounded = Number(value.toFixed(digits))
  return (rounded === 0 ? 0 : rounded).toFixed(digits)
}

/** 力：kN */
export const fmtForce = (newton: number, digits = 3): string => `${fixed(newton / 1e3, digits)} kN`

/** 弯矩：kN·m */
export const fmtMoment = (newtonMeter: number, digits = 3): string =>
  `${fixed(newtonMeter / 1e3, digits)} kN·m`

/** 挠度：mm */
export const fmtDeflection = (meter: number, digits = 3): string =>
  `${fixed(meter * 1e3, digits)} mm`

/** 长度：m */
export const fmtLength = (meter: number, digits = 3): string => `${fixed(meter, digits)} m`

/** 挠跨比：% */
export const fmtRatio = (ratio: number): string => `${fixed(ratio * 100, 3)} %`

/** 正应力：MPa */
export const fmtStress = (pascal: number, digits = 3): string => `${fixed(pascal / 1e6, digits)} MPa`

/** 正应变：με */
export const fmtStrain = (strain: number, digits = 3): string => `${fixed(strain * 1e6, digits)} με`

/** 轴向变形：mm */
export const fmtElongation = (meter: number, digits = 3): string => `${fixed(meter * 1e3, digits)} mm`

/** 截面积：mm² */
export const fmtArea = (squareMeter: number, digits = 1): string =>
  `${fixed(squareMeter * 1e6, digits)} mm²`

/** 视觉放大倍数：×N */
export const fmtAmplify = (factor: number): string =>
  factor >= 100 ? `×${fixed(factor, 0)}` : `×${fixed(factor, 1)}`

/** 扭矩：kN·m */
export const fmtTorque = (newtonMeter: number, digits = 3): string =>
  `${fixed(newtonMeter / 1e3, digits)} kN·m`

/** 扭转角：°（输入 rad） */
export const fmtTwistAngle = (rad: number, digits = 3): string =>
  `${fixed((rad * 180) / Math.PI, digits)}°`

/** 扭转角：rad */
export const fmtTwistRad = (rad: number, digits = 4): string => `${fixed(rad, digits)} rad`

/** 单位长度扭转角：rad/m */
export const fmtTwistRate = (radPerMeter: number, digits = 4): string =>
  `${fixed(radPerMeter, digits)} rad/m`

/** 极惯性矩：cm⁴ */export const fmtPolarMoment = (m4: number, digits = 3): string => `${fixed(m4 * 1e8, digits)} cm⁴`

/** 抗扭截面系数：cm³ */
export const fmtSectionModulus = (m3: number, digits = 3): string => `${fixed(m3 * 1e6, digits)} cm³`

/** 抗扭刚度：kN·m² */
export const fmtTorsionalRigidity = (nm2: number, digits = 3): string =>
  `${fixed(nm2 / 1e3, digits)} kN·m²`

/** 坐标轴刻度（数值紧凑） */
export function axisLabel(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return ''
  if (Math.abs(value) < 1e-12) return '0'
  const scaled = value / 1e3
  return fixed(scaled, Math.abs(scaled) >= 10 ? 1 : digits)
}
