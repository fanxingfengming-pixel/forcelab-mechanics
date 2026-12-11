/** 力觉 ForceLab —— M5 应力与强度概念迁移题库 */

import type { QuizQuestion } from './quizzes'

export const STRESS_QUIZZES: readonly QuizQuestion[] = [
  {
    id: 'SQ01',
    topic: '抗弯截面系数敏感度',
    prompt:
      '矩形截面梁仅把截面高度 h 加倍（宽度 b、材料与荷载不变）。抗弯截面系数 Wz 与最大弯曲正应力 σ_M 分别如何变化？',
    choices: [
      { id: 'A', label: 'Wz 变为 2 倍，σ_M 变为 1/2' },
      { id: 'B', label: 'Wz 变为 4 倍，σ_M 变为 1/4' },
      { id: 'C', label: 'Wz 变为 8 倍，σ_M 变为 1/8' },
      { id: 'D', label: 'Wz 与 σ_M 都不变' },
    ],
    answerId: 'B',
    explanation:
      'Wz = b·h²/6 与 h² 成正比：h 加倍时 Wz 变为 4 倍；弯矩不变时 σ_M = M/Wz 变为原来的 1/4。应力对截面高度远比对宽度敏感。',
    formulaRef: 'S-03 · S-05',
  },
  {
    id: 'SQ02',
    topic: '截面竖放的经济性',
    prompt:
      '同一根 b×h（h > b）矩形截面木梁承受竖向荷载，竖放比平放更抗弯。其力学原因是：',
    choices: [
      { id: 'A', label: '竖放时截面积更大，平均应力更小' },
      { id: 'B', label: '竖放时更多材料远离中性轴，Iz = b·h³/12 与 Wz = b·h²/6 显著更大' },
      { id: 'C', label: '竖放时材料弹性模量 E 提高了' },
      { id: 'D', label: '竖放时弯矩 M 变小了' },
    ],
    answerId: 'B',
    explanation:
      '弯矩一定时 σ_M = M/Wz 只取决于截面形状。竖放使更多材料分布在离中性轴较远处，h³ 项使 Iz 与 Wz 显著增大；截面积 A = b·h 与材料 E、荷载弯矩均不变。工字梁把材料集中到翼缘正是同一原理的极致形式。',
    formulaRef: 'S-02 · S-03 · S-05',
  },
  {
    id: 'SQ03',
    topic: '拉弯组合与中性轴',
    prompt:
      '矩形截面同时承受轴拉力 N 与正弯矩 M（下边缘受拉）。与纯弯曲相比，叠加正应力后截面的中性轴（σ = 0 的位置）：',
    choices: [
      { id: 'A', label: '仍通过形心，位置不变' },
      { id: 'B', label: '向受压一侧（形心上方）偏移，因为拉应力抵消了弯曲压应力' },
      { id: 'C', label: '向受拉一侧（形心下方）偏移' },
      { id: 'D', label: '不再存在中性轴' },
    ],
    answerId: 'B',
    explanation:
      'σ(y) = σ_N + M·y/Iz。令 σ(y) = 0 得 y_0 = −σ_N·Iz/M：轴拉使全截面应力整体抬高，中性轴必须移向弯曲压应力区（上方）才能找到零应力点。σ_N 越大偏移越多；当 |y_0| > h/2 时全截面同号，中性轴移出截面。',
    formulaRef: 'S-04 · S-06 · S-07',
  },
]

export function findStressQuiz(id: string): QuizQuestion | undefined {
  return STRESS_QUIZZES.find((quiz) => quiz.id === id)
}
