/**
 * 力觉 ForceLab —— 界面常用单位转换工具
 *
 * 求解器内部统一使用 SI 单位（Pa / m⁴ / N / m）；
 * 本模块仅提供界面输入输出所需的线性换算，不改变求解器内部约定。
 */

// 弹性模量：GPa ↔ Pa
export const GPaToPa = (v: number): number => v * 1e9
export const PaToGPa = (v: number): number => v / 1e9

// 截面惯性矩：cm⁴ ↔ m⁴（1 cm = 1e-2 m ⇒ 1 cm⁴ = 1e-8 m⁴）
export const cm4ToM4 = (v: number): number => v * 1e-8
export const m4ToCm4 = (v: number): number => v * 1e8

// 力：kN ↔ N
export const kNToN = (v: number): number => v * 1e3
export const NToKN = (v: number): number => v / 1e3

// 长度 / 挠度：mm ↔ m
export const mmToM = (v: number): number => v * 1e-3
export const mToMm = (v: number): number => v * 1e3

// 截面积：mm² ↔ m²（1 mm² = 1e-6 m²）、cm² ↔ m²（1 cm² = 1e-4 m²）
export const mm2ToM2 = (v: number): number => v * 1e-6
export const m2ToMm2 = (v: number): number => v * 1e6
export const cm2ToM2 = (v: number): number => v * 1e-4
export const m2ToCm2 = (v: number): number => v * 1e4

// 应力：MPa ↔ Pa
export const MPaToPa = (v: number): number => v * 1e6
export const PaToMPa = (v: number): number => v / 1e6

// 扭矩：kN·m ↔ N·m（1 kN·m = 1e3 N·m）
export const kNmToNm = (v: number): number => v * 1e3
export const NmToKNm = (v: number): number => v / 1e3

// 角度：rad ↔ deg
export const radToDeg = (v: number): number => (v * 180) / Math.PI
export const degToRad = (v: number): number => (v * Math.PI) / 180

// 极惯性矩 / 抗扭截面系数：cm⁴ ↔ m⁴、cm³ ↔ m³
export const cm3ToM3 = (v: number): number => v * 1e-6
export const m3ToCm3 = (v: number): number => v * 1e6
