/** 力觉 ForceLab —— M6 压杆稳定模型假设与公式版本（实验报告引用） */

import type { FormulaEntry } from './model'

export const BUCKLING_MODEL_INFO = {
  title: '理想轴心受压实心圆杆欧拉屈曲模型',
  version: 'BK-1.0 / solver 2026.12',
  solverPath: 'src/solver/buckling.ts',
  assumptions: [
    '等截面实心圆直杆，材料均质、各向同性且保持线弹性，弹性模量 E 与直径 d 沿杆长不变；',
    '理想轴心受压：杆轴初始绝对笔直，轴压力 P 沿杆轴作用且无偏心；',
    '仅求解一阶欧拉屈曲临界状态；不模拟初始缺陷、材料塑性、后屈曲行为或真实大变形；',
    '端部约束采用理想计算长度系数 μ 表示：两端铰支 1、一端固定一端自由 2、一端固定一端铰支 0.7、两端固定 0.5；',
    'λ_p=100 仅为本模块的教学适用性提示阈值，不是材料常数或工程规范界限；λ<100 时保留数值供对比，但欧拉公式可能高估临界力，不能用于规范验算。',
  ],
} as const

/** M6 公式编号表（K-01 至 K-07 与 src/solver/buckling.ts 对应） */
export const BUCKLING_FORMULAS: readonly FormulaEntry[] = [
  { id: 'K-01', text: '截面积：A = π·d² / 4' },
  { id: 'K-02', text: '实心圆截面惯性矩：I = π·d⁴ / 64' },
  { id: 'K-03', text: '计算长度：l_e = μ·L；回转半径：i = √(I/A) = d/4' },
  { id: 'K-04', text: '柔度：λ = l_e / i = μ·L / i' },
  { id: 'K-05', text: '欧拉临界力：P_cr = π²·E·I / l_e² = π²·E·I / (μ·L)²' },
  { id: 'K-06', text: '欧拉临界应力：σ_cr = P_cr / A = π²·E / λ²' },
  { id: 'K-07', text: '当前名义压应力：σ = P / A；稳定判据：P < P_cr 时未达到欧拉临界状态' },
  { id: 'K-08', text: '教学适用性提示：λ_p = 100；λ<100 时欧拉公式可能高估临界力（非工程规范判据）' },
]
