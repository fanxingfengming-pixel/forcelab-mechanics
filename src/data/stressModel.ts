/** 力觉 ForceLab —— M5 应力与强度模型假设与公式版本（实验报告引用） */

import type { FormulaEntry } from './model'

export const STRESS_MODEL_INFO = {
  title: '矩形截面拉弯组合正应力叠加模型',
  version: 'ST-1.0 / solver 2026.12',
  solverPath: 'src/solver/stress.ts',
  assumptions: [
    '等截面矩形直杆（宽 b × 高 h），材料均质、各向同性且保持线弹性；',
    '轴力 N 沿截面形心轴作用（拉为正、压为负），弯矩 M 绕截面中性轴 z 作用（正弯矩使下边缘受拉）；',
    '平面假设与单向应力假设成立：正应力沿截面高度线性分布，剪应力与屈曲、失稳效应不计入；',
    '叠加原理适用：σ(y) = σ_N + σ_M(y) = N/A + M·y/Iz，y 从形心轴起算、向下为正；',
    '[σ] 为教学参考许用应力（Q235 160 MPa、6061 铝合金 110 MPa、45# 钢 220 MPa），仅作教学参考值，不构成工程规范验算或合格证。',
  ],
} as const

/** M5 公式编号表（S-01 至 S-09 与 src/solver/stress.ts 对应） */
export const STRESS_FORMULAS: readonly FormulaEntry[] = [
  { id: 'S-01', text: '截面积：A = b·h' },
  { id: 'S-02', text: '截面惯性矩：Iz = b·h³ / 12' },
  { id: 'S-03', text: '抗弯截面系数：Wz = b·h² / 6 = Iz / (h/2)' },
  { id: 'S-04', text: '轴向正应力：σ_N = N / A（拉正压负）' },
  { id: 'S-05', text: '弯曲最大正应力幅值：σ_M = M / Wz' },
  { id: 'S-06', text: '上边缘正应力：σ_top = σ_N − σ_M' },
  { id: 'S-07', text: '下边缘正应力：σ_bot = σ_N + σ_M' },
  { id: 'S-08', text: '截面最大绝对正应力：σ_abs_max = max(|σ_top|, |σ_bot|)' },
  { id: 'S-09', text: '应力利用率：η = σ_abs_max / [σ]；中性轴：y_0 = −σ_N·Iz / M（M ≠ 0，形心轴向下为正）' },
]
