/**
 * 力觉 ForceLab —— M3 圆轴扭转模型假设与公式版本（实验报告引用）
 */

import type { FormulaEntry } from './model'

export const TORSION_MODEL_INFO = {
  title: '等截面实心圆轴扭转模型',
  version: 'TR-1.0 / solver 2026.12',
  solverPath: 'src/solver/torsion.ts',
  assumptions: [
    '线弹性材料，剪切模量 G 与圆轴直径 d 沿轴长为常数；',
    '小变形假设，|γ_max| ≤ 0.2% 时结果可靠，超过阈值仅作教学提醒；',
    '等截面实心圆轴，左端固定、右端受纯扭矩 T，轴只发生自由扭转；',
    '平截面假定成立，扭转变形后横截面仍保持为平面并绕轴心转动；',
    '扭矩 T > 0 为正向（逆时针）扭转，切应力与扭转角与 T 同号；',
    '忽略自重、应力集中与端部约束的局部效应。',
  ],
} as const

/** M3 公式编号表（与 src/solver/torsion.ts 一一对应） */
export const TORSION_FORMULAS: readonly FormulaEntry[] = [
  { id: 'T-01', text: '极惯性矩：Jp = π·d⁴ / 32' },
  { id: 'T-02', text: '抗扭截面系数：Wt = π·d³ / 16' },
  { id: 'T-03', text: '最大切应力：τ_max = T / Wt = 16·T / (π·d³)，位于外表面 ρ = d/2' },
  { id: 'T-04', text: '截面切应力：τ(ρ) = T·ρ / Jp（0 ≤ ρ ≤ d/2，沿半径线性分布）' },
  { id: 'T-05', text: '自由端扭转角：φ = T·L / (G·Jp)；单位长度扭转角：θ = T / (G·Jp)' },
  { id: 'T-06', text: '轴向扭转角分布：φ(x) = θ·x；抗扭刚度：G·Jp' },
]
