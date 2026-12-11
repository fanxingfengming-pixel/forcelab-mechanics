/**
 * 力觉 ForceLab —— 模型假设与公式版本（实验报告引用）
 *
 * 公式编号 F-xx 同时被预测题、迁移题与实验报告引用，保证可追溯；
 * 本文件只描述模型，不参与数值计算。
 */

export interface FormulaEntry {
  id: string
  text: string
}

export const MODEL_INFO = {
  title: 'Euler–Bernoulli 静定简支梁模型',
  version: 'EB-1.0 / solver 2026.12',
  solverPath: 'src/solver/beam.ts',
  assumptions: [
    '线弹性材料，弹性模量 E 与惯性矩 I 在跨内为常数；',
    '小变形假设，仅当 δ_max / L ≤ 1% 时结果可靠；',
    'Euler–Bernoulli 平截面假定，忽略剪切变形与剪切挠度；',
    '单跨静定简支梁：左端固定铰支座、右端滚动支座；',
    '荷载竖直向下，挠度向下为正，弯矩以下缘受拉为正。',
  ],
} as const

/** 公式编号表（与 src/solver/beam.ts 中的解析式一一对应） */
export const FORMULAS: readonly FormulaEntry[] = [
  { id: 'F-01', text: '集中力反力：R_A = P·b / L，R_B = P·a / L（b = L − a）' },
  { id: 'F-02', text: '均布反力：R_A = R_B = q·L / 2' },
  { id: 'F-03', text: '集中力最大弯矩：M_max = P·a·b / L，位于 x = a' },
  { id: 'F-04', text: '均布最大弯矩：M_max = q·L² / 8，位于 x = L/2' },
  { id: 'F-05', text: '集中力挠曲线：δ(x) = P·b·x·(L² − b² − x²)/(6·L·E·I)（x ≤ a），δ_max 由 dδ/dx = 0 解析求根' },
  { id: 'F-06', text: '均布最大挠度：δ_max = 5·q·L⁴ / (384·E·I)，位于 x = L/2' },
  { id: 'F-07', text: '内力微分关系：dM/dx = V，dV/dx = −q(x)' },
  { id: 'F-08', text: '跨中集中力特例：M_max = P·L / 4，δ_max = P·L³ / (48·E·I)' },
  { id: 'F-09', text: '挠曲线近似微分方程：δ″ = M / (E·I)' },
]

export function formulaById(id: string): FormulaEntry | undefined {
  return FORMULAS.find((item) => item.id === id)
}
