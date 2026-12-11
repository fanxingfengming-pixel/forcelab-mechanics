/**
 * 力觉 ForceLab —— M2 轴向拉压模型假设与公式版本（实验报告引用）
 */

import type { FormulaEntry } from './model'

export const AXIAL_MODEL_INFO = {
  title: '等截面直杆轴向拉压模型',
  version: 'AX-1.0 / solver 2026.12',
  solverPath: 'src/solver/axial.ts',
  assumptions: [
    '线弹性材料，弹性模量 E 与截面积 A 沿杆长为常数；',
    '小变形假设，|ε| ≤ 0.2% 时结果可靠，超过阈值仅作教学提醒；',
    '等截面直杆，左端固定、右端受单轴力 F，杆件只发生轴向拉压；',
    '轴向力拉力为正、压力为负，轴向位移自固定端起向自由端为正；',
    '忽略自重、应力集中与端部约束的局部效应。',
  ],
} as const

/** M2 公式编号表（与 src/solver/axial.ts 一一对应） */
export const AXIAL_FORMULAS: readonly FormulaEntry[] = [
  { id: 'A-01', text: '轴力：N(x) = F（全杆常值，拉正压负）' },
  { id: 'A-02', text: '正应力：σ = F / A（拉为正、压为负）' },
  { id: 'A-03', text: '正应变：ε = σ / E = F / (E·A)' },
  { id: 'A-04', text: '轴向总变形：ΔL = F·L / (E·A)' },
  { id: 'A-05', text: '截面位移：u(x) = ε·x；抗拉压刚度：EA = E·A' },
]
