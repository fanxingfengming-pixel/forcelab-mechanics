/**
 * 力觉 ForceLab —— M2 轴向拉压概念迁移题库（经力学核对）
 */

import type { QuizQuestion } from './quizzes'

export const AXIAL_QUIZZES: readonly QuizQuestion[] = [
  {
    id: 'AQ01',
    topic: '应力与刚度',
    prompt: '等截面直杆承受轴向拉力 F，其他条件不变，仅把弹性模量 E 提高一倍。杆内轴力 N 与正应力 σ 会怎样变化？',
    choices: [
      { id: 'A', label: 'N 与 σ 都不变' },
      { id: 'B', label: 'N 不变，σ 减半' },
      { id: 'C', label: 'N 与 σ 都减半' },
      { id: 'D', label: 'N 加倍，σ 不变' },
    ],
    answerId: 'A',
    explanation:
      '轴力 N = F 由平衡确定，正应力 σ = F/A 只取决于荷载与截面积，二者都与弹性模量 E 无关。E 只影响轴向变形 ΔL = F·L/(E·A)。',
    formulaRef: 'A-01 · A-02 · A-04',
  },
  {
    id: 'AQ02',
    topic: '拉压符号约定',
    prompt: '关于轴向拉压的符号约定，下列说法正确的是：',
    choices: [
      { id: 'A', label: '压力为轴力正方向，受拉时 ΔL 为负' },
      { id: 'B', label: '拉力为正、压力为负；受拉时 ΔL 为正（伸长）' },
      { id: 'C', label: '轴力始终取正值，拉压靠颜色区分' },
      { id: 'D', label: 'σ 与 ΔL 的符号总是相反' },
    ],
    answerId: 'B',
    explanation:
      '本模型约定拉力 F > 0、压力 F < 0，正应力 σ = F/A 与轴力同号；轴向变形 ΔL = F·L/(E·A) 与 F 同号，受拉伸长（正）、受压缩短（负）。',
    formulaRef: 'A-01 · A-02 · A-04',
  },
  {
    id: 'AQ03',
    topic: '截面敏感性',
    prompt: '保持 L、E 与轴向力 F 不变，把截面积 A 减半：正应力 σ 与轴向变形 ΔL 将怎样变化？',
    choices: [
      { id: 'A', label: 'σ 与 ΔL 都减半' },
      { id: 'B', label: 'σ 与 ΔL 都加倍' },
      { id: 'C', label: 'σ 加倍，ΔL 不变' },
      { id: 'D', label: 'σ 不变，ΔL 加倍' },
    ],
    answerId: 'B',
    explanation:
      'σ = F/A 与 A 成反比，ΔL = F·L/(E·A) 也与 A 成反比；截面积减半时二者都加倍，说明截面越小、应力与变形越不利。',
    formulaRef: 'A-02 · A-04',
  },
]

export function findAxialQuiz(id: string): QuizQuestion | undefined {
  return AXIAL_QUIZZES.find((quiz) => quiz.id === id)
}
